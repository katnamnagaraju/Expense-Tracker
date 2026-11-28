/**
 * app.js - Kharcha Expense Tracker (Self-contained, no modules)
 * 
 * Combines utils.js, storage.js, and app logic into a single file
 * so the app works when opened directly from the filesystem (file://).
 */

// ============================================================================
//  UTILS
// ============================================================================

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function sanitize(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatCurrency(amount, symbol, locale) {
  symbol = symbol || '₹';
  locale = locale || 'en-IN';
  try {
    const formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return symbol + formatter.format(amount);
  } catch (e) {
    return symbol + Number(amount).toFixed(2);
  }
}

function formatDate(dateString, format) {
  format = format || 'short';
  if (!dateString) return '';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    if (format === 'monthYear') {
      return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long' });
    }
    if (format === 'long') {
      return date.toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
    }
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateString;
  }
}

function debounce(func, delay) {
  delay = delay || 300;
  let timeoutId;
  return function () {
    const context = this;
    const args = arguments;
    clearTimeout(timeoutId);
    timeoutId = setTimeout(function() {
      func.apply(context, args);
    }, delay);
  };
}

function groupBy(array, keyGetter) {
  return array.reduce(function(acc, item) {
    const key = typeof keyGetter === 'function' ? keyGetter(item) : item[keyGetter];
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(item);
    return acc;
  }, {});
}

function validateTransaction(data) {
  const errors = [];
  if (!data.type || !['income', 'expense'].includes(data.type)) {
    errors.push('Invalid transaction type');
  }
  if (!data.amount || isNaN(data.amount) || Number(data.amount) <= 0) {
    errors.push('Amount must be a positive number');
  }
  if (!data.category || data.category.trim() === '') {
    errors.push('Category is required');
  }
  if (!data.date || isNaN(new Date(data.date).getTime())) {
    errors.push('Valid date is required');
  }
  return { valid: errors.length === 0, errors: errors };
}

function toCSV(transactions) {
  if (!transactions || !transactions.length) return '';
  const headers = ['Date', 'Type', 'Category', 'Amount', 'Note', 'Payment Method'];
  const rows = transactions.map(function(t) {
    return [
      t.date,
      t.type,
      t.category,
      t.amount,
      '"' + (t.note || '').replace(/"/g, '""') + '"',
      t.paymentMethod || ''
    ].join(',');
  });
  return [headers.join(',')].concat(rows).join('\n');
}

// ============================================================================
//  STORAGE
// ============================================================================

var STORAGE_KEY = 'expenseTracker:data';
var CURRENT_VERSION = 1;

var DEFAULT_DATA = {
  version: CURRENT_VERSION,
  settings: {
    currencySymbol: '₹',
    locale: 'en-IN'
  },
  budget: {
    amount: 0
  },
  transactions: []
};

var DEFAULT_CATEGORIES = {
  expense: ['Food', 'Transport', 'Shopping', 'Bills', 'Entertainment', 'Health', 'Education', 'Other'],
  income: ['Salary', 'Freelance', 'Investments', 'Gift', 'Other']
};

function migrate(data) {
  if (!data) return Object.assign({}, DEFAULT_DATA);
  var currentData = Object.assign({}, data);
  if (!currentData.settings) currentData.settings = Object.assign({}, DEFAULT_DATA.settings);
  if (!currentData.budget) currentData.budget = Object.assign({}, DEFAULT_DATA.budget);
  if (!currentData.transactions) currentData.transactions = [];
  return currentData;
}

function getData() {
  try {
    var rawData = localStorage.getItem(STORAGE_KEY);
    if (!rawData) {
      return Object.assign({}, DEFAULT_DATA, { transactions: [] });
    }
    var parsedData = JSON.parse(rawData);
    return migrate(parsedData);
  } catch (error) {
    console.error('Data corrupted. Failed to parse localStorage.', error);
    return Object.assign({}, DEFAULT_DATA, { transactions: [], _corrupted: true });
  }
}

function saveData(data) {
  try {
    var dataToSave = Object.assign({}, data, { version: CURRENT_VERSION });
    delete dataToSave._corrupted;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  } catch (error) {
    console.error('Failed to save to localStorage. Storage might be full.', error);
    alert('Failed to save data. Local storage might be full.');
  }
}

function getSettings() {
  return getData().settings;
}

function saveSettings(settings) {
  var data = getData();
  data.settings = Object.assign({}, data.settings, settings);
  saveData(data);
}

function getBudget() {
  return getData().budget.amount;
}

function saveBudget(amount) {
  var data = getData();
  data.budget.amount = Number(amount) || 0;
  saveData(data);
}

function importDataFromJson(jsonString) {
  try {
    var parsed = JSON.parse(jsonString);
    if (typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
      return { success: false, error: 'Invalid file format. Missing transactions array.' };
    }
    var validTransactions = parsed.transactions.filter(function(t) { return t.id && t.amount && t.type; });
    if (validTransactions.length === 0 && parsed.transactions.length > 0) {
      return { success: false, error: 'No valid transactions found in file.' };
    }
    var migrated = migrate(parsed);
    saveData(migrated);
    return { success: true };
  } catch (e) {
    return { success: false, error: 'Failed to parse JSON file.' };
  }
}

function resetData() {
  localStorage.removeItem(STORAGE_KEY);
  return Object.assign({}, DEFAULT_DATA, { transactions: [] });
}

// ============================================================================
//  APP
// ============================================================================

var appData = null;
var currentEditingId = null;

var els = {};

function cacheElements() {
  els.navTabs = document.querySelectorAll('.nav-tab');
  els.views = document.querySelectorAll('.view');

  // Dashboard
  els.dashIncome = document.getElementById('dash-income');
  els.dashExpense = document.getElementById('dash-expense');
  els.dashNet = document.getElementById('dash-net');
  els.catBreakdown = document.getElementById('category-breakdown');
  els.chartContainer = document.getElementById('trend-chart-container');

  // Budget
  els.editBudgetBtn = document.getElementById('edit-budget-btn');
  els.budgetSpent = document.getElementById('budget-spent');
  els.budgetTotal = document.getElementById('budget-total');
  els.budgetProgressFill = document.getElementById('budget-progress-fill');
  els.budgetMsg = document.getElementById('budget-msg');

  // Transactions View
  els.txList = document.getElementById('transactions-list');
  els.txEmpty = document.getElementById('transactions-empty');
  els.emptyAddBtn = document.getElementById('empty-add-btn');
  els.filterSearch = document.getElementById('filter-search');
  els.filterType = document.getElementById('filter-type');
  els.filterCategory = document.getElementById('filter-category');
  els.sortBy = document.getElementById('sort-by');

  // Modals
  els.txModal = document.getElementById('transaction-modal');
  els.txForm = document.getElementById('transaction-form');
  els.modalTitle = document.getElementById('modal-title');
  els.closeModalBtn = document.getElementById('close-modal-btn');
  els.cancelTxBtn = document.getElementById('cancel-tx-btn');
  els.deleteTxBtn = document.getElementById('delete-tx-btn');

  els.budgetModal = document.getElementById('budget-modal');
  els.budgetForm = document.getElementById('budget-form');
  els.budgetInput = document.getElementById('budget-input');
  els.cancelBudgetBtn = document.getElementById('cancel-budget-btn');

  els.resetModal = document.getElementById('reset-modal');
  els.confirmResetBtn = document.getElementById('confirm-reset-btn');
  els.cancelResetBtn = document.getElementById('cancel-reset-btn');

  // Form Inputs
  els.txId = document.getElementById('tx-id');
  els.txTypeRadios = document.getElementsByName('tx-type');
  els.txAmount = document.getElementById('tx-amount');
  els.txDate = document.getElementById('tx-date');
  els.txCategory = document.getElementById('tx-category');
  els.txNote = document.getElementById('tx-note');
  els.txPayment = document.getElementById('tx-payment');
  els.formCurrencyPrefix = document.getElementById('form-currency-prefix');

  // Form Errors
  els.errorAmount = document.getElementById('tx-amount-error');
  els.errorDate = document.getElementById('tx-date-error');
  els.errorCategory = document.getElementById('tx-category-error');

  // Settings
  els.settingCurrency = document.getElementById('setting-currency');
  els.settingLocale = document.getElementById('setting-locale');
  els.saveSettingsBtn = document.getElementById('save-settings-btn');
  els.btnExportCsv = document.getElementById('btn-export-csv');
  els.btnExportJson = document.getElementById('btn-export-json');
  els.btnImportJson = document.getElementById('btn-import-json');
  els.btnResetData = document.getElementById('btn-reset-data');

  // Global buttons
  els.headerAddBtn = document.getElementById('header-add-btn');
  els.mobileAddBtn = document.getElementById('mobile-add-btn');

  els.toastContainer = document.getElementById('toast-container');
}

// --- Initialization ---
function init() {
  cacheElements();
  appData = getData();

  if (appData._corrupted) {
    showToast('Data corrupted. Please Reset Data in Settings.', 'error');
  }

  setupEventListeners();
  applySettings();
  renderAll();
}

function setupEventListeners() {
  // Nav
  els.navTabs.forEach(function(tab) {
    tab.addEventListener('click', function(e) { switchView(e.target.dataset.view); });
  });

  // Add Button
  els.headerAddBtn.addEventListener('click', openAddModal);
  els.mobileAddBtn.addEventListener('click', openAddModal);
  els.emptyAddBtn.addEventListener('click', openAddModal);

  // Transaction Modal
  els.closeModalBtn.addEventListener('click', closeTxModal);
  els.cancelTxBtn.addEventListener('click', closeTxModal);
  els.txForm.addEventListener('submit', handleTxSubmit);
  els.deleteTxBtn.addEventListener('click', handleTxDelete);

  // Category dropdown logic
  Array.from(els.txTypeRadios).forEach(function(radio) {
    radio.addEventListener('change', populateFormCategories);
  });

  // Budget Modal
  els.editBudgetBtn.addEventListener('click', openBudgetModal);
  els.cancelBudgetBtn.addEventListener('click', function() { els.budgetModal.close(); });
  els.budgetForm.addEventListener('submit', handleBudgetSubmit);

  // Filters
  els.filterSearch.addEventListener('input', debounce(renderTransactionsList, 300));
  els.filterType.addEventListener('change', function() {
    populateFilterCategories();
    renderTransactionsList();
  });
  els.filterCategory.addEventListener('change', renderTransactionsList);
  els.sortBy.addEventListener('change', renderTransactionsList);

  // Settings
  els.saveSettingsBtn.addEventListener('click', handleSaveSettings);
  els.btnExportCsv.addEventListener('click', handleExportCsv);
  els.btnExportJson.addEventListener('click', handleExportJson);
  els.btnImportJson.addEventListener('change', handleImportJson);

  els.btnResetData.addEventListener('click', function() { els.resetModal.showModal(); });
  els.cancelResetBtn.addEventListener('click', function() { els.resetModal.close(); });
  els.confirmResetBtn.addEventListener('click', handleResetData);

  // Close modals on clicking outside
  [els.txModal, els.budgetModal, els.resetModal].forEach(function(modal) {
    modal.addEventListener('click', function(e) {
      var rect = modal.getBoundingClientRect();
      var inDialog = (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom);
      if (!inDialog) modal.close();
    });
  });
}

// --- View Management ---
function switchView(viewId) {
  els.views.forEach(function(view) {
    if (view.id === 'view-' + viewId) {
      view.hidden = false;
      view.classList.add('active-view');
    } else {
      view.hidden = true;
      view.classList.remove('active-view');
    }
  });

  els.navTabs.forEach(function(tab) {
    if (tab.dataset.view === viewId) {
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
    } else {
      tab.classList.remove('active');
      tab.setAttribute('aria-selected', 'false');
    }
  });

  if (viewId === 'dashboard') renderDashboard();
  if (viewId === 'transactions') renderTransactionsList();
}

function renderAll() {
  populateFilterCategories();
  renderDashboard();
  renderTransactionsList();
}

// --- Data & Formatting Helpers ---
function formatAmt(num) {
  return formatCurrency(num, appData.settings.currencySymbol, appData.settings.locale);
}

function getCurrentMonthTransactions() {
  var now = new Date();
  var currentMonth = now.getMonth();
  var currentYear = now.getFullYear();

  return appData.transactions.filter(function(t) {
    var d = new Date(t.date);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  });
}

// --- Dashboard ---
function renderDashboard() {
  var currentMonthTx = getCurrentMonthTransactions();

  var income = 0;
  var expense = 0;

  currentMonthTx.forEach(function(t) {
    if (t.type === 'income') income += Number(t.amount);
    if (t.type === 'expense') expense += Number(t.amount);
  });

  var net = income - expense;

  els.dashIncome.textContent = formatAmt(income);
  els.dashExpense.textContent = formatAmt(expense);
  els.dashNet.textContent = formatAmt(net);

  // Style net balance
  els.dashNet.className = 'amount ' + (net >= 0 ? 'positive' : 'negative');

  renderBudget(expense);
  renderCategoryBreakdown(currentMonthTx.filter(function(t) { return t.type === 'expense'; }), expense);
  renderTrendChart(currentMonthTx);
}

function renderBudget(totalExpense) {
  var budget = appData.budget.amount;
  if (budget <= 0) {
    els.budgetTotal.textContent = 'Not set';
    els.budgetSpent.textContent = formatAmt(totalExpense);
    els.budgetProgressFill.style.width = '0%';
    els.budgetMsg.textContent = 'Click Edit to set a budget.';
    els.budgetMsg.className = 'budget-msg muted';
    return;
  }

  els.budgetTotal.textContent = formatAmt(budget);
  els.budgetSpent.textContent = formatAmt(totalExpense);

  var pct = Math.min((totalExpense / budget) * 100, 100);
  els.budgetProgressFill.style.width = pct + '%';

  els.budgetProgressFill.className = 'progress-fill';
  els.budgetMsg.className = 'budget-msg';

  if (pct >= 100) {
    els.budgetProgressFill.classList.add('danger');
    els.budgetMsg.textContent = "You've exceeded your monthly budget!";
    els.budgetMsg.classList.add('danger');
  } else if (pct >= 80) {
    els.budgetProgressFill.classList.add('warning');
    els.budgetMsg.textContent = "You are nearing your budget limit.";
    els.budgetMsg.classList.add('warning');
  } else {
    els.budgetMsg.textContent = "Looking good!";
    els.budgetMsg.classList.add('muted');
  }
}

function renderCategoryBreakdown(expenseTx, totalExpense) {
  els.catBreakdown.innerHTML = '';

  if (expenseTx.length === 0 || totalExpense === 0) {
    els.catBreakdown.innerHTML = '<div class="empty-state">No expenses this month</div>';
    return;
  }

  var grouped = groupBy(expenseTx, 'category');
  var catTotals = Object.keys(grouped).map(function(cat) {
    return {
      category: cat,
      total: grouped[cat].reduce(function(sum, t) { return sum + Number(t.amount); }, 0)
    };
  }).sort(function(a, b) { return b.total - a.total; });

  // Take top 5, group rest as "Other"
  var top = catTotals.slice(0, 5);
  var others = catTotals.slice(5);
  if (others.length > 0) {
    var otherTotal = others.reduce(function(sum, c) { return sum + c.total; }, 0);
    top.push({ category: 'Other', total: otherTotal });
  }

  top.forEach(function(cat) {
    var pct = (cat.total / totalExpense) * 100;
    var item = document.createElement('div');
    item.className = 'category-item';
    item.innerHTML =
      '<div class="cat-header">' +
        '<span>' + sanitize(cat.category) + '</span>' +
        '<span class="monospace">' + formatAmt(cat.total) + '</span>' +
      '</div>' +
      '<div class="cat-bar-bg" aria-hidden="true">' +
        '<div class="cat-bar-fill" style="width: ' + pct + '%"></div>' +
      '</div>';
    els.catBreakdown.appendChild(item);
  });
}

function renderTrendChart(monthTx) {
  els.chartContainer.innerHTML = '';
  if (monthTx.length === 0) {
    els.chartContainer.innerHTML = '<div class="empty-state">No data to display</div>';
    return;
  }

  var expenseTx = monthTx.filter(function(t) { return t.type === 'expense'; });
  if (expenseTx.length === 0) {
    els.chartContainer.innerHTML = '<div class="empty-state">No expenses to chart</div>';
    return;
  }

  var now = new Date();
  var daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  var dailyTotals = [];
  for (var i = 0; i < daysInMonth; i++) dailyTotals.push(0);

  expenseTx.forEach(function(t) {
    var day = new Date(t.date).getDate() - 1;
    if (day >= 0 && day < daysInMonth) {
      dailyTotals[day] += Number(t.amount);
    }
  });

  // Cumulative
  var cumulativeTotals = [];
  var currentTotal = 0;
  var currentDay = now.getDate();

  for (var j = 0; j < currentDay; j++) {
    currentTotal += dailyTotals[j];
    cumulativeTotals.push(currentTotal);
  }

  // Draw SVG
  var svgNS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(svgNS, "svg");

  var width = els.chartContainer.clientWidth || 600;
  var height = 250;
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.setAttribute("preserveAspectRatio", "none");

  var maxVal = Math.max.apply(null, cumulativeTotals.concat([100]));
  var padding = { top: 20, right: 20, bottom: 30, left: 50 };

  var innerWidth = width - padding.left - padding.right;
  var innerHeight = height - padding.top - padding.bottom;

  // Grid lines
  var gridGroup = document.createElementNS(svgNS, "g");
  gridGroup.setAttribute("class", "chart-grid");
  for (var gi = 0; gi <= 4; gi++) {
    var gy = padding.top + (innerHeight * (gi / 4));
    var gline = document.createElementNS(svgNS, "line");
    gline.setAttribute("x1", padding.left);
    gline.setAttribute("y1", gy);
    gline.setAttribute("x2", width - padding.right);
    gline.setAttribute("y2", gy);
    gridGroup.appendChild(gline);
  }
  svg.appendChild(gridGroup);

  // Line & Area
  var points = cumulativeTotals.map(function(val, idx) {
    var x = padding.left + (idx / Math.max(1, currentDay - 1)) * innerWidth;
    var y = padding.top + innerHeight - ((val / maxVal) * innerHeight);
    return x + "," + y;
  });

  if (points.length > 1) {
    var areaPath = document.createElementNS(svgNS, "polygon");
    areaPath.setAttribute("class", "chart-area");
    var areaPoints = [
      padding.left + "," + (padding.top + innerHeight)
    ].concat(points).concat([
      (padding.left + innerWidth) + "," + (padding.top + innerHeight)
    ]).join(" ");
    areaPath.setAttribute("points", areaPoints);
    svg.appendChild(areaPath);

    var linePath = document.createElementNS(svgNS, "polyline");
    linePath.setAttribute("class", "chart-line");
    linePath.setAttribute("points", points.join(" "));
    svg.appendChild(linePath);
  }

  // Y-Axis labels
  var axisGroup = document.createElementNS(svgNS, "g");
  axisGroup.setAttribute("class", "chart-axis");
  var yLabels = [maxVal, maxVal / 2, 0];
  yLabels.forEach(function(val, li) {
    var text = document.createElementNS(svgNS, "text");
    text.setAttribute("x", padding.left - 5);
    text.setAttribute("y", padding.top + (innerHeight * (li / 2)) + 4);
    text.setAttribute("text-anchor", "end");
    var labelVal = val;
    if (val >= 1000) labelVal = (val / 1000).toFixed(1) + 'k';
    text.textContent = labelVal;
    axisGroup.appendChild(text);
  });
  svg.appendChild(axisGroup);

  els.chartContainer.appendChild(svg);
}

// --- Transactions List ---
function populateFilterCategories() {
  var type = els.filterType.value;
  var cats = [];
  if (type === 'expense') cats = DEFAULT_CATEGORIES.expense;
  else if (type === 'income') cats = DEFAULT_CATEGORIES.income;
  else {
    var allCats = DEFAULT_CATEGORIES.expense.concat(DEFAULT_CATEGORIES.income);
    cats = allCats.filter(function(c, i) { return allCats.indexOf(c) === i; });
  }

  els.filterCategory.innerHTML = '<option value="all">All Categories</option>';
  cats.slice().sort().forEach(function(c) {
    els.filterCategory.innerHTML += '<option value="' + c + '">' + c + '</option>';
  });
}

function renderTransactionsList() {
  var search = els.filterSearch.value.toLowerCase();
  var type = els.filterType.value;
  var category = els.filterCategory.value;
  var sort = els.sortBy.value;

  var filtered = appData.transactions.filter(function(t) {
    if (type !== 'all' && t.type !== type) return false;
    if (category !== 'all' && t.category !== category) return false;
    if (search && !(t.note && t.note.toLowerCase().indexOf(search) !== -1)) return false;
    return true;
  });

  // Sort
  filtered.sort(function(a, b) {
    if (sort === 'date-desc') return new Date(b.date) - new Date(a.date);
    if (sort === 'date-asc') return new Date(a.date) - new Date(b.date);
    if (sort === 'amount-desc') return b.amount - a.amount;
    if (sort === 'amount-asc') return a.amount - b.amount;
    return 0;
  });

  els.txList.innerHTML = '';

  if (filtered.length === 0) {
    els.txEmpty.hidden = false;
    return;
  }

  els.txEmpty.hidden = true;

  // Group by date
  var grouped = groupBy(filtered, 'date');
  var sortedDates = Object.keys(grouped).sort(function(a, b) {
    if (sort.indexOf('date-asc') === 0) return new Date(a) - new Date(b);
    return new Date(b) - new Date(a);
  });

  var df = new Intl.DateTimeFormat(appData.settings.locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  sortedDates.forEach(function(dateStr) {
    var txs = grouped[dateStr];

    // Subtotal
    var subtotal = 0;
    txs.forEach(function(t) {
      subtotal += (t.type === 'income' ? Number(t.amount) : -Number(t.amount));
    });

    var groupEl = document.createElement('div');
    groupEl.className = 'tx-group';

    // Header
    var header = document.createElement('div');
    header.className = 'tx-group-header';
    header.innerHTML =
      '<span>' + df.format(new Date(dateStr)) + '</span>' +
      '<span class="monospace ' + (subtotal >= 0 ? 'positive' : '') + '">' + formatAmt(subtotal) + '</span>';
    groupEl.appendChild(header);

    // Items
    txs.forEach(function(t) {
      var item = document.createElement('div');
      item.className = 'tx-item';
      item.dataset.id = t.id;
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      item.setAttribute('aria-label', 'Edit transaction: ' + t.category + ', ' + formatAmt(t.amount));

      var iconType = t.type === 'expense'
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m18 15-6-6-6 6"/></svg>';

      item.innerHTML =
        '<div class="tx-main">' +
          '<div class="tx-icon ' + t.type + '">' + iconType + '</div>' +
          '<div class="tx-details">' +
            '<span class="tx-cat">' + sanitize(t.category) + '</span>' +
            (t.note ? '<span class="tx-note">' + sanitize(t.note) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="tx-amount ' + (t.type === 'income' ? 'positive' : '') + '">' +
          (t.type === 'income' ? '+' : '-') + formatAmt(t.amount) +
        '</div>';

      item.addEventListener('click', (function(id) {
        return function() { openEditModal(id); };
      })(t.id));
      item.addEventListener('keydown', (function(id) {
        return function(e) { if (e.key === 'Enter') openEditModal(id); };
      })(t.id));

      groupEl.appendChild(item);
    });

    els.txList.appendChild(groupEl);
  });
}


// --- Forms & Modals ---
function clearFormErrors() {
  els.errorAmount.textContent = '';
  els.errorDate.textContent = '';
  els.errorCategory.textContent = '';
  els.txAmount.classList.remove('error');
  els.txDate.classList.remove('error');
  els.txCategory.classList.remove('error');
}

function populateFormCategories() {
  var type = Array.from(els.txTypeRadios).find(function(r) { return r.checked; }).value;
  var cats = type === 'expense' ? DEFAULT_CATEGORIES.expense : DEFAULT_CATEGORIES.income;

  var currentVal = els.txCategory.value;

  els.txCategory.innerHTML = '<option value="" disabled selected>Select...</option>';
  cats.slice().sort().forEach(function(c) {
    els.txCategory.innerHTML += '<option value="' + c + '">' + c + '</option>';
  });

  if (cats.indexOf(currentVal) !== -1) {
    els.txCategory.value = currentVal;
  }
}

function openAddModal() {
  currentEditingId = null;
  els.modalTitle.textContent = 'Add Transaction';
  els.deleteTxBtn.hidden = true;
  els.txForm.reset();
  els.txId.value = '';
  els.txDate.value = new Date().toISOString().split('T')[0];
  populateFormCategories();
  clearFormErrors();
  els.formCurrencyPrefix.textContent = appData.settings.currencySymbol;

  els.txModal.showModal();
}

function openEditModal(id) {
  var tx = appData.transactions.find(function(t) { return t.id === id; });
  if (!tx) return;

  currentEditingId = id;
  els.modalTitle.textContent = 'Edit Transaction';
  els.deleteTxBtn.hidden = false;
  clearFormErrors();

  els.txId.value = tx.id;
  Array.from(els.txTypeRadios).forEach(function(r) { r.checked = (r.value === tx.type); });
  populateFormCategories();

  els.txAmount.value = tx.amount;
  els.txDate.value = tx.date;
  els.txCategory.value = tx.category;
  els.txNote.value = tx.note || '';
  els.txPayment.value = tx.paymentMethod || '';
  els.formCurrencyPrefix.textContent = appData.settings.currencySymbol;

  els.txModal.showModal();
}

function closeTxModal() {
  els.txModal.close();
}

function handleTxSubmit(e) {
  e.preventDefault();
  clearFormErrors();

  var type = Array.from(els.txTypeRadios).find(function(r) { return r.checked; }).value;

  var txData = {
    id: els.txId.value || generateId(),
    type: type,
    amount: parseFloat(els.txAmount.value),
    category: els.txCategory.value,
    date: els.txDate.value,
    note: els.txNote.value.trim(),
    paymentMethod: els.txPayment.value.trim(),
    createdAt: currentEditingId ? appData.transactions.find(function(t) { return t.id === currentEditingId; }).createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  var validation = validateTransaction(txData);
  if (!validation.valid) {
    validation.errors.forEach(function(err) {
      if (err.indexOf('Amount') !== -1) { els.errorAmount.textContent = err; els.txAmount.classList.add('error'); }
      if (err.indexOf('date') !== -1) { els.errorDate.textContent = err; els.txDate.classList.add('error'); }
      if (err.indexOf('Category') !== -1) { els.errorCategory.textContent = err; els.txCategory.classList.add('error'); }
    });
    return;
  }

  if (currentEditingId) {
    var idx = appData.transactions.findIndex(function(t) { return t.id === currentEditingId; });
    if (idx > -1) appData.transactions[idx] = txData;
    showToast('Transaction updated');
  } else {
    appData.transactions.push(txData);
    showToast('Transaction added');
  }

  saveData(appData);
  renderAll();
  closeTxModal();
}

// --- Delete & Undo Logic ---
var undoTimeoutId = null;
var pendingDeletedTx = null;

function handleTxDelete() {
  if (!currentEditingId) return;

  var idx = appData.transactions.findIndex(function(t) { return t.id === currentEditingId; });
  if (idx > -1) {
    pendingDeletedTx = Object.assign({}, appData.transactions[idx]);
    appData.transactions.splice(idx, 1);
    saveData(appData);
    renderAll();
    closeTxModal();

    showUndoToast('Transaction deleted');
  }
}

function showUndoToast(msg) {
  clearTimeout(undoTimeoutId);
  els.toastContainer.innerHTML = '';

  var toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML =
    '<span>' + msg + '</span>' +
    '<button class="toast-undo">Undo</button>';

  var undoBtn = toast.querySelector('.toast-undo');
  undoBtn.addEventListener('click', function() {
    if (pendingDeletedTx) {
      appData.transactions.push(pendingDeletedTx);
      saveData(appData);
      renderAll();
      toast.remove();
      showToast('Action undone');
      pendingDeletedTx = null;
    }
  });

  els.toastContainer.appendChild(toast);

  undoTimeoutId = setTimeout(function() {
    toast.remove();
    pendingDeletedTx = null;
  }, 5000);
}

function showToast(msg, type) {
  type = type || 'info';
  var toast = document.createElement('div');
  toast.className = 'toast';
  if (type === 'error') toast.style.borderLeft = '4px solid var(--color-error)';
  toast.innerHTML = '<span>' + msg + '</span>';
  els.toastContainer.appendChild(toast);
  setTimeout(function() { toast.remove(); }, 3000);
}

// --- Budget ---
function openBudgetModal() {
  els.budgetInput.value = appData.budget.amount;
  els.budgetModal.showModal();
}

function handleBudgetSubmit(e) {
  e.preventDefault();
  var amt = parseFloat(els.budgetInput.value) || 0;
  appData.budget.amount = amt;
  saveData(appData);
  renderDashboard();
  els.budgetModal.close();
}

// --- Settings & Data Tools ---
function applySettings() {
  els.settingCurrency.value = appData.settings.currencySymbol;
  els.settingLocale.value = appData.settings.locale;
}

function handleSaveSettings() {
  appData.settings.currencySymbol = els.settingCurrency.value.trim() || '₹';
  appData.settings.locale = els.settingLocale.value;
  saveData(appData);
  showToast('Settings saved');
  renderAll();
}

function handleExportCsv() {
  var csv = toCSV(appData.transactions);
  if (!csv) return showToast('No transactions to export');

  var blob = new Blob([csv], { type: 'text/csv' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'kharcha_export_' + new Date().toISOString().split('T')[0] + '.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function handleExportJson() {
  var jsonStr = JSON.stringify(appData, null, 2);
  var blob = new Blob([jsonStr], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'kharcha_backup_' + new Date().toISOString().split('T')[0] + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

function handleImportJson(e) {
  var file = e.target.files[0];
  if (!file) return;

  var reader = new FileReader();
  reader.onload = function(ev) {
    var result = importDataFromJson(ev.target.result);
    if (result.success) {
      appData = getData();
      renderAll();
      showToast('Data imported successfully');
    } else {
      showToast('Import failed: ' + result.error, 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function handleResetData() {
  appData = resetData();
  applySettings();
  renderAll();
  els.resetModal.close();
  showToast('All data has been reset');
}

// Boot
document.addEventListener('DOMContentLoaded', init);
