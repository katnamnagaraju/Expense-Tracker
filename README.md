# Kharcha Expense Tracker

Kharcha (Hindi for "expense") is a fast, responsive, offline-capable expense tracker built with vanilla HTML, CSS, and JavaScript.

## Features
- **Transactions CRUD:** Add, edit, and delete income/expenses.
- **Undo Delete:** 5-second undo toast after deleting a transaction.
- **Dashboard:** Monthly summaries, budget progress, category breakdown, and a daily spend trend chart.
- **Transactions List:** Sort by date/amount, filter by date/category/type, and search by notes.
- **Budgeting:** Set a monthly budget and get visual warnings when crossing 80% and 100%.
- **Data Tools:** Export transactions to CSV, import from JSON, and reset all data.
- **Settings:** Customizable currency symbol.
- **Accessibility:** Keyboard navigable, proper focus management, semantic HTML, and respects `prefers-reduced-motion`.
- **Offline & Private:** All data is stored locally in your browser using `localStorage`.

## How to Run
Since this is a static site without a build step:
1. Simply double-click `index.html` to open it in any modern browser.
2. Alternatively, run a simple local server in this directory (e.g., `npx serve .` or `python -m http.server 8000`).

## Data Schema & Storage Versioning
Data is stored in `localStorage` under the key `expenseTracker:data`.

**Schema Version 1:**
```json
{
  "version": 1,
  "settings": {
    "currencySymbol": "₹",
    "locale": "en-IN"
  },
  "budget": {
    "amount": 0
  },
  "transactions": [
    {
      "id": "uuid-string",
      "type": "expense", // or "income"
      "amount": 1500.50,
      "category": "Food",
      "date": "2023-10-25",
      "note": "Lunch",
      "paymentMethod": "UPI",
      "createdAt": "2023-10-25T12:00:00Z",
      "updatedAt": "2023-10-25T12:00:00Z"
    }
  ]
}
```
**Migrations:**
The `storage.js` module handles reading data. If the schema changes in the future, the version number will increment, and migration logic in `migrate()` will safely transform old data structures into the new format.

## Manual Test Checklist
1. [ ] **Load App:** Open `index.html` and verify dashboard renders without console errors.
2. [ ] **Add Transaction:** Add an expense and an income. Ensure they appear in the dashboard summaries and transaction list.
3. [ ] **Edit Transaction:** Modify an existing transaction's amount or category and save. Verify updates.
4. [ ] **Delete & Undo:** Delete a transaction, wait 5 seconds (it should vanish). Delete another, click "Undo" immediately (it should be restored).
5. [ ] **Filtering/Sorting:** Go to transactions tab, try sorting by amount. Search for a specific note. Filter by "Food" category.
6. [ ] **Budget:** Set a budget in settings. Add expenses to cross 80% and 100% of the budget. Check the dashboard progress bar color.
7. [ ] **Export/Import:** Export to CSV. Export to JSON (using a test script if needed, or check localstorage). Try importing valid JSON data. Try importing invalid JSON and ensure the error modal appears safely.
8. [ ] **Accessibility:** Use the `Tab` key to navigate the dashboard. Open the "Add" modal and ensure focus is trapped. Press `Esc` to close the modal.
9. [ ] **Responsive:** Shrink the window to mobile width (375px) and verify layout stack and floating action button visibility.

## Future Improvements
- Multi-currency support with conversion rates.
- Start-of-week toggle (Monday vs Sunday).
- Recurring transactions.
- Cloud sync (optional, e.g., via Google Drive or a simple backend).
