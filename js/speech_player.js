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
        const mode = parsed.mode === "full" ? "full" : "chunk";
        const rateNum = Number(parsed.rate);
        const pauseNum = Number(parsed.pauseMs);
        return {
            mode,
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
        localStorage.setItem(SPEECH_SETTINGS_KEY, JSON.stringify(settings));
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
    let chunks = [];
    let englishVoices = [];
    let isPanelOpen = false;
    let isPlaying = false;
    let sessionId = 0;
    let pauseTimerId = null;
    let currentUtterance = null;
    let activeChunkIndex = -1;

    function notifyActiveChunk(chunk) {
        if (typeof onActiveChunkChange === "function") {
            onActiveChunkChange(chunk || null);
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
        currentUtterance = null;
        activeChunkIndex = -1;
        const wasPlaying = isPlaying;
        isPlaying = false;
        notifyActiveChunk(null);
        updateControlsUi();
        updateStatus(statusMessage);
        if (wasPlaying) {
            notifyPlayState(false);
        }
    }

    function stop(optionsStop = {}) {
        sessionId += 1;
        clearPauseTimer();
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
                notifyActiveChunk(null);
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

        utter.onend = () => {
            if (activeSession !== sessionId) return;
            currentUtterance = null;
            const nextIndex = index + 1;
            if (nextIndex >= chunks.length) {
                if (settings.loop) {
                    notifyActiveChunk(null);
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
        const text = normalizeSpeakableText(fullText);
        if (!hasSpeakableChars(text)) {
            finishPlayback("読み上げ対象の英文がありません");
            return;
        }

        notifyActiveChunk(null);
        updateStatus("全文を再生中");

        const utter = createUtterance(text);
        currentUtterance = utter;

        utter.onend = () => {
            if (activeSession !== sessionId) return;
            currentUtterance = null;
            if (settings.loop) {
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

    function setContent(nextFullText, nextChunks = []) {
        stop({ silent: true });
        fullText = normalizeSpeakableText(nextFullText);
        chunks = Array.isArray(nextChunks)
            ? nextChunks
                .map((item, idx) => ({
                    index: Number.isInteger(item.index) ? item.index : idx,
                    text: normalizeSpeakableText(item.text),
                    tokenIds: Array.isArray(item.tokenIds) ? item.tokenIds : []
                }))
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
            if (settings.mode === "chunk") return;
            const wasPlaying = isPlaying;
            settings.mode = "chunk";
            saveSpeechSettings(settings);
            updateControlsUi();
            modeTabPill.sync({ animate: true });
            if (wasPlaying) {
                startPlayback();
            }
        });
    }

    if (modeFullBtn) {
        modeFullBtn.addEventListener("click", () => {
            if (settings.mode === "full") return;
            const wasPlaying = isPlaying;
            settings.mode = "full";
            saveSpeechSettings(settings);
            updateControlsUi();
            modeTabPill.sync({ animate: true });
            if (wasPlaying) {
                startPlayback();
            }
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
        setPanelOpen,
        isPanelOpen: () => isPanelOpen,
        syncModeTabPill: (animate = false) => modeTabPill.sync({ animate }),
        isPlaying: () => isPlaying,
        isSupported: () => isSupported,
        getActiveChunkIndex: () => activeChunkIndex
    };
}