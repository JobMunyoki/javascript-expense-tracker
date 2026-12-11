
/*
 * Ledgerly Migration Preview
 * READ-ONLY: Does not modify browser storage or Supabase.
 *
 * Displays the actual records selected for migration.
 * Excludes confirmed test transactions only.
 */

(function (global) {
    "use strict";

    function readLegacy(key, fallback) {
        return global.LedgerlyDataStore.getLegacyJSON(
            key,
            fallback
        );
    }

    function preparePreview() {

        // Read original browser records without modifying them.
        const transactions = readLegacy("transactions", []);
        const categories = readLegacy("ledgerlyCategories", []);
        const budgets = readLegacy("budgets", {});
        const goals = readLegacy("savingsGoals", []);

        // Identify confirmed test transactions.
        const isConfirmedTestTransaction = transaction => {
            const description = String(
                transaction.description || ""
            ).trim();

            return (
                /^CSV Test\b/i.test(description) ||
                description === "Test1"
            );
        };

        // Identify excluded test transactions.
        const excludedTransactions = transactions.filter(
            isConfirmedTestTransaction
        );

        // Select genuine transactions for migration.
        const transactionsForMigration = transactions.filter(
            transaction => !isConfirmedTestTransaction(transaction)
        );

        // Identify transactions with receipt references.
        const receiptTransactions = transactionsForMigration.filter(
            transaction =>
                transaction.receiptId ||
                transaction.receiptName ||
                transaction.receiptType
        );

        // Count all savings contributions.
        const savingsContributions = goals.reduce(
            (total, goal) =>
                total + (goal.contributions || []).length,
            0
        );

        // Migration summary.
        const summary = {
            originalTransactions: transactions.length,
            excludedTestTransactions: excludedTransactions.length,
            transactionsForMigration: transactionsForMigration.length,
            categories: categories.length,
            budgetPeriods: Object.keys(budgets).length,
            savingsGoals: goals.length,
            savingsContributions,
            receiptTransactions: receiptTransactions.length
        };

        // Display migration summary.
        console.log("LEDGERLY MIGRATION SUMMARY:");
        console.table(
            Object.entries(summary).map(([item, count]) => ({
                item,
                count
            }))
        );

        // Display excluded test transactions.
        console.log("EXCLUDED TEST TRANSACTIONS:");
        console.table(
            excludedTransactions.map(transaction => ({
                id: transaction.id,
                description: transaction.description,
                amount: transaction.amount,
                date: transaction.date
            }))
        );

        // Display transactions selected for migration.
        console.log("TRANSACTIONS SELECTED FOR MIGRATION:");
        console.table(
            transactionsForMigration.map(transaction => ({
                id: transaction.id,
                type: transaction.type,
                description: transaction.description,
                amount: transaction.amount,
                category: transaction.category,
                date: transaction.date,
                currency: transaction.currency || "KES",
                receiptName: transaction.receiptName || "None"
            }))
        );

        // Display categories.
        console.log("CATEGORIES SELECTED FOR MIGRATION:");
        console.table(categories);

        // Display monthly budgets.
        console.log("BUDGETS SELECTED FOR MIGRATION:");
        console.log(JSON.stringify(budgets, null, 2));

        // Display savings goals.
        console.log("SAVINGS GOALS SELECTED FOR MIGRATION:");
        console.table(
            goals.map(goal => ({
                id: goal.id,
                name: goal.name,
                targetAmount: goal.targetAmount,
                savedAmount: goal.savedAmount,
                deadline: goal.deadline,
                contributions: (goal.contributions || []).length
            }))
        );

        // Display individual savings contributions.
        console.log("SAVINGS CONTRIBUTIONS:");
        console.table(
            goals.flatMap(goal =>
                (goal.contributions || []).map(contribution => ({
                    goalName: goal.name,
                    id: contribution.id,
                    amount: contribution.amount,
                    date: contribution.date
                }))
            )
        );

        // Display receipt references.
        console.log("RECEIPT TRANSACTIONS:");
        console.table(
            receiptTransactions.map(transaction => ({
                transactionId: transaction.id,
                receiptId: transaction.receiptId,
                receiptName: transaction.receiptName,
                receiptType: transaction.receiptType
            }))
        );

        // Return complete read-only preview.
        const preview = {
            summary,
            records: {
                transactions: transactionsForMigration,
                excludedTransactions,
                categories,
                budgets,
                savingsGoals: goals,
                receiptTransactions
            }
        };

        console.log("Complete migration preview:", preview);

        return preview;
    }

    global.LedgerlyMigrationPreview = Object.freeze({
        preparePreview
    });

})(window);
