import {
  checkEnglishSpelling,
  normalizeEnglishInput,
  validateLanguageInput
} from "./js/spelling.js";
import {
  annotateSpecialRolesAndRelatives,
  buildDisplayChunksHierarchy
} from "./js/chunk_logic.js";
import {
  renderChunks,
  renderGrammarCheckTable,
  renderTokensTable,
  setNestedChunkExpanded
} from "./js/chunk_renderer.js";
import { buildHierarchicalTreeSvg } from "./js/tree_renderer.js";
import {
  addSearchHistory,
  initHistoryModal
} from "./js/history.js";
import { initOcrModal } from "./js/ocr_modal.js";
import { initSpeechPlayer } from "./js/speech_player.js";
import { createSlidingTabPill } from "./js/tab_pill.js";
import { splitEnglishParagraphs } from "./js/sentence_splitter.js";
import { buildProsodyChunks } from "./js/prosody_chunker.js";
import { initExampleBook } from "./js/example_book.js";
import { initCorefMap } from "./js/coref_map.js";
import { initTreeViewport } from "./js/tree_viewport.js";
import { initTranslationPanel } from "./js/translation_panel.js";
import {
  cloneChunkOpsList,
  cloneOverrideList,
  initEditMode,
  stripBatchIdsFromChunkOps,
  stripBatchIdsFromOverrides
} from "./js/edit_mode.js";
import {
  initCrossHighlight,
  isIdSubset,
  isSameIdList,
  parseHlIds,
  scrollTreeToHighlight
} from "./js/cross_highlight.js";
import {
  initAiCorrection,
  resolveAnalysisViewData
} from "./js/ai_correction.js";
import { initParagraphNav } from "./js/paragraph_nav.js";

// ★ここにRenderで発行されたURLを設定してください（末尾の / は不要）
const API_BASE_URL = "https://svocm-api.onrender.com";

// DOM要素の取得
const authModal = document.getElementById("auth-modal");
const passwordInput = document.getElementById("password-input");
const authError = document.getElementById("auth-error");
const authLoading = document.getElementById("auth-loading");
const loginBtn = document.getElementById("login-btn");

const serverStatus = document.getElementById("server-status");
const statusText = document.getElementById("status-text");

const inputText = document.getElementById("input-text");
const clearBtn = document.getElementById("clear-btn");
const analyzeBtn = document.getElementById("analyze-btn");
const historyBtn = document.getElementById("history-btn");
const exampleBookBtn = document.getElementById("example-book-btn");
const exampleBookCount = document.getElementById("example-book-count");
const exampleBookSaveBtn = document.getElementById("example-book-save-btn");

const treeCard = document.getElementById("en-tree-card");
const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const zoomFitBtn = document.getElementById("zoom-fit-btn");
const zoomResetBtn = document.getElementById("zoom-reset-btn");
const zoomLevelText = document.getElementById("zoom-level-text");
const treeFullscreenBtn = document.getElementById("tree-fullscreen-btn");
const treeExportPngBtn = document.getElementById("tree-export-png-btn");
const treeExportSvgBtn = document.getElementById("tree-export-svg-btn");
const treeEditModeBtn = document.getElementById("tree-edit-mode-btn");
const treeEditBar = document.getElementById("tree-edit-bar");
const treeEditBaseBadge = document.getElementById("tree-edit-base-badge");
const treeEditCount = document.getElementById("tree-edit-count");
const treeEditStatus = document.getElementById("tree-edit-status");
const treeEditUndoBtn = document.getElementById("tree-edit-undo-btn");
const treeEditResetBtn = document.getElementById("tree-edit-reset-btn");
const treeEditExitBtn = document.getElementById("tree-edit-exit-btn");
const treeEditRoleBar = document.getElementById("tree-edit-role-bar");
const treeEditRoleTarget = document.getElementById("tree-edit-role-target");
const treeEditDetailToggleBtn = document.getElementById("tree-edit-detail-toggle-btn");
const treeEditDetailPanel = document.getElementById("tree-edit-detail-panel");
const treeEditWordSelect = document.getElementById("tree-edit-word-select");
const treeEditPosSelect = document.getElementById("tree-edit-pos-select");
const treeEditDepSelect = document.getElementById("tree-edit-dep-select");
const treeEditDetailApplyBtn = document.getElementById("tree-edit-detail-apply-btn");
const treeEditHint = document.getElementById("tree-edit-hint");
const treeEditError = document.getElementById("tree-edit-error");

const chunkEditModeBtn = document.getElementById("chunk-edit-mode-btn");
const chunkEditBar = document.getElementById("chunk-edit-bar");
const chunkEditBaseBadge = document.getElementById("chunk-edit-base-badge");
const chunkEditCount = document.getElementById("chunk-edit-count");
const chunkEditStatus = document.getElementById("chunk-edit-status");
const chunkEditUndoBtn = document.getElementById("chunk-edit-undo-btn");
const chunkEditResetBtn = document.getElementById("chunk-edit-reset-btn");
const chunkEditExitBtn = document.getElementById("chunk-edit-exit-btn");
const chunkEditRoleBar = document.getElementById("chunk-edit-role-bar");
const chunkEditRoleTarget = document.getElementById("chunk-edit-role-target");
const chunkEditStructBar = document.getElementById("chunk-edit-struct-bar");
const chunkEditMergeLeftBtn = document.getElementById("chunk-edit-merge-left-btn");
const chunkEditMergeRightBtn = document.getElementById("chunk-edit-merge-right-btn");
const chunkEditSplitGroup = document.getElementById("chunk-edit-split-group");
const chunkEditSplitSelect = document.getElementById("chunk-edit-split-select");
const chunkEditSplitBtn = document.getElementById("chunk-edit-split-btn");
const chunkEditDetailToggleBtn = document.getElementById("chunk-edit-detail-toggle-btn");
const chunkEditDetailPanel = document.getElementById("chunk-edit-detail-panel");
const chunkEditWordSelect = document.getElementById("chunk-edit-word-select");
const chunkEditPosSelect = document.getElementById("chunk-edit-pos-select");
const chunkEditDepSelect = document.getElementById("chunk-edit-dep-select");
const chunkEditDetailApplyBtn = document.getElementById("chunk-edit-detail-apply-btn");
const chunkEditHint = document.getElementById("chunk-edit-hint");
const chunkEditError = document.getElementById("chunk-edit-error");
const chunkEditStage = document.getElementById("en-chunks-stage");
const chunkEditDragSvg = document.getElementById("chunk-edit-drag-svg");

const paragraphNavBar = document.getElementById("paragraph-nav-bar");
const paragraphPositionBadge = document.getElementById("paragraph-position-badge");
const paragraphPreviewToggleBtn = document.getElementById("paragraph-preview-toggle-btn");
const paragraphPrevBtn = document.getElementById("paragraph-prev-btn");
const paragraphNextBtn = document.getElementById("paragraph-next-btn");
const paragraphExampleSaveBtn = document.getElementById("paragraph-example-save-btn");
const paragraphSentenceTabs = document.getElementById("paragraph-sentence-tabs");
const paragraphPreviewBox = document.getElementById("paragraph-preview-box");
const paragraphPreviewContent = document.getElementById("paragraph-preview-content");
const paragraphMarkerToggleBtn = document.getElementById("paragraph-marker-toggle-btn");
const paragraphMarkerLegend = document.getElementById("paragraph-marker-legend");
const paragraphMarkerLegendCollapse = document.getElementById("paragraph-marker-legend-collapse");
const paragraphSpeechToggleBtn = document.getElementById("paragraph-speech-toggle-btn");
const paragraphCorefToggleBtn = document.getElementById("paragraph-coref-toggle-btn");
const paragraphSpeechBar = document.getElementById("paragraph-speech-bar");
const paragraphSpeechPlayBtn = document.getElementById("paragraph-speech-play-btn");
const paragraphSpeechStopBtn = document.getElementById("paragraph-speech-stop-btn");
const paragraphSpeechSeekBar = document.getElementById("paragraph-speech-seek-bar");
const paragraphSpeechSeekSegments = document.getElementById("paragraph-speech-seek-segments");
const paragraphSpeechSeekNotches = document.getElementById("paragraph-speech-seek-notches");
const paragraphSpeechSeekThumb = document.getElementById("paragraph-speech-seek-thumb");
const paragraphSpeechSeekTooltip = document.getElementById("paragraph-speech-seek-tooltip");
const paragraphSpeechSettingsToggleBtn = document.getElementById("paragraph-speech-settings-toggle-btn");
const paragraphSpeechSettingsCollapse = document.getElementById("paragraph-speech-settings-collapse");
const paragraphSpeechRateSelect = document.getElementById("paragraph-speech-rate-select");
const paragraphSpeechVoiceSelect = document.getElementById("paragraph-speech-voice-select");
const paragraphSpeechLoopCb = document.getElementById("paragraph-speech-loop-cb");
const chunkCorefSlot = document.getElementById("chunk-coref-slot");
const paragraphCorefSlot = document.getElementById("paragraph-coref-slot");
const chunkToolDock = document.getElementById("chunk-tool-dock");
const chunkToolTray = document.getElementById("chunk-tool-tray");
const chunkToolDockToggle = document.getElementById("chunk-tool-dock-toggle");
const chunkToolDockBadge = document.getElementById("chunk-tool-dock-badge");
const paragraphToolDock = document.getElementById("paragraph-tool-dock");
const paragraphToolTray = document.getElementById("paragraph-tool-tray");
const paragraphToolDockToggle = document.getElementById("paragraph-tool-dock-toggle");
const paragraphToolDockBadge = document.getElementById("paragraph-tool-dock-badge");

const studyModeBtn = document.getElementById("study-mode-btn");
const studyModeBar = document.getElementById("study-mode-bar");
const studyStepButtonsWrap = studyModeBar
  ? studyModeBar.querySelector(".study-step-buttons")
  : null;
const studyStepBtns = studyModeBar
  ? Array.from(studyModeBar.querySelectorAll(".study-step-btn"))
  : [];
const studyPrevBtn = document.getElementById("study-prev-btn");
const studyNextBtn = document.getElementById("study-next-btn");
const studyExitBtn = document.getElementById("study-exit-btn");
const studyStepHint = document.getElementById("study-step-hint");
const studyAutoStartCb = document.getElementById("study-auto-start-cb");
const studyPlainSentence = document.getElementById("study-plain-sentence");

const speechToggleBtn = document.getElementById("speech-toggle-btn");
const speechPlayerBar = document.getElementById("speech-player-bar");
const speechPlayBtn = document.getElementById("speech-play-btn");
const speechStopBtn = document.getElementById("speech-stop-btn");
const speechPickStartBtn = document.getElementById("speech-pick-start-btn");
const speechStartPosText = document.getElementById("speech-start-pos-text");
const speechStartResetBtn = document.getElementById("speech-start-reset-btn");
const speechModeTabs = speechPlayerBar
  ? speechPlayerBar.querySelector(".speech-mode-tabs")
  : null;
const speechModeChunkBtn = document.getElementById("speech-mode-chunk-btn");
const speechModeFullBtn = document.getElementById("speech-mode-full-btn");
const speechRateSelect = document.getElementById("speech-rate-select");
const speechPauseSelect = document.getElementById("speech-pause-select");
const speechPauseGroup = document.getElementById("speech-pause-group");
const speechVoiceSelect = document.getElementById("speech-voice-select");
const speechLoopCb = document.getElementById("speech-loop-cb");
const speechStatusText = document.getElementById("speech-status-text");
const speechSettingsToggleBtn = document.getElementById("speech-settings-toggle-btn");
const speechSettingsCollapse = document.getElementById("speech-settings-collapse");
const corefToggleBtn = document.getElementById("coref-toggle-btn");

let currentRenderedText = "";
let currentRenderedPattern = "";
let currentRenderedGrammarCheck = [];
let currentRenderedTokens = [];
let isSpeechSettingsOpen = false;
let isSpeechPanelOpen = false;
let isSpeechPlaybackActive = false;
let pendingStudyModeStartAfterAnalyze = false;
let pendingExampleBookRestore = null;
let exampleBook = null;
let corefMap = null;
let ocrModal = null;
let treeViewport = null;
let paragraphNav = null;
let crossHighlight = null;
let translationPanel = null;
let aiCorrection = null;
let editMode = null;
let isFetchingApiModels = false;
let apiModelsConfig = {
  ai_correct: "",
  ai_correct_fallback: "",
  translate: "",
  coref: "",
  ocr: ""
};

const STUDY_AUTO_START_KEY = "svocm_study_auto_start";
let isStudyModeActive = false;
let currentStudyStep = 1;
let wasTranslationVisibleBeforeStudy = false;
const studyStepTabPill = createSlidingTabPill(studyStepButtonsWrap, {
  buttonSelector: ".study-step-btn",
  activeClass: "active"
});

let speechPlayer = null;
let activeSpeechChunk = null;
let activeSpeechWordProgress = null;
let activeSpeechStartTokenId = null;

const errorBox = document.getElementById("error-box");
const warningBox = document.getElementById("warning-box");
const loadingBox = document.getElementById("loading");
const enResult = document.getElementById("en-result");
const interpretationTabs = document.getElementById("en-interpretation-tabs");

const translationModeBadge = document.getElementById("en-translation-mode-badge");
const translationModelBadge = document.getElementById("en-translation-model-badge");
const translationToggleBtn = document.getElementById("en-translation-toggle-btn");
const translateBtn = document.getElementById("en-translate-btn");
const translationError = document.getElementById("en-translation-error");
const translationLoading = document.getElementById("en-translation-loading");
const translationBody = document.getElementById("en-translation-body");
const translationChunksEl = document.getElementById("en-translation-chunks");
const translationLiteralEl = document.getElementById("en-translation-literal");
const translationNaturalEl = document.getElementById("en-translation-natural");

const aiChunksControls = document.getElementById("en-ai-chunks-controls");
const aiSourceTabs = document.getElementById("en-ai-source-tabs");
const sourceBaseBtn = document.getElementById("en-source-base-btn");
const sourceAiBtn = document.getElementById("en-source-ai-btn");
const aiCorrectNoteToggleBtn = document.getElementById("en-ai-correct-note-toggle-btn");
const aiCorrectNoteCollapse = document.getElementById("en-ai-correct-note-collapse");
const aiCorrectBtn = document.getElementById("en-ai-correct-btn");
const aiCorrectError = document.getElementById("en-ai-correct-error");
const aiCorrectLoading = document.getElementById("en-ai-correct-loading");

const treeAiSourceTabs = document.getElementById("en-tree-ai-source-tabs");
const treeSourceBaseBtn = document.getElementById("en-tree-source-base-btn");
const treeSourceAiBtn = document.getElementById("en-tree-source-ai-btn");
const treeAiCorrectBtn = document.getElementById("en-tree-ai-correct-btn");
const treeAiCorrectNoteToggleBtn = document.getElementById("en-tree-ai-correct-note-toggle-btn");
const treeAiCorrectNoteCollapse = document.getElementById("en-tree-ai-correct-note-collapse");
const treeAiCorrectError = document.getElementById("en-tree-ai-correct-error");
const treeAiCorrectLoading = document.getElementById("en-tree-ai-correct-loading");
const aiCorrectNote = document.getElementById("en-ai-correct-note");
const aiCorrectNoteBadge = document.getElementById("en-ai-correct-note-badge");
const aiCorrectNoteCount = document.getElementById("en-ai-correct-note-count");
const aiCorrectNoteModel = document.getElementById("en-ai-correct-note-model");
const aiCorrectNoteText = document.getElementById("en-ai-correct-note-text");
const aiCorrectNoteDetails = document.getElementById("en-ai-correct-note-details");
const treeAiCorrectNote = document.getElementById("en-tree-ai-correct-note");
const treeAiCorrectNoteBadge = document.getElementById("en-tree-ai-correct-note-badge");
const treeAiCorrectNoteCount = document.getElementById("en-tree-ai-correct-note-count");
const treeAiCorrectNoteModel = document.getElementById("en-tree-ai-correct-note-model");
const treeAiCorrectNoteText = document.getElementById("en-tree-ai-correct-note-text");
const treeAiCorrectNoteDetails = document.getElementById("en-tree-ai-correct-note-details");

let interpretationTabPill = null;

let currentOriginalBaseAnalysis = null;
let currentBaseAnalysis = null;
let currentAiAnalysis = null;
let currentChunkAnalysisSource = "base";
let currentTreeAnalysisSource = "base";
let currentInterpretationKey = "tough";

function hasLoadedApiModelsConfig() {
  return Boolean(
    apiModelsConfig.ai_correct ||
    apiModelsConfig.translate ||
    apiModelsConfig.coref ||
    apiModelsConfig.ocr
  );
}

function applyApiModelsConfig(models) {
  if (!models || typeof models !== "object") return;
  const pick = (key) => (typeof models[key] === "string" ? models[key].trim() : "");
  apiModelsConfig = {
    ai_correct: pick("ai_correct") || apiModelsConfig.ai_correct,
    ai_correct_fallback: pick("ai_correct_fallback"),
    translate: pick("translate") || apiModelsConfig.translate,
    coref: pick("coref") || apiModelsConfig.coref,
    ocr: pick("ocr") || apiModelsConfig.ocr
  };

  if (ocrModal && typeof ocrModal.setConfiguredModel === "function") {
    ocrModal.setConfiguredModel(apiModelsConfig.ocr);
  }
  if (corefMap && typeof corefMap.setConfiguredModel === "function") {
    corefMap.setConfiguredModel(apiModelsConfig.coref);
  }
  if (translationPanel) translationPanel.syncModelBadgeIfHidden();
  if (aiCorrection) aiCorrection.syncButtonAvailability();
}

async function fetchApiModelsConfig(token) {
  const authToken = typeof token === "string" ? token.trim() : "";
  if (!authToken || isFetchingApiModels) return;
  isFetchingApiModels = true;
  try {
    const response = await fetch(`${API_BASE_URL}/config/models`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${authToken}`
      }
    });
    if (!response.ok) return;
    const data = await response.json().catch(() => ({}));
    if (data && data.models) {
      applyApiModelsConfig(data.models);
    }
  } catch (_) {
    // モデル設定取得の失敗時は各実行レスポンスのモデル表記にフォールバック
  } finally {
    isFetchingApiModels = false;
  }
}

// 1. ページ読み込み時の初期化とスリープ対策
window.addEventListener("DOMContentLoaded", () => {
  // ページを開いた瞬間にRenderサーバーを裏で起こす
  wakeUpServer();

  // 開いている間は10分(600,000ミリ秒)ごとに通信してスリープを防ぐ
  setInterval(wakeUpServer, 600000);

  // セッション内にパスワードが保存されていればモーダルを閉じる
  const savedPassword = sessionStorage.getItem("svocm_api_token");
  if (savedPassword) {
    authModal.classList.add("hidden");
    fetchApiModelsConfig(savedPassword);
  }
});

// Renderサーバーの起動確認（スリープ解除用）
async function wakeUpServer() {
  try {
    serverStatus.className = "status-badge waking";
    statusText.textContent = "サーバー起動中...";

    const response = await fetch(`${API_BASE_URL}/`, { method: "GET" });
    if (response.ok) {
      serverStatus.className = "status-badge online";
      statusText.textContent = "サーバー準備完了";
      const savedPassword = sessionStorage.getItem("svocm_api_token");
      if (savedPassword && !hasLoadedApiModelsConfig()) {
        fetchApiModelsConfig(savedPassword);
      }
    } else {
      throw new Error("Status error");
    }
  } catch (err) {
    serverStatus.className = "status-badge offline";
    statusText.textContent = "サーバー接続待機中";
  }
}

// 2. パスワード認証モーダルの処理
loginBtn.addEventListener("click", async () => {
  const pwd = passwordInput.value.trim();
  if (!pwd) {
    authError.textContent = "パスワードを入力してください。";
    authError.classList.remove("hidden");
    return;
  }

  loginBtn.disabled = true;
  passwordInput.disabled = true;
  loginBtn.textContent = "接続中...";
  authError.classList.add("hidden");
  if (authLoading) authLoading.classList.remove("hidden");
  serverStatus.className = "status-badge waking";
  statusText.textContent = "サーバー起動中...";

  try {
    const response = await fetch(`${API_BASE_URL}/auth/verify`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${pwd}`
      }
    });

    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem("svocm_api_token");
      authError.textContent = "パスワードが正しくありません。";
      authError.classList.remove("hidden");
      serverStatus.className = "status-badge online";
      statusText.textContent = "サーバー準備完了";
      return;
    }

    if (!response.ok) {
      throw new Error(`Status error: ${response.status}`);
    }

    const verifyData = await response.json().catch(() => ({}));
    if (verifyData && verifyData.models) {
      applyApiModelsConfig(verifyData.models);
    }

    sessionStorage.setItem("svocm_api_token", pwd);
    authError.classList.add("hidden");
    authModal.classList.add("hidden");
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  } catch (err) {
    authError.textContent = "サーバーに接続できませんでした。起動完了後に再度お試しください。";
    authError.classList.remove("hidden");
    serverStatus.className = "status-badge offline";
    statusText.textContent = "サーバー接続待機中";
  } finally {
    loginBtn.disabled = false;
    passwordInput.disabled = false;
    loginBtn.textContent = "利用を開始する";
    if (authLoading) authLoading.classList.add("hidden");
  }
});

passwordInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    loginBtn.click();
  }
});

// クリアボタンの処理
if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    if (speechPlayer) {
      speechPlayer.setContent("", [], []);
      speechPlayer.setMode("chunk", { silent: true });
      speechPlayer.setPanelOpen(false, { silent: true });
    }
    if (corefMap) {
      corefMap.reset();
    }
    isSpeechPanelOpen = false;
    isSpeechPlaybackActive = false;
    setSpeechSettingsOpen(false);
    setStudyMode(false, { silent: true });
    treeViewport.setFullscreen(false);
    crossHighlight.clear();
    setChunkToolDockOpen(false);
    paragraphNav.reset();
    syncToolDockActiveBadges();
    currentRenderedText = "";
    currentRenderedPattern = "";
    currentRenderedGrammarCheck = [];
    currentRenderedTokens = [];
    syncPatternBadgeDisplay();
    syncCorefToggleAvailability();
    if (exampleBook) exampleBook.syncCurrentEntry();
    inputText.value = "";
    errorBox.classList.add("hidden");
    if (warningBox) warningBox.classList.add("hidden");
    enResult.classList.add("hidden");
    translationPanel.reset();
    aiCorrection.reset();
    editMode.reset();
    inputText.focus({ preventScroll: true });
  });
}

// 入力欄のキー操作（Enterで分析、Shift+Enter / Alt(Option)+Enterで改行）
if (inputText) {
  inputText.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) {
      return;
    }

    // Alt + Enter (Mac: Option + Return) でカーソル位置に改行を挿入
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const start = inputText.selectionStart;
      const end = inputText.selectionEnd;
      inputText.setRangeText("\n", start, end, "end");
      return;
    }

    // Shift + Enter (Mac: Shift + Return) はそのまま改行
    if (e.shiftKey) {
      return;
    }

    // Ctrl / Cmd 併用時はそのまま
    if (e.ctrlKey || e.metaKey) {
      return;
    }

    // Enter 単体で分析を実行
    e.preventDefault();
    if (!analyzeBtn.disabled) {
      analyzeBtn.click();
    }
  });
}

// 検索履歴ポップアップの初期化（選択時は入力欄へセットして自動再分析）
initHistoryModal({
  openBtn: historyBtn,
  onSelect: (selectedText) => {
    inputText.value = selectedText;
    if (!analyzeBtn.disabled) {
      analyzeBtn.click();
    }
  }
});

// マイ例文帳ポップアップの初期化
exampleBook = initExampleBook({
  openBtn: exampleBookBtn,
  countBadge: exampleBookCount,
  saveBtn: exampleBookSaveBtn,
  paragraphSaveBtn: paragraphExampleSaveBtn,
  getCurrentEntry: () => {
    if (!currentRenderedText) return null;
    return {
      text: currentRenderedText,
      pattern: currentRenderedPattern,
      grammarCheck: currentRenderedGrammarCheck,
      editState: editMode ? editMode.buildCurrentSnapshot() : null
    };
  },
  getParagraphEntry: () => (paragraphNav ? paragraphNav.buildExampleEntry() : null),
  onSelect: (selectedText, opts = {}) => {
    pendingStudyModeStartAfterAnalyze = Boolean(opts && opts.startStudyMode);
    const hasRestore = Boolean(opts && (opts.editState || opts.paragraphEdits));
    pendingExampleBookRestore = hasRestore
      ? {
        text: normalizeEnglishInput(selectedText),
        editState: opts.editState || null,
        paragraphEdits: opts.paragraphEdits || null
      }
      : null;
    inputText.value = selectedText;
    if (!analyzeBtn.disabled) {
      analyzeBtn.click();
    }
  }
});

// 画像OCR（トリミング・文選択）ポップアップの初期化
ocrModal = initOcrModal({
  apiBaseUrl: API_BASE_URL,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  onAuthError: () => {
    sessionStorage.removeItem("svocm_api_token");
    authModal.classList.remove("hidden");
  },
  onApplyText: (selectedText) => {
    inputText.value = selectedText;
    errorBox.classList.add("hidden");
    if (warningBox) warningBox.classList.add("hidden");
    inputText.focus({ preventScroll: true });
  },
  onAnalyzeText: (selectedText) => {
    inputText.value = selectedText;
    if (!analyzeBtn.disabled) {
      analyzeBtn.click();
    }
  },
  onServerOnline: () => {
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  }
});

if (ocrModal && apiModelsConfig.ocr) {
  ocrModal.setConfiguredModel(apiModelsConfig.ocr);
}

// 統語ツリーのビューポート制御（ズーム・パン・ピンチ・全画面・PNG/SVG書き出し）
treeViewport = initTreeViewport({
  treeCard,
  treeContainer: document.getElementById("en-tree"),
  zoomInBtn,
  zoomOutBtn,
  zoomFitBtn,
  zoomResetBtn,
  zoomLevelText,
  treeFullscreenBtn,
  treeExportPngBtn,
  treeExportSvgBtn,
  isEditMode: () => editMode.isActive(),
  onCancelEditDrag: () => editMode.cancelDrag(),
  getExportMeta: () => ({
    text: currentRenderedText,
    isAiSource: currentTreeAnalysisSource === "ai"
  }),
  onError: (msg) => showError(msg)
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (editMode.isActive() && editMode.hasSelection()) {
      editMode.clearSelection();
    } else if (treeViewport.isFullscreen()) {
      treeViewport.setFullscreen(false);
    } else if (editMode.isActive()) {
      editMode.setActive(false);
    } else if (speechPlayer && speechPlayer.isPickMode()) {
      speechPlayer.setPickMode(false);
    } else if (corefMap && corefMap.hasFocus()) {
      corefMap.clearFocus();
    } else if (crossHighlight.hasActive()) {
      crossHighlight.clear();
    } else if (corefMap && corefMap.isPanelOpen()) {
      corefMap.setPanelOpen(false);
    } else if (isStudyModeActive) {
      setStudyMode(false);
    }
    return;
  }

  if (
    isStudyModeActive &&
    !treeViewport.isFullscreen() &&
    (e.key === "ArrowLeft" || e.key === "ArrowRight")
  ) {
    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
      return;
    }
    const openModal = document.querySelector(".modal-overlay:not(.hidden)");
    if (openModal) return;

    if (e.key === "ArrowLeft" && currentStudyStep > 1) {
      e.preventDefault();
      triggerStudyNavPressAnim(studyPrevBtn);
      setStudyStep(currentStudyStep - 1, { animate: true });
    } else if (e.key === "ArrowRight" && currentStudyStep < 4) {
      e.preventDefault();
      triggerStudyNavPressAnim(studyNextBtn);
      setStudyStep(currentStudyStep + 1, { animate: true });
    }
  }
});

// 3.3.4. 共通の下方向展開・収納アニメーション制御＆detailsカード開閉アニメーション
const smoothCollapseStates = new WeakMap();

function setSmoothCollapseOpen(collapseEl, open, options = {}) {
  if (!collapseEl) return;
  const nextOpen = Boolean(open);
  if (!collapseEl.classList.contains("smooth-collapse")) {
    collapseEl.classList.toggle("hidden", !nextOpen);
    return;
  }

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animate = options.animate !== false && !prefersReducedMotion;

  const prev = smoothCollapseStates.get(collapseEl);
  if (prev) {
    clearTimeout(prev.timerId);
    if (prev.onTransitionEnd) {
      collapseEl.removeEventListener("transitionend", prev.onTransitionEnd);
    }
    smoothCollapseStates.delete(collapseEl);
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
    const current = smoothCollapseStates.get(collapseEl);
    if (current) {
      clearTimeout(current.timerId);
      if (current.onTransitionEnd) {
        collapseEl.removeEventListener("transitionend", current.onTransitionEnd);
      }
      smoothCollapseStates.delete(collapseEl);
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
  smoothCollapseStates.set(collapseEl, { timerId, onTransitionEnd });
}

function initCollapsibleCardAnimations() {
  const detailsList = document.querySelectorAll("details.collapsible-card");
  const detailsStates = new WeakMap();

  detailsList.forEach((detailsEl) => {
    const summaryEl = detailsEl.querySelector(":scope > summary.collapsible-summary");
    const bodyEl = detailsEl.querySelector(":scope > .collapsible-body");
    if (!summaryEl || !bodyEl) return;

    if (detailsEl.open) {
      detailsEl.classList.add("is-open");
    }

    const clearPending = () => {
      const prev = detailsStates.get(detailsEl);
      if (!prev) return;
      clearTimeout(prev.timerId);
      if (prev.onTransitionEnd) {
        bodyEl.removeEventListener("transitionend", prev.onTransitionEnd);
      }
      detailsStates.delete(detailsEl);
    };

    summaryEl.addEventListener("click", (e) => {
      e.preventDefault();
      clearPending();

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isCurrentlyOpen =
        detailsEl.open && detailsEl.classList.contains("is-open");

      if (prefersReducedMotion) {
        detailsEl.open = !isCurrentlyOpen;
        detailsEl.classList.toggle("is-open", !isCurrentlyOpen);
        return;
      }

      if (!isCurrentlyOpen) {
        detailsEl.open = true;
        void bodyEl.offsetHeight;
        detailsEl.classList.add("is-open");
        return;
      }

      detailsEl.classList.remove("is-open");
      const finishClose = () => {
        clearPending();
        if (!detailsEl.classList.contains("is-open")) {
          detailsEl.open = false;
        }
      };
      const onTransitionEnd = (ev) => {
        if (ev.target === bodyEl && ev.propertyName === "grid-template-rows") {
          finishClose();
        }
      };
      bodyEl.addEventListener("transitionend", onTransitionEnd);
      const timerId = setTimeout(finishClose, 340);
      detailsStates.set(detailsEl, { timerId, onTransitionEnd });
    });
  });
}

initCollapsibleCardAnimations();

// 3.3.4b. ツール格納ドック（案B）の開閉とアクティブ件数バッジ同期
function setToolDockOpen(dockEl, trayEl, toggleBtn, open, labels) {
  if (!dockEl || !trayEl || !toggleBtn) return;
  const nextOpen = Boolean(open);
  dockEl.dataset.dockOpen = String(nextOpen);
  trayEl.setAttribute("aria-hidden", String(!nextOpen));
  if ("inert" in trayEl) {
    trayEl.inert = !nextOpen;
  }
  toggleBtn.setAttribute("aria-expanded", String(nextOpen));
  toggleBtn.setAttribute("aria-label", nextOpen ? labels.close : labels.open);
}

function setChunkToolDockOpen(open) {
  setToolDockOpen(chunkToolDock, chunkToolTray, chunkToolDockToggle, open, {
    open: "解析ツールを開く",
    close: "解析ツールを閉じる"
  });
}

function setParagraphToolDockOpen(open) {
  setToolDockOpen(paragraphToolDock, paragraphToolTray, paragraphToolDockToggle, open, {
    open: "パラグラフツールを開く",
    close: "パラグラフツールを閉じる"
  });
}

function syncToolDockActiveBadges() {
  if (chunkToolDockBadge) {
    let chunkActiveCount = 0;
    if (isStudyModeActive) chunkActiveCount += 1;
    if (isSpeechPanelOpen || isSpeechPlaybackActive) chunkActiveCount += 1;
    if (corefMap && corefMap.isPanelOpen() && corefMap.getPanelHost() === "chunk") {
      chunkActiveCount += 1;
    }
    chunkToolDockBadge.textContent = chunkActiveCount > 0 ? String(chunkActiveCount) : "";
    chunkToolDockBadge.classList.toggle("hidden", chunkActiveCount === 0);
  }

  if (paragraphToolDockBadge) {
    let paraActiveCount = 0;
    if (paragraphNav && paragraphNav.isSpeechActive()) paraActiveCount += 1;
    if (corefMap && corefMap.isPanelOpen() && corefMap.getPanelHost() === "paragraph") {
      paraActiveCount += 1;
    }
    paragraphToolDockBadge.textContent = paraActiveCount > 0 ? String(paraActiveCount) : "";
    paragraphToolDockBadge.classList.toggle("hidden", paraActiveCount === 0);
  }
}

function initToolDocks() {
  setChunkToolDockOpen(false);
  setParagraphToolDockOpen(false);
  syncToolDockActiveBadges();

  if (chunkToolDockToggle && chunkToolDock) {
    chunkToolDockToggle.addEventListener("click", () => {
      const isOpen = chunkToolDock.dataset.dockOpen === "true";
      setChunkToolDockOpen(!isOpen);
    });
  }

  if (paragraphToolDockToggle && paragraphToolDock) {
    paragraphToolDockToggle.addEventListener("click", () => {
      const isOpen = paragraphToolDock.dataset.dockOpen === "true";
      setParagraphToolDockOpen(!isOpen);
    });
  }
}

initToolDocks();

// 3.3.4c. 全ボタン共通のクリック位置固定（押下時にページがスクロールしてずれるのを防止）
function initButtonScrollAnchor() {
  let baseBodyPaddingBottom = null;
  let currentSpacerPx = 0;
  let activeAnchor = null;
  let rafId = 0;
  let isAdjustingScroll = false;

  function ensureBasePaddingBottom() {
    if (baseBodyPaddingBottom === null) {
      baseBodyPaddingBottom =
        parseFloat(window.getComputedStyle(document.body).paddingBottom) || 0;
    }
    return baseBodyPaddingBottom;
  }

  function setBottomSpacer(px) {
    const nextPx = Math.max(0, Math.ceil(Number(px) || 0));
    if (nextPx === currentSpacerPx) return;
    const basePx = ensureBasePaddingBottom();
    currentSpacerPx = nextPx;
    document.body.style.paddingBottom =
      nextPx > 0 ? `${basePx + nextPx}px` : "";
  }

  function shrinkSpacerIfPossible() {
    if (currentSpacerPx <= 0) return;
    if (
      document.body.classList.contains("modal-open") ||
      document.body.classList.contains("tree-fullscreen-open")
    ) {
      return;
    }
    const naturalHeight =
      document.documentElement.scrollHeight - currentSpacerPx;
    const minNeeded = Math.max(
      0,
      Math.ceil(window.scrollY + window.innerHeight - naturalHeight)
    );
    if (minNeeded < currentSpacerPx) {
      setBottomSpacer(minNeeded);
    }
  }

  function stopTracking() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    activeAnchor = null;
  }

  function syncAnchorPosition() {
    if (!activeAnchor) return;
    if (
      document.body.classList.contains("modal-open") ||
      document.body.classList.contains("tree-fullscreen-open")
    ) {
      stopTracking();
      return;
    }

    const { btn, beforeTop, beforeScrollY } = activeAnchor;
    let targetScrollY = beforeScrollY;
    if (btn && btn.isConnected && btn.getClientRects().length > 0) {
      const afterTop = btn.getBoundingClientRect().top;
      const deltaY = afterTop - beforeTop;
      targetScrollY = Math.max(0, window.scrollY + deltaY);
    }

    const naturalHeight =
      document.documentElement.scrollHeight - currentSpacerPx;
    const maxNaturalScrollY = Math.max(0, naturalHeight - window.innerHeight);
    const neededSpacer =
      targetScrollY > maxNaturalScrollY
        ? Math.ceil(targetScrollY - maxNaturalScrollY)
        : 0;

    if (neededSpacer !== currentSpacerPx) {
      setBottomSpacer(neededSpacer);
    }

    if (Math.abs(window.scrollY - targetScrollY) >= 0.5) {
      isAdjustingScroll = true;
      window.scrollTo(window.scrollX, targetScrollY);
      isAdjustingScroll = false;
    }
  }

  function runTrackingFrame(now) {
    if (!activeAnchor) {
      rafId = 0;
      return;
    }
    syncAnchorPosition();
    if (now < activeAnchor.endTime) {
      rafId = requestAnimationFrame(runTrackingFrame);
    } else {
      rafId = 0;
      activeAnchor = null;
    }
  }

  document.addEventListener(
    "click",
    (e) => {
      if (
        document.body.classList.contains("modal-open") ||
        document.body.classList.contains("tree-fullscreen-open")
      ) {
        return;
      }
      const btn = e.target.closest("button, summary");
      if (!btn) return;
      if (
        btn.id === "tree-fullscreen-btn" ||
        btn.closest(".modal-overlay") ||
        btn.closest(".tree-card.is-fullscreen")
      ) {
        return;
      }
      if (btn.getClientRects().length === 0) return;

      stopTracking();
      activeAnchor = {
        btn,
        beforeTop: btn.getBoundingClientRect().top,
        beforeScrollY: window.scrollY,
        endTime: performance.now() + 360
      };

      Promise.resolve().then(() => {
        if (activeAnchor && activeAnchor.btn === btn) {
          syncAnchorPosition();
        }
      });
      rafId = requestAnimationFrame(runTrackingFrame);
    },
    true
  );

  document.addEventListener(
    "click",
    () => {
      if (activeAnchor) {
        syncAnchorPosition();
      }
    },
    false
  );

  ["wheel", "touchmove"].forEach((evtName) => {
    window.addEventListener(evtName, stopTracking, { passive: true });
  });

  window.addEventListener(
    "scroll",
    () => {
      if (isAdjustingScroll) return;
      if (!activeAnchor) {
        shrinkSpacerIfPossible();
      }
    },
    { passive: true }
  );

  window.addEventListener("resize", shrinkSpacerIfPossible, { passive: true });
}

initButtonScrollAnchor();

// 3.3.5. 段階表示（サイトトランスレーション／精読テスト）モード＆楕円インジケーター移動アニメーション
function clearStudyRevealedChunks() {
  const chunksContainer = document.getElementById("en-chunks");
  if (!chunksContainer) return;
  chunksContainer.querySelectorAll(".chunk-box.is-study-revealed").forEach((box) => {
    box.classList.remove("is-study-revealed");
  });
}

function updateStudyStepHint() {
  if (!studyStepHint) return;
  if (currentStudyStep === 1) {
    studyStepHint.textContent =
      "英文のみ表示中：まずは自力で意味の塊（チャンク）とSVOCMを意識して読んでみましょう。";
  } else if (currentStudyStep === 2) {
    studyStepHint.textContent =
      "チャンク区切り表示中：語順通りに訳しつつ、各チャンクをクリックすると個別にSVOCMを確認できます。";
  } else if (currentStudyStep === 3) {
    studyStepHint.textContent =
      "SVOCM・構造表示中：チャンク構造・統語ツリー・文法チェッカーで構文を確認しましょう。";
  } else {
    const hasTranslation = translationPanel.hasTranslation();
    studyStepHint.textContent = hasTranslation
      ? "全表示中：日本語訳（スラッシュ訳・直訳・意訳）まで確認できます。"
      : "全表示中：日本語訳カードの「日本語訳を表示」を押すと3段訳を確認できます。";
  }
}

function syncPatternBadgeDisplay() {
  const patternEl = document.getElementById("en-pattern");
  if (!patternEl) return;
  if (isStudyModeActive && currentStudyStep <= 2) {
    patternEl.textContent = "？";
  } else {
    patternEl.textContent = currentRenderedPattern || "";
  }
}

function syncStudyStepUi(animate = false) {
  if (!isStudyModeActive) return;

  document.body.dataset.studyStep = String(currentStudyStep);
  syncPatternBadgeDisplay();

  if (studyPlainSentence) {
    if (currentStudyStep === 1 && !studyPlainSentence.textContent && currentRenderedText) {
      renderStudyPlainSentence(currentRenderedText, currentRenderedTokens);
    }
    studyPlainSentence.classList.toggle("hidden", currentStudyStep !== 1);
  }

  let activeBtn = null;
  studyStepBtns.forEach((btn) => {
    const stepVal = Number(btn.dataset.step);
    const isActive = stepVal === currentStudyStep;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
    if (isActive) activeBtn = btn;
  });

  if (studyPrevBtn) {
    studyPrevBtn.disabled = currentStudyStep <= 1;
  }
  if (studyNextBtn) {
    studyNextBtn.disabled = currentStudyStep >= 4;
    studyNextBtn.textContent = currentStudyStep >= 4 ? "完了" : "次へ →";
  }

  updateStudyStepHint();

  if (activeBtn) {
    studyStepTabPill.moveTo(activeBtn, { animate });
  }
}

function setStudyStep(nextStep, options = {}) {
  const clamped = Math.min(4, Math.max(1, Number(nextStep) || 1));
  const prevStep = currentStudyStep;
  const wasTreeHidden = isStudyModeActive && prevStep < 3;
  const animate = Boolean(options && options.animate) && clamped !== prevStep;

  currentStudyStep = clamped;
  if (!isStudyModeActive) return;

  if (clamped < 3) {
    crossHighlight.clear();
    if (corefMap && corefMap.isPanelOpen()) {
      corefMap.setPanelOpen(false, { silent: true });
    }
  }
  if (clamped !== 2) {
    clearStudyRevealedChunks();
  }

  syncStudyStepUi(animate);
  syncCorefToggleAvailability();
  if (corefMap) corefMap.syncHighlights();
  applySpeechHighlight(activeSpeechChunk);
  applySpeechWordProgress(activeSpeechWordProgress);
  applySpeechStartAnchor(activeSpeechStartTokenId);

  if (clamped === 4 && translationPanel.hasTranslation()) {
    translationPanel.setCollapsed(false, { updateUserPref: true });
  }

  if (wasTreeHidden && clamped >= 3) {
    requestAnimationFrame(() => {
      if (isStudyModeActive && currentStudyStep >= 3) {
        treeViewport.fitToContainer();
        aiCorrection.syncTabPills({ animate: false });
        if (interpretationTabPill) {
          interpretationTabPill.sync({ animate: false });
        }
      }
    });
  }
}

function setStudyMode(active, options = {}) {
  const nextActive = Boolean(active);
  const wasStudyActive = isStudyModeActive;
  const wasTreeHidden = wasStudyActive && currentStudyStep < 3;

  if (nextActive) {
    if (!currentRenderedText) return;
    if (!wasStudyActive) {
      wasTranslationVisibleBeforeStudy = translationPanel.isExpanded();
    }
    if (speechPlayer) {
      speechPlayer.setPanelOpen(false, { silent: true });
    }
    if (corefMap && corefMap.isPanelOpen()) {
      corefMap.setPanelOpen(false, { silent: true });
    }
    if (editMode.isActive()) {
      editMode.setActive(false, { animate: false });
    }
    isSpeechPanelOpen = false;
    setSpeechSettingsOpen(false);
    treeViewport.setFullscreen(false);
    crossHighlight.clear();
    clearStudyRevealedChunks();

    const targetStep =
      options && Number.isFinite(Number(options.step))
        ? Math.min(4, Math.max(1, Number(options.step)))
        : 1;

    isStudyModeActive = true;
    currentStudyStep = targetStep;
    document.body.classList.add("study-mode-active");
    if (studyModeBar) {
      setSmoothCollapseOpen(studyModeBar, true, { animate: false });
    }
    if (studyModeBtn) {
      studyModeBtn.classList.add("is-active");
      studyModeBtn.setAttribute("aria-pressed", "true");
    }

    syncStudyStepUi(false);
    aiCorrection.syncButtonAvailability();
    syncCorefToggleAvailability();
    if (corefMap) corefMap.syncHighlights();
    applySpeechHighlight(activeSpeechChunk);
    applySpeechWordProgress(activeSpeechWordProgress);
    applySpeechStartAnchor(activeSpeechStartTokenId);
    requestAnimationFrame(() => {
      if (!isStudyModeActive) return;
      studyStepTabPill.sync({ animate: false });
    });
  } else {
    isStudyModeActive = false;
    studyStepTabPill.reset();
    document.body.classList.remove("study-mode-active");
    delete document.body.dataset.studyStep;
    syncPatternBadgeDisplay();
    if (studyModeBar) {
      setSmoothCollapseOpen(studyModeBar, false, { animate: false });
    }
    if (studyPlainSentence) studyPlainSentence.classList.add("hidden");
    if (studyModeBtn) {
      studyModeBtn.classList.remove("is-active");
      studyModeBtn.setAttribute("aria-pressed", "false");
    }
    clearStudyRevealedChunks();
    aiCorrection.syncButtonAvailability();
    syncCorefToggleAvailability();
    if (corefMap) corefMap.syncHighlights();

    if (
      wasStudyActive &&
      !wasTranslationVisibleBeforeStudy &&
      translationPanel.hasTranslation()
    ) {
      translationPanel.setCollapsed(true, { updateUserPref: true });
    }
    wasTranslationVisibleBeforeStudy = false;

    applySpeechHighlight(activeSpeechChunk);
    applySpeechWordProgress(activeSpeechWordProgress);
    applySpeechStartAnchor(activeSpeechStartTokenId);

    if (wasTreeHidden && !enResult.classList.contains("hidden")) {
      requestAnimationFrame(() => {
        if (!isStudyModeActive) {
          treeViewport.fitToContainer();
          aiCorrection.syncTabPills({ animate: false });
          if (interpretationTabPill) {
            interpretationTabPill.sync({ animate: false });
          }
        }
      });
    }
  }
  syncToolDockActiveBadges();
}

function triggerStudyNavPressAnim(btn) {
  if (!btn) return;
  btn.classList.remove("is-press-anim");
  void btn.offsetWidth;
  btn.classList.add("is-press-anim");
}

function initStudyModeControls() {
  if (studyAutoStartCb) {
    try {
      studyAutoStartCb.checked = localStorage.getItem(STUDY_AUTO_START_KEY) === "1";
    } catch (_) {
      studyAutoStartCb.checked = false;
    }
    studyAutoStartCb.addEventListener("change", () => {
      try {
        localStorage.setItem(STUDY_AUTO_START_KEY, studyAutoStartCb.checked ? "1" : "0");
      } catch (_) { }
    });
  }

  if (studyModeBtn) {
    studyModeBtn.addEventListener("click", () => {
      const willOpen = !isStudyModeActive;
      setStudyMode(willOpen, { step: 1 });
    });
  }

  if (studyExitBtn) {
    studyExitBtn.addEventListener("click", () => {
      setStudyMode(false);
    });
  }

  [studyPrevBtn, studyNextBtn, studyExitBtn].forEach((btn) => {
    if (!btn) return;
    btn.addEventListener("animationend", () => {
      btn.classList.remove("is-press-anim");
    });
  });

  if (studyPrevBtn) {
    studyPrevBtn.addEventListener("click", () => {
      if (currentStudyStep > 1) {
        triggerStudyNavPressAnim(studyPrevBtn);
        setStudyStep(currentStudyStep - 1, { animate: true });
      }
    });
  }

  if (studyNextBtn) {
    studyNextBtn.addEventListener("click", () => {
      if (currentStudyStep < 4) {
        triggerStudyNavPressAnim(studyNextBtn);
        setStudyStep(currentStudyStep + 1, { animate: true });
      }
    });
  }

  studyStepBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetStep = Number(btn.dataset.step);
      if (Number.isFinite(targetStep)) {
        setStudyStep(targetStep, { animate: true });
      }
    });
  });
}

initStudyModeControls();

// 3.3.6. 音声読み上げ（意味のかたまり分割・ポーズ付き・カラオケ文字色連動）
function wrapElementTextWithSpeechWords(textEl, tokenIds, tokenMap) {
  if (!textEl || !Array.isArray(tokenIds) || tokenIds.length === 0) return;
  const rawText = textEl.textContent || "";
  if (!rawText) return;

  const lowerRaw = rawText.toLowerCase();
  const frag = document.createDocumentFragment();
  let cursor = 0;
  let wrappedAny = false;

  tokenIds.forEach((id) => {
    const tok = tokenMap.get(id);
    if (!tok || !tok.text) return;
    const tokText = String(tok.text);
    let foundIdx = rawText.indexOf(tokText, cursor);
    if (foundIdx === -1) {
      foundIdx = lowerRaw.indexOf(tokText.toLowerCase(), cursor);
    }
    if (foundIdx === -1) return;

    if (foundIdx > cursor) {
      frag.appendChild(document.createTextNode(rawText.slice(cursor, foundIdx)));
    }
    const span = document.createElement("span");
    span.className = "speech-word";
    span.dataset.tokenId = String(id);
    span.textContent = rawText.slice(foundIdx, foundIdx + tokText.length);
    frag.appendChild(span);
    cursor = foundIdx + tokText.length;
    wrappedAny = true;
  });

  if (!wrappedAny) return;
  if (cursor < rawText.length) {
    frag.appendChild(document.createTextNode(rawText.slice(cursor)));
  }
  textEl.textContent = "";
  textEl.appendChild(frag);
}

function annotateChunksWithSpeechWords(chunksContainer, tokens) {
  if (!chunksContainer || !Array.isArray(tokens) || tokens.length === 0) return;
  const tokenMap = new Map(tokens.map((t) => [t.id, t]));

  chunksContainer.querySelectorAll(".chunk-hl-item[data-hl-ids]").forEach((el) => {
    const ids = parseHlIds(el.dataset.hlIds);
    if (ids.length === 0) return;

    let textEl = null;
    if (el.classList.contains("chunk-nested")) {
      textEl = el.querySelector(":scope > .chunk-nested-header .chunk-text");
    } else if (el.classList.contains("chunk-box")) {
      textEl = el.querySelector(":scope > .chunk-text");
    } else if (el.classList.contains("inline-chunk-item")) {
      textEl = el.querySelector(":scope > .inline-chunk-text");
    }
    if (textEl) {
      wrapElementTextWithSpeechWords(textEl, ids, tokenMap);
    }
  });
}

function renderStudyPlainSentence(fullText, tokens) {
  if (!studyPlainSentence) return;
  studyPlainSentence.textContent = fullText || "";
  if (!Array.isArray(tokens) || tokens.length === 0) return;
  const validIds = tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id);
  const tokenMap = new Map(tokens.map((t) => [t.id, t]));
  wrapElementTextWithSpeechWords(studyPlainSentence, validIds, tokenMap);
}

function buildFullSpeechContent(tokens, fallbackText = "") {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { text: String(fallbackText || "").trim(), words: [] };
  }

  let text = "";
  let inDoubleQuote = false;
  const words = [];

  tokens.forEach((t, idx) => {
    const curr = String(t.text || "");
    const prev = idx > 0 ? String(tokens[idx - 1].text || "") : "";
    if (idx > 0) {
      const isClosingDoubleQuote = curr === '"' && inDoubleQuote;
      const isAfterOpeningDoubleQuote = prev === '"' && inDoubleQuote;
      const noSpaceBeforeCurr =
        /^[,.;:!?)}\]”’''%]$/.test(curr) ||
        /^(n['’]t|['’]s|['’]re|['’]ve|['’]ll|['’]d|['’]m|['’])$/i.test(curr) ||
        curr === "-" ||
        isClosingDoubleQuote;
      const noSpaceAfterPrev =
        /^[(\[{“‘``$¥€£]$/.test(prev) ||
        prev === "-" ||
        isAfterOpeningDoubleQuote;
      if (!noSpaceBeforeCurr && !noSpaceAfterPrev) {
        text += " ";
      }
    }

    const charStart = text.length;
    text += curr;
    const charEnd = text.length;

    if (t.pos !== "PUNCT") {
      words.push({
        id: t.id,
        text: curr,
        charStart,
        charEnd
      });
    }

    if (curr === '"') {
      inDoubleQuote = !inDoubleQuote;
    }
  });

  return { text: text.trim() || String(fallbackText || "").trim(), words };
}

function clearSpeechHighlight() {
  const selectors = [
    "#en-chunks > .chunk-box.is-speech-active",
    "#en-chunks .inline-chunk-item.is-speech-active",
    "#en-chunks .mod-clause-group.is-speech-active",
    "#en-tree .tree-hl-token.is-speech-active",
    "#en-tree .tree-hl-group.is-speech-active"
  ].join(", ");
  document.querySelectorAll(selectors).forEach((el) => {
    el.classList.remove("is-speech-active");
  });
}

function clearSpeechWordProgress() {
  const selectors = [
    "#en-chunks .speech-word.is-speech-word-active",
    "#en-chunks .speech-word.is-speech-word-spoken",
    "#study-plain-sentence .speech-word.is-speech-word-active",
    "#study-plain-sentence .speech-word.is-speech-word-spoken",
    "#en-tree .tree-hl-token.is-speech-word-active",
    "#en-tree .tree-hl-token.is-speech-word-spoken"
  ].join(", ");
  document.querySelectorAll(selectors).forEach((el) => {
    el.classList.remove("is-speech-word-active", "is-speech-word-spoken");
  });
}

function applySpeechHighlight(chunkInfo) {
  clearSpeechHighlight();
  if (!chunkInfo) return;
  if (isStudyModeActive && currentStudyStep === 1) return;

  const tokenIds = Array.isArray(chunkInfo.tokenIds) ? chunkInfo.tokenIds : [];
  const targetSet = new Set(tokenIds);

  const chunksContainer = document.getElementById("en-chunks");
  if (chunksContainer) {
    const boxes = chunksContainer.querySelectorAll(":scope > .chunk-box");
    const topIndices =
      Array.isArray(chunkInfo.topChunkIndices) && chunkInfo.topChunkIndices.length > 0
        ? chunkInfo.topChunkIndices
        : (Number.isInteger(chunkInfo.index) ? [chunkInfo.index] : []);

    topIndices.forEach((topIdx) => {
      const targetBox = boxes[topIdx];
      if (targetBox) {
        targetBox.classList.add("is-speech-active");
      }
    });

    if (tokenIds.length > 0) {
      chunksContainer
        .querySelectorAll(".inline-chunk-item[data-hl-ids], .mod-clause-group[data-hl-ids]")
        .forEach((el) => {
          const elIds = parseHlIds(el.dataset.hlIds);
          if (elIds.length === 0) return;
          if (isSameIdList(elIds, tokenIds) || isIdSubset(elIds, targetSet)) {
            el.classList.add("is-speech-active");
          }
        });
    }
  }

  const canHighlightTree = !isStudyModeActive || currentStudyStep >= 3;
  if (canHighlightTree && tokenIds.length > 0) {
    const treeContainer = document.getElementById("en-tree");
    if (treeContainer) {
      treeContainer.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
        if (targetSet.has(Number(el.dataset.tokenId))) {
          el.classList.add("is-speech-active");
        }
      });
      treeContainer.querySelectorAll(".tree-hl-group[data-hl-ids]").forEach((el) => {
        const elIds = parseHlIds(el.dataset.hlIds);
        if (elIds.length === 0) return;
        if (isSameIdList(elIds, tokenIds) || isIdSubset(elIds, targetSet)) {
          el.classList.add("is-speech-active");
        }
      });
      scrollTreeToHighlight(targetSet);
    }
  }
}

function applySpeechWordProgress(progress) {
  clearSpeechWordProgress();
  if (!progress) return;

  const activeIds =
    Array.isArray(progress.activeTokenIds) && progress.activeTokenIds.length > 0
      ? progress.activeTokenIds.filter((id) => Number.isInteger(id))
      : Number.isInteger(progress.activeTokenId)
        ? [progress.activeTokenId]
        : [];
  const activeSet = new Set(activeIds);
  const spokenSet = new Set(
    Array.isArray(progress.spokenTokenIds) ? progress.spokenTokenIds : []
  );

  if (isStudyModeActive && currentStudyStep === 1) {
    if (studyPlainSentence) {
      studyPlainSentence.querySelectorAll(".speech-word[data-token-id]").forEach((el) => {
        const tid = Number(el.dataset.tokenId);
        if (activeSet.has(tid)) {
          el.classList.add("is-speech-word-active");
        } else if (spokenSet.has(tid)) {
          el.classList.add("is-speech-word-spoken");
        }
      });
    }
    return;
  }

  const chunksContainer = document.getElementById("en-chunks");
  if (chunksContainer) {
    chunksContainer.querySelectorAll(".speech-word[data-token-id]").forEach((el) => {
      const tid = Number(el.dataset.tokenId);
      if (activeSet.has(tid)) {
        el.classList.add("is-speech-word-active");
      } else if (spokenSet.has(tid)) {
        el.classList.add("is-speech-word-spoken");
      }
    });
  }

  const canHighlightTree = !isStudyModeActive || currentStudyStep >= 3;
  if (canHighlightTree) {
    const treeContainer = document.getElementById("en-tree");
    if (treeContainer) {
      treeContainer.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
        const tid = Number(el.dataset.tokenId);
        if (activeSet.has(tid)) {
          el.classList.add("is-speech-word-active");
        } else if (spokenSet.has(tid)) {
          el.classList.add("is-speech-word-spoken");
        }
      });
      if (progress.mode === "full" && activeSet.size > 0) {
        scrollTreeToHighlight(activeSet);
      }
    }
  }
}

function clearSpeechStartAnchor() {
  const selectors = [
    "#en-chunks .speech-word.is-speech-start-anchor",
    "#study-plain-sentence .speech-word.is-speech-start-anchor",
    "#en-tree .tree-hl-token.is-speech-start-anchor"
  ].join(", ");
  document.querySelectorAll(selectors).forEach((el) => {
    el.classList.remove("is-speech-start-anchor");
  });
}

function applySpeechStartAnchor(tokenId) {
  clearSpeechStartAnchor();
  if (!Number.isInteger(tokenId)) return;

  if (isStudyModeActive && currentStudyStep === 1) {
    if (studyPlainSentence) {
      studyPlainSentence
        .querySelectorAll(`.speech-word[data-token-id="${tokenId}"]`)
        .forEach((el) => el.classList.add("is-speech-start-anchor"));
    }
    return;
  }

  const chunksContainer = document.getElementById("en-chunks");
  if (chunksContainer) {
    chunksContainer
      .querySelectorAll(`.speech-word[data-token-id="${tokenId}"]`)
      .forEach((el) => el.classList.add("is-speech-start-anchor"));
  }

  const canHighlightTree = !isStudyModeActive || currentStudyStep >= 3;
  if (canHighlightTree) {
    const treeContainer = document.getElementById("en-tree");
    if (treeContainer) {
      treeContainer
        .querySelectorAll(`.tree-hl-token[data-token-id="${tokenId}"]`)
        .forEach((el) => el.classList.add("is-speech-start-anchor"));
    }
  }
}

speechPlayer = initSpeechPlayer({
  toggleBtn: speechToggleBtn,
  panelEl: speechPlayerBar,
  playBtn: speechPlayBtn,
  stopBtn: speechStopBtn,
  pickStartBtn: speechPickStartBtn,
  startPosTextEl: speechStartPosText,
  startResetBtn: speechStartResetBtn,
  modeTabsEl: speechModeTabs,
  modeChunkBtn: speechModeChunkBtn,
  modeFullBtn: speechModeFullBtn,
  rateSelect: speechRateSelect,
  pauseSelect: speechPauseSelect,
  pauseGroupEl: speechPauseGroup,
  voiceSelect: speechVoiceSelect,
  loopCheckbox: speechLoopCb,
  statusEl: speechStatusText,
  apiBaseUrl: API_BASE_URL,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  onAuthRequired: () => {
    sessionStorage.removeItem("svocm_api_token");
    if (authModal) authModal.classList.remove("hidden");
  },
  onActiveChunkChange: (chunkInfo) => {
    activeSpeechChunk = chunkInfo || null;
    applySpeechHighlight(activeSpeechChunk);
  },
  onWordProgress: (progress) => {
    activeSpeechWordProgress = progress || null;
    applySpeechWordProgress(activeSpeechWordProgress);
  },
  onPlayStateChange: (playing, state) => {
    isSpeechPlaybackActive = Boolean(
      playing || state === "paused" || state === "loading"
    );
    if (aiCorrection) aiCorrection.syncButtonAvailability();
    syncToolDockActiveBadges();
    if (!playing && state !== "paused") {
      activeSpeechChunk = null;
      activeSpeechWordProgress = null;
      clearSpeechHighlight();
      clearSpeechWordProgress();
    }
  },
  onStartTokenChange: (tokenId) => {
    activeSpeechStartTokenId = Number.isInteger(tokenId) ? tokenId : null;
    applySpeechStartAnchor(activeSpeechStartTokenId);
  },
  onPickModeChange: (picking) => {
    document.body.classList.toggle("speech-pick-mode", Boolean(picking));
  },
  onPanelOpenChange: (open) => {
    isSpeechPanelOpen = Boolean(open);
    if (open) {
      if (paragraphNav) paragraphNav.closeSpeechPanel();
      if (isStudyModeActive) {
        setStudyMode(false);
      }
      if (corefMap && corefMap.isPanelOpen() && corefMap.getPanelHost() === "chunk") {
        corefMap.setPanelOpen(false, { silent: true });
      }
      if (speechSettingsCollapse) {
        speechSettingsCollapse.classList.remove("hidden");
      }
      setSpeechSettingsOpen(false);
      const currentHlIds = crossHighlight ? crossHighlight.getActiveIds() : [];
      if (
        currentHlIds.length > 0 &&
        speechPlayer &&
        speechPlayer.getStartTokenId() === null
      ) {
        speechPlayer.setStartTokenId(currentHlIds[0], { source: "highlight" });
      }
    } else {
      setSpeechSettingsOpen(false);
    }
    if (aiCorrection) aiCorrection.syncButtonAvailability();
    syncToolDockActiveBadges();
  }
});

// 3.3.7. 複数文（パラグラフ）の1文ずつ切替ナビゲーション・論理マーカー・全文プレビュー・パラグラフ音声シークバー
paragraphNav = initParagraphNav({
  apiBaseUrl: API_BASE_URL,
  paragraphNavBar,
  paragraphPositionBadge,
  paragraphPreviewToggleBtn,
  paragraphPrevBtn,
  paragraphNextBtn,
  paragraphSentenceTabs,
  paragraphPreviewBox,
  paragraphPreviewContent,
  paragraphMarkerToggleBtn,
  paragraphMarkerLegend,
  paragraphMarkerLegendCollapse,
  paragraphSpeechToggleBtn,
  paragraphSpeechBar,
  paragraphSpeechPlayBtn,
  paragraphSpeechStopBtn,
  paragraphSpeechSeekBar,
  paragraphSpeechSeekSegments,
  paragraphSpeechSeekNotches,
  paragraphSpeechSeekThumb,
  paragraphSpeechSeekTooltip,
  paragraphSpeechSettingsToggleBtn,
  paragraphSpeechSettingsCollapse,
  paragraphSpeechRateSelect,
  paragraphSpeechVoiceSelect,
  paragraphSpeechLoopCb,
  setSmoothCollapseOpen,
  triggerNavPressAnim: triggerStudyNavPressAnim,
  setParagraphToolDockOpen,
  syncToolDockActiveBadges,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  onAuthError: () => {
    sessionStorage.removeItem("svocm_api_token");
    if (authModal) authModal.classList.remove("hidden");
  },
  onServerOnline: () => {
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  },
  onError: (msg) => showError(msg),
  onBeforeSentenceSwitch: () => {
    aiCorrection.abort();
    editMode.prepareForSentenceSwitch();
    translationPanel.abort();
    if (speechPlayer) speechPlayer.stop();
    treeViewport.setFullscreen(false);
    crossHighlight.clear();
    errorBox.classList.add("hidden");
  },
  onApplyCachedSentence: (entry) => {
    aiCorrection.prepareForSentenceSwitch();
    editMode.prepareForSentenceSwitch({ clearError: true });

    currentOriginalBaseAnalysis =
      entry.originalBaseAnalysis !== undefined
        ? entry.originalBaseAnalysis
        : entry.baseAnalysis;
    currentBaseAnalysis = entry.baseAnalysis;
    currentAiAnalysis = entry.aiAnalysis || null;
    editMode.loadStoredState({
      baseType: entry.baseType,
      baseOverrides: entry.baseOverrides,
      overrides: entry.manualOverrides,
      chunkOps: entry.chunkOps,
      actionOrder: entry.actionOrder
    });
    const savedChunkSource = entry.chunkAnalysisSource || entry.analysisSource;
    const savedTreeSource = entry.treeAnalysisSource || entry.analysisSource;
    currentChunkAnalysisSource =
      savedChunkSource === "ai" && entry.aiAnalysis ? "ai" : "base";
    currentTreeAnalysisSource =
      savedTreeSource === "ai" && entry.aiAnalysis ? "ai" : "base";
    currentInterpretationKey = entry.interpretationKey || "tough";

    if (
      editMode.isActive() &&
      (currentChunkAnalysisSource === "ai" || currentTreeAnalysisSource === "ai")
    ) {
      editMode.inheritAiIntoBase();
    }

    aiCorrection.updateUi();
    editMode.updateUi();
    const chunkTargetData =
      currentChunkAnalysisSource === "ai" ? currentAiAnalysis : currentBaseAnalysis;
    renderEnglishAnalysisView(chunkTargetData, currentInterpretationKey);

    if (isStudyModeActive || (studyAutoStartCb && studyAutoStartCb.checked)) {
      setStudyMode(true, { step: 1 });
    }
  },
  getCurrentSentenceState: () => {
    if (!currentBaseAnalysis) return null;
    const editRaw = editMode.getRawState();
    return {
      originalBaseAnalysis: currentOriginalBaseAnalysis,
      baseAnalysis: currentBaseAnalysis,
      aiAnalysis: currentAiAnalysis,
      baseType: editRaw.baseType,
      baseOverrides: editRaw.baseOverrides,
      overrides: editRaw.overrides,
      chunkOps: editRaw.chunkOps,
      actionOrder: editRaw.actionOrder,
      chunkAnalysisSource: currentChunkAnalysisSource,
      treeAnalysisSource: currentTreeAnalysisSource,
      interpretationKey: currentInterpretationKey
    };
  },
  getCurrentEditSnapshot: () => editMode.buildCurrentSnapshot(),
  getCurrentRenderedGrammarCheck: () => currentRenderedGrammarCheck,
  onSyncExampleBook: () => {
    if (exampleBook) exampleBook.syncCurrentEntry();
  },
  onSyncCorefHighlights: () => {
    if (corefMap) corefMap.syncHighlights();
  },
  handlePreviewCorefClick: (e) => Boolean(corefMap && corefMap.handlePreviewClick(e)),
  onStopSingleSpeech: () => {
    if (speechPlayer && speechPlayer.isPlaying()) {
      speechPlayer.stop();
    }
  },
  onCloseSingleSpeechPanel: () => {
    if (speechPlayer && speechPlayer.isPanelOpen()) {
      speechPlayer.setPanelOpen(false, { silent: true });
      isSpeechPanelOpen = false;
      isSpeechPlaybackActive = false;
      setSpeechSettingsOpen(false);
      aiCorrection.syncButtonAvailability();
    }
  }
});

function setSpeechSettingsOpen(open) {
  isSpeechSettingsOpen = Boolean(open);
  if (speechSettingsCollapse) {
    if (isSpeechSettingsOpen) {
      speechSettingsCollapse.classList.remove("hidden");
      void speechSettingsCollapse.offsetHeight;
    }
    speechSettingsCollapse.classList.toggle("is-open", isSpeechSettingsOpen);
    speechSettingsCollapse.setAttribute("aria-hidden", String(!isSpeechSettingsOpen));
  }
  if (speechSettingsToggleBtn) {
    speechSettingsToggleBtn.classList.toggle("is-open", isSpeechSettingsOpen);
    speechSettingsToggleBtn.setAttribute("aria-expanded", String(isSpeechSettingsOpen));
  }
}

if (speechSettingsToggleBtn) {
  speechSettingsToggleBtn.addEventListener("click", () => {
    setSpeechSettingsOpen(!isSpeechSettingsOpen);
  });
}

function syncCorefToggleAvailability() {
  const blockedByStudy = isStudyModeActive && currentStudyStep <= 2;
  if (corefToggleBtn) {
    const disabled = !currentRenderedText || blockedByStudy;
    corefToggleBtn.disabled = disabled;
    corefToggleBtn.title = blockedByStudy
      ? "精読テストのStep 1・2では指示語照応を使用できません"
      : "指示語・代名詞の照応（何を指すか）を表示";
  }
  if (paragraphCorefToggleBtn) {
    paragraphCorefToggleBtn.disabled = paragraphNav.getSentenceCount() < 2;
  }
}

corefMap = initCorefMap({
  toggleBtn: corefToggleBtn,
  paragraphToggleBtn: paragraphCorefToggleBtn,
  chunkSlotEl: chunkCorefSlot,
  paragraphSlotEl: paragraphCorefSlot,
  apiBaseUrl: API_BASE_URL,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  onAuthError: () => {
    sessionStorage.removeItem("svocm_api_token");
    if (authModal) authModal.classList.remove("hidden");
  },
  onServerOnline: () => {
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  },
  onPanelOpenChange: (open, info = {}) => {
    const host = info && info.host ? info.host : "chunk";
    if (open) {
      if (host === "paragraph") {
        if (!paragraphNav.isPreviewOpen() && paragraphNav.getSentenceCount() >= 2) {
          paragraphNav.setPreviewOpen(true);
        }
      } else {
        if (speechPlayer && speechPlayer.isPanelOpen()) {
          speechPlayer.setPanelOpen(false, { silent: true });
          isSpeechPanelOpen = false;
          setSpeechSettingsOpen(false);
          aiCorrection.syncButtonAvailability();
        }
        crossHighlight.clear();
      }
    }
    syncToolDockActiveBadges();
  },
  onJumpToSentence: (targetIndex) => {
    paragraphNav.jumpToSentence(targetIndex);
  },
  canHighlightChunks: () => !isStudyModeActive || currentStudyStep >= 3
});

if (corefMap && apiModelsConfig.coref) {
  corefMap.setConfiguredModel(apiModelsConfig.coref);
}

syncCorefToggleAvailability();

// 3.4. 要素間の連動ハイライト（チャンク ↔ 統語ツリー ↔ 文法チェッカー ↔ 単語表）
crossHighlight = initCrossHighlight({
  chunksContainer: document.getElementById("en-chunks"),
  treeContainer: document.getElementById("en-tree"),
  grammarBody: document.getElementById("en-grammar-check-body"),
  tokensBody: document.getElementById("en-tokens-body"),
  translationChunksEl,
  studyPlainSentence,
  isEditMode: () => editMode.isActive(),
  getStudyState: () => ({
    active: isStudyModeActive,
    step: currentStudyStep
  }),
  isSpeechPickMode: () => Boolean(speechPlayer && speechPlayer.isPickMode()),
  onPickSpeechStartToken: (tid) => {
    if (speechPlayer) {
      speechPlayer.setStartTokenId(tid, { source: "manual", exitPickMode: true });
    }
  },
  onHighlightSelected: (normalized) => {
    if (speechPlayer && speechPlayer.isPanelOpen() && !speechPlayer.isPlaying()) {
      speechPlayer.setStartTokenId(normalized[0], { source: "highlight" });
    }
  },
  onHighlightCleared: () => {
    if (speechPlayer && !speechPlayer.isPlaying()) {
      speechPlayer.clearStartTokenId({ onlySource: "highlight", keepPaused: true });
    }
  },
  handleChunkCorefClick: (e) => Boolean(corefMap && corefMap.handleChunkClick(e)),
  hasCorefFocus: () => Boolean(corefMap && corefMap.hasFocus()),
  clearCorefFocus: () => {
    if (corefMap) corefMap.clearFocus();
  }
});

// 3.5. 構造ベース日本語訳（①チャンク別訳・②構造直訳・③自然な意訳）の処理
translationPanel = initTranslationPanel({
  apiBaseUrl: API_BASE_URL,
  modeBadge: translationModeBadge,
  modelBadge: translationModelBadge,
  toggleBtn: translationToggleBtn,
  translateBtn,
  errorEl: translationError,
  loadingEl: translationLoading,
  bodyEl: translationBody,
  chunksEl: translationChunksEl,
  literalEl: translationLiteralEl,
  naturalEl: translationNaturalEl,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  getConfiguredModel: () => apiModelsConfig.translate,
  getAnalysisState: () => {
    const editRaw = editMode.getRawState();
    return {
      isAiView: currentChunkAnalysisSource === "ai",
      baseType: editRaw.baseType,
      baseOverrides: editRaw.baseOverrides,
      overrides: editRaw.overrides,
      chunkOps: editRaw.chunkOps
    };
  },
  onAuthError: () => {
    sessionStorage.removeItem("svocm_api_token");
    authModal.classList.remove("hidden");
  },
  onServerOnline: () => {
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  },
  onRendered: () => {
    crossHighlight.syncTranslation();
    if (isStudyModeActive) {
      updateStudyStepHint();
    }
  },
  onReset: () => {
    wasTranslationVisibleBeforeStudy = false;
  },
  onPrepare: ({ preserveCollapsed }) => {
    if (!preserveCollapsed) {
      wasTranslationVisibleBeforeStudy = false;
    }
  }
});

// 3.6. AI構文補正（依存関係の差分補正・修正メモ表示・通常解析との切替）
aiCorrection = initAiCorrection({
  apiBaseUrl: API_BASE_URL,
  aiChunksControls,
  aiSourceTabs,
  sourceBaseBtn,
  sourceAiBtn,
  aiCorrectNoteToggleBtn,
  aiCorrectNoteCollapse,
  aiCorrectBtn,
  aiCorrectError,
  aiCorrectLoading,
  treeAiSourceTabs,
  treeSourceBaseBtn,
  treeSourceAiBtn,
  treeAiCorrectBtn,
  treeAiCorrectNoteToggleBtn,
  treeAiCorrectNoteCollapse,
  treeAiCorrectError,
  treeAiCorrectLoading,
  aiCorrectNote,
  aiCorrectNoteBadge,
  aiCorrectNoteCount,
  aiCorrectNoteModel,
  aiCorrectNoteText,
  aiCorrectNoteDetails,
  treeAiCorrectNote,
  treeAiCorrectNoteBadge,
  treeAiCorrectNoteCount,
  treeAiCorrectNoteModel,
  treeAiCorrectNoteText,
  treeAiCorrectNoteDetails,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  getConfiguredModel: () => apiModelsConfig.ai_correct,
  getBlockReason: () => {
    if (isStudyModeActive) {
      return "精読テスト中はAI補正を実行できません";
    }
    if (
      isSpeechPanelOpen ||
      isSpeechPlaybackActive ||
      (speechPlayer && (speechPlayer.isPanelOpen() || speechPlayer.isPlaying()))
    ) {
      return "音声読み上げ中はAI補正を実行できません";
    }
    return "";
  },
  getAnalysisContext: () => ({
    originalBaseAnalysis: currentOriginalBaseAnalysis,
    baseAnalysis: currentBaseAnalysis,
    aiAnalysis: currentAiAnalysis,
    chunkAnalysisSource: currentChunkAnalysisSource,
    treeAnalysisSource: currentTreeAnalysisSource,
    interpretationKey: currentInterpretationKey
  }),
  updateAnalysisContext: (patch) => {
    if (!patch || typeof patch !== "object") return;
    if ("baseAnalysis" in patch) currentBaseAnalysis = patch.baseAnalysis;
    if ("aiAnalysis" in patch) currentAiAnalysis = patch.aiAnalysis;
    if ("chunkAnalysisSource" in patch) currentChunkAnalysisSource = patch.chunkAnalysisSource;
    if ("treeAnalysisSource" in patch) currentTreeAnalysisSource = patch.treeAnalysisSource;
    if ("interpretationKey" in patch) currentInterpretationKey = patch.interpretationKey;
  },
  getEditState: () => ({
    isActive: editMode.isActive(),
    hasManualEdits: editMode.hasManualEdits(),
    baseType: editMode.getBaseType()
  }),
  onExitEditModeForAi: () => {
    editMode.setActive(false, { animate: false, keepSource: true });
  },
  onClearAiBaseEdits: () => {
    editMode.clearEditsOnly();
  },
  onSyncEditUi: () => {
    editMode.updateUi();
  },
  onClearAiTranslationCache: (targetText) => {
    translationPanel.clearCacheByPrefix(`${targetText}::ai::`);
  },
  onAuthError: () => {
    sessionStorage.removeItem("svocm_api_token");
    authModal.classList.remove("hidden");
  },
  onServerOnline: () => {
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  },
  onRenderChunkSource: (targetData) => {
    renderEnglishAnalysisView(targetData, currentInterpretationKey, {
      preserveViewState: true,
      renderTree: false
    });
  },
  onRenderTreeSource: () => {
    renderCurrentSyntaxTree({ preserveViewState: true });
  },
  onRenderAiResult: (aiData) => {
    renderEnglishAnalysisView(aiData, currentInterpretationKey, {
      preserveViewState: true
    });
  },
  onSaveParagraphState: () => paragraphNav.saveCurrentSentenceState()
});

// 3.7. 統語ツリー・チャンク共通の編集モード（ドラッグ／タップでの係り先変更・S/V/O/C/M役割変更・Undo / Reset）
editMode = initEditMode({
  apiBaseUrl: API_BASE_URL,
  treeEditModeBtn,
  treeEditBar,
  treeEditBaseBadge,
  treeEditCount,
  treeEditStatus,
  treeEditUndoBtn,
  treeEditResetBtn,
  treeEditExitBtn,
  treeEditRoleBar,
  treeEditRoleTarget,
  treeEditDetailToggleBtn,
  treeEditDetailPanel,
  treeEditWordSelect,
  treeEditPosSelect,
  treeEditDepSelect,
  treeEditDetailApplyBtn,
  treeEditHint,
  treeEditError,
  chunkEditModeBtn,
  chunkEditBar,
  chunkEditBaseBadge,
  chunkEditCount,
  chunkEditStatus,
  chunkEditUndoBtn,
  chunkEditResetBtn,
  chunkEditExitBtn,
  chunkEditRoleBar,
  chunkEditRoleTarget,
  chunkEditStructBar,
  chunkEditMergeLeftBtn,
  chunkEditMergeRightBtn,
  chunkEditSplitGroup,
  chunkEditSplitSelect,
  chunkEditSplitBtn,
  chunkEditDetailToggleBtn,
  chunkEditDetailPanel,
  chunkEditWordSelect,
  chunkEditPosSelect,
  chunkEditDepSelect,
  chunkEditDetailApplyBtn,
  chunkEditHint,
  chunkEditError,
  chunkEditStage,
  chunkEditDragSvg,
  setSmoothCollapseOpen,
  getTreeBaseSize: () => treeViewport.getBaseSize(),
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  onAuthError: () => {
    sessionStorage.removeItem("svocm_api_token");
    authModal.classList.remove("hidden");
  },
  onServerOnline: () => {
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
  },
  onBeforeEnterEditMode: () => {
    if (speechPlayer && speechPlayer.isPickMode()) {
      speechPlayer.setPickMode(false);
    }
    crossHighlight.clear();
  },
  getAnalysisContext: () => ({
    originalBaseAnalysis: currentOriginalBaseAnalysis,
    baseAnalysis: currentBaseAnalysis,
    aiAnalysis: currentAiAnalysis,
    chunkAnalysisSource: currentChunkAnalysisSource,
    treeAnalysisSource: currentTreeAnalysisSource,
    interpretationKey: currentInterpretationKey,
    renderedTokens: currentRenderedTokens
  }),
  updateAnalysisContext: (patch) => {
    if (!patch || typeof patch !== "object") return;
    if ("originalBaseAnalysis" in patch) currentOriginalBaseAnalysis = patch.originalBaseAnalysis;
    if ("baseAnalysis" in patch) currentBaseAnalysis = patch.baseAnalysis;
    if ("aiAnalysis" in patch) currentAiAnalysis = patch.aiAnalysis;
    if ("chunkAnalysisSource" in patch) currentChunkAnalysisSource = patch.chunkAnalysisSource;
    if ("treeAnalysisSource" in patch) currentTreeAnalysisSource = patch.treeAnalysisSource;
    if ("isChunkAiNoteOpen" in patch || "isTreeAiNoteOpen" in patch) {
      aiCorrection.setNotesOpen({
        chunk: patch.isChunkAiNoteOpen,
        tree: patch.isTreeAiNoteOpen
      });
    }
  },
  onSyncAiUi: () => aiCorrection.updateUi(),
  onRenderCurrentBase: () =>
    renderEnglishAnalysisView(currentBaseAnalysis, currentInterpretationKey, {
      preserveViewState: true
    }),
  onSaveParagraphState: () => paragraphNav.saveCurrentSentenceState()
});

// 4. 分析リクエストの送信
analyzeBtn.addEventListener("click", async () => {
  const startStudyAfterAnalyze = pendingStudyModeStartAfterAnalyze;
  pendingStudyModeStartAfterAnalyze = false;
  const restorePayload = pendingExampleBookRestore;
  pendingExampleBookRestore = null;

  const rawText = inputText.value.trim();
  const text = normalizeEnglishInput(rawText);
  const token = sessionStorage.getItem("svocm_api_token");

  if (!token) {
    authModal.classList.remove("hidden");
    return;
  }

  if (!text) {
    showError("分析する文章を入力してください。");
    return;
  }

  errorBox.classList.add("hidden");
  if (warningBox) warningBox.classList.add("hidden");

  // ① 言語チェック（不一致の場合は警告を出して分析しない）
  const langError = validateLanguageInput(text);
  if (langError) {
    showError(langError);
    return;
  }

  if (speechPlayer) {
    speechPlayer.stop();
    speechPlayer.setMode("chunk", { silent: true });
    speechPlayer.setPanelOpen(false, { silent: true });
  }
  if (corefMap) {
    corefMap.reset();
  }
  isSpeechPanelOpen = false;
  isSpeechPlaybackActive = false;
  setSpeechSettingsOpen(false);
  setChunkToolDockOpen(false);
  paragraphNav.reset();
  crossHighlight.clear();
  currentRenderedText = "";
  currentRenderedPattern = "";
  currentRenderedGrammarCheck = [];
  currentRenderedTokens = [];
  syncPatternBadgeDisplay();
  syncCorefToggleAvailability();
  if (exampleBook) exampleBook.syncCurrentEntry();
  enResult.classList.add("hidden");
  translationPanel.reset();
  aiCorrection.reset();
  editMode.reset();
  loadingBox.classList.remove("hidden");
  analyzeBtn.disabled = true;

  const { sentences: splitSentences, paragraphs: splitParagraphs } = splitEnglishParagraphs(text);
  const targetSentences = splitSentences.length > 0 ? splitSentences : [text];
  const firstSentenceText = targetSentences[0];
  const activeSession = paragraphNav.getSessionId();

  const matchedRestore =
    restorePayload && restorePayload.text === text ? restorePayload : null;
  if (
    matchedRestore &&
    targetSentences.length >= 2 &&
    matchedRestore.paragraphEdits &&
    typeof matchedRestore.paragraphEdits === "object"
  ) {
    paragraphNav.loadSavedEdits(matchedRestore.paragraphEdits, targetSentences.length);
  }

  const firstEditState = matchedRestore
    ? (targetSentences.length >= 2
      ? paragraphNav.getSavedEditForIndex(0)
      : (matchedRestore.editState || null))
    : null;

  const firstReqBody = { text: firstSentenceText };
  if (firstEditState) {
    const fBase = stripBatchIdsFromOverrides(firstEditState.baseOverrides);
    const fOv = stripBatchIdsFromOverrides(firstEditState.overrides);
    const fOps = stripBatchIdsFromChunkOps(firstEditState.chunkOps);
    if (fBase.length > 0) firstReqBody.base_overrides = fBase;
    if (fOv.length > 0) firstReqBody.overrides = fOv;
    if (fOps.length > 0) firstReqBody.chunk_ops = fOps;
  }

  try {
    // スペルチェック（全体）と1文目のAPI解析を並行実行
    const spellPromise = checkEnglishSpelling(text);

    const response = await fetch(`${API_BASE_URL}/analyze/english`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(firstReqBody)
    });

    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem("svocm_api_token");
      authModal.classList.remove("hidden");
      throw new Error("パスワードが正しくありません。再度入力してください。");
    }

    if (!response.ok) {
      throw new Error(`通信エラーが発生しました (Status: ${response.status})`);
    }

    const data = await response.json();
    const spellWarnings = await spellPromise;

    if (activeSession !== paragraphNav.getSessionId()) {
      return;
    }

    if (spellWarnings.length > 0) {
      showWarning(`スペルミスの可能性がある単語が含まれています: ${spellWarnings.join(" / ")}`);
    }

    // 通信成功時はステータスをオンラインに更新し、検索履歴へ保存（元のパラグラフ全文）
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
    addSearchHistory(text);

    if (targetSentences.length >= 2) {
      paragraphNav.startSession({
        sentences: targetSentences,
        blocks: splitParagraphs,
        fullText: text,
        firstData: data,
        firstEditState
      });
    }

    renderEnglishResult(data, {
      forceStudyMode: startStudyAfterAnalyze,
      restoredEditState: firstEditState
    });

    if (targetSentences.length >= 2) {
      paragraphNav.syncTabPillAfterRender();
    }
  } catch (err) {
    showError(err.message || "サーバーとの通信に失敗しました。URLまたはネットワークを確認してください。");
  } finally {
    loadingBox.classList.add("hidden");
    analyzeBtn.disabled = false;
  }
});

function captureExpandedChunkStates(chunksContainer) {
  if (!chunksContainer) return [];
  const states = [];
  chunksContainer.querySelectorAll(".chunk-nested").forEach((box) => {
    const subCollapse = box.querySelector(":scope > .sub-chunks-collapse");
    if (!subCollapse || !subCollapse.classList.contains("is-open")) return;
    const startVal = Number(box.dataset.chunkStart);
    const endVal = Number(box.dataset.chunkEnd);
    const textEl = box.querySelector(":scope > .chunk-nested-header .chunk-text");
    states.push({
      start: Number.isFinite(startVal) ? startVal : null,
      end: Number.isFinite(endVal) ? endVal : null,
      text: textEl ? textEl.textContent.trim() : ""
    });
  });
  return states;
}

function restoreExpandedChunkStates(chunksContainer, expandedStates) {
  if (!chunksContainer || !Array.isArray(expandedStates) || expandedStates.length === 0) {
    return;
  }
  chunksContainer.querySelectorAll(".chunk-nested").forEach((box) => {
    const startVal = Number(box.dataset.chunkStart);
    const endVal = Number(box.dataset.chunkEnd);
    const hasRange = Number.isFinite(startVal) && Number.isFinite(endVal);
    const textEl = box.querySelector(":scope > .chunk-nested-header .chunk-text");
    const boxText = textEl ? textEl.textContent.trim() : "";

    const matched = expandedStates.some((st) => {
      if (st.text && boxText && st.text === boxText) return true;
      if (hasRange && st.start !== null && st.end !== null) {
        const overlapStart = Math.max(startVal, st.start);
        const overlapEnd = Math.min(endVal, st.end);
        if (overlapStart <= overlapEnd) {
          const overlapLen = overlapEnd - overlapStart + 1;
          const minSpanLen = Math.min(endVal - startVal + 1, st.end - st.start + 1);
          return overlapLen / minSpanLen >= 0.5;
        }
      }
      return false;
    });

    if (matched) {
      setNestedChunkExpanded(box, true, { animate: false });
    }
  });
}

// 5. 英文分析結果の描画（単一解釈の描画・統語ツリーの独立描画・両義ケースのタブ切り替え）
function renderCurrentSyntaxTree(options = {}) {
  const treeContainer = document.getElementById("en-tree");
  if (!treeContainer) return;

  const treeSourceData =
    currentTreeAnalysisSource === "ai" && currentAiAnalysis
      ? currentAiAnalysis
      : currentBaseAnalysis;
  if (!treeSourceData) return;

  const { viewData } = resolveAnalysisViewData(treeSourceData, currentInterpretationKey);
  if (!viewData) return;

  const preserveViewState = Boolean(options && options.preserveViewState);
  const savedTreeZoom = treeViewport.getZoom();
  const savedScrollLeft = preserveViewState ? treeContainer.scrollLeft : 0;
  const savedScrollTop = preserveViewState ? treeContainer.scrollTop : 0;
  const savedHighlightIds = preserveViewState ? crossHighlight.getActiveIds() : [];
  const savedHighlightKey = preserveViewState ? crossHighlight.getActiveKey() : "";

  const clonedChunks = JSON.parse(JSON.stringify(viewData.chunks || []));
  const clonedTokens = JSON.parse(JSON.stringify(viewData.tokens || []));
  const fullText = treeSourceData.text || currentRenderedText || "";

  annotateSpecialRolesAndRelatives(clonedChunks, clonedTokens, fullText);

  const treeResult = buildHierarchicalTreeSvg(clonedTokens, clonedChunks);
  treeContainer.innerHTML = treeResult.svg;
  treeViewport.setBaseSize(treeResult.width, treeResult.height);

  if (preserveViewState) {
    treeViewport.applyZoom(savedTreeZoom);
    treeContainer.scrollLeft = savedScrollLeft;
    treeContainer.scrollTop = savedScrollTop;
    if (savedHighlightIds.length > 0) {
      crossHighlight.apply(savedHighlightIds, {
        scrollTree: false,
        sourceKey: savedHighlightKey
      });
    }
  } else {
    treeViewport.fitToContainer();
  }

  applySpeechHighlight(activeSpeechChunk);
  applySpeechWordProgress(activeSpeechWordProgress);
  applySpeechStartAnchor(activeSpeechStartTokenId);
  editMode.syncOverlay();
}

function renderEnglishInterpretation(viewData, fullText, interpretationLabel = "", options = {}) {
  const preserveViewState = Boolean(options && options.preserveViewState);
  const shouldRenderTree = options.renderTree !== false;
  const chunksContainer = document.getElementById("en-chunks");

  const savedExpandedChunks = preserveViewState
    ? captureExpandedChunkStates(chunksContainer)
    : [];
  const savedHighlightIds = preserveViewState ? crossHighlight.getActiveIds() : [];
  const savedHighlightKey = preserveViewState ? crossHighlight.getActiveKey() : "";

  const clonedChunks = JSON.parse(JSON.stringify(viewData.chunks || []));
  const clonedTokens = JSON.parse(JSON.stringify(viewData.tokens || []));

  currentRenderedText = fullText || "";
  currentRenderedPattern = viewData.pattern || "";
  currentRenderedGrammarCheck = Array.isArray(viewData.grammar_check)
    ? viewData.grammar_check
    : [];
  currentRenderedTokens = clonedTokens;
  if (studyPlainSentence) {
    renderStudyPlainSentence(currentRenderedText, clonedTokens);
  }

  syncPatternBadgeDisplay();
  if (exampleBook) exampleBook.syncCurrentEntry();

  // ⑤ 形式主語・真主語・形式目的語・真目的語の()付き表記および関係詞表記の適用
  annotateSpecialRolesAndRelatives(clonedChunks, clonedTokens, fullText);

  // チャンクの描画（並列動詞句・並列句も入れ子構造に変換し、本文の核となるSVOC以外は階層ごとのグレーで表示）
  const displayChunks = buildDisplayChunksHierarchy(clonedChunks, clonedTokens, true);
  renderChunks(chunksContainer, displayChunks, clonedTokens);
  if (preserveViewState) {
    restoreExpandedChunkStates(chunksContainer, savedExpandedChunks);
  }

  // チャンク内テキストへカラオケ連動用の単語スパンを付与
  annotateChunksWithSpeechWords(chunksContainer, clonedTokens);

  // 指示語照応マップへ現在の文脈（単文またはパラグラフ全文・現在文インデックス・トークン）を同期
  if (corefMap) {
    const isMultiSentence = paragraphNav.getSentenceCount() >= 2;
    const corefSentences = isMultiSentence
      ? paragraphNav.getSentences()
      : (currentRenderedText ? [currentRenderedText] : []);
    const corefSentIdx = isMultiSentence ? paragraphNav.getCurrentIndex() : 0;
    corefMap.setContext({
      sentences: corefSentences,
      sentenceIndex: corefSentIdx,
      tokens: clonedTokens
    });
  }
  syncCorefToggleAvailability();
  syncToolDockActiveBadges();

  // 音声読み上げプレイヤーへ現在の英文・意味のかたまりチャンクを同期
  if (speechPlayer) {
    const prosodyChunks = buildProsodyChunks(displayChunks, clonedTokens);
    const fullSpeech = buildFullSpeechContent(clonedTokens, fullText);
    speechPlayer.setContent(fullSpeech.text, prosodyChunks, fullSpeech.words);
  }

  // 日本語訳エリアを現在の解釈・チャンク構造へ連動（キャッシュ済みなら閉じた状態で復元・タブ切替時は開閉状態を維持）
  translationPanel.prepare(viewData, fullText, displayChunks, interpretationLabel, {
    preserveCollapsed: preserveViewState,
    tokens: clonedTokens
  });

  // 文法網羅チェッカー（13項目）の描画
  renderGrammarCheckTable(
    document.getElementById("en-grammar-check-body"),
    viewData.grammar_check,
    clonedTokens
  );

  // トークン一覧テーブルの描画
  renderTokensTable(document.getElementById("en-tokens-body"), clonedTokens);

  // ③ 結果セクションを表示状態にしてから統語ツリーを描画し、通常時は全体フィット・切替時は倍率とスクロール位置を維持する
  enResult.classList.remove("hidden");

  if (shouldRenderTree) {
    renderCurrentSyntaxTree({ preserveViewState });
  }

  if (preserveViewState) {
    if (savedHighlightIds.length > 0) {
      crossHighlight.apply(savedHighlightIds, {
        scrollTree: false,
        sourceKey: savedHighlightKey
      });
      if (speechPlayer && speechPlayer.isPanelOpen() && !speechPlayer.isPlaying()) {
        speechPlayer.setStartTokenId(savedHighlightIds[0], { source: "highlight" });
      }
    } else {
      crossHighlight.clear();
    }
  } else {
    crossHighlight.clear();
  }
  applySpeechStartAnchor(activeSpeechStartTokenId);
  editMode.syncOverlay();
}

function renderEnglishAnalysisView(data, preferredKey = null, options = {}) {
  const interpretations = Array.isArray(data.interpretations) ? data.interpretations : [];

  if (interpretationTabPill) {
    interpretationTabPill.destroy();
    interpretationTabPill = null;
  }

  if (interpretationTabs) {
    interpretationTabs.innerHTML = "";
    if (interpretations.length >= 2) {
      const initialIdx = preferredKey
        ? Math.max(0, interpretations.findIndex((item) => item.key === preferredKey))
        : 0;

      const labelSpan = document.createElement("span");
      labelSpan.className = "interpretation-label";
      labelSpan.textContent = "解釈の切替";
      interpretationTabs.appendChild(labelSpan);

      const btnGroup = document.createElement("div");
      btnGroup.className = "interpretation-btn-group";

      interpretations.forEach((item, idx) => {
        const interpLabel = item.label || item.key || `解釈${idx + 1}`;
        const isInitial = idx === initialIdx;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `interpretation-tab-btn${isInitial ? " active" : ""}`;
        btn.textContent = interpLabel;
        btn.setAttribute("aria-pressed", String(isInitial));
        btn.addEventListener("click", () => {
          if (btn.classList.contains("active")) return;
          btnGroup.querySelectorAll(".interpretation-tab-btn").forEach((b, bIdx) => {
            const isActive = bIdx === idx;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
          });
          if (interpretationTabPill) {
            interpretationTabPill.sync({ animate: true });
          }
          currentInterpretationKey = item.key || "tough";
          if (editMode.isActive() && editMode.hasSelection()) {
            editMode.clearSelection();
          }
          renderEnglishInterpretation(item, data.text, interpLabel, {
            preserveViewState: true
          });
          aiCorrection.updateUi();
          paragraphNav.saveCurrentSentenceState();
        });
        btnGroup.appendChild(btn);
      });

      interpretationTabs.appendChild(btnGroup);
      interpretationTabPill = createSlidingTabPill(btnGroup, {
        buttonSelector: ".interpretation-tab-btn",
        activeClass: "active"
      });
      interpretationTabs.classList.remove("hidden");
      const initialItem = interpretations[initialIdx];
      currentInterpretationKey = initialItem.key || "tough";
      const initialLabel = initialItem.label || initialItem.key || `解釈${initialIdx + 1}`;
      renderEnglishInterpretation(initialItem, data.text, initialLabel, options);
      requestAnimationFrame(() => {
        if (interpretationTabPill) {
          interpretationTabPill.sync({ animate: false });
        }
      });
      return;
    }
    interpretationTabs.classList.add("hidden");
  }

  currentInterpretationKey = "tough";
  renderEnglishInterpretation(data, data.text, "", options);
}

function renderEnglishResult(data, options = {}) {
  const forceStudyMode = Boolean(options && options.forceStudyMode);
  const restored = options && options.restoredEditState ? options.restoredEditState : null;
  const restoredBaseOv = restored ? cloneOverrideList(restored.baseOverrides) : [];
  const restoredManualOv = restored ? cloneOverrideList(restored.overrides) : [];
  const restoredChunkOps = restored ? cloneChunkOpsList(restored.chunkOps) : [];
  const preferredInterpKey =
    restored && restored.interpretationKey ? restored.interpretationKey : "tough";

  currentOriginalBaseAnalysis = restored ? null : data;
  currentBaseAnalysis = data;
  currentAiAnalysis = null;
  editMode.loadStoredState({
    baseType: restored ? restored.baseType : "base",
    baseOverrides: restoredBaseOv,
    overrides: restoredManualOv,
    chunkOps: restoredChunkOps,
    actionOrder: restored ? restored.actionOrder : []
  });
  currentChunkAnalysisSource = "base";
  currentTreeAnalysisSource = "base";
  currentInterpretationKey = preferredInterpKey;
  aiCorrection.setNotesOpen({ chunk: false, tree: false });
  aiCorrection.clearError();
  editMode.setActive(false, { animate: false });
  aiCorrection.updateUi();
  editMode.updateUi();
  renderEnglishAnalysisView(data, preferredInterpKey);
  if (forceStudyMode || (studyAutoStartCb && studyAutoStartCb.checked)) {
    setStudyMode(true, { step: 1 });
  } else if (isStudyModeActive) {
    setStudyMode(false);
  }
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}

function showWarning(msg) {
  if (!warningBox) return;
  warningBox.textContent = msg;
  warningBox.classList.remove("hidden");
}

// 6. 画面サイズ・向き・コンテナ幅変更時の即時レイアウト追従
function syncResponsiveLayoutNow(options = {}) {
  const isResultVisible = Boolean(enResult && !enResult.classList.contains("hidden"));
  if (!isResultVisible) return;

  const treeOnly = Boolean(options && options.treeOnly);
  const canShowTree = !isStudyModeActive || currentStudyStep >= 3;
  const treeEl = document.getElementById("en-tree");
  if (canShowTree && treeViewport.isAutoFitMode() && treeEl && treeEl.clientWidth > 0) {
    treeViewport.fitToContainer();
  }

  if (treeOnly) return;

  paragraphNav.syncResponsiveLayout();

  if (isStudyModeActive) {
    studyStepTabPill.sync({ animate: false });
  }
  aiCorrection.syncTabPills({ animate: false });
  if (interpretationTabPill) {
    interpretationTabPill.sync({ animate: false });
  }
  if (speechPlayer && speechPlayer.isPanelOpen()) {
    speechPlayer.syncModeTabPill(false);
  }
}

function initResponsiveLayoutSync() {
  let layoutRafId = null;
  let pendingTreeOnly = true;
  const containerEl = document.querySelector(".container");
  const initialTreeEl = document.getElementById("en-tree");
  let lastContainerWidth = containerEl ? containerEl.clientWidth : -1;
  let lastTreeWidth = initialTreeEl ? initialTreeEl.clientWidth : -1;

  function scheduleSync(treeOnly = false) {
    if (treeOnly) {
      const treeEl = document.getElementById("en-tree");
      const w = treeEl ? treeEl.clientWidth : 0;
      if (w <= 0 || w === lastTreeWidth) return;
    }
    if (layoutRafId === null) {
      pendingTreeOnly = Boolean(treeOnly);
    } else if (!treeOnly) {
      pendingTreeOnly = false;
    }
    if (layoutRafId !== null) return;
    layoutRafId = requestAnimationFrame(() => {
      const runTreeOnly = pendingTreeOnly;
      layoutRafId = null;
      pendingTreeOnly = true;
      if (containerEl && containerEl.clientWidth > 0) {
        lastContainerWidth = containerEl.clientWidth;
      }
      const treeEl = document.getElementById("en-tree");
      if (treeEl && treeEl.clientWidth > 0) {
        lastTreeWidth = treeEl.clientWidth;
      }
      syncResponsiveLayoutNow({ treeOnly: runTreeOnly });
    });
  }

  window.addEventListener("resize", () => scheduleSync(false), { passive: true });
  window.addEventListener("orientationchange", () => scheduleSync(false), { passive: true });
  if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
    window.visualViewport.addEventListener("resize", () => scheduleSync(false), { passive: true });
  }

  if (typeof window.ResizeObserver === "function") {
    const treeEl = document.getElementById("en-tree");
    const observer = new window.ResizeObserver((entries) => {
      let containerWidthChanged = false;
      let treeWidthChanged = false;
      for (const entry of entries) {
        if (entry.target === containerEl) {
          const w = containerEl ? containerEl.clientWidth : 0;
          if (w > 0 && Math.abs(w - lastContainerWidth) >= 1) {
            containerWidthChanged = true;
          }
        } else if (entry.target === treeEl) {
          const w = treeEl ? treeEl.clientWidth : 0;
          if (w > 0 && Math.abs(w - lastTreeWidth) >= 1) {
            treeWidthChanged = true;
          }
        }
      }
      if (containerWidthChanged) {
        scheduleSync(false);
      } else if (treeWidthChanged) {
        scheduleSync(true);
      }
    });
    if (containerEl) observer.observe(containerEl);
    if (treeEl) observer.observe(treeEl);
  }
}

initResponsiveLayoutSync();