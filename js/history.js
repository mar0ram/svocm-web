const HISTORY_STORAGE_KEY = "svocm_search_history_v1";
const MAX_HISTORY_ITEMS = 50;
const HISTORY_PAGE_SIZE = 25;

// 保存日時を読みやすい形式 (YYYY/MM/DD HH:MM) に整形
function formatSavedAt(timestamp) {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return "";
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}/${mm}/${dd} ${hh}:${mi}`;
}

// localStorage から検索履歴を読み込む
export function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.text === "string" && item.text.trim().length > 0)
      .slice(0, MAX_HISTORY_ITEMS);
  } catch (_) {
    return [];
  }
}

// localStorage へ検索履歴を保存する
function saveSearchHistory(items) {
  const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch (_) {
    // ストレージ容量超過時は古い履歴の翻訳データから順に削減して再保存を試みる
    const fallback = trimmed.map((item) => ({ ...item }));
    for (let i = fallback.length - 1; i >= 0; i--) {
      if (!fallback[i].translations) continue;
      delete fallback[i].translations;
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(fallback));
        return;
      } catch (__) {
        // 次の古い履歴からさらに削減
      }
    }
  }
}

function sanitizeTranslationTokenIds(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set();
  const out = [];
  rawIds.forEach((val) => {
    if (Number.isInteger(val) && val >= 0 && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  });
  out.sort((a, b) => a - b);
  return out;
}

function sanitizeTranslationChunkList(rawList, isTop = true, depth = 0) {
  if (!Array.isArray(rawList) || depth > 4) return [];
  const result = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const entry = {
      role: typeof item.role === "string" ? item.role : "M",
      english: typeof item.english === "string" ? item.english : "",
      japanese: typeof item.japanese === "string" ? item.japanese : ""
    };
    if (isTop) {
      entry.index = typeof item.index === "number" ? item.index : idx;
    }
    if (Number.isInteger(item.id) && item.id >= 0) {
      entry.id = item.id;
    }
    const tokenIds = sanitizeTranslationTokenIds(item.token_ids);
    if (tokenIds.length > 0) {
      entry.token_ids = tokenIds;
    }
    const subChunks = sanitizeTranslationChunkList(item.sub_chunks, false, depth + 1);
    if (subChunks.length > 0) {
      entry.sub_chunks = subChunks;
    }
    result.push(entry);
  });
  return result;
}

function sanitizeTranslationPayload(data) {
  if (!data || typeof data !== "object") return null;
  const chunkTranslations = sanitizeTranslationChunkList(data.chunk_translations, true, 0);
  const literal = typeof data.literal_translation === "string" ? data.literal_translation : "";
  const natural = typeof data.natural_translation === "string" ? data.natural_translation : "";
  if (!literal && !natural && chunkTranslations.length === 0) return null;

  return {
    chunk_translations: chunkTranslations,
    literal_translation: literal,
    natural_translation: natural,
    model: typeof data.model === "string" ? data.model : ""
  };
}

// 英文を履歴の先頭に追加する（同一英文は重複させず保存済み日本語訳を引き継いで先頭へ移動・最大50件）
export function addSearchHistory(text) {
  const cleanText = String(text || "").trim();
  if (!cleanText) return loadSearchHistory();

  const existingList = loadSearchHistory();
  const existingItem = existingList.find((item) => item.text === cleanText);
  const current = existingList.filter((item) => item.text !== cleanText);
  const newItem = {
    id: existingItem && existingItem.id
      ? existingItem.id
      : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    text: cleanText,
    savedAt: Date.now()
  };
  if (
    existingItem &&
    existingItem.translations &&
    typeof existingItem.translations === "object"
  ) {
    newItem.translations = existingItem.translations;
  }
  const updated = [newItem, ...current].slice(0, MAX_HISTORY_ITEMS);
  saveSearchHistory(updated);
  return updated;
}

// 履歴内の該当英文に日本語訳（解釈・文型キー別）を紐づけて保存する
export function saveHistoryTranslation(text, translationKey, translationData) {
  const cleanText = String(text || "").trim();
  const key = String(translationKey || "").trim();
  const sanitized = sanitizeTranslationPayload(translationData);
  if (!cleanText || !key || !sanitized) return;

  const items = loadSearchHistory();
  const targetIndex = items.findIndex((item) => item.text === cleanText);

  if (targetIndex >= 0) {
    const target = items[targetIndex];
    const nextTranslations =
      target.translations && typeof target.translations === "object"
        ? { ...target.translations, [key]: sanitized }
        : { [key]: sanitized };
    items[targetIndex] = { ...target, translations: nextTranslations };
    saveSearchHistory(items);
    return;
  }

  const newItem = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    text: cleanText,
    savedAt: Date.now(),
    translations: { [key]: sanitized }
  };
  saveSearchHistory([newItem, ...items].slice(0, MAX_HISTORY_ITEMS));
}

// 履歴に保存されている日本語訳を取得する
export function getHistoryTranslation(text, translationKey) {
  const cleanText = String(text || "").trim();
  const key = String(translationKey || "").trim();
  if (!cleanText || !key) return null;

  const items = loadSearchHistory();
  const target = items.find((item) => item.text === cleanText);
  if (!target || !target.translations || typeof target.translations !== "object") {
    return null;
  }
  return target.translations[key] || null;
}

// 指定IDの履歴を1件削除する
function removeSearchHistoryById(id) {
  const updated = loadSearchHistory().filter((item) => item.id !== id);
  saveSearchHistory(updated);
  return updated;
}

// 履歴をすべて削除する
function clearAllSearchHistory() {
  saveSearchHistory([]);
  return [];
}

// 履歴ポップアップおよび削除確認ダイアログの初期化
export function initHistoryModal({ openBtn, onSelect }) {
  const historyModal = document.getElementById("history-modal");
  const historyBody = historyModal ? historyModal.querySelector(".history-modal-body") : null;
  const historyCount = document.getElementById("history-count");
  const historyList = document.getElementById("history-list");
  const paginationEl = document.getElementById("history-pagination");
  const prevPageBtn = document.getElementById("history-prev-btn");
  const pageInfoEl = document.getElementById("history-page-info");
  const nextPageBtn = document.getElementById("history-next-btn");
  const clearAllBtn = document.getElementById("history-clear-all-btn");
  const closeBtn = document.getElementById("history-close-btn");

  const confirmModal = document.getElementById("history-confirm-modal");
  const confirmTitle = document.getElementById("history-confirm-title");
  const confirmMessage = document.getElementById("history-confirm-message");
  const confirmPreview = document.getElementById("history-confirm-preview");
  const confirmCancelBtn = document.getElementById("history-confirm-cancel-btn");
  const confirmOkBtn = document.getElementById("history-confirm-ok-btn");

  if (!historyModal || !historyList) {
    return {
      open: () => { },
      close: () => { },
      refresh: () => {  }
    };
  }

  let pendingConfirmAction = null;
  let currentPage = 1;

  function syncBodyScrollLock() {
    const isHistoryOpen = !historyModal.classList.contains("hidden");
    const isConfirmOpen = Boolean(confirmModal && !confirmModal.classList.contains("hidden"));
    document.body.classList.toggle("modal-open", isHistoryOpen || isConfirmOpen);
  }

  function closeConfirmDialog() {
    pendingConfirmAction = null;
    if (confirmModal) {
      confirmModal.classList.add("hidden");
    }
    syncBodyScrollLock();
  }

  function openConfirmDialog({ title, message, previewText = "", okLabel = "削除する", onConfirm }) {
    if (!confirmModal) {
      if (typeof onConfirm === "function") onConfirm();
      return;
    }
    if (confirmTitle) confirmTitle.textContent = title;
    if (confirmMessage) confirmMessage.textContent = message;
    if (confirmPreview) {
      if (previewText) {
        confirmPreview.textContent = previewText;
        confirmPreview.classList.remove("hidden");
      } else {
        confirmPreview.textContent = "";
        confirmPreview.classList.add("hidden");
      }
    }
    if (confirmOkBtn) confirmOkBtn.textContent = okLabel;
    pendingConfirmAction = onConfirm;
    confirmModal.classList.remove("hidden");
    syncBodyScrollLock();
  }

  function renderHistoryList() {
    const items = loadSearchHistory();
    const totalPages = Math.max(1, Math.ceil(items.length / HISTORY_PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    if (historyCount) {
      historyCount.textContent = `${items.length} / ${MAX_HISTORY_ITEMS}件`;
    }
    if (clearAllBtn) {
      clearAllBtn.disabled = items.length === 0;
    }
    if (paginationEl) {
      paginationEl.classList.toggle("hidden", totalPages <= 1);
    }
    if (pageInfoEl) {
      pageInfoEl.textContent = `${currentPage} / ${totalPages} ページ`;
    }
    if (prevPageBtn) {
      prevPageBtn.disabled = currentPage <= 1;
    }
    if (nextPageBtn) {
      nextPageBtn.disabled = currentPage >= totalPages;
    }

    historyList.innerHTML = "";
    if (items.length === 0) {
      const emptyEl = document.createElement("li");
      emptyEl.className = "history-empty";
      emptyEl.textContent = "保存されている検索履歴はありません。";
      historyList.appendChild(emptyEl);
      return;
    }

    const startIndex = (currentPage - 1) * HISTORY_PAGE_SIZE;
    const pageItems = items.slice(startIndex, startIndex + HISTORY_PAGE_SIZE);

    pageItems.forEach((item) => {
      const li = document.createElement("li");
      li.className = "history-item";

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "history-item-select";

      const textSpan = document.createElement("span");
      textSpan.className = "history-item-text";
      textSpan.textContent = item.text;
      selectBtn.appendChild(textSpan);

      const dateStr = formatSavedAt(item.savedAt);
      if (dateStr) {
        const metaSpan = document.createElement("span");
        metaSpan.className = "history-item-date";
        metaSpan.textContent = dateStr;
        selectBtn.appendChild(metaSpan);
      }

      selectBtn.addEventListener("click", () => {
        closeHistoryModal();
        if (typeof onSelect === "function") {
          onSelect(item.text);
        }
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "history-item-delete";
      deleteBtn.title = "この履歴を削除";
      deleteBtn.setAttribute("aria-label", "この履歴を削除");
      deleteBtn.textContent = "削除";
      deleteBtn.addEventListener("click", () => {
        openConfirmDialog({
          title: "履歴を削除",
          message: "この検索履歴を削除してもよろしいですか？",
          previewText: item.text,
          okLabel: "削除する",
          onConfirm: () => {
            removeSearchHistoryById(item.id);
            renderHistoryList();
          }
        });
      });

      li.appendChild(selectBtn);
      li.appendChild(deleteBtn);
      historyList.appendChild(li);
    });
  }

  function openHistoryModal() {
    currentPage = 1;
    renderHistoryList();
    if (historyBody) historyBody.scrollTop = 0;
    historyModal.classList.remove("hidden");
    syncBodyScrollLock();
  }

  function closeHistoryModal() {
    closeConfirmDialog();
    historyModal.classList.add("hidden");
    syncBodyScrollLock();
  }

  if (openBtn) {
    openBtn.addEventListener("click", openHistoryModal);
  }
  if (closeBtn) {
    closeBtn.addEventListener("click", closeHistoryModal);
  }
  if (prevPageBtn) {
    prevPageBtn.addEventListener("click", () => {
      if (currentPage <= 1) return;
      currentPage -= 1;
      renderHistoryList();
      if (historyBody) historyBody.scrollTop = 0;
    });
  }
  if (nextPageBtn) {
    nextPageBtn.addEventListener("click", () => {
      currentPage += 1;
      renderHistoryList();
      if (historyBody) historyBody.scrollTop = 0;
    });
  }
  if (clearAllBtn) {
    clearAllBtn.addEventListener("click", () => {
      const count = loadSearchHistory().length;
      if (count === 0) return;
      openConfirmDialog({
        title: "すべての履歴を削除",
        message: `保存されている検索履歴（${count}件）をすべて削除してもよろしいですか？`,
        okLabel: "すべて削除",
        onConfirm: () => {
          clearAllSearchHistory();
          renderHistoryList();
        }
      });
    });
  }

  // オーバーレイ背景クリックで閉じる
  historyModal.addEventListener("click", (e) => {
    if (e.target === historyModal) {
      closeHistoryModal();
    }
  });

  if (confirmModal) {
    confirmModal.addEventListener("click", (e) => {
      if (e.target === confirmModal) {
        closeConfirmDialog();
      }
    });
  }
  if (confirmCancelBtn) {
    confirmCancelBtn.addEventListener("click", closeConfirmDialog);
  }
  if (confirmOkBtn) {
    confirmOkBtn.addEventListener("click", () => {
      const action = pendingConfirmAction;
      closeConfirmDialog();
      if (typeof action === "function") {
        action();
      }
    });
  }

  // Escキーで最前面のポップアップを閉じる
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (confirmModal && !confirmModal.classList.contains("hidden")) {
      closeConfirmDialog();
    } else if (!historyModal.classList.contains("hidden")) {
      closeHistoryModal();
    }
  });

  return {
    open: openHistoryModal,
    close: closeHistoryModal,
    refresh: renderHistoryList
  };
}