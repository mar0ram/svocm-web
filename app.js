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

// ★ここにRenderで発行されたURLを設定してください（末尾の / は不要）
const API_BASE_URL = "https://svocm-api.onrender.com";

// DOM要素の取得
const authModal = document.getElementById("auth-modal");
const passwordInput = document.getElementById("password-input");
const authError = document.getElementById("auth-error");
const authLoading = document.getElementById("auth-loading");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");

const serverStatus = document.getElementById("server-status");
const statusText = document.getElementById("status-text");

const inputText = document.getElementById("input-text");
const clearBtn = document.getElementById("clear-btn");
const analyzeBtn = document.getElementById("analyze-btn");
const historyBtn = document.getElementById("history-btn");

const treeCard = document.getElementById("en-tree-card");
const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const zoomFitBtn = document.getElementById("zoom-fit-btn");
const zoomResetBtn = document.getElementById("zoom-reset-btn");
const zoomLevelText = document.getElementById("zoom-level-text");
const treeFullscreenBtn = document.getElementById("tree-fullscreen-btn");

let currentTreeZoom = 1.0;
let baseTreeWidth = 520;
let baseTreeHeight = 300;
let isTreeFullscreen = false;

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

logoutBtn.addEventListener("click", () => {
  sessionStorage.removeItem("svocm_api_token");
  passwordInput.value = "";
  authModal.classList.remove("hidden");
});

// クリアボタンの処理
if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    setTreeFullscreen(false);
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

// 統語ツリーの拡大・縮小処理
function applyTreeZoom(zoomValue) {
  currentTreeZoom = Math.min(Math.max(zoomValue, 0.1), 2.5);
  const svgEl = document.querySelector("#en-tree svg");
  if (svgEl) {
    svgEl.setAttribute("width", Math.round(baseTreeWidth * currentTreeZoom));
    svgEl.setAttribute("height", Math.round(baseTreeHeight * currentTreeZoom));
  }
  if (zoomLevelText) {
    zoomLevelText.textContent = `${Math.round(currentTreeZoom * 100)}%`;
  }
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
  zoomInBtn.addEventListener("click", () => applyTreeZoom(currentTreeZoom + 0.15));
}
if (zoomOutBtn) {
  zoomOutBtn.addEventListener("click", () => applyTreeZoom(currentTreeZoom - 0.15));
}
if (zoomResetBtn) {
  zoomResetBtn.addEventListener("click", () => applyTreeZoom(1.0));
}
if (zoomFitBtn) {
  zoomFitBtn.addEventListener("click", () => fitTreeToContainer());
}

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
  if (e.key === "Escape" && isTreeFullscreen) {
    setTreeFullscreen(false);
  }
});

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

function renderTranslationResult(data) {
  if (!translationBody || !translationChunksEl || !translationLiteralEl || !translationNaturalEl) {
    return;
  }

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
  setTranslationCollapsed(false);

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
}

function prepareTranslationForInterpretation(viewData, fullText, displayChunks, interpretationLabel = "") {
  abortActiveTranslation();
  clearTranslationError();
  if (translationLoading) translationLoading.classList.add("hidden");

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
    renderTranslationResult(cached);
    return;
  }

  if (translationBody) translationBody.classList.add("hidden");
  setTranslationCollapsed(false);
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

function updateAiCorrectionUi() {
  const hasAi = Boolean(currentAiAnalysis);
  const isAiActive = hasAi && currentAnalysisSource === "ai";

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
  updateAiCorrectionUi();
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
  const savedTreeZoom = currentTreeZoom;
  const savedScrollLeft = preserveViewState && treeContainer ? treeContainer.scrollLeft : 0;
  const savedScrollTop = preserveViewState && treeContainer ? treeContainer.scrollTop : 0;

  const clonedChunks = JSON.parse(JSON.stringify(viewData.chunks || []));
  const clonedTokens = JSON.parse(JSON.stringify(viewData.tokens || []));

  document.getElementById("en-pattern").textContent = viewData.pattern;

  // ⑤ 形式主語・真主語・形式目的語・真目的語の()付き表記および関係詞表記の適用
  annotateSpecialRolesAndRelatives(clonedChunks, clonedTokens, fullText);

  // チャンクの描画（並列動詞句・並列句も入れ子構造に変換し、本文の核となるSVOC以外は階層ごとのグレーで表示）
  const displayChunks = buildDisplayChunksHierarchy(clonedChunks, clonedTokens, true);
  renderChunks(chunksContainer, displayChunks);
  if (preserveViewState) {
    restoreExpandedChunkStates(chunksContainer, savedExpandedChunks);
  }

  // 日本語訳エリアを現在の解釈・チャンク構造へ連動（キャッシュ済みなら即表示）
  prepareTranslationForInterpretation(viewData, fullText, displayChunks, interpretationLabel);

  // 文法網羅チェッカー（13項目）の描画
  renderGrammarCheckTable(
    document.getElementById("en-grammar-check-body"),
    viewData.grammar_check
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
  } else {
    fitTreeToContainer();
  }
}

function renderEnglishAnalysisView(data, preferredKey = null, options = {}) {
  const interpretations = Array.isArray(data.interpretations) ? data.interpretations : [];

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
          btnGroup.querySelectorAll(".interpretation-tab-btn").forEach((b, bIdx) => {
            const isActive = bIdx === idx;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
          });
          currentInterpretationKey = item.key || "tough";
          renderEnglishInterpretation(item, data.text, interpLabel, {
            preserveViewState: true
          });
        });
        btnGroup.appendChild(btn);
      });

      interpretationTabs.appendChild(btnGroup);
      interpretationTabs.classList.remove("hidden");
      const initialItem = interpretations[initialIdx];
      currentInterpretationKey = initialItem.key || "tough";
      const initialLabel = initialItem.label || initialItem.key || `解釈${initialIdx + 1}`;
      renderEnglishInterpretation(initialItem, data.text, initialLabel, options);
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