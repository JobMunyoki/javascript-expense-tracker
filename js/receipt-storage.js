
(function (global) {
    "use strict";

    if (global.LedgerlyReceiptStorage) {
        return;
    }

    const BUCKET = "ledgerly-receipts";
    const MAX_FILE_SIZE = 5 * 1024 * 1024;

    const ALLOWED_TYPES = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf"
    ];

    function getClient() {
        if (!global.ledgerlySupabase) {
            throw new Error("Supabase has not been initialized.");
        }

        return global.ledgerlySupabase;
    }

    async function getAuthenticatedUser() {
        const { data, error } = await getClient().auth.getUser();

        if (error || !data.user) {
            throw new Error("Please sign in before accessing receipts.");
        }

        return data.user;
    }

    async function verifyWorkspaceMembership(ledgerId, userId) {
        if (!ledgerId || !userId) {
            throw new Error("Workspace and user are required.");
        }

        const { data, error } = await getClient()
            .from("ledger_members")
            .select("ledger_id")
            .eq("ledger_id", ledgerId)
            .eq("user_id", userId)
            .maybeSingle();

        if (error) {
            throw new Error(
                "Could not verify workspace membership: " + error.message
            );
        }

        if (!data) {
            throw new Error(
                "You do not have access to this workspace."
            );
        }
    }

    function validateReceiptFile(file) {
        if (!file) {
            throw new Error("A receipt file is required.");
        }

        if (!ALLOWED_TYPES.includes(file.type)) {
            throw new Error(
                "Unsupported receipt format. Use JPEG, PNG, WebP or PDF."
            );
        }

        if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
            throw new Error(
                "Receipt must be greater than 0 bytes and no larger than 5 MB."
            );
        }
    }

    function validatePathSegment(value, label) {
        const segment = String(value || "");

        if (
            !segment ||
            segment === "." ||
            segment === ".." ||
            segment.includes("/") ||
            segment.includes("\\")
        ) {
            throw new Error("Invalid " + label + ".");
        }

        return segment;
    }

    function validateReceiptPath(path) {
        if (typeof path !== "string") {
            throw new Error("Invalid receipt storage path.");
        }

        const parts = path.split("/");

        if (
            parts.length !== 3 ||
            parts.some(part =>
                !part ||
                part === "." ||
                part === ".." ||
                part.includes("\\")
            )
        ) {
            throw new Error("Invalid receipt storage path.");
        }

        return parts[0];
    }

    async function verifyReceiptAccess(path) {
        const ledgerId = validateReceiptPath(path);
        const user = await getAuthenticatedUser();

        await verifyWorkspaceMembership(ledgerId, user.id);

        return ledgerId;
    }

    async function uploadReceipt(ledgerId, transactionId, file) {
        if (!ledgerId || !transactionId) {
            throw new Error(
                "Workspace and transaction IDs are required."
            );
        }

        validateReceiptFile(file);

        const safeLedgerId = validatePathSegment(
            ledgerId,
            "workspace ID"
        );

        const safeTransactionId = validatePathSegment(
            transactionId,
            "transaction ID"
        );

        const user = await getAuthenticatedUser();

        await verifyWorkspaceMembership(safeLedgerId, user.id);

        const safeName = String(file.name || "receipt")
            .replace(/[^a-zA-Z0-9._-]/g, "_");

        const uniqueId = global.crypto &&
            typeof global.crypto.randomUUID === "function"
            ? global.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

        const path =
            `${safeLedgerId}/${safeTransactionId}/${uniqueId}-${safeName}`;

        const { data, error } = await getClient()
            .storage
            .from(BUCKET)
            .upload(path, file, {
                contentType: file.type,
                upsert: false
            });

        if (error) {
            throw error;
        }

        return {
            bucket: BUCKET,
            path: data.path,
            name: file.name,
            type: file.type,
            size: file.size
        };
    }

    async function getReceiptUrl(path) {
        await verifyReceiptAccess(path);

        const { data, error } = await getClient()
            .storage
            .from(BUCKET)
            .createSignedUrl(path, 60);

        if (error) {
            throw error;
        }

        return data.signedUrl;
    }

    async function deleteReceipt(path) {
        await verifyReceiptAccess(path);

        const { error } = await getClient()
            .storage
            .from(BUCKET)
            .remove([path]);

        if (error) {
            throw error;
        }
    }

    async function getLegacyReceipt(transactionId) {
        if (!transactionId) {
            throw new Error("Transaction ID is required.");
        }

        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open("LedgerlyReceipts");

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });

        try {
            const receipt = await new Promise((resolve, reject) => {
                if (!db.objectStoreNames.contains("receipts")) {
                    reject(new Error("Legacy receipt storage was not found."));
                    return;
                }

                const transaction = db.transaction(
                    "receipts",
                    "readonly"
                );

                const store = transaction.objectStore("receipts");
                const request = store.get(String(transactionId));

                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });

            if (!receipt || !receipt.blob) {
                throw new Error("Original receipt was not found.");
            }

            return receipt;
        } finally {
            db.close();
        }
    }

    global.LedgerlyReceiptStorage = Object.freeze({
        uploadReceipt,
        getReceiptUrl,
        deleteReceipt,
        getLegacyReceipt
    });

})(window);
