// 複数文（パラグラフ）の1文ずつ切替ナビゲーション・論理マーカー・全文プレビュー・パラグラフ音声シークバー
import {
  DISCOURSE_CATEGORIES,
  findDiscourseMarkers,
  appendHighlightedSentenceNodes
} from "./discourse_markers.js";
import { extractGrammarTags } from "./example_book.js";
import { initSpeechPlayer } from "./speech_player.js";
import { createSlidingTabPill } from "./tab_pill.js";
import {
  buildEditActionOrder,
  buildEditStateFromParagraphCacheEntry,
  cloneActionOrderList,
  cloneChunkOpsList,
  cloneOverrideList,
  stripBatchIdsFromChunkOps,
  stripBatchIdsFromOverrides
} from "./edit_mode.js";

const DISCOURSE_MARKER_STORAGE_KEY = "svocm_paragraph_discourse_markers";
const DISCOURSE_CATEGORY_ORDER = ["contrast", "cause", "example", "addition", "summary"];
const PARAGRAPH_SEEK_GAP_PX = 5;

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

export function initParagraphNav({
  apiBaseUrl = "",
  paragraphNavBar = null,
  paragraphPositionBadge = null,
  paragraphPreviewToggleBtn = null,
  paragraphPrevBtn = null,
  paragraphNextBtn = null,
  paragraphSentenceTabs = null,
  paragraphPreviewBox = null,
  paragraphPreviewContent = null,
  paragraphMarkerToggleBtn = null,
  paragraphMarkerLegend = null,
  paragraphMarkerLegendCollapse = null,
  paragraphSpeechToggleBtn = null,
  paragraphSpeechBar = null,
  paragraphSpeechPlayBtn = null,
  paragraphSpeechStopBtn = null,
  paragraphSpeechSeekBar = null,
  paragraphSpeechSeekSegments = null,
  paragraphSpeechSeekNotches = null,
  paragraphSpeechSeekThumb = null,
  paragraphSpeechSeekTooltip = null,
  paragraphSpeechSettingsToggleBtn = null,
  paragraphSpeechSettingsCollapse = null,
  paragraphSpeechRateSelect = null,
  paragraphSpeechVoiceSelect = null,
  paragraphSpeechLoopCb = null,
  setSmoothCollapseOpen = () => {},
  triggerNavPressAnim = () => {},
  setParagraphToolDockOpen = () => {},
  syncToolDockActiveBadges = () => {},
  getAuthToken = () => "",
  onAuthError = () => {},
  onServerOnline = () => {},
  onError = () => {},
  onBeforeSentenceSwitch = () => {},
  onApplyCachedSentence = () => {},
  getCurrentSentenceState = () => null,
  getCurrentEditSnapshot = () => null,
  getCurrentRenderedGrammarCheck = () => [],
  onSyncExampleBook = () => {},
  onSyncCorefHighlights = () => {},
  handlePreviewCorefClick = () => false,
  onStopSingleSpeech = () => {},
  onCloseSingleSpeechPanel = () => {}
} = {}) {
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
  let currentParagraphIndex = 0;
  let loadedParagraphIndex = -1;
  let paragraphSessionId = 0;
  let isParagraphPreviewOpen = false;
  let isParagraphMarkersEnabled = true;
  let paragraphAnalyzeAbortController = null;
  const paragraphAnalysisCache = new Map();
  const paragraphSavedEditsMap = new Map();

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
      if (
        paragraphSentences.length < 2 ||
        paragraphSpeechSeekBar.classList.contains("is-disabled")
      ) {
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
    apiBaseUrl,
    segmentUnit: "sentence",
    fixedPauseMs: 350,
    getAuthToken,
    onAuthRequired: onAuthError,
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
      if (playing) {
        onStopSingleSpeech();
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
        onCloseSingleSpeechPanel();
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
    onSyncCorefHighlights();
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
    onSyncCorefHighlights();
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
    const state = getCurrentSentenceState();
    if (!state || !state.baseAnalysis) return;

    paragraphAnalysisCache.set(loadedParagraphIndex, {
      originalBaseAnalysis: state.originalBaseAnalysis,
      baseAnalysis: state.baseAnalysis,
      aiAnalysis: state.aiAnalysis,
      baseType: state.baseType,
      baseOverrides: cloneOverrideList(state.baseOverrides),
      manualOverrides: cloneOverrideList(state.overrides),
      chunkOps: cloneChunkOpsList(state.chunkOps),
      actionOrder: cloneActionOrderList(state.actionOrder),
      chunkAnalysisSource: state.chunkAnalysisSource,
      treeAnalysisSource: state.treeAnalysisSource,
      interpretationKey: state.interpretationKey
    });
    updateParagraphPreviewSentence(loadedParagraphIndex);
    onSyncExampleBook();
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
      paragraphSpeechPlayer.stop();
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
            if (handlePreviewCorefClick(e)) {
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
    loadedParagraphIndex = index;
    onApplyCachedSentence(entry, index);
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
    onBeforeSentenceSwitch();

    currentParagraphIndex = targetIndex;

    const cached = paragraphAnalysisCache.get(targetIndex);
    if (cached) {
      updateParagraphNavUi({ animate, loading: false });
      applyCachedParagraphSentence(cached, targetIndex);
      return;
    }

    const token = getAuthToken();
    if (!token) {
      currentParagraphIndex = loadedParagraphIndex >= 0 ? loadedParagraphIndex : 0;
      updateParagraphNavUi({ animate: false, loading: false });
      onAuthError();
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

      const response = await fetch(`${apiBaseUrl}/analyze/english`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(reqBody),
        signal: controller.signal
      });

      if (response.status === 401 || response.status === 403) {
        onAuthError();
        throw new Error("パスワードが正しくありません。再度入力してください。");
      }

      if (!response.ok) {
        throw new Error(`通信エラーが発生しました (Status: ${response.status})`);
      }

      const data = await response.json();
      if (activeSession !== paragraphSessionId || currentParagraphIndex !== targetIndex) {
        return;
      }

      onServerOnline();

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
        onError(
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
          triggerNavPressAnim(paragraphPrevBtn);
          selectParagraphSentence(currentParagraphIndex - 1, { animate: true });
        }
      });
    }

    if (paragraphNextBtn) {
      paragraphNextBtn.addEventListener("click", () => {
        if (currentParagraphIndex < paragraphSentences.length - 1) {
          triggerNavPressAnim(paragraphNextBtn);
          selectParagraphSentence(currentParagraphIndex + 1, { animate: true });
        }
      });
    }

    if (paragraphPreviewToggleBtn) {
      paragraphPreviewToggleBtn.addEventListener("click", () => {
        triggerNavPressAnim(paragraphPreviewToggleBtn);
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

  function buildParagraphEditsSnapshot() {
    if (paragraphSentences.length < 2) return null;
    const out = {};
    for (let i = 0; i < paragraphSentences.length; i++) {
      let state = null;
      if (i === loadedParagraphIndex) {
        state = getCurrentEditSnapshot();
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

  function buildExampleEntry() {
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

    extractGrammarTags(getCurrentRenderedGrammarCheck()).forEach((tag) => tagSet.add(tag));

    return {
      text: fullText,
      pattern: `パラグラフ（${paragraphSentences.length}文）`,
      tags: Array.from(tagSet),
      paragraphEdits: buildParagraphEditsSnapshot()
    };
  }

  function loadSavedEdits(paragraphEdits, sentenceCount) {
    if (!paragraphEdits || typeof paragraphEdits !== "object") return;
    Object.keys(paragraphEdits).forEach((k) => {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx < sentenceCount) {
        paragraphSavedEditsMap.set(idx, paragraphEdits[k]);
      }
    });
  }

  function startSession({ sentences, blocks, fullText, firstData, firstEditState = null }) {
    paragraphSentences = sentences;
    paragraphBlocks = blocks;
    currentParagraphFullText = fullText;
    currentParagraphIndex = 0;
    loadedParagraphIndex = 0;
    const fBaseOv = firstEditState ? cloneOverrideList(firstEditState.baseOverrides) : [];
    const fManualOv = firstEditState ? cloneOverrideList(firstEditState.overrides) : [];
    const fChunkOps = firstEditState ? cloneChunkOpsList(firstEditState.chunkOps) : [];
    paragraphAnalysisCache.set(0, {
      originalBaseAnalysis: firstEditState ? null : firstData,
      baseAnalysis: firstData,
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
    paragraphSpeechSentenceWords = sentences.map((sentence, idx) =>
      buildParagraphSentenceWords(sentence, idx)
    );
    if (paragraphSpeechPlayer) {
      const paraSegments = sentences.map((sentence, idx) => {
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
        sentences,
        paragraphSpeechSentenceWords
      );
      paragraphSpeechPlayer.setContent(
        sentences.join(" "),
        paraSegments,
        allParaWords
      );
    }
    renderParagraphNavTabsAndPreview();
    if (paragraphNavBar) paragraphNavBar.classList.remove("hidden");
  }

  function closeSpeechPanel() {
    if (paragraphSpeechPlayer && paragraphSpeechPlayer.isPanelOpen()) {
      paragraphSpeechPlayer.setPanelOpen(false, { silent: true });
      isParagraphSpeechPanelOpen = false;
      isParagraphSpeechPlaybackActive = false;
      setParagraphSpeechSettingsOpen(false);
      clearParagraphSpeechHighlight();
    }
  }

  function syncTabPillAfterRender() {
    if (paragraphSentences.length < 2) return;
    requestAnimationFrame(() => {
      if (paragraphSentences.length >= 2) {
        paragraphTabPill.sync({ animate: false });
      }
    });
  }

  function syncResponsiveLayout() {
    if (paragraphSentences.length < 2 || !paragraphSentenceTabs) return;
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

  return {
    reset: resetParagraphNavState,
    getSessionId: () => paragraphSessionId,
    getSentenceCount: () => paragraphSentences.length,
    getSentences: () => paragraphSentences,
    getCurrentIndex: () => currentParagraphIndex,
    isPreviewOpen: () => isParagraphPreviewOpen,
    setPreviewOpen: setParagraphPreviewOpen,
    isSpeechActive: () => isParagraphSpeechPanelOpen || isParagraphSpeechPlaybackActive,
    closeSpeechPanel,
    loadSavedEdits,
    getSavedEditForIndex: (idx) => paragraphSavedEditsMap.get(idx) || null,
    startSession,
    saveCurrentSentenceState: saveCurrentParagraphSentenceState,
    selectSentence: selectParagraphSentence,
    jumpToSentence: (targetIndex) => {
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
    buildExampleEntry,
    syncTabPillAfterRender,
    syncResponsiveLayout
  };
}