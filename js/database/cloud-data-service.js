
(function (global) {
    "use strict";

    if (global.LedgerlyCloudData) return;

    const TABLES = Object.freeze({
        transactions: "transactions",
        categories: "categories",
        budgets: "monthly_budgets",
        goals: "savings_goals",
        contributions: "savings_contributions"
    });

    function getClient() {
        const client = global.ledgerlySupabase;

        if (!client) {
            throw new Error("Supabase client is not initialized.");
        }

        return client;
    }

    function getActiveLedgerId() {
        const workspaceService = global.LedgerlyWorkspace;

        if (!workspaceService ||
            typeof workspaceService.getActiveWorkspace !== "function") {
            throw new Error("Workspace service is not available.");
        }

        const workspace = workspaceService.getActiveWorkspace();

        if (!workspace || !workspace.id) {
            throw new Error("No active Ledgerly workspace was found.");
        }

        return String(workspace.id);
    }

    function throwIfError(result, label) {
        if (result.error) {
            console.error("Ledgerly cloud error:", label, result.error);
            throw new Error(
                label + ": " +
                (result.error.message || "Unable to load cloud data.")
            );
        }

        return result.data || [];
    }

    function mapTransaction(row) {
        const metadata = row.metadata &&
            typeof row.metadata === "object"
            ? row.metadata
            : {};

        return {
            id: String(row.id),
            cloudId: String(row.id),
            legacyId: row.legacy_id || null,
            type: row.type,
            description: row.description || "",
            amount: Number(row.amount) || 0,
            category: row.category || "Other",
            date: row.transaction_date || "",
            metadata: metadata
        };
    }

    function mapCategory(row) {
        return {
            id: String(row.id),
            cloudId: String(row.id),
            legacyId: row.legacy_id || null,
            name: row.name,
            type: row.type || "both",
            color: row.color || "#64748b",
            icon: row.icon || "📁"
        };
    }

    function mapBudget(row) {
        const metadata = row.metadata &&
            typeof row.metadata === "object"
            ? row.metadata
            : {};

        const categoryLimits = row.category_limits &&
            typeof row.category_limits === "object"
            ? row.category_limits
            : {};

        return {
            overall: row.overall_amount === null
                ? 0
                : Number(row.overall_amount) || 0,
            categories: categoryLimits,
            cloudId: String(row.id),
            metadata: metadata
        };
    }

    function mapContribution(row) {
        return {
            id: String(row.id),
            cloudId: String(row.id),
            legacyId: row.legacy_id || null,
            amount: Number(row.amount) || 0,
            date: row.contribution_date || "",
            createdAt: row.created_at || "",
            metadata: row.metadata || {}
        };
    }

    function mapGoal(row, contributions) {
        const metadata = row.metadata &&
            typeof row.metadata === "object"
            ? row.metadata
            : {};

        return {
            id: String(row.id),
            cloudId: String(row.id),
            legacyId: row.legacy_id || null,
            name: row.name || "Savings Goal",
            targetAmount: Number(row.target_amount) || 0,
            savedAmount: Number(row.saved_amount) || 0,
            deadline: row.deadline || "",
            createdAt: row.created_at || "",
            contributions: contributions,
            metadata: metadata
        };
    }

    async function loadWorkspaceData(ledgerId) {
        const client = getClient();
        const activeLedgerId = getActiveLedgerId();

        if (!ledgerId || String(ledgerId) !== activeLedgerId) {
            throw new Error(
                "The requested ledger is not the active workspace."
            );
        }

        const { data: authData, error: authError } =
            await client.auth.getUser();

        if (authError || !authData || !authData.user) {
            throw new Error("Please sign in before loading cloud data.");
        }

        const results = await Promise.all([
            client.from(TABLES.transactions)
                .select("*")
                .eq("ledger_id", activeLedgerId),

            client.from(TABLES.categories)
                .select("*")
                .eq("ledger_id", activeLedgerId),

            client.from(TABLES.budgets)
                .select("*")
                .eq("ledger_id", activeLedgerId),

            client.from(TABLES.goals)
                .select("*")
                .eq("ledger_id", activeLedgerId),

            client.from(TABLES.contributions)
                .select("*")
                .eq("ledger_id", activeLedgerId)
        ]);

        const transactionRows = throwIfError(
            results[0], "Loading transactions"
        );

        const categoryRows = throwIfError(
            results[1], "Loading categories"
        );

        const budgetRows = throwIfError(
            results[2], "Loading budgets"
        );

        const goalRows = throwIfError(
            results[3], "Loading savings goals"
        );

        const contributionRows = throwIfError(
            results[4], "Loading savings contributions"
        );

        const contributionsByGoal = new Map();

        contributionRows.forEach(function (row) {
            const goalId = String(row.goal_id);

            if (!contributionsByGoal.has(goalId)) {
                contributionsByGoal.set(goalId, []);
            }

            contributionsByGoal.get(goalId).push(
                mapContribution(row)
            );
        });

        const budgets = {};

        budgetRows.forEach(function (row) {
            budgets[row.month_key] = mapBudget(row);
        });

        return {
            ledgerId: activeLedgerId,
            userId: authData.user.id,

            transactions: transactionRows.map(mapTransaction),

            categories: categoryRows.map(mapCategory),

            budgets: budgets,

            savingsGoals: goalRows.map(function (row) {
                return mapGoal(
                    row,
                    contributionsByGoal.get(String(row.id)) || []
                );
            }),

            counts: {
                transactions: transactionRows.length,
                categories: categoryRows.length,
                budgets: budgetRows.length,
                savingsGoals: goalRows.length,
                contributions: contributionRows.length
            },

            loadedAt: new Date().toISOString()
        };
    }

    global.LedgerlyCloudData = Object.freeze({
        version: "1.0.0",
        backend: "supabase",
        loadWorkspaceData: loadWorkspaceData
    });

})(window);
