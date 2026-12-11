# 💰 Expense Tracker

A responsive expense tracking web application built with HTML, CSS, and vanilla JavaScript.

## 🚀 Live Demo

Coming soon.

## 📌 About the Project

Expense Tracker allows users to record and manage their daily expenses directly in the browser.

Users can add, edit, delete, search, filter, and sort expenses. Expense data is stored in the browser using Local Storage, so the data remains available after refreshing the page.

## ✨ Features

- Add expenses
- Edit existing expenses
- Delete expenses
- Search expenses by description
- Filter expenses by category
- Sort expenses by:
  - Newest
  - Oldest
  - Highest amount
  - Lowest amount
- Calculate total expenses
- Display number of expenses
- Form validation
- Persistent data using Local Storage
- Responsive design for mobile devices

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript (ES6+)
- Browser Local Storage

## 🧠 JavaScript Concepts Demonstrated

This project demonstrates practical JavaScript skills including:

- DOM manipulation
- Event listeners
- Functions
- Arrays and objects
- Array methods
- `filter()`
- `find()`
- `reduce()`
- `sort()`
- Template literals
- Form handling
- Form validation
- Conditional logic
- Local Storage
- JSON parsing and stringifying
- CRUD operations

## 📂 Project Structure

```text
expense-tracker/
│
├── index.html
├── style.css
├── script.js
└── README.md
```

▶️ How to Run
Clone the repository.
Open the project in VS Code.
Open index.html using Live Server.
💾 Data Storage

Expenses are stored in the browser using localStorage.

This means expenses remain available when the page is refreshed on the same browser.

🔮 Version 2

Version 2 will introduce additional functionality and will be developed collaboratively with Job Munyoki.

👨‍💻 Author

Scotlan Bettes

LEDGERLY — TRANSACTION FILTER UPDATE

Files:

- index.html
- css/style.css
- js/app.js

Installation:

1. Make a backup of your current project folder.
2. In your existing expense-tracker project, replace index.html.
3. Replace css/style.css.
4. Replace js/app.js.
5. Keep the same folder structure.
6. Refresh the browser with Ctrl + Shift + R.

New transaction features:

- Filter transactions by From date and To date.
- Keep using the existing search, type, category, and sorting controls.
- See filtered income, filtered expenses, and matching transaction count.
- Clear all transaction filters with one button.
- A warning appears if the From date is later than the To date.

Your existing localStorage keys and data structures are preserved:
transactions, budgets, savingsGoals.

Before replacing files, use the app's Backup & Restore section to download a JSON backup.
