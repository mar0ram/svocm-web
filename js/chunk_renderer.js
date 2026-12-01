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

// 1つのインライン要素（先行詞や節内のチャンクチップ）を生成するヘルパー
function createInlineChunkChip(text, roleLabel, colorClass, coordGroup = null, apposGroup = null) {
    const chip = document.createElement("div");
    const borderCls = getChunkBorderClasses(coordGroup, apposGroup);
    chip.className = `inline-chunk-item ${colorClass}${borderCls ? " " + borderCls : ""}`;
    chip.innerHTML = `
    <span class="inline-chunk-text">${escapeHtml(text)}</span>
    <span class="chunk-role">${escapeHtml(roleLabel)}</span>
  `;
    return chip;
}

// 修飾節・従属節の内部要素を、同じ節内の要素および並列要素同士が同じグレー（外側が濃いグレー、内側が薄いグレー）になるよう展開するヘルパー
export function appendFlattenedModifierItems(container, subChunkList, forceGrayScale, currentGrayLevel = 0) {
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
                appendFlattenedModifierItems(groupWrap, item.sub_chunks, forceGrayScale, groupLv);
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
                    targetContainer.className = `coord-block-group ${forceGrayScale ? headShadeClass : `role-${safeRole}`}${itemBorderSuffix}`;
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
                        const antColor = forceGrayScale ? headShadeClass : `role-${safeRole}`;
                        const antLabel = isRelMod
                            ? `${item.role} (先行詞)`
                            : (sub.appos_link
                                ? getChunkDisplayRoleText(sub, true)
                                : (sub.displayRoleLabel || item.displayRoleLabel || sub.role));
                        if (Array.isArray(sub.sub_chunks) && sub.sub_chunks.length > 0) {
                            const subBorderCls = getChunkBorderClasses(sub.coord_group, sub.appos_group);
                            const antWrap = document.createElement("div");
                            antWrap.className = `mod-clause-group ${antColor}${subBorderCls ? " " + subBorderCls : ""}`;
                            appendFlattenedModifierItems(antWrap, sub.sub_chunks, forceGrayScale, headLv);
                            const antRoleBadge = document.createElement("span");
                            antRoleBadge.className = "chunk-role";
                            antRoleBadge.textContent = antLabel;
                            antWrap.appendChild(antRoleBadge);
                            targetContainer.appendChild(antWrap);
                        } else {
                            targetContainer.appendChild(
                                createInlineChunkChip(sub.text, antLabel, antColor, sub.coord_group, sub.appos_group)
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
                        if (hasAdnominalModifierSubChunk(sub)) {
                            appendFlattenedModifierItems(groupWrap, [sub], true, subLv);
                        } else {
                            appendFlattenedModifierItems(groupWrap, sub.sub_chunks, true, subLv);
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
                            createInlineChunkChip(sub.text, getChunkDisplayRoleText(sub, true), subColorClass, sub.coord_group, sub.appos_group)
                        );
                        hasAppendedSub = true;
                    }
                });
                if (wrapInCoordBox) {
                    container.appendChild(targetContainer);
                }
            } else {
                // 内側の入れ子節：主節骨格のSVOCブロックは外枠・バッジを骨格カラーにし、従属節内のS/O/C項ブロックや同格節・付加疑問節・挿入節等にも外枠ロールバッジを表示
                const subLv = clampGrayLevel(itemGrayLevel);
                const isApposGroup = isAppositiveChunk(item);
                const isMainSkeletonGroup =
                    !forceGrayScale &&
                    ["S", "V", "O", "C", "強調部分", "同格"].includes(safeRole);
                const isNestedArgGroup =
                    ["S", "O", "C", "強調部分", "同格"].includes(safeRole);
                const isNotableModClauseGroup = Boolean(
                    item.clause_type &&
                    /付加疑問|挿入|付帯状況|同格節|同格句|同格・敷衍|敷衍・独立節|文同格|関係詞節|接触節/.test(item.clause_type)
                );
                const allApposItems =
                    item.role === "同格" &&
                    item.sub_chunks.every((sc) => sc.role === "同格" || sc.role === "Conj");
                const groupWrap = document.createElement("div");
                if (isApposGroup) {
                    groupWrap.className = `mod-clause-group role-同格${itemBorderSuffix}`;
                } else if (isMainSkeletonGroup) {
                    groupWrap.className = `mod-clause-group role-${safeRole}${itemBorderSuffix}`;
                } else {
                    groupWrap.className = `mod-clause-group m-shade-${subLv}${itemBorderSuffix}`;
                }
                appendFlattenedModifierItems(groupWrap, item.sub_chunks, !allApposItems, subLv);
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
            const isModRole =
                safeRole === "M" ||
                safeRole === "関係詞" ||
                safeRole === "間接疑問" ||
                safeRole === "前置詞" ||
                safeRole === "to不定詞" ||
                safeRole === "動名詞" ||
                safeRole === "分詞";
            const colorClass = isAppositiveChunk(item)
                ? "role-同格"
                : (forceGrayScale || isModRole ? itemShadeClass : `role-${safeRole}`);
            container.appendChild(
                createInlineChunkChip(item.text, roleLabel, colorClass, item.coord_group, item.appos_group)
            );
        }
    });
}

// チャンク要素（展開ボタン付き・本文の核となるSVOC以外は階層ごとのグレー統一・並列要素同士は同色枠線）を生成する関数
export function createChunkElement(chunk, coordGrayMap = null) {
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

    if (hasSubs) {
        div.className = `chunk-box chunk-nested ${boxRoleClass}${shadeClass}${borderSuffix}`;
        if (chunk.start !== undefined) div.dataset.chunkStart = String(chunk.start);
        if (chunk.end !== undefined) div.dataset.chunkEnd = String(chunk.end);
        const isAdnominal = hasAdnominalModifierSubChunk(chunk);
        const headerRoleLabel = getChunkDisplayRoleText(
            chunk,
            !isAdnominal || isApposChunk || Boolean(chunk.appos_link) || Boolean(chunk.appos_target)
        );

        const headerDiv = document.createElement("div");
        headerDiv.className = "chunk-nested-header";
        headerDiv.innerHTML = `
      <span class="chunk-text">${escapeHtml(chunk.text)}</span>
      <div class="chunk-header-actions">
        <button type="button" class="chunk-toggle-btn" aria-expanded="false">表示 ▼</button>
        <span class="chunk-role">${escapeHtml(headerRoleLabel)}</span>
      </div>
    `;

        const subContainer = document.createElement("div");
        subContainer.className = "sub-chunks-container hidden";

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
                        appendFlattenedModifierItems(antWrap, sub.sub_chunks, isMod, chunkGrayLevel);
                        const antRoleBadge = document.createElement("span");
                        antRoleBadge.className = "chunk-role";
                        antRoleBadge.textContent = antLabel;
                        antWrap.appendChild(antRoleBadge);
                        subContainer.appendChild(antWrap);
                    } else {
                        subContainer.appendChild(
                            createInlineChunkChip(sub.text, antLabel, antColorClass, sub.coord_group, sub.appos_group)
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
                    if (hasAdnominalModifierSubChunk(sub)) {
                        appendFlattenedModifierItems(groupWrap, [sub], true, subLv);
                    } else {
                        appendFlattenedModifierItems(groupWrap, sub.sub_chunks, true, subLv);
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
                        createInlineChunkChip(sub.text, getChunkDisplayRoleText(sub, true), subColorClass, sub.coord_group, sub.appos_group)
                    );
                    hasAppendedAny = true;
                }
            });
        } else {
            // 名詞節・副詞節・分詞構文・付帯状況などの内部展開（主節直下の並列述部・並列節コンテナ内部は核となるSVOCカラーを維持）
            const useGrayForInner = !isCoordContainer && (isMod || Boolean(chunk.clause_type));
            appendFlattenedModifierItems(subContainer, chunk.sub_chunks, useGrayForInner, chunkGrayLevel);
        }

        const toggleBtn = headerDiv.querySelector(".chunk-toggle-btn");
        toggleBtn.addEventListener("click", () => {
            const isHidden = subContainer.classList.toggle("hidden");
            toggleBtn.textContent = isHidden ? "表示 ▼" : "閉じる ▲";
            toggleBtn.setAttribute("aria-expanded", String(!isHidden));
        });

        div.appendChild(headerDiv);
        div.appendChild(subContainer);
    } else {
        div.className = `chunk-box ${boxRoleClass}${shadeClass}${borderSuffix}`;
        const typeLabel = getChunkDisplayRoleText(chunk, true);
        div.innerHTML = `
      <span class="chunk-text">${escapeHtml(chunk.text)}</span>
      <span class="chunk-role">${escapeHtml(typeLabel)}</span>
    `;
    }
    return div;
}

// チャンク一覧の描画
export function renderChunks(chunksContainer, displayChunks) {
    if (!chunksContainer) return;
    const topCoordGrayMap = computeCoordGroupGrayMap(displayChunks, 2);
    chunksContainer.innerHTML = "";
    displayChunks.forEach((chunk, idx) => {
        if (idx > 0 && shouldUseEqualSep(displayChunks[idx - 1], chunk)) {
            const eqSep = document.createElement("span");
            eqSep.className = "chunk-equal-sep";
            eqSep.textContent = "＝";
            chunksContainer.appendChild(eqSep);
        }
        chunksContainer.appendChild(createChunkElement(chunk, topCoordGrayMap));
    });
}

// 文法網羅チェッカー（13項目）の描画
export function renderGrammarCheckTable(grammarBody, grammarCheckList) {
    if (!grammarBody) return;
    grammarBody.innerHTML = "";
    const checkList = Array.isArray(grammarCheckList) ? grammarCheckList : [];
    checkList.forEach((row) => {
        const tr = document.createElement("tr");
        tr.className = row.detected ? "grammar-row-active" : "grammar-row-inactive";
        const itemsHtml = (row.items || []).map((it) => {
            const cls = row.detected ? "grammar-detected-item" : "grammar-none-item";
            return `<div class="${cls}">${escapeHtml(it)}</div>`;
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