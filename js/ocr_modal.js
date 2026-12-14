const MAX_SOURCE_SIDE = 2200;
const MAX_EXPORT_SIDE = 1600;
const JPEG_QUALITY = 0.88;
const HANDLE_HIT_RADIUS = 22;
const HANDLE_DRAW_SIZE = 10;
const DEFAULT_CROP = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("画像の読み込みに失敗しました。別の画像でお試しください。"));
        };
        img.src = objectUrl;
    });
}

function createWorkingCanvasFromImage(img) {
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
        throw new Error("画像サイズが正しく読み取れませんでした。");
    }

    const longest = Math.max(naturalW, naturalH);
    const scale = longest > MAX_SOURCE_SIDE ? MAX_SOURCE_SIDE / longest : 1;
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
}

function rotateCanvas90(sourceCanvas, deltaDeg) {
    const rotated = document.createElement("canvas");
    rotated.width = sourceCanvas.height;
    rotated.height = sourceCanvas.width;

    const ctx = rotated.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rotated.width, rotated.height);
    ctx.translate(rotated.width / 2, rotated.height / 2);
    ctx.rotate((deltaDeg * Math.PI) / 180);
    ctx.drawImage(
        sourceCanvas,
        -sourceCanvas.width / 2,
        -sourceCanvas.height / 2
    );
    return rotated;
}

export function initOcrModal({
    apiBaseUrl,
    getAuthToken,
    onAuthError,
    onApplyText,
    onAnalyzeText,
    onServerOnline
}) {
    const openBtn = document.getElementById("ocr-open-btn");
    const fileInput = document.getElementById("ocr-file-input");
    const modal = document.getElementById("ocr-modal");
    const modelBadgeEl = document.getElementById("ocr-model-badge");
    const closeBtn = document.getElementById("ocr-close-btn");
    const errorBox = document.getElementById("ocr-error");

    const cropStep = document.getElementById("ocr-crop-step");
    const rotateLeftBtn = document.getElementById("ocr-rotate-left-btn");
    const rotateRightBtn = document.getElementById("ocr-rotate-right-btn");
    const selectAllBtn = document.getElementById("ocr-select-all-btn");
    const reselectBtn = document.getElementById("ocr-reselect-btn");
    const canvas = document.getElementById("ocr-canvas");
    const canvasWrap = canvas ? canvas.parentElement : null;
    const cancelBtn = document.getElementById("ocr-cancel-btn");
    const extractBtn = document.getElementById("ocr-extract-btn");

    const loadingBox = document.getElementById("ocr-loading");

    const selectStep = document.getElementById("ocr-select-step");
    const sentenceCountEl = document.getElementById("ocr-sentence-count");
    const checkAllBtn = document.getElementById("ocr-check-all-btn");
    const uncheckAllBtn = document.getElementById("ocr-uncheck-all-btn");
    const backToCropBtn = document.getElementById("ocr-back-to-crop-btn");
    const emptyMsg = document.getElementById("ocr-empty-msg");
    const sentenceList = document.getElementById("ocr-sentence-list");
    const applyBtn = document.getElementById("ocr-apply-btn");
    const analyzeBtn = document.getElementById("ocr-analyze-btn");

    if (!openBtn || !fileInput || !modal || !canvas) {
        return {
            setConfiguredModel: () => {}
        };
    }

    const ctx = canvas.getContext("2d");

    let workingCanvas = null;
    let cropNorm = { ...DEFAULT_CROP };
    let dispW = 0;
    let dispH = 0;
    let dragState = null;
    let overlayPointerDown = false;
    let activeAbortController = null;
    let extractedSentences = [];
    let selectedIndices = new Set();
    let configuredModel = "";
    let lastUsedModel = "";

    function syncModelBadge() {
        if (!modelBadgeEl) return;
        const modelName = (lastUsedModel || configuredModel || "").trim();
        if (modelName) {
            modelBadgeEl.textContent = modelName;
            modelBadgeEl.classList.remove("hidden");
        } else {
            modelBadgeEl.textContent = "";
            modelBadgeEl.classList.add("hidden");
        }
    }

    function setConfiguredModel(modelName) {
        configuredModel = typeof modelName === "string" ? modelName.trim() : "";
        syncModelBadge();
    }

    function showError(msg) {
        if (!errorBox) return;
        errorBox.textContent = msg;
        errorBox.classList.remove("hidden");
    }

    function clearError() {
        if (!errorBox) return;
        errorBox.textContent = "";
        errorBox.classList.add("hidden");
    }

    function setStep(stepName) {
        cropStep.classList.toggle("hidden", stepName !== "crop");
        loadingBox.classList.toggle("hidden", stepName !== "loading");
        selectStep.classList.toggle("hidden", stepName !== "select");
    }

    function openModal() {
        modal.classList.remove("hidden");
        document.body.style.overflow = "hidden";
    }

    function closeModal() {
        if (activeAbortController) {
            activeAbortController.abort();
            activeAbortController = null;
        }
        dragState = null;
        clearError();
        modal.classList.add("hidden");
        document.body.style.overflow = "";
    }

    function isModalOpen() {
        return !modal.classList.contains("hidden");
    }

    function getCropDisplayRect() {
        const x1 = cropNorm.x * dispW;
        const y1 = cropNorm.y * dispH;
        const x2 = (cropNorm.x + cropNorm.w) * dispW;
        const y2 = (cropNorm.y + cropNorm.h) * dispH;
        return { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 };
    }

    function drawCropCanvas() {
        if (!workingCanvas || !dispW || !dispH) return;

        ctx.clearRect(0, 0, dispW, dispH);
        ctx.drawImage(workingCanvas, 0, 0, dispW, dispH);

        const { x1, y1, x2, y2, w, h } = getCropDisplayRect();

        // 選択範囲外を暗くマスク
        ctx.save();
        ctx.fillStyle = "rgba(15, 23, 42, 0.58)";
        ctx.beginPath();
        ctx.rect(0, 0, dispW, dispH);
        ctx.rect(x1, y1, w, h);
        ctx.fill("evenodd");

        // 補助グリッド（3分割線）
        if (w >= 48 && h >= 48) {
            ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x1 + w / 3, y1);
            ctx.lineTo(x1 + w / 3, y2);
            ctx.moveTo(x1 + (w * 2) / 3, y1);
            ctx.lineTo(x1 + (w * 2) / 3, y2);
            ctx.moveTo(x1, y1 + h / 3);
            ctx.lineTo(x2, y1 + h / 3);
            ctx.moveTo(x1, y1 + (h * 2) / 3);
            ctx.lineTo(x2, y1 + (h * 2) / 3);
            ctx.stroke();
        }

        // 選択枠の線（白の下地＋青枠で見やすさ確保）
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.strokeRect(x1, y1, w, h);
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(x1, y1, w, h);

        // 四隅ハンドル
        const half = HANDLE_DRAW_SIZE / 2;
        const corners = [
            [x1, y1],
            [x2, y1],
            [x1, y2],
            [x2, y2]
        ];
        corners.forEach(([cx, cy]) => {
            const hx = clamp(cx - half, 0, dispW - HANDLE_DRAW_SIZE);
            const hy = clamp(cy - half, 0, dispH - HANDLE_DRAW_SIZE);
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = "#2563eb";
            ctx.lineWidth = 2;
            ctx.fillRect(hx, hy, HANDLE_DRAW_SIZE, HANDLE_DRAW_SIZE);
            ctx.strokeRect(hx, hy, HANDLE_DRAW_SIZE, HANDLE_DRAW_SIZE);
        });

        ctx.restore();
    }

    function layoutCanvas() {
        if (!workingCanvas || !canvasWrap) return;

        const wrapRect = canvasWrap.getBoundingClientRect();
        const viewportH =
            window.visualViewport && window.visualViewport.height
                ? window.visualViewport.height
                : window.innerHeight;
        const maxW = Math.max((wrapRect.width || 320) - 16, 200);
        const maxH = Math.max(Math.min(viewportH * 0.55 - 16, 520), 200);

        const scale = Math.min(maxW / workingCanvas.width, maxH / workingCanvas.height);
        dispW = Math.max(1, Math.round(workingCanvas.width * scale));
        dispH = Math.max(1, Math.round(workingCanvas.height * scale));

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.style.width = `${dispW}px`;
        canvas.style.height = `${dispH}px`;
        canvas.width = Math.round(dispW * dpr);
        canvas.height = Math.round(dispH * dpr);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawCropCanvas();
    }

    function getPointerPos(e) {
        const rect = canvas.getBoundingClientRect();
        const x = clamp(e.clientX - rect.left, 0, dispW);
        const y = clamp(e.clientY - rect.top, 0, dispH);
        return { x, y };
    }

    function detectHitMode(px, py) {
        const { x1, y1, x2, y2 } = getCropDisplayRect();
        const corners = [
            { mode: "nw", x: x1, y: y1 },
            { mode: "ne", x: x2, y: y1 },
            { mode: "sw", x: x1, y: y2 },
            { mode: "se", x: x2, y: y2 }
        ];

        let bestMode = null;
        let bestDist = HANDLE_HIT_RADIUS;
        for (const c of corners) {
            const dist = Math.hypot(px - c.x, py - c.y);
            if (dist <= bestDist) {
                bestDist = dist;
                bestMode = c.mode;
            }
        }
        if (bestMode) return bestMode;

        if (px >= x1 && px <= x2 && py >= y1 && py <= y2) {
            return "move";
        }
        return "new";
    }

    function updateCanvasCursor(mode) {
        if (mode === "nw" || mode === "se") {
            canvas.style.cursor = "nwse-resize";
        } else if (mode === "ne" || mode === "sw") {
            canvas.style.cursor = "nesw-resize";
        } else if (mode === "move") {
            canvas.style.cursor = "move";
        } else {
            canvas.style.cursor = "crosshair";
        }
    }

    canvas.addEventListener("pointerdown", (e) => {
        if (!workingCanvas || !dispW || !dispH) return;
        e.preventDefault();
        const pos = getPointerPos(e);
        const mode = detectHitMode(pos.x, pos.y);
        const rect = getCropDisplayRect();

        dragState = {
            pointerId: e.pointerId,
            mode,
            startX: pos.x,
            startY: pos.y,
            origRect: rect,
            prevCropNorm: { ...cropNorm }
        };

        try {
            canvas.setPointerCapture(e.pointerId);
        } catch (_) {
            // ignore if capture is unsupported
        }
        updateCanvasCursor(mode);
    });

    canvas.addEventListener("pointermove", (e) => {
        if (!workingCanvas || !dispW || !dispH) return;
        const pos = getPointerPos(e);

        if (!dragState) {
            updateCanvasCursor(detectHitMode(pos.x, pos.y));
            return;
        }
        if (dragState.pointerId !== e.pointerId) return;

        e.preventDefault();
        const minPx = Math.min(28, dispW, dispH);
        const { mode, startX, startY, origRect } = dragState;
        let x1 = origRect.x1;
        let y1 = origRect.y1;
        let x2 = origRect.x2;
        let y2 = origRect.y2;

        if (mode === "move") {
            const dx = pos.x - startX;
            const dy = pos.y - startY;
            const w = origRect.w;
            const h = origRect.h;
            x1 = clamp(origRect.x1 + dx, 0, dispW - w);
            y1 = clamp(origRect.y1 + dy, 0, dispH - h);
            x2 = x1 + w;
            y2 = y1 + h;
        } else if (mode === "nw") {
            x1 = clamp(pos.x, 0, origRect.x2 - minPx);
            y1 = clamp(pos.y, 0, origRect.y2 - minPx);
        } else if (mode === "ne") {
            x2 = clamp(pos.x, origRect.x1 + minPx, dispW);
            y1 = clamp(pos.y, 0, origRect.y2 - minPx);
        } else if (mode === "sw") {
            x1 = clamp(pos.x, 0, origRect.x2 - minPx);
            y2 = clamp(pos.y, origRect.y1 + minPx, dispH);
        } else if (mode === "se") {
            x2 = clamp(pos.x, origRect.x1 + minPx, dispW);
            y2 = clamp(pos.y, origRect.y1 + minPx, dispH);
        } else if (mode === "new") {
            x1 = Math.min(startX, pos.x);
            y1 = Math.min(startY, pos.y);
            x2 = Math.max(startX, pos.x);
            y2 = Math.max(startY, pos.y);
        }

        cropNorm = {
            x: x1 / dispW,
            y: y1 / dispH,
            w: (x2 - x1) / dispW,
            h: (y2 - y1) / dispH
        };
        drawCropCanvas();
    });

    function finishPointerDrag(e) {
        if (!dragState || dragState.pointerId !== e.pointerId) return;

        if (dragState.mode === "new") {
            const { w, h } = getCropDisplayRect();
            const minPx = Math.min(20, dispW, dispH);
            if (w < minPx || h < minPx) {
                cropNorm = { ...dragState.prevCropNorm };
                drawCropCanvas();
            }
        }

        try {
            if (canvas.hasPointerCapture(e.pointerId)) {
                canvas.releasePointerCapture(e.pointerId);
            }
        } catch (_) {
            // ignore
        }
        dragState = null;
    }

    canvas.addEventListener("pointerup", finishPointerDrag);
    canvas.addEventListener("pointercancel", finishPointerDrag);

    function exportCroppedDataUrl() {
        if (!workingCanvas) {
            throw new Error("画像が読み込まれていません。");
        }

        const sx = clamp(Math.round(cropNorm.x * workingCanvas.width), 0, workingCanvas.width - 1);
        const sy = clamp(Math.round(cropNorm.y * workingCanvas.height), 0, workingCanvas.height - 1);
        const sw = clamp(Math.round(cropNorm.w * workingCanvas.width), 1, workingCanvas.width - sx);
        const sh = clamp(Math.round(cropNorm.h * workingCanvas.height), 1, workingCanvas.height - sy);

        const longest = Math.max(sw, sh);
        const scale = longest > MAX_EXPORT_SIDE ? MAX_EXPORT_SIDE / longest : 1;
        const outW = Math.max(1, Math.round(sw * scale));
        const outH = Math.max(1, Math.round(sh * scale));

        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = outW;
        exportCanvas.height = outH;
        const exportCtx = exportCanvas.getContext("2d");
        exportCtx.fillStyle = "#ffffff";
        exportCtx.fillRect(0, 0, outW, outH);
        exportCtx.drawImage(workingCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

        return exportCanvas.toDataURL("image/jpeg", JPEG_QUALITY);
    }

    function getSelectedText() {
        const ordered = Array.from(selectedIndices).sort((a, b) => a - b);
        return ordered
            .map((idx) => extractedSentences[idx])
            .filter(Boolean)
            .join(" ");
    }

    function updateSelectionButtons() {
        const count = selectedIndices.size;
        const hasSelection = count > 0;
        applyBtn.disabled = !hasSelection;
        analyzeBtn.disabled = !hasSelection;

        const total = extractedSentences.length;
        if (sentenceCountEl) {
            sentenceCountEl.textContent =
                total > 0 ? `${total}文を検出（${count}文選択中）` : "0文を検出";
        }
        if (checkAllBtn) checkAllBtn.disabled = total === 0 || count === total;
        if (uncheckAllBtn) uncheckAllBtn.disabled = count === 0;
    }

    function renderSentenceList() {
        sentenceList.innerHTML = "";

        if (extractedSentences.length === 0) {
            emptyMsg.classList.remove("hidden");
            updateSelectionButtons();
            return;
        }

        emptyMsg.classList.add("hidden");

        extractedSentences.forEach((sentence, idx) => {
            const li = document.createElement("li");
            li.className = `ocr-sentence-item${selectedIndices.has(idx) ? " is-selected" : ""}`;

            const label = document.createElement("label");
            label.className = "ocr-sentence-label";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "ocr-sentence-checkbox";
            checkbox.checked = selectedIndices.has(idx);
            checkbox.addEventListener("change", () => {
                if (checkbox.checked) {
                    selectedIndices.add(idx);
                } else {
                    selectedIndices.delete(idx);
                }
                li.classList.toggle("is-selected", checkbox.checked);
                updateSelectionButtons();
            });

            const content = document.createElement("div");
            content.className = "ocr-sentence-content";

            const indexBadge = document.createElement("span");
            indexBadge.className = "ocr-sentence-index";
            indexBadge.textContent = `文 ${idx + 1}`;

            const textSpan = document.createElement("span");
            textSpan.className = "ocr-sentence-text";
            textSpan.textContent = sentence;

            content.appendChild(indexBadge);
            content.appendChild(textSpan);
            label.appendChild(checkbox);
            label.appendChild(content);
            li.appendChild(label);
            sentenceList.appendChild(li);
        });

        updateSelectionButtons();
    }

    async function handleFileSelected(file) {
        if (!file) return;
        clearError();
        lastUsedModel = "";
        syncModelBadge();

        try {
            const img = await loadImageFromFile(file);
            workingCanvas = createWorkingCanvasFromImage(img);
            cropNorm = { ...DEFAULT_CROP };
            extractedSentences = [];
            selectedIndices = new Set();

            setStep("crop");
            openModal();
            requestAnimationFrame(() => {
                layoutCanvas();
            });
        } catch (err) {
            openModal();
            setStep("crop");
            showError(err.message || "画像の読み込みに失敗しました。");
        }
    }

    async function runOcrExtraction() {
        const token = getAuthToken ? getAuthToken() : "";
        if (!token) {
            closeModal();
            if (onAuthError) onAuthError();
            return;
        }

        clearError();
        setStep("loading");

        if (activeAbortController) {
            activeAbortController.abort();
        }
        const controller = new AbortController();
        activeAbortController = controller;

        try {
            const dataUrl = exportCroppedDataUrl();

            const response = await fetch(`${apiBaseUrl}/ocr/english`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    image_base64: dataUrl,
                    mime_type: "image/jpeg"
                }),
                signal: controller.signal
            });

            if (response.status === 401 || response.status === 403) {
                closeModal();
                if (onAuthError) onAuthError();
                return;
            }

            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(
                    data.detail || `画像の読み取りに失敗しました (Status: ${response.status})`
                );
            }

            if (onServerOnline) onServerOnline();

            const usedModel = typeof data.model === "string" ? data.model.trim() : "";
            if (usedModel) {
                lastUsedModel = usedModel;
            }
            syncModelBadge();

            extractedSentences = Array.isArray(data.sentences) ? data.sentences : [];
            selectedIndices = new Set();
            if (extractedSentences.length === 1) {
                selectedIndices.add(0);
            }

            setStep("select");
            renderSentenceList();
        } catch (err) {
            if (err && err.name === "AbortError") {
                return;
            }
            setStep("crop");
            requestAnimationFrame(() => {
                layoutCanvas();
            });
            showError(
                err.message || "画像の読み取りに失敗しました。通信状況を確認して再度お試しください。"
            );
        } finally {
            if (activeAbortController === controller) {
                activeAbortController = null;
            }
        }
    }

    function triggerFilePicker() {
        const token = getAuthToken ? getAuthToken() : "";
        if (!token) {
            if (onAuthError) onAuthError();
            return;
        }
        fileInput.value = "";
        fileInput.click();
    }

    openBtn.addEventListener("click", triggerFilePicker);

    fileInput.addEventListener("change", () => {
        const file = fileInput.files && fileInput.files[0];
        if (file) {
            handleFileSelected(file);
        }
    });

    if (reselectBtn) {
        reselectBtn.addEventListener("click", triggerFilePicker);
    }

    if (rotateLeftBtn) {
        rotateLeftBtn.addEventListener("click", () => {
            if (!workingCanvas) return;
            workingCanvas = rotateCanvas90(workingCanvas, -90);
            cropNorm = { ...DEFAULT_CROP };
            layoutCanvas();
        });
    }

    if (rotateRightBtn) {
        rotateRightBtn.addEventListener("click", () => {
            if (!workingCanvas) return;
            workingCanvas = rotateCanvas90(workingCanvas, 90);
            cropNorm = { ...DEFAULT_CROP };
            layoutCanvas();
        });
    }

    if (selectAllBtn) {
        selectAllBtn.addEventListener("click", () => {
            if (!workingCanvas) return;
            cropNorm = { x: 0, y: 0, w: 1, h: 1 };
            drawCropCanvas();
        });
    }

    if (extractBtn) {
        extractBtn.addEventListener("click", runOcrExtraction);
    }

    if (cancelBtn) {
        cancelBtn.addEventListener("click", closeModal);
    }

    if (closeBtn) {
        closeBtn.addEventListener("click", closeModal);
    }

    if (backToCropBtn) {
        backToCropBtn.addEventListener("click", () => {
            clearError();
            setStep("crop");
            requestAnimationFrame(() => {
                layoutCanvas();
            });
        });
    }

    if (checkAllBtn) {
        checkAllBtn.addEventListener("click", () => {
            selectedIndices = new Set(extractedSentences.map((_, idx) => idx));
            renderSentenceList();
        });
    }

    if (uncheckAllBtn) {
        uncheckAllBtn.addEventListener("click", () => {
            selectedIndices.clear();
            renderSentenceList();
        });
    }

    if (applyBtn) {
        applyBtn.addEventListener("click", () => {
            const text = getSelectedText();
            if (!text) return;
            closeModal();
            if (onApplyText) onApplyText(text);
        });
    }

    if (analyzeBtn) {
        analyzeBtn.addEventListener("click", () => {
            const text = getSelectedText();
            if (!text) return;
            closeModal();
            if (onAnalyzeText) onAnalyzeText(text);
        });
    }

    // オーバーレイ直接クリックでのみ閉じる（Canvasドラッグ終了時の誤クローズ防止）
    modal.addEventListener("pointerdown", (e) => {
        overlayPointerDown = e.target === modal;
    });

    modal.addEventListener("click", (e) => {
        if (overlayPointerDown && e.target === modal) {
            closeModal();
        }
        overlayPointerDown = false;
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isModalOpen()) {
            closeModal();
        }
    });

    let layoutRafId = null;

    function scheduleCanvasLayout() {
        if (!isModalOpen() || cropStep.classList.contains("hidden")) return;
        if (layoutRafId !== null) return;
        layoutRafId = requestAnimationFrame(() => {
            layoutRafId = null;
            if (isModalOpen() && !cropStep.classList.contains("hidden")) {
                layoutCanvas();
            }
        });
    }

    window.addEventListener("resize", scheduleCanvasLayout, { passive: true });
    window.addEventListener("orientationchange", scheduleCanvasLayout, { passive: true });
    if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
        window.visualViewport.addEventListener("resize", scheduleCanvasLayout, { passive: true });
    }
    if (typeof window.ResizeObserver === "function" && canvasWrap) {
        const canvasResizeObserver = new window.ResizeObserver(() => {
            scheduleCanvasLayout();
        });
        canvasResizeObserver.observe(canvasWrap);
    }

    syncModelBadge();

    return {
        setConfiguredModel
    };
}