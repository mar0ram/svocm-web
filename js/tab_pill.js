const SVG_NS = "http://www.w3.org/2000/svg";
const BEZIER_CIRCLE_K = 0.55228475;

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function clamp01(t) {
    return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

function easeOutCubic(t) {
    const c = clamp01(t);
    return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t) {
    const c = clamp01(t);
    return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function sampleCubicBezier(p1x, p1y, p2x, p2y, x) {
    const target = clamp01(x);
    if (target <= 0) return 0;
    if (target >= 1) return 1;

    const cx = 3 * p1x;
    const bx = 3 * (p2x - p1x) - cx;
    const ax = 1 - cx - bx;

    const cy = 3 * p1y;
    const by = 3 * (p2y - p1y) - cy;
    const ay = 1 - cy - by;

    let u = target;
    for (let i = 0; i < 6; i++) {
        const xVal = ((ax * u + bx) * u + cx) * u - target;
        const dVal = (3 * ax * u + 2 * bx) * u + cx;
        if (Math.abs(xVal) < 1e-5 || Math.abs(dVal) < 1e-6) break;
        u = clamp01(u - xVal / dVal);
    }
    return ((ay * u + by) * u + cy) * u;
}

function buildRoundedRectPath(w, h, r) {
    const left = 0.5;
    const top = 0.5;
    const right = Math.max(left + 1, w - 0.5);
    const bottom = Math.max(top + 1, h - 0.5);
    const rx = Math.max(0, Math.min(r, (right - left) / 2, (bottom - top) / 2));
    const k = BEZIER_CIRCLE_K * rx;

    return [
        `M ${(left + rx).toFixed(2)} ${top.toFixed(2)}`,
        `L ${(right - rx).toFixed(2)} ${top.toFixed(2)}`,
        `C ${(right - rx + k).toFixed(2)} ${top.toFixed(2)} ${right.toFixed(2)} ${(top + rx - k).toFixed(2)} ${right.toFixed(2)} ${(top + rx).toFixed(2)}`,
        `L ${right.toFixed(2)} ${(bottom - rx).toFixed(2)}`,
        `C ${right.toFixed(2)} ${(bottom - rx + k).toFixed(2)} ${(right - rx + k).toFixed(2)} ${bottom.toFixed(2)} ${(right - rx).toFixed(2)} ${bottom.toFixed(2)}`,
        `L ${(left + rx).toFixed(2)} ${bottom.toFixed(2)}`,
        `C ${(left + rx - k).toFixed(2)} ${bottom.toFixed(2)} ${left.toFixed(2)} ${(bottom - rx + k).toFixed(2)} ${left.toFixed(2)} ${(bottom - rx).toFixed(2)}`,
        `L ${left.toFixed(2)} ${(top + rx).toFixed(2)}`,
        `C ${left.toFixed(2)} ${(top + rx - k).toFixed(2)} ${(left + rx - k).toFixed(2)} ${top.toFixed(2)} ${(left + rx).toFixed(2)} ${top.toFixed(2)}`,
        "Z"
    ].join(" ");
}

function buildSmoothEdgeCommands(points) {
    if (points.length === 0) return "";
    if (points.length === 1) return `L ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    const cmds = [];
    for (let i = 1; i < points.length - 1; i++) {
        const curr = points[i];
        const next = points[i + 1];
        const midX = (curr.x + next.x) / 2;
        const midY = (curr.y + next.y) / 2;
        cmds.push(`Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`);
    }
    const last = points[points.length - 1];
    cmds.push(`L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`);
    return cmds.join(" ");
}

function buildBalloonTrackPath(w, h, baseRadius, bulgeInfo) {
    if (!bulgeInfo || bulgeInfo.bulge <= 0.05) {
        return buildRoundedRectPath(w, h, baseRadius);
    }

    const midY = h / 2;
    const baseHalfH = Math.max(1, (h - 1) / 2);
    const { cx, indX, indW, bulge, sigma, padX } = bulgeInfo;

    const minX = Math.min(0.5, indX - padX);
    const maxX = Math.max(w - 0.5, indX + indW + padX);

    function halfHeightAt(x) {
        const dx = x - cx;
        const g = Math.exp(-(dx * dx) / (2 * sigma * sigma));
        return baseHalfH + bulge * g;
    }

    const capBaseR = Math.max(4, Math.min(baseRadius, baseHalfH));
    const xL = Math.min(minX + capBaseR, w * 0.46);
    const xR = Math.max(maxX - capBaseR, w * 0.54);

    const hL = halfHeightAt(xL);
    const hR = halfHeightAt(xR);
    const rxL = Math.max(2, xL - minX);
    const rxR = Math.max(2, maxX - xR);

    const steps = 18;
    const topPts = [];
    const botPts = [];
    for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = lerp(xL, xR, u);
        const hh = halfHeightAt(x);
        topPts.push({ x, y: midY - hh });
    }
    for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = lerp(xR, xL, u);
        const hh = halfHeightAt(x);
        botPts.push({ x, y: midY + hh });
    }

    const yTopL = midY - hL;
    const yBotL = midY + hL;
    const yTopR = midY - hR;
    const yBotR = midY + hR;

    return [
        `M ${xL.toFixed(2)} ${yTopL.toFixed(2)}`,
        buildSmoothEdgeCommands(topPts),
        `C ${(xR + rxR * BEZIER_CIRCLE_K).toFixed(2)} ${yTopR.toFixed(2)} ${maxX.toFixed(2)} ${(midY - hR * BEZIER_CIRCLE_K).toFixed(2)} ${maxX.toFixed(2)} ${midY.toFixed(2)}`,
        `C ${maxX.toFixed(2)} ${(midY + hR * BEZIER_CIRCLE_K).toFixed(2)} ${(xR + rxR * BEZIER_CIRCLE_K).toFixed(2)} ${yBotR.toFixed(2)} ${xR.toFixed(2)} ${yBotR.toFixed(2)}`,
        buildSmoothEdgeCommands(botPts),
        `C ${(xL - rxL * BEZIER_CIRCLE_K).toFixed(2)} ${yBotL.toFixed(2)} ${minX.toFixed(2)} ${(midY + hL * BEZIER_CIRCLE_K).toFixed(2)} ${minX.toFixed(2)} ${midY.toFixed(2)}`,
        `C ${minX.toFixed(2)} ${(midY - hL * BEZIER_CIRCLE_K).toFixed(2)} ${(xL - rxL * BEZIER_CIRCLE_K).toFixed(2)} ${yTopL.toFixed(2)} ${xL.toFixed(2)} ${yTopL.toFixed(2)}`,
        "Z"
    ].join(" ");
}

export function createSlidingTabPill(container, options = {}) {
    if (!container) {
        return {
            moveTo: () => { },
            sync: () => { },
            reset: () => { },
            destroy: () => { }
        };
    }

    const buttonSelector = options.buttonSelector || "button";
    const activeClass = options.activeClass || "active";
    const indicatorClass = options.indicatorClass || "tab-pill-indicator";
    const containerClass = options.containerClass || "has-sliding-tab-pill";
    const balloonTrackClass = "has-balloon-track";

    let indicator = null;
    let trackSvg = null;
    let trackPath = null;
    let rafId = null;
    let isAnimating = false;
    let lastRect = null;
    let liveRect = null;
    let animTrackMetrics = null;
    let resizeRafId = null;
    let resizeObserver = null;

    function ensureElements() {
        if (!container) return null;
        container.classList.add(containerClass);

        if (!trackSvg || trackSvg.parentNode !== container) {
            const existingSvg = container.querySelector(":scope > .tab-pill-track-svg");
            if (existingSvg) {
                trackSvg = existingSvg;
                trackPath = existingSvg.querySelector(".tab-pill-track-path");
            } else {
                trackSvg = document.createElementNS(SVG_NS, "svg");
                trackSvg.setAttribute("class", "tab-pill-track-svg");
                trackSvg.setAttribute("aria-hidden", "true");
                trackPath = document.createElementNS(SVG_NS, "path");
                trackPath.setAttribute("class", "tab-pill-track-path");
                trackSvg.appendChild(trackPath);
                container.insertBefore(trackSvg, container.firstChild);
            }
        }
        container.classList.add(balloonTrackClass);

        if (!indicator || indicator.parentNode !== container) {
            const existing = container.querySelector(`:scope > .${indicatorClass}`);
            if (existing) {
                indicator = existing;
            } else {
                indicator = document.createElement("span");
                indicator.className = indicatorClass;
                indicator.setAttribute("aria-hidden", "true");
                if (trackSvg && trackSvg.nextSibling) {
                    container.insertBefore(indicator, trackSvg.nextSibling);
                } else {
                    container.appendChild(indicator);
                }
            }
        }
        return indicator;
    }

    function getTrackMetrics() {
        const w = container ? container.clientWidth : 0;
        const h = container ? container.clientHeight : 0;
        if (w <= 0 || h <= 0) return null;
        const cs = window.getComputedStyle(container);
        const parsedRadius = parseFloat(cs.borderTopLeftRadius);
        const radius = Number.isFinite(parsedRadius) ? Math.min(parsedRadius, h / 2) : h / 2;
        return { w, h, radius };
    }

    function renderTrack(bulgeInfo = null) {
        if (!trackSvg || !trackPath) return;
        const metrics = getTrackMetrics();
        if (!metrics) return;
        trackSvg.setAttribute("viewBox", `0 0 ${metrics.w} ${metrics.h}`);
        const d = buildBalloonTrackPath(metrics.w, metrics.h, metrics.radius, bulgeInfo);
        trackPath.setAttribute("d", d);
    }

    function measureButtonRect(btn) {
        if (!btn || !container || !container.contains(btn)) return null;
        const wrapRect = container.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        if (btnRect.width <= 0 || btnRect.height <= 0) return null;
        return {
            x: btnRect.left - wrapRect.left - container.clientLeft,
            y: btnRect.top - wrapRect.top - container.clientTop,
            w: btnRect.width,
            h: btnRect.height
        };
    }

    function applyLiveRect(rect) {
        if (!indicator || !rect) return;
        indicator.style.width = `${rect.w}px`;
        indicator.style.height = `${rect.h}px`;
        indicator.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
        indicator.style.opacity = "1";
        liveRect = { ...rect };
    }

    function isSameRect(a, b) {
        if (!a || !b) return false;
        return (
            Math.abs(a.x - b.x) < 1 &&
            Math.abs(a.y - b.y) < 1 &&
            Math.abs(a.w - b.w) < 1 &&
            Math.abs(a.h - b.h) < 1
        );
    }

    function isSameTrackMetrics(a, b) {
        if (!a && !b) return true;
        if (!a || !b) return false;
        return Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;
    }

    function applyStaticRect(rect) {
        const el = ensureElements();
        if (!el || !rect) return;
        el.classList.remove("is-balloon-moving");
        applyLiveRect(rect);
        lastRect = { ...rect };
        animTrackMetrics = null;
        renderTrack(null);
    }

    function cancelAnimation() {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        isAnimating = false;
        animTrackMetrics = null;
        if (indicator) {
            indicator.classList.remove("is-balloon-moving");
        }
    }

    function moveTo(targetBtn, moveOptions = {}) {
        const animate = moveOptions.animate !== false;
        const el = ensureElements();
        if (!el || !targetBtn) return;

        const toRect = measureButtonRect(targetBtn);
        if (!toRect) return;

        const currentTrackMetrics = getTrackMetrics();
        if (
            !animate &&
            isAnimating &&
            isSameRect(toRect, lastRect) &&
            isSameTrackMetrics(currentTrackMetrics, animTrackMetrics)
        ) {
            return;
        }

        const fromRect = isAnimating && liveRect ? { ...liveRect } : lastRect;
        cancelAnimation();

        const prefersReduced =
            window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (!animate || prefersReduced || !fromRect) {
            applyStaticRect(toRect);
            return;
        }

        const fromCx = fromRect.x + fromRect.w / 2;
        const fromCy = fromRect.y + fromRect.h / 2;
        const toCx = toRect.x + toRect.w / 2;
        const toCy = toRect.y + toRect.h / 2;
        const cdx = toCx - fromCx;
        const cdy = toCy - fromCy;
        const dist = Math.hypot(cdx, cdy);

        if (dist < 1 && Math.abs(toRect.w - fromRect.w) < 1) {
            applyStaticRect(toRect);
            return;
        }

        const trackMetrics = getTrackMetrics();
        const isSingleRowHorizontal =
            Boolean(trackMetrics) &&
            Math.abs(cdy) < 6 &&
            trackMetrics.h <= Math.max(fromRect.h, toRect.h) * 1.48;

        const duration = 600;
        const startTime = performance.now();

        // 1行水平タブ：左右完全対称の3段階モーション＋親トラックのゴム風船膨らみ
        if (isSingleRowHorizontal) {
            const dir = cdx >= 0 ? 1 : -1; // +1: 左→右, -1: 右→左
            const fromL = fromRect.x;
            const fromR = fromRect.x + fromRect.w;
            const toL = toRect.x;
            const toR = toRect.x + toRect.w;

            // 移動方向の先端(lead)と逆側の後端(trail)をdir基準で定義し、左右を完全鏡像化
            const fromLead = dir > 0 ? fromR : fromL;
            const fromTrail = dir > 0 ? fromL : fromR;
            const toLead = dir > 0 ? toR : toL;
            const toTrail = dir > 0 ? toL : toR;

            const circleSize = Math.round(trackMetrics.h + 11);
            const anticipation = Math.min(7, Math.max(4, Math.abs(cdx) * 0.055));
            const overshoot = Math.min(9, Math.max(5, Math.abs(cdx) * 0.075));

            const antiTrail = fromTrail - dir * anticipation;
            const antiLead = antiTrail + dir * circleSize;
            const overLead = toLead + dir * overshoot;

            const baseHalfH = Math.max(1, (trackMetrics.h - 1) / 2);
            const padY = 5;
            const padX = 5;

            isAnimating = true;
            lastRect = { ...toRect };
            animTrackMetrics = { w: trackMetrics.w, h: trackMetrics.h };
            el.classList.add("is-balloon-moving");

            function stepHorizontal(now) {
                if (!isAnimating) return;
                const t = clamp01((now - startTime) / duration);

                let lead;
                let trail;
                let currH;
                let bulgeMix;

                if (t < 0.26) {
                    // 1. 移動方向とは逆に少し動きながら、逆方向に向かって縮んで正円になる
                    const p1 = easeInOutQuad(t / 0.26);
                    trail = lerp(fromTrail, antiTrail, p1);
                    lead = lerp(fromLead, antiLead, p1);
                    currH = lerp(fromRect.h, circleSize, p1);
                    bulgeMix = easeOutCubic(p1);
                } else if (t < 0.62) {
                    // 2. 正円のまま移動方向へ進み、オーバーシュート停止位置まで到達する
                    const p2 = sampleCubicBezier(0.24, 0.88, 0.3, 1.0, (t - 0.26) / 0.36);
                    lead = lerp(antiLead, overLead, p2);
                    trail = lead - dir * circleSize;
                    currH = circleSize;
                    bulgeMix = 1;
                } else {
                    // 3. オーバーシュート到達瞬間に移動方向と逆側へ伸びて楕円へ戻り、規定位置へ戻って止まる
                    const p3 = (t - 0.62) / 0.38;
                    const pStretch = easeOutCubic(Math.min(1, p3 / 0.54));
                    const pHeight = easeOutCubic(Math.min(1, p3 / 0.66));
                    const pSettle = sampleCubicBezier(0.42, 0.0, 0.22, 1.0, p3);

                    const currW = lerp(circleSize, toRect.w, pStretch);
                    currH = lerp(circleSize, toRect.h, pHeight);
                    lead = lerp(overLead, toLead, pSettle);
                    trail = lead - dir * currW;
                    bulgeMix = 1 - easeInOutQuad(Math.min(1, p3 / 0.72));
                }

                const currX = Math.min(lead, trail);
                const currW = Math.max(1, Math.abs(lead - trail));
                const currCy = lerp(fromCy, toCy, easeInOutQuad(t));
                const currY = currCy - currH / 2;

                applyLiveRect({ x: currX, y: currY, w: currW, h: currH });

                const neededHalfH = currH / 2 + padY;
                const bulge = Math.max(0, neededHalfH - baseHalfH) * bulgeMix;
                const currCx = currX + currW / 2;
                const sigma = Math.max(currW * 0.52, trackMetrics.h * 0.62);
                renderTrack(
                    bulge > 0.05
                        ? { cx: currCx, indX: currX, indW: currW, bulge, sigma, padX }
                        : null
                );

                if (t < 1) {
                    rafId = requestAnimationFrame(stepHorizontal);
                } else {
                    rafId = null;
                    isAnimating = false;
                    applyStaticRect(toRect);
                }
            }

            rafId = requestAnimationFrame(stepHorizontal);
            return;
        }

        // 複数行折り返し時のフォールバック：同じ3段階モーションを2Dベクトルで実行（親トラックは通常角丸維持）
        const ux = dist > 0 ? cdx / dist : 0;
        const uy = dist > 0 ? cdy / dist : 0;
        const circleSize = Math.round(Math.max(fromRect.h, toRect.h) + 6);
        const anticipation = Math.min(7, Math.max(4, dist * 0.055));
        const overshoot = Math.min(9, Math.max(5, dist * 0.075));

        const antiCx = fromCx - ux * ((fromRect.w - circleSize) / 2 + anticipation);
        const antiCy = fromCy - uy * anticipation;
        const overLeadX = toCx + ux * (toRect.w / 2 + overshoot);
        const overLeadY = toCy + uy * overshoot;
        const overCxCircle = overLeadX - ux * (circleSize / 2);

        isAnimating = true;
        lastRect = { ...toRect };
        animTrackMetrics = trackMetrics ? { w: trackMetrics.w, h: trackMetrics.h } : null;
        el.classList.add("is-balloon-moving");
        renderTrack(null);

        function stepMultiRow(now) {
            if (!isAnimating) return;
            const t = clamp01((now - startTime) / duration);

            let currW;
            let currH;
            let currCx;
            let currCy;

            if (t < 0.26) {
                const p1 = easeInOutQuad(t / 0.26);
                currW = lerp(fromRect.w, circleSize, p1);
                currH = lerp(fromRect.h, circleSize, p1);
                currCx = lerp(fromCx, antiCx, p1);
                currCy = lerp(fromCy, antiCy, p1);
            } else if (t < 0.62) {
                const p2 = sampleCubicBezier(0.24, 0.88, 0.3, 1.0, (t - 0.26) / 0.36);
                currW = circleSize;
                currH = circleSize;
                currCx = lerp(antiCx, overCxCircle, p2);
                currCy = lerp(antiCy, overLeadY, p2);
            } else {
                const p3 = (t - 0.62) / 0.38;
                const pStretch = easeOutCubic(Math.min(1, p3 / 0.54));
                const pHeight = easeOutCubic(Math.min(1, p3 / 0.66));
                const pSettle = sampleCubicBezier(0.42, 0.0, 0.22, 1.0, p3);

                currW = lerp(circleSize, toRect.w, pStretch);
                currH = lerp(circleSize, toRect.h, pHeight);
                const currLeadX = lerp(overLeadX, toCx + ux * (toRect.w / 2), pSettle);
                currCx = currLeadX - ux * (currW / 2);
                currCy = lerp(overLeadY, toCy, pSettle);
            }

            applyLiveRect({
                x: currCx - currW / 2,
                y: currCy - currH / 2,
                w: currW,
                h: currH
            });

            if (t < 1) {
                rafId = requestAnimationFrame(stepMultiRow);
            } else {
                rafId = null;
                isAnimating = false;
                applyStaticRect(toRect);
            }
        }

        rafId = requestAnimationFrame(stepMultiRow);
    }

    function findActiveButton() {
        if (!container) return null;
        const buttons = Array.from(container.querySelectorAll(buttonSelector));
        return buttons.find((btn) => btn.classList.contains(activeClass)) || null;
    }

    function sync(syncOptions = {}) {
        const activeBtn = findActiveButton();
        if (!activeBtn) {
            if (indicator && indicator.parentNode === container) {
                indicator.style.opacity = "0";
            }
            lastRect = null;
            liveRect = null;
            renderTrack(null);
            return;
        }
        moveTo(activeBtn, { animate: Boolean(syncOptions && syncOptions.animate) });
    }

    function reset() {
        cancelAnimation();
        lastRect = null;
        liveRect = null;
        if (indicator && indicator.parentNode === container) {
            indicator.style.opacity = "0";
        }
        renderTrack(null);
    }

    function runImmediateResizeSync() {
        resizeRafId = null;
        const activeBtn = findActiveButton();
        if (activeBtn) {
            moveTo(activeBtn, { animate: false });
        } else {
            cancelAnimation();
            renderTrack(null);
        }
    }

    function scheduleResizeSync() {
        if (resizeRafId !== null) return;
        resizeRafId = requestAnimationFrame(runImmediateResizeSync);
    }

    window.addEventListener("resize", scheduleResizeSync, { passive: true });
    window.addEventListener("orientationchange", scheduleResizeSync, { passive: true });
    if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
        window.visualViewport.addEventListener("resize", scheduleResizeSync, { passive: true });
    }
    if (typeof window.ResizeObserver === "function") {
        resizeObserver = new window.ResizeObserver(() => {
            scheduleResizeSync();
        });
        resizeObserver.observe(container);
        if (container.parentElement) {
            resizeObserver.observe(container.parentElement);
        }
    }

    ensureElements();

    function destroy() {
        cancelAnimation();
        if (resizeRafId !== null) {
            cancelAnimationFrame(resizeRafId);
            resizeRafId = null;
        }
        window.removeEventListener("resize", scheduleResizeSync);
        window.removeEventListener("orientationchange", scheduleResizeSync);
        if (window.visualViewport && typeof window.visualViewport.removeEventListener === "function") {
            window.visualViewport.removeEventListener("resize", scheduleResizeSync);
        }
        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }
        if (trackSvg && trackSvg.parentNode === container) {
            trackSvg.remove();
        }
        trackSvg = null;
        trackPath = null;
        if (container) {
            container.classList.remove(balloonTrackClass);
        }
    }

    return {
        moveTo,
        sync,
        reset,
        destroy
    };
}