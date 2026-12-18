const STORAGE_KEY = "svocm_example_book_v1";
const ITEMS_PER_PAGE = 10;

function normalizeSentenceKey(text) {
    return String(text || "")
        .replace(/\s+/g, " ")
        .trim();
}

function generateEntryId() {
    return `ex_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatSavedDate(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "";
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const mm = String(date.getMinutes()).padStart(2, "0");
    return `${y}/${m}/${d} ${hh}:${mm}`;
}

function buildExportFilename() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `syntax-analyzer-examples_${y}${m}${d}.json`;
}

function sanitizeTags(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const seen = new Set();
    const out = [];
    rawTags.forEach((tag) => {
        const label = String(tag || "").trim();
        if (!label || seen.has(label)) return;
        seen.add(label);
        out.push(label);
    });
    return out;
}

export function extractGrammarTags(grammarCheck) {
    if (!Array.isArray(grammarCheck)) return [];
    const seen = new Set();
    const tags = [];

    grammarCheck.forEach((item) => {
        if (!item) return;
        if (typeof item === "string") {
            const s = item.trim();
            if (s && !seen.has(s)) {
                seen.add(s);
                tags.push(s);
            }
            return;
        }
        if (typeof item !== "object") return;

        const category = String(
            item.category || item.name || item.title || item.label || ""
        ).trim();
        if (!category || seen.has(category)) return;

        const candidateLists = [
            item.items,
            item.matches,
            item.detected,
            item.detected_items,
            item.examples,
            item.results,
            item.found
        ];
        let hasDetectedItems = false;
        for (const list of candidateLists) {
            if (Array.isArray(list) && list.length > 0) {
                hasDetectedItems = true;
                break;
            }
        }

        const explicitlyDetected =
            item.detected === true ||
            item.found === true ||
            item.matched === true ||
            item.is_detected === true;

        if (explicitlyDetected || hasDetectedItems) {
            seen.add(category);
            tags.push(category);
        }
    });

    return tags;
}

function sanitizeDependencyOverrideList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const tokenId = Number(item.token_id);
        const headId = Number(item.head_id);
        if (!Number.isInteger(tokenId) || tokenId < 0) return;
        if (!Number.isInteger(headId) || headId < 0) return;
        const entry = {
            token_id: tokenId,
            head_id: headId
        };
        if (typeof item.dep === "string" && item.dep.trim()) {
            entry.dep = item.dep.trim();
        }
        if (typeof item.pos === "string" && item.pos.trim()) {
            entry.pos = item.pos.trim();
        }
        if (typeof item.tag === "string" && item.tag.trim()) {
            entry.tag = item.tag.trim();
        }
        if (item.batchId !== undefined && item.batchId !== null && String(item.batchId).trim()) {
            entry.batchId = String(item.batchId).trim();
        }
        out.push(entry);
    });
    return out;
}

function sanitizeChunkOpsList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const op = typeof item.op === "string" ? item.op.trim().toLowerCase() : "";
        const start = Number(item.start);
        const end = Number(item.end);
        if ((op !== "split" && op !== "merge") || !Number.isInteger(start) || !Number.isInteger(end)) {
            return;
        }
        if (start < 0 || start > end) return;
        const entry = { op, start, end };
        if (op === "split") {
            const splitAfter = Number(item.split_after);
            if (!Number.isInteger(splitAfter) || splitAfter < start || splitAfter >= end) {
                return;
            }
            entry.split_after = splitAfter;
        }
        if (item.batchId !== undefined && item.batchId !== null && String(item.batchId).trim()) {
            entry.batchId = String(item.batchId).trim();
        }
        out.push(entry);
    });
    return out;
}

function sanitizeActionOrderList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    rawList.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const kind = item.kind === "chunk" ? "chunk" : (item.kind === "dep" ? "dep" : "");
        const batchId =
            item.batchId !== undefined && item.batchId !== null
                ? String(item.batchId).trim()
                : "";
        if (!kind || !batchId) return;
        out.push({ kind, batchId });
    });
    return out;
}

function sanitizeEditState(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const baseType = raw.baseType === "ai" ? "ai" : "base";
    const baseOverrides = sanitizeDependencyOverrideList(raw.baseOverrides);
    const overrides = sanitizeDependencyOverrideList(raw.overrides);
    const chunkOps = sanitizeChunkOpsList(raw.chunkOps);
    const hasEdits =
        baseOverrides.length > 0 || overrides.length > 0 || chunkOps.length > 0;
    if (!hasEdits) return null;

    const actionOrder = sanitizeActionOrderList(raw.actionOrder);
    const interpretationKey =
        raw.interpretationKey === "extraposed" ? "extraposed" : "tough";

    return {
        baseType: baseOverrides.length > 0 ? baseType : "base",
        baseOverrides,
        overrides,
        chunkOps,
        ...(actionOrder.length > 0 ? { actionOrder } : {}),
        interpretationKey
    };
}

function sanitizeParagraphEdits(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const out = {};
    Object.keys(raw).forEach((key) => {
        if (!/^\d+$/.test(key)) return;
        const cleaned = sanitizeEditState(raw[key]);
        if (cleaned) {
            out[key] = cleaned;
        }
    });
    return Object.keys(out).length > 0 ? out : null;
}

function buildEditStateSignature(editState) {
    const normalized = sanitizeEditState(editState);
    if (!normalized) return "";
    return JSON.stringify({
        baseType: normalized.baseType,
        baseOverrides: normalized.baseOverrides.map(({ batchId, ...rest }) => rest),
        overrides: normalized.overrides.map(({ batchId, ...rest }) => rest),
        chunkOps: normalized.chunkOps.map(({ batchId, ...rest }) => rest),
        interpretationKey: normalized.interpretationKey
    });
}

function buildParagraphEditsSignature(paragraphEdits) {
    const normalized = sanitizeParagraphEdits(paragraphEdits);
    if (!normalized) return "";
    const keys = Object.keys(normalized).sort((a, b) => Number(a) - Number(b));
    const compact = {};
    keys.forEach((k) => {
        compact[k] = buildEditStateSignature(normalized[k]);
    });
    return JSON.stringify(compact);
}

function hasEntryEditDiff(existing, nextEditState, nextParagraphEdits) {
    if (!existing) return false;
    if (
        buildEditStateSignature(existing.editState) !==
        buildEditStateSignature(nextEditState)
    ) {
        return true;
    }
    return (
        buildParagraphEditsSignature(existing.paragraphEdits) !==
        buildParagraphEditsSignature(nextParagraphEdits)
    );
}

function getSavedEditsBadgeLabel(entry) {
    if (!entry) return "";
    if (entry.paragraphEdits && Object.keys(entry.paragraphEdits).length > 0) {
        const count = Object.keys(entry.paragraphEdits).length;
        return `編集保存 (${count}文)`;
    }
    if (entry.editState) {
        const hasManual =
            (Array.isArray(entry.editState.overrides) && entry.editState.overrides.length > 0) ||
            (Array.isArray(entry.editState.chunkOps) && entry.editState.chunkOps.length > 0);
        if (entry.editState.baseType === "ai" && !hasManual) {
            return "AI補正保存";
        }
        if (entry.editState.baseType === "ai" && hasManual) {
            return "AI補正＋手動編集";
        }
        return "手動編集保存";
    }
    return "";
}

function normalizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const text = normalizeSentenceKey(raw.text);
    if (!text) return null;

    const savedAt =
        Number.isFinite(Number(raw.savedAt)) && Number(raw.savedAt) > 0
            ? Number(raw.savedAt)
            : Date.now();
    const updatedAt =
        Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0
            ? Number(raw.updatedAt)
            : savedAt;
    const editState = sanitizeEditState(raw.editState);
    const paragraphEdits = sanitizeParagraphEdits(raw.paragraphEdits);

    return {
        id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : generateEntryId(),
        text,
        pattern: typeof raw.pattern === "string" ? raw.pattern.trim() : "",
        tags: sanitizeTags(raw.tags),
        note: typeof raw.note === "string" ? raw.note : "",
        ...(editState ? { editState } : {}),
        ...(paragraphEdits ? { paragraphEdits } : {}),
        savedAt,
        updatedAt
    };
}

function loadEntriesFromStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed && parsed.items)
                ? parsed.items
                : [];
        const seenKeys = new Set();
        const entries = [];
        list.forEach((item) => {
            const normalized = normalizeEntry(item);
            if (!normalized) return;
            const key = normalized.text;
            if (seenKeys.has(key)) return;
            seenKeys.add(key);
            entries.push(normalized);
        });
        entries.sort((a, b) => b.savedAt - a.savedAt);
        return entries;
    } catch (_) {
        return [];
    }
}

function saveEntriesToStorage(entries) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
        return true;
    } catch (_) {
        return false;
    }
}

function syncBodyModalOpenClass() {
    const anyVisible = Boolean(
        document.querySelector(".modal-overlay:not(.hidden)")
    );
    document.body.classList.toggle("modal-open", anyVisible);
}

export function initExampleBook(options = {}) {
    const openBtn = options.openBtn || document.getElementById("example-book-btn");
    const headerCountBadge =
        options.countBadge || document.getElementById("example-book-count");
    const inlineSaveBtn =
        options.saveBtn || document.getElementById("example-book-save-btn");
    const paragraphSaveBtn =
        options.paragraphSaveBtn || document.getElementById("paragraph-example-save-btn");
    const getCurrentEntry =
        typeof options.getCurrentEntry === "function" ? options.getCurrentEntry : () => null;
    const getParagraphEntry =
        typeof options.getParagraphEntry === "function" ? options.getParagraphEntry : () => null;
    const onSelect = typeof options.onSelect === "function" ? options.onSelect : () => { };
    const onSaveToggle =
        typeof options.onSaveToggle === "function" ? options.onSaveToggle : () => { };

    const modal = document.getElementById("example-book-modal");
    const modalCountBadge = document.getElementById("example-book-modal-count");
    const exportBtn = document.getElementById("example-book-export-btn");
    const importBtn = document.getElementById("example-book-import-btn");
    const importInput = document.getElementById("example-book-import-input");
    const clearAllBtn = document.getElementById("example-book-clear-all-btn");
    const closeBtn = document.getElementById("example-book-close-btn");
    const searchInput = document.getElementById("example-book-search-input");
    const searchClearBtn = document.getElementById("example-book-search-clear-btn");
    const modalSaveCurrentBtn = document.getElementById("example-book-modal-save-current-btn");
    const tagFiltersEl = document.getElementById("example-book-tag-filters");
    const feedbackEl = document.getElementById("example-book-feedback");
    const listEl = document.getElementById("example-book-list");
    const paginationEl = document.getElementById("example-book-pagination");
    const prevBtn = document.getElementById("example-book-prev-btn");
    const pageInfoEl = document.getElementById("example-book-page-info");
    const nextBtn = document.getElementById("example-book-next-btn");

    const confirmModal = document.getElementById("example-book-confirm-modal");
    const confirmTitleEl = document.getElementById("example-book-confirm-title");
    const confirmMessageEl = document.getElementById("example-book-confirm-message");
    const confirmPreviewEl = document.getElementById("example-book-confirm-preview");
    const confirmCancelBtn = document.getElementById("example-book-confirm-cancel-btn");
    const confirmOkBtn = document.getElementById("example-book-confirm-ok-btn");

    let entries = loadEntriesFromStorage();
    let searchQuery = "";
    let selectedTags = new Set();
    let currentPage = 1;
    let editingNoteId = null;
    let pendingConfirmAction = null;
    let feedbackTimer = null;

    function findEntryByText(text) {
        const key = normalizeSentenceKey(text);
        if (!key) return null;
        return entries.find((item) => item.text === key) || null;
    }

    function showFeedback(message, isError = false) {
        if (!feedbackEl) return;
        if (feedbackTimer) {
            clearTimeout(feedbackTimer);
            feedbackTimer = null;
        }
        feedbackEl.textContent = message;
        feedbackEl.classList.toggle("is-error", Boolean(isError));
        feedbackEl.classList.remove("hidden");
        feedbackTimer = setTimeout(() => {
            if (feedbackEl) {
                feedbackEl.classList.add("hidden");
            }
            feedbackTimer = null;
        }, 4500);
    }

    function clearFeedback() {
        if (feedbackTimer) {
            clearTimeout(feedbackTimer);
            feedbackTimer = null;
        }
        if (feedbackEl) {
            feedbackEl.textContent = "";
            feedbackEl.classList.remove("is-error");
            feedbackEl.classList.add("hidden");
        }
    }

    function updateHeaderCountBadge() {
        if (!headerCountBadge) return;
        const count = entries.length;
        headerCountBadge.textContent = String(count);
        headerCountBadge.classList.toggle("hidden", count === 0);
    }

    function resetFilters() {
        searchQuery = "";
        selectedTags.clear();
        currentPage = 1;
        if (searchInput) {
            searchInput.value = "";
            searchInput.readOnly = true;
        }
    }

    function updateSaveButtonVisual(
        btn,
        saved,
        defaultLabel,
        savedLabel,
        defaultTitle = "表示中の英文をマイ例文帳に保存",
        savedTitle = "クリックしてマイ例文帳から解除"
    ) {
        if (!btn) return;
        btn.classList.toggle("is-saved", Boolean(saved));
        btn.setAttribute("aria-pressed", String(Boolean(saved)));
        const labelEl = btn.querySelector(".example-save-btn-label");
        const nextText = saved ? savedLabel : defaultLabel;
        if (labelEl) {
            labelEl.textContent = nextText;
        } else {
            btn.textContent = nextText;
        }
        btn.title = saved ? savedTitle : defaultTitle;
    }

    function syncCurrentEntry() {
        const current = getCurrentEntry();
        const key = current ? normalizeSentenceKey(current.text) : "";
        const hasCurrent = Boolean(key);
        const existing = hasCurrent ? findEntryByText(key) : null;
        const saved = Boolean(existing);
        const hasCurrentDiff =
            saved &&
            hasEntryEditDiff(existing, current.editState, current.paragraphEdits);

        if (inlineSaveBtn) {
            inlineSaveBtn.disabled = !hasCurrent;
            updateSaveButtonVisual(
                inlineSaveBtn,
                saved,
                "例文帳に保存",
                hasCurrentDiff ? "編集を更新" : "保存済み",
                "表示中の英文をマイ例文帳に保存",
                hasCurrentDiff
                    ? "クリックして現在の編集内容をマイ例文帳へ上書き保存"
                    : "クリックしてマイ例文帳から解除"
            );
        }

        if (modalSaveCurrentBtn) {
            modalSaveCurrentBtn.classList.toggle("hidden", !hasCurrent);
            modalSaveCurrentBtn.disabled = !hasCurrent;
            updateSaveButtonVisual(
                modalSaveCurrentBtn,
                saved,
                "表示中の文を保存",
                hasCurrentDiff ? "表示中の編集を更新" : "表示中の文は保存済み",
                "表示中の英文をマイ例文帳に保存",
                hasCurrentDiff
                    ? "クリックして現在の編集内容をマイ例文帳へ上書き保存"
                    : "クリックしてマイ例文帳から解除"
            );
        }

        if (paragraphSaveBtn) {
            const paragraph = getParagraphEntry();
            const paragraphKey = paragraph ? normalizeSentenceKey(paragraph.text) : "";
            const hasParagraph = Boolean(paragraphKey);
            const existingParagraph = hasParagraph ? findEntryByText(paragraphKey) : null;
            const paragraphSaved = Boolean(existingParagraph);
            const hasParagraphDiff =
                paragraphSaved &&
                hasEntryEditDiff(
                    existingParagraph,
                    paragraph.editState,
                    paragraph.paragraphEdits
                );
            paragraphSaveBtn.disabled = !hasParagraph;
            updateSaveButtonVisual(
                paragraphSaveBtn,
                paragraphSaved,
                "全文を例文帳に保存",
                hasParagraphDiff ? "全文の編集を更新" : "全文を保存済み",
                "パラグラフ全文をマイ例文帳に保存",
                hasParagraphDiff
                    ? "クリックしてパラグラフ内の編集内容をマイ例文帳へ上書き保存"
                    : "クリックしてパラグラフ全文をマイ例文帳から解除"
            );
        }
    }

    function toggleEntrySave(entryData, triggerBtn = null, labels = {}) {
        if (!entryData) return;
        const key = normalizeSentenceKey(entryData.text);
        if (!key) return;
        const targetLabel = labels.targetLabel || "表示中の英文";
        const nextEditState = sanitizeEditState(entryData.editState);
        const nextParagraphEdits = sanitizeParagraphEdits(entryData.paragraphEdits);

        const existingIndex = entries.findIndex((item) => item.text === key);
        if (existingIndex >= 0) {
            const existing = entries[existingIndex];
            if (hasEntryEditDiff(existing, nextEditState, nextParagraphEdits)) {
                const prevSnapshot = {
                    pattern: existing.pattern,
                    tags: existing.tags.slice(),
                    editState: existing.editState,
                    paragraphEdits: existing.paragraphEdits,
                    updatedAt: existing.updatedAt
                };
                if (typeof entryData.pattern === "string" && entryData.pattern.trim()) {
                    existing.pattern = entryData.pattern.trim();
                }
                const nextTags = Array.isArray(entryData.tags)
                    ? sanitizeTags(entryData.tags)
                    : extractGrammarTags(entryData.grammarCheck);
                if (nextTags.length > 0) {
                    existing.tags = nextTags;
                }
                if (nextEditState) {
                    existing.editState = nextEditState;
                } else {
                    delete existing.editState;
                }
                if (nextParagraphEdits) {
                    existing.paragraphEdits = nextParagraphEdits;
                } else {
                    delete existing.paragraphEdits;
                }
                existing.updatedAt = Date.now();

                const stored = saveEntriesToStorage(entries);
                if (!stored) {
                    existing.pattern = prevSnapshot.pattern;
                    existing.tags = prevSnapshot.tags;
                    if (prevSnapshot.editState) {
                        existing.editState = prevSnapshot.editState;
                    } else {
                        delete existing.editState;
                    }
                    if (prevSnapshot.paragraphEdits) {
                        existing.paragraphEdits = prevSnapshot.paragraphEdits;
                    } else {
                        delete existing.paragraphEdits;
                    }
                    existing.updatedAt = prevSnapshot.updatedAt;
                    showFeedback("ブラウザの保存容量が上限に達しているため更新できませんでした。", true);
                    return;
                }

                updateHeaderCountBadge();
                syncCurrentEntry();
                if (modal && !modal.classList.contains("hidden")) {
                    renderModalContent();
                    showFeedback(`${targetLabel}の編集内容を更新しました。`);
                }
                onSaveToggle(true, existing, triggerBtn);
                return;
            }

            const removed = entries[existingIndex];
            entries.splice(existingIndex, 1);
            if (editingNoteId === removed.id) {
                editingNoteId = null;
            }
            saveEntriesToStorage(entries);
            updateHeaderCountBadge();
            syncCurrentEntry();
            if (modal && !modal.classList.contains("hidden")) {
                renderModalContent();
                showFeedback(`${targetLabel}をマイ例文帳から解除しました。`);
            }
            onSaveToggle(false, removed, triggerBtn);
            return;
        }

        const now = Date.now();
        const tags = Array.isArray(entryData.tags)
            ? sanitizeTags(entryData.tags)
            : extractGrammarTags(entryData.grammarCheck);

        const newEntry = {
            id: generateEntryId(),
            text: key,
            pattern: typeof entryData.pattern === "string" ? entryData.pattern.trim() : "",
            tags,
            note: "",
            ...(nextEditState ? { editState: nextEditState } : {}),
            ...(nextParagraphEdits ? { paragraphEdits: nextParagraphEdits } : {}),
            savedAt: now,
            updatedAt: now
        };
        entries.unshift(newEntry);
        const stored = saveEntriesToStorage(entries);
        if (!stored) {
            entries.shift();
            showFeedback("ブラウザの保存容量が上限に達しているため保存できませんでした。", true);
            return;
        }

        resetFilters();
        updateHeaderCountBadge();
        syncCurrentEntry();
        if (modal && !modal.classList.contains("hidden")) {
            renderModalContent();
            showFeedback(`${targetLabel}をマイ例文帳に保存しました。`);
        }
        onSaveToggle(true, newEntry, triggerBtn);
    }

    function toggleCurrentEntrySave(triggerBtn = null) {
        toggleEntrySave(getCurrentEntry(), triggerBtn, {
            targetLabel: "表示中の英文"
        });
    }

    function toggleParagraphEntrySave(triggerBtn = null) {
        toggleEntrySave(getParagraphEntry(), triggerBtn, {
            targetLabel: "パラグラフ全文"
        });
    }

    function getTagCounts() {
        const countMap = new Map();
        entries.forEach((entry) => {
            entry.tags.forEach((tag) => {
                countMap.set(tag, (countMap.get(tag) || 0) + 1);
            });
        });
        return Array.from(countMap.entries()).sort((a, b) => {
            if (b[1] !== a[1]) return b[1] - a[1];
            return a[0].localeCompare(b[0], "ja");
        });
    }

    function getFilteredEntries() {
        const activeTags = Array.from(selectedTags);
        const keywords = searchQuery
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean);

        return entries.filter((entry) => {
            if (activeTags.length > 0) {
                for (const tag of activeTags) {
                    if (!entry.tags.includes(tag)) {
                        return false;
                    }
                }
            }

            if (keywords.length > 0) {
                const haystack = [
                    entry.text,
                    entry.pattern,
                    entry.note,
                    entry.tags.join(" ")
                ]
                    .join(" ")
                    .toLowerCase();
                for (const kw of keywords) {
                    if (!haystack.includes(kw)) {
                        return false;
                    }
                }
            }

            return true;
        });
    }

    function renderTagFilters() {
        if (!tagFiltersEl) return;
        const tagCounts = getTagCounts();
        const availableTagSet = new Set(tagCounts.map(([tag]) => tag));
        Array.from(selectedTags).forEach((tag) => {
            if (!availableTagSet.has(tag)) {
                selectedTags.delete(tag);
            }
        });

        if (tagCounts.length === 0) {
            tagFiltersEl.innerHTML = "";
            tagFiltersEl.classList.add("hidden");
            return;
        }

        tagFiltersEl.innerHTML = "";
        tagFiltersEl.classList.remove("hidden");

        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = `example-tag-filter-btn${selectedTags.size === 0 ? " is-active" : ""}`;
        allBtn.setAttribute("aria-pressed", String(selectedTags.size === 0));
        allBtn.innerHTML = `<span>すべて</span><span class="example-tag-filter-count">${entries.length}</span>`;
        allBtn.addEventListener("click", () => {
            if (selectedTags.size === 0) return;
            selectedTags.clear();
            currentPage = 1;
            renderModalContent();
        });
        tagFiltersEl.appendChild(allBtn);

        tagCounts.forEach(([tag, count]) => {
            const isActive = selectedTags.has(tag);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `example-tag-filter-btn${isActive ? " is-active" : ""}`;
            btn.setAttribute("aria-pressed", String(isActive));

            const labelSpan = document.createElement("span");
            labelSpan.textContent = tag;
            const countSpan = document.createElement("span");
            countSpan.className = "example-tag-filter-count";
            countSpan.textContent = String(count);

            btn.appendChild(labelSpan);
            btn.appendChild(countSpan);

            btn.addEventListener("click", () => {
                if (selectedTags.has(tag)) {
                    selectedTags.delete(tag);
                } else {
                    selectedTags.add(tag);
                }
                currentPage = 1;
                renderModalContent();
            });

            tagFiltersEl.appendChild(btn);
        });
    }

    function renderModalContent() {
        if (!listEl) return;
        syncCurrentEntry();
        renderTagFilters();

        const filtered = getFilteredEntries();
        const totalCount = entries.length;
        const filteredCount = filtered.length;
        const isFiltering = Boolean(searchQuery.trim() || selectedTags.size > 0);

        if (modalCountBadge) {
            modalCountBadge.textContent = isFiltering
                ? `${filteredCount} / ${totalCount}件`
                : `${totalCount}件`;
        }
        if (exportBtn) exportBtn.disabled = totalCount === 0;
        if (clearAllBtn) clearAllBtn.disabled = totalCount === 0;
        if (searchClearBtn) {
            searchClearBtn.classList.toggle("hidden", !searchQuery);
        }

        const totalPages = Math.max(1, Math.ceil(filteredCount / ITEMS_PER_PAGE));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        listEl.innerHTML = "";

        if (filteredCount === 0) {
            const emptyLi = document.createElement("li");
            emptyLi.className = "example-book-empty";
            emptyLi.textContent =
                totalCount === 0
                    ? "保存された例文はまだありません。英文を分析した後、チャンク下部の「例文帳に保存」ボタンから登録できます。"
                    : "条件に一致する例文が見つかりませんでした。検索ワードやタグ絞り込みを変更してください。";
            listEl.appendChild(emptyLi);
        } else {
            const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
            const pageItems = filtered.slice(startIdx, startIdx + ITEMS_PER_PAGE);

            pageItems.forEach((entry) => {
                const li = document.createElement("li");
                li.className = "example-book-item";

                const topDiv = document.createElement("div");
                topDiv.className = "example-book-item-top";

                const selectBtn = document.createElement("button");
                selectBtn.type = "button";
                selectBtn.className = "example-book-item-select";
                selectBtn.title = "この例文を入力欄にセットして分析する";

                const textSpan = document.createElement("span");
                textSpan.className = "example-book-item-text";
                textSpan.textContent = entry.text;
                selectBtn.appendChild(textSpan);

                const metaDiv = document.createElement("div");
                metaDiv.className = "example-book-item-meta";
                if (entry.pattern) {
                    const patternSpan = document.createElement("span");
                    patternSpan.className = "example-book-pattern-badge";
                    patternSpan.textContent = entry.pattern;
                    metaDiv.appendChild(patternSpan);
                }
                const editedBadgeLabel = getSavedEditsBadgeLabel(entry);
                if (editedBadgeLabel) {
                    const editedSpan = document.createElement("span");
                    editedSpan.className = "example-book-edited-badge";
                    editedSpan.textContent = editedBadgeLabel;
                    metaDiv.appendChild(editedSpan);
                }
                const dateSpan = document.createElement("span");
                dateSpan.className = "example-book-item-date";
                dateSpan.textContent = formatSavedDate(entry.savedAt);
                metaDiv.appendChild(dateSpan);
                selectBtn.appendChild(metaDiv);

                selectBtn.addEventListener("click", () => {
                    closeModal();
                    onSelect(entry.text, {
                        startStudyMode: false,
                        editState: sanitizeEditState(entry.editState),
                        paragraphEdits: sanitizeParagraphEdits(entry.paragraphEdits)
                    });
                });

                topDiv.appendChild(selectBtn);
                li.appendChild(topDiv);

                if (entry.tags.length > 0) {
                    const tagsDiv = document.createElement("div");
                    tagsDiv.className = "example-book-item-tags";
                    entry.tags.forEach((tag) => {
                        const tagSpan = document.createElement("span");
                        tagSpan.className = "example-book-tag-pill";
                        tagSpan.textContent = tag;
                        tagsDiv.appendChild(tagSpan);
                    });
                    li.appendChild(tagsDiv);
                }

                if (editingNoteId === entry.id) {
                    const editorDiv = document.createElement("div");
                    editorDiv.className = "example-book-note-editor";

                    const textarea = document.createElement("textarea");
                    textarea.className = "example-book-note-textarea";
                    textarea.placeholder = "ポイント・訳し方・注意したい構文などのメモを入力...";
                    textarea.value = entry.note || "";

                    const editorActions = document.createElement("div");
                    editorActions.className = "example-book-note-editor-actions";

                    const cancelNoteBtn = document.createElement("button");
                    cancelNoteBtn.type = "button";
                    cancelNoteBtn.className = "text-btn example-item-action-btn";
                    cancelNoteBtn.textContent = "キャンセル";
                    cancelNoteBtn.addEventListener("click", () => {
                        editingNoteId = null;
                        renderModalContent();
                    });

                    const saveNoteBtn = document.createElement("button");
                    saveNoteBtn.type = "button";
                    saveNoteBtn.className = "secondary-btn example-item-action-btn";
                    saveNoteBtn.textContent = "メモを保存";
                    saveNoteBtn.addEventListener("click", () => {
                        entry.note = textarea.value.trim();
                        entry.updatedAt = Date.now();
                        saveEntriesToStorage(entries);
                        editingNoteId = null;
                        renderModalContent();
                        showFeedback("メモを保存しました。");
                    });

                    editorActions.appendChild(cancelNoteBtn);
                    editorActions.appendChild(saveNoteBtn);
                    editorDiv.appendChild(textarea);
                    editorDiv.appendChild(editorActions);
                    li.appendChild(editorDiv);

                    requestAnimationFrame(() => {
                        textarea.focus();
                        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
                    });
                } else if (entry.note) {
                    const noteDiv = document.createElement("div");
                    noteDiv.className = "example-book-item-note";
                    noteDiv.textContent = entry.note;
                    li.appendChild(noteDiv);
                }

                const actionsDiv = document.createElement("div");
                actionsDiv.className = "example-book-item-actions";

                const studyBtn = document.createElement("button");
                studyBtn.type = "button";
                studyBtn.className = "text-btn example-item-action-btn example-item-study-btn";
                studyBtn.textContent = "精読テスト";
                studyBtn.title = "この例文を精読テストモードで開く";
                studyBtn.addEventListener("click", () => {
                    closeModal();
                    onSelect(entry.text, {
                        startStudyMode: true,
                        editState: sanitizeEditState(entry.editState),
                        paragraphEdits: sanitizeParagraphEdits(entry.paragraphEdits)
                    });
                });

                const noteBtn = document.createElement("button");
                noteBtn.type = "button";
                noteBtn.className = "text-btn example-item-action-btn";
                noteBtn.textContent = entry.note ? "メモ編集" : "メモ追加";
                noteBtn.addEventListener("click", () => {
                    editingNoteId = editingNoteId === entry.id ? null : entry.id;
                    renderModalContent();
                });

                const deleteBtn = document.createElement("button");
                deleteBtn.type = "button";
                deleteBtn.className = "history-item-delete";
                deleteBtn.textContent = "削除";
                deleteBtn.addEventListener("click", () => {
                    openConfirmModal({
                        title: "例文を削除",
                        message: "この例文をマイ例文帳から削除しますか？",
                        preview: entry.text,
                        onConfirm: () => {
                            entries = entries.filter((item) => item.id !== entry.id);
                            if (editingNoteId === entry.id) {
                                editingNoteId = null;
                            }
                            saveEntriesToStorage(entries);
                            updateHeaderCountBadge();
                            syncCurrentEntry();
                            renderModalContent();
                            showFeedback("例文を削除しました。");
                        }
                    });
                });

                actionsDiv.appendChild(studyBtn);
                actionsDiv.appendChild(noteBtn);
                actionsDiv.appendChild(deleteBtn);
                li.appendChild(actionsDiv);

                listEl.appendChild(li);
            });
        }

        if (paginationEl) {
            paginationEl.classList.toggle("hidden", totalPages <= 1);
        }
        if (pageInfoEl) {
            pageInfoEl.textContent = `${currentPage} / ${totalPages} ページ`;
        }
        if (prevBtn) prevBtn.disabled = currentPage <= 1;
        if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
    }

    function openConfirmModal({ title, message, preview = "", onConfirm }) {
        if (!confirmModal) return;
        pendingConfirmAction = typeof onConfirm === "function" ? onConfirm : null;
        if (confirmTitleEl) confirmTitleEl.textContent = title || "削除の確認";
        if (confirmMessageEl) confirmMessageEl.textContent = message || "";
        if (confirmPreviewEl) {
            if (preview) {
                confirmPreviewEl.textContent = preview;
                confirmPreviewEl.classList.remove("hidden");
            } else {
                confirmPreviewEl.textContent = "";
                confirmPreviewEl.classList.add("hidden");
            }
        }
        confirmModal.classList.remove("hidden");
        syncBodyModalOpenClass();
    }

    function closeConfirmModal() {
        pendingConfirmAction = null;
        if (confirmModal) {
            confirmModal.classList.add("hidden");
        }
        syncBodyModalOpenClass();
    }

    function openModal() {
        if (!modal) return;
        editingNoteId = null;
        resetFilters();
        clearFeedback();
        renderModalContent();
        modal.classList.remove("hidden");
        syncBodyModalOpenClass();
    }

    function closeModal() {
        editingNoteId = null;
        resetFilters();
        closeConfirmModal();
        if (modal) {
            modal.classList.add("hidden");
        }
        syncBodyModalOpenClass();
    }

    function exportToJson() {
        if (entries.length === 0) return;
        const payload = {
            version: 1,
            app: "Syntax Analyzer",
            exportedAt: new Date().toISOString(),
            items: entries
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json;charset=utf-8"
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = buildExportFilename();
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showFeedback(`${entries.length}件の例文をJSONファイルとして書き出しました。`);
    }

    async function importFromJsonFile(file) {
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const rawList = Array.isArray(parsed)
                ? parsed
                : Array.isArray(parsed && parsed.items)
                    ? parsed.items
                    : null;

            if (!rawList) {
                showFeedback("JSONファイルの形式が正しくありません。", true);
                return;
            }

            const existingByText = new Map(entries.map((item) => [item.text, item]));
            let addedCount = 0;
            let mergedCount = 0;

            rawList.forEach((raw) => {
                const normalized = normalizeEntry(raw);
                if (!normalized) return;

                const existing = existingByText.get(normalized.text);
                if (existing) {
                    let changed = false;
                    if (!existing.pattern && normalized.pattern) {
                        existing.pattern = normalized.pattern;
                        changed = true;
                    }
                    const mergedTags = sanitizeTags([...existing.tags, ...normalized.tags]);
                    if (mergedTags.length !== existing.tags.length) {
                        existing.tags = mergedTags;
                        changed = true;
                    }
                    if (!existing.note && normalized.note) {
                        existing.note = normalized.note;
                        changed = true;
                    }
                    if (!existing.editState && normalized.editState) {
                        existing.editState = normalized.editState;
                        changed = true;
                    }
                    if (!existing.paragraphEdits && normalized.paragraphEdits) {
                        existing.paragraphEdits = normalized.paragraphEdits;
                        changed = true;
                    }
                    if (changed) {
                        existing.updatedAt = Date.now();
                        mergedCount += 1;
                    }
                } else {
                    entries.push(normalized);
                    existingByText.set(normalized.text, normalized);
                    addedCount += 1;
                }
            });

            entries.sort((a, b) => b.savedAt - a.savedAt);
            const stored = saveEntriesToStorage(entries);
            if (!stored) {
                entries = loadEntriesFromStorage();
                showFeedback("保存容量の上限を超えたため取り込めませんでした。", true);
                return;
            }

            currentPage = 1;
            updateHeaderCountBadge();
            syncCurrentEntry();
            renderModalContent();

            if (addedCount === 0 && mergedCount === 0) {
                showFeedback("新しく追加・更新された例文はありませんでした（すべて登録済みです）。");
            } else {
                const parts = [];
                if (addedCount > 0) parts.push(`${addedCount}件を追加`);
                if (mergedCount > 0) parts.push(`${mergedCount}件を統合`);
                showFeedback(`JSONを取り込みました（${parts.join("・")}）。`);
            }
        } catch (_) {
            showFeedback("JSONファイルの読み込みに失敗しました。ファイル内容を確認してください。", true);
        }
    }

    if (openBtn) {
        openBtn.addEventListener("click", openModal);
    }
    if (closeBtn) {
        closeBtn.addEventListener("click", closeModal);
    }
    if (inlineSaveBtn) {
        inlineSaveBtn.addEventListener("click", () => toggleCurrentEntrySave(inlineSaveBtn));
    }
    if (paragraphSaveBtn) {
        paragraphSaveBtn.addEventListener("click", () =>
            toggleParagraphEntrySave(paragraphSaveBtn)
        );
    }
    if (modalSaveCurrentBtn) {
        modalSaveCurrentBtn.addEventListener("click", () =>
            toggleCurrentEntrySave(modalSaveCurrentBtn)
        );
    }

    if (searchInput) {
        searchInput.value = "";
        searchInput.readOnly = true;

        const unlockSearchInput = () => {
            if (!modal || modal.classList.contains("hidden")) return;
            if (searchInput.readOnly) {
                searchInput.readOnly = false;
            }
        };

        searchInput.addEventListener("pointerdown", unlockSearchInput);
        searchInput.addEventListener("focus", unlockSearchInput);
        searchInput.addEventListener("blur", () => {
            if (!searchInput.value) {
                searchInput.readOnly = true;
            }
        });
        searchInput.addEventListener("input", () => {
            if (!modal || modal.classList.contains("hidden") || searchInput.readOnly) {
                searchInput.value = "";
                searchQuery = "";
                return;
            }
            searchQuery = searchInput.value;
            currentPage = 1;
            renderModalContent();
        });
    }
    if (searchClearBtn) {
        searchClearBtn.addEventListener("click", () => {
            searchQuery = "";
            if (searchInput) {
                searchInput.readOnly = false;
                searchInput.value = "";
                searchInput.focus();
            }
            currentPage = 1;
            renderModalContent();
        });
    }

    if (prevBtn) {
        prevBtn.addEventListener("click", () => {
            if (currentPage > 1) {
                currentPage -= 1;
                renderModalContent();
            }
        });
    }
    if (nextBtn) {
        nextBtn.addEventListener("click", () => {
            currentPage += 1;
            renderModalContent();
        });
    }

    if (exportBtn) {
        exportBtn.addEventListener("click", exportToJson);
    }
    if (importBtn && importInput) {
        importBtn.addEventListener("click", () => {
            importInput.value = "";
            importInput.click();
        });
        importInput.addEventListener("change", () => {
            const file = importInput.files && importInput.files[0];
            if (file) {
                importFromJsonFile(file);
            }
            importInput.value = "";
        });
    }

    if (clearAllBtn) {
        clearAllBtn.addEventListener("click", () => {
            if (entries.length === 0) return;
            openConfirmModal({
                title: "すべての例文を削除",
                message: `マイ例文帳に保存されている ${entries.length}件 の例文をすべて削除しますか？この操作は取り消せません。`,
                onConfirm: () => {
                    entries = [];
                    selectedTags.clear();
                    editingNoteId = null;
                    currentPage = 1;
                    saveEntriesToStorage(entries);
                    updateHeaderCountBadge();
                    syncCurrentEntry();
                    renderModalContent();
                    showFeedback("すべての例文を削除しました。");
                }
            });
        });
    }

    if (confirmCancelBtn) {
        confirmCancelBtn.addEventListener("click", closeConfirmModal);
    }
    if (confirmOkBtn) {
        confirmOkBtn.addEventListener("click", () => {
            const action = pendingConfirmAction;
            closeConfirmModal();
            if (action) action();
        });
    }

    if (modal) {
        modal.addEventListener("click", (e) => {
            if (e.target === modal) {
                closeModal();
            }
        });
    }
    if (confirmModal) {
        confirmModal.addEventListener("click", (e) => {
            if (e.target === confirmModal) {
                closeConfirmModal();
            }
        });
    }

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (confirmModal && !confirmModal.classList.contains("hidden")) {
            e.stopPropagation();
            closeConfirmModal();
        } else if (modal && !modal.classList.contains("hidden")) {
            e.stopPropagation();
            closeModal();
        }
    });

    updateHeaderCountBadge();
    syncCurrentEntry();

    return {
        syncCurrentEntry,
        openModal,
        closeModal,
        isSaved: (text) => Boolean(findEntryByText(text)),
        getEntries: () => entries.slice()
    };
}