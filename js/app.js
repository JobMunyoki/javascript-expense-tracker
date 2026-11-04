
// ========================================
// EXPENSE TRACKER V2
// ========================================


// ========================================
// 1. LOAD AND MIGRATE DATA
// ========================================

const savedTransactions = JSON.parse(
    localStorage.getItem("transactions")
);

const oldExpenses = JSON.parse(
    localStorage.getItem("expenses")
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

    localStorage.setItem(
        "transactions",
        JSON.stringify(transactions)
    );

}

let editingTransactionId = null;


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

const balanceElement = document.getElementById("balance");
const totalIncomeElement = document.getElementById("total-income");
const totalExpensesElement = document.getElementById("total-expenses");
const transactionCountElement = document.getElementById("transaction-count");

const submitButton = expenseForm.querySelector('button[type="submit"]');


// Analytics elements

const analyticsMonthInput = document.getElementById("analytics-month");

const monthlyIncomeElement = document.getElementById("monthly-income");
const monthlyExpensesElement = document.getElementById("monthly-expenses");
const monthlyBalanceElement = document.getElementById("monthly-balance");

const monthlyChart = document.getElementById("monthly-chart");
const categoryBreakdown = document.getElementById("category-breakdown");

const downloadPdfButton = document.getElementById("download-pdf");


// ========================================
// 3. SAVE TRANSACTIONS
// ========================================

function saveTransactions() {

    localStorage.setItem(
        "transactions",
        JSON.stringify(transactions)
    );

}


// ========================================
// 4. DISPLAY TRANSACTIONS
// ========================================

function displayTransactions(
    category = "All",
    searchTerm = "",
    sortBy = "newest",
    type = "All"
) {

    expenseList.innerHTML = "";

    let filteredTransactions = transactions.filter(function(transaction) {

        const matchesCategory =
            category === "All" || transaction.category === category;

        const matchesType =
            type === "All" || transaction.type === type;

        const matchesSearch =
            String(transaction.description || "")
                .toLowerCase()
                .includes(searchTerm.toLowerCase());

        return matchesCategory && matchesType && matchesSearch;

    });


    // Sorting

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


    // Empty state

    if (filteredTransactions.length === 0) {

        const emptyMessage = document.createElement("p");

        emptyMessage.textContent = "No transactions found.";

        expenseList.appendChild(emptyMessage);

        return;

    }


    // Display transactions

    filteredTransactions.forEach(function(transaction) {

        const transactionElement = document.createElement("div");

        const typeLabel =
            transaction.type === "income" ? "Income" : "Expense";


        function createDetail(label, value) {

            const paragraph = document.createElement("p");

            const strong = document.createElement("strong");

            strong.textContent = label + ": ";

            paragraph.appendChild(strong);

            paragraph.appendChild(
                document.createTextNode(value)
            );

            return paragraph;

        }


        transactionElement.appendChild(
            createDetail("Type", typeLabel)
        );

        transactionElement.appendChild(
            createDetail("Description", transaction.description)
        );

        transactionElement.appendChild(
            createDetail("Amount", Number(transaction.amount).toFixed(2))
        );

        transactionElement.appendChild(
            createDetail("Category", transaction.category)
        );

        transactionElement.appendChild(
            createDetail("Date", transaction.date)
        );


        // Edit button

        const editButton = document.createElement("button");

        editButton.type = "button";
        editButton.textContent = "Edit";

        editButton.addEventListener("click", function() {
            editTransaction(transaction.id);
        });


        // Delete button

        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", function() {
            deleteTransaction(transaction.id);
        });


        transactionElement.appendChild(editButton);
        transactionElement.appendChild(deleteButton);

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

    balanceElement.textContent = balance.toFixed(2);

    totalIncomeElement.textContent = totalIncome.toFixed(2);

    totalExpensesElement.textContent = totalExpenses.toFixed(2);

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

    displayTransactions(
        filterCategory.value,
        searchInput.value,
        sortExpenses.value,
        filterType.value
    );

}


searchInput.addEventListener("input", refreshTransactionList);

filterCategory.addEventListener("change", refreshTransactionList);

filterType.addEventListener("change", refreshTransactionList);

sortExpenses.addEventListener("change", refreshTransactionList);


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


// Set current month as default

analyticsMonthInput.value = getCurrentMonth();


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

    amountElement.textContent = Number(amount).toFixed(2);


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

        createAnalyticsBar(
            categoryBreakdown,
            category,
            amount,
            maxAmount,
            "#7c3aed"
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

    monthlyIncomeElement.textContent =
        monthlyIncome.toFixed(2);

    monthlyExpensesElement.textContent =
        monthlyExpenses.toFixed(2);

    monthlyBalanceElement.textContent =
        monthlyBalance.toFixed(2);


    // Update charts

    updateMonthlyChart(
        monthlyIncome,
        monthlyExpenses
    );

    updateCategoryBreakdown(monthTransactions);

}


// Listen for month selection

analyticsMonthInput.addEventListener("change", function() {

    updateMonthlyAnalytics();

});


// ========================================
// 16. REFRESH APPLICATION
// ========================================

function refreshApp() {

    refreshTransactionList();

    calculateSummary();

    updateMonthlyAnalytics();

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

    const savedBudgets = JSON.parse(
        localStorage.getItem("budgets") || "{}"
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


// Save budgets

function saveBudgets() {

    localStorage.setItem(
        "budgets",
        JSON.stringify(budgets)
    );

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

    if (spent > budget) {
        return "exceeded";
    }

    if (spent >= budget * 0.8) {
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

    } else if (status === "warning") {

        message =
            "Warning: You have used " +
            percentage.toFixed(0) +
            "% of your budget. " +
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
