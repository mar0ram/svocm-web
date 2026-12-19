// AI構文補正（依存関係の差分補正・修正メモ表示・通常解析との切替）
import { formatRoleDisplayName } from "./chunk_logic.js";
import { createSlidingTabPill } from "./tab_pill.js";

export function resolveAnalysisViewData(data, preferredKey = null) {
  if (!data || typeof data !== "object") {
    return { viewData: null, key: "tough", label: "" };
  }
  const interpretations = Array.isArray(data.interpretations) ? data.interpretations : [];
  if (interpretations.length >= 2) {
    const idx = preferredKey
      ? Math.max(0, interpretations.findIndex((item) => item && item.key === preferredKey))
      : 0;
    const item = interpretations[idx] || interpretations[0];
    return {
      viewData: item,
      key: (item && item.key) || "tough",
      label: (item && (item.label || item.key)) || `解釈${idx + 1}`
    };
  }
  return { viewData: data, key: "tough", label: "" };
}

function formatChunkDiffSummary(chunk) {
  if (!chunk || typeof chunk !== "object") return "";
  const role = formatRoleDisplayName(String(chunk.role || "M").trim());
  const clauseType = formatRoleDisplayName(String(chunk.clause_type || "").trim());
  const roleTag = clauseType ? `${role}(${clauseType})` : role;
  const text = String(chunk.text || "").trim();
  return `[${roleTag}] ${text}`;
}

function getChunkDiffSpanKey(chunk) {
  if (chunk && Number.isFinite(chunk.start) && Number.isFinite(chunk.end)) {
    return `${chunk.start}-${chunk.end}`;
  }
  return String((chunk && chunk.text) || "").trim().toLowerCase();
}

function buildChunkAiNoteDiffs(baseView, aiView) {
  if (!baseView || !aiView) return [];
  const diffs = [];

  const basePattern = String(baseView.pattern || "").trim();
  const aiPattern = String(aiView.pattern || "").trim();
  if (basePattern && aiPattern && basePattern !== aiPattern) {
    diffs.push({
      label: "文型",
      before: basePattern,
      after: aiPattern
    });
  }

  const baseChunks = Array.isArray(baseView.chunks)
    ? baseView.chunks.filter((c) => c && typeof c === "object" && !c.is_equal_sep)
    : [];
  const aiChunks = Array.isArray(aiView.chunks)
    ? aiView.chunks.filter((c) => c && typeof c === "object" && !c.is_equal_sep)
    : [];

  const baseBySpan = new Map();
  baseChunks.forEach((c) => {
    const key = getChunkDiffSpanKey(c);
    if (key && !baseBySpan.has(key)) baseBySpan.set(key, c);
  });
  const aiBySpan = new Map();
  aiChunks.forEach((c) => {
    const key = getChunkDiffSpanKey(c);
    if (key && !aiBySpan.has(key)) aiBySpan.set(key, c);
  });

  aiChunks.forEach((aChunk) => {
    const key = getChunkDiffSpanKey(aChunk);
    const bChunk = baseBySpan.get(key);
    if (!bChunk) return;
    const bRole = String(bChunk.role || "");
    const aRole = String(aChunk.role || "");
    const bClause = String(bChunk.clause_type || "");
    const aClause = String(aChunk.clause_type || "");
    if (bRole !== aRole || bClause !== aClause) {
      diffs.push({
        label: "役割変更",
        before: formatChunkDiffSummary(bChunk),
        after: formatChunkDiffSummary(aChunk)
      });
    }
  });

  const baseOnly = baseChunks.filter((c) => !aiBySpan.has(getChunkDiffSpanKey(c)));
  const aiOnly = aiChunks.filter((c) => !baseBySpan.has(getChunkDiffSpanKey(c)));
  if (baseOnly.length > 0 || aiOnly.length > 0) {
    diffs.push({
      label: "区切り変更",
      before: baseOnly.map(formatChunkDiffSummary).join(" / ") || "なし",
      after: aiOnly.map(formatChunkDiffSummary).join(" / ") || "なし"
    });
  }

  return diffs;
}

function buildTreeAiNoteDiffs(baseView, aiView) {
  if (!baseView || !aiView) return [];
  const baseTokens = Array.isArray(baseView.tokens) ? baseView.tokens : [];
  const aiTokens = Array.isArray(aiView.tokens) ? aiView.tokens : [];
  const aiTokenById = new Map(
    aiTokens.filter((t) => t && Number.isInteger(t.id)).map((t) => [t.id, t])
  );

  const diffs = [];
  baseTokens.forEach((bt) => {
    if (!bt || bt.pos === "PUNCT" || !Number.isInteger(bt.id)) return;
    const at = aiTokenById.get(bt.id);
    if (!at) return;

    const bDep = String(bt.dep || "");
    const aDep = String(at.dep || "");
    const bHead = String(bt.head_text || "");
    const aHead = String(at.head_text || "");
    const bSvocm = formatRoleDisplayName(String(bt.svocm || ""));
    const aSvocm = formatRoleDisplayName(String(at.svocm || ""));

    if (bDep !== aDep || bHead !== aHead) {
      diffs.push({
        label: String(at.text || bt.text || `#${bt.id}`),
        before: `${bDep}（係り先: ${bHead || "ROOT"}）`,
        after: `${aDep}（係り先: ${aHead || "ROOT"}）`
      });
    } else if (bSvocm !== aSvocm) {
      diffs.push({
        label: String(at.text || bt.text || `#${bt.id}`),
        before: `役割: ${bSvocm || "なし"}`,
        after: `役割: ${aSvocm || "なし"}`
      });
    }
  });

  return diffs;
}

function renderAiNoteDetailsList(listEl, items, maxItems = 6) {
  if (!listEl) return;
  listEl.innerHTML = "";
  if (!Array.isArray(items) || items.length === 0) {
    listEl.classList.add("hidden");
    return;
  }

  const visibleItems = items.slice(0, maxItems);
  visibleItems.forEach((item) => {
    const li = document.createElement("li");
    li.className = "ai-correct-note-detail-item";

    if (item.label) {
      const labelSpan = document.createElement("span");
      labelSpan.className = "ai-correct-note-detail-label";
      labelSpan.textContent = item.label;
      li.appendChild(labelSpan);
    }
    if (item.before) {
      const beforeSpan = document.createElement("span");
      beforeSpan.className = "ai-correct-note-detail-before";
      beforeSpan.textContent = item.before;
      li.appendChild(beforeSpan);

      const arrowSpan = document.createElement("span");
      arrowSpan.className = "ai-correct-note-detail-arrow";
      arrowSpan.setAttribute("aria-hidden", "true");
      arrowSpan.textContent = "→";
      li.appendChild(arrowSpan);
    }
    if (item.after) {
      const afterSpan = document.createElement("span");
      afterSpan.className = "ai-correct-note-detail-after";
      afterSpan.textContent = item.after;
      li.appendChild(afterSpan);
    }
    listEl.appendChild(li);
  });

  if (items.length > maxItems) {
    const moreLi = document.createElement("li");
    moreLi.className = "ai-correct-note-detail-item";
    moreLi.textContent = `ほか ${items.length - maxItems} 件の変更`;
    listEl.appendChild(moreLi);
  }

  listEl.classList.remove("hidden");
}

function hideAiCorrectNote(targets) {
  if (!targets) return;
  if (targets.collapse) {
    targets.collapse.classList.add("hidden");
  }
  if (targets.model) {
    targets.model.textContent = "";
    targets.model.classList.remove("is-fallback");
    targets.model.classList.add("hidden");
  }
  if (targets.details) {
    targets.details.innerHTML = "";
    targets.details.classList.add("hidden");
  }
}

export function initAiCorrection({
  apiBaseUrl = "",
  aiChunksControls = null,
  aiSourceTabs = null,
  sourceBaseBtn = null,
  sourceAiBtn = null,
  aiCorrectNoteToggleBtn = null,
  aiCorrectNoteCollapse = null,
  aiCorrectBtn = null,
  aiCorrectError = null,
  aiCorrectLoading = null,
  treeAiSourceTabs = null,
  treeSourceBaseBtn = null,
  treeSourceAiBtn = null,
  treeAiCorrectBtn = null,
  treeAiCorrectNoteToggleBtn = null,
  treeAiCorrectNoteCollapse = null,
  treeAiCorrectError = null,
  treeAiCorrectLoading = null,
  aiCorrectNote = null,
  aiCorrectNoteBadge = null,
  aiCorrectNoteCount = null,
  aiCorrectNoteModel = null,
  aiCorrectNoteText = null,
  aiCorrectNoteDetails = null,
  treeAiCorrectNote = null,
  treeAiCorrectNoteBadge = null,
  treeAiCorrectNoteCount = null,
  treeAiCorrectNoteModel = null,
  treeAiCorrectNoteText = null,
  treeAiCorrectNoteDetails = null,
  getAuthToken = () => "",
  getConfiguredModel = () => "",
  getBlockReason = () => "",
  getAnalysisContext = () => ({}),
  updateAnalysisContext = () => {},
  getEditState = () => ({ isActive: false, hasManualEdits: false, baseType: "base" }),
  onExitEditModeForAi = () => {},
  onClearAiBaseEdits = () => {},
  onSyncEditUi = () => {},
  onClearAiTranslationCache = () => {},
  onAuthError = () => {},
  onServerOnline = () => {},
  onRenderChunkSource = () => {},
  onRenderTreeSource = () => {},
  onRenderAiResult = () => {},
  onSaveParagraphState = () => {}
} = {}) {
  const aiCorrectBtnLabel = aiCorrectBtn
    ? aiCorrectBtn.querySelector(".chunk-grid-btn-label")
    : null;
  const treeAiCorrectBtnLabel = treeAiCorrectBtn
    ? treeAiCorrectBtn.querySelector(".chunk-grid-btn-label")
    : null;

  const aiSourceTabPill = createSlidingTabPill(aiSourceTabs, {
    buttonSelector: ".ai-source-btn",
    activeClass: "active"
  });
  const treeAiSourceTabPill = createSlidingTabPill(treeAiSourceTabs, {
    buttonSelector: ".ai-source-btn",
    activeClass: "active"
  });

  let isChunkAiNoteOpen = false;
  let isTreeAiNoteOpen = false;
  let aiCorrectAbortController = null;

  function abortActiveAiCorrection() {
    if (aiCorrectAbortController) {
      aiCorrectAbortController.abort();
      aiCorrectAbortController = null;
    }
  }

  function showAiCorrectError(msg) {
    [aiCorrectError, treeAiCorrectError].forEach((el) => {
      if (!el) return;
      el.textContent = msg;
      el.classList.remove("hidden");
    });
  }

  function clearAiCorrectError() {
    [aiCorrectError, treeAiCorrectError].forEach((el) => {
      if (!el) return;
      el.textContent = "";
      el.classList.add("hidden");
    });
  }

  function setAiCorrectLoadingVisible(visible) {
    [aiCorrectLoading, treeAiCorrectLoading].forEach((el) => {
      if (!el) return;
      el.classList.toggle("hidden", !visible);
    });
  }

  function getAiCorrectDefaultTitle() {
    const model = String(getConfiguredModel() || "").trim();
    return model
      ? `AIで構文解析・統語ツリーを検証・補正（${model}）`
      : "AIで構文解析・統語ツリーを検証・補正";
  }

  function syncAiCorrectButtonAvailability() {
    const isRunning = Boolean(aiCorrectAbortController);
    const blockReason = String(getBlockReason() || "");
    const triggerDisabled = isRunning || Boolean(blockReason);

    [aiCorrectBtn, treeAiCorrectBtn].forEach((btn) => {
      if (btn) btn.disabled = triggerDisabled;
    });
    const defaultTitle = getAiCorrectDefaultTitle();
    if (aiCorrectBtn) {
      aiCorrectBtn.title = blockReason || defaultTitle;
    }
    if (treeAiCorrectBtn) {
      treeAiCorrectBtn.title = blockReason || defaultTitle;
    }
  }

  function setAiCorrectControlsDisabled(disabled) {
    [sourceBaseBtn, sourceAiBtn, treeSourceBaseBtn, treeSourceAiBtn].forEach((btn) => {
      if (btn) btn.disabled = disabled;
    });
    const blockReason = String(getBlockReason() || "");
    const triggerDisabled = Boolean(disabled || blockReason);
    [aiCorrectBtn, treeAiCorrectBtn].forEach((btn) => {
      if (btn) btn.disabled = triggerDisabled;
    });
    const defaultTitle = getAiCorrectDefaultTitle();
    if (aiCorrectBtn) {
      aiCorrectBtn.title = blockReason || defaultTitle;
    }
    if (treeAiCorrectBtn) {
      treeAiCorrectBtn.title = blockReason || defaultTitle;
    }
  }

  function setAiCorrectBtnLabel(text) {
    if (aiCorrectBtnLabel) {
      aiCorrectBtnLabel.textContent = text;
    } else if (aiCorrectBtn) {
      aiCorrectBtn.textContent = text;
    }
  }

  function setTreeAiCorrectBtnLabel(text) {
    if (treeAiCorrectBtnLabel) {
      treeAiCorrectBtnLabel.textContent = text;
    } else if (treeAiCorrectBtn) {
      treeAiCorrectBtn.textContent = text;
    }
  }

  function setChunkAiNoteOpen(open) {
    isChunkAiNoteOpen = Boolean(open);
    if (aiCorrectNoteCollapse) {
      aiCorrectNoteCollapse.classList.toggle("is-open", isChunkAiNoteOpen);
      aiCorrectNoteCollapse.setAttribute("aria-hidden", String(!isChunkAiNoteOpen));
    }
    if (aiCorrectNoteToggleBtn) {
      aiCorrectNoteToggleBtn.classList.toggle("is-open", isChunkAiNoteOpen);
      aiCorrectNoteToggleBtn.setAttribute("aria-expanded", String(isChunkAiNoteOpen));
    }
  }

  function setTreeAiNoteOpen(open) {
    isTreeAiNoteOpen = Boolean(open);
    if (treeAiCorrectNoteCollapse) {
      treeAiCorrectNoteCollapse.classList.toggle("is-open", isTreeAiNoteOpen);
      treeAiCorrectNoteCollapse.setAttribute("aria-hidden", String(!isTreeAiNoteOpen));
    }
    if (treeAiCorrectNoteToggleBtn) {
      treeAiCorrectNoteToggleBtn.classList.toggle("is-open", isTreeAiNoteOpen);
      treeAiCorrectNoteToggleBtn.setAttribute("aria-expanded", String(isTreeAiNoteOpen));
    }
  }

  if (aiCorrectNoteToggleBtn) {
    aiCorrectNoteToggleBtn.addEventListener("click", () => {
      const ctx = getAnalysisContext() || {};
      if (!ctx.aiAnalysis || ctx.chunkAnalysisSource !== "ai") return;
      setChunkAiNoteOpen(!isChunkAiNoteOpen);
    });
  }

  if (treeAiCorrectNoteToggleBtn) {
    treeAiCorrectNoteToggleBtn.addEventListener("click", () => {
      const ctx = getAnalysisContext() || {};
      if (!ctx.aiAnalysis || ctx.treeAnalysisSource !== "ai") return;
      setTreeAiNoteOpen(!isTreeAiNoteOpen);
    });
  }

  function populateAiCorrectNote(targets, aiInfo, options = {}) {
    if (!targets || !targets.note || !targets.collapse) return;
    const changed = Boolean(aiInfo.changed);
    const appliedCount = Array.isArray(aiInfo.applied_changes)
      ? aiInfo.applied_changes.length
      : 0;
    const detailItems = Array.isArray(options.details) ? options.details : [];
    const badgeChangedLabel = options.badgeChangedLabel || "AI補正メモ";
    const countText =
      typeof options.countText === "string"
        ? options.countText
        : (changed ? `${appliedCount}箇所を補正` : "修正なし");

    targets.note.classList.toggle("is-no-change", !changed);
    if (targets.badge) {
      targets.badge.textContent = changed ? badgeChangedLabel : "AIチェック完了";
    }
    if (targets.count) {
      targets.count.textContent = countText;
    }
    if (targets.model) {
      const configuredModel = String(getConfiguredModel() || "").trim();
      const modelName =
        (typeof aiInfo.model === "string" ? aiInfo.model.trim() : "") ||
        configuredModel ||
        "";
      const fallbackUsed = Boolean(aiInfo.fallback_used);
      const fallbackReason =
        typeof aiInfo.fallback_reason === "string" ? aiInfo.fallback_reason.trim() : "";
      if (modelName) {
        let fallbackLabel = "自動切替";
        if (fallbackReason === "rate_limit") {
          fallbackLabel = "上限のため自動切替";
        } else if (fallbackReason === "overload") {
          fallbackLabel = "混雑のため自動切替";
        } else if (fallbackReason === "timeout") {
          fallbackLabel = "応答遅延のため自動切替";
        }
        targets.model.textContent = fallbackUsed
          ? `${modelName}（${fallbackLabel}）`
          : modelName;
        targets.model.classList.toggle("is-fallback", fallbackUsed);
        targets.model.classList.remove("hidden");
      } else {
        targets.model.textContent = "";
        targets.model.classList.remove("is-fallback");
        targets.model.classList.add("hidden");
      }
    }
    if (targets.text) {
      targets.text.textContent = aiInfo.summary || "";
    }
    renderAiNoteDetailsList(targets.details, changed ? detailItems : [], options.maxDetails || 6);
    targets.collapse.classList.remove("hidden");
  }

  function updateAiCorrectionUi(options = {}) {
    const ctx = getAnalysisContext() || {};
    const editState = getEditState() || {};
    const hasAi = Boolean(ctx.aiAnalysis);
    const isChunkAiActive = hasAi && ctx.chunkAnalysisSource === "ai";
    const isTreeAiActive = hasAi && ctx.treeAnalysisSource === "ai";
    const animateChunkTabs = Boolean(
      options && (options.animateChunkTabs || options.animateTabs)
    );
    const animateTreeTabs = Boolean(
      options && (options.animateTreeTabs || options.animateTabs)
    );
    const canShowChunkNote = Boolean(isChunkAiActive && ctx.aiAnalysis.ai_correction);
    const canShowTreeNote = Boolean(isTreeAiActive && ctx.aiAnalysis.ai_correction);

    if (aiChunksControls) {
      aiChunksControls.classList.toggle("hidden", !hasAi);
    }
    if (treeAiSourceTabs) {
      treeAiSourceTabs.classList.toggle("hidden", !hasAi);
    }

    const hasManualEdits = Boolean(editState.hasManualEdits);
    const baseTabLabel = hasManualEdits
      ? (editState.baseType === "ai" ? "AI+手動編集" : "手動編集")
      : "通常解析";

    if (sourceBaseBtn) {
      sourceBaseBtn.textContent = baseTabLabel;
      sourceBaseBtn.classList.toggle("active", !isChunkAiActive);
      sourceBaseBtn.setAttribute("aria-pressed", String(!isChunkAiActive));
    }
    if (sourceAiBtn) {
      sourceAiBtn.classList.toggle("active", isChunkAiActive);
      sourceAiBtn.setAttribute("aria-pressed", String(isChunkAiActive));
    }
    if (treeSourceBaseBtn) {
      treeSourceBaseBtn.textContent = baseTabLabel;
      treeSourceBaseBtn.classList.toggle("active", !isTreeAiActive);
      treeSourceBaseBtn.setAttribute("aria-pressed", String(!isTreeAiActive));
    }
    if (treeSourceAiBtn) {
      treeSourceAiBtn.classList.toggle("active", isTreeAiActive);
      treeSourceAiBtn.setAttribute("aria-pressed", String(isTreeAiActive));
    }

    if (aiCorrectNoteToggleBtn) {
      if (hasAi) {
        aiCorrectNoteToggleBtn.classList.remove("hidden");
        aiCorrectNoteToggleBtn.classList.toggle("is-placeholder", !canShowChunkNote);
        aiCorrectNoteToggleBtn.disabled = !canShowChunkNote;
        aiCorrectNoteToggleBtn.tabIndex = canShowChunkNote ? 0 : -1;
        aiCorrectNoteToggleBtn.setAttribute("aria-hidden", String(!canShowChunkNote));
      } else {
        aiCorrectNoteToggleBtn.classList.add("hidden");
        aiCorrectNoteToggleBtn.classList.remove("is-placeholder");
        aiCorrectNoteToggleBtn.disabled = false;
        aiCorrectNoteToggleBtn.tabIndex = 0;
        aiCorrectNoteToggleBtn.removeAttribute("aria-hidden");
      }
    }

    if (treeAiCorrectNoteToggleBtn) {
      if (hasAi) {
        treeAiCorrectNoteToggleBtn.classList.remove("hidden");
        treeAiCorrectNoteToggleBtn.classList.toggle("is-placeholder", !canShowTreeNote);
        treeAiCorrectNoteToggleBtn.disabled = !canShowTreeNote;
        treeAiCorrectNoteToggleBtn.tabIndex = canShowTreeNote ? 0 : -1;
        treeAiCorrectNoteToggleBtn.setAttribute("aria-hidden", String(!canShowTreeNote));
      } else {
        treeAiCorrectNoteToggleBtn.classList.add("hidden");
        treeAiCorrectNoteToggleBtn.classList.remove("is-placeholder");
        treeAiCorrectNoteToggleBtn.disabled = false;
        treeAiCorrectNoteToggleBtn.tabIndex = 0;
        treeAiCorrectNoteToggleBtn.removeAttribute("aria-hidden");
      }
    }

    if (hasAi) {
      if (animateChunkTabs) {
        aiSourceTabPill.sync({ animate: true });
      }
      if (animateTreeTabs) {
        treeAiSourceTabPill.sync({ animate: true });
      }
      if (!animateChunkTabs || !animateTreeTabs) {
        requestAnimationFrame(() => {
          const latestCtx = getAnalysisContext() || {};
          if (!latestCtx.aiAnalysis) return;
          if (!animateChunkTabs) aiSourceTabPill.sync({ animate: false });
          if (!animateTreeTabs) treeAiSourceTabPill.sync({ animate: false });
        });
      }
    } else {
      aiSourceTabPill.reset();
      treeAiSourceTabPill.reset();
    }

    if (!aiCorrectAbortController) {
      const label = hasAi ? "AI再補正" : "AI補正";
      setAiCorrectBtnLabel(label);
      setTreeAiCorrectBtnLabel(label);
    }
    syncAiCorrectButtonAvailability();

    const chunkNoteTargets = {
      collapse: aiCorrectNoteCollapse,
      note: aiCorrectNote,
      badge: aiCorrectNoteBadge,
      count: aiCorrectNoteCount,
      model: aiCorrectNoteModel,
      text: aiCorrectNoteText,
      details: aiCorrectNoteDetails
    };
    const treeNoteTargets = {
      collapse: treeAiCorrectNoteCollapse,
      note: treeAiCorrectNote,
      badge: treeAiCorrectNoteBadge,
      count: treeAiCorrectNoteCount,
      model: treeAiCorrectNoteModel,
      text: treeAiCorrectNoteText,
      details: treeAiCorrectNoteDetails
    };

    const interpKey = ctx.interpretationKey || "tough";
    const baseView = resolveAnalysisViewData(
      ctx.originalBaseAnalysis || ctx.baseAnalysis,
      interpKey
    ).viewData;
    const aiView = resolveAnalysisViewData(
      ctx.aiAnalysis,
      interpKey
    ).viewData;

    if (canShowChunkNote) {
      const aiInfo = ctx.aiAnalysis.ai_correction;
      const changed = Boolean(aiInfo.changed);
      const chunkDiffs = changed ? buildChunkAiNoteDiffs(baseView, aiView) : [];
      const chunkCountText = !changed
        ? "修正なし"
        : chunkDiffs.length > 0
          ? `${chunkDiffs.length}件のチャンク変更`
          : "チャンク構成は変更なし（ツリー参照）";
      populateAiCorrectNote(chunkNoteTargets, aiInfo, {
        badgeChangedLabel: "チャンクAI補正メモ",
        countText: chunkCountText,
        details: chunkDiffs,
        maxDetails: 6
      });
      setChunkAiNoteOpen(isChunkAiNoteOpen);
    } else {
      setChunkAiNoteOpen(false);
      hideAiCorrectNote(chunkNoteTargets);
    }

    if (canShowTreeNote) {
      const aiInfo = ctx.aiAnalysis.ai_correction;
      const changed = Boolean(aiInfo.changed);
      const treeDiffs = changed ? buildTreeAiNoteDiffs(baseView, aiView) : [];
      const appliedCount = Array.isArray(aiInfo.applied_changes)
        ? aiInfo.applied_changes.length
        : 0;
      const treeCountText = !changed
        ? "修正なし"
        : treeDiffs.length > 0
          ? `${treeDiffs.length}語の依存関係を補正`
          : `${appliedCount}箇所を補正`;
      populateAiCorrectNote(treeNoteTargets, aiInfo, {
        badgeChangedLabel: "ツリーAI補正メモ",
        countText: treeCountText,
        details: treeDiffs,
        maxDetails: 8
      });
      setTreeAiNoteOpen(isTreeAiNoteOpen);
    } else {
      setTreeAiNoteOpen(false);
      hideAiCorrectNote(treeNoteTargets);
    }
  }

  function resetAiCorrectionState() {
    abortActiveAiCorrection();
    updateAnalysisContext({
      baseAnalysis: null,
      aiAnalysis: null,
      chunkAnalysisSource: "base",
      treeAnalysisSource: "base",
      interpretationKey: "tough"
    });
    isChunkAiNoteOpen = false;
    isTreeAiNoteOpen = false;
    clearAiCorrectError();
    setAiCorrectLoadingVisible(false);
    aiSourceTabPill.reset();
    treeAiSourceTabPill.reset();
    if (aiChunksControls) aiChunksControls.classList.add("hidden");
    if (treeAiSourceTabs) treeAiSourceTabs.classList.add("hidden");
    setChunkAiNoteOpen(false);
    setTreeAiNoteOpen(false);
    if (aiCorrectNoteToggleBtn) {
      aiCorrectNoteToggleBtn.classList.add("hidden");
      aiCorrectNoteToggleBtn.classList.remove("is-placeholder");
      aiCorrectNoteToggleBtn.disabled = false;
      aiCorrectNoteToggleBtn.tabIndex = 0;
      aiCorrectNoteToggleBtn.removeAttribute("aria-hidden");
    }
    if (treeAiCorrectNoteToggleBtn) {
      treeAiCorrectNoteToggleBtn.classList.add("hidden");
      treeAiCorrectNoteToggleBtn.classList.remove("is-placeholder");
      treeAiCorrectNoteToggleBtn.disabled = false;
      treeAiCorrectNoteToggleBtn.tabIndex = 0;
      treeAiCorrectNoteToggleBtn.removeAttribute("aria-hidden");
    }
    hideAiCorrectNote({
      collapse: aiCorrectNoteCollapse,
      model: aiCorrectNoteModel,
      details: aiCorrectNoteDetails
    });
    hideAiCorrectNote({
      collapse: treeAiCorrectNoteCollapse,
      model: treeAiCorrectNoteModel,
      details: treeAiCorrectNoteDetails
    });
    setAiCorrectControlsDisabled(false);
    setAiCorrectBtnLabel("AI補正");
    setTreeAiCorrectBtnLabel("AI補正");
  }

  function switchChunkAnalysisSource(targetSource) {
    const ctx = getAnalysisContext() || {};
    if (targetSource === ctx.chunkAnalysisSource) return;
    if (targetSource === "ai" && !ctx.aiAnalysis) return;
    if (targetSource === "base" && !ctx.baseAnalysis) return;

    const editState = getEditState() || {};
    if (targetSource === "ai" && editState.isActive) {
      onExitEditModeForAi();
    }
    clearAiCorrectError();
    updateAnalysisContext({ chunkAnalysisSource: targetSource });
    if (targetSource === "base") {
      isChunkAiNoteOpen = false;
    }
    updateAiCorrectionUi({ animateChunkTabs: true });
    const latestCtx = getAnalysisContext() || {};
    const targetData =
      targetSource === "ai" ? latestCtx.aiAnalysis : latestCtx.baseAnalysis;
    onRenderChunkSource(targetData);
    onSaveParagraphState();
  }

  function switchTreeAnalysisSource(targetSource) {
    const ctx = getAnalysisContext() || {};
    if (targetSource === ctx.treeAnalysisSource) return;
    if (targetSource === "ai" && !ctx.aiAnalysis) return;
    if (targetSource === "base" && !ctx.baseAnalysis) return;

    const editState = getEditState() || {};
    if (targetSource === "ai" && editState.isActive) {
      onExitEditModeForAi();
    }
    clearAiCorrectError();
    updateAnalysisContext({ treeAnalysisSource: targetSource });
    if (targetSource === "base") {
      isTreeAiNoteOpen = false;
    }
    updateAiCorrectionUi({ animateTreeTabs: true });
    onRenderTreeSource();
    onSaveParagraphState();
  }

  if (sourceBaseBtn) {
    sourceBaseBtn.addEventListener("click", () => switchChunkAnalysisSource("base"));
  }
  if (sourceAiBtn) {
    sourceAiBtn.addEventListener("click", () => switchChunkAnalysisSource("ai"));
  }
  if (treeSourceBaseBtn) {
    treeSourceBaseBtn.addEventListener("click", () => switchTreeAnalysisSource("base"));
  }
  if (treeSourceAiBtn) {
    treeSourceAiBtn.addEventListener("click", () => switchTreeAnalysisSource("ai"));
  }

  async function runAiCorrection(triggerOrigin = "chunk") {
    const ctx = getAnalysisContext() || {};
    if (!ctx.baseAnalysis || !ctx.baseAnalysis.text) return;
    if (getBlockReason()) return;

    const token = getAuthToken();
    if (!token) {
      onAuthError();
      return;
    }

    abortActiveAiCorrection();
    const controller = new AbortController();
    aiCorrectAbortController = controller;

    const targetText = ctx.baseAnalysis.text;
    const modeToSend = ctx.interpretationKey === "extraposed" ? "extraposed" : "tough";

    clearAiCorrectError();
    setAiCorrectLoadingVisible(true);
    setAiCorrectControlsDisabled(true);
    setAiCorrectBtnLabel("補正中...");
    setTreeAiCorrectBtnLabel("補正中...");

    try {
      const response = await fetch(`${apiBaseUrl}/analyze/english/ai-correct`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          text: targetText,
          it_inf_mode: modeToSend
        }),
        signal: controller.signal
      });

      if (response.status === 401 || response.status === 403) {
        onAuthError();
        throw new Error("パスワードが正しくありません。再度入力してください。");
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.detail || `AI構文補正に失敗しました (Status: ${response.status})`
        );
      }

      onServerOnline();

      const latestCtx = getAnalysisContext() || {};
      if (!latestCtx.baseAnalysis || latestCtx.baseAnalysis.text !== targetText) {
        return;
      }

      onClearAiTranslationCache(targetText);

      const patch = {
        aiAnalysis: data,
        chunkAnalysisSource: "ai",
        treeAnalysisSource: "ai"
      };
      const editState = getEditState() || {};
      if (editState.baseType === "ai") {
        if (latestCtx.originalBaseAnalysis) {
          patch.baseAnalysis = latestCtx.originalBaseAnalysis;
        }
        onClearAiBaseEdits();
      }

      updateAnalysisContext(patch);
      isChunkAiNoteOpen = triggerOrigin === "chunk";
      isTreeAiNoteOpen = triggerOrigin === "tree";

      if (getEditState().isActive) {
        onExitEditModeForAi();
      }
      aiCorrectAbortController = null;
      setAiCorrectLoadingVisible(false);
      setAiCorrectControlsDisabled(false);

      updateAiCorrectionUi();
      onSyncEditUi();
      onRenderAiResult(data);
      onSaveParagraphState();
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      const latestCtx = getAnalysisContext() || {};
      if (latestCtx.baseAnalysis && latestCtx.baseAnalysis.text === targetText) {
        showAiCorrectError(
          err.message || "AI構文補正に失敗しました。通信状況を確認して再度お試しください。"
        );
      }
    } finally {
      if (aiCorrectAbortController === controller) {
        aiCorrectAbortController = null;
        setAiCorrectLoadingVisible(false);
        setAiCorrectControlsDisabled(false);
        updateAiCorrectionUi();
      }
    }
  }

  if (aiCorrectBtn) {
    aiCorrectBtn.addEventListener("click", () => runAiCorrection("chunk"));
  }
  if (treeAiCorrectBtn) {
    treeAiCorrectBtn.addEventListener("click", () => runAiCorrection("tree"));
  }

  function prepareForSentenceSwitch() {
    abortActiveAiCorrection();
    clearAiCorrectError();
    setAiCorrectLoadingVisible(false);
    setAiCorrectControlsDisabled(false);
    isChunkAiNoteOpen = false;
    isTreeAiNoteOpen = false;
  }

  function setNotesOpen({ chunk, tree } = {}) {
    if (typeof chunk === "boolean") isChunkAiNoteOpen = chunk;
    if (typeof tree === "boolean") isTreeAiNoteOpen = tree;
  }

  function syncTabPills(options = {}) {
    const ctx = getAnalysisContext() || {};
    if (!ctx.aiAnalysis) return;
    aiSourceTabPill.sync(options);
    treeAiSourceTabPill.sync(options);
  }

  return {
    abort: abortActiveAiCorrection,
    reset: resetAiCorrectionState,
    clearError: clearAiCorrectError,
    prepareForSentenceSwitch,
    setNotesOpen,
    updateUi: updateAiCorrectionUi,
    syncButtonAvailability: syncAiCorrectButtonAvailability,
    syncTabPills
  };
}