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
        onPanelOpenChange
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
    let isPlaying = false;
    let isAudioActivelyPlaying = false;
    let isUsingBackendAudio = false;
    let isAudioUnlocked = false;
    let sessionId = 0;
    let pauseTimerId = null;
    let fallbackWordTimerId = null;
    let karaokeRafId = null;
    let ttsAbortController = null;
    let currentUtterance = null;
    let activeChunkIndex = -1;
    const completedTokenIds = new Set();
    const ttsAudioCache = new Map();

    function clearKaraokeRaf() {
        if (karaokeRafId !== null) {
            cancelAnimationFrame(karaokeRafId);
            karaokeRafId = null;
        }
    }

    function abortBackendTtsFetch() {
        if (ttsAbortController) {
            ttsAbortController.abort();
            ttsAbortController = null;
        }
    }

    function stopSharedAudio() {
        clearKaraokeRaf();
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
                        if (!isAudioActivelyPlaying) {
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

    function notifyPlayState(playing) {
        if (typeof onPlayStateChange === "function") {
            onPlayStateChange(Boolean(playing));
        }
    }

    function notifyPanelOpen(open) {
        if (typeof onPanelOpenChange === "function") {
            onPanelOpenChange(Boolean(open));
        }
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
        if (toggleBtn) {
            toggleBtn.classList.toggle("is-active", isPanelOpen);
            toggleBtn.classList.toggle("is-speaking", isPlaying);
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
            playBtn.disabled = !isSupported || !hasPlayableContent();
            playBtn.classList.toggle("is-playing", isPlaying);
            playBtn.textContent = isPlaying ? "■ 停止" : "▶ 再生";
            playBtn.setAttribute("aria-pressed", String(isPlaying));
        }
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
        completedTokenIds.clear();
        currentUtterance = null;
        activeChunkIndex = -1;
        const wasPlaying = isPlaying;
        isPlaying = false;
        notifyActiveChunk(null);
        notifyWordProgress(null);
        updateControlsUi();
        updateStatus(statusMessage);
        if (wasPlaying) {
            notifyPlayState(false);
        }
    }

    function stop(optionsStop = {}) {
        sessionId += 1;
        abortBackendTtsFetch();
        stopSharedAudio();
        clearPauseTimer();
        clearFallbackWordTimer();
        completedTokenIds.clear();
        currentUtterance = null;
        activeChunkIndex = -1;

        if (synth && (synth.speaking || synth.pending)) {
            try {
                synth.cancel();
            } catch (_) { }
        }

        const wasPlaying = isPlaying;
        isPlaying = false;
        notifyActiveChunk(null);
        notifyWordProgress(null);
        updateControlsUi();
        if (!optionsStop.silent) {
            updateStatus(isSupported ? "待機中" : "このブラウザは音声読み上げに対応していません");
        }
        if (wasPlaying) {
            notifyPlayState(false);
        }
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

    function speakChunkAt(index, activeSession) {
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
                    speakChunkAt(0, activeSession);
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

        const utter = createUtterance(chunk.text);
        currentUtterance = utter;
        attachKaraokeTracking(utter, chunk.words, chunk, "chunk", activeSession);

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

    function speakFullText(activeSession) {
        if (!synth || activeSession !== sessionId) return;
        const text = fullWords.length > 0 ? fullText : normalizeSpeakableText(fullText);
        if (!hasSpeakableChars(text)) {
            finishPlayback("読み上げ対象の英文がありません");
            return;
        }

        completedTokenIds.clear();
        notifyActiveChunk(null);
        updateStatus("全文を再生中");

        const utter = createUtterance(text);
        currentUtterance = utter;
        attachKaraokeTracking(utter, fullWords, null, "full", activeSession);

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

    function startKaraokeAudioSyncLoop(timeline, chunkObj, mode, activeSession) {
        clearKaraokeRaf();
        if (!sharedAudio || !Array.isArray(timeline) || timeline.length === 0) return;

        let lastEmittedIdx = -1;

        function tick() {
            if (activeSession !== sessionId || !isAudioActivelyPlaying || !sharedAudio) {
                karaokeRafId = null;
                return;
            }
            const currentMs = sharedAudio.currentTime * 1000;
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

            karaokeRafId = requestAnimationFrame(tick);
        }

        karaokeRafId = requestAnimationFrame(tick);
    }

    function playBackendSegmentAt(index, audioSegments, mode, activeSession) {
        if (!sharedAudio || activeSession !== sessionId) return;

        const isChunkMode = mode === "chunk";
        const total = audioSegments.length;

        if (index >= total) {
            if (settings.loop && total > 0) {
                completedTokenIds.clear();
                notifyActiveChunk(null);
                notifyWordProgress(null);
                const loopDelay = isChunkMode ? Math.max(400, settings.pauseMs) : 700;
                updateStatus("先頭から繰り返します...");
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    playBackendSegmentAt(0, audioSegments, mode, activeSession);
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
        if (timeline.length > 0) {
            emitWordProgress(timeline[0].tokenIds, timeline[0].spokenBeforeIds, chunkObj, mode);
        }

        clearKaraokeRaf();
        sharedAudio.onended = null;
        sharedAudio.onerror = null;
        sharedAudio.onloadedmetadata = null;

        isUsingBackendAudio = true;
        isAudioActivelyPlaying = true;
        sharedAudio.muted = false;
        sharedAudio.src = seg.blobUrl;
        applyAudioPlaybackRate(sharedAudio);

        sharedAudio.onloadedmetadata = () => {
            if (activeSession !== sessionId) return;
            applyAudioPlaybackRate(sharedAudio);
            if (timeline.length === 0 && words.length > 0) {
                timeline = buildDurationFallbackTimeline(sharedAudio.duration, words);
                if (timeline.length > 0) {
                    startKaraokeAudioSyncLoop(timeline, chunkObj, mode, activeSession);
                }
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
                if (settings.loop) {
                    completedTokenIds.clear();
                    notifyActiveChunk(null);
                    notifyWordProgress(null);
                    const loopDelay = isChunkMode ? Math.max(500, settings.pauseMs) : 700;
                    updateStatus("先頭から繰り返します...");
                    pauseTimerId = setTimeout(() => {
                        pauseTimerId = null;
                        if (activeSession !== sessionId) return;
                        playBackendSegmentAt(0, audioSegments, mode, activeSession);
                    }, loopDelay);
                } else {
                    finishPlayback("読み上げ完了");
                }
                return;
            }

            if (isChunkMode && settings.pauseMs > 0) {
                emitWordProgress(null, [], chunkObj, mode);
                updateStatus(`ポーズ中（次: ${nextIndex + 1} / ${total}）`);
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    playBackendSegmentAt(nextIndex, audioSegments, mode, activeSession);
                }, settings.pauseMs);
            } else {
                playBackendSegmentAt(nextIndex, audioSegments, mode, activeSession);
            }
        };

        sharedAudio.onerror = () => {
            if (activeSession !== sessionId) return;
            clearKaraokeRaf();
            isAudioActivelyPlaying = false;
            finishPlayback("音声の再生中にエラーが発生しました");
        };

        const playPromise = sharedAudio.play();
        if (timeline.length > 0) {
            startKaraokeAudioSyncLoop(timeline, chunkObj, mode, activeSession);
        }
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

    async function fetchBackendTtsSegments(segmentTexts, voiceId, mode, activeSession) {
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

        abortBackendTtsFetch();
        const controller = new AbortController();
        ttsAbortController = controller;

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
            signal: controller.signal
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
        if (activeSession !== sessionId) {
            return null;
        }

        const mimeType = (data && data.mime_type) || "audio/mpeg";
        const rawSegments = Array.isArray(data && data.segments) ? data.segments : [];
        if (rawSegments.length !== segmentTexts.length) {
            throw new Error("TTS segment count mismatch");
        }

        const built = rawSegments.map((seg) => ({
            text: seg.text || "",
            blobUrl: base64ToAudioBlobUrl(seg.audio_base64, mimeType),
            boundaries: Array.isArray(seg.boundaries) ? seg.boundaries : []
        }));

        setTtsCacheEntry(cacheKey, built);
        return built;
    }

    function startWebSpeechPlayback(activeSession) {
        if (!isWebSpeechSupported || !synth) {
            finishPlayback("音声の生成に失敗しました");
            return;
        }
        refreshWebSpeechVoices();
        if (settings.mode === "chunk" && chunks.length > 0) {
            speakChunkAt(0, activeSession);
        } else {
            speakFullText(activeSession);
        }
    }

    function startPlayback() {
        if (!isSupported) {
            updateStatus("このブラウザは音声読み上げに対応していません");
            return;
        }
        if (!hasPlayableContent()) {
            updateStatus("読み上げ対象の英文がありません");
            return;
        }

        sessionId += 1;
        const activeSession = sessionId;
        abortBackendTtsFetch();
        stopSharedAudio();
        clearPauseTimer();
        clearFallbackWordTimer();
        completedTokenIds.clear();
        notifyWordProgress(null);
        currentUtterance = null;

        if (synth && (synth.speaking || synth.pending)) {
            try {
                synth.cancel();
            } catch (_) { }
        }

        isPlaying = true;
        updateControlsUi();
        notifyPlayState(true);

        const effectiveMode =
            settings.mode === "chunk" && chunks.length > 0 ? "chunk" : "full";

        if (isBackendTtsEnabled && sharedAudio) {
            const voiceId = resolveBackendVoiceId();
            const segmentTexts =
                effectiveMode === "chunk"
                    ? chunks.map((c) => c.text)
                    : [fullWords.length > 0 ? fullText : normalizeSpeakableText(fullText)];
            const cacheKey = buildTtsCacheKey(voiceId, effectiveMode, segmentTexts);
            const cached = ttsAudioCache.get(cacheKey);

            if (cached) {
                playBackendSegmentAt(0, cached, effectiveMode, activeSession);
                return;
            }

            // 非同期取得中でも iPad Safari の自動再生制限を回避するため、クリック同期内でアンロック
            unlockSharedAudioSync();
            updateStatus("音声を生成中...");

            fetchBackendTtsSegments(segmentTexts, voiceId, effectiveMode, activeSession)
                .then((audioSegments) => {
                    if (activeSession !== sessionId || !audioSegments) return;
                    playBackendSegmentAt(0, audioSegments, effectiveMode, activeSession);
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
                        startWebSpeechPlayback(activeSession);
                    } else {
                        finishPlayback("音声の生成に失敗しました");
                    }
                });
            return;
        }

        startWebSpeechPlayback(activeSession);
    }

    function setPanelOpen(open, openOptions = {}) {
        const nextOpen = Boolean(open);
        if (isPanelOpen === nextOpen) return;
        isPanelOpen = nextOpen;
        if (!isPanelOpen) {
            if (isPlaying) {
                stop();
            }
            modeTabPill.reset();
        }
        updateControlsUi();
        if (isPanelOpen) {
            loadBackendVoicesFromServer();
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
        const wasPlaying = isPlaying;
        settings.mode = normalized;
        saveSpeechSettings(settings);
        updateControlsUi();
        if (isPanelOpen) {
            modeTabPill.sync({ animate: Boolean(modeOptions && modeOptions.animate) });
        }
        if (wasPlaying && !(modeOptions && modeOptions.silent)) {
            startPlayback();
        }
    }

    function setContent(nextFullText, nextChunks = [], nextFullWords = []) {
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
            if (isPlaying) {
                stop();
            } else {
                startPlayback();
            }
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
                if (isPlaying) {
                    if (isUsingBackendAudio && sharedAudio) {
                        applyAudioPlaybackRate(sharedAudio);
                    } else {
                        startPlayback();
                    }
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
            if (isPlaying) {
                startPlayback();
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
        setMode,
        setPanelOpen,
        isPanelOpen: () => isPanelOpen,
        syncModeTabPill: (animate = false) => modeTabPill.sync({ animate }),
        isPlaying: () => isPlaying,
        isSupported: () => isSupported,
        getActiveChunkIndex: () => activeChunkIndex
    };
}