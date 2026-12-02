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
  renderTokensTable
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

const treeCard = document.getElementById("en-tree-card");
const translationCard = document.getElementById("en-translation-card");
const grammarCard = document.getElementById("en-grammar-card");
const tokensCard = document.getElementById("en-tokens-card");
const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const zoomFitBtn = document.getElementById("zoom-fit-btn");
const zoomResetBtn = document.getElementById("zoom-reset-btn");
const zoomLevelText = document.getElementById("zoom-level-text");
const treeFullscreenBtn = document.getElementById("tree-fullscreen-btn");
const treeExportPngBtn = document.getElementById("tree-export-png-btn");
const treeExportSvgBtn = document.getElementById("tree-export-svg-btn");

const printViewBtn = document.getElementById("print-view-btn");
const printViewToolbar = document.getElementById("print-view-toolbar");
const printExecBtn = document.getElementById("print-exec-btn");
const printCloseBtn = document.getElementById("print-close-btn");
const printExpandChunksCb = document.getElementById("print-expand-chunks-cb");
const printIncTranslationCb = document.getElementById("print-inc-translation-cb");
const printIncTreeCb = document.getElementById("print-inc-tree-cb");
const printIncGrammarCb = document.getElementById("print-inc-grammar-cb");
const printIncTokensCb = document.getElementById("print-inc-tokens-cb");
const printSummaryHeader = document.getElementById("print-summary-header");
const printSummarySource = document.getElementById("print-summary-source");
const printSummaryDate = document.getElementById("print-summary-date");
const printSummarySentence = document.getElementById("print-summary-sentence");
const printPageChunks = document.getElementById("print-page-chunks");
const printPageTranslation = document.getElementById("print-page-translation");
const printPageTree = document.getElementById("print-page-tree");
const printPageExtra = document.getElementById("print-page-extra");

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

let currentTreeZoom = 1.0;
let baseTreeWidth = 520;
let baseTreeHeight = 300;
let isTreeFullscreen = false;
let isPrintPreviewMode = false;
let printPreviewSnapshot = null;
let directPrintSnapshot = null;
let isPreparedForPrint = false;
let currentRenderedText = "";
let currentRenderedInterpretationLabel = "";

const STUDY_AUTO_START_KEY = "svocm_study_auto_start";
let isStudyModeActive = false;
let currentStudyStep = 1;
const studyStepTabPill = createSlidingTabPill(studyStepButtonsWrap, {
  buttonSelector: ".study-step-btn",
  activeClass: "active"
});

let speechPlayer = null;
let activeSpeechChunk = null;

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

const aiSourceTabs = document.getElementById("en-ai-source-tabs");
const sourceBaseBtn = document.getElementById("en-source-base-btn");
const sourceAiBtn = document.getElementById("en-source-ai-btn");
const aiCorrectBtn = document.getElementById("en-ai-correct-btn");
const aiCorrectError = document.getElementById("en-ai-correct-error");
const aiCorrectLoading = document.getElementById("en-ai-correct-loading");

const treeAiSourceTabs = document.getElementById("en-tree-ai-source-tabs");
const treeSourceBaseBtn = document.getElementById("en-tree-source-base-btn");
const treeSourceAiBtn = document.getElementById("en-tree-source-ai-btn");
const treeAiCorrectBtn = document.getElementById("en-tree-ai-correct-btn");
const treeAiCorrectError = document.getElementById("en-tree-ai-correct-error");
const treeAiCorrectLoading = document.getElementById("en-tree-ai-correct-loading");
const aiCorrectNote = document.getElementById("en-ai-correct-note");
const aiCorrectNoteBadge = document.getElementById("en-ai-correct-note-badge");
const aiCorrectNoteCount = document.getElementById("en-ai-correct-note-count");
const aiCorrectNoteModel = document.getElementById("en-ai-correct-note-model");
const aiCorrectNoteText = document.getElementById("en-ai-correct-note-text");

const aiSourceTabPill = createSlidingTabPill(aiSourceTabs, {
  buttonSelector: ".ai-source-btn",
  activeClass: "active"
});
const treeAiSourceTabPill = createSlidingTabPill(treeAiSourceTabs, {
  buttonSelector: ".ai-source-btn",
  activeClass: "active"
});
let interpretationTabPill = null;

let currentBaseAnalysis = null;
let currentAiAnalysis = null;
let currentAnalysisSource = "base";
let currentInterpretationKey = "tough";
let aiCorrectAbortController = null;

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
      speechPlayer.setContent("", []);
      speechPlayer.setPanelOpen(false, { silent: true });
    }
    setPrintPreviewMode(false);
    setStudyMode(false);
    setTreeFullscreen(false);
    clearCrossHighlight();
    currentRenderedText = "";
    currentRenderedInterpretationLabel = "";
    if (printViewBtn) printViewBtn.disabled = true;
    inputText.value = "";
    errorBox.classList.add("hidden");
    if (warningBox) warningBox.classList.add("hidden");
    enResult.classList.add("hidden");
    resetTranslationView();
    resetAiCorrectionState();
    inputText.focus();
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

// 画像OCR（トリミング・文選択）ポップアップの初期化
initOcrModal({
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
    inputText.focus();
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
    applyTreeZoom(fitScale);
  }
}

if (zoomInBtn) {
  zoomInBtn.addEventListener("click", () =>
    applyTreeZoom(currentTreeZoom + 0.15, getTreeViewportCenterPivot())
  );
}
if (zoomOutBtn) {
  zoomOutBtn.addEventListener("click", () =>
    applyTreeZoom(currentTreeZoom - 0.15, getTreeViewportCenterPivot())
  );
}
if (zoomResetBtn) {
  zoomResetBtn.addEventListener("click", () =>
    applyTreeZoom(1.0, getTreeViewportCenterPivot())
  );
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
    if (e.button !== 0 || isPrintPreviewMode) return;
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
    if (isTreeFullscreen) {
      setTreeFullscreen(false);
    } else if (isPrintPreviewMode) {
      setPrintPreviewMode(false);
    } else if (activeHighlightIds.length > 0) {
      clearCrossHighlight();
    } else if (isStudyModeActive) {
      setStudyMode(false);
    }
    return;
  }

  if (
    isStudyModeActive &&
    !isPrintPreviewMode &&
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

// 3.3. 統語ツリーの画像保存（PNG / SVG）および印刷用ビュー
function buildTreeExportFilename(ext) {
  const words = String(currentRenderedText || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);
  const slug = words.length > 0 ? words.join("-").slice(0, 40) : "result";
  const suffix = currentAnalysisSource === "ai" ? "_ai" : "";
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

  clone.querySelectorAll(".is-hl-active, .is-hl-related").forEach((el) => {
    el.classList.remove("is-hl-active", "is-hl-related");
  });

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

function updatePrintSummaryHeader() {
  if (printSummarySentence) {
    printSummarySentence.textContent = currentRenderedText || "";
  }
  if (printSummarySource) {
    const parts = [currentAnalysisSource === "ai" ? "AI補正" : "通常解析"];
    if (currentRenderedInterpretationLabel) {
      parts.push(currentRenderedInterpretationLabel);
    }
    printSummarySource.textContent = parts.join(" / ");
  }
  if (printSummaryDate) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    printSummaryDate.textContent = `${y}/${m}/${d}`;
  }
}

function setAllNestedChunksExpanded(chunksContainer, expanded) {
  if (!chunksContainer) return;
  chunksContainer.querySelectorAll(".chunk-nested").forEach((box) => {
    const subContainer = box.querySelector(":scope > .sub-chunks-container");
    const toggleBtn = box.querySelector(":scope > .chunk-nested-header .chunk-toggle-btn");
    if (subContainer) {
      subContainer.classList.toggle("hidden", !expanded);
    }
    if (toggleBtn) {
      toggleBtn.textContent = expanded ? "閉じる ▲" : "表示 ▼";
      toggleBtn.setAttribute("aria-expanded", String(expanded));
    }
  });
}

function resetPrintFitVariables(pageEl) {
  if (!pageEl) return;
  const inner = pageEl.querySelector(":scope > .print-fit-stage > .print-fit-inner");
  if (!inner) return;
  inner.style.removeProperty("--print-fit-scale");
  inner.style.removeProperty("--print-inner-width");
  inner.style.width = "";
}

function fitPortraitPageToOneSheet(pageEl, options = {}) {
  if (!pageEl || pageEl.classList.contains("print-section-hidden")) return;
  const stage = pageEl.querySelector(":scope > .print-fit-stage");
  const inner = stage ? stage.querySelector(":scope > .print-fit-inner") : null;
  if (!stage || !inner) return;

  const forPrint = Boolean(options && options.forPrint);
  const A4_PORTRAIT_W_PX = 718;
  const A4_PORTRAIT_H_PX = 1024;

  const availW = forPrint ? A4_PORTRAIT_W_PX : stage.clientWidth;
  const availH = forPrint ? A4_PORTRAIT_H_PX : stage.clientHeight;
  if (availW <= 0 || availH <= 0) return;

  inner.style.removeProperty("--print-fit-scale");
  inner.style.removeProperty("--print-inner-width");
  inner.style.width = `${Math.round(availW)}px`;

  if (inner.scrollHeight <= availH) {
    inner.style.width = "";
    inner.style.setProperty("--print-inner-width", "100%");
    inner.style.setProperty("--print-fit-scale", "1");
    return;
  }

  let low = 0.28;
  let high = 1.0;
  let best = low;

  for (let step = 0; step < 10; step++) {
    const mid = (low + high) / 2;
    inner.style.width = `${Math.round(availW / mid)}px`;
    const measuredH = inner.scrollHeight;
    if (measuredH * mid <= availH) {
      best = mid;
      low = mid;
    } else {
      high = mid;
    }
  }

  const finalScale = Math.max(0.28, Math.min(1, best * 0.985));
  inner.style.width = "";
  inner.style.setProperty("--print-inner-width", `${(100 / finalScale).toFixed(2)}%`);
  inner.style.setProperty("--print-fit-scale", finalScale.toFixed(4));
}

function fitTreeForPrintPage(options = {}) {
  if (printPageTree && printPageTree.classList.contains("print-section-hidden")) {
    return;
  }
  const treeContainer = document.getElementById("en-tree");
  const svgEl = treeContainer ? treeContainer.querySelector("svg") : null;
  if (!svgEl || baseTreeWidth <= 0 || baseTreeHeight <= 0) return;

  const forPrint = Boolean(options && options.forPrint);
  svgEl.setAttribute("preserveAspectRatio", "xMidYMid meet");

  if (forPrint) {
    // A4横（297x210mm・余白8mm・カード枠/ヘッダー除算後の安全領域 269x165mm）へ比率維持で最大化フィット
    const maxPrintWmm = 269;
    const maxPrintHmm = 165;
    const mmScale = Math.min(maxPrintWmm / baseTreeWidth, maxPrintHmm / baseTreeHeight);
    const wMm = (baseTreeWidth * mmScale).toFixed(2);
    const hMm = (baseTreeHeight * mmScale).toFixed(2);
    svgEl.setAttribute("width", String(Math.round(baseTreeWidth)));
    svgEl.setAttribute("height", String(Math.round(baseTreeHeight)));
    svgEl.style.width = `${wMm}mm`;
    svgEl.style.height = `${hMm}mm`;
  } else {
    svgEl.style.width = "";
    svgEl.style.height = "";
    const availW = Math.max(treeContainer.clientWidth - 16, 160);
    const availH = Math.max(treeContainer.clientHeight - 16, 120);
    const scale = Math.min(availW / baseTreeWidth, availH / baseTreeHeight);
    const nextW = Math.max(1, Math.floor(baseTreeWidth * scale));
    const nextH = Math.max(1, Math.floor(baseTreeHeight * scale));
    svgEl.setAttribute("width", String(nextW));
    svgEl.setAttribute("height", String(nextH));
    svgEl.style.width = `${nextW}px`;
    svgEl.style.height = `${nextH}px`;
  }
}

function applyPrintPageLayouts(options = {}) {
  fitPortraitPageToOneSheet(printPageChunks, options);
  fitPortraitPageToOneSheet(printPageTranslation, options);
  fitTreeForPrintPage(options);
}

function resetAllPrintPageLayouts() {
  resetPrintFitVariables(printPageChunks);
  resetPrintFitVariables(printPageTranslation);
  const svgEl = document.querySelector("#en-tree svg");
  if (svgEl) {
    svgEl.style.width = "";
    svgEl.style.height = "";
  }
}

function applyPrintPreviewOptions() {
  if (!isPrintPreviewMode) return;
  const chunksContainer = document.getElementById("en-chunks");

  if (printExpandChunksCb) {
    if (printExpandChunksCb.checked) {
      setAllNestedChunksExpanded(chunksContainer, true);
    } else {
      setAllNestedChunksExpanded(chunksContainer, false);
      if (printPreviewSnapshot) {
        restoreExpandedChunkStates(chunksContainer, printPreviewSnapshot.expandedChunks);
      }
    }
  }

  const hasTranslation = Boolean(
    translationBody && !translationBody.classList.contains("hidden")
  );
  const showTranslation = Boolean(
    hasTranslation && (!printIncTranslationCb || printIncTranslationCb.checked)
  );
  if (printPageTranslation) {
    printPageTranslation.classList.toggle("print-section-hidden", !showTranslation);
  }
  if (translationCard) {
    translationCard.classList.toggle("print-section-hidden", !showTranslation);
    if (showTranslation) {
      setTranslationCollapsed(false);
    }
  }

  const showTree = !printIncTreeCb || printIncTreeCb.checked;
  if (printPageTree) {
    printPageTree.classList.toggle("print-section-hidden", !showTree);
  }
  if (treeCard) {
    treeCard.classList.toggle("print-section-hidden", !showTree);
  }

  const showGrammar = !printIncGrammarCb || printIncGrammarCb.checked;
  if (grammarCard) {
    grammarCard.classList.toggle("print-section-hidden", !showGrammar);
    if (showGrammar) {
      grammarCard.open = true;
    }
  }

  const showTokens = Boolean(printIncTokensCb && printIncTokensCb.checked);
  if (tokensCard) {
    tokensCard.classList.toggle("print-section-hidden", !showTokens);
    if (showTokens) {
      tokensCard.open = true;
    }
  }

  if (printPageExtra) {
    printPageExtra.classList.toggle("print-section-hidden", !showGrammar && !showTokens);
  }

  requestAnimationFrame(() => {
    if (isPrintPreviewMode) {
      applyPrintPageLayouts({ forPrint: false });
    }
  });
}

function setPrintPreviewMode(open) {
  const nextState = Boolean(open);
  if (isPrintPreviewMode === nextState) return;
  const chunksContainer = document.getElementById("en-chunks");

  if (nextState) {
    if (!currentRenderedText) return;
    if (speechPlayer) speechPlayer.stop();
    setStudyMode(false);
    setTreeFullscreen(false);
    clearCrossHighlight();

    printPreviewSnapshot = {
      expandedChunks: captureExpandedChunkStates(chunksContainer),
      grammarOpen: grammarCard ? grammarCard.open : false,
      tokensOpen: tokensCard ? tokensCard.open : false,
      translationCollapsed: translationBody
        ? translationBody.classList.contains("is-collapsed")
        : false,
      treeZoom: currentTreeZoom,
      scrollY: window.scrollY
    };

    const hasTranslation = Boolean(
      translationBody && !translationBody.classList.contains("hidden")
    );
    if (printIncTranslationCb) {
      printIncTranslationCb.disabled = !hasTranslation;
      printIncTranslationCb.checked = hasTranslation;
    }

    isPrintPreviewMode = true;
    updatePrintSummaryHeader();
    document.body.classList.add("print-preview-mode");
    if (printViewToolbar) printViewToolbar.classList.remove("hidden");
    if (printSummaryHeader) printSummaryHeader.classList.remove("hidden");
    applyPrintPreviewOptions();
    window.scrollTo({ top: 0, behavior: "auto" });
  } else {
    isPrintPreviewMode = false;
    isPreparedForPrint = false;
    document.body.classList.remove("print-preview-mode");
    if (printViewToolbar) printViewToolbar.classList.add("hidden");
    if (printSummaryHeader) printSummaryHeader.classList.add("hidden");

    [
      printPageTranslation,
      printPageTree,
      printPageExtra,
      translationCard,
      treeCard,
      grammarCard,
      tokensCard
    ].forEach((el) => {
      if (el) el.classList.remove("print-section-hidden");
    });

    resetAllPrintPageLayouts();

    if (printIncTranslationCb) {
      printIncTranslationCb.disabled = false;
    }

    const snap = printPreviewSnapshot;
    printPreviewSnapshot = null;
    if (snap) {
      setAllNestedChunksExpanded(chunksContainer, false);
      restoreExpandedChunkStates(chunksContainer, snap.expandedChunks);
      if (grammarCard) grammarCard.open = snap.grammarOpen;
      if (tokensCard) tokensCard.open = snap.tokensOpen;
      if (translationBody && !translationBody.classList.contains("hidden")) {
        setTranslationCollapsed(snap.translationCollapsed);
      }
      requestAnimationFrame(() => {
        applyTreeZoom(snap.treeZoom);
        window.scrollTo({ top: snap.scrollY, behavior: "auto" });
      });
    }
  }
}

function prepareLayoutForPrint() {
  if (!currentRenderedText || isPreparedForPrint) return;
  if (speechPlayer) speechPlayer.stop();
  if (isStudyModeActive) {
    setStudyMode(false);
  }
  isPreparedForPrint = true;
  updatePrintSummaryHeader();

  if (!isPrintPreviewMode) {
    const hasTranslation = Boolean(
      translationBody &&
      !translationBody.classList.contains("hidden") &&
      !translationBody.classList.contains("is-collapsed")
    );
    directPrintSnapshot = {
      treeZoom: currentTreeZoom,
      summaryWasHidden: printSummaryHeader
        ? printSummaryHeader.classList.contains("hidden")
        : true,
      translationPageWasHidden: printPageTranslation
        ? printPageTranslation.classList.contains("print-section-hidden")
        : false
    };
    if (printSummaryHeader) printSummaryHeader.classList.remove("hidden");
    if (printPageTranslation && !hasTranslation) {
      printPageTranslation.classList.add("print-section-hidden");
    }
  }

  applyPrintPageLayouts({ forPrint: true });
}

function restoreLayoutAfterPrint() {
  if (!isPreparedForPrint) return;
  isPreparedForPrint = false;

  if (isPrintPreviewMode) {
    applyPrintPageLayouts({ forPrint: false });
    return;
  }

  const snap = directPrintSnapshot;
  directPrintSnapshot = null;
  resetAllPrintPageLayouts();
  if (snap) {
    if (printSummaryHeader && snap.summaryWasHidden) {
      printSummaryHeader.classList.add("hidden");
    }
    if (printPageTranslation && !snap.translationPageWasHidden) {
      printPageTranslation.classList.remove("print-section-hidden");
    }
    applyTreeZoom(snap.treeZoom);
  }
}

if (printViewBtn) {
  printViewBtn.addEventListener("click", () => setPrintPreviewMode(true));
}
if (printCloseBtn) {
  printCloseBtn.addEventListener("click", () => setPrintPreviewMode(false));
}
if (printExecBtn) {
  printExecBtn.addEventListener("click", () => {
    prepareLayoutForPrint();
    window.print();
  });
}

[
  printExpandChunksCb,
  printIncTranslationCb,
  printIncTreeCb,
  printIncGrammarCb,
  printIncTokensCb
].forEach((cb) => {
  if (cb) {
    cb.addEventListener("change", applyPrintPreviewOptions);
  }
});

window.addEventListener("beforeprint", prepareLayoutForPrint);
window.addEventListener("afterprint", restoreLayoutAfterPrint);

let printResizeTimer = null;
window.addEventListener("resize", () => {
  if (!isPrintPreviewMode || isPreparedForPrint) return;
  if (printResizeTimer) clearTimeout(printResizeTimer);
  printResizeTimer = setTimeout(() => {
    if (isPrintPreviewMode && !isPreparedForPrint) {
      applyPrintPageLayouts({ forPrint: false });
    }
  }, 120);
});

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

function syncStudyStepUi(animate = false) {
  if (!isStudyModeActive) return;

  document.body.dataset.studyStep = String(currentStudyStep);

  if (studyPlainSentence) {
    studyPlainSentence.textContent = currentRenderedText || "";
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
  }
  if (clamped !== 2) {
    clearStudyRevealedChunks();
  }

  syncStudyStepUi(animate);
  applySpeechHighlight(activeSpeechChunk);

  if (clamped === 4 && translationBody && !translationBody.classList.contains("hidden")) {
    setTranslationCollapsed(false);
  }

  if (wasTreeHidden && clamped >= 3) {
    requestAnimationFrame(() => {
      if (isStudyModeActive && currentStudyStep >= 3) {
        fitTreeToContainer();
        if (currentAiAnalysis) {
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
  const wasTreeHidden = isStudyModeActive && currentStudyStep < 3;

  if (nextActive) {
    if (!currentRenderedText) return;
    if (speechPlayer) {
      speechPlayer.setPanelOpen(false, { silent: true });
    }
    setPrintPreviewMode(false);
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
    if (studyModeBar) studyModeBar.classList.remove("hidden");
    if (studyModeBtn) {
      studyModeBtn.classList.add("is-active");
      studyModeBtn.setAttribute("aria-pressed", "true");
    }

    syncStudyStepUi(false);
    applySpeechHighlight(activeSpeechChunk);
    requestAnimationFrame(() => {
      if (!isStudyModeActive) return;
      studyStepTabPill.sync({ animate: false });
    });
  } else {
    isStudyModeActive = false;
    studyStepTabPill.reset();
    document.body.classList.remove("study-mode-active");
    delete document.body.dataset.studyStep;
    if (studyModeBar) studyModeBar.classList.add("hidden");
    if (studyPlainSentence) studyPlainSentence.classList.add("hidden");
    if (studyModeBtn) {
      studyModeBtn.classList.remove("is-active");
      studyModeBtn.setAttribute("aria-pressed", "false");
    }
    clearStudyRevealedChunks();
    applySpeechHighlight(activeSpeechChunk);

    if (wasTreeHidden && !enResult.classList.contains("hidden")) {
      requestAnimationFrame(() => {
        if (!isStudyModeActive && !isPrintPreviewMode) {
          fitTreeToContainer();
          if (currentAiAnalysis) {
            treeAiSourceTabPill.sync({ animate: false });
          }
          if (interpretationTabPill) {
            interpretationTabPill.sync({ animate: false });
          }
        }
      });
    }
  }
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
      } catch (_) {}
    });
  }

  if (studyModeBtn) {
    studyModeBtn.addEventListener("click", () => {
      setStudyMode(!isStudyModeActive, { step: 1 });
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

// 3.3.6. 音声読み上げ（チャンク区切りポーズ付き）とリアルタイム強調表示
function clearSpeechHighlight() {
  const selectors = [
    "#en-chunks > .chunk-box.is-speech-active",
    "#en-tree .tree-hl-token.is-speech-active",
    "#en-tree .tree-hl-group.is-speech-active"
  ].join(", ");
  document.querySelectorAll(selectors).forEach((el) => {
    el.classList.remove("is-speech-active");
  });
}

function applySpeechHighlight(chunkInfo) {
  clearSpeechHighlight();
  if (!chunkInfo || isPrintPreviewMode) return;
  if (isStudyModeActive && currentStudyStep === 1) return;

  const chunksContainer = document.getElementById("en-chunks");
  if (chunksContainer && Number.isInteger(chunkInfo.index)) {
    const boxes = chunksContainer.querySelectorAll(":scope > .chunk-box");
    const targetBox = boxes[chunkInfo.index];
    if (targetBox) {
      targetBox.classList.add("is-speech-active");
    }
  }

  const canHighlightTree = !isStudyModeActive || currentStudyStep >= 3;
  const tokenIds = Array.isArray(chunkInfo.tokenIds) ? chunkInfo.tokenIds : [];
  if (canHighlightTree && tokenIds.length > 0) {
    const targetSet = new Set(tokenIds);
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

function extractSpeechChunks(chunksContainer, displayChunks) {
  if (!chunksContainer) return [];
  const boxes = Array.from(chunksContainer.querySelectorAll(":scope > .chunk-box"));
  const nonSepChunks = Array.isArray(displayChunks)
    ? displayChunks.filter((item) => item && typeof item === "object" && !item.is_equal_sep)
    : [];

  return boxes.map((box, idx) => {
    const tokenIds = parseHlIds(box.dataset.hlIds);
    let text = "";
    if (boxes.length === nonSepChunks.length && typeof nonSepChunks[idx].text === "string") {
      text = nonSepChunks[idx].text.trim();
    }
    if (!text) {
      const directTextEl =
        box.querySelector(":scope > .chunk-nested-header .chunk-text") ||
        box.querySelector(":scope > .chunk-text");
      if (directTextEl) {
        text = directTextEl.textContent.trim();
      }
    }
    if (!text) {
      const textEls = Array.from(box.querySelectorAll(".chunk-text"));
      if (textEls.length > 0) {
        text = textEls.map((el) => el.textContent.trim()).filter(Boolean).join(" ");
      }
    }
    return {
      index: idx,
      text,
      tokenIds
    };
  });
}

speechPlayer = initSpeechPlayer({
  toggleBtn: speechToggleBtn,
  panelEl: speechPlayerBar,
  playBtn: speechPlayBtn,
  modeTabsEl: speechModeTabs,
  modeChunkBtn: speechModeChunkBtn,
  modeFullBtn: speechModeFullBtn,
  rateSelect: speechRateSelect,
  pauseSelect: speechPauseSelect,
  pauseGroupEl: speechPauseGroup,
  voiceSelect: speechVoiceSelect,
  loopCheckbox: speechLoopCb,
  statusEl: speechStatusText,
  onActiveChunkChange: (chunkInfo) => {
    activeSpeechChunk = chunkInfo || null;
    applySpeechHighlight(activeSpeechChunk);
  },
  onPlayStateChange: (playing) => {
    if (!playing) {
      activeSpeechChunk = null;
      clearSpeechHighlight();
    }
  },
  onPanelOpenChange: (open) => {
    if (open && isStudyModeActive) {
      setStudyMode(false);
    }
  }
});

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

function clearCrossHighlight() {
  activeHighlightIds = [];
  activeHighlightKey = "";
  const selectors = [
    "#en-chunks .is-hl-active, #en-chunks .is-hl-related",
    "#en-tree .is-hl-active, #en-tree .is-hl-related",
    "#en-grammar-check-body .is-hl-active, #en-grammar-check-body .is-hl-related",
    "#en-tokens-body .is-hl-active, #en-tokens-body .is-hl-related"
  ].join(", ");
  document.querySelectorAll(selectors).forEach((el) => {
    el.classList.remove("is-hl-active", "is-hl-related");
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
  clearCrossHighlight();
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
        } else {
          const subBox = el.querySelector(":scope > .sub-chunks-container");
          if (subBox && subBox.classList.contains("hidden")) {
            el.classList.add("is-hl-related");
          }
        }
      } else if (kind === "group") {
        if (isSameIdList(elIds, normalized)) {
          el.classList.add("is-hl-active");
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
}

function toggleCrossHighlight(ids, sourceKey, options = {}) {
  if (isPrintPreviewMode || (isStudyModeActive && currentStudyStep < 3)) return;
  const normalized = Array.isArray(ids)
    ? Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n >= 0))).sort((a, b) => a - b)
    : [];
  if (normalized.length === 0) return;

  if (activeHighlightKey === sourceKey && isSameIdList(activeHighlightIds, normalized)) {
    clearCrossHighlight();
    return;
  }
  applyCrossHighlight(normalized, { ...options, sourceKey });
}

function initCrossHighlight() {
  const chunksContainer = document.getElementById("en-chunks");
  const treeContainer = document.getElementById("en-tree");
  const grammarBody = document.getElementById("en-grammar-check-body");
  const tokensBody = document.getElementById("en-tokens-body");

  if (chunksContainer) {
    chunksContainer.addEventListener("click", (e) => {
      if (e.target.closest(".chunk-toggle-btn")) return;
      if (isStudyModeActive && currentStudyStep === 2) {
        const topChunkBox = e.target.closest("#en-chunks > .chunk-box");
        if (topChunkBox && chunksContainer.contains(topChunkBox)) {
          topChunkBox.classList.toggle("is-study-revealed");
        }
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

  if (treeContainer) {
    treeContainer.addEventListener("click", (e) => {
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

  document.addEventListener("click", (e) => {
    if (activeHighlightIds.length === 0) return;
    if (
      e.target.closest(
        ".chunk-hl-item, .chunk-toggle-btn, .tree-hl-item, .grammar-hl-item, .token-hl-row, .zoom-controls, .ai-source-tabs, .interpretation-tabs, .collapsible-summary"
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

function sanitizeChunksForTranslation(chunks, depth = 0) {
  if (!Array.isArray(chunks) || depth > 3) {
    return [];
  }
  const result = [];
  for (const item of chunks) {
    if (!item || typeof item !== "object" || item.is_equal_sep) {
      continue;
    }
    const text = typeof item.text === "string" ? item.text.trim() : "";
    if (!text) continue;

    const entry = {
      text,
      role: typeof item.role === "string" ? item.role : "",
      display_role: typeof item.display_role === "string" ? item.display_role : ""
    };
    const nested = sanitizeChunksForTranslation(item.sub_chunks, depth + 1);
    if (nested.length > 0) {
      entry.sub_chunks = nested;
    }
    result.push(entry);
  }
  return result;
}

function getTranslationRoleClass(role) {
  const r = String(role || "").trim();
  if (!r) return "role-M";
  if (r === "VC") return "role-VC";
  if (/^S(?:\(|'|$)/.test(r)) return "role-S";
  if (/^V(?:\(|'|$)/.test(r)) return "role-V";
  if (/^O(?:\(|'|$)/.test(r)) return "role-O";
  if (/^C(?:\(|'|$)/.test(r)) return "role-C";
  if (r.startsWith("強調部分")) return "role-強調部分";
  if (r.startsWith("同格")) return "role-同格";
  if (r === "Conj") return "role-Conj";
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

function resetTranslationView() {
  abortActiveTranslation();
  currentTranslationContext = null;
  isTranslationCollapsedByUser = false;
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
  if (translationModelBadge) {
    translationModelBadge.textContent = "";
    translationModelBadge.classList.add("hidden");
  }
  if (translateBtn) {
    translateBtn.disabled = false;
    translateBtn.textContent = "日本語訳を表示";
  }
}

function renderTranslationResult(data, options = {}) {
  if (!translationBody || !translationChunksEl || !translationLiteralEl || !translationNaturalEl) {
    return;
  }

  const collapsed = Boolean(options && options.collapsed);

  translationChunksEl.innerHTML = "";
  const chunkItems = Array.isArray(data.chunk_translations) ? data.chunk_translations : [];

  chunkItems.forEach((item, idx) => {
    if (idx > 0) {
      const slash = document.createElement("span");
      slash.className = "translation-chunk-slash";
      slash.setAttribute("aria-hidden", "true");
      slash.textContent = "/";
      translationChunksEl.appendChild(slash);
    }

    const box = document.createElement("div");
    box.className = `translation-chunk-item ${getTranslationRoleClass(item.role)}`;

    const head = document.createElement("div");
    head.className = "translation-chunk-head";

    const roleSpan = document.createElement("span");
    roleSpan.className = "translation-chunk-role";
    roleSpan.textContent = item.role || "M";

    const enSpan = document.createElement("span");
    enSpan.className = "translation-chunk-en";
    enSpan.textContent = item.english || "";

    head.appendChild(roleSpan);
    head.appendChild(enSpan);

    const jaDiv = document.createElement("div");
    jaDiv.className = "translation-chunk-ja";
    jaDiv.textContent = item.japanese || "";

    box.appendChild(head);
    box.appendChild(jaDiv);
    translationChunksEl.appendChild(box);
  });

  translationLiteralEl.textContent = data.literal_translation || "";
  translationNaturalEl.textContent = data.natural_translation || "";
  translationBody.classList.remove("hidden");
  setTranslationCollapsed(collapsed);

  if (translationModelBadge) {
    const modelName = typeof data.model === "string" ? data.model.trim() : "";
    if (modelName) {
      translationModelBadge.textContent = modelName;
      translationModelBadge.classList.remove("hidden");
    } else {
      translationModelBadge.textContent = "";
      translationModelBadge.classList.add("hidden");
    }
  }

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
  const isAiView = currentAnalysisSource === "ai";
  const interpKey = viewData.key || interpretationLabel || "default";
  const pattern = viewData.pattern || "";
  const baseTranslationKey = `${interpKey}::${pattern}`;
  const translationKey = isAiView ? `ai::${baseTranslationKey}` : baseTranslationKey;
  const cacheKey = `${fullText}::${translationKey}`;

  currentTranslationContext = {
    cacheKey,
    translationKey,
    isAiView,
    text: fullText,
    pattern,
    chunks: sanitizeChunksForTranslation(displayChunks),
    interpretationLabel
  };

  if (translationModeBadge) {
    const badgeParts = [];
    if (isAiView) badgeParts.push("AI補正");
    if (interpretationLabel) badgeParts.push(interpretationLabel);
    if (badgeParts.length > 0) {
      translationModeBadge.textContent = badgeParts.join(" / ");
      translationModeBadge.classList.remove("hidden");
    } else {
      translationModeBadge.textContent = "";
      translationModeBadge.classList.add("hidden");
    }
  }

  const cached =
    translationCache.get(cacheKey) ||
    (!isAiView ? getHistoryTranslation(fullText, translationKey) : null);
  if (cached) {
    translationCache.set(cacheKey, cached);
    renderTranslationResult(cached, {
      collapsed: preserveCollapsed && isTranslationCollapsedByUser
    });
    return;
  }

  if (translationBody) translationBody.classList.add("hidden");
  setTranslationCollapsed(preserveCollapsed && isTranslationCollapsedByUser);
  if (translationToggleBtn) translationToggleBtn.classList.add("hidden");
  if (translationModelBadge) {
    translationModelBadge.textContent = "";
    translationModelBadge.classList.add("hidden");
  }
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
    if (translationModelBadge) {
      translationModelBadge.textContent = "";
      translationModelBadge.classList.add("hidden");
    }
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
      if (!ctx.isAiView) {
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

function setAiCorrectControlsDisabled(disabled) {
  [sourceBaseBtn, sourceAiBtn, treeSourceBaseBtn, treeSourceAiBtn].forEach((btn) => {
    if (btn) btn.disabled = disabled;
  });
  [aiCorrectBtn, treeAiCorrectBtn].forEach((btn) => {
    if (btn) btn.disabled = disabled;
  });
}

function updateAiCorrectionUi(options = {}) {
  const hasAi = Boolean(currentAiAnalysis);
  const isAiActive = hasAi && currentAnalysisSource === "ai";
  const animateTabs = Boolean(options && options.animateTabs);

  [aiSourceTabs, treeAiSourceTabs].forEach((tabsEl) => {
    if (tabsEl) tabsEl.classList.toggle("hidden", !hasAi);
  });
  [sourceBaseBtn, treeSourceBaseBtn].forEach((btn) => {
    if (!btn) return;
    btn.classList.toggle("active", !isAiActive);
    btn.setAttribute("aria-pressed", String(!isAiActive));
  });
  [sourceAiBtn, treeSourceAiBtn].forEach((btn) => {
    if (!btn) return;
    btn.classList.toggle("active", isAiActive);
    btn.setAttribute("aria-pressed", String(isAiActive));
  });

  if (hasAi) {
    if (animateTabs) {
      aiSourceTabPill.sync({ animate: true });
      treeAiSourceTabPill.sync({ animate: true });
    } else {
      requestAnimationFrame(() => {
        if (!currentAiAnalysis) return;
        aiSourceTabPill.sync({ animate: false });
        treeAiSourceTabPill.sync({ animate: false });
      });
    }
  } else {
    aiSourceTabPill.reset();
    treeAiSourceTabPill.reset();
  }

  if (!aiCorrectAbortController) {
    if (aiCorrectBtn) {
      aiCorrectBtn.textContent = hasAi ? "AIで再補正" : "AIで構文補正";
    }
    if (treeAiCorrectBtn) {
      treeAiCorrectBtn.textContent = hasAi ? "AIで再補正" : "AIでツリー補正";
    }
  }

  if (aiCorrectNote) {
    if (isAiActive && currentAiAnalysis.ai_correction) {
      const aiInfo = currentAiAnalysis.ai_correction;
      const changed = Boolean(aiInfo.changed);
      const count = Array.isArray(aiInfo.applied_changes)
        ? aiInfo.applied_changes.length
        : 0;

      aiCorrectNote.classList.toggle("is-no-change", !changed);
      if (aiCorrectNoteBadge) {
        aiCorrectNoteBadge.textContent = changed ? "AI補正メモ" : "AIチェック完了";
      }
      if (aiCorrectNoteCount) {
        aiCorrectNoteCount.textContent = changed ? `${count}箇所を補正` : "修正なし";
      }
      if (aiCorrectNoteModel) {
        const modelName = typeof aiInfo.model === "string" ? aiInfo.model.trim() : "";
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
          aiCorrectNoteModel.textContent = fallbackUsed
            ? `${modelName}（${fallbackLabel}）`
            : modelName;
          aiCorrectNoteModel.classList.toggle("is-fallback", fallbackUsed);
          aiCorrectNoteModel.classList.remove("hidden");
        } else {
          aiCorrectNoteModel.textContent = "";
          aiCorrectNoteModel.classList.remove("is-fallback");
          aiCorrectNoteModel.classList.add("hidden");
        }
      }
      if (aiCorrectNoteText) {
        aiCorrectNoteText.textContent = aiInfo.summary || "";
      }
      aiCorrectNote.classList.remove("hidden");
    } else {
      aiCorrectNote.classList.add("hidden");
      if (aiCorrectNoteModel) {
        aiCorrectNoteModel.textContent = "";
        aiCorrectNoteModel.classList.remove("is-fallback");
        aiCorrectNoteModel.classList.add("hidden");
      }
    }
  }
}

function resetAiCorrectionState() {
  abortActiveAiCorrection();
  currentBaseAnalysis = null;
  currentAiAnalysis = null;
  currentAnalysisSource = "base";
  currentInterpretationKey = "tough";
  clearAiCorrectError();
  setAiCorrectLoadingVisible(false);
  aiSourceTabPill.reset();
  treeAiSourceTabPill.reset();
  [aiSourceTabs, treeAiSourceTabs].forEach((tabsEl) => {
    if (tabsEl) tabsEl.classList.add("hidden");
  });
  if (aiCorrectNote) aiCorrectNote.classList.add("hidden");
  if (aiCorrectNoteModel) {
    aiCorrectNoteModel.textContent = "";
    aiCorrectNoteModel.classList.remove("is-fallback");
    aiCorrectNoteModel.classList.add("hidden");
  }
  setAiCorrectControlsDisabled(false);
  if (aiCorrectBtn) aiCorrectBtn.textContent = "AIで構文補正";
  if (treeAiCorrectBtn) treeAiCorrectBtn.textContent = "AIでツリー補正";
}

function switchAnalysisSource(targetSource) {
  if (targetSource === currentAnalysisSource) return;
  if (targetSource === "ai" && !currentAiAnalysis) return;
  if (targetSource === "base" && !currentBaseAnalysis) return;

  clearAiCorrectError();
  currentAnalysisSource = targetSource;
  updateAiCorrectionUi({ animateTabs: true });
  const targetData = targetSource === "ai" ? currentAiAnalysis : currentBaseAnalysis;
  renderEnglishAnalysisView(targetData, currentInterpretationKey, {
    preserveViewState: true
  });
}

[sourceBaseBtn, treeSourceBaseBtn].forEach((btn) => {
  if (btn) btn.addEventListener("click", () => switchAnalysisSource("base"));
});
[sourceAiBtn, treeSourceAiBtn].forEach((btn) => {
  if (btn) btn.addEventListener("click", () => switchAnalysisSource("ai"));
});

async function runAiCorrection() {
  if (!currentBaseAnalysis || !currentBaseAnalysis.text) return;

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
  if (aiCorrectBtn) aiCorrectBtn.textContent = "補正中...";
  if (treeAiCorrectBtn) treeAiCorrectBtn.textContent = "補正中...";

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

    currentAiAnalysis = data;
    currentAnalysisSource = "ai";
    aiCorrectAbortController = null;
    setAiCorrectLoadingVisible(false);
    setAiCorrectControlsDisabled(false);

    updateAiCorrectionUi();
    renderEnglishAnalysisView(currentAiAnalysis, currentInterpretationKey, {
      preserveViewState: true
    });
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
  aiCorrectBtn.addEventListener("click", runAiCorrection);
}
if (treeAiCorrectBtn) {
  treeAiCorrectBtn.addEventListener("click", runAiCorrection);
}

// 4. 分析リクエストの送信
analyzeBtn.addEventListener("click", async () => {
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

  if (speechPlayer) speechPlayer.stop();
  setPrintPreviewMode(false);
  clearCrossHighlight();
  currentRenderedText = "";
  currentRenderedInterpretationLabel = "";
  if (printViewBtn) printViewBtn.disabled = true;
  enResult.classList.add("hidden");
  resetTranslationView();
  resetAiCorrectionState();
  loadingBox.classList.remove("hidden");
  analyzeBtn.disabled = true;

  try {
    // スペルチェックとAPI解析を並行実行
    const spellPromise = checkEnglishSpelling(text);

    const response = await fetch(`${API_BASE_URL}/analyze/english`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ text })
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

    if (spellWarnings.length > 0) {
      showWarning(`スペルミスの可能性がある単語が含まれています: ${spellWarnings.join(" / ")}`);
    }

    // 通信成功時はステータスをオンラインに更新し、検索履歴へ保存
    serverStatus.className = "status-badge online";
    statusText.textContent = "サーバー準備完了";
    addSearchHistory(text);

    renderEnglishResult(data);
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
    const subContainer = box.querySelector(":scope > .sub-chunks-container");
    if (!subContainer || subContainer.classList.contains("hidden")) return;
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
      const subContainer = box.querySelector(":scope > .sub-chunks-container");
      const toggleBtn = box.querySelector(":scope > .chunk-nested-header .chunk-toggle-btn");
      if (subContainer) subContainer.classList.remove("hidden");
      if (toggleBtn) {
        toggleBtn.textContent = "閉じる ▲";
        toggleBtn.setAttribute("aria-expanded", "true");
      }
    }
  });
}

// 5. 英文分析結果の描画（単一解釈の描画と、両義ケースのタブ切り替え）
function renderEnglishInterpretation(viewData, fullText, interpretationLabel = "", options = {}) {
  const preserveViewState = Boolean(options && options.preserveViewState);
  const chunksContainer = document.getElementById("en-chunks");
  const treeContainer = document.getElementById("en-tree");

  const savedExpandedChunks = preserveViewState
    ? captureExpandedChunkStates(chunksContainer)
    : [];
  const savedHighlightIds = preserveViewState ? [...activeHighlightIds] : [];
  const savedHighlightKey = preserveViewState ? activeHighlightKey : "";
  const savedTreeZoom = currentTreeZoom;
  const savedScrollLeft = preserveViewState && treeContainer ? treeContainer.scrollLeft : 0;
  const savedScrollTop = preserveViewState && treeContainer ? treeContainer.scrollTop : 0;

  currentRenderedText = fullText || "";
  currentRenderedInterpretationLabel = interpretationLabel || "";
  if (printViewBtn) {
    printViewBtn.disabled = !currentRenderedText;
  }
  updatePrintSummaryHeader();
  if (studyPlainSentence) {
    studyPlainSentence.textContent = currentRenderedText;
  }

  const clonedChunks = JSON.parse(JSON.stringify(viewData.chunks || []));
  const clonedTokens = JSON.parse(JSON.stringify(viewData.tokens || []));

  document.getElementById("en-pattern").textContent = viewData.pattern;

  // ⑤ 形式主語・真主語・形式目的語・真目的語の()付き表記および関係詞表記の適用
  annotateSpecialRolesAndRelatives(clonedChunks, clonedTokens, fullText);

  // チャンクの描画（並列動詞句・並列句も入れ子構造に変換し、本文の核となるSVOC以外は階層ごとのグレーで表示）
  const displayChunks = buildDisplayChunksHierarchy(clonedChunks, clonedTokens, true);
  renderChunks(chunksContainer, displayChunks, clonedTokens);
  if (preserveViewState) {
    restoreExpandedChunkStates(chunksContainer, savedExpandedChunks);
  }

  // 音声読み上げプレイヤーへ現在の英文・トップレベルチャンクを同期
  if (speechPlayer) {
    speechPlayer.setContent(fullText, extractSpeechChunks(chunksContainer, displayChunks));
  }

  // 日本語訳エリアを現在の解釈・チャンク構造へ連動（キャッシュ済みなら即表示・折りたたみ状態を維持）
  prepareTranslationForInterpretation(viewData, fullText, displayChunks, interpretationLabel, {
    preserveCollapsed: preserveViewState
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
    } else {
      clearCrossHighlight();
    }
  } else {
    clearCrossHighlight();
    fitTreeToContainer();
  }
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
          renderEnglishInterpretation(item, data.text, interpLabel, {
            preserveViewState: true
          });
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

function renderEnglishResult(data) {
  currentBaseAnalysis = data;
  currentAiAnalysis = null;
  currentAnalysisSource = "base";
  currentInterpretationKey = "tough";
  clearAiCorrectError();
  updateAiCorrectionUi();
  renderEnglishAnalysisView(data);
  if (studyAutoStartCb && studyAutoStartCb.checked) {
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