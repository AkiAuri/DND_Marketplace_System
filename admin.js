// Admin functionality for managing JSON data
class AdminManager {
    constructor() {
        this.cities = [];
        this.tags = {};
        this.selectedPath = { city: null, area: null, company: null, category: null };
        this.backendAvailable = false;
        this.setupEventListeners();
    }

    setupEventListeners() {
        // No button event listeners needed anymore
    }

    async init(cities, tags) {
        this.cities = JSON.parse(JSON.stringify(cities)); // Deep copy
        this.tags = JSON.parse(JSON.stringify(tags)); // Deep copy

        // Check if backend is available
        this.backendAvailable = await this.checkBackendStatus();
        if (!this.backendAvailable) {
            console.warn('Backend not available - changes will only be temporary');
        }

        this.renderAdminPanel();
    }

    async checkBackendStatus() {
        try {
            const response = await fetch('save-data.php', {
                method: 'OPTIONS'
            });
            return response.ok;
        } catch (error) {
            console.error('Backend status check failed:', error);
            return false;
        }
    }

    async getAvailableBackups() {
        try {
            const response = await fetch('get-backups.php');
            const result = await response.json();
            return result.success ? result.backups : [];
        } catch (error) {
            console.error('Failed to get backups:', error);
            return [];
        }
    }

    async showRestoreModal() {
        const backups = await this.getAvailableBackups();

        if (backups.length === 0) {
            alert('No backups available');
            return;
        }

        const backupOptions = backups.map(backup =>
            `<option value="${backup.timestamp}">${backup.display_name} (${backup.size})</option>`
        ).join('');

        const modalHTML = `
            <div class="item-form">
                <h3>Restore from Backup</h3>
                <div class="form-group">
                    <label>Select Backup:</label>
                    <select id="backupSelect" required>
                        <option value="">Choose a backup...</option>
                        ${backupOptions}
                    </select>
                </div>
                <div class="form-group">
                    <p class="backup-warning">⚠️ <strong>Warning:</strong> This will replace your current data with the selected backup. Current data will be backed up automatically.</p>
                </div>
                <div class="form-actions">
                    <button id="restoreBackup" class="receipt-btn">Restore Backup</button>
                    <button id="cancelRestore" class="ghost">Cancel</button>
                </div>
            </div>
        `;

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.style.display = 'block';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h2>Restore Backup</h2>
                    <button class="modal-close">&times;</button>
                </div>
                <div style="padding: 24px;">
                    ${modalHTML}
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        modal.querySelector('.modal-close').addEventListener('click', () => {
            document.body.removeChild(modal);
        });

        modal.querySelector('#cancelRestore').addEventListener('click', () => {
            document.body.removeChild(modal);
        });

        modal.querySelector('#restoreBackup').addEventListener('click', async () => {
            const timestamp = document.getElementById('backupSelect').value;
            if (!timestamp) {
                alert('Please select a backup to restore');
                return;
            }

            const confirmed = confirm(`Are you sure you want to restore the backup from ${timestamp}?\n\nThis action cannot be undone, but your current data will be backed up first.`);
            if (!confirmed) return;

            try {
                const restoreBtn = modal.querySelector('#restoreBackup');
                restoreBtn.textContent = 'Restoring...';
                restoreBtn.disabled = true;

                await this.restoreFromBackup(timestamp);
                document.body.removeChild(modal);

                // Reload the data and re-render
                await this.reloadData();
                alert('✅ Backup restored successfully! Page data has been refreshed.');

            } catch (error) {
                alert(`❌ Failed to restore backup: ${error.message}`);
                restoreBtn.textContent = 'Restore Backup';
                restoreBtn.disabled = false;
            }
        });
    }

    async restoreFromBackup(timestamp) {
        const response = await fetch('restore-backup.php', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                backup_timestamp: timestamp
            })
        });

        const result = await response.json();
        if (!result.success) {
            throw new Error(result.message);
        }
    }

    async reloadData() {
        try {
            const [dataResponse, tagsResponse] = await Promise.all([
                fetch('data.json?t=' + Date.now()), // Cache busting
                fetch('tags.json?t=' + Date.now())
            ]);

            this.cities = await dataResponse.json();
            this.tags = await tagsResponse.json();

            // Update global variables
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

            this.renderAdminPanel();
        } catch (error) {
            console.error('Failed to reload data:', error);
            throw error;
        }
    }

    renderAdminPanel() {
        this.renderStatusIndicator();
        this.renderDataHierarchy();
        this.renderTagsHierarchy();
        this.renderDataStructure();
        this.renderTagsList();
    }

    renderStatusIndicator() {
        const dataTab = document.getElementById('dataTab');
        const existingStatus = dataTab.querySelector('.backend-status');
        if (existingStatus) {
            existingStatus.remove();
        }

        const statusDiv = document.createElement('div');
        statusDiv.className = 'backend-status';
        statusDiv.innerHTML = `
            <div class="status-indicator ${this.backendAvailable ? 'online' : 'offline'}">
                <span class="status-dot"></span>
                <span class="status-text">
                    Backend: ${this.backendAvailable ? 'Online' : 'Offline'}
                    ${this.backendAvailable ? '' : ' (Changes will be temporary)'}
                </span>
                ${this.backendAvailable ? '<button id="restoreBtn" class="admin-action-btn restore-btn">Restore Backup</button>' : ''}
            </div>
        `;

        const firstChild = dataTab.firstElementChild;
        dataTab.insertBefore(statusDiv, firstChild.nextSibling);

        if (this.backendAvailable) {
            document.getElementById('restoreBtn').addEventListener('click', () => {
                this.showRestoreModal();
            });
        }
    }

    renderDataHierarchy() {
        const hierarchyContainer = document.getElementById('hierarchyContainer');
        hierarchyContainer.innerHTML = '';

        // Add "Add New City" button at the top
        const addCityDiv = this.createHierarchyItem('NEW', 'Add New City', 'add-city', () => {
            this.addCity();
        }, false);

        // Apply special styling
        addCityDiv.querySelector('.hierarchy-label').classList.add('add-new-item');
        addCityDiv.querySelector('.hierarchy-type').classList.add('new-type');

        hierarchyContainer.appendChild(addCityDiv);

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

                        // Show items within this category
                        const categoryContent = document.createElement('div');
                        categoryContent.className = 'hierarchy-content';

                        category.rows.forEach((item, itemIndex) => {
                            const itemDiv = this.createHierarchyItem('ITEM', item.name, `${cityIndex}-${areaIndex}-${companyIndex}-${categoryIndex}-${itemIndex}`, () => {
                                // Handle item selection if needed
                            }, false); // No add button for individual items
                            categoryContent.appendChild(itemDiv);
                        });

                        categoryDiv.appendChild(categoryContent);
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

    renderTagsHierarchy() {
        const tagsContainer = document.getElementById('tagsHierarchyContainer');
        if (!tagsContainer) return;

        tagsContainer.innerHTML = '';

        // Add "Add New Tag" button at the top
        const addTagDiv = this.createHierarchyItem('NEW', 'Add New Tag', 'add-tag', () => {
            this.addTag();
        }, false);

        // Apply special styling
        addTagDiv.querySelector('.hierarchy-label').classList.add('add-new-item');
        addTagDiv.querySelector('.hierarchy-type').classList.add('new-type');

        tagsContainer.appendChild(addTagDiv);

        // Add existing tags with + buttons for editing
        Object.entries(this.tags).forEach(([key, tag]) => {
            const tagDiv = this.createHierarchyItem('TAG', tag.label, `tag-${key}`, () => {
                // Handle tag selection if needed
            });

            // Replace the + button functionality to edit the tag
            const addBtn = tagDiv.querySelector('.hierarchy-add');
            if (addBtn) {
                addBtn.title = 'Edit Tag';
                addBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.editTag(key);
                });
            }

            // Add description below
            const description = document.createElement('div');
            description.className = 'tag-description';
            description.textContent = tag.description || 'No description';
            tagDiv.appendChild(description);

            tagsContainer.appendChild(tagDiv);
        });
    }

    // FIXED: Updated createHierarchyItem method to handle special cases
    createHierarchyItem(type, name, id, onClick, showAddButton = true) {
        const div = document.createElement('div');
        div.className = 'hierarchy-item';
        div.dataset.id = id;

        const addButtonHtml = showAddButton ? `<button class="hierarchy-add" title="Add ${this.getNextLevel(type)}">+</button>` : '';

        div.innerHTML = `
            <div class="hierarchy-label">
                <span class="hierarchy-type">${type}</span>
                <span class="hierarchy-name">${name}</span>
                ${addButtonHtml}
            </div>
        `;

        // Always add the onClick handler to the label
        const label = div.querySelector('.hierarchy-label');
        if (onClick) {
            label.addEventListener('click', onClick);
        }

        if (showAddButton) {
            const addBtn = div.querySelector('.hierarchy-add');
            if (addBtn) {
                addBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.handleAddClick(type, id);
                });
            }
        }

        return div;
    }

    getNextLevel(currentType) {
        const levels = { 'CITY': 'Area', 'AREA': 'Company', 'COMPANY': 'Category', 'ITEMS': 'Item', 'TAG': 'Tag' };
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

        this.renderAdminPanel();
    }

    editTag(key) {
        const tag = this.tags[key];
        if (!tag) return;

        const newLabel = prompt('Enter tag label:', tag.label);
        if (!newLabel || !newLabel.trim()) return;

        const newDescription = prompt('Enter tag description:', tag.description || '');

        this.tags[key] = {
            label: newLabel.trim(),
            description: newDescription ? newDescription.trim() : ''
        };

        this.renderAdminPanel();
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

    renderDataStructure() {
        const dataStructure = document.getElementById('dataStructure');
        dataStructure.innerHTML = `<pre>${JSON.stringify(this.cities, null, 2)}</pre>`;
    }

    renderTagsList() {
        const tagsList = document.getElementById('adminTagsList');
        tagsList.innerHTML = `<pre>${JSON.stringify(this.tags, null, 2)}</pre>`;
    }

    async saveChanges() {
        if (!this.backendAvailable) {
            // Fallback for offline mode
            if (window.cities !== undefined) {
                window.cities = JSON.parse(JSON.stringify(this.cities));
            }
            if (window.tags !== undefined) {
                window.tags = JSON.parse(JSON.stringify(this.tags));
            }

            if (typeof window.buildCategoryFilter === 'function') {
                window.buildCategoryFilter();
            }
            if (typeof window.render === 'function') {
                window.render();
            }

            alert('⚠️ Backend offline - changes applied locally only!\n\nChanges will be lost on page refresh. Please check your server connection.');
            return;
        }

        try {
            // Show loading state
            const saveButton = document.getElementById('saveChanges');
            const originalText = saveButton.textContent;
            saveButton.textContent = 'Saving...';
            saveButton.disabled = true;

            const response = await fetch('save-data.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    cities: this.cities,
                    tags: this.tags
                })
            });

            const result = await response.json();

            if (result.success) {
                // Update global variables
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

                alert(`✅ Changes saved successfully!\n\nTimestamp: ${result.timestamp}\nBackup created: ${result.backup_created}`);
            } else {
                throw new Error(result.message);
            }
        } catch (error) {
            console.error('Error saving changes:', error);
            alert(`❌ Failed to save changes:\n\n${error.message}\n\nPlease try again or check the console for details.`);
        } finally {
            // Reset button state
            const saveButton = document.getElementById('saveChanges');
            saveButton.textContent = 'Save Changes';
            saveButton.disabled = false;
        }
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