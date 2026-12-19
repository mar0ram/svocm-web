// 統語ツリー・チャンク共通の手動編集モード
// （ドラッグ／タップでの係り先変更・S/V/O/C/M役割変更・詳細調整・チャンク結合/分割・Undo / Reset）

const TREE_EDIT_DEFAULT_HINT =
  "変更したい単語・フレーズ（楕円）から新しい係り先へ線を引くか、タップ→係り先をタップして繋ぎ変えてください（1タップでS/V/O/C/Mの役割変更もできます）。";
const CHUNK_EDIT_DEFAULT_HINT =
  "変更したいチャンクから別のチャンクへ線を引くか、タップ→係り先タップで繋ぎ変えてください（1タップでS/V/O/C/Mの役割変更もできます）。";

const TREE_EDIT_HEAD_POS_PRIORITY = {
  VERB: 5,
  AUX: 4,
  ADP: 4,
  SCONJ: 3,
  NOUN: 3,
  PROPN: 3,
  PRON: 3,
  ADJ: 2,
  NUM: 2,
  ADV: 1
};

const TREE_EDIT_POS_OPTIONS = [
  { value: "NOUN", label: "名詞 (NOUN)" },
  { value: "PROPN", label: "固有名詞 (PROPN)" },
  { value: "PRON", label: "代名詞 (PRON)" },
  { value: "VERB:VB", label: "動詞・原形 (VERB / VB)" },
  { value: "VERB:VBP", label: "動詞・現在形 (VERB / VBP)" },
  { value: "VERB:VBZ", label: "動詞・三単現 (VERB / VBZ)" },
  { value: "VERB:VBD", label: "動詞・過去形 (VERB / VBD)" },
  { value: "VERB:VBG", label: "動詞・現在分詞/動名詞 (VERB / VBG)" },
  { value: "VERB:VBN", label: "動詞・過去分詞 (VERB / VBN)" },
  { value: "AUX", label: "助動詞 (AUX)" },
  { value: "ADJ", label: "形容詞 (ADJ)" },
  { value: "ADV", label: "副詞 (ADV)" },
  { value: "ADP", label: "前置詞 (ADP)" },
  { value: "SCONJ", label: "従属接続詞 (SCONJ)" },
  { value: "CCONJ", label: "等位接続詞 (CCONJ)" },
  { value: "DET", label: "冠詞/限定詞 (DET)" },
  { value: "PART:TO", label: "不定詞 to (PART / TO)" },
  { value: "PART:RP", label: "副詞粒子 (PART / RP)" },
  { value: "PART", label: "不変化詞/否定 (PART)" },
  { value: "NUM", label: "数詞 (NUM)" },
  { value: "INTJ", label: "間投詞 (INTJ)" }
];

const TREE_EDIT_DEP_GROUPS = [
  {
    label: "自動",
    options: [
      { value: "__AUTO__", label: "自動補正（品詞・係り先に合わせる）" }
    ]
  },
  {
    label: "節・後置修飾",
    options: [
      { value: "relcl", label: "relcl（関係詞節）" },
      { value: "acl", label: "acl（同格節・分詞/不定詞の後置修飾）" },
      { value: "advcl", label: "advcl（副詞節・分詞構文）" },
      { value: "ccomp", label: "ccomp（名詞節・補文節）" },
      { value: "xcomp", label: "xcomp（不定詞・分詞の補部）" },
      { value: "parataxis", label: "parataxis（挿入節・並列独立節）" }
    ]
  },
  {
    label: "文の主要素（SVOC）",
    options: [
      { value: "ROOT", label: "ROOT（主節の述語動詞）" },
      { value: "nsubj", label: "nsubj（主語 S）" },
      { value: "nsubjpass", label: "nsubjpass（受動態の主語 S）" },
      { value: "csubj", label: "csubj（主語節・不定詞主語 S）" },
      { value: "dobj", label: "dobj（目的語 O）" },
      { value: "dative", label: "dative（間接目的語 O1）" },
      { value: "acomp", label: "acomp（形容詞補語 C）" },
      { value: "attr", label: "attr（名詞補語 C）" },
      { value: "oprd", label: "oprd（目的格補語 C）" },
      { value: "expl", label: "expl（形式主語 it / there）" }
    ]
  },
  {
    label: "句・修飾語・接続",
    options: [
      { value: "prep", label: "prep（前置詞句 M）" },
      { value: "pobj", label: "pobj（前置詞の目的語）" },
      { value: "pcomp", label: "pcomp（前置詞の補部・動名詞等）" },
      { value: "amod", label: "amod（形容詞修飾）" },
      { value: "advmod", label: "advmod（副詞修飾）" },
      { value: "npadvmod", label: "npadvmod（副詞的名詞句 M）" },
      { value: "appos", label: "appos（同格）" },
      { value: "conj", label: "conj（等位並列）" },
      { value: "cc", label: "cc（等位接続詞）" },
      { value: "preconj", label: "preconj（相関接続詞の前半）" },
      { value: "mark", label: "mark（従属接続詞・to）" },
      { value: "aux", label: "aux（助動詞）" },
      { value: "auxpass", label: "auxpass（受動態の助動詞）" },
      { value: "neg", label: "neg（否定語）" },
      { value: "prt", label: "prt（句動詞の副詞粒子）" },
      { value: "det", label: "det（冠詞・限定詞）" },
      { value: "poss", label: "poss（所有格）" },
      { value: "compound", label: "compound（複合名詞）" }
    ]
  }
];

function parseHlIdsLocal(raw) {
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

function resolveAnalysisViewDataLocal(data, preferredKey = null) {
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

export function cloneOverrideList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((o) => o && Number.isInteger(o.token_id) && Number.isInteger(o.head_id))
    .map((o) => ({
      token_id: o.token_id,
      head_id: o.head_id,
      ...(o.dep ? { dep: o.dep } : {}),
      ...(o.pos ? { pos: o.pos } : {}),
      ...(o.tag ? { tag: o.tag } : {}),
      ...(o.batchId !== undefined ? { batchId: o.batchId } : {})
    }));
}

export function stripBatchIdsFromOverrides(list) {
  return cloneOverrideList(list).map(({ batchId, ...rest }) => rest);
}

export function cloneChunkOpsList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (item) =>
        item &&
        (item.op === "split" || item.op === "merge") &&
        Number.isInteger(item.start) &&
        Number.isInteger(item.end) &&
        item.start <= item.end
    )
    .map((item) => ({
      op: item.op,
      start: item.start,
      end: item.end,
      ...(item.op === "split" && Number.isInteger(item.split_after)
        ? { split_after: item.split_after }
        : {}),
      ...(item.batchId !== undefined ? { batchId: item.batchId } : {})
    }));
}

export function stripBatchIdsFromChunkOps(list) {
  return cloneChunkOpsList(list).map(({ batchId, ...rest }) => rest);
}

export function cloneActionOrderList(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (item) =>
        item &&
        (item.kind === "dep" || item.kind === "chunk") &&
        item.batchId !== undefined
    )
    .map((item) => ({
      kind: item.kind,
      batchId: String(item.batchId)
    }));
}

export function buildEditActionOrder(overrides, chunkOps, savedOrder = []) {
  const depBatches = [];
  const depSeen = new Set();
  (Array.isArray(overrides) ? overrides : []).forEach((o, idx) => {
    const bid = o.batchId !== undefined ? String(o.batchId) : `dep_${idx}`;
    o.batchId = bid;
    if (!depSeen.has(bid)) {
      depSeen.add(bid);
      depBatches.push(bid);
    }
  });

  const chunkBatches = [];
  const chunkSeen = new Set();
  (Array.isArray(chunkOps) ? chunkOps : []).forEach((op, idx) => {
    const bid = op.batchId !== undefined ? String(op.batchId) : `chunk_${idx}`;
    op.batchId = bid;
    if (!chunkSeen.has(bid)) {
      chunkSeen.add(bid);
      chunkBatches.push(bid);
    }
  });

  const result = [];
  const used = new Set();
  cloneActionOrderList(savedOrder).forEach((entry) => {
    const exists =
      (entry.kind === "dep" && depSeen.has(entry.batchId)) ||
      (entry.kind === "chunk" && chunkSeen.has(entry.batchId));
    const key = `${entry.kind}:${entry.batchId}`;
    if (exists && !used.has(key)) {
      used.add(key);
      result.push(entry);
    }
  });

  depBatches.forEach((bid) => {
    const key = `dep:${bid}`;
    if (!used.has(key)) {
      used.add(key);
      result.push({ kind: "dep", batchId: bid });
    }
  });
  chunkBatches.forEach((bid) => {
    const key = `chunk:${bid}`;
    if (!used.has(key)) {
      used.add(key);
      result.push({ kind: "chunk", batchId: bid });
    }
  });
  return result;
}

export function extractAiBaseOverrides(aiData, origData) {
  if (!aiData || typeof aiData !== "object") return [];
  const aiView = resolveAnalysisViewDataLocal(aiData, "tough").viewData;
  const origView = origData ? resolveAnalysisViewDataLocal(origData, "tough").viewData : null;
  const aiTokens = aiView && Array.isArray(aiView.tokens) ? aiView.tokens : [];
  const origTokens = origView && Array.isArray(origView.tokens) ? origView.tokens : [];
  const aiById = new Map(
    aiTokens.filter((t) => t && Number.isInteger(t.id)).map((t) => [t.id, t])
  );
  const origById = new Map(
    origTokens.filter((t) => t && Number.isInteger(t.id)).map((t) => [t.id, t])
  );

  const applied =
    aiData.ai_correction && Array.isArray(aiData.ai_correction.applied_changes)
      ? aiData.ai_correction.applied_changes
      : [];
  const out = [];
  const seen = new Set();

  applied.forEach((item) => {
    if (!item || !Number.isInteger(item.id) || seen.has(item.id)) return;
    const tid = item.id;
    const changes = item.changes && typeof item.changes === "object" ? item.changes : {};
    const aiTok = aiById.get(tid);
    const origTok = origById.get(tid);
    const headId =
      changes.head_id && Number.isInteger(changes.head_id.after)
        ? changes.head_id.after
        : (aiTok && Number.isInteger(aiTok.head_id)
          ? aiTok.head_id
          : (origTok && Number.isInteger(origTok.head_id) ? origTok.head_id : tid));
    const depVal =
      changes.dep && typeof changes.dep.after === "string"
        ? changes.dep.after
        : (aiTok && aiTok.dep ? aiTok.dep : (origTok && origTok.dep ? origTok.dep : ""));
    const entry = {
      token_id: tid,
      head_id: headId
    };
    if (depVal) entry.dep = depVal;
    if (changes.pos && typeof changes.pos.after === "string") {
      entry.pos = changes.pos.after;
    }
    if (changes.tag && typeof changes.tag.after === "string") {
      entry.tag = changes.tag.after;
    }
    seen.add(tid);
    out.push(entry);
  });

  if (out.length > 0 || origTokens.length === 0) {
    return out;
  }

  aiTokens.forEach((at) => {
    if (!at || at.pos === "PUNCT" || !Number.isInteger(at.id) || seen.has(at.id)) return;
    const ot = origById.get(at.id);
    if (!ot) return;
    if (
      at.head_id !== ot.head_id ||
      at.dep !== ot.dep ||
      at.pos !== ot.pos ||
      at.tag !== ot.tag
    ) {
      const entry = {
        token_id: at.id,
        head_id: at.head_id
      };
      if (at.dep) entry.dep = at.dep;
      if (at.pos !== ot.pos && at.pos) entry.pos = at.pos;
      if (at.tag !== ot.tag && at.tag) entry.tag = at.tag;
      seen.add(at.id);
      out.push(entry);
    }
  });

  return out;
}

export function buildEditStateFromParagraphCacheEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const chunkSource = entry.chunkAnalysisSource || entry.analysisSource;
  if (chunkSource === "ai" && entry.aiAnalysis) {
    const aiBase = extractAiBaseOverrides(
      entry.aiAnalysis,
      entry.originalBaseAnalysis
    );
    if (aiBase.length === 0) return null;
    return {
      baseType: "ai",
      baseOverrides: aiBase,
      overrides: [],
      chunkOps: [],
      interpretationKey: entry.interpretationKey || "tough"
    };
  }

  const baseOv = cloneOverrideList(entry.baseOverrides);
  const manualOv = cloneOverrideList(entry.manualOverrides);
  const chunkOps = cloneChunkOpsList(entry.chunkOps);
  if (baseOv.length === 0 && manualOv.length === 0 && chunkOps.length === 0) {
    return null;
  }

  return {
    baseType: baseOv.length > 0 && entry.baseType === "ai" ? "ai" : "base",
    baseOverrides: baseOv,
    overrides: manualOv,
    chunkOps,
    actionOrder: buildEditActionOrder(manualOv, chunkOps, entry.actionOrder),
    interpretationKey: entry.interpretationKey || "tough"
  };
}

function getTreeEditPosOptionValue(tok) {
  if (!tok) return "";
  const pos = String(tok.pos || "").trim();
  const tag = String(tok.tag || "").trim();
  if (pos === "VERB" && ["VB", "VBP", "VBZ", "VBD", "VBG", "VBN"].includes(tag)) {
    return `VERB:${tag}`;
  }
  if (pos === "PART" && ["TO", "RP"].includes(tag)) {
    return `PART:${tag}`;
  }
  return pos;
}

function parseTreeEditPosOption(val) {
  const raw = String(val || "").trim();
  if (!raw) return { pos: "", tag: "" };
  const parts = raw.split(":");
  return {
    pos: parts[0] || "",
    tag: parts[1] || ""
  };
}

function formatSplitSidePreview(tokenIds, tokenById, alignEnd) {
  const words = tokenIds
    .map((id) => (tokenById.get(id) ? tokenById.get(id).text : ""))
    .filter(Boolean);
  if (words.length <= 2) return words.join(" ");
  return alignEnd
    ? `… ${words.slice(-2).join(" ")}`
    : `${words.slice(0, 2).join(" ")} …`;
}

function buildDragArrowSvgMarkup(startX, startY, endX, endY, isValidTarget, minCtrlY = 12) {
  const midX = (startX + endX) / 2;
  const dist = Math.hypot(endX - startX, endY - startY);
  const arch = Math.min(110, Math.max(36, dist * 0.28));
  const ctrlY = Math.max(minCtrlY, Math.min(startY, endY) - arch);

  const tx = endX - midX;
  const ty = endY - ctrlY;
  const tLen = Math.hypot(tx, ty) || 1;
  const ux = tx / tLen;
  const uy = ty / tLen;
  const headLen = 11;
  const headHalfW = 5.5;
  const baseX = endX - ux * headLen;
  const baseY = endY - uy * headLen;
  const perpX = -uy * headHalfW;
  const perpY = ux * headHalfW;
  const points = `${endX},${endY} ${baseX + perpX},${baseY + perpY} ${baseX - perpX},${baseY - perpY}`;
  const validCls = isValidTarget ? " is-valid-target" : "";

  return (
    `<path class="tree-edit-drag-path${validCls}" d="M ${startX} ${startY} Q ${midX} ${ctrlY} ${endX} ${endY}" />` +
    `<circle class="tree-edit-drag-dot" cx="${startX}" cy="${startY}" r="4.5" />` +
    `<polygon class="tree-edit-drag-head${validCls}" points="${points}" />`
  );
}

export function initEditMode({
  apiBaseUrl = "",
  treeEditModeBtn = null,
  treeEditBar = null,
  treeEditBaseBadge = null,
  treeEditCount = null,
  treeEditStatus = null,
  treeEditUndoBtn = null,
  treeEditResetBtn = null,
  treeEditExitBtn = null,
  treeEditRoleBar = null,
  treeEditRoleTarget = null,
  treeEditDetailToggleBtn = null,
  treeEditDetailPanel = null,
  treeEditWordSelect = null,
  treeEditPosSelect = null,
  treeEditDepSelect = null,
  treeEditDetailApplyBtn = null,
  treeEditHint = null,
  treeEditError = null,
  chunkEditModeBtn = null,
  chunkEditBar = null,
  chunkEditBaseBadge = null,
  chunkEditCount = null,
  chunkEditStatus = null,
  chunkEditUndoBtn = null,
  chunkEditResetBtn = null,
  chunkEditExitBtn = null,
  chunkEditRoleBar = null,
  chunkEditRoleTarget = null,
  chunkEditStructBar = null,
  chunkEditMergeLeftBtn = null,
  chunkEditMergeRightBtn = null,
  chunkEditSplitGroup = null,
  chunkEditSplitSelect = null,
  chunkEditSplitBtn = null,
  chunkEditDetailToggleBtn = null,
  chunkEditDetailPanel = null,
  chunkEditWordSelect = null,
  chunkEditPosSelect = null,
  chunkEditDepSelect = null,
  chunkEditDetailApplyBtn = null,
  chunkEditHint = null,
  chunkEditError = null,
  chunkEditStage = null,
  chunkEditDragSvg = null,
  setSmoothCollapseOpen = () => {},
  getTreeBaseSize = () => ({ width: 520, height: 300 }),
  getAuthToken = () => "",
  onAuthError = () => {},
  onServerOnline = () => {},
  onBeforeEnterEditMode = () => {},
  getAnalysisContext = () => ({}),
  updateAnalysisContext = () => {},
  onSyncAiUi = () => {},
  onRenderCurrentBase = () => {},
  onSaveParagraphState = () => {}
} = {}) {
  let isTreeEditMode = false;
  let currentTreeBaseType = "base";
  let currentTreeBaseOverrides = [];
  let currentTreeOverrides = [];
  let currentChunkOps = [];
  let currentEditActionOrder = [];
  let treeEditSelectedSource = null;
  let isTreeEditDetailOpen = false;
  let treeEditDetailTokenId = null;
  let isTreeEditBusy = false;
  let treeEditAbortController = null;
  let treeEditDragState = null;
  let chunkEditDragState = null;

  function getEditDetailPanels() {
    return [
      {
        toggleBtn: treeEditDetailToggleBtn,
        panel: treeEditDetailPanel,
        wordSelect: treeEditWordSelect,
        posSelect: treeEditPosSelect,
        depSelect: treeEditDepSelect,
        applyBtn: treeEditDetailApplyBtn
      },
      {
        toggleBtn: chunkEditDetailToggleBtn,
        panel: chunkEditDetailPanel,
        wordSelect: chunkEditWordSelect,
        posSelect: chunkEditPosSelect,
        depSelect: chunkEditDepSelect,
        applyBtn: chunkEditDetailApplyBtn
      }
    ];
  }

  function abortActiveTreeEdit() {
    if (treeEditAbortController) {
      treeEditAbortController.abort();
      treeEditAbortController = null;
    }
    isTreeEditBusy = false;
  }

  function showTreeEditError(msg) {
    [treeEditError, chunkEditError].forEach((el) => {
      if (!el) return;
      el.textContent = msg;
      el.classList.remove("hidden");
    });
  }

  function clearTreeEditError() {
    [treeEditError, chunkEditError].forEach((el) => {
      if (!el) return;
      el.textContent = "";
      el.classList.add("hidden");
    });
  }

  function setTreeEditHint(msg, scope = "both") {
    if ((scope === "both" || scope === "tree") && treeEditHint) {
      treeEditHint.textContent = msg || TREE_EDIT_DEFAULT_HINT;
    }
    if ((scope === "both" || scope === "chunk") && chunkEditHint) {
      chunkEditHint.textContent = msg || CHUNK_EDIT_DEFAULT_HINT;
    }
  }

  function getCurrentTreeTokens() {
    const ctx = getAnalysisContext() || {};
    const targetData = ctx.baseAnalysis;
    if (targetData) {
      const { viewData } = resolveAnalysisViewDataLocal(
        targetData,
        ctx.interpretationKey || "tough"
      );
      if (viewData && Array.isArray(viewData.tokens)) {
        return viewData.tokens;
      }
    }
    return Array.isArray(ctx.renderedTokens) ? ctx.renderedTokens : [];
  }

  function getCurrentTreeTokenById(tokenId) {
    const toks = getCurrentTreeTokens();
    return toks.find((t) => t && t.id === tokenId) || null;
  }

  function getCurrentRawChunks() {
    const ctx = getAnalysisContext() || {};
    if (!ctx.baseAnalysis) return [];
    const { viewData } = resolveAnalysisViewDataLocal(
      ctx.baseAnalysis,
      ctx.interpretationKey || "tough"
    );
    return viewData && Array.isArray(viewData.chunks) ? viewData.chunks : [];
  }

  function buildTreeEditPhraseLabel(tokenIds, fallbackLabel = "") {
    const toks = getCurrentTreeTokens();
    const idSet = new Set(tokenIds);
    const matched = toks
      .filter((t) => t && idSet.has(t.id) && t.pos !== "PUNCT")
      .sort((a, b) => a.id - b.id);
    if (matched.length === 0) return fallbackLabel;
    if (matched.length <= 5) {
      return matched.map((t) => t.text).join(" ");
    }
    return `${matched.slice(0, 3).map((t) => t.text).join(" ")} … ${matched[matched.length - 1].text}`;
  }

  function findChunkEditStructContext(tokenIds) {
    if (!Array.isArray(tokenIds) || tokenIds.length === 0) return null;
    const toks = getCurrentTreeTokens();
    const validTokens = toks.filter((t) => t && t.pos !== "PUNCT" && Number.isInteger(t.id));
    if (validTokens.length === 0) return null;

    const tokenById = new Map(validTokens.map((t) => [t.id, t]));
    const targetContentIds = tokenIds
      .filter((id) => tokenById.has(id))
      .sort((a, b) => a - b);
    if (targetContentIds.length === 0) return null;

    const targetStart = targetContentIds[0];
    const targetEnd = targetContentIds[targetContentIds.length - 1];
    const rawChunks = getCurrentRawChunks();

    function getChunkContentIds(ch) {
      if (!ch || !Number.isInteger(ch.start) || !Number.isInteger(ch.end)) return [];
      const ids = [];
      for (let id = ch.start; id <= ch.end; id++) {
        if (tokenById.has(id)) ids.push(id);
      }
      return ids;
    }

    function searchList(list) {
      if (!Array.isArray(list)) return null;
      for (let idx = 0; idx < list.length; idx++) {
        const ch = list[idx];
        const ids = getChunkContentIds(ch);
        if (ids.length === 0) continue;
        const bStart = ids[0];
        const bEnd = ids[ids.length - 1];

        if (bStart === targetStart && bEnd === targetEnd) {
          let leftSibling = null;
          if (idx > 0) {
            const leftIds = getChunkContentIds(list[idx - 1]);
            if (leftIds.length > 0) {
              leftSibling = {
                bounds: [leftIds[0], leftIds[leftIds.length - 1]],
                label: buildTreeEditPhraseLabel(leftIds, list[idx - 1].text || "")
              };
            }
          }

          let rightSibling = null;
          if (idx + 1 < list.length) {
            const rightIds = getChunkContentIds(list[idx + 1]);
            if (rightIds.length > 0) {
              rightSibling = {
                bounds: [rightIds[0], rightIds[rightIds.length - 1]],
                label: buildTreeEditPhraseLabel(rightIds, list[idx + 1].text || "")
              };
            }
          }

          const splitPoints = [];
          for (let k = 0; k < ids.length - 1; k++) {
            const leftIds = ids.slice(0, k + 1);
            const rightIds = ids.slice(k + 1);
            splitPoints.push({
              splitAfter: ids[k],
              label: `${formatSplitSidePreview(leftIds, tokenById, true)}  ／  ${formatSplitSidePreview(rightIds, tokenById, false)}`
            });
          }

          return {
            key: `${bStart}-${bEnd}`,
            bounds: [bStart, bEnd],
            contentIds: ids,
            leftSibling,
            rightSibling,
            splitPoints
          };
        }

        if (
          bStart <= targetStart &&
          targetEnd <= bEnd &&
          Array.isArray(ch.sub_chunks) &&
          ch.sub_chunks.length > 0
        ) {
          const found = searchList(ch.sub_chunks);
          if (found) return found;
        }
      }
      return null;
    }

    return searchList(rawChunks);
  }

  function inheritAiIntoEditBase() {
    const ctx = getAnalysisContext() || {};
    if (!ctx.aiAnalysis) return false;
    const aiBase = extractAiBaseOverrides(
      ctx.aiAnalysis,
      ctx.originalBaseAnalysis
    );
    currentTreeBaseOverrides = aiBase;
    currentTreeBaseType = aiBase.length > 0 ? "ai" : "base";
    currentTreeOverrides = [];
    currentChunkOps = [];
    currentEditActionOrder = [];
    updateAnalysisContext({
      baseAnalysis: ctx.aiAnalysis,
      chunkAnalysisSource: "base",
      treeAnalysisSource: "base",
      isChunkAiNoteOpen: false,
      isTreeAiNoteOpen: false
    });
    return true;
  }

  function buildCurrentEditStateSnapshot() {
    const ctx = getAnalysisContext() || {};
    if (ctx.chunkAnalysisSource === "ai" && ctx.aiAnalysis) {
      const aiBase = extractAiBaseOverrides(
        ctx.aiAnalysis,
        ctx.originalBaseAnalysis
      );
      if (aiBase.length === 0) return null;
      return {
        baseType: "ai",
        baseOverrides: aiBase,
        overrides: [],
        chunkOps: [],
        interpretationKey: ctx.interpretationKey || "tough"
      };
    }

    const hasBase = currentTreeBaseOverrides.length > 0;
    const hasManual = currentTreeOverrides.length > 0 || currentChunkOps.length > 0;
    if (!hasBase && !hasManual) return null;

    return {
      baseType: hasBase ? currentTreeBaseType : "base",
      baseOverrides: cloneOverrideList(currentTreeBaseOverrides),
      overrides: cloneOverrideList(currentTreeOverrides),
      chunkOps: cloneChunkOpsList(currentChunkOps),
      actionOrder: cloneActionOrderList(currentEditActionOrder),
      interpretationKey: ctx.interpretationKey || "tough"
    };
  }

  function findTreeEditHitEntity(el, treeContainer) {
    if (!el || !treeContainer) return null;

    const tokenEl = el.closest(".tree-hl-token[data-token-id]");
    if (tokenEl && treeContainer.contains(tokenEl)) {
      const tokenId = Number(tokenEl.dataset.tokenId);
      if (!Number.isInteger(tokenId)) return null;
      return {
        kind: "token",
        el: tokenEl,
        tokenIds: [tokenId],
        hlKey: String(tokenId),
        label: tokenEl.dataset.tokenText || `#${tokenId}`,
        anchorX: Number(tokenEl.dataset.cx) || 0,
        anchorY: Number(tokenEl.dataset.topY) || 0
      };
    }

    const nodeEl = el.closest(".tree-hl-node[data-hl-ids]");
    if (
      nodeEl &&
      treeContainer.contains(nodeEl) &&
      nodeEl.dataset.nodeRole !== "Sentence"
    ) {
      const tokenIds = parseHlIdsLocal(nodeEl.dataset.hlIds);
      if (tokenIds.length === 0) return null;
      const nodeLabel = nodeEl.dataset.nodeLabel || "";
      return {
        kind: "node",
        el: nodeEl,
        tokenIds,
        hlKey: nodeEl.dataset.hlIds,
        label: buildTreeEditPhraseLabel(tokenIds, nodeLabel),
        anchorX: Number(nodeEl.dataset.cx) || 0,
        anchorY: Number(nodeEl.dataset.cy) || 0
      };
    }

    return null;
  }

  function getChunkStageAnchorPoint(chunkEl) {
    if (!chunkEl || !chunkEditStage) return { x: 0, y: 0 };
    const stageRect = chunkEditStage.getBoundingClientRect();
    const rect = chunkEl.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2 - stageRect.left,
      y: rect.top + Math.min(18, rect.height / 2) - stageRect.top
    };
  }

  function findChunkEditHitEntity(el, chunksContainer) {
    if (!el || !chunksContainer) return null;
    if (el.closest(".chunk-toggle-btn")) return null;

    const headerHit = el.closest(".chunk-nested-header");
    const targetEl = headerHit
      ? headerHit.closest(".chunk-nested[data-hl-ids]")
      : el.closest(".chunk-hl-item[data-hl-ids]");
    if (!targetEl || !chunksContainer.contains(targetEl)) return null;

    const tokenIds = parseHlIdsLocal(targetEl.dataset.hlIds);
    if (tokenIds.length === 0) return null;

    const anchor = getChunkStageAnchorPoint(targetEl);
    return {
      kind: "chunk",
      el: targetEl,
      tokenIds,
      hlKey: tokenIds.join(","),
      label: buildTreeEditPhraseLabel(tokenIds, targetEl.textContent.trim()),
      anchorX: anchor.x,
      anchorY: anchor.y
    };
  }

  function getTreeEditExternalRoots(tokenIds) {
    const toks = getCurrentTreeTokens();
    const idSet = new Set(tokenIds);
    const inSpan = toks.filter((t) => t && idSet.has(t.id) && t.pos !== "PUNCT");
    if (inSpan.length === 0) return [];
    const ext = inSpan.filter((t) => !idSet.has(t.head_id) || t.head_id === t.id);
    return ext.length > 0 ? ext : inSpan;
  }

  function resolveTreeEditSourceHeadIds(entity) {
    if (!entity || !Array.isArray(entity.tokenIds) || entity.tokenIds.length === 0) {
      return [];
    }
    if (entity.kind === "token") {
      return [entity.tokenIds[0]];
    }
    return getTreeEditExternalRoots(entity.tokenIds).map((t) => t.id);
  }

  function resolveTreeEditTargetHeadId(entity) {
    if (!entity || !Array.isArray(entity.tokenIds) || entity.tokenIds.length === 0) {
      return null;
    }
    if (entity.kind === "token") {
      return entity.tokenIds[0];
    }
    const roots = getTreeEditExternalRoots(entity.tokenIds);
    if (roots.length === 0) return null;
    if (roots.length === 1) return roots[0].id;

    const explicitRoot = roots.find((t) => t.dep === "ROOT");
    if (explicitRoot) return explicitRoot.id;

    let best = roots[0];
    let bestScore = TREE_EDIT_HEAD_POS_PRIORITY[best.pos] || 0;
    for (let i = 1; i < roots.length; i++) {
      const cand = roots[i];
      const score = TREE_EDIT_HEAD_POS_PRIORITY[cand.pos] || 0;
      if (
        score > bestScore ||
        (score === bestScore &&
          (cand.pos === "NOUN" || cand.pos === "PROPN") &&
          cand.id > best.id)
      ) {
        best = cand;
        bestScore = score;
      }
    }
    return best.id;
  }

  function resolveRoleOverrideParentVerbId(sourceId) {
    const toks = getCurrentTreeTokens();
    const byId = new Map(toks.filter((t) => t && Number.isInteger(t.id)).map((t) => [t.id, t]));
    const srcTok = byId.get(sourceId);

    if (srcTok && Number.isInteger(srcTok.head_id) && srcTok.head_id !== sourceId) {
      const directParent = byId.get(srcTok.head_id);
      if (directParent && (directParent.pos === "VERB" || directParent.pos === "AUX")) {
        return directParent.id;
      }
      let cur = directParent;
      let steps = 0;
      while (cur && steps < toks.length) {
        if (cur.id !== sourceId && (cur.pos === "VERB" || cur.pos === "AUX")) {
          return cur.id;
        }
        if (!Number.isInteger(cur.head_id) || cur.head_id === cur.id) break;
        cur = byId.get(cur.head_id);
        steps += 1;
      }
    }

    const rootTok = toks.find((t) => t && t.dep === "ROOT" && t.id !== sourceId);
    if (rootTok) return rootTok.id;

    const otherVerb = toks.find(
      (t) => t && t.id !== sourceId && (t.pos === "VERB" || t.pos === "AUX")
    );
    if (otherVerb) return otherVerb.id;

    const otherContent = toks.find(
      (t) => t && t.id !== sourceId && t.pos !== "PUNCT"
    );
    return otherContent ? otherContent.id : null;
  }

  function canConnectTreeEditEntities(sourceEntity, targetEntity) {
    if (!sourceEntity || !targetEntity) return false;
    if (
      sourceEntity.kind === targetEntity.kind &&
      sourceEntity.hlKey === targetEntity.hlKey
    ) {
      return false;
    }

    const targetHeadId = resolveTreeEditTargetHeadId(targetEntity);
    if (!Number.isInteger(targetHeadId)) return false;

    if (
      (sourceEntity.kind === "node" || sourceEntity.kind === "chunk") &&
      sourceEntity.tokenIds.includes(targetHeadId)
    ) {
      return false;
    }

    const sourceHeadIds = resolveTreeEditSourceHeadIds(sourceEntity).filter(
      (id) => id !== targetHeadId
    );
    return sourceHeadIds.length > 0;
  }

  function getTreeEditActionCount() {
    if (currentEditActionOrder.length > 0) {
      return currentEditActionOrder.length;
    }
    const seen = new Set();
    currentTreeOverrides.forEach((o, idx) => {
      seen.add(`d:${o.batchId !== undefined ? o.batchId : idx}`);
    });
    currentChunkOps.forEach((op, idx) => {
      seen.add(`c:${op.batchId !== undefined ? op.batchId : idx}`);
    });
    return seen.size;
  }

  function clearTreeEditDragLayer() {
    const layer = document.querySelector("#en-tree svg .tree-edit-drag-layer");
    if (layer) {
      layer.innerHTML = "";
    }
  }

  function clearChunkEditDragLayer() {
    if (chunkEditDragSvg) {
      chunkEditDragSvg.innerHTML = "";
    }
  }

  function clearTreeEditTargetHighlights() {
    document
      .querySelectorAll(
        "#en-tree .tree-hl-token.is-edit-target, #en-tree .tree-hl-node.is-edit-target, #en-chunks .chunk-hl-item.is-edit-target"
      )
      .forEach((el) => {
        el.classList.remove("is-edit-target");
      });
  }

  function applyTreeEditTargetHighlights(targetEntity, treeContainer) {
    clearTreeEditTargetHighlights();
    if (!targetEntity || !treeContainer) return;
    if (targetEntity.el) {
      targetEntity.el.classList.add("is-edit-target");
    }
    if (targetEntity.kind === "node") {
      const targetIdSet = new Set(targetEntity.tokenIds);
      treeContainer.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
        if (targetIdSet.has(Number(el.dataset.tokenId))) {
          el.classList.add("is-edit-target");
        }
      });
    }
  }

  function applyChunkEditTargetHighlights(targetEntity) {
    clearTreeEditTargetHighlights();
    if (!targetEntity || !targetEntity.el) return;
    targetEntity.el.classList.add("is-edit-target");
  }

  function cancelTreeEditDrag() {
    const treeContainer = document.getElementById("en-tree");
    if (treeEditDragState && treeContainer) {
      try {
        if (treeContainer.hasPointerCapture(treeEditDragState.pointerId)) {
          treeContainer.releasePointerCapture(treeEditDragState.pointerId);
        }
      } catch (_) { }
    }
    treeEditDragState = null;
    if (treeContainer) {
      treeContainer.classList.remove("is-edit-dragging");
    }

    const chunksContainer = document.getElementById("en-chunks");
    if (chunkEditDragState && chunksContainer) {
      try {
        if (chunksContainer.hasPointerCapture(chunkEditDragState.pointerId)) {
          chunksContainer.releasePointerCapture(chunkEditDragState.pointerId);
        }
      } catch (_) { }
    }
    chunkEditDragState = null;
    if (chunksContainer) {
      chunksContainer.classList.remove("is-edit-dragging");
    }

    clearTreeEditDragLayer();
    clearChunkEditDragLayer();
    clearTreeEditTargetHighlights();
    syncTreeEditOverlay();
    updateTreeEditHint();
  }

  function clearTreeEditSelection() {
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    syncTreeEditOverlay();
    updateTreeEditRoleBar();
    updateTreeEditHint();
  }

  function populateEditDetailPosSelect(selectEl, currentPosVal) {
    if (!selectEl) return;
    selectEl.innerHTML = "";
    let hasCurrent = false;
    TREE_EDIT_POS_OPTIONS.forEach((opt) => {
      const optionEl = document.createElement("option");
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      if (opt.value === currentPosVal) hasCurrent = true;
      selectEl.appendChild(optionEl);
    });
    if (currentPosVal && !hasCurrent) {
      const fallbackOpt = document.createElement("option");
      fallbackOpt.value = currentPosVal;
      fallbackOpt.textContent = `現在値 (${currentPosVal})`;
      selectEl.insertBefore(fallbackOpt, selectEl.firstChild);
    }
    if (currentPosVal) {
      selectEl.value = currentPosVal;
    }
  }

  function populateEditDetailDepSelect(selectEl, currentDep) {
    if (!selectEl) return;
    selectEl.innerHTML = "";
    let hasCurrent = false;
    TREE_EDIT_DEP_GROUPS.forEach((group) => {
      const optgroup = document.createElement("optgroup");
      optgroup.label = group.label;
      group.options.forEach((opt) => {
        const optionEl = document.createElement("option");
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
        if (opt.value === currentDep) hasCurrent = true;
        optgroup.appendChild(optionEl);
      });
      selectEl.appendChild(optgroup);
    });
    if (currentDep && !hasCurrent) {
      const currentGroup = document.createElement("optgroup");
      currentGroup.label = "現在値";
      const fallbackOpt = document.createElement("option");
      fallbackOpt.value = currentDep;
      fallbackOpt.textContent = `${currentDep}（現在値）`;
      currentGroup.appendChild(fallbackOpt);
      selectEl.insertBefore(currentGroup, selectEl.firstChild);
    }
    if (currentDep) {
      selectEl.value = currentDep;
    }
  }

  function syncTreeEditDetailApplyState() {
    const showDetail = Boolean(
      isTreeEditMode &&
      treeEditSelectedSource !== null &&
      isTreeEditDetailOpen &&
      Number.isInteger(treeEditDetailTokenId)
    );
    const tok = showDetail ? getCurrentTreeTokenById(treeEditDetailTokenId) : null;
    const currentPosVal = tok ? getTreeEditPosOptionValue(tok) : "";
    const currentDep = tok ? String(tok.dep || "") : "";

    getEditDetailPanels().forEach(({ wordSelect, posSelect, depSelect, applyBtn }) => {
      const posVal = posSelect ? posSelect.value : "";
      const depVal = depSelect ? depSelect.value : "";
      const posChanged = Boolean(tok && posVal && posVal !== currentPosVal);
      const depChanged = Boolean(
        tok && (depVal === "__AUTO__" || (depVal && depVal !== currentDep))
      );
      const canApply = Boolean(showDetail && tok && !isTreeEditBusy && (posChanged || depChanged));

      if (wordSelect) {
        wordSelect.disabled =
          isTreeEditBusy || !showDetail || wordSelect.options.length <= 1;
      }
      if (posSelect) {
        posSelect.disabled = isTreeEditBusy || !showDetail;
      }
      if (depSelect) {
        depSelect.disabled = isTreeEditBusy || !showDetail;
      }
      if (applyBtn) {
        applyBtn.disabled = !canApply;
      }
    });
  }

  function populateTreeEditDetailFields(targetTokenId) {
    if (!treeEditSelectedSource || !Number.isInteger(targetTokenId)) return;
    const toks = getCurrentTreeTokens();
    const idSet = new Set(treeEditSelectedSource.tokenIds || []);
    const spanTokens = toks
      .filter((t) => t && idSet.has(t.id) && t.pos !== "PUNCT")
      .sort((a, b) => a.id - b.id);
    const repHeadId = resolveTreeEditTargetHeadId(treeEditSelectedSource);
    const activeTok =
      spanTokens.find((t) => t.id === targetTokenId) ||
      getCurrentTreeTokenById(targetTokenId) ||
      spanTokens[0] ||
      null;

    if (!activeTok) return;
    treeEditDetailTokenId = activeTok.id;
    const currentPosVal = getTreeEditPosOptionValue(activeTok);
    const currentDep = String(activeTok.dep || "");

    getEditDetailPanels().forEach(({ wordSelect, posSelect, depSelect }) => {
      if (wordSelect) {
        wordSelect.innerHTML = "";
        const list = spanTokens.length > 0 ? spanTokens : [activeTok];
        list.forEach((t) => {
          const opt = document.createElement("option");
          opt.value = String(t.id);
          opt.textContent =
            list.length > 1 && t.id === repHeadId ? `${t.text}（代表語）` : t.text;
          wordSelect.appendChild(opt);
        });
        wordSelect.value = String(activeTok.id);
      }
      populateEditDetailPosSelect(posSelect, currentPosVal);
      populateEditDetailDepSelect(depSelect, currentDep);
    });

    syncTreeEditDetailApplyState();
  }

  function updateTreeEditDetailPanel(forcePopulate = false) {
    const hasSelection = Boolean(isTreeEditMode && treeEditSelectedSource !== null);
    const showDetail = Boolean(hasSelection && isTreeEditDetailOpen);

    if (showDetail) {
      const validIds = treeEditSelectedSource.tokenIds || [];
      if (
        !Number.isInteger(treeEditDetailTokenId) ||
        (validIds.length > 0 && !validIds.includes(treeEditDetailTokenId))
      ) {
        treeEditDetailTokenId = resolveTreeEditTargetHeadId(treeEditSelectedSource);
        forcePopulate = true;
      }
    }

    getEditDetailPanels().forEach(({ toggleBtn, panel }) => {
      if (toggleBtn) {
        toggleBtn.classList.toggle("is-open", showDetail);
        toggleBtn.setAttribute("aria-expanded", String(showDetail));
        toggleBtn.disabled = isTreeEditBusy || !hasSelection;
      }
      if (panel) {
        panel.classList.toggle("hidden", !showDetail);
        panel.setAttribute("aria-hidden", String(!showDetail));
      }
    });

    if (showDetail && forcePopulate && Number.isInteger(treeEditDetailTokenId)) {
      populateTreeEditDetailFields(treeEditDetailTokenId);
    } else {
      syncTreeEditDetailApplyState();
    }
  }

  function setTreeEditDetailOpen(open) {
    if (!isTreeEditMode || !treeEditSelectedSource) {
      isTreeEditDetailOpen = false;
      updateTreeEditDetailPanel(false);
      return;
    }
    const nextOpen = Boolean(open);
    isTreeEditDetailOpen = nextOpen;
    if (nextOpen) {
      if (
        !Number.isInteger(treeEditDetailTokenId) ||
        !(treeEditSelectedSource.tokenIds || []).includes(treeEditDetailTokenId)
      ) {
        treeEditDetailTokenId = resolveTreeEditTargetHeadId(treeEditSelectedSource);
      }
      updateTreeEditDetailPanel(true);
    } else {
      updateTreeEditDetailPanel(false);
    }
  }

  function updateChunkEditStructBar(forcePopulate = false) {
    if (!chunkEditStructBar) return;
    if (!isTreeEditMode || !treeEditSelectedSource) {
      chunkEditStructBar.classList.add("hidden");
      if (chunkEditSplitSelect) {
        chunkEditSplitSelect.dataset.targetKey = "";
      }
      return;
    }

    const ctx = findChunkEditStructContext(treeEditSelectedSource.tokenIds);
    if (!ctx) {
      chunkEditStructBar.classList.add("hidden");
      if (chunkEditSplitSelect) {
        chunkEditSplitSelect.dataset.targetKey = "";
      }
      return;
    }

    const canMergeLeft = Boolean(ctx.leftSibling);
    const canMergeRight = Boolean(ctx.rightSibling);
    const canSplit = ctx.splitPoints.length > 0;

    if (!canMergeLeft && !canMergeRight && !canSplit) {
      chunkEditStructBar.classList.add("hidden");
      return;
    }

    chunkEditStructBar.classList.remove("hidden");

    if (chunkEditMergeLeftBtn) {
      chunkEditMergeLeftBtn.disabled = isTreeEditBusy || !canMergeLeft;
      chunkEditMergeLeftBtn.title = canMergeLeft
        ? `左の「${ctx.leftSibling.label}」と1つのチャンクに結合`
        : "左に結合できるチャンクがありません";
    }
    if (chunkEditMergeRightBtn) {
      chunkEditMergeRightBtn.disabled = isTreeEditBusy || !canMergeRight;
      chunkEditMergeRightBtn.title = canMergeRight
        ? `右の「${ctx.rightSibling.label}」と1つのチャンクに結合`
        : "右に結合できるチャンクがありません";
    }
    if (chunkEditSplitGroup) {
      chunkEditSplitGroup.classList.toggle("hidden", !canSplit);
    }
    if (chunkEditSplitSelect && canSplit) {
      if (forcePopulate || chunkEditSplitSelect.dataset.targetKey !== ctx.key) {
        chunkEditSplitSelect.innerHTML = "";
        ctx.splitPoints.forEach((pt) => {
          const opt = document.createElement("option");
          opt.value = String(pt.splitAfter);
          opt.textContent = pt.label;
          chunkEditSplitSelect.appendChild(opt);
        });
        chunkEditSplitSelect.dataset.targetKey = ctx.key;
      }
      chunkEditSplitSelect.disabled = isTreeEditBusy;
    }
    if (chunkEditSplitBtn) {
      chunkEditSplitBtn.disabled = isTreeEditBusy || !canSplit;
    }
  }

  function updateTreeEditRoleBar(forcePopulateDetail = false) {
    const showBar = Boolean(isTreeEditMode && treeEditSelectedSource !== null);
    const targetText = showBar
      ? `「${treeEditSelectedSource.label || ""}」の役割を変更:`
      : "";

    [
      { bar: treeEditRoleBar, labelEl: treeEditRoleTarget },
      { bar: chunkEditRoleBar, labelEl: chunkEditRoleTarget }
    ].forEach(({ bar, labelEl }) => {
      if (!bar) return;
      bar.classList.toggle("hidden", !showBar);
      if (labelEl) {
        labelEl.textContent = targetText;
      }
      bar.querySelectorAll(".edit-role-btn").forEach((btn) => {
        btn.disabled = isTreeEditBusy || !showBar;
      });
    });

    updateChunkEditStructBar(forcePopulateDetail);
    updateTreeEditDetailPanel(forcePopulateDetail);
  }

  function updateTreeEditHint() {
    if (!isTreeEditMode) return;
    if (treeEditSelectedSource !== null) {
      const label = treeEditSelectedSource.label || "";
      setTreeEditHint(
        `「${label}」を選択中：新しい係り先の単語またはフレーズ（楕円）をタップするか、上の役割ボタン（S/V/O/C/M）で変更してください（同じ要素または余白タップで解除）。`,
        "tree"
      );
      setTreeEditHint(
        `「${label}」を選択中：新しい係り先のチャンクをタップするか、上の役割ボタン（S/V/O/C/M）で変更してください（同じチャンクまたは余白タップで解除）。`,
        "chunk"
      );
      return;
    }
    setTreeEditHint(TREE_EDIT_DEFAULT_HINT, "tree");
    setTreeEditHint(CHUNK_EDIT_DEFAULT_HINT, "chunk");
  }

  function syncTreeEditOverlay() {
    const activeSource =
      treeEditDragState && treeEditDragState.isDragging
        ? treeEditDragState.source
        : (chunkEditDragState && chunkEditDragState.isDragging
          ? chunkEditDragState.source
          : treeEditSelectedSource);
    const activeSourceIdSet = activeSource
      ? new Set(activeSource.tokenIds || [])
      : new Set();

    const treeContainer = document.getElementById("en-tree");
    if (treeContainer) {
      treeContainer.classList.toggle("is-edit-mode", isTreeEditMode);
      treeContainer.classList.toggle("is-edit-busy", isTreeEditMode && isTreeEditBusy);

      treeContainer.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
        const tid = Number(el.dataset.tokenId);
        el.classList.toggle("is-edit-source", isTreeEditMode && activeSourceIdSet.has(tid));
      });

      treeContainer.querySelectorAll(".tree-hl-node[data-hl-ids]").forEach((el) => {
        const isMatchedNode =
          isTreeEditMode &&
          activeSource &&
          activeSource.kind === "node" &&
          el.dataset.hlIds === activeSource.hlKey;
        el.classList.toggle("is-edit-source", Boolean(isMatchedNode));
      });
    }

    const chunksContainer = document.getElementById("en-chunks");
    if (chunksContainer) {
      chunksContainer.classList.toggle("is-edit-mode", isTreeEditMode);
      chunksContainer.classList.toggle("is-edit-busy", isTreeEditMode && isTreeEditBusy);

      chunksContainer.querySelectorAll(".chunk-hl-item[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIdsLocal(el.dataset.hlIds);
        const elKey = elIds.join(",");
        const isMatchedSource =
          isTreeEditMode &&
          activeSource &&
          elKey &&
          elKey === activeSource.hlKey;
        el.classList.toggle("is-edit-source", Boolean(isMatchedSource));
      });
    }
  }

  function updateTreeEditUi() {
    const ctx = getAnalysisContext() || {};
    const actionCount = getTreeEditActionCount();
    const hasManual = actionCount > 0;
    const hasAiBase =
      currentTreeBaseType === "ai" && currentTreeBaseOverrides.length > 0;
    const hasAnalysis = Boolean(ctx.baseAnalysis && ctx.baseAnalysis.text);

    [treeEditModeBtn, chunkEditModeBtn].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle("is-active", isTreeEditMode);
      btn.setAttribute("aria-pressed", String(isTreeEditMode));
      btn.disabled = !hasAnalysis;
    });
    [treeEditBaseBadge, chunkEditBaseBadge].forEach((badge) => {
      if (badge) badge.classList.toggle("hidden", !hasAiBase);
    });
    [treeEditCount, chunkEditCount].forEach((el) => {
      if (el) el.textContent = `手動変更: ${actionCount}件`;
    });
    [treeEditStatus, chunkEditStatus].forEach((el) => {
      if (el) el.classList.toggle("hidden", !isTreeEditBusy);
    });
    [treeEditUndoBtn, chunkEditUndoBtn].forEach((btn) => {
      if (btn) btn.disabled = isTreeEditBusy || !hasManual;
    });
    [treeEditResetBtn, chunkEditResetBtn].forEach((btn) => {
      if (!btn) return;
      btn.disabled = isTreeEditBusy || (!hasManual && !hasAiBase);
      btn.textContent = hasAiBase && hasManual ? "AI補正に戻す" : "自動解析に戻す";
    });
    [treeEditExitBtn, chunkEditExitBtn].forEach((btn) => {
      if (btn) btn.disabled = isTreeEditBusy;
    });

    updateTreeEditRoleBar();
    syncTreeEditOverlay();
    updateTreeEditHint();
  }

  function setTreeEditMode(active, options = {}) {
    const nextActive = Boolean(active);
    const animate = options.animate !== false;
    const keepSource = Boolean(options && options.keepSource);
    const ctx = getAnalysisContext() || {};

    if (nextActive) {
      if (!ctx.baseAnalysis || !ctx.baseAnalysis.text) return;
      onBeforeEnterEditMode();
      clearTreeEditError();
      treeEditSelectedSource = null;
      treeEditDetailTokenId = null;
      isTreeEditDetailOpen = false;
      isTreeEditMode = true;

      if (ctx.chunkAnalysisSource === "ai" || ctx.treeAnalysisSource === "ai") {
        const hasExistingAiManual =
          currentTreeBaseType === "ai" &&
          (currentTreeOverrides.length > 0 || currentChunkOps.length > 0);
        if (hasExistingAiManual) {
          updateAnalysisContext({
            chunkAnalysisSource: "base",
            treeAnalysisSource: "base",
            isChunkAiNoteOpen: false,
            isTreeAiNoteOpen: false
          });
        } else {
          inheritAiIntoEditBase();
        }
        onSyncAiUi();
        onRenderCurrentBase();
      }

      if (treeEditBar) {
        setSmoothCollapseOpen(treeEditBar, true, { animate });
      }
      if (chunkEditBar) {
        setSmoothCollapseOpen(chunkEditBar, true, { animate });
      }
      updateTreeEditUi();
    } else {
      cancelTreeEditDrag();
      treeEditSelectedSource = null;
      treeEditDetailTokenId = null;
      isTreeEditDetailOpen = false;
      isTreeEditMode = false;
      clearTreeEditError();

      const hasManual =
        currentTreeOverrides.length > 0 || currentChunkOps.length > 0;
      if (currentTreeBaseType === "ai" && !hasManual && ctx.aiAnalysis) {
        const patch = {};
        if (ctx.originalBaseAnalysis) {
          patch.baseAnalysis = ctx.originalBaseAnalysis;
        }
        currentTreeBaseType = "base";
        currentTreeBaseOverrides = [];
        if (!keepSource) {
          patch.chunkAnalysisSource = "ai";
          patch.treeAnalysisSource = "ai";
        }
        if (Object.keys(patch).length > 0) {
          updateAnalysisContext(patch);
        }
        if (!keepSource) {
          onSyncAiUi();
          onSaveParagraphState();
        }
      }

      if (treeEditBar) {
        setSmoothCollapseOpen(treeEditBar, false, { animate });
      }
      if (chunkEditBar) {
        setSmoothCollapseOpen(chunkEditBar, false, { animate });
      }
      updateTreeEditUi();
    }
  }

  function resetTreeEditState() {
    abortActiveTreeEdit();
    cancelTreeEditDrag();
    updateAnalysisContext({ originalBaseAnalysis: null });
    currentTreeBaseType = "base";
    currentTreeBaseOverrides = [];
    currentTreeOverrides = [];
    currentChunkOps = [];
    currentEditActionOrder = [];
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    isTreeEditMode = false;
    clearTreeEditError();
    if (treeEditBar) {
      setSmoothCollapseOpen(treeEditBar, false, { animate: false });
    }
    if (chunkEditBar) {
      setSmoothCollapseOpen(chunkEditBar, false, { animate: false });
    }
    updateTreeEditUi();
  }

  function clientToTreeSvgPoint(svgEl, clientX, clientY) {
    try {
      if (typeof svgEl.getScreenCTM === "function") {
        const ctm = svgEl.getScreenCTM();
        if (ctm) {
          const pt = svgEl.createSVGPoint();
          pt.x = clientX;
          pt.y = clientY;
          const transformed = pt.matrixTransform(ctm.inverse());
          return { x: transformed.x, y: transformed.y };
        }
      }
    } catch (_) { }

    const rect = svgEl.getBoundingClientRect();
    const { width: baseWidth, height: baseHeight } = getTreeBaseSize();
    const scaleX = rect.width > 0 ? baseWidth / rect.width : 1;
    const scaleY = rect.height > 0 ? baseHeight / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  function drawTreeEditDragArrow(svgEl, startX, startY, endX, endY, isValidTarget) {
    const layer = svgEl ? svgEl.querySelector(".tree-edit-drag-layer") : null;
    if (!layer) return;
    layer.innerHTML = buildDragArrowSvgMarkup(startX, startY, endX, endY, isValidTarget, 12);
  }

  function drawChunkEditDragArrow(startX, startY, endX, endY, isValidTarget) {
    if (!chunkEditDragSvg || !chunkEditStage) return;
    const stageRect = chunkEditStage.getBoundingClientRect();
    const w = Math.max(1, Math.round(stageRect.width));
    const h = Math.max(1, Math.round(stageRect.height));
    chunkEditDragSvg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    chunkEditDragSvg.innerHTML = buildDragArrowSvgMarkup(
      startX,
      startY,
      endX,
      endY,
      isValidTarget,
      -28
    );
  }

  async function applyEditState(nextState = {}) {
    const ctx = getAnalysisContext() || {};
    if (!ctx.baseAnalysis || !ctx.baseAnalysis.text) return;

    const preservedBase = cloneOverrideList(
      nextState.baseOverrides !== undefined
        ? nextState.baseOverrides
        : currentTreeBaseOverrides
    );
    const sanitizedBase = stripBatchIdsFromOverrides(preservedBase);
    const nextBaseType =
      (nextState.baseType !== undefined ? nextState.baseType : currentTreeBaseType) === "ai" &&
      preservedBase.length > 0
        ? "ai"
        : "base";

    const preservedOverrides = cloneOverrideList(
      nextState.overrides !== undefined ? nextState.overrides : currentTreeOverrides
    );
    const sanitizedOverrides = stripBatchIdsFromOverrides(preservedOverrides);

    const preservedChunkOps = cloneChunkOpsList(
      nextState.chunkOps !== undefined ? nextState.chunkOps : currentChunkOps
    );
    const sanitizedChunkOps = stripBatchIdsFromChunkOps(preservedChunkOps);

    const preservedOrder = buildEditActionOrder(
      preservedOverrides,
      preservedChunkOps,
      nextState.actionOrder !== undefined
        ? nextState.actionOrder
        : currentEditActionOrder
    );

    if (
      sanitizedBase.length === 0 &&
      sanitizedOverrides.length === 0 &&
      sanitizedChunkOps.length === 0 &&
      ctx.originalBaseAnalysis
    ) {
      abortActiveTreeEdit();
      clearTreeEditError();
      currentTreeBaseType = "base";
      currentTreeBaseOverrides = [];
      currentTreeOverrides = [];
      currentChunkOps = [];
      currentEditActionOrder = [];
      treeEditSelectedSource = null;
      treeEditDetailTokenId = null;
      isTreeEditDetailOpen = false;
      updateAnalysisContext({
        baseAnalysis: ctx.originalBaseAnalysis,
        chunkAnalysisSource: "base",
        treeAnalysisSource: "base"
      });
      onSyncAiUi();
      updateTreeEditUi();
      onRenderCurrentBase();
      onSaveParagraphState();
      return;
    }

    if (
      nextBaseType === "ai" &&
      sanitizedOverrides.length === 0 &&
      sanitizedChunkOps.length === 0 &&
      ctx.aiAnalysis
    ) {
      abortActiveTreeEdit();
      clearTreeEditError();
      currentTreeBaseType = "ai";
      currentTreeBaseOverrides = preservedBase;
      currentTreeOverrides = [];
      currentChunkOps = [];
      currentEditActionOrder = [];
      treeEditSelectedSource = null;
      treeEditDetailTokenId = null;
      isTreeEditDetailOpen = false;
      updateAnalysisContext({
        baseAnalysis: ctx.aiAnalysis,
        chunkAnalysisSource: "base",
        treeAnalysisSource: "base"
      });
      onSyncAiUi();
      updateTreeEditUi();
      onRenderCurrentBase();
      onSaveParagraphState();
      return;
    }

    const token = getAuthToken();
    if (!token) {
      onAuthError();
      return;
    }

    abortActiveTreeEdit();
    const controller = new AbortController();
    treeEditAbortController = controller;
    const targetText = ctx.baseAnalysis.text;

    clearTreeEditError();
    isTreeEditBusy = true;
    updateTreeEditUi();

    const bodyPayload = { text: targetText };
    if (sanitizedBase.length > 0) bodyPayload.base_overrides = sanitizedBase;
    if (sanitizedOverrides.length > 0) bodyPayload.overrides = sanitizedOverrides;
    if (sanitizedChunkOps.length > 0) bodyPayload.chunk_ops = sanitizedChunkOps;

    try {
      const response = await fetch(`${apiBaseUrl}/analyze/english`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal
      });

      if (response.status === 401 || response.status === 403) {
        onAuthError();
        throw new Error("パスワードが正しくありません。再度入力してください。");
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.detail || `変更の反映に失敗しました (Status: ${response.status})`
        );
      }

      onServerOnline();

      const latestCtx = getAnalysisContext() || {};
      if (!latestCtx.baseAnalysis || latestCtx.baseAnalysis.text !== targetText) {
        return;
      }

      const patch = {
        baseAnalysis: data,
        chunkAnalysisSource: "base",
        treeAnalysisSource: "base",
        isChunkAiNoteOpen: false,
        isTreeAiNoteOpen: false
      };
      if (
        sanitizedBase.length === 0 &&
        sanitizedOverrides.length === 0 &&
        sanitizedChunkOps.length === 0
      ) {
        patch.originalBaseAnalysis = data;
      }

      currentTreeBaseType = nextBaseType;
      currentTreeBaseOverrides = preservedBase;
      currentTreeOverrides = preservedOverrides;
      currentChunkOps = preservedChunkOps;
      currentEditActionOrder = preservedOrder;
      treeEditSelectedSource = null;
      treeEditDetailTokenId = null;
      isTreeEditDetailOpen = false;
      treeEditAbortController = null;
      isTreeEditBusy = false;

      updateAnalysisContext(patch);
      onSyncAiUi();
      updateTreeEditUi();
      onRenderCurrentBase();
      onSaveParagraphState();
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      const latestCtx = getAnalysisContext() || {};
      if (latestCtx.baseAnalysis && latestCtx.baseAnalysis.text === targetText) {
        showTreeEditError(
          err.message || "変更の反映に失敗しました。通信状況を確認して再度お試しください。"
        );
      }
    } finally {
      if (treeEditAbortController === controller) {
        treeEditAbortController = null;
        isTreeEditBusy = false;
        updateTreeEditUi();
      }
    }
  }

  function applyTreeDependencyOverrides(sourceHeadIds, targetHeadId) {
    if (
      !Array.isArray(sourceHeadIds) ||
      sourceHeadIds.length === 0 ||
      !Number.isInteger(targetHeadId)
    ) {
      return;
    }

    const uniqueSourceIds = Array.from(
      new Set(sourceHeadIds.filter((id) => Number.isInteger(id)))
    );
    const changedSourceIds = uniqueSourceIds.filter((tokenId) => {
      const tok = getCurrentTreeTokenById(tokenId);
      if (!tok) return true;
      if (tokenId === targetHeadId) {
        return !(tok.dep === "ROOT" && tok.head_id === tokenId);
      }
      return tok.head_id !== targetHeadId;
    });

    if (changedSourceIds.length === 0) {
      clearTreeEditSelection();
      return;
    }

    const batchId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nextOverrides = [
      ...currentTreeOverrides,
      ...changedSourceIds.map((tokenId) => ({
        token_id: tokenId,
        head_id: targetHeadId,
        batchId
      }))
    ];
    applyEditState({
      overrides: nextOverrides,
      actionOrder: [...currentEditActionOrder, { kind: "dep", batchId }]
    });
  }

  function applyTreeRoleOverride(entity, roleCode) {
    if (!entity || !roleCode || isTreeEditBusy) return;
    const code = String(roleCode).trim().toUpperCase();
    const batchId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (code === "V") {
      const rootId = resolveTreeEditTargetHeadId(entity);
      if (!Number.isInteger(rootId)) return;
      const nextOverrides = [
        ...currentTreeOverrides,
        {
          token_id: rootId,
          head_id: rootId,
          dep: "ROLE:V",
          batchId
        }
      ];
      applyEditState({
        overrides: nextOverrides,
        actionOrder: [...currentEditActionOrder, { kind: "dep", batchId }]
      });
      return;
    }

    const sourceHeadIds = resolveTreeEditSourceHeadIds(entity);
    if (sourceHeadIds.length === 0) return;

    const newEntries = [];
    sourceHeadIds.forEach((sourceId) => {
      const parentVerbId = resolveRoleOverrideParentVerbId(sourceId);
      if (Number.isInteger(parentVerbId) && parentVerbId !== sourceId) {
        newEntries.push({
          token_id: sourceId,
          head_id: parentVerbId,
          dep: `ROLE:${code}`,
          batchId
        });
      }
    });

    if (newEntries.length === 0) {
      clearTreeEditSelection();
      return;
    }

    applyEditState({
      overrides: [...currentTreeOverrides, ...newEntries],
      actionOrder: [...currentEditActionOrder, { kind: "dep", batchId }]
    });
  }

  function applyTreeDetailOverride(tokenId, posOptionVal, depOptionVal) {
    if (!Number.isInteger(tokenId) || isTreeEditBusy) return;
    const tok = getCurrentTreeTokenById(tokenId);
    if (!tok) return;

    const { pos: nextPos, tag: nextTag } = parseTreeEditPosOption(posOptionVal);
    const currentPosVal = getTreeEditPosOptionValue(tok);
    const posChanged = Boolean(nextPos) && posOptionVal !== currentPosVal;

    const isAutoDep = depOptionVal === "__AUTO__";
    const depChanged = isAutoDep || (Boolean(depOptionVal) && depOptionVal !== tok.dep);

    if (!posChanged && !depChanged) {
      return;
    }

    let targetHeadId = Number.isInteger(tok.head_id) ? tok.head_id : tokenId;
    let targetDep = undefined;

    if (isAutoDep) {
      targetDep = undefined;
    } else if (depChanged) {
      targetDep = depOptionVal;
      if (depOptionVal === "ROOT") {
        targetHeadId = tokenId;
      } else if (targetHeadId === tokenId) {
        const parentVerbId = resolveRoleOverrideParentVerbId(tokenId);
        if (Number.isInteger(parentVerbId) && parentVerbId !== tokenId) {
          targetHeadId = parentVerbId;
        }
      }
    } else if (posChanged) {
      targetDep = undefined;
    }

    const batchId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const entry = {
      token_id: tokenId,
      head_id: targetHeadId,
      batchId
    };
    if (targetDep) {
      entry.dep = targetDep;
    }
    if (posChanged && nextPos) {
      entry.pos = nextPos;
      if (nextTag) {
        entry.tag = nextTag;
      }
    }

    applyEditState({
      overrides: [...currentTreeOverrides, entry],
      actionOrder: [...currentEditActionOrder, { kind: "dep", batchId }]
    });
  }

  function applyChunkMergeAction(direction) {
    if (!isTreeEditMode || isTreeEditBusy || !treeEditSelectedSource) return;
    const ctx = findChunkEditStructContext(treeEditSelectedSource.tokenIds);
    if (!ctx) return;

    let mergeStart = null;
    let mergeEnd = null;
    if (direction === "left" && ctx.leftSibling) {
      mergeStart = ctx.leftSibling.bounds[0];
      mergeEnd = ctx.bounds[1];
    } else if (direction === "right" && ctx.rightSibling) {
      mergeStart = ctx.bounds[0];
      mergeEnd = ctx.rightSibling.bounds[1];
    } else {
      return;
    }

    const batchId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nextChunkOps = [
      ...currentChunkOps,
      {
        op: "merge",
        start: mergeStart,
        end: mergeEnd,
        batchId
      }
    ];
    applyEditState({
      chunkOps: nextChunkOps,
      actionOrder: [...currentEditActionOrder, { kind: "chunk", batchId }]
    });
  }

  function applyChunkSplitAction() {
    if (!isTreeEditMode || isTreeEditBusy || !treeEditSelectedSource || !chunkEditSplitSelect) {
      return;
    }
    const ctx = findChunkEditStructContext(treeEditSelectedSource.tokenIds);
    if (!ctx || ctx.splitPoints.length === 0) return;

    const splitAfter = Number(chunkEditSplitSelect.value);
    if (
      !Number.isInteger(splitAfter) ||
      splitAfter < ctx.bounds[0] ||
      splitAfter >= ctx.bounds[1]
    ) {
      return;
    }

    const batchId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nextChunkOps = [
      ...currentChunkOps,
      {
        op: "split",
        start: ctx.bounds[0],
        end: ctx.bounds[1],
        split_after: splitAfter,
        batchId
      }
    ];
    applyEditState({
      chunkOps: nextChunkOps,
      actionOrder: [...currentEditActionOrder, { kind: "chunk", batchId }]
    });
  }

  function connectTreeEditEntities(sourceEntity, targetEntity) {
    if (!canConnectTreeEditEntities(sourceEntity, targetEntity)) {
      clearTreeEditSelection();
      return;
    }
    const targetHeadId = resolveTreeEditTargetHeadId(targetEntity);
    const sourceHeadIds = resolveTreeEditSourceHeadIds(sourceEntity).filter(
      (id) => id !== targetHeadId
    );
    applyTreeDependencyOverrides(sourceHeadIds, targetHeadId);
  }

  function undoLastTreeEditAction() {
    if (isTreeEditBusy) return;
    const order = buildEditActionOrder(
      currentTreeOverrides,
      currentChunkOps,
      currentEditActionOrder
    );
    if (order.length === 0) return;

    const last = order[order.length - 1];
    const nextOrder = order.slice(0, -1);
    if (last.kind === "chunk") {
      const nextChunkOps = currentChunkOps.filter(
        (op) => String(op.batchId) !== last.batchId
      );
      applyEditState({
        chunkOps: nextChunkOps,
        actionOrder: nextOrder
      });
    } else {
      const nextOverrides = currentTreeOverrides.filter(
        (o) => String(o.batchId) !== last.batchId
      );
      applyEditState({
        overrides: nextOverrides,
        actionOrder: nextOrder
      });
    }
  }

  function resetTreeEditActions() {
    if (isTreeEditBusy) return;
    const hasManual =
      currentTreeOverrides.length > 0 || currentChunkOps.length > 0;
    const hasAiBase =
      currentTreeBaseType === "ai" && currentTreeBaseOverrides.length > 0;

    if (hasAiBase && hasManual) {
      applyEditState({
        baseType: "ai",
        baseOverrides: currentTreeBaseOverrides,
        overrides: [],
        chunkOps: [],
        actionOrder: []
      });
    } else if (hasAiBase || hasManual) {
      applyEditState({
        baseType: "base",
        baseOverrides: [],
        overrides: [],
        chunkOps: [],
        actionOrder: []
      });
    }
  }

  function initTreeEditControls() {
    [treeEditModeBtn, chunkEditModeBtn].forEach((btn) => {
      if (btn) {
        btn.addEventListener("click", () => {
          setTreeEditMode(!isTreeEditMode);
        });
      }
    });
    [treeEditExitBtn, chunkEditExitBtn].forEach((btn) => {
      if (btn) {
        btn.addEventListener("click", () => {
          setTreeEditMode(false);
        });
      }
    });
    [treeEditUndoBtn, chunkEditUndoBtn].forEach((btn) => {
      if (btn) {
        btn.addEventListener("click", undoLastTreeEditAction);
      }
    });
    [treeEditResetBtn, chunkEditResetBtn].forEach((btn) => {
      if (btn) {
        btn.addEventListener("click", resetTreeEditActions);
      }
    });

    if (chunkEditMergeLeftBtn) {
      chunkEditMergeLeftBtn.addEventListener("click", () => {
        applyChunkMergeAction("left");
      });
    }
    if (chunkEditMergeRightBtn) {
      chunkEditMergeRightBtn.addEventListener("click", () => {
        applyChunkMergeAction("right");
      });
    }
    if (chunkEditSplitBtn) {
      chunkEditSplitBtn.addEventListener("click", applyChunkSplitAction);
    }

    [treeEditRoleBar, chunkEditRoleBar].forEach((bar) => {
      if (!bar) return;
      bar.addEventListener("click", (e) => {
        const btn = e.target.closest(".edit-role-btn[data-edit-role]");
        if (!btn || !bar.contains(btn)) return;
        if (!isTreeEditMode || isTreeEditBusy || !treeEditSelectedSource) return;
        const roleCode = btn.dataset.editRole;
        if (roleCode) {
          applyTreeRoleOverride(treeEditSelectedSource, roleCode);
        }
      });
    });

    const detailPanels = getEditDetailPanels();
    detailPanels.forEach(({ toggleBtn, wordSelect, posSelect, depSelect, applyBtn }) => {
      if (toggleBtn) {
        toggleBtn.addEventListener("click", () => {
          if (!isTreeEditMode || isTreeEditBusy || !treeEditSelectedSource) return;
          setTreeEditDetailOpen(!isTreeEditDetailOpen);
        });
      }
      if (wordSelect) {
        wordSelect.addEventListener("change", () => {
          const nextId = Number(wordSelect.value);
          if (!Number.isInteger(nextId)) return;
          treeEditDetailTokenId = nextId;
          populateTreeEditDetailFields(nextId);
        });
      }
      if (posSelect) {
        posSelect.addEventListener("change", () => {
          const val = posSelect.value;
          detailPanels.forEach((p) => {
            if (p.posSelect && p.posSelect !== posSelect) {
              p.posSelect.value = val;
            }
          });
          syncTreeEditDetailApplyState();
        });
      }
      if (depSelect) {
        depSelect.addEventListener("change", () => {
          const val = depSelect.value;
          detailPanels.forEach((p) => {
            if (p.depSelect && p.depSelect !== depSelect) {
              p.depSelect.value = val;
            }
          });
          syncTreeEditDetailApplyState();
        });
      }
      if (applyBtn) {
        applyBtn.addEventListener("click", () => {
          if (!isTreeEditMode || isTreeEditBusy || !Number.isInteger(treeEditDetailTokenId)) {
            return;
          }
          applyTreeDetailOverride(
            treeEditDetailTokenId,
            posSelect ? posSelect.value : "",
            depSelect ? depSelect.value : ""
          );
        });
      }
    });

    const treeContainer = document.getElementById("en-tree");
    if (treeContainer) {
      let emptyTapStart = null;

      treeContainer.addEventListener("pointerdown", (e) => {
        if (!isTreeEditMode || isTreeEditBusy) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;

        const hitEntity = findTreeEditHitEntity(e.target, treeContainer);
        if (!hitEntity) {
          emptyTapStart = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
          return;
        }

        emptyTapStart = null;
        e.preventDefault();

        treeEditDragState = {
          pointerId: e.pointerId,
          source: hitEntity,
          startClientX: e.clientX,
          startClientY: e.clientY,
          isDragging: false,
          hoverTargetKey: null
        };

        try {
          treeContainer.setPointerCapture(e.pointerId);
        } catch (_) { }
      });

      treeContainer.addEventListener("pointermove", (e) => {
        if (!treeEditDragState || e.pointerId !== treeEditDragState.pointerId) return;

        const dist = Math.hypot(
          e.clientX - treeEditDragState.startClientX,
          e.clientY - treeEditDragState.startClientY
        );
        if (!treeEditDragState.isDragging && dist >= 8) {
          treeEditDragState.isDragging = true;
          treeContainer.classList.add("is-edit-dragging");
          syncTreeEditOverlay();
        }

        if (!treeEditDragState.isDragging) return;
        e.preventDefault();

        const svgEl = treeContainer.querySelector("svg");
        if (!svgEl) return;

        const source = treeEditDragState.source;
        const hitEl = document.elementFromPoint(e.clientX, e.clientY);
        const targetEntity = findTreeEditHitEntity(hitEl, treeContainer);
        const isValidTarget = canConnectTreeEditEntities(source, targetEntity);
        const nextHoverKey = isValidTarget
          ? `${targetEntity.kind}:${targetEntity.hlKey}`
          : null;

        if (treeEditDragState.hoverTargetKey !== nextHoverKey) {
          treeEditDragState.hoverTargetKey = nextHoverKey;
          applyTreeEditTargetHighlights(isValidTarget ? targetEntity : null, treeContainer);
        }

        let endPoint;
        if (isValidTarget && targetEntity) {
          endPoint = { x: targetEntity.anchorX, y: targetEntity.anchorY };
          setTreeEditHint(
            `「${source.label}」の係り先を「${targetEntity.label}」に変更します（離して確定）。`,
            "tree"
          );
        } else {
          endPoint = clientToTreeSvgPoint(svgEl, e.clientX, e.clientY);
          setTreeEditHint(
            `「${source.label}」を新しい係り先の単語またはフレーズ（楕円）までドラッグして離してください。`,
            "tree"
          );
        }

        drawTreeEditDragArrow(
          svgEl,
          source.anchorX,
          source.anchorY,
          endPoint.x,
          endPoint.y,
          isValidTarget
        );
      });

      function finishTreeEditPointer(e, canceled = false) {
        if (emptyTapStart && e.pointerId === emptyTapStart.pointerId) {
          const moved = Math.hypot(e.clientX - emptyTapStart.x, e.clientY - emptyTapStart.y);
          emptyTapStart = null;
          if (!canceled && moved < 6 && treeEditSelectedSource !== null) {
            clearTreeEditSelection();
          }
          return;
        }

        if (!treeEditDragState || e.pointerId !== treeEditDragState.pointerId) return;

        const state = treeEditDragState;
        try {
          if (treeContainer.hasPointerCapture(e.pointerId)) {
            treeContainer.releasePointerCapture(e.pointerId);
          }
        } catch (_) { }

        treeEditDragState = null;
        treeContainer.classList.remove("is-edit-dragging");
        clearTreeEditDragLayer();
        clearTreeEditTargetHighlights();

        if (canceled) {
          syncTreeEditOverlay();
          updateTreeEditRoleBar();
          updateTreeEditHint();
          return;
        }

        if (state.isDragging) {
          const hitEl = document.elementFromPoint(e.clientX, e.clientY);
          const targetEntity = findTreeEditHitEntity(hitEl, treeContainer);
          if (canConnectTreeEditEntities(state.source, targetEntity)) {
            connectTreeEditEntities(state.source, targetEntity);
          } else {
            syncTreeEditOverlay();
            updateTreeEditRoleBar();
            updateTreeEditHint();
          }
          return;
        }

        // タップ操作（1回目：選択＆役割変更バー表示 / 2回目：別要素へ接続・同じ要素なら選択解除）
        const tapped = state.source;
        if (treeEditSelectedSource === null) {
          treeEditSelectedSource = tapped;
          treeEditDetailTokenId = resolveTreeEditTargetHeadId(tapped);
          syncTreeEditOverlay();
          updateTreeEditRoleBar(true);
          updateTreeEditHint();
        } else if (
          treeEditSelectedSource.kind === tapped.kind &&
          treeEditSelectedSource.hlKey === tapped.hlKey
        ) {
          clearTreeEditSelection();
        } else if (canConnectTreeEditEntities(treeEditSelectedSource, tapped)) {
          const source = treeEditSelectedSource;
          treeEditSelectedSource = null;
          treeEditDetailTokenId = null;
          isTreeEditDetailOpen = false;
          updateTreeEditRoleBar();
          connectTreeEditEntities(source, tapped);
        } else {
          treeEditSelectedSource = tapped;
          treeEditDetailTokenId = resolveTreeEditTargetHeadId(tapped);
          syncTreeEditOverlay();
          updateTreeEditRoleBar(true);
          updateTreeEditHint();
        }
      }

      treeContainer.addEventListener("pointerup", (e) => finishTreeEditPointer(e, false));
      treeContainer.addEventListener("pointercancel", (e) => finishTreeEditPointer(e, true));
    }

    const chunksContainer = document.getElementById("en-chunks");
    if (chunksContainer) {
      let emptyChunkTapStart = null;

      chunksContainer.addEventListener("pointerdown", (e) => {
        if (!isTreeEditMode || isTreeEditBusy) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (e.target.closest(".chunk-toggle-btn")) return;

        const hitEntity = findChunkEditHitEntity(e.target, chunksContainer);
        if (!hitEntity) {
          emptyChunkTapStart = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
          return;
        }

        emptyChunkTapStart = null;
        e.preventDefault();

        chunkEditDragState = {
          pointerId: e.pointerId,
          source: hitEntity,
          startClientX: e.clientX,
          startClientY: e.clientY,
          isDragging: false,
          hoverTargetKey: null
        };

        try {
          chunksContainer.setPointerCapture(e.pointerId);
        } catch (_) { }
      });

      chunksContainer.addEventListener("pointermove", (e) => {
        if (!chunkEditDragState || e.pointerId !== chunkEditDragState.pointerId) return;

        const dist = Math.hypot(
          e.clientX - chunkEditDragState.startClientX,
          e.clientY - chunkEditDragState.startClientY
        );
        if (!chunkEditDragState.isDragging && dist >= 8) {
          chunkEditDragState.isDragging = true;
          chunksContainer.classList.add("is-edit-dragging");
          syncTreeEditOverlay();
        }

        if (!chunkEditDragState.isDragging) return;
        e.preventDefault();
        if (!chunkEditStage) return;

        const source = chunkEditDragState.source;
        const startPt = getChunkStageAnchorPoint(source.el);
        const hitEl = document.elementFromPoint(e.clientX, e.clientY);
        const targetEntity = findChunkEditHitEntity(hitEl, chunksContainer);
        const isValidTarget = canConnectTreeEditEntities(source, targetEntity);
        const nextHoverKey = isValidTarget ? targetEntity.hlKey : null;

        if (chunkEditDragState.hoverTargetKey !== nextHoverKey) {
          chunkEditDragState.hoverTargetKey = nextHoverKey;
          applyChunkEditTargetHighlights(isValidTarget ? targetEntity : null);
        }

        let endPt;
        if (isValidTarget && targetEntity) {
          endPt = getChunkStageAnchorPoint(targetEntity.el);
          setTreeEditHint(
            `「${source.label}」の係り先を「${targetEntity.label}」に変更します（離して確定）。`,
            "chunk"
          );
        } else {
          const stageRect = chunkEditStage.getBoundingClientRect();
          endPt = {
            x: e.clientX - stageRect.left,
            y: e.clientY - stageRect.top
          };
          setTreeEditHint(
            `「${source.label}」を新しい係り先のチャンクまでドラッグして離してください。`,
            "chunk"
          );
        }

        drawChunkEditDragArrow(startPt.x, startPt.y, endPt.x, endPt.y, isValidTarget);
      });

      function finishChunkEditPointer(e, canceled = false) {
        if (emptyChunkTapStart && e.pointerId === emptyChunkTapStart.pointerId) {
          const moved = Math.hypot(
            e.clientX - emptyChunkTapStart.x,
            e.clientY - emptyChunkTapStart.y
          );
          emptyChunkTapStart = null;
          if (!canceled && moved < 6 && treeEditSelectedSource !== null) {
            clearTreeEditSelection();
          }
          return;
        }

        if (!chunkEditDragState || e.pointerId !== chunkEditDragState.pointerId) return;

        const state = chunkEditDragState;
        try {
          if (chunksContainer.hasPointerCapture(e.pointerId)) {
            chunksContainer.releasePointerCapture(e.pointerId);
          }
        } catch (_) { }

        chunkEditDragState = null;
        chunksContainer.classList.remove("is-edit-dragging");
        clearChunkEditDragLayer();
        clearTreeEditTargetHighlights();

        if (canceled) {
          syncTreeEditOverlay();
          updateTreeEditRoleBar();
          updateTreeEditHint();
          return;
        }

        if (state.isDragging) {
          const hitEl = document.elementFromPoint(e.clientX, e.clientY);
          const targetEntity = findChunkEditHitEntity(hitEl, chunksContainer);
          if (canConnectTreeEditEntities(state.source, targetEntity)) {
            connectTreeEditEntities(state.source, targetEntity);
          } else {
            syncTreeEditOverlay();
            updateTreeEditRoleBar();
            updateTreeEditHint();
          }
          return;
        }

        // チャンクのタップ操作（1回目：選択＆役割変更バー表示 / 2回目：別チャンクへ接続・同じチャンクなら選択解除）
        const tapped = state.source;
        if (treeEditSelectedSource === null) {
          treeEditSelectedSource = tapped;
          treeEditDetailTokenId = resolveTreeEditTargetHeadId(tapped);
          syncTreeEditOverlay();
          updateTreeEditRoleBar(true);
          updateTreeEditHint();
        } else if (treeEditSelectedSource.hlKey === tapped.hlKey) {
          clearTreeEditSelection();
        } else if (canConnectTreeEditEntities(treeEditSelectedSource, tapped)) {
          const source = treeEditSelectedSource;
          treeEditSelectedSource = null;
          treeEditDetailTokenId = null;
          isTreeEditDetailOpen = false;
          updateTreeEditRoleBar();
          connectTreeEditEntities(source, tapped);
        } else {
          treeEditSelectedSource = tapped;
          treeEditDetailTokenId = resolveTreeEditTargetHeadId(tapped);
          syncTreeEditOverlay();
          updateTreeEditRoleBar(true);
          updateTreeEditHint();
        }
      }

      chunksContainer.addEventListener("pointerup", (e) => finishChunkEditPointer(e, false));
      chunksContainer.addEventListener("pointercancel", (e) => finishChunkEditPointer(e, true));
    }
  }

  initTreeEditControls();

  function loadStoredState({
    baseType = "base",
    baseOverrides = [],
    overrides = [],
    chunkOps = [],
    actionOrder = []
  } = {}) {
    currentTreeBaseOverrides = cloneOverrideList(baseOverrides);
    currentTreeBaseType =
      baseType === "ai" && currentTreeBaseOverrides.length > 0 ? "ai" : "base";
    currentTreeOverrides = cloneOverrideList(overrides);
    currentChunkOps = cloneChunkOpsList(chunkOps);
    currentEditActionOrder = buildEditActionOrder(
      currentTreeOverrides,
      currentChunkOps,
      actionOrder
    );
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
  }

  function prepareForSentenceSwitch({ clearError = false } = {}) {
    abortActiveTreeEdit();
    cancelTreeEditDrag();
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    if (clearError) {
      clearTreeEditError();
    }
  }

  function clearEditsOnly() {
    currentTreeBaseType = "base";
    currentTreeBaseOverrides = [];
    currentTreeOverrides = [];
    currentChunkOps = [];
    currentEditActionOrder = [];
  }

  return {
    isActive: () => isTreeEditMode,
    hasSelection: () => treeEditSelectedSource !== null,
    hasManualEdits: () =>
      currentTreeOverrides.length > 0 || currentChunkOps.length > 0,
    getBaseType: () => currentTreeBaseType,
    getRawState: () => ({
      baseType: currentTreeBaseType,
      baseOverrides: cloneOverrideList(currentTreeBaseOverrides),
      overrides: cloneOverrideList(currentTreeOverrides),
      chunkOps: cloneChunkOpsList(currentChunkOps),
      actionOrder: cloneActionOrderList(currentEditActionOrder)
    }),
    setActive: setTreeEditMode,
    reset: resetTreeEditState,
    abort: abortActiveTreeEdit,
    cancelDrag: cancelTreeEditDrag,
    clearSelection: clearTreeEditSelection,
    clearError: clearTreeEditError,
    prepareForSentenceSwitch,
    loadStoredState,
    clearEditsOnly,
    inheritAiIntoBase: inheritAiIntoEditBase,
    syncOverlay: syncTreeEditOverlay,
    updateUi: updateTreeEditUi,
    buildCurrentSnapshot: buildCurrentEditStateSnapshot
  };
}