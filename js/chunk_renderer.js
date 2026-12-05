import {
    clampGrayLevel,
    computeCoordGroupGrayMap,
    escapeHtml,
    getApposBorderClass,
    getChunkDisplayRoleText,
    getChunkGrayLevel,
    getCoordBorderClass,
    getSafeRoleClassName,
    hasAdnominalModifierSubChunk,
    hasCoordGroup,
    hasRelativeModifierSubChunk,
    isAdnominalHeadSubChunk,
    isAppositiveChunk,
    isCoordContainerRole,
    shouldUseEqualSep
} from "./chunk_logic.js";

// 等位接続グループ・同格グループの枠線クラスを結合して返すヘルパー
function getChunkBorderClasses(coordGroup = null, apposGroup = null) {
    const classes = [];
    const coordCls = getCoordBorderClass(coordGroup);
    if (coordCls) classes.push(coordCls);
    const apposCls = getApposBorderClass(apposGroup);
    if (apposCls) classes.push(apposCls);
    return classes.join(" ");
}

// チャンクがカバーする非句読点トークンID配列を抽出するヘルパー
function getChunkTokenIds(chunk, validTokenIds = null) {
    if (!chunk || typeof chunk !== "object") return [];
    const hasRange = Number.isFinite(chunk.start) && Number.isFinite(chunk.end);
    if (hasRange) {
        if (Array.isArray(validTokenIds) && validTokenIds.length > 0) {
            return validTokenIds.filter((id) => id >= chunk.start && id <= chunk.end);
        }
        const ids = [];
        for (let i = chunk.start; i <= chunk.end; i++) {
            ids.push(i);
        }
        return ids;
    }
    if (Array.isArray(chunk.sub_chunks) && chunk.sub_chunks.length > 0) {
        const idSet = new Set();
        chunk.sub_chunks.forEach((sc) => {
            getChunkTokenIds(sc, validTokenIds).forEach((id) => idSet.add(id));
        });
        return Array.from(idSet).sort((a, b) => a - b);
    }
    return [];
}

function applyChunkHlAttrs(el, chunk, validTokenIds = null, kind = "chunk") {
    if (!el || !chunk) return;
    const ids = getChunkTokenIds(chunk, validTokenIds);
    if (ids.length > 0) {
        el.dataset.hlIds = ids.join(",");
        el.dataset.hlKind = kind;
        el.classList.add("chunk-hl-item");
    }
}

function isOpeningPunctToken(tok, quoteState) {
    const text = String(tok.text || "").trim();
    const tag = String(tok.tag || "");
    if (!text) return false;
    if (tag === "``" || text === "``") return true;
    if (tag === "''" || text === "''") return false;
    if (/^[(\[{“‘「『（《〈«¡¿]+$/.test(text)) return true; if (/^[)\]}”’」』）》〉»]+$/.test(text)) return false;
    if (text === '"' || text === "'") {
        const isOpen = !quoteState[text];
        quoteState[text] = isOpen;
        return isOpen;
    }
    return false;
}

function buildTokenPunctContext(tokens) {
    const validTokenById = new Map();
    const punctMap = new Map();
    if (!Array.isArray(tokens) || tokens.length === 0) {
        return { validTokenById, punctMap };
    }

    const sorted = tokens
        .filter((t) => t && Number.isInteger(t.id))
        .slice()
        .sort((a, b) => a.id - b.id);

    const validIds = [];
    sorted.forEach((t) => {
        if (t.pos !== "PUNCT") {
            validIds.push(t.id);
            validTokenById.set(t.id, t);
        }
    });
    if (validIds.length === 0) {
        return { validTokenById, punctMap };
    }

    const getEntry = (id) => {
        let entry = punctMap.get(id);
        if (!entry) {
            entry = { before: [], after: [] };
            punctMap.set(id, entry);
        }
        return entry;
    };

    const quoteState = {};
    let prevValidId = null;
    let nextValidPtr = 0;

    sorted.forEach((tok) => {
        if (tok.pos !== "PUNCT") {
            prevValidId = tok.id;
            while (nextValidPtr < validIds.length && validIds[nextValidPtr] <= tok.id) {
                nextValidPtr += 1;
            }
            return;
        }
        const text = String(tok.text || "").trim();
        if (!text) return;

        const nextValidId = nextValidPtr < validIds.length ? validIds[nextValidPtr] : null;
        const isOpen = isOpeningPunctToken(tok, quoteState);

        if (isOpen) {
            if (nextValidId !== null) {
                getEntry(nextValidId).before.push(text);
            } else if (prevValidId !== null) {
                getEntry(prevValidId).after.push(text);
            }
        } else {
            if (prevValidId !== null) {
                getEntry(prevValidId).after.push(text);
            } else if (nextValidId !== null) {
                getEntry(nextValidId).before.push(text);
            }
        }
    });

    return { validTokenById, punctMap };
}

function formatSpaceBeforePunct(prevChar, punctText) {
    if (/^[—–―]|^--$/.test(punctText)) {
        return prevChar && !/\s/.test(prevChar) ? ` ${punctText}` : punctText;
    }
    return punctText;
}

function formatSpaceAfterOpeningPunct(punctText, nextChar) {
    if (/^[—–―]|^--$/.test(punctText)) {
        return nextChar && !/\s/.test(nextChar) ? `${punctText} ` : punctText;
    }
    return punctText;
}

function findTokenMatchInText(text, lowerText, tokText, startPos, nextTokText = "") {
    if (!tokText) return -1;
    const len = tokText.length;
    const lowerTok = tokText.toLowerCase();
    const startsAlphaNum = /[A-Za-z0-9]/.test(tokText[0]);
    const endsAlphaNum = /[A-Za-z0-9]/.test(tokText[len - 1]);
    const lowerNext = nextTokText ? nextTokText.toLowerCase() : "";

    let searchFrom = startPos;
    while (searchFrom <= text.length - len) {
        const pos = lowerText.indexOf(lowerTok, searchFrom);
        if (pos === -1) return -1;

        const end = pos + len;
        const leftOk =
            !startsAlphaNum ||
            pos === startPos ||
            pos === 0 ||
            !/[A-Za-z0-9]/.test(text[pos - 1]);
        const rightOk =
            !endsAlphaNum ||
            end === text.length ||
            !/[A-Za-z0-9]/.test(text[end]) ||
            (lowerNext && lowerText.startsWith(lowerNext, end));

        if (leftOk && rightOk) {
            return pos;
        }
        searchFrom = pos + 1;
    }
    return -1;
}

function decorateChunkTextWithPunct(rawText, chunk, validTokenIds, punctContext) {
    let result = String(rawText || "");
    if (!result || !punctContext || !punctContext.punctMap || punctContext.punctMap.size === 0) {
        return result;
    }

    const chunkIds = getChunkTokenIds(chunk, validTokenIds);
    if (chunkIds.length === 0) return result;

    const { validTokenById, punctMap } = punctContext;
    if (!chunkIds.some((id) => punctMap.has(id))) {
        return result;
    }

    let cursor = 0;
    for (let i = 0; i < chunkIds.length; i++) {
        const tokId = chunkIds[i];
        const tok = validTokenById ? validTokenById.get(tokId) : null;
        if (!tok || !tok.text) continue;

        const nextTok =
            i + 1 < chunkIds.length && validTokenById
                ? validTokenById.get(chunkIds[i + 1])
                : null;
        const lowerResult = result.toLowerCase();
        const pos = findTokenMatchInText(
            result,
            lowerResult,
            tok.text,
            cursor,
            nextTok ? nextTok.text : ""
        );
        if (pos === -1) continue;

        let tokStart = pos;
        let tokEnd = pos + tok.text.length;
        const entry = punctMap.get(tokId);

        if (entry && entry.before.length > 0) {
            let checkEnd = tokStart;
            for (let bi = entry.before.length - 1; bi >= 0; bi--) {
                const p = entry.before[bi];
                const prefixSlice = result.slice(0, checkEnd);
                const trimEndSlice = prefixSlice.replace(/\s+$/, "");
                if (trimEndSlice.endsWith(p)) {
                    checkEnd = trimEndSlice.length - p.length;
                } else {
                    const nextCh = result[checkEnd] || "";
                    const ins = formatSpaceAfterOpeningPunct(p, nextCh);
                    result = result.slice(0, checkEnd) + ins + result.slice(checkEnd);
                    tokStart += ins.length;
                    tokEnd += ins.length;
                }
            }
        }

        let afterCursor = tokEnd;
        if (entry && entry.after.length > 0) {
            for (let ai = 0; ai < entry.after.length; ai++) {
                const p = entry.after[ai];
                const rest = result.slice(afterCursor);
                const wsMatch = rest.match(/^\s*/);
                const wsLen = wsMatch ? wsMatch[0].length : 0;
                if (rest.slice(wsLen).startsWith(p)) {
                    afterCursor += wsLen + p.length;
                } else {
                    const prevCh = afterCursor > 0 ? result[afterCursor - 1] : "";
                    const ins = formatSpaceBeforePunct(prevCh, p);
                    result = result.slice(0, afterCursor) + ins + result.slice(afterCursor);
                    afterCursor += ins.length;
                }
            }
        }

        cursor = afterCursor;
    }

    return result;
}

// 1つのインライン要素（先行詞や節内のチャンクチップ）を生成するヘルパー
function createInlineChunkChip(text, roleLabel, colorClass, coordGroup = null, apposGroup = null, hlIds = "") {
    const chip = document.createElement("div");
    const borderCls = getChunkBorderClasses(coordGroup, apposGroup);
    chip.className = `inline-chunk-item ${colorClass}${borderCls ? " " + borderCls : ""}`;
    if (hlIds) {
        chip.dataset.hlIds = hlIds;
        chip.dataset.hlKind = "leaf";
        chip.classList.add("chunk-hl-item");
    }
    chip.innerHTML = `
    <span class="inline-chunk-text">${escapeHtml(text)}</span>
    <span class="chunk-role">${escapeHtml(roleLabel)}</span>
  `;
    return chip;
}

const CORE_COLORED_ROLES = new Set([
    "S",
    "V",
    "VC",
    "O",
    "C",
    "強調部分",
    "同格",
    "Conj"
]);

// 修飾節・従属節の内部要素を展開するヘルパー（入れ子内でもS/V/O/C/Conj等は役割カラーを維持）
export function appendFlattenedModifierItems(container, subChunkList, forceGrayScale, currentGrayLevel = 0, validTokenIds = null, punctContext = null) {
    const coordGrayMap = computeCoordGroupGrayMap(subChunkList, currentGrayLevel);

    subChunkList.forEach((item, idx) => {
        if (idx > 0) {
            const useEqual = shouldUseEqualSep(subChunkList[idx - 1], item);
            const sep = document.createElement("span");
            sep.className = useEqual ? "sub-chunk-sep sep-equal" : "sub-chunk-sep";
            sep.textContent = useEqual ? "＝" : "/";
            container.appendChild(sep);
        }

        const safeRole = getSafeRoleClassName(item.role);
        const hasSubs = Array.isArray(item.sub_chunks) && item.sub_chunks.length > 0;
        const hasCoordLv =
            hasCoordGroup(item.coord_group) &&
            coordGrayMap[item.coord_group] !== undefined;
        const itemGrayLevel = hasCoordLv
            ? coordGrayMap[item.coord_group]
            : (hasSubs ? getChunkGrayLevel(item) : clampGrayLevel(currentGrayLevel));
        const itemShadeClass = `m-shade-${clampGrayLevel(itemGrayLevel)}`;
        const itemBorderCls = getChunkBorderClasses(item.coord_group, item.appos_group);
        const itemBorderSuffix = itemBorderCls ? ` ${itemBorderCls}` : "";

        if (hasSubs) {
            if (isCoordContainerRole(item.role)) {
                // 並列述部・並列節コンテナ：同じグループの大きいボックス同士を同じグレー背景・同じ枠線色に揃える
                const groupLv = clampGrayLevel(itemGrayLevel);
                const groupWrap = document.createElement("div");
                groupWrap.className = `coord-block-group m-shade-${groupLv}${itemBorderSuffix}`;
                applyChunkHlAttrs(groupWrap, item, validTokenIds, "group");
                appendFlattenedModifierItems(groupWrap, item.sub_chunks, forceGrayScale, groupLv, validTokenIds, punctContext);
                container.appendChild(groupWrap);
            } else if (hasAdnominalModifierSubChunk(item)) {
                // 節内の要素が「先行詞 + 関係詞節/前置詞句」等を持つ場合
                const isRelMod = hasRelativeModifierSubChunk(item);
                const headLv = clampGrayLevel(hasCoordLv ? itemGrayLevel : currentGrayLevel);
                const headShadeClass = `m-shade-${headLv}`;
                const innerCoordMap = computeCoordGroupGrayMap(item.sub_chunks, headLv);
                const wrapInCoordBox = Boolean(itemBorderCls);
                const targetContainer = wrapInCoordBox ? document.createElement("div") : container;
                if (wrapInCoordBox) {
                    const useCoreColor = CORE_COLORED_ROLES.has(safeRole);
                    targetContainer.className = `coord-block-group ${useCoreColor ? `role-${safeRole}` : headShadeClass}${itemBorderSuffix}`;
                    applyChunkHlAttrs(targetContainer, item, validTokenIds, "group");
                }
                let hasAppendedSub = false;
                item.sub_chunks.forEach((sub, subIdx) => {
                    if (hasAppendedSub) {
                        const useEqual =
                            subIdx > 0 && shouldUseEqualSep(item.sub_chunks[subIdx - 1], sub);
                        const subSep = document.createElement("span");
                        subSep.className = useEqual ? "sub-chunk-sep sep-equal" : "sub-chunk-sep";
                        subSep.textContent = useEqual ? "＝" : "/";
                        targetContainer.appendChild(subSep);
                    }
                    if (isAdnominalHeadSubChunk(sub, item)) {
                        const antColor = CORE_COLORED_ROLES.has(safeRole) ? `role-${safeRole}` : headShadeClass;
                        const antLabel = isRelMod
                            ? `${item.role} (先行詞)`
                            : (sub.appos_link
                                ? getChunkDisplayRoleText(sub, true)
                                : (sub.displayRoleLabel || item.displayRoleLabel || sub.role));
                        if (Array.isArray(sub.sub_chunks) && sub.sub_chunks.length > 0) {
                            const subBorderCls = getChunkBorderClasses(sub.coord_group, sub.appos_group);
                            const antWrap = document.createElement("div");
                            antWrap.className = `mod-clause-group ${antColor}${subBorderCls ? " " + subBorderCls : ""}`;
                            applyChunkHlAttrs(antWrap, sub, validTokenIds, "group");
                            appendFlattenedModifierItems(antWrap, sub.sub_chunks, forceGrayScale, headLv, validTokenIds, punctContext);
                            const antRoleBadge = document.createElement("span");
                            antRoleBadge.className = "chunk-role";
                            antRoleBadge.textContent = antLabel;
                            antWrap.appendChild(antRoleBadge);
                            targetContainer.appendChild(antWrap);
                        } else {
                            targetContainer.appendChild(
                                createInlineChunkChip(
                                    decorateChunkTextWithPunct(sub.text, sub, validTokenIds, punctContext),
                                    antLabel,
                                    antColor,
                                    sub.coord_group,
                                    sub.appos_group,
                                    getChunkTokenIds(sub, validTokenIds).join(",")
                                )
                            );
                        }
                        hasAppendedSub = true;
                    } else if (Array.isArray(sub.sub_chunks) && sub.sub_chunks.length > 0) {
                        const subLv =
                            hasCoordGroup(sub.coord_group) &&
                                innerCoordMap[sub.coord_group] !== undefined
                                ? innerCoordMap[sub.coord_group]
                                : getChunkGrayLevel(sub);
                        const subBorderCls = getChunkBorderClasses(sub.coord_group, sub.appos_group);
                        const isApposSub = isAppositiveChunk(sub);
                        const groupWrap = document.createElement("div");
                        groupWrap.className = isApposSub
                            ? `mod-clause-group role-同格${subBorderCls ? " " + subBorderCls : ""}`
                            : `mod-clause-group m-shade-${clampGrayLevel(subLv)}${subBorderCls ? " " + subBorderCls : ""}`;
                        applyChunkHlAttrs(groupWrap, sub, validTokenIds, "group");
                        if (hasAdnominalModifierSubChunk(sub)) {
                            appendFlattenedModifierItems(groupWrap, [sub], true, subLv, validTokenIds, punctContext);
                        } else {
                            appendFlattenedModifierItems(groupWrap, sub.sub_chunks, true, subLv, validTokenIds, punctContext);
                        }
                        if (isApposSub || Boolean(sub.clause_type)) {
                            const subRoleBadge = document.createElement("span");
                            subRoleBadge.className = "chunk-role";
                            subRoleBadge.textContent = getChunkDisplayRoleText(sub, true);
                            groupWrap.appendChild(subRoleBadge);
                        }
                        targetContainer.appendChild(groupWrap);
                        hasAppendedSub = true;
                    } else {
                        const subLv =
                            hasCoordGroup(sub.coord_group) &&
                                innerCoordMap[sub.coord_group] !== undefined
                                ? innerCoordMap[sub.coord_group]
                                : headLv;
                        const subColorClass = isAppositiveChunk(sub)
                            ? "role-同格"
                            : `m-shade-${clampGrayLevel(subLv)}`;
                        targetContainer.appendChild(
                            createInlineChunkChip(
                                decorateChunkTextWithPunct(sub.text, sub, validTokenIds, punctContext),
                                getChunkDisplayRoleText(sub, true),
                                subColorClass,
                                sub.coord_group,
                                sub.appos_group,
                                getChunkTokenIds(sub, validTokenIds).join(",")
                            )
                        );
                        hasAppendedSub = true;
                    }
                });
                if (wrapInCoordBox) {
                    container.appendChild(targetContainer);
                }
            } else {
                // 内側の入れ子節：S/V/O/C等の主要役割は役割カラーを維持し、節種別がある修飾節にも外枠ラベルを表示
                const subLv = clampGrayLevel(itemGrayLevel);
                const isApposGroup = isAppositiveChunk(item);
                const isCoreRoleGroup = CORE_COLORED_ROLES.has(safeRole);
                const isMainSkeletonGroup =
                    !forceGrayScale &&
                    ["S", "V", "O", "C", "強調部分", "同格"].includes(safeRole);
                const isNestedArgGroup =
                    ["S", "O", "C", "強調部分", "同格"].includes(safeRole);
                const isNotableModClauseGroup = Boolean(item.clause_type);
                const allApposItems =
                    item.role === "同格" &&
                    item.sub_chunks.every((sc) => sc.role === "同格" || sc.role === "Conj");
                const groupWrap = document.createElement("div");
                if (isApposGroup) {
                    groupWrap.className = `mod-clause-group role-同格${itemBorderSuffix}`;
                } else if (isCoreRoleGroup) {
                    groupWrap.className = `mod-clause-group role-${safeRole}${itemBorderSuffix}`;
                } else {
                    groupWrap.className = `mod-clause-group m-shade-${subLv}${itemBorderSuffix}`;
                }
                applyChunkHlAttrs(groupWrap, item, validTokenIds, "group");
                appendFlattenedModifierItems(groupWrap, item.sub_chunks, !allApposItems, subLv, validTokenIds, punctContext);
                const showGroupRoleBadge =
                    (item.displayRoleLabel && /真主語|真目的語/.test(item.displayRoleLabel)) ||
                    (isMainSkeletonGroup && !isApposGroup) ||
                    (isNestedArgGroup && !allApposItems) ||
                    (isApposGroup && !allApposItems) ||
                    isNotableModClauseGroup;
                if (showGroupRoleBadge) {
                    const groupRoleBadge = document.createElement("span");
                    groupRoleBadge.className = "chunk-role";
                    groupRoleBadge.textContent = getChunkDisplayRoleText(item, true);
                    groupWrap.appendChild(groupRoleBadge);
                }
                container.appendChild(groupWrap);
            }
        } else {
            const roleLabel = getChunkDisplayRoleText(item, true);
            const colorClass = isAppositiveChunk(item)
                ? "role-同格"
                : (CORE_COLORED_ROLES.has(safeRole) ? `role-${safeRole}` : itemShadeClass);
            container.appendChild(
                createInlineChunkChip(
                    decorateChunkTextWithPunct(item.text, item, validTokenIds, punctContext),
                    roleLabel,
                    colorClass,
                    item.coord_group,
                    item.appos_group,
                    getChunkTokenIds(item, validTokenIds).join(",")
                )
            );
        }
    });
}

const nestedCollapseStates = new WeakMap();

export function setNestedChunkExpanded(chunkBox, expanded, options = {}) {
    if (!chunkBox) return;
    const subCollapse = chunkBox.querySelector(":scope > .sub-chunks-collapse");
    const toggleBtn = chunkBox.querySelector(":scope > .chunk-nested-header .chunk-toggle-btn");
    const toggleLabel = toggleBtn ? toggleBtn.querySelector(".chunk-toggle-label") : null;
    if (!subCollapse) return;

    const nextExpanded = Boolean(expanded);
    const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate = options.animate !== false && !prefersReducedMotion;

    const prevState = nestedCollapseStates.get(subCollapse);
    if (prevState) {
        clearTimeout(prevState.timerId);
        if (prevState.onTransitionEnd) {
            subCollapse.removeEventListener("transitionend", prevState.onTransitionEnd);
        }
        nestedCollapseStates.delete(subCollapse);
    }

    if (toggleLabel) {
        toggleLabel.textContent = nextExpanded ? "閉じる" : "表示";
    }
    if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", String(nextExpanded));
    }

    if (nextExpanded) {
        chunkBox.classList.remove("is-collapsing");
        chunkBox.classList.add("is-expanded");
        subCollapse.setAttribute("aria-hidden", "false");
        subCollapse.classList.remove("hidden");
        if (animate) {
            void subCollapse.offsetHeight;
        }
        subCollapse.classList.add("is-open");
        return;
    }

    chunkBox.classList.remove("is-expanded");
    subCollapse.setAttribute("aria-hidden", "true");
    if (!animate || subCollapse.classList.contains("hidden")) {
        chunkBox.classList.remove("is-collapsing");
        subCollapse.classList.remove("is-open");
        subCollapse.classList.add("hidden");
        return;
    }

    chunkBox.classList.add("is-collapsing");
    subCollapse.classList.remove("is-open");

    const finishClose = () => {
        const currentState = nestedCollapseStates.get(subCollapse);
        if (currentState) {
            clearTimeout(currentState.timerId);
            if (currentState.onTransitionEnd) {
                subCollapse.removeEventListener("transitionend", currentState.onTransitionEnd);
            }
            nestedCollapseStates.delete(subCollapse);
        }
        if (!subCollapse.classList.contains("is-open")) {
            subCollapse.classList.add("hidden");
            chunkBox.classList.remove("is-collapsing");
        }
    };

    const onTransitionEnd = (e) => {
        if (e.target === subCollapse && e.propertyName === "grid-template-rows") {
            finishClose();
        }
    };
    subCollapse.addEventListener("transitionend", onTransitionEnd);
    const timerId = setTimeout(finishClose, 340);
    nestedCollapseStates.set(subCollapse, { timerId, onTransitionEnd });
}

// チャンク要素（展開ボタン付き・本文の核となるSVOC以外は階層ごとのグレー統一・並列要素同士は同色枠線）を生成する関数
export function createChunkElement(chunk, coordGrayMap = null, validTokenIds = null, punctContext = null) {
    const div = document.createElement("div");
    const safeRole = getSafeRoleClassName(chunk.role);
    const isMod = safeRole === "M" || safeRole === "関係詞" || safeRole === "間接疑問";
    const isApposChunk = isAppositiveChunk(chunk);
    const isCoordContainer = isCoordContainerRole(chunk.role);
    const hasSubs = Array.isArray(chunk.sub_chunks) && chunk.sub_chunks.length > 0;
    const rawGrayLevel = getChunkGrayLevel(chunk);
    const mappedGrayLevel =
        coordGrayMap &&
            hasCoordGroup(chunk.coord_group) &&
            coordGrayMap[chunk.coord_group] !== undefined
            ? coordGrayMap[chunk.coord_group]
            : (hasSubs ? rawGrayLevel : 2);
    const chunkGrayLevel = hasSubs ? mappedGrayLevel : rawGrayLevel;
    const outerGrayLevel = mappedGrayLevel;
    const boxRoleClass = isApposChunk ? "role-同格" : `role-${safeRole}`;
    const shadeClass = !isApposChunk && (isMod || isCoordContainer) ? ` m-shade-${clampGrayLevel(outerGrayLevel)}` : "";
    const borderCls = getChunkBorderClasses(chunk.coord_group, chunk.appos_group);
    const borderSuffix = borderCls ? ` ${borderCls}` : "";
    const displayChunkText = decorateChunkTextWithPunct(
        chunk.text,
        chunk,
        validTokenIds,
        punctContext
    );

    if (hasSubs) {
        div.className = `chunk-box chunk-nested ${boxRoleClass}${shadeClass}${borderSuffix}`;
        if (chunk.start !== undefined) div.dataset.chunkStart = String(chunk.start);
        if (chunk.end !== undefined) div.dataset.chunkEnd = String(chunk.end);
        applyChunkHlAttrs(div, chunk, validTokenIds, "nested");
        const isAdnominal = hasAdnominalModifierSubChunk(chunk);
        const headerRoleLabel = getChunkDisplayRoleText(
            chunk,
            !isAdnominal || isApposChunk || Boolean(chunk.appos_link) || Boolean(chunk.appos_target)
        );

        const headerDiv = document.createElement("div");
        headerDiv.className = "chunk-nested-header";
        headerDiv.innerHTML = `
      <span class="chunk-text">${escapeHtml(displayChunkText)}</span>
      <div class="chunk-header-actions">
        <button type="button" class="chunk-toggle-btn" aria-expanded="false">
          <span class="chunk-toggle-label">表示</span>
          <svg class="chunk-toggle-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9"></polyline>
          </svg>
        </button>
        <span class="chunk-role">${escapeHtml(headerRoleLabel)}</span>
      </div>
    `;

        const subCollapse = document.createElement("div");
        subCollapse.className = "sub-chunks-collapse hidden";
        subCollapse.setAttribute("aria-hidden", "true");

        const subCollapseInner = document.createElement("div");
        subCollapseInner.className = "sub-chunks-collapse-inner";

        const subContainer = document.createElement("div");
        subContainer.className = "sub-chunks-container";
        subCollapseInner.appendChild(subContainer);
        subCollapse.appendChild(subCollapseInner);

        if (isAdnominal) {
            // 先行詞 + 関係詞節/接触節 または 被修飾語 + 分詞句/前置詞句 等 の構造
            const isRelMod = hasRelativeModifierSubChunk(chunk);
            const innerCoordMap = computeCoordGroupGrayMap(chunk.sub_chunks, chunkGrayLevel);
            let hasAppendedAny = false;

            chunk.sub_chunks.forEach((sub, subIdx) => {
                if (hasAppendedAny) {
                    const useEqual =
                        subIdx > 0 && shouldUseEqualSep(chunk.sub_chunks[subIdx - 1], sub);
                    const sep = document.createElement("span");
                    sep.className = useEqual ? "sub-chunk-sep sep-equal" : "sub-chunk-sep";
                    sep.textContent = useEqual ? "＝" : "/";
                    subContainer.appendChild(sep);
                }

                if (isAdnominalHeadSubChunk(sub, chunk)) {
                    // 被修飾語：Mチャンクなら外側のグレー(chunkGrayLevel)、S/O/Cなら元の骨格カラー
                    const antColorClass = isMod ? `m-shade-${clampGrayLevel(chunkGrayLevel)}` : `role-${safeRole}`;
                    const antLabel = isRelMod
                        ? "先行詞"
                        : (sub.appos_link
                            ? getChunkDisplayRoleText(sub, true)
                            : (sub.displayRoleLabel || chunk.displayRoleLabel || sub.role));
                    if (Array.isArray(sub.sub_chunks) && sub.sub_chunks.length > 0) {
                        const subBorderCls = getChunkBorderClasses(sub.coord_group, sub.appos_group);
                        const antWrap = document.createElement("div");
                        antWrap.className = `mod-clause-group ${antColorClass}${subBorderCls ? " " + subBorderCls : ""}`;
                        applyChunkHlAttrs(antWrap, sub, validTokenIds, "group");
                        appendFlattenedModifierItems(antWrap, sub.sub_chunks, isMod, chunkGrayLevel, validTokenIds, punctContext);
                        const antRoleBadge = document.createElement("span");
                        antRoleBadge.className = "chunk-role";
                        antRoleBadge.textContent = antLabel;
                        antWrap.appendChild(antRoleBadge);
                        subContainer.appendChild(antWrap);
                    } else {
                        subContainer.appendChild(
                            createInlineChunkChip(
                                decorateChunkTextWithPunct(sub.text, sub, validTokenIds, punctContext),
                                antLabel,
                                antColorClass,
                                sub.coord_group,
                                sub.appos_group,
                                getChunkTokenIds(sub, validTokenIds).join(",")
                            )
                        );
                    }
                    hasAppendedAny = true;
                } else if (Array.isArray(sub.sub_chunks) && sub.sub_chunks.length > 0) {
                    // 関係詞節・接触節・同格節・分詞修飾・前置詞句のまとまり枠（内部要素もすべて subLv で統一）
                    const subLv =
                        hasCoordGroup(sub.coord_group) &&
                            innerCoordMap[sub.coord_group] !== undefined
                            ? innerCoordMap[sub.coord_group]
                            : getChunkGrayLevel(sub);
                    const subBorderCls = getChunkBorderClasses(sub.coord_group, sub.appos_group);
                    const isApposSub = isAppositiveChunk(sub);
                    const groupWrap = document.createElement("div");
                    groupWrap.className = isApposSub
                        ? `mod-clause-group role-同格${subBorderCls ? " " + subBorderCls : ""}`
                        : `mod-clause-group m-shade-${clampGrayLevel(subLv)}${subBorderCls ? " " + subBorderCls : ""}`;
                    applyChunkHlAttrs(groupWrap, sub, validTokenIds, "group");
                    if (hasAdnominalModifierSubChunk(sub)) {
                        appendFlattenedModifierItems(groupWrap, [sub], true, subLv, validTokenIds, punctContext);
                    } else {
                        appendFlattenedModifierItems(groupWrap, sub.sub_chunks, true, subLv, validTokenIds, punctContext);
                    }
                    if (isApposSub || Boolean(sub.clause_type)) {
                        const subRoleBadge = document.createElement("span");
                        subRoleBadge.className = "chunk-role";
                        subRoleBadge.textContent = getChunkDisplayRoleText(sub, true);
                        groupWrap.appendChild(subRoleBadge);
                    }
                    subContainer.appendChild(groupWrap);
                    hasAppendedAny = true;
                } else {
                    const subLv =
                        hasCoordGroup(sub.coord_group) &&
                            innerCoordMap[sub.coord_group] !== undefined
                            ? innerCoordMap[sub.coord_group]
                            : chunkGrayLevel;
                    const subColorClass = isAppositiveChunk(sub)
                        ? "role-同格"
                        : `m-shade-${clampGrayLevel(subLv)}`;
                    subContainer.appendChild(
                        createInlineChunkChip(
                            decorateChunkTextWithPunct(sub.text, sub, validTokenIds, punctContext),
                            getChunkDisplayRoleText(sub, true),
                            subColorClass,
                            sub.coord_group,
                            sub.appos_group,
                            getChunkTokenIds(sub, validTokenIds).join(",")
                        )
                    );
                    hasAppendedAny = true;
                }
            });
        } else {
            // 名詞節・副詞節・分詞構文・付帯状況などの内部展開（主節直下の並列述部・並列節コンテナ内部は核となるSVOCカラーを維持）
            const useGrayForInner = !isCoordContainer && (isMod || Boolean(chunk.clause_type));
            appendFlattenedModifierItems(subContainer, chunk.sub_chunks, useGrayForInner, chunkGrayLevel, validTokenIds, punctContext);
        }

        const toggleBtn = headerDiv.querySelector(".chunk-toggle-btn");
        toggleBtn.addEventListener("click", () => {
            const isCurrentlyOpen = subCollapse.classList.contains("is-open");
            setNestedChunkExpanded(div, !isCurrentlyOpen, { animate: true });
        });

        div.appendChild(headerDiv);
        div.appendChild(subCollapse);
    } else {
        div.className = `chunk-box ${boxRoleClass}${shadeClass}${borderSuffix}`;
        applyChunkHlAttrs(div, chunk, validTokenIds, "leaf");
        const typeLabel = getChunkDisplayRoleText(chunk, true);
        div.innerHTML = `
      <span class="chunk-text">${escapeHtml(displayChunkText)}</span>
      <span class="chunk-role">${escapeHtml(typeLabel)}</span>
    `;
    }
    return div;
}

// チャンク一覧の描画
export function renderChunks(chunksContainer, displayChunks, tokens = null) {
    if (!chunksContainer) return;
    const validTokenIds = Array.isArray(tokens)
        ? tokens.filter((t) => t.pos !== "PUNCT").map((t) => t.id)
        : null;
    const punctContext = buildTokenPunctContext(tokens);
    const topCoordGrayMap = computeCoordGroupGrayMap(displayChunks, 2);
    chunksContainer.innerHTML = "";
    displayChunks.forEach((chunk, idx) => {
        if (idx > 0 && shouldUseEqualSep(displayChunks[idx - 1], chunk)) {
            const eqSep = document.createElement("span");
            eqSep.className = "chunk-equal-sep";
            eqSep.textContent = "＝";
            chunksContainer.appendChild(eqSep);
        }
        chunksContainer.appendChild(
            createChunkElement(chunk, topCoordGrayMap, validTokenIds, punctContext)
        );
    });
}

// トークン比較用の正規化ヘルパー
function normalizeMatchWord(str) {
    return String(str || "")
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/^[,.;:!?()[\]{}—–―"“”]+|[,.;:!?()[\]{}—–―"“”]+$/g, "");
}

// フレーズ断片を照合用の単語列へ分解するヘルパー
function splitGrammarPhraseWords(segment) {
    let cleaned = String(segment || "").trim();
    if (!cleaned) return [];
    if (cleaned.startsWith("(") && cleaned.endsWith(")")) {
        cleaned = cleaned.slice(1, -1);
    }
    cleaned = cleaned
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/\([^)]*\)/g, " ")
        .replace(/[^\x20-\x7e’‘']/g, " ")
        .replace(/[+—–―,;:"“”!?]/g, " ");
    return cleaned
        .split(/\s+/)
        .map(normalizeMatchWord)
        .filter(Boolean);
}

// 単語列の連続一致候補（validTokens上のインデックス配列の配列）を取得
function findContiguousMatches(words, normTokens, startIdx) {
    const matches = [];
    if (words.length === 0) return matches;
    const limit = normTokens.length - words.length;
    for (let i = startIdx; i <= limit; i++) {
        let ok = true;
        for (let k = 0; k < words.length; k++) {
            if (normTokens[i + k] !== words[k]) {
                ok = false;
                break;
            }
        }
        if (ok) {
            const idxs = [];
            for (let k = 0; k < words.length; k++) idxs.push(i + k);
            matches.push(idxs);
        }
    }
    return matches;
}

// 間に副詞等が挟まる述語・倒置表現向けの順序付き最小スパン一致を取得
function findSubsequenceMatch(words, normTokens, startIdx, usedPositions, maxGap = 6) {
    if (words.length < 2) return null;
    let best = null;
    for (let i = startIdx; i < normTokens.length; i++) {
        if (normTokens[i] !== words[0]) continue;
        const idxs = [i];
        let cursor = i;
        let ok = true;
        for (let w = 1; w < words.length; w++) {
            let found = -1;
            const limit = Math.min(normTokens.length - 1, cursor + 1 + maxGap);
            for (let j = cursor + 1; j <= limit; j++) {
                if (normTokens[j] === words[w]) {
                    found = j;
                    break;
                }
            }
            if (found === -1) {
                ok = false;
                break;
            }
            idxs.push(found);
            cursor = found;
        }
        if (!ok) continue;
        const span = idxs[idxs.length - 1] - idxs[0];
        const isUnused = !usedPositions.has(idxs[0]);
        if (
            !best ||
            (isUnused && !best.isUnused) ||
            (isUnused === best.isUnused && span < best.span)
        ) {
            best = { idxs, span, isUnused };
        }
    }
    return best ? best.idxs : null;
}

// 文法チェッカーの各検出テキストから対応するトークンID配列を汎用的に抽出する
function resolveGrammarItemTokenIds(itemText, validTokens, normTokens, usedPositions) {
    if (!itemText || validTokens.length === 0) return [];
    const str = String(itemText);

    // 末尾の `: "..."` を最優先（先行詞や親動詞の引用符と区別）、無ければ先頭の `"..."` を対象とする
    let targetPhrase = "";
    const trailingQuoteMatch = str.match(/:\s*"([^"]+)"\s*$/);
    if (trailingQuoteMatch) {
        targetPhrase = trailingQuoteMatch[1];
    } else {
        const firstQuoteMatch = str.match(/"([^"]+)"/);
        if (firstQuoteMatch) {
            targetPhrase = firstQuoteMatch[1];
        }
    }

    if (!targetPhrase) {
        if (str.includes("There構文")) {
            return validTokens
                .filter((t) => t.dep === "expl" && String(t.lemma || t.text).toLowerCase() === "there")
                .map((t) => t.id);
        }
        if (str.includes("強調構文")) {
            return validTokens
                .filter((t) => String(t.svocm || "").includes("強調部分"))
                .map((t) => t.id);
        }
        return [];
    }

    const segments = targetPhrase
        .split(/\.{2,}|…/)
        .map(splitGrammarPhraseWords)
        .filter((seg) => seg.length > 0);
    if (segments.length === 0) return [];

    let matchedIdxs = null;

    if (segments.length === 1) {
        const words = segments[0];
        const contig = findContiguousMatches(words, normTokens, 0);
        if (contig.length > 0) {
            matchedIdxs = contig.find((idxs) => !usedPositions.has(idxs[0])) || contig[0];
        } else {
            matchedIdxs = findSubsequenceMatch(words, normTokens, 0, usedPositions);
        }
    } else {
        const firstCandidates = findContiguousMatches(segments[0], normTokens, 0);
        const orderedFirst = [
            ...firstCandidates.filter((idxs) => !usedPositions.has(idxs[0])),
            ...firstCandidates.filter((idxs) => usedPositions.has(idxs[0]))
        ];
        for (const firstIdxs of orderedFirst) {
            const combined = [...firstIdxs];
            let cursor = firstIdxs[firstIdxs.length - 1] + 1;
            let allFound = true;
            for (let s = 1; s < segments.length; s++) {
                const segMatches = findContiguousMatches(segments[s], normTokens, cursor);
                let picked = segMatches.length > 0 ? segMatches[0] : null;
                if (!picked) {
                    picked = findSubsequenceMatch(segments[s], normTokens, cursor, usedPositions);
                }
                if (!picked) {
                    allFound = false;
                    break;
                }
                combined.push(...picked);
                cursor = picked[picked.length - 1] + 1;
            }
            if (allFound) {
                matchedIdxs = combined;
                break;
            }
        }
    }

    if (!matchedIdxs || matchedIdxs.length === 0) return [];
    usedPositions.add(matchedIdxs[0]);
    const idSet = new Set(matchedIdxs.map((idx) => validTokens[idx].id));
    return Array.from(idSet).sort((a, b) => a - b);
}

// 文法網羅チェッカー（13項目）の描画
export function renderGrammarCheckTable(grammarBody, grammarCheckList, tokens = null) {
    if (!grammarBody) return;
    grammarBody.innerHTML = "";
    const checkList = Array.isArray(grammarCheckList) ? grammarCheckList : [];
    const validTokens = Array.isArray(tokens)
        ? tokens.filter((t) => t.pos !== "PUNCT")
        : [];
    const normTokens = validTokens.map((t) => normalizeMatchWord(t.text));

    checkList.forEach((row) => {
        const tr = document.createElement("tr");
        tr.className = row.detected ? "grammar-row-active" : "grammar-row-inactive";
        const usedPositions = new Set();
        const itemsHtml = (row.items || []).map((it) => {
            if (!row.detected) {
                return `<div class="grammar-none-item">${escapeHtml(it)}</div>`;
            }
            const hlIds = resolveGrammarItemTokenIds(it, validTokens, normTokens, usedPositions);
            if (hlIds.length > 0) {
                return `<div class="grammar-detected-item grammar-hl-item" data-hl-ids="${hlIds.join(",")}" data-hl-kind="grammar" role="button" tabindex="0">${escapeHtml(it)}</div>`;
            }
            return `<div class="grammar-detected-item">${escapeHtml(it)}</div>`;
        }).join("");
        tr.innerHTML = `
      <td><span class="grammar-cat-badge">${escapeHtml(row.category)}</span></td>
      <td class="grammar-target-desc">${escapeHtml(row.targets)}</td>
      <td><div class="grammar-detected-list">${itemsHtml}</div></td>
    `;
        grammarBody.appendChild(tr);
    });
}

// トークン一覧テーブルの描画
export function renderTokensTable(tbody, tokens) {
    if (!tbody) return;
    tbody.innerHTML = "";
    tokens.forEach((t) => {
        const tr = document.createElement("tr");
        if (t.pos !== "PUNCT") {
            tr.className = "token-hl-row";
            tr.dataset.hlIds = String(t.id);
            tr.dataset.tokenId = String(t.id);
            tr.dataset.hlKind = "token";
        }
        tr.innerHTML = `
      <td><strong>${escapeHtml(t.text)}</strong></td>
      <td>${escapeHtml(t.lemma)}</td>
      <td>${escapeHtml(t.pos)}</td>
      <td><strong>${escapeHtml(t.svocm)}</strong></td>
      <td>${escapeHtml(t.dep)}</td>
      <td>${escapeHtml(t.head_text)}</td>
    `;
        tbody.appendChild(tr);
    });
}