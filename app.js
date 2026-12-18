import {
  checkEnglishSpelling,
  normalizeEnglishInput,
  validateLanguageInput
} from "./js/spelling.js";
import {
  annotateSpecialRolesAndRelatives,
  buildDisplayChunksHierarchy,
  formatRoleDisplayName,
  getApposBorderClass,
  getChunkDisplayRoleText,
  getCoordBorderClass,
  hasAdnominalModifierSubChunk,
  isAdnominalHeadSubChunk,
  isCoordContainerRole,
  joinChunkSpanText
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
  getHistoryTranslation,
  initHistoryModal,
  saveHistoryTranslation
} from "./js/history.js";
import { initOcrModal } from "./js/ocr_modal.js";
import { initSpeechPlayer } from "./js/speech_player.js";
import { createSlidingTabPill } from "./js/tab_pill.js";
import { splitEnglishParagraphs } from "./js/sentence_splitter.js";
import { buildProsodyChunks } from "./js/prosody_chunker.js";
import { extractGrammarTags, initExampleBook } from "./js/example_book.js";
import {
  DISCOURSE_CATEGORIES,
  findDiscourseMarkers,
  appendHighlightedSentenceNodes
} from "./js/discourse_markers.js";
import { initCorefMap } from "./js/coref_map.js";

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

let currentTreeZoom = 1.0;
let baseTreeWidth = 520;
let baseTreeHeight = 300;
let isTreeAutoFitMode = true;
let isTreeFullscreen = false;
let savedScrollBeforeTreeFullscreen = null;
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
let paragraphSpeechPlayer = null;
let isParagraphSpeechSettingsOpen = false;
let isParagraphSpeechPanelOpen = false;
let isParagraphSpeechPlaybackActive = false;
let activeParagraphSpeechSentenceIndex = -1;
let activeParagraphSpeechWordProgress = null;
let paragraphSpeechSentenceWords = [];
let paragraphSpeechSeekDragging = false;
let paragraphSpeechSeekSnapped = false;
let paragraphSpeechSeekCurrentSeg = 0;
let paragraphSpeechSeekCurrentRatio = 0;

const paragraphTabPill = createSlidingTabPill(paragraphSentenceTabs, {
  buttonSelector: ".paragraph-tab-btn",
  activeClass: "active"
});
let paragraphSentences = [];
let paragraphBlocks = [];
let currentParagraphFullText = "";
const DISCOURSE_MARKER_STORAGE_KEY = "svocm_paragraph_discourse_markers";
const DISCOURSE_CATEGORY_ORDER = ["contrast", "cause", "example", "addition", "summary"];
let currentParagraphIndex = 0;
let loadedParagraphIndex = -1;
let paragraphSessionId = 0;
let isParagraphPreviewOpen = false;
let isParagraphMarkersEnabled = true;
let paragraphAnalyzeAbortController = null;
const paragraphAnalysisCache = new Map();
const paragraphSavedEditsMap = new Map();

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

let currentTranslationContext = null;
let translationAbortController = null;
let isTranslationCollapsedByUser = false;
const translationCache = new Map();

const aiChunksControls = document.getElementById("en-ai-chunks-controls");
const aiSourceTabs = document.getElementById("en-ai-source-tabs");
const sourceBaseBtn = document.getElementById("en-source-base-btn");
const sourceAiBtn = document.getElementById("en-source-ai-btn");
const aiCorrectNoteToggleBtn = document.getElementById("en-ai-correct-note-toggle-btn");
const aiCorrectNoteCollapse = document.getElementById("en-ai-correct-note-collapse");
const aiCorrectBtn = document.getElementById("en-ai-correct-btn");
const aiCorrectBtnLabel = aiCorrectBtn
  ? aiCorrectBtn.querySelector(".chunk-grid-btn-label")
  : null;
const aiCorrectError = document.getElementById("en-ai-correct-error");
const aiCorrectLoading = document.getElementById("en-ai-correct-loading");

const treeAiSourceTabs = document.getElementById("en-tree-ai-source-tabs");
const treeSourceBaseBtn = document.getElementById("en-tree-source-base-btn");
const treeSourceAiBtn = document.getElementById("en-tree-source-ai-btn");
const treeAiCorrectBtn = document.getElementById("en-tree-ai-correct-btn");
const treeAiCorrectBtnLabel = treeAiCorrectBtn
  ? treeAiCorrectBtn.querySelector(".chunk-grid-btn-label")
  : null;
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

const aiSourceTabPill = createSlidingTabPill(aiSourceTabs, {
  buttonSelector: ".ai-source-btn",
  activeClass: "active"
});
const treeAiSourceTabPill = createSlidingTabPill(treeAiSourceTabs, {
  buttonSelector: ".ai-source-btn",
  activeClass: "active"
});
let interpretationTabPill = null;

let currentOriginalBaseAnalysis = null;
let currentBaseAnalysis = null;
let currentAiAnalysis = null;
let currentChunkAnalysisSource = "base";
let currentTreeAnalysisSource = "base";
let currentInterpretationKey = "tough";
let isChunkAiNoteOpen = false;
let isTreeAiNoteOpen = false;
let aiCorrectAbortController = null;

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
  if (
    translationModelBadge &&
    (!translationBody || translationBody.classList.contains("hidden"))
  ) {
    syncTranslationModelBadge();
  }
  syncAiCorrectButtonAvailability();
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
    if (paragraphSpeechPlayer) {
      paragraphSpeechPlayer.setContent("", [], []);
      paragraphSpeechPlayer.setPanelOpen(false, { silent: true });
    }
    if (corefMap) {
      corefMap.reset();
    }
    isSpeechPanelOpen = false;
    isSpeechPlaybackActive = false;
    setSpeechSettingsOpen(false);
    isParagraphSpeechPanelOpen = false;
    isParagraphSpeechPlaybackActive = false;
    setParagraphSpeechSettingsOpen(false);
    activeParagraphSpeechWordProgress = null;
    clearParagraphSpeechHighlight();
    clearParagraphSpeechWordProgress();
    setStudyMode(false, { silent: true });
    setTreeFullscreen(false);
    clearCrossHighlight();
    setChunkToolDockOpen(false);
    resetParagraphNavState();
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
    resetTranslationView();
    resetAiCorrectionState();
    resetTreeEditState();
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
      editState: buildCurrentEditStateSnapshot()
    };
  },
  getParagraphEntry: () => {
    if (paragraphSentences.length < 2) return null;
    const fullText = currentParagraphFullText || paragraphSentences.join(" ");
    if (!fullText) return null;

    const tagSet = new Set();
    paragraphAnalysisCache.forEach((entry) => {
      if (!entry) return;
      const chunkSource = entry.chunkAnalysisSource || entry.analysisSource;
      const data =
        chunkSource === "ai" && entry.aiAnalysis
          ? entry.aiAnalysis
          : entry.baseAnalysis;
      if (!data || typeof data !== "object") return;

      let gc = data.grammar_check;
      if (Array.isArray(data.interpretations) && data.interpretations.length >= 2) {
        const matched = data.interpretations.find(
          (item) => item && item.key === entry.interpretationKey
        );
        const chosen = matched || data.interpretations[0];
        if (chosen && Array.isArray(chosen.grammar_check)) {
          gc = chosen.grammar_check;
        }
      }
      extractGrammarTags(gc).forEach((tag) => tagSet.add(tag));
    });

    extractGrammarTags(currentRenderedGrammarCheck).forEach((tag) => tagSet.add(tag));

    return {
      text: fullText,
      pattern: `パラグラフ（${paragraphSentences.length}文）`,
      tags: Array.from(tagSet),
      paragraphEdits: buildParagraphEditsSnapshot()
    };
  },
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

// 統語ツリーの拡大・縮小処理（pivot指定時は基準点が画面上でずれないようスクロール位置を補正）
function applyTreeZoom(zoomValue, pivot = null) {
  const nextZoom = Math.min(Math.max(zoomValue, 0.1), 2.5);
  const treeContainer = document.getElementById("en-tree");
  const svgEl = treeContainer ? treeContainer.querySelector("svg") : null;

  let anchor = null;
  if (treeContainer && svgEl && pivot) {
    const prevRect = svgEl.getBoundingClientRect();
    if (prevRect.width > 0 && prevRect.height > 0) {
      const fromX = pivot.fromClientX ?? pivot.clientX;
      const fromY = pivot.fromClientY ?? pivot.clientY;
      const toX = pivot.toClientX ?? pivot.clientX;
      const toY = pivot.toClientY ?? pivot.clientY;
      anchor = {
        relX: (fromX - prevRect.left) / prevRect.width,
        relY: (fromY - prevRect.top) / prevRect.height,
        toX,
        toY
      };
    }
  }

  currentTreeZoom = nextZoom;
  if (svgEl) {
    svgEl.setAttribute("width", Math.round(baseTreeWidth * currentTreeZoom));
    svgEl.setAttribute("height", Math.round(baseTreeHeight * currentTreeZoom));
  }
  if (zoomLevelText) {
    zoomLevelText.textContent = `${Math.round(currentTreeZoom * 100)}%`;
  }

  if (treeContainer && svgEl && anchor) {
    const newRect = svgEl.getBoundingClientRect();
    const currentPointX = newRect.left + anchor.relX * newRect.width;
    const currentPointY = newRect.top + anchor.relY * newRect.height;
    treeContainer.scrollLeft += currentPointX - anchor.toX;
    treeContainer.scrollTop += currentPointY - anchor.toY;
  }
}

function getTreeViewportCenterPivot() {
  const treeContainer = document.getElementById("en-tree");
  if (!treeContainer) return null;
  const rect = treeContainer.getBoundingClientRect();
  return {
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  };
}

// 統語ツリー全体が枠内にちょうど収まる倍率を計算して適用する関数
function fitTreeToContainer() {
  const treeContainer = document.getElementById("en-tree");
  if (treeContainer && baseTreeWidth > 0) {
    const containerW = Math.max(treeContainer.clientWidth - 24, 200);
    const fitScale = Math.min(1.0, containerW / baseTreeWidth);
    isTreeAutoFitMode = true;
    applyTreeZoom(fitScale);
  }
}

if (zoomInBtn) {
  zoomInBtn.addEventListener("click", () => {
    isTreeAutoFitMode = false;
    applyTreeZoom(currentTreeZoom + 0.15, getTreeViewportCenterPivot());
  });
}
if (zoomOutBtn) {
  zoomOutBtn.addEventListener("click", () => {
    isTreeAutoFitMode = false;
    applyTreeZoom(currentTreeZoom - 0.15, getTreeViewportCenterPivot());
  });
}
if (zoomResetBtn) {
  zoomResetBtn.addEventListener("click", () => {
    isTreeAutoFitMode = false;
    applyTreeZoom(1.0, getTreeViewportCenterPivot());
  });
}
if (zoomFitBtn) {
  zoomFitBtn.addEventListener("click", () => fitTreeToContainer());
}

// 統語ツリーのマウスドラッグ移動（パン）・ホイールズーム・2本指ピンチズーム
function initTreeInteractions() {
  const treeContainer = document.getElementById("en-tree");
  if (!treeContainer) return;

  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  let panStartScrollLeft = 0;
  let panStartScrollTop = 0;
  let didPanDrag = false;

  treeContainer.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (
      isTreeEditMode &&
      e.target.closest(
        '.tree-hl-token[data-token-id], .tree-hl-node:not([data-node-role="Sentence"])[data-hl-ids]'
      )
    ) {
      return;
    }
    const rect = treeContainer.getBoundingClientRect();
    const clickX = e.clientX - rect.left - treeContainer.clientLeft;
    const clickY = e.clientY - rect.top - treeContainer.clientTop;
    if (clickX > treeContainer.clientWidth || clickY > treeContainer.clientHeight) {
      return;
    }

    isPanning = true;
    didPanDrag = false;
    panStartX = e.clientX;
    panStartY = e.clientY;
    panStartScrollLeft = treeContainer.scrollLeft;
    panStartScrollTop = treeContainer.scrollTop;
    treeContainer.classList.add("is-panning");
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!isPanning) return;
    const dx = e.clientX - panStartX;
    const dy = e.clientY - panStartY;
    if (Math.hypot(dx, dy) > 4) {
      didPanDrag = true;
    }
    treeContainer.scrollLeft = panStartScrollLeft - dx;
    treeContainer.scrollTop = panStartScrollTop - dy;
  });

  function stopTreePanning() {
    if (!isPanning) return;
    isPanning = false;
    treeContainer.classList.remove("is-panning");
  }

  window.addEventListener("mouseup", stopTreePanning);
  window.addEventListener("blur", stopTreePanning);

  treeContainer.addEventListener(
    "click",
    (e) => {
      if (didPanDrag) {
        e.preventDefault();
        e.stopPropagation();
        didPanDrag = false;
      }
    },
    true
  );

  treeContainer.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      isTreeAutoFitMode = false;
      const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
      const scaleFactor = Math.exp(-clampedDelta * 0.0018);
      applyTreeZoom(currentTreeZoom * scaleFactor, {
        clientX: e.clientX,
        clientY: e.clientY
      });
    },
    { passive: false }
  );

  let pinchState = null;

  function getTouchDistance(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
  }

  function getTouchMidpoint(t1, t2) {
    return {
      clientX: (t1.clientX + t2.clientX) / 2,
      clientY: (t1.clientY + t2.clientY) / 2
    };
  }

  treeContainer.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        cancelTreeEditDrag();
        e.preventDefault();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        pinchState = {
          startDist: Math.max(dist, 1),
          startZoom: currentTreeZoom,
          lastMidX: mid.clientX,
          lastMidY: mid.clientY
        };
      }
    },
    { passive: false }
  );

  treeContainer.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        if (!pinchState) {
          pinchState = {
            startDist: Math.max(dist, 1),
            startZoom: currentTreeZoom,
            lastMidX: mid.clientX,
            lastMidY: mid.clientY
          };
          return;
        }
        const nextZoom = pinchState.startZoom * (dist / pinchState.startDist);
        isTreeAutoFitMode = false;
        applyTreeZoom(nextZoom, {
          fromClientX: pinchState.lastMidX,
          fromClientY: pinchState.lastMidY,
          toClientX: mid.clientX,
          toClientY: mid.clientY
        });
        pinchState.lastMidX = mid.clientX;
        pinchState.lastMidY = mid.clientY;
      }
    },
    { passive: false }
  );

  function resetPinchState(e) {
    if (e.touches.length < 2) {
      pinchState = null;
    }
  }

  treeContainer.addEventListener("touchend", resetPinchState);
  treeContainer.addEventListener("touchcancel", resetPinchState);

  ["gesturestart", "gesturechange"].forEach((evtName) => {
    treeContainer.addEventListener(
      evtName,
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  });
}

initTreeInteractions();

function setTreeFullscreen(open) {
  const nextState = Boolean(open);
  if (isTreeFullscreen === nextState) return;

  if (nextState) {
    savedScrollBeforeTreeFullscreen = {
      x: window.scrollX,
      y: window.scrollY
    };
  }

  isTreeFullscreen = nextState;

  if (treeCard) {
    treeCard.classList.toggle("is-fullscreen", isTreeFullscreen);
  }
  document.body.classList.toggle("tree-fullscreen-open", isTreeFullscreen);

  if (treeFullscreenBtn) {
    treeFullscreenBtn.classList.toggle("is-active", isTreeFullscreen);
    treeFullscreenBtn.textContent = isTreeFullscreen ? "閉じる" : "全画面";
    treeFullscreenBtn.title = isTreeFullscreen ? "全画面を閉じる" : "全画面表示";
    treeFullscreenBtn.setAttribute("aria-pressed", String(isTreeFullscreen));
  }

  if (!isTreeFullscreen && savedScrollBeforeTreeFullscreen) {
    const restorePos = savedScrollBeforeTreeFullscreen;
    savedScrollBeforeTreeFullscreen = null;
    window.scrollTo(restorePos.x, restorePos.y);
    requestAnimationFrame(() => {
      fitTreeToContainer();
      window.scrollTo(restorePos.x, restorePos.y);
    });
    return;
  }

  requestAnimationFrame(() => {
    fitTreeToContainer();
  });
}

if (treeFullscreenBtn) {
  treeFullscreenBtn.addEventListener("click", () => {
    setTreeFullscreen(!isTreeFullscreen);
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (isTreeEditMode && treeEditSelectedSource !== null) {
      clearTreeEditSelection();
    } else if (isTreeFullscreen) {
      setTreeFullscreen(false);
    } else if (isTreeEditMode) {
      setTreeEditMode(false);
    } else if (speechPlayer && speechPlayer.isPickMode()) {
      speechPlayer.setPickMode(false);
    } else if (corefMap && corefMap.hasFocus()) {
      corefMap.clearFocus();
    } else if (activeHighlightIds.length > 0) {
      clearCrossHighlight();
    } else if (corefMap && corefMap.isPanelOpen()) {
      corefMap.setPanelOpen(false);
    } else if (isStudyModeActive) {
      setStudyMode(false);
    }
    return;
  }

  if (
    isStudyModeActive &&
    !isTreeFullscreen &&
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

// 3.3. 統語ツリーの画像保存（PNG / SVG）
function buildTreeExportFilename(ext) {
  const words = String(currentRenderedText || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);
  const slug = words.length > 0 ? words.join("-").slice(0, 40) : "result";
  const suffix = currentTreeAnalysisSource === "ai" ? "_ai" : "";
  return `syntax-tree_${slug}${suffix}.${ext}`;
}

function buildCleanTreeSvgMarkup() {
  const svgEl = document.querySelector("#en-tree svg");
  if (!svgEl || baseTreeWidth <= 0 || baseTreeHeight <= 0) return null;

  const svgNS = "http://www.w3.org/2000/svg";
  const clone = svgEl.cloneNode(true);
  clone.setAttribute("xmlns", svgNS);
  clone.setAttribute("width", String(baseTreeWidth));
  clone.setAttribute("height", String(baseTreeHeight));
  clone.setAttribute("viewBox", `0 0 ${baseTreeWidth} ${baseTreeHeight}`);
  clone.removeAttribute("style");

  clone
    .querySelectorAll(
      ".is-hl-active, .is-hl-related, .is-edit-source, .is-edit-target, .is-edit-overridden"
    )
    .forEach((el) => {
      el.classList.remove(
        "is-hl-active",
        "is-hl-related",
        "is-edit-source",
        "is-edit-target",
        "is-edit-overridden"
      );
    });
  clone.querySelectorAll(".tree-edit-drag-layer").forEach((el) => el.remove());

  const styleEl = document.createElementNS(svgNS, "style");
  styleEl.textContent =
    'text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif; }';
  clone.insertBefore(styleEl, clone.firstChild);

  const bgRect = document.createElementNS(svgNS, "rect");
  bgRect.setAttribute("x", "0");
  bgRect.setAttribute("y", "0");
  bgRect.setAttribute("width", String(baseTreeWidth));
  bgRect.setAttribute("height", String(baseTreeHeight));
  bgRect.setAttribute("fill", "#ffffff");
  clone.insertBefore(bgRect, styleEl.nextSibling);

  const serialized = new XMLSerializer().serializeToString(clone);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportTreeAsSvg() {
  const markup = buildCleanTreeSvgMarkup();
  if (!markup) return;
  const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
  triggerBlobDownload(blob, buildTreeExportFilename("svg"));
}

async function exportTreeAsPng() {
  const markup = buildCleanTreeSvgMarkup();
  if (!markup) return;

  if (treeExportPngBtn) treeExportPngBtn.disabled = true;
  let svgUrl = "";
  try {
    const svgBlob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    svgUrl = URL.createObjectURL(svgBlob);

    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("SVG画像の読み込みに失敗しました。"));
      image.src = svgUrl;
    });

    const maxCanvasSide = 12000;
    const maxCanvasPixels = 48000000;
    let scale = 2;
    scale = Math.min(scale, maxCanvasSide / baseTreeWidth, maxCanvasSide / baseTreeHeight);
    if (baseTreeWidth * baseTreeHeight * scale * scale > maxCanvasPixels) {
      scale = Math.sqrt(maxCanvasPixels / (baseTreeWidth * baseTreeHeight));
    }
    scale = Math.max(0.5, scale);

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(baseTreeWidth * scale));
    canvas.height = Math.max(1, Math.round(baseTreeHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("PNG画像の生成コンテキストを取得できませんでした。");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, baseTreeWidth, baseTreeHeight);

    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("PNG画像データの書き出しに失敗しました。"));
        }
      }, "image/png");
    });

    triggerBlobDownload(pngBlob, buildTreeExportFilename("png"));
  } catch (err) {
    showError(err.message || "PNG画像の保存に失敗しました。");
  } finally {
    if (svgUrl) URL.revokeObjectURL(svgUrl);
    if (treeExportPngBtn) treeExportPngBtn.disabled = false;
  }
}

if (treeExportSvgBtn) {
  treeExportSvgBtn.addEventListener("click", exportTreeAsSvg);
}
if (treeExportPngBtn) {
  treeExportPngBtn.addEventListener("click", exportTreeAsPng);
}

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
    if (isParagraphSpeechPanelOpen || isParagraphSpeechPlaybackActive) paraActiveCount += 1;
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
    const hasTranslation = Boolean(
      translationBody && !translationBody.classList.contains("hidden")
    );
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
    clearCrossHighlight();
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

  if (clamped === 4 && translationBody && !translationBody.classList.contains("hidden")) {
    isTranslationCollapsedByUser = false;
    setTranslationCollapsed(false);
  }

  if (wasTreeHidden && clamped >= 3) {
    requestAnimationFrame(() => {
      if (isStudyModeActive && currentStudyStep >= 3) {
        fitTreeToContainer();
        if (currentAiAnalysis) {
          aiSourceTabPill.sync({ animate: false });
          treeAiSourceTabPill.sync({ animate: false });
        }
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
      wasTranslationVisibleBeforeStudy = Boolean(
        translationBody &&
        !translationBody.classList.contains("hidden") &&
        !translationBody.classList.contains("is-collapsed")
      );
    }
    if (speechPlayer) {
      speechPlayer.setPanelOpen(false, { silent: true });
    }
    if (corefMap && corefMap.isPanelOpen()) {
      corefMap.setPanelOpen(false, { silent: true });
    }
    if (isTreeEditMode) {
      setTreeEditMode(false, { animate: false });
    }
    isSpeechPanelOpen = false;
    setSpeechSettingsOpen(false);
    setTreeFullscreen(false);
    clearCrossHighlight();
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
    syncAiCorrectButtonAvailability();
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
    syncAiCorrectButtonAvailability();
    syncCorefToggleAvailability();
    if (corefMap) corefMap.syncHighlights();

    if (
      wasStudyActive &&
      !wasTranslationVisibleBeforeStudy &&
      translationBody &&
      !translationBody.classList.contains("hidden")
    ) {
      isTranslationCollapsedByUser = true;
      setTranslationCollapsed(true);
    }
    wasTranslationVisibleBeforeStudy = false;

    applySpeechHighlight(activeSpeechChunk);
    applySpeechWordProgress(activeSpeechWordProgress);
    applySpeechStartAnchor(activeSpeechStartTokenId);

    if (wasTreeHidden && !enResult.classList.contains("hidden")) {
      requestAnimationFrame(() => {
        if (!isStudyModeActive) {
          fitTreeToContainer();
          if (currentAiAnalysis) {
            aiSourceTabPill.sync({ animate: false });
            treeAiSourceTabPill.sync({ animate: false });
          }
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
    syncAiCorrectButtonAvailability();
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
      if (paragraphSpeechPlayer && paragraphSpeechPlayer.isPanelOpen()) {
        paragraphSpeechPlayer.setPanelOpen(false, { silent: true });
        isParagraphSpeechPanelOpen = false;
        isParagraphSpeechPlaybackActive = false;
        setParagraphSpeechSettingsOpen(false);
        clearParagraphSpeechHighlight();
      }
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
      if (
        activeHighlightIds.length > 0 &&
        speechPlayer &&
        speechPlayer.getStartTokenId() === null
      ) {
        speechPlayer.setStartTokenId(activeHighlightIds[0], { source: "highlight" });
      }
    } else {
      setSpeechSettingsOpen(false);
    }
    syncAiCorrectButtonAvailability();
    syncToolDockActiveBadges();
  }
});

function buildParagraphSentenceWords(sentenceText, sentenceIndex) {
  const text = String(sentenceText || "");
  if (!text) return [];
  const words = [];
  const wordRegex = /[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g;
  const baseId = sentenceIndex * 10000;
  let match;
  while ((match = wordRegex.exec(text)) !== null) {
    words.push({
      id: baseId + words.length,
      text: match[0],
      charStart: match.index,
      charEnd: match.index + match[0].length
    });
  }
  return words;
}

function buildParagraphFullWords(sentences, wordsBySentence) {
  const allWords = [];
  let offset = 0;
  sentences.forEach((sentence, idx) => {
    if (idx > 0) offset += 1;
    const words = wordsBySentence[idx] || [];
    words.forEach((w) => {
      allWords.push({
        id: w.id,
        text: w.text,
        charStart: w.charStart + offset,
        charEnd: w.charEnd + offset
      });
    });
    offset += String(sentence || "").length;
  });
  return allWords;
}

function wrapParagraphSentenceWithSpeechWords(sentSpanEl, sentenceText, words) {
  if (!sentSpanEl || !sentenceText || !Array.isArray(words) || words.length === 0) return;

  const textNodes = [];
  const walker = document.createTreeWalker(
    sentSpanEl,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode: (node) => {
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        const parentEl = node.parentElement;
        if (parentEl && parentEl.closest(".paragraph-preview-num")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );

  let cursor = 0;
  let currNode = walker.nextNode();
  while (currNode) {
    const len = currNode.nodeValue.length;
    textNodes.push({
      node: currNode,
      start: cursor,
      end: cursor + len
    });
    cursor += len;
    currNode = walker.nextNode();
  }

  if (textNodes.length === 0 || cursor !== sentenceText.length) {
    return;
  }

  textNodes.forEach(({ node, start: nodeStart, end: nodeEnd }) => {
    const overlapping = words.filter(
      (w) => w.charEnd > nodeStart && w.charStart < nodeEnd
    );
    if (overlapping.length === 0) return;

    const frag = document.createDocumentFragment();
    let localPos = nodeStart;
    const textVal = node.nodeValue;

    overlapping.forEach((w) => {
      const sliceStart = Math.max(nodeStart, w.charStart);
      const sliceEnd = Math.min(nodeEnd, w.charEnd);
      if (sliceStart > localPos) {
        frag.appendChild(
          document.createTextNode(
            textVal.slice(localPos - nodeStart, sliceStart - nodeStart)
          )
        );
      }

      const wordSpan = document.createElement("span");
      wordSpan.className = "speech-word";
      wordSpan.dataset.paraWordId = String(w.id);
      wordSpan.textContent = textVal.slice(
        sliceStart - nodeStart,
        sliceEnd - nodeStart
      );
      frag.appendChild(wordSpan);
      localPos = sliceEnd;
    });

    if (localPos < nodeEnd) {
      frag.appendChild(
        document.createTextNode(textVal.slice(localPos - nodeStart))
      );
    }

    if (node.parentNode) {
      node.parentNode.replaceChild(frag, node);
    }
  });
}

function clearParagraphSpeechHighlight() {
  activeParagraphSpeechSentenceIndex = -1;
  document
    .querySelectorAll(
      "#paragraph-preview-content .paragraph-preview-sentence.is-paragraph-speech-active, #paragraph-sentence-tabs .paragraph-tab-btn.is-paragraph-speech-active"
    )
    .forEach((el) => {
      el.classList.remove("is-paragraph-speech-active");
    });
}

function clearParagraphSpeechWordProgress() {
  document
    .querySelectorAll(
      "#paragraph-preview-content .speech-word.is-speech-word-active, #paragraph-preview-content .speech-word.is-speech-word-spoken"
    )
    .forEach((el) => {
      el.classList.remove("is-speech-word-active", "is-speech-word-spoken");
    });
}

function applyParagraphSpeechHighlight(sentenceIndex) {
  clearParagraphSpeechHighlight();
  if (!Number.isInteger(sentenceIndex) || sentenceIndex < 0) return;
  activeParagraphSpeechSentenceIndex = sentenceIndex;

  if (paragraphPreviewContent) {
    const sentSpan = paragraphPreviewContent.querySelector(
      `.paragraph-preview-sentence[data-index="${sentenceIndex}"]`
    );
    if (sentSpan) {
      sentSpan.classList.add("is-paragraph-speech-active");
    }
  }
  if (paragraphSentenceTabs) {
    const tabBtn = paragraphSentenceTabs.querySelector(
      `.paragraph-tab-btn[data-index="${sentenceIndex}"]`
    );
    if (tabBtn) {
      tabBtn.classList.add("is-paragraph-speech-active");
    }
  }
}

function applyParagraphSpeechWordProgress(progress) {
  clearParagraphSpeechWordProgress();
  if (!progress || !paragraphPreviewContent) return;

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

  paragraphPreviewContent
    .querySelectorAll(".speech-word[data-para-word-id]")
    .forEach((el) => {
      const wid = Number(el.dataset.paraWordId);
      if (activeSet.has(wid)) {
        el.classList.add("is-speech-word-active");
      } else if (spokenSet.has(wid)) {
        el.classList.add("is-speech-word-spoken");
      }
    });
}

function setParagraphSpeechSettingsOpen(open) {
  isParagraphSpeechSettingsOpen = Boolean(open);
  if (paragraphSpeechSettingsCollapse) {
    if (isParagraphSpeechSettingsOpen) {
      paragraphSpeechSettingsCollapse.classList.remove("hidden");
      void paragraphSpeechSettingsCollapse.offsetHeight;
    }
    paragraphSpeechSettingsCollapse.classList.toggle("is-open", isParagraphSpeechSettingsOpen);
    paragraphSpeechSettingsCollapse.setAttribute(
      "aria-hidden",
      String(!isParagraphSpeechSettingsOpen)
    );
  }
  if (paragraphSpeechSettingsToggleBtn) {
    paragraphSpeechSettingsToggleBtn.classList.toggle("is-open", isParagraphSpeechSettingsOpen);
    paragraphSpeechSettingsToggleBtn.setAttribute(
      "aria-expanded",
      String(isParagraphSpeechSettingsOpen)
    );
  }
}

if (paragraphSpeechSettingsToggleBtn) {
  paragraphSpeechSettingsToggleBtn.addEventListener("click", () => {
    setParagraphSpeechSettingsOpen(!isParagraphSpeechSettingsOpen);
  });
}

const PARAGRAPH_SEEK_GAP_PX = 5;

function calcParagraphSeekThumbLeft(segIndex, ratio, count) {
  const clampedRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (count <= 1) {
    return `${(clampedRatio * 100).toFixed(3)}%`;
  }
  const clampedSeg = Math.max(0, Math.min(count - 1, Math.floor(Number(segIndex) || 0)));
  if (clampedSeg === 0 && clampedRatio <= 0) {
    return "0%";
  }
  if (clampedRatio <= 0) {
    const pct = (clampedSeg / count) * 100;
    const offsetPx = ((2 * clampedSeg - count) / (2 * count)) * PARAGRAPH_SEEK_GAP_PX;
    return `calc(${pct.toFixed(4)}% + ${offsetPx.toFixed(2)}px)`;
  }
  const pos = clampedSeg + clampedRatio;
  const pct = (pos / count) * 100;
  const offsetPx = (clampedSeg - (pos * (count - 1)) / count) * PARAGRAPH_SEEK_GAP_PX;
  return `calc(${pct.toFixed(4)}% + ${offsetPx.toFixed(2)}px)`;
}

function renderParagraphSpeechSeekBar(sentenceCount) {
  if (!paragraphSpeechSeekBar || !paragraphSpeechSeekSegments || !paragraphSpeechSeekNotches) {
    return;
  }
  const count = Math.max(0, Math.floor(Number(sentenceCount) || 0));
  paragraphSpeechSeekSegments.innerHTML = "";
  paragraphSpeechSeekNotches.innerHTML = "";

  if (count < 2) {
    paragraphSpeechSeekBar.classList.add("is-disabled");
    paragraphSpeechSeekBar.classList.remove("is-dragging", "is-snapped", "has-custom-seek");
    if (paragraphSpeechSeekThumb) {
      paragraphSpeechSeekThumb.style.left = "0%";
    }
    if (paragraphSpeechSeekTooltip) {
      paragraphSpeechSeekTooltip.textContent = "1文目";
    }
    paragraphSpeechSeekBar.setAttribute("aria-valuenow", "0");
    paragraphSpeechSeekBar.setAttribute("aria-valuetext", "1文目");
    return;
  }

  paragraphSpeechSeekBar.classList.remove("is-disabled");

  for (let i = 0; i < count; i++) {
    const segEl = document.createElement("div");
    segEl.className = "paragraph-speech-seek-seg";
    segEl.dataset.index = String(i);

    const fillEl = document.createElement("div");
    fillEl.className = "paragraph-speech-seek-seg-fill";
    segEl.appendChild(fillEl);
    paragraphSpeechSeekSegments.appendChild(segEl);
  }

  for (let i = 1; i < count; i++) {
    const notchEl = document.createElement("span");
    notchEl.className = "paragraph-speech-seek-notch";
    notchEl.dataset.index = String(i);
    const pct = (i / count) * 100;
    const offsetPx = ((2 * i - count) / (2 * count)) * PARAGRAPH_SEEK_GAP_PX;
    notchEl.style.left = `calc(${pct.toFixed(4)}% + ${offsetPx.toFixed(2)}px)`;
    paragraphSpeechSeekNotches.appendChild(notchEl);
  }

  updateParagraphSpeechSeekUi(0, 0, { snapped: false, customSeek: false });
}

function updateParagraphSpeechSeekUi(segIndex, ratio = 0, options = {}) {
  const count = paragraphSentences.length;
  if (!paragraphSpeechSeekBar || count < 2) return;

  const clampedSeg = Math.max(0, Math.min(count - 1, Math.floor(Number(segIndex) || 0)));
  const clampedRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
  const snapped = Boolean(options.snapped);

  paragraphSpeechSeekCurrentSeg = clampedSeg;
  paragraphSpeechSeekCurrentRatio = clampedRatio;
  paragraphSpeechSeekSnapped = snapped;

  if (paragraphSpeechSeekSegments) {
    const segEls = paragraphSpeechSeekSegments.children;
    for (let i = 0; i < segEls.length; i++) {
      const segEl = segEls[i];
      const fillEl = segEl.firstElementChild;
      let fillPct = 0;
      if (i < clampedSeg) {
        fillPct = 100;
      } else if (i === clampedSeg) {
        fillPct = clampedRatio * 100;
      }
      if (fillEl) {
        fillEl.style.width = `${fillPct.toFixed(2)}%`;
      }
      segEl.classList.toggle("is-active-seg", i === clampedSeg);
    }
  }

  if (paragraphSpeechSeekNotches) {
    const notchEls = paragraphSpeechSeekNotches.children;
    for (let i = 0; i < notchEls.length; i++) {
      const notchIdx = Number(notchEls[i].dataset.index);
      notchEls[i].classList.toggle("is-passed", clampedSeg >= notchIdx);
      notchEls[i].classList.toggle(
        "is-snapped",
        snapped && clampedRatio === 0 && clampedSeg === notchIdx
      );
    }
  }

  if (paragraphSpeechSeekThumb) {
    paragraphSpeechSeekThumb.style.left = calcParagraphSeekThumbLeft(
      clampedSeg,
      clampedRatio,
      count
    );
  }

  if (paragraphSpeechSeekTooltip) {
    paragraphSpeechSeekTooltip.textContent = `${clampedSeg + 1}文目`;
  }

  paragraphSpeechSeekBar.classList.toggle("is-snapped", snapped);
  if (typeof options.customSeek === "boolean") {
    paragraphSpeechSeekBar.classList.toggle("has-custom-seek", options.customSeek);
  }

  const totalPct = Math.round(((clampedSeg + clampedRatio) / count) * 100);
  paragraphSpeechSeekBar.setAttribute("aria-valuenow", String(totalPct));
  paragraphSpeechSeekBar.setAttribute(
    "aria-valuetext",
    clampedRatio <= 0 ? `${clampedSeg + 1}文目の開始位置` : `${clampedSeg + 1}文目`
  );
}

function resetParagraphSpeechSeekBar() {
  paragraphSpeechSeekDragging = false;
  paragraphSpeechSeekSnapped = false;
  paragraphSpeechSeekCurrentSeg = 0;
  paragraphSpeechSeekCurrentRatio = 0;
  renderParagraphSpeechSeekBar(0);
}

function resolveParagraphSeekFromClientX(clientX) {
  const count = paragraphSentences.length;
  if (!paragraphSpeechSeekBar || count < 2) {
    return { segmentIndex: 0, ratio: 0, snapped: false };
  }
  const rect = paragraphSpeechSeekBar.getBoundingClientRect();
  if (rect.width <= 0) {
    return { segmentIndex: 0, ratio: 0, snapped: false };
  }

  const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const segW = Math.max(1, (rect.width - (count - 1) * PARAGRAPH_SEEK_GAP_PX) / count);
  const snapThreshold = Math.min(14, Math.max(7, segW * 0.28));

  let nearestSnapIdx = -1;
  let nearestSnapDist = Infinity;
  for (let i = 0; i < count; i++) {
    const snapX = i === 0 ? 0 : i * segW + (i - 0.5) * PARAGRAPH_SEEK_GAP_PX;
    const dist = Math.abs(relX - snapX);
    if (dist <= snapThreshold && dist < nearestSnapDist) {
      nearestSnapDist = dist;
      nearestSnapIdx = i;
    }
  }
  if (nearestSnapIdx !== -1) {
    return { segmentIndex: nearestSnapIdx, ratio: 0, snapped: true };
  }

  for (let i = 0; i < count; i++) {
    const segStart = i * (segW + PARAGRAPH_SEEK_GAP_PX);
    const segEnd = segStart + segW;
    if (relX <= segEnd) {
      const ratio = Math.max(0, Math.min(0.96, (relX - segStart) / segW));
      return { segmentIndex: i, ratio, snapped: false };
    }
    if (i + 1 < count && relX < segEnd + PARAGRAPH_SEEK_GAP_PX) {
      return { segmentIndex: i + 1, ratio: 0, snapped: true };
    }
  }

  return { segmentIndex: count - 1, ratio: 0.96, snapped: false };
}

function commitParagraphSpeechSeek(segIndex, ratio, snapped) {
  const count = paragraphSentences.length;
  if (!paragraphSpeechPlayer || count < 2) return;
  const clampedSeg = Math.max(0, Math.min(count - 1, Math.floor(Number(segIndex) || 0)));
  const clampedRatio = Math.max(0, Math.min(0.96, Number(ratio) || 0));
  const isIdle = !paragraphSpeechPlayer.isPlaying() && !paragraphSpeechPlayer.isPaused();

  paragraphSpeechPlayer.seekToSegment(clampedSeg, clampedRatio);

  if (isIdle) {
    const hasCustom = clampedSeg > 0 || clampedRatio > 0;
    updateParagraphSpeechSeekUi(clampedSeg, clampedRatio, {
      snapped: Boolean(snapped),
      customSeek: hasCustom
    });
    selectParagraphSentence(clampedSeg, { animate: true });
  }
}

function initParagraphSpeechSeekControls() {
  if (!paragraphSpeechSeekBar) return;

  let activePointerId = null;

  paragraphSpeechSeekBar.addEventListener("pointerdown", (e) => {
    if (paragraphSentences.length < 2 || paragraphSpeechSeekBar.classList.contains("is-disabled")) {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();

    activePointerId = e.pointerId;
    paragraphSpeechSeekDragging = true;
    paragraphSpeechSeekBar.classList.add("is-dragging");
    try {
      paragraphSpeechSeekBar.setPointerCapture(e.pointerId);
    } catch (_) { }

    const resolved = resolveParagraphSeekFromClientX(e.clientX);
    updateParagraphSpeechSeekUi(resolved.segmentIndex, resolved.ratio, {
      snapped: resolved.snapped
    });
  });

  paragraphSpeechSeekBar.addEventListener("pointermove", (e) => {
    if (!paragraphSpeechSeekDragging || e.pointerId !== activePointerId) return;
    e.preventDefault();

    const resolved = resolveParagraphSeekFromClientX(e.clientX);
    updateParagraphSpeechSeekUi(resolved.segmentIndex, resolved.ratio, {
      snapped: resolved.snapped
    });
  });

  function finishSeekDrag(e) {
    if (!paragraphSpeechSeekDragging || e.pointerId !== activePointerId) return;
    activePointerId = null;
    paragraphSpeechSeekDragging = false;
    paragraphSpeechSeekBar.classList.remove("is-dragging");
    try {
      if (paragraphSpeechSeekBar.hasPointerCapture(e.pointerId)) {
        paragraphSpeechSeekBar.releasePointerCapture(e.pointerId);
      }
    } catch (_) { }

    commitParagraphSpeechSeek(
      paragraphSpeechSeekCurrentSeg,
      paragraphSpeechSeekCurrentRatio,
      paragraphSpeechSeekSnapped
    );
  }

  paragraphSpeechSeekBar.addEventListener("pointerup", finishSeekDrag);
  paragraphSpeechSeekBar.addEventListener("pointercancel", finishSeekDrag);

  paragraphSpeechSeekBar.addEventListener("keydown", (e) => {
    const count = paragraphSentences.length;
    if (count < 2 || paragraphSpeechSeekBar.classList.contains("is-disabled")) return;

    let nextSeg = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      nextSeg = Math.min(count - 1, paragraphSpeechSeekCurrentSeg + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      nextSeg =
        paragraphSpeechSeekCurrentRatio > 0.05
          ? paragraphSpeechSeekCurrentSeg
          : Math.max(0, paragraphSpeechSeekCurrentSeg - 1);
    } else if (e.key === "Home") {
      nextSeg = 0;
    } else if (e.key === "End") {
      nextSeg = count - 1;
    }

    if (nextSeg === null) return;
    e.preventDefault();
    updateParagraphSpeechSeekUi(nextSeg, 0, { snapped: true });
    commitParagraphSpeechSeek(nextSeg, 0, true);
  });
}

initParagraphSpeechSeekControls();

paragraphSpeechPlayer = initSpeechPlayer({
  toggleBtn: paragraphSpeechToggleBtn,
  panelEl: paragraphSpeechBar,
  playBtn: paragraphSpeechPlayBtn,
  stopBtn: paragraphSpeechStopBtn,
  rateSelect: paragraphSpeechRateSelect,
  voiceSelect: paragraphSpeechVoiceSelect,
  loopCheckbox: paragraphSpeechLoopCb,
  apiBaseUrl: API_BASE_URL,
  segmentUnit: "sentence",
  fixedPauseMs: 350,
  getAuthToken: () => sessionStorage.getItem("svocm_api_token") || "",
  onAuthRequired: () => {
    sessionStorage.removeItem("svocm_api_token");
    if (authModal) authModal.classList.remove("hidden");
  },
  onActiveChunkChange: (chunkInfo) => {
    if (chunkInfo && Number.isInteger(chunkInfo.index)) {
      applyParagraphSpeechHighlight(chunkInfo.index);
      if (
        paragraphSentences.length >= 2 &&
        chunkInfo.index >= 0 &&
        chunkInfo.index < paragraphSentences.length
      ) {
        selectParagraphSentence(chunkInfo.index, { animate: true });
      }
    } else {
      clearParagraphSpeechHighlight();
    }
  },
  onWordProgress: (progress) => {
    activeParagraphSpeechWordProgress = progress || null;
    applyParagraphSpeechWordProgress(activeParagraphSpeechWordProgress);
  },
  onProgress: (info) => {
    if (paragraphSpeechSeekDragging || !info) return;
    const isCustomIdle =
      info.state === "idle" &&
      (info.segmentIndex > 0 || (Number(info.segmentProgress) || 0) > 0);
    updateParagraphSpeechSeekUi(info.segmentIndex, info.segmentProgress, {
      snapped: isCustomIdle && (Number(info.segmentProgress) || 0) === 0,
      customSeek: isCustomIdle
    });
  },
  onPlayStateChange: (playing, state) => {
    isParagraphSpeechPlaybackActive = Boolean(
      playing || state === "paused" || state === "loading"
    );
    syncToolDockActiveBadges();
    if (playing && speechPlayer && speechPlayer.isPlaying()) {
      speechPlayer.stop();
    }
    if (!playing && state !== "paused") {
      activeParagraphSpeechWordProgress = null;
      clearParagraphSpeechHighlight();
      clearParagraphSpeechWordProgress();
      if (!paragraphSpeechSeekDragging) {
        updateParagraphSpeechSeekUi(0, 0, { snapped: false, customSeek: false });
      }
    }
  },
  onPanelOpenChange: (open) => {
    isParagraphSpeechPanelOpen = Boolean(open);
    if (open) {
      if (!isParagraphPreviewOpen && paragraphSentences.length >= 2) {
        setParagraphPreviewOpen(true);
      }
      if (speechPlayer && speechPlayer.isPanelOpen()) {
        speechPlayer.setPanelOpen(false, { silent: true });
        isSpeechPanelOpen = false;
        isSpeechPlaybackActive = false;
        setSpeechSettingsOpen(false);
        syncAiCorrectButtonAvailability();
      }
      if (paragraphSpeechSettingsCollapse) {
        paragraphSpeechSettingsCollapse.classList.remove("hidden");
      }
      setParagraphSpeechSettingsOpen(false);
    } else {
      setParagraphSpeechSettingsOpen(false);
      activeParagraphSpeechWordProgress = null;
      clearParagraphSpeechHighlight();
      clearParagraphSpeechWordProgress();
      updateParagraphSpeechSeekUi(0, 0, { snapped: false, customSeek: false });
    }
    syncToolDockActiveBadges();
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
    paragraphCorefToggleBtn.disabled = paragraphSentences.length < 2;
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
        if (!isParagraphPreviewOpen && paragraphSentences.length >= 2) {
          setParagraphPreviewOpen(true);
        }
      } else {
        if (speechPlayer && speechPlayer.isPanelOpen()) {
          speechPlayer.setPanelOpen(false, { silent: true });
          isSpeechPanelOpen = false;
          setSpeechSettingsOpen(false);
          syncAiCorrectButtonAvailability();
        }
        clearCrossHighlight();
      }
    }
    syncToolDockActiveBadges();
  },
  onJumpToSentence: (targetIndex) => {
    if (
      paragraphSentences.length >= 2 &&
      Number.isInteger(targetIndex) &&
      targetIndex >= 0 &&
      targetIndex < paragraphSentences.length &&
      targetIndex !== currentParagraphIndex
    ) {
      selectParagraphSentence(targetIndex, { animate: true });
    }
  },
  canHighlightChunks: () => !isStudyModeActive || currentStudyStep >= 3
});

if (corefMap && apiModelsConfig.coref) {
  corefMap.setConfiguredModel(apiModelsConfig.coref);
}

syncCorefToggleAvailability();

// 3.3.7. 複数文（パラグラフ）の1文ずつ切替ナビゲーション
function abortActiveParagraphAnalyze() {
  if (paragraphAnalyzeAbortController) {
    paragraphAnalyzeAbortController.abort();
    paragraphAnalyzeAbortController = null;
  }
}

function getCachedParagraphSentenceTokens(index) {
  const entry = paragraphAnalysisCache.get(index);
  if (!entry) return null;
  const chunkSource = entry.chunkAnalysisSource || entry.analysisSource;
  const data =
    chunkSource === "ai" && entry.aiAnalysis
      ? entry.aiAnalysis
      : entry.baseAnalysis;
  if (!data || typeof data !== "object") return null;

  if (Array.isArray(data.interpretations) && data.interpretations.length >= 2) {
    const matched = data.interpretations.find(
      (item) => item && item.key === entry.interpretationKey
    );
    const chosen = matched || data.interpretations[0];
    if (chosen && Array.isArray(chosen.tokens)) {
      return chosen.tokens;
    }
  }
  return Array.isArray(data.tokens) ? data.tokens : null;
}

function renderParagraphPreviewSentenceInner(span, sIdx) {
  if (!span) return;
  span.innerHTML = "";

  const num = document.createElement("span");
  num.className = "paragraph-preview-num";
  num.textContent = `${sIdx + 1}`;
  span.appendChild(num);

  const sentenceText = paragraphSentences[sIdx] || "";
  const tokens = getCachedParagraphSentenceTokens(sIdx);
  appendHighlightedSentenceNodes(span, sentenceText, {
    enabled: isParagraphMarkersEnabled,
    tokens
  });

  const words = paragraphSpeechSentenceWords[sIdx] || [];
  if (words.length > 0) {
    wrapParagraphSentenceWithSpeechWords(span, sentenceText, words);
  }
}

function getDetectedParagraphMarkerCategories() {
  const found = new Set();
  paragraphSentences.forEach((sentence, idx) => {
    const tokens = getCachedParagraphSentenceTokens(idx);
    const markers = findDiscourseMarkers(sentence, tokens);
    markers.forEach((m) => {
      if (m && m.category) {
        found.add(m.category);
      }
    });
  });
  return DISCOURSE_CATEGORY_ORDER.filter((key) => found.has(key));
}

function updateParagraphPreviewSentence(sIdx) {
  if (!paragraphPreviewContent) return;
  const span = paragraphPreviewContent.querySelector(
    `.paragraph-preview-sentence[data-index="${sIdx}"]`
  );
  if (span) {
    renderParagraphPreviewSentenceInner(span, sIdx);
  }
  syncParagraphMarkerToggleUi();
  if (corefMap) corefMap.syncHighlights();
  if (activeParagraphSpeechWordProgress) {
    applyParagraphSpeechWordProgress(activeParagraphSpeechWordProgress);
  }
}

function refreshAllParagraphPreviewMarkers() {
  if (!paragraphPreviewContent) return;
  paragraphPreviewContent
    .querySelectorAll(".paragraph-preview-sentence[data-index]")
    .forEach((span) => {
      const idx = Number(span.dataset.index);
      if (Number.isInteger(idx)) {
        renderParagraphPreviewSentenceInner(span, idx);
      }
    });
  if (corefMap) corefMap.syncHighlights();
  if (activeParagraphSpeechWordProgress) {
    applyParagraphSpeechWordProgress(activeParagraphSpeechWordProgress);
  }
}

function syncParagraphMarkerToggleUi(options = {}) {
  const detectedCategories = getDetectedParagraphMarkerCategories();
  const hasMarkers = detectedCategories.length > 0;
  const animate = Boolean(options && options.animate);

  if (paragraphMarkerToggleBtn) {
    paragraphMarkerToggleBtn.classList.toggle("hidden", !hasMarkers);
    paragraphMarkerToggleBtn.disabled = !hasMarkers;
    paragraphMarkerToggleBtn.classList.toggle(
      "is-active",
      hasMarkers && isParagraphMarkersEnabled
    );
    paragraphMarkerToggleBtn.setAttribute(
      "aria-pressed",
      String(hasMarkers && isParagraphMarkersEnabled)
    );
    paragraphMarkerToggleBtn.textContent = isParagraphMarkersEnabled
      ? "論理マーカー: ON"
      : "論理マーカー: OFF";
  }

  if (paragraphMarkerLegend) {
    const shouldShowLegend = hasMarkers && isParagraphMarkersEnabled;
    if (shouldShowLegend) {
      paragraphMarkerLegend.innerHTML = "";
      detectedCategories.forEach((catKey) => {
        const cat = DISCOURSE_CATEGORIES[catKey];
        if (!cat) return;
        const item = document.createElement("span");
        item.className = "discourse-legend-item";
        const badge = document.createElement("span");
        badge.className = `discourse-marker ${cat.className}`;
        badge.textContent = cat.label;
        item.appendChild(badge);
        paragraphMarkerLegend.appendChild(item);
      });
      if (paragraphMarkerLegendCollapse) {
        setSmoothCollapseOpen(paragraphMarkerLegendCollapse, true, { animate });
      } else {
        paragraphMarkerLegend.classList.remove("hidden");
      }
    } else if (paragraphMarkerLegendCollapse) {
      setSmoothCollapseOpen(paragraphMarkerLegendCollapse, false, { animate });
      if (!hasMarkers) {
        paragraphMarkerLegend.innerHTML = "";
      }
    } else {
      paragraphMarkerLegend.innerHTML = "";
      paragraphMarkerLegend.classList.add("hidden");
    }
  }
}

function setParagraphMarkersEnabled(enabled, options = {}) {
  isParagraphMarkersEnabled = Boolean(enabled);
  if (options.persist !== false) {
    try {
      localStorage.setItem(
        DISCOURSE_MARKER_STORAGE_KEY,
        isParagraphMarkersEnabled ? "1" : "0"
      );
    } catch (_) {}
  }
  syncParagraphMarkerToggleUi({ animate: true });
  refreshAllParagraphPreviewMarkers();
}

function saveCurrentParagraphSentenceState() {
  if (paragraphSentences.length < 2) return;
  if (loadedParagraphIndex < 0 || loadedParagraphIndex >= paragraphSentences.length) return;
  if (!currentBaseAnalysis) return;

  paragraphAnalysisCache.set(loadedParagraphIndex, {
    originalBaseAnalysis: currentOriginalBaseAnalysis,
    baseAnalysis: currentBaseAnalysis,
    aiAnalysis: currentAiAnalysis,
    baseType: currentTreeBaseType,
    baseOverrides: cloneOverrideList(currentTreeBaseOverrides),
    manualOverrides: cloneOverrideList(currentTreeOverrides),
    chunkOps: cloneChunkOpsList(currentChunkOps),
    actionOrder: cloneActionOrderList(currentEditActionOrder),
    chunkAnalysisSource: currentChunkAnalysisSource,
    treeAnalysisSource: currentTreeAnalysisSource,
    interpretationKey: currentInterpretationKey
  });
  updateParagraphPreviewSentence(loadedParagraphIndex);
  if (exampleBook) exampleBook.syncCurrentEntry();
}

function setParagraphPreviewOpen(open, options = {}) {
  isParagraphPreviewOpen = Boolean(open);
  if (paragraphPreviewBox) {
    setSmoothCollapseOpen(paragraphPreviewBox, isParagraphPreviewOpen, {
      animate: options.animate !== false
    });
  }
  if (paragraphPreviewToggleBtn) {
    paragraphPreviewToggleBtn.classList.toggle("is-active", isParagraphPreviewOpen);
    paragraphPreviewToggleBtn.setAttribute("aria-expanded", String(isParagraphPreviewOpen));
  }
}

function resetParagraphNavState() {
  paragraphSessionId += 1;
  abortActiveParagraphAnalyze();
  if (paragraphSpeechPlayer) {
    paragraphSpeechPlayer.setContent("", [], []);
    paragraphSpeechPlayer.setPanelOpen(false, { silent: true });
  }
  isParagraphSpeechPanelOpen = false;
  isParagraphSpeechPlaybackActive = false;
  setParagraphSpeechSettingsOpen(false);
  activeParagraphSpeechWordProgress = null;
  paragraphSpeechSentenceWords = [];
  clearParagraphSpeechHighlight();
  clearParagraphSpeechWordProgress();
  resetParagraphSpeechSeekBar();
  paragraphSentences = [];
  paragraphBlocks = [];
  currentParagraphFullText = "";
  currentParagraphIndex = 0;
  loadedParagraphIndex = -1;
  paragraphAnalysisCache.clear();
  paragraphSavedEditsMap.clear();
  paragraphTabPill.reset();
  setParagraphPreviewOpen(false, { animate: false });
  if (paragraphSentenceTabs) {
    paragraphSentenceTabs.querySelectorAll(".paragraph-tab-btn").forEach((btn) => btn.remove());
  }
  if (paragraphPreviewContent) paragraphPreviewContent.innerHTML = "";
  syncParagraphMarkerToggleUi();
  setParagraphToolDockOpen(false);
  syncToolDockActiveBadges();
  if (paragraphNavBar) paragraphNavBar.classList.add("hidden");
}

function updateParagraphNavUi(options = {}) {
  const total = paragraphSentences.length;
  if (total < 2) return;

  const animate = Boolean(options && options.animate);
  const loading = Boolean(options && options.loading);

  if (paragraphPositionBadge) {
    paragraphPositionBadge.textContent = `${currentParagraphIndex + 1} / ${total} 文目`;
  }
  if (paragraphPrevBtn) {
    paragraphPrevBtn.disabled = currentParagraphIndex <= 0;
  }
  if (paragraphNextBtn) {
    paragraphNextBtn.disabled = currentParagraphIndex >= total - 1;
  }

  let activeTabBtn = null;
  if (paragraphSentenceTabs) {
    paragraphSentenceTabs.querySelectorAll(".paragraph-tab-btn").forEach((btn) => {
      const idx = Number(btn.dataset.index);
      const isActive = idx === currentParagraphIndex;
      const isLoading = loading && isActive;
      btn.classList.toggle("active", isActive);
      btn.classList.toggle("is-loading", isLoading);
      btn.setAttribute("aria-selected", String(isActive));
      btn.setAttribute("aria-busy", String(isLoading));
      if (isActive) activeTabBtn = btn;
    });
  }

  if (paragraphPreviewContent) {
    paragraphPreviewContent.querySelectorAll(".paragraph-preview-sentence").forEach((span) => {
      const idx = Number(span.dataset.index);
      const isActive = idx === currentParagraphIndex;
      span.classList.toggle("is-active", isActive);
      span.setAttribute("aria-current", isActive ? "true" : "false");
    });
  }

  if (activeTabBtn) {
    if (!options || options.syncPill !== false) {
      paragraphTabPill.moveTo(activeTabBtn, { animate });
    }
    if (options && options.scrollTab !== false) {
      const tabsScrollEl = paragraphSentenceTabs
        ? paragraphSentenceTabs.closest(".paragraph-tabs-scroll")
        : null;
      if (tabsScrollEl) {
        const containerRect = tabsScrollEl.getBoundingClientRect();
        const btnRect = activeTabBtn.getBoundingClientRect();
        const pad = 12;
        if (btnRect.left < containerRect.left + pad) {
          tabsScrollEl.scrollTo({
            left: Math.max(
              0,
              tabsScrollEl.scrollLeft - (containerRect.left + pad - btnRect.left)
            ),
            behavior: "smooth"
          });
        } else if (btnRect.right > containerRect.right - pad) {
          tabsScrollEl.scrollTo({
            left:
              tabsScrollEl.scrollLeft + (btnRect.right - (containerRect.right - pad)),
            behavior: "smooth"
          });
        }
      }
    }
  }
}

function renderParagraphNavTabsAndPreview() {
  if (!paragraphSentenceTabs) return;
  paragraphTabPill.reset();
  paragraphSentenceTabs.querySelectorAll(".paragraph-tab-btn").forEach((btn) => btn.remove());

  paragraphSentences.forEach((sentence, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `paragraph-tab-btn${idx === currentParagraphIndex ? " active" : ""}`;
    btn.dataset.index = String(idx);
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(idx === currentParagraphIndex));
    btn.setAttribute("aria-busy", "false");
    btn.title = sentence;

    const labelSpan = document.createElement("span");
    labelSpan.className = "paragraph-tab-label";
    labelSpan.textContent = `${idx + 1}文目`;
    const spinnerSpan = document.createElement("span");
    spinnerSpan.className = "paragraph-tab-spinner";
    spinnerSpan.setAttribute("aria-hidden", "true");
    btn.appendChild(labelSpan);
    btn.appendChild(spinnerSpan);

    btn.addEventListener("click", () => {
      selectParagraphSentence(idx, { animate: true });
    });
    paragraphSentenceTabs.appendChild(btn);
  });

  if (paragraphPreviewContent) {
    paragraphPreviewContent.innerHTML = "";
    const blocks =
      paragraphBlocks.length > 0
        ? paragraphBlocks
        : [{ sentenceIndices: paragraphSentences.map((_, idx) => idx) }];

    blocks.forEach((block) => {
      const p = document.createElement("p");
      p.className = "paragraph-preview-para";

      block.sentenceIndices.forEach((sIdx, posInPara) => {
        if (posInPara > 0) {
          p.appendChild(document.createTextNode(" "));
        }
        const span = document.createElement("span");
        span.className = `paragraph-preview-sentence${sIdx === currentParagraphIndex ? " is-active" : ""}`;
        span.dataset.index = String(sIdx);
        span.setAttribute("role", "button");
        span.setAttribute("tabindex", "0");
        span.setAttribute("aria-current", sIdx === currentParagraphIndex ? "true" : "false");

        renderParagraphPreviewSentenceInner(span, sIdx);

        span.addEventListener("click", (e) => {
          if (corefMap && corefMap.handlePreviewClick(e)) {
            return;
          }
          selectParagraphSentence(sIdx, { animate: true });
        });
        span.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectParagraphSentence(sIdx, { animate: true });
          }
        });
        p.appendChild(span);
      });

      paragraphPreviewContent.appendChild(p);
    });
  }

  renderParagraphSpeechSeekBar(paragraphSentences.length);
  syncParagraphMarkerToggleUi();
  updateParagraphNavUi({ animate: false, scrollTab: false });
}

function applyCachedParagraphSentence(entry, index) {
  abortActiveAiCorrection();
  abortActiveTreeEdit();
  cancelTreeEditDrag();
  treeEditSelectedSource = null;
  treeEditDetailTokenId = null;
  isTreeEditDetailOpen = false;
  clearTreeEditError();
  clearAiCorrectError();
  setAiCorrectLoadingVisible(false);
  setAiCorrectControlsDisabled(false);

  loadedParagraphIndex = index;
  currentOriginalBaseAnalysis =
    entry.originalBaseAnalysis !== undefined
      ? entry.originalBaseAnalysis
      : entry.baseAnalysis;
  currentBaseAnalysis = entry.baseAnalysis;
  currentAiAnalysis = entry.aiAnalysis || null;
  currentTreeBaseOverrides = cloneOverrideList(entry.baseOverrides);
  currentTreeBaseType =
    entry.baseType === "ai" && currentTreeBaseOverrides.length > 0 ? "ai" : "base";
  currentTreeOverrides = cloneOverrideList(entry.manualOverrides);
  currentChunkOps = cloneChunkOpsList(entry.chunkOps);
  currentEditActionOrder = buildEditActionOrder(
    currentTreeOverrides,
    currentChunkOps,
    entry.actionOrder
  );
  const savedChunkSource = entry.chunkAnalysisSource || entry.analysisSource;
  const savedTreeSource = entry.treeAnalysisSource || entry.analysisSource;
  currentChunkAnalysisSource =
    savedChunkSource === "ai" && entry.aiAnalysis ? "ai" : "base";
  currentTreeAnalysisSource =
    savedTreeSource === "ai" && entry.aiAnalysis ? "ai" : "base";
  currentInterpretationKey = entry.interpretationKey || "tough";
  isChunkAiNoteOpen = false;
  isTreeAiNoteOpen = false;

  if (
    isTreeEditMode &&
    (currentChunkAnalysisSource === "ai" || currentTreeAnalysisSource === "ai")
  ) {
    inheritAiIntoEditBase();
  }

  updateAiCorrectionUi();
  updateTreeEditUi();
  const chunkTargetData =
    currentChunkAnalysisSource === "ai" ? currentAiAnalysis : currentBaseAnalysis;
  renderEnglishAnalysisView(chunkTargetData, currentInterpretationKey);

  if (isStudyModeActive || (studyAutoStartCb && studyAutoStartCb.checked)) {
    setStudyMode(true, { step: 1 });
  }
}

async function selectParagraphSentence(targetIndex, options = {}) {
  const total = paragraphSentences.length;
  if (total < 2) return;
  if (targetIndex < 0 || targetIndex >= total) return;
  if (targetIndex === currentParagraphIndex && targetIndex === loadedParagraphIndex) {
    return;
  }

  const animate = options.animate !== false;
  saveCurrentParagraphSentenceState();
  abortActiveParagraphAnalyze();
  abortActiveAiCorrection();
  abortActiveTreeEdit();
  cancelTreeEditDrag();
  treeEditSelectedSource = null;
  treeEditDetailTokenId = null;
  isTreeEditDetailOpen = false;
  abortActiveTranslation();

  if (speechPlayer) speechPlayer.stop();
  setTreeFullscreen(false);
  clearCrossHighlight();
  errorBox.classList.add("hidden");

  currentParagraphIndex = targetIndex;

  const cached = paragraphAnalysisCache.get(targetIndex);
  if (cached) {
    updateParagraphNavUi({ animate, loading: false });
    applyCachedParagraphSentence(cached, targetIndex);
    return;
  }

  const token = sessionStorage.getItem("svocm_api_token");
  if (!token) {
    currentParagraphIndex = loadedParagraphIndex >= 0 ? loadedParagraphIndex : 0;
    updateParagraphNavUi({ animate: false, loading: false });
    authModal.classList.remove("hidden");
    return;
  }

  const activeSession = paragraphSessionId;
  const controller = new AbortController();
  paragraphAnalyzeAbortController = controller;
  updateParagraphNavUi({ animate, loading: true });

  try {
    const sentenceText = paragraphSentences[targetIndex];
    const savedEdit = paragraphSavedEditsMap.get(targetIndex) || null;
    const reqBody = { text: sentenceText };
    if (savedEdit) {
      const sBase = stripBatchIdsFromOverrides(savedEdit.baseOverrides);
      const sOv = stripBatchIdsFromOverrides(savedEdit.overrides);
      const sOps = stripBatchIdsFromChunkOps(savedEdit.chunkOps);
      if (sBase.length > 0) reqBody.base_overrides = sBase;
      if (sOv.length > 0) reqBody.overrides = sOv;
      if (sOps.length > 0) reqBody.chunk_ops = sOps;
    }

    const response = await fetch(`${API_BASE_URL}/analyze/english`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(reqBody),
      signal: controller.signal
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
    if (activeSession !== paragraphSessionId || currentParagraphIndex !== targetIndex) {
      return;
    }

    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";

    const restoredBaseOv = savedEdit ? cloneOverrideList(savedEdit.baseOverrides) : [];
    const restoredManualOv = savedEdit ? cloneOverrideList(savedEdit.overrides) : [];
    const restoredChunkOps = savedEdit ? cloneChunkOpsList(savedEdit.chunkOps) : [];
    const entry = {
      originalBaseAnalysis: savedEdit ? null : data,
      baseAnalysis: data,
      aiAnalysis: null,
      baseType:
        savedEdit && savedEdit.baseType === "ai" && restoredBaseOv.length > 0
          ? "ai"
          : "base",
      baseOverrides: restoredBaseOv,
      manualOverrides: restoredManualOv,
      chunkOps: restoredChunkOps,
      actionOrder: savedEdit
        ? buildEditActionOrder(
          restoredManualOv,
          restoredChunkOps,
          savedEdit.actionOrder
        )
        : [],
      chunkAnalysisSource: "base",
      treeAnalysisSource: "base",
      interpretationKey:
        savedEdit && savedEdit.interpretationKey ? savedEdit.interpretationKey : "tough"
    };
    paragraphAnalysisCache.set(targetIndex, entry);
    updateParagraphPreviewSentence(targetIndex);
    paragraphAnalyzeAbortController = null;
    updateParagraphNavUi({
      animate: false,
      loading: false,
      scrollTab: false,
      syncPill: false
    });
    applyCachedParagraphSentence(entry, targetIndex);
  } catch (err) {
    if (err && err.name === "AbortError") {
      return;
    }
    if (activeSession === paragraphSessionId) {
      if (loadedParagraphIndex >= 0) {
        currentParagraphIndex = loadedParagraphIndex;
      }
      updateParagraphNavUi({ animate: true, loading: false });
      showError(
        err.message || "選択した文の解析に失敗しました。通信状況を確認して再度お試しください。"
      );
    }
  } finally {
    if (paragraphAnalyzeAbortController === controller) {
      paragraphAnalyzeAbortController = null;
      if (paragraphSentenceTabs) {
        paragraphSentenceTabs
          .querySelectorAll(".paragraph-tab-btn.is-loading")
          .forEach((btn) => {
            btn.classList.remove("is-loading");
            btn.setAttribute("aria-busy", "false");
          });
      }
    }
  }
}

function initParagraphNavControls() {
  [paragraphPrevBtn, paragraphNextBtn, paragraphPreviewToggleBtn].forEach((btn) => {
    if (!btn) return;
    btn.addEventListener("animationend", () => {
      btn.classList.remove("is-press-anim");
    });
  });

  if (paragraphPrevBtn) {
    paragraphPrevBtn.addEventListener("click", () => {
      if (currentParagraphIndex > 0) {
        triggerStudyNavPressAnim(paragraphPrevBtn);
        selectParagraphSentence(currentParagraphIndex - 1, { animate: true });
      }
    });
  }

  if (paragraphNextBtn) {
    paragraphNextBtn.addEventListener("click", () => {
      if (currentParagraphIndex < paragraphSentences.length - 1) {
        triggerStudyNavPressAnim(paragraphNextBtn);
        selectParagraphSentence(currentParagraphIndex + 1, { animate: true });
      }
    });
  }

  if (paragraphPreviewToggleBtn) {
    paragraphPreviewToggleBtn.addEventListener("click", () => {
      triggerStudyNavPressAnim(paragraphPreviewToggleBtn);
      setParagraphPreviewOpen(!isParagraphPreviewOpen);
    });
  }

  try {
    const saved = localStorage.getItem(DISCOURSE_MARKER_STORAGE_KEY);
    if (saved === "0") {
      isParagraphMarkersEnabled = false;
    } else if (saved === "1") {
      isParagraphMarkersEnabled = true;
    }
  } catch (_) { }
  syncParagraphMarkerToggleUi();

  if (paragraphMarkerToggleBtn) {
    paragraphMarkerToggleBtn.addEventListener("click", () => {
      setParagraphMarkersEnabled(!isParagraphMarkersEnabled);
    });
  }
}

initParagraphNavControls();

// 3.4. 要素間の連動ハイライト（チャンク ↔ 統語ツリー ↔ 文法チェッカー ↔ 単語表）
let activeHighlightIds = [];
let activeHighlightKey = "";

function parseHlIds(raw) {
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

function isSameIdList(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isIdSubset(sub, supSet) {
  if (sub.length === 0) return false;
  for (let i = 0; i < sub.length; i++) {
    if (!supSet.has(sub[i])) return false;
  }
  return true;
}

function hasIdIntersection(list, targetSet) {
  for (let i = 0; i < list.length; i++) {
    if (targetSet.has(list[i])) return true;
  }
  return false;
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
  if (!options.keepSpeechStart && speechPlayer && !speechPlayer.isPlaying()) {
    speechPlayer.clearStartTokenId({ onlySource: "highlight", keepPaused: true });
  }
}

function applyTranslationCrossHighlight(normalizedIds, targetSet, sourceEl = null) {
  if (!translationChunksEl) return;
  translationChunksEl.querySelectorAll(".translation-hl-item[data-hl-ids]").forEach((el) => {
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

function scrollTreeToHighlight(targetIdSet) {
  const treeContainer = document.getElementById("en-tree");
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
  const chunksContainer = document.getElementById("en-chunks");
  if (chunksContainer) {
    chunksContainer.querySelectorAll(".chunk-hl-item[data-hl-ids]").forEach((el) => {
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
  const treeContainer = document.getElementById("en-tree");
  if (treeContainer) {
    treeContainer.querySelectorAll(".tree-hl-token[data-token-id]").forEach((el) => {
      if (targetSet.has(Number(el.dataset.tokenId))) {
        el.classList.add("is-hl-active");
      }
    });
    treeContainer.querySelectorAll(".tree-hl-group[data-hl-ids]").forEach((el) => {
      const elIds = parseHlIds(el.dataset.hlIds);
      if (elIds.length === 0 || !hasIdIntersection(elIds, targetSet)) return;
      if (isSameIdList(elIds, normalized) || isIdSubset(elIds, targetSet)) {
        el.classList.add("is-hl-active");
      } else {
        el.classList.add("is-hl-related");
      }
    });
    treeContainer.querySelectorAll(".tree-hl-bracket[data-hl-ids]").forEach((el) => {
      const elIds = parseHlIds(el.dataset.hlIds);
      if (elIds.length === 0) return;
      if (isSameIdList(elIds, normalized)) {
        el.classList.add("is-hl-active");
      } else if (isIdSubset(elIds, targetSet)) {
        el.classList.add("is-hl-related");
      }
    });
    treeContainer.querySelectorAll(".tree-hl-node[data-hl-ids]").forEach((el) => {
      const elIds = parseHlIds(el.dataset.hlIds);
      if (elIds.length === 0) return;
      if (isSameIdList(elIds, normalized)) {
        el.classList.add("is-hl-active");
      } else if (isIdSubset(elIds, targetSet)) {
        el.classList.add("is-hl-related");
      }
    });
    treeContainer.querySelectorAll(".tree-hl-edge[data-hl-ids]").forEach((el) => {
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
      scrollTreeToHighlight(targetSet);
    }
  }

  // 3. 文法網羅チェッカーのハイライト
  const grammarBody = document.getElementById("en-grammar-check-body");
  if (grammarBody) {
    grammarBody.querySelectorAll(".grammar-hl-item[data-hl-ids]").forEach((el) => {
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
  const tokensBody = document.getElementById("en-tokens-body");
  if (tokensBody) {
    tokensBody.querySelectorAll(".token-hl-row[data-token-id]").forEach((el) => {
      if (targetSet.has(Number(el.dataset.tokenId))) {
        el.classList.add("is-hl-active");
      }
    });
  }

  // 5. 日本語訳チャンクのハイライト
  applyTranslationCrossHighlight(normalized, targetSet, sourceEl);
}

function toggleCrossHighlight(ids, sourceKey, options = {}) {
  if (isStudyModeActive && currentStudyStep < 3) return;
  const normalized = Array.isArray(ids)
    ? Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n >= 0))).sort((a, b) => a - b)
    : [];
  if (normalized.length === 0) return;

  if (activeHighlightKey === sourceKey && isSameIdList(activeHighlightIds, normalized)) {
    clearCrossHighlight();
    return;
  }
  applyCrossHighlight(normalized, { ...options, sourceKey });
  if (speechPlayer && speechPlayer.isPanelOpen() && !speechPlayer.isPlaying()) {
    speechPlayer.setStartTokenId(normalized[0], { source: "highlight" });
  }
}

function initCrossHighlight() {
  const chunksContainer = document.getElementById("en-chunks");
  const treeContainer = document.getElementById("en-tree");
  const grammarBody = document.getElementById("en-grammar-check-body");
  const tokensBody = document.getElementById("en-tokens-body");

  if (chunksContainer) {
    chunksContainer.addEventListener("click", (e) => {
      if (e.target.closest(".chunk-toggle-btn")) return;
      if (isTreeEditMode) return;
      if (speechPlayer && speechPlayer.isPickMode()) {
        const wordEl = e.target.closest(".speech-word[data-token-id]");
        if (wordEl && chunksContainer.contains(wordEl)) {
          const tid = Number(wordEl.dataset.tokenId);
          if (Number.isInteger(tid)) {
            speechPlayer.setStartTokenId(tid, { source: "manual", exitPickMode: true });
          }
          return;
        }
        const headerHit = e.target.closest(".chunk-nested-header");
        const pickTarget = headerHit
          ? headerHit.closest(".chunk-nested[data-hl-ids]")
          : e.target.closest(".chunk-hl-item[data-hl-ids]");
        if (pickTarget && chunksContainer.contains(pickTarget)) {
          const ids = parseHlIds(pickTarget.dataset.hlIds);
          if (ids.length > 0) {
            speechPlayer.setStartTokenId(ids[0], { source: "manual", exitPickMode: true });
          }
        }
        return;
      }
      if (isStudyModeActive && currentStudyStep === 2) {
        const topChunkBox = e.target.closest("#en-chunks > .chunk-box");
        if (topChunkBox && chunksContainer.contains(topChunkBox)) {
          topChunkBox.classList.toggle("is-study-revealed");
        }
        return;
      }
      if (corefMap && corefMap.handleChunkClick(e)) {
        return;
      }
      const headerHit = e.target.closest(".chunk-nested-header");
      const target = headerHit
        ? headerHit.closest(".chunk-nested[data-hl-ids]")
        : e.target.closest(".chunk-hl-item[data-hl-ids]");
      if (!target || !chunksContainer.contains(target)) return;
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `chunk:${target.dataset.hlKind || ""}:${ids.join(",")}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    });
  }

  if (studyPlainSentence) {
    studyPlainSentence.addEventListener("click", (e) => {
      if (!speechPlayer || !speechPlayer.isPickMode()) return;
      const wordEl = e.target.closest(".speech-word[data-token-id]");
      if (!wordEl || !studyPlainSentence.contains(wordEl)) return;
      const tid = Number(wordEl.dataset.tokenId);
      if (Number.isInteger(tid)) {
        speechPlayer.setStartTokenId(tid, { source: "manual", exitPickMode: true });
      }
    });
  }

  if (treeContainer) {
    treeContainer.addEventListener("click", (e) => {
      if (isTreeEditMode) return;
      if (speechPlayer && speechPlayer.isPickMode()) {
        const tokenEl = e.target.closest(".tree-hl-token[data-token-id]");
        if (tokenEl && treeContainer.contains(tokenEl)) {
          const tid = Number(tokenEl.dataset.tokenId);
          if (Number.isInteger(tid)) {
            speechPlayer.setStartTokenId(tid, { source: "manual", exitPickMode: true });
          }
          return;
        }
        const itemEl = e.target.closest(".tree-hl-item[data-hl-ids]");
        if (itemEl && treeContainer.contains(itemEl)) {
          const ids = parseHlIds(itemEl.dataset.hlIds);
          if (ids.length > 0) {
            speechPlayer.setStartTokenId(ids[0], { source: "manual", exitPickMode: true });
          }
        }
        return;
      }
      const target = e.target.closest(".tree-hl-item[data-hl-ids]");
      if (!target || !treeContainer.contains(target)) return;
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `tree:${target.dataset.hlKind || ""}:${ids.join(",")}`;
      toggleCrossHighlight(ids, key, { scrollTree: false, sourceEl: target });
    });
  }

  if (grammarBody) {
    const handleGrammarSelect = (target) => {
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `grammar:${ids.join(",")}:${target.textContent.trim()}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    };
    grammarBody.addEventListener("click", (e) => {
      const target = e.target.closest(".grammar-hl-item[data-hl-ids]");
      if (!target || !grammarBody.contains(target)) return;
      handleGrammarSelect(target);
    });
    grammarBody.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target.closest(".grammar-hl-item[data-hl-ids]");
      if (!target || !grammarBody.contains(target)) return;
      e.preventDefault();
      handleGrammarSelect(target);
    });
  }

  if (tokensBody) {
    tokensBody.addEventListener("click", (e) => {
      const target = e.target.closest(".token-hl-row[data-hl-ids]");
      if (!target || !tokensBody.contains(target)) return;
      const ids = parseHlIds(target.dataset.hlIds);
      const key = `token:${ids.join(",")}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    });
  }

  if (translationChunksEl) {
    const handleTranslationSelect = (target) => {
      const ids = parseHlIds(target.dataset.hlIds);
      const kind = target.dataset.hlKind || "translation";
      const key = `${kind}:${ids.join(",")}:${target.dataset.hlIdx || ""}`;
      toggleCrossHighlight(ids, key, { scrollTree: true, sourceEl: target });
    };
    translationChunksEl.addEventListener("click", (e) => {
      const target = e.target.closest(".translation-hl-item[data-hl-ids]");
      if (!target || !translationChunksEl.contains(target)) return;
      handleTranslationSelect(target);
    });
    translationChunksEl.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target.closest(".translation-hl-item[data-hl-ids]");
      if (!target || !translationChunksEl.contains(target)) return;
      e.preventDefault();
      handleTranslationSelect(target);
    });
  }

  document.addEventListener("click", (e) => {
    if (
      corefMap &&
      corefMap.hasFocus() &&
      !e.target.closest(
        ".coref-map-panel, .coref-token, .coref-preview-span, .coref-toggle-trigger-btn"
      )
    ) {
      corefMap.clearFocus();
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
}

initCrossHighlight();

// 3.5. 構造ベース日本語訳（①チャンク別訳・②構造直訳・③自然な意訳）の処理
function abortActiveTranslation() {
  if (translationAbortController) {
    translationAbortController.abort();
    translationAbortController = null;
  }
}

const TRANSLATION_MAX_DEPTH = 3;
const TRANSLATION_SUBDIVIDE_MIN_WORDS = 6;
const TRANSLATION_LONG_MOD_WORDS = 4;
const TRANSLATION_CLAUSE_TYPE_REGEX =
  /節|分詞構文|付帯状況|挿入|同格|不定詞句|動名詞句|分詞句|並列動詞句|並列節|等位節/;

function hasClauseBreakPunctBetweenIds(prevIds, nextIds, tokens) {
  if (!Array.isArray(tokens) || !prevIds.length || !nextIds.length) return false;
  const prevEnd = prevIds[prevIds.length - 1];
  const nextStart = nextIds[0];
  if (nextStart <= prevEnd) return false;
  return tokens.some(
    (t) => t && t.id > prevEnd && t.id < nextStart && /^[,;:—–―]$/.test(t.text)
  );
}

function getTranslationChunkDisplayRole(chunk) {
  if (!chunk || typeof chunk !== "object") return "M";
  const label = String(getChunkDisplayRoleText(chunk, true) || chunk.role || "").trim();
  return label || "M";
}

function shouldSubdivideTranslationChunk(chunk, tokenIds, depth) {
  if (depth >= TRANSLATION_MAX_DEPTH) return false;
  if (!chunk || !Array.isArray(chunk.sub_chunks)) return false;
  const validSubs = chunk.sub_chunks.filter(
    (sc) => sc && typeof sc === "object" && !sc.is_equal_sep
  );
  if (validSubs.length < 2) return false;

  const wordCount = tokenIds.length;
  if (wordCount < 5) return false;

  if (
    isCoordContainerRole(chunk.role) ||
    /等位節|並列動詞句|並列節/.test(String(chunk.clause_type || ""))
  ) {
    return true;
  }
  if (wordCount >= TRANSLATION_SUBDIVIDE_MIN_WORDS) {
    return true;
  }
  if (wordCount === 5) {
    return validSubs.some(
      (sc) => Array.isArray(sc.sub_chunks) && sc.sub_chunks.length > 0
    );
  }
  return false;
}

function isStandaloneTranslationSubUnit(chunk, tokenIds, depth) {
  const wordCount = tokenIds.length;
  if (wordCount === 0) return false;
  if (shouldSubdivideTranslationChunk(chunk, tokenIds, depth)) return true;
  if (isCoordContainerRole(chunk.role)) return true;

  const hasSubs =
    Array.isArray(chunk.sub_chunks) &&
    chunk.sub_chunks.some((sc) => sc && typeof sc === "object" && !sc.is_equal_sep);
  if (hasSubs && wordCount >= 3) return true;

  if (
    TRANSLATION_CLAUSE_TYPE_REGEX.test(String(chunk.clause_type || "")) &&
    wordCount >= 3
  ) {
    return true;
  }

  if (
    (chunk.role === "M" || chunk.role === "C / M" || chunk.role === "同格") &&
    wordCount >= TRANSLATION_LONG_MOD_WORDS
  ) {
    return true;
  }
  return false;
}

function flattenAdnominalSubsForTranslation(subChunks, validTokenIds) {
  const flattened = [];
  subChunks.forEach((sc) => {
    if (hasAdnominalModifierSubChunk(sc)) {
      const scIds = extractChunkTokenIdsFromTokens(sc, validTokenIds);
      const hasClauseOrLongMod = sc.sub_chunks.some((m) => {
        if (!m || m.is_equal_sep || isAdnominalHeadSubChunk(m, sc)) return false;
        const mIds = extractChunkTokenIdsFromTokens(m, validTokenIds);
        return (
          (Array.isArray(m.sub_chunks) && m.sub_chunks.length > 0) ||
          TRANSLATION_CLAUSE_TYPE_REGEX.test(String(m.clause_type || "")) ||
          mIds.length >= TRANSLATION_LONG_MOD_WORDS
        );
      });
      if (scIds.length >= TRANSLATION_SUBDIVIDE_MIN_WORDS || hasClauseOrLongMod) {
        sc.sub_chunks.forEach((inner) => {
          if (!inner || typeof inner !== "object" || inner.is_equal_sep) return;
          if (isAdnominalHeadSubChunk(inner, sc)) {
            flattened.push({
              ...inner,
              role: inner.role || sc.role
            });
          } else {
            flattened.push(inner);
          }
        });
        return;
      }
    }
    flattened.push(sc);
  });
  return flattened;
}

function buildCompactTranslationBufferRole(units) {
  if (!Array.isArray(units) || units.length === 0) return "M";
  if (units.length === 1) {
    return units[0].displayRole || units[0].role || "M";
  }

  const hasNonModRole = units.some((u) => {
    const r = String(u.role || "").trim();
    return r && r !== "Conj" && r !== "M";
  });

  const tags = [];
  units.forEach((u) => {
    const r = String(u.role || "").trim();
    if (!r || r === "Conj") return;
    if (r === "M" && hasNonModRole) return;

    let tag = "";
    if (r === "C / M") {
      tag = "C";
    } else if (r.startsWith("to不定詞")) {
      tag = "to不定詞";
    } else if (
      [
        "S",
        "V",
        "O",
        "C",
        "強調部分",
        "同格",
        "関係詞",
        "間接疑問",
        "前置詞",
        "動名詞",
        "分詞",
        "M"
      ].includes(r)
    ) {
      tag = r;
    }

    if (tag && tags[tags.length - 1] !== tag) {
      tags.push(tag);
    }
  });

  return tags.length > 0 ? tags.join("+") : "M";
}

function buildMergedTranslationLeafNode(units, tokens) {
  if (!Array.isArray(units) || units.length === 0) return null;
  if (units.length === 1) {
    const u = units[0];
    return {
      text: u.text,
      role: u.role || "M",
      display_role: u.displayRole || u.role || "M",
      token_ids: u.tokenIds
    };
  }

  const idSet = new Set();
  units.forEach((u) => {
    (u.tokenIds || []).forEach((id) => idSet.add(id));
  });
  const tokenIds = Array.from(idSet).sort((a, b) => a - b);
  const text =
    tokenIds.length > 0
      ? joinChunkSpanText(
        [{ start: tokenIds[0], end: tokenIds[tokenIds.length - 1] }],
        tokens
      ) || units.map((u) => u.text).join(" ")
      : units.map((u) => u.text).join(" ");
  const compactRole = buildCompactTranslationBufferRole(units);

  return {
    text: text.trim(),
    role: compactRole,
    display_role: compactRole,
    token_ids: tokenIds
  };
}

function buildTranslationNode(chunk, validTokenIds, tokens, depth) {
  if (!chunk || typeof chunk !== "object" || chunk.is_equal_sep) return null;
  const text = typeof chunk.text === "string" ? chunk.text.trim() : "";
  if (!text) return null;

  const tokenIds = extractChunkTokenIdsFromTokens(chunk, validTokenIds);
  const role = typeof chunk.role === "string" && chunk.role ? chunk.role : "M";
  const displayRole = getTranslationChunkDisplayRole(chunk);

  const entry = {
    text,
    role,
    display_role: displayRole,
    token_ids: tokenIds
  };

  if (!shouldSubdivideTranslationChunk(chunk, tokenIds, depth)) {
    return entry;
  }

  const validSubs = chunk.sub_chunks.filter(
    (sc) => sc && typeof sc === "object" && !sc.is_equal_sep
  );
  const isSelfAdnominal = hasAdnominalModifierSubChunk(chunk);
  const workingSubs = isSelfAdnominal
    ? validSubs
    : flattenAdnominalSubsForTranslation(validSubs, validTokenIds);

  const children = [];
  let coreBuffer = [];

  function flushCoreBuffer() {
    if (coreBuffer.length === 0) return;
    const node = buildMergedTranslationLeafNode(coreBuffer, tokens);
    if (node && node.text) {
      children.push(node);
    }
    coreBuffer = [];
  }

  workingSubs.forEach((sub) => {
    const subText = typeof sub.text === "string" ? sub.text.trim() : "";
    if (!subText) return;
    const subIds = extractChunkTokenIdsFromTokens(sub, validTokenIds);
    const subRole = typeof sub.role === "string" && sub.role ? sub.role : "M";
    const subDisplayRole =
      isSelfAdnominal && isAdnominalHeadSubChunk(sub, chunk)
        ? getTranslationChunkDisplayRole({ ...sub, role: subRole || role })
        : getTranslationChunkDisplayRole(sub);

    if (isStandaloneTranslationSubUnit(sub, subIds, depth + 1)) {
      flushCoreBuffer();
      const childNode = buildTranslationNode(sub, validTokenIds, tokens, depth + 1);
      if (childNode) {
        children.push(childNode);
      }
      return;
    }

    if (coreBuffer.length > 0) {
      const lastUnit = coreBuffer[coreBuffer.length - 1];
      const bufferWords = coreBuffer.reduce(
        (sum, u) => sum + (u.tokenIds ? u.tokenIds.length : 0),
        0
      );
      const lastIsIntro =
        ["Conj", "関係詞", "間接疑問", "前置詞"].includes(lastUnit.role) &&
        lastUnit.tokenIds.length <= 2;
      const hasPunct = hasClauseBreakPunctBetweenIds(
        lastUnit.tokenIds,
        subIds,
        tokens
      );
      const isLongSubjectBeforeVerb =
        subRole === "V" &&
        bufferWords >= 4 &&
        coreBuffer.every((u) =>
          ["S", "Conj", "関係詞", "間接疑問", "M"].includes(u.role)
        ) &&
        coreBuffer.some((u) => u.role === "S");
      const isCoordConjBetweenLong =
        subRole === "Conj" &&
        /^(and|but|or|nor|yet|but\s+also|as\s+well\s+as)$/i.test(subText) &&
        bufferWords >= 4;

      if (
        !lastIsIntro &&
        ((hasPunct && bufferWords >= 3) ||
          isLongSubjectBeforeVerb ||
          isCoordConjBetweenLong)
      ) {
        flushCoreBuffer();
      }
    }

    coreBuffer.push({
      text: subText,
      role: subRole,
      displayRole: subDisplayRole,
      tokenIds: subIds
    });
  });

  flushCoreBuffer();

  if (children.length === 1) {
    if (Array.isArray(children[0].sub_chunks) && children[0].sub_chunks.length >= 2) {
      entry.sub_chunks = children[0].sub_chunks;
    }
    return entry;
  }

  if (children.length >= 2) {
    entry.sub_chunks = children;
  }
  return entry;
}

function buildTranslationChunkHierarchy(chunks, tokens = []) {
  if (!Array.isArray(chunks)) return [];
  const validTokenIds = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];

  const result = [];
  chunks.forEach((item) => {
    const node = buildTranslationNode(item, validTokenIds, tokens, 0);
    if (node) {
      result.push(node);
    }
  });
  return result;
}

function getTranslationRoleClass(role) {
  const r = String(role || "").trim();
  if (!r) return "role-M";
  if (r === "VC") return "role-VC";
  if (/^S(?:\s|\(|'|$)/.test(r)) return "role-S";
  if (/^V(?:\s|\(|'|$)/.test(r)) return "role-V";
  if (/^O(?:\s|\(|'|$)/.test(r)) return "role-O";
  if (/^C(?:\s|\(|'|$)/.test(r)) return "role-C";
  if (r.startsWith("強調部分")) return "role-強調部分";
  if (r.startsWith("同格")) return "role-同格";
  if (r === "Conj" || r === "接続詞") return "role-Conj";
  return "role-M";
}

function showTranslationError(msg) {
  if (!translationError) return;
  translationError.textContent = msg;
  translationError.classList.remove("hidden");
}

function clearTranslationError() {
  if (!translationError) return;
  translationError.textContent = "";
  translationError.classList.add("hidden");
}

function setTranslationCollapsed(collapsed) {
  if (translationBody) {
    translationBody.classList.toggle("is-collapsed", collapsed);
    translationBody.setAttribute("aria-hidden", String(collapsed));
  }
  if (translationToggleBtn) {
    translationToggleBtn.textContent = collapsed ? "開く" : "閉じる";
    translationToggleBtn.setAttribute("aria-expanded", String(!collapsed));
  }
}

function syncTranslationModelBadge(usedModel = "") {
  if (!translationModelBadge) return;
  const resolvedModel =
    (typeof usedModel === "string" ? usedModel.trim() : "") ||
    apiModelsConfig.translate ||
    "";
  if (resolvedModel) {
    translationModelBadge.textContent = resolvedModel;
    translationModelBadge.classList.remove("hidden");
  } else {
    translationModelBadge.textContent = "";
    translationModelBadge.classList.add("hidden");
  }
}

function resetTranslationView() {
  abortActiveTranslation();
  currentTranslationContext = null;
  isTranslationCollapsedByUser = false;
  wasTranslationVisibleBeforeStudy = false;
  clearTranslationError();
  if (translationLoading) translationLoading.classList.add("hidden");
  if (translationBody) translationBody.classList.add("hidden");
  setTranslationCollapsed(false);
  if (translationToggleBtn) translationToggleBtn.classList.add("hidden");
  if (translationChunksEl) translationChunksEl.innerHTML = "";
  if (translationLiteralEl) translationLiteralEl.textContent = "";
  if (translationNaturalEl) translationNaturalEl.textContent = "";
  if (translationModeBadge) {
    translationModeBadge.textContent = "";
    translationModeBadge.classList.add("hidden");
  }
  syncTranslationModelBadge();
  if (translateBtn) {
    translateBtn.disabled = false;
    translateBtn.textContent = "日本語訳を表示";
  }
}

function normalizeTranslationWord(word) {
  return String(word || "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

function extractChunkTokenIdsFromTokens(chunk, validTokenIds) {
  if (!chunk || typeof chunk !== "object") return [];
  if (Number.isFinite(chunk.start) && Number.isFinite(chunk.end)) {
    if (Array.isArray(validTokenIds) && validTokenIds.length > 0) {
      return validTokenIds.filter((id) => id >= chunk.start && id <= chunk.end);
    }
    const ids = [];
    for (let id = chunk.start; id <= chunk.end; id++) ids.push(id);
    return ids;
  }
  if (Array.isArray(chunk.sub_chunks) && chunk.sub_chunks.length > 0) {
    const idSet = new Set();
    chunk.sub_chunks.forEach((sc) => {
      extractChunkTokenIdsFromTokens(sc, validTokenIds).forEach((id) => idSet.add(id));
    });
    return Array.from(idSet).sort((a, b) => a - b);
  }
  return [];
}

function buildTranslationChunkTokenSpans(displayChunks, tokens) {
  if (!Array.isArray(displayChunks)) return [];
  const validTokenIds = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];
  return displayChunks
    .filter((item) => item && typeof item === "object" && !item.is_equal_sep)
    .map((item) => ({
      text: typeof item.text === "string" ? item.text.trim() : "",
      tokenIds: extractChunkTokenIdsFromTokens(item, validTokenIds)
    }))
    .filter((entry) => entry.text.length > 0);
}

function buildTranslationGroupStyleMap(displayChunks, tokens) {
  const styleMap = new Map();
  if (!Array.isArray(displayChunks)) return styleMap;
  const validTokenIds = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];

  function registerNode(node) {
    if (!node || typeof node !== "object" || node.is_equal_sep) return;
    const hasCoord = node.coord_group !== null && node.coord_group !== undefined;
    const hasAppos = node.appos_group !== null && node.appos_group !== undefined;
    if (hasCoord || hasAppos) {
      const ids = extractChunkTokenIdsFromTokens(node, validTokenIds);
      if (ids.length > 0) {
        const key = ids.join(",");
        const prev = styleMap.get(key) || { coordGroup: null, apposGroup: null };
        styleMap.set(key, {
          coordGroup: prev.coordGroup ?? (hasCoord ? node.coord_group : null),
          apposGroup: prev.apposGroup ?? (hasAppos ? node.appos_group : null)
        });
      }
    }
    if (Array.isArray(node.sub_chunks)) {
      node.sub_chunks.forEach(registerNode);
    }
  }

  displayChunks.forEach(registerNode);
  return styleMap;
}

function getTranslationGroupBorderClasses(hlIds, ctx) {
  if (!Array.isArray(hlIds) || hlIds.length === 0 || !ctx || !ctx.groupStyleByIds) {
    return "";
  }
  const styleInfo = ctx.groupStyleByIds.get(hlIds.join(","));
  if (!styleInfo) return "";
  const classes = [];
  const coordCls = getCoordBorderClass(styleInfo.coordGroup);
  if (coordCls) classes.push(coordCls);
  const apposCls = getApposBorderClass(styleInfo.apposGroup);
  if (apposCls) classes.push(apposCls);
  return classes.join(" ");
}

function resolveTranslationChunkTokenIds(
  item,
  idx,
  totalItems,
  ctx,
  tokenCursorRef,
  isTopLevel = true
) {
  if (item && Array.isArray(item.token_ids) && item.token_ids.length > 0) {
    const directIds = item.token_ids
      .filter((n) => Number.isInteger(n) && n >= 0)
      .sort((a, b) => a - b);
    if (directIds.length > 0) {
      return Array.from(new Set(directIds));
    }
  }

  if (!ctx) return [];
  const spans = Array.isArray(ctx.chunkTokenSpans) ? ctx.chunkTokenSpans : [];
  const itemWords = String((item && item.english) || "")
    .split(/\s+/)
    .map(normalizeTranslationWord)
    .filter(Boolean);

  if (
    isTopLevel &&
    spans.length === totalItems &&
    spans[idx] &&
    spans[idx].tokenIds.length > 0
  ) {
    return spans[idx].tokenIds;
  }

  const validTokens = Array.isArray(ctx.validTokens) ? ctx.validTokens : [];
  if (itemWords.length > 0 && validTokens.length > 0) {
    const normTokens = validTokens.map((t) => normalizeTranslationWord(t.text));
    const searchStarts = [tokenCursorRef.pos, 0];
    for (const startFrom of searchStarts) {
      const limit = normTokens.length - itemWords.length;
      for (let i = startFrom; i <= limit; i++) {
        let matched = true;
        for (let k = 0; k < itemWords.length; k++) {
          if (normTokens[i + k] !== itemWords[k]) {
            matched = false;
            break;
          }
        }
        if (matched) {
          tokenCursorRef.pos = i + itemWords.length;
          return validTokens.slice(i, i + itemWords.length).map((t) => t.id);
        }
      }
    }
  }

  if (isTopLevel && spans[idx] && spans[idx].tokenIds.length > 0) {
    return spans[idx].tokenIds;
  }
  return [];
}

function isTranslationOpeningPunctToken(tok, quoteState) {
  const text = String(tok.text || "").trim();
  const tag = String(tok.tag || "");
  if (!text) return false;
  if (tag === "``" || text === "``") return true;
  if (tag === "''" || text === "''") return false;
  if (/^[(\[{“‘「『（《〈«¡¿]+$/.test(text)) return true;
  if (/^[)\]}”’」』）》〉»]+$/.test(text)) return false;
  if (text === '"' || text === "'") {
    const isOpen = !quoteState[text];
    quoteState[text] = isOpen;
    return isOpen;
  }
  return false;
}

function buildTranslationPunctContext(tokens) {
  const validTokenById = new Map();
  const punctMap = new Map();
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { validTokenById, punctMap };
  }

  const sorted = tokens
    .filter((t) => t && Number.isInteger(t.id))
    .slice()
    .sort((a, b) => a.id - b.id);

  const validIds = [];
  sorted.forEach((t) => {
    if (t.pos !== "PUNCT") {
      validIds.push(t.id);
      validTokenById.set(t.id, t);
    }
  });
  if (validIds.length === 0) {
    return { validTokenById, punctMap };
  }

  const getEntry = (id) => {
    let entry = punctMap.get(id);
    if (!entry) {
      entry = { before: [], after: [] };
      punctMap.set(id, entry);
    }
    return entry;
  };

  const quoteState = {};
  let prevValidId = null;
  let nextValidPtr = 0;

  sorted.forEach((tok) => {
    if (tok.pos !== "PUNCT") {
      prevValidId = tok.id;
      while (nextValidPtr < validIds.length && validIds[nextValidPtr] <= tok.id) {
        nextValidPtr += 1;
      }
      return;
    }
    const text = String(tok.text || "").trim();
    if (!text) return;

    const nextValidId = nextValidPtr < validIds.length ? validIds[nextValidPtr] : null;
    const isOpen = isTranslationOpeningPunctToken(tok, quoteState);

    if (isOpen) {
      if (nextValidId !== null) {
        getEntry(nextValidId).before.push(text);
      } else if (prevValidId !== null) {
        getEntry(prevValidId).after.push(text);
      }
    } else {
      if (prevValidId !== null) {
        getEntry(prevValidId).after.push(text);
      } else if (nextValidId !== null) {
        getEntry(nextValidId).before.push(text);
      }
    }
  });

  return { validTokenById, punctMap };
}

function formatTranslationSpaceBeforePunct(prevChar, punctText) {
  if (/^[—–―]|^--$/.test(punctText)) {
    return prevChar && !/\s/.test(prevChar) ? ` ${punctText}` : punctText;
  }
  return punctText;
}

function formatTranslationSpaceAfterOpeningPunct(punctText, nextChar) {
  if (/^[—–―]|^--$/.test(punctText)) {
    return nextChar && !/\s/.test(nextChar) ? `${punctText} ` : punctText;
  }
  return punctText;
}

function findTranslationTokenMatchInText(text, lowerText, tokText, startPos, nextTokText = "") {
  if (!tokText) return -1;
  const len = tokText.length;
  const lowerTok = tokText.toLowerCase();
  const startsAlphaNum = /[A-Za-z0-9]/.test(tokText[0]);
  const endsAlphaNum = /[A-Za-z0-9]/.test(tokText[len - 1]);
  const lowerNext = nextTokText ? nextTokText.toLowerCase() : "";

  let searchFrom = startPos;
  while (searchFrom <= text.length - len) {
    const pos = lowerText.indexOf(lowerTok, searchFrom);
    if (pos === -1) return -1;

    const end = pos + len;
    const leftOk =
      !startsAlphaNum ||
      pos === startPos ||
      pos === 0 ||
      !/[A-Za-z0-9]/.test(text[pos - 1]);
    const rightOk =
      !endsAlphaNum ||
      end === text.length ||
      !/[A-Za-z0-9]/.test(text[end]) ||
      (lowerNext && lowerText.startsWith(lowerNext, end));

    if (leftOk && rightOk) {
      return pos;
    }
    searchFrom = pos + 1;
  }
  return -1;
}

function decorateTranslationEnglishWithPunct(rawText, tokenIds, punctContext) {
  let result = String(rawText || "");
  if (
    !result ||
    !Array.isArray(tokenIds) ||
    tokenIds.length === 0 ||
    !punctContext ||
    !punctContext.punctMap ||
    punctContext.punctMap.size === 0
  ) {
    return result;
  }

  const { validTokenById, punctMap } = punctContext;
  if (!tokenIds.some((id) => punctMap.has(id))) {
    return result;
  }

  let cursor = 0;
  for (let i = 0; i < tokenIds.length; i++) {
    const tokId = tokenIds[i];
    const tok = validTokenById ? validTokenById.get(tokId) : null;
    const entry = punctMap.get(tokId);
    if (!tok || !tok.text) continue;

    const nextTok =
      i + 1 < tokenIds.length && validTokenById
        ? validTokenById.get(tokenIds[i + 1])
        : null;
    const lowerResult = result.toLowerCase();
    const pos = findTranslationTokenMatchInText(
      result,
      lowerResult,
      tok.text,
      cursor,
      nextTok ? nextTok.text : ""
    );

    if (pos === -1) {
      if (entry && i === 0 && entry.before.length > 0) {
        let checkEnd = 0;
        for (let bi = entry.before.length - 1; bi >= 0; bi--) {
          const p = entry.before[bi];
          const trimmedStart = result.replace(/^\s+/, "");
          if (!trimmedStart.startsWith(p)) {
            const ins = formatTranslationSpaceAfterOpeningPunct(p, result[checkEnd] || "");
            result = ins + result;
          }
        }
      }
      if (entry && i === tokenIds.length - 1 && entry.after.length > 0) {
        for (let ai = 0; ai < entry.after.length; ai++) {
          const p = entry.after[ai];
          const trimmedEnd = result.replace(/\s+$/, "");
          if (!trimmedEnd.endsWith(p)) {
            const prevCh = trimmedEnd.length > 0 ? trimmedEnd[trimmedEnd.length - 1] : "";
            const ins = formatTranslationSpaceBeforePunct(prevCh, p);
            result = trimmedEnd + ins;
          }
        }
      }
      continue;
    }

    let tokStart = pos;
    let tokEnd = pos + tok.text.length;

    if (entry && entry.before.length > 0) {
      let checkEnd = tokStart;
      for (let bi = entry.before.length - 1; bi >= 0; bi--) {
        const p = entry.before[bi];
        const prefixSlice = result.slice(0, checkEnd);
        const trimEndSlice = prefixSlice.replace(/\s+$/, "");
        if (trimEndSlice.endsWith(p)) {
          checkEnd = trimEndSlice.length - p.length;
        } else {
          const nextCh = result[checkEnd] || "";
          const ins = formatTranslationSpaceAfterOpeningPunct(p, nextCh);
          result = result.slice(0, checkEnd) + ins + result.slice(checkEnd);
          tokStart += ins.length;
          tokEnd += ins.length;
        }
      }
    }

    let afterCursor = tokEnd;
    if (entry && entry.after.length > 0) {
      for (let ai = 0; ai < entry.after.length; ai++) {
        const p = entry.after[ai];
        const rest = result.slice(afterCursor);
        const wsMatch = rest.match(/^\s*/);
        const wsLen = wsMatch ? wsMatch[0].length : 0;
        if (rest.slice(wsLen).startsWith(p)) {
          afterCursor += wsLen + p.length;
        } else {
          const prevCh = afterCursor > 0 ? result[afterCursor - 1] : "";
          const ins = formatTranslationSpaceBeforePunct(prevCh, p);
          result = result.slice(0, afterCursor) + ins + result.slice(afterCursor);
          afterCursor += ins.length;
        }
      }
    }

    cursor = afterCursor;
  }

  return result;
}

function buildTranslationChunkNode(
  item,
  idx,
  totalAtLevel,
  depth,
  idxPath,
  tokenCursorRef,
  punctContext
) {
  const subChunks = Array.isArray(item.sub_chunks) ? item.sub_chunks : [];
  const cursorBeforeGroup = tokenCursorRef.pos;
  let hlIds = resolveTranslationChunkTokenIds(
    item,
    idx,
    totalAtLevel,
    currentTranslationContext,
    tokenCursorRef,
    depth === 0
  );

  if (subChunks.length > 0) {
    tokenCursorRef.pos = cursorBeforeGroup;
    const groupEl = document.createElement("div");
    groupEl.className = `translation-chunk-group${depth > 0 ? " is-nested-group" : ""} ${getTranslationRoleClass(item.role)}`;

    const head = document.createElement("div");
    head.className = "translation-chunk-group-head";

    const roleSpan = document.createElement("span");
    roleSpan.className = "translation-chunk-role";
    roleSpan.textContent = formatRoleDisplayName(item.role || "M");
    head.appendChild(roleSpan);

    const subWrap = document.createElement("div");
    subWrap.className = "translation-sub-chunks";

    const childIdSet = new Set();

    subChunks.forEach((subItem, subIdx) => {
      if (subIdx > 0) {
        const subSlash = document.createElement("span");
        subSlash.className = "translation-sub-slash";
        subSlash.setAttribute("aria-hidden", "true");
        subSlash.textContent = "/";
        subWrap.appendChild(subSlash);
      }
      const childNode = buildTranslationChunkNode(
        subItem,
        subIdx,
        subChunks.length,
        depth + 1,
        `${idxPath}.${subIdx}`,
        tokenCursorRef,
        punctContext
      );
      subWrap.appendChild(childNode.el);
      if (Array.isArray(childNode.hlIds)) {
        childNode.hlIds.forEach((id) => childIdSet.add(id));
      }
    });

    if (hlIds.length === 0 && childIdSet.size > 0) {
      hlIds = Array.from(childIdSet).sort((a, b) => a - b);
    }

    const groupBorderCls = getTranslationGroupBorderClasses(
      hlIds,
      currentTranslationContext
    );
    if (groupBorderCls) {
      groupEl.className += ` ${groupBorderCls}`;
    }

    if (hlIds.length > 0) {
      groupEl.classList.add("translation-hl-item");
      groupEl.dataset.hlIds = hlIds.join(",");
      groupEl.dataset.hlKind = "translation-group";
      groupEl.dataset.hlIdx = idxPath;
      groupEl.setAttribute("role", "button");
      groupEl.setAttribute("tabindex", "0");
    }

    groupEl.appendChild(head);
    groupEl.appendChild(subWrap);

    return {
      el: groupEl,
      hlIds
    };
  }

  const box = document.createElement("div");
  const itemBorderCls = getTranslationGroupBorderClasses(
    hlIds,
    currentTranslationContext
  );
  box.className = `translation-chunk-item ${getTranslationRoleClass(item.role)}${itemBorderCls ? ` ${itemBorderCls}` : ""}`;

  if (hlIds.length > 0) {
    box.classList.add("translation-hl-item");
    box.dataset.hlIds = hlIds.join(",");
    box.dataset.hlKind = "translation";
    box.dataset.hlIdx = idxPath;
    box.setAttribute("role", "button");
    box.setAttribute("tabindex", "0");
  }

  const head = document.createElement("div");
  head.className = "translation-chunk-head";

  const roleSpan = document.createElement("span");
  roleSpan.className = "translation-chunk-role";
  roleSpan.textContent = formatRoleDisplayName(item.role || "M");

  const enSpan = document.createElement("span");
  enSpan.className = "translation-chunk-en";
  enSpan.textContent = decorateTranslationEnglishWithPunct(
    item.english || "",
    hlIds,
    punctContext
  );

  head.appendChild(roleSpan);
  head.appendChild(enSpan);

  const jaDiv = document.createElement("div");
  jaDiv.className = "translation-chunk-ja";
  jaDiv.textContent = item.japanese || "";

  box.appendChild(head);
  box.appendChild(jaDiv);

  return {
    el: box,
    hlIds
  };
}

function renderTranslationResult(data, options = {}) {
  if (!translationBody || !translationChunksEl || !translationLiteralEl || !translationNaturalEl) {
    return;
  }

  const collapsed = Boolean(options && options.collapsed);
  const punctContext =
    currentTranslationContext && currentTranslationContext.punctContext
      ? currentTranslationContext.punctContext
      : null;

  translationChunksEl.innerHTML = "";
  const chunkItems = Array.isArray(data.chunk_translations) ? data.chunk_translations : [];
  const tokenCursorRef = { pos: 0 };

  chunkItems.forEach((item, idx) => {
    if (idx > 0) {
      const slash = document.createElement("span");
      slash.className = "translation-chunk-slash";
      slash.setAttribute("aria-hidden", "true");
      slash.textContent = "/";
      translationChunksEl.appendChild(slash);
    }

    const builtNode = buildTranslationChunkNode(
      item,
      idx,
      chunkItems.length,
      0,
      String(idx),
      tokenCursorRef,
      punctContext
    );
    translationChunksEl.appendChild(builtNode.el);
  });

  translationLiteralEl.textContent = data.literal_translation || "";
  translationNaturalEl.textContent = data.natural_translation || "";
  translationBody.classList.remove("hidden");
  setTranslationCollapsed(collapsed);

  if (activeHighlightIds.length > 0) {
    applyTranslationCrossHighlight(activeHighlightIds, new Set(activeHighlightIds));
  }

  syncTranslationModelBadge(data.model);

  if (translationToggleBtn) {
    translationToggleBtn.classList.remove("hidden");
  }

  if (translateBtn) {
    translateBtn.disabled = false;
    translateBtn.textContent = "再翻訳";
  }

  if (isStudyModeActive) {
    updateStudyStepHint();
  }
}

function prepareTranslationForInterpretation(viewData, fullText, displayChunks, interpretationLabel = "", options = {}) {
  abortActiveTranslation();
  clearTranslationError();
  if (translationLoading) translationLoading.classList.add("hidden");

  const preserveCollapsed = Boolean(options && options.preserveCollapsed);
  if (!preserveCollapsed) {
    wasTranslationVisibleBeforeStudy = false;
  }
  const tokens = Array.isArray(options && options.tokens) ? options.tokens : [];
  const validTokens = tokens.filter((t) => t && t.pos !== "PUNCT");
  const punctContext = buildTranslationPunctContext(tokens);
  const isAiView = currentChunkAnalysisSource === "ai";
  const isManualView =
    !isAiView &&
    (currentTreeBaseOverrides.length > 0 ||
      currentTreeOverrides.length > 0 ||
      currentChunkOps.length > 0);
  const manualSig = isManualView
    ? [
      `manual:${currentTreeBaseType}`,
      currentTreeBaseOverrides
        .map((o) => `${o.token_id}>${o.head_id}${o.dep ? `:${o.dep}` : ""}${o.pos ? `@${o.pos}` : ""}${o.tag ? `#${o.tag}` : ""}`)
        .join(","),
      currentTreeOverrides
        .map((o) => `${o.token_id}>${o.head_id}${o.dep ? `:${o.dep}` : ""}${o.pos ? `@${o.pos}` : ""}${o.tag ? `#${o.tag}` : ""}`)
        .join(","),
      currentChunkOps
        .map((op) => `${op.op}:${op.start}-${op.end}${op.split_after !== undefined ? `@${op.split_after}` : ""}`)
        .join(",")
    ].join("|")
    : "";
  const interpKey = viewData.key || interpretationLabel || "default";
  const pattern = viewData.pattern || "";
  const baseTranslationKey = `${interpKey}::${pattern}`;
  const translationKey = isAiView
    ? `ai::${baseTranslationKey}`
    : (isManualView ? `${manualSig}::${baseTranslationKey}` : baseTranslationKey);
  const cacheKey = `${fullText}::${translationKey}`;

  currentTranslationContext = {
    cacheKey,
    translationKey,
    isAiView,
    isManualView,
    text: fullText,
    pattern,
    chunks: buildTranslationChunkHierarchy(displayChunks, tokens),
    chunkTokenSpans: buildTranslationChunkTokenSpans(displayChunks, tokens),
    groupStyleByIds: buildTranslationGroupStyleMap(displayChunks, tokens),
    validTokens,
    punctContext,
    interpretationLabel
  };

  if (translationModeBadge) {
    if (interpretationLabel) {
      translationModeBadge.textContent = interpretationLabel;
      translationModeBadge.classList.remove("hidden");
    } else {
      translationModeBadge.textContent = "";
      translationModeBadge.classList.add("hidden");
    }
  }

  const cached =
    translationCache.get(cacheKey) ||
    (!isAiView && !isManualView ? getHistoryTranslation(fullText, translationKey) : null);
  if (cached) {
    translationCache.set(cacheKey, cached);
    const shouldCollapse = preserveCollapsed ? isTranslationCollapsedByUser : true;
    isTranslationCollapsedByUser = shouldCollapse;
    renderTranslationResult(cached, {
      collapsed: shouldCollapse
    });
    return;
  }

  if (translationBody) translationBody.classList.add("hidden");
  setTranslationCollapsed(preserveCollapsed && isTranslationCollapsedByUser);
  if (translationToggleBtn) translationToggleBtn.classList.add("hidden");
  syncTranslationModelBadge();
  if (translationChunksEl) translationChunksEl.innerHTML = "";
  if (translationLiteralEl) translationLiteralEl.textContent = "";
  if (translationNaturalEl) translationNaturalEl.textContent = "";
  if (translateBtn) {
    translateBtn.disabled = false;
    translateBtn.textContent = "日本語訳を表示";
  }
}

if (translationToggleBtn) {
  translationToggleBtn.addEventListener("click", () => {
    if (!translationBody || translationBody.classList.contains("hidden")) {
      return;
    }
    const willCollapse = !translationBody.classList.contains("is-collapsed");
    isTranslationCollapsedByUser = willCollapse;
    setTranslationCollapsed(willCollapse);
  });
}

if (translateBtn) {
  translateBtn.addEventListener("click", async () => {
    const ctx = currentTranslationContext;
    if (!ctx) return;

    const token = sessionStorage.getItem("svocm_api_token");
    if (!token) {
      authModal.classList.remove("hidden");
      return;
    }

    abortActiveTranslation();
    const controller = new AbortController();
    translationAbortController = controller;

    isTranslationCollapsedByUser = false;
    clearTranslationError();
    if (translationBody) translationBody.classList.add("hidden");
    setTranslationCollapsed(false);
    if (translationToggleBtn) translationToggleBtn.classList.add("hidden");
    syncTranslationModelBadge();
    if (translationLoading) translationLoading.classList.remove("hidden");
    translateBtn.disabled = true;
    translateBtn.textContent = "翻訳中...";

    try {
      const response = await fetch(`${API_BASE_URL}/translate/english`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          text: ctx.text,
          pattern: ctx.pattern,
          chunks: ctx.chunks,
          interpretation_label: ctx.interpretationLabel
        }),
        signal: controller.signal
      });

      if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem("svocm_api_token");
        authModal.classList.remove("hidden");
        throw new Error("パスワードが正しくありません。再度入力してください。");
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.detail || `日本語訳の取得に失敗しました (Status: ${response.status})`
        );
      }

      serverStatus.className = "status-badge online";
      statusText.textContent = "サーバー準備完了";

      translationCache.set(ctx.cacheKey, data);
      if (!ctx.isAiView && !ctx.isManualView) {
        saveHistoryTranslation(ctx.text, ctx.translationKey, data);
      }

      if (currentTranslationContext && currentTranslationContext.cacheKey === ctx.cacheKey) {
        renderTranslationResult(data);
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      if (currentTranslationContext && currentTranslationContext.cacheKey === ctx.cacheKey) {
        showTranslationError(
          err.message || "日本語訳の取得に失敗しました。通信状況を確認して再度お試しください。"
        );
        translateBtn.textContent = translationCache.has(ctx.cacheKey)
          ? "再翻訳"
          : "日本語訳を表示";
      }
    } finally {
      if (translationAbortController === controller) {
        translationAbortController = null;
        if (translationLoading) translationLoading.classList.add("hidden");
        translateBtn.disabled = false;
      }
    }
  });
}

// 3.6. AI構文補正（依存関係の差分補正・修正メモ表示・通常解析との切替）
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

function getAiCorrectBlockReason() {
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
}

function isAiCorrectionBlockedByMode() {
  return Boolean(getAiCorrectBlockReason());
}

function getAiCorrectDefaultTitle() {
  return apiModelsConfig.ai_correct
    ? `AIで構文解析・統語ツリーを検証・補正（${apiModelsConfig.ai_correct}）`
    : "AIで構文解析・統語ツリーを検証・補正";
}

function syncAiCorrectButtonAvailability() {
  const isRunning = Boolean(aiCorrectAbortController);
  const blockReason = getAiCorrectBlockReason();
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
  const blockReason = getAiCorrectBlockReason();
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
    if (!currentAiAnalysis || currentChunkAnalysisSource !== "ai") return;
    setChunkAiNoteOpen(!isChunkAiNoteOpen);
  });
}

if (treeAiCorrectNoteToggleBtn) {
  treeAiCorrectNoteToggleBtn.addEventListener("click", () => {
    if (!currentAiAnalysis || currentTreeAnalysisSource !== "ai") return;
    setTreeAiNoteOpen(!isTreeAiNoteOpen);
  });
}

function resolveAnalysisViewData(data, preferredKey = null) {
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
    const modelName =
      (typeof aiInfo.model === "string" ? aiInfo.model.trim() : "") ||
      apiModelsConfig.ai_correct ||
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

function updateAiCorrectionUi(options = {}) {
  const hasAi = Boolean(currentAiAnalysis);
  const isChunkAiActive = hasAi && currentChunkAnalysisSource === "ai";
  const isTreeAiActive = hasAi && currentTreeAnalysisSource === "ai";
  const animateChunkTabs = Boolean(
    options && (options.animateChunkTabs || options.animateTabs)
  );
  const animateTreeTabs = Boolean(
    options && (options.animateTreeTabs || options.animateTabs)
  );
  const canShowChunkNote = Boolean(isChunkAiActive && currentAiAnalysis.ai_correction);
  const canShowTreeNote = Boolean(isTreeAiActive && currentAiAnalysis.ai_correction);

  if (aiChunksControls) {
    aiChunksControls.classList.toggle("hidden", !hasAi);
  }
  if (treeAiSourceTabs) {
    treeAiSourceTabs.classList.toggle("hidden", !hasAi);
  }

  const hasManualEdits =
    currentTreeOverrides.length > 0 || currentChunkOps.length > 0;
  const baseTabLabel = hasManualEdits
    ? (currentTreeBaseType === "ai" ? "AI+手動編集" : "手動編集")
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
        if (!currentAiAnalysis) return;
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

  const baseView = resolveAnalysisViewData(
    currentOriginalBaseAnalysis || currentBaseAnalysis,
    currentInterpretationKey
  ).viewData;
  const aiView = resolveAnalysisViewData(
    currentAiAnalysis,
    currentInterpretationKey
  ).viewData;

  if (canShowChunkNote) {
    const aiInfo = currentAiAnalysis.ai_correction;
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
    const aiInfo = currentAiAnalysis.ai_correction;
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
  currentBaseAnalysis = null;
  currentAiAnalysis = null;
  currentChunkAnalysisSource = "base";
  currentTreeAnalysisSource = "base";
  currentInterpretationKey = "tough";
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
  if (targetSource === currentChunkAnalysisSource) return;
  if (targetSource === "ai" && !currentAiAnalysis) return;
  if (targetSource === "base" && !currentBaseAnalysis) return;

  if (targetSource === "ai" && isTreeEditMode) {
    setTreeEditMode(false, { animate: false, keepSource: true });
  }
  clearAiCorrectError();
  currentChunkAnalysisSource = targetSource;
  if (targetSource === "base") {
    isChunkAiNoteOpen = false;
  }
  updateAiCorrectionUi({ animateChunkTabs: true });
  const targetData = targetSource === "ai" ? currentAiAnalysis : currentBaseAnalysis;
  renderEnglishAnalysisView(targetData, currentInterpretationKey, {
    preserveViewState: true,
    renderTree: false
  });
  saveCurrentParagraphSentenceState();
}

function switchTreeAnalysisSource(targetSource) {
  if (targetSource === currentTreeAnalysisSource) return;
  if (targetSource === "ai" && !currentAiAnalysis) return;
  if (targetSource === "base" && !currentBaseAnalysis) return;

  if (targetSource === "ai" && isTreeEditMode) {
    setTreeEditMode(false, { animate: false, keepSource: true });
  }
  clearAiCorrectError();
  currentTreeAnalysisSource = targetSource;
  if (targetSource === "base") {
    isTreeAiNoteOpen = false;
  }
  updateAiCorrectionUi({ animateTreeTabs: true });
  renderCurrentSyntaxTree({ preserveViewState: true });
  saveCurrentParagraphSentenceState();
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
  if (!currentBaseAnalysis || !currentBaseAnalysis.text) return;
  if (isAiCorrectionBlockedByMode()) return;

  const token = sessionStorage.getItem("svocm_api_token");
  if (!token) {
    authModal.classList.remove("hidden");
    return;
  }

  abortActiveAiCorrection();
  const controller = new AbortController();
  aiCorrectAbortController = controller;

  const targetText = currentBaseAnalysis.text;
  const modeToSend = currentInterpretationKey === "extraposed" ? "extraposed" : "tough";

  clearAiCorrectError();
  setAiCorrectLoadingVisible(true);
  setAiCorrectControlsDisabled(true);
  setAiCorrectBtnLabel("補正中...");
  setTreeAiCorrectBtnLabel("補正中...");

  try {
    const response = await fetch(`${API_BASE_URL}/analyze/english/ai-correct`, {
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
      sessionStorage.removeItem("svocm_api_token");
      authModal.classList.remove("hidden");
      throw new Error("パスワードが正しくありません。再度入力してください。");
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.detail || `AI構文補正に失敗しました (Status: ${response.status})`
      );
    }

    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";

    if (!currentBaseAnalysis || currentBaseAnalysis.text !== targetText) {
      return;
    }

    const aiCachePrefix = `${targetText}::ai::`;
    for (const key of Array.from(translationCache.keys())) {
      if (key.startsWith(aiCachePrefix)) {
        translationCache.delete(key);
      }
    }

    if (currentTreeBaseType === "ai") {
      if (currentOriginalBaseAnalysis) {
        currentBaseAnalysis = currentOriginalBaseAnalysis;
      }
      currentTreeBaseType = "base";
      currentTreeBaseOverrides = [];
      currentTreeOverrides = [];
      currentChunkOps = [];
      currentEditActionOrder = [];
    }
    currentAiAnalysis = data;
    currentChunkAnalysisSource = "ai";
    currentTreeAnalysisSource = "ai";
    isChunkAiNoteOpen = triggerOrigin === "chunk";
    isTreeAiNoteOpen = triggerOrigin === "tree";
    if (isTreeEditMode) {
      setTreeEditMode(false, { animate: false, keepSource: true });
    }
    aiCorrectAbortController = null;
    setAiCorrectLoadingVisible(false);
    setAiCorrectControlsDisabled(false);

    updateAiCorrectionUi();
    updateTreeEditUi();
    renderEnglishAnalysisView(currentAiAnalysis, currentInterpretationKey, {
      preserveViewState: true
    });
    saveCurrentParagraphSentenceState();
  } catch (err) {
    if (err && err.name === "AbortError") {
      return;
    }
    if (currentBaseAnalysis && currentBaseAnalysis.text === targetText) {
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

// 3.7. 統語ツリー・チャンク共通の編集モード（ドラッグ／タップでの係り先変更・S/V/O/C/M役割変更・Undo / Reset）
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
  const targetData = currentBaseAnalysis;
  if (targetData) {
    const { viewData } = resolveAnalysisViewData(targetData, currentInterpretationKey);
    if (viewData && Array.isArray(viewData.tokens)) {
      return viewData.tokens;
    }
  }
  return Array.isArray(currentRenderedTokens) ? currentRenderedTokens : [];
}

function getCurrentTreeTokenById(tokenId) {
  const toks = getCurrentTreeTokens();
  return toks.find((t) => t && t.id === tokenId) || null;
}

function cloneOverrideList(list) {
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

function stripBatchIdsFromOverrides(list) {
  return cloneOverrideList(list).map(({ batchId, ...rest }) => rest);
}

function cloneChunkOpsList(list) {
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

function stripBatchIdsFromChunkOps(list) {
  return cloneChunkOpsList(list).map(({ batchId, ...rest }) => rest);
}

function cloneActionOrderList(list) {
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

function buildEditActionOrder(overrides, chunkOps, savedOrder = []) {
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

function extractAiBaseOverrides(aiData, origData) {
  if (!aiData || typeof aiData !== "object") return [];
  const aiView = resolveAnalysisViewData(aiData, "tough").viewData;
  const origView = origData ? resolveAnalysisViewData(origData, "tough").viewData : null;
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

function buildCurrentEditStateSnapshot() {
  if (currentChunkAnalysisSource === "ai" && currentAiAnalysis) {
    const aiBase = extractAiBaseOverrides(
      currentAiAnalysis,
      currentOriginalBaseAnalysis
    );
    if (aiBase.length === 0) return null;
    return {
      baseType: "ai",
      baseOverrides: aiBase,
      overrides: [],
      chunkOps: [],
      interpretationKey: currentInterpretationKey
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
    interpretationKey: currentInterpretationKey
  };
}

function buildEditStateFromParagraphCacheEntry(entry) {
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

function buildParagraphEditsSnapshot() {
  if (paragraphSentences.length < 2) return null;
  const out = {};
  for (let i = 0; i < paragraphSentences.length; i++) {
    let state = null;
    if (i === loadedParagraphIndex) {
      state = buildCurrentEditStateSnapshot();
    } else if (paragraphAnalysisCache.has(i)) {
      state = buildEditStateFromParagraphCacheEntry(paragraphAnalysisCache.get(i));
    } else if (paragraphSavedEditsMap.has(i)) {
      state = paragraphSavedEditsMap.get(i);
    }
    if (state) {
      out[String(i)] = state;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function getCurrentRawChunks() {
  if (!currentBaseAnalysis) return [];
  const { viewData } = resolveAnalysisViewData(
    currentBaseAnalysis,
    currentInterpretationKey
  );
  return viewData && Array.isArray(viewData.chunks) ? viewData.chunks : [];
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
  if (!currentAiAnalysis) return false;
  const aiBase = extractAiBaseOverrides(
    currentAiAnalysis,
    currentOriginalBaseAnalysis
  );
  currentTreeBaseOverrides = aiBase;
  currentTreeBaseType = aiBase.length > 0 ? "ai" : "base";
  currentTreeOverrides = [];
  currentChunkOps = [];
  currentEditActionOrder = [];
  currentBaseAnalysis = currentAiAnalysis;
  currentChunkAnalysisSource = "base";
  currentTreeAnalysisSource = "base";
  isChunkAiNoteOpen = false;
  isTreeAiNoteOpen = false;
  return true;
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
    const tokenIds = parseHlIds(nodeEl.dataset.hlIds);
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

  const tokenIds = parseHlIds(targetEl.dataset.hlIds);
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
      const elIds = parseHlIds(el.dataset.hlIds);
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
  const actionCount = getTreeEditActionCount();
  const hasManual = actionCount > 0;
  const hasAiBase =
    currentTreeBaseType === "ai" && currentTreeBaseOverrides.length > 0;
  const hasAnalysis = Boolean(currentBaseAnalysis && currentBaseAnalysis.text);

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

  if (nextActive) {
    if (!currentBaseAnalysis || !currentBaseAnalysis.text) return;
    if (speechPlayer && speechPlayer.isPickMode()) {
      speechPlayer.setPickMode(false);
    }
    clearCrossHighlight();
    clearTreeEditError();
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    isTreeEditMode = true;

    if (currentChunkAnalysisSource === "ai" || currentTreeAnalysisSource === "ai") {
      const hasExistingAiManual =
        currentTreeBaseType === "ai" &&
        (currentTreeOverrides.length > 0 || currentChunkOps.length > 0);
      if (hasExistingAiManual) {
        currentChunkAnalysisSource = "base";
        currentTreeAnalysisSource = "base";
        isChunkAiNoteOpen = false;
        isTreeAiNoteOpen = false;
      } else {
        inheritAiIntoEditBase();
      }
      updateAiCorrectionUi();
      renderEnglishAnalysisView(currentBaseAnalysis, currentInterpretationKey, {
        preserveViewState: true
      });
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
    if (currentTreeBaseType === "ai" && !hasManual && currentAiAnalysis) {
      if (currentOriginalBaseAnalysis) {
        currentBaseAnalysis = currentOriginalBaseAnalysis;
      }
      currentTreeBaseType = "base";
      currentTreeBaseOverrides = [];
      if (!keepSource) {
        currentChunkAnalysisSource = "ai";
        currentTreeAnalysisSource = "ai";
        updateAiCorrectionUi();
        saveCurrentParagraphSentenceState();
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
  currentOriginalBaseAnalysis = null;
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
  const scaleX = rect.width > 0 ? baseTreeWidth / rect.width : 1;
  const scaleY = rect.height > 0 ? baseTreeHeight / rect.height : 1;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY
  };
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
  if (!currentBaseAnalysis || !currentBaseAnalysis.text) return;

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
    currentOriginalBaseAnalysis
  ) {
    abortActiveTreeEdit();
    clearTreeEditError();
    currentTreeBaseType = "base";
    currentTreeBaseOverrides = [];
    currentTreeOverrides = [];
    currentChunkOps = [];
    currentEditActionOrder = [];
    currentBaseAnalysis = currentOriginalBaseAnalysis;
    currentChunkAnalysisSource = "base";
    currentTreeAnalysisSource = "base";
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    updateAiCorrectionUi();
    updateTreeEditUi();
    renderEnglishAnalysisView(currentBaseAnalysis, currentInterpretationKey, {
      preserveViewState: true
    });
    saveCurrentParagraphSentenceState();
    return;
  }

  if (
    nextBaseType === "ai" &&
    sanitizedOverrides.length === 0 &&
    sanitizedChunkOps.length === 0 &&
    currentAiAnalysis
  ) {
    abortActiveTreeEdit();
    clearTreeEditError();
    currentTreeBaseType = "ai";
    currentTreeBaseOverrides = preservedBase;
    currentTreeOverrides = [];
    currentChunkOps = [];
    currentEditActionOrder = [];
    currentBaseAnalysis = currentAiAnalysis;
    currentChunkAnalysisSource = "base";
    currentTreeAnalysisSource = "base";
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    updateAiCorrectionUi();
    updateTreeEditUi();
    renderEnglishAnalysisView(currentBaseAnalysis, currentInterpretationKey, {
      preserveViewState: true
    });
    saveCurrentParagraphSentenceState();
    return;
  }

  const token = sessionStorage.getItem("svocm_api_token");
  if (!token) {
    authModal.classList.remove("hidden");
    return;
  }

  abortActiveTreeEdit();
  const controller = new AbortController();
  treeEditAbortController = controller;
  const targetText = currentBaseAnalysis.text;

  clearTreeEditError();
  isTreeEditBusy = true;
  updateTreeEditUi();

  const bodyPayload = { text: targetText };
  if (sanitizedBase.length > 0) bodyPayload.base_overrides = sanitizedBase;
  if (sanitizedOverrides.length > 0) bodyPayload.overrides = sanitizedOverrides;
  if (sanitizedChunkOps.length > 0) bodyPayload.chunk_ops = sanitizedChunkOps;

  try {
    const response = await fetch(`${API_BASE_URL}/analyze/english`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal
    });

    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem("svocm_api_token");
      authModal.classList.remove("hidden");
      throw new Error("パスワードが正しくありません。再度入力してください。");
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.detail || `変更の反映に失敗しました (Status: ${response.status})`
      );
    }

    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";

    if (!currentBaseAnalysis || currentBaseAnalysis.text !== targetText) {
      return;
    }

    if (
      sanitizedBase.length === 0 &&
      sanitizedOverrides.length === 0 &&
      sanitizedChunkOps.length === 0
    ) {
      currentOriginalBaseAnalysis = data;
    }

    currentTreeBaseType = nextBaseType;
    currentTreeBaseOverrides = preservedBase;
    currentTreeOverrides = preservedOverrides;
    currentChunkOps = preservedChunkOps;
    currentEditActionOrder = preservedOrder;
    currentBaseAnalysis = data;
    currentChunkAnalysisSource = "base";
    currentTreeAnalysisSource = "base";
    isChunkAiNoteOpen = false;
    isTreeAiNoteOpen = false;
    treeEditSelectedSource = null;
    treeEditDetailTokenId = null;
    isTreeEditDetailOpen = false;
    treeEditAbortController = null;
    isTreeEditBusy = false;

    updateAiCorrectionUi();
    updateTreeEditUi();
    renderEnglishAnalysisView(currentBaseAnalysis, currentInterpretationKey, {
      preserveViewState: true
    });
    saveCurrentParagraphSentenceState();
  } catch (err) {
    if (err && err.name === "AbortError") {
      return;
    }
    if (currentBaseAnalysis && currentBaseAnalysis.text === targetText) {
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
  if (paragraphSpeechPlayer) {
    paragraphSpeechPlayer.stop();
    paragraphSpeechPlayer.setPanelOpen(false, { silent: true });
  }
  if (corefMap) {
    corefMap.reset();
  }
  isSpeechPanelOpen = false;
  isSpeechPlaybackActive = false;
  setSpeechSettingsOpen(false);
  isParagraphSpeechPanelOpen = false;
  isParagraphSpeechPlaybackActive = false;
  setParagraphSpeechSettingsOpen(false);
  activeParagraphSpeechWordProgress = null;
  clearParagraphSpeechHighlight();
  clearParagraphSpeechWordProgress();
  setChunkToolDockOpen(false);
  resetParagraphNavState();
  clearCrossHighlight();
  currentRenderedText = "";
  currentRenderedPattern = "";
  currentRenderedGrammarCheck = [];
  currentRenderedTokens = [];
  syncPatternBadgeDisplay();
  syncCorefToggleAvailability();
  if (exampleBook) exampleBook.syncCurrentEntry();
  enResult.classList.add("hidden");
  resetTranslationView();
  resetAiCorrectionState();
  resetTreeEditState();
  loadingBox.classList.remove("hidden");
  analyzeBtn.disabled = true;

  const { sentences: splitSentences, paragraphs: splitParagraphs } = splitEnglishParagraphs(text);
  const targetSentences = splitSentences.length > 0 ? splitSentences : [text];
  const firstSentenceText = targetSentences[0];
  const activeSession = paragraphSessionId;

  const matchedRestore =
    restorePayload && restorePayload.text === text ? restorePayload : null;
  if (
    matchedRestore &&
    targetSentences.length >= 2 &&
    matchedRestore.paragraphEdits &&
    typeof matchedRestore.paragraphEdits === "object"
  ) {
    Object.keys(matchedRestore.paragraphEdits).forEach((k) => {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx < targetSentences.length) {
        paragraphSavedEditsMap.set(idx, matchedRestore.paragraphEdits[k]);
      }
    });
  }

  const firstEditState = matchedRestore
    ? (targetSentences.length >= 2
      ? (paragraphSavedEditsMap.get(0) || null)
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

    if (activeSession !== paragraphSessionId) {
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
      paragraphSentences = targetSentences;
      paragraphBlocks = splitParagraphs;
      currentParagraphFullText = text;
      currentParagraphIndex = 0;
      loadedParagraphIndex = 0;
      const fBaseOv = firstEditState ? cloneOverrideList(firstEditState.baseOverrides) : [];
      const fManualOv = firstEditState ? cloneOverrideList(firstEditState.overrides) : [];
      const fChunkOps = firstEditState ? cloneChunkOpsList(firstEditState.chunkOps) : [];
      paragraphAnalysisCache.set(0, {
        originalBaseAnalysis: firstEditState ? null : data,
        baseAnalysis: data,
        aiAnalysis: null,
        baseType:
          firstEditState && firstEditState.baseType === "ai" && fBaseOv.length > 0
            ? "ai"
            : "base",
        baseOverrides: fBaseOv,
        manualOverrides: fManualOv,
        chunkOps: fChunkOps,
        actionOrder: firstEditState
          ? buildEditActionOrder(fManualOv, fChunkOps, firstEditState.actionOrder)
          : [],
        chunkAnalysisSource: "base",
        treeAnalysisSource: "base",
        interpretationKey:
          firstEditState && firstEditState.interpretationKey
            ? firstEditState.interpretationKey
            : "tough"
      });
      paragraphSpeechSentenceWords = targetSentences.map((sentence, idx) =>
        buildParagraphSentenceWords(sentence, idx)
      );
      if (paragraphSpeechPlayer) {
        const paraSegments = targetSentences.map((sentence, idx) => {
          const words = paragraphSpeechSentenceWords[idx] || [];
          return {
            index: idx,
            text: sentence,
            tokenIds: words.map((w) => w.id),
            topChunkIndices: [],
            words
          };
        });
        const allParaWords = buildParagraphFullWords(
          targetSentences,
          paragraphSpeechSentenceWords
        );
        paragraphSpeechPlayer.setContent(
          targetSentences.join(" "),
          paraSegments,
          allParaWords
        );
      }
      renderParagraphNavTabsAndPreview();
      if (paragraphNavBar) paragraphNavBar.classList.remove("hidden");
    }

    renderEnglishResult(data, {
      forceStudyMode: startStudyAfterAnalyze,
      restoredEditState: firstEditState
    });

    if (targetSentences.length >= 2) {
      requestAnimationFrame(() => {
        if (paragraphSentences.length >= 2) {
          paragraphTabPill.sync({ animate: false });
        }
      });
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
  const savedTreeZoom = currentTreeZoom;
  const savedScrollLeft = preserveViewState ? treeContainer.scrollLeft : 0;
  const savedScrollTop = preserveViewState ? treeContainer.scrollTop : 0;
  const savedHighlightIds = preserveViewState ? [...activeHighlightIds] : [];
  const savedHighlightKey = preserveViewState ? activeHighlightKey : "";

  const clonedChunks = JSON.parse(JSON.stringify(viewData.chunks || []));
  const clonedTokens = JSON.parse(JSON.stringify(viewData.tokens || []));
  const fullText = treeSourceData.text || currentRenderedText || "";

  annotateSpecialRolesAndRelatives(clonedChunks, clonedTokens, fullText);

  const treeResult = buildHierarchicalTreeSvg(clonedTokens, clonedChunks);
  treeContainer.innerHTML = treeResult.svg;
  baseTreeWidth = treeResult.width;
  baseTreeHeight = treeResult.height;

  if (preserveViewState) {
    applyTreeZoom(savedTreeZoom);
    treeContainer.scrollLeft = savedScrollLeft;
    treeContainer.scrollTop = savedScrollTop;
    if (savedHighlightIds.length > 0) {
      applyCrossHighlight(savedHighlightIds, {
        scrollTree: false,
        sourceKey: savedHighlightKey
      });
    }
  } else {
    fitTreeToContainer();
  }

  applySpeechHighlight(activeSpeechChunk);
  applySpeechWordProgress(activeSpeechWordProgress);
  applySpeechStartAnchor(activeSpeechStartTokenId);
  syncTreeEditOverlay();
}

function renderEnglishInterpretation(viewData, fullText, interpretationLabel = "", options = {}) {
  const preserveViewState = Boolean(options && options.preserveViewState);
  const shouldRenderTree = options.renderTree !== false;
  const chunksContainer = document.getElementById("en-chunks");

  const savedExpandedChunks = preserveViewState
    ? captureExpandedChunkStates(chunksContainer)
    : [];
  const savedHighlightIds = preserveViewState ? [...activeHighlightIds] : [];
  const savedHighlightKey = preserveViewState ? activeHighlightKey : "";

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
    const corefSentences =
      paragraphSentences.length >= 2
        ? paragraphSentences
        : (currentRenderedText ? [currentRenderedText] : []);
    const corefSentIdx =
      paragraphSentences.length >= 2 ? currentParagraphIndex : 0;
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
  prepareTranslationForInterpretation(viewData, fullText, displayChunks, interpretationLabel, {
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
      applyCrossHighlight(savedHighlightIds, {
        scrollTree: false,
        sourceKey: savedHighlightKey
      });
      if (speechPlayer && speechPlayer.isPanelOpen() && !speechPlayer.isPlaying()) {
        speechPlayer.setStartTokenId(savedHighlightIds[0], { source: "highlight" });
      }
    } else {
      clearCrossHighlight();
    }
  } else {
    clearCrossHighlight();
  }
  applySpeechStartAnchor(activeSpeechStartTokenId);
  syncTreeEditOverlay();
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
          if (isTreeEditMode && treeEditSelectedSource !== null) {
            clearTreeEditSelection();
          }
          renderEnglishInterpretation(item, data.text, interpLabel, {
            preserveViewState: true
          });
          updateAiCorrectionUi();
          saveCurrentParagraphSentenceState();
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
  currentTreeBaseType =
    restored && restored.baseType === "ai" && restoredBaseOv.length > 0 ? "ai" : "base";
  currentTreeBaseOverrides = restoredBaseOv;
  currentTreeOverrides = restoredManualOv;
  currentChunkOps = restoredChunkOps;
  currentEditActionOrder = restored
    ? buildEditActionOrder(restoredManualOv, restoredChunkOps, restored.actionOrder)
    : [];
  treeEditSelectedSource = null;
  treeEditDetailTokenId = null;
  isTreeEditDetailOpen = false;
  currentChunkAnalysisSource = "base";
  currentTreeAnalysisSource = "base";
  currentInterpretationKey = preferredInterpKey;
  isChunkAiNoteOpen = false;
  isTreeAiNoteOpen = false;
  clearAiCorrectError();
  setTreeEditMode(false, { animate: false });
  updateAiCorrectionUi();
  updateTreeEditUi();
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
  if (canShowTree && isTreeAutoFitMode && treeEl && treeEl.clientWidth > 0) {
    fitTreeToContainer();
  }

  if (treeOnly) return;

  if (paragraphSentences.length >= 2 && paragraphSentenceTabs) {
    paragraphTabPill.sync({ animate: false });
    const activeTabBtn = paragraphSentenceTabs.querySelector(".paragraph-tab-btn.active");
    const tabsScrollEl = paragraphSentenceTabs.closest(".paragraph-tabs-scroll");
    if (activeTabBtn && tabsScrollEl) {
      const containerRect = tabsScrollEl.getBoundingClientRect();
      const btnRect = activeTabBtn.getBoundingClientRect();
      const pad = 12;
      if (btnRect.left < containerRect.left + pad) {
        tabsScrollEl.scrollLeft = Math.max(
          0,
          tabsScrollEl.scrollLeft - (containerRect.left + pad - btnRect.left)
        );
      } else if (btnRect.right > containerRect.right - pad) {
        tabsScrollEl.scrollLeft += btnRect.right - (containerRect.right - pad);
      }
    }
  }

  if (isStudyModeActive) {
    studyStepTabPill.sync({ animate: false });
  }
  if (currentAiAnalysis) {
    aiSourceTabPill.sync({ animate: false });
    treeAiSourceTabPill.sync({ animate: false });
  }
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