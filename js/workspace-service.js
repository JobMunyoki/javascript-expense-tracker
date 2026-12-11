
/*
 * Ledgerly Workspace Service
 * Manages personal, household and business workspaces.
 *
 * Existing financial records are not migrated or modified.
 */

(function (global) {
    "use strict";

    if (global.LedgerlyWorkspace) return;

    let activeWorkspace = null;
    let currentUserId = null;
    let workspacesCache = [];

    function getSupabase() {
        const client = global.ledgerlySupabase;

        if (!client) {
            throw new Error("Supabase client is not available.");
        }

        return client;
    }

    function getDataStore() {
        if (!global.LedgerlyDataStore) {
            throw new Error("Ledgerly Data Store is unavailable.");
        }

        return global.LedgerlyDataStore;
    }

    async function listWorkspaces() {
        if (!currentUserId) {
            throw new Error("No authenticated user is set.");
        }

        const { data, error } = await getSupabase()
            .from("ledgers")
            .select("id, name, ledger_type")
            .order("name", { ascending: true });

        if (error) throw error;

        return data || [];
    }

    async function createWorkspace(name, type) {
        const allowedTypes = ["personal", "household", "business"];

        if (!allowedTypes.includes(type)) {
            throw new Error("Invalid workspace type.");
        }

        const { data, error } = await getSupabase()
            .rpc("create_ledger", {
                p_name: name,
                p_ledger_type: type
            });

        if (error) throw error;

        return data;
    }

    async function initialize(user) {
        if (!user || !user.id) {
            throw new Error("A valid authenticated user is required.");
        }

        currentUserId = user.id;
        activeWorkspace = null;
        workspacesCache = [];

        getDataStore().clearWorkspaceContext();

        try {
            let workspaces = await listWorkspaces();

            const hasPersonalWorkspace = workspaces.some(
                workspace => workspace.ledger_type === "personal"
            );

            if (!hasPersonalWorkspace) {
                await createWorkspace("Personal", "personal");
                workspaces = await listWorkspaces();
            }

            const personalWorkspace = workspaces.find(
                workspace => workspace.ledger_type === "personal"
            );

            if (!personalWorkspace) {
                throw new Error(
                    "Your Personal workspace could not be found."
                );
            }

            activeWorkspace = personalWorkspace;
            workspacesCache = workspaces;

            getDataStore().setWorkspaceContext(
                currentUserId,
                activeWorkspace.id
            );

            return {
                userId: currentUserId,
                workspaces: workspacesCache,
                activeWorkspace
            };

        } catch (error) {
            activeWorkspace = null;
            workspacesCache = [];
            getDataStore().clearWorkspaceContext();
            throw error;
        }
    }

    function setActiveWorkspace(workspaceId) {
        const selected = workspacesCache.find(
            workspace => workspace.id === workspaceId
        );

        if (!selected) {
            throw new Error("The selected workspace is not available.");
        }

        getDataStore().setWorkspaceContext(
            currentUserId,
            selected.id
        );

        activeWorkspace = selected;

        return activeWorkspace;
    }

    function getActiveWorkspace() {
        return activeWorkspace;
    }

    function getWorkspaces() {
        return [...workspacesCache];
    }

    function clear() {
        activeWorkspace = null;
        currentUserId = null;
        workspacesCache = [];

        if (global.LedgerlyDataStore) {
            global.LedgerlyDataStore.clearWorkspaceContext();
        }
    }

    global.LedgerlyWorkspace = Object.freeze({
        initialize,
        listWorkspaces,
        createWorkspace,
        setActiveWorkspace,
        getActiveWorkspace,
        getWorkspaces,
        clear
    });

})(window);
