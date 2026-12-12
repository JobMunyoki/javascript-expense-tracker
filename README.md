# Ledgerly – Personal Finance Management

**Take control of your money. Make better financial decisions.**

Ledgerly is a personal finance management web application designed to help users record transactions, monitor income and expenses, manage budgets, track savings goals and understand their financial activity through an organised dashboard.

Built with HTML, CSS and vanilla JavaScript, Ledgerly integrates Supabase for cloud data management and authentication, with browser storage technologies supporting local data handling and receipt management.

---

## Project Overview

Managing personal finances requires more than simply recording expenses. Users need a clear understanding of their cash flow, spending habits, budgets and financial goals.

Ledgerly brings these activities together in one application, providing tools to record financial transactions, monitor spending patterns, manage monthly budgets and track progress towards savings goals.

The project demonstrates practical application development, frontend engineering, database integration, authentication, data management and application security.

## Features

### Financial Management
- Record income and expenses.
- Edit and delete transactions.
- Organise transactions by category.
- Search and filter financial records.
- View transaction history.
- Track available account balance.

### Dashboard and Analytics
- Financial overview dashboard.
- Income and expense summaries.
- Spending analytics and visualisations.
- Monthly spending comparisons.
- Yearly financial reports.
- Transaction calendar.

### Budget Management
- Create and manage monthly budgets.
- Set category-specific spending limits.
- Monitor budget utilisation.
- Receive budget alerts.

### Savings Goals
- Create and manage savings goals.
- Set target amounts and deadlines.
- Record savings contributions.
- Monitor savings progress.

### Additional Tools
- Financial reconciliation.
- Data backup and restoration.
- Receipt attachments and storage.
- Application settings and security management.
- Cloud data synchronisation.

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Styling and responsive interface |
| JavaScript | Application logic and interactions |
| Supabase | Backend services and authentication |
| PostgreSQL | Relational database |
| IndexedDB | Local receipt storage |
| LocalStorage | Workspace-scoped browser data |
| Git & GitHub | Version control and source management |

## Architecture

Ledgerly uses a modular JavaScript architecture that separates application functionality into different services.

Major components include:

- **Application Bootstrap:** Coordinates application initialisation and dashboard activation.
- **Data Store:** Provides workspace-specific browser storage.
- **Workspace Service:** Manages workspace identity and selection.
- **Cloud Data Service:** Retrieves financial records from Supabase.
- **Cloud Sync Service:** Synchronises local changes with the cloud.
- **Receipt Storage:** Manages receipt attachments.
- **Authentication:** Handles user authentication and session management.

This structure makes the application easier to maintain and extend.

## Security and Data Management

Security and data integrity are important parts of Ledgerly's architecture.

The application incorporates:

- Supabase authentication.
- PostgreSQL Row Level Security (RLS).
- Workspace-based data separation.
- Role-based access policies.
- Authenticated cloud data operations.
- Private receipt storage.
- Browser-side data isolation.
- Backup and restoration functionality.

The frontend uses a Supabase publishable key. Sensitive service-role credentials must never be exposed in client-side code.

## Getting Started

### Prerequisites

To run the complete application, you need:

- A modern web browser.
- Git.
- Visual Studio Code or another code editor.
- A local development server.
- A Supabase account and project.

### 1. Clone the Repository

```bash
git clone https://github.com/JobMunyoki/javascript-expense-tracker.git
```

### 2. Open the Project

```bash
cd javascript-expense-tracker
```

### 3. Configure Supabase

Create or use a Supabase project.

Configure the application using your Supabase project URL and publishable key in the appropriate configuration file.

Ensure the required database tables, Row Level Security policies, database functions and receipt storage configuration are set up.

Never commit private credentials or service-role keys to GitHub.

### 4. Run Locally

Open the project in Visual Studio Code and launch it using a local development server, such as the Live Server extension.

Open the provided local URL in your browser.

### 5. Authenticate

Sign in using a configured application account to access the authenticated financial management features.

*Note: A fresh Supabase project requires the appropriate database and security configuration before the complete application can operate.*

## Project Structure

```text
javascript-expense-tracker/
│
├── css/
│
├── icons/
│
├── js/
│   ├── database/
│   ├── migration/
│   ├── app.js
│   ├── app-bootstrap.js
│   ├── auth.js
│   ├── receipt-storage.js
│   ├── ledgerly-enhancements.js
│   └── supabase-config.js
│
├── index.html
├── manifest.json
├── service-worker.js
├── README.md
└── V2_PLAN.md
```

## Development Status

Ledgerly V2 is an actively developed portfolio project.

The current version demonstrates financial record management, budgeting, savings tracking, reporting, cloud integration, authentication and data management.

Future improvements will focus on expanding functionality, improving the user experience and strengthening the application's capabilities.

## What I Learned

Developing Ledgerly has provided practical experience in:

- Building a complete web application using vanilla JavaScript.
- Designing modular application architecture.
- Working with relational databases and Supabase.
- Implementing authentication and Row Level Security.
- Managing browser storage and application state.
- Implementing cloud synchronisation.
- Handling file attachments and receipt storage.
- Using Git and GitHub for version control.
- Debugging and testing application functionality.

## Author

**Job Munyoki**

Software Development | IT & ICT

GitHub: [@JobMunyoki](https://github.com/JobMunyoki)

---

*Ledgerly – Making personal finance management clearer and more organised.*
