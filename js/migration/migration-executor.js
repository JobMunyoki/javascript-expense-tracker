
(function (global) {
    "use strict";

    async function preflight() {
        const client = global.ledgerlySupabase;

        if (!client) {
            throw new Error("Supabase client is not available.");
        }

        const validation = global.LedgerlyMigrationService.validate();

        if (!validation.valid) {
            throw new Error("Migration validation failed.");
        }

        const { data: authData, error: authError } =
            await client.auth.getUser();

        if (authError || !authData.user) {
            throw new Error("Please sign in before migrating.");
        }

        const workspace = global.LedgerlyWorkspace.getActiveWorkspace();
        const context = global.LedgerlyDataStore.getWorkspaceContext();

        if (
            !workspace ||
            !context ||
            workspace.id !== context.workspaceId ||
            authData.user.id !== context.userId
        ) {
            throw new Error("Active workspace or user context is invalid.");
        }

        const { data: membership, error: membershipError } =
            await client
                .from("ledger_members")
                .select("ledger_id,user_id,role")
                .eq("ledger_id", workspace.id)
                .eq("user_id", authData.user.id)
                .maybeSingle();

        if (
            membershipError ||
            !membership ||
            membership.role !== "owner"
        ) {
            throw new Error("Workspace owner verification failed.");
        }

        return {
            ready: true,
            validation,
            userId: authData.user.id,
            workspaceId: workspace.id,
            workspaceName: workspace.name,
            role: membership.role
        };
    }

    async function prepare() {
        const check = await preflight();
        const preview = global.LedgerlyMigrationPreview.preparePreview();

        if (!preview || !preview.records) {
            throw new Error("Migration preview records are unavailable.");
        }

        const records = preview.records;

        const payload = {
            transactions: records.transactions,
            categories: records.categories,
            budgets: records.budgets,
            savingsGoals: records.savingsGoals
        };

        if (
            !Array.isArray(payload.transactions) ||
            !Array.isArray(payload.categories) ||
            !payload.budgets ||
            !Array.isArray(payload.savingsGoals)
        ) {
            throw new Error("Migration payload has an invalid structure.");
        }

        const expected = {
            transactions: payload.transactions.length,
            categories: payload.categories.length,
            budgets: Object.keys(payload.budgets).length,
            goals: payload.savingsGoals.length,
            contributions: payload.savingsGoals.reduce(
                (total, goal) =>
                    total + (Array.isArray(goal.contributions)
                        ? goal.contributions.length : 0),
                0
            )
        };

        return {
            ready: true,
            workspaceId: check.workspaceId,
            workspaceName: check.workspaceName,
            expected,
            payload
        };
    }

    async function migrate() {
        const prepared = await prepare();
        const client = global.ledgerlySupabase;

        const { data, error } = await client.rpc(
            "migrate_ledgerly_data",
            {
                p_ledger_id: prepared.workspaceId,
                p_payload: prepared.payload
            }
        );

        if (error) {
            throw new Error("Migration failed: " + error.message);
        }

        if (!data || data.success !== true) {
            throw new Error("The database did not confirm migration success.");
        }

        const actual = {
            transactions: Number(data.transactions_inserted),
            categories: Number(data.categories_inserted),
            budgets: Number(data.budgets_inserted),
            goals: Number(data.goals_inserted),
            contributions: Number(data.contributions_inserted)
        };

        for (const key of Object.keys(prepared.expected)) {
            if (actual[key] !== prepared.expected[key]) {
                throw new Error(
                    "Migration count mismatch for " + key +
                    ". Expected " + prepared.expected[key] +
                    ", received " + actual[key] + "."
                );
            }
        }

        return {
            success: true,
            workspace: prepared.workspaceName,
            expected: prepared.expected,
            imported: actual
        };
    }

    global.LedgerlyMigrationExecutor = Object.freeze({
        preflight,
        prepare,
        migrate
    });

})(window);
