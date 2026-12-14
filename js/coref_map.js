const COREF_COLOR_COUNT = 6;

const ANTECEDENT_KIND_LABELS = {
    phrase: "",
    clause: "節の内容",
    sentence: "文全体の内容",
    implicit: "文脈から補完"
};

function normalizeSentenceText(text) {
    return String(text || "")
        .replace(/\u3000|\u00a0/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeForMatch(str) {
    return String(str || "")
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/[“”]/g, '"');
}

function buildCacheKey(sentences) {
    return sentences.map(normalizeSentenceText).filter(Boolean).join("\n");
}

function getColorIndex(groupId) {
    const num = Number(groupId);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return (Math.floor(num) - 1) % COREF_COLOR_COUNT;
}

function getCorefPositionKey(item) {
    if (!item || typeof item !== "object") {
        return { sentIdx: Number.POSITIVE_INFINITY, charStart: Number.POSITIVE_INFINITY };
    }
    const rawSent = Number(item.sentence_index);
    const rawStart = Number(item.char_start);
    return {
        sentIdx: Number.isFinite(rawSent) && rawSent >= 0 ? rawSent : Number.POSITIVE_INFINITY,
        charStart: Number.isFinite(rawStart) && rawStart >= 0 ? rawStart : Number.POSITIVE_INFINITY
    };
}

function compareCorefPosition(a, b) {
    const posA = getCorefPositionKey(a);
    const posB = getCorefPositionKey(b);
    if (posA.sentIdx !== posB.sentIdx) return posA.sentIdx - posB.sentIdx;
    return posA.charStart - posB.charStart;
}

function normalizeCorefDataByMentionOrder(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.groups)) {
        return data;
    }

    const prepared = data.groups.map((group, originalIndex) => {
        const sortedMentions = Array.isArray(group && group.mentions)
            ? group.mentions.slice().sort(compareCorefPosition)
            : [];
        const firstMention = sortedMentions.length > 0 ? sortedMentions[0] : null;
        return {
            group: {
                ...group,
                mentions: sortedMentions
            },
            firstMention,
            antecedent: group ? group.antecedent : null,
            originalIndex
        };
    });

    prepared.sort((a, b) => {
        const mentionDiff = compareCorefPosition(a.firstMention, b.firstMention);
        if (mentionDiff !== 0) return mentionDiff;
        const antDiff = compareCorefPosition(a.antecedent, b.antecedent);
        if (antDiff !== 0) return antDiff;
        return a.originalIndex - b.originalIndex;
    });

    return {
        ...data,
        groups: prepared.map((entry, idx) => ({
            ...entry.group,
            group_id: idx + 1
        }))
    };
}

function alignTokensToSentence(sentenceText, tokens) {
    if (!sentenceText || !Array.isArray(tokens) || tokens.length === 0) {
        return [];
    }

    const normText = normalizeForMatch(sentenceText);
    const aligned = [];
    let cursor = 0;

    tokens.forEach((tok) => {
        if (!tok || typeof tok.text !== "string" || !tok.text) return;
        const normTok = normalizeForMatch(tok.text);
        if (!normTok) return;

        let pos = normText.indexOf(normTok, cursor);
        if (pos === -1 && cursor > 0) {
            const lookBack = Math.max(0, cursor - 4);
            pos = normText.indexOf(normTok, lookBack);
        }
        if (pos === -1) return;

        const end = pos + normTok.length;
        aligned.push({
            id: tok.id,
            text: tok.text,
            pos: tok.pos || "",
            lower: normTok,
            start: pos,
            end
        });
        if (end > cursor) {
            cursor = end;
        }
    });

    return aligned;
}

function findTokenIdsByTextFallback(alignedNonPunct, targetText, occurrence = 1) {
    const cleaned = normalizeForMatch(targetText).trim();
    if (!cleaned || alignedNonPunct.length === 0) return [];

    const targetWords = cleaned
        .split(/[\s]+/)
        .map((w) => w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ""))
        .filter(Boolean);
    if (targetWords.length === 0) return [];

    const normTokenWords = alignedNonPunct.map((t) =>
        t.lower.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "")
    );

    const matches = [];
    const limit = normTokenWords.length - targetWords.length;
    for (let i = 0; i <= limit; i++) {
        let ok = true;
        for (let k = 0; k < targetWords.length; k++) {
            if (normTokenWords[i + k] !== targetWords[k]) {
                ok = false;
                break;
            }
        }
        if (ok) {
            matches.push(
                alignedNonPunct.slice(i, i + targetWords.length).map((t) => t.id)
            );
        }
    }

    if (matches.length === 0) return [];
    const occ = Number.isInteger(occurrence) && occurrence >= 1 ? occurrence : 1;
    return matches[Math.min(occ, matches.length) - 1];
}

function resolveSpanTokenIds(span, alignedTokens) {
    const nonPunct = alignedTokens.filter((t) => t.pos !== "PUNCT");
    if (nonPunct.length === 0) return [];

    const cStart = Number(span.char_start);
    const cEnd = Number(span.char_end);
    if (Number.isFinite(cStart) && Number.isFinite(cEnd) && cStart >= 0 && cEnd > cStart) {
        const overlapped = nonPunct
            .filter((t) => t.end > cStart && t.start < cEnd)
            .map((t) => t.id);
        if (overlapped.length > 0) {
            return overlapped;
        }
    }

    return findTokenIdsByTextFallback(nonPunct, span.text, span.occurrence);
}

function compareCorefSpanPriority(a, b, focusedGroupId) {
    if (focusedGroupId !== null) {
        const aFocused = a.groupId === focusedGroupId ? 1 : 0;
        const bFocused = b.groupId === focusedGroupId ? 1 : 0;
        if (aFocused !== bFocused) return bFocused - aFocused;
    }

    const aRoleScore = a.role === "mention" ? 2 : 1;
    const bRoleScore = b.role === "mention" ? 2 : 1;
    if (aRoleScore !== bRoleScore) return bRoleScore - aRoleScore;

    const aLen = a.length || 0;
    const bLen = b.length || 0;
    if (aLen !== bLen) return aLen - bLen;

    return a.groupId - b.groupId;
}

function buildNonOverlappingSegments(spans, textLength, focusedGroupId) {
    if (!Array.isArray(spans) || spans.length === 0 || textLength <= 0) {
        return [];
    }

    const validSpans = spans
        .map((s) => ({
            ...s,
            start: Math.max(0, Math.min(textLength, s.start)),
            end: Math.max(0, Math.min(textLength, s.end))
        }))
        .filter((s) => s.end > s.start);

    if (validSpans.length === 0) return [];

    const pointSet = new Set();
    validSpans.forEach((s) => {
        pointSet.add(s.start);
        pointSet.add(s.end);
    });
    const points = Array.from(pointSet).sort((a, b) => a - b);

    const rawSegments = [];
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        if (p1 <= p0) continue;

        const covering = validSpans.filter((s) => s.start <= p0 && s.end >= p1);
        if (covering.length === 0) continue;

        covering.sort((a, b) => compareCorefSpanPriority(a, b, focusedGroupId));
        rawSegments.push({
            start: p0,
            end: p1,
            span: covering[0]
        });
    }

    const merged = [];
    rawSegments.forEach((seg) => {
        const prev = merged[merged.length - 1];
        if (prev && prev.end === seg.start && prev.span === seg.span) {
            prev.end = seg.end;
        } else {
            merged.push(seg);
        }
    });

    const segsBySpan = new Map();
    merged.forEach((seg) => {
        if (!segsBySpan.has(seg.span)) {
            segsBySpan.set(seg.span, []);
        }
        segsBySpan.get(seg.span).push(seg);
    });

    segsBySpan.forEach((list) => {
        list.forEach((seg, idx) => {
            seg.showBadge = idx === 0;
            seg.contLeft = idx > 0;
            seg.contRight = idx < list.length - 1;
        });
    });

    return merged;
}

function buildCorefTooltip(span) {
    const numLabel = `[${span.groupId}]`;
    if (span.role === "mention") {
        const antSummary = span.antecedentText
            ? `"${span.antecedentText}"`
            : (span.antecedentJa || "");
        const jaPart =
            span.antecedentText && span.antecedentJa
                ? `（${span.antecedentJa}）`
                : "";
        return `${numLabel} 指示語 "${span.text}" → ${antSummary}${jaPart}`;
    }
    const jaPart = span.antecedentJa ? `（${span.antecedentJa}）` : "";
    return `${numLabel} 指示対象 "${span.text}"${jaPart}`;
}

export function initCorefMap(options = {}) {
    const toggleBtn = options.toggleBtn || document.getElementById("coref-toggle-btn");
    const paragraphToggleBtn =
        options.paragraphToggleBtn ||
        document.getElementById("paragraph-coref-toggle-btn");
    const chunkSlotEl =
        options.chunkSlotEl || document.getElementById("chunk-coref-slot");
    const paragraphSlotEl =
        options.paragraphSlotEl || document.getElementById("paragraph-coref-slot");
    const panelEl = options.panelEl || document.getElementById("coref-map-panel");
    const modelBadgeEl =
        options.modelBadgeEl || document.getElementById("coref-model-badge");
    const refreshBtn =
        options.refreshBtn || document.getElementById("coref-refresh-btn");
    const closeBtn = options.closeBtn || document.getElementById("coref-close-btn");
    const errorEl = options.errorEl || document.getElementById("coref-error");
    const loadingEl = options.loadingEl || document.getElementById("coref-loading");
    const listEl = options.listEl || document.getElementById("coref-list");
    const emptyEl = options.emptyEl || document.getElementById("coref-empty");
    const nonRefEl =
        options.nonRefEl || document.getElementById("coref-non-referential");

    const apiBaseUrl = String(options.apiBaseUrl || "").replace(/\/+$/, "");
    const getAuthToken =
        typeof options.getAuthToken === "function" ? options.getAuthToken : () => "";
    const onAuthError =
        typeof options.onAuthError === "function" ? options.onAuthError : () => { };
    const onServerOnline =
        typeof options.onServerOnline === "function" ? options.onServerOnline : () => { };
    const onPanelOpenChange =
        typeof options.onPanelOpenChange === "function"
            ? options.onPanelOpenChange
            : () => { };
    const onJumpToSentence =
        typeof options.onJumpToSentence === "function"
            ? options.onJumpToSentence
            : () => { };
    const getChunksContainer =
        typeof options.getChunksContainer === "function"
            ? options.getChunksContainer
            : () => document.getElementById("en-chunks");
    const getPreviewContainer =
        typeof options.getPreviewContainer === "function"
            ? options.getPreviewContainer
            : () => document.getElementById("paragraph-preview-content");
    const canHighlightChunks =
        typeof options.canHighlightChunks === "function"
            ? options.canHighlightChunks
            : () => true;

    const corefCache = new Map();

    let currentSentences = [];
    let currentCacheKey = "";
    let currentSentenceIndex = 0;
    let currentTokens = [];
    let currentData = null;

    let isPanelOpen = false;
    let panelHost = "chunk";
    let isLoading = false;
    let focusedGroupId = null;
    let abortController = null;
    let configuredModel = "";
    const collapseTimers = new WeakMap();
    const flipCleanups = new WeakMap();

    function syncModelBadge() {
        if (!modelBadgeEl) return;
        const usedModel =
            currentData && typeof currentData.model === "string"
                ? currentData.model.trim()
                : "";
        const modelName = usedModel || configuredModel;
        if (modelName) {
            modelBadgeEl.textContent = modelName;
            modelBadgeEl.classList.remove("hidden");
        } else {
            modelBadgeEl.textContent = "";
            modelBadgeEl.classList.add("hidden");
        }
    }

    function setConfiguredModel(modelName) {
        configuredModel = typeof modelName === "string" ? modelName.trim() : "";
        syncModelBadge();
    }

    function setSmoothCollapseOpen(collapseEl, open, opts = {}) {
        if (!collapseEl) return;
        const nextOpen = Boolean(open);
        const prefersReducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const animate = opts.animate !== false && !prefersReducedMotion;

        const prev = collapseTimers.get(collapseEl);
        if (prev) {
            clearTimeout(prev.timerId);
            if (prev.onTransitionEnd) {
                collapseEl.removeEventListener("transitionend", prev.onTransitionEnd);
            }
            collapseTimers.delete(collapseEl);
        }

        if (nextOpen) {
            collapseEl.setAttribute("aria-hidden", "false");
            collapseEl.classList.remove("hidden");
            if (animate) {
                void collapseEl.offsetHeight;
            }
            collapseEl.classList.add("is-open");
            return;
        }

        collapseEl.setAttribute("aria-hidden", "true");
        if (!animate || collapseEl.classList.contains("hidden")) {
            collapseEl.classList.remove("is-open");
            collapseEl.classList.add("hidden");
            return;
        }

        collapseEl.classList.remove("is-open");

        const finishClose = () => {
            const current = collapseTimers.get(collapseEl);
            if (current) {
                clearTimeout(current.timerId);
                if (current.onTransitionEnd) {
                    collapseEl.removeEventListener("transitionend", current.onTransitionEnd);
                }
                collapseTimers.delete(collapseEl);
            }
            if (!collapseEl.classList.contains("is-open")) {
                collapseEl.classList.add("hidden");
            }
        };

        const onTransitionEnd = (e) => {
            if (e.target === collapseEl && e.propertyName === "grid-template-rows") {
                finishClose();
            }
        };
        collapseEl.addEventListener("transitionend", onTransitionEnd);
        const timerId = setTimeout(finishClose, 340);
        collapseTimers.set(collapseEl, { timerId, onTransitionEnd });
    }

    function resolveEffectiveHost(requestedHost) {
        if (
            requestedHost === "paragraph" &&
            paragraphSlotEl &&
            currentSentences.length >= 2
        ) {
            return "paragraph";
        }
        return "chunk";
    }

    function mountPanelToHost(host) {
        if (!panelEl) return;
        const effectiveHost = resolveEffectiveHost(host);
        panelHost = effectiveHost;
        const targetSlot =
            effectiveHost === "paragraph" ? paragraphSlotEl : chunkSlotEl;
        if (targetSlot && panelEl.parentNode !== targetSlot) {
            targetSlot.appendChild(panelEl);
        }
    }

    function abortActiveRequest() {
        if (abortController) {
            abortController.abort();
            abortController = null;
        }
        isLoading = false;
    }

    function showError(message) {
        if (!errorEl) return;
        errorEl.textContent = message;
        errorEl.classList.remove("hidden");
    }

    function clearError() {
        if (!errorEl) return;
        errorEl.textContent = "";
        errorEl.classList.add("hidden");
    }

    function setLoadingVisible(visible) {
        isLoading = Boolean(visible);
        if (loadingEl) {
            loadingEl.classList.toggle("hidden", !isLoading);
        }
        if (refreshBtn) {
            refreshBtn.disabled = isLoading || currentSentences.length === 0;
        }
    }

    function clearChunkHighlights() {
        const chunksContainer = getChunksContainer();
        if (!chunksContainer) return;
        chunksContainer.classList.remove("has-coref-focus");

        const modifiedParents = new Set();
        chunksContainer.querySelectorAll(".coref-chunk-span").forEach((span) => {
            const parent = span.parentNode;
            if (!parent) return;
            while (span.firstChild) {
                parent.insertBefore(span.firstChild, span);
            }
            parent.removeChild(span);
            modifiedParents.add(parent);
        });
        modifiedParents.forEach((parent) => {
            if (typeof parent.normalize === "function") {
                parent.normalize();
            }
        });

        chunksContainer.querySelectorAll(".coref-token").forEach((el) => {
            el.classList.remove(
                "coref-token",
                "is-coref-mention",
                "is-coref-antecedent",
                "is-coref-focused",
                "is-coref-cont-left",
                "is-coref-cont-right"
            );
            for (let i = 0; i < COREF_COLOR_COUNT; i++) {
                el.classList.remove(`coref-color-${i}`);
            }
            delete el.dataset.corefGroupId;
            delete el.dataset.corefRole;
            delete el.dataset.corefBadge;
            el.removeAttribute("title");
        });
    }

    function clearPreviewHighlights() {
        const previewContainer = getPreviewContainer();
        if (!previewContainer) return;
        previewContainer.classList.remove("has-coref-focus");

        const modifiedParents = new Set();
        previewContainer.querySelectorAll(".coref-preview-span").forEach((span) => {
            const parent = span.parentNode;
            if (!parent) return;
            while (span.firstChild) {
                parent.insertBefore(span.firstChild, span);
            }
            parent.removeChild(span);
            modifiedParents.add(parent);
        });

        const splitNodes = Array.from(
            previewContainer.querySelectorAll('[data-coref-split-cont="1"]')
        ).reverse();
        splitNodes.forEach((el) => {
            const prev = el.previousSibling;
            const parent = el.parentNode;
            if (
                prev &&
                prev.nodeType === Node.ELEMENT_NODE &&
                prev.tagName === el.tagName &&
                prev.className === el.className
            ) {
                while (el.firstChild) {
                    prev.appendChild(el.firstChild);
                }
                if (parent) {
                    parent.removeChild(el);
                    modifiedParents.add(parent);
                }
                modifiedParents.add(prev);
            } else {
                delete el.dataset.corefSplitCont;
            }
        });

        modifiedParents.forEach((parent) => {
            if (typeof parent.normalize === "function") {
                parent.normalize();
            }
        });
    }

    function clearAllHighlights() {
        clearChunkHighlights();
        clearPreviewHighlights();
    }

    function collectSpansForSentence(sentenceIndex) {
        if (!currentData || !Array.isArray(currentData.groups)) return [];
        const spans = [];

        currentData.groups.forEach((group) => {
            const groupId = group.group_id;
            const colorIndex = getColorIndex(groupId);
            const ant = group.antecedent || {};
            const antText = ant.text || "";
            const antJa = ant.japanese || "";

            if (
                ant.sentence_index === sentenceIndex &&
                ant.kind !== "implicit" &&
                antText &&
                Number.isFinite(Number(ant.char_start)) &&
                Number.isFinite(Number(ant.char_end)) &&
                ant.char_start >= 0 &&
                ant.char_end > ant.char_start
            ) {
                spans.push({
                    groupId,
                    colorIndex,
                    role: "antecedent",
                    text: antText,
                    occurrence: ant.occurrence || 1,
                    char_start: ant.char_start,
                    char_end: ant.char_end,
                    start: ant.char_start,
                    end: ant.char_end,
                    length: ant.char_end - ant.char_start,
                    antecedentText: antText,
                    antecedentJa: antJa
                });
            }

            const mentions = Array.isArray(group.mentions) ? group.mentions : [];
            mentions.forEach((m) => {
                if (m.sentence_index !== sentenceIndex) return;
                if (
                    !m.text ||
                    !Number.isFinite(Number(m.char_start)) ||
                    !Number.isFinite(Number(m.char_end)) ||
                    m.char_start < 0 ||
                    m.char_end <= m.char_start
                ) {
                    return;
                }
                spans.push({
                    groupId,
                    colorIndex,
                    role: "mention",
                    text: m.text,
                    occurrence: m.occurrence || 1,
                    char_start: m.char_start,
                    char_end: m.char_end,
                    start: m.char_start,
                    end: m.char_end,
                    length: m.char_end - m.char_start,
                    antecedentText: antText,
                    antecedentJa: antJa
                });
            });
        });

        return spans;
    }

    function applyChunkHighlights() {
        clearChunkHighlights();
        if (!isPanelOpen || !currentData || !canHighlightChunks()) return;

        const chunksContainer = getChunksContainer();
        if (!chunksContainer) return;

        const sentenceText = currentSentences[currentSentenceIndex] || "";
        const spans = collectSpansForSentence(currentSentenceIndex);
        if (spans.length === 0) return;

        const alignedTokens = alignTokensToSentence(sentenceText, currentTokens);
        if (alignedTokens.length === 0) return;

        const tokenCandidates = new Map();
        spans.forEach((span) => {
            const tokenIds = resolveSpanTokenIds(span, alignedTokens);
            if (tokenIds.length === 0) return;
            const entry = {
                ...span,
                tokenIds,
                length: tokenIds.length
            };
            tokenIds.forEach((tid) => {
                if (!tokenCandidates.has(tid)) {
                    tokenCandidates.set(tid, []);
                }
                tokenCandidates.get(tid).push(entry);
            });
        });

        if (tokenCandidates.size === 0) return;

        const tokenWinner = new Map();
        const firstWonTokenBySpan = new Map();
        const lastWonTokenBySpan = new Map();

        const sortedTokenIds = Array.from(tokenCandidates.keys()).sort((a, b) => a - b);
        sortedTokenIds.forEach((tid) => {
            const list = tokenCandidates.get(tid);
            list.sort((a, b) => compareCorefSpanPriority(a, b, focusedGroupId));
            const winner = list[0];
            tokenWinner.set(tid, winner);
            if (!firstWonTokenBySpan.has(winner)) {
                firstWonTokenBySpan.set(winner, tid);
            }
            lastWonTokenBySpan.set(winner, tid);
        });

        chunksContainer.classList.toggle("has-coref-focus", focusedGroupId !== null);

        const parentSet = new Set();
        chunksContainer.querySelectorAll(".speech-word[data-token-id]").forEach((el) => {
            const tid = Number(el.dataset.tokenId);
            if (tokenWinner.has(tid) && el.parentNode) {
                parentSet.add(el.parentNode);
            }
        });

        parentSet.forEach((parent) => {
            const nodes = Array.from(parent.childNodes);
            const runs = [];
            let currentRun = null;

            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                const isWordEl =
                    node.nodeType === Node.ELEMENT_NODE &&
                    node.classList &&
                    node.classList.contains("speech-word") &&
                    node.dataset &&
                    node.dataset.tokenId !== undefined;

                if (isWordEl) {
                    const tid = Number(node.dataset.tokenId);
                    const winner = tokenWinner.get(tid);
                    if (winner) {
                        if (currentRun && currentRun.winner === winner) {
                            currentRun.endIdx = i;
                            currentRun.tokenIds.push(tid);
                        } else {
                            if (currentRun) runs.push(currentRun);
                            currentRun = {
                                winner,
                                startIdx: i,
                                endIdx: i,
                                tokenIds: [tid]
                            };
                        }
                    } else if (currentRun) {
                        runs.push(currentRun);
                        currentRun = null;
                    }
                } else if (node.nodeType === Node.TEXT_NODE) {
                    continue;
                } else if (currentRun) {
                    runs.push(currentRun);
                    currentRun = null;
                }
            }
            if (currentRun) {
                runs.push(currentRun);
            }

            runs.forEach((run) => {
                const startNode = nodes[run.startIdx];
                if (!startNode || startNode.parentNode !== parent) return;

                const wrapEl = document.createElement("span");
                const winner = run.winner;
                const firstTid = firstWonTokenBySpan.get(winner);
                const lastTid = lastWonTokenBySpan.get(winner);
                const runMinTid = Math.min(...run.tokenIds);
                const runMaxTid = Math.max(...run.tokenIds);
                const isContLeft = Number.isInteger(firstTid) && runMinTid > firstTid;
                const isContRight = Number.isInteger(lastTid) && runMaxTid < lastTid;
                wrapEl.className = [
                    "coref-token",
                    "coref-chunk-span",
                    `coref-color-${winner.colorIndex}`,
                    winner.role === "mention" ? "is-coref-mention" : "is-coref-antecedent",
                    focusedGroupId !== null && winner.groupId === focusedGroupId
                        ? "is-coref-focused"
                        : "",
                    isContLeft ? "is-coref-cont-left" : "",
                    isContRight ? "is-coref-cont-right" : ""
                ]
                    .filter(Boolean)
                    .join(" ");
                wrapEl.dataset.corefGroupId = String(winner.groupId);
                wrapEl.dataset.corefRole = winner.role;
                if (run.tokenIds.includes(firstTid)) {
                    wrapEl.dataset.corefBadge = String(winner.groupId);
                }
                wrapEl.title = buildCorefTooltip(winner);

                parent.insertBefore(wrapEl, startNode);
                for (let k = run.startIdx; k <= run.endIdx; k++) {
                    wrapEl.appendChild(nodes[k]);
                }
            });
        });
    }

    function splitNodeAtCharOffset(node, offset) {
        if (!node || !node.parentNode) return;
        const textLen = (node.textContent || "").length;
        if (offset <= 0 || offset >= textLen) return;

        if (node.nodeType === Node.TEXT_NODE) {
            node.splitText(offset);
            return;
        }

        if (node.nodeType === Node.ELEMENT_NODE) {
            const rightClone = node.cloneNode(false);
            rightClone.dataset.corefSplitCont = "1";
            node.parentNode.insertBefore(rightClone, node.nextSibling);

            let acc = 0;
            const children = Array.from(node.childNodes);
            for (let i = 0; i < children.length; i++) {
                const child = children[i];
                const childLen = (child.textContent || "").length;
                if (acc >= offset) {
                    rightClone.appendChild(child);
                } else if (acc + childLen > offset) {
                    splitNodeAtCharOffset(child, offset - acc);
                    if (child.nextSibling) {
                        rightClone.appendChild(child.nextSibling);
                    }
                }
                acc += childLen;
            }
        }
    }

    function getDirectSentenceNodeRanges(sentSpanEl) {
        const ranges = [];
        let cursor = 0;
        Array.from(sentSpanEl.childNodes).forEach((node) => {
            if (
                node.nodeType === Node.ELEMENT_NODE &&
                node.classList &&
                node.classList.contains("paragraph-preview-num")
            ) {
                return;
            }
            const len = (node.textContent || "").length;
            if (len === 0) return;
            ranges.push({
                node,
                start: cursor,
                end: cursor + len
            });
            cursor += len;
        });
        return { ranges, totalLength: cursor };
    }

    function wrapSentenceElementWithCorefSegments(sentSpanEl, sentenceText, segments) {
        if (!sentSpanEl || !Array.isArray(segments) || segments.length === 0) return;

        const initial = getDirectSentenceNodeRanges(sentSpanEl);
        if (initial.ranges.length === 0 || initial.totalLength !== sentenceText.length) {
            return;
        }

        const boundarySet = new Set();
        segments.forEach((seg) => {
            if (seg.start > 0 && seg.start < sentenceText.length) {
                boundarySet.add(seg.start);
            }
            if (seg.end > 0 && seg.end < sentenceText.length) {
                boundarySet.add(seg.end);
            }
        });

        const sortedBoundaries = Array.from(boundarySet).sort((a, b) => a - b);
        sortedBoundaries.forEach((boundary) => {
            const { ranges } = getDirectSentenceNodeRanges(sentSpanEl);
            const target = ranges.find(
                (entry) => entry.start < boundary && boundary < entry.end
            );
            if (target) {
                splitNodeAtCharOffset(target.node, boundary - target.start);
            }
        });

        const finalInfo = getDirectSentenceNodeRanges(sentSpanEl);
        if (finalInfo.totalLength !== sentenceText.length) return;

        const segmentTargets = segments.map((seg) => ({
            seg,
            nodes: finalInfo.ranges
                .filter((entry) => entry.start >= seg.start && entry.end <= seg.end)
                .map((entry) => entry.node)
        }));

        segmentTargets.forEach(({ seg, nodes }) => {
            if (nodes.length === 0) return;
            const firstNode = nodes[0];
            if (!firstNode || firstNode.parentNode !== sentSpanEl) return;

            const spanInfo = seg.span;
            const wrapEl = document.createElement("span");
            wrapEl.className = [
                "coref-preview-span",
                `coref-color-${spanInfo.colorIndex}`,
                spanInfo.role === "mention" ? "is-coref-mention" : "is-coref-antecedent",
                focusedGroupId !== null && spanInfo.groupId === focusedGroupId
                    ? "is-coref-focused"
                    : "",
                seg.contLeft ? "is-coref-cont-left" : "",
                seg.contRight ? "is-coref-cont-right" : ""
            ]
                .filter(Boolean)
                .join(" ");
            wrapEl.dataset.corefGroupId = String(spanInfo.groupId);
            wrapEl.dataset.corefRole = spanInfo.role;
            if (seg.showBadge) {
                wrapEl.dataset.corefBadge = String(spanInfo.groupId);
            }
            wrapEl.title = buildCorefTooltip(spanInfo);

            sentSpanEl.insertBefore(wrapEl, firstNode);
            nodes.forEach((node) => {
                wrapEl.appendChild(node);
            });
        });
    }

    function applyPreviewHighlights() {
        clearPreviewHighlights();
        if (!isPanelOpen || !currentData || currentSentences.length < 2) return;

        const previewContainer = getPreviewContainer();
        if (!previewContainer) return;

        previewContainer.classList.toggle("has-coref-focus", focusedGroupId !== null);

        previewContainer
            .querySelectorAll(".paragraph-preview-sentence[data-index]")
            .forEach((sentSpanEl) => {
                const sIdx = Number(sentSpanEl.dataset.index);
                if (!Number.isInteger(sIdx) || sIdx < 0 || sIdx >= currentSentences.length) {
                    return;
                }
                const sentenceText = currentSentences[sIdx] || "";
                const spans = collectSpansForSentence(sIdx);
                if (spans.length === 0) return;

                const segments = buildNonOverlappingSegments(
                    spans,
                    sentenceText.length,
                    focusedGroupId
                );
                wrapSentenceElementWithCorefSegments(sentSpanEl, sentenceText, segments);
            });
    }

    function syncFocusClassesInPanel() {
        if (!listEl) return;
        listEl.classList.toggle("has-coref-focus", focusedGroupId !== null);
        listEl.querySelectorAll(".coref-item[data-coref-group-id]").forEach((li) => {
            const gid = Number(li.dataset.corefGroupId);
            const isFocused = focusedGroupId !== null && gid === focusedGroupId;
            li.classList.toggle("is-coref-focused", isFocused);
            li.setAttribute("aria-pressed", String(isFocused));
        });
    }

    function reorderPanelItemsByFocus(targetGroupId, opts = {}) {
        if (!listEl || listEl.classList.contains("hidden")) return;
        const items = Array.from(listEl.children).filter(
            (el) =>
                el.classList &&
                el.classList.contains("coref-item") &&
                el.dataset &&
                el.dataset.corefGroupId !== undefined
        );
        if (items.length <= 1) return;

        const compareOrder = (a, b) =>
            (Number(a.dataset.corefOrder) || 0) -
            (Number(b.dataset.corefOrder) || 0);

        let nextOrder;
        if (targetGroupId !== null) {
            const matched = items
                .filter((li) => Number(li.dataset.corefGroupId) === targetGroupId)
                .sort(compareOrder);
            const others = items
                .filter((li) => Number(li.dataset.corefGroupId) !== targetGroupId)
                .sort(compareOrder);
            nextOrder = matched.length > 0 ? [...matched, ...others] : items.slice().sort(compareOrder);
        } else {
            nextOrder = items.slice().sort(compareOrder);
        }

        const orderChanged = nextOrder.some((li, idx) => li !== items[idx]);
        if (!orderChanged) return;

        const prefersReducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const animate = opts.animate !== false && !prefersReducedMotion;

        const firstRects = new Map();
        items.forEach((li) => {
            if (animate) {
                firstRects.set(li, li.getBoundingClientRect());
            }
            const prevCleanup = flipCleanups.get(li);
            if (prevCleanup) {
                prevCleanup();
            }
        });

        const frag = document.createDocumentFragment();
        nextOrder.forEach((li) => frag.appendChild(li));
        listEl.appendChild(frag);

        if (!animate) return;

        const movedItems = [];
        nextOrder.forEach((li) => {
            const firstRect = firstRects.get(li);
            if (!firstRect) return;
            const lastRect = li.getBoundingClientRect();
            const dx = firstRect.left - lastRect.left;
            const dy = firstRect.top - lastRect.top;
            if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

            const isPromoted =
                targetGroupId !== null &&
                Number(li.dataset.corefGroupId) === targetGroupId;
            li.style.transition = "none";
            li.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
            li.style.willChange = "transform";
            li.style.position = "relative";
            li.style.zIndex = isPromoted ? "2" : "1";
            movedItems.push(li);
        });

        if (movedItems.length === 0) return;

        void listEl.offsetHeight;

        movedItems.forEach((li) => {
            const cleanup = () => {
                clearTimeout(timerId);
                li.removeEventListener("transitionend", onTransitionEnd);
                li.style.transition = "";
                li.style.transform = "";
                li.style.willChange = "";
                li.style.position = "";
                li.style.zIndex = "";
                if (flipCleanups.get(li) === cleanup) {
                    flipCleanups.delete(li);
                }
            };
            const onTransitionEnd = (e) => {
                if (e.target === li && e.propertyName === "transform") {
                    cleanup();
                }
            };
            li.addEventListener("transitionend", onTransitionEnd);
            const timerId = setTimeout(cleanup, 400);
            flipCleanups.set(li, cleanup);

            li.style.transition =
                "transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease";
            li.style.transform = "translate3d(0, 0, 0)";
        });
    }

    function setFocusedGroup(groupId, options = {}) {
        const nextId =
            Number.isInteger(Number(groupId)) && Number(groupId) > 0
                ? Number(groupId)
                : null;
        if (options.toggle && focusedGroupId === nextId) {
            focusedGroupId = null;
        } else {
            focusedGroupId = nextId;
        }
        syncFocusClassesInPanel();
        if (options.movePanelItemToTop) {
            reorderPanelItemsByFocus(focusedGroupId, { animate: true });
        }
        applyChunkHighlights();
        applyPreviewHighlights();
    }

    function createSentenceJumpButton(targetSentIndex, labelText, groupId) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "coref-sent-link-btn";
        btn.textContent = labelText;
        btn.title = `${targetSentIndex + 1}文目へ切り替えて該当箇所を確認`;
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            focusedGroupId = groupId;
            onJumpToSentence(targetSentIndex, { groupId });
        });
        return btn;
    }

    function renderPanelBody() {
        if (!panelEl) return;

        if (!currentData) {
            syncModelBadge();
            if (listEl) {
                listEl.innerHTML = "";
                listEl.classList.add("hidden");
            }
            if (emptyEl) emptyEl.classList.add("hidden");
            if (nonRefEl) {
                nonRefEl.innerHTML = "";
                nonRefEl.classList.add("hidden");
            }
            return;
        }

        const groups = Array.isArray(currentData.groups) ? currentData.groups : [];
        const isMultiSentence = currentSentences.length >= 2;
        const isParagraphScope = panelHost === "paragraph" && isMultiSentence;
        const nonRefs = Array.isArray(currentData.non_referential)
            ? isParagraphScope
                ? currentData.non_referential.slice()
                : currentData.non_referential.filter(
                    (item) => item.sentence_index === currentSentenceIndex
                )
            : [];

        syncModelBadge();

        const currentMentions = [];
        const outgoingAntecedentGroups = [];

        groups.forEach((group) => {
            const mentions = Array.isArray(group.mentions) ? group.mentions : [];
            if (isParagraphScope) {
                mentions.forEach((m) => {
                    currentMentions.push({ group, mention: m });
                });
                return;
            }
            const inCurrent = mentions.filter(
                (m) => m.sentence_index === currentSentenceIndex
            );
            if (inCurrent.length > 0) {
                inCurrent.forEach((m) => {
                    currentMentions.push({ group, mention: m });
                });
            } else if (
                group.antecedent &&
                group.antecedent.sentence_index === currentSentenceIndex
            ) {
                outgoingAntecedentGroups.push(group);
            }
        });

        currentMentions.sort(
            (a, b) =>
                (a.mention.sentence_index || 0) - (b.mention.sentence_index || 0) ||
                (a.mention.char_start || 0) - (b.mention.char_start || 0)
        );

        const visibleGroupIds = new Set([
            ...currentMentions.map((item) => item.group.group_id),
            ...outgoingAntecedentGroups.map((grp) => grp.group_id)
        ]);
        if (focusedGroupId !== null && !visibleGroupIds.has(focusedGroupId)) {
            focusedGroupId = null;
        }

        if (listEl) {
            listEl.innerHTML = "";
        }

        const hasListItems =
            currentMentions.length > 0 || outgoingAntecedentGroups.length > 0;

        if (hasListItems && listEl) {
            if (emptyEl) emptyEl.classList.add("hidden");
            let itemOrder = 0;

            currentMentions.forEach(({ group, mention }) => {
                const groupId = group.group_id;
                const colorIdx = getColorIndex(groupId);
                const ant = group.antecedent || {};

                const li = document.createElement("li");
                li.className = `coref-item coref-color-${colorIdx}`;
                li.dataset.corefGroupId = String(groupId);
                li.dataset.corefOrder = String(itemOrder++);
                li.setAttribute("role", "button");
                li.setAttribute("tabindex", "0");
                li.setAttribute("aria-pressed", String(focusedGroupId === groupId));

                const mainRow = document.createElement("div");
                mainRow.className = "coref-item-main";

                const badge = document.createElement("span");
                badge.className = "coref-group-badge";
                badge.textContent = String(groupId);
                mainRow.appendChild(badge);

                if (isParagraphScope && Number.isInteger(mention.sentence_index)) {
                    mainRow.appendChild(
                        createSentenceJumpButton(
                            mention.sentence_index,
                            `${mention.sentence_index + 1}文目`,
                            groupId
                        )
                    );
                }

                const mentionPill = document.createElement("span");
                mentionPill.className = "coref-mention-pill";
                mentionPill.textContent = mention.text;
                mainRow.appendChild(mentionPill);

                const arrow = document.createElement("span");
                arrow.className = "coref-arrow";
                arrow.setAttribute("aria-hidden", "true");
                arrow.textContent = "→";
                mainRow.appendChild(arrow);

                const antBox = document.createElement("div");
                antBox.className = "coref-antecedent-box";

                const showAntSentBtn = isParagraphScope
                    ? Number.isInteger(ant.sentence_index) &&
                      ant.sentence_index !== mention.sentence_index
                    : isMultiSentence && ant.sentence_index !== currentSentenceIndex;
                if (showAntSentBtn) {
                    antBox.appendChild(
                        createSentenceJumpButton(
                            ant.sentence_index,
                            `${ant.sentence_index + 1}文目`,
                            groupId
                        )
                    );
                }

                const kindLabel = ANTECEDENT_KIND_LABELS[ant.kind] || "";
                if (kindLabel) {
                    const kindSpan = document.createElement("span");
                    kindSpan.className = "coref-antecedent-kind";
                    kindSpan.textContent = kindLabel;
                    antBox.appendChild(kindSpan);
                }

                if (ant.text) {
                    const antTextSpan = document.createElement("span");
                    antTextSpan.className = "coref-antecedent-text";
                    antTextSpan.textContent = ant.text;
                    antBox.appendChild(antTextSpan);
                }

                if (ant.japanese) {
                    const jaSpan = document.createElement("span");
                    jaSpan.className = "coref-antecedent-ja";
                    jaSpan.textContent = ant.text ? `（${ant.japanese}）` : ant.japanese;
                    antBox.appendChild(jaSpan);
                }

                mainRow.appendChild(antBox);
                li.appendChild(mainRow);

                if (mention.explanation) {
                    const expP = document.createElement("p");
                    expP.className = "coref-item-explanation";
                    expP.textContent = mention.explanation;
                    li.appendChild(expP);
                }

                const handleSelect = () => {
                    setFocusedGroup(groupId, { toggle: true });
                };
                li.addEventListener("click", handleSelect);
                li.addEventListener("keydown", (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelect();
                    }
                });

                listEl.appendChild(li);
            });

            outgoingAntecedentGroups.forEach((group) => {
                const groupId = group.group_id;
                const colorIdx = getColorIndex(groupId);
                const ant = group.antecedent || {};
                const mentions = Array.isArray(group.mentions) ? group.mentions : [];

                const li = document.createElement("li");
                li.className = `coref-item coref-color-${colorIdx}`;
                li.dataset.corefGroupId = String(groupId);
                li.dataset.corefOrder = String(itemOrder++);
                li.setAttribute("role", "button");
                li.setAttribute("tabindex", "0");
                li.setAttribute("aria-pressed", String(focusedGroupId === groupId));

                const mainRow = document.createElement("div");
                mainRow.className = "coref-item-main";

                const badge = document.createElement("span");
                badge.className = "coref-group-badge";
                badge.textContent = String(groupId);
                mainRow.appendChild(badge);

                const antBox = document.createElement("div");
                antBox.className = "coref-antecedent-box";

                const kindSpan = document.createElement("span");
                kindSpan.className = "coref-antecedent-kind";
                kindSpan.textContent = "指示対象";
                antBox.appendChild(kindSpan);

                if (ant.text) {
                    const antTextSpan = document.createElement("span");
                    antTextSpan.className = "coref-antecedent-text";
                    antTextSpan.textContent = ant.text;
                    antBox.appendChild(antTextSpan);
                }

                if (ant.japanese) {
                    const jaSpan = document.createElement("span");
                    jaSpan.className = "coref-antecedent-ja";
                    jaSpan.textContent = ant.text ? `（${ant.japanese}）` : ant.japanese;
                    antBox.appendChild(jaSpan);
                }

                const arrow = document.createElement("span");
                arrow.className = "coref-arrow";
                arrow.setAttribute("aria-hidden", "true");
                arrow.textContent = "←";
                antBox.appendChild(arrow);

                const seenRefTargets = new Set();
                mentions.forEach((m) => {
                    const key = `${m.sentence_index}:${m.text}`;
                    if (seenRefTargets.has(key)) return;
                    seenRefTargets.add(key);
                    antBox.appendChild(
                        createSentenceJumpButton(
                            m.sentence_index,
                            `${m.sentence_index + 1}文目の "${m.text}"`,
                            groupId
                        )
                    );
                });

                mainRow.appendChild(antBox);
                li.appendChild(mainRow);

                const handleSelect = () => {
                    setFocusedGroup(groupId, { toggle: true });
                };
                li.addEventListener("click", handleSelect);
                li.addEventListener("keydown", (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelect();
                    }
                });

                listEl.appendChild(li);
            });

            listEl.classList.remove("hidden");
            syncFocusClassesInPanel();
        } else {
            if (listEl) listEl.classList.add("hidden");
            if (emptyEl) {
                emptyEl.textContent = isParagraphScope
                    ? "このパラグラフには照応関係のある指示語・代名詞は見つかりませんでした。"
                    : isMultiSentence
                        ? "この文には他の語句を指す指示語・代名詞や参照される指示対象は見つかりませんでした。"
                        : "この文には照応関係のある指示語・代名詞は見つかりませんでした。";
                emptyEl.classList.remove("hidden");
            }
        }

        if (nonRefEl) {
            nonRefEl.innerHTML = "";
            if (nonRefs.length > 0) {
                const toggleBtn = document.createElement("button");
                toggleBtn.type = "button";
                toggleBtn.className = "coref-non-ref-toggle-btn";
                toggleBtn.setAttribute("aria-expanded", "false");
                toggleBtn.innerHTML = `
                    <span class="coref-non-ref-title">照応対象外（形式主語・強調構文・存在構文など）</span>
                    <svg class="coref-non-ref-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polyline points="6 9 12 15 18 9"></polyline>
                    </svg>
                `;

                const listCollapse = document.createElement("div");
                listCollapse.className = "smooth-collapse coref-non-ref-collapse hidden";
                listCollapse.setAttribute("aria-hidden", "true");

                const listCollapseInner = document.createElement("div");
                listCollapseInner.className = "smooth-collapse-inner";

                const wrapDiv = document.createElement("div");
                wrapDiv.className = "coref-non-ref-list smooth-collapse-content";
                nonRefs.forEach((item) => {
                    const chip = document.createElement("span");
                    chip.className = "coref-non-ref-item";

                    const wordSpan = document.createElement("span");
                    wordSpan.className = "coref-non-ref-word";
                    wordSpan.textContent =
                        isParagraphScope && Number.isInteger(item.sentence_index)
                            ? `${item.sentence_index + 1}文目 ${item.text}`
                            : item.text;

                    const reasonSpan = document.createElement("span");
                    reasonSpan.className = "coref-non-ref-reason";
                    reasonSpan.textContent = item.reason;

                    chip.appendChild(wordSpan);
                    chip.appendChild(reasonSpan);
                    wrapDiv.appendChild(chip);
                });

                listCollapseInner.appendChild(wrapDiv);
                listCollapse.appendChild(listCollapseInner);

                toggleBtn.addEventListener("click", () => {
                    const nextOpen = !listCollapse.classList.contains("is-open");
                    toggleBtn.setAttribute("aria-expanded", String(nextOpen));
                    setSmoothCollapseOpen(listCollapse, nextOpen, { animate: true });
                });

                nonRefEl.appendChild(toggleBtn);
                nonRefEl.appendChild(listCollapse);
                nonRefEl.classList.remove("hidden");
            } else {
                nonRefEl.classList.add("hidden");
            }
        }
    }

    function syncToggleButtonUi() {
        const isChunkActive = isPanelOpen && panelHost === "chunk";
        const isParagraphActive = isPanelOpen && panelHost === "paragraph";
        if (toggleBtn) {
            toggleBtn.classList.toggle("is-active", isChunkActive);
            toggleBtn.setAttribute("aria-pressed", String(isChunkActive));
        }
        if (paragraphToggleBtn) {
            paragraphToggleBtn.classList.toggle("is-active", isParagraphActive);
            paragraphToggleBtn.setAttribute("aria-pressed", String(isParagraphActive));
        }
    }

    async function fetchCoreference({ forceRefresh = false } = {}) {
        if (currentSentences.length === 0) return;

        const cacheKey = currentCacheKey;
        if (!forceRefresh && corefCache.has(cacheKey)) {
            currentData = corefCache.get(cacheKey);
            clearError();
            setLoadingVisible(false);
            renderPanelBody();
            applyChunkHighlights();
            applyPreviewHighlights();
            return;
        }

        const token = getAuthToken();
        if (!token) {
            onAuthError();
            return;
        }

        abortActiveRequest();
        const controller = new AbortController();
        abortController = controller;

        clearError();
        if (forceRefresh) {
            currentData = null;
            focusedGroupId = null;
            clearAllHighlights();
            renderPanelBody();
        }
        setLoadingVisible(true);

        try {
            const response = await fetch(`${apiBaseUrl}/analyze/english/coreference`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ sentences: currentSentences }),
                signal: controller.signal
            });

            if (response.status === 401 || response.status === 403) {
                onAuthError();
                throw new Error("パスワードが正しくありません。再度入力してください。");
            }

            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(
                    data.detail || `指示語照応の解析に失敗しました (Status: ${response.status})`
                );
            }

            onServerOnline();

            if (currentCacheKey !== cacheKey) {
                return;
            }

            const normalizedData = normalizeCorefDataByMentionOrder(data);
            corefCache.set(cacheKey, normalizedData);
            currentData = normalizedData;
            abortController = null;
            setLoadingVisible(false);

            if (isPanelOpen) {
                renderPanelBody();
                applyChunkHighlights();
                applyPreviewHighlights();
            }
        } catch (err) {
            if (err && err.name === "AbortError") {
                return;
            }
            if (currentCacheKey === cacheKey) {
                showError(
                    err.message ||
                    "指示語照応の解析に失敗しました。通信状況を確認して再度お試しください。"
                );
            }
        } finally {
            if (abortController === controller) {
                abortController = null;
                setLoadingVisible(false);
            }
        }
    }

    function setPanelOpen(open, options = {}) {
        const nextOpen = Boolean(open);
        const silent = Boolean(options && options.silent);
        const requestedHost =
            options && options.host ? options.host : panelHost;

        if (nextOpen && currentSentences.length === 0) {
            return;
        }

        if (nextOpen) {
            const wasOpen = isPanelOpen;
            const prevHost = panelHost;
            const nextHost = resolveEffectiveHost(requestedHost);
            const hostChanged = wasOpen && prevHost !== nextHost;
            if (hostChanged && panelEl) {
                setSmoothCollapseOpen(panelEl, false, { animate: false });
            }
            mountPanelToHost(requestedHost);
            isPanelOpen = true;
            if (panelEl) {
                setSmoothCollapseOpen(panelEl, true, { animate: !silent });
            }
            syncToggleButtonUi();
            if ((!wasOpen || prevHost !== panelHost) && !silent) {
                onPanelOpenChange(true, { host: panelHost });
            }
            if (
                hostChanged &&
                !(options && options.forceRefresh)
            ) {
                if (currentData) {
                    renderPanelBody();
                    applyChunkHighlights();
                    applyPreviewHighlights();
                } else if (!isLoading) {
                    fetchCoreference({ forceRefresh: false });
                }
            } else {
                fetchCoreference({ forceRefresh: Boolean(options && options.forceRefresh) });
            }
        } else {
            const wasOpen = isPanelOpen;
            const prevHost = panelHost;
            abortActiveRequest();
            setLoadingVisible(false);
            isPanelOpen = false;
            focusedGroupId = null;
            if (panelEl) {
                setSmoothCollapseOpen(panelEl, false, { animate: !silent });
            }
            syncToggleButtonUi();
            clearAllHighlights();
            if (wasOpen && !silent) {
                onPanelOpenChange(false, { host: prevHost });
            }
        }
    }

    function setContext({ sentences = [], sentenceIndex = 0, tokens = [] } = {}) {
        const cleaned = Array.isArray(sentences)
            ? sentences.map(normalizeSentenceText).filter(Boolean)
            : [];
        const nextKey = buildCacheKey(cleaned);
        const nextIndex =
            cleaned.length > 0
                ? Math.min(Math.max(0, Number(sentenceIndex) || 0), cleaned.length - 1)
                : 0;
        const isSamePassage = nextKey && nextKey === currentCacheKey;

        if (!isSamePassage) {
            abortActiveRequest();
            currentSentences = cleaned;
            currentCacheKey = nextKey;
            currentSentenceIndex = nextIndex;
            currentTokens = Array.isArray(tokens) ? tokens : [];
            currentData = nextKey && corefCache.has(nextKey) ? corefCache.get(nextKey) : null;
            focusedGroupId = null;
            if (cleaned.length < 2) {
                mountPanelToHost("chunk");
            }
            clearError();
            setLoadingVisible(false);

            if (isPanelOpen) {
                setPanelOpen(false, { silent: true });
            } else {
                clearAllHighlights();
                renderPanelBody();
            }
            return;
        }

        currentSentenceIndex = nextIndex;
        currentTokens = Array.isArray(tokens) ? tokens : [];

        if (isPanelOpen) {
            if (currentData) {
                renderPanelBody();
                applyChunkHighlights();
                applyPreviewHighlights();
            } else if (!isLoading) {
                fetchCoreference();
            }
        }
    }

    function reset() {
        abortActiveRequest();
        currentSentences = [];
        currentCacheKey = "";
        currentSentenceIndex = 0;
        currentTokens = [];
        currentData = null;
        focusedGroupId = null;
        if (panelEl) {
            setSmoothCollapseOpen(panelEl, false, { animate: false });
        }
        mountPanelToHost("chunk");
        clearError();
        setLoadingVisible(false);
        isPanelOpen = false;
        syncToggleButtonUi();
        clearAllHighlights();
        renderPanelBody();
    }

    function syncHighlights() {
        if (!isPanelOpen || !currentData) {
            clearAllHighlights();
            return;
        }
        applyChunkHighlights();
        applyPreviewHighlights();
    }

    function handleChunkClick(event) {
        if (!isPanelOpen || !currentData || !canHighlightChunks()) return false;
        const target = event.target.closest(".coref-token[data-coref-group-id]");
        const chunksContainer = getChunksContainer();
        if (!target || !chunksContainer || !chunksContainer.contains(target)) {
            return false;
        }
        const gid = Number(target.dataset.corefGroupId);
        if (!Number.isInteger(gid) || gid <= 0) return false;
        setFocusedGroup(gid, { toggle: true, movePanelItemToTop: true });
        return true;
    }

    function handlePreviewClick(event) {
        if (!isPanelOpen || !currentData) return false;
        const target = event.target.closest(".coref-preview-span[data-coref-group-id]");
        const previewContainer = getPreviewContainer();
        if (!target || !previewContainer || !previewContainer.contains(target)) {
            return false;
        }
        const gid = Number(target.dataset.corefGroupId);
        if (!Number.isInteger(gid) || gid <= 0) return false;

        if (panelHost === "paragraph") {
            setFocusedGroup(gid, { toggle: true, movePanelItemToTop: true });
            return true;
        }

        const sentSpan = target.closest(".paragraph-preview-sentence[data-index]");
        const targetSentIdx = sentSpan ? Number(sentSpan.dataset.index) : currentSentenceIndex;
        if (
            Number.isInteger(targetSentIdx) &&
            targetSentIdx >= 0 &&
            targetSentIdx !== currentSentenceIndex
        ) {
            focusedGroupId = gid;
            onJumpToSentence(targetSentIdx, { groupId: gid });
            return true;
        }

        setFocusedGroup(gid, { toggle: true, movePanelItemToTop: true });
        return true;
    }

    if (toggleBtn) {
        toggleBtn.addEventListener("click", () => {
            if (toggleBtn.disabled) return;
            if (isPanelOpen && panelHost === "chunk") {
                setPanelOpen(false);
            } else {
                setPanelOpen(true, { host: "chunk" });
            }
        });
    }

    if (paragraphToggleBtn) {
        paragraphToggleBtn.addEventListener("click", () => {
            if (paragraphToggleBtn.disabled) return;
            if (isPanelOpen && panelHost === "paragraph") {
                setPanelOpen(false);
            } else {
                setPanelOpen(true, { host: "paragraph" });
            }
        });
    }

    if (refreshBtn) {
        refreshBtn.addEventListener("click", () => {
            if (isLoading || currentSentences.length === 0) return;
            fetchCoreference({ forceRefresh: true });
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener("click", () => {
            setPanelOpen(false);
        });
    }

    syncToggleButtonUi();
    syncModelBadge();

    return {
        setContext,
        setConfiguredModel,
        setPanelOpen,
        isPanelOpen: () => isPanelOpen,
        getPanelHost: () => panelHost,
        hasFocus: () => focusedGroupId !== null,
        clearFocus: () => setFocusedGroup(null, { movePanelItemToTop: true }),
        syncHighlights,
        handleChunkClick,
        handlePreviewClick,
        reset
    };
}