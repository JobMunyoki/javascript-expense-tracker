
/*
 * Ledgerly Cloud Synchronization
 * Phase 2 - Transactions and Categories
 *
 * Supports:
 * - Initial reconciliation
 * - Create and update
 * - Safe deletion
 * - Workspace isolation
 *
 * Category deletion is blocked while cloud transactions
 * or saved category budgets still reference that category.
 */

(function (global) {
    "use strict";

    if (global.LedgerlyCloudSync) return;

    const TABLES = {
    transactions: "transactions",
    categories: "categories",
    budgets: "monthly_budgets",
    goals: "savings_goals",
    contributions: "savings_contributions"
};

    let active = false;
    let syncQueue = Promise.resolve();

    function isUuid(value) {
        return typeof value === "string" &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    }

    function getContext() {
        const client = global.ledgerlySupabase;
        const store = global.LedgerlyDataStore;
        const workspaceService = global.LedgerlyWorkspace;

        if (!client || !store || !workspaceService) {
            throw new Error("Ledgerly cloud services are unavailable.");
        }

        const context = store.getWorkspaceContext();
        const workspace = workspaceService.getActiveWorkspace();

        if (!context || !workspace || !workspace.id) {
            throw new Error("No active workspace is available.");
        }

        if (String(context.workspaceId) !== String(workspace.id)) {
            throw new Error("The active workspace does not match storage.");
        }

        return {
            client,
            ledgerId: String(workspace.id),
            userId: String(context.userId)
        };
    }

    async function verifyUser(context) {
        const { data, error } = await context.client.auth.getUser();

        if (error) throw error;

        if (!data.user || data.user.id !== context.userId) {
            throw new Error("Authenticated user does not match this workspace.");
        }
    }

    async function findByLegacyId(client, table, ledgerId, legacyId) {
        const { data, error } = await client
            .from(table)
            .select("id")
            .eq("ledger_id", ledgerId)
            .eq("legacy_id", String(legacyId))
            .maybeSingle();

        if (error) throw error;
        return data;
    }

    // ------------------------------
    // TRANSACTIONS
    // ------------------------------

    function makeTransactionPayload(item, ledgerId) {
        const amount = Number(item.amount);

        if (
            !["income", "expense"].includes(item.type) ||
            !Number.isFinite(amount) ||
            amount <= 0 ||
            !item.date
        ) {
            throw new Error("A transaction has invalid type, amount or date.");
        }

        return {
            ledger_id: ledgerId,
            type: item.type,
            description: String(item.description || ""),
            amount,
            category: String(item.category || "Other"),
            transaction_date: String(item.date),
            metadata: item.metadata &&
                typeof item.metadata === "object"
                ? item.metadata
                : {}
        };
    }

    async function upsertTransaction(item, context) {
        const payload = makeTransactionPayload(item, context.ledgerId);

        const cloudId = item.cloudId || (
            isUuid(String(item.id)) ? String(item.id) : null
        );

        if (cloudId && isUuid(cloudId)) {
            const { error } = await context.client
                .from(TABLES.transactions)
                .update(payload)
                .eq("id", cloudId)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return "updated";
        }

        const legacyId = item.legacyId || String(item.id);

        const existing = await findByLegacyId(
            context.client,
            TABLES.transactions,
            context.ledgerId,
            legacyId
        );

        if (existing) {
            const { error } = await context.client
                .from(TABLES.transactions)
                .update(payload)
                .eq("id", existing.id)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return "updated";
        }

        const { error } = await context.client
            .from(TABLES.transactions)
            .insert({
                ...payload,
                legacy_id: String(legacyId),
                created_by: context.userId
            });

        if (error) throw error;
        return "inserted";
    }

    async function deleteTransaction(item, context) {
        const cloudId = item.cloudId || (
            isUuid(String(item.id)) ? String(item.id) : null
        );

        if (cloudId && isUuid(cloudId)) {
            const { error } = await context.client
                .from(TABLES.transactions)
                .delete()
                .eq("id", cloudId)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return;
        }

        const existing = await findByLegacyId(
            context.client,
            TABLES.transactions,
            context.ledgerId,
            item.legacyId || item.id
        );

        if (!existing) return;

        const { error } = await context.client
            .from(TABLES.transactions)
            .delete()
            .eq("id", existing.id)
            .eq("ledger_id", context.ledgerId);

        if (error) throw error;
    }

    // ------------------------------
    // CATEGORIES
    // ------------------------------

    function makeCategoryPayload(item, ledgerId) {
        const name = String(item.name || "").trim();
        const type = String(item.type || "");

        if (
            !name ||
            name.length > 40 ||
            name.toLocaleLowerCase() === "all" ||
            !["income", "expense", "both"].includes(type)
        ) {
            throw new Error("A category has invalid name or type.");
        }

        const color = /^#[0-9a-f]{6}$/i.test(String(item.color || ""))
            ? String(item.color)
            : "#64748b";

        return {
            ledger_id: ledgerId,
            name,
            type,
            color,
            icon: String(item.icon || "📁").slice(0, 8)
        };
    }

    async function upsertCategory(item, context) {
        const payload = makeCategoryPayload(item, context.ledgerId);

        const cloudId = item.cloudId || (
            isUuid(String(item.id)) ? String(item.id) : null
        );

        if (cloudId && isUuid(cloudId)) {
            const { error } = await context.client
                .from(TABLES.categories)
                .update(payload)
                .eq("id", cloudId)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return "updated";
        }

        const legacyId = item.legacyId || String(item.id);

        const existing = await findByLegacyId(
            context.client,
            TABLES.categories,
            context.ledgerId,
            legacyId
        );

        if (existing) {
            const { error } = await context.client
                .from(TABLES.categories)
                .update(payload)
                .eq("id", existing.id)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return "updated";
        }

        const { error } = await context.client
            .from(TABLES.categories)
            .insert({
                ...payload,
                legacy_id: String(legacyId),
                created_by: context.userId
            });

        if (error) throw error;
        return "inserted";
    }

    async function verifyCategoryUnused(category, context) {
        const name = String(category.name || "").trim();

        const { data: transactions, error: transactionError } =
            await context.client
                .from(TABLES.transactions)
                .select("id")
                .eq("ledger_id", context.ledgerId)
                .ilike("category", name)
                .limit(1);

        if (transactionError) throw transactionError;

        if (transactions && transactions.length > 0) {
            throw new Error(
                "Category \"" + name +
                "\" cannot be deleted because cloud transactions still use it."
            );
        }

        const { data: budgets, error: budgetError } =
            await context.client
                .from(TABLES.budgets)
                .select("id, category_limits")
                .eq("ledger_id", context.ledgerId);

        if (budgetError) throw budgetError;

        const hasBudgetUsage = (budgets || []).some(function (budget) {
            const limits = budget.category_limits || {};

            return Object.keys(limits).some(function (key) {
                return key.toLocaleLowerCase() === name.toLocaleLowerCase();
            });
        });

        if (hasBudgetUsage) {
            throw new Error(
                "Category \"" + name +
                "\" cannot be deleted because saved cloud budgets still use it."
            );
        }
    }

    async function deleteCategory(category, context) {
        await verifyCategoryUnused(category, context);

        const cloudId = category.cloudId || (
            isUuid(String(category.id)) ? String(category.id) : null
        );

        if (cloudId && isUuid(cloudId)) {
            const { error } = await context.client
                .from(TABLES.categories)
                .delete()
                .eq("id", cloudId)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return;
        }

        const existing = await findByLegacyId(
            context.client,
            TABLES.categories,
            context.ledgerId,
            category.legacyId || category.id
        );

        if (!existing) return;

        const { error } = await context.client
            .from(TABLES.categories)
            .delete()
            .eq("id", existing.id)
            .eq("ledger_id", context.ledgerId);

        if (error) throw error;
    }


    // ------------------------------
    // MONTHLY BUDGETS
    // ------------------------------

    async function upsertBudget(monthKey, budget, context) {
        if (!/^\d{4}-\d{2}$/.test(monthKey)) {
            throw new Error("Invalid budget month: " + monthKey);
        }

        const overall = Number(budget.overall) || 0;
        const categories = budget.categories &&
            typeof budget.categories === "object"
            ? budget.categories
            : {};

        if (!Number.isFinite(overall) || overall < 0) {
            throw new Error("Invalid overall budget amount.");
        }

        Object.entries(categories).forEach(function ([name, amount]) {
            if (!Number.isFinite(Number(amount)) || Number(amount) < 0) {
                throw new Error("Invalid category budget: " + name);
            }
        });

        const payload = {
            ledger_id: context.ledgerId,
            month_key: monthKey,
            overall_amount: overall,
            category_limits: categories,
            metadata: {}
        };

        const { data: existing, error: lookupError } =
            await context.client
                .from(TABLES.budgets)
                .select("id")
                .eq("ledger_id", context.ledgerId)
                .eq("month_key", monthKey)
                .maybeSingle();

        if (lookupError) throw lookupError;

        if (existing) {
            const { error } = await context.client
                .from(TABLES.budgets)
                .update(payload)
                .eq("id", existing.id)
                .eq("ledger_id", context.ledgerId);

            if (error) throw error;
            return "updated";
        }

        const { error } = await context.client
            .from(TABLES.budgets)
            .insert({
                ...payload,
                created_by: context.userId
            });

        if (error) throw error;
        return "inserted";
    }

    async function deleteBudget(monthKey, context) {
        const { error } = await context.client
            .from(TABLES.budgets)
            .delete()
            .eq("ledger_id", context.ledgerId)
            .eq("month_key", monthKey);

        if (error) throw error;
    }

    async function syncBudgetsSnapshot(context) {
        const budgets = global.LedgerlyDataStore.getJSON(
            "budgets",
            {}
        );

        if (!budgets || typeof budgets !== "object" || Array.isArray(budgets)) {
            throw new Error("Local monthly budgets are invalid.");
        }

        const counts = { inserted: 0, updated: 0 };

        for (const [monthKey, budget] of Object.entries(budgets)) {
            const result = await upsertBudget(
                monthKey,
                budget || {},
                context
            );

            counts[result]++;
        }

        return {
            ...counts,
            total: Object.keys(budgets).length
        };
    }

    async function processBudgetChange(detail, context) {
        const previous = detail.previousValue &&
            typeof detail.previousValue === "object"
            ? detail.previousValue
            : {};

        const current = detail.value &&
            typeof detail.value === "object"
            ? detail.value
            : {};

        // Upsert current months first.
        for (const [monthKey, budget] of Object.entries(current)) {
            await upsertBudget(monthKey, budget || {}, context);
        }

        // Delete only months explicitly removed from local storage.
        for (const monthKey of Object.keys(previous)) {
            if (!Object.prototype.hasOwnProperty.call(current, monthKey)) {
                await deleteBudget(monthKey, context);
            }
        }

        console.log("Ledgerly budget changes synchronized:", {
            saved: Object.keys(current).length,
            deleted: Object.keys(previous).filter(function (monthKey) {
                return !Object.prototype.hasOwnProperty.call(current, monthKey);
            }).length
        });
    }


// ========================================
// SAVINGS GOALS AND CONTRIBUTIONS
// ========================================

function isUuid(value) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        String(value || "")
    );
}

async function findCloudGoal(goalId, context) {
    const client = context.client;
    const ledgerId = context.ledgerId;
    const value = String(goalId);

    if (isUuid(value)) {
        const { data, error } = await client
            .from(TABLES.goals)
            .select("*")
            .eq("id", value)
            .eq("ledger_id", ledgerId)
            .maybeSingle();

        if (error) throw error;
        if (data) return data;
    }

    const { data, error } = await client
        .from(TABLES.goals)
        .select("*")
        .eq("ledger_id", ledgerId)
        .eq("legacy_id", value)
        .maybeSingle();

    if (error) throw error;
    return data || null;
}

async function upsertSavingsGoal(goal, context) {
    const client = context.client;
    const ledgerId = context.ledgerId;
    const legacyId = String(goal.id);

    const targetAmount = Number(goal.targetAmount);
    const savedAmount = Number(goal.savedAmount);

    if (
        !goal.name ||
        !Number.isFinite(targetAmount) ||
        targetAmount <= 0 ||
        !Number.isFinite(savedAmount) ||
        savedAmount < 0
    ) {
        throw new Error("Invalid savings goal: " + legacyId);
    }

    const existing = await findCloudGoal(legacyId, context);

    const payload = {
        ledger_id: ledgerId,
        name: String(goal.name),
        target_amount: targetAmount,
        saved_amount: savedAmount,
        deadline: goal.deadline || null
    };

    if (existing) {
        const { error } = await client
            .from(TABLES.goals)
            .update(payload)
            .eq("id", existing.id)
            .eq("ledger_id", ledgerId);

        if (error) throw error;

        return {
            id: existing.id,
            status: "updated"
        };
    }

    const { data, error } = await client
        .from(TABLES.goals)
        .insert({
            ...payload,
            legacy_id: legacyId,
            created_by: context.userId
        })
        .select("id")
        .single();

    if (error) throw error;

    return {
        id: data.id,
        status: "inserted"
    };
}

async function findCloudContribution(contributionId, context) {
    const client = context.client;
    const ledgerId = context.ledgerId;
    const value = String(contributionId);

    if (isUuid(value)) {
        const { data, error } = await client
            .from(TABLES.contributions)
            .select("*")
            .eq("id", value)
            .eq("ledger_id", ledgerId)
            .maybeSingle();

        if (error) throw error;
        if (data) return data;
    }

    const { data, error } = await client
        .from(TABLES.contributions)
        .select("*")
        .eq("ledger_id", ledgerId)
        .eq("legacy_id", value)
        .maybeSingle();

    if (error) throw error;
    return data || null;
}

async function upsertSavingsContribution(
    contribution,
    cloudGoalId,
    context
) {
    const client = context.client;
    const ledgerId = context.ledgerId;
    const legacyId = String(contribution.id);

    const amount = Number(contribution.amount);
    const date = String(contribution.date || "");

    if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        throw new Error(
            "Invalid savings contribution: " + legacyId
        );
    }

    const existing = await findCloudContribution(
        legacyId,
        context
    );

    const payload = {
        ledger_id: ledgerId,
        goal_id: cloudGoalId,
        amount: amount,
        contribution_date: date
    };

    if (existing) {
        const { error } = await client
            .from(TABLES.contributions)
            .update(payload)
            .eq("id", existing.id)
            .eq("ledger_id", ledgerId);

        if (error) throw error;
        return "updated";
    }

    const { error } = await client
        .from(TABLES.contributions)
        .insert({
            ...payload,
            legacy_id: legacyId,
            created_by: context.userId
        });

    if (error) throw error;
    return "inserted";
}


async function syncSavingsSnapshot(context) {
    const goals = global.LedgerlyDataStore.getJSON(
        "savingsGoals",
        []
    );

    if (!Array.isArray(goals)) {
        throw new Error("Savings goals data must be an array.");
    }

    const counts = {
        goalsInserted: 0,
        goalsUpdated: 0,
        contributionsInserted: 0,
        contributionsUpdated: 0
    };

    for (const goal of goals) {
        if (!goal || !goal.id) continue;

        const result = await upsertSavingsGoal(goal, context);

        const cloudGoalId = result.id;

        counts[result.status === "inserted"
            ? "goalsInserted"
            : "goalsUpdated"]++;

        const contributions = Array.isArray(goal.contributions)
            ? goal.contributions
            : [];

        for (const contribution of contributions) {
            if (!contribution || !contribution.id) continue;

            const status = await upsertSavingsContribution(
                contribution,
                cloudGoalId,
                context
            );

            counts[status === "inserted"
                ? "contributionsInserted"
                : "contributionsUpdated"]++;
        }
    }

    console.log(
        "Ledgerly savings initial reconciliation completed:",
        counts
    );

    return counts;
}

    async function deleteSavingsGoalFromCloud(goalId, context) {
    const goal = await findCloudGoal(goalId, context);

    if (!goal) return false;

    const { error: contributionError } = await context.client
        .from(TABLES.contributions)
        .delete()
        .eq("ledger_id", context.ledgerId)
        .eq("goal_id", goal.id);

    if (contributionError) throw contributionError;

    const { error: goalError } = await context.client
        .from(TABLES.goals)
        .delete()
        .eq("ledger_id", context.ledgerId)
        .eq("id", goal.id);

    if (goalError) throw goalError;

    return true;
}

async function processSavingsChange(detail, context) {
    const previous = Array.isArray(detail.previousValue)
        ? detail.previousValue
        : [];

    const current = Array.isArray(detail.value)
        ? detail.value
        : [];

    // Synchronize all remaining goals and their contributions.
    await syncSavingsSnapshot(context);

    const currentIds = new Set(
        current.map(goal => String(goal.id))
    );

    let deleted = 0;

    for (const oldGoal of previous) {
        if (!oldGoal || !oldGoal.id) continue;

        if (!currentIds.has(String(oldGoal.id))) {
            const removed = await deleteSavingsGoalFromCloud(
                oldGoal.id,
                context
            );

            if (removed) deleted++;
        }
    }

    console.log("Ledgerly savings changes synchronized:", {
        saved: current.length,
        deleted: deleted
    });
}
    
    // ------------------------------
    // INITIAL RECONCILIATION
    // ------------------------------

    async function syncInitialSnapshot() {
        const context = getContext();
        await verifyUser(context);

        const transactions = global.LedgerlyDataStore.getJSON(
            "transactions", []
        );

        const categories = global.LedgerlyDataStore.getJSON(
            "ledgerlyCategories", []
        );

        if (!Array.isArray(transactions) || !Array.isArray(categories)) {
            throw new Error("Local financial records are invalid.");
        }

        const transactionCounts = { inserted: 0, updated: 0 };
        const categoryCounts = { inserted: 0, updated: 0 };

        for (const item of transactions) {
            const result = await upsertTransaction(item, context);
            transactionCounts[result]++;
        }

        for (const item of categories) {
            const result = await upsertCategory(item, context);
            categoryCounts[result]++;
        }

        const budgetCounts = await syncBudgetsSnapshot(context);

        const savingsCounts = await syncSavingsSnapshot(context);

        const summary = {
    transactions: {
        ...transactionCounts,
        total: transactions.length
    },
    categories: {
        ...categoryCounts,
        total: categories.length
    },
    budgets: budgetCounts,
    savings: savingsCounts
};

        console.log("Ledgerly initial cloud reconciliation completed:", summary);

        global.dispatchEvent(
            new CustomEvent("ledgerly:sync-completed", {
                detail: summary
            })
        );

        return summary;
    }

    // ------------------------------
    // LOCAL CHANGE PROCESSING
    // ------------------------------

    function getIdentity(item) {
        return String(item.legacyId || item.id);
    }

    async function processTransactionChange(detail, context) {
        const previous = Array.isArray(detail.previousValue)
            ? detail.previousValue
            : [];

        const current = Array.isArray(detail.value)
            ? detail.value
            : [];

        for (const item of current) {
            await upsertTransaction(item, context);
        }

        const currentIds = new Set(current.map(getIdentity));

        const removed = previous.filter(function (item) {
            return !currentIds.has(getIdentity(item));
        });

        for (const item of removed) {
            await deleteTransaction(item, context);
        }

        console.log("Ledgerly transaction changes synchronized:", {
            saved: current.length,
            deleted: removed.length
        });
    }

    async function processCategoryChange(detail, context) {
        const previous = Array.isArray(detail.previousValue)
            ? detail.previousValue
            : [];

        const current = Array.isArray(detail.value)
            ? detail.value
            : [];

        for (const item of current) {
            await upsertCategory(item, context);
        }

        const currentIds = new Set(current.map(getIdentity));

        const removed = previous.filter(function (item) {
            return !currentIds.has(getIdentity(item));
        });

        for (const item of removed) {
            await deleteCategory(item, context);
        }

        console.log("Ledgerly category changes synchronized:", {
            saved: current.length,
            deleted: removed.length
        });
    }

    async function processLocalChange(detail) {
        if (!detail || ![
    "transactions",
    "ledgerlyCategories",
    "budgets",
    "savingsGoals"
].includes(detail.key)) {
    return;
}

        const context = getContext();

        if (
            !detail.context ||
            detail.context.userId !== context.userId ||
            detail.context.workspaceId !== context.ledgerId
        ) {
            throw new Error("Local change belongs to another workspace.");
        }

        await verifyUser(context);

        if (detail.key === "transactions") {
            await processTransactionChange(detail, context);
        }

        if (detail.key === "ledgerlyCategories") {
            await processCategoryChange(detail, context);
        }
        if (detail.key === "budgets") {
    await processBudgetChange(detail, context);
}

if (detail.key === "savingsGoals") {
    await processSavingsChange(detail, context);
}
    }
    

    // ------------------------------
    // QUEUE AND PUBLIC API
    // ------------------------------

    function enqueue(task) {
        const run = syncQueue.then(task);

        syncQueue = run.catch(function (error) {
            console.error("Ledgerly cloud synchronization failed:", error);

            global.dispatchEvent(
                new CustomEvent("ledgerly:sync-error", {
                    detail: {
                        message: error.message ||
                            "Cloud synchronization failed."
                    }
                })
            );
        });

        return run;
    }

    function handleLocalChange(event) {
        if (!active || !event.detail) return;

        if (![
    "transactions",
    "ledgerlyCategories",
    "budgets",
    "savingsGoals"
].includes(event.detail.key)) {
    return;
}

        enqueue(function () {
            return processLocalChange(event.detail);
        }).catch(function () {
            // Error is exposed through ledgerly:sync-error.
        });
    }

    function start() {
        if (active) return syncQueue;

        active = true;

        global.addEventListener(
            "ledgerly:local-data-changed",
            handleLocalChange
        );

        return enqueue(syncInitialSnapshot);
    }

    function stop() {
        active = false;

        global.removeEventListener(
            "ledgerly:local-data-changed",
            handleLocalChange
        );
    }

    global.LedgerlyCloudSync = Object.freeze({
        version: "2.0.0",
        start,
        stop
    });

})(window);
