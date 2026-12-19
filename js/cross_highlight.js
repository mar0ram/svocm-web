// 要素間の連動ハイライト（チャンク ↔ 統語ツリー ↔ 文法チェッカー ↔ 単語表 ↔ 日本語訳）

export function parseHlIds(raw) {
  if (!raw) return [];
  const seen = new Set();
  const out = [];
  String(raw)
    .split(",")
    .forEach((part) => {
      const num = Number(part.trim());
      if (Number.isInteger(num) && num >= 0 && !seen.has(num)) {
        seen.add(num);
        out.push(num);
      }
    });
  out.sort((a, b) => a - b);
  return out;
}

export function isSameIdList(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function isIdSubset(sub, supSet) {
  if (sub.length === 0) return false;
  for (let i = 0; i < sub.length; i++) {
    if (!supSet.has(sub[i])) return false;
  }
  return true;
}

export function hasIdIntersection(list, targetSet) {
  for (let i = 0; i < list.length; i++) {
    if (targetSet.has(list[i])) return true;
  }
  return false;
}

export function scrollTreeToHighlight(targetIdSet, treeContainerEl = null) {
  const treeContainer = treeContainerEl || document.getElementById("en-tree");
  if (!treeContainer || treeContainer.clientWidth === 0) return;
  const matchedTokens = [];
  treeContainer.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
    const tid = Number(el.dataset.tokenId);
    if (targetIdSet.has(tid)) {
      matchedTokens.push(el);
    }
  });
  if (matchedTokens.length === 0) return;

  const containerRect = treeContainer.getBoundingClientRect();
  let minLeft = Infinity;
  let maxRight = -Infinity;
  matchedTokens.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.left < minLeft) minLeft = r.left;
    if (r.right > maxRight) maxRight = r.right;
  });

  if (!Number.isFinite(minLeft) || !Number.isFinite(maxRight)) return;
  const padding = 32;
  const isVisibleHorizontally =
    minLeft >= containerRect.left + padding &&
    maxRight <= containerRect.right - padding;
  if (isVisibleHorizontally) return;

  const targetMidX = (minLeft + maxRight) / 2;
  const containerMidX = containerRect.left + containerRect.width / 2;
  const nextScrollLeft = Math.max(0, treeContainer.scrollLeft + (targetMidX - containerMidX));
  treeContainer.scrollTo({
    left: nextScrollLeft,
    behavior: "smooth"
  });
}

export function initCrossHighlight({
  chunksContainer = null,
  treeContainer = null,
  grammarBody = null,
  tokensBody = null,
  translationChunksEl = null,
  studyPlainSentence = null,
  isEditMode = () => false,
  getStudyState = () => ({ active: false, step: 1 }),
  isSpeechPickMode = () => false,
  onPickSpeechStartToken = () => {},
  onHighlightSelected = () => {},
  onHighlightCleared = () => {},
  handleChunkCorefClick = () => false,
  hasCorefFocus = () => false,
  clearCorefFocus = () => {}
} = {}) {
  let activeHighlightIds = [];
  let activeHighlightKey = "";

  function getChunksEl() {
    return chunksContainer || document.getElementById("en-chunks");
  }

  function getTreeEl() {
    return treeContainer || document.getElementById("en-tree");
  }

  function getGrammarEl() {
    return grammarBody || document.getElementById("en-grammar-check-body");
  }

  function getTokensEl() {
    return tokensBody || document.getElementById("en-tokens-body");
  }

  function getTranslationChunksEl() {
    return translationChunksEl || document.getElementById("en-translation-chunks");
  }

  function clearCrossHighlight(options = {}) {
    activeHighlightIds = [];
    activeHighlightKey = "";
    const selectors = [
      "#en-chunks .is-hl-active, #en-chunks .is-hl-related",
      "#en-tree .is-hl-active, #en-tree .is-hl-related",
      "#en-grammar-check-body .is-hl-active, #en-grammar-check-body .is-hl-related",
      "#en-tokens-body .is-hl-active, #en-tokens-body .is-hl-related",
      "#en-translation-chunks .is-hl-active, #en-translation-chunks .is-hl-related"
    ].join(", ");
    document.querySelectorAll(selectors).forEach((el) => {
      el.classList.remove("is-hl-active", "is-hl-related");
    });
    if (!options.keepSpeechStart) {
      onHighlightCleared();
    }
  }

  function applyTranslationCrossHighlight(normalizedIds, targetSet, sourceEl = null) {
    const targetTranslationEl = getTranslationChunksEl();
    if (!targetTranslationEl) return;
    targetTranslationEl.querySelectorAll(".translation-hl-item[data-hl-ids]").forEach((el) => {
      el.classList.remove("is-hl-active", "is-hl-related");
      if (!Array.isArray(normalizedIds) || normalizedIds.length === 0) return;
      const elIds = parseHlIds(el.dataset.hlIds);
      if (elIds.length === 0 || !hasIdIntersection(elIds, targetSet)) return;
      const kind = el.dataset.hlKind || "translation";
      if (kind === "translation-group") {
        if ((sourceEl && el === sourceEl) || isSameIdList(elIds, normalizedIds)) {
          el.classList.add("is-hl-active");
        } else if (isIdSubset(elIds, targetSet)) {
          el.classList.add("is-hl-related");
        }
        return;
      }
      if (
        (sourceEl && el === sourceEl) ||
        isSameIdList(elIds, normalizedIds) ||
        isIdSubset(elIds, targetSet)
      ) {
        el.classList.add("is-hl-active");
      } else {
        el.classList.add("is-hl-related");
      }
    });
  }

  function applyCrossHighlight(ids, options = {}) {
    const normalized = Array.isArray(ids)
      ? Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n >= 0))).sort((a, b) => a - b)
      : [];
    clearCrossHighlight({ keepSpeechStart: true });
    if (normalized.length === 0) return;

    activeHighlightIds = normalized;
    activeHighlightKey = options.sourceKey || normalized.join(",");
    const targetSet = new Set(normalized);
    const sourceEl = options.sourceEl || null;

    // 1. チャンク構造のハイライト
    const targetChunksEl = getChunksEl();
    if (targetChunksEl) {
      targetChunksEl.querySelectorAll(".chunk-hl-item[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIds(el.dataset.hlIds);
        if (elIds.length === 0 || !hasIdIntersection(elIds, targetSet)) return;
        const kind = el.dataset.hlKind || "";
        if (kind === "nested") {
          if (isSameIdList(elIds, normalized)) {
            el.classList.add("is-hl-active");
          } else if (isIdSubset(elIds, targetSet)) {
            el.classList.add("is-hl-related");
          } else {
            const subCollapse = el.querySelector(":scope > .sub-chunks-collapse");
            if (subCollapse && !subCollapse.classList.contains("is-open")) {
              el.classList.add("is-hl-related");
            }
          }
        } else if (kind === "group") {
          if (isSameIdList(elIds, normalized)) {
            el.classList.add("is-hl-active");
          } else if (isIdSubset(elIds, targetSet)) {
            el.classList.add("is-hl-related");
          }
        } else {
          if (isSameIdList(elIds, normalized) || isIdSubset(elIds, targetSet)) {
            el.classList.add("is-hl-active");
          } else {
            el.classList.add("is-hl-related");
          }
        }
      });
    }

    // 2. 統語ツリーSVGのハイライト
    const targetTreeEl = getTreeEl();
    if (targetTreeEl) {
      targetTreeEl.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
        if (targetSet.has(Number(el.dataset.tokenId))) {
          el.classList.add("is-hl-active");
        }
      });
      targetTreeEl.querySelectorAll(".tree-hl-group[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIds(el.dataset.hlIds);
        if (elIds.length === 0 || !hasIdIntersection(elIds, targetSet)) return;
        if (isSameIdList(elIds, normalized) || isIdSubset(elIds, targetSet)) {
          el.classList.add("is-hl-active");
        } else {
          el.classList.add("is-hl-related");
        }
      });
      targetTreeEl.querySelectorAll(".tree-hl-bracket[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIds(el.dataset.hlIds);
        if (elIds.length === 0) return;
        if (isSameIdList(elIds, normalized)) {
          el.classList.add("is-hl-active");
        } else if (isIdSubset(elIds, targetSet)) {
          el.classList.add("is-hl-related");
        }
      });
      targetTreeEl.querySelectorAll(".tree-hl-node[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIds(el.dataset.hlIds);
        if (elIds.length === 0) return;
        if (isSameIdList(elIds, normalized)) {
          el.classList.add("is-hl-active");
        } else if (isIdSubset(elIds, targetSet)) {
          el.classList.add("is-hl-related");
        }
      });
      targetTreeEl.querySelectorAll(".tree-hl-edge[data-hl-ids]").forEach((el) => {
        const childIds = parseHlIds(el.dataset.hlIds);
        if (childIds.length === 0 || !isIdSubset(childIds, targetSet)) return;
        const parentIds = parseHlIds(el.dataset.hlParentIds);
        if (parentIds.length > 0 && isIdSubset(parentIds, targetSet)) {
          el.classList.add("is-hl-active");
        } else {
          el.classList.add("is-hl-related");
        }
      });

      if (options.scrollTree) {
        scrollTreeToHighlight(targetSet, targetTreeEl);
      }
    }

    // 3. 文法網羅チェッカーのハイライト
    const targetGrammarEl = getGrammarEl();
    if (targetGrammarEl) {
      targetGrammarEl.querySelectorAll(".grammar-hl-item[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIds(el.dataset.hlIds);
        if (elIds.length === 0 || !hasIdIntersection(elIds, targetSet)) return;
        if ((sourceEl && el === sourceEl) || isSameIdList(elIds, normalized)) {
          el.classList.add("is-hl-active");
        } else {
          el.classList.add("is-hl-related");
        }
      });
    }

    // 4. 単語ごとの詳細データテーブルのハイライト
    const targetTokensEl = getTokensEl();
    if (targetTokensEl) {
      targetTokensEl.querySelectorAll(".token-hl-row[data-token-id]").forEach((el) => {
        if (targetSet.has(Number(el.dataset.tokenId))) {
          el.classList.add("is-hl-active");
        }
      });
    }

    // 5. 日本語訳チャンクのハイライト
    applyTranslationCrossHighlight(normalized, targetSet, sourceEl);
  }

  function toggleCrossHighlight(ids, sourceKey, options = {}) {
    const studyState = getStudyState() || { active: false, step: 1 };
    if (studyState.active && studyState.step < 3) return;
    const normalized = Array.isArray(ids)
      ? Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n >= 0))).sort((a, b) => a - b)
      : [];
    if (normalized.length === 0) return;

    if (activeHighlightKey === sourceKey && isSameIdList(activeHighlightIds, normalized)) {
      clearCrossHighlight();
      return;
    }
    applyCrossHighlight(normalized, { ...options, sourceKey });
    onHighlightSelected(normalized);
  }

  const targetChunksEl = getChunksEl();
  const targetTreeEl = getTreeEl();
  const targetGrammarEl = getGrammarEl();
  const targetTokensEl = getTokensEl();
  const targetTranslationEl = getTranslationChunksEl();

  if (targetChunksEl) {
    targetChunksEl.addEventListener("click", (e) => {
      if (e.target.closest(".chunk-toggle-btn")) return;
      if (isEditMode()) return;
      if (isSpeechPickMode()) {
        const wordEl = e.target.closest(".speech-word[data-token-id]");
        if (wordEl && targetChunksEl.contains(wordEl)) {
          const tid = Number(wordEl.dataset.tokenId);
          if (Number.isInteger(tid)) {
            onPickSpeechStartToken(tid);
          }
          return;
        }
        const headerHit = e.target.closest(".chunk-nested-header");
        const pickTarget = headerHit
          ? headerHit.closest(".chunk-nested[data-hl-ids]")
          : e.target.closest(".chunk-hl-item[data-hl-ids]");
        if (pickTarget && targetChunksEl.contains(pickTarget)) {
          const ids = parseHlIds(pickTarget.dataset.hlIds);
          if (ids.length > 0) {
            onPickSpeechStartToken(ids[0]);
          }
        }
        return;
      }
      const studyState = getStudyState() || { active: false, step: 1 };
      if (studyState.active && studyState.step === 2) {
        const topChunkBox = e.target.closest("#en-chunks > .chunk-box");
        if (topChunkBox && targetChunksEl.contains(topChunkBox)) {
          topChunkBox.classList.toggle("is-study-revealed");
        }
        return;
      }
      if (handleChunkCorefClick(e)) {
        return;
      }
      const headerHit = e.target.closest(".chunk-nested-header");
      const target = headerHit
        ? headerHit.closest(".chunk-nested[data-hl-ids]")
        : e.target.closest(".chunk-hl-item[data-hl-ids]");
      if (!target || !targetChunksEl.contains(target)) return;
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `chunk:${target.dataset.hlKind || ""}:${ids.join(",")}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    });
  }

  if (studyPlainSentence) {
    studyPlainSentence.addEventListener("click", (e) => {
      if (!isSpeechPickMode()) return;
      const wordEl = e.target.closest(".speech-word[data-token-id]");
      if (!wordEl || !studyPlainSentence.contains(wordEl)) return;
      const tid = Number(wordEl.dataset.tokenId);
      if (Number.isInteger(tid)) {
        onPickSpeechStartToken(tid);
      }
    });
  }

  if (targetTreeEl) {
    targetTreeEl.addEventListener("click", (e) => {
      if (isEditMode()) return;
      if (isSpeechPickMode()) {
        const tokenEl = e.target.closest(".tree-hl-token[data-token-id]");
        if (tokenEl && targetTreeEl.contains(tokenEl)) {
          const tid = Number(tokenEl.dataset.tokenId);
          if (Number.isInteger(tid)) {
            onPickSpeechStartToken(tid);
          }
          return;
        }
        const itemEl = e.target.closest(".tree-hl-item[data-hl-ids]");
        if (itemEl && targetTreeEl.contains(itemEl)) {
          const ids = parseHlIds(itemEl.dataset.hlIds);
          if (ids.length > 0) {
            onPickSpeechStartToken(ids[0]);
          }
        }
        return;
      }
      const target = e.target.closest(".tree-hl-item[data-hl-ids]");
      if (!target || !targetTreeEl.contains(target)) return;
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `tree:${target.dataset.hlKind || ""}:${ids.join(",")}`;
      toggleCrossHighlight(ids, key, { scrollTree: false, sourceEl: target });
    });
  }

  if (targetGrammarEl) {
    const handleGrammarSelect = (target) => {
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `grammar:${ids.join(",")}:${target.textContent.trim()}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    };
    targetGrammarEl.addEventListener("click", (e) => {
      const target = e.target.closest(".grammar-hl-item[data-hl-ids]");
      if (!target || !targetGrammarEl.contains(target)) return;
      handleGrammarSelect(target);
    });
    targetGrammarEl.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target.closest(".grammar-hl-item[data-hl-ids]");
      if (!target || !targetGrammarEl.contains(target)) return;
      e.preventDefault();
      handleGrammarSelect(target);
    });
  }

  if (targetTokensEl) {
    targetTokensEl.addEventListener("click", (e) => {
      const target = e.target.closest(".token-hl-row[data-hl-ids]");
      if (!target || !targetTokensEl.contains(target)) return;
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `token:${ids.join(",")}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    });
  }

  if (targetTranslationEl) {
    const handleTranslationSelect = (target) => {
      const ids = parseHlIds(target.dataset.hlIds);
      const kind = target.dataset.hlKind || "translation";
      const key = `${kind}:${ids.join(",")}:${target.dataset.hlIdx || ""}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    };
    targetTranslationEl.addEventListener("click", (e) => {
      const target = e.target.closest(".translation-hl-item[data-hl-ids]");
      if (!target || !targetTranslationEl.contains(target)) return;
      handleTranslationSelect(target);
    });
    targetTranslationEl.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target.closest(".translation-hl-item[data-hl-ids]");
      if (!target || !targetTranslationEl.contains(target)) return;
      e.preventDefault();
      handleTranslationSelect(target);
    });
  }

  document.addEventListener("click", (e) => {
    if (
      hasCorefFocus() &&
      !e.target.closest(
        ".coref-map-panel, .coref-token, .coref-preview-span, .coref-toggle-trigger-btn"
      )
    ) {
      clearCorefFocus();
    }
    if (activeHighlightIds.length === 0) return;
    if (
      e.target.closest(
        ".chunk-hl-item, .chunk-toggle-btn, .tree-hl-item, .grammar-hl-item, .token-hl-row, .translation-hl-item, .translation-trigger-btn, .translation-toggle-btn, .speech-player-bar, .speech-toggle-trigger-btn, .zoom-controls, .ai-source-tabs, .ai-note-toggle-btn, .coref-toggle-trigger-btn, .coref-map-panel, .example-save-btn, .interpretation-tabs, .collapsible-summary, .tool-dock-toggle, .tree-edit-mode-btn, .tree-edit-bar, .edit-role-bar, .edit-role-btn, .edit-struct-bar, .edit-struct-btn, .edit-split-select, .edit-detail-panel, .edit-detail-toggle-btn, .edit-detail-select, .edit-detail-apply-btn, .chunk-edit-trigger-wrap"
      )
    ) {
      return;
    }
    clearCrossHighlight();
  });

  return {
    hasActive: () => activeHighlightIds.length > 0,
    getActiveIds: () => [...activeHighlightIds],
    getActiveKey: () => activeHighlightKey,
    apply: applyCrossHighlight,
    clear: clearCrossHighlight,
    toggle: toggleCrossHighlight,
    syncTranslation: () => {
      if (activeHighlightIds.length > 0) {
        applyTranslationCrossHighlight(activeHighlightIds, new Set(activeHighlightIds));
      }
    }
  };
}