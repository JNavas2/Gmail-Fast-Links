/*
 * Gmail Fast Links - Content Script
 * Injects compact sidebar search links with add/edit dialog and cloud sync
 * © John Navas 2027, All Rights Reserved
 */

(() => {
    "use strict";

    const KEY_PREFIX = "gfl_link_";
    const LEGACY_ARRAY_KEY = "gfl_links_v1";
    const CONTAINER_ID = "gfl-container";
    const BACKDROP_ID = "gfl-dialog-backdrop";

    let links = [];

    function extractCurrentSearchQuery() {
        const searchInput = document.querySelector('input[name="q"]');
        if (searchInput && searchInput.value.trim()) {
            return searchInput.value.trim();
        }

        const hash = window.location.hash || "";
        const searchPrefixes = ["#search/", "#apps/", "#advanced-search/"];
        for (const prefix of searchPrefixes) {
            if (hash.startsWith(prefix)) {
                const raw = hash.slice(prefix.length).split("?")[0];
                try {
                    return decodeURIComponent(raw.replace(/\+/g, " ")).trim();
                } catch {
                    return raw.trim();
                }
            }
        }

        if (hash.startsWith("#label/")) {
            const raw = hash.slice("#label/".length).split("/")[0];
            try {
                const label = decodeURIComponent(raw.replace(/\+/g, " ")).trim();
                return label.includes(" ") ? `label:"${label}"` : `label:${label}`;
            } catch {
                return `label:${raw}`;
            }
        }

        if (hash && hash !== "#inbox") {
            const view = hash.replace(/^#/, "").split("/")[0];
            if (view) {
                return `in:${view}`;
            }
        }

        return "in:inbox";
    }

    function buildSearchHash(query) {
        const trimmed = (query || "").trim();
        if (!trimmed) {
            return "#inbox";
        }
        if (trimmed.startsWith("#")) {
            return trimmed;
        }
        return `#search/${encodeURIComponent(trimmed).replace(/%20/g, "+")}`;
    }

    function navigateToQuery(query) {
        window.location.hash = buildSearchHash(query);
    }

    function loadLinks(callback) {
        chrome.storage.sync.get(null, (items) => {
            if (chrome.runtime.lastError) {
                console.error("Gmail Fast Links load error:", chrome.runtime.lastError.message);
                if (callback) callback();
                return;
            }

            const loaded = [];
            for (const [key, val] of Object.entries(items || {})) {
                if (key.startsWith(KEY_PREFIX) && val && typeof val === "object") {
                    loaded.push({
                        id: String(val.id || key.slice(KEY_PREFIX.length)),
                        name: String(val.name || val.query || ""),
                        query: String(val.query || ""),
                        enabled: val.enabled !== false,
                        order: typeof val.order === "number" ? val.order : 0
                    });
                }
            }

            // Migrate legacy single-array format if present
            if (loaded.length === 0 && Array.isArray(items?.[LEGACY_ARRAY_KEY])) {
                const updates = {};
                items[LEGACY_ARRAY_KEY].forEach((entry, idx) => {
                    const id = String(entry.id || `${Date.now()}_${idx}`);
                    const record = {
                        id,
                        name: String(entry.name || entry.title || ""),
                        query: String(entry.query || entry.url || ""),
                        enabled: entry.enabled !== false,
                        order: idx
                    };
                    loaded.push(record);
                    updates[`${KEY_PREFIX}${id}`] = record;
                });
                chrome.storage.sync.set(updates, () => {
                    chrome.storage.sync.remove(LEGACY_ARRAY_KEY);
                });
            }

            loaded.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
            links = loaded;
            if (callback) callback();
        });
    }

    function saveLinkItem(item, callback) {
        const key = `${KEY_PREFIX}${item.id}`;
        chrome.storage.sync.set({ [key]: item }, () => {
            if (chrome.runtime.lastError) {
                alert(`Unable to save Fast Link: ${chrome.runtime.lastError.message}`);
                return;
            }
            if (callback) callback();
        });
    }

    function deleteLinkItem(id, callback) {
        const key = `${KEY_PREFIX}${id}`;
        chrome.storage.sync.remove(key, () => {
            if (chrome.runtime.lastError) {
                alert(`Unable to delete Fast Link: ${chrome.runtime.lastError.message}`);
                return;
            }
            if (callback) callback();
        });
    }

    function closeDialog() {
        const existing = document.getElementById(BACKDROP_ID);
        if (existing) {
            existing.remove();
        }
    }

    function openDialog(existingItem = null) {
        closeDialog();

        const isEdit = Boolean(existingItem);
        const initialQuery = isEdit ? existingItem.query : extractCurrentSearchQuery();
        const initialName = isEdit ? existingItem.name : initialQuery;

        const backdrop = document.createElement("div");
        backdrop.id = BACKDROP_ID;
        backdrop.className = "gfl-backdrop";

        const dialog = document.createElement("div");
        dialog.className = "gfl-dialog";
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");

        const title = document.createElement("h3");
        title.className = "gfl-dialog-title";
        title.textContent = isEdit ? "Edit Fast Link" : "Add Fast Link";

        const nameField = document.createElement("div");
        nameField.className = "gfl-field";

        const nameLabel = document.createElement("label");
        nameLabel.className = "gfl-label";
        nameLabel.textContent = "Link Name";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.className = "gfl-input";
        nameInput.value = initialName;

        nameField.append(nameLabel, nameInput);

        const queryField = document.createElement("div");
        queryField.className = "gfl-field";

        const queryLabel = document.createElement("label");
        queryLabel.className = "gfl-label";
        queryLabel.textContent = "Search Query";

        const queryInput = document.createElement("input");
        queryInput.type = "text";
        queryInput.className = "gfl-input";
        queryInput.value = initialQuery;

        queryField.append(queryLabel, queryInput);

        const actions = document.createElement("div");
        actions.className = "gfl-dialog-actions";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "gfl-btn";
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", closeDialog);

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "gfl-btn gfl-btn-primary";
        saveBtn.textContent = "OK";

        const commitSave = () => {
            const queryVal = queryInput.value.trim();
            const nameVal = nameInput.value.trim() || queryVal;
            if (!queryVal) {
                queryInput.focus();
                return;
            }

            if (isEdit) {
                const updated = {
                    ...existingItem,
                    name: nameVal,
                    query: queryVal
                };
                saveLinkItem(updated, () => {
                    const idx = links.findIndex((x) => x.id === existingItem.id);
                    if (idx !== -1) links[idx] = updated;
                    closeDialog();
                    renderSidebar();
                });
            } else {
                const nextOrder = links.length > 0
                    ? Math.max(...links.map((x) => x.order)) + 1
                    : 0;
                const created = {
                    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    name: nameVal,
                    query: queryVal,
                    enabled: true,
                    order: nextOrder
                };
                saveLinkItem(created, () => {
                    links.push(created);
                    closeDialog();
                    renderSidebar();
                });
            }
        };

        saveBtn.addEventListener("click", commitSave);

        dialog.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                closeDialog();
            } else if (e.key === "Enter") {
                e.preventDefault();
                commitSave();
            }
        });

        backdrop.addEventListener("click", (e) => {
            if (e.target === backdrop) {
                closeDialog();
            }
        });

        actions.append(cancelBtn, saveBtn);
        dialog.append(title, nameField, queryField, actions);
        backdrop.appendChild(dialog);
        document.body.appendChild(backdrop);

        nameInput.focus();
        nameInput.select();
    }

    function findSidebarAnchor() {
        const nav = document.querySelector('div[role="navigation"]');
        if (!nav) return null;

        // Place directly below the Compose button container, above Inbox
        const composeBtn = document.querySelector('div[gh="cm"]');
        if (composeBtn && nav.contains(composeBtn)) {
            let node = composeBtn;
            while (node.parentElement && node.parentElement !== nav) {
                node = node.parentElement;
            }
            return { parent: nav, afterNode: node };
        }

        const inboxLink = nav.querySelector('a[href*="#inbox"]');
        if (inboxLink) {
            let node = inboxLink;
            while (node.parentElement && node.parentElement !== nav) {
                node = node.parentElement;
            }
            return { parent: nav, beforeNode: node };
        }

        return { parent: nav, prepend: true };
    }

    function ensureContainer() {
        const anchor = findSidebarAnchor();
        if (!anchor) return null;

        let container = document.getElementById(CONTAINER_ID);
        if (!container) {
            container = document.createElement("div");
            container.id = CONTAINER_ID;

            if (anchor.afterNode) {
                anchor.afterNode.insertAdjacentElement("afterend", container);
            } else if (anchor.beforeNode) {
                anchor.parent.insertBefore(container, anchor.beforeNode);
            } else {
                anchor.parent.prepend(container);
            }
        }
        return container;
    }

    function renderSidebar() {
        const container = ensureContainer();
        if (!container) return;

        container.textContent = "";

        const header = document.createElement("div");
        header.className = "gfl-header";

        const titleWrap = document.createElement("div");
        titleWrap.className = "gfl-title-wrap";

        const info = document.createElement("span");
        info.className = "gfl-info";
        info.textContent = "i";
        info.title = "Gmail Fast Links — Saved search shortcuts";

        const titleText = document.createElement("span");
        titleText.textContent = "Fast Links";

        titleWrap.append(info, titleText);

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "gfl-add";
        addBtn.textContent = "Add Fast Link";
        addBtn.title = "Save current Gmail search as a Fast Link";
        addBtn.addEventListener("click", () => openDialog(null));

        header.append(titleWrap, addBtn);
        container.appendChild(header);

        const list = document.createElement("ul");
        list.className = "gfl-list";

        links.forEach((item) => {
            const row = document.createElement("li");
            row.className = `gfl-row${item.enabled ? "" : " is-disabled"}`;

            const link = document.createElement("a");
            link.className = "gfl-link";
            link.href = buildSearchHash(item.query);
            link.textContent = item.name;
            link.title = item.enabled ? item.query : `${item.query} (disabled)`;
            link.addEventListener("click", (e) => {
                e.preventDefault();
                if (!item.enabled) return;
                navigateToQuery(item.query);
            });

            const actions = document.createElement("span");
            actions.className = "gfl-actions";

            const toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "gfl-icon-btn gfl-toggle";
            toggleBtn.title = item.enabled ? "Disable Fast Link" : "Enable Fast Link";

            const toggleCircle = document.createElement("span");
            toggleCircle.className = "gfl-toggle-icon";
            toggleBtn.appendChild(toggleCircle);

            toggleBtn.addEventListener("click", () => {
                const updated = { ...item, enabled: !item.enabled };
                saveLinkItem(updated, () => {
                    item.enabled = updated.enabled;
                    renderSidebar();
                });
            });

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "gfl-icon-btn gfl-edit";
            editBtn.textContent = "✎";
            editBtn.title = "Edit Fast Link";
            editBtn.addEventListener("click", () => openDialog(item));

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "gfl-icon-btn gfl-delete";
            delBtn.textContent = "×";
            delBtn.title = "Delete Fast Link";
            delBtn.addEventListener("click", () => {
                deleteLinkItem(item.id, () => {
                    links = links.filter((x) => x.id !== item.id);
                    renderSidebar();
                });
            });

            actions.append(toggleBtn, editBtn, delBtn);
            row.append(link, actions);
            list.appendChild(row);
        });

        container.appendChild(list);
    }

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "sync") return;
        const relevant = Object.keys(changes).some((k) => k.startsWith(KEY_PREFIX));
        if (relevant) {
            loadLinks(renderSidebar);
        }
    });

    const observer = new MutationObserver(() => {
        if (!document.getElementById(CONTAINER_ID) && findSidebarAnchor()) {
            renderSidebar();
        }
    });

    loadLinks(() => {
        renderSidebar();
        if (document.body) {
            observer.observe(document.body, { childList: true, subtree: true });
        }
    });
})();