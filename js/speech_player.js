import { createSlidingTabPill } from "./tab_pill.js";

const SPEECH_SETTINGS_KEY = "svocm_speech_settings_v1";
const DEFAULT_BACKEND_VOICE = "en-US-AvaNeural";
const TTS_CACHE_LIMIT = 12;
const TTS_FETCH_TIMEOUT_MS = 25000;
const FUSE_UPDATE_INTERVAL_MS = 80;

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

function base64ToArrayBuffer(base64Str) {
    const binary = window.atob(base64Str);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

function decodeAudioDataSafe(audioCtx, arrayBuffer) {
    return new Promise((resolve, reject) => {
        if (!audioCtx || !arrayBuffer) {
            reject(new Error("Invalid audio buffer"));
            return;
        }
        const copy = arrayBuffer.slice(0);
        try {
            const maybePromise = audioCtx.decodeAudioData(
                copy,
                (decoded) => resolve(decoded),
                (err) => reject(err || new Error("Audio decode failed"))
            );
            if (maybePromise && typeof maybePromise.then === "function") {
                maybePromise.then(resolve, reject);
            }
        } catch (err) {
            reject(err);
        }
    });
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
        segmentUnit = "chunk",
        fixedPauseMs = null,
        getAuthToken,
        onAuthRequired,
        onActiveChunkChange,
        onWordProgress,
        onProgress,
        onPlayStateChange,
        onPanelOpenChange,
        onStartTokenChange,
        onPickModeChange
    } = options;

    const AudioContextClass =
        typeof window !== "undefined"
            ? window.AudioContext || window.webkitAudioContext || null
            : null;
    const isWebSpeechSupported =
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance === "function";
    const isBackendTtsEnabled =
        typeof apiBaseUrl === "string" &&
        apiBaseUrl.trim().length > 0 &&
        Boolean(AudioContextClass);
    const isSupported = isBackendTtsEnabled || isWebSpeechSupported;

    const synth = isWebSpeechSupported ? window.speechSynthesis : null;
    const settings = loadSpeechSettings();
    const isSentenceUnit = segmentUnit === "sentence";
    const resolvedFixedPauseMs =
        typeof fixedPauseMs === "number" && Number.isFinite(fixedPauseMs) && fixedPauseMs >= 0
            ? fixedPauseMs
            : null;

    function getEffectivePauseMs() {
        return resolvedFixedPauseMs !== null ? resolvedFixedPauseMs : settings.pauseMs;
    }

    function persistSpeechSettings() {
        if (resolvedFixedPauseMs !== null) {
            const latest = loadSpeechSettings();
            settings.pauseMs = latest.pauseMs;
        }
        saveSpeechSettings(settings);
    }

    function syncSettingsFromStorage() {
        const latest = loadSpeechSettings();
        settings.rate = latest.rate;
        settings.voiceURI = latest.voiceURI;
        settings.backendVoiceId = latest.backendVoiceId;
        settings.loop = latest.loop;
        if (resolvedFixedPauseMs === null) {
            settings.pauseMs = latest.pauseMs;
            if (pauseSelect) {
                pauseSelect.value = String(settings.pauseMs);
            }
        }
        if (rateSelect) {
            rateSelect.value = String(settings.rate);
        }
        if (voiceSelect) {
            const targetVoice = isBackendTtsEnabled
                ? resolveBackendVoiceId()
                : settings.voiceURI;
            if (targetVoice) {
                voiceSelect.value = targetVoice;
            }
        }
        if (loopCheckbox) {
            loopCheckbox.checked = settings.loop;
        }
    }

    function formatIdleStatus() {
        if (!isSupported) {
            return "このブラウザは音声読み上げに対応していません";
        }
        if (chunks.length > 0) {
            return isSentenceUnit
                ? `待機中（全${chunks.length}文）`
                : `待機中（${chunks.length}チャンク）`;
        }
        return "待機中";
    }

    function formatPlayingSegmentStatus(index, total) {
        return isSentenceUnit
            ? `${index + 1} / ${total} 文目を再生中`
            : `チャンク ${index + 1} / ${total} を再生中`;
    }

    function formatPausedSegmentStatus(index, total) {
        return isSentenceUnit
            ? `一時停止中（${index + 1} / ${total} 文目）`
            : `一時停止中（チャンク ${index + 1} / ${total}）`;
    }

    function formatPauseBetweenStatus(nextIndex, total) {
        return isSentenceUnit
            ? `次の文へ（${nextIndex + 1} / ${total} 文目）`
            : `ポーズ中（次: ${nextIndex + 1} / ${total}）`;
    }

    const resolvedModeTabsEl =
        modeTabsEl ||
        (modeChunkBtn ? modeChunkBtn.parentElement : null) ||
        (modeFullBtn ? modeFullBtn.parentElement : null);
    const modeTabPill = resolvedModeTabsEl
        ? createSlidingTabPill(resolvedModeTabsEl, {
            buttonSelector: ".speech-mode-btn",
            activeClass: "active"
        })
        : { sync: () => { }, reset: () => { } };
    const fuseProgressEl = playBtn
        ? playBtn.querySelector(".speech-fuse-progress")
        : null;

    let audioCtx = null;
    let currentSourceNode = null;
    let playbackAnchorOffsetSec = 0;
    let playbackAnchorCtxTime = 0;
    let playbackCurrentRate = 1.0;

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
    let isPickMode = false;
    let startTokenId = null;
    let startTokenSource = null; // "manual" | "highlight" | null
    let startSegmentIndex = 0;
    let startSegmentRatio = 0;
    let pausedContext = null;
    let activeBackendRun = null;
    let lastActiveTokenId = null;
    let sessionId = 0;
    let pauseTimerId = null;
    let pauseProgressRafId = null;
    let fallbackWordTimerId = null;
    let karaokeRafId = null;
    let ttsAbortController = null;
    let prefetchTimerId = null;
    let prefetchAbortController = null;
    let inFlightPrefetch = null;
    let currentUtterance = null;
    let activeChunkIndex = -1;
    let currentFuseElapsed = 0;
    let lastFuseDomUpdateTime = 0;
    let lastFuseRenderedValue = -1;
    const completedTokenIds = new Set();
    const ttsAudioCache = new Map();

    function getSafePlaybackRate() {
        return Number.isFinite(settings.rate) && settings.rate >= 0.5 && settings.rate <= 2.0
            ? settings.rate
            : 1.0;
    }

    function ensureAudioContext() {
        if (!AudioContextClass) return null;
        if (!audioCtx || audioCtx.state === "closed") {
            try {
                audioCtx = new AudioContextClass();
            } catch (_) {
                audioCtx = null;
            }
        }
        return audioCtx;
    }

    function unlockWebAudioSync() {
        const ctx = ensureAudioContext();
        if (!ctx) return null;
        try {
            if (ctx.state === "suspended" || ctx.state === "interrupted") {
                const p = ctx.resume();
                if (p && typeof p.catch === "function") {
                    p.catch(() => { });
                }
            }
            const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
            const silentSrc = ctx.createBufferSource();
            silentSrc.buffer = silentBuf;
            silentSrc.connect(ctx.destination);
            silentSrc.start(0);
            silentSrc.onended = () => {
                try {
                    silentSrc.disconnect();
                } catch (_) { }
            };
        } catch (_) { }
        return ctx;
    }

    function resumeAudioContextWithTimeout(ctx, timeoutMs = 1500) {
        if (!ctx) return Promise.resolve(false);
        if (ctx.state === "running") return Promise.resolve(true);
        return new Promise((resolve) => {
            let settled = false;
            const timer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    resolve(ctx.state === "running");
                }
            }, timeoutMs);
            try {
                const p = ctx.resume();
                if (p && typeof p.then === "function") {
                    p.then(
                        () => {
                            if (!settled) {
                                settled = true;
                                clearTimeout(timer);
                                resolve(ctx.state === "running");
                            }
                        },
                        () => {
                            if (!settled) {
                                settled = true;
                                clearTimeout(timer);
                                resolve(false);
                            }
                        }
                    );
                } else {
                    settled = true;
                    clearTimeout(timer);
                    resolve(ctx.state === "running");
                }
            } catch (_) {
                settled = true;
                clearTimeout(timer);
                resolve(false);
            }
        });
    }

    function getCurrentBufferTimeSec() {
        if (!audioCtx || !isAudioActivelyPlaying) {
            return playbackAnchorOffsetSec;
        }
        const elapsedCtx = Math.max(0, audioCtx.currentTime - playbackAnchorCtxTime);
        return playbackAnchorOffsetSec + elapsedCtx * playbackCurrentRate;
    }

    function applyWebAudioPlaybackRate() {
        const safeRate = getSafePlaybackRate();
        if (audioCtx && currentSourceNode && isAudioActivelyPlaying) {
            const nowOffset = getCurrentBufferTimeSec();
            playbackAnchorOffsetSec = nowOffset;
            playbackAnchorCtxTime = audioCtx.currentTime;
            playbackCurrentRate = safeRate;
            try {
                currentSourceNode.playbackRate.setValueAtTime(safeRate, audioCtx.currentTime);
            } catch (_) {
                currentSourceNode.playbackRate.value = safeRate;
            }
        } else {
            playbackCurrentRate = safeRate;
        }
    }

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

    function setFuseProgress(percent, force = false) {
        const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
        currentFuseElapsed = clamped;
        const now = performance.now();
        if (
            !force &&
            now - lastFuseDomUpdateTime < FUSE_UPDATE_INTERVAL_MS &&
            Math.abs(clamped - lastFuseRenderedValue) < 1.5
        ) {
            return;
        }
        if (!force && Math.abs(clamped - lastFuseRenderedValue) < 0.35) {
            return;
        }
        lastFuseDomUpdateTime = now;
        lastFuseRenderedValue = clamped;
        if (fuseProgressEl) {
            fuseProgressEl.style.strokeDashoffset = `${(-clamped).toFixed(2)}`;
        } else if (playBtn) {
            playBtn.style.setProperty("--speech-fuse-elapsed", clamped.toFixed(2));
        }
    }

    function resetFuseProgress() {
        clearPauseProgressRaf();
        setFuseProgress(0, true);
    }

    function abortBackendTtsFetch() {
        if (ttsAbortController) {
            ttsAbortController.abort();
            ttsAbortController = null;
        }
    }

    function clearPrefetchTimer() {
        if (prefetchTimerId !== null) {
            clearTimeout(prefetchTimerId);
            prefetchTimerId = null;
        }
    }

    function abortPrefetch() {
        clearPrefetchTimer();
        if (prefetchAbortController) {
            prefetchAbortController.abort();
            prefetchAbortController = null;
        }
        inFlightPrefetch = null;
    }

    function stopWebAudioSource() {
        clearKaraokeRaf();
        clearPauseProgressRaf();
        isAudioActivelyPlaying = false;
        isUsingBackendAudio = false;
        if (!currentSourceNode) return;
        const src = currentSourceNode;
        currentSourceNode = null;
        src.onended = null;
        try {
            src.stop(0);
        } catch (_) { }
        try {
            src.disconnect();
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

    function computeBackendFusePercent(audioSegments, segIndex, currentTimeSec, mode, pauseElapsedMs = 0) {
        if (!Array.isArray(audioSegments) || audioSegments.length === 0) return 0;
        const safeRate = getSafePlaybackRate();
        const isChunkMode = mode === "chunk";
        const pauseMs = isChunkMode ? Math.max(0, Number(getEffectivePauseMs()) || 0) : 0;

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
        const pauseDuration = Math.max(0, Number(getEffectivePauseMs()) || 0);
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

    async function ensureSegmentDecoded(ctx, seg) {
        if (!seg) return null;
        if (seg.audioBuffer) return seg.audioBuffer;
        if (!ctx || !seg.rawBuffer) return null;
        if (seg.decodePromise) {
            return seg.decodePromise;
        }
        const p = decodeAudioDataSafe(ctx, seg.rawBuffer)
            .then((decoded) => {
                seg.audioBuffer = decoded;
                if (decoded && Number.isFinite(decoded.duration) && decoded.duration > 0) {
                    seg.durationMs = decoded.duration * 1000;
                }
                seg.decodePromise = null;
                return decoded;
            })
            .catch((err) => {
                seg.decodePromise = null;
                throw err;
            });
        seg.decodePromise = p;
        return p;
    }

    function predecodeNextSegment(ctx, audioSegments, nextIndex, activeSession) {
        if (!ctx || !Array.isArray(audioSegments)) return;
        if (nextIndex < 0 || nextIndex >= audioSegments.length) return;
        const nextSeg = audioSegments[nextIndex];
        if (!nextSeg || nextSeg.audioBuffer || nextSeg.decodePromise) return;
        if (activeSession !== sessionId) return;
        ensureSegmentDecoded(ctx, nextSeg).catch(() => { });
    }

    function releaseDecodedAudioBuffers() {
        ttsAudioCache.forEach((segments) => {
            if (!Array.isArray(segments)) return;
            segments.forEach((seg) => {
                if (seg) {
                    seg.audioBuffer = null;
                    seg.decodePromise = null;
                }
            });
        });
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
                    if (seg) {
                        seg.audioBuffer = null;
                        seg.rawBuffer = null;
                        seg.decodePromise = null;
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

    function notifyProgress(info) {
        if (typeof onProgress === "function") {
            onProgress(info || null);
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
        stopWebAudioSource();
        clearPauseTimer();
        clearFallbackWordTimer();
        resetFuseProgress();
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
        startSegmentIndex = 0;
        startSegmentRatio = 0;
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
                updateStatus(formatIdleStatus());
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

            const segIdx =
                mode === "chunk" && chunkObj && Number.isInteger(chunkObj.index)
                    ? chunkObj.index
                    : 0;
            const segCnt = mode === "chunk" && chunks.length > 0 ? chunks.length : 1;
            notifyProgress({
                segmentIndex: segIdx,
                segmentCount: segCnt,
                segmentProgress: words.length > 0 ? (idx + 0.5) / words.length : 0,
                state: "playing"
            });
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

    let panelCollapseTimerId = null;
    let panelCollapseEndHandler = null;

    function clearPanelCollapseTransition() {
        if (panelCollapseTimerId !== null) {
            clearTimeout(panelCollapseTimerId);
            panelCollapseTimerId = null;
        }
        if (panelEl && panelCollapseEndHandler) {
            panelEl.removeEventListener("transitionend", panelCollapseEndHandler);
            panelCollapseEndHandler = null;
        }
    }

    function setPanelCollapseOpen(open, opts = {}) {
        if (!panelEl) return;
        const nextOpen = Boolean(open);
        if (!panelEl.classList.contains("smooth-collapse")) {
            panelEl.classList.toggle("hidden", !nextOpen);
            return;
        }

        const prefersReducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const animate = opts.animate !== false && !prefersReducedMotion;

        clearPanelCollapseTransition();

        if (nextOpen) {
            panelEl.setAttribute("aria-hidden", "false");
            panelEl.classList.remove("hidden");
            if (animate) {
                void panelEl.offsetHeight;
            }
            panelEl.classList.add("is-open");
            return;
        }

        panelEl.setAttribute("aria-hidden", "true");
        if (!animate || panelEl.classList.contains("hidden")) {
            panelEl.classList.remove("is-open");
            panelEl.classList.add("hidden");
            return;
        }

        panelEl.classList.remove("is-open");

        const finishClose = () => {
            clearPanelCollapseTransition();
            if (!panelEl.classList.contains("is-open")) {
                panelEl.classList.add("hidden");
            }
        };

        panelCollapseEndHandler = (e) => {
            if (e.target === panelEl && e.propertyName === "grid-template-rows") {
                finishClose();
            }
        };
        panelEl.addEventListener("transitionend", panelCollapseEndHandler);
        panelCollapseTimerId = setTimeout(finishClose, 340);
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
        stopWebAudioSource();
        clearPauseTimer();
        clearFallbackWordTimer();
        resetFuseProgress();
        completedTokenIds.clear();
        startSegmentIndex = 0;
        startSegmentRatio = 0;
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
        notifyProgress({
            segmentIndex: 0,
            segmentCount: chunks.length,
            segmentProgress: 0,
            state: "idle"
        });
        updateControlsUi();
        updateStatus(statusMessage);
        if (wasActive) {
            notifyPlayState(false, "idle");
        }
    }

    function stop(optionsStop = {}) {
        sessionId += 1;
        abortPrefetch();
        abortBackendTtsFetch();
        stopWebAudioSource();
        clearPauseTimer();
        clearFallbackWordTimer();
        resetFuseProgress();
        completedTokenIds.clear();
        startSegmentIndex = 0;
        startSegmentRatio = 0;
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
        notifyProgress({
            segmentIndex: 0,
            segmentCount: chunks.length,
            segmentProgress: 0,
            state: "idle"
        });
        updateControlsUi();
        if (!optionsStop.silent) {
            if (!isSupported) {
                updateStatus("このブラウザは音声読み上げに対応していません");
            } else if (startTokenId !== null) {
                const preview = buildStartPreviewText(startTokenId);
                updateStatus(preview ? `待機中（開始位置: "${preview}"）` : "待機中");
            } else {
                updateStatus(formatIdleStatus());
            }
        }
        if (wasActive) {
            notifyPlayState(false, "idle");
        }
    }

    function pausePlayback() {
        if (playbackState !== "playing") return;

        if (isUsingBackendAudio && activeBackendRun) {
            const run = activeBackendRun;
            if (pauseTimerId !== null) {
                clearPauseTimer();
                clearPauseProgressRaf();
                pausedContext = {
                    engine: "backend",
                    mode: run.mode,
                    audioSegments: run.audioSegments,
                    segmentIndex: run.nextSegmentIndex,
                    offsetSec: 0,
                    waitingPause: true
                };
            } else {
                const pausedOffsetSec = Math.max(0, getCurrentBufferTimeSec());
                stopWebAudioSource();
                pausedContext = {
                    engine: "backend",
                    mode: run.mode,
                    audioSegments: run.audioSegments,
                    segmentIndex: run.segmentIndex,
                    offsetSec: pausedOffsetSec,
                    timeline: run.timeline,
                    chunkObj: run.chunkObj,
                    waitingPause: false
                };
            }
            playbackState = "paused";
            isPlaying = false;
            updateControlsUi();
            updateStatus(
                run.mode === "chunk" && activeChunkIndex >= 0
                    ? formatPausedSegmentStatus(activeChunkIndex, chunks.length)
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
                ? formatPausedSegmentStatus(activeChunkIndex, chunks.length)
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

        if (ctx.engine === "backend" && isBackendTtsEnabled) {
            unlockWebAudioSync();
            const activeSession = sessionId;
            playbackState = "playing";
            isPlaying = true;
            updateControlsUi();
            notifyPlayState(true, "playing");

            playBackendSegmentAt(
                ctx.segmentIndex,
                ctx.audioSegments,
                ctx.mode,
                activeSession,
                null,
                ctx.waitingPause ? 0 : Math.max(0, Number(ctx.offsetSec) || 0),
                ctx.waitingPause ? 0 : Math.max(0, Number(ctx.seekRatio) || 0)
            );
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
                const loopDelay = Math.max(400, getEffectivePauseMs());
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
        updateStatus(formatPlayingSegmentStatus(index, chunks.length));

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
            const effPauseMs = getEffectivePauseMs();
            if (nextIndex >= chunks.length) {
                if (settings.loop) {
                    completedTokenIds.clear();
                    notifyActiveChunk(null);
                    notifyWordProgress(null);
                    const loopDelay = Math.max(500, effPauseMs);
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

            if (effPauseMs > 0) {
                emitWordProgress(null, [], chunk, "chunk");
                updateStatus(formatPauseBetweenStatus(nextIndex, chunks.length));
                pauseTimerId = setTimeout(() => {
                    pauseTimerId = null;
                    if (activeSession !== sessionId) return;
                    speakChunkAt(nextIndex, activeSession);
                }, effPauseMs);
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
        if (!audioCtx) return;

        const hasTimeline = Array.isArray(timeline) && timeline.length > 0;
        let lastEmittedIdx = -1;

        function tick() {
            if (activeSession !== sessionId || !isAudioActivelyPlaying || !audioCtx) {
                karaokeRafId = null;
                return;
            }
            const currentSec = getCurrentBufferTimeSec();
            if (Array.isArray(audioSegments) && audioSegments.length > 0) {
                setFuseProgress(
                    computeBackendFusePercent(audioSegments, segmentIndex, currentSec, mode, 0)
                );
                const curSeg = audioSegments[segmentIndex];
                const segDurSec =
                    curSeg && curSeg.audioBuffer && curSeg.audioBuffer.duration > 0
                        ? curSeg.audioBuffer.duration
                        : estimateSegmentBaseDurationMs(curSeg) / 1000;
                const segRatio =
                    segDurSec > 0
                        ? Math.max(0, Math.min(1, currentSec / segDurSec))
                        : 0;
                notifyProgress({
                    segmentIndex: mode === "chunk" ? segmentIndex : 0,
                    segmentCount: mode === "chunk" ? audioSegments.length : 1,
                    segmentProgress: segRatio,
                    state: "playing"
                });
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

    async function playBackendSegmentAt(
        index,
        audioSegments,
        mode,
        activeSession,
        seekTokenId = null,
        startOffsetSec = 0,
        startRatio = 0
    ) {
        if (activeSession !== sessionId) return;

        const isChunkMode = mode === "chunk";
        const total = audioSegments.length;

        if (index >= total) {
            if (settings.loop && total > 0) {
                completedTokenIds.clear();
                notifyActiveChunk(null);
                notifyWordProgress(null);
                setFuseProgress(100, true);
                const loopDelay = isChunkMode ? Math.max(400, getEffectivePauseMs()) : 700;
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
                    setFuseProgress(0, true);
                    playBackendSegmentAt(0, audioSegments, mode, activeSession, null, 0);
                }, loopDelay);
                return;
            }
            finishPlayback("読み上げ完了");
            return;
        }

        const ctx = ensureAudioContext();
        if (!ctx) {
            finishPlayback("音声の再生を開始できませんでした");
            return;
        }

        if (ctx.state === "suspended" || ctx.state === "interrupted") {
            const resumed = await resumeAudioContextWithTimeout(ctx, 1500);
            if (activeSession !== sessionId) return;
            if (!resumed && ctx.state !== "running") {
                finishPlayback("音声の再生を開始できませんでした（もう一度再生を押してください）");
                return;
            }
        }

        const seg = audioSegments[index];
        const chunkObj = isChunkMode ? chunks[index] || null : null;
        const words = isChunkMode
            ? (chunkObj && Array.isArray(chunkObj.words) ? chunkObj.words : [])
            : fullWords;

        let audioBuffer = seg.audioBuffer || null;
        if (!audioBuffer) {
            try {
                audioBuffer = await ensureSegmentDecoded(ctx, seg);
            } catch (_) {
                if (activeSession !== sessionId) return;
                finishPlayback("音声データの読み込みに失敗しました");
                return;
            }
        }

        if (activeSession !== sessionId) return;
        if (!audioBuffer || !Number.isFinite(audioBuffer.duration) || audioBuffer.duration <= 0) {
            playBackendSegmentAt(index + 1, audioSegments, mode, activeSession, null, 0);
            return;
        }

        seg.durationMs = audioBuffer.duration * 1000;

        if (isChunkMode) {
            activeChunkIndex = index;
            notifyActiveChunk(chunkObj);
            updateStatus(formatPlayingSegmentStatus(index, total));
        } else {
            activeChunkIndex = -1;
            completedTokenIds.clear();
            notifyActiveChunk(null);
            updateStatus("全文を再生中");
        }

        let timeline = alignBoundariesToWords(seg.boundaries, words);
        if (timeline.length === 0 && words.length > 0) {
            timeline = buildDurationFallbackTimeline(audioBuffer.duration, words);
        }

        let offsetSec = Math.max(0, Number(startOffsetSec) || 0);
        if (offsetSec === 0 && Number.isFinite(startRatio) && startRatio > 0) {
            offsetSec = Math.min(
                Math.max(0, startRatio) * audioBuffer.duration,
                Math.max(0, audioBuffer.duration - 0.05)
            );
        }
        let initialEntry = null;

        if (offsetSec > 0 && timeline.length > 0) {
            const offsetMs = offsetSec * 1000;
            for (let i = 0; i < timeline.length; i++) {
                if (offsetMs >= timeline[i].startMs - 25) {
                    initialEntry = timeline[i];
                } else {
                    break;
                }
            }
        } else if (Number.isInteger(seekTokenId) && timeline.length > 0) {
            initialEntry = findTimelineEntryForTokenId(timeline, seekTokenId);
            if (initialEntry && initialEntry.startMs > 0) {
                offsetSec = Math.max(0, (initialEntry.startMs - 20) / 1000);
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

        if (offsetSec >= audioBuffer.duration - 0.03) {
            offsetSec = Math.max(0, audioBuffer.duration - 0.05);
        }

        stopWebAudioSource();

        const safeRate = getSafePlaybackRate();
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        try {
            source.playbackRate.setValueAtTime(safeRate, ctx.currentTime);
        } catch (_) {
            source.playbackRate.value = safeRate;
        }
        source.connect(ctx.destination);

        currentSourceNode = source;
        playbackAnchorOffsetSec = offsetSec;
        playbackAnchorCtxTime = ctx.currentTime;
        playbackCurrentRate = safeRate;
        isUsingBackendAudio = true;
        isAudioActivelyPlaying = true;
        playbackState = "playing";
        isPlaying = true;

        activeBackendRun = {
            mode,
            audioSegments,
            segmentIndex: index,
            nextSegmentIndex: index + 1,
            timeline,
            chunkObj
        };

        setFuseProgress(
            computeBackendFusePercent(audioSegments, index, offsetSec, mode, 0),
            true
        );
        notifyProgress({
            segmentIndex: isChunkMode ? index : 0,
            segmentCount: isChunkMode ? total : 1,
            segmentProgress:
                audioBuffer.duration > 0
                    ? Math.max(0, Math.min(1, offsetSec / audioBuffer.duration))
                    : 0,
            state: "playing"
        });
        updateControlsUi();

        source.onended = () => {
            if (activeSession !== sessionId || currentSourceNode !== source) return;
            currentSourceNode = null;
            clearKaraokeRaf();
            isAudioActivelyPlaying = false;
            try {
                source.disconnect();
            } catch (_) { }

            if (Array.isArray(words) && words.length > 0) {
                words.forEach((w) => completedTokenIds.add(w.id));
            } else if (chunkObj && Array.isArray(chunkObj.tokenIds)) {
                chunkObj.tokenIds.forEach((id) => completedTokenIds.add(id));
            }

            const nextIndex = index + 1;
            const effPauseMs = getEffectivePauseMs();
            if (nextIndex >= total) {
                setFuseProgress(100, true);
                if (settings.loop) {
                    completedTokenIds.clear();
                    notifyActiveChunk(null);
                    notifyWordProgress(null);
                    const loopDelay = isChunkMode ? Math.max(500, effPauseMs) : 700;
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
                        setFuseProgress(0, true);
                        playBackendSegmentAt(0, audioSegments, mode, activeSession, null, 0);
                    }, loopDelay);
                } else {
                    finishPlayback("読み上げ完了");
                }
                return;
            }

            if (isChunkMode && effPauseMs > 0) {
                emitWordProgress(null, [], chunkObj, mode);
                notifyProgress({
                    segmentIndex: index,
                    segmentCount: total,
                    segmentProgress: 1,
                    state: "playing"
                });
                updateStatus(formatPauseBetweenStatus(nextIndex, total));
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
                    playBackendSegmentAt(nextIndex, audioSegments, mode, activeSession, null, 0);
                }, effPauseMs);
                startPauseFuseLoop(audioSegments, index, mode, activeSession);
            } else {
                playBackendSegmentAt(nextIndex, audioSegments, mode, activeSession, null, 0);
            }
        };

        try {
            source.start(0, offsetSec);
        } catch (_) {
            stopWebAudioSource();
            finishPlayback("音声の再生を開始できませんでした（もう一度再生を押してください）");
            return;
        }

        startKaraokeAudioSyncLoop(
            timeline,
            chunkObj,
            mode,
            activeSession,
            audioSegments,
            index
        );

        // 再生開始後に次の1チャンクだけ直列先読みデコードして切替時の途切れを防ぐ
        if (index + 1 < total) {
            predecodeNextSegment(ctx, audioSegments, index + 1, activeSession);
        }
    }

    async function requestBackendTtsSegments(segmentTexts, voiceId, mode, externalSignal) {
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

        const reqController = new AbortController();
        let timedOut = false;
        const timeoutId = setTimeout(() => {
            timedOut = true;
            reqController.abort();
        }, TTS_FETCH_TIMEOUT_MS);

        const onExternalAbort = () => reqController.abort();
        if (externalSignal) {
            if (externalSignal.aborted) {
                clearTimeout(timeoutId);
                const abortErr = new Error("Aborted");
                abortErr.name = "AbortError";
                throw abortErr;
            }
            externalSignal.addEventListener("abort", onExternalAbort, { once: true });
        }

        let response;
        try {
            response = await fetch(`${apiBaseUrl}/tts/english`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    segments: segmentTexts,
                    voice: voiceId
                }),
                signal: reqController.signal
            });
        } catch (err) {
            if (timedOut) {
                const timeoutErr = new Error("TTS_TIMEOUT");
                timeoutErr.code = "TTS_TIMEOUT";
                throw timeoutErr;
            }
            throw err;
        } finally {
            clearTimeout(timeoutId);
            if (externalSignal) {
                externalSignal.removeEventListener("abort", onExternalAbort);
            }
        }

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
        const rawSegments = Array.isArray(data && data.segments) ? data.segments : [];
        if (rawSegments.length !== segmentTexts.length) {
            throw new Error("TTS segment count mismatch");
        }

        const built = rawSegments.map((seg) => ({
            text: seg.text || "",
            rawBuffer: base64ToArrayBuffer(seg.audio_base64),
            audioBuffer: null,
            decodePromise: null,
            boundaries: Array.isArray(seg.boundaries) ? seg.boundaries : [],
            durationMs: 0
        }));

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
            if (
                !Number.isInteger(overrideStartTokenId) &&
                (startSegmentIndex > 0 || startSegmentRatio > 0)
            ) {
                const segIdx = Math.max(0, Math.min(chunks.length - 1, startSegmentIndex));
                const segWords = Array.isArray(chunks[segIdx].words) ? chunks[segIdx].words : [];
                const wordIdx =
                    segWords.length > 0
                        ? Math.min(segWords.length - 1, Math.floor(startSegmentRatio * segWords.length))
                        : 0;
                markPriorChunksCompleted(segIdx);
                speakChunkAt(segIdx, activeSession, wordIdx);
            } else {
                const target = resolveStartTargetForChunkMode(overrideStartTokenId);
                markPriorChunksCompleted(target.chunkIndex);
                speakChunkAt(target.chunkIndex, activeSession, target.wordIndex);
            }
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

        if (Number.isInteger(startOptions.fromSegmentIndex) && chunks.length > 0) {
            startSegmentIndex = Math.max(
                0,
                Math.min(chunks.length - 1, startOptions.fromSegmentIndex)
            );
            startSegmentRatio = Math.max(
                0,
                Math.min(1, Number(startOptions.fromSegmentRatio) || 0)
            );
            startTokenId = null;
            startTokenSource = null;
        }

        const effectiveStartTokenId = Number.isInteger(startOptions.fromTokenId)
            ? resolveValidStartTokenId(startOptions.fromTokenId)
            : startTokenId;

        setPickMode(false);
        sessionId += 1;
        const activeSession = sessionId;
        abortBackendTtsFetch();
        stopWebAudioSource();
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
        const useSegmentStart =
            effectiveMode === "chunk" &&
            effectiveStartTokenId === null &&
            (startSegmentIndex > 0 || startSegmentRatio > 0);
        const startChunkTarget =
            effectiveMode === "chunk"
                ? (useSegmentStart
                    ? {
                        chunkIndex: Math.max(0, Math.min(chunks.length - 1, startSegmentIndex)),
                        wordIndex: 0,
                        seekTokenId: null,
                        startRatio: startSegmentRatio
                    }
                    : resolveStartTargetForChunkMode(effectiveStartTokenId))
                : null;
        const startFullTarget =
            effectiveMode === "full"
                ? resolveStartTargetForFullMode(effectiveStartTokenId)
                : null;

        if (isBackendTtsEnabled) {
            // タップ同期処理内で必ず Web Audio API をアンロックする
            unlockWebAudioSync();

            const voiceId = resolveBackendVoiceId();
            const segmentTexts =
                effectiveMode === "chunk"
                    ? chunks.map((c) => c.text)
                    : [fullWords.length > 0 ? fullText : normalizeSpeakableText(fullText)];
            const cacheKey = buildTtsCacheKey(voiceId, effectiveMode, segmentTexts);
            const cached = ttsAudioCache.get(cacheKey);

            if (cached) {
                const startIndex = startChunkTarget ? startChunkTarget.chunkIndex : 0;
                const startRatio =
                    startChunkTarget && Number.isFinite(startChunkTarget.startRatio)
                        ? startChunkTarget.startRatio
                        : 0;
                const seekId = startChunkTarget
                    ? startChunkTarget.seekTokenId
                    : startFullTarget
                        ? startFullTarget.seekTokenId
                        : null;
                if (startChunkTarget && startIndex > 0) {
                    markPriorChunksCompleted(startIndex);
                }
                playbackState = "playing";
                isPlaying = true;
                updateControlsUi();
                notifyPlayState(true, "playing");
                playBackendSegmentAt(
                    startIndex,
                    cached,
                    effectiveMode,
                    activeSession,
                    seekId,
                    0,
                    startRatio
                );
                return;
            }

            playbackState = "loading";
            isPlaying = true;
            updateControlsUi();
            notifyPlayState(true, "loading");
            updateStatus("音声を生成中...");

            fetchBackendTtsSegments(segmentTexts, voiceId, effectiveMode, activeSession)
                .then((audioSegments) => {
                    if (activeSession !== sessionId || !audioSegments) return;
                    const useLatestSegment =
                        effectiveMode === "chunk" && effectiveStartTokenId === null;
                    const startIndex = useLatestSegment
                        ? Math.max(0, Math.min(chunks.length - 1, startSegmentIndex))
                        : (startChunkTarget ? startChunkTarget.chunkIndex : 0);
                    const startRatio = useLatestSegment
                        ? startSegmentRatio
                        : (startChunkTarget && Number.isFinite(startChunkTarget.startRatio)
                            ? startChunkTarget.startRatio
                            : 0);
                    const seekId = useLatestSegment
                        ? null
                        : (startChunkTarget
                            ? startChunkTarget.seekTokenId
                            : startFullTarget
                                ? startFullTarget.seekTokenId
                                : null);
                    if (effectiveMode === "chunk" && startIndex > 0) {
                        markPriorChunksCompleted(startIndex);
                    }
                    playBackendSegmentAt(
                        startIndex,
                        audioSegments,
                        effectiveMode,
                        activeSession,
                        seekId,
                        0,
                        startRatio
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
        startSegmentIndex = 0;
        startSegmentRatio = 0;
        settings.mode = DEFAULT_SETTINGS.mode;
        if (resolvedFixedPauseMs === null) {
            settings.pauseMs = DEFAULT_SETTINGS.pauseMs;
            if (pauseSelect) {
                pauseSelect.value = String(settings.pauseMs);
            }
            saveSpeechSettings(settings);
        }
        stop({ silent: true });
        notifyStartTokenChange();
        modeTabPill.reset();
        updateStatus(formatIdleStatus());
    }

    function schedulePrefetchCurrentTts(delayMs = 250) {
        clearPrefetchTimer();
        if (!isBackendTtsEnabled || !isPanelOpen || !hasPlayableContent()) return;
        prefetchTimerId = setTimeout(() => {
            prefetchTimerId = null;
            if (!isPanelOpen || playbackState !== "idle") return;
            prefetchCurrentTts();
        }, delayMs);
    }

    function setPanelOpen(open, openOptions = {}) {
        const nextOpen = Boolean(open);
        if (isPanelOpen === nextOpen) return;
        isPanelOpen = nextOpen;
        if (isPanelOpen) {
            syncSettingsFromStorage();
        } else {
            resetPanelDefaultsExceptKeepSettings();
        }
        setPanelCollapseOpen(isPanelOpen, { animate: !(openOptions && openOptions.silent) });
        updateControlsUi();
        if (isPanelOpen) {
            loadBackendVoicesFromServer();
            schedulePrefetchCurrentTts(250);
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
        persistSpeechSettings();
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
        startSegmentIndex = 0;
        startSegmentRatio = 0;
        stop({ silent: true });
        releaseDecodedAudioBuffers();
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
        notifyProgress({
            segmentIndex: 0,
            segmentCount: chunks.length,
            segmentProgress: 0,
            state: "idle"
        });
        updateControlsUi();
        updateStatus(formatIdleStatus());
    }

    function seekToSegment(segmentIndex, ratio = 0, seekOptions = {}) {
        if (!isSupported || chunks.length === 0) return false;
        const clampedIdx = Math.max(
            0,
            Math.min(chunks.length - 1, Math.floor(Number(segmentIndex) || 0))
        );
        const clampedRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
        const targetChunk = chunks[clampedIdx];
        if (!targetChunk) return false;

        startTokenId = null;
        startTokenSource = null;
        startSegmentIndex = clampedIdx;
        startSegmentRatio = clampedRatio;

        if (playbackState === "playing") {
            if (isUsingBackendAudio && activeBackendRun && activeBackendRun.mode === "chunk") {
                const audioSegments = activeBackendRun.audioSegments;
                sessionId += 1;
                const activeSession = sessionId;
                stopWebAudioSource();
                clearPauseTimer();
                clearPauseProgressRaf();
                markPriorChunksCompleted(clampedIdx);
                playBackendSegmentAt(
                    clampedIdx,
                    audioSegments,
                    "chunk",
                    activeSession,
                    null,
                    0,
                    clampedRatio
                );
                return true;
            }

            sessionId += 1;
            const activeSession = sessionId;
            clearPauseTimer();
            clearPauseProgressRaf();
            clearFallbackWordTimer();
            if (synth && (synth.speaking || synth.pending)) {
                try {
                    synth.cancel();
                } catch (_) { }
            }
            markPriorChunksCompleted(clampedIdx);
            const words = Array.isArray(targetChunk.words) ? targetChunk.words : [];
            const wordIdx =
                words.length > 0
                    ? Math.min(words.length - 1, Math.floor(clampedRatio * words.length))
                    : 0;
            speakChunkAt(clampedIdx, activeSession, wordIdx);
            return true;
        }

        if (playbackState === "loading") {
            activeChunkIndex = clampedIdx;
            notifyActiveChunk(targetChunk);
            notifyProgress({
                segmentIndex: clampedIdx,
                segmentCount: chunks.length,
                segmentProgress: clampedRatio,
                state: "loading"
            });
            return true;
        }

        if (playbackState === "paused" && pausedContext) {
            markPriorChunksCompleted(clampedIdx);
            activeChunkIndex = clampedIdx;
            const words = Array.isArray(targetChunk.words) ? targetChunk.words : [];
            const wordIdx =
                words.length > 0
                    ? Math.min(words.length - 1, Math.floor(clampedRatio * words.length))
                    : 0;
            const targetWord = words[wordIdx] || null;
            if (pausedContext.engine === "backend") {
                const seg =
                    Array.isArray(pausedContext.audioSegments)
                        ? pausedContext.audioSegments[clampedIdx]
                        : null;
                const offsetSec =
                    seg && seg.audioBuffer && seg.audioBuffer.duration > 0
                        ? Math.min(
                            clampedRatio * seg.audioBuffer.duration,
                            Math.max(0, seg.audioBuffer.duration - 0.05)
                        )
                        : 0;
                pausedContext = {
                    ...pausedContext,
                    segmentIndex: clampedIdx,
                    offsetSec,
                    seekRatio: offsetSec > 0 ? 0 : clampedRatio,
                    waitingPause: false
                };
                if (Array.isArray(pausedContext.audioSegments)) {
                    const segDurSec =
                        seg && seg.audioBuffer && seg.audioBuffer.duration > 0
                            ? seg.audioBuffer.duration
                            : estimateSegmentBaseDurationMs(seg) / 1000;
                    const curSec = offsetSec > 0 ? offsetSec : clampedRatio * segDurSec;
                    setFuseProgress(
                        computeBackendFusePercent(
                            pausedContext.audioSegments,
                            clampedIdx,
                            curSec,
                            pausedContext.mode,
                            0
                        ),
                        true
                    );
                }
            } else {
                pausedContext = {
                    ...pausedContext,
                    chunkIndex: clampedIdx,
                    tokenId: targetWord ? targetWord.id : null
                };
            }
            notifyActiveChunk(targetChunk);
            if (targetWord) {
                emitWordProgress(
                    targetWord.id,
                    words.slice(0, wordIdx).map((w) => w.id),
                    targetChunk,
                    "chunk"
                );
            } else {
                notifyWordProgress(null);
            }
            notifyProgress({
                segmentIndex: clampedIdx,
                segmentCount: chunks.length,
                segmentProgress: clampedRatio,
                state: "paused"
            });
            updateStatus(formatPausedSegmentStatus(clampedIdx, chunks.length));
            return true;
        }

        if (seekOptions && seekOptions.autoPlay) {
            startPlayback({ fromSegmentIndex: clampedIdx, fromSegmentRatio: clampedRatio });
            return true;
        }
        notifyProgress({
            segmentIndex: clampedIdx,
            segmentCount: chunks.length,
            segmentProgress: clampedRatio,
            state: "idle"
        });
        updateStatus(
            isSentenceUnit
                ? `開始位置: ${clampedIdx + 1}文目`
                : `開始位置: チャンク ${clampedIdx + 1}`
        );
        return true;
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
                persistSpeechSettings();
                if (playbackState === "playing") {
                    if (isUsingBackendAudio) {
                        applyWebAudioPlaybackRate();
                    } else {
                        startPlayback(
                            Number.isInteger(lastActiveTokenId)
                                ? { fromTokenId: lastActiveTokenId }
                                : {}
                        );
                    }
                } else if (playbackState === "paused" && isUsingBackendAudio) {
                    applyWebAudioPlaybackRate();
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
            persistSpeechSettings();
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
            persistSpeechSettings();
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

    setPanelCollapseOpen(isPanelOpen, { animate: false });
    updateControlsUi();

    return {
        setContent,
        stop,
        pause: pausePlayback,
        resume: resumePlayback,
        start: startPlayback,
        seekToSegment,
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