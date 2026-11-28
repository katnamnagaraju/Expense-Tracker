/**
 * storage.js - LocalStorage management for Kharcha
 */

const STORAGE_KEY = 'expenseTracker:data';
const CURRENT_VERSION = 1;

const DEFAULT_DATA = {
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

export const DEFAULT_CATEGORIES = {
  expense: ['Food', 'Transport', 'Shopping', 'Bills', 'Entertainment', 'Health', 'Education', 'Other'],
  income: ['Salary', 'Freelance', 'Investments', 'Gift', 'Other']
};

/**
 * Migrates old data schemas to the current version
 * @param {Object} data 
 * @returns {Object} Migrated data
 */
function migrate(data) {
  if (!data) return { ...DEFAULT_DATA };
  
  let currentData = { ...data };

  // Future migrations go here
  // if (currentData.version === 1) {
  //   // migrate 1 -> 2
  //   currentData.version = 2;
  // }

  // Ensure all base structures exist
  if (!currentData.settings) currentData.settings = { ...DEFAULT_DATA.settings };
  if (!currentData.budget) currentData.budget = { ...DEFAULT_DATA.budget };
  if (!currentData.transactions) currentData.transactions = [];

  return currentData;
}

/**
 * Retrieves all data from localStorage
 * @returns {Object} Data object
 */
export function getData() {
  try {
    const rawData = localStorage.getItem(STORAGE_KEY);
    if (!rawData) {
      return { ...DEFAULT_DATA };
    }
    const parsedData = JSON.parse(rawData);
    return migrate(parsedData);
  } catch (error) {
    console.error('Data corrupted. Failed to parse localStorage.', error);
    // Return a flag indicating corruption so the UI can prompt for reset
    return { ...DEFAULT_DATA, _corrupted: true };
  }
}

/**
 * Saves all data to localStorage
 * @param {Object} data 
 */
export function saveData(data) {
  try {
    const dataToSave = { ...data, version: CURRENT_VERSION };
    delete dataToSave._corrupted; // Don't save the corrupted flag
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  } catch (error) {
    console.error('Failed to save to localStorage. Storage might be full.', error);
    alert('Failed to save data. Local storage might be full.');
  }
}

/**
 * Helper to get just the settings
 */
export function getSettings() {
  return getData().settings;
}

/**
 * Helper to save just the settings
 * @param {Object} settings 
 */
export function saveSettings(settings) {
  const data = getData();
  data.settings = { ...data.settings, ...settings };
  saveData(data);
}

/**
 * Helper to get budget
 */
export function getBudget() {
  return getData().budget.amount;
}

/**
 * Helper to save budget
 * @param {number} amount 
 */
export function saveBudget(amount) {
  const data = getData();
  data.budget.amount = Number(amount) || 0;
  saveData(data);
}

/**
 * Import full JSON payload
 * @param {string} jsonString 
 * @returns {Object} { success, error }
 */
export function importData(jsonString) {
  try {
    const parsed = JSON.parse(jsonString);
    if (typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
      return { success: false, error: 'Invalid file format. Missing transactions array.' };
    }
    
    // Validate that transactions look somewhat correct
    const validTransactions = parsed.transactions.filter(t => t.id && t.amount && t.type);
    
    if (validTransactions.length === 0 && parsed.transactions.length > 0) {
       return { success: false, error: 'No valid transactions found in file.' };
    }

    const migrated = migrate(parsed);
    saveData(migrated);
    return { success: true };
  } catch (e) {
    return { success: false, error: 'Failed to parse JSON file.' };
  }
}

/**
 * Completely clear local storage
 */
export function resetData() {
  localStorage.removeItem(STORAGE_KEY);
  return { ...DEFAULT_DATA };
}
