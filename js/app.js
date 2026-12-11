
// ========================================
// EXPENSE TRACKER V2
// ========================================


// ========================================
// 1. LOAD AND MIGRATE DATA
// ========================================

const savedTransactions = LedgerlyDataStore.getJSON(
    "transactions",
    null
);

const oldExpenses = LedgerlyDataStore.getJSON(
    "expenses",
    []
) || [];

let transactions = [];

if (Array.isArray(savedTransactions)) {

    transactions = savedTransactions.map(function(transaction) {
        return {
            ...transaction,
            amount: Number(transaction.amount),
            type: transaction.type || "expense"
        };
    });

} else if (oldExpenses.length > 0) {

    transactions = oldExpenses.map(function(expense) {
        return {
            id: expense.id,
            type: "expense",
            description: expense.description,
            amount: Number(expense.amount),
            category: expense.category,
            date: expense.date
        };
    });

    LedgerlyDataStore.setJSON("transactions", transactions);

}

let editingTransactionId = null;


// ========================================
// CUSTOM CATEGORY DATA AND MIGRATION
// ========================================

const DEFAULT_LEDGERLY_CATEGORIES = [
    { id: "cat-exp-food", name: "Food", type: "expense", color: "#f59e0b", icon: "🍽️" },
    { id: "cat-exp-transport", name: "Transport", type: "expense", color: "#0ea5e9", icon: "🚗" },
    { id: "cat-exp-shopping", name: "Shopping", type: "expense", color: "#a855f7", icon: "🛍️" },
    { id: "cat-exp-bills", name: "Bills", type: "expense", color: "#64748b", icon: "🧾" },
    { id: "cat-exp-rent", name: "Rent", type: "expense", color: "#6366f1", icon: "🏠" },
    { id: "cat-exp-health", name: "Health", type: "expense", color: "#ef4444", icon: "❤️" },
    { id: "cat-exp-education", name: "Education", type: "expense", color: "#14b8a6", icon: "📚" },
    { id: "cat-inc-salary", name: "Salary", type: "income", color: "#16a34a", icon: "💼" },
    { id: "cat-inc-freelance", name: "Freelance", type: "income", color: "#0d9488", icon: "💻" },
    { id: "cat-inc-business", name: "Business", type: "income", color: "#2563eb", icon: "🏢" },
    { id: "cat-inc-investment", name: "Investment", type: "income", color: "#7c3aed", icon: "📈" },
    { id: "cat-both-other", name: "Other", type: "both", color: "#64748b", icon: "📌" }
];

function createCategoryId() {
    return "category-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
}

function normalizeCategoryRecords(categoryRecords, sourceTransactions) {
    const source = Array.isArray(categoryRecords)
        ? categoryRecords
        : DEFAULT_LEDGERLY_CATEGORIES;

    const normalized = [];
    const seenNames = new Set();
    const seenIds = new Set();

    source.forEach(function(item, index) {
        if (!item || typeof item !== "object" || Array.isArray(item)) return;

        const name = String(item.name || "").trim().slice(0, 40);
        const normalizedName = name.toLocaleLowerCase();
        if (!name || seenNames.has(normalizedName)) return;

        const type = ["income", "expense", "both"].includes(item.type)
            ? item.type
            : "both";
        const color = /^#[0-9a-f]{6}$/i.test(String(item.color || ""))
            ? String(item.color)
            : "#64748b";
        const icon = String(item.icon || "📁").trim().slice(0, 8) || "📁";
        let id = String(item.id || createCategoryId());
        if (seenIds.has(id)) id = createCategoryId();

        seenNames.add(normalizedName);
        seenIds.add(id);
        normalized.push({ id, name, type, color, icon });
    });

    const usageByName = new Map();
    (Array.isArray(sourceTransactions) ? sourceTransactions : []).forEach(function(transaction) {
        const name = String(transaction && transaction.category || "").trim();
        if (!name) return;
        const key = name.toLocaleLowerCase();
        if (!usageByName.has(key)) usageByName.set(key, new Set());
        usageByName.get(key).add(transaction.type === "income" ? "income" : "expense");
    });

    usageByName.forEach(function(usedTypes, key) {
        let category = normalized.find(function(item) {
            return item.name.toLocaleLowerCase() === key;
        });

        if (!category) {
            const inferredType = usedTypes.size > 1 ? "both" : Array.from(usedTypes)[0];
            category = {
                id: createCategoryId(),
                name: key,
                type: inferredType || "both",
                color: "#64748b",
                icon: "📁"
            };
            // Preserve the original capitalization used by the transaction records.
            const originalName = (sourceTransactions || []).find(function(transaction) {
                return String(transaction && transaction.category || "").trim().toLocaleLowerCase() === key;
            });
            if (originalName) category.name = String(originalName.category).trim().slice(0, 40);
            normalized.push(category);
            return;
        }

        if (category.type !== "both") {
            const incompatibleUse = Array.from(usedTypes).some(function(usedType) {
                return usedType !== category.type;
            });
            if (incompatibleUse) category.type = "both";
        }
    });

    return normalized;
}

let categories = [];
try {
    const storedCategories = LedgerlyDataStore.getJSON(
    "ledgerlyCategories",
    null
    );
    categories = normalizeCategoryRecords(storedCategories, transactions);
} catch (error) {
    console.error("Could not load custom categories; using defaults:", error);
    categories = normalizeCategoryRecords(null, transactions);
}

LedgerlyDataStore.setJSON(
    "ledgerlyCategories",
    categories
);

function saveCategories() {
    LedgerlyDataStore.setJSON(
        "ledgerlyCategories",
        categories
    );
}

function getCategoryByName(name) {
    const normalizedName = String(name || "").trim().toLocaleLowerCase();
    return categories.find(function(category) {
        return category.name.toLocaleLowerCase() === normalizedName;
    }) || null;
}

function categorySupportsTransactionType(category, transactionType) {
    return Boolean(category) && (
        category.type === "both" || category.type === transactionType
    );
}


// ========================================
// 2. DOM ELEMENTS
// ========================================

const expenseForm = document.getElementById("expense-form");

const transactionTypeInput = document.getElementById("transaction-type");
const descriptionInput = document.getElementById("description");
const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("date");

const expenseList = document.getElementById("expense-list");

const searchInput = document.getElementById("search-expense");
const filterCategory = document.getElementById("filter-category");
const filterType = document.getElementById("filter-type");
const sortExpenses = document.getElementById("sort-expenses");

// Transaction date filters and filtered-result summary
const filterStartDate = document.getElementById("filter-start-date");
const filterEndDate = document.getElementById("filter-end-date");
const clearFiltersButton = document.getElementById("clear-filters");
const filteredIncomeElement = document.getElementById("filtered-income");
const filteredExpensesElement = document.getElementById("filtered-expenses");
const filteredCountElement = document.getElementById("filtered-count");
const dateFilterMessage = document.getElementById("date-filter-message");
const exportCsvButton = document.getElementById("export-transactions");
const csvExportStatus = document.getElementById("csv-export-status");

const csvImportFileInput = document.getElementById("csv-import-file");
const previewCsvImportButton = document.getElementById("preview-csv-import");
const csvImportStatus = document.getElementById("csv-import-status");
const csvImportPreview = document.getElementById("csv-import-preview");
const csvImportSummary = document.getElementById("csv-import-summary");
const csvImportPreviewBody = document.getElementById("csv-import-preview-body");
const csvImportSelectedCount = document.getElementById("csv-import-selected-count");
const csvImportSelectValidButton = document.getElementById("csv-import-select-valid");
const csvImportClearSelectionButton = document.getElementById("csv-import-clear-selection");
const commitCsvImportButton = document.getElementById("commit-csv-import");
let csvImportPreviewRows = [];
let csvImportSourceName = "";

const balanceElement = document.getElementById("balance");
const totalIncomeElement = document.getElementById("total-income");
const totalExpensesElement = document.getElementById("total-expenses");
const transactionCountElement = document.getElementById("transaction-count");

const submitButton = expenseForm.querySelector('button[type="submit"]');

// Format currency in Kenyan shillings
function formatCurrency(amount) {
    return "KSh " + Number(amount || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Analytics elements

const analyticsMonthInput = document.getElementById("analytics-month");

const monthlyIncomeElement = document.getElementById("monthly-income");
const monthlyExpensesElement = document.getElementById("monthly-expenses");
const monthlyBalanceElement = document.getElementById("monthly-balance");

const monthlyChart = document.getElementById("monthly-chart");
const categoryBreakdown = document.getElementById("category-breakdown");

const compareMonthAInput = document.getElementById("compare-month-a");
const compareMonthBInput = document.getElementById("compare-month-b");
const comparisonMessage = document.getElementById("monthly-comparison-message");
const comparisonInsight = document.getElementById("monthly-comparison-insight");
const comparisonSummaryBody = document.getElementById("monthly-comparison-summary");
const comparisonCategoriesBody = document.getElementById("monthly-comparison-categories");
const compareMonthALabel = document.getElementById("compare-month-a-label");
const compareMonthBLabel = document.getElementById("compare-month-b-label");
const compareCategoryMonthALabel = document.getElementById("compare-category-month-a-label");
const compareCategoryMonthBLabel = document.getElementById("compare-category-month-b-label");

const downloadPdfButton = document.getElementById("download-pdf");

const yearlyReportYearInput = document.getElementById("yearly-report-year");
const yearlyCompareYearInput = document.getElementById("yearly-compare-year");
const yearlyReportMessage = document.getElementById("yearly-report-message");
const yearlyReportInsight = document.getElementById("yearly-report-insight");
const yearlyIncomeElement = document.getElementById("yearly-income");
const yearlyExpensesElement = document.getElementById("yearly-expenses");
const yearlyNetElement = document.getElementById("yearly-net");
const yearlyCountElement = document.getElementById("yearly-count");
const yearlyComparisonSummaryBody = document.getElementById("yearly-comparison-summary");
const yearlyMonthlyBreakdownBody = document.getElementById("yearly-monthly-breakdown");
const yearlyCategoryBreakdownBody = document.getElementById("yearly-category-breakdown");
const yearlyCategoryComparisonBody = document.getElementById("yearly-category-comparison");
const yearlyReportYearHeading = document.getElementById("yearly-report-year-heading");
const yearlyCompareYearHeading = document.getElementById("yearly-compare-year-heading");
const yearlyCategoryReportHeading = document.getElementById("yearly-category-report-heading");
const yearlyCategoryCompareHeading = document.getElementById("yearly-category-compare-heading");
const downloadYearlyPdfButton = document.getElementById("download-yearly-pdf");



// Custom category management elements
const categoryForm = document.getElementById("category-form");
const categoryNameInput = document.getElementById("category-name");
const categoryTypeManagerInput = document.getElementById("category-type");
const categoryIconInput = document.getElementById("category-icon");
const categoryColorInput = document.getElementById("category-color");
const categoryListElement = document.getElementById("category-list");
const categoryTotalCountElement = document.getElementById("category-total-count");
const categoryManagementStatus = document.getElementById("category-management-status");
const categoryFormHeading = document.getElementById("category-form-heading");
const saveCategoryButton = document.getElementById("save-category");
const cancelCategoryEditButton = document.getElementById("cancel-category-edit");
let editingCategoryId = null;


// ========================================
// 3. SAVE TRANSACTIONS
// ========================================


function saveTransactions() {
    LedgerlyDataStore.setJSON(
        "transactions",
        transactions
    );
}


// ========================================
// 4. DISPLAY TRANSACTIONS
// ========================================

// Return the same filtered and sorted transactions used by the visible list.
function getFilteredTransactions(
    category = "All",
    searchTerm = "",
    sortBy = "newest",
    type = "All",
    startDate = "",
    endDate = ""
) {

    const normalizedSearchTerm = String(searchTerm || "").toLowerCase();

    const filteredTransactions = transactions.filter(function(transaction) {

        const matchesCategory =
            category === "All" || transaction.category === category;

        const matchesType =
            type === "All" || transaction.type === type;

        const matchesSearch =
            String(transaction.description || "")
                .toLowerCase()
                .includes(normalizedSearchTerm);

        // Transaction dates use YYYY-MM-DD, so string comparison is chronological.
        const transactionDate = String(transaction.date || "");

        const matchesStartDate =
            !startDate || (transactionDate && transactionDate >= startDate);

        const matchesEndDate =
            !endDate || (transactionDate && transactionDate <= endDate);

        return (
            matchesCategory &&
            matchesType &&
            matchesSearch &&
            matchesStartDate &&
            matchesEndDate
        );

    });

    if (sortBy === "newest") {
        filteredTransactions.sort(function(a, b) {
            return new Date(b.date) - new Date(a.date);
        });
    }

    if (sortBy === "oldest") {
        filteredTransactions.sort(function(a, b) {
            return new Date(a.date) - new Date(b.date);
        });
    }

    if (sortBy === "highest") {
        filteredTransactions.sort(function(a, b) {
            return Number(b.amount) - Number(a.amount);
        });
    }

    if (sortBy === "lowest") {
        filteredTransactions.sort(function(a, b) {
            return Number(a.amount) - Number(b.amount);
        });
    }

    return filteredTransactions;

}


function displayTransactions(
    category = "All",
    searchTerm = "",
    sortBy = "newest",
    type = "All",
    startDate = "",
    endDate = ""
) {

    expenseList.innerHTML = "";

    const filteredTransactions = getFilteredTransactions(
        category,
        searchTerm,
        sortBy,
        type,
        startDate,
        endDate
    );

    // Update totals for the transactions currently matching every filter.
    const filteredIncome = filteredTransactions
        .filter(function(transaction) {
            return transaction.type === "income";
        })
        .reduce(function(total, transaction) {
            return total + Number(transaction.amount || 0);
        }, 0);

    const filteredExpenses = filteredTransactions
        .filter(function(transaction) {
            return transaction.type === "expense";
        })
        .reduce(function(total, transaction) {
            return total + Number(transaction.amount || 0);
        }, 0);

    if (filteredIncomeElement) {
        filteredIncomeElement.textContent = formatCurrency(filteredIncome);
    }

    if (filteredExpensesElement) {
        filteredExpensesElement.textContent = formatCurrency(filteredExpenses);
    }

    if (filteredCountElement) {
        filteredCountElement.textContent =
            filteredTransactions.length.toLocaleString("en-KE");
    }

    // Empty state
    if (filteredTransactions.length === 0) {
        const emptyMessage = document.createElement("div");
        emptyMessage.className = "transaction-empty";
        emptyMessage.textContent = "No transactions found.";
        expenseList.appendChild(emptyMessage);
        return;
    }

    // Display each transaction as a styled card
    filteredTransactions.forEach(function(transaction) {

        const transactionType = transaction.type === "income"
            ? "income"
            : "expense";

        const transactionElement = document.createElement("article");
        transactionElement.className = `transaction-card ${transactionType}`;

        // Card header: type and category
        const cardHeader = document.createElement("div");
        cardHeader.className = "transaction-card-header";

        const typeBadge = document.createElement("span");
        typeBadge.className = `transaction-type-badge ${transactionType}`;
        typeBadge.textContent = transactionType === "income" ? "Income" : "Expense";

        const categoryBadge = document.createElement("span");
        categoryBadge.className = "transaction-category";
        const transactionCategory = getCategoryByName(transaction.category);
        categoryBadge.textContent = transactionCategory
            ? transactionCategory.icon + " " + transaction.category
            : (transaction.category || "Uncategorized");
        if (transactionCategory) {
            categoryBadge.style.color = transactionCategory.color;
            categoryBadge.style.backgroundColor = transactionCategory.color + "18";
            categoryBadge.style.borderColor = transactionCategory.color + "35";
        }

        cardHeader.appendChild(typeBadge);
        cardHeader.appendChild(categoryBadge);

        // Card body: description and amount
        const cardBody = document.createElement("div");
        cardBody.className = "transaction-card-body";

        const description = document.createElement("h3");
        description.className = "transaction-description";
        description.textContent = transaction.description || "Untitled transaction";

        const amount = document.createElement("p");
        amount.className = `transaction-amount ${transactionType}`;

        const numericAmount = Number(transaction.amount) || 0;
        const formattedAmount = numericAmount.toLocaleString("en-KE", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

        const amountSign = transactionType === "income" ? "+" : "−";
        amount.textContent = `${amountSign} KSh ${formattedAmount}`;

        cardBody.appendChild(description);
        cardBody.appendChild(amount);

        // Format date without changing the stored value
        const rawDate = String(transaction.date || "");
        let formattedDate = rawDate || "Date not set";

        if (rawDate) {
            const parsedDate = new Date(`${rawDate}T00:00:00`);

            if (!Number.isNaN(parsedDate.getTime())) {
                formattedDate = parsedDate.toLocaleDateString("en-KE", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric"
                });
            }
        }

        // Card footer: date and actions
        const cardFooter = document.createElement("div");
        cardFooter.className = "transaction-card-footer";

        const dateLabel = document.createElement("span");
        dateLabel.className = "transaction-date";
        dateLabel.textContent = `Date: ${formattedDate}`;

        const actionButtons = document.createElement("div");
        actionButtons.className = "transaction-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "transaction-edit-btn";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", function() {
            editTransaction(transaction.id);
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "transaction-delete-btn";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener("click", function() {
            deleteTransaction(transaction.id);
        });

        actionButtons.appendChild(editButton);
        actionButtons.appendChild(deleteButton);

        cardFooter.appendChild(dateLabel);
        cardFooter.appendChild(actionButtons);

        transactionElement.appendChild(cardHeader);
        transactionElement.appendChild(cardBody);
        transactionElement.appendChild(cardFooter);

        expenseList.appendChild(transactionElement);

    });

}


// ========================================
// 5. DELETE TRANSACTION
// ========================================

function deleteTransaction(id) {

    transactions = transactions.filter(function(transaction) {
        return transaction.id !== id;
    });

    saveTransactions();

    refreshApp();

}


// ========================================
// 6. EDIT TRANSACTION
// ========================================

function editTransaction(id) {

    const transaction = transactions.find(function(transaction) {
        return transaction.id === id;
    });

    if (!transaction) {
        return;
    }

    editingTransactionId = id;

    transactionTypeInput.value = transaction.type;
    refreshCategorySelects();
    descriptionInput.value = transaction.description;
    amountInput.value = transaction.amount;
    categoryInput.value = transaction.category;
    dateInput.value = transaction.date;

    submitButton.textContent = "Update Transaction";

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}


// ========================================
// 7. FINANCIAL SUMMARY
// ========================================

function calculateSummary() {

    const totalIncome = transactions
        .filter(function(transaction) {
            return transaction.type === "income";
        })
        .reduce(function(total, transaction) {
            return total + Number(transaction.amount);
        }, 0);


    const totalExpenses = transactions
        .filter(function(transaction) {
            return transaction.type === "expense";
        })
        .reduce(function(total, transaction) {
            return total + Number(transaction.amount);
        }, 0);


    const balance = totalIncome - totalExpenses;

    balanceElement.textContent = formatCurrency(balance);
    totalIncomeElement.textContent = formatCurrency(totalIncome);
    totalExpensesElement.textContent = formatCurrency(totalExpenses);

    transactionCountElement.textContent = transactions.length;

}


// ========================================
// 8. VALIDATE TRANSACTION
// ========================================

function validateTransaction(type, description, amount, category, date) {

    if (type === "") {
        alert("Please select a transaction type.");
        return false;
    }

    if (description.trim() === "") {
        alert("Please enter a description.");
        return false;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        alert("Amount must be greater than 0.");
        return false;
    }

    if (category === "") {
        alert("Please select a category.");
        return false;
    }

    if (!categorySupportsTransactionType(getCategoryByName(category), type)) {
        alert("Please choose a category that matches the transaction type.");
        return false;
    }

    if (date === "") {
        alert("Please select a date.");
        return false;
    }

    return true;

}


// ========================================
// 9. ADD / UPDATE TRANSACTION
// ========================================

expenseForm.addEventListener("submit", function(event) {

    event.preventDefault();

    const type = transactionTypeInput.value;
    const description = descriptionInput.value.trim();
    const amount = Number(amountInput.value);
    const category = categoryInput.value;
    const date = dateInput.value;


    if (!validateTransaction(type, description, amount, category, date)) {
        return;
    }


    // Update existing transaction

    if (editingTransactionId !== null) {

        const transaction = transactions.find(function(transaction) {
            return transaction.id === editingTransactionId;
        });

        if (!transaction) {
            return;
        }

        transaction.type = type;
        transaction.description = description;
        transaction.amount = amount;
        transaction.category = category;
        transaction.date = date;

        editingTransactionId = null;

    } else {

        // Add new transaction

        const transaction = {

            id: Date.now(),

            type: type,

            description: description,

            amount: amount,

            category: category,

            date: date

        };

        transactions.push(transaction);

    }


    saveTransactions();

    expenseForm.reset();

    submitButton.textContent = "Add Transaction";

    refreshApp();

});


// ========================================
// 10. SEARCH AND FILTERS
// ========================================

function refreshTransactionList() {

    const startDate = filterStartDate ? filterStartDate.value : "";
    const endDate = filterEndDate ? filterEndDate.value : "";

    if (dateFilterMessage) {
        dateFilterMessage.textContent =
            startDate && endDate && startDate > endDate
                ? "The start date must be on or before the end date."
                : "";
    }

    displayTransactions(
        filterCategory.value,
        searchInput.value,
        sortExpenses.value,
        filterType.value,
        startDate,
        endDate
    );

}


searchInput.addEventListener("input", refreshTransactionList);

filterCategory.addEventListener("change", refreshTransactionList);

filterType.addEventListener("change", refreshTransactionList);

sortExpenses.addEventListener("change", refreshTransactionList);

if (filterStartDate) {
    filterStartDate.addEventListener("change", refreshTransactionList);
}

if (filterEndDate) {
    filterEndDate.addEventListener("change", refreshTransactionList);
}

if (clearFiltersButton) {
    clearFiltersButton.addEventListener("click", function() {
        searchInput.value = "";
        filterCategory.value = "All";
        filterType.value = "All";
        sortExpenses.value = "newest";

        if (filterStartDate) {
            filterStartDate.value = "";
        }

        if (filterEndDate) {
            filterEndDate.value = "";
        }

        if (dateFilterMessage) {
            dateFilterMessage.textContent = "";
        }

        refreshTransactionList();
    });
}


// ========================================
// 10A. EXPORT FILTERED TRANSACTIONS TO CSV
// ========================================

function escapeCsvCell(value) {

    let cell = String(value === null || value === undefined ? "" : value);

    // Reduce CSV formula-injection risk for user-entered descriptions/categories.
    if (/^[\u0000-\u0020]*[=+\-@]/.test(cell)) {
        cell = "'" + cell;
    }

    return '"' + cell.replace(/"/g, '""') + '"';

}

function exportFilteredTransactionsToCsv() {

    const filteredTransactions = getFilteredTransactions(
        filterCategory.value,
        searchInput.value,
        sortExpenses.value,
        filterType.value,
        filterStartDate ? filterStartDate.value : "",
        filterEndDate ? filterEndDate.value : ""
    );

    if (filteredTransactions.length === 0) {
        if (csvExportStatus) {
            csvExportStatus.textContent = "No matching transactions to export. Adjust your filters and try again.";
            csvExportStatus.className = "csv-export-status error";
        }
        return;
    }

    const csvRows = [
        ["Date", "Type", "Description", "Category", "Original Amount", "Currency", "Exchange Rate to KES", "Amount (KSh)"],
        ...filteredTransactions.map(function(transaction) {
            const amount = Number(transaction.amount);
            const originalAmount = transaction.originalAmount !== undefined
                ? Number(transaction.originalAmount)
                : amount;
            return [
                transaction.date || "",
                transaction.type === "income" ? "Income" : "Expense",
                transaction.description || "",
                transaction.category || "Uncategorized",
                Number.isFinite(originalAmount) ? originalAmount.toFixed(2) : "0.00",
                transaction.currency || "KES",
                Number(transaction.exchangeRateToKes || 1).toString(),
                Number.isFinite(amount) ? amount.toFixed(2) : "0.00"
            ];
        })
    ];

    // UTF-8 BOM helps Excel recognize the CSV encoding correctly.
    const csvContent = "\uFEFF" + csvRows.map(function(row) {
        return row.map(escapeCsvCell).join(",");
    }).join("\r\n");

    const csvBlob = new Blob([csvContent], {
        type: "text/csv;charset=utf-8;"
    });

    const downloadUrl = URL.createObjectURL(csvBlob);
    const downloadLink = document.createElement("a");
    const today = new Date();
    const dateStamp = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

    downloadLink.href = downloadUrl;
    downloadLink.download = `ledgerly-transactions-${dateStamp}.csv`;
    downloadLink.style.display = "none";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();

    window.setTimeout(function() {
        URL.revokeObjectURL(downloadUrl);
    }, 1000);

    if (csvExportStatus) {
        csvExportStatus.textContent =
            `${filteredTransactions.length} transaction(s) exported successfully.`;
        csvExportStatus.className = "csv-export-status success";
    }

}

if (exportCsvButton) {
    exportCsvButton.addEventListener("click", exportFilteredTransactionsToCsv);
}




// ========================================
// 10B. MANUAL CSV TRANSACTION IMPORT
// ========================================

function setCsvImportStatus(message, statusType) {
    if (!csvImportStatus) return;
    csvImportStatus.textContent = message || "";
    csvImportStatus.className = "csv-import-status";
    if (statusType) csvImportStatus.classList.add(statusType);
}

function parseCsvRows(csvText) {
    const source = String(csvText || "").replace(/^\uFEFF/, "");
    const rows = [];
    let currentRow = [];
    let currentField = "";
    let insideQuotes = false;

    for (let index = 0; index < source.length; index += 1) {
        const character = source[index];

        if (character === '"') {
            if (insideQuotes && source[index + 1] === '"') {
                currentField += '"';
                index += 1;
            } else if (insideQuotes) {
                insideQuotes = false;
            } else if (currentField === "") {
                insideQuotes = true;
            } else {
                currentField += character;
            }
            continue;
        }

        if (character === "," && !insideQuotes) {
            currentRow.push(currentField);
            currentField = "";
            continue;
        }

        if ((character === "\n" || character === "\r") && !insideQuotes) {
            if (character === "\r" && source[index + 1] === "\n") {
                index += 1;
            }
            currentRow.push(currentField);
            rows.push(currentRow);
            currentRow = [];
            currentField = "";
            continue;
        }

        currentField += character;
    }

    if (insideQuotes) {
        throw new Error("The CSV file contains an unfinished quoted field. Please check the file and try again.");
    }

    if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField);
        rows.push(currentRow);
    }

    return rows.filter(function(row) {
        return row.some(function(cell) {
            return String(cell || "").trim() !== "";
        });
    });
}

function normalizeCsvHeader(header) {
    return String(header || "")
        .replace(/^\uFEFF/, "")
        .trim()
        .toLocaleLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function findCsvColumn(headers, acceptedNames) {
    for (let index = 0; index < headers.length; index += 1) {
        if (acceptedNames.includes(normalizeCsvHeader(headers[index]))) {
            return index;
        }
    }
    return -1;
}

function normalizeImportedDate(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";

    function makeDate(year, month, day) {
        const date = new Date(Date.UTC(year, month - 1, day));
        if (
            date.getUTCFullYear() !== year ||
            date.getUTCMonth() !== month - 1 ||
            date.getUTCDate() !== day
        ) {
            return "";
        }

        return [
            String(year).padStart(4, "0"),
            String(month).padStart(2, "0"),
            String(day).padStart(2, "0")
        ].join("-");
    }

    let match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
    if (match) {
        return makeDate(Number(match[1]), Number(match[2]), Number(match[3]));
    }

    match = raw.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
    if (match) {
        return makeDate(Number(match[1]), Number(match[2]), Number(match[3]));
    }

    // For slash, dash or dot dates with the day first, use Kenyan DD/MM/YYYY order.
    match = raw.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
    if (match) {
        return makeDate(Number(match[3]), Number(match[2]), Number(match[1]));
    }

    // Excel stores dates as serial day numbers from 1899-12-30.
    if (/^\d{5}(?:\.0+)?$/.test(raw)) {
        const serial = Math.floor(Number(raw));
        const excelDate = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
        return makeDate(
            excelDate.getUTCFullYear(),
            excelDate.getUTCMonth() + 1,
            excelDate.getUTCDate()
        );
    }

    // Month-name dates such as "10 Nov 2026" are unambiguous enough to parse.
    if (/[a-z]/i.test(raw)) {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) {
            return makeDate(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
        }
    }

    return "";
}

function parseImportedAmount(value) {
    const raw = String(value || "").trim();
    if (!raw) return NaN;

    const isParenthesizedNegative = /^\(.*\)$/.test(raw);
    const cleaned = raw
        .replace(/[(),\s]/g, "")
        .replace(/(?:KSh|KES|KSH|Sh\.?)/gi, "")
        .replace(/[^0-9.+-]/g, "");

    if (!cleaned || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(cleaned)) {
        return NaN;
    }

    const amount = Number(cleaned);
    return isParenthesizedNegative ? -amount : amount;
}

function normalizeImportedType(value) {
    const normalized = String(value || "")
        .trim()
        .toLocaleLowerCase()
        .replace(/[\s_-]/g, "");

    const incomeTypes = ["income", "incomes", "credit", "deposit", "received", "moneyin", "in"];
    const expenseTypes = ["expense", "expenses", "debit", "withdrawal", "paid", "moneyout", "out"];

    if (incomeTypes.includes(normalized)) return "income";
    if (expenseTypes.includes(normalized)) return "expense";
    return "";
}

function createTransactionDuplicateKey(transaction) {
    return [
        String(transaction.date || "").trim(),
        String(transaction.type || "").trim().toLocaleLowerCase(),
        Number(transaction.amount || 0).toFixed(2),
        String(transaction.description || "").trim().toLocaleLowerCase(),
        String(transaction.category || "").trim().toLocaleLowerCase()
    ].join("|");
}

function prepareCsvImportRows(csvText) {
    const parsedRows = parseCsvRows(csvText);
    if (parsedRows.length < 2) {
        throw new Error("The CSV file must contain a header row and at least one transaction.");
    }

    const headers = parsedRows[0];
    const columns = {
        date: findCsvColumn(headers, ["date", "transactiondate"]),
        type: findCsvColumn(headers, ["type", "transactiontype", "kind"]),
        description: findCsvColumn(headers, ["description", "transactiondescription", "details", "narration", "note"]),
        category: findCsvColumn(headers, ["category", "transactioncategory"]),
        amount: findCsvColumn(headers, ["amount", "amountksh", "amountkes", "value", "transactionamount"]),
        originalAmount: findCsvColumn(headers, ["originalamount", "amountoriginal"]),
        currency: findCsvColumn(headers, ["currency", "currencycode"]),
        exchangeRateToKes: findCsvColumn(headers, ["exchangeratetokes", "exchangerate", "ratetokes"])
    };

    const requiredColumns = ["date", "type", "description", "category", "amount"];
    const missingColumns = requiredColumns.filter(function(key) {
        return columns[key] === -1;
    });

    if (missingColumns.length > 0) {
        const readableNames = {
            date: "Date",
            type: "Type",
            description: "Description",
            category: "Category",
            amount: "Amount"
        };
        throw new Error(
            "Missing required CSV column(s): " +
            missingColumns.map(function(key) { return readableNames[key]; }).join(", ") +
            ". Use a Ledgerly CSV export or include these columns."
        );
    }

    const existingDuplicateKeys = new Set(
        transactions.map(createTransactionDuplicateKey)
    );
    const seenImportKeys = new Set();

    const previewRows = parsedRows.slice(1).map(function(cells, index) {
        const valueAt = function(columnName) {
            return String(cells[columns[columnName]] === undefined ? "" : cells[columns[columnName]]).trim();
        };

        const rawDate = valueAt("date");
        const rawType = valueAt("type");
        const description = valueAt("description");
        const categoryName = valueAt("category");
        const rawAmount = valueAt("amount");
        const rawOriginalAmount = columns.originalAmount >= 0 ? String(cells[columns.originalAmount] || "").trim() : "";
        const rawCurrency = columns.currency >= 0 ? String(cells[columns.currency] || "KES").trim().toUpperCase() : "KES";
        const rawExchangeRate = columns.exchangeRateToKes >= 0 ? String(cells[columns.exchangeRateToKes] || "").trim() : "";

        if (![rawDate, rawType, description, categoryName, rawAmount].some(Boolean)) {
            return null;
        }

        const date = normalizeImportedDate(rawDate);
        const type = normalizeImportedType(rawType);
        const parsedAmount = parseImportedAmount(rawAmount);
        const importedOriginalAmount = rawOriginalAmount ? parseImportedAmount(rawOriginalAmount) : parsedAmount;
        const importedCurrency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : "KES";
        const importedExchangeRate = rawExchangeRate
            ? Number(rawExchangeRate)
            : (importedCurrency === "KES" ? 1 : NaN);
        const amountHeader = normalizeCsvHeader(headers[columns.amount]);
        const amountColumnIsKes = ["amountksh", "amountkes"].includes(amountHeader);
        const amount = importedCurrency !== "KES" && !amountColumnIsKes && Number.isFinite(parsedAmount)
            ? parsedAmount * importedExchangeRate
            : parsedAmount;
        const errors = [];

        if (!date) {
            errors.push("Invalid date. Use YYYY-MM-DD or DD/MM/YYYY.");
        }

        if (!type) {
            errors.push("Type must be Income or Expense.");
        }

        if (!description) {
            errors.push("Description is required.");
        } else if (description.length > 200) {
            errors.push("Description must be 200 characters or fewer.");
        }

        if (!categoryName) {
            errors.push("Category is required.");
        } else if (categoryName.length > 40 || categoryName.toLocaleLowerCase() === "all") {
            errors.push("Category must be 1–40 characters and cannot be named All.");
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            errors.push("Amount must be a positive number.");
        }
        if (!Number.isFinite(importedOriginalAmount) || importedOriginalAmount <= 0) {
            errors.push("Original amount must be a positive number.");
        }
        if (!Number.isFinite(importedExchangeRate) || importedExchangeRate <= 0) {
            errors.push("A valid exchange rate to KES is required for non-KES transactions.");
        }
        if (importedCurrency !== "KES" && amountColumnIsKes && !rawOriginalAmount) {
            errors.push("Original Amount is required when importing a foreign-currency transaction with an Amount (KSh) column.");
        }

        const existingCategory = categoryName ? getCategoryByName(categoryName) : null;
        if (
            existingCategory &&
            type &&
            !categorySupportsTransactionType(existingCategory, type)
        ) {
            errors.push("The category does not support this transaction type.");
        }

        const valid = errors.length === 0;
        const transaction = {
            date: date,
            type: type,
            description: description,
            amount: amount,
            category: categoryName
        };

        let duplicate = false;
        if (valid) {
            const duplicateKey = createTransactionDuplicateKey(transaction);
            duplicate = existingDuplicateKeys.has(duplicateKey) || seenImportKeys.has(duplicateKey);
            seenImportKeys.add(duplicateKey);
        }

        return {
            rowNumber: index + 2,
            date: date,
            type: type,
            description: description,
            category: categoryName,
            amount: amount,
            originalAmount: importedOriginalAmount,
            currency: importedCurrency,
            exchangeRateToKes: importedExchangeRate,
            valid: valid,
            duplicate: duplicate,
            isNewCategory: valid && !existingCategory,
            selected: valid && !duplicate,
            errors: errors
        };
    }).filter(Boolean);

    if (previewRows.length === 0) {
        throw new Error("No transaction rows were found in this CSV file.");
    }

    return previewRows;
}

function updateCsvImportSelectionState() {
    const selectedCount = csvImportPreviewRows.filter(function(row) {
        return row.valid && row.selected;
    }).length;

    if (csvImportSelectedCount) {
        csvImportSelectedCount.textContent =
            selectedCount.toLocaleString("en-KE") + " selected";
    }

    if (commitCsvImportButton) {
        commitCsvImportButton.disabled = selectedCount === 0;
    }

    if (csvImportSummary) {
        const readyCount = csvImportPreviewRows.filter(function(row) {
            return row.valid && !row.duplicate;
        }).length;
        const duplicateCount = csvImportPreviewRows.filter(function(row) {
            return row.valid && row.duplicate;
        }).length;
        const invalidCount = csvImportPreviewRows.filter(function(row) {
            return !row.valid;
        }).length;

        const stats = [
            { value: readyCount, label: "Ready", className: "ready" },
            { value: duplicateCount, label: "Possible duplicates", className: "duplicate" },
            { value: invalidCount, label: "Invalid rows", className: "invalid" },
            { value: selectedCount, label: "Selected to import", className: "selected" }
        ];

        csvImportSummary.innerHTML = "";
        stats.forEach(function(stat) {
            const card = document.createElement("div");
            card.className = "csv-import-stat " + stat.className;
            const value = document.createElement("strong");
            value.textContent = stat.value.toLocaleString("en-KE");
            const label = document.createElement("span");
            label.textContent = stat.label;
            card.appendChild(value);
            card.appendChild(label);
            csvImportSummary.appendChild(card);
        });
    }
}

function renderCsvImportPreview() {
    if (!csvImportPreview || !csvImportPreviewBody) return;

    csvImportPreviewBody.innerHTML = "";

    csvImportPreviewRows.forEach(function(row) {
        const tableRow = document.createElement("tr");
        if (!row.valid) {
            tableRow.className = "csv-import-row-invalid";
        } else if (row.duplicate) {
            tableRow.className = "csv-import-row-duplicate";
        }

        const selectCell = document.createElement("td");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(row.selected);
        checkbox.disabled = !row.valid;
        checkbox.setAttribute("aria-label", "Select CSV row " + row.rowNumber);
        checkbox.addEventListener("change", function() {
            row.selected = checkbox.checked;
            updateCsvImportSelectionState();
        });
        selectCell.appendChild(checkbox);
        tableRow.appendChild(selectCell);

        const values = [
            row.rowNumber,
            row.date || "—",
            row.type ? (row.type === "income" ? "Income" : "Expense") : "—",
            row.description || "—",
            row.category || "—",
            Number.isFinite(row.amount) ? formatCurrency(row.amount) : "—"
        ];

        values.forEach(function(value) {
            const cell = document.createElement("td");
            cell.textContent = String(value);
            tableRow.appendChild(cell);
        });

        const checkCell = document.createElement("td");
        const checkLabel = document.createElement("span");
        checkLabel.className = "csv-import-check";

        if (!row.valid) {
            checkLabel.classList.add("invalid");
            checkLabel.textContent = row.errors.join(" ");
            checkLabel.title = row.errors.join(" ");
        } else if (row.duplicate) {
            checkLabel.classList.add("duplicate");
            checkLabel.textContent = "Possible duplicate — excluded by default";
            checkLabel.title = "This record matches an existing transaction or an earlier row in this CSV. Select it only if you intentionally want to import it again.";
        } else if (row.isNewCategory) {
            checkLabel.classList.add("new-category");
            checkLabel.textContent = "New category will be created";
        } else {
            checkLabel.classList.add("ready");
            checkLabel.textContent = "Ready to import";
        }

        checkCell.appendChild(checkLabel);
        tableRow.appendChild(checkCell);
        csvImportPreviewBody.appendChild(tableRow);
    });

    csvImportPreview.hidden = false;
    updateCsvImportSelectionState();
}

function clearCsvImportPreview() {
    csvImportPreviewRows = [];
    csvImportSourceName = "";

    if (csvImportPreview) {
        csvImportPreview.hidden = true;
    }

    if (csvImportPreviewBody) {
        csvImportPreviewBody.innerHTML = "";
    }

    updateCsvImportSelectionState();
}

if (csvImportFileInput && previewCsvImportButton) {
    csvImportFileInput.addEventListener("change", function() {
        clearCsvImportPreview();
        setCsvImportStatus("", "");

        const selectedFile = csvImportFileInput.files && csvImportFileInput.files[0];
        previewCsvImportButton.disabled = !selectedFile;

        if (!selectedFile) return;

        if (!selectedFile.name.toLocaleLowerCase().endsWith(".csv")) {
            previewCsvImportButton.disabled = true;
            setCsvImportStatus("Please choose a CSV file with a .csv extension.", "error");
            return;
        }

        if (selectedFile.size > 5 * 1024 * 1024) {
            previewCsvImportButton.disabled = true;
            setCsvImportStatus("This CSV file is larger than 5 MB. Please split it into smaller files.", "error");
            return;
        }

        setCsvImportStatus(
            "Selected " + selectedFile.name + ". Click Preview CSV to validate its contents."
        );
    });

    previewCsvImportButton.addEventListener("click", async function() {
        const selectedFile = csvImportFileInput.files && csvImportFileInput.files[0];

        if (!selectedFile) {
            setCsvImportStatus("Choose a CSV file first.", "error");
            return;
        }

        try {
            previewCsvImportButton.disabled = true;
            setCsvImportStatus("Reading and validating your CSV file...");

            const csvText = await selectedFile.text();
            csvImportPreviewRows = prepareCsvImportRows(csvText);
            csvImportSourceName = selectedFile.name;

            renderCsvImportPreview();

            const validCount = csvImportPreviewRows.filter(function(row) { return row.valid; }).length;
            const invalidCount = csvImportPreviewRows.length - validCount;
            setCsvImportStatus(
                "Preview ready for " + selectedFile.name + ". " +
                validCount + " valid row(s), " + invalidCount + " invalid row(s). " +
                "Review the list and confirm the records you want to import.",
                invalidCount > 0 ? "error" : "success"
            );
        } catch (error) {
            clearCsvImportPreview();
            setCsvImportStatus(
                error.message || "Could not read this CSV file. Please check its format.",
                "error"
            );
        } finally {
            previewCsvImportButton.disabled = false;
        }
    });
}

if (csvImportSelectValidButton) {
    csvImportSelectValidButton.addEventListener("click", function() {
        csvImportPreviewRows.forEach(function(row) {
            row.selected = row.valid && !row.duplicate;
        });
        renderCsvImportPreview();
    });
}

if (csvImportClearSelectionButton) {
    csvImportClearSelectionButton.addEventListener("click", function() {
        csvImportPreviewRows.forEach(function(row) {
            row.selected = false;
        });
        renderCsvImportPreview();
    });
}

if (commitCsvImportButton) {
    commitCsvImportButton.addEventListener("click", function() {
        const selectedRows = csvImportPreviewRows.filter(function(row) {
            return row.valid && row.selected;
        });

        if (selectedRows.length === 0) {
            setCsvImportStatus("Select at least one valid transaction to import.", "error");
            return;
        }

        const confirmed = window.confirm(
            "Import " + selectedRows.length + " transaction(s) from " +
            (csvImportSourceName || "the selected CSV file") + "?\n\n" +
            "Your existing transactions, budgets and savings goals will be kept. " +
            "Possible duplicates are excluded unless you selected them manually."
        );

        if (!confirmed) {
            setCsvImportStatus("Import cancelled. Your existing records have not been changed.");
            return;
        }

        const nextCategories = categories.map(function(category) {
            return { ...category };
        });
        const newCategoryTypes = new Map();

        selectedRows.forEach(function(row) {
            const existingCategory = nextCategories.find(function(category) {
                return category.name.toLocaleLowerCase() === row.category.toLocaleLowerCase();
            });

            if (!existingCategory) {
                const key = row.category.toLocaleLowerCase();
                if (!newCategoryTypes.has(key)) {
                    newCategoryTypes.set(key, {
                        name: row.category,
                        types: new Set()
                    });
                }
                newCategoryTypes.get(key).types.add(row.type);
            }
        });

        newCategoryTypes.forEach(function(categoryData) {
            const usedTypes = Array.from(categoryData.types);
            nextCategories.push({
                id: createCategoryId(),
                name: categoryData.name,
                type: usedTypes.length > 1 ? "both" : usedTypes[0],
                color: "#64748b",
                icon: "📁"
            });
        });

        const importedTransactions = selectedRows.map(function(row, index) {
            return {
                id: "csv-import-" + Date.now() + "-" + index + "-" +
                    Math.random().toString(36).slice(2, 7),
                type: row.type,
                description: row.description,
                amount: row.amount,
                originalAmount: row.originalAmount,
                currency: row.currency || "KES",
                exchangeRateToKes: row.exchangeRateToKes || 1,
                category: row.category,
                date: row.date
            };
        });
const nextTransactions = transactions.concat(importedTransactions);

const previousTransactions =
    LedgerlyDataStore.getItem("transactions");

const previousCategories =
    LedgerlyDataStore.getItem("ledgerlyCategories");

try {
    LedgerlyDataStore.setJSON(
        "transactions",
        nextTransactions
    );

    LedgerlyDataStore.setJSON(
        "ledgerlyCategories",
        nextCategories
    );

} catch (error) {
    try {
        if (previousTransactions === null) {
            LedgerlyDataStore.removeItem("transactions");
        } else {
            LedgerlyDataStore.setItem(
                "transactions",
                previousTransactions
            );
        }

        if (previousCategories === null) {
            LedgerlyDataStore.removeItem("ledgerlyCategories");
        } else {
            LedgerlyDataStore.setItem(
                "ledgerlyCategories",
                previousCategories
            );
        }

    } catch (rollbackError) {
        console.error(
            "Could not roll back a failed CSV import:",
            rollbackError
        );
    }

    console.error("CSV import could not be saved:", error);

    setCsvImportStatus(
        "Your browser could not save the imported records. " +
        "Check available browser storage and try again.",
        "error"
    );

    return;
}

        transactions = nextTransactions;
        categories = nextCategories;

        const importedCount = importedTransactions.length;
        const createdCategoryCount = newCategoryTypes.size;

        clearCsvImportPreview();
        csvImportFileInput.value = "";
        previewCsvImportButton.disabled = true;

        refreshApp();

        setCsvImportStatus(
            importedCount + " transaction(s) imported successfully" +
            (createdCategoryCount > 0
                ? "; " + createdCategoryCount + " new categor" +
                    (createdCategoryCount === 1 ? "y" : "ies") + " created."
                : ".") +
            " Existing records were preserved.",
            "success"
        );
    });
}

// ========================================
// 11. MONTHLY ANALYTICS
// ========================================

// Get current month in YYYY-MM format

function getCurrentMonth() {

    const today = new Date();

    const year = today.getFullYear();

    const month = String(today.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;

}


// Set current month as the default reporting month.

analyticsMonthInput.value = getCurrentMonth();


// Set the comparison defaults to previous month vs current month.
function getPreviousMonth(monthValue) {

    const parts = String(monthValue || getCurrentMonth()).split("-");
    const year = Number(parts[0]);
    const month = Number(parts[1]);

    if (!year || !month || month < 1 || month > 12) {
        return getCurrentMonth();
    }

    const previousMonthDate = new Date(year, month - 2, 1);
    const previousYear = previousMonthDate.getFullYear();
    const previousMonth = String(previousMonthDate.getMonth() + 1).padStart(2, "0");

    return `${previousYear}-${previousMonth}`;

}

compareMonthAInput.value = getPreviousMonth(getCurrentMonth());
compareMonthBInput.value = getCurrentMonth();


// Get transactions belonging to selected month

function getMonthlyTransactions() {

    const selectedMonth =
        analyticsMonthInput.value || getCurrentMonth();

    return transactions.filter(function(transaction) {

        return String(transaction.date).startsWith(selectedMonth);

    });

}


// ========================================
// 12. CREATE ANALYTICS BAR
// ========================================

function createAnalyticsBar(container, label, amount, maxAmount, color) {

    const wrapper = document.createElement("div");

    wrapper.style.marginBottom = "18px";


    // Heading

    const heading = document.createElement("div");

    heading.style.display = "flex";
    heading.style.justifyContent = "space-between";
    heading.style.marginBottom = "7px";
    heading.style.gap = "10px";


    const labelElement = document.createElement("strong");

    labelElement.textContent = label;


    const amountElement = document.createElement("span");

    amountElement.textContent = formatCurrency(amount);


    heading.appendChild(labelElement);
    heading.appendChild(amountElement);


    // Bar background

    const barBackground = document.createElement("div");

    barBackground.style.width = "100%";
    barBackground.style.height = "14px";
    barBackground.style.backgroundColor = "#e5e7eb";
    barBackground.style.borderRadius = "20px";
    barBackground.style.overflow = "hidden";


    // Bar fill

    const barFill = document.createElement("div");

    const percentage = maxAmount > 0
        ? (amount / maxAmount) * 100
        : 0;

    barFill.style.width = `${percentage}%`;
    barFill.style.height = "100%";
    barFill.style.backgroundColor = color;
    barFill.style.borderRadius = "20px";
    barFill.style.transition = "width 0.4s ease";


    barBackground.appendChild(barFill);

    wrapper.appendChild(heading);

    wrapper.appendChild(barBackground);

    container.appendChild(wrapper);

}


// ========================================
// 13. MONTHLY INCOME VS EXPENSES
// ========================================

function updateMonthlyChart(monthlyIncome, monthlyExpenses) {

    monthlyChart.innerHTML = "";

    const maxAmount = Math.max(
        monthlyIncome,
        monthlyExpenses,
        1
    );


    createAnalyticsBar(
        monthlyChart,
        "Income",
        monthlyIncome,
        maxAmount,
        "#16a34a"
    );


    createAnalyticsBar(
        monthlyChart,
        "Expenses",
        monthlyExpenses,
        maxAmount,
        "#dc2626"
    );

}


// ========================================
// 14. EXPENSES BY CATEGORY
// ========================================

function updateCategoryBreakdown(monthTransactions) {

    categoryBreakdown.innerHTML = "";

    const categoryTotals = {};


    // Calculate expenses per category

    monthTransactions.forEach(function(transaction) {

        if (transaction.type === "expense") {

            const category = transaction.category;

            if (!categoryTotals[category]) {
                categoryTotals[category] = 0;
            }

            categoryTotals[category] += Number(transaction.amount);

        }

    });


    const categories = Object.entries(categoryTotals)
        .sort(function(a, b) {
            return b[1] - a[1];
        });


    // Empty state

    if (categories.length === 0) {

        const message = document.createElement("p");

        message.textContent = "No expenses recorded for this month.";

        categoryBreakdown.appendChild(message);

        return;

    }


    const maxAmount = Math.max(
        ...categories.map(function(item) {
            return item[1];
        })
    );


    // Display category bars

    categories.forEach(function(item) {

        const category = item[0];

        const amount = item[1];

        const categoryDefinition = getCategoryByName(category);
        createAnalyticsBar(
            categoryBreakdown,
            (categoryDefinition ? categoryDefinition.icon + " " : "") + category,
            amount,
            maxAmount,
            categoryDefinition ? categoryDefinition.color : "#7c3aed"
        );

    });

}


// ========================================
// 15. UPDATE MONTHLY ANALYTICS
// ========================================

function updateMonthlyAnalytics() {

    const monthTransactions = getMonthlyTransactions();


    const monthlyIncome = monthTransactions
        .filter(function(transaction) {
            return transaction.type === "income";
        })
        .reduce(function(total, transaction) {
            return total + Number(transaction.amount);
        }, 0);


    const monthlyExpenses = monthTransactions
        .filter(function(transaction) {
            return transaction.type === "expense";
        })
        .reduce(function(total, transaction) {
            return total + Number(transaction.amount);
        }, 0);


    const monthlyBalance = monthlyIncome - monthlyExpenses;


    // Update monthly summary

    monthlyIncomeElement.textContent = formatCurrency(monthlyIncome);

    monthlyExpensesElement.textContent = formatCurrency(monthlyExpenses);

    monthlyBalanceElement.textContent = formatCurrency(monthlyBalance);


    // Update charts

    updateMonthlyChart(
        monthlyIncome,
        monthlyExpenses
    );

    updateCategoryBreakdown(monthTransactions);

}


// ========================================
// 15A. MONTH-TO-MONTH SPENDING COMPARISON
// ========================================

function getMonthComparisonData(monthValue) {

    const monthTransactions = transactions.filter(function(transaction) {
        return String(transaction.date || "").slice(0, 7) === monthValue;
    });

    const result = {
        income: 0,
        expenses: 0,
        net: 0,
        count: monthTransactions.length,
        categoryExpenses: Object.create(null)
    };

    monthTransactions.forEach(function(transaction) {

        const amount = Number(transaction.amount) || 0;

        if (transaction.type === "income") {
            result.income += amount;
            return;
        }

        if (transaction.type === "expense") {
            result.expenses += amount;

            const category = String(transaction.category || "Other");
            result.categoryExpenses[category] =
                (result.categoryExpenses[category] || 0) + amount;
        }

    });

    result.net = result.income - result.expenses;

    return result;

}


function formatComparisonMonth(monthValue) {

    const parts = String(monthValue).split("-");
    const year = Number(parts[0]);
    const month = Number(parts[1]);

    if (!year || !month || month < 1 || month > 12) {
        return "Selected month";
    }

    return new Date(year, month - 1, 1).toLocaleDateString("en-KE", {
        month: "long",
        year: "numeric"
    });

}


function formatSignedCurrency(amount) {

    const numericAmount = Number(amount) || 0;

    if (numericAmount > 0) {
        return "+ " + formatCurrency(numericAmount);
    }

    if (numericAmount < 0) {
        return "− " + formatCurrency(Math.abs(numericAmount));
    }

    return formatCurrency(0);

}


function getComparisonPercentage(firstAmount, secondAmount) {

    if (firstAmount === 0) {
        return secondAmount === 0 ? "0.0%" : "—";
    }

    const percentage = ((secondAmount - firstAmount) / Math.abs(firstAmount)) * 100;
    const sign = percentage > 0 ? "+" : "";

    return sign + percentage.toFixed(1) + "%";

}


function appendComparisonCell(row, value, className) {

    const cell = document.createElement("td");
    cell.textContent = value;

    if (className) {
        cell.className = className;
    }

    row.appendChild(cell);

    return cell;

}


function getChangeClass(difference, higherIsBetter) {

    if (difference === 0 || higherIsBetter === null) {
        return "change-neutral";
    }

    const isPositive = difference > 0;
    const isGood = higherIsBetter ? isPositive : !isPositive;

    return isGood ? "change-positive" : "change-negative";

}


function refreshMonthlyComparison() {

    if (
        !compareMonthAInput ||
        !compareMonthBInput ||
        !comparisonSummaryBody ||
        !comparisonCategoriesBody
    ) {
        return;
    }

    const monthA = compareMonthAInput.value;
    const monthB = compareMonthBInput.value;

    comparisonSummaryBody.innerHTML = "";
    comparisonCategoriesBody.innerHTML = "";
    comparisonInsight.textContent = "";
    comparisonInsight.className = "comparison-insight";
    comparisonMessage.textContent = "";
    comparisonMessage.className = "comparison-message";

    if (!monthA || !monthB) {
        comparisonMessage.textContent = "Select both months to see the comparison.";
        comparisonMessage.classList.add("comparison-message-warning");
        return;
    }

    if (monthA && monthB) {
        const selectedLabelA = formatComparisonMonth(monthA);
        const selectedLabelB = formatComparisonMonth(monthB);

        compareMonthALabel.textContent = selectedLabelA;
        compareMonthBLabel.textContent = selectedLabelB;
        compareCategoryMonthALabel.textContent = selectedLabelA;
        compareCategoryMonthBLabel.textContent = selectedLabelB;
    }

    if (monthA === monthB) {
        comparisonMessage.textContent = "Choose two different months to compare.";
        comparisonMessage.classList.add("comparison-message-warning");
        return;
    }

    const labelA = formatComparisonMonth(monthA);
    const labelB = formatComparisonMonth(monthB);

    const dataA = getMonthComparisonData(monthA);
    const dataB = getMonthComparisonData(monthB);

    const metrics = [
        { label: "Income", key: "income", higherIsBetter: true, isMoney: true },
        { label: "Expenses", key: "expenses", higherIsBetter: false, isMoney: true },
        { label: "Net balance", key: "net", higherIsBetter: true, isMoney: true },
        { label: "Transactions", key: "count", higherIsBetter: null, isMoney: false }
    ];

    metrics.forEach(function(metric) {

        const valueA = dataA[metric.key];
        const valueB = dataB[metric.key];
        const difference = valueB - valueA;
        const row = document.createElement("tr");

        appendComparisonCell(row, metric.label);
        appendComparisonCell(
            row,
            metric.isMoney ? formatCurrency(valueA) : valueA.toLocaleString("en-KE")
        );
        appendComparisonCell(
            row,
            metric.isMoney ? formatCurrency(valueB) : valueB.toLocaleString("en-KE")
        );

        let changeText;

        if (metric.isMoney) {
            changeText = formatSignedCurrency(difference) + " (" +
                getComparisonPercentage(valueA, valueB) + ")";
        } else {
            const sign = difference > 0 ? "+" : "";
            changeText = sign + difference.toLocaleString("en-KE");
        }

        appendComparisonCell(
            row,
            changeText,
            getChangeClass(difference, metric.higherIsBetter)
        );

        comparisonSummaryBody.appendChild(row);

    });

    // Compare expense totals by category across both months.
    const allCategories = Array.from(new Set([
        ...Object.keys(dataA.categoryExpenses),
        ...Object.keys(dataB.categoryExpenses)
    ])).sort(function(categoryA, categoryB) {
        const totalA = (dataA.categoryExpenses[categoryA] || 0) +
            (dataB.categoryExpenses[categoryA] || 0);
        const totalB = (dataA.categoryExpenses[categoryB] || 0) +
            (dataB.categoryExpenses[categoryB] || 0);
        return totalB - totalA;
    });

    if (allCategories.length === 0) {
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");
        emptyCell.colSpan = 4;
        emptyCell.textContent = "No expenses recorded in either selected month.";
        emptyCell.className = "comparison-empty-cell";
        emptyRow.appendChild(emptyCell);
        comparisonCategoriesBody.appendChild(emptyRow);
    } else {
        allCategories.forEach(function(category) {

            const amountA = dataA.categoryExpenses[category] || 0;
            const amountB = dataB.categoryExpenses[category] || 0;
            const difference = amountB - amountA;
            const row = document.createElement("tr");

            appendComparisonCell(row, category);
            appendComparisonCell(row, formatCurrency(amountA));
            appendComparisonCell(row, formatCurrency(amountB));
            appendComparisonCell(
                row,
                formatSignedCurrency(difference),
                getChangeClass(difference, false)
            );

            comparisonCategoriesBody.appendChild(row);

        });
    }

    // Give a plain-language explanation of the overall spending change.
    const expenseDifference = dataB.expenses - dataA.expenses;

    if (dataA.expenses === 0 && dataB.expenses === 0) {
        comparisonInsight.textContent = "No expenses were recorded in either " +
            labelA + " or " + labelB + ".";
        comparisonInsight.classList.add("comparison-insight-neutral");
    } else if (expenseDifference > 0) {
        const percentage = dataA.expenses > 0
            ? " (" + getComparisonPercentage(dataA.expenses, dataB.expenses) + ")"
            : " from zero";
        comparisonInsight.textContent = "Spending increased by " +
            formatCurrency(expenseDifference) + percentage + " in " + labelB +
            " compared with " + labelA + ".";
        comparisonInsight.classList.add("comparison-insight-warning");
    } else if (expenseDifference < 0) {
        comparisonInsight.textContent = "Spending decreased by " +
            formatCurrency(Math.abs(expenseDifference)) + " (" +
            Math.abs(Number(getComparisonPercentage(dataA.expenses, dataB.expenses).replace("%", ""))).toFixed(1) +
            "%) in " + labelB + " compared with " + labelA + ".";
        comparisonInsight.classList.add("comparison-insight-positive");
    } else {
        comparisonInsight.textContent = "Your total spending stayed the same in " +
            labelA + " and " + labelB + ".";
        comparisonInsight.classList.add("comparison-insight-neutral");
    }

}


// Update the comparison whenever either month is changed.

compareMonthAInput.addEventListener("change", refreshMonthlyComparison);
compareMonthBInput.addEventListener("change", refreshMonthlyComparison);


// Listen for the reporting month selection.

analyticsMonthInput.addEventListener("change", function() {

    updateMonthlyAnalytics();

});


// ========================================
// 15B. YEARLY FINANCIAL REPORTS
// ========================================

function getYearFinancialData(yearValue) {

    const year = String(yearValue);
    const yearTransactions = transactions.filter(function(transaction) {
        return String(transaction.date || "").slice(0, 4) === year;
    });

    const result = {
        year: year,
        income: 0,
        expenses: 0,
        net: 0,
        count: yearTransactions.length,
        categoryExpenses: Object.create(null),
        months: Array.from({ length: 12 }, function() {
            return { income: 0, expenses: 0, net: 0, count: 0 };
        })
    };

    yearTransactions.forEach(function(transaction) {

        const amount = Number(transaction.amount) || 0;
        const date = String(transaction.date || "");
        const monthNumber = Number(date.slice(5, 7));
        const monthData = monthNumber >= 1 && monthNumber <= 12
            ? result.months[monthNumber - 1]
            : null;

        if (monthData) {
            monthData.count += 1;
        }

        if (transaction.type === "income") {
            result.income += amount;
            if (monthData) monthData.income += amount;
            return;
        }

        if (transaction.type === "expense") {
            result.expenses += amount;
            if (monthData) monthData.expenses += amount;

            const category = String(transaction.category || "Other");
            result.categoryExpenses[category] =
                (result.categoryExpenses[category] || 0) + amount;
        }

    });

    result.net = result.income - result.expenses;

    result.months.forEach(function(month) {
        month.net = month.income - month.expenses;
    });

    return result;

}


function getYearlyReportOptions() {

    const currentYear = new Date().getFullYear();
    const transactionYears = transactions
        .map(function(transaction) {
            return Number(String(transaction.date || "").slice(0, 4));
        })
        .filter(function(year) {
            return Number.isInteger(year) && year >= 1900 && year <= 9999;
        });

    const earliestYear = transactionYears.length
        ? Math.min(currentYear - 5, ...transactionYears)
        : currentYear - 5;
    const latestYear = transactionYears.length
        ? Math.max(currentYear, ...transactionYears)
        : currentYear;

    const years = [];
    for (let year = earliestYear; year <= latestYear; year += 1) {
        years.push(year);
    }

    return years;

}


function populateYearlyReportYearOptions() {

    if (!yearlyReportYearInput || !yearlyCompareYearInput) return;

    const years = getYearlyReportOptions();
    const currentYear = new Date().getFullYear();
    const previousReportYear = yearlyReportYearInput.value || String(currentYear);
    const previousCompareYear = yearlyCompareYearInput.value || String(currentYear - 1);

    [yearlyReportYearInput, yearlyCompareYearInput].forEach(function(select) {
        const previousValue = select === yearlyReportYearInput
            ? previousReportYear
            : previousCompareYear;

        select.innerHTML = "";

        years.slice().reverse().forEach(function(year) {
            const option = document.createElement("option");
            option.value = String(year);
            option.textContent = String(year);
            select.appendChild(option);
        });

        if (years.includes(Number(previousValue))) {
            select.value = String(previousValue);
        } else {
            const fallbackYear = select === yearlyReportYearInput
                ? currentYear
                : Math.max(years[0], currentYear - 1);
            select.value = String(fallbackYear);
        }
    });

}


function initializeYearlyReportControls() {

    if (!yearlyReportYearInput || !yearlyCompareYearInput) return;

    populateYearlyReportYearOptions();

    const currentYear = new Date().getFullYear();
    yearlyReportYearInput.value = String(currentYear);
    yearlyCompareYearInput.value = String(currentYear - 1);

    yearlyReportYearInput.addEventListener("change", refreshYearlyReports);
    yearlyCompareYearInput.addEventListener("change", refreshYearlyReports);

    if (downloadYearlyPdfButton) {
        downloadYearlyPdfButton.addEventListener("click", generateYearlyPDF);
    }

}


function refreshYearlyReports() {

    if (
        !yearlyReportYearInput ||
        !yearlyCompareYearInput ||
        !yearlyComparisonSummaryBody ||
        !yearlyMonthlyBreakdownBody ||
        !yearlyCategoryBreakdownBody ||
        !yearlyCategoryComparisonBody
    ) {
        return;
    }

    populateYearlyReportYearOptions();

    const reportYear = yearlyReportYearInput.value;
    const compareYear = yearlyCompareYearInput.value;
    const reportData = getYearFinancialData(reportYear);
    const compareData = getYearFinancialData(compareYear);

    yearlyIncomeElement.textContent = formatCurrency(reportData.income);
    yearlyExpensesElement.textContent = formatCurrency(reportData.expenses);
    yearlyNetElement.textContent = formatCurrency(reportData.net);
    yearlyCountElement.textContent = reportData.count.toLocaleString("en-KE");

    yearlyReportYearHeading.textContent = reportYear;
    yearlyCompareYearHeading.textContent = compareYear;
    yearlyCategoryReportHeading.textContent = reportYear;
    yearlyCategoryCompareHeading.textContent = compareYear;

    yearlyReportMessage.textContent = reportData.count === 0
        ? "No transactions recorded for " + reportYear + ". The report will update when you add records for that year."
        : reportData.count.toLocaleString("en-KE") + " transaction(s) included in the " + reportYear + " report.";

    yearlyReportInsight.textContent = "";
    yearlyReportInsight.className = "comparison-insight";

    if (reportYear === compareYear) {
        yearlyReportInsight.textContent = "Choose two different years to see a year-to-year comparison.";
        yearlyReportInsight.classList.add("comparison-insight-warning");
    } else if (reportData.count === 0 && compareData.count === 0) {
        yearlyReportInsight.textContent = "No transactions were recorded in either " + reportYear + " or " + compareYear + ".";
        yearlyReportInsight.classList.add("comparison-insight-neutral");
    } else {
        const expenseDifference = reportData.expenses - compareData.expenses;
        if (expenseDifference > 0) {
            const percentage = compareData.expenses > 0
                ? " (" + getComparisonPercentage(compareData.expenses, reportData.expenses) + ")"
                : " from zero";
            yearlyReportInsight.textContent = "Expenses increased by " +
                formatCurrency(expenseDifference) + percentage + " in " + reportYear +
                " compared with " + compareYear + ".";
            yearlyReportInsight.classList.add("comparison-insight-warning");
        } else if (expenseDifference < 0) {
            yearlyReportInsight.textContent = "Expenses decreased by " +
                formatCurrency(Math.abs(expenseDifference)) + " (" +
                Math.abs(Number(getComparisonPercentage(compareData.expenses, reportData.expenses).replace("%", ""))).toFixed(1) +
                "%) in " + reportYear + " compared with " + compareYear + ".";
            yearlyReportInsight.classList.add("comparison-insight-positive");
        } else {
            yearlyReportInsight.textContent = "Total expenses were the same in " + reportYear + " and " + compareYear + ".";
            yearlyReportInsight.classList.add("comparison-insight-neutral");
        }
    }

    // Year-to-year summary.
    yearlyComparisonSummaryBody.innerHTML = "";

    if (reportYear === compareYear) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.textContent = "Select a different comparison year to view the changes.";
        cell.className = "comparison-empty-cell";
        row.appendChild(cell);
        yearlyComparisonSummaryBody.appendChild(row);
    } else {
        const metrics = [
            { label: "Income", key: "income", higherIsBetter: true, isMoney: true },
            { label: "Expenses", key: "expenses", higherIsBetter: false, isMoney: true },
            { label: "Net balance", key: "net", higherIsBetter: true, isMoney: true },
            { label: "Transactions", key: "count", higherIsBetter: null, isMoney: false }
        ];

        metrics.forEach(function(metric) {
            const reportValue = reportData[metric.key];
            const compareValue = compareData[metric.key];
            const difference = reportValue - compareValue;
            const row = document.createElement("tr");

            appendComparisonCell(row, metric.label);
            appendComparisonCell(
                row,
                metric.isMoney ? formatCurrency(reportValue) : reportValue.toLocaleString("en-KE")
            );
            appendComparisonCell(
                row,
                metric.isMoney ? formatCurrency(compareValue) : compareValue.toLocaleString("en-KE")
            );

            const changeText = metric.isMoney
                ? formatSignedCurrency(difference) + " (" + getComparisonPercentage(compareValue, reportValue) + ")"
                : (difference > 0 ? "+" : "") + difference.toLocaleString("en-KE");

            appendComparisonCell(row, changeText, getChangeClass(difference, metric.higherIsBetter));
            yearlyComparisonSummaryBody.appendChild(row);
        });
    }

    // Monthly breakdown for the selected report year.
    yearlyMonthlyBreakdownBody.innerHTML = "";
    reportData.months.forEach(function(monthData, index) {
        const row = document.createElement("tr");
        const monthLabel = new Date(Number(reportYear), index, 1).toLocaleDateString("en-KE", {
            month: "long"
        });

        appendComparisonCell(row, monthLabel);
        appendComparisonCell(row, formatCurrency(monthData.income));
        appendComparisonCell(row, formatCurrency(monthData.expenses));
        appendComparisonCell(
            row,
            formatCurrency(monthData.net),
            getChangeClass(monthData.net, true)
        );
        appendComparisonCell(row, monthData.count.toLocaleString("en-KE"));
        yearlyMonthlyBreakdownBody.appendChild(row);
    });

    // Spending by category for the selected year.
    yearlyCategoryBreakdownBody.innerHTML = "";
    const reportCategories = Object.entries(reportData.categoryExpenses)
        .sort(function(a, b) { return b[1] - a[1]; });

    if (reportCategories.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 3;
        cell.textContent = "No expense categories recorded for this year.";
        cell.className = "comparison-empty-cell";
        row.appendChild(cell);
        yearlyCategoryBreakdownBody.appendChild(row);
    } else {
        reportCategories.forEach(function(item) {
            const row = document.createElement("tr");
            const share = reportData.expenses > 0
                ? (item[1] / reportData.expenses) * 100
                : 0;

            appendComparisonCell(row, item[0]);
            appendComparisonCell(row, formatCurrency(item[1]));
            appendComparisonCell(row, share.toFixed(1) + "%");
            yearlyCategoryBreakdownBody.appendChild(row);
        });
    }

    // Compare category spending between the selected years.
    yearlyCategoryComparisonBody.innerHTML = "";

    if (reportYear === compareYear) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.textContent = "Select a different comparison year to compare category spending.";
        cell.className = "comparison-empty-cell";
        row.appendChild(cell);
        yearlyCategoryComparisonBody.appendChild(row);
    } else {
        const allCategories = Array.from(new Set([
            ...Object.keys(reportData.categoryExpenses),
            ...Object.keys(compareData.categoryExpenses)
        ])).sort(function(categoryA, categoryB) {
            const totalA = (reportData.categoryExpenses[categoryA] || 0) +
                (compareData.categoryExpenses[categoryA] || 0);
            const totalB = (reportData.categoryExpenses[categoryB] || 0) +
                (compareData.categoryExpenses[categoryB] || 0);
            return totalB - totalA;
        });

        if (allCategories.length === 0) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");
            cell.colSpan = 4;
            cell.textContent = "No expense categories recorded in either selected year.";
            cell.className = "comparison-empty-cell";
            row.appendChild(cell);
            yearlyCategoryComparisonBody.appendChild(row);
        } else {
            allCategories.forEach(function(category) {
                const reportAmount = reportData.categoryExpenses[category] || 0;
                const compareAmount = compareData.categoryExpenses[category] || 0;
                const difference = reportAmount - compareAmount;
                const row = document.createElement("tr");

                appendComparisonCell(row, category);
                appendComparisonCell(row, formatCurrency(reportAmount));
                appendComparisonCell(row, formatCurrency(compareAmount));
                appendComparisonCell(
                    row,
                    formatSignedCurrency(difference),
                    getChangeClass(difference, false)
                );
                yearlyCategoryComparisonBody.appendChild(row);
            });
        }
    }

}


function generateYearlyPDF() {

    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert("PDF library not loaded. Check your internet connection and try again.");
        return;
    }

    const reportYear = yearlyReportYearInput.value || String(new Date().getFullYear());
    const compareYear = yearlyCompareYearInput.value || String(Number(reportYear) - 1);
    const reportData = getYearFinancialData(reportYear);
    const compareData = getYearFinancialData(compareYear);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    const generatedDate = new Date().toLocaleString("en-KE", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
    let y = 14;

    function formatPdfMoney(amount) {
        return "KSh " + Number(amount || 0).toLocaleString("en-KE", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatPdfSignedMoney(amount) {
        const numericAmount = Number(amount) || 0;
        if (numericAmount > 0) return "+ " + formatPdfMoney(numericAmount);
        if (numericAmount < 0) return "- " + formatPdfMoney(Math.abs(numericAmount));
        return formatPdfMoney(0);
    }

    function formatPdfPercentage(baseAmount, reportAmount) {
        if (baseAmount === 0) return reportAmount === 0 ? "0.0%" : "—";
        const percentage = ((reportAmount - baseAmount) / Math.abs(baseAmount)) * 100;
        return (percentage > 0 ? "+" : "") + percentage.toFixed(1) + "%";
    }

    function drawPageHeader(continued) {
        doc.setFillColor(30, 64, 103);
        doc.roundedRect(margin, 14, contentWidth, 31, 3, 3, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);
        doc.text("LEDGERLY", margin + 7, 25);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(continued ? "ANNUAL FINANCIAL REPORT - CONTINUED" : "ANNUAL FINANCIAL REPORT", margin + 7, 34);
        doc.setFontSize(8);
        doc.text("Report year: " + reportYear + " | Compared with: " + compareYear, pageWidth - margin - 7, 25, { align: "right" });
        doc.text("Generated: " + generatedDate, pageWidth - margin - 7, 34, { align: "right" });
        doc.setTextColor(35, 45, 60);
        y = 54;
    }

    function ensurePdfSpace(requiredHeight) {
        if (y + requiredHeight > pageHeight - 19) {
            doc.addPage();
            drawPageHeader(true);
            return true;
        }
        return false;
    }

    function drawSectionHeading(label) {
        ensurePdfSpace(15);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(30, 50, 80);
        doc.text(label, margin, y);
        y += 7;
    }

    function drawPdfTable(title, headers, rows, widths, rightAlignedColumns) {
        drawSectionHeading(title);

        function drawTableHeader() {
            const headerHeight = 10;
            if (y + headerHeight > pageHeight - 19) {
                doc.addPage();
                drawPageHeader(true);
            }
            doc.setFillColor(30, 64, 103);
            doc.rect(margin, y, contentWidth, headerHeight, "F");
            doc.setFont("helvetica", "bold");
            doc.setFontSize(7.2);
            doc.setTextColor(255, 255, 255);
            let x = margin;
            headers.forEach(function(header, index) {
                const headerLines = doc.splitTextToSize(String(header), widths[index] - 4);
                doc.text(headerLines, x + 2, y + (headerLines.length > 1 ? 4 : 6.5));
                x += widths[index];
            });
            y += headerHeight;
        }

        drawTableHeader();

        const safeRows = rows.length ? rows : [["No records available for this section."]];
        safeRows.forEach(function(rowValues, rowIndex) {
            const cellLines = rowValues.map(function(value, index) {
                return doc.splitTextToSize(String(value), widths[index] - 4);
            });
            const rowHeight = Math.max(8, ...cellLines.map(function(lines) {
                return lines.length * 4 + 3;
            }));

            if (y + rowHeight > pageHeight - 19) {
                doc.addPage();
                drawPageHeader(true);
                drawTableHeader();
            }

            if (rowIndex % 2 === 0) {
                doc.setFillColor(245, 248, 252);
                doc.rect(margin, y, contentWidth, rowHeight, "F");
            }

            let x = margin;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(7.5);
            doc.setTextColor(45, 55, 70);

            cellLines.forEach(function(lines, index) {
                if (rightAlignedColumns.includes(index)) {
                    doc.text(lines, x + widths[index] - 2, y + 5, { align: "right" });
                } else {
                    doc.text(lines, x + 2, y + 5);
                }
                x += widths[index];
            });

            doc.setDrawColor(225, 229, 235);
            doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);
            y += rowHeight;
        });

        y += 7;
    }

    drawPageHeader(false);

    const overviewRows = [
        ["Total income", formatPdfMoney(reportData.income)],
        ["Total expenses", formatPdfMoney(reportData.expenses)],
        ["Net balance", formatPdfMoney(reportData.net)],
        ["Transactions recorded", reportData.count.toLocaleString("en-KE")]
    ];
    drawPdfTable("ANNUAL OVERVIEW - " + reportYear, ["Metric", "Total"], overviewRows, [130, 52], [1]);

    drawPdfTable("YEAR-TO-YEAR SUMMARY", ["Metric", reportYear, compareYear, "Change (report - comparison)"], [
        ["Income", formatPdfMoney(reportData.income), formatPdfMoney(compareData.income), formatPdfSignedMoney(reportData.income - compareData.income) + " (" + formatPdfPercentage(compareData.income, reportData.income) + ")"],
        ["Expenses", formatPdfMoney(reportData.expenses), formatPdfMoney(compareData.expenses), formatPdfSignedMoney(reportData.expenses - compareData.expenses) + " (" + formatPdfPercentage(compareData.expenses, reportData.expenses) + ")"],
        ["Net balance", formatPdfMoney(reportData.net), formatPdfMoney(compareData.net), formatPdfSignedMoney(reportData.net - compareData.net) + " (" + formatPdfPercentage(compareData.net, reportData.net) + ")"],
        ["Transactions", reportData.count.toLocaleString("en-KE"), compareData.count.toLocaleString("en-KE"), (reportData.count - compareData.count > 0 ? "+" : "") + (reportData.count - compareData.count).toLocaleString("en-KE")]
    ], [37, 43, 43, 59], [1, 2, 3]);

    drawPdfTable("MONTHLY BREAKDOWN - " + reportYear,
        ["Month", "Income", "Expenses", "Net balance", "Transactions"],
        reportData.months.map(function(month, index) {
            return [
                new Date(Number(reportYear), index, 1).toLocaleDateString("en-KE", { month: "long" }),
                formatPdfMoney(month.income),
                formatPdfMoney(month.expenses),
                formatPdfMoney(month.net),
                month.count.toLocaleString("en-KE")
            ];
        }),
        [32, 37.5, 37.5, 37.5, 37.5],
        [1, 2, 3, 4]
    );

    const categoryRows = Object.entries(reportData.categoryExpenses)
        .sort(function(a, b) { return b[1] - a[1]; })
        .map(function(item) {
            const share = reportData.expenses > 0 ? (item[1] / reportData.expenses) * 100 : 0;
            return [item[0], formatPdfMoney(item[1]), share.toFixed(1) + "%"];
        });

    drawPdfTable("SPENDING BY CATEGORY - " + reportYear,
        ["Category", "Total spent", "Share of expenses"],
        categoryRows,
        [100, 45, 37],
        [1, 2]
    );

    const comparedCategories = Array.from(new Set([
        ...Object.keys(reportData.categoryExpenses),
        ...Object.keys(compareData.categoryExpenses)
    ])).sort(function(a, b) {
        return ((reportData.categoryExpenses[b] || 0) + (compareData.categoryExpenses[b] || 0)) -
            ((reportData.categoryExpenses[a] || 0) + (compareData.categoryExpenses[a] || 0));
    }).map(function(category) {
        const reportAmount = reportData.categoryExpenses[category] || 0;
        const compareAmount = compareData.categoryExpenses[category] || 0;
        return [category, formatPdfMoney(reportAmount), formatPdfMoney(compareAmount), formatPdfSignedMoney(reportAmount - compareAmount)];
    });

    drawPdfTable("CATEGORY COMPARISON - " + reportYear + " VS " + compareYear,
        ["Category", reportYear, compareYear, "Change"],
        comparedCategories,
        [76, 35, 35, 36],
        [1, 2, 3]
    );

    const totalPages = doc.internal.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
        doc.setPage(page);
        doc.setDrawColor(210, 215, 225);
        doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(110, 110, 110);
        doc.text("Ledgerly | Annual Financial Report", margin, pageHeight - 8);
        doc.text("Page " + page + " of " + totalPages, pageWidth - margin, pageHeight - 8, { align: "right" });
    }

    doc.save("ledgerly-annual-report-" + reportYear + ".pdf");

}


// Set up the annual report controls. The first full refresh runs after the
// existing budget data has been loaded further down this file.
initializeYearlyReportControls();


// ========================================
// 16. REFRESH APPLICATION
// ========================================

function refreshApp() {

    refreshCategorySelects();
    refreshCategoryManagement();
    refreshTransactionList();

    calculateSummary();

    updateMonthlyAnalytics();

    refreshMonthlyComparison();

    refreshYearlyReports();

    refreshBudgetManagement();

}


// ========================================
// 17. INITIAL APPLICATION LOAD
// ========================================


// ========================================
// 18. PDF FINANCIAL REPORT GENERATION
// ========================================


function generateMonthlyPDF() {

    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert("PDF library not loaded. Check your internet connection.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const margin = 14;
    const contentWidth = pageWidth - margin * 2;

    const selectedMonth =
        analyticsMonthInput.value || getCurrentMonth();

    const monthTransactions = getMonthlyTransactions();

    const monthLabel = new Date(
        selectedMonth + "-01T00:00:00"
    ).toLocaleDateString("en-KE", {
        month: "long",
        year: "numeric"
    });

    const generatedDate = new Date().toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });

    // Currency formatting
    function formatMoney(amount) {
        return "KSh " + Number(amount || 0).toLocaleString(
            "en-KE",
            {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }
        );
    }

    // Calculate financial figures
    const monthlyIncome = monthTransactions
        .filter(t => t.type === "income")
        .reduce((sum, t) => sum + Number(t.amount), 0);

    const monthlyExpenses = monthTransactions
        .filter(t => t.type === "expense")
        .reduce((sum, t) => sum + Number(t.amount), 0);

    const monthlyBalance = monthlyIncome - monthlyExpenses;

    let y = 14;

    // ========================================
    // PAGE HEADER
    // ========================================

    function drawHeader(continued = false) {

        doc.setFillColor(30, 64, 103);

        doc.roundedRect(
            margin,
            14,
            contentWidth,
            29,
            3,
            3,
            "F"
        );

        doc.setTextColor(255, 255, 255);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);

        doc.text(
            "EXPENSE TRACKER V2",
            margin + 7,
            25
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);

        doc.text(
            continued
                ? "MONTHLY FINANCIAL REPORT - CONTINUED"
                : "MONTHLY FINANCIAL REPORT",
            margin + 7,
            35
        );

        doc.setFontSize(9);

        doc.text(
            monthLabel,
            pageWidth - margin - 7,
            25,
            { align: "right" }
        );

        doc.setFontSize(8);

        doc.text(
            "Generated: " + generatedDate,
            pageWidth - margin - 7,
            35,
            { align: "right" }
        );

        doc.setTextColor(30, 30, 30);

        y = 51;
    }

    // Start new page when required
    function checkSpace(requiredHeight) {

        if (y + requiredHeight > pageHeight - 20) {

            doc.addPage();

            drawHeader(true);

            return true;
        }

        return false;
    }

    drawHeader();

    // ========================================
    // FINANCIAL SUMMARY CARDS
    // ========================================

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);

    doc.text("FINANCIAL OVERVIEW", margin, y);

    y += 7;

    const cardGap = 4;
    const cardWidth = (contentWidth - cardGap * 2) / 3;
    const cardHeight = 25;

    const summaryCards = [
        {
            label: "TOTAL INCOME",
            value: formatMoney(monthlyIncome),
            background: [232, 245, 236],
            color: [22, 130, 65]
        },
        {
            label: "TOTAL EXPENSES",
            value: formatMoney(monthlyExpenses),
            background: [255, 235, 235],
            color: [200, 45, 45]
        },
        {
            label: "NET BALANCE",
            value: formatMoney(monthlyBalance),
            background: [235, 242, 255],
            color: monthlyBalance >= 0
                ? [30, 80, 160]
                : [200, 45, 45]
        }
    ];

    summaryCards.forEach(function(card, index) {

        const x = margin + index * (cardWidth + cardGap);

        doc.setFillColor(...card.background);

        doc.roundedRect(
            x,
            y,
            cardWidth,
            cardHeight,
            2,
            2,
            "F"
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(90, 90, 90);

        doc.text(
            card.label,
            x + 4,
            y + 8
        );

        doc.setFontSize(9);
        doc.setTextColor(...card.color);

        doc.text(
            card.value,
            x + 4,
            y + 18
        );

    });

    y += cardHeight + 13;

    // ========================================
    // CATEGORY BREAKDOWN
    // ========================================

    checkSpace(20);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 50, 80);

    doc.text("EXPENSES BY CATEGORY", margin, y);

    y += 9;

    const categoryTotals = {};

    monthTransactions.forEach(function(transaction) {

        if (transaction.type === "expense") {

            const category = transaction.category || "Other";

            categoryTotals[category] =
                (categoryTotals[category] || 0) +
                Number(transaction.amount);

        }

    });

    const categories = Object.entries(categoryTotals)
        .sort((a, b) => b[1] - a[1]);

    const maxCategoryAmount = Math.max(
        ...categories.map(item => item[1]),
        1
    );

    if (categories.length === 0) {

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);

        doc.text(
            "No expenses recorded for this month.",
            margin,
            y
        );

        y += 9;

    } else {

        categories.forEach(function(item) {

            checkSpace(13);

            const category = item[0];
            const amount = item[1];

            doc.setFont("helvetica", "bold");
            doc.setFontSize(9);
            doc.setTextColor(40, 40, 40);

            doc.text(category, margin, y);

            doc.setFont("helvetica", "normal");

            doc.text(
                formatMoney(amount),
                pageWidth - margin,
                y,
                { align: "right" }
            );

            // Background bar
            const barY = y + 3;

            doc.setFillColor(230, 233, 238);

            doc.roundedRect(
                margin,
                barY,
                contentWidth,
                3,
                1.5,
                1.5,
                "F"
            );

            // Category bar
            const barWidth =
                (amount / maxCategoryAmount) * contentWidth;

            doc.setFillColor(124, 58, 237);

            if (barWidth > 0) {

                doc.roundedRect(
                    margin,
                    barY,
                    Math.max(barWidth, 1),
                    3,
                    1.5,
                    1.5,
                    "F"
                );

            }

            y += 12;

        });

    }

    y += 5;

    // ========================================
    // TRANSACTION TABLE
    // ========================================

    function drawTableHeader() {

        const widths = [23, 18, 57, 34, 50];

        const headers = [
            "DATE",
            "TYPE",
            "DESCRIPTION",
            "CATEGORY",
            "AMOUNT"
        ];

        let x = margin;

        doc.setFillColor(30, 64, 103);

        doc.rect(
            margin,
            y,
            contentWidth,
            9,
            "F"
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);

        headers.forEach(function(header, index) {

            if (index === 4) {

                doc.text(
                    header,
                    x + widths[index] - 3,
                    y + 6,
                    { align: "right" }
                );

            } else {

                doc.text(
                    header,
                    x + 2,
                    y + 6
                );

            }

            x += widths[index];

        });

        y += 9;

    }

    checkSpace(20);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 50, 80);

    doc.text("TRANSACTION DETAILS", margin, y);

    y += 8;

    const columnWidths = [23, 18, 57, 34, 50];

    drawTableHeader();

    const sortedTransactions = [...monthTransactions].sort(
        (a, b) => new Date(b.date) - new Date(a.date)
    );

    if (sortedTransactions.length === 0) {

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(80, 80, 80);

        doc.text(
            "No transactions recorded for this month.",
            margin + 2,
            y + 7
        );

        y += 12;

    } else {

        sortedTransactions.forEach(function(transaction, index) {

            const date = String(transaction.date || "");

            const type = transaction.type === "income"
                ? "Income"
                : "Expense";

            const description = String(
                transaction.description || ""
            );

            const category = String(
                transaction.category || "Other"
            );

            const amount = formatMoney(transaction.amount);

            const descriptionLines = doc.splitTextToSize(
                description,
                columnWidths[2] - 4
            );

            const categoryLines = doc.splitTextToSize(
                category,
                columnWidths[3] - 4
            );

            const rowHeight = Math.max(
                10,
                descriptionLines.length * 4 + 4,
                categoryLines.length * 4 + 4
            );

            if (y + rowHeight > pageHeight - 20) {

                doc.addPage();

                drawHeader(true);

                doc.setFont("helvetica", "bold");
                doc.setFontSize(12);
                doc.setTextColor(30, 50, 80);

                doc.text(
                    "TRANSACTION DETAILS (CONTINUED)",
                    margin,
                    y
                );

                y += 8;

                drawTableHeader();

            }

            // Alternate row backgrounds
            if (index % 2 === 0) {

                doc.setFillColor(245, 248, 252);

                doc.rect(
                    margin,
                    y,
                    contentWidth,
                    rowHeight,
                    "F"
                );

            }

            let x = margin;

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(50, 50, 50);

            doc.text(date, x + 2, y + 6);

            x += columnWidths[0];

            // Color-coded transaction type
            if (transaction.type === "income") {
                doc.setTextColor(22, 130, 65);
            } else {
                doc.setTextColor(200, 45, 45);
            }

            doc.setFont("helvetica", "bold");

            doc.text(type, x + 2, y + 6);

            x += columnWidths[1];

            doc.setFont("helvetica", "normal");
            doc.setTextColor(50, 50, 50);

            doc.text(
                descriptionLines,
                x + 2,
                y + 5
            );

            x += columnWidths[2];

            doc.text(
                categoryLines,
                x + 2,
                y + 5
            );

            x += columnWidths[3];

            doc.setFont("helvetica", "bold");

            doc.setTextColor(
                transaction.type === "income" ? 22 : 200,
                transaction.type === "income" ? 130 : 45,
                transaction.type === "income" ? 65 : 45
            );

            doc.text(
                amount,
                x + columnWidths[4] - 3,
                y + 6,
                { align: "right" }
            );

            // Row divider
            doc.setDrawColor(225, 229, 235);

            doc.line(
                margin,
                y + rowHeight,
                pageWidth - margin,
                y + rowHeight
            );

            y += rowHeight;

        });

    }

    // ========================================
    // REPORT FOOTER AND PAGE NUMBERS
    // ========================================

    const totalPages = doc.internal.getNumberOfPages();

    for (let page = 1; page <= totalPages; page++) {

        doc.setPage(page);

        doc.setDrawColor(210, 215, 225);

        doc.line(
            margin,
            pageHeight - 15,
            pageWidth - margin,
            pageHeight - 15
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(110, 110, 110);

        doc.text(
            "Expense Tracker V2 | Financial Report",
            margin,
            pageHeight - 9
        );

        doc.text(
            "Page " + page + " of " + totalPages,
            pageWidth - margin,
            pageHeight - 9,
            { align: "right" }
        );

    }

    // Download PDF
    doc.save(
        "expense-tracker-" + selectedMonth + "-professional.pdf"
    );

}



// ========================================
// 19. PDF BUTTON EVENT
// ========================================

if (downloadPdfButton) {

    downloadPdfButton.addEventListener(
        "click",
        generateMonthlyPDF
    );

}

// ========================================
// 20. MONTHLY BUDGET MANAGEMENT
// ========================================


// Load saved budgets

let budgets = {};

try {

    const savedBudgets = LedgerlyDataStore.getJSON(
    "budgets",
    {}
);

    if (
        savedBudgets &&
        typeof savedBudgets === "object" &&
        !Array.isArray(savedBudgets)
    ) {
        budgets = savedBudgets;
    }

} catch (error) {

    console.error("Error loading budgets:", error);

}


// Recover any category names referenced by older saved category budgets.
const categoryNamesInBudgets = [];
Object.values(budgets).forEach(function(monthRecord) {
    const savedCategoryBudgets = monthRecord && monthRecord.categories;
    if (!savedCategoryBudgets || typeof savedCategoryBudgets !== "object") return;
    Object.keys(savedCategoryBudgets).forEach(function(categoryName) {
        categoryNamesInBudgets.push({
            category: categoryName,
            type: "expense"
        });
    });
});
categories = normalizeCategoryRecords(
    categories,
    transactions.concat(categoryNamesInBudgets)
);
saveCategories();

// Budget DOM elements

const budgetMonthInput = document.getElementById("budget-month");

const overallBudgetForm = document.getElementById("overall-budget-form");

const overallBudgetAmountInput = document.getElementById(
    "overall-budget-amount"
);

const categoryBudgetForm = document.getElementById("category-budget-form");

const budgetCategoryInput = document.getElementById("budget-category");

const categoryBudgetAmountInput = document.getElementById(
    "category-budget-amount"
);

const budgetOverview = document.getElementById("budget-overview");

const categoryBudgetList = document.getElementById(
    "category-budget-list"
);

const budgetAlertsDashboard = document.getElementById("budget-alerts-dashboard");
const budgetAlertsList = document.getElementById("budget-alerts-list");
const budgetAlertsCount = document.getElementById("budget-alerts-count");
const budgetAlertsPeriod = document.getElementById("budget-alerts-period");
const budgetAlertsOverview = document.getElementById("budget-alerts-overview");


// ========================================
// CUSTOM CATEGORY MANAGEMENT
// ========================================

function setCategoryManagementStatus(message, statusType) {
    if (!categoryManagementStatus) return;
    categoryManagementStatus.textContent = message || "";
    categoryManagementStatus.className = "category-management-status";
    if (statusType) categoryManagementStatus.classList.add(statusType);
}

function populateSelect(selectElement, placeholderText, optionItems, selectedValue) {
    if (!selectElement) return;
    selectElement.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = placeholderText;
    selectElement.appendChild(placeholder);

    optionItems.forEach(function(category) {
        const option = document.createElement("option");
        option.value = category.name;
        option.textContent = (category.icon ? category.icon + " " : "") + category.name;
        selectElement.appendChild(option);
    });

    if (optionItems.some(function(category) { return category.name === selectedValue; })) {
        selectElement.value = selectedValue;
    } else {
        selectElement.value = "";
    }
}

function refreshCategorySelects() {
    const previousTransactionCategory = categoryInput ? categoryInput.value : "";
    const previousFilterCategory = filterCategory ? filterCategory.value : "All";
    const previousBudgetCategory = budgetCategoryInput ? budgetCategoryInput.value : "";
    const selectedTransactionType = transactionTypeInput ? transactionTypeInput.value : "";

    const sortedCategories = categories.slice().sort(function(a, b) {
        return a.name.localeCompare(b.name);
    });

    const transactionCategories = sortedCategories.filter(function(category) {
        return !selectedTransactionType || categorySupportsTransactionType(category, selectedTransactionType);
    });
    populateSelect(categoryInput, selectedTransactionType ? "Select category" : "Select transaction type first", transactionCategories, previousTransactionCategory);

    if (filterCategory) {
        filterCategory.innerHTML = "";
        const allOption = document.createElement("option");
        allOption.value = "All";
        allOption.textContent = "All categories";
        filterCategory.appendChild(allOption);
        sortedCategories.forEach(function(category) {
            const option = document.createElement("option");
            option.value = category.name;
            option.textContent = (category.icon ? category.icon + " " : "") + category.name;
            filterCategory.appendChild(option);
        });
        filterCategory.value = sortedCategories.some(function(category) {
            return category.name === previousFilterCategory;
        }) ? previousFilterCategory : "All";
    }

    const expenseCategories = sortedCategories.filter(function(category) {
        return categorySupportsTransactionType(category, "expense");
    });
    populateSelect(budgetCategoryInput, "Select expense category", expenseCategories, previousBudgetCategory);
}

function getCategoryUsage(categoryName) {
    const transactionCount = transactions.filter(function(transaction) {
        return String(transaction.category || "").toLocaleLowerCase() === categoryName.toLocaleLowerCase();
    }).length;

    let budgetCount = 0;
    Object.values(budgets || {}).forEach(function(monthRecord) {
        const savedCategoryBudgets = monthRecord && monthRecord.categories;
        if (savedCategoryBudgets && Object.prototype.hasOwnProperty.call(savedCategoryBudgets, categoryName)) {
            budgetCount += 1;
        }
    });

    return { transactionCount, budgetCount };
}

function resetCategoryForm() {
    editingCategoryId = null;
    categoryForm.reset();
    categoryIconInput.value = "📁";
    categoryColorInput.value = "#64748b";
    categoryTypeManagerInput.value = "expense";
    categoryFormHeading.textContent = "Add a category";
    saveCategoryButton.textContent = "＋ Add category";
    cancelCategoryEditButton.hidden = true;
}

function refreshCategoryManagement() {
    if (!categoryListElement) return;
    categoryListElement.innerHTML = "";

    const sortedCategories = categories.slice().sort(function(a, b) {
        const typeOrder = { expense: 0, income: 1, both: 2 };
        return typeOrder[a.type] - typeOrder[b.type] || a.name.localeCompare(b.name);
    });

    if (categoryTotalCountElement) {
        categoryTotalCountElement.textContent = sortedCategories.length + (sortedCategories.length === 1 ? " category" : " categories");
    }

    if (sortedCategories.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "category-empty-state";
        emptyMessage.textContent = "No categories yet. Use the form to create your first category.";
        categoryListElement.appendChild(emptyMessage);
        return;
    }

    const groupLabels = {
        expense: "Expense categories",
        income: "Income categories",
        both: "Shared categories"
    };

    ["expense", "income", "both"].forEach(function(groupType) {
        const groupCategories = sortedCategories.filter(function(category) {
            return category.type === groupType;
        });
        if (groupCategories.length === 0) return;

        const group = document.createElement("section");
        group.className = "category-group";
        const heading = document.createElement("h4");
        heading.textContent = groupLabels[groupType];
        group.appendChild(heading);

        const grid = document.createElement("div");
        grid.className = "category-items-grid";

        groupCategories.forEach(function(category) {
            const item = document.createElement("article");
            item.className = "category-item-card";

            const identity = document.createElement("div");
            identity.className = "category-item-identity";

            const icon = document.createElement("span");
            icon.className = "category-item-icon";
            icon.textContent = category.icon || "📁";
            icon.style.color = category.color;
            icon.style.backgroundColor = category.color + "18";
            icon.style.borderColor = category.color + "35";

            const details = document.createElement("div");
            details.className = "category-item-details";
            const name = document.createElement("strong");
            name.textContent = category.name;
            const type = document.createElement("span");
            type.textContent = groupType === "both" ? "Income & expenses" : groupType === "income" ? "Income" : "Expenses";
            details.appendChild(name);
            details.appendChild(type);
            identity.appendChild(icon);
            identity.appendChild(details);

            const actions = document.createElement("div");
            actions.className = "category-item-actions";

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "category-action-btn edit";
            editButton.textContent = "Edit";
            editButton.addEventListener("click", function() {
                editingCategoryId = category.id;
                categoryNameInput.value = category.name;
                categoryTypeManagerInput.value = category.type;
                categoryIconInput.value = category.icon || "📁";
                categoryColorInput.value = category.color || "#64748b";
                categoryFormHeading.textContent = "Edit category";
                saveCategoryButton.textContent = "Save changes";
                cancelCategoryEditButton.hidden = false;
                setCategoryManagementStatus("Editing “" + category.name + "”. Update the details and save.");
                categoryNameInput.focus();
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "category-action-btn delete";
            deleteButton.textContent = "Delete";
            deleteButton.addEventListener("click", function() {
                const usage = getCategoryUsage(category.name);
                if (usage.transactionCount > 0 || usage.budgetCount > 0) {
                    const reasons = [];
                    if (usage.transactionCount > 0) reasons.push(usage.transactionCount + " transaction(s)");
                    if (usage.budgetCount > 0) reasons.push(usage.budgetCount + " saved category budget(s)");
                    setCategoryManagementStatus(
                        "“" + category.name + "” cannot be deleted because it is used by " + reasons.join(" and ") + ". Rename it instead if needed.",
                        "error"
                    );
                    return;
                }

                if (!window.confirm("Delete the “" + category.name + "” category? This cannot be undone.")) return;

                categories = categories.filter(function(item) { return item.id !== category.id; });
                saveCategories();
                refreshCategorySelects();
                refreshCategoryManagement();
                refreshApp();
                setCategoryManagementStatus("Category deleted.", "success");
            });

            actions.appendChild(editButton);
            actions.appendChild(deleteButton);
            item.appendChild(identity);
            item.appendChild(actions);
            grid.appendChild(item);
        });

        group.appendChild(grid);
        categoryListElement.appendChild(group);
    });
}

if (transactionTypeInput) {
    transactionTypeInput.addEventListener("change", function() {
        refreshCategorySelects();
    });
}

if (categoryForm) {
    categoryForm.addEventListener("submit", function(event) {
        event.preventDefault();

        const name = categoryNameInput.value.trim();
        const type = categoryTypeManagerInput.value;
        const icon = categoryIconInput.value.trim() || "📁";
        const color = categoryColorInput.value;

        if (!name) {
            setCategoryManagementStatus("Enter a category name.", "error");
            return;
        }
        if (name.toLocaleLowerCase() === "all") {
            setCategoryManagementStatus("“All” is reserved for the transaction filter. Choose another category name.", "error");
            return;
        }
        if (!["income", "expense", "both"].includes(type)) {
            setCategoryManagementStatus("Choose a valid category type.", "error");
            return;
        }
        if (categories.some(function(category) {
            return category.name.toLocaleLowerCase() === name.toLocaleLowerCase() && category.id !== editingCategoryId;
        })) {
            setCategoryManagementStatus("A category with that name already exists. Choose a different name.", "error");
            return;
        }

        const existingCategory = editingCategoryId
            ? categories.find(function(category) { return category.id === editingCategoryId; })
            : null;
        let transactionFormUsedOldName = false;

        if (existingCategory) {
            const linkedTransactions = transactions.filter(function(transaction) {
                return String(transaction.category || "").toLocaleLowerCase() === existingCategory.name.toLocaleLowerCase();
            });
            const incompatibleTransaction = linkedTransactions.some(function(transaction) {
                return type !== "both" && transaction.type !== type;
            });
            if (incompatibleTransaction) {
                setCategoryManagementStatus(
                    "This category is already used by transactions of another type. Keep it as “Income and expenses” or change those transactions first.",
                    "error"
                );
                return;
            }

            const currentUsage = getCategoryUsage(existingCategory.name);
            if (currentUsage.budgetCount > 0 && type === "income") {
                setCategoryManagementStatus(
                    "This category has saved expense budgets. Keep it as an expense category or set it to “Income and expenses”.",
                    "error"
                );
                return;
            }

            const oldName = existingCategory.name;
            transactionFormUsedOldName = categoryInput.value === oldName;
            if (oldName !== name) {
                transactions.forEach(function(transaction) {
                    if (String(transaction.category || "").toLocaleLowerCase() === oldName.toLocaleLowerCase()) {
                        transaction.category = name;
                    }
                });

                Object.values(budgets || {}).forEach(function(monthRecord) {
                    if (!monthRecord || !monthRecord.categories) return;
                    if (Object.prototype.hasOwnProperty.call(monthRecord.categories, oldName)) {
                        const oldAmount = Number(monthRecord.categories[oldName]) || 0;
                        const newAmount = Number(monthRecord.categories[name]) || 0;
                        monthRecord.categories[name] = newAmount + oldAmount;
                        delete monthRecord.categories[oldName];
                    }
                });
                saveTransactions();
                saveBudgets();
            }

            existingCategory.name = name;
            existingCategory.type = type;
            existingCategory.icon = icon;
            existingCategory.color = color;
        } else {
            categories.push({
                id: createCategoryId(),
                name: name,
                type: type,
                icon: icon,
                color: color
            });
        }

        saveCategories();
        resetCategoryForm();
        refreshCategorySelects();
        if (transactionFormUsedOldName) {
            categoryInput.value = name;
        }
        refreshCategoryManagement();
        refreshApp();
        setCategoryManagementStatus(existingCategory ? "Category updated successfully." : "Category added successfully.", "success");
    });
}

if (cancelCategoryEditButton) {
    cancelCategoryEditButton.addEventListener("click", function() {
        resetCategoryForm();
        setCategoryManagementStatus("Category editing cancelled.");
    });
}


// Save budgets

function saveBudgets() {
    LedgerlyDataStore.setJSON("budgets", budgets);
}


// Get or create monthly budget record

function getBudgetRecord(month) {

    if (
        !budgets[month] ||
        typeof budgets[month] !== "object" ||
        Array.isArray(budgets[month])
    ) {

        budgets[month] = {};

    }

    if (
        !budgets[month].categories ||
        typeof budgets[month].categories !== "object" ||
        Array.isArray(budgets[month].categories)
    ) {

        budgets[month].categories = {};

    }

    return budgets[month];

}


// Format currency

function formatBudgetMoney(amount) {

    return "KSh " + Number(amount || 0).toLocaleString(
        "en-KE",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    );

}


// Calculate budget status

function getBudgetStatus(spent, budget) {

    const safeBudget = Number(budget) || 0;
    const safeSpent = Number(spent) || 0;

    if (safeBudget <= 0) {
        return "good";
    }

    if (safeSpent > safeBudget) {
        return "exceeded";
    }

    const percentage = (safeSpent / safeBudget) * 100;

    if (percentage >= 90) {
        return "critical";
    }

    if (percentage >= 75) {
        return "warning";
    }

    return "good";

}


// Generate budget feedback

function getBudgetFeedback(spent, budget) {

    const status = getBudgetStatus(spent, budget);

    const percentage = (spent / budget) * 100;

    const remaining = Math.max(budget - spent, 0);

    let message = "";

    if (status === "exceeded") {

        message =
            "Budget exceeded by " +
            formatBudgetMoney(spent - budget) +
            ".";

    } else if (status === "critical") {

        message =
            "Critical: You have used " +
            percentage.toFixed(0) +
            "% of this budget. " +
            formatBudgetMoney(remaining) +
            " remaining.";

    } else if (status === "warning") {

        message =
            "Warning: You have used " +
            percentage.toFixed(0) +
            "% of this budget. " +
            formatBudgetMoney(remaining) +
            " remaining.";

    } else {

        message =
            "You are within budget. " +
            formatBudgetMoney(remaining) +
            " remaining.";

    }

    return {
        status: status,
        message: message
    };

}


// Create progress bar

function createBudgetProgressBar(spent, budget, status) {

    const track = document.createElement("div");

    track.className = "budget-progress-track";

    const fill = document.createElement("div");

    fill.className = "budget-progress-fill " + status;

    const percentage = budget > 0
        ? (spent / budget) * 100
        : 0;

    fill.style.width = Math.min(percentage, 100) + "%";

    track.appendChild(fill);

    return track;

}


// Create status message

function createBudgetStatus(message, status) {

    const element = document.createElement("div");

    element.className = "budget-status " + status;

    element.textContent = message;

    return element;

}


// ========================================
// BUDGET ALERT CALCULATIONS AND DISPLAY
// ========================================

function getBudgetAlertData(month) {

    const monthBudget = getBudgetRecord(month);
    const monthExpenses = transactions.filter(function(transaction) {
        return (
            transaction.type === "expense" &&
            String(transaction.date || "").startsWith(month)
        );
    });

    const totalSpent = monthExpenses.reduce(function(total, transaction) {
        return total + (Number(transaction.amount) || 0);
    }, 0);

    const budgetItems = [];
    const overallBudget = Number(monthBudget.overall) || 0;

    if (overallBudget > 0) {
        budgetItems.push({
            label: "Overall monthly budget",
            spent: totalSpent,
            budget: overallBudget
        });
    }

    const categoryBudgets = monthBudget.categories || {};
    Object.keys(categoryBudgets).forEach(function(category) {
        const categoryBudget = Number(categoryBudgets[category]) || 0;
        if (categoryBudget <= 0) return;

        const categorySpent = monthExpenses.reduce(function(total, transaction) {
            if (String(transaction.category || "Other") !== category) return total;
            return total + (Number(transaction.amount) || 0);
        }, 0);

        budgetItems.push({
            label: category,
            spent: categorySpent,
            budget: categoryBudget
        });
    });

    const alerts = budgetItems.map(function(item) {
        const status = getBudgetStatus(item.spent, item.budget);
        const feedback = getBudgetFeedback(item.spent, item.budget);
        return {
            label: item.label,
            spent: item.spent,
            budget: item.budget,
            percentage: (item.spent / item.budget) * 100,
            status: status,
            message: feedback.message
        };
    }).filter(function(item) {
        return item.status !== "good";
    }).sort(function(a, b) {
        const priority = { exceeded: 3, critical: 2, warning: 1 };
        return (priority[b.status] - priority[a.status]) || (b.percentage - a.percentage);
    });

    return {
        alerts: alerts,
        hasBudgets: budgetItems.length > 0,
        budgetCount: budgetItems.length
    };
}


function formatBudgetMonthLabel(month) {
    const parts = String(month || "").split("-");
    if (parts.length !== 2) return month || "selected month";
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    return date.toLocaleDateString("en-KE", { month: "long", year: "numeric" });
}


function createBudgetAlertCard(alert, compact) {
    const card = document.createElement("div");
    card.className = "budget-alert-item " + alert.status + (compact ? " compact" : "");

    const heading = document.createElement("div");
    heading.className = "budget-alert-item-heading";

    const label = document.createElement("strong");
    label.textContent = alert.label;

    const percentage = document.createElement("span");
    percentage.className = "budget-alert-percentage";
    percentage.textContent = alert.percentage.toFixed(1) + "% used";

    heading.appendChild(label);
    heading.appendChild(percentage);

    const detail = document.createElement("p");
    detail.textContent = alert.message;

    card.appendChild(heading);
    card.appendChild(detail);
    return card;
}


function refreshBudgetAlertsDashboard() {
    if (!budgetAlertsDashboard || !budgetAlertsList) return;

    const month = getCurrentMonth();
    const data = getBudgetAlertData(month);
    const alerts = data.alerts;

    budgetAlertsList.innerHTML = "";
    if (budgetAlertsPeriod) {
        budgetAlertsPeriod.textContent = "Alerts for " + formatBudgetMonthLabel(month);
    }

    if (budgetAlertsCount) {
        budgetAlertsCount.textContent = alerts.length
            ? alerts.length + " alert" + (alerts.length === 1 ? "" : "s")
            : "No alerts";
        budgetAlertsCount.className = "budget-alert-count";
        if (alerts.length) budgetAlertsCount.classList.add(alerts[0].status);
        else budgetAlertsCount.classList.add("good");
    }

    if (alerts.length) {
        alerts.forEach(function(alert) {
            budgetAlertsList.appendChild(createBudgetAlertCard(alert, false));
        });
        return;
    }

    const empty = document.createElement("p");
    empty.className = "budget-alerts-empty";
    empty.textContent = data.hasBudgets
        ? "All clear. Your spending is below the 75% alert threshold for this month."
        : "No budgets set for this month yet. Add an overall or category budget to start receiving alerts.";
    budgetAlertsList.appendChild(empty);
}


function refreshBudgetAlertsOverview(month) {
    if (!budgetAlertsOverview) return;

    const data = getBudgetAlertData(month);
    budgetAlertsOverview.innerHTML = "";

    if (!data.alerts.length) {
        return;
    }

    const heading = document.createElement("div");
    heading.className = "budget-alerts-inline-heading";

    const title = document.createElement("strong");
    title.textContent = "Attention needed";

    const count = document.createElement("span");
    count.textContent = data.alerts.length + " budget alert" + (data.alerts.length === 1 ? "" : "s");

    heading.appendChild(title);
    heading.appendChild(count);
    budgetAlertsOverview.appendChild(heading);

    const list = document.createElement("div");
    list.className = "budget-alerts-inline-list";
    data.alerts.forEach(function(alert) {
        list.appendChild(createBudgetAlertCard(alert, true));
    });
    budgetAlertsOverview.appendChild(list);
}


// ========================================
// UPDATE BUDGET DASHBOARD
// ========================================

function refreshBudgetManagement() {

    if (
        !budgetMonthInput ||
        !budgetOverview ||
        !categoryBudgetList
    ) {
        return;
    }


    const selectedMonth =
        budgetMonthInput.value || getCurrentMonth();

    refreshBudgetAlertsDashboard();
    refreshBudgetAlertsOverview(selectedMonth);

    const monthBudget = getBudgetRecord(selectedMonth);


    // Get expenses for selected month

    const monthlyExpenses = transactions.filter(function(transaction) {

        return (
            transaction.type === "expense" &&
            String(transaction.date || "").startsWith(selectedMonth)
        );

    });


    // Calculate total monthly spending

    const totalSpent = monthlyExpenses.reduce(
        function(total, transaction) {

            return total + Number(transaction.amount || 0);

        },
        0
    );


    // Get overall budget

    const overallBudget = Number(monthBudget.overall) || 0;


    // Clear previous display

    budgetOverview.innerHTML = "";

    budgetOverview.className = "budget-overview";


    // ========================================
    // OVERALL MONTHLY BUDGET
    // ========================================

    if (overallBudget <= 0) {

        const message = document.createElement("p");

        message.className = "budget-empty";

        message.textContent =
            "No overall monthly budget has been set. " +
            "Enter your budget above to start tracking.";

        budgetOverview.appendChild(message);

    } else {

        const card = document.createElement("div");

        card.className = "budget-overview-card";


        const heading = document.createElement("div");

        heading.className = "budget-progress-heading";


        const title = document.createElement("strong");

        title.textContent = "Overall Monthly Budget";


        const figures = document.createElement("span");

        figures.textContent =
            formatBudgetMoney(totalSpent) +
            " / " +
            formatBudgetMoney(overallBudget);


        heading.appendChild(title);

        heading.appendChild(figures);


        const feedback = getBudgetFeedback(
            totalSpent,
            overallBudget
        );


        card.appendChild(heading);

        card.appendChild(
            createBudgetProgressBar(
                totalSpent,
                overallBudget,
                feedback.status
            )
        );


        const percentage = (totalSpent / overallBudget) * 100;

        const percentageText = document.createElement("p");

        percentageText.textContent =
            "Budget used: " + percentage.toFixed(1) + "%";


        card.appendChild(percentageText);

        card.appendChild(
            createBudgetStatus(
                feedback.message,
                feedback.status
            )
        );


        budgetOverview.appendChild(card);

    }


    // ========================================
    // CATEGORY BUDGET TRACKING
    // ========================================

    categoryBudgetList.innerHTML = "";


    // Include categories with budgets and categories with spending

    const categorySet = new Set(

        Object.keys(monthBudget.categories).filter(function(category) {

            return Number(monthBudget.categories[category]) > 0;

        })

    );


    monthlyExpenses.forEach(function(transaction) {

        categorySet.add(
            String(transaction.category || "Other")
        );

    });


    const categories = Array.from(categorySet).sort();


    if (categories.length === 0) {

        const message = document.createElement("p");

        message.className = "budget-empty";

        message.textContent =
            "No category budgets or expenses recorded for this month.";

        categoryBudgetList.appendChild(message);

        return;

    }


    categories.forEach(function(category) {


        // Get category budget

        const categoryBudget =
            Number(monthBudget.categories[category]) || 0;


        // Calculate category spending

        const categorySpent = monthlyExpenses

            .filter(function(transaction) {

                return transaction.category === category;

            })

            .reduce(function(total, transaction) {

                return total + Number(transaction.amount || 0);

            }, 0);


        // Create category item

        const item = document.createElement("div");

        item.className = "budget-category-item";


        // Category heading

        const heading = document.createElement("div");

        heading.className = "budget-category-heading";


        const categoryName = document.createElement("strong");

        categoryName.textContent = category;


        const amountText = document.createElement("span");


        if (categoryBudget > 0) {

            amountText.textContent =
                formatBudgetMoney(categorySpent) +
                " / " +
                formatBudgetMoney(categoryBudget);

        } else {

            amountText.textContent =
                formatBudgetMoney(categorySpent) +
                " spent";

        }


        heading.appendChild(categoryName);

        heading.appendChild(amountText);

        item.appendChild(heading);


        // Display progress or missing budget message

        if (categoryBudget > 0) {

            const feedback = getBudgetFeedback(
                categorySpent,
                categoryBudget
            );


            const percentage = document.createElement("p");

            percentage.textContent =
                "Budget used: " +
                ((categorySpent / categoryBudget) * 100).toFixed(1) +
                "%";


            item.appendChild(

                createBudgetProgressBar(
                    categorySpent,
                    categoryBudget,
                    feedback.status
                )

            );


            item.appendChild(percentage);


            item.appendChild(

                createBudgetStatus(
                    feedback.message,
                    feedback.status
                )

            );

        } else {

            const message = document.createElement("p");

            message.className = "budget-muted";

            message.textContent =
                "No budget set for this category. " +
                "Use the form above to add one.";

            item.appendChild(message);

        }


        categoryBudgetList.appendChild(item);

    });

}


// ========================================
// LOAD BUDGET FORM VALUES
// ========================================

function loadBudgetFormValues() {

    if (!budgetMonthInput) {
        return;
    }

    const month = budgetMonthInput.value || getCurrentMonth();

    const monthBudget = getBudgetRecord(month);


    if (overallBudgetAmountInput) {

        overallBudgetAmountInput.value =
            Number(monthBudget.overall) > 0
                ? monthBudget.overall
                : "";

    }


    if (budgetCategoryInput && categoryBudgetAmountInput) {

        const selectedCategory = budgetCategoryInput.value;

        const savedAmount =
            Number(monthBudget.categories[selectedCategory]) || 0;

        categoryBudgetAmountInput.value =
            savedAmount > 0 ? savedAmount : "";

    }

}


// ========================================
// SET DEFAULT BUDGET MONTH
// ========================================

if (budgetMonthInput) {

    budgetMonthInput.value = getCurrentMonth();

}


// ========================================
// SAVE OVERALL MONTHLY BUDGET
// ========================================

if (overallBudgetForm) {

    overallBudgetForm.addEventListener("submit", function(event) {

        event.preventDefault();


        const amount = Number(overallBudgetAmountInput.value);

        if (!Number.isFinite(amount) || amount <= 0) {

            alert("Please enter a valid monthly budget.");

            return;

        }


        const month =
            budgetMonthInput.value || getCurrentMonth();


        const monthBudget = getBudgetRecord(month);


        monthBudget.overall = amount;


        saveBudgets();

        refreshBudgetManagement();


        alert("Monthly budget saved successfully!");

    });

}


// ========================================
// SAVE CATEGORY BUDGET
// ========================================

if (categoryBudgetForm) {

    categoryBudgetForm.addEventListener("submit", function(event) {

        event.preventDefault();


        const category = budgetCategoryInput.value;

        const amount = Number(categoryBudgetAmountInput.value);


        if (category === "") {

            alert("Please select a category.");

            return;

        }


        if (!Number.isFinite(amount) || amount <= 0) {

            alert("Please enter a valid category budget.");

            return;

        }


        const month =
            budgetMonthInput.value || getCurrentMonth();


        const monthBudget = getBudgetRecord(month);


        monthBudget.categories[category] = amount;


        saveBudgets();

        refreshBudgetManagement();


        alert("Category budget saved successfully!");

    });

}


// ========================================
// BUDGET MONTH AND CATEGORY EVENTS
// ========================================

if (budgetMonthInput) {

    budgetMonthInput.addEventListener("change", function() {

        loadBudgetFormValues();

        refreshBudgetManagement();

    });

}


if (budgetCategoryInput) {

    budgetCategoryInput.addEventListener("change", function() {

        loadBudgetFormValues();

    });

}


// Load existing budget values

loadBudgetFormValues();


refreshApp();


// ========================================
// 21. SAVINGS GOALS V2
// ========================================


// LOAD SAVINGS GOALS

let savingsGoals = [];

try {

    const savedGoals = LedgerlyDataStore.getJSON(
    "savingsGoals",
    []
    );
    if (Array.isArray(savedGoals)) {

        savingsGoals = savedGoals
            .filter(goal => goal && typeof goal === "object")
            .map(function(goal, index) {

                return {
                    id: String(goal.id || "goal-" + Date.now() + "-" + index),
                    name: String(goal.name || "Savings Goal"),
                    targetAmount: Number(goal.targetAmount) || 0,
                    savedAmount: Math.max(0, Number(goal.savedAmount) || 0),
                    deadline: String(goal.deadline || ""),
                    createdAt: goal.createdAt || new Date().toISOString(),
                    contributions: Array.isArray(goal.contributions)
                        ? goal.contributions
                        : []
                };

            })
            .filter(goal =>
                Number.isFinite(goal.targetAmount) &&
                goal.targetAmount > 0
            );

    }

} catch (error) {

    console.error("Error loading savings goals:", error);

}


// DOM ELEMENTS

const savingsGoalForm = document.getElementById(
    "savings-goal-form"
);

const savingsGoalNameInput = document.getElementById(
    "savings-goal-name"
);

const savingsGoalTargetInput = document.getElementById(
    "savings-goal-target"
);

const savingsGoalDeadlineInput = document.getElementById(
    "savings-goal-deadline"
);

const savingsTotalSavedElement = document.getElementById(
    "savings-total-saved"
);

const savingsTotalTargetElement = document.getElementById(
    "savings-total-target"
);

const savingsActiveCountElement = document.getElementById(
    "savings-active-count"
);

const savingsCompletedCountElement = document.getElementById(
    "savings-completed-count"
);

const savingsGoalsList = document.getElementById(
    "savings-goals-list"
);


// SAVE GOALS

function saveSavingsGoals() {
    LedgerlyDataStore.setJSON(
        "savingsGoals",
        savingsGoals
    );
}


// FORMAT CURRENCY

function formatSavingsMoney(amount) {

    return "KSh " + Number(amount || 0).toLocaleString(
        "en-KE",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    );

}


// GET LOCAL DATE

function getSavingsToday() {

    const today = new Date();

    const year = today.getFullYear();

    const month = String(
        today.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        today.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;

}


// FORMAT DEADLINE

function formatSavingsDate(dateString) {

    if (!dateString) {
        return "No target date set";
    }

    const date = new Date(dateString + "T00:00:00");

    if (Number.isNaN(date.getTime())) {
        return "Invalid date";
    }

    return date.toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

}


// CHECK DATE FORMAT

function isValidSavingsDate(dateString) {

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return false;
    }

    const parts = dateString.split("-").map(Number);

    const date = new Date(
        parts[0],
        parts[1] - 1,
        parts[2]
    );

    return (
        date.getFullYear() === parts[0] &&
        date.getMonth() === parts[1] - 1 &&
        date.getDate() === parts[2]
    );

}


// ========================================
// CREATE SAVINGS GOAL
// ========================================

if (savingsGoalForm) {

    savingsGoalForm.addEventListener("submit", function(event) {

        event.preventDefault();

        const name = savingsGoalNameInput.value.trim();

        const targetAmount = Number(
            savingsGoalTargetInput.value
        );

        const deadline = savingsGoalDeadlineInput.value;


        if (!name) {

            alert("Please enter a goal name.");

            return;

        }


        if (!Number.isFinite(targetAmount) || targetAmount <= 0) {

            alert("Please enter a valid target amount.");

            return;

        }


        if (deadline && !isValidSavingsDate(deadline)) {

            alert("Please enter a valid target date.");

            return;

        }


        const goal = {

            id: Date.now().toString() +
                "-" +
                Math.random().toString(36).slice(2, 8),

            name: name,

            targetAmount: targetAmount,

            savedAmount: 0,

            deadline: deadline,

            createdAt: new Date().toISOString(),

            contributions: []

        };


        savingsGoals.push(goal);

        saveSavingsGoals();

        savingsGoalForm.reset();

        refreshSavingsGoals();

        alert("Savings goal created successfully!");

    });

}


// ========================================
// ADD SAVINGS CONTRIBUTION
// ========================================

function addSavingsContribution(goalId, amount) {

    const goal = savingsGoals.find(function(item) {
        return item.id === goalId;
    });

    if (!goal) {
        return;
    }

    amount = Number(amount);

    if (!Number.isFinite(amount) || amount <= 0) {
        alert("Enter a valid contribution amount.");
        return;
    }

    if (goal.savedAmount >= goal.targetAmount) {
        alert("This savings goal has already been completed.");
        return;
    }

    const contributionAmount = Math.round(
        (amount + Number.EPSILON) * 100
    ) / 100;

    const remaining = Number(
        (goal.targetAmount - goal.savedAmount).toFixed(2)
    );

    if (contributionAmount > remaining) {
        alert(
            "This contribution is higher than the remaining amount. " +
            "You can add up to " +
            formatSavingsMoney(remaining) +
            "."
        );
        return;
    }

    if (contributionAmount <= 0) {
        alert("Enter a contribution of at least KSh 0.01.");
        return;
    }

    goal.savedAmount = Number(
        (goal.savedAmount + contributionAmount).toFixed(2)
    );

    if (!Array.isArray(goal.contributions)) {
        goal.contributions = [];
    }

    goal.contributions.push({
        id: Date.now().toString() +
            "-" +
            Math.random().toString(36).slice(2, 8),
        amount: contributionAmount,
        date: getSavingsToday(),
        createdAt: new Date().toISOString()
    });

    saveSavingsGoals();
    refreshSavingsGoals();

    if (goal.savedAmount >= goal.targetAmount) {
        alert(
            "Congratulations! You have reached your savings goal: " +
            goal.name
        );
    } else {
        alert("Savings contribution added successfully!");
    }
}


// ========================================
// EDIT SAVINGS GOAL
// ========================================

function editSavingsGoal(goalId) {

    const goal = savingsGoals.find(function(item) {

        return item.id === goalId;

    });


    if (!goal) {
        return;
    }


    const newName = prompt(
        "Enter the goal name:",
        goal.name
    );

    if (newName === null) {
        return;
    }


    const newTarget = prompt(
        "Enter the new target amount:",
        goal.targetAmount
    );

    if (newTarget === null) {
        return;
    }


    const newDeadline = prompt(
        "Enter target date (YYYY-MM-DD), or leave blank:",
        goal.deadline
    );

    if (newDeadline === null) {
        return;
    }


    const targetAmount = Number(newTarget);

    const deadline = newDeadline.trim();


    if (!newName.trim()) {

        alert("Goal name cannot be empty.");

        return;

    }


    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {

        alert("Please enter a valid target amount.");

        return;

    }


    if (deadline && !isValidSavingsDate(deadline)) {

        alert("Please enter a valid date in YYYY-MM-DD format.");

        return;

    }


    goal.name = newName.trim();

    goal.targetAmount = targetAmount;

    goal.deadline = deadline;


    saveSavingsGoals();

    refreshSavingsGoals();

    alert("Savings goal updated successfully!");

}


// ========================================
// DELETE SAVINGS GOAL
// ========================================

function deleteSavingsGoal(goalId) {

    const goal = savingsGoals.find(function(item) {

        return item.id === goalId;

    });


    if (!goal) {
        return;
    }


    const confirmed = confirm(
        "Are you sure you want to delete the savings goal: " +
        goal.name +
        "?"
    );


    if (!confirmed) {
        return;
    }


    savingsGoals = savingsGoals.filter(function(item) {

        return item.id !== goalId;

    });


    saveSavingsGoals();

    refreshSavingsGoals();

}


// ========================================
// CREATE SAVINGS CONTRIBUTION HISTORY
// ========================================

function createSavingsContributionHistory(goal) {

    const history = document.createElement("details");
    history.className = "savings-contribution-history";

    const contributions = Array.isArray(goal.contributions)
        ? goal.contributions.filter(function(item) {
            return (
                item &&
                typeof item === "object" &&
                Number.isFinite(Number(item.amount)) &&
                Number(item.amount) > 0
            );
        })
        : [];

    const summary = document.createElement("summary");
    const depositLabel = contributions.length === 1
        ? "deposit"
        : "deposits";

    summary.textContent =
        "Contribution history (" +
        contributions.length +
        " " +
        depositLabel +
        ")";

    history.appendChild(summary);

    if (contributions.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "savings-history-empty";
        emptyMessage.textContent = "No contributions recorded yet.";
        history.appendChild(emptyMessage);
        return history;
    }

    const list = document.createElement("ul");
    list.className = "savings-history-list";

    const sortedContributions = [...contributions].sort(
        function(a, b) {
            const dateA = String(a.createdAt || a.date || "");
            const dateB = String(b.createdAt || b.date || "");
            return dateB.localeCompare(dateA);
        }
    );

    sortedContributions.forEach(function(contribution) {
        const item = document.createElement("li");
        item.className = "savings-history-item";

        const dateText = document.createElement("span");
        const rawDate = String(
            contribution.date ||
            contribution.createdAt ||
            ""
        );

        const dateOnly = rawDate.match(/^\d{4}-\d{2}-\d{2}/)
            ? rawDate.slice(0, 10)
            : "";

        dateText.textContent = dateOnly
            ? formatSavingsDate(dateOnly)
            : "Date not recorded";

        const amountText = document.createElement("strong");
        amountText.textContent =
            "+" + formatSavingsMoney(contribution.amount);

        item.appendChild(dateText);
        item.appendChild(amountText);
        list.appendChild(item);
    });

    history.appendChild(list);
    return history;
}


// ========================================
// CREATE SAVINGS GOAL CARD
// ========================================

function createSavingsGoalCard(goal) {

    const card = document.createElement("div");

    card.className = "savings-goal-card";


    const isCompleted =
        goal.savedAmount >= goal.targetAmount;

    const isOverdue =
        !isCompleted &&
        goal.deadline &&
        goal.deadline < getSavingsToday();


    const percentage =
        (goal.savedAmount / goal.targetAmount) * 100;

    const remaining = Math.max(
        goal.targetAmount - goal.savedAmount,
        0
    );


    // Header

    const header = document.createElement("div");

    header.className = "savings-goal-header";


    const title = document.createElement("h4");

    title.textContent = goal.name;


    const status = document.createElement("span");

    status.className = "savings-goal-status " +
        (
            isCompleted
                ? "completed"
                : isOverdue
                    ? "overdue"
                    : "active"
        );


    status.textContent = isCompleted
        ? "Completed"
        : isOverdue
            ? "Overdue"
            : "In Progress";


    header.appendChild(title);

    header.appendChild(status);

    card.appendChild(header);


    // Amount details

    const amounts = document.createElement("div");

    amounts.className = "savings-goal-amounts";


    const savedText = document.createElement("strong");

    savedText.textContent =
        formatSavingsMoney(goal.savedAmount) +
        " saved";


    const targetText = document.createElement("span");

    targetText.textContent =
        "Target: " +
        formatSavingsMoney(goal.targetAmount);


    amounts.appendChild(savedText);

    amounts.appendChild(targetText);

    card.appendChild(amounts);


    // Progress bar

    const progressTrack = document.createElement("div");

    progressTrack.className = "savings-goal-progress-track";


    const progressFill = document.createElement("div");

    progressFill.className = "savings-goal-progress-fill" +
        (isCompleted ? " completed" : "");

    progressFill.style.width =
        Math.min(percentage, 100) + "%";


    progressTrack.appendChild(progressFill);

    card.appendChild(progressTrack);


    // Percentage

    const percentageText = document.createElement("p");

    percentageText.className = "savings-goal-percentage";

    percentageText.textContent =
        percentage.toFixed(1) +
        "% completed";


    card.appendChild(percentageText);


    // Remaining amount

    const remainingText = document.createElement("p");

    remainingText.textContent = remaining > 0
        ? formatSavingsMoney(remaining) + " remaining"
        : "Target successfully reached!";


    card.appendChild(remainingText);


    // Deadline

    const deadlineText = document.createElement("p");

    deadlineText.className = "savings-goal-deadline";

    deadlineText.textContent =
        "Target date: " +
        formatSavingsDate(goal.deadline);


    card.appendChild(deadlineText);


    // Contribution history

    card.appendChild(
        createSavingsContributionHistory(goal)
    );


    // Contribution form

    if (!isCompleted) {

        const contributionForm = document.createElement("form");

        contributionForm.className =
            "savings-contribution-form";


        const contributionInput = document.createElement("input");

        contributionInput.type = "number";

        contributionInput.min = "0.01";

        contributionInput.step = "0.01";

        contributionInput.max = remaining.toFixed(2);

        contributionInput.placeholder =
            "Contribution amount (KSh)";

        contributionInput.required = true;


        const contributionButton =
            document.createElement("button");

        contributionButton.type = "submit";

        contributionButton.textContent = "Add Savings";


        contributionForm.appendChild(contributionInput);

        contributionForm.appendChild(contributionButton);


        contributionForm.addEventListener(
            "submit",
            function(event) {

                event.preventDefault();

                const amount = Number(
                    contributionInput.value
                );

                addSavingsContribution(goal.id, amount);

            }
        );


        card.appendChild(contributionForm);

    }


    // Action buttons

    const actions = document.createElement("div");

    actions.className = "savings-goal-actions";


    const editButton = document.createElement("button");

    editButton.type = "button";

    editButton.className = "savings-edit-btn";

    editButton.textContent = "Edit Goal";

    editButton.addEventListener("click", function() {

        editSavingsGoal(goal.id);

    });


    const deleteButton = document.createElement("button");

    deleteButton.type = "button";

    deleteButton.className = "savings-delete-btn";

    deleteButton.textContent = "Delete";

    deleteButton.addEventListener("click", function() {

        deleteSavingsGoal(goal.id);

    });


    actions.appendChild(editButton);

    actions.appendChild(deleteButton);

    card.appendChild(actions);


    return card;

}


// ========================================
// REFRESH SAVINGS DASHBOARD
// ========================================

function refreshSavingsGoals() {

    if (
        !savingsGoalsList ||
        !savingsTotalSavedElement ||
        !savingsTotalTargetElement ||
        !savingsActiveCountElement ||
        !savingsCompletedCountElement
    ) {
        return;
    }


    // Calculate totals

    const totalSaved = savingsGoals.reduce(
        function(total, goal) {

            return total + goal.savedAmount;

        },
        0
    );


    const totalTarget = savingsGoals.reduce(
        function(total, goal) {

            return total + goal.targetAmount;

        },
        0
    );


    const completedGoals = savingsGoals.filter(
        function(goal) {

            return goal.savedAmount >= goal.targetAmount;

        }
    );


    const activeGoals = savingsGoals.length -
        completedGoals.length;


    // Update summary cards

    savingsTotalSavedElement.textContent =
        formatSavingsMoney(totalSaved);


    savingsTotalTargetElement.textContent =
        formatSavingsMoney(totalTarget);


    savingsActiveCountElement.textContent =
        activeGoals;


    savingsCompletedCountElement.textContent =
        completedGoals.length;


    // Clear goals list

    savingsGoalsList.innerHTML = "";


    // Empty state

    if (savingsGoals.length === 0) {

        const message = document.createElement("p");

        message.className = "savings-empty";

        message.textContent =
            "You haven't created any savings goals yet. " +
            "Create your first goal above!";


        savingsGoalsList.appendChild(message);

        return;

    }


    // Sort: active goals first, completed goals last

    const sortedGoals = [...savingsGoals].sort(
        function(a, b) {

            const aCompleted =
                a.savedAmount >= a.targetAmount;

            const bCompleted =
                b.savedAmount >= b.targetAmount;

            if (aCompleted !== bCompleted) {

                return aCompleted ? 1 : -1;

            }

            return new Date(b.createdAt) -
                new Date(a.createdAt);

        }
    );


    // Create grid

    const grid = document.createElement("div");

    grid.className = "savings-goals-grid";


    sortedGoals.forEach(function(goal) {

        grid.appendChild(
            createSavingsGoalCard(goal)
        );

    });


    savingsGoalsList.appendChild(grid);

}


// INITIALIZE SAVINGS GOALS

refreshSavingsGoals();

// ========================================
// 22. DATA BACKUP AND RESTORE
// ========================================

const exportBackupButton = document.getElementById("export-backup");
const backupFileInput = document.getElementById("backup-file");
const restoreBackupButton = document.getElementById("restore-backup");
const backupStatusElement = document.getElementById("backup-status");


// Display backup and restore messages

function setBackupStatus(message, statusType = "") {

    if (!backupStatusElement) {
        return;
    }

    backupStatusElement.textContent = message;
    backupStatusElement.className = "backup-status";

    if (statusType) {
        backupStatusElement.classList.add(statusType);
    }

}


// Check whether a value is a normal object

function isBackupObject(value) {

    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );

}


// Create the backup data

function createExpenseTrackerBackup() {

    return {
        app: "Expense Tracker V2",
        format: "expense-tracker-backup",
        version: 1,
        exportedAt: new Date().toISOString(),

        data: {
            transactions: transactions,
            budgets: budgets,
            savingsGoals: savingsGoals,
            categories: categories
        }
    };

}


// Validate and prepare imported backup data

function prepareExpenseTrackerBackup(backup) {

    if (
        !isBackupObject(backup) ||
        backup.app !== "Expense Tracker V2" ||
        backup.format !== "expense-tracker-backup" ||
        backup.version !== 1 ||
        !isBackupObject(backup.data)
    ) {
        throw new Error(
            "This file is not a valid Expense Tracker V2 backup."
        );
    }

    const data = backup.data;

    if (!Array.isArray(data.transactions)) {
        throw new Error("The backup has an invalid transactions section.");
    }

    if (!isBackupObject(data.budgets)) {
        throw new Error("The backup has an invalid budgets section.");
    }

    if (!Array.isArray(data.savingsGoals)) {
        throw new Error("The backup has an invalid savings goals section.");
    }


    // Validate transactions

    const cleanTransactions = data.transactions.map(
        function(transaction, index) {

            if (!isBackupObject(transaction)) {
                throw new Error(
                    "Transaction " + (index + 1) + " is invalid."
                );
            }

            const type = transaction.type || "expense";
            const description = String(
                transaction.description || ""
            ).trim();

            const category = String(
                transaction.category || ""
            ).trim();

            const date = String(transaction.date || "");
            const amount = Number(transaction.amount);

            if (type !== "income" && type !== "expense") {
                throw new Error(
                    "Transaction " + (index + 1) +
                    " has an invalid transaction type."
                );
            }

            if (!description) {
                throw new Error(
                    "Transaction " + (index + 1) +
                    " is missing its description."
                );
            }

            if (!Number.isFinite(amount) || amount <= 0) {
                throw new Error(
                    "Transaction " + (index + 1) +
                    " has an invalid amount."
                );
            }

            if (!category || !date) {
                throw new Error(
                    "Transaction " + (index + 1) +
                    " is missing its category or date."
                );
            }

            return {
                ...transaction,
                id: transaction.id !== undefined && transaction.id !== null
                    ? transaction.id
                    : "imported-transaction-" + Date.now() + "-" + index,
                type: type,
                description: description,
                amount: amount,
                category: category,
                date: date
            };

        }
    );


    // Validate monthly budgets

    const cleanBudgets = {};

    Object.entries(data.budgets).forEach(
        function(entry) {

            const month = entry[0];
            const budgetRecord = entry[1];

            if (!isBackupObject(budgetRecord)) {
                throw new Error(
                    "The budget record for " + month + " is invalid."
                );
            }

            const cleanRecord = {
                ...budgetRecord
            };

            if (
                budgetRecord.overall !== undefined &&
                budgetRecord.overall !== null &&
                budgetRecord.overall !== ""
            ) {

                const overall = Number(budgetRecord.overall);

                if (!Number.isFinite(overall) || overall < 0) {
                    throw new Error(
                        "The overall budget for " + month + " is invalid."
                    );
                }

                cleanRecord.overall = overall;

            }


            const categories = budgetRecord.categories || {};

            if (!isBackupObject(categories)) {
                throw new Error(
                    "The category budgets for " + month + " are invalid."
                );
            }

            cleanRecord.categories = {};

            Object.entries(categories).forEach(
                function(categoryEntry) {

                    const categoryName = categoryEntry[0];
                    const categoryAmount = Number(categoryEntry[1]);

                    if (
                        !categoryName ||
                        !Number.isFinite(categoryAmount) ||
                        categoryAmount < 0
                    ) {
                        throw new Error(
                            "A category budget in " + month + " is invalid."
                        );
                    }

                    cleanRecord.categories[categoryName] = categoryAmount;

                }
            );

            cleanBudgets[month] = cleanRecord;

        }
    );


    // Validate custom categories. Older backups did not include this field,
    // so their categories are reconstructed from the defaults and transaction history.
    let cleanCategories;
    if (data.categories !== undefined && !Array.isArray(data.categories)) {
        throw new Error("The backup has an invalid categories section.");
    }

    if (Array.isArray(data.categories)) {
        const categoryNames = new Set();
        cleanCategories = data.categories.map(function(category, index) {
            if (!isBackupObject(category)) {
                throw new Error("Category " + (index + 1) + " is invalid.");
            }
            const name = String(category.name || "").trim();
            const type = String(category.type || "");
            const color = String(category.color || "");
            const icon = String(category.icon || "📁").trim().slice(0, 8) || "📁";
            const nameKey = name.toLocaleLowerCase();
            if (!name || name.length > 40 || nameKey === "all") {
                throw new Error("Category " + (index + 1) + " has an invalid or reserved name.");
            }
            if (!["income", "expense", "both"].includes(type)) {
                throw new Error("Category “" + name + "” has an invalid type.");
            }
            if (!/^#[0-9a-f]{6}$/i.test(color)) {
                throw new Error("Category “" + name + "” has an invalid colour.");
            }
            if (categoryNames.has(nameKey)) {
                throw new Error("The backup contains duplicate category names.");
            }
            categoryNames.add(nameKey);
            return {
                id: String(category.id || createCategoryId()),
                name: name,
                type: type,
                color: color,
                icon: icon
            };
        });
    } else {
        cleanCategories = null;
    }

    cleanCategories = normalizeCategoryRecords(cleanCategories, cleanTransactions);

    // Validate savings goals and their contribution histories

    const cleanSavingsGoals = data.savingsGoals.map(
        function(goal, index) {

            if (!isBackupObject(goal)) {
                throw new Error(
                    "Savings goal " + (index + 1) + " is invalid."
                );
            }

            const name = String(goal.name || "").trim();
            const targetAmount = Number(goal.targetAmount);
            const savedAmount = Number(goal.savedAmount || 0);

            if (!name) {
                throw new Error(
                    "Savings goal " + (index + 1) +
                    " is missing its name."
                );
            }

            if (
                !Number.isFinite(targetAmount) ||
                targetAmount <= 0
            ) {
                throw new Error(
                    "Savings goal " + (index + 1) +
                    " has an invalid target amount."
                );
            }

            if (
                !Number.isFinite(savedAmount) ||
                savedAmount < 0
            ) {
                throw new Error(
                    "Savings goal " + (index + 1) +
                    " has an invalid saved amount."
                );
            }


            const contributions = Array.isArray(goal.contributions)
                ? goal.contributions.map(
                    function(contribution, contributionIndex) {

                        if (!isBackupObject(contribution)) {
                            throw new Error(
                                "A contribution in savings goal " +
                                (index + 1) + " is invalid."
                            );
                        }

                        const contributionAmount =
                            Number(contribution.amount);

                        if (
                            !Number.isFinite(contributionAmount) ||
                            contributionAmount <= 0
                        ) {
                            throw new Error(
                                "A contribution in savings goal " +
                                (index + 1) + " has an invalid amount."
                            );
                        }

                        return {
                            ...contribution,
                            id: contribution.id ||
                                "imported-contribution-" +
                                Date.now() + "-" +
                                index + "-" + contributionIndex,
                            amount: contributionAmount,
                            date: String(contribution.date || "")
                        };

                    }
                )
                : [];


            return {
                ...goal,
                id: String(
                    goal.id ||
                    "imported-goal-" + Date.now() + "-" + index
                ),
                name: name,
                targetAmount: targetAmount,
                savedAmount: savedAmount,
                deadline: String(goal.deadline || ""),
                createdAt: goal.createdAt || new Date().toISOString(),
                contributions: contributions
            };

        }
    );


    return {
        transactions: cleanTransactions,
        budgets: cleanBudgets,
        savingsGoals: cleanSavingsGoals,
        categories: cleanCategories
    };

}


// Save all imported data through LedgerlyDataStore.
// If a write fails, attempt to put the previous data back.


function saveRestoredBackupToStorage(data) {

    const storageKeys = [
        "transactions",
        "budgets",
        "savingsGoals",
        "ledgerlyCategories"
    ];

    const previousValues = {};

    storageKeys.forEach(function(key) {
        previousValues[key] = LedgerlyDataStore.getItem(key);
    });

    try {

        LedgerlyDataStore.setJSON(
            "transactions",
            data.transactions
        );

        LedgerlyDataStore.setJSON(
            "budgets",
            data.budgets
        );

        LedgerlyDataStore.setJSON(
            "savingsGoals",
            data.savingsGoals
        );

        LedgerlyDataStore.setJSON(
            "ledgerlyCategories",
            data.categories
        );

    } catch (error) {

        storageKeys.forEach(function(key) {

            try {

                if (previousValues[key] === null) {
                    LedgerlyDataStore.removeItem(key);
                } else {
                    LedgerlyDataStore.setItem(
                        key,
                        previousValues[key]
                    );
                }

            } catch (rollbackError) {
                console.error(
                    "Could not restore previous " + key + " data:",
                    rollbackError
                );
            }

        });

        throw new Error(
            "Your browser could not save the backup. " +
            "Check available browser storage and try again."
        );

    }

}



// Download a JSON backup

if (exportBackupButton) {

    exportBackupButton.addEventListener("click", function() {

        try {

            const backup = createExpenseTrackerBackup();

            const backupJson = JSON.stringify(backup, null, 2);

            const backupBlob = new Blob(
                [backupJson],
                { type: "application/json" }
            );

            const downloadUrl = URL.createObjectURL(backupBlob);

            const downloadLink = document.createElement("a");

            const timestamp = new Date()
                .toISOString()
                .replace(/[:.]/g, "-");

            downloadLink.href = downloadUrl;

            downloadLink.download =
                "expense-tracker-backup-" + timestamp + ".json";

            document.body.appendChild(downloadLink);

            downloadLink.click();

            downloadLink.remove();

            setTimeout(function() {
                URL.revokeObjectURL(downloadUrl);
            }, 1000);

            setBackupStatus(
                "Backup downloaded successfully.",
                "success"
            );

        } catch (error) {

            console.error("Backup export failed:", error);

            setBackupStatus(
                "Could not create the backup. Please try again.",
                "error"
            );

        }

    });

}


// Enable the restore button after a file is selected

if (backupFileInput && restoreBackupButton) {

    backupFileInput.addEventListener("change", function() {

        const selectedFile =
            backupFileInput.files && backupFileInput.files[0];

        restoreBackupButton.disabled = !selectedFile;

        if (!selectedFile) {

            setBackupStatus("");

            return;

        }

        if (!selectedFile.name.toLowerCase().endsWith(".json")) {

            restoreBackupButton.disabled = true;

            setBackupStatus(
                "Please select a JSON backup file.",
                "error"
            );

            return;

        }

        setBackupStatus(
            "Backup file selected. Click Restore Backup to continue."
        );

    });


    // Read, validate and restore the selected JSON backup

    restoreBackupButton.addEventListener("click", async function() {

        const selectedFile =
            backupFileInput.files && backupFileInput.files[0];

        if (!selectedFile) {

            setBackupStatus(
                "Please choose a backup file first.",
                "error"
            );

            return;

        }

        try {

            setBackupStatus("Reading and checking your backup...");

            const fileText = await selectedFile.text();

            const parsedBackup = JSON.parse(fileText);

            const preparedData =
                prepareExpenseTrackerBackup(parsedBackup);


            const confirmed = window.confirm(
                "Restoring this backup will replace the transactions, budgets, " +
                "savings goals and categories currently saved in this browser.\n\n" +
                "Make sure you have downloaded a backup of your current data " +
                "if you want to keep it.\n\n" +
                "Do you want to continue?"
            );

            if (!confirmed) {

                setBackupStatus(
                    "Restore cancelled. Your existing data has not been changed."
                );

                return;

            }


            // Save first; update the live application only after storage succeeds

            saveRestoredBackupToStorage(preparedData);

            transactions = preparedData.transactions;
            budgets = preparedData.budgets;
            savingsGoals = preparedData.savingsGoals;
            categories = preparedData.categories;


            // Reset any transaction currently being edited

            editingTransactionId = null;

            expenseForm.reset();

            submitButton.textContent = "Add Transaction";


            // Refresh all application sections

            loadBudgetFormValues();

            refreshApp();

            refreshSavingsGoals();


            // Clear the selected file

            backupFileInput.value = "";

            restoreBackupButton.disabled = true;


            setBackupStatus(
                "Backup restored successfully. Your transactions, budgets, " +
                "savings goals and categories have been updated.",
                "success"
            );

        } catch (error) {

            console.error("Backup restore failed:", error);

            setBackupStatus(
                error.message ||
                "Could not restore this backup. Please check the file.",
                "error"
            );

        }

    });

}
