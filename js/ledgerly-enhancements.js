/* Ledgerly V3 - additional productivity, security and reporting tools.
   Existing transactions remain in localStorage. Foreign-currency transactions
   store their original amount and a KES conversion snapshot; all existing
   financial summaries continue to use the normalized KES amount. */
(function () {
    "use strict";
    if (window.__ledgerlyEnhancementsLoaded) return;
    window.__ledgerlyEnhancementsLoaded = true;

    const STORAGE = {
        dashboard: "ledgerlyDashboardPrefs",
        undo: "ledgerlyUndoStack",
        currencyRates: "ledgerlyCurrencyRates",
        defaultCurrency: "ledgerlyDefaultCurrency",
        lock: "ledgerlyLockConfig"
    };
    const CURRENCIES = ["KES", "USD", "EUR", "GBP", "UGX", "TZS", "ZAR", "AED", "INR"];
    const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

    
function safeJson(key, fallback) {
    try {
        return LedgerlyDataStore.getJSON(key, fallback);
    } catch (error) {
        console.warn("Ledgerly could not read", key, error);
        return fallback;
    }
}


    function money(value, currency = "KES") {
        return `${currency} ${Number(value || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function injectNavigationAndSections() {
        const mainNav = $(".sidebar-nav[aria-label='Main navigation']");
        const toolsNav = $(".sidebar-nav[aria-label='Tools']");
        if (mainNav && !$("a[href='#calendar-view']", mainNav)) {
            const yearly = $("a[href='#yearly-reports']", mainNav);
            const links = `
                <a class="nav-link" href="#calendar-view"><span class="nav-icon">▦</span><span>Calendar</span></a>
                <a class="nav-link" href="#reconciliation"><span class="nav-icon">⇄</span><span>Reconciliation</span></a>`;
            if (yearly) yearly.insertAdjacentHTML("afterend", links);
            else mainNav.insertAdjacentHTML("beforeend", links);
        }
        if (toolsNav && !$("a[href='#ledgerly-settings']", toolsNav)) {
            toolsNav.insertAdjacentHTML("beforeend", `<a class="nav-link" href="#ledgerly-settings"><span class="nav-icon">⚙</span><span>Settings &amp; security</span></a>`);
        }

        const transactionsSection = $("#transactions");
        if (transactionsSection && !$("#calendar-view")) {
            transactionsSection.insertAdjacentHTML("beforebegin", `
                <section class="app-panel llx-panel" id="calendar-view" aria-labelledby="llx-calendar-title">
                    <div class="section-heading section-heading-wrap">
                        <div><p class="section-kicker">DAILY MONEY ACTIVITY</p><h2 id="llx-calendar-title">Transaction calendar</h2><p class="section-description">Explore your income and expenses by day. Select a date to filter your transactions.</p></div>
                        <div class="llx-calendar-controls"><button type="button" class="btn btn-outline" id="llx-calendar-prev" aria-label="Previous month">←</button><input type="month" id="llx-calendar-month" aria-label="Calendar month"><button type="button" class="btn btn-outline" id="llx-calendar-next" aria-label="Next month">→</button></div>
                    </div>
                    <div class="llx-calendar-legend"><span><i class="llx-dot income"></i> Income</span><span><i class="llx-dot expense"></i> Expenses</span><span><i class="llx-dot both"></i> Both</span></div>
                    <div id="llx-calendar-grid" class="llx-calendar-grid" aria-live="polite"></div>
                    <p id="llx-calendar-status" class="llx-status" role="status"></p>
                </section>

                <section class="app-panel llx-panel" id="reconciliation" aria-labelledby="llx-reconcile-title">
                    <div class="section-heading">
                        <div><p class="section-kicker">CHECK YOUR RECORDS</p><h2 id="llx-reconcile-title">Data reconciliation</h2><p class="section-description">Compare a bank or mobile-money CSV statement against Ledgerly without changing your records automatically.</p></div>
                    </div>
                    <div class="llx-reconcile-upload">
                        <div class="form-group"><label for="llx-statement-file">Statement CSV (amounts in KES)</label><input type="file" id="llx-statement-file" accept=".csv,text/csv"></div>
                        <button type="button" id="llx-reconcile-run" class="btn btn-primary" disabled>Compare statement</button>
                        <button type="button" id="llx-reconcile-export" class="btn btn-outline" disabled>Download results CSV</button>
                    </div>
                    <p class="llx-muted">Accepted columns: Date and Amount, plus either Type or separate Debit/Credit columns. Positive/negative signed amounts are also supported. Matching uses date, type and amount; descriptions help distinguish similar entries.</p>
                    <p id="llx-reconcile-status" class="llx-status" role="status" aria-live="polite"></p>
                    <div id="llx-reconcile-summary" class="llx-reconcile-summary" hidden></div>
                    <div class="llx-table-wrap"><table class="llx-table"><thead><tr><th>Statement date</th><th>Details</th><th>Type</th><th>Amount (KES)</th><th>Result</th><th>Ledger match</th></tr></thead><tbody id="llx-reconcile-results"><tr><td colspan="6" class="llx-empty">Choose a CSV statement to begin.</td></tr></tbody></table></div>
                    <div id="llx-ledger-only-wrap" hidden><div class="subsection-heading"><div><h3>Ledgerly entries not on the statement</h3><p>These records fall within the statement date range but have no matching statement row.</p></div></div><div class="llx-table-wrap"><table class="llx-table"><thead><tr><th>Date</th><th>Description</th><th>Type</th><th>Amount (KES)</th><th>Category</th></tr></thead><tbody id="llx-ledger-only-results"></tbody></table></div></div>
                </section>

                <section class="app-panel llx-panel" id="ledgerly-settings" aria-labelledby="llx-settings-title">
                    <div class="section-heading"><div><p class="section-kicker">PERSONALISE YOUR WORKSPACE</p><h2 id="llx-settings-title">Settings &amp; security</h2><p class="section-description">Customise your dashboard, manage currency entry and protect the screen with a PIN.</p></div></div>
                    <div class="llx-settings-grid">
                        <div class="llx-setting-card">
                            <h3>Customise dashboard</h3><p>Choose which overview cards and reminders appear on your homepage.</p>
                            <div id="llx-dashboard-options" class="llx-toggle-list"></div>
                            <p class="llx-status" id="llx-dashboard-status" role="status"></p>
                        </div>
                        <div class="llx-setting-card">
                            <h3>Multi-currency</h3><p>Enter transactions in different currencies. Ledgerly converts them to KES using the exchange rate you enter at the time of recording.</p>
                            <div class="llx-info-note">KES remains the reporting/base currency. Exchange rates are manual snapshots, not live market rates.</div>
                            <p class="llx-muted">Available transaction currencies: KES, USD, EUR, GBP, UGX, TZS, ZAR, AED and INR.</p>
                        </div>
                        <div class="llx-setting-card">
                            <h3>App screen lock</h3><p>Set a PIN to lock the Ledgerly screen manually or whenever the app is reloaded.</p>
                            <form id="llx-lock-form" class="llx-lock-form">
                                <div class="form-group"><label for="llx-new-pin">New PIN (4–12 digits)</label><input type="password" id="llx-new-pin" inputmode="numeric" pattern="[0-9]{4,12}" minlength="4" maxlength="12" autocomplete="new-password" placeholder="Enter a PIN"></div>
                                <div class="form-group"><label for="llx-confirm-pin">Confirm PIN</label><input type="password" id="llx-confirm-pin" inputmode="numeric" pattern="[0-9]{4,12}" minlength="4" maxlength="12" autocomplete="new-password" placeholder="Confirm your PIN"></div>
                                <div class="llx-button-row"><button type="submit" class="btn btn-primary" id="llx-save-pin">Set PIN</button><button type="button" class="btn btn-outline" id="llx-lock-now">Lock now</button><button type="button" class="btn btn-danger" id="llx-remove-pin">Remove PIN</button></div>
                            </form>
                            <p id="llx-lock-status" class="llx-status" role="status"></p>
                            <p class="llx-security-note"><strong>Important:</strong> This is a screen privacy lock, not data encryption. Browser storage remains technically accessible. Do not forget the PIN: there is no PIN recovery flow. Keep a separate JSON backup and secure your computer account.</p>
                        </div>
                    </div>
                </section>
            `);
        }

        const formGrid = $("#expense-form .form-grid");
        if (formGrid && !$("#llx-currency")) {
            formGrid.insertAdjacentHTML("beforeend", `
                <div class="form-group llx-currency-group"><label for="llx-currency">Transaction currency</label><select id="llx-currency">${CURRENCIES.map(code => `<option value="${code}">${code}</option>`).join("")}</select></div>
                <div class="form-group llx-rate-group" id="llx-rate-group"><label for="llx-rate">Exchange rate (1 unit to KES)</label><input type="number" id="llx-rate" min="0.000001" step="any" value="1" inputmode="decimal"><small id="llx-rate-hint">KES uses a rate of 1. All summaries are shown in KES.</small></div>
            `);
            const amountLabel = $("label[for='amount']");
            if (amountLabel) amountLabel.textContent = "Amount (selected currency)";
        }
        const form = $("#expense-form");
        if (form && !$("#llx-receipt-file")) {
            const submitRow = $(".form-submit-row", form);
            const receiptGroup = document.createElement("div");
            receiptGroup.className = "form-group llx-receipt-field";
            receiptGroup.innerHTML = `<label for="llx-receipt-file">Receipt attachment (optional)</label><input type="file" id="llx-receipt-file" accept="image/*,application/pdf"><small>Attach an image or PDF, up to 5 MB. Files are stored in this browser.</small>`;
            if (submitRow) form.insertBefore(receiptGroup, submitRow);
            else form.appendChild(receiptGroup);
        }

        const dateFilters = $(".transaction-date-filters");
        if (dateFilters && !$("#llx-advanced-search")) {
            dateFilters.insertAdjacentHTML("afterend", `
                <details class="llx-advanced-search" id="llx-advanced-search">
                    <summary>Advanced search</summary>
                    <div class="llx-advanced-fields">
                        <div class="form-group"><label for="llx-min-amount">Minimum amount (KES)</label><input type="number" id="llx-min-amount" min="0" step="0.01" placeholder="No minimum"></div>
                        <div class="form-group"><label for="llx-max-amount">Maximum amount (KES)</label><input type="number" id="llx-max-amount" min="0" step="0.01" placeholder="No maximum"></div>
                        <label class="llx-check-label"><input type="checkbox" id="llx-only-receipts"> Only transactions with receipts</label>
                        <button type="button" class="btn btn-outline" id="llx-clear-advanced">Clear advanced filters</button>
                    </div>
                </details>
            `);
        }

        const backupActions = $(".backup-actions");
        if (backupActions && !$("#llx-receipt-archive-card")) {
            backupActions.insertAdjacentHTML("beforeend", `
                <div class="backup-action-card" id="llx-receipt-archive-card"><div class="form-card-icon blue-icon">▧</div><h3>Receipt archive</h3><p>Download or restore receipt files separately from your JSON financial backup.</p><button type="button" id="llx-export-receipts" class="btn btn-outline">Download receipt archive</button><div class="form-group"><label for="llx-import-receipts">Restore receipt archive</label><input type="file" id="llx-import-receipts" accept=".json,application/json"></div><button type="button" id="llx-restore-receipts" class="btn btn-secondary" disabled>Restore receipts</button><p id="llx-receipt-archive-status" class="llx-status" role="status"></p></div>
            `);
        }
    }

    // IndexedDB keeps receipt files out of localStorage's small storage quota.
    let receiptDbPromise;
    function receiptDb() {
        if (!receiptDbPromise) {
            receiptDbPromise = new Promise((resolve, reject) => {
                const request = indexedDB.open("LedgerlyReceipts", 1);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    if (!db.objectStoreNames.contains("receipts")) db.createObjectStore("receipts", { keyPath: "transactionId" });
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error("Could not open receipt storage."));
            });
        }
        return receiptDbPromise;
    }
    async function receiptStore(mode, operation, value) {
        const db = await receiptDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("receipts", mode);
            const store = tx.objectStore("receipts");
            let request;
            if (operation === "put") request = store.put(value);
            else if (operation === "get") request = store.get(String(value));
            else if (operation === "delete") request = store.delete(String(value));
            else if (operation === "all") request = store.getAll();
            if (request) {
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error("Receipt storage operation failed."));
            } else {
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error("Receipt storage operation failed."));
            }
        });
    }

    function showToast(message, actionLabel, action) {
        let toast = $("#llx-toast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "llx-toast";
            toast.className = "llx-toast";
            toast.setAttribute("role", "status");
            document.body.appendChild(toast);
        }
        toast.replaceChildren();
        const text = document.createElement("span");
        text.textContent = message;
        toast.appendChild(text);
        if (actionLabel && action) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = actionLabel;
            button.addEventListener("click", action, { once: true });
            toast.appendChild(button);
        }
        toast.classList.add("visible");
        window.clearTimeout(showToast.timer);
        showToast.timer = window.setTimeout(() => toast.classList.remove("visible"), 12000);
    }

    function installUndoDelete() {
        const originalDelete = deleteTransaction;
        deleteTransaction = function (id) {
            const deleted = transactions.find(item => String(item.id) === String(id));
            if (!deleted) return;
            const stack = safeJson(STORAGE.undo, []);
            stack.push(JSON.parse(JSON.stringify(deleted)));
            LedgerlyDataStore.setJSON(
                STORAGE.undo,
                stack.slice(-10)
            );
            originalDelete(id);
            showToast("Transaction deleted.", "Undo", () => {
                const currentStack = safeJson(STORAGE.undo, []);
                const restore = currentStack.pop();
                if (!restore) return;
                if (!transactions.some(item => String(item.id) === String(restore.id))) {
                    transactions.push(restore);
                    saveTransactions();
                    refreshApp();
                }
                LedgerlyDataStore.setJSON(
                    STORAGE.undo,
                    currentStack
                );
                showToast("Transaction restored.");
            });
        };
        const pendingUndo = safeJson(STORAGE.undo, []);
        if (pendingUndo.length) {
            showToast("A recently deleted transaction can still be restored.", "Undo", () => {
                const currentStack = safeJson(STORAGE.undo, []);
                const restore = currentStack.pop();
                if (restore && !transactions.some(item => String(item.id) === String(restore.id))) {
                    transactions.push(restore);
                    saveTransactions();
                    refreshApp();
                }
                LedgerlyDataStore.setJSON(
                    STORAGE.undo,
                    currentStack
                );
                showToast(restore ? "Transaction restored." : "There is nothing to restore.");
            });
        }
    }

    function installCurrencyEntry() {
        const currencySelect = $("#llx-currency");
        const rateInput = $("#llx-rate");
        const rateHint = $("#llx-rate-hint");
        const rateGroup = $("#llx-rate-group");
        if (!currencySelect || !rateInput) return;
        const rates = safeJson(STORAGE.currencyRates, { KES: 1 });
        const defaultCurrency = safeJson(STORAGE.defaultCurrency, "KES");
        currencySelect.value = CURRENCIES.includes(defaultCurrency) ? defaultCurrency : "KES";

        function syncCurrencyFields() {
            const currency = currencySelect.value;
            if (currency === "KES") {
                rateInput.value = "1";
                rateInput.disabled = true;
                rateGroup.classList.add("is-kes");
                rateHint.textContent = "KES uses a rate of 1. All summaries and budgets are shown in KES.";
            } else {
                rateInput.disabled = false;
                rateGroup.classList.remove("is-kes");
                rateInput.value = rates[currency] && Number(rates[currency]) > 0 ? rates[currency] : "";
                rateHint.textContent = `Enter how many KES equal 1 ${currency}. The rate is saved with each transaction.`;
            }
            LedgerlyDataStore.setJSON(
                STORAGE.defaultCurrency,
                currency
            );
        }
        currencySelect.addEventListener("change", syncCurrencyFields);
        syncCurrencyFields();

        const form = $("#expense-form");
        const amountField = $("#amount");
        let pending = null;
        form.addEventListener("submit", function (event) {
            const rawAmount = Number(amountField.value);
            const currency = currencySelect.value;
            const rate = currency === "KES" ? 1 : Number(rateInput.value);
            const receiptInput = $("#llx-receipt-file");
            const receiptFile = receiptInput && receiptInput.files ? receiptInput.files[0] : null;
            if (currency !== "KES" && (!Number.isFinite(rate) || rate <= 0)) {
                event.preventDefault();
                event.stopImmediatePropagation();
                alert("Enter a valid exchange rate greater than zero.");
                return;
            }
            if (receiptFile && receiptFile.size > MAX_RECEIPT_BYTES) {
                event.preventDefault();
                event.stopImmediatePropagation();
                alert("Receipt files must be 5 MB or smaller.");
                return;
            }
            pending = {
                rawAmount,
                currency,
                rate,
                receiptFile,
                editId: editingTransactionId,
                transactionCount: transactions.length
            };
            if (Number.isFinite(rawAmount) && rawAmount > 0) amountField.value = (rawAmount * rate).toFixed(2);
        }, true);

        form.addEventListener("submit", async function () {
            if (!pending) return;
            const current = pending;
            pending = null;
            let transaction = null;
            if (current.editId !== null && editingTransactionId === null) {
                transaction = transactions.find(item => String(item.id) === String(current.editId));
            } else if (current.editId === null && transactions.length > current.transactionCount) {
                transaction = transactions[transactions.length - 1];
            }
            if (!transaction) {
                amountField.value = current.rawAmount || "";
                return;
            }
            transaction.originalAmount = current.rawAmount;
            transaction.currency = current.currency;
            transaction.exchangeRateToKes = current.rate;
            if (current.currency !== "KES") rates[current.currency] = current.rate;
            LedgerlyDataStore.setJSON(
                STORAGE.currencyRates,
                rates
            );

if (current.receiptFile) {
    // First preserve the original receipt in IndexedDB.
    try {
        await receiptStore("readwrite", "put", {
            transactionId: String(transaction.id),
            name: current.receiptFile.name,
            type: current.receiptFile.type || "application/octet-stream",
            blob: current.receiptFile,
            savedAt: new Date().toISOString()
        });

        transaction.receiptId = String(transaction.id);
        transaction.receiptName = current.receiptFile.name;
        transaction.receiptType =
            current.receiptFile.type || "application/octet-stream";

    } catch (error) {
        console.error("Local receipt storage failed:", error);
        showToast("Transaction saved, but its local receipt copy could not be stored.");
    }

    // Then attempt the cloud upload without risking the local copy.
    try {
        if (!window.LedgerlyReceiptStorage) {
            throw new Error("Receipt cloud service is unavailable.");
        }

        const context = LedgerlyDataStore.getWorkspaceContext();
        const workspace = LedgerlyWorkspace.getActiveWorkspace();

        if (
            !context ||
            !workspace ||
            !workspace.id ||
            String(context.workspaceId) !== String(workspace.id)
        ) {
            throw new Error("No matching active workspace was found.");
        }

        const cloudReceipt = await LedgerlyReceiptStorage.uploadReceipt(
            String(workspace.id),
            String(transaction.id),
            current.receiptFile
        );

        transaction.metadata = {
            ...(transaction.metadata || {}),
            receipt: cloudReceipt
        };

        showToast("Receipt uploaded to cloud successfully.");

    } catch (error) {
        console.error("Cloud receipt upload failed:", error);
        showToast(
            "Receipt remains in this browser, but cloud upload failed: " +
            (error.message || "Unknown error")
        );
    }
}

            saveTransactions();
            refreshApp();
            currencySelect.value = safeJson(STORAGE.defaultCurrency, "KES");
            syncCurrencyFields();
        });

        const originalEdit = editTransaction;
        editTransaction = function (id) {
            originalEdit(id);
            const transaction = transactions.find(item => String(item.id) === String(id));
            if (!transaction) return;
            currencySelect.value = CURRENCIES.includes(transaction.currency) ? transaction.currency : "KES";
            syncCurrencyFields();
            amountField.value = transaction.originalAmount !== undefined ? transaction.originalAmount : transaction.amount;
            if (transaction.currency && transaction.currency !== "KES" && transaction.exchangeRateToKes) {
                rateInput.value = transaction.exchangeRateToKes;
            }
        };

        const originalDisplay = displayTransactions;
        displayTransactions = function (...args) {
            originalDisplay(...args);
            const visible = getFilteredTransactions(...args);
            const cards = $$("#expense-list .transaction-card");
            cards.forEach((card, index) => {
                const transaction = visible[index];
                if (!transaction) return;
                const amountElement = $(".transaction-amount", card);
                if (amountElement && transaction.currency && transaction.currency !== "KES") {
                    const sign = transaction.type === "income" ? "+" : "−";
                    amountElement.textContent = `${sign} ${money(transaction.originalAmount, transaction.currency)} (≈ ${money(transaction.amount, "KES")})`;
                }
                
const actions = $(".transaction-actions", card);
const cloudReceipt = transaction.metadata &&
    transaction.metadata.receipt &&
    transaction.metadata.receipt.path;

const hasReceipt = Boolean(transaction.receiptId || cloudReceipt);

if (actions && hasReceipt && !$(".llx-view-receipt", actions)) {
    const view = document.createElement("button");
    view.type = "button";
    view.className = "transaction-edit-btn llx-view-receipt";
    view.textContent = "Receipt";

    view.addEventListener("click", async () => {
        const popup = window.open("about:blank", "_blank");

        try {
            // Prefer the cloud copy when a cloud path exists.
            if (cloudReceipt) {
                const url = await LedgerlyReceiptStorage.getReceiptUrl(
                    cloudReceipt
                );

                if (popup) {
                    popup.location.href = url;
                } else {
                    window.open(url, "_blank");
                }

                return;
            }

            // Otherwise, use the original IndexedDB receipt.
            const record = await receiptStore(
                "readonly",
                "get",
                transaction.id
            );

            if (!record || !record.blob) {
                throw new Error(
                    "Receipt file is unavailable in this browser."
                );
            }

            const url = URL.createObjectURL(record.blob);

            if (popup) {
                popup.location.href = url;
            } else {
                window.open(url, "_blank");
            }

            window.setTimeout(
                () => URL.revokeObjectURL(url),
                60000
            );

        } catch (error) {
            if (popup) popup.close();

            alert(
                error.message || "Could not open this receipt."
            );
        }
    });

    actions.insertBefore(view, actions.firstChild);
}

        });
        };
    }

    function installAdvancedSearch() {
        const minInput = $("#llx-min-amount");
        const maxInput = $("#llx-max-amount");
        const receiptOnly = $("#llx-only-receipts");
        if (!minInput || !maxInput || !receiptOnly) return;
        const originalGet = getFilteredTransactions;
        getFilteredTransactions = function (...args) {
            const base = originalGet(...args);
            const min = minInput.value.trim() === "" ? null : Number(minInput.value);
            const max = maxInput.value.trim() === "" ? null : Number(maxInput.value);
            return base.filter(transaction => {
                const amount = Number(transaction.amount || 0);
                if (min !== null && Number.isFinite(min) && amount < min) return false;
                if (max !== null && Number.isFinite(max) && amount > max) return false;
                if (
    receiptOnly.checked &&
    !transaction.receiptId &&
    !(transaction.metadata && transaction.metadata.receipt && transaction.metadata.receipt.path)
) return false;
                return true;
            });
        };
        [minInput, maxInput, receiptOnly].forEach(control => {
            control.addEventListener("input", refreshTransactionList);
            control.addEventListener("change", refreshTransactionList);
        });
        const clear = $("#llx-clear-advanced");
        if (clear) clear.addEventListener("click", () => {
            minInput.value = "";
            maxInput.value = "";
            receiptOnly.checked = false;
            refreshTransactionList();
        });
        if (typeof clearFiltersButton !== "undefined" && clearFiltersButton) {
            clearFiltersButton.addEventListener("click", () => {
                minInput.value = "";
                maxInput.value = "";
                receiptOnly.checked = false;
            });
        }
    }

    function installDashboardCustomizer() {
        const host = $("#llx-dashboard-options");
        if (!host) return;
        const options = [
            ["balance", "Available balance", ".balance-summary"],
            ["income", "Total income", ".income-summary"],
            ["expenses", "Total expenses", ".expense-summary"],
            ["count", "Transaction count", ".count-summary"],
            ["alerts", "Budget alerts", "#budget-alerts-dashboard"],
            ["tip", "Money habits tip", ".sidebar-note"]
        ];
        const saved = safeJson(STORAGE.dashboard, {});
        options.forEach(([key, label, selector]) => {
            const wrapper = document.createElement("label");
            wrapper.className = "llx-check-label";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.checked = saved[key] !== false;
            input.addEventListener("change", () => {
                const prefs = safeJson(STORAGE.dashboard, {});
                prefs[key] = input.checked;
                LedgerlyDataStore.setJSON(
                    STORAGE.dashboard,
                    prefs
                );
                applyDashboardPrefs();
                const status = $("#llx-dashboard-status");
                if (status) status.textContent = "Dashboard preferences saved.";
            });
            wrapper.append(input, document.createTextNode(label));
            host.appendChild(wrapper);
        });
        applyDashboardPrefs();
    }

    function applyDashboardPrefs() {
        const prefs = safeJson(STORAGE.dashboard, {});
        const selectors = {
            balance: ".balance-summary",
            income: ".income-summary",
            expenses: ".expense-summary",
            count: ".count-summary",
            alerts: "#budget-alerts-dashboard",
            tip: ".sidebar-note"
        };
        Object.entries(selectors).forEach(([key, selector]) => {
            const element = $(selector);
            if (element) element.style.display = prefs[key] === false ? "none" : "";
        });
    }

    function installCalendar() {
        const monthInput = $("#llx-calendar-month");
        const grid = $("#llx-calendar-grid");
        const status = $("#llx-calendar-status");
        if (!monthInput || !grid) return;
        const today = new Date();
        monthInput.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
        const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

        function render() {
            const [year, month] = monthInput.value.split("-").map(Number);
            if (!year || !month) return;
            grid.replaceChildren();
            weekDays.forEach(day => {
                const header = document.createElement("div");
                header.className = "llx-calendar-weekday";
                header.textContent = day;
                grid.appendChild(header);
            });
            const first = new Date(year, month - 1, 1);
            const daysInMonth = new Date(year, month, 0).getDate();
            for (let i = 0; i < first.getDay(); i += 1) {
                const blank = document.createElement("div");
                blank.className = "llx-calendar-blank";
                grid.appendChild(blank);
            }
            for (let day = 1; day <= daysInMonth; day += 1) {
                const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                const dayTransactions = transactions.filter(item => String(item.date || "") === dateKey);
                const income = dayTransactions.filter(item => item.type === "income").reduce((sum, item) => sum + Number(item.amount || 0), 0);
                const expenses = dayTransactions.filter(item => item.type !== "income").reduce((sum, item) => sum + Number(item.amount || 0), 0);
                const button = document.createElement("button");
                button.type = "button";
                button.className = "llx-calendar-day" + (dayTransactions.length ? " has-activity" : "");
                const dayNumber = document.createElement("strong");
                dayNumber.textContent = String(day);
                button.appendChild(dayNumber);
                if (dayTransactions.length) {
                    const count = document.createElement("small");
                    count.textContent = `${dayTransactions.length} record${dayTransactions.length === 1 ? "" : "s"}`;
                    const summary = document.createElement("span");
                    summary.className = "llx-calendar-day-summary";
                    summary.textContent = `+${Math.round(income).toLocaleString("en-KE")} / −${Math.round(expenses).toLocaleString("en-KE")}`;
                    button.append(count, summary);
                } else {
                    const empty = document.createElement("small");
                    empty.textContent = "No activity";
                    button.appendChild(empty);
                }
                button.addEventListener("click", () => {
                    if (typeof filterStartDate !== "undefined" && filterStartDate) filterStartDate.value = dateKey;
                    if (typeof filterEndDate !== "undefined" && filterEndDate) filterEndDate.value = dateKey;
                    if (typeof filterCategory !== "undefined" && filterCategory) filterCategory.value = "All";
                    if (typeof filterType !== "undefined" && filterType) filterType.value = "All";
                    if (typeof searchInput !== "undefined" && searchInput) searchInput.value = "";
                    if ($("#llx-min-amount")) $("#llx-min-amount").value = "";
                    if ($("#llx-max-amount")) $("#llx-max-amount").value = "";
                    if ($("#llx-only-receipts")) $("#llx-only-receipts").checked = false;
                    refreshTransactionList();
                    if (status) status.textContent = `${dayTransactions.length} transaction(s) on ${dateKey}. The transaction list has been filtered to this date.`;
                    $("#transactions").scrollIntoView({ behavior: "smooth", block: "start" });
                });
                grid.appendChild(button);
            }
            if (status) status.textContent = `${transactions.filter(item => String(item.date || "").startsWith(monthInput.value)).length} transaction(s) recorded in ${first.toLocaleDateString("en-KE", { month: "long", year: "numeric" })}.`;
        }
        monthInput.addEventListener("change", render);
        $("#llx-calendar-prev").addEventListener("click", () => shiftMonth(-1));
        $("#llx-calendar-next").addEventListener("click", () => shiftMonth(1));
        function shiftMonth(delta) {
            const [year, month] = monthInput.value.split("-").map(Number);
            const date = new Date(year, month - 1 + delta, 1);
            monthInput.value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
            render();
        }
        render();
        const originalRefresh = refreshApp;
        refreshApp = function (...args) {
            const result = originalRefresh.apply(this, args);
            render();
            return result;
        };
    }

    function installReconciliation() {
        const fileInput = $("#llx-statement-file");
        const runButton = $("#llx-reconcile-run");
        const exportButton = $("#llx-reconcile-export");
        const status = $("#llx-reconcile-status");
        const summary = $("#llx-reconcile-summary");
        const tbody = $("#llx-reconcile-results");
        const ledgerOnlyWrap = $("#llx-ledger-only-wrap");
        const ledgerOnlyBody = $("#llx-ledger-only-results");
        if (!fileInput || !runButton || !tbody) return;
        let rows = [];
        let ledgerOnlyTransactions = [];
        fileInput.addEventListener("change", () => {
            runButton.disabled = !(fileInput.files && fileInput.files[0]);
            if (status) status.textContent = "";
        });
        runButton.addEventListener("click", async () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            try {
                const parsed = parseCsvRows(await file.text());
                if (parsed.length < 2) throw new Error("The statement needs a header row and at least one data row.");
                const headers = parsed[0];
                const col = {
                    date: findCsvColumn(headers, ["date", "transactiondate", "valuedate", "bookingdate"]),
                    description: findCsvColumn(headers, ["description", "details", "narration", "reference", "transactiondetails"]),
                    amount: findCsvColumn(headers, ["amount", "value", "transactionamount"]),
                    type: findCsvColumn(headers, ["type", "transactiontype", "debitcredit"]),
                    debit: findCsvColumn(headers, ["debit", "withdrawal", "moneyout", "paidout"]),
                    credit: findCsvColumn(headers, ["credit", "deposit", "moneyin", "paidin"])
                };
                if (col.date < 0 || (col.amount < 0 && col.debit < 0 && col.credit < 0)) {
                    throw new Error("Could not find the required Date and Amount (or Debit/Credit) columns.");
                }
                rows = parsed.slice(1).map((cells, index) => {
                    const at = key => col[key] >= 0 ? String(cells[col[key]] || "").trim() : "";
                    const date = normalizeImportedDate(at("date"));
                    const description = at("description");
                    let amount = NaN;
                    let type = normalizeImportedType(at("type"));
                    if (col.debit >= 0 || col.credit >= 0) {
                        const debit = col.debit >= 0 ? Math.abs(parseImportedAmount(at("debit")) || 0) : 0;
                        const credit = col.credit >= 0 ? Math.abs(parseImportedAmount(at("credit")) || 0) : 0;
                        if (debit > 0 && credit > 0) throw new Error(`Row ${index + 2} has both debit and credit amounts.`);
                        if (debit > 0) { amount = debit; type = "expense"; }
                        else if (credit > 0) { amount = credit; type = "income"; }
                    } else {
                        amount = parseImportedAmount(at("amount"));
                        if (!type && Number.isFinite(amount)) type = amount < 0 ? "expense" : "income";
                        amount = Math.abs(amount);
                    }
                    const errors = [];
                    if (!date) errors.push("Invalid date");
                    if (!Number.isFinite(amount) || amount <= 0) errors.push("Invalid amount");
                    if (!type) errors.push("Missing/invalid type");
                    return { rowNumber: index + 2, date, description, type, amount, errors, match: null };
                }).filter(row => row.date || row.description || row.amount);
                if (!rows.length) throw new Error("No usable statement rows were found.");
                const used = new Set();
                rows.forEach(row => {
                    if (row.errors.length) return;
                    const candidates = transactions.filter(tx => tx.date === row.date && tx.type === row.type && Math.abs(Number(tx.amount || 0) - row.amount) < 0.011 && !used.has(String(tx.id)));
                    let match = candidates.find(tx => row.description && String(tx.description || "").toLowerCase() === row.description.toLowerCase()) || candidates[0];
                    if (match) {
                        row.match = match;
                        used.add(String(match.id));
                    }
                });
                const validDates = rows.filter(row => row.date && !row.errors.includes("Invalid date")).map(row => row.date).sort();
                const firstDate = validDates[0] || "";
                const lastDate = validDates[validDates.length - 1] || "";
                ledgerOnlyTransactions = transactions.filter(tx => firstDate && lastDate && tx.date >= firstDate && tx.date <= lastDate && !used.has(String(tx.id)));
                renderResults();
                const matched = rows.filter(row => row.match).length;
                const invalid = rows.filter(row => row.errors.length).length;
                const unmatched = rows.length - matched - invalid;
                summary.hidden = false;
                summary.innerHTML = `<div><strong>${rows.length}</strong><span>Statement rows</span></div><div><strong>${matched}</strong><span>Matched</span></div><div><strong>${unmatched}</strong><span>Missing in Ledgerly</span></div><div><strong>${ledgerOnlyTransactions.length}</strong><span>Missing on statement</span></div><div><strong>${invalid}</strong><span>Needs correction</span></div>`;
                status.textContent = "Reconciliation complete. No Ledgerly transactions were added, edited or deleted.";
                status.className = "llx-status success";
                exportButton.disabled = false;
            } catch (error) {
                rows = [];
                ledgerOnlyTransactions = [];
                tbody.replaceChildren();
                if (ledgerOnlyWrap) ledgerOnlyWrap.hidden = true;
                status.textContent = error.message || "Could not read this statement.";
                status.className = "llx-status error";
                summary.hidden = true;
                exportButton.disabled = true;
            }
        });
        function renderResults() {
            tbody.replaceChildren();
            rows.forEach(row => {
                const tr = document.createElement("tr");
                const values = [row.date || `Row ${row.rowNumber}`, row.description || "—", row.type || "—", Number.isFinite(row.amount) ? money(row.amount) : "—", row.errors.length ? "Needs correction" : row.match ? "Matched" : "Not found", row.match ? `${row.match.description} · ${row.match.date}` : "—"];
                values.forEach((value, index) => {
                    const td = document.createElement("td");
                    td.textContent = value;
                    if (index === 4) td.className = row.errors.length ? "llx-result-error" : row.match ? "llx-result-match" : "llx-result-missing";
                    tr.appendChild(td);
                });
                tbody.appendChild(tr);
            });
            if (ledgerOnlyBody) {
                ledgerOnlyBody.replaceChildren();
                ledgerOnlyTransactions.forEach(tx => {
                    const tr = document.createElement("tr");
                    [tx.date, tx.description, tx.type === "income" ? "Income" : "Expense", money(tx.amount), tx.category].forEach(value => {
                        const td = document.createElement("td");
                        td.textContent = value || "—";
                        tr.appendChild(td);
                    });
                    ledgerOnlyBody.appendChild(tr);
                });
            }
            if (ledgerOnlyWrap) ledgerOnlyWrap.hidden = ledgerOnlyTransactions.length === 0;
        }
        exportButton.addEventListener("click", () => {
            if (!rows.length) return;
            const csv = [["Statement date", "Description", "Type", "Amount (KES)", "Result", "Ledger match"], ...rows.map(row => [row.date, row.description, row.type, row.amount, row.errors.length ? "Needs correction" : row.match ? "Matched" : "Not found", row.match ? row.match.description : ""]), ...ledgerOnlyTransactions.map(tx => [tx.date, tx.description, tx.type, tx.amount, "Only in Ledgerly", ""])];
            const content = "\uFEFF" + csv.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
            downloadBlob(new Blob([content], { type: "text/csv;charset=utf-8" }), "ledgerly-reconciliation.csv");
        });
    }

    function bytesToBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    }
    function base64ToBlob(base64, type) {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        return new Blob([bytes], { type: type || "application/octet-stream" });
    }

    function installReceiptArchive() {
        const exportButton = $("#llx-export-receipts");
        const importInput = $("#llx-import-receipts");
        const restoreButton = $("#llx-restore-receipts");
        const status = $("#llx-receipt-archive-status");
        if (!exportButton || !importInput || !restoreButton) return;
        exportButton.addEventListener("click", async () => {
            try {
                const records = await receiptStore("readonly", "all");
                const receipts = await Promise.all(records.map(async record => ({
                    transactionId: record.transactionId,
                    name: record.name,
                    type: record.type,
                    data: await bytesToBase64(record.blob)
                })));
                downloadBlob(new Blob([JSON.stringify({ app: "Ledgerly Receipt Archive", version: 1, receipts }, null, 2)], { type: "application/json" }), "ledgerly-receipts-backup.json");
                status.textContent = `${receipts.length} receipt(s) exported.`;
                status.className = "llx-status success";
            } catch (error) {
                status.textContent = error.message || "Could not export receipt files.";
                status.className = "llx-status error";
            }
        });
        importInput.addEventListener("change", () => { restoreButton.disabled = !(importInput.files && importInput.files[0]); });
        restoreButton.addEventListener("click", async () => {
            const file = importInput.files && importInput.files[0];
            if (!file) return;
            try {
                const archive = JSON.parse(await file.text());
                if (!archive || archive.app !== "Ledgerly Receipt Archive" || archive.version !== 1 || !Array.isArray(archive.receipts)) throw new Error("This is not a valid Ledgerly receipt archive.");
                let restored = 0;
                for (const item of archive.receipts) {
                    if (!item || !item.transactionId || !item.data) continue;
                    const transaction = transactions.find(tx => String(tx.id) === String(item.transactionId));
                    if (!transaction) continue;
                    const blob = base64ToBlob(item.data, item.type);
                    if (blob.size > MAX_RECEIPT_BYTES) continue;
                    await receiptStore("readwrite", "put", { transactionId: String(transaction.id), name: item.name || "receipt", type: item.type || blob.type, blob, savedAt: new Date().toISOString() });
                    transaction.receiptId = String(transaction.id);
                    transaction.receiptName = item.name || "receipt";
                    transaction.receiptType = item.type || blob.type;
                    restored += 1;
                }
                saveTransactions();
                refreshApp();
                status.textContent = `${restored} receipt(s) restored. Receipts for transactions not found in this Ledgerly file were skipped.`;
                status.className = "llx-status success";
                importInput.value = "";
                restoreButton.disabled = true;
            } catch (error) {
                status.textContent = error.message || "Could not restore this receipt archive.";
                status.className = "llx-status error";
            }
        });
    }

    function installAppLock() {
        const settings = $("#ledgerly-settings");
        if (!settings) return;
        const overlay = document.createElement("div");
        overlay.id = "llx-lock-overlay";
        overlay.className = "llx-lock-overlay";
        overlay.hidden = true;
        overlay.innerHTML = `<div class="llx-lock-card"><div class="brand-mark">L</div><p class="section-kicker">LEDGERLY PRIVATE WORKSPACE</p><h2>Ledgerly is locked</h2><p>Enter your PIN to continue.</p><form id="llx-unlock-form"><input id="llx-unlock-pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12" placeholder="Enter your PIN" required><button type="submit" class="btn btn-primary">Unlock Ledgerly</button></form><p id="llx-unlock-status" class="llx-status" role="status"></p></div>`;
        document.body.appendChild(overlay);
        const lockForm = $("#llx-lock-form");
        const pinInput = $("#llx-new-pin");
        const confirmInput = $("#llx-confirm-pin");
        const lockStatus = $("#llx-lock-status");
        const unlockForm = $("#llx-unlock-form");
        const unlockInput = $("#llx-unlock-pin");
        const unlockStatus = $("#llx-unlock-status");
        const lockNow = $("#llx-lock-now");
        const removePin = $("#llx-remove-pin");
        let failures = 0;
        let blockedUntil = 0;

        function bytesToHex(buffer) { return Array.from(new Uint8Array(buffer)).map(byte => byte.toString(16).padStart(2, "0")).join(""); }
        function hexToBytes(hex) { return new Uint8Array((hex.match(/.{1,2}/g) || []).map(pair => parseInt(pair, 16))); }
        async function hashPin(pin, saltHex, iterations) {
            if (!window.crypto || !crypto.subtle) throw new Error("Secure PIN hashing is unavailable in this browser context. Open Ledgerly through localhost or HTTPS.");
            const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
            const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
            const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iterations || 120000, hash: "SHA-256" }, key, 256);
            return { salt: bytesToHex(salt), hash: bytesToHex(bits), iterations: iterations || 120000 };
        }
        function setLocked(locked) {
            overlay.hidden = !locked;
            document.body.classList.toggle("llx-is-locked", locked);
            if (locked) window.setTimeout(() => unlockInput.focus(), 50);
        }
        lockForm.addEventListener("submit", async event => {
            event.preventDefault();
            const pin = pinInput.value;
            if (!/^\d{4,12}$/.test(pin)) { lockStatus.textContent = "Use a PIN containing 4 to 12 digits."; lockStatus.className = "llx-status error"; return; }
            if (pin !== confirmInput.value) { lockStatus.textContent = "The PIN entries do not match."; lockStatus.className = "llx-status error"; return; }
            try {
                const config = await hashPin(pin);
                LedgerlyDataStore.setJSON(
                    STORAGE.lock,
                    config
                );
                pinInput.value = "";
                confirmInput.value = "";
                lockStatus.textContent = "PIN saved. You can lock Ledgerly whenever you leave your workspace.";
                lockStatus.className = "llx-status success";
            } catch (error) {
                lockStatus.textContent = error.message;
                lockStatus.className = "llx-status error";
            }
        });
        lockNow.addEventListener("click", () => {
            if (!LedgerlyDataStore.getItem(STORAGE.lock)) { lockStatus.textContent = "Set a PIN before locking Ledgerly."; lockStatus.className = "llx-status error"; return; }
            setLocked(true);
        });
        removePin.addEventListener("click", () => {
            if (!LedgerlyDataStore.getItem(STORAGE.lock)) { lockStatus.textContent = "No PIN is currently configured."; return; }
            if (!window.confirm("Remove the Ledgerly screen lock?")) return;
            LedgerlyDataStore.removeItem(STORAGE.lock);
            lockStatus.textContent = "Screen lock removed.";
            lockStatus.className = "llx-status success";
        });
        unlockForm.addEventListener("submit", async event => {
            event.preventDefault();
            if (Date.now() < blockedUntil) {
                unlockStatus.textContent = `Too many attempts. Try again in ${Math.ceil((blockedUntil - Date.now()) / 1000)} seconds.`;
                return;
            }
            const config = safeJson(STORAGE.lock, null);
            if (!config) { setLocked(false); return; }
            try {
                const attempt = await hashPin(unlockInput.value, config.salt, config.iterations);
                if (attempt.hash === config.hash) {
                    failures = 0;
                    unlockInput.value = "";
                    unlockStatus.textContent = "";
                    setLocked(false);
                } else {
                    failures += 1;
                    if (failures >= 5) { blockedUntil = Date.now() + 30000; failures = 0; }
                    unlockInput.value = "";
                    unlockStatus.textContent = blockedUntil > Date.now() ? "Too many incorrect attempts. Wait 30 seconds." : "Incorrect PIN. Try again.";
                    unlockStatus.className = "llx-status error";
                }
            } catch (error) {
                unlockStatus.textContent = error.message;
                unlockStatus.className = "llx-status error";
            }
        });
        if (safeJson(STORAGE.lock, null)) setLocked(true);
    }

    function installBackupEnhancements() {
        const originalCreate = createExpenseTrackerBackup;
        createExpenseTrackerBackup = function () {
            const backup = originalCreate();
            backup.data.ledgerlyEnhancements = {
                dashboardPrefs: safeJson(STORAGE.dashboard, {}),
                currencyRates: safeJson(STORAGE.currencyRates, { KES: 1 }),
                defaultCurrency: safeJson(STORAGE.defaultCurrency, "KES")
            };
            return backup;
        };
        const originalPrepare = prepareExpenseTrackerBackup;
        prepareExpenseTrackerBackup = function (backup) {
            const prepared = originalPrepare(backup);
            prepared.ledgerlyEnhancements = backup && backup.data && backup.data.ledgerlyEnhancements ? backup.data.ledgerlyEnhancements : null;
            return prepared;
        };
        const originalSave = saveRestoredBackupToStorage;
        saveRestoredBackupToStorage = function (data) {
            originalSave(data);
            if (data.ledgerlyEnhancements) {
                
LedgerlyDataStore.setJSON(
    STORAGE.dashboard,
    data.ledgerlyEnhancements.dashboardPrefs || {}
);

LedgerlyDataStore.setJSON(
    STORAGE.currencyRates,
    data.ledgerlyEnhancements.currencyRates || { KES: 1 }
);

LedgerlyDataStore.setJSON(
    STORAGE.defaultCurrency,
    data.ledgerlyEnhancements.defaultCurrency || "KES"
);

                applyDashboardPrefs();
            }
        };
    }

    function init() {
        injectNavigationAndSections();
        installUndoDelete();
        installCurrencyEntry();
        installAdvancedSearch();
        installDashboardCustomizer();
        installCalendar();
        installReconciliation();
        installReceiptArchive();
        installAppLock();
        installBackupEnhancements();
        const currencyPill = $(".currency-pill");
        if (currencyPill) currencyPill.innerHTML = `<span class="status-dot"></span> Base currency: KES`;
        const backupCopy = $(".backup-warning");
        if (backupCopy) backupCopy.insertAdjacentHTML("afterend", `<p class="llx-muted">Receipt files are stored separately in this browser. Use the Receipt archive card to download or restore them alongside your JSON financial backup.</p>`);
        applyDashboardPrefs();
        // Re-render once after all wrappers are installed so existing records
        // immediately receive currency labels, receipt actions and the new filters.
        refreshApp();
    }

    init();
})();
