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

// password510
const ADMIN_PASSWORD_HASH = "6e7f5ff850d1816bb655c320b864d8e04095216f7d4b895dfa994eebc96aeb98";
const ADMIN_SALT = "dollistan";

// Data - loaded from JSON files
let cities = [];
let tags = {};
let isAdminLoggedIn = false;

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

// Admin elements
const adminBtn = document.getElementById('adminBtn');
const adminLoginModal = document.getElementById('adminLoginModal');
const adminPanelModal = document.getElementById('adminPanelModal');
const closeAdminLogin = document.getElementById('closeAdminLogin');
const closeAdminPanel = document.getElementById('closeAdminPanel');
const adminLoginForm = document.getElementById('adminLoginForm');
const adminPassword = document.getElementById('adminPassword');
const adminLoginError = document.getElementById('adminLoginError');
const cancelAdminLogin = document.getElementById('cancelAdminLogin');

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
    cityCollapsed: {}, // key: cityIndex -> boolean
    areaCollapsed: {}, // key: cityIndex:areaIndex -> boolean
    companyCollapsed: {}, // key: cityIndex:areaIndex:companyIndex -> boolean
    categoryCollapsed: {}, // key: cityIndex:areaIndex:companyIndex:categoryIndex -> boolean
};


// PBKDF2 implementation
async function pbkdf2(password, salt, iterations, keyLen) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const saltBytes = encoder.encode(salt);

    const key = await crypto.subtle.importKey(
        'raw',
        data,
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
    );

    const bits = await crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            salt: saltBytes,
            iterations: iterations,
            hash: 'SHA-256'
        },
        key,
        keyLen * 8
    );

    return Array.from(new Uint8Array(bits))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

// Admin authentication
async function verifyAdminPassword(password) {
    try {
        const hash = await pbkdf2(password, ADMIN_SALT, 5000, 32);
        return hash === ADMIN_PASSWORD_HASH;
    } catch (error) {
        console.error('Password verification error:', error);
        return false;
    }
}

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
            const city = cities[row.cityIndex];
            const area = city.areas[row.areaIndex];
            const company = area.companies[row.companyIndex];
            const category = company.subcategories[row.subcatIndex];

            if (!companyTotals[company.company]) {
                companyTotals[company.company] = { total: 0, items: [] };
            }

            companyTotals[company.company].total += subtotal;
            companyTotals[company.company].items.push({
                name: row.name,
                category: category.category,
                unitLabel: category.rows[row.rowIndex].unitLabel,
                unitCp: row.unitCp,
                qty: qty,
                subtotal: subtotal,
                notes: row.note
            });

            purchasedItems.push({
                company: company.company,
                category: category.category,
                name: row.name,
                unitLabel: category.rows[row.rowIndex].unitLabel,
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
        element.style.maxHeight = element.scrollHeight + 'px';
        element.style.transition = 'none';
        element.offsetHeight;
        element.style.transition = 'max-height 0.3s ease, opacity 0.2s ease';
        element.classList.add('collapsed');
    } else {
        element.classList.remove('collapsed');
        element.style.maxHeight = element.scrollHeight + 'px';
        setTimeout(() => {
            if (!element.classList.contains('collapsed')) {
                element.style.maxHeight = 'none';
            }
        }, 300);
    }
};

// Toggle functions for new hierarchy
const toggleCity = (cityIndex) => {
    state.cityCollapsed[cityIndex] = !state.cityCollapsed[cityIndex];
    const cityContainer = document.querySelector(`[data-city="${cityIndex}"]`);
    const content = cityContainer.querySelector('.city-content');
    const toggle = cityContainer.querySelector('.city-toggle');

    const isCollapsing = state.cityCollapsed[cityIndex];
    toggle.classList.toggle('collapsed', isCollapsing);
    animateCollapse(content, isCollapsing);
};

const toggleArea = (cityIndex, areaIndex) => {
    const key = `${cityIndex}:${areaIndex}`;
    state.areaCollapsed[key] = !state.areaCollapsed[key];
    const areaContainer = document.querySelector(`[data-area="${key}"]`);
    const content = areaContainer.querySelector('.area-content');
    const toggle = areaContainer.querySelector('.area-toggle');

    const isCollapsing = state.areaCollapsed[key];
    toggle.classList.toggle('collapsed', isCollapsing);
    animateCollapse(content, isCollapsing);

    // Update parent city height
    updateParentHeight(areaContainer, '.city-content');
};

const toggleCompany = (cityIndex, areaIndex, companyIndex) => {
    const key = `${cityIndex}:${areaIndex}:${companyIndex}`;
    state.companyCollapsed[key] = !state.companyCollapsed[key];
    const companyContainer = document.querySelector(`[data-company="${key}"]`);
    const content = companyContainer.querySelector('.company-content');
    const toggle = companyContainer.querySelector('.company-toggle');

    const isCollapsing = state.companyCollapsed[key];
    toggle.classList.toggle('collapsed', isCollapsing);
    animateCollapse(content, isCollapsing);

    // Update parent heights
    updateParentHeight(companyContainer, '.area-content');
    updateParentHeight(companyContainer, '.city-content');
};

const toggleCategory = (cityIndex, areaIndex, companyIndex, subcatIndex) => {
    const key = `${cityIndex}:${areaIndex}:${companyIndex}:${subcatIndex}`;
    state.categoryCollapsed[key] = !state.categoryCollapsed[key];
    const categoryContainer = document.querySelector(`[data-category="${key}"]`);
    const content = categoryContainer.querySelector('.category-content');
    const toggle = categoryContainer.querySelector('.category-toggle');

    const isCollapsing = state.categoryCollapsed[key];
    toggle.classList.toggle('collapsed', isCollapsing);
    animateCollapse(content, isCollapsing);

    // Update all parent heights
    updateParentHeight(categoryContainer, '.company-content');
    updateParentHeight(categoryContainer, '.area-content');
    updateParentHeight(categoryContainer, '.city-content');
};

const updateParentHeight = (element, selector) => {
    const parent = element.closest(selector);
    if (parent && !parent.classList.contains('collapsed')) {
        setTimeout(() => {
            parent.style.maxHeight = parent.scrollHeight + 'px';
            setTimeout(() => {
                if (!parent.classList.contains('collapsed')) {
                    parent.style.maxHeight = 'none';
                }
            }, 300);
        }, 50);
    }
};

// Load data and initialize
const loadData = async () => {
    try {
        const [dataResponse, tagsResponse] = await Promise.all([
            fetch('data.json'),
            fetch('tags.json')
        ]);

        cities = await dataResponse.json();
        tags = await tagsResponse.json();

        buildCategoryFilter();
        render();
    } catch (error) {
        console.error('Error loading data:', error);
        cities = [];
        tags = {};
        render();
    }
};

// Build category filter
const buildCategoryFilter = () => {
    categoryFilter.innerHTML = '<option value="">All categories</option>';

    const allCategories = new Set();
    cities.forEach(city => {
        city.areas.forEach(area => {
            area.companies.forEach(company => {
                company.subcategories.forEach(subcat => {
                    allCategories.add(subcat.category);
                });
            });
        });
    });

    for (const cat of Array.from(allCategories).sort()) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        categoryFilter.appendChild(opt);
    }
};

// Render tables with new hierarchy
const rowRefs = [];
const render = () => {
    itemsContainer.innerHTML = "";
    rowRefs.length = 0;

    const searchTerm = (search.value || "").trim();
    const catFilter = categoryFilter.value || "";

    cities.forEach((city, cityIndex) => {
        let cityHasVisibleItems = false;
        const visibleAreas = [];

        city.areas.forEach((area, areaIndex) => {
            let areaHasVisibleItems = false;
            const visibleCompanies = [];

            area.companies.forEach((company, companyIndex) => {
                let companyHasVisibleItems = false;
                const visibleSubcategories = [];

                company.subcategories.forEach((subcat, subcatIndex) => {
                    const filteredRows = subcat.rows.map((row, rowIndex) => {
                        const inCategory = !catFilter || catFilter === subcat.category;

                        const tagLabels = (row.tags || []).map(tagKey => {
                            const tagInfo = tags[tagKey];
                            return tagInfo ? tagInfo.label : tagKey;
                        }).join(' ');

                        const haystack = `${row.name} ${row.notes ?? ""} ${subcat.category} ${company.company} ${area.area} ${city.city} ${tagLabels}`;
                        const matches = matchesSearch(searchTerm, haystack);

                        return { visible: inCategory && matches, row, rowIndex };
                    });

                    const visibleCount = filteredRows.filter(r => r.visible).length;
                    if (visibleCount > 0) {
                        companyHasVisibleItems = true;
                        areaHasVisibleItems = true;
                        cityHasVisibleItems = true;
                        visibleSubcategories.push({ subcat, subcatIndex, filteredRows, visibleCount });
                    }
                });

                if (companyHasVisibleItems) {
                    visibleCompanies.push({ company, companyIndex, visibleSubcategories });
                }
            });

            if (areaHasVisibleItems) {
                visibleAreas.push({ area, areaIndex, visibleCompanies });
            }
        });

        if (!cityHasVisibleItems) return;

        // Create city container
        const cityContainer = document.createElement('div');
        cityContainer.className = 'city-container';
        cityContainer.setAttribute('data-city', cityIndex);

        const isCityCollapsed = state.cityCollapsed[cityIndex] || false;
        cityContainer.innerHTML = `
            <div class="city-header">
                <h1 class="city-title">${city.city}</h1>
                <span class="city-toggle ${isCityCollapsed ? 'collapsed' : ''}">▼</span>
            </div>
            <div class="city-content ${isCityCollapsed ? 'collapsed' : ''}" style="max-height: ${isCityCollapsed ? '0' : 'none'}"></div>
        `;

        const cityHeader = cityContainer.querySelector('.city-header');
        const cityContent = cityContainer.querySelector('.city-content');

        cityHeader.addEventListener('click', () => toggleCity(cityIndex));

        // Render areas
        visibleAreas.forEach(({ area, areaIndex, visibleCompanies }) => {
            const areaContainer = document.createElement('div');
            areaContainer.className = 'area-container';
            const areaKey = `${cityIndex}:${areaIndex}`;
            areaContainer.setAttribute('data-area', areaKey);

            const isAreaCollapsed = state.areaCollapsed[areaKey] || false;
            areaContainer.innerHTML = `
                <div class="area-header">
                    <h2 class="area-title">${area.area}</h2>
                    <span class="area-toggle ${isAreaCollapsed ? 'collapsed' : ''}">▼</span>
                </div>
                <div class="area-content ${isAreaCollapsed ? 'collapsed' : ''}" style="max-height: ${isAreaCollapsed ? '0' : 'none'}"></div>
            `;

            const areaHeader = areaContainer.querySelector('.area-header');
            const areaContent = areaContainer.querySelector('.area-content');

            areaHeader.addEventListener('click', () => toggleArea(cityIndex, areaIndex));

            // Render companies
            visibleCompanies.forEach(({ company, companyIndex, visibleSubcategories }) => {
                const companyContainer = document.createElement('div');
                companyContainer.className = 'company-container';
                const companyKey = `${cityIndex}:${areaIndex}:${companyIndex}`;
                companyContainer.setAttribute('data-company', companyKey);

                const isCompanyCollapsed = state.companyCollapsed[companyKey] || false;
                companyContainer.innerHTML = `
                    <div class="company-header">
                        <h3 class="company-title">${company.company}</h3>
                        <span class="company-toggle ${isCompanyCollapsed ? 'collapsed' : ''}">▼</span>
                    </div>
                    <div class="company-content ${isCompanyCollapsed ? 'collapsed' : ''}" style="max-height: ${isCompanyCollapsed ? '0' : 'none'}"></div>
                `;

                const companyHeader = companyContainer.querySelector('.company-header');
                const companyContent = companyContainer.querySelector('.company-content');

                companyHeader.addEventListener('click', () => toggleCompany(cityIndex, areaIndex, companyIndex));

                // Render categories
                visibleSubcategories.forEach(({ subcat, subcatIndex, filteredRows, visibleCount }) => {
                    const categoryKey = `${cityIndex}:${areaIndex}:${companyIndex}:${subcatIndex}`;
                    const isCategoryCollapsed = state.categoryCollapsed[categoryKey] || false;

                    const categoryContainer = document.createElement('div');
                    categoryContainer.setAttribute('data-category', categoryKey);

                    categoryContainer.innerHTML = `
                        <div class="category">
                            <div class="category-left">
                                <h4>${subcat.category}</h4>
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
                    const tbody = categoryContainer.querySelector('tbody');
                    const catTotalCell = categoryContainer.querySelector('.catTotal');

                    categoryHeader.addEventListener('click', () => toggleCategory(cityIndex, areaIndex, companyIndex, subcatIndex));

                    filteredRows.forEach(({ visible, row, rowIndex }) => {
                        if (!visible) return;
                        const tr = document.createElement('tr');

                        const id = `${cityIndex}:${areaIndex}:${companyIndex}:${subcatIndex}:${rowIndex}`;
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
                            cityIndex,
                            areaIndex,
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

                areaContent.appendChild(companyContainer);
            });

            cityContent.appendChild(areaContainer);
        });

        itemsContainer.appendChild(cityContainer);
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

        const catName = cities[row.cityIndex].areas[row.areaIndex].companies[row.companyIndex].subcategories[row.subcatIndex].category;
        catTotals[catName] = (catTotals[catName] || 0) + sub;
    }

    const tableCatTotals = {};
    for (const ref of rowRefs) {
        const catName = cities[ref.cityIndex].areas[ref.areaIndex].companies[ref.companyIndex].subcategories[ref.subcatIndex].category;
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

    const s = cpToCoins(spentCp);
    spentPP.textContent = s.pp.toLocaleString();
    spentGP.textContent = s.gp.toLocaleString();
    spentSP.textContent = s.sp.toLocaleString();
    spentCP.textContent = s.cp.toLocaleString();
    spentCpExact.textContent = `${fmtCp(spentCp)} cp`;

    const r = cpToCoins(remain);
    remainPP.textContent = r.pp.toLocaleString();
    remainGP.textContent = r.gp.toLocaleString();
    remainSP.textContent = r.sp.toLocaleString();
    remainCP.textContent = r.cp.toLocaleString();
    remainCpExact.textContent = `${fmtCp(remain)} cp`;

    setRemainChipClasses(remain);
};

// Admin Panel Functions
const showAdminLogin = () => {
    adminLoginModal.style.display = 'block';
    adminPassword.focus();
};

const hideAdminLogin = () => {
    adminLoginModal.style.display = 'none';
    adminPassword.value = '';
    adminLoginError.textContent = '';
};

const showAdminPanel = () => {
    adminPanelModal.style.display = 'block';
    populateAdminPanel();
};

const hideAdminPanel = () => {
    adminPanelModal.style.display = 'none';
};

const populateAdminPanel = () => {
    if (window.adminManager) {
        window.adminManager.init(cities, tags);
    }
};

const adminLogin = async (e) => {
    e.preventDefault();
    const password = adminPassword.value;

    if (await verifyAdminPassword(password)) {
        isAdminLoggedIn = true;
        hideAdminLogin();
        showAdminPanel();
    } else {
        adminLoginError.textContent = 'Invalid password';
    }
};

const adminLogout = () => {
    isAdminLoggedIn = false;
    hideAdminPanel();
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
    state.cityCollapsed = {};
    state.areaCollapsed = {};
    state.companyCollapsed = {};
    state.categoryCollapsed = {};
    render();
});

// Admin events
adminBtn.addEventListener('click', showAdminLogin);
closeAdminLogin.addEventListener('click', hideAdminLogin);
closeAdminPanel.addEventListener('click', hideAdminPanel);
cancelAdminLogin.addEventListener('click', hideAdminLogin);
adminLoginForm.addEventListener('submit', adminLogin);
document.getElementById('adminLogout').addEventListener('click', adminLogout);

// Receipt events
generateReceiptBtn.addEventListener('click', generateReceipt);
closeReceiptBtn.addEventListener('click', closeReceipt);
closeReceiptBtnFooter.addEventListener('click', closeReceipt);
printReceiptBtn.addEventListener('click', printReceipt);
copyReceiptBtn.addEventListener('click', copyReceiptToClipboard);

// Modal events
receiptModal.addEventListener('click', (e) => {
    if (e.target === receiptModal) closeReceipt();
});
adminLoginModal.addEventListener('click', (e) => {
    if (e.target === adminLoginModal) hideAdminLogin();
});
adminPanelModal.addEventListener('click', (e) => {
    if (e.target === adminPanelModal) hideAdminPanel();
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (receiptModal.style.display === 'block') closeReceipt();
        if (adminLoginModal.style.display === 'block') hideAdminLogin();
        if (adminPanelModal.style.display === 'block') hideAdminPanel();
    }
});

// Admin tab switching
document.addEventListener('click', (e) => {
    if (e.target.classList.contains('admin-tab')) {
        document.querySelectorAll('.admin-tab').forEach(tab => tab.classList.remove('active'));
        document.querySelectorAll('.admin-tab-content').forEach(content => content.classList.remove('active'));

        e.target.classList.add('active');
        const tabName = e.target.dataset.tab;
        document.getElementById(tabName + 'Tab').classList.add('active');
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
        cityCollapsed: state.cityCollapsed,
        areaCollapsed: state.areaCollapsed,
        companyCollapsed: state.companyCollapsed,
        categoryCollapsed: state.categoryCollapsed,
    };
    for (const r of rowRefs) {
        const id = `${r.cityIndex}:${r.areaIndex}:${r.companyIndex}:${r.subcatIndex}:${r.rowIndex}`;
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
    state.cityCollapsed = data.cityCollapsed || {};
    state.areaCollapsed = data.areaCollapsed || {};
    state.companyCollapsed = data.companyCollapsed || {};
    state.categoryCollapsed = data.categoryCollapsed || {};
    render();

    loadBtn.textContent = "Loaded!";
    setTimeout(() => (loadBtn.textContent = "Load (local)"), 900);
});

// Init
setStartTotalBadge();
loadData();

// Make variables global for admin access
window.cities = cities;
window.tags = tags;
window.buildCategoryFilter = buildCategoryFilter;
window.render = render;
