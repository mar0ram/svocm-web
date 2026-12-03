import { createSlidingTabPill } from "./tab_pill.js";

const SPEECH_SETTINGS_KEY = "svocm_speech_settings_v1";
const DEFAULT_BACKEND_VOICE = "en-US-AvaNeural";
const TTS_CACHE_LIMIT = 20;

// iPad / iPhone Safari で非同期取得後の音声再生を許可するための極小無音WAV
const SILENT_WAV_DATA_URL =
    "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

const DEFAULT_BACKEND_VOICES = [
    { id: "en-US-AvaNeural", label: "Ava（アメリカ・女性・自然）", lang: "en-US", gender: "Female" },
    { id: "en-US-AndrewNeural", label: "Andrew（アメリカ・男性・自然）", lang: "en-US", gender: "Male" },
    { id: "en-US-AriaNeural", label: "Aria（アメリカ・女性）", lang: "en-US", gender: "Female" },
    { id: "en-US-GuyNeural", label: "Guy（アメリカ・男性）", lang: "en-US", gender: "Male" },
    { id: "en-US-JennyNeural", label: "Jenny（アメリカ・女性・明瞭）", lang: "en-US", gender: "Female" },
    { id: "en-GB-SoniaNeural", label: "Sonia（イギリス・女性）", lang: "en-GB", gender: "Female" },
    { id: "en-GB-RyanNeural", label: "Ryan（イギリス・男性）", lang: "en-GB", gender: "Male" }
];

const DEFAULT_SETTINGS = {
    mode: "chunk", // "chunk" | "full"
    rate: 1.0,
    pauseMs: 700,
    voiceURI: "",
    backendVoiceId: DEFAULT_BACKEND_VOICE,
    loop: false
};

function loadSpeechSettings() {
    try {
        const raw = localStorage.getItem(SPEECH_SETTINGS_KEY);
        if (!raw) return { ...DEFAULT_SETTINGS };
        const parsed = JSON.parse(raw);
        const rateNum = Number(parsed.rate);
        const pauseNum = Number(parsed.pauseMs);
        const backendVoiceId =
            typeof parsed.backendVoiceId === "string" && parsed.backendVoiceId.trim()
                ? parsed.backendVoiceId.trim()
                : DEFAULT_BACKEND_VOICE;
        return {
            mode: "chunk",
            rate: Number.isFinite(rateNum) && rateNum >= 0.5 && rateNum <= 2.0 ? rateNum : 1.0,
            pauseMs: Number.isFinite(pauseNum) && pauseNum >= 0 && pauseNum <= 3000 ? pauseNum : 700,
            voiceURI: typeof parsed.voiceURI === "string" ? parsed.voiceURI : "",
            backendVoiceId,
            loop: Boolean(parsed.loop)
        };
    } catch (_) {
        return { ...DEFAULT_SETTINGS };
    }
}

function saveSpeechSettings(settings) {
    try {
        localStorage.setItem(
            SPEECH_SETTINGS_KEY,
            JSON.stringify({
                rate: settings.rate,
                pauseMs: settings.pauseMs,
                voiceURI: settings.voiceURI,
                backendVoiceId: settings.backendVoiceId,
                loop: settings.loop
            })
        );
    } catch (_) { }
}

function normalizeMatchWord(text) {
    return String(text || "")
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/[^a-z0-9]/g, "");
}

function base64ToAudioBlobUrl(base64Str, mimeType = "audio/mpeg") {
    const binary = window.atob(base64Str);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
}

function alignBoundariesToWords(boundaries, words) {
    if (!Array.isArray(words) || words.length === 0) return [];
    if (!Array.isArray(boundaries) || boundaries.length === 0) return [];

    // 非句読点トークン群を英数字のみで連結し、短縮形(don't → do + n't)や所有格・ハイフン語も1対多で対応付ける
    let joined = "";
    const charToWordIdx = [];
    const wordCharRanges = [];

    words.forEach((w, idx) => {
        const norm = normalizeMatchWord(w.text);
        const start = joined.length;
        joined += norm;
        const end = joined.length;
        wordCharRanges.push({ start, end });
        for (let c = start; c < end; c++) {
            charToWordIdx.push(idx);
        }
    });

    const timeline = [];
    let cursor = 0;
    let lastWordIdx = -1;

    boundaries.forEach((b, bIdx) => {
        const startMs = Number(b && b.start_ms);
        const endMs = Number(b && b.end_ms);
        if (!Number.isFinite(startMs)) return;

        const normB = normalizeMatchWord(b && b.text);
        let matchedWordIndices = [];

        if (normB && joined.length > 0 && cursor < joined.length) {
            const windowEnd = Math.min(joined.length, cursor + Math.max(24, normB.length * 3));
            const sub = joined.slice(cursor, windowEnd);
            const relPos = sub.indexOf(normB);
            if (relPos !== -1) {
                const matchStart = cursor + relPos;
                const matchEnd = matchStart + normB.length;
                const idxSet = new Set();
                for (let p = matchStart; p < matchEnd; p++) {
                    if (p < charToWordIdx.length) {
                        idxSet.add(charToWordIdx[p]);
                    }
                }
                matchedWordIndices = Array.from(idxSet).sort((a, b2) => a - b2);
                cursor = matchEnd;
            }
        }

        // 数字読み上げ等で文字列一致しない場合は比率ベースの次トークンへ安全にフォールバック
        if (matchedWordIndices.length === 0) {
            const estimatedIdx = Math.min(
                words.length - 1,
                Math.max(
                    lastWordIdx + 1,
                    Math.floor((bIdx / Math.max(1, boundaries.length)) * words.length)
                )
            );
            if (estimatedIdx >= 0 && estimatedIdx < words.length) {
                matchedWordIndices = [estimatedIdx];
                if (wordCharRanges[estimatedIdx]) {
                    cursor = Math.max(cursor, wordCharRanges[estimatedIdx].end);
                }
            }
        }

        if (matchedWordIndices.length === 0) return;

        const tokenIds = matchedWordIndices
            .map((wi) => words[wi] && words[wi].id)
            .filter((id) => Number.isInteger(id));
        if (tokenIds.length === 0) return;

        const firstIdx = matchedWordIndices[0];
        const spokenBeforeIds = words
            .slice(0, firstIdx)
            .map((w) => w.id)
            .filter((id) => Number.isInteger(id));

        lastWordIdx = Math.max(lastWordIdx, matchedWordIndices[matchedWordIndices.length - 1]);

        timeline.push({
            startMs,
            endMs: Number.isFinite(endMs) && endMs >= startMs ? endMs : startMs + 120,
            tokenIds,
            spokenBeforeIds
        });
    });

    return timeline;
}

function buildDurationFallbackTimeline(durationSec, words) {
    if (!Array.isArray(words) || words.length === 0) return [];
    const totalMs =
        Number.isFinite(durationSec) && durationSec > 0
            ? durationSec * 1000
            : words.length * 320;
    const weights = words.map((w) => Math.max(2, String(w.text || "").length + 1));
    const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
    let elapsed = 0;
    return words.map((w, idx) => {
        const segMs = (weights[idx] / weightSum) * totalMs;
        const startMs = elapsed;
        const endMs = elapsed + segMs;
        elapsed = endMs;
        return {
            startMs,
            endMs,
            tokenIds: [w.id],
            spokenBeforeIds: words.slice(0, idx).map((pw) => pw.id)
        };
    });
}

function normalizeSpeakableText(text) {
    return String(text || "")
        .replace(/\s+/g, " ")
        .replace(/\s+([,.;:!?])/g, "$1")
        .trim();
}

function hasSpeakableChars(text) {
    return /[A-Za-z0-9]/.test(String(text || ""));
}

function scoreEnglishVoice(voice) {
    const lang = String(voice.lang || "").toLowerCase();
    const name = String(voice.name || "").toLowerCase();
    let score = 0;

    if (lang === "en-us" || lang === "en_us") score += 40;
    else if (lang === "en-gb" || lang === "en_gb") score += 32;
    else if (lang.startsWith("en")) score += 20;

    if (voice.localService) score += 8;
    if (voice.default) score += 6;

    if (
        name.includes("natural") ||
        name.includes("neural") ||
        name.includes("google us english") ||
        name.includes("samantha") ||
        name.includes("daniel") ||
        name.includes("aria") ||
        name.includes("jenny")
    ) {
        score += 25;
    }

    return score;
}

function formatVoiceLabel(voice) {
    const lang = voice.lang ? ` (${voice.lang})` : "";
    return `${voice.name}${lang}`;
}

export function initSpeechPlayer(options = {}) {
    const {
        toggleBtn,
        panelEl,
        playBtn,
        stopBtn,
        pickStartBtn,
        startPosTextEl,
        startResetBtn,
        modeTabsEl,
        modeChunkBtn,
        modeFullBtn,
        rateSelect,
        pauseSelect,
        pauseGroupEl,
        voiceSelect,
        loopCheckbox,
        statusEl,
        apiBaseUrl = "",
        getAuthToken,
        onAuthRequired,
        onActiveChunkChange,
        onWordProgress,
        onPlayStateChange,
        onPanelOpenChange,
        onStartTokenChange,
        onPickModeChange
    } = options;

    const isWebSpeechSupported =
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance === "function";
    const isBackendTtsEnabled =
        typeof apiBaseUrl === "string" &&
        apiBaseUrl.trim().length > 0 &&
        typeof window !== "undefined" &&
        typeof window.Audio === "function";
    const isSupported = isBackendTtsEnabled || isWebSpeechSupported;

    const synth = isWebSpeechSupported ? window.speechSynthesis : null;
    const settings = loadSpeechSettings();

    const resolvedModeTabsEl =
        modeTabsEl ||
        (modeChunkBtn ? modeChunkBtn.parentElement : null) ||
        (modeFullBtn ? modeFullBtn.parentElement : null);
    const modeTabPill = createSlidingTabPill(resolvedModeTabsEl, {
        buttonSelector: ".speech-mode-btn",
        activeClass: "active"
    });

    const sharedAudio = isBackendTtsEnabled ? new window.Audio() : null;
    if (sharedAudio) {
        sharedAudio.preload = "auto";
        sharedAudio.playsInline = true;
    }

    let fullText = "";
    let fullWords = [];
    let chunks = [];
    let englishVoices = [];
    let backendVoices = DEFAULT_BACKEND_VOICES.slice();
    let backendVoicesLoaded = false;
    let isPanelOpen = false;
    let playbackState = "idle"; // "idle" | "loading" | "playing" | "paused"
    let isPlaying = false;
    let isAudioActivelyPlaying = false;
    let isUsingBackendAudio = false;
    let isAudioUnlocked = false;
    let isPickMode = false;
    let startTokenId = null;
    let startTokenSource = null; // "manual" | "highlight" | null
    let pausedContext = null;
    let activeBackendRun = null;
    let lastActiveTokenId = null;
    let sessionId = 0;
    let pauseTimerId = null;
    let pauseProgressRafId = null;
    let fallbackWordTimerId = null;
    let karaokeRafId = null;
    let ttsAbortController = null;
    let prefetchAbortController = null;
    let inFlightPrefetch = null;
    let currentUtterance = null;
    let activeChunkIndex = -1;
    let currentFuseElapsed = 0;
    const completedTokenIds = new Set();
    const ttsAudioCache = new Map();

    function clearKaraokeRaf() {
        if (karaokeRafId !== null) {
            cancelAnimationFrame(karaokeRafId);
            karaokeRafId = null;
        }
    }

    function clearPauseProgressRaf() {
        if (pauseProgressRafId !== null) {
            cancelAnimationFrame(pauseProgressRafId);
            pauseProgressRafId = null;
        }
    }

    function setFuseProgress(percent) {
        const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
        currentFuseElapsed = clamped;
        if (playBtn) {
            playBtn.style.setProperty("--speech-fuse-elapsed", clamped.toFixed(2));
        }
    }

    function resetFuseProgress() {
        clearPauseProgressRaf();
        setFuseProgress(0);
    }

    function abortBackendTtsFetch() {
        if (ttsAbortController) {
            ttsAbortController.abort();
            ttsAbortController = null;
        }
    }

    function abortPrefetch() {
        if (prefetchAbortController) {
            prefetchAbortController.abort();
            prefetchAbortController = null;
        }
        inFlightPrefetch = null;
    }

    function stopSharedAudio() {
        clearKaraokeRaf();
        clearPauseProgressRaf();
        isAudioActivelyPlaying = false;
        isUsingBackendAudio = false;
        if (!sharedAudio) return;
        sharedAudio.onended = null;
        sharedAudio.onerror = null;
        sharedAudio.onloadedmetadata = null;
        try {
            sharedAudio.pause();
            sharedAudio.currentTime = 0;
        } catch (_) { }
    }

    function estimateSegmentBaseDurationMs(seg, fallbackText = "") {
        if (seg && Number.isFinite(seg.durationMs) && seg.durationMs > 0) {
            return seg.durationMs;
        }
        const boundaries = seg && Array.isArray(seg.boundaries) ? seg.boundaries : [];
        if (boundaries.length > 0) {
            const last = boundaries[boundaries.length - 1];
            const endMs = Number(last && last.end_ms);
            if (Number.isFinite(endMs) && endMs > 0) {
                return endMs + 140;
            }
        }
        const text = String((seg && seg.text) || fallbackText || "").trim();
        const wordCount = text ? text.split(/\s+/).length : 1;
        return Math.max(450, wordCount * 380);
    }

    function hydrateSegmentDurations(segments) {
        if (!Array.isArray(segments) || typeof window === "undefined" || typeof window.Audio !== "function") {
            return;
        }
        segments.forEach((seg) => {
            if (!seg || !seg.blobUrl || (Number.isFinite(seg.durationMs) && seg.durationMs > 0)) {
                return;
            }
            try {
                const probe = new window.Audio();
                probe.preload = "metadata";
                probe.onloadedmetadata = () => {
                    if (Number.isFinite(probe.duration) && probe.duration > 0) {
                        seg.durationMs = probe.duration * 1000;
                    }
                    probe.src = "";
                };
                probe.onerror = () => {
                    probe.src = "";
                };
                probe.src = seg.blobUrl;
            } catch (_) { }
        });
    }

    function computeBackendFusePercent(audioSegments, segIndex, currentTimeSec, mode, pauseElapsedMs = 0) {
        if (!Array.isArray(audioSegments) || audioSegments.length === 0) return 0;
        const safeRate =
            Number.isFinite(settings.rate) && settings.rate > 0 ? settings.rate : 1.0;
        const isChunkMode = mode === "chunk";
        const pauseMs = isChunkMode ? Math.max(0, Number(settings.pauseMs) || 0) : 0;

        let totalMs = 0;
        let prefixMs = 0;
        let currentSegPlayMs = 0;

        for (let i = 0; i < audioSegments.length; i++) {
            const segPlayMs = estimateSegmentBaseDurationMs(audioSegments[i]) / safeRate;
            if (i < segIndex) {
                prefixMs += segPlayMs + pauseMs;
            } else if (i === segIndex) {
                currentSegPlayMs = segPlayMs;
            }
            totalMs += segPlayMs;
            if (i < audioSegments.length - 1) {
                totalMs += pauseMs;
            }
        }

        if (totalMs <= 0) return 0;

        let elapsedMs;
        if (pauseElapsedMs > 0) {
            elapsedMs = prefixMs + currentSegPlayMs + Math.min(pauseMs, pauseElapsedMs);
        } else {
            const safeCurrentMs = Number.isFinite(currentTimeSec) && currentTimeSec > 0
                ? (currentTimeSec * 1000) / safeRate
                : 0;
            elapsedMs = prefixMs + Math.min(currentSegPlayMs, safeCurrentMs);
        }

        return Math.max(0, Math.min(100, (elapsedMs / totalMs) * 100));
    }

    function startPauseFuseLoop(audioSegments, completedIndex, mode, activeSession) {
        clearPauseProgressRaf();
        const pauseDuration = Math.max(0, Number(settings.pauseMs) || 0);
        if (pauseDuration <= 0 || !Array.isArray(audioSegments) || audioSegments.length === 0) {
            return;
        }
        const pauseStart = performance.now();

        function tickPause(now) {
            if (activeSession !== sessionId || playbackState !== "playing" || pauseTimerId === null) {
                pauseProgressRafId = null;
                return;
            }
            const elapsedPause = Math.min(pauseDuration, Math.max(0, now - pauseStart));
            const pct = computeBackendFusePercent(
                audioSegments,
                completedIndex,
                0,
                mode,
                elapsedPause
            );
            setFuseProgress(pct);
            if (elapsedPause < pauseDuration) {
                pauseProgressRafId = requestAnimationFrame(tickPause);
            } else {
                pauseProgressRafId = null;
            }
        }

        pauseProgressRafId = requestAnimationFrame(tickPause);
    }

    function applyAudioPlaybackRate(audioEl) {
        if (!audioEl) return;
        const safeRate =
            Number.isFinite(settings.rate) && settings.rate >= 0.5 && settings.rate <= 2.0
                ? settings.rate
                : 1.0;
        audioEl.playbackRate = safeRate;
        if ("preservesPitch" in audioEl) audioEl.preservesPitch = true;
        if ("mozPreservesPitch" in audioEl) audioEl.mozPreservesPitch = true;
        if ("webkitPreservesPitch" in audioEl) audioEl.webkitPreservesPitch = true;
    }

    function unlockSharedAudioSync() {
        if (!sharedAudio || isAudioUnlocked) return;
        try {
            sharedAudio.muted = true;
            sharedAudio.src = SILENT_WAV_DATA_URL;
            const playPromise = sharedAudio.play();
            if (playPromise && typeof playPromise.then === "function") {
                playPromise
                    .then(() => {
                        isAudioUnlocked = true;
                        if (!isAudioActivelyPlaying && playbackState !== "playing") {
                            try {
                                sharedAudio.pause();
                                sharedAudio.currentTime = 0;
                            } catch (_) { }
                            sharedAudio.muted = false;
                        }
                    })
                    .catch(() => {
                        sharedAudio.muted = false;
                    });
            } else {
                isAudioUnlocked = true;
                sharedAudio.pause();
                sharedAudio.muted = false;
            }
        } catch (_) {
            sharedAudio.muted = false;
        }
    }

    function buildTtsCacheKey(voiceId, mode, segmentTexts) {
        return `${voiceId}::${mode}::${segmentTexts.join("\u001f")}`;
    }

    function setTtsCacheEntry(cacheKey, segments) {
        if (ttsAudioCache.has(cacheKey)) {
            ttsAudioCache.delete(cacheKey);
        }
        ttsAudioCache.set(cacheKey, segments);
        while (ttsAudioCache.size > TTS_CACHE_LIMIT) {
            const oldestKey = ttsAudioCache.keys().next().value;
            const oldestSegs = ttsAudioCache.get(oldestKey);
            if (Array.isArray(oldestSegs)) {
                oldestSegs.forEach((seg) => {
                    if (seg && seg.blobUrl) {
                        try {
                            URL.revokeObjectURL(seg.blobUrl);
                        } catch (_) { }
                    }
                });
            }
            ttsAudioCache.delete(oldestKey);
        }
    }

    function resolveBackendVoiceId() {
        if (backendVoices.some((v) => v.id === settings.backendVoiceId)) {
            return settings.backendVoiceId;
        }
        return backendVoices.length > 0 ? backendVoices[0].id : DEFAULT_BACKEND_VOICE;
    }

    async function loadBackendVoicesFromServer() {
        if (!isBackendTtsEnabled || backendVoicesLoaded) return;
        const token = typeof getAuthToken === "function" ? getAuthToken() : "";
        if (!token) return;
        try {
            const resp = await fetch(`${apiBaseUrl}/tts/voices`, {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            });
            if (!resp.ok) return;
            const data = await resp.json();
            if (data && Array.isArray(data.voices) && data.voices.length > 0) {
                backendVoices = data.voices.filter((v) => v && v.id && v.label);
                backendVoicesLoaded = true;
                populateVoices();
            }
        } catch (_) { }
    }

    function notifyActiveChunk(chunk) {
        if (typeof onActiveChunkChange === "function") {
            onActiveChunkChange(chunk || null);
        }
    }

    function notifyWordProgress(progress) {
        if (typeof onWordProgress === "function") {
            onWordProgress(progress || null);
        }
    }

    function notifyPlayState(playing, state = playbackState) {
        if (typeof onPlayStateChange === "function") {
            onPlayStateChange(Boolean(playing), state);
        }
    }

    function notifyPanelOpen(open) {
        if (typeof onPanelOpenChange === "function") {
            onPanelOpenChange(Boolean(open));
        }
    }

    function notifyStartTokenChange() {
        if (typeof onStartTokenChange === "function") {
            onStartTokenChange(startTokenId, startTokenSource);
        }
    }

    function notifyPickModeChange() {
        if (typeof onPickModeChange === "function") {
            onPickModeChange(isPickMode);
        }
    }

    function getAllOrderedWords() {
        if (fullWords.length > 0) return fullWords;
        const collected = [];
        chunks.forEach((ch) => {
            if (Array.isArray(ch.words)) {
                ch.words.forEach((w) => collected.push(w));
            }
        });
        return collected;
    }

    function resolveValidStartTokenId(rawId) {
        if (!Number.isInteger(rawId)) return null;
        const ordered = getAllOrderedWords();
        if (ordered.length === 0) return null;
        const exact = ordered.find((w) => w.id === rawId);
        if (exact) return exact.id;
        const nextWord = ordered.find((w) => w.id > rawId);
        if (nextWord) return nextWord.id;
        return ordered[0].id;
    }

    function buildStartPreviewText(tokenId) {
        const ordered = getAllOrderedWords();
        if (!Number.isInteger(tokenId) || ordered.length === 0) return "";
        const idx = ordered.findIndex((w) => w.id === tokenId);
        if (idx === -1) return "";
        const snippet = ordered
            .slice(idx, idx + 3)
            .map((w) => w.text)
            .join(" ");
        return idx + 3 < ordered.length ? `${snippet}...` : snippet;
    }

    function updateStartPositionUi() {
        const hasContent = hasPlayableContent();
        if (pickStartBtn) {
            pickStartBtn.disabled =
                !isSupported ||
                !hasContent ||
                playbackState === "playing" ||
                playbackState === "loading";
            pickStartBtn.classList.toggle("is-active", isPickMode);
            pickStartBtn.setAttribute("aria-pressed", String(isPickMode));
            pickStartBtn.textContent = isPickMode ? "選択を終了" : "開始位置を選ぶ";
        }
        if (startPosTextEl) {
            if (startTokenId !== null) {
                const preview = buildStartPreviewText(startTokenId);
                startPosTextEl.textContent = isPickMode
                    ? `開始位置: "${preview}"（別の単語をクリックで変更）`
                    : `開始位置: "${preview}"`;
                startPosTextEl.classList.add("has-custom-start");
            } else {
                startPosTextEl.textContent = isPickMode
                    ? "英文の単語をクリックして開始位置を指定してください"
                    : "開始位置: 先頭から";
                startPosTextEl.classList.remove("has-custom-start");
            }
        }
        if (startResetBtn) {
            startResetBtn.classList.toggle("hidden", startTokenId === null);
            startResetBtn.disabled =
                playbackState === "playing" || playbackState === "loading";
        }
    }

    function setPickMode(nextOpen, pickOptions = {}) {
        const next = Boolean(nextOpen) && isPanelOpen && hasPlayableContent();
        if (isPickMode === next) {
            updateStartPositionUi();
            return;
        }
        isPickMode = next;
        updateStartPositionUi();
        if (!pickOptions.silent) {
            notifyPickModeChange();
        }
    }

    function resetPausedStateForNewStart() {
        if (playbackState !== "paused") return;
        sessionId += 1;
        stopSharedAudio();
        clearPauseTimer();
        clearFallbackWordTimer();
        completedTokenIds.clear();
        pausedContext = null;
        activeBackendRun = null;
        activeChunkIndex = -1;
        lastActiveTokenId = null;
        playbackState = "idle";
        isPlaying = false;
        notifyActiveChunk(null);
        notifyWordProgress(null);
        notifyPlayState(false, "idle");
    }

    function setStartTokenId(tokenId, setOptions = {}) {
        if (playbackState === "playing" || playbackState === "loading") return false;
        const resolved = resolveValidStartTokenId(tokenId);
        if (resolved === null) return false;
        const source = setOptions.source === "highlight" ? "highlight" : "manual";

        if (playbackState === "paused") {
            resetPausedStateForNewStart();
        }

        startTokenId = resolved;
        startTokenSource = source;
        if (setOptions.exitPickMode) {
            setPickMode(false);
        }
        updateControlsUi();
        if (!setOptions.silent) {
            const preview = buildStartPreviewText(resolved);
            if (preview && playbackState === "idle") {
                updateStatus(`開始位置を設定: "${preview}"`);
            }
            notifyStartTokenChange();
        }
        return true;
    }

    function clearStartTokenId(clearOptions = {}) {
        if (
            clearOptions.onlySource &&
            startTokenSource !== clearOptions.onlySource
        ) {
            return;
        }
        if (startTokenId === null && startTokenSource === null) return;
        if (playbackState === "paused" && !clearOptions.keepPaused) {
            resetPausedStateForNewStart();
        }
        startTokenId = null;
        startTokenSource = null;
        updateControlsUi();
        if (!clearOptions.silent) {
            if (playbackState === "idle") {
                updateStatus(chunks.length > 0 ? `待機中（${chunks.length}チャンク）` : "待機中");
            }
            notifyStartTokenChange();
        }
    }

    function resolveStartTargetForChunkMode(tokenId) {
        if (!Number.isInteger(tokenId) || chunks.length === 0) {
            return { chunkIndex: 0, wordIndex: 0, seekTokenId: null };
        }
        for (let ci = 0; ci < chunks.length; ci++) {
            const ch = chunks[ci];
            if (Array.isArray(ch.words) && ch.words.length > 0) {
                const wi = ch.words.findIndex((w) => w.id === tokenId);
                if (wi !== -1) {
                    return {
                        chunkIndex: ci,
                        wordIndex: wi,
                        seekTokenId: wi > 0 ? ch.words[wi].id : null
                    };
                }
            } else if (Array.isArray(ch.tokenIds) && ch.tokenIds.includes(tokenId)) {
                return { chunkIndex: ci, wordIndex: 0, seekTokenId: null };
            }
        }
        for (let ci = 0; ci < chunks.length; ci++) {
            const ch = chunks[ci];
            if (Array.isArray(ch.words) && ch.words.length > 0) {
                const wi = ch.words.findIndex((w) => w.id > tokenId);
                if (wi !== -1) {
                    return {
                        chunkIndex: ci,
                        wordIndex: wi,
                        seekTokenId: wi > 0 ? ch.words[wi].id : null
                    };
                }
            }
        }
        return { chunkIndex: 0, wordIndex: 0, seekTokenId: null };
    }

    function resolveStartTargetForFullMode(tokenId) {
        if (!Number.isInteger(tokenId) || fullWords.length === 0) {
            return { wordIndex: 0, seekTokenId: null };
        }
        let wi = fullWords.findIndex((w) => w.id === tokenId);
        if (wi === -1) {
            wi = fullWords.findIndex((w) => w.id > tokenId);
        }
        if (wi <= 0) {
            return { wordIndex: 0, seekTokenId: null };
        }
        return { wordIndex: wi, seekTokenId: fullWords[wi].id };
    }

    function findTimelineEntryForTokenId(timeline, tokenId) {
        if (!Array.isArray(timeline) || timeline.length === 0 || !Number.isInteger(tokenId)) {
            return null;
        }
        const exact = timeline.find(
            (entry) => Array.isArray(entry.tokenIds) && entry.tokenIds.includes(tokenId)
        );
        if (exact) return exact;
        return (
            timeline.find(
                (entry) =>
                    Array.isArray(entry.tokenIds) &&
                    entry.tokenIds.some((id) => id > tokenId)
            ) || null
        );
    }

    function markPriorChunksCompleted(beforeChunkIndex) {
        completedTokenIds.clear();
        for (let i = 0; i < beforeChunkIndex && i < chunks.length; i++) {
            const ch = chunks[i];
            if (Array.isArray(ch.words) && ch.words.length > 0) {
                ch.words.forEach((w) => completedTokenIds.add(w.id));
            } else if (Array.isArray(ch.tokenIds)) {
                ch.tokenIds.forEach((id) => completedTokenIds.add(id));
            }
        }
    }

    function sliceTextAndWordsFromIndex(baseText, words, startWordIdx) {
        if (
            !Array.isArray(words) ||
            words.length === 0 ||
            !Number.isInteger(startWordIdx) ||
            startWordIdx <= 0 ||
            startWordIdx >= words.length
        ) {
            return { text: baseText, words: Array.isArray(words) ? words : [] };
        }
        const offset = Number.isFinite(words[startWordIdx].charStart)
            ? words[startWordIdx].charStart
            : 0;
        const slicedText = String(baseText || "").slice(offset);
        const slicedWords = words.slice(startWordIdx).map((w) => ({
            ...w,
            charStart: Math.max(0, (w.charStart || 0) - offset),
            charEnd: Math.max(0, (w.charEnd || 0) - offset)
        }));
        return { text: slicedText, words: slicedWords };
    }

    function clearPauseTimer() {
        if (pauseTimerId !== null) {
            clearTimeout(pauseTimerId);
            pauseTimerId = null;
        }
    }

    function clearFallbackWordTimer() {
        if (fallbackWordTimerId !== null) {
            clearTimeout(fallbackWordTimerId);
            fallbackWordTimerId = null;
        }
    }

    function findWordIndexForCharIndex(words, charIndex) {
        if (!Array.isArray(words) || words.length === 0) return -1;
        if (!Number.isFinite(charIndex) || charIndex < 0) return 0;
        for (let i = 0; i < words.length; i++) {
            if (charIndex >= words[i].charStart && charIndex < words[i].charEnd) {
                return i;
            }
        }
        for (let i = words.length - 1; i >= 0; i--) {
            if (words[i].charStart <= charIndex) {
                return i;
            }
        }
        return 0;
    }

    function estimateWordDurationMs(wordText, rate) {
        const clean = String(wordText || "").trim();
        const charLen = Math.max(1, clean.length);
        const baseMs = 155 + charLen * 48;
        const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1.0;
        return Math.max(120, Math.round(baseMs / safeRate));
    }

    function emitWordProgress(activeTokenInput, currentSpokenIds, chunkObj, mode) {
        const spokenSet = new Set(completedTokenIds);
        if (Array.isArray(currentSpokenIds)) {
            currentSpokenIds.forEach((id) => spokenSet.add(id));
        }
        const activeIds = Array.isArray(activeTokenInput)
            ? activeTokenInput.filter((id) => Number.isInteger(id))
            : Number.isInteger(activeTokenInput)
                ? [activeTokenInput]
                : [];
        if (activeIds.length > 0) {
            lastActiveTokenId = activeIds[0];
        }
        notifyWordProgress({
            activeTokenId: activeIds.length > 0 ? activeIds[0] : null,
            activeTokenIds: activeIds,
            spokenTokenIds: Array.from(spokenSet),
            chunk: chunkObj || null,
            mode
        });
    }

    function attachKaraokeTracking(utter, words, chunkObj, mode, activeSession) {
        if (!Array.isArray(words) || words.length === 0) return;

        let boundaryReceived = false;
        let currentWordIdx = -1;

        function setWordAt(idx) {
            if (activeSession !== sessionId) return;
            if (idx < 0 || idx >= words.length) return;
            if (idx < currentWordIdx) return;
            currentWordIdx = idx;
            const spokenInUtter = words.slice(0, idx).map((w) => w.id);
            emitWordProgress(words[idx].id, spokenInUtter, chunkObj, mode);

            const allWords = getAllOrderedWords();
            if (allWords.length > 0) {
                const pos = allWords.findIndex((w) => w.id === words[idx].id);
                if (pos !== -1) {
                    setFuseProgress(((pos + 0.5) / allWords.length) * 100);
                }
            }
        }

        function scheduleFallbackStep(nextIdx) {
            clearFallbackWordTimer();
            if (boundaryReceived || activeSession !== sessionId) return;
            if (nextIdx >= words.length) return;
            const prevWordText = words[nextIdx - 1] ? words[nextIdx - 1].text : "";
            const delay = estimateWordDurationMs(prevWordText, settings.rate);
            fallbackWordTimerId = setTimeout(() => {
                fallbackWordTimerId = null;
                if (boundaryReceived || activeSession !== sessionId) return;
                setWordAt(nextIdx);
                scheduleFallbackStep(nextIdx + 1);
            }, delay);
        }

        utter.onstart = () => {
            if (activeSession !== sessionId || boundaryReceived) return;
            setWordAt(0);
            if (words.length > 1) {
                scheduleFallbackStep(1);
            }
        };

        utter.onboundary = (event) => {
            if (activeSession !== sessionId) return;
            if (event && event.name && event.name !== "word") return;
            boundaryReceived = true;
            clearFallbackWordTimer();
            const charIdx = event && typeof event.charIndex === "number" ? event.charIndex : 0;
            const matchedIdx = findWordIndexForCharIndex(words, charIdx);
            if (matchedIdx >= 0) {
                setWordAt(matchedIdx);
            }
        };
    }

    function updateStatus(message) {
        if (statusEl) {
            statusEl.textContent = message;
        }
    }

    function hasPlayableContent() {
        if (settings.mode === "chunk") {
            return chunks.length > 0 || hasSpeakableChars(fullText);
        }
        return hasSpeakableChars(fullText);
    }

    function updateControlsUi() {
        const isActivePlaying = playbackState === "playing";
        const isLoading = playbackState === "loading";
        const isPaused = playbackState === "paused";

        if (toggleBtn) {
            toggleBtn.classList.toggle("is-active", isPanelOpen);
            toggleBtn.classList.toggle("is-speaking", isActivePlaying || isLoading);
            toggleBtn.setAttribute("aria-pressed", String(isPanelOpen));
        }

        if (panelEl) {
            panelEl.classList.toggle("hidden", !isPanelOpen);
        }

        if (modeChunkBtn) {
            const isChunk = settings.mode === "chunk";
            modeChunkBtn.classList.toggle("active", isChunk);
            modeChunkBtn.setAttribute("aria-pressed", String(isChunk));
        }
        if (modeFullBtn) {
            const isFull = settings.mode === "full";
            modeFullBtn.classList.toggle("active", isFull);
            modeFullBtn.setAttribute("aria-pressed", String(isFull));
        }

        if (pauseSelect) {
            pauseSelect.disabled = !isSupported || settings.mode !== "chunk";
        }
        if (pauseGroupEl) {
            pauseGroupEl.classList.toggle("is-disabled", settings.mode !== "chunk");
        }

        if (rateSelect) {
            rateSelect.disabled = !isSupported;
        }
        if (voiceSelect) {
            const hasVoices = isBackendTtsEnabled
                ? backendVoices.length > 0
                : englishVoices.length > 0;
            voiceSelect.disabled = !isSupported || !hasVoices;
        }
        if (loopCheckbox) {
            loopCheckbox.disabled = !isSupported;
        }

        if (playBtn) {
            playBtn.disabled = !isSupported || !hasPlayableContent() || isLoading;
            playBtn.classList.toggle("is-loading", isLoading);
            playBtn.classList.toggle("is-playing", isActivePlaying);
            playBtn.classList.toggle("is-paused", isPaused);
            const btnLabel = isLoading
                ? "音声を生成中"
                : isActivePlaying
                    ? "一時停止"
                    : isPaused
                        ? "再開"
                        : "再生";
            playBtn.setAttribute("aria-label", btnLabel);
            playBtn.title = btnLabel;
            playBtn.setAttribute("aria-pressed", String(isActivePlaying));
        }

        if (stopBtn) {
            stopBtn.disabled = !isSupported || playbackState === "idle";
        }

        updateStartPositionUi();
    }

    function getSelectedVoice() {
        if (englishVoices.length === 0) return null;
        if (settings.voiceURI) {
            const matched = englishVoices.find((v) => v.voiceURI === settings.voiceURI);
            if (matched) return matched;
        }
        return englishVoices[0];
    }

    function refreshWebSpeechVoices() {
        if (!synth) return;
        const allVoices = synth.getVoices() || [];
        const filtered = allVoices.filter((v) =>
            String(v.lang || "").toLowerCase().startsWith("en")
        );
        filtered.sort((a, b) => scoreEnglishVoice(b) - scoreEnglishVoice(a));
        englishVoices = filtered;
    }

    function populateVoices() {
        refreshWebSpeechVoices();
        if (!voiceSelect) return;

        voiceSelect.innerHTML = "";

        if (isBackendTtsEnabled) {
            const selectedId = resolveBackendVoiceId();
            settings.backendVoiceId = selectedId;

            backendVoices.forEach((voice) => {
                const opt = document.createElement("option");
                opt.value = voice.id;
                opt.textContent = voice.label;
                if (voice.id === selectedId) {
                    opt.selected = true;
                }
                voiceSelect.appendChild(opt);
            });

            updateControlsUi();
            return;
        }

        if (englishVoices.length === 0) {
            const opt = document.createElement("option");
            opt.value = "";
            opt.textContent = "ブラウザ既定（英語）";
            voiceSelect.appendChild(opt);
            updateControlsUi();
            return;
        }

        let selectedUri = settings.voiceURI;
        if (!selectedUri || !englishVoices.some((v) => v.voiceURI === selectedUri)) {
            selectedUri = englishVoices[0].voiceURI;
            settings.voiceURI = selectedUri;
        }

        englishVoices.forEach((voice) => {
            const opt = document.createElement("option");
            opt.value = voice.voiceURI;
            opt.textContent = formatVoiceLabel(voice);
            if (voice.voiceURI === selectedUri) {
                opt.selected = true;
            }
            voiceSelect.appendChild(opt);
        });

        updateControlsUi();
    }

    function finishPlayback(statusMessage = "待機中") {
        abortBackendTtsFetch();
        stopSharedAudio();
        clearPauseTimer();
        clearFallbackWordTimer();
        resetFuseProgress();
        completedTokenIds.clear();
        pausedContext = null;
        activeBackendRun = null;
        currentUtterance = null;
        activeChunkIndex = -1;
        lastActiveTokenId = null;
        const wasActive = playbackState !== "idle";
        playbackState = "idle";
        isPlaying = false;
        notifyActiveChunk(null);
        notifyWordProgress(null);
        updateControlsUi();
        updateStatus(statusMessage);
        if (wasActive) {
            notifyPlayState(false, "idle");
        }
    }

    function stop(optionsStop = {}) {
        sessionId += 1;
        abortBackendTtsFetch();
        stopSharedAudio();
        clearPauseTimer();
        clearFallbackWordTimer();
        resetFuseProgress();
        completedTokenIds.clear();
        pausedContext = null;
        activeBackendRun = null;
        currentUtterance = null;
        activeChunkIndex = -1;
        lastActiveTokenId = null;

        if (synth && (synth.speaking || synth.pending)) {
            try {
                synth.cancel();
            } catch (_) { }
        }

        const wasActive = playbackState !== "idle";
        playbackState = "idle";
        isPlaying = false;
        notifyActiveChunk(null);
        notifyWordProgress(null);
        updateControlsUi();
        if (!optionsStop.silent) {
            if (!isSupported) {
                updateStatus("このブラウザは音声読み上げに対応していません");
            } else if (startTokenId !== null) {
                const preview = buildStartPreviewText(startTokenId);
                updateStatus(preview ? `待機中（開始位置: "${preview}"）` : "待機中");
            } else if (chunks.length > 0) {
                updateStatus(`待機中（${chunks.length}チャンク）`);
            } else {
                updateStatus("待機中");
            }
        }
        if (wasActive) {
            notifyPlayState(false, "idle");
        }
    }

    function pausePlayback() {
        if (playbackState !== "playing") return;

        if (isUsingBackendAudio && sharedAudio && activeBackendRun) {
            clearKaraokeRaf();
            clearPauseProgressRaf();
            if (pauseTimerId !== null) {
                clearPauseTimer();
                pausedContext = {
                    engine: "backend",
                    mode: activeBackendRun.mode,
                    audioSegments: activeBackendRun.audioSegments,
                    segmentIndex: activeBackendRun.nextSegmentIndex,
                    waitingPause: true
                };
            } else {
                isAudioActivelyPlaying = false;
                try {
                    sharedAudio.pause();
                } catch (_) { }
                pausedContext = {
                    engine: "backend",
                    mode: activeBackendRun.mode,
                    audioSegments: activeBackendRun.audioSegments,
                    segmentIndex: activeBackendRun.segmentIndex,
                    timeline: activeBackendRun.timeline,
                    chunkObj: activeBackendRun.chunkObj,
                    waitingPause: false
                };
            }
            playbackState = "paused";
            isPlaying = false;
            updateControlsUi();
            updateStatus(
                activeBackendRun.mode === "chunk" && activeChunkIndex >= 0
                    ? `一時停止中（チャンク ${activeChunkIndex + 1} / ${chunks.length}）`
                    : "一時停止中"
            );
            notifyPlayState(false, "paused");
            return;
        }

        // 端末音声（Web Speech API）フォールバック時は現在位置を保存してキャンセルし、再開時に同位置から再発話する
        sessionId += 1;
        clearPauseTimer();
        clearPauseProgressRaf();
        clearFallbackWordTimer();
        currentUtterance = null;
        if (synth && (synth.speaking || synth.pending)) {
            try {
                synth.cancel();
            } catch (_) { }
        }
        const effectiveMode =
            settings.mode === "chunk" && chunks.length > 0 ? "chunk" : "full";
        pausedContext = {
            engine: "webspeech",
            mode: effectiveMode,
            chunkIndex: activeChunkIndex >= 0 ? activeChunkIndex : 0,
            tokenId: lastActiveTokenId
        };
        playbackState = "paused";
        isPlaying = false;
        updateControlsUi();
        updateStatus(
            effectiveMode === "chunk" && activeChunkIndex >= 0
                ? `一時停止中（チャンク ${activeChunkIndex + 1} / ${chunks.length}）`
                : "一時停止中"
        );
        notifyPlayState(false, "paused");
    }

    function resumePlayback() {
        if (playbackState !== "paused" || !pausedContext) {
            startPlayback();
            return;
        }

        setPickMode(false);
        const ctx = pausedContext;
        pausedContext = null;

        if (ctx.engine === "backend" && sharedAudio) {
            const activeSession = sessionId;
            playbackState = "playing";
            isPlaying = true;
            updateControlsUi();
            notifyPlayState(true, "playing");

            if (ctx.waitingPause) {
                playBackendSegmentAt(
                    ctx.segmentIndex,
                    ctx.audioSegments,
                    ctx.mode,
                    activeSession,
                    null
                );
                return;
            }

            isUsingBackendAudio = true;
            isAudioActivelyPlaying = true;
            applyAudioPlaybackRate(sharedAudio);
            updateStatus(
                ctx.mode === "chunk"
                    ? `チャンク ${ctx.segmentIndex + 1} / ${ctx.audioSegments.length} を再生中`
                    : "全文を再生中"
            );

            const playPromise = sharedAudio.play();
            startKaraokeAudioSyncLoop(
                ctx.timeline,
                ctx.chunkObj,
                ctx.mode,
                activeSession,
                ctx.audioSegments,
                ctx.segmentIndex
            );
            if (playPromise && typeof playPromise.then === "function") {
                playPromise
                    .then(() => {
                        if (activeSession !== sessionId) return;
                        applyAudioPlaybackRate(sharedAudio);
                    })
                    .catch(() => {
                        if (activeSession !== sessionId) return;
                        finishPlayback("音声の再開に失敗しました（もう一度再生を押してください）");
                    });
            }
            return;
        }

        // 端末音声（Web Speech API）の再開
        sessionId += 1;
        const activeSession = sessionId;
        playbackState = "playing";
        isPlaying = true;
        updateControlsUi();
        notifyPlayState(true, "playing");
        startWebSpeechPlayback(activeSession, ctx.tokenId);
    }

    function createUtterance(text) {
        const utter = new window.SpeechSynthesisUtterance(text);
        const voice = getSelectedVoice();
        if (voice) {
            utter.voice = voice;
            utter.lang = voice.lang || "en-US";
        } else {
            utter.lang = "en-US";
        }
        utter.rate = settings.rate;
        utter.pitch = 1.0;
        utter.volume = 1.0;
        return utter;
    }

    function speakChunkAt(index, activeSession, startWordIdx = 0) {
        if (!synth || activeSession !== sessionId) return;

        if (index >= chunks.length) {
            if (settings.loop && chunks.length > 0) {
                clearFallbackWordTimer();
                completedTokenIds.clear();
                notifyActiveChunk(null);
                notifyWordProgress(null);
                const loopDelay = Math.max(400, settings.pauseMs);
                updateStatus("先頭から繰り返します...");
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    speakChunkAt(0, activeSession, 0);
                }, loopDelay);
                return;
            }
            finishPlayback("読み上げ完了");
            return;
        }

        const chunk = chunks[index];
        activeChunkIndex = index;
        notifyActiveChunk(chunk);
        updateStatus(`チャンク ${index + 1} / ${chunks.length} を再生中`);

        const sliced = sliceTextAndWordsFromIndex(chunk.text, chunk.words, startWordIdx);
        if (startWordIdx > 0 && Array.isArray(chunk.words)) {
            chunk.words.slice(0, startWordIdx).forEach((w) => completedTokenIds.add(w.id));
        }

        const utter = createUtterance(sliced.text || chunk.text);
        currentUtterance = utter;
        attachKaraokeTracking(utter, sliced.words, chunk, "chunk", activeSession);

        utter.onend = () => {
            if (activeSession !== sessionId) return;
            clearFallbackWordTimer();
            currentUtterance = null;
            if (Array.isArray(chunk.words)) {
                chunk.words.forEach((w) => completedTokenIds.add(w.id));
            } else if (Array.isArray(chunk.tokenIds)) {
                chunk.tokenIds.forEach((id) => completedTokenIds.add(id));
            }
            const nextIndex = index + 1;
            if (nextIndex >= chunks.length) {
                if (settings.loop) {
                    completedTokenIds.clear();
                    notifyActiveChunk(null);
                    notifyWordProgress(null);
                    const loopDelay = Math.max(500, settings.pauseMs);
                    updateStatus("先頭から繰り返します...");
                    pauseTimerId = setTimeout(() => {
                        pauseTimerId = null;
                        if (activeSession !== sessionId) return;
                        speakChunkAt(0, activeSession);
                    }, loopDelay);
                } else {
                    finishPlayback("読み上げ完了");
                }
                return;
            }

            if (settings.pauseMs > 0) {
                emitWordProgress(null, [], chunk, "chunk");
                updateStatus(`ポーズ中（次: ${nextIndex + 1} / ${chunks.length}）`);
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    speakChunkAt(nextIndex, activeSession);
                }, settings.pauseMs);
            } else {
                speakChunkAt(nextIndex, activeSession);
            }
        };

        utter.onerror = (event) => {
            if (activeSession !== sessionId) return;
            clearFallbackWordTimer();
            currentUtterance = null;
            const errCode = event && event.error ? String(event.error) : "";
            if (errCode === "canceled" || errCode === "interrupted") {
                return;
            }
            finishPlayback("音声の再生中にエラーが発生しました");
        };

        try {
            synth.speak(utter);
        } catch (_) {
            finishPlayback("音声の再生を開始できませんでした");
        }
    }

    function speakFullText(activeSession, startWordIdx = 0) {
        if (!synth || activeSession !== sessionId) return;
        const baseText = fullWords.length > 0 ? fullText : normalizeSpeakableText(fullText);
        if (!hasSpeakableChars(baseText)) {
            finishPlayback("読み上げ対象の英文がありません");
            return;
        }

        completedTokenIds.clear();
        if (startWordIdx > 0 && fullWords.length > 0) {
            fullWords.slice(0, startWordIdx).forEach((w) => completedTokenIds.add(w.id));
        }
        notifyActiveChunk(null);
        updateStatus("全文を再生中");

        const sliced = sliceTextAndWordsFromIndex(baseText, fullWords, startWordIdx);
        const utter = createUtterance(sliced.text || baseText);
        currentUtterance = utter;
        attachKaraokeTracking(utter, sliced.words, null, "full", activeSession);

        utter.onend = () => {
            if (activeSession !== sessionId) return;
            clearFallbackWordTimer();
            currentUtterance = null;
            if (settings.loop) {
                completedTokenIds.clear();
                notifyWordProgress(null);
                updateStatus("先頭から繰り返します...");
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    speakFullText(activeSession);
                }, 700);
            } else {
                finishPlayback("読み上げ完了");
            }
        };

        utter.onerror = (event) => {
            if (activeSession !== sessionId) return;
            clearFallbackWordTimer();
            currentUtterance = null;
            const errCode = event && event.error ? String(event.error) : "";
            if (errCode === "canceled" || errCode === "interrupted") {
                return;
            }
            finishPlayback("音声の再生中にエラーが発生しました");
        };

        try {
            synth.speak(utter);
        } catch (_) {
            finishPlayback("音声の再生を開始できませんでした");
        }
    }

    function startKaraokeAudioSyncLoop(
        timeline,
        chunkObj,
        mode,
        activeSession,
        audioSegments = null,
        segmentIndex = 0
    ) {
        clearKaraokeRaf();
        if (!sharedAudio) return;

        const hasTimeline = Array.isArray(timeline) && timeline.length > 0;
        let lastEmittedIdx = -1;

        function tick() {
            if (activeSession !== sessionId || !isAudioActivelyPlaying || !sharedAudio) {
                karaokeRafId = null;
                return;
            }
            const currentSec = sharedAudio.currentTime;
            if (Array.isArray(audioSegments) && audioSegments.length > 0) {
                setFuseProgress(
                    computeBackendFusePercent(audioSegments, segmentIndex, currentSec, mode, 0)
                );
            }

            if (hasTimeline) {
                const currentMs = currentSec * 1000;
                let matchedIdx = -1;
                for (let i = 0; i < timeline.length; i++) {
                    if (currentMs >= timeline[i].startMs - 25) {
                        matchedIdx = i;
                    } else {
                        break;
                    }
                }

                if (matchedIdx !== -1 && matchedIdx !== lastEmittedIdx) {
                    lastEmittedIdx = matchedIdx;
                    const entry = timeline[matchedIdx];
                    emitWordProgress(entry.tokenIds, entry.spokenBeforeIds, chunkObj, mode);
                }
            }

            karaokeRafId = requestAnimationFrame(tick);
        }

        karaokeRafId = requestAnimationFrame(tick);
    }

    function playBackendSegmentAt(
        index,
        audioSegments,
        mode,
        activeSession,
        seekTokenId = null
    ) {
        if (!sharedAudio || activeSession !== sessionId) return;

        const isChunkMode = mode === "chunk";
        const total = audioSegments.length;

        if (index >= total) {
            if (settings.loop && total > 0) {
                completedTokenIds.clear();
                notifyActiveChunk(null);
                notifyWordProgress(null);
                setFuseProgress(100);
                const loopDelay = isChunkMode ? Math.max(400, settings.pauseMs) : 700;
                updateStatus("先頭から繰り返します...");
                activeBackendRun = {
                    mode,
                    audioSegments,
                    segmentIndex: Math.max(0, total - 1),
                    nextSegmentIndex: 0,
                    timeline: [],
                    chunkObj: null
                };
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    setFuseProgress(0);
                    playBackendSegmentAt(0, audioSegments, mode, activeSession, null);
                }, loopDelay);
                return;
            }
            finishPlayback("読み上げ完了");
            return;
        }

        const seg = audioSegments[index];
        const chunkObj = isChunkMode ? chunks[index] || null : null;
        const words = isChunkMode
            ? (chunkObj && Array.isArray(chunkObj.words) ? chunkObj.words : [])
            : fullWords;

        if (isChunkMode) {
            activeChunkIndex = index;
            notifyActiveChunk(chunkObj);
            updateStatus(`チャンク ${index + 1} / ${total} を再生中`);
        } else {
            activeChunkIndex = -1;
            completedTokenIds.clear();
            notifyActiveChunk(null);
            updateStatus("全文を再生中");
        }

        let timeline = alignBoundariesToWords(seg.boundaries, words);
        let initialEntry = null;
        let pendingSeekSec = 0;

        if (Number.isInteger(seekTokenId) && timeline.length > 0) {
            initialEntry = findTimelineEntryForTokenId(timeline, seekTokenId);
            if (initialEntry && initialEntry.startMs > 0) {
                pendingSeekSec = Math.max(0, (initialEntry.startMs - 20) / 1000);
            }
        }
        if (!initialEntry && timeline.length > 0) {
            initialEntry = timeline[0];
        }
        if (initialEntry) {
            emitWordProgress(
                initialEntry.tokenIds,
                initialEntry.spokenBeforeIds,
                chunkObj,
                mode
            );
        }

        clearKaraokeRaf();
        clearPauseProgressRaf();
        sharedAudio.onended = null;
        sharedAudio.onerror = null;
        sharedAudio.onloadedmetadata = null;

        isUsingBackendAudio = true;
        isAudioActivelyPlaying = true;
        playbackState = "playing";
        isPlaying = true;
        setFuseProgress(
            computeBackendFusePercent(audioSegments, index, pendingSeekSec, mode, 0)
        );
        updateControlsUi();

        activeBackendRun = {
            mode,
            audioSegments,
            segmentIndex: index,
            nextSegmentIndex: index + 1,
            timeline,
            chunkObj
        };

        sharedAudio.muted = false;
        sharedAudio.src = seg.blobUrl;
        applyAudioPlaybackRate(sharedAudio);

        let seekApplied = false;
        function applyPendingSeekIfReady() {
            if (seekApplied) return;
            if (pendingSeekSec <= 0) {
                seekApplied = true;
                return;
            }
            try {
                const dur = sharedAudio.duration;
                const clamped =
                    Number.isFinite(dur) && dur > 0.1
                        ? Math.min(pendingSeekSec, Math.max(0, dur - 0.05))
                        : pendingSeekSec;
                sharedAudio.currentTime = clamped;
                seekApplied = true;
            } catch (_) { }
        }

        function startPlayNow() {
            if (activeSession !== sessionId || playbackState !== "playing") return;
            const playPromise = sharedAudio.play();
            startKaraokeAudioSyncLoop(
                timeline,
                chunkObj,
                mode,
                activeSession,
                audioSegments,
                index
            );
            if (playPromise && typeof playPromise.then === "function") {
                playPromise
                    .then(() => {
                        if (activeSession !== sessionId) return;
                        isAudioUnlocked = true;
                        applyAudioPlaybackRate(sharedAudio);
                    })
                    .catch(() => {
                        if (activeSession !== sessionId) return;
                        finishPlayback("音声の再生を開始できませんでした（もう一度再生を押してください）");
                    });
            }
        }

        const needsMetadataSeek =
            pendingSeekSec > 0 || (Number.isInteger(seekTokenId) && timeline.length === 0);

        sharedAudio.onloadedmetadata = () => {
            if (activeSession !== sessionId) return;
            if (Number.isFinite(sharedAudio.duration) && sharedAudio.duration > 0) {
                seg.durationMs = sharedAudio.duration * 1000;
            }
            applyAudioPlaybackRate(sharedAudio);
            if (timeline.length === 0 && words.length > 0) {
                timeline = buildDurationFallbackTimeline(sharedAudio.duration, words);
                if (activeBackendRun && activeBackendRun.segmentIndex === index) {
                    activeBackendRun.timeline = timeline;
                }
                if (Number.isInteger(seekTokenId) && timeline.length > 0) {
                    const matched = findTimelineEntryForTokenId(timeline, seekTokenId);
                    if (matched && matched.startMs > 0) {
                        pendingSeekSec = Math.max(0, (matched.startMs - 20) / 1000);
                        emitWordProgress(
                            matched.tokenIds,
                            matched.spokenBeforeIds,
                            chunkObj,
                            mode
                        );
                    }
                }
            }
            applyPendingSeekIfReady();
            if (needsMetadataSeek) {
                startPlayNow();
            } else if (playbackState === "playing") {
                startKaraokeAudioSyncLoop(
                    timeline,
                    chunkObj,
                    mode,
                    activeSession,
                    audioSegments,
                    index
                );
            }
        };

        sharedAudio.onended = () => {
            if (activeSession !== sessionId) return;
            clearKaraokeRaf();
            isAudioActivelyPlaying = false;

            if (Array.isArray(words) && words.length > 0) {
                words.forEach((w) => completedTokenIds.add(w.id));
            } else if (chunkObj && Array.isArray(chunkObj.tokenIds)) {
                chunkObj.tokenIds.forEach((id) => completedTokenIds.add(id));
            }

            const nextIndex = index + 1;
            if (nextIndex >= total) {
                setFuseProgress(100);
                if (settings.loop) {
                    completedTokenIds.clear();
                    notifyActiveChunk(null);
                    notifyWordProgress(null);
                    const loopDelay = isChunkMode ? Math.max(500, settings.pauseMs) : 700;
                    updateStatus("先頭から繰り返します...");
                    activeBackendRun = {
                        mode,
                        audioSegments,
                        segmentIndex: index,
                        nextSegmentIndex: 0,
                        timeline: [],
                        chunkObj: null
                    };
                    pauseTimerId = setTimeout(() => {
                        pauseTimerId = null;
                        if (activeSession !== sessionId) return;
                        setFuseProgress(0);
                        playBackendSegmentAt(0, audioSegments, mode, activeSession, null);
                    }, loopDelay);
                } else {
                    finishPlayback("読み上げ完了");
                }
                return;
            }

            if (isChunkMode && settings.pauseMs > 0) {
                emitWordProgress(null, [], chunkObj, mode);
                updateStatus(`ポーズ中（次: ${nextIndex + 1} / ${total}）`);
                activeBackendRun = {
                    mode,
                    audioSegments,
                    segmentIndex: index,
                    nextSegmentIndex: nextIndex,
                    timeline: [],
                    chunkObj
                };
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    clearPauseProgressRaf();
                    if (activeSession !== sessionId) return;
                    playBackendSegmentAt(nextIndex, audioSegments, mode, activeSession, null);
                }, settings.pauseMs);
                startPauseFuseLoop(audioSegments, index, mode, activeSession);
            } else {
                playBackendSegmentAt(nextIndex, audioSegments, mode, activeSession, null);
            }
        };

        sharedAudio.onerror = () => {
            if (activeSession !== sessionId) return;
            clearKaraokeRaf();
            clearPauseProgressRaf();
            isAudioActivelyPlaying = false;
            finishPlayback("音声の再生中にエラーが発生しました");
        };

        if (needsMetadataSeek) {
            if (sharedAudio.readyState >= 1) {
                applyPendingSeekIfReady();
                startPlayNow();
            } else {
                try {
                    sharedAudio.load();
                } catch (_) {
                    startPlayNow();
                }
            }
        } else {
            startPlayNow();
        }
    }

    async function requestBackendTtsSegments(segmentTexts, voiceId, mode, signal) {
        const cacheKey = buildTtsCacheKey(voiceId, mode, segmentTexts);
        const cached = ttsAudioCache.get(cacheKey);
        if (cached) {
            return cached;
        }

        const token = typeof getAuthToken === "function" ? getAuthToken() : "";
        if (!token) {
            const err = new Error("AUTH_REQUIRED");
            err.code = "AUTH_REQUIRED";
            throw err;
        }

        const response = await fetch(`${apiBaseUrl}/tts/english`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                segments: segmentTexts,
                voice: voiceId
            }),
            signal
        });

        if (response.status === 401 || response.status === 403) {
            const err = new Error("AUTH_REQUIRED");
            err.code = "AUTH_REQUIRED";
            throw err;
        }

        if (!response.ok) {
            let detail = "";
            try {
                const errJson = await response.json();
                if (errJson && errJson.detail) detail = String(errJson.detail);
            } catch (_) { }
            throw new Error(detail || `TTS HTTP ${response.status}`);
        }

        const data = await response.json();
        const mimeType = (data && data.mime_type) || "audio/mpeg";
        const rawSegments = Array.isArray(data && data.segments) ? data.segments : [];
        if (rawSegments.length !== segmentTexts.length) {
            throw new Error("TTS segment count mismatch");
        }

        const built = rawSegments.map((seg) => ({
            text: seg.text || "",
            blobUrl: base64ToAudioBlobUrl(seg.audio_base64, mimeType),
            boundaries: Array.isArray(seg.boundaries) ? seg.boundaries : [],
            durationMs: 0
        }));

        hydrateSegmentDurations(built);
        setTtsCacheEntry(cacheKey, built);
        return built;
    }

    function prefetchCurrentTts() {
        if (!isBackendTtsEnabled || !isPanelOpen || !hasPlayableContent()) return;
        const effectiveMode =
            settings.mode === "chunk" && chunks.length > 0 ? "chunk" : "full";
        const voiceId = resolveBackendVoiceId();
        const segmentTexts =
            effectiveMode === "chunk"
                ? chunks.map((c) => c.text)
                : [fullWords.length > 0 ? fullText : normalizeSpeakableText(fullText)];
        if (segmentTexts.length === 0 || !segmentTexts.some((t) => hasSpeakableChars(t))) {
            return;
        }

        const cacheKey = buildTtsCacheKey(voiceId, effectiveMode, segmentTexts);
        if (ttsAudioCache.has(cacheKey)) return;
        if (inFlightPrefetch && inFlightPrefetch.cacheKey === cacheKey) return;

        abortPrefetch();
        const controller = new AbortController();
        prefetchAbortController = controller;

        const promise = requestBackendTtsSegments(
            segmentTexts,
            voiceId,
            effectiveMode,
            controller.signal
        ).finally(() => {
            if (prefetchAbortController === controller) {
                prefetchAbortController = null;
            }
            if (inFlightPrefetch && inFlightPrefetch.cacheKey === cacheKey) {
                inFlightPrefetch = null;
            }
        });

        inFlightPrefetch = { cacheKey, promise };
        promise.catch(() => { });
    }

    async function fetchBackendTtsSegments(segmentTexts, voiceId, mode, activeSession) {
        const cacheKey = buildTtsCacheKey(voiceId, mode, segmentTexts);
        const cached = ttsAudioCache.get(cacheKey);
        if (cached) {
            return cached;
        }

        if (inFlightPrefetch && inFlightPrefetch.cacheKey === cacheKey) {
            const prefetched = await inFlightPrefetch.promise;
            if (activeSession !== sessionId) return null;
            return prefetched;
        }

        abortPrefetch();
        abortBackendTtsFetch();
        const controller = new AbortController();
        ttsAbortController = controller;

        const built = await requestBackendTtsSegments(
            segmentTexts,
            voiceId,
            mode,
            controller.signal
        );
        if (activeSession !== sessionId) {
            return null;
        }
        return built;
    }

    function startWebSpeechPlayback(activeSession, overrideStartTokenId = startTokenId) {
        if (!isWebSpeechSupported || !synth) {
            finishPlayback("音声の生成に失敗しました");
            return;
        }
        refreshWebSpeechVoices();
        playbackState = "playing";
        isPlaying = true;
        updateControlsUi();
        if (settings.mode === "chunk" && chunks.length > 0) {
            const target = resolveStartTargetForChunkMode(overrideStartTokenId);
            markPriorChunksCompleted(target.chunkIndex);
            speakChunkAt(target.chunkIndex, activeSession, target.wordIndex);
        } else {
            const target = resolveStartTargetForFullMode(overrideStartTokenId);
            speakFullText(activeSession, target.wordIndex);
        }
    }

    function startPlayback(startOptions = {}) {
        if (!isSupported) {
            updateStatus("このブラウザは音声読み上げに対応していません");
            return;
        }
        if (!hasPlayableContent()) {
            updateStatus("読み上げ対象の英文がありません");
            return;
        }

        const effectiveStartTokenId = Number.isInteger(startOptions.fromTokenId)
            ? resolveValidStartTokenId(startOptions.fromTokenId)
            : startTokenId;

        setPickMode(false);
        sessionId += 1;
        const activeSession = sessionId;
        abortBackendTtsFetch();
        stopSharedAudio();
        clearPauseTimer();
        clearFallbackWordTimer();
        resetFuseProgress();
        completedTokenIds.clear();
        pausedContext = null;
        activeBackendRun = null;
        lastActiveTokenId = null;
        notifyWordProgress(null);
        currentUtterance = null;

        if (synth && (synth.speaking || synth.pending)) {
            try {
                synth.cancel();
            } catch (_) { }
        }

        const effectiveMode =
            settings.mode === "chunk" && chunks.length > 0 ? "chunk" : "full";
        const startChunkTarget =
            effectiveMode === "chunk"
                ? resolveStartTargetForChunkMode(effectiveStartTokenId)
                : null;
        const startFullTarget =
            effectiveMode === "full"
                ? resolveStartTargetForFullMode(effectiveStartTokenId)
                : null;

        if (isBackendTtsEnabled && sharedAudio) {
            const voiceId = resolveBackendVoiceId();
            const segmentTexts =
                effectiveMode === "chunk"
                    ? chunks.map((c) => c.text)
                    : [fullWords.length > 0 ? fullText : normalizeSpeakableText(fullText)];
            const cacheKey = buildTtsCacheKey(voiceId, effectiveMode, segmentTexts);
            const cached = ttsAudioCache.get(cacheKey);

            if (cached) {
                const startIndex = startChunkTarget ? startChunkTarget.chunkIndex : 0;
                const seekId = startChunkTarget
                    ? startChunkTarget.seekTokenId
                    : startFullTarget
                        ? startFullTarget.seekTokenId
                        : null;
                if (startChunkTarget && startIndex > 0) {
                    markPriorChunksCompleted(startIndex);
                }
                if (seekId !== null && !isAudioUnlocked) {
                    unlockSharedAudioSync();
                }
                playbackState = "playing";
                isPlaying = true;
                updateControlsUi();
                notifyPlayState(true, "playing");
                playBackendSegmentAt(startIndex, cached, effectiveMode, activeSession, seekId);
                return;
            }

            // 非同期取得中でも iPad Safari の自動再生制限を回避するため、クリック同期内でアンロック
            unlockSharedAudioSync();
            playbackState = "loading";
            isPlaying = true;
            updateControlsUi();
            notifyPlayState(true, "loading");
            updateStatus("音声を生成中...");

            fetchBackendTtsSegments(segmentTexts, voiceId, effectiveMode, activeSession)
                .then((audioSegments) => {
                    if (activeSession !== sessionId || !audioSegments) return;
                    const startIndex = startChunkTarget ? startChunkTarget.chunkIndex : 0;
                    const seekId = startChunkTarget
                        ? startChunkTarget.seekTokenId
                        : startFullTarget
                            ? startFullTarget.seekTokenId
                            : null;
                    if (startChunkTarget && startIndex > 0) {
                        markPriorChunksCompleted(startIndex);
                    }
                    playBackendSegmentAt(
                        startIndex,
                        audioSegments,
                        effectiveMode,
                        activeSession,
                        seekId
                    );
                })
                .catch((err) => {
                    if (err && err.name === "AbortError") return;
                    if (activeSession !== sessionId) return;
                    if (err && err.code === "AUTH_REQUIRED") {
                        finishPlayback("再ログインが必要です");
                        if (typeof onAuthRequired === "function") {
                            onAuthRequired();
                        }
                        return;
                    }
                    if (isWebSpeechSupported && synth) {
                        updateStatus("端末音声へ切り替えて再生中...");
                        startWebSpeechPlayback(activeSession, effectiveStartTokenId);
                    } else {
                        finishPlayback("音声の生成に失敗しました");
                    }
                });
            return;
        }

        playbackState = "playing";
        isPlaying = true;
        updateControlsUi();
        notifyPlayState(true, "playing");
        startWebSpeechPlayback(activeSession, effectiveStartTokenId);
    }

    function resetPanelDefaultsExceptKeepSettings() {
        abortPrefetch();
        setPickMode(false);
        startTokenId = null;
        startTokenSource = null;
        settings.mode = DEFAULT_SETTINGS.mode;
        settings.pauseMs = DEFAULT_SETTINGS.pauseMs;
        if (pauseSelect) {
            pauseSelect.value = String(settings.pauseMs);
        }
        saveSpeechSettings(settings);
        stop({ silent: true });
        notifyStartTokenChange();
        modeTabPill.reset();
        if (!isSupported) {
            updateStatus("このブラウザは音声読み上げに対応していません");
        } else if (chunks.length > 0) {
            updateStatus(`待機中（${chunks.length}チャンク）`);
        } else {
            updateStatus("待機中");
        }
    }

    function setPanelOpen(open, openOptions = {}) {
        const nextOpen = Boolean(open);
        if (isPanelOpen === nextOpen) return;
        isPanelOpen = nextOpen;
        if (!isPanelOpen) {
            resetPanelDefaultsExceptKeepSettings();
        }
        updateControlsUi();
        if (isPanelOpen) {
            loadBackendVoicesFromServer();
            prefetchCurrentTts();
            requestAnimationFrame(() => {
                if (isPanelOpen) {
                    modeTabPill.sync({ animate: false });
                }
            });
        }
        if (!openOptions.silent) {
            notifyPanelOpen(isPanelOpen);
        }
    }

    function setMode(nextMode, modeOptions = {}) {
        const normalized = nextMode === "full" ? "full" : "chunk";
        if (settings.mode === normalized) return;
        const prevState = playbackState;
        const resumeFromToken =
            prevState === "playing" || prevState === "paused"
                ? lastActiveTokenId
                : null;
        settings.mode = normalized;
        saveSpeechSettings(settings);
        if (prevState === "paused") {
            stop({ silent: true });
        }
        updateControlsUi();
        if (isPanelOpen) {
            modeTabPill.sync({ animate: Boolean(modeOptions && modeOptions.animate) });
        }
        if (
            (prevState === "playing" || prevState === "loading") &&
            !(modeOptions && modeOptions.silent)
        ) {
            startPlayback(
                Number.isInteger(resumeFromToken)
                    ? { fromTokenId: resumeFromToken }
                    : {}
            );
        }
    }

    function setContent(nextFullText, nextChunks = [], nextFullWords = []) {
        abortPrefetch();
        setPickMode(false, { silent: true });
        startTokenId = null;
        startTokenSource = null;
        stop({ silent: true });
        fullWords = Array.isArray(nextFullWords) ? nextFullWords : [];
        fullText =
            fullWords.length > 0
                ? String(nextFullText || "")
                : normalizeSpeakableText(nextFullText);
        chunks = Array.isArray(nextChunks)
            ? nextChunks
                .map((item, idx) => {
                    const words = Array.isArray(item.words) ? item.words : [];
                    const text =
                        words.length > 0
                            ? String(item.text || "")
                            : normalizeSpeakableText(item.text);
                    return {
                        index: Number.isInteger(item.index) ? item.index : idx,
                        text,
                        tokenIds: Array.isArray(item.tokenIds) ? item.tokenIds : [],
                        topChunkIndices: Array.isArray(item.topChunkIndices)
                            ? item.topChunkIndices
                            : [],
                        words
                    };
                })
                .filter((item) => hasSpeakableChars(item.text))
            : [];

        notifyPickModeChange();
        notifyStartTokenChange();
        updateControlsUi();
        if (!isSupported) {
            updateStatus("このブラウザは音声読み上げに対応していません");
        } else if (chunks.length > 0) {
            updateStatus(`待機中（${chunks.length}チャンク）`);
        } else {
            updateStatus("待機中");
        }
    }

    // 初期値のUI反映
    if (rateSelect) {
        rateSelect.value = String(settings.rate);
        if (!rateSelect.value) {
            settings.rate = 1.0;
            rateSelect.value = "1";
        }
    }
    if (pauseSelect) {
        pauseSelect.value = String(settings.pauseMs);
        if (!pauseSelect.value) {
            settings.pauseMs = 700;
            pauseSelect.value = "700";
        }
    }
    if (loopCheckbox) {
        loopCheckbox.checked = settings.loop;
    }

    // イベント登録
    if (toggleBtn) {
        toggleBtn.addEventListener("click", () => {
            setPanelOpen(!isPanelOpen);
        });
    }

    if (playBtn) {
        playBtn.addEventListener("click", () => {
            if (playbackState === "playing") {
                pausePlayback();
            } else if (playbackState === "paused") {
                resumePlayback();
            } else if (playbackState === "idle") {
                startPlayback();
            }
        });
    }

    if (stopBtn) {
        stopBtn.addEventListener("click", () => {
            stop();
        });
    }

    if (pickStartBtn) {
        pickStartBtn.addEventListener("click", () => {
            setPickMode(!isPickMode);
        });
    }

    if (startResetBtn) {
        startResetBtn.addEventListener("click", () => {
            clearStartTokenId();
        });
    }

    if (modeChunkBtn) {
        modeChunkBtn.addEventListener("click", () => {
            setMode("chunk", { animate: true });
        });
    }

    if (modeFullBtn) {
        modeFullBtn.addEventListener("click", () => {
            setMode("full", { animate: true });
        });
    }

    if (rateSelect) {
        rateSelect.addEventListener("change", () => {
            const val = Number(rateSelect.value);
            if (Number.isFinite(val)) {
                settings.rate = val;
                saveSpeechSettings(settings);
                if (playbackState === "playing") {
                    if (isUsingBackendAudio && sharedAudio) {
                        applyAudioPlaybackRate(sharedAudio);
                    } else {
                        startPlayback(
                            Number.isInteger(lastActiveTokenId)
                                ? { fromTokenId: lastActiveTokenId }
                                : {}
                        );
                    }
                } else if (playbackState === "paused" && isUsingBackendAudio && sharedAudio) {
                    applyAudioPlaybackRate(sharedAudio);
                }
            }
        });
    }

    if (pauseSelect) {
        pauseSelect.addEventListener("change", () => {
            const val = Number(pauseSelect.value);
            if (Number.isFinite(val)) {
                settings.pauseMs = val;
                saveSpeechSettings(settings);
            }
        });
    }

    if (voiceSelect) {
        voiceSelect.addEventListener("change", () => {
            if (isBackendTtsEnabled) {
                settings.backendVoiceId = voiceSelect.value || DEFAULT_BACKEND_VOICE;
            } else {
                settings.voiceURI = voiceSelect.value || "";
            }
            saveSpeechSettings(settings);
            if (playbackState === "playing" || playbackState === "loading") {
                startPlayback(
                    Number.isInteger(lastActiveTokenId)
                        ? { fromTokenId: lastActiveTokenId }
                        : {}
                );
            } else if (playbackState === "paused") {
                stop({ silent: true });
            }
        });
    }

    if (loopCheckbox) {
        loopCheckbox.addEventListener("change", () => {
            settings.loop = Boolean(loopCheckbox.checked);
            saveSpeechSettings(settings);
        });
    }

    if (isSupported) {
        populateVoices();
        if (isWebSpeechSupported && synth) {
            if (typeof synth.addEventListener === "function") {
                synth.addEventListener("voiceschanged", () => {
                    if (isBackendTtsEnabled) {
                        refreshWebSpeechVoices();
                    } else {
                        populateVoices();
                    }
                });
            } else {
                synth.onvoiceschanged = () => {
                    if (isBackendTtsEnabled) {
                        refreshWebSpeechVoices();
                    } else {
                        populateVoices();
                    }
                };
            }
        }
    } else {
        updateStatus("このブラウザは音声読み上げに対応していません");
    }

    window.addEventListener("beforeunload", () => stop({ silent: true }));
    window.addEventListener("pagehide", () => stop({ silent: true }));

    updateControlsUi();

    return {
        setContent,
        stop,
        pause: pausePlayback,
        resume: resumePlayback,
        start: startPlayback,
        setMode,
        setPanelOpen,
        setStartTokenId,
        clearStartTokenId,
        getStartTokenId: () => startTokenId,
        getStartTokenSource: () => startTokenSource,
        setPickMode,
        isPickMode: () => isPickMode,
        isPanelOpen: () => isPanelOpen,
        syncModeTabPill: (animate = false) => modeTabPill.sync({ animate }),
        isPlaying: () => playbackState === "playing" || playbackState === "loading",
        isPaused: () => playbackState === "paused",
        getPlaybackState: () => playbackState,
        isSupported: () => isSupported,
        getActiveChunkIndex: () => activeChunkIndex
    };
}