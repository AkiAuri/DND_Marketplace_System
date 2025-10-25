// Admin functionality for managing JSON data
class AdminManager {
    constructor() {
        this.cities = [];
        this.tags = {};
        this.selectedPath = { city: null, area: null, company: null, category: null };
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Action buttons
        document.getElementById('addCity').addEventListener('click', () => this.addCity());
        document.getElementById('addArea').addEventListener('click', () => this.addArea());
        document.getElementById('addCompany').addEventListener('click', () => this.addCompany());
        document.getElementById('addCategory').addEventListener('click', () => this.addCategory());
        document.getElementById('addItem').addEventListener('click', () => this.addItem());
        document.getElementById('addTag').addEventListener('click', () => this.addTag());
        document.getElementById('saveChanges').addEventListener('click', () => this.saveChanges());
    }

    init(cities, tags) {
        this.cities = JSON.parse(JSON.stringify(cities)); // Deep copy
        this.tags = JSON.parse(JSON.stringify(tags)); // Deep copy
        this.renderAdminPanel();
    }

    renderAdminPanel() {
        this.renderHierarchy();
        this.renderDataStructure();
        this.renderTagsList();
    }

    renderHierarchy() {
        const hierarchyContainer = document.getElementById('hierarchyContainer');
        hierarchyContainer.innerHTML = '';

        this.cities.forEach((city, cityIndex) => {
            const cityDiv = this.createHierarchyItem('CITY', city.city, cityIndex, () => {
                this.selectedPath = { city: cityIndex, area: null, company: null, category: null };
                this.updateSelection();
            });

            const cityContent = document.createElement('div');
            cityContent.className = 'hierarchy-content';

            city.areas.forEach((area, areaIndex) => {
                const areaDiv = this.createHierarchyItem('AREA', area.area, `${cityIndex}-${areaIndex}`, () => {
                    this.selectedPath = { city: cityIndex, area: areaIndex, company: null, category: null };
                    this.updateSelection();
                });

                const areaContent = document.createElement('div');
                areaContent.className = 'hierarchy-content';

                area.companies.forEach((company, companyIndex) => {
                    const companyDiv = this.createHierarchyItem('COMPANY', company.company, `${cityIndex}-${areaIndex}-${companyIndex}`, () => {
                        this.selectedPath = { city: cityIndex, area: areaIndex, company: companyIndex, category: null };
                        this.updateSelection();
                    });

                    const companyContent = document.createElement('div');
                    companyContent.className = 'hierarchy-content';

                    company.subcategories.forEach((category, categoryIndex) => {
                        const categoryDiv = this.createHierarchyItem('ITEMS', category.category, `${cityIndex}-${areaIndex}-${companyIndex}-${categoryIndex}`, () => {
                            this.selectedPath = { city: cityIndex, area: areaIndex, company: companyIndex, category: categoryIndex };
                            this.updateSelection();
                        });
                        companyContent.appendChild(categoryDiv);
                    });

                    companyDiv.appendChild(companyContent);
                    areaContent.appendChild(companyDiv);
                });

                areaDiv.appendChild(areaContent);
                cityContent.appendChild(areaDiv);
            });

            cityDiv.appendChild(cityContent);
            hierarchyContainer.appendChild(cityDiv);
        });
    }

    createHierarchyItem(type, name, id, onClick) {
        const div = document.createElement('div');
        div.className = 'hierarchy-item';
        div.dataset.id = id;
        div.innerHTML = `
            <div class="hierarchy-label">
                <span class="hierarchy-type">${type}</span>
                <span class="hierarchy-name">${name}</span>
                <button class="hierarchy-add" title="Add ${this.getNextLevel(type)}">+</button>
            </div>
        `;

        div.querySelector('.hierarchy-label').addEventListener('click', onClick);
        
        const addBtn = div.querySelector('.hierarchy-add');
        addBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.handleAddClick(type, id);
        });

        return div;
    }

    getNextLevel(currentType) {
        const levels = { 'CITY': 'Area', 'AREA': 'Company', 'COMPANY': 'Category', 'ITEMS': 'Item' };
        return levels[currentType] || '';
    }

    handleAddClick(type, id) {
        const parts = id.toString().split('-').map(Number);
        
        switch(type) {
            case 'CITY':
                this.selectedPath = { city: parts[0], area: null, company: null, category: null };
                this.addArea();
                break;
            case 'AREA':
                this.selectedPath = { city: parts[0], area: parts[1], company: null, category: null };
                this.addCompany();
                break;
            case 'COMPANY':
                this.selectedPath = { city: parts[0], area: parts[1], company: parts[2], category: null };
                this.addCategory();
                break;
            case 'ITEMS':
                this.selectedPath = { city: parts[0], area: parts[1], company: parts[2], category: parts[3] };
                this.addItem();
                break;
        }
    }

    updateSelection() {
        // Remove previous selections
        document.querySelectorAll('.hierarchy-item').forEach(item => {
            item.classList.remove('selected');
        });

        // Add selection to current item
        if (this.selectedPath.city !== null) {
            let id = this.selectedPath.city.toString();
            if (this.selectedPath.area !== null) {
                id += `-${this.selectedPath.area}`;
                if (this.selectedPath.company !== null) {
                    id += `-${this.selectedPath.company}`;
                    if (this.selectedPath.category !== null) {
                        id += `-${this.selectedPath.category}`;
                    }
                }
            }
            
            const selectedItem = document.querySelector(`[data-id="${id}"]`);
            if (selectedItem) {
                selectedItem.classList.add('selected');
            }
        }

        this.updateActionButtons();
    }

    updateActionButtons() {
        const addAreaBtn = document.getElementById('addArea');
        const addCompanyBtn = document.getElementById('addCompany');
        const addCategoryBtn = document.getElementById('addCategory');
        const addItemBtn = document.getElementById('addItem');

        // Enable/disable buttons based on selection
        addAreaBtn.disabled = this.selectedPath.city === null;
        addCompanyBtn.disabled = this.selectedPath.area === null;
        addCategoryBtn.disabled = this.selectedPath.company === null;
        addItemBtn.disabled = this.selectedPath.category === null;
    }

    addCity() {
        const name = prompt('Enter city name:');
        if (name && name.trim()) {
            this.cities.push({
                city: name.trim(),
                areas: []
            });
            this.renderAdminPanel();
        }
    }

    addArea() {
        if (this.selectedPath.city === null) {
            alert('Please select a city first');
            return;
        }

        const name = prompt('Enter area name:');
        if (name && name.trim()) {
            this.cities[this.selectedPath.city].areas.push({
                area: name.trim(),
                companies: []
            });
            this.renderAdminPanel();
        }
    }

    addCompany() {
        if (this.selectedPath.area === null) {
            alert('Please select an area first');
            return;
        }

        const name = prompt('Enter company name:');
        if (name && name.trim()) {
            this.cities[this.selectedPath.city].areas[this.selectedPath.area].companies.push({
                company: name.trim(),
                subcategories: []
            });
            this.renderAdminPanel();
        }
    }

    addCategory() {
        if (this.selectedPath.company === null) {
            alert('Please select a company first');
            return;
        }

        const name = prompt('Enter category name:');
        if (name && name.trim()) {
            this.cities[this.selectedPath.city].areas[this.selectedPath.area]
                .companies[this.selectedPath.company].subcategories.push({
                category: name.trim(),
                rows: []
            });
            this.renderAdminPanel();
        }
    }

    addItem() {
        if (this.selectedPath.category === null) {
            alert('Please select a category first');
            return;
        }

        this.showItemForm();
    }

    showItemForm() {
        const formHTML = `
            <div class="item-form">
                <h3>Add New Item</h3>
                <div class="form-group">
                    <label>Item Name:</label>
                    <input type="text" id="itemName" required>
                </div>
                <div class="form-group">
                    <label>Unit Label:</label>
                    <input type="text" id="itemUnitLabel" placeholder="e.g., 5 gp + 2 gp black market fee" required>
                </div>
                <div class="form-group">
                    <label>Unit Cost (CP):</label>
                    <input type="number" id="itemUnitCp" min="0" required>
                </div>
                <div class="form-group">
                    <label>Notes:</label>
                    <textarea id="itemNotes" rows="2"></textarea>
                </div>
                <div class="form-group">
                    <label>Tags (comma-separated):</label>
                    <input type="text" id="itemTags" placeholder="weapon, tool, consumable">
                </div>
                <div class="form-actions">
                    <button id="saveItem" class="receipt-btn">Add Item</button>
                    <button id="cancelItem" class="ghost">Cancel</button>
                </div>
            </div>
        `;

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.style.display = 'block';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h2>Add Item</h2>
                    <button class="modal-close">&times;</button>
                </div>
                <div style="padding: 24px;">
                    ${formHTML}
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        modal.querySelector('.modal-close').addEventListener('click', () => {
            document.body.removeChild(modal);
        });

        modal.querySelector('#cancelItem').addEventListener('click', () => {
            document.body.removeChild(modal);
        });

        modal.querySelector('#saveItem').addEventListener('click', () => {
            const name = document.getElementById('itemName').value.trim();
            const unitLabel = document.getElementById('itemUnitLabel').value.trim();
            const unitCp = parseInt(document.getElementById('itemUnitCp').value);
            const notes = document.getElementById('itemNotes').value.trim();
            const tagsStr = document.getElementById('itemTags').value.trim();

            if (name && unitLabel && !isNaN(unitCp)) {
                const tags = tagsStr ? tagsStr.split(',').map(t => t.trim()).filter(t => t) : [];
                
                const item = {
                    name,
                    unitLabel,
                    unitCp,
                    notes,
                    tags
                };

                this.cities[this.selectedPath.city].areas[this.selectedPath.area]
                    .companies[this.selectedPath.company].subcategories[this.selectedPath.category]
                    .rows.push(item);

                this.renderAdminPanel();
                document.body.removeChild(modal);
            } else {
                alert('Please fill in all required fields');
            }
        });
    }

    addTag() {
        const key = prompt('Enter tag key (lowercase, no spaces):');
        if (!key || !key.trim()) return;

        const label = prompt('Enter tag label:');
        if (!label || !label.trim()) return;

        const description = prompt('Enter tag description:');

        this.tags[key.trim().toLowerCase()] = {
            label: label.trim(),
            description: description ? description.trim() : ''
        };

        this.renderTagsList();
    }

    renderDataStructure() {
        const dataStructure = document.getElementById('dataStructure');
        dataStructure.innerHTML = `<pre>${JSON.stringify(this.cities, null, 2)}</pre>`;
    }

    renderTagsList() {
        const tagsList = document.getElementById('adminTagsList');
        tagsList.innerHTML = `<pre>${JSON.stringify(this.tags, null, 2)}</pre>`;
    }

    saveChanges() {
        // In a real implementation, this would save to the server
        // For now, we'll update the global variables and trigger a re-render
        if (window.cities !== undefined) {
            window.cities = JSON.parse(JSON.stringify(this.cities));
        }
        if (window.tags !== undefined) {
            window.tags = JSON.parse(JSON.stringify(this.tags));
        }

        // Trigger re-render of main application
        if (typeof window.buildCategoryFilter === 'function') {
            window.buildCategoryFilter();
        }
        if (typeof window.render === 'function') {
            window.render();
        }

        alert('Changes saved! (Note: This is temporary - implement server save for persistence)');
    }

    exportData() {
        const data = {
            cities: this.cities,
            tags: this.tags
        };
        
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'marketplace-data.json';
        a.click();
        URL.revokeObjectURL(url);
    }
}

// Initialize admin manager
const adminManager = new AdminManager();

// Expose to global scope for integration
window.adminManager = adminManager;