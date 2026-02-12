// Leaderboard data and state
let allData = [];
let filteredData = [];
let currentSort = { column: 'rank', ascending: true };

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    loadData();
    setupEventListeners();
});

// Load leaderboard data
async function loadData() {
    try {
        // Fetch from the CSV file in the leaderboard directory
        const response = await fetch('../leaderboard/leaderboard.csv');
        const csvText = await response.text();
        
        // Parse CSV
        allData = parseCSV(csvText);
        
        // Sort by ROC-AUC descending initially
        allData.sort((a, b) => b.roc_auc - a.roc_auc);
        
        // Add ranks
        allData.forEach((row, index) => {
            row.rank = index + 1;
        });
        
        filteredData = [...allData];
        
        updateStats();
        renderTable();
        updateLastUpdated();
        
    } catch (error) {
        console.error('Error loading data:', error);
        document.getElementById('leaderboardBody').innerHTML = 
            '<tr><td colspan="11" class="loading">Error loading leaderboard data. Please try again later.</td></tr>';
    }
}

// Parse CSV text to array of objects
function parseCSV(text) {
    const lines = text.trim().split('\n');
    const headers = lines[0].split(',');
    
    return lines.slice(1).map(line => {
        const values = line.split(',');
        const obj = {};
        
        headers.forEach((header, index) => {
            const value = values[index];
            
            // Convert numeric fields
            if (['roc_auc', 'accuracy', 'f1_score', 'precision', 'recall'].includes(header)) {
                obj[header] = parseFloat(value);
            } else if (header === 'n_samples') {
                obj[header] = parseInt(value);
            } else {
                obj[header] = value;
            }
        });
        
        return obj;
    });
}

// Setup event listeners
function setupEventListeners() {
    // Search
    document.getElementById('searchInput').addEventListener('input', applyFilters);
    
    // Filters
    document.getElementById('modelTypeFilter').addEventListener('change', applyFilters);
    document.getElementById('timeRangeFilter').addEventListener('change', applyFilters);
    document.getElementById('resetFilters').addEventListener('click', resetFilters);
    
    // Column toggles
    document.querySelectorAll('.col-toggle').forEach(checkbox => {
        checkbox.addEventListener('change', toggleColumn);
    });
    
    // Sorting
    document.querySelectorAll('th.sortable').forEach(th => {
        th.addEventListener('click', () => sortTable(th.dataset.sort));
    });
}

// Apply filters
function applyFilters() {
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    const modelType = document.getElementById('modelTypeFilter').value;
    const timeRange = document.getElementById('timeRangeFilter').value;
    
    filteredData = allData.filter(row => {
        // Search filter
        const searchMatch = 
            row.team_name.toLowerCase().includes(searchTerm) ||
            row.model_name.toLowerCase().includes(searchTerm) ||
            (row.notes && row.notes.toLowerCase().includes(searchTerm));
        
        if (!searchMatch) return false;
        
        // Model type filter
        if (modelType !== 'all' && row.model_type !== modelType) {
            return false;
        }
        
        // Time range filter
        if (timeRange !== 'all') {
            const submissionDate = new Date(row.timestamp);
            const now = new Date();
            const hoursDiff = (now - submissionDate) / (1000 * 60 * 60);
            
            if (timeRange === '24h' && hoursDiff > 24) return false;
            if (timeRange === '7d' && hoursDiff > 168) return false;
            if (timeRange === '30d' && hoursDiff > 720) return false;
        }
        
        return true;
    });
    
    updateStats();
    renderTable();
}

// Reset filters
function resetFilters() {
    document.getElementById('searchInput').value = '';
    document.getElementById('modelTypeFilter').value = 'all';
    document.getElementById('timeRangeFilter').value = 'all';
    applyFilters();
}

// Toggle column visibility
function toggleColumn(event) {
    const column = event.target.dataset.col;
    const show = event.target.checked;
    
    // Find column index
    const headers = document.querySelectorAll('th');
    let columnIndex = -1;
    
    headers.forEach((th, index) => {
        if (th.dataset.sort === column) {
            columnIndex = index;
        }
    });
    
    if (columnIndex === -1) return;
    
    // Toggle header
    headers[columnIndex].style.display = show ? '' : 'none';
    
    // Toggle cells
    document.querySelectorAll(`tbody tr`).forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells[columnIndex]) {
            cells[columnIndex].style.display = show ? '' : 'none';
        }
    });
}

// Sort table
function sortTable(column) {
    if (currentSort.column === column) {
        currentSort.ascending = !currentSort.ascending;
    } else {
        currentSort.column = column;
        currentSort.ascending = false; // Default to descending for scores
    }
    
    filteredData.sort((a, b) => {
        let aVal = a[column];
        let bVal = b[column];
        
        // Handle different data types
        if (typeof aVal === 'string') {
            aVal = aVal.toLowerCase();
            bVal = bVal.toLowerCase();
        }
        
        if (aVal < bVal) return currentSort.ascending ? -1 : 1;
        if (aVal > bVal) return currentSort.ascending ? 1 : -1;
        return 0;
    });
    
    // Re-assign ranks based on sorted order
    filteredData.forEach((row, index) => {
        row.displayRank = index + 1;
    });
    
    updateSortIcons();
    renderTable();
}

// Update sort icons
function updateSortIcons() {
    document.querySelectorAll('th.sortable').forEach(th => {
        th.classList.remove('sorted-asc', 'sorted-desc');
        if (th.dataset.sort === currentSort.column) {
            th.classList.add(currentSort.ascending ? 'sorted-asc' : 'sorted-desc');
        }
    });
}

// Render table
function renderTable() {
    const tbody = document.getElementById('leaderboardBody');
    const noResults = document.getElementById('noResults');
    const tableContainer = document.querySelector('.table-container');
    
    if (filteredData.length === 0) {
        tableContainer.style.display = 'none';
        noResults.style.display = 'block';
        return;
    }
    
    tableContainer.style.display = 'block';
    noResults.style.display = 'none';
    
    tbody.innerHTML = filteredData.map(row => {
        const displayRank = row.displayRank || row.rank;
        const rankClass = displayRank <= 3 ? `rank-${displayRank}` : '';
        
        // Model type badge
        let badgeClass = 'badge-human';
        if (row.model_type === 'llm-only') badgeClass = 'badge-llm';
        if (row.model_type === 'human+llm') badgeClass = 'badge-hybrid';
        
        // Format date
        const date = new Date(row.timestamp);
        const dateStr = date.toISOString().split('T')[0];
        
        // Column visibility
        const precisionDisplay = document.querySelector('[data-col="precision"]').checked ? '' : 'style="display: none;"';
        const recallDisplay = document.querySelector('[data-col="recall"]').checked ? '' : 'style="display: none;"';
        const notesDisplay = document.querySelector('[data-col="notes"]').checked ? '' : 'style="display: none;"';
        
        return `
            <tr>
                <td class="${rankClass}">${displayRank}</td>
                <td><strong>${row.team_name}</strong></td>
                <td><span class="badge ${badgeClass}">${row.model_type}</span></td>
                <td>${row.model_name}</td>
                <td><strong>${row.roc_auc.toFixed(6)}</strong></td>
                <td>${row.accuracy.toFixed(4)}</td>
                <td>${row.f1_score.toFixed(4)}</td>
                <td ${precisionDisplay}>${row.precision.toFixed(4)}</td>
                <td ${recallDisplay}>${row.recall.toFixed(4)}</td>
                <td>${dateStr}</td>
                <td ${notesDisplay}>${row.notes || '-'}</td>
            </tr>
        `;
    }).join('');
}

// Update statistics
function updateStats() {
    const total = filteredData.length;
    const bestScore = total > 0 ? Math.max(...filteredData.map(r => r.roc_auc)) : 0;
    const meanScore = total > 0 ? filteredData.reduce((sum, r) => sum + r.roc_auc, 0) / total : 0;
    
    const humanCount = filteredData.filter(r => r.model_type === 'human').length;
    const llmCount = filteredData.filter(r => r.model_type === 'llm-only').length;
    const hybridCount = filteredData.filter(r => r.model_type === 'human+llm').length;
    
    document.getElementById('totalSubmissions').textContent = total;
    document.getElementById('bestScore').textContent = bestScore.toFixed(6);
    document.getElementById('meanScore').textContent = meanScore.toFixed(6);
    document.getElementById('humanVsLLM').textContent = `${humanCount}H / ${llmCount}L / ${hybridCount}H+L`;
}

// Update last updated time
function updateLastUpdated() {
    if (allData.length === 0) return;
    
    const latestDate = new Date(Math.max(...allData.map(r => new Date(r.timestamp))));
    const formatted = latestDate.toLocaleString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short'
    });
    
    document.getElementById('lastUpdated').textContent = `Last updated: ${formatted}`;
}
