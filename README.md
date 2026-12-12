# Ledgerly – Personal Finance Management

**Take control of your money. Make better financial decisions.**

Ledgerly is a personal finance management web application designed to help users record financial transactions, monitor income and expenses, manage budgets, track savings goals and understand their financial activity through an organised dashboard.

Built with HTML, CSS and vanilla JavaScript, Ledgerly integrates Supabase for cloud data management and authentication, with browser storage technologies supporting local data handling and receipt management.

---

## Dashboard Preview

![Ledgerly Dashboard](screenshots/dashboard.png)

## Project Overview

Managing personal finances requires more than recording expenses. Users need a clear understanding of their cash flow, spending habits, budgets and financial goals.

Ledgerly brings these activities together in one application, providing tools for financial record management, spending analysis, budget monitoring, savings tracking and receipt management.

The project demonstrates practical application development, frontend engineering, database integration, authentication, data management and application security.

---

## Features

### 1. Financial Dashboard

- View available account balance.
- Monitor total income and expenses.
- View transaction activity.
- Identify budget alerts.
- Access key financial information from one dashboard.

![Dashboard](screenshots/dashboard.png)

### 2. Transaction Management

- Record income and expenses.
- Edit and delete transactions.
- Search financial records.
- Filter by transaction type and category.
- Sort transactions by date.
- Filter records using date ranges.
- Export filtered transactions to CSV.
- Import transactions from CSV with a preview before importing.

![Transactions](screenshots/transactions.png)

### 3. Financial Analytics

- View monthly income and expenses.
- Monitor monthly net balance.
- Analyse spending by category.
- Compare financial performance across different months.
- Generate downloadable PDF reports.

![Analytics](screenshots/analytics.png)

### 4. Budget Management

- Set overall monthly spending limits.
- Create category-specific budgets.
- Monitor spending progress.
- Identify overspending.
- Receive budget alerts.

![Budget Management](screenshots/budgets.png)

### 5. Savings Goals

- Create savings goals.
- Set target amounts and optional deadlines.
- Record individual savings contributions.
- Monitor savings progress.
- View total saved and remaining amounts.
- Track contribution history.
- Identify active and completed goals.

![Savings Goals](screenshots/savings-goals.png)

### 6. Receipt Management

- Attach receipt images to transactions.
- Store receipt files using Supabase Storage.
- Associate receipts with individual financial records.
- Access receipts through secure signed URLs.
- Preview receipt images in the browser.

![Receipt Preview](screenshots/receipt-preview.png)

### 7. Additional Application Features

- Category management.
- Monthly spending comparison.
- Yearly financial reports.
- Financial calendar.
- Transaction reconciliation.
- Backup and restore.
- Application settings and security controls.
- Workspace-oriented data organisation.

---

## Technology Stack

| Technology       | Purpose                                |
| ---------------- | -------------------------------------- |
| HTML5            | Application structure                  |
| CSS3             | Styling and responsive interface       |
| JavaScript       | Application logic and interactivity    |
| Supabase         | Backend services and cloud database    |
| PostgreSQL       | Relational database                    |
| Supabase Auth    | User authentication                    |
| Supabase Storage | Receipt file storage                   |
| LocalStorage     | Browser-based application data         |
| IndexedDB        | Local receipt storage                  |
| Git and GitHub   | Version control and project management |

---

## Architecture Overview

Ledgerly uses a frontend-driven architecture with Supabase providing backend services.

**Frontend**

- HTML5
- CSS3
- Vanilla JavaScript

**Backend services**

- Supabase authentication
- PostgreSQL database
- Supabase Storage
- Row Level Security (RLS)

**Browser storage**

- Workspace-scoped LocalStorage
- IndexedDB for receipt handling

The application separates key responsibilities into dedicated JavaScript modules for authentication, workspace management, cloud data access, synchronisation and receipt storage.

---

## Project Structure

```text
expense-tracker/
│
├── css/
│   └── style.css
│
├── icons/
│   ├── ledgerly-icon-192.png
│   ├── ledgerly-icon-512.png
│   └── ledgerly-icon.svg
│
├── js/
│   ├── database/
│   │   ├── data-service.js
│   │   ├── cloud-data-service.js
│   │   └── cloud-sync-service.js
│   │
│   ├── migration/
│   │
│   ├── app-bootstrap.js
│   ├── app.js
│   ├── auth.js
│   ├── receipt-storage.js
│   ├── supabase-config.js
│   └── workspace-service.js
│
├── screenshots/
│   ├── dashboard.png
│   ├── analytics.png
│   ├── budgets.png
│   ├── savings-goals.png
│   ├── transactions.png
│   └── receipt-preview.png
│
├── index.html
├── manifest.json
├── service-worker.js
└── README.md
```

---

## Getting Started

### Prerequisites

- A modern web browser.
- Visual Studio Code or another code editor.
- A Supabase project.
- Git.

### Installation

1. Clone the repository:

```bash
git clone https://github.com/JobMunyoki/javascript-expense-tracker.git
```

2. Navigate into the project directory:

```bash
cd javascript-expense-tracker
```

3. Open the project in Visual Studio Code.

4. Configure the Supabase project using your own project URL and publishable key.

5. Configure the required database tables, authentication and storage policies.

6. Start the application using a local development server, such as the VS Code Live Server extension.

**Note:** A working Supabase configuration and database setup are required for cloud-backed features. Never commit private API keys, service-role keys or other secrets to GitHub.

---

## Security Considerations

Ledgerly incorporates security-oriented application design, including:

- Supabase authentication.
- Database access controls using Row Level Security.
- Workspace-scoped browser storage.
- Secure receipt access through signed URLs.
- Separation of frontend and backend responsibilities.

Security depends on correctly configured Supabase policies and deployment settings.

---

## Future Improvements

Planned areas for further development include:

- Enhanced workspace switching.
- Improved shared household and business finance management.
- Further cloud synchronisation improvements.
- Expanded financial reporting.
- Additional usability and accessibility improvements.

---

## Project Status

Ledgerly is an ongoing personal software development project.

The current version demonstrates a functional personal finance management application with transaction tracking, analytics, budgeting, savings goals, receipt management and cloud integration.

Further improvements will be introduced incrementally.

---

## Author

**Job Munyoki**

Software Development | IT & Technology

GitHub: [@JobMunyoki](https://github.com/JobMunyoki)

---

_Ledgerly – Take control of your money. Make better financial decisions._
