
/*
 * Ledgerly Data Service
 * Phase 2 - Workspace Isolation
 *
 * Provides workspace-specific browser storage.
 *
 * IMPORTANT:
 * - Existing legacy records are preserved.
 * - No automatic migration takes place.
 * - Each workspace receives its own storage namespace.
 * - Access is blocked until a workspace is initialized.
 */

(function (global) {
    "use strict";

    if (global.LedgerlyDataStore) return;

    let storage;
    let activeContext = null;

    try {
        storage = global.localStorage;
        storage.getItem("__ledgerly_storage_check__");
    } catch (error) {
        console.error("Ledgerly storage access failed:", error);
        throw new Error(
            "Ledgerly requires browser storage to be enabled."
        );
    }

    function validateKey(key) {
        if (typeof key !== "string" || !key.trim()) {
            throw new TypeError(
                "Storage keys must be non-empty strings."
            );
        }

        return key;
    }

    function getScopedKey(key) {
        validateKey(key);

        if (!activeContext) {
            throw new Error(
                "Storage access blocked: no active workspace."
            );
        }

        return (
            "ledgerly:v1:" +
            encodeURIComponent(activeContext.userId) + ":" +
            encodeURIComponent(activeContext.workspaceId) + ":" +
            key
        );
    }

    function getLegacyItem(key) {
        return storage.getItem(validateKey(key));
    }

    function getLegacyJSON(key, fallback) {
        const raw = getLegacyItem(key);

        if (raw === null) return fallback;

        try {
            return JSON.parse(raw);
        } catch (error) {
            console.warn("Invalid legacy JSON:", key, error);
            return fallback;
        }
    }

    const dataStore = {
        version: "2.0.0",
        backend: "workspace-localStorage",

        setWorkspaceContext(userId, workspaceId) {
            if (
                typeof userId !== "string" ||
                !userId.trim() ||
                typeof workspaceId !== "string" ||
                !workspaceId.trim()
            ) {
                throw new Error(
                    "Valid user and workspace IDs are required."
                );
            }

            activeContext = Object.freeze({
                userId,
                workspaceId
            });

            return true;
        },

        clearWorkspaceContext() {
            activeContext = null;
            return true;
        },

        hasWorkspaceContext() {
            return activeContext !== null;
        },

        getWorkspaceContext() {
            return activeContext
                ? { ...activeContext }
                : null;
        },

        getItem(key) {
            return storage.getItem(getScopedKey(key));
        },

        setItem(key, value) {
            if (value === undefined) {
                throw new TypeError(
                    "Cannot save an undefined value."
                );
            }

            storage.setItem(
                getScopedKey(key),
                String(value)
            );

            return true;
        },

        removeItem(key) {
            storage.removeItem(getScopedKey(key));
            return true;
        },

        getJSON(key, fallback) {
            const raw = this.getItem(key);

            if (raw === null) return fallback;

            try {
                return JSON.parse(raw);
            } catch (error) {
                console.warn("Invalid stored JSON:", key, error);
                return fallback;
            }
        },

        
setJSON(key, value) {
    const serialized = JSON.stringify(value);

    if (typeof serialized !== "string") {
        throw new TypeError(
            "Value cannot be converted to JSON."
        );
    }

    const scopedKey = getScopedKey(key);
    const previousRaw = storage.getItem(scopedKey);

    let previousValue = null;

    if (previousRaw !== null) {
        try {
            previousValue = JSON.parse(previousRaw);
        } catch (error) {
            console.warn("Could not parse previous stored value:", key);
        }
    }

    storage.setItem(scopedKey, serialized);

    global.dispatchEvent(
        new CustomEvent("ledgerly:local-data-changed", {
            detail: {
                key: key,
                previousValue: previousValue,
                value: JSON.parse(serialized),
                context: activeContext
                    ? { ...activeContext }
                    : null
            }
        })
    );

    return true;
},


        // Read-only access to the original browser records.
        // These methods do not migrate, overwrite or delete anything.
        getLegacyItem,
        getLegacyJSON,

        listLegacyKeys() {
            const keys = [];

            for (let i = 0; i < storage.length; i++) {
                const key = storage.key(i);

                if (
                    key !== null &&
                    !key.startsWith("ledgerly:v1:")
                ) {
                    keys.push(key);
                }
            }

            return keys;
        },

        listKeys() {
            if (!activeContext) {
                throw new Error(
                    "Cannot list keys without an active workspace."
                );
            }

            const prefix =
                "ledgerly:v1:" +
                encodeURIComponent(activeContext.userId) + ":" +
                encodeURIComponent(activeContext.workspaceId) + ":";

            const keys = [];

            for (let i = 0; i < storage.length; i++) {
                const storedKey = storage.key(i);

                if (
                    storedKey &&
                    storedKey.startsWith(prefix)
                ) {
                    keys.push(storedKey.slice(prefix.length));
                }
            }

            return keys;
        },

        diagnostics() {
            return {
                version: this.version,
                backend: this.backend,
                workspaceActive: this.hasWorkspaceContext(),
                workspace: this.getWorkspaceContext(),
                origin: global.location.origin,
                totalBrowserKeys: storage.length,
                workspaceKeyCount: this.hasWorkspaceContext()
                    ? this.listKeys().length
                    : 0
            };
        }
    };

    global.LedgerlyDataStore = Object.freeze(dataStore);

})(window);
