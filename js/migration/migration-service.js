
/*
 * Ledgerly Migration Service
 *
 * Phase 1: Deep migration validation.
 * READ-ONLY: No Supabase writes and no browser storage changes.
 */

(function (global) {
    "use strict";

    if (global.LedgerlyMigrationService) {
        return;
    }

    function getPreview() {
        if (!global.LedgerlyMigrationPreview) {
            throw new Error("Migration preview is not available.");
        }

        return global.LedgerlyMigrationPreview.preparePreview();
    }

    function isValidDate(value) {
        if (typeof value !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return false;
        }

        const date = new Date(value + "T00:00:00Z");

        return !Number.isNaN(date.getTime()) &&
            date.toISOString().slice(0, 10) === value;
    }

    function isPositiveAmount(value) {
        return Number.isFinite(Number(value)) &&
            Number(value) > 0;
    }

    function isNonNegativeAmount(value) {
        return Number.isFinite(Number(value)) &&
            Number(value) >= 0;
    }

    function findDuplicates(items, getId, label, errors) {
        const seen = new Set();

        items.forEach((item, index) => {
            const id = getId(item);

            if (id === undefined || id === null || id === "") {
                errors.push(`${label} at index ${index} has no ID.`);
                return;
            }

            const normalizedId = String(id);

            if (seen.has(normalizedId)) {
                errors.push(`Duplicate ${label} ID: ${normalizedId}`);
            }

            seen.add(normalizedId);
        });
    }

    function validatePreview(preview) {
        if (!preview || !preview.records || !preview.summary) {
            throw new Error("Invalid migration preview.");
        }

        const records = preview.records;
        const errors = [];

        const requiredArrays = [
            "transactions",
            "categories",
            "savingsGoals",
            "receiptTransactions"
        ];

        requiredArrays.forEach(key => {
            if (!Array.isArray(records[key])) {
                errors.push(`${key} must be an array.`);
            }
        });

        if (!records.budgets ||
            typeof records.budgets !== "object" ||
            Array.isArray(records.budgets)) {
            errors.push("Budgets must be an object.");
        }

        if (errors.length > 0) {
            throw new Error(errors.join("\n"));
        }

        const transactions = records.transactions;
        const categories = records.categories;
        const goals = records.savingsGoals;
        const receipts = records.receiptTransactions;
        const budgets = records.budgets;

        // Transaction validation
        findDuplicates(
            transactions,
            item => item.id,
            "Transaction",
            errors
        );

        transactions.forEach((item, index) => {
            if (!item.description ||
                !String(item.description).trim()) {
                errors.push(`Transaction ${index} has no description.`);
            }

            if (!["income", "expense"].includes(item.type)) {
                errors.push(`Transaction ${index} has an invalid type.`);
            }

            if (!isPositiveAmount(item.amount)) {
                errors.push(`Transaction ${index} has an invalid amount.`);
            }

            if (!isValidDate(item.date)) {
                errors.push(`Transaction ${index} has an invalid date.`);
            }

            if (!item.category ||
                !String(item.category).trim()) {
                errors.push(`Transaction ${index} has no category.`);
            }
        });

        // Category validation
        findDuplicates(
            categories,
            item => item.id,
            "Category",
            errors
        );

        const categoryNames = new Set();

        categories.forEach((item, index) => {
            if (!item.name || !String(item.name).trim()) {
                errors.push(`Category ${index} has no name.`);
            }

            if (!["income", "expense", "both"].includes(item.type)) {
                errors.push(`Category ${index} has an invalid type.`);
            }

            const name = String(item.name || "").trim().toLowerCase();

            if (categoryNames.has(name)) {
                errors.push(`Duplicate category name: ${item.name}`);
            }

            categoryNames.add(name);
        });

        // Savings goal and contribution validation
        findDuplicates(
            goals,
            item => item.id,
            "Savings goal",
            errors
        );

        goals.forEach((goal, index) => {
            if (!goal.name || !String(goal.name).trim()) {
                errors.push(`Savings goal ${index} has no name.`);
            }

            if (!isPositiveAmount(goal.targetAmount)) {
                errors.push(`Savings goal ${index} has an invalid target.`);
            }

            if (!isNonNegativeAmount(goal.savedAmount)) {
                errors.push(`Savings goal ${index} has an invalid saved amount.`);
            }

            if (goal.deadline && !isValidDate(goal.deadline)) {
                errors.push(`Savings goal ${index} has an invalid deadline.`);
            }

            if (!Array.isArray(goal.contributions)) {
                errors.push(`Savings goal ${index} has invalid contributions.`);
                return;
            }

            goal.contributions.forEach((contribution, contributionIndex) => {
                if (!isPositiveAmount(contribution.amount)) {
                    errors.push(
                        `Contribution ${contributionIndex} in goal ${index} has an invalid amount.`
                    );
                }

                if (!isValidDate(contribution.date)) {
                    errors.push(
                        `Contribution ${contributionIndex} in goal ${index} has an invalid date.`
                    );
                }
            });

            const contributionTotal = goal.contributions.reduce(
                (total, contribution) =>
                    total + Number(contribution.amount || 0),
                0
            );

            if (Math.abs(contributionTotal - Number(goal.savedAmount)) > 0.01) {
                errors.push(
                    `Savings goal "${goal.name}" does not match its contribution total.`
                );
            }
        });

        // Budget validation
        Object.entries(budgets).forEach(([month, budget]) => {
            if (!/^\d{4}-\d{2}$/.test(month)) {
                errors.push(`Invalid budget month: ${month}`);
            }

            if (!budget || typeof budget !== "object") {
                errors.push(`Budget ${month} is invalid.`);
                return;
            }

            if (!isNonNegativeAmount(budget.overall)) {
                errors.push(`Budget ${month} has an invalid overall amount.`);
            }

            if (!budget.categories ||
                typeof budget.categories !== "object" ||
                Array.isArray(budget.categories)) {
                errors.push(`Budget ${month} has invalid category limits.`);
                return;
            }

            Object.entries(budget.categories).forEach(([name, amount]) => {
                if (!name.trim() || !isNonNegativeAmount(amount)) {
                    errors.push(`Budget ${month} has an invalid category limit.`);
                }
            });
        });

        // Receipt-to-transaction validation
        const transactionIds = new Set(
            transactions.map(item => String(item.id))
        );

        receipts.forEach((receipt, index) => {
            const transactionId = receipt.id;

            if (!transactionIds.has(String(transactionId))) {
                errors.push(
                    `Receipt ${index} does not match a selected transaction.`
                );
            }

            if (String(transactionId) !== String(receipt.receiptId)) {
                errors.push(`Receipt ${index} has mismatched receipt IDs.`);
            }

            if (!receipt.receiptName || !receipt.receiptType) {
                errors.push(`Receipt ${index} is missing file metadata.`);
            }
        });

        if (errors.length > 0) {
            return {
                valid: false,
                errors,
                counts: null
            };
        }

        return {
            valid: true,
            errors: [],
            counts: {
                transactions: transactions.length,
                categories: categories.length,
                budgetPeriods: Object.keys(budgets).length,
                savingsGoals: goals.length,
                savingsContributions: goals.reduce(
                    (total, goal) => total + goal.contributions.length,
                    0
                ),
                receiptTransactions: receipts.length
            }
        };
    }

    function validate() {
        const preview = getPreview();
        const result = validatePreview(preview);

        console.log("LEDGERLY DEEP MIGRATION VALIDATION:");
        console.table(result.counts || {});
        console.log("Validation result:", result);

        return result;
    }

    global.LedgerlyMigrationService = Object.freeze({
        validate
    });

})(window);
