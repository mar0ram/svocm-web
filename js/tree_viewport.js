// 統語ツリーのビューポート制御（ズーム・パン・ピンチ・全画面・PNG/SVG書き出し）

export function initTreeViewport({
  treeCard = null,
  treeContainer = null,
  zoomInBtn = null,
  zoomOutBtn = null,
  zoomFitBtn = null,
  zoomResetBtn = null,
  zoomLevelText = null,
  treeFullscreenBtn = null,
  treeExportPngBtn = null,
  treeExportSvgBtn = null,
  isEditMode = () => false,
  onCancelEditDrag = () => {},
  getExportMeta = () => ({ text: "", isAiSource: false }),
  onError = () => {}
} = {}) {
  let currentTreeZoom = 1.0;
  let baseTreeWidth = 520;
  let baseTreeHeight = 300;
  let isTreeAutoFitMode = true;
  let isTreeFullscreen = false;
  let savedScrollBeforeTreeFullscreen = null;

  function getTreeContainer() {
    return treeContainer || document.getElementById("en-tree");
  }

  // 統語ツリーの拡大・縮小処理（pivot指定時は基準点が画面上でずれないようスクロール位置を補正）
  function applyTreeZoom(zoomValue, pivot = null) {
    const nextZoom = Math.min(Math.max(zoomValue, 0.1), 2.5);
    const container = getTreeContainer();
    const svgEl = container ? container.querySelector("svg") : null;

    let anchor = null;
    if (container && svgEl && pivot) {
      const prevRect = svgEl.getBoundingClientRect();
      if (prevRect.width > 0 && prevRect.height > 0) {
        const fromX = pivot.fromClientX ?? pivot.clientX;
        const fromY = pivot.fromClientY ?? pivot.clientY;
        const toX = pivot.toClientX ?? pivot.clientX;
        const toY = pivot.toClientY ?? pivot.clientY;
        anchor = {
          relX: (fromX - prevRect.left) / prevRect.width,
          relY: (fromY - prevRect.top) / prevRect.height,
          toX,
          toY
        };
      }
    }

    currentTreeZoom = nextZoom;
    if (svgEl) {
      svgEl.setAttribute("width", Math.round(baseTreeWidth * currentTreeZoom));
      svgEl.setAttribute("height", Math.round(baseTreeHeight * currentTreeZoom));
    }
    if (zoomLevelText) {
      zoomLevelText.textContent = `${Math.round(currentTreeZoom * 100)}%`;
    }

    if (container && svgEl && anchor) {
      const newRect = svgEl.getBoundingClientRect();
      const currentPointX = newRect.left + anchor.relX * newRect.width;
      const currentPointY = newRect.top + anchor.relY * newRect.height;
      container.scrollLeft += currentPointX - anchor.toX;
      container.scrollTop += currentPointY - anchor.toY;
    }
  }

  function getTreeViewportCenterPivot() {
    const container = getTreeContainer();
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    return {
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2
    };
  }

  // 統語ツリー全体が枠内にちょうど収まる倍率を計算して適用する関数
  function fitTreeToContainer() {
    const container = getTreeContainer();
    if (container && baseTreeWidth > 0) {
      const containerW = Math.max(container.clientWidth - 24, 200);
      const fitScale = Math.min(1.0, containerW / baseTreeWidth);
      isTreeAutoFitMode = true;
      applyTreeZoom(fitScale);
    }
  }

  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", () => {
      isTreeAutoFitMode = false;
      applyTreeZoom(currentTreeZoom + 0.15, getTreeViewportCenterPivot());
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", () => {
      isTreeAutoFitMode = false;
      applyTreeZoom(currentTreeZoom - 0.15, getTreeViewportCenterPivot());
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener("click", () => {
      isTreeAutoFitMode = false;
      applyTreeZoom(1.0, getTreeViewportCenterPivot());
    });
  }
  if (zoomFitBtn) {
    zoomFitBtn.addEventListener("click", () => fitTreeToContainer());
  }

  // 統語ツリーのマウスドラッグ移動（パン）・ホイールズーム・2本指ピンチズーム
  function initTreeInteractions() {
    const container = getTreeContainer();
    if (!container) return;

    let isPanning = false;
    let panStartX = 0;
    let panStartY = 0;
    let panStartScrollLeft = 0;
    let panStartScrollTop = 0;
    let didPanDrag = false;

    container.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (
        isEditMode() &&
        e.target.closest(
          '.tree-hl-token[data-token-id], .tree-hl-node:not([data-node-role="Sentence"])[data-hl-ids]'
        )
      ) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const clickX = e.clientX - rect.left - container.clientLeft;
      const clickY = e.clientY - rect.top - container.clientTop;
      if (clickX > container.clientWidth || clickY > container.clientHeight) {
        return;
      }

      isPanning = true;
      didPanDrag = false;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panStartScrollLeft = container.scrollLeft;
      panStartScrollTop = container.scrollTop;
      container.classList.add("is-panning");
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!isPanning) return;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      if (Math.hypot(dx, dy) > 4) {
        didPanDrag = true;
      }
      container.scrollLeft = panStartScrollLeft - dx;
      container.scrollTop = panStartScrollTop - dy;
    });

    function stopTreePanning() {
      if (!isPanning) return;
      isPanning = false;
      container.classList.remove("is-panning");
    }

    window.addEventListener("mouseup", stopTreePanning);
    window.addEventListener("blur", stopTreePanning);

    container.addEventListener(
      "click",
      (e) => {
        if (didPanDrag) {
          e.preventDefault();
          e.stopPropagation();
          didPanDrag = false;
        }
      },
      true
    );

    container.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        isTreeAutoFitMode = false;
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        const scaleFactor = Math.exp(-clampedDelta * 0.0018);
        applyTreeZoom(currentTreeZoom * scaleFactor, {
          clientX: e.clientX,
          clientY: e.clientY
        });
      },
      { passive: false }
    );

    let pinchState = null;

    function getTouchDistance(t1, t2) {
      return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    }

    function getTouchMidpoint(t1, t2) {
      return {
        clientX: (t1.clientX + t2.clientX) / 2,
        clientY: (t1.clientY + t2.clientY) / 2
      };
    }

    container.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          onCancelEditDrag();
          e.preventDefault();
          const dist = getTouchDistance(e.touches[0], e.touches[1]);
          const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
          pinchState = {
            startDist: Math.max(dist, 1),
            startZoom: currentTreeZoom,
            lastMidX: mid.clientX,
            lastMidY: mid.clientY
          };
        }
      },
      { passive: false }
    );

    container.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const dist = getTouchDistance(e.touches[0], e.touches[1]);
          const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
          if (!pinchState) {
            pinchState = {
              startDist: Math.max(dist, 1),
              startZoom: currentTreeZoom,
              lastMidX: mid.clientX,
              lastMidY: mid.clientY
            };
            return;
          }
          const nextZoom = pinchState.startZoom * (dist / pinchState.startDist);
          isTreeAutoFitMode = false;
          applyTreeZoom(nextZoom, {
            fromClientX: pinchState.lastMidX,
            fromClientY: pinchState.lastMidY,
            toClientX: mid.clientX,
            toClientY: mid.clientY
          });
          pinchState.lastMidX = mid.clientX;
          pinchState.lastMidY = mid.clientY;
        }
      },
      { passive: false }
    );

    function resetPinchState(e) {
      if (e.touches.length < 2) {
        pinchState = null;
      }
    }

    container.addEventListener("touchend", resetPinchState);
    container.addEventListener("touchcancel", resetPinchState);

    ["gesturestart", "gesturechange"].forEach((evtName) => {
      container.addEventListener(
        evtName,
        (e) => {
          e.preventDefault();
        },
        { passive: false }
      );
    });
  }

  initTreeInteractions();

  function setTreeFullscreen(open) {
    const nextState = Boolean(open);
    if (isTreeFullscreen === nextState) return;

    if (nextState) {
      savedScrollBeforeTreeFullscreen = {
        x: window.scrollX,
        y: window.scrollY
      };
    }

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

    if (!isTreeFullscreen && savedScrollBeforeTreeFullscreen) {
      const restorePos = savedScrollBeforeTreeFullscreen;
      savedScrollBeforeTreeFullscreen = null;
      window.scrollTo(restorePos.x, restorePos.y);
      requestAnimationFrame(() => {
        fitTreeToContainer();
        window.scrollTo(restorePos.x, restorePos.y);
      });
      return;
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

  // 統語ツリーの画像保存（PNG / SVG）
  function buildTreeExportFilename(ext) {
    const meta = getExportMeta() || {};
    const words = String(meta.text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5);
    const slug = words.length > 0 ? words.join("-").slice(0, 40) : "result";
    const suffix = meta.isAiSource ? "_ai" : "";
    return `syntax-tree_${slug}${suffix}.${ext}`;
  }

  function buildCleanTreeSvgMarkup() {
    const container = getTreeContainer();
    const svgEl = container ? container.querySelector("svg") : null;
    if (!svgEl || baseTreeWidth <= 0 || baseTreeHeight <= 0) return null;

    const svgNS = "http://www.w3.org/2000/svg";
    const clone = svgEl.cloneNode(true);
    clone.setAttribute("xmlns", svgNS);
    clone.setAttribute("width", String(baseTreeWidth));
    clone.setAttribute("height", String(baseTreeHeight));
    clone.setAttribute("viewBox", `0 0 ${baseTreeWidth} ${baseTreeHeight}`);
    clone.removeAttribute("style");

    clone
      .querySelectorAll(
        ".is-hl-active, .is-hl-related, .is-edit-source, .is-edit-target, .is-edit-overridden"
      )
      .forEach((el) => {
        el.classList.remove(
          "is-hl-active",
          "is-hl-related",
          "is-edit-source",
          "is-edit-target",
          "is-edit-overridden"
        );
      });
    clone.querySelectorAll(".tree-edit-drag-layer").forEach((el) => el.remove());

    const styleEl = document.createElementNS(svgNS, "style");
    styleEl.textContent =
      'text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif; }';
    clone.insertBefore(styleEl, clone.firstChild);

    const bgRect = document.createElementNS(svgNS, "rect");
    bgRect.setAttribute("x", "0");
    bgRect.setAttribute("y", "0");
    bgRect.setAttribute("width", String(baseTreeWidth));
    bgRect.setAttribute("height", String(baseTreeHeight));
    bgRect.setAttribute("fill", "#ffffff");
    clone.insertBefore(bgRect, styleEl.nextSibling);

    const serialized = new XMLSerializer().serializeToString(clone);
    return `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`;
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportTreeAsSvg() {
    const markup = buildCleanTreeSvgMarkup();
    if (!markup) return;
    const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    triggerBlobDownload(blob, buildTreeExportFilename("svg"));
  }

  async function exportTreeAsPng() {
    const markup = buildCleanTreeSvgMarkup();
    if (!markup) return;

    if (treeExportPngBtn) treeExportPngBtn.disabled = true;
    let svgUrl = "";
    try {
      const svgBlob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
      svgUrl = URL.createObjectURL(svgBlob);

      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("SVG画像の読み込みに失敗しました。"));
        image.src = svgUrl;
      });

      const maxCanvasSide = 12000;
      const maxCanvasPixels = 48000000;
      let scale = 2;
      scale = Math.min(scale, maxCanvasSide / baseTreeWidth, maxCanvasSide / baseTreeHeight);
      if (baseTreeWidth * baseTreeHeight * scale * scale > maxCanvasPixels) {
        scale = Math.sqrt(maxCanvasPixels / (baseTreeWidth * baseTreeHeight));
      }
      scale = Math.max(0.5, scale);

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(baseTreeWidth * scale));
      canvas.height = Math.max(1, Math.round(baseTreeHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("PNG画像の生成コンテキストを取得できませんでした。");
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, baseTreeWidth, baseTreeHeight);

      const pngBlob = await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("PNG画像データの書き出しに失敗しました。"));
          }
        }, "image/png");
      });

      triggerBlobDownload(pngBlob, buildTreeExportFilename("png"));
    } catch (err) {
      onError(err.message || "PNG画像の保存に失敗しました。");
    } finally {
      if (svgUrl) URL.revokeObjectURL(svgUrl);
      if (treeExportPngBtn) treeExportPngBtn.disabled = false;
    }
  }

  if (treeExportSvgBtn) {
    treeExportSvgBtn.addEventListener("click", exportTreeAsSvg);
  }
  if (treeExportPngBtn) {
    treeExportPngBtn.addEventListener("click", exportTreeAsPng);
  }

  return {
    applyZoom: applyTreeZoom,
    fitToContainer: fitTreeToContainer,
    getViewportCenterPivot: getTreeViewportCenterPivot,
    setBaseSize: (width, height) => {
      baseTreeWidth = width;
      baseTreeHeight = height;
    },
    getBaseSize: () => ({ width: baseTreeWidth, height: baseTreeHeight }),
    getZoom: () => currentTreeZoom,
    isAutoFitMode: () => isTreeAutoFitMode,
    setFullscreen: setTreeFullscreen,
    isFullscreen: () => isTreeFullscreen
  };
}