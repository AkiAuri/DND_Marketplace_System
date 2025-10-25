// Currency helpers
const COIN_TO_CP = { pp: 1000, gp: 100, sp: 10, cp: 1 };
const cpToCoins = (cp) => {
    const sign = cp < 0 ? -1 : 1;
    let abs = Math.abs(cp) | 0;
    const pp = Math.floor(abs / COIN_TO_CP.pp);
    abs -= pp * COIN_TO_CP.pp;
    const gp = Math.floor(abs / COIN_TO_CP.gp);
    abs -= gp * COIN_TO_CP.gp;
    const sp = Math.floor(abs / COIN_TO_CP.sp);
    abs -= sp * COIN_TO_CP.sp;
    const coins = { pp: pp * sign, gp: gp * sign, sp: sp * sign, cp: abs * sign };
    return coins;
};
const coinsToCp = (coins) =>
    (Number(coins.pp||0)*COIN_TO_CP.pp) +
    (Number(coins.gp||0)*COIN_TO_CP.gp) +
    (Number(coins.sp||0)*COIN_TO_CP.sp) +
    (Number(coins.cp||0)|0);

// Data - loaded from JSON files
let companies = [];
let tags = {};

// DOM refs
const startPP = document.getElementById('startPP');
const startGP = document.getElementById('startGP');
const startSP = document.getElementById('startSP');
const startCP = document.getElementById('startCP');
const startTotalCp = document.getElementById('startTotalCp');

const spentPP = document.getElementById('spentPP');
const spentGP = document.getElementById('spentGP');
const spentSP = document.getElementById('spentSP');
const spentCP = document.getElementById('spentCP');
const spentCpExact = document.getElementById('spentCpExact');

const remainPP = document.getElementById('remainPP');
const remainGP = document.getElementById('remainGP');
const remainSP = document.getElementById('remainSP');
const remainCP = document.getElementById('remainCP');
const remainCpExact = document.getElementById('remainCpExact');
const remainPPChip = document.getElementById('remainPPChip');
const remainGPChip = document.getElementById('remainGPChip');
const remainSPChip = document.getElementById('remainSPChip');
const remainCPChip = document.getElementById('remainCPChip');

const balanceMsg = document.getElementById('balanceMsg');

const customerName = document.getElementById('customerName');
const search = document.getElementById('search');
const categoryFilter = document.getElementById('categoryFilter');
const clearQty = document.getElementById('clearQty');
const resetAll = document.getElementById('resetAll');
const saveBtn = document.getElementById('save');
const loadBtn = document.getElementById('load');

// Receipt elements
const generateReceiptBtn = document.getElementById('generateReceipt');
const receiptModal = document.getElementById('receiptModal');
const closeReceiptBtn = document.getElementById('closeReceipt');
const closeReceiptBtnFooter = document.getElementById('closeReceiptBtn');
const printReceiptBtn = document.getElementById('printReceipt');
const copyReceiptBtn = document.getElementById('copyReceipt');
const receiptContent = document.getElementById('receiptContent');

const itemsContainer = document.getElementById('itemsContainer');
const tableTemplate = document.getElementById('tableTemplate');

// State
const state = {
    qty: {}, // key: itemId -> quantity
    categoryTotals: {}, // key: category -> cp
    companyCollapsed: {}, // key: companyIndex -> boolean
    categoryCollapsed: {}, // key: companyIndex:categoryIndex -> boolean
};

// Utilities
const fmtCp = (cp) => cp.toLocaleString(undefined);
const setStartTotalBadge = () => {
    const cp = coinsToCp({
        pp: startPP.value,
        gp: startGP.value,
        sp: startSP.value,
        cp: startCP.value
    });
    startTotalCp.textContent = `= ${fmtCp(cp)} cp`;
};
const setRemainChipClasses = (remainCp) => {
    const setClass = (el) => {
        el.classList.remove('negative','good','warn');
        if (remainCp < 0) el.classList.add('negative');
        else if (remainCp === 0) el.classList.add('warn');
        else el.classList.add('good');
    };
    [remainPPChip, remainGPChip, remainSPChip, remainCPChip].forEach(setClass);
    balanceMsg.textContent = remainCp < 0
        ? "You are over budget. Reduce quantities to get back to non-negative."
        : remainCp === 0
            ? "Perfectly balanced. No remaining cp."
            : "You have remaining funds.";
    balanceMsg.className = "footer-note " + (remainCp < 0 ? "danger" : remainCp === 0 ? "warnText" : "success");
};

// Enhanced search function
const matchesSearch = (searchTerm, haystack) => {
    if (!searchTerm) return true;

    const normalizedHaystack = haystack.toLowerCase();
    const normalizedSearch = searchTerm.toLowerCase().trim();

    // If the search term contains quotes, treat it as an exact phrase
    if (normalizedSearch.startsWith('"') && normalizedSearch.endsWith('"')) {
        const exactPhrase = normalizedSearch.slice(1, -1);
        return normalizedHaystack.includes(exactPhrase);
    }

    // Split search terms by spaces and check if ALL terms are present
    const searchTerms = normalizedSearch.split(/\s+/).filter(term => term.length > 0);

    // All search terms must be found somewhere in the haystack
    return searchTerms.every(term => normalizedHaystack.includes(term));
};

// Render tags for an item
const renderTags = (itemTags) => {
    if (!itemTags || itemTags.length === 0) return '';

    const tagElements = itemTags.map(tagKey => {
        const tagInfo = tags[tagKey];
        const label = tagInfo ? tagInfo.label : tagKey;
        return `<span class="tag ${tagKey}" title="${tagInfo ? tagInfo.description : ''}">${label}</span>`;
    }).join('');

    return `<div class="tags">${tagElements}</div>`;
};

// Generate receipt content
const generateReceipt = () => {
    const currentDate = new Date();
    const dateStr = currentDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
    const timeStr = currentDate.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });

    // Get customer name or use default
    const customerNameValue = customerName.value.trim() || 'Anonymous Customer';

    // Get all purchased items
    const purchasedItems = [];
    const companyTotals = {};

    for (const row of rowRefs) {
        const qty = Math.max(0, Math.floor(Number(row.qtyInput.value || 0)));
        if (qty > 0) {
            const subtotal = qty * row.unitCp;
            const company = companies[row.companyIndex];
            const category = company.subcategories[row.subcatIndex];

            if (!companyTotals[company.company]) {
                companyTotals[company.company] = { total: 0, items: [] };
            }

            companyTotals[company.company].total += subtotal;
            companyTotals[company.company].items.push({
                name: row.name,
                category: category.category,
                unitLabel: companies[row.companyIndex].subcategories[row.subcatIndex].rows[row.rowIndex].unitLabel,
                unitCp: row.unitCp,
                qty: qty,
                subtotal: subtotal,
                notes: row.note
            });

            purchasedItems.push({
                company: company.company,
                category: category.category,
                name: row.name,
                unitLabel: companies[row.companyIndex].subcategories[row.subcatIndex].rows[row.rowIndex].unitLabel,
                unitCp: row.unitCp,
                qty: qty,
                subtotal: subtotal,
                notes: row.note
            });
        }
    }

    if (purchasedItems.length === 0) {
        alert('No items to include in receipt. Please add some quantities first.');
        return;
    }

    const totalSpent = purchasedItems.reduce((sum, item) => sum + item.subtotal, 0);
    const startingFunds = coinsToCp({
        pp: startPP.value,
        gp: startGP.value,
        sp: startSP.value,
        cp: startCP.value
    });
    const remainingFunds = startingFunds - totalSpent;

    const spentCoins = cpToCoins(totalSpent);
    const remainingCoins = cpToCoins(remainingFunds);
    const startingCoins = cpToCoins(startingFunds);

    let receiptHTML = `
    <div class="receipt-header">
      <div class="receipt-title">FOUNDRY CO. PURCHASE RECEIPT</div>
      <div class="receipt-subtitle">Green/Yellow Zone Shopping Copy</div>
    </div>
    
    <div class="receipt-info">
      <div>
        <strong>Customer:</strong> ${customerNameValue}<br>
        <strong>Date:</strong> ${dateStr}<br>
        <strong>Time:</strong> ${timeStr}
      </div>
      <div style="text-align: right;">
        <strong>Receipt #:</strong> ${Date.now().toString().slice(-6)}<br>
        <strong>Transaction ID:</strong> TXN-${Math.random().toString(36).substr(2, 8).toUpperCase()}
      </div>
    </div>
  `;

    // Group items by company
    Object.entries(companyTotals).forEach(([companyName, data]) => {
        receiptHTML += `
      <div class="receipt-section">
        <div class="receipt-section-title">${companyName}</div>
    `;

        data.items.forEach(item => {
            receiptHTML += `
        <div class="receipt-item">
          <div class="receipt-item-details">
            <div class="receipt-item-name">${item.name}</div>
            <div class="receipt-item-meta">${item.category} • ${item.unitLabel}</div>
            ${item.notes ? `<div class="receipt-item-meta">${item.notes}</div>` : ''}
            <div class="receipt-item-meta">Qty: ${item.qty} × ${fmtCp(item.unitCp)} cp each</div>
          </div>
          <div class="receipt-item-price">${fmtCp(item.subtotal)} cp</div>
        </div>
      `;
        });

        receiptHTML += `
        <div class="receipt-item receipt-subtotal">
          <div class="receipt-item-details">
            <div class="receipt-item-name">${companyName} Subtotal</div>
          </div>
          <div class="receipt-item-price">${fmtCp(data.total)} cp</div>
        </div>
      </div>
    `;
    });

    receiptHTML += `
    <div class="receipt-total">
      <div class="receipt-item">
        <div class="receipt-item-details">
          <div class="receipt-item-name">TOTAL AMOUNT</div>
        </div>
        <div class="receipt-item-price">${fmtCp(totalSpent)} cp</div>
      </div>
    </div>
    
    <div class="receipt-summary">
      <div class="receipt-summary-row">
        <span>Starting Funds:</span>
        <span>${startingCoins.pp} pp, ${startingCoins.gp} gp, ${startingCoins.sp} sp, ${startingCoins.cp} cp</span>
      </div>
      <div class="receipt-summary-row">
        <span>Total Spent:</span>
        <span>${spentCoins.pp} pp, ${spentCoins.gp} gp, ${spentCoins.sp} sp, ${spentCoins.cp} cp</span>
      </div>
      <div class="receipt-summary-row total">
        <span>Remaining Funds:</span>
        <span>${remainingCoins.pp} pp, ${remainingCoins.gp} gp, ${remainingCoins.sp} sp, ${remainingCoins.cp} cp</span>
      </div>
    </div>
    
    <div style="text-align: center; margin-top: 20px; font-size: 0.8rem; color: #666;">
      Thank you for your business!<br>
      Keep this receipt for your records.
    </div>
  `;

    receiptContent.innerHTML = receiptHTML;
    receiptModal.style.display = 'block';
};

// Copy receipt to clipboard
const copyReceiptToClipboard = () => {
    const receiptText = receiptContent.innerText;
    navigator.clipboard.writeText(receiptText).then(() => {
        copyReceiptBtn.textContent = 'Copied!';
        setTimeout(() => {
            copyReceiptBtn.textContent = 'Copy to Clipboard';
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy: ', err);
        alert('Failed to copy receipt to clipboard');
    });
};

// Print receipt
const printReceipt = () => {
    window.print();
};

// Close receipt modal
const closeReceipt = () => {
    receiptModal.style.display = 'none';
};

// Improved animation utilities
const animateCollapse = (element, isCollapsing) => {
    if (isCollapsing) {
        // Collapsing: set current height, then animate to 0
        element.style.maxHeight = element.scrollHeight + 'px';
        element.style.transition = 'none';
        // Force reflow
        element.offsetHeight;
        element.style.transition = 'max-height 0.3s ease, opacity 0.2s ease';
        element.classList.add('collapsed');
    } else {
        // Expanding: remove collapsed class and set height
        element.classList.remove('collapsed');
        element.style.maxHeight = element.scrollHeight + 'px';

        // After animation completes, remove fixed height for responsiveness
        setTimeout(() => {
            if (!element.classList.contains('collapsed')) {
                element.style.maxHeight = 'none';
            }
        }, 300);
    }
};

const updateParentHeight = (element) => {
    // Update all parent company content heights when categories change
    const companyContent = element.closest('.company-content');
    if (companyContent && !companyContent.classList.contains('collapsed')) {
        setTimeout(() => {
            companyContent.style.maxHeight = companyContent.scrollHeight + 'px';

            // After animation, remove fixed height for responsiveness
            setTimeout(() => {
                if (!companyContent.classList.contains('collapsed')) {
                    companyContent.style.maxHeight = 'none';
                }
            }, 300);
        }, 50);
    }
};

// Toggle company visibility
const toggleCompany = (companyIndex) => {
    state.companyCollapsed[companyIndex] = !state.companyCollapsed[companyIndex];

    const companyContainer = document.querySelector(`[data-company="${companyIndex}"]`);
    const content = companyContainer.querySelector('.company-content');
    const toggle = companyContainer.querySelector('.company-toggle');

    const isCollapsing = state.companyCollapsed[companyIndex];

    if (isCollapsing) {
        toggle.classList.add('collapsed');
    } else {
        toggle.classList.remove('collapsed');
    }

    animateCollapse(content, isCollapsing);
};

// Toggle category visibility
const toggleCategory = (companyIndex, subcatIndex) => {
    const key = `${companyIndex}:${subcatIndex}`;
    state.categoryCollapsed[key] = !state.categoryCollapsed[key];

    const categoryContainer = document.querySelector(`[data-category="${key}"]`);
    const content = categoryContainer.querySelector('.category-content');
    const toggle = categoryContainer.querySelector('.category-toggle');

    const isCollapsing = state.categoryCollapsed[key];

    if (isCollapsing) {
        toggle.classList.add('collapsed');
    } else {
        toggle.classList.remove('collapsed');
    }

    animateCollapse(content, isCollapsing);
    updateParentHeight(categoryContainer);
};

// Load data and initialize
const loadData = async () => {
    try {
        // Load both data and tags
        const [dataResponse, tagsResponse] = await Promise.all([
            fetch('data.json'),
            fetch('tags.json')
        ]);

        companies = await dataResponse.json();
        tags = await tagsResponse.json();

        buildCategoryFilter();
        render();
    } catch (error) {
        console.error('Error loading data:', error);
        // Fallback to empty arrays/objects
        companies = [];
        tags = {};
        render();
    }
};

// Build category filter
const buildCategoryFilter = () => {
    // Clear existing options except "All categories"
    categoryFilter.innerHTML = '<option value="">All categories</option>';

    const allCategories = new Set();
    companies.forEach(company => {
        company.subcategories.forEach(subcat => {
            allCategories.add(subcat.category);
        });
    });

    for (const cat of Array.from(allCategories).sort()) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        categoryFilter.appendChild(opt);
    }
};

// Render tables
const rowRefs = []; // { companyIndex, subcatIndex, rowIndex, qtyInput, subtotalCell, unitCp, tr, name, note, category, company }
const render = () => {
    itemsContainer.innerHTML = "";
    rowRefs.length = 0;

    const searchTerm = (search.value || "").trim();
    const catFilter = categoryFilter.value || "";

    companies.forEach((company, companyIndex) => {
        // Check if this company has any visible items
        let companyHasVisibleItems = false;
        const visibleSubcategories = [];

        company.subcategories.forEach((subcat, subcatIndex) => {
            const filteredRows = subcat.rows.map((row, rowIndex) => {
                const inCategory = !catFilter || catFilter === subcat.category;

                // Include tags in search
                const tagLabels = (row.tags || []).map(tagKey => {
                    const tagInfo = tags[tagKey];
                    return tagInfo ? tagInfo.label : tagKey;
                }).join(' ');

                const haystack = `${row.name} ${row.notes ?? ""} ${subcat.category} ${company.company} ${tagLabels}`;
                const matches = matchesSearch(searchTerm, haystack);

                return { visible: inCategory && matches, row, rowIndex };
            });

            const visibleCount = filteredRows.filter(r => r.visible).length;
            if (visibleCount > 0) {
                companyHasVisibleItems = true;
                visibleSubcategories.push({ subcat, subcatIndex, filteredRows, visibleCount });
            }
        });

        if (!companyHasVisibleItems) return;

        // Create company container
        const companyContainer = document.createElement('div');
        companyContainer.className = 'company-container';
        companyContainer.setAttribute('data-company', companyIndex);

        // Company header with toggle
        const isCompanyCollapsed = state.companyCollapsed[companyIndex] || false;
        companyContainer.innerHTML = `
      <div class="company-header">
        <h1 class="company-title">${company.company}</h1>
        <span class="company-toggle ${isCompanyCollapsed ? 'collapsed' : ''}">▼</span>
      </div>
      <div class="company-content ${isCompanyCollapsed ? 'collapsed' : ''}" style="max-height: ${isCompanyCollapsed ? '0' : 'none'}"></div>
    `;

        const companyHeader = companyContainer.querySelector('.company-header');
        const companyContent = companyContainer.querySelector('.company-content');

        // Add company toggle event
        companyHeader.addEventListener('click', () => toggleCompany(companyIndex));

        // Render each visible subcategory
        visibleSubcategories.forEach(({ subcat, subcatIndex, filteredRows, visibleCount }) => {
            const categoryKey = `${companyIndex}:${subcatIndex}`;
            const isCategoryCollapsed = state.categoryCollapsed[categoryKey] || false;

            // Create category container
            const categoryContainer = document.createElement('div');
            categoryContainer.setAttribute('data-category', categoryKey);

            categoryContainer.innerHTML = `
        <div class="category">
          <div class="category-left">
            <h2>${subcat.category}</h2>
            <span class="badge">${visibleCount} item${visibleCount === 1 ? "" : "s"}</span>
          </div>
          <span class="category-toggle ${isCategoryCollapsed ? 'collapsed' : ''}">▼</span>
        </div>
        <div class="category-content ${isCategoryCollapsed ? 'collapsed' : ''}" style="max-height: ${isCategoryCollapsed ? '0' : 'none'}">
          <table>
            <thead>
              <tr>
                <th style="width: 28%;">Item</th>
                <th style="width: 22%;">Unit price (as given)</th>
                <th class="right" style="width: 12%;">Unit (cp)</th>
                <th style="width: 24%;">Notes</th>
                <th class="right" style="width: 14%;">Subtotal (cp)</th>
                <th class="right qty" style="width: 10%;">Qty</th>
              </tr>
            </thead>
            <tbody></tbody>
            <tfoot>
              <tr>
                <td colspan="4" class="right"><strong>Category total (cp)</strong></td>
                <td class="right"><strong class="catTotal">0</strong></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;

            const categoryHeader = categoryContainer.querySelector('.category');
            const categoryContent = categoryContainer.querySelector('.category-content');
            const tbody = categoryContainer.querySelector('tbody');
            const catTotalCell = categoryContainer.querySelector('.catTotal');

            // Add category toggle event
            categoryHeader.addEventListener('click', () => toggleCategory(companyIndex, subcatIndex));

            filteredRows.forEach(({ visible, row, rowIndex }) => {
                if (!visible) return;
                const tr = document.createElement('tr');

                const id = `${companyIndex}:${subcatIndex}:${rowIndex}`;
                const qtyVal = state.qty[id] ?? 0;

                const tagsHtml = renderTags(row.tags);
                const notesWithTags = row.notes ? `${row.notes}${tagsHtml}` : tagsHtml;

                tr.innerHTML = `
          <td>${row.name}</td>
          <td class="note">${row.unitLabel}</td>
          <td class="right">${fmtCp(row.unitCp)}</td>
          <td class="note">${notesWithTags}</td>
          <td class="right"><span class="subtotal">0</span></td>
          <td class="right qty"><input type="number" min="0" step="1" value="${qtyVal}" inputmode="numeric" /></td>
        `;

                const qtyInput = tr.querySelector('input');
                const subtotalCell = tr.querySelector('.subtotal');

                tbody.appendChild(tr);
                rowRefs.push({
                    companyIndex,
                    subcatIndex,
                    rowIndex,
                    qtyInput,
                    subtotalCell,
                    unitCp: row.unitCp,
                    tr,
                    name: row.name,
                    note: row.notes || "",
                    category: subcat.category,
                    company: company.company,
                    catTotalCell
                });

                qtyInput.addEventListener('input', () => {
                    const clean = Math.max(0, Math.floor(Number(qtyInput.value || 0)));
                    qtyInput.value = clean;
                    state.qty[id] = clean;
                    updateTotals();
                });
            });

            companyContent.appendChild(categoryContainer);
        });

        itemsContainer.appendChild(companyContainer);
    });

    updateTotals();
};

const computeSpent = () => {
    let spent = 0;
    const catTotals = {};
    for (const row of rowRefs) {
        const q = Math.max(0, Math.floor(Number(row.qtyInput.value || 0)));
        const sub = q * row.unitCp;
        row.subtotalCell.textContent = fmtCp(sub);
        spent += sub;

        const catName = companies[row.companyIndex].subcategories[row.subcatIndex].category;
        catTotals[catName] = (catTotals[catName] || 0) + sub;
    }
    // Write category totals
    // We have one catTotalCell per table, so set the total for the last encountered cell in each category table
    const tableCatTotals = {};
    for (const ref of rowRefs) {
        const catName = companies[ref.companyIndex].subcategories[ref.subcatIndex].category;
        tableCatTotals[catName] = tableCatTotals[catName] || { cell: ref.catTotalCell, total: 0 };
        tableCatTotals[catName].total = catTotals[catName];
    }
    Object.values(tableCatTotals).forEach(({ cell, total }) => cell.textContent = fmtCp(total));

    state.categoryTotals = catTotals;
    return spent;
};

const updateTotals = () => {
    const spentCp = computeSpent();
    const startCp = coinsToCp({ pp: startPP.value, gp: startGP.value, sp: startSP.value, cp: startCP.value });
    const remain = startCp - spentCp;

    // Spent breakdown
    const s = cpToCoins(spentCp);
    spentPP.textContent = s.pp.toLocaleString();
    spentGP.textContent = s.gp.toLocaleString();
    spentSP.textContent = s.sp.toLocaleString();
    spentCP.textContent = s.cp.toLocaleString();
    spentCpExact.textContent = `${fmtCp(spentCp)} cp`;

    // Remaining breakdown
    const r = cpToCoins(remain);
    remainPP.textContent = r.pp.toLocaleString();
    remainGP.textContent = r.gp.toLocaleString();
    remainSP.textContent = r.sp.toLocaleString();
    remainCP.textContent = r.cp.toLocaleString();
    remainCpExact.textContent = `${fmtCp(remain)} cp`;

    setRemainChipClasses(remain);
};

// Events
[startPP, startGP, startSP, startCP].forEach(inp => {
    inp.addEventListener('input', () => {
        inp.value = Math.max(0, Math.floor(Number(inp.value || 0)));
        setStartTotalBadge();
        updateTotals();
    });
});

search.addEventListener('input', () => render());
categoryFilter.addEventListener('change', () => render());

clearQty.addEventListener('click', () => {
    rowRefs.forEach(r => r.qtyInput.value = 0);
    state.qty = {};
    updateTotals();
});

resetAll.addEventListener('click', () => {
    startPP.value = 100;
    startGP.value = 0;
    startSP.value = 0;
    startCP.value = 0;
    customerName.value = 'AkiAuri';
    setStartTotalBadge();
    state.qty = {};
    state.companyCollapsed = {};
    state.categoryCollapsed = {};
    render();
});

// Receipt events
generateReceiptBtn.addEventListener('click', generateReceipt);
closeReceiptBtn.addEventListener('click', closeReceipt);
closeReceiptBtnFooter.addEventListener('click', closeReceipt);
printReceiptBtn.addEventListener('click', printReceipt);
copyReceiptBtn.addEventListener('click', copyReceiptToClipboard);

// Close modal when clicking outside
receiptModal.addEventListener('click', (e) => {
    if (e.target === receiptModal) {
        closeReceipt();
    }
});

// Close modal with Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && receiptModal.style.display === 'block') {
        closeReceipt();
    }
});

const STORAGE_KEY = "shop-calc-v1";
saveBtn.addEventListener('click', () => {
    const data = {
        start: {
            pp: Number(startPP.value||0),
            gp: Number(startGP.value||0),
            sp: Number(startSP.value||0),
            cp: Number(startCP.value||0),
        },
        customerName: customerName.value,
        qty: {},
        companyCollapsed: state.companyCollapsed,
        categoryCollapsed: state.categoryCollapsed,
    };
    for (const r of rowRefs) {
        const id = `${r.companyIndex}:${r.subcatIndex}:${r.rowIndex}`;
        data.qty[id] = Number(r.qtyInput.value||0);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    saveBtn.textContent = "Saved!";
    setTimeout(() => (saveBtn.textContent = "Save (local)"), 900);
});

loadBtn.addEventListener('click', () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
        loadBtn.textContent = "No save found";
        setTimeout(() => (loadBtn.textContent = "Load (local)"), 900);
        return;
    }
    const data = JSON.parse(raw);
    startPP.value = data.start?.pp ?? 100;
    startGP.value = data.start?.gp ?? 0;
    startSP.value = data.start?.sp ?? 0;
    startCP.value = data.start?.cp ?? 0;
    customerName.value = data.customerName || 'AkiAuri';
    setStartTotalBadge();

    state.qty = data.qty || {};
    state.companyCollapsed = data.companyCollapsed || {};
    state.categoryCollapsed = data.categoryCollapsed || {};
    render();

    loadBtn.textContent = "Loaded!";
    setTimeout(() => (loadBtn.textContent = "Load (local)"), 900);
});

// Init
setStartTotalBadge();
loadData();