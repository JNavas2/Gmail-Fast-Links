/*
 * Gmail Fast Links - Options Panel Script
 * Handles JSON export, replace-all import, query-matched merge, and store review routing
 * © John Navas 2027, All Rights Reserved
 */

(() => {
    "use strict";

    const KEY_PREFIX = "gfl_link_";
    const LEGACY_ARRAY_KEY = "gfl_links_v1";

    const CHROME_STORE_URL = "https://chromewebstore.google.com/detail/gmail-fast-links/pdhahmhgihpneoaoldhkehaeanedingo/reviews";
    const EDGE_STORE_URL = "https://microsoftedge.microsoft.com/addons/microsoft-edge-extensions";

    const btnExport = document.getElementById("btn-export");
    const btnImport = document.getElementById("btn-import");
    const btnMerge = document.getElementById("btn-merge");
    const fileInput = document.getElementById("file-import");
    const statusEl = document.getElementById("status-msg");
    const reviewLink = document.getElementById("link-review");

    const defaultStatusHTML = statusEl ? statusEl.innerHTML : "";
    let statusTimer = null;
    let pendingMode = "import"; // "import" | "merge"
    let activeConfirmCleanup = null;

    if (reviewLink) {
        const isEdge = /\bEdg\//.test(navigator.userAgent);
        reviewLink.href = isEdge ? EDGE_STORE_URL : CHROME_STORE_URL;
    }

    function cancelActiveConfirm() {
        if (activeConfirmCleanup) {
            const cleanup = activeConfirmCleanup;
            activeConfirmCleanup = null;
            cleanup();
        }
    }

    function restoreDefaultStatus() {
        cancelActiveConfirm();
        if (!statusEl) return;
        if (statusTimer) {
            clearTimeout(statusTimer);
            statusTimer = null;
        }
        statusEl.innerHTML = defaultStatusHTML;
        statusEl.style.color = "";
        statusEl.style.fontWeight = "";
    }

    function showStatus(message, isError = false) {
        cancelActiveConfirm();
        if (!statusEl) return;
        if (statusTimer) clearTimeout(statusTimer);

        statusEl.textContent = message;
        statusEl.style.color = isError ? "#d93025" : "#188038";
        statusEl.style.fontWeight = "500";

        statusTimer = setTimeout(() => {
            restoreDefaultStatus();
        }, 5000);
    }

    // Inline confirmation inside #status-msg (window.confirm is suppressed in embedded options_ui frames)
    function askInlineConfirm({ promptText, confirmLabel, variantClass }) {
        return new Promise((resolve) => {
            if (!statusEl) {
                resolve(true);
                return;
            }
            cancelActiveConfirm();
            if (statusTimer) {
                clearTimeout(statusTimer);
                statusTimer = null;
            }

            statusEl.textContent = "";
            statusEl.style.color = "";
            statusEl.style.fontWeight = "";

            const bar = document.createElement("div");
            bar.className = "opt-confirm-bar";

            const textSpan = document.createElement("span");
            textSpan.className = "opt-confirm-text";
            textSpan.textContent = promptText;

            const btnGroup = document.createElement("span");
            btnGroup.className = "opt-confirm-btns";

            const yesBtn = document.createElement("button");
            yesBtn.type = "button";
            yesBtn.className = `opt-confirm-btn ${variantClass}`;
            yesBtn.textContent = confirmLabel;

            const noBtn = document.createElement("button");
            noBtn.type = "button";
            noBtn.className = "opt-confirm-btn";
            noBtn.textContent = "Cancel";

            let settled = false;

            const onKey = (e) => {
                if (e.key === "Escape") {
                    e.preventDefault();
                    finish(false);
                }
            };

            const cleanupListeners = () => {
                document.removeEventListener("keydown", onKey);
            };

            const finish = (choice) => {
                if (settled) return;
                settled = true;
                cleanupListeners();
                activeConfirmCleanup = null;
                if (!choice) {
                    restoreDefaultStatus();
                }
                resolve(choice);
            };

            activeConfirmCleanup = () => {
                if (settled) return;
                settled = true;
                cleanupListeners();
                resolve(false);
            };

            yesBtn.addEventListener("click", () => finish(true));
            noBtn.addEventListener("click", () => finish(false));
            document.addEventListener("keydown", onKey);

            btnGroup.append(yesBtn, noBtn);
            bar.append(textSpan, btnGroup);
            statusEl.appendChild(bar);
            yesBtn.focus();
        });
    }

    function makeId(index) {
        return `${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`;
    }

    function getLocalDateTag() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
    }

    function getStoredLinks() {
        return new Promise((resolve, reject) => {
            chrome.storage.sync.get(null, (items) => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                }

                const existingKeys = [];
                const loaded = [];
                let hasLegacyKey = false;

                for (const [key, val] of Object.entries(items || {})) {
                    if (key.startsWith(KEY_PREFIX) && val && typeof val === "object") {
                        existingKeys.push(key);
                        loaded.push({
                            key,
                            id: String(val.id || key.slice(KEY_PREFIX.length)),
                            name: String(val.name || val.query || "").trim(),
                            query: String(val.query || "").trim(),
                            enabled: val.enabled !== false,
                            order: typeof val.order === "number" ? val.order : 0
                        });
                    }
                }

                if (Object.prototype.hasOwnProperty.call(items || {}, LEGACY_ARRAY_KEY)) {
                    hasLegacyKey = true;
                    existingKeys.push(LEGACY_ARRAY_KEY);

                    if (loaded.length === 0 && Array.isArray(items[LEGACY_ARRAY_KEY])) {
                        items[LEGACY_ARRAY_KEY].forEach((entry, idx) => {
                            if (!entry || typeof entry !== "object") return;
                            const query = String(entry.query || entry.url || "").trim();
                            if (!query) return;
                            const id = String(entry.id || makeId(idx));
                            loaded.push({
                                key: `${KEY_PREFIX}${id}`,
                                id,
                                name: String(entry.name || entry.title || query).trim() || query,
                                query,
                                enabled: entry.enabled !== false,
                                order: idx
                            });
                        });
                    }
                }

                loaded.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
                resolve({ loaded, existingKeys, hasLegacyKey });
            });
        });
    }

    function triggerJsonDownload(linksArray, filename) {
        const payload = {
            version: 1,
            links: linksArray.map(({ name, query }) => ({ name, query }))
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Parse JSON and deduplicate by exact trimmed query (last value wins, keeping first-seen slot)
    function parseImportJson(rawText) {
        let data;
        try {
            data = JSON.parse(rawText);
        } catch {
            throw new Error("Invalid JSON file.");
        }

        const rawList = Array.isArray(data) ? data : (data && Array.isArray(data.links) ? data.links : null);
        if (!rawList) {
            throw new Error("JSON must contain a 'links' array.");
        }

        const deduped = new Map();
        for (const entry of rawList) {
            if (!entry || typeof entry !== "object") continue;
            const query = typeof entry.query === "string" ? entry.query.trim() : "";
            if (!query) continue;
            const name = (typeof entry.name === "string" && entry.name.trim()) ? entry.name.trim() : query;
            deduped.set(query, { name, query });
        }

        return Array.from(deduped.values());
    }

    function removeKeys(keys) {
        return new Promise((resolve, reject) => {
            if (!keys || keys.length === 0) {
                resolve();
                return;
            }
            chrome.storage.sync.remove(keys, () => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else {
                    resolve();
                }
            });
        });
    }

    function setItems(updates) {
        return new Promise((resolve, reject) => {
            if (!updates || Object.keys(updates).length === 0) {
                resolve();
                return;
            }
            chrome.storage.sync.set(updates, () => {
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else {
                    resolve();
                }
            });
        });
    }

    async function handleExport() {
        try {
            const { loaded } = await getStoredLinks();
            if (loaded.length === 0) {
                showStatus("No saved Fast Links to export.", true);
                return;
            }
            triggerJsonDownload(loaded, `gmail-fast-links-${getLocalDateTag()}.json`);
            showStatus(`Exported ${loaded.length} link${loaded.length === 1 ? "" : "s"}.`);
        } catch (err) {
            showStatus(`Export failed: ${err.message}`, true);
        }
    }

    async function handleImportReplace(incoming) {
        const { loaded } = await getStoredLinks();

        if (loaded.length > 0) {
            const proceed = await askInlineConfirm({
                promptText: `Replace all ${loaded.length} existing Fast Link${loaded.length === 1 ? "" : "s"} with ${incoming.length} imported link${incoming.length === 1 ? "" : "s"}?`,
                confirmLabel: "Replace",
                variantClass: "opt-confirm-yes-import"
            });
            if (!proceed) return;
        }

        // Re-read current keys right before writing in case storage changed while waiting for confirmation
        const { existingKeys } = await getStoredLinks();

        const updates = {};
        incoming.forEach((item, idx) => {
            const id = makeId(idx);
            updates[`${KEY_PREFIX}${id}`] = {
                id,
                name: item.name,
                query: item.query,
                enabled: true,
                order: idx
            };
        });

        await removeKeys(existingKeys);
        await setItems(updates);

        showStatus(`Imported ${incoming.length} link${incoming.length === 1 ? "" : "s"}.`);
    }

    async function handleMerge(incoming) {
        const { loaded } = await getStoredLinks();

        const byQuery = new Map();
        for (const item of loaded) {
            if (!byQuery.has(item.query)) {
                byQuery.set(item.query, []);
            }
            byQuery.get(item.query).push(item);
        }

        let matchedExistingCount = 0;
        let newCount = 0;
        for (const item of incoming) {
            const matches = byQuery.get(item.query);
            if (matches && matches.length > 0) {
                matchedExistingCount += matches.length;
            } else {
                newCount++;
            }
        }

        // Only show the inline preview/confirmation when there are already saved links
        if (loaded.length > 0) {
            const summary = matchedExistingCount > 0
                ? `Merge ${incoming.length} link${incoming.length === 1 ? "" : "s"} into ${loaded.length} existing (${matchedExistingCount} match${matchedExistingCount === 1 ? "" : "es"}, ${newCount} new)?`
                : `Merge ${incoming.length} new link${incoming.length === 1 ? "" : "s"} into ${loaded.length} existing?`;
            const proceed = await askInlineConfirm({
                promptText: summary,
                confirmLabel: "Merge",
                variantClass: "opt-confirm-yes-merge"
            });
            if (!proceed) return;
        }

        // Re-read storage right before writing in case links changed while waiting for confirmation
        const latest = await getStoredLinks();
        const updates = {};

        if (latest.hasLegacyKey) {
            latest.loaded.forEach((item) => {
                updates[item.key] = {
                    id: item.id,
                    name: item.name,
                    query: item.query,
                    enabled: item.enabled,
                    order: item.order
                };
            });
        }

        const latestByQuery = new Map();
        for (const item of latest.loaded) {
            if (!latestByQuery.has(item.query)) {
                latestByQuery.set(item.query, []);
            }
            latestByQuery.get(item.query).push(item);
        }

        let nextOrder = latest.loaded.length > 0 ? Math.max(...latest.loaded.map((x) => x.order)) + 1 : 0;
        let added = 0;
        let updated = 0;

        incoming.forEach((item, idx) => {
            const matches = latestByQuery.get(item.query);
            if (matches && matches.length > 0) {
                for (const match of matches) {
                    updates[match.key] = {
                        id: match.id,
                        name: item.name,
                        query: item.query,
                        enabled: match.enabled,
                        order: match.order
                    };
                }
                updated++;
            } else {
                const id = makeId(idx);
                const record = {
                    id,
                    name: item.name,
                    query: item.query,
                    enabled: true,
                    order: nextOrder++
                };
                updates[`${KEY_PREFIX}${id}`] = record;
                latestByQuery.set(item.query, [record]);
                added++;
            }
        });

        await setItems(updates);
        if (latest.hasLegacyKey) {
            await removeKeys([LEGACY_ARRAY_KEY]);
        }

        showStatus(`Merged: ${added} added, ${updated} updated.`);
    }

    btnExport.addEventListener("click", handleExport);

    btnImport.addEventListener("click", () => {
        restoreDefaultStatus();
        pendingMode = "import";
        fileInput.value = "";
        fileInput.click();
    });

    btnMerge.addEventListener("click", () => {
        restoreDefaultStatus();
        pendingMode = "merge";
        fileInput.value = "";
        fileInput.click();
    });

    fileInput.addEventListener("change", async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;

        try {
            const text = await file.text();
            const incoming = parseImportJson(text);
            if (incoming.length === 0) {
                showStatus("No valid links found in JSON file.", true);
                return;
            }

            if (pendingMode === "merge") {
                await handleMerge(incoming);
            } else {
                await handleImportReplace(incoming);
            }
        } catch (err) {
            showStatus(err.message || "Unable to read JSON file.", true);
        }
    });
})();