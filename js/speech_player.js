import { createSlidingTabPill } from "./tab_pill.js";

const SPEECH_SETTINGS_KEY = "svocm_speech_settings_v1";

const DEFAULT_SETTINGS = {
    mode: "chunk", // "chunk" | "full"
    rate: 1.0,
    pauseMs: 700,
    voiceURI: "",
    loop: false
};

function loadSpeechSettings() {
    try {
        const raw = localStorage.getItem(SPEECH_SETTINGS_KEY);
        if (!raw) return { ...DEFAULT_SETTINGS };
        const parsed = JSON.parse(raw);
        const rateNum = Number(parsed.rate);
        const pauseNum = Number(parsed.pauseMs);
        return {
            mode: "chunk",
            rate: Number.isFinite(rateNum) && rateNum >= 0.5 && rateNum <= 2.0 ? rateNum : 1.0,
            pauseMs: Number.isFinite(pauseNum) && pauseNum >= 0 && pauseNum <= 3000 ? pauseNum : 700,
            voiceURI: typeof parsed.voiceURI === "string" ? parsed.voiceURI : "",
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
                loop: settings.loop
            })
        );
    } catch (_) { }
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
        onActiveChunkChange,
        onWordProgress,
        onPlayStateChange,
        onPanelOpenChange
    } = options;

    const isSupported =
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance === "function";

    const synth = isSupported ? window.speechSynthesis : null;
    const settings = loadSpeechSettings();

    const resolvedModeTabsEl =
        modeTabsEl ||
        (modeChunkBtn ? modeChunkBtn.parentElement : null) ||
        (modeFullBtn ? modeFullBtn.parentElement : null);
    const modeTabPill = createSlidingTabPill(resolvedModeTabsEl, {
        buttonSelector: ".speech-mode-btn",
        activeClass: "active"
    });

    let fullText = "";
    let fullWords = [];
    let chunks = [];
    let englishVoices = [];
    let isPanelOpen = false;
    let isPlaying = false;
    let sessionId = 0;
    let pauseTimerId = null;
    let fallbackWordTimerId = null;
    let currentUtterance = null;
    let activeChunkIndex = -1;
    const completedTokenIds = new Set();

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

    function emitWordProgress(activeTokenId, currentSpokenIds, chunkObj, mode) {
        const spokenSet = new Set(completedTokenIds);
        if (Array.isArray(currentSpokenIds)) {
            currentSpokenIds.forEach((id) => spokenSet.add(id));
        }
        notifyWordProgress({
            activeTokenId: Number.isInteger(activeTokenId) ? activeTokenId : null,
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
            voiceSelect.disabled = !isSupported || englishVoices.length === 0;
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

    function populateVoices() {
        if (!synth || !voiceSelect) return;
        const allVoices = synth.getVoices() || [];
        const filtered = allVoices.filter((v) =>
            String(v.lang || "").toLowerCase().startsWith("en")
        );
        filtered.sort((a, b) => scoreEnglishVoice(b) - scoreEnglishVoice(a));
        englishVoices = filtered;

        voiceSelect.innerHTML = "";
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

    function startPlayback() {
        if (!isSupported || !synth) {
            updateStatus("このブラウザは音声読み上げに対応していません");
            return;
        }
        if (!hasPlayableContent()) {
            updateStatus("読み上げ対象の英文がありません");
            return;
        }

        sessionId += 1;
        const activeSession = sessionId;
        clearPauseTimer();
        clearFallbackWordTimer();
        completedTokenIds.clear();
        notifyWordProgress(null);
        currentUtterance = null;

        if (synth.speaking || synth.pending) {
            try {
                synth.cancel();
            } catch (_) { }
        }

        isPlaying = true;
        updateControlsUi();
        notifyPlayState(true);

        if (settings.mode === "chunk" && chunks.length > 0) {
            speakChunkAt(0, activeSession);
        } else {
            speakFullText(activeSession);
        }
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
                    startPlayback();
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
            settings.voiceURI = voiceSelect.value || "";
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

    if (isSupported && synth) {
        populateVoices();
        if (typeof synth.addEventListener === "function") {
            synth.addEventListener("voiceschanged", populateVoices);
        } else {
            synth.onvoiceschanged = populateVoices;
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