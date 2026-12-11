
/*
 * Ledgerly Application Bootstrap
 * Phase 4 - Dashboard Activation
 *
 * Authentication
 * -> Workspace initialization
 * -> Cloud data verification
 * -> Main dashboard
 * -> Dashboard enhancements
 * -> Unlock dashboard
 */

(function (global) {
    "use strict";

    let initializationInProgress = false;
    let initializedUserId = null;

    const loadedScripts = new Set();

    const appShell = document.querySelector(".app-shell");
    const authStatus = document.getElementById("auth-status");

    const STORAGE_KEYS = [
        "transactions",
        "ledgerlyCategories",
        "budgets",
        "savingsGoals"
    ];

    function showStatus(message) {
        if (authStatus) {
            authStatus.textContent = message;
        }
    }

    function keepDashboardLocked() {
        if (appShell) {
            appShell.hidden = true;
            appShell.style.display = "none";
        }
    }

    function unlockDashboard() {
        if (!appShell) {
            throw new Error("Dashboard container was not found.");
        }

        appShell.hidden = false;
        appShell.style.display = "";
    }

    function mapCloudDataToDashboard(data) {
        if (
            !data ||
            !Array.isArray(data.transactions) ||
            !Array.isArray(data.categories) ||
            !Array.isArray(data.savingsGoals) ||
            !data.budgets ||
            typeof data.budgets !== "object"
        ) {
            throw new Error("Cloud data has an invalid structure.");
        }

        return {
            transactions: data.transactions.map(function (item) {
                return {
                    ...item,
                    id: String(item.id),
                    amount: Number(item.amount),
                    description: String(item.description || ""),
                    category: String(item.category || "Other"),
                    date: String(item.date || "")
                };
            }),

            categories: data.categories.map(function (item) {
                return {
                    id: String(item.id),
                    name: String(item.name || ""),
                    type: item.type || "both",
                    color: item.color || "#64748b",
                    icon: item.icon || "📁"
                };
            }),

            budgets: Object.fromEntries(
                Object.entries(data.budgets).map(function (entry) {
                    return [
                        entry[0],
                        {
                            overall: Number(entry[1].overall) || 0,
                            categories: entry[1].categories || {}
                        }
                    ];
                })
            ),

            savingsGoals: data.savingsGoals.map(function (goal) {
                return {
                    id: String(goal.id),
                    name: String(goal.name || "Savings Goal"),
                    targetAmount: Number(goal.targetAmount) || 0,
                    savedAmount: Number(goal.savedAmount) || 0,
                    deadline: String(goal.deadline || ""),
                    createdAt: goal.createdAt || "",
                    contributions: (goal.contributions || []).map(
                        function (contribution) {
                            return {
                                id: String(contribution.id),
                                amount: Number(contribution.amount) || 0,
                                date: String(contribution.date || ""),
                                createdAt: contribution.createdAt || ""
                            };
                        }
                    )
                };
            })
        };
    }

    function saveCloudDataSafely(data, ledgerId) {
        const store = global.LedgerlyDataStore;

        if (!store || !store.hasWorkspaceContext()) {
            throw new Error("Workspace storage is not initialized.");
        }

        const context = store.getWorkspaceContext();

        if (!context || context.workspaceId !== ledgerId) {
            throw new Error("Workspace storage does not match the cloud ledger.");
        }

        const previousValues = {};

        STORAGE_KEYS.forEach(function (key) {
            previousValues[key] = store.getItem(key);
        });

        const previousMarker = store.getItem("cloudSyncMeta");

        if (previousMarker !== null) {
            const marker = JSON.parse(previousMarker);

            if (marker.ledgerId !== ledgerId) {
                throw new Error("Cloud data belongs to another workspace.");
            }

            return {
                alreadySeeded: true,
                counts: marker.counts
            };
        }

        const existingData = STORAGE_KEYS.some(function (key) {
            return previousValues[key] !== null;
        });

        if (existingData) {
            throw new Error(
                "Existing workspace data was found. " +
                "Automatic replacement has been stopped."
            );
        }

        const counts = {
            transactions: data.transactions.length,
            categories: data.categories.length,
            budgets: Object.keys(data.budgets).length,
            savingsGoals: data.savingsGoals.length,
            contributions: data.savingsGoals.reduce(
                function (total, goal) {
                    return total + goal.contributions.length;
                },
                0
            )
        };

        try {
            store.setJSON("transactions", data.transactions);
            store.setJSON("ledgerlyCategories", data.categories);
            store.setJSON("budgets", data.budgets);
            store.setJSON("savingsGoals", data.savingsGoals);

            store.setJSON("cloudSyncMeta", {
                backend: "supabase",
                ledgerId: ledgerId,
                syncedAt: new Date().toISOString(),
                counts: counts
            });

        } catch (error) {
            STORAGE_KEYS.forEach(function (key) {
                try {
                    if (previousValues[key] === null) {
                        store.removeItem(key);
                    } else {
                        store.setItem(key, previousValues[key]);
                    }
                } catch (rollbackError) {
                    console.error("Storage rollback failed:", rollbackError);
                }
            });

            try {
                if (previousMarker === null) {
                    store.removeItem("cloudSyncMeta");
                } else {
                    store.setItem("cloudSyncMeta", previousMarker);
                }
            } catch (rollbackError) {
                console.error("Sync marker rollback failed:", rollbackError);
            }

            throw error;
        }

        return {
            alreadySeeded: false,
            counts: counts
        };
    }

    
function verifyWorkspaceData(expectedCounts, ledgerId) {
    const store = global.LedgerlyDataStore;

    const transactions = store.getJSON("transactions", null);
    const categories = store.getJSON("ledgerlyCategories", null);
    const budgets = store.getJSON("budgets", null);
    const goals = store.getJSON("savingsGoals", null);
    const marker = store.getJSON("cloudSyncMeta", null);

    if (
        !Array.isArray(transactions) ||
        !Array.isArray(categories) ||
        !budgets ||
        typeof budgets !== "object" ||
        !Array.isArray(goals) ||
        !marker
    ) {
        throw new Error("Workspace data verification failed.");
    }

    if (String(marker.ledgerId) !== String(ledgerId)) {
        throw new Error("Workspace cloud data belongs to another ledger.");
    }

    const actual = {
        transactions: transactions.length,
        categories: categories.length,
        budgets: Object.keys(budgets).length,
        savingsGoals: goals.length,
        contributions: goals.reduce(function (total, goal) {
            return total + (goal.contributions || []).length;
        }, 0)
    };

    // Exact count comparison is only appropriate during the
    // initial cloud seeding. Existing workspaces may have
    // legitimate local additions, edits or deletions.
    if (expectedCounts) {
        Object.keys(expectedCounts).forEach(function (key) {
            if (actual[key] !== expectedCounts[key]) {
                throw new Error(
                    "Record verification failed for " + key +
                    ". Expected " + expectedCounts[key] +
                    ", found " + actual[key] + "."
                );
            }
        });
    }

    return actual;
}


   
function loadScriptOnce(path) {
    if (loadedScripts.has(path)) {
        return Promise.resolve();
    }

    const existingScript = Array.from(
        document.scripts
    ).find(script => {
        return script.src &&
            new URL(script.src, document.baseURI).pathname.endsWith(
                "/" + path
            );
    });

    if (existingScript && !existingScript.dataset.ledgerlyDynamic) {
        loadedScripts.add(path);
        return Promise.resolve();
    }

    return new Promise(function (resolve, reject) {
        const script = document.createElement("script");

        script.src = path;
        script.async = false;
        script.dataset.ledgerlyDynamic = "true";

        script.onload = function () {
            loadedScripts.add(path);
            console.log("Ledgerly script loaded:", path);
            resolve();
        };

        script.onerror = function () {
            script.remove();
            reject(new Error("Could not load " + path));
        };

        document.body.appendChild(script);
    });
}


    async function activateDashboard() {
        showStatus("Starting your Ledgerly dashboard...");

        // The main application must load first.
        await loadScriptOnce("js/app.js");

        // Load receipt storage before enhancements that use it.
await loadScriptOnce("js/receipt-storage.js");

// Enhancements depend on functions defined by app.js
// and the receipt storage service.
await loadScriptOnce("js/ledgerly-enhancements.js");

        // Start cloud synchronization after the dashboard scripts load.
if (global.LedgerlyCloudSync) {
    try {
        await global.LedgerlyCloudSync.start();
    } catch (error) {
        console.error(
            "Ledgerly cloud sync is pending:",
            error
        );
    }
}

        // Only unlock after both scripts load successfully.
        unlockDashboard();

global.dispatchEvent(
    new CustomEvent("ledgerly:dashboard-ready")
);

console.log("Ledgerly dashboard activated successfully.");

showStatus("Your Ledgerly dashboard is ready.");
    }

    async function initializeWorkspace() {
        if (initializationInProgress) return;

        initializationInProgress = true;
        keepDashboardLocked();

        try {
            showStatus("Verifying your Ledgerly account...");

            const supabase = global.ledgerlySupabase;

            if (!supabase) {
                throw new Error("Supabase connection is unavailable.");
            }

            const { data, error } = await supabase.auth.getUser();

            if (error) throw error;

            const user = data.user;

            if (!user) {
                throw new Error("No authenticated user was found.");
            }

            if (initializedUserId === user.id) {
                return;
            }

            showStatus("Initializing your Personal workspace...");

            const result = await global.LedgerlyWorkspace.initialize(user);

            if (
                !result ||
                !result.activeWorkspace ||
                !global.LedgerlyDataStore.hasWorkspaceContext()
            ) {
                throw new Error("Workspace initialization failed.");
            }

            const ledgerId = String(result.activeWorkspace.id);

            showStatus("Loading your financial records...");

            const cloudData = await global.LedgerlyCloudData
                .loadWorkspaceData(ledgerId);

            const dashboardData = mapCloudDataToDashboard(cloudData);

            const saved = saveCloudDataSafely(
                dashboardData,
                ledgerId
            );

            const verifiedCounts = verifyWorkspaceData(
    saved.alreadySeeded ? null : saved.counts,
    ledgerId
);

            console.log("Ledgerly cloud data verified:", {
                userId: user.id,
                workspace: result.activeWorkspace.name,
                workspaceId: ledgerId,
                counts: verifiedCounts,
                alreadySeeded: saved.alreadySeeded
            });

            // Record the user only after cloud data verification.
            initializedUserId = user.id;

            await activateDashboard();

        } catch (error) {
            initializedUserId = null;

            keepDashboardLocked();

            if (global.LedgerlyWorkspace) {
                global.LedgerlyWorkspace.clear();
            }

            showStatus(
                "Ledgerly could not start: " + error.message
            );

            console.error("Ledgerly bootstrap error:", error);

        } finally {
            initializationInProgress = false;
        }
    }

    global.addEventListener(
        "ledgerly:authenticated",
        initializeWorkspace
    );

    global.addEventListener("ledgerly:signed-out", function () {
        initializedUserId = null;
        initializationInProgress = false;
        keepDashboardLocked();
        if (global.LedgerlyCloudSync) {
    global.LedgerlyCloudSync.stop();
}
    });

})(window);
