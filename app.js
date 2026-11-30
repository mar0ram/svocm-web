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

const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const zoomFitBtn = document.getElementById("zoom-fit-btn");
const zoomResetBtn = document.getElementById("zoom-reset-btn");
const zoomLevelText = document.getElementById("zoom-level-text");

let currentTreeZoom = 1.0;
let baseTreeWidth = 520;
let baseTreeHeight = 300;

const errorBox = document.getElementById("error-box");
const warningBox = document.getElementById("warning-box");
const loadingBox = document.getElementById("loading");
const enResult = document.getElementById("en-result");
const interpretationTabs = document.getElementById("en-interpretation-tabs");

const translationModeBadge = document.getElementById("en-translation-mode-badge");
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
    inputText.value = "";
    errorBox.classList.add("hidden");
    if (warningBox) warningBox.classList.add("hidden");
    enResult.classList.add("hidden");
    resetTranslationView();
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

  const interpKey = viewData.key || interpretationLabel || "default";
  const pattern = viewData.pattern || "";
  const translationKey = `${interpKey}::${pattern}`;
  const cacheKey = `${fullText}::${translationKey}`;

  currentTranslationContext = {
    cacheKey,
    translationKey,
    text: fullText,
    pattern,
    chunks: sanitizeChunksForTranslation(displayChunks),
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
    getHistoryTranslation(fullText, translationKey);
  if (cached) {
    translationCache.set(cacheKey, cached);
    renderTranslationResult(cached);
    return;
  }

  if (translationBody) translationBody.classList.add("hidden");
  setTranslationCollapsed(false);
  if (translationToggleBtn) translationToggleBtn.classList.add("hidden");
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
      saveHistoryTranslation(ctx.text, ctx.translationKey, data);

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

// 5. 英文分析結果の描画（単一解釈の描画と、両義ケースのタブ切り替え）
function renderEnglishInterpretation(viewData, fullText, interpretationLabel = "") {
  const clonedChunks = JSON.parse(JSON.stringify(viewData.chunks || []));
  const clonedTokens = JSON.parse(JSON.stringify(viewData.tokens || []));

  document.getElementById("en-pattern").textContent = viewData.pattern;

  // ⑤ 形式主語・真主語・形式目的語・真目的語の()付き表記および関係詞表記の適用
  annotateSpecialRolesAndRelatives(clonedChunks, clonedTokens, fullText);

  // チャンクの描画（並列動詞句・並列句も入れ子構造に変換し、本文の核となるSVOC以外は階層ごとのグレーで表示）
  const displayChunks = buildDisplayChunksHierarchy(clonedChunks, clonedTokens, true);
  renderChunks(document.getElementById("en-chunks"), displayChunks);

  // 日本語訳エリアを現在の解釈・チャンク構造へ連動（キャッシュ済みなら即表示）
  prepareTranslationForInterpretation(viewData, fullText, displayChunks, interpretationLabel);

  // 文法網羅チェッカー（13項目）の描画
  renderGrammarCheckTable(
    document.getElementById("en-grammar-check-body"),
    viewData.grammar_check
  );

  // トークン一覧テーブルの描画
  renderTokensTable(document.getElementById("en-tokens-body"), clonedTokens);

  // ③ 結果セクションを表示状態にしてから統語ツリーを描画し、全体が範囲にちょうど収まる倍率を初期適用する
  enResult.classList.remove("hidden");

  const treeContainer = document.getElementById("en-tree");
  const treeResult = buildHierarchicalTreeSvg(clonedTokens, clonedChunks);
  treeContainer.innerHTML = treeResult.svg;
  baseTreeWidth = treeResult.width;
  baseTreeHeight = treeResult.height;
  fitTreeToContainer();
}

function renderEnglishResult(data) {
  const interpretations = Array.isArray(data.interpretations) ? data.interpretations : [];

  if (interpretationTabs) {
    interpretationTabs.innerHTML = "";
    if (interpretations.length >= 2) {
      const labelSpan = document.createElement("span");
      labelSpan.className = "interpretation-label";
      labelSpan.textContent = "解釈の切替";
      interpretationTabs.appendChild(labelSpan);

      const btnGroup = document.createElement("div");
      btnGroup.className = "interpretation-btn-group";

      interpretations.forEach((item, idx) => {
        const interpLabel = item.label || item.key || `解釈${idx + 1}`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `interpretation-tab-btn${idx === 0 ? " active" : ""}`;
        btn.textContent = interpLabel;
        btn.setAttribute("aria-pressed", String(idx === 0));
        btn.addEventListener("click", () => {
          btnGroup.querySelectorAll(".interpretation-tab-btn").forEach((b, bIdx) => {
            const isActive = bIdx === idx;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
          });
          renderEnglishInterpretation(item, data.text, interpLabel);
        });
        btnGroup.appendChild(btn);
      });

      interpretationTabs.appendChild(btnGroup);
      interpretationTabs.classList.remove("hidden");
      const firstLabel = interpretations[0].label || interpretations[0].key || "解釈1";
      renderEnglishInterpretation(interpretations[0], data.text, firstLabel);
      return;
    }
    interpretationTabs.classList.add("hidden");
  }

  renderEnglishInterpretation(data, data.text, "");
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