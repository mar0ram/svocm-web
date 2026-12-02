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

    let indicator = null;
    let currentAnimation = null;
    let lastRect = null;
    let resizeTimer = null;
    let resizeObserver = null;

    function ensureIndicator() {
        if (!container) return null;
        if (!indicator || indicator.parentNode !== container) {
            const existing = container.querySelector(`:scope > .${indicatorClass}`);
            if (existing) {
                indicator = existing;
            } else {
                indicator = document.createElement("span");
                indicator.className = indicatorClass;
                indicator.setAttribute("aria-hidden", "true");
                container.insertBefore(indicator, container.firstChild);
            }
        }
        container.classList.add(containerClass);
        return indicator;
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

    function measureCurrentIndicatorRect() {
        if (!indicator || !container || indicator.parentNode !== container) {
            return lastRect;
        }
        const wrapRect = container.getBoundingClientRect();
        const indRect = indicator.getBoundingClientRect();
        if (indRect.width > 0 && indRect.height > 0) {
            return {
                x: indRect.left - wrapRect.left - container.clientLeft,
                y: indRect.top - wrapRect.top - container.clientTop,
                w: indRect.width,
                h: indRect.height
            };
        }
        return lastRect;
    }

    function applyStaticRect(rect) {
        const el = ensureIndicator();
        if (!el || !rect) return;
        el.style.width = `${rect.w}px`;
        el.style.height = `${rect.h}px`;
        el.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0) scale(1)`;
        el.style.opacity = "1";
        lastRect = { ...rect };
    }

    function cancelAnimation() {
        if (currentAnimation) {
            currentAnimation.cancel();
            currentAnimation = null;
        }
    }

    function moveTo(targetBtn, moveOptions = {}) {
        const animate = moveOptions.animate !== false;
        const el = ensureIndicator();
        if (!el || !targetBtn) return;

        const toRect = measureButtonRect(targetBtn);
        if (!toRect) return;

        const fromRect = currentAnimation ? measureCurrentIndicatorRect() : lastRect;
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

        const ux = dist > 0 ? cdx / dist : 0;
        const uy = dist > 0 ? cdy / dist : 0;

        // 初動で逆方向へ少し動きながら正円まで縮小し、移動と同時に楕円へ伸び、オーバーシュート時に既定サイズへ到達する
        const anticipation = Math.min(9, Math.max(5, dist * 0.075));
        const overshoot = Math.min(10, Math.max(5, dist * 0.08));

        const circleSize = Math.max(18, Math.round(fromRect.h * 0.88));
        const antiCx = fromCx - ux * ((fromRect.w - circleSize) / 2 + anticipation);
        const antiCy = fromCy - uy * ((fromRect.h - circleSize) / 2 + anticipation);
        const antiX = antiCx - circleSize / 2;
        const antiY = antiCy - circleSize / 2;

        const overCx = toCx + ux * overshoot;
        const overCy = toCy + uy * overshoot;
        const overX = toRect.x + ux * overshoot;
        const overY = toRect.y + uy * overshoot;

        const midW = circleSize + (toRect.w - circleSize) * 0.6;
        const midH = circleSize + (toRect.h - circleSize) * 0.72;
        const midCx = antiCx + (overCx - antiCx) * 0.56;
        const midCy = antiCy + (overCy - antiCy) * 0.56;
        const midX = midCx - midW / 2;
        const midY = midCy - midH / 2;

        el.style.opacity = "1";
        const anim = el.animate(
            [
                {
                    offset: 0,
                    width: `${fromRect.w}px`,
                    height: `${fromRect.h}px`,
                    transform: `translate3d(${fromRect.x}px, ${fromRect.y}px, 0) scale(1)`,
                    easing: "cubic-bezier(0.3, 0, 0.35, 1)"
                },
                {
                    offset: 0.24,
                    width: `${circleSize}px`,
                    height: `${circleSize}px`,
                    transform: `translate3d(${antiX}px, ${antiY}px, 0) scale(1)`,
                    easing: "cubic-bezier(0.32, 0, 0.2, 1)"
                },
                {
                    offset: 0.56,
                    width: `${midW}px`,
                    height: `${midH}px`,
                    transform: `translate3d(${midX}px, ${midY}px, 0) scale(1)`,
                    easing: "cubic-bezier(0.18, 0.9, 0.32, 1)"
                },
                {
                    offset: 0.8,
                    width: `${toRect.w}px`,
                    height: `${toRect.h}px`,
                    transform: `translate3d(${overX}px, ${overY}px, 0) scale(1)`,
                    easing: "cubic-bezier(0.33, 1, 0.68, 1)"
                },
                {
                    offset: 1,
                    width: `${toRect.w}px`,
                    height: `${toRect.h}px`,
                    transform: `translate3d(${toRect.x}px, ${toRect.y}px, 0) scale(1)`
                }
            ],
            {
                duration: 560,
                fill: "forwards"
            }
        );

        currentAnimation = anim;
        lastRect = { ...toRect };

        anim.onfinish = () => {
            if (currentAnimation !== anim) return;
            applyStaticRect(toRect);
            anim.cancel();
            currentAnimation = null;
        };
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
            return;
        }
        moveTo(activeBtn, { animate: Boolean(syncOptions && syncOptions.animate) });
    }

    function reset() {
        cancelAnimation();
        lastRect = null;
        if (indicator && indicator.parentNode === container) {
            indicator.style.opacity = "0";
        }
    }

    function scheduleResizeSync() {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            resizeTimer = null;
            if (currentAnimation) return;
            const activeBtn = findActiveButton();
            if (activeBtn) {
                moveTo(activeBtn, { animate: false });
            }
        }, 80);
    }

    window.addEventListener("resize", scheduleResizeSync);
    if (typeof window.ResizeObserver === "function") {
        resizeObserver = new window.ResizeObserver(() => {
            scheduleResizeSync();
        });
        resizeObserver.observe(container);
    }

    ensureIndicator();

    function destroy() {
        cancelAnimation();
        if (resizeTimer) {
            clearTimeout(resizeTimer);
            resizeTimer = null;
        }
        window.removeEventListener("resize", scheduleResizeSync);
        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }
    }

    return {
        moveTo,
        sync,
        reset,
        destroy
    };
}