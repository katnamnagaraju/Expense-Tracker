/**
 * utils.js - Helper functions for Kharcha
 */

/**
 * Generates a unique ID
 * @returns {string} Unique UUID-like string
 */
export function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for older browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Sanitizes a string to prevent XSS when rendering HTML
 * @param {string} str Input string
 * @returns {string} Sanitized string
 */
export function sanitize(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Formats a number as currency
 * @param {number} amount 
 * @param {string} symbol 
 * @param {string} locale 
 * @returns {string} Formatted string
 */
export function formatCurrency(amount, symbol = '₹', locale = 'en-IN') {
  try {
    const formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${symbol}${formatter.format(amount)}`;
  } catch (e) {
    // Fallback if locale is invalid
    return `${symbol}${Number(amount).toFixed(2)}`;
  }
}

/**
 * Formats a date string (YYYY-MM-DD) to a human-readable format
 * @param {string} dateString 
 * @param {string} format 'short', 'long', 'monthYear'
 * @returns {string}
 */
export function formatDate(dateString, format = 'short') {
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
    // Default short
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateString;
  }
}

/**
 * Debounces a function call
 * @param {Function} func 
 * @param {number} delay 
 * @returns {Function}
 */
export function debounce(func, delay = 300) {
  let timeoutId;
  return function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      func.apply(this, args);
    }, delay);
  };
}

/**
 * Groups an array of objects by a specific key or function
 * @param {Array} array 
 * @param {Function|string} keyGetter 
 * @returns {Object}
 */
export function groupBy(array, keyGetter) {
  return array.reduce((acc, item) => {
    const key = typeof keyGetter === 'function' ? keyGetter(item) : item[keyGetter];
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(item);
    return acc;
  }, {});
}

/**
 * Validates a transaction object
 * @param {Object} data 
 * @returns {Object} { valid: boolean, errors: Array<string> }
 */
export function validateTransaction(data) {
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

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Converts transactions array to CSV string
 * @param {Array} transactions 
 * @returns {string}
 */
export function toCSV(transactions) {
  if (!transactions || !transactions.length) return '';
  
  const headers = ['Date', 'Type', 'Category', 'Amount', 'Note', 'Payment Method'];
  const rows = transactions.map(t => {
    return [
      t.date,
      t.type,
      t.category,
      t.amount,
      `"${(t.note || '').replace(/"/g, '""')}"`, // escape quotes in note
      t.paymentMethod || ''
    ].join(',');
  });
  
  return [headers.join(','), ...rows].join('\n');
}
