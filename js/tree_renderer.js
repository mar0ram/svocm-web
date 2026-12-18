import {
  CORRELATIVE_LEAD_REGEX,
  NOT_ONLY_LEAD_REGEX,
  clampGrayLevel,
  computeCoordGroupGrayMap,
  escapeHtml,
  formatRoleDisplayName,
  getApposGroupColorIndex,
  getChunkDisplayRoleText,
  getChunkGrayLevel,
  getCoordGroupColorIndex,
  getSpecialRoleKey,
  hasAdnominalModifierSubChunk,
  hasCoordGroup,
  hasRelativeModifierSubChunk,
  isAdnominalHeadSubChunk,
  isAppositiveChunk,
  isCoordContainerRole,
  isToInfinitiveRole
} from "./chunk_logic.js";

// 品詞の日本語表記マップ
const POS_JA_MAP = {
  NOUN: "名詞",
  PROPN: "固有名詞",
  PRON: "代名詞",
  VERB: "動詞",
  AUX: "助動詞",
  ADJ: "形容詞",
  ADV: "副詞",
  ADP: "前置詞",
  DET: "冠詞/限定詞",
  PART: "to/不変化詞",
  CCONJ: "接続詞",
  SCONJ: "接続詞",
  NUM: "数詞",
  INTJ: "間投詞"
};

function getPosLabel(token) {
  if (token.tag === "RP" || token.dep === "prt") return "副詞粒子(PRT)";
  if (token.tag === "TO") return "不定詞(to)";
  if (token.tag === "VBG" && !String(token.svocm).includes("V")) return "動名詞/分詞";
  const ja = POS_JA_MAP[token.pos] || token.pos;
  return `${ja}(${token.pos})`;
}

// SVG内のテキスト描画幅（半角・全角）を計算するヘルパー関数
function calcSvgTextWidth(text, fontSize = 11) {
  let width = 0;
  const str = String(text || "");
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) {
      width += fontSize * 0.62;
    } else {
      width += fontSize * 1.06;
    }
  }
  return Math.ceil(width);
}

// 1行配置・品詞・SVOCM囲み枠つきの逆V字統語ツリー（句構造ツリー）を生成する関数
export function buildHierarchicalTreeSvg(tokens, chunks) {
  const validTokens = tokens.filter((t) => t.pos !== "PUNCT");
  if (validTokens.length === 0) {
    return { svg: "", width: 520, height: 300 };
  }

  const roleStyle = {
    S: { fill: "#eff6ff", stroke: "#2563eb", badge: "#2563eb", text: "#1e40af" },
    V: { fill: "#fef2f2", stroke: "#dc2626", badge: "#dc2626", text: "#991b1b" },
    O: { fill: "#ecfdf5", stroke: "#059669", badge: "#059669", text: "#065f46" },
    C: { fill: "#fffbeb", stroke: "#d97706", badge: "#d97706", text: "#92400e" },
    "C / M": { fill: "#fffbeb", stroke: "#d97706", badge: "#d97706", text: "#92400e" },
    強調部分: { fill: "#faf5f0", stroke: "#8b5a2b", badge: "#784421", text: "#5c3317" },
    同格: { fill: "#faf5ff", stroke: "#c084fc", badge: "#a855f7", text: "#6b21a8" },
    M: { fill: "#e2e8f0", stroke: "#64748b", badge: "#475569", text: "#0f172a" },
    前置詞: { fill: "#f1f5f9", stroke: "#94a3b8", badge: "#64748b", text: "#1e293b" },
    動名詞: { fill: "#f1f5f9", stroke: "#94a3b8", badge: "#64748b", text: "#1e293b" },
    分詞: { fill: "#f1f5f9", stroke: "#94a3b8", badge: "#64748b", text: "#1e293b" },
    to不定詞: { fill: "#f1f5f9", stroke: "#94a3b8", badge: "#64748b", text: "#1e293b" },
    並列述部: { fill: "#e2e8f0", stroke: "#64748b", badge: "#475569", text: "#0f172a" },
    並列節: { fill: "#e2e8f0", stroke: "#64748b", badge: "#475569", text: "#0f172a" },
    関係詞: { fill: "#f8fafc", stroke: "#cbd5e1", badge: "#94a3b8", text: "#334155" },
    間接疑問: { fill: "#f8fafc", stroke: "#cbd5e1", badge: "#94a3b8", text: "#334155" },
    Conj: { fill: "#f8fafc", stroke: "#cbd5e1", badge: "#94a3b8", text: "#475569" },
    Other: { fill: "#f8fafc", stroke: "#cbd5e1", badge: "#64748b", text: "#334155" }
  };

  // ④ チャンク単位・入れ子構造の内(0:薄)から外(3:濃)に行くにつれて濃くなる4段階グレーパレット
  const mShadeStyles = [
    { fill: "#f8fafc", stroke: "#cbd5e1", badge: "#94a3b8", text: "#334155" }, // Level 0: 最内（最も薄い）
    { fill: "#f1f5f9", stroke: "#94a3b8", badge: "#64748b", text: "#1e293b" }, // Level 1: 内側中間
    { fill: "#e2e8f0", stroke: "#64748b", badge: "#475569", text: "#0f172a" }, // Level 2: 外側中間
    { fill: "#cbd5e1", stroke: "#475569", badge: "#334155", text: "#0f172a" }  // Level 3: 最外（最も濃い）
  ];

  // 等位接続グループ (coord_group) 用の明るめで見やすい枠線カラーパレット（背景色は変えず枠線のみ強調）
  const coordBorderStrokes = [
    "#0d9488", // Group 1: ティール（青緑）
    "#7e9614", // Group 2: ライムオリーブ
    "#0891b2", // Group 3: ターコイズシアン
    "#589618", // Group 4: フレッシュライム
    "#2d749c"  // Group 5: スティールシアン
  ];

  function getCoordBorderStroke(coordGroup) {
    const idx = getCoordGroupColorIndex(coordGroup);
    if (idx < 0) return null;
    return coordBorderStrokes[idx % coordBorderStrokes.length];
  }

  // 同格グループ (appos_group) 用の淡い紫系枠線カラーパレット
  const apposBorderStrokes = [
    "#c084fc", // Group 1: 淡いラベンダー紫
    "#e879f9", // Group 2: 淡いオーキッド紫
    "#b48ead", // Group 3: くすみモーブ紫
    "#9f7aea"  // Group 4: ソフトアメジスト紫
  ];

  function getApposBorderStroke(apposGroup) {
    const idx = getApposGroupColorIndex(apposGroup);
    if (idx < 0) return null;
    return apposBorderStrokes[idx % apposBorderStrokes.length];
  }

  function getGroupBorderStroke(coordGroup, apposGroup) {
    return getApposBorderStroke(apposGroup) || getCoordBorderStroke(coordGroup);
  }

  function getRoleVisualStyle(role, grayLevel = 0, inModClause = false, isAppos = false) {
    const clamped = clampGrayLevel(grayLevel);
    if (isAppos || role === "同格") {
      return roleStyle["同格"];
    }
    if (
      inModClause ||
      role === "M" ||
      role === "関係詞" ||
      role === "間接疑問" ||
      role === "前置詞" ||
      isCoordContainerRole(role)
    ) {
      if (role === "強調部分") {
        return roleStyle["強調部分"];
      }
      return mShadeStyles[clamped];
    }
    if (isToInfinitiveRole(role)) {
      return roleStyle["to不定詞"];
    }
    return roleStyle[role] || roleStyle.Other;
  }

  // 1. 入れ子チャンク(sub_chunks)を再帰的に展開して葉グループ(groups)と階層構造を構築
  // 同じ節および並列グループに属する要素はすべて同じグレーレベルで統一し、内側の入れ子節ほど薄く(0)、外側の節ほど濃く(+1)する
  const groups = [];
  const clauseBrackets = [];

  function isPlainSameRoleInnerHead(sub, parentCh, parentIsRelMod) {
    if (!sub || !parentCh || parentIsRelMod) return false;
    if (isCoordContainerRole(parentCh.role) || Boolean(parentCh.clause_type)) return false;
    if (!Array.isArray(sub.sub_chunks) || sub.sub_chunks.length === 0) return false;
    if (sub.role !== parentCh.role) return false;
    if (sub.clause_type || sub.displayRoleLabel || sub.appos_link || sub.appos_target) return false;
    if (hasCoordGroup(sub.coord_group)) return false;
    return parentCh.sub_chunks.length >= 2;
  }

  function registerChunkHierarchy(
    ch,
    inModClause = false,
    isAntecedent = false,
    currentGrayLevel = 0,
    isTopLevel = false,
    suppressPlainBracket = false
  ) {
    const isMod = ch.role === "M" || ch.role === "関係詞" || ch.role === "間接疑問";
    const isAppos = isAppositiveChunk(ch);
    const isCoordContainer = isCoordContainerRole(ch.role);
    const nextInMod = inModClause || isMod;

    if (Array.isArray(ch.sub_chunks) && ch.sub_chunks.length > 0) {
      const isAdnominal = hasAdnominalModifierSubChunk(ch);
      const isRelMod = hasRelativeModifierSubChunk(ch);
      const isPremodWrappedHeadContainer = ch.sub_chunks.some((sub) =>
        isPlainSameRoleInnerHead(sub, ch, isRelMod)
      );
      const myGrayLevel = currentGrayLevel;
      const innerForceGray = isCoordContainer ? inModClause : (nextInMod || Boolean(ch.clause_type));
      const childCoordGrayMap = computeCoordGroupGrayMap(ch.sub_chunks, myGrayLevel);

      const childItems = ch.sub_chunks.map((sub) => {
        const subIsMod = sub.role === "M" || sub.role === "関係詞" || sub.role === "間接疑問";
        const subIsHeadNominal = isAdnominal && isAdnominalHeadSubChunk(sub, ch);
        const subIsAnt = isRelMod && subIsHeadNominal;
        const subSuppressPlainBracket = isPlainSameRoleInnerHead(sub, ch, isRelMod);
        const hasGrandChildren = Array.isArray(sub.sub_chunks) && sub.sub_chunks.length > 0;
        const hasSubCoordLv =
          hasCoordGroup(sub.coord_group) &&
          childCoordGrayMap[sub.coord_group] !== undefined;
        const childGrayLevel = hasSubCoordLv
          ? childCoordGrayMap[sub.coord_group]
          : (hasGrandChildren
            ? (hasAdnominalModifierSubChunk(sub) ? myGrayLevel : getChunkGrayLevel(sub))
            : myGrayLevel);
        const childInMod = subIsHeadNominal ? nextInMod : (innerForceGray || subIsMod);
        return registerChunkHierarchy(
          sub,
          childInMod,
          subIsAnt,
          childGrayLevel,
          false,
          subSuppressPlainBracket
        );
      }).filter(Boolean);
      if (childItems.length === 0) return null;

      const allLeafIndices = [];
      let maxChildDepth = 0;
      childItems.forEach((ci) => {
        allLeafIndices.push(...ci.leafIndices);
        if (ci.bracketDepth > maxChildDepth) maxChildDepth = ci.bracketDepth;
      });

      const hasClauseOrVerbChild = ch.sub_chunks.some(
        (sub) =>
          ["V", "動名詞", "分詞", "並列述部", "並列節"].includes(sub.role) ||
          isToInfinitiveRole(sub.role) ||
          Boolean(sub.clause_type && /節|構文/.test(sub.clause_type))
      );
      const shouldDrawBracket =
        isCoordContainer ||
        Boolean(ch.clause_type) ||
        Boolean(ch.displayRoleLabel) ||
        Boolean(ch.appos_link) ||
        Boolean(ch.appos_target) ||
        isAntecedent ||
        (!suppressPlainBracket && (maxChildDepth === 0 || isPremodWrappedHeadContainer));
      let myDepth = maxChildDepth;
      if (shouldDrawBracket) {
        myDepth = maxChildDepth + 1;
        const bLabel =
          isAppos || ch.appos_target || ch.appos_link
            ? getChunkDisplayRoleText(ch, true)
            : (isAntecedent
              ? (isTopLevel ? "先行詞" : `${ch.role} (先行詞)`)
              : (ch.displayRoleLabel
                ? ch.displayRoleLabel
                : (isCoordContainer
                  ? (ch.clause_type || ch.role)
                  : (ch.clause_type
                    ? `${ch.role} (${ch.clause_type})`
                    : (hasClauseOrVerbChild ? `${ch.role} (節)` : ch.role)))));
        clauseBrackets.push({
          role: ch.role,
          isAppos,
          grayLevel: myGrayLevel,
          inModClause: nextInMod || isCoordContainer,
          coordGroup: ch.coord_group || null,
          apposGroup: ch.appos_group || null,
          label: bLabel,
          subGroupIndices: allLeafIndices,
          depth: myDepth
        });
      }

      return {
        isContainer: true,
        role: ch.role,
        isAppos,
        isAntecedent: Boolean(isAntecedent),
        isInnerHead: Boolean(suppressPlainBracket),
        displayRoleLabel: ch.displayRoleLabel || null,
        apposLink: ch.appos_link || null,
        apposTarget: ch.appos_target || null,
        grayLevel: myGrayLevel,
        inModClause: nextInMod || isCoordContainer,
        coordGroup: ch.coord_group || null,
        apposGroup: ch.appos_group || null,
        clauseType: ch.clause_type || null,
        children: childItems,
        leafIndices: allLeafIndices,
        bracketDepth: myDepth
      };
    } else {
      const matched = validTokens.filter((t) => t.id >= ch.start && t.id <= ch.end);
      if (matched.length === 0) return null;
      const gIdx = groups.length;
      const leafGrayLevel = currentGrayLevel;
      const dispRole = isAntecedent
        ? (isTopLevel ? "先行詞" : `${ch.role} (先行詞)`)
        : getChunkDisplayRoleText(ch, true);

      groups.push({
        role: ch.role,
        isAppos,
        displayRole: dispRole,
        clauseType: ch.clause_type || null,
        grayLevel: leafGrayLevel,
        inModClause: nextInMod,
        coordGroup: ch.coord_group || null,
        apposGroup: ch.appos_group || null,
        tokens: matched
      });
      return {
        isContainer: false,
        role: ch.role,
        isAppos,
        displayRoleLabel: dispRole,
        grayLevel: leafGrayLevel,
        inModClause: nextInMod,
        coordGroup: ch.coord_group || null,
        apposGroup: ch.appos_group || null,
        groupIdx: gIdx,
        leafIndices: [gIdx],
        bracketDepth: 0
      };
    }
  }

  let hierarchyRoots = [];
  if (Array.isArray(chunks) && chunks.length > 0) {
    const topTreeCoordGrayMap = computeCoordGroupGrayMap(chunks, 2);
    hierarchyRoots = chunks.map((ch) => {
      const hasSubs = Array.isArray(ch.sub_chunks) && ch.sub_chunks.length > 0;
      const topLv =
        hasCoordGroup(ch.coord_group) &&
        topTreeCoordGrayMap[ch.coord_group] !== undefined
          ? topTreeCoordGrayMap[ch.coord_group]
          : (hasSubs ? getChunkGrayLevel(ch) : 2);
      return registerChunkHierarchy(ch, ch.role === "M" || ch.role === "関係詞" || ch.role === "間接疑問", false, topLv, true);
    }).filter(Boolean);
  }
  if (groups.length === 0) {
    validTokens.forEach((t, idx) => {
      groups.push({
        role: t.svocm || "Other",
        displayRole: t.svocm || "Other",
        grayLevel: 0,
        inModClause: false,
        tokens: [t]
      });
      hierarchyRoots.push({
        isContainer: false,
        role: t.svocm || "Other",
        grayLevel: 0,
        inModClause: false,
        groupIdx: idx,
        leafIndices: [idx],
        bracketDepth: 0
      });
    });
  }

  // 2. 1行に並べる各単語の表示テキスト（句読点を含む）とX座標を計算
  function isTreeOpeningPunctToken(tok, quoteState) {
    const text = String(tok.text || "").trim();
    const tag = String(tok.tag || "");
    if (!text) return false;
    if (tag === "``" || text === "``") return true;
    if (tag === "''" || text === "''") return false;
    if (/^[(\[{“‘「『（《〈«¡¿]+$/.test(text)) return true;
    if (/^[)\]}”’」』）》〉»]+$/.test(text)) return false;
    if (text === '"' || text === "'") {
      const isOpen = !quoteState[text];
      quoteState[text] = isOpen;
      return isOpen;
    }
    return false;
  }

  const tokenPunctMap = new Map();
  const sortedAllTokens = tokens
    .filter((t) => t && Number.isInteger(t.id))
    .slice()
    .sort((a, b) => a.id - b.id);
  const sortedValidIds = sortedAllTokens
    .filter((t) => t.pos !== "PUNCT")
    .map((t) => t.id);

  if (sortedValidIds.length > 0) {
    const getPunctEntry = (id) => {
      let entry = tokenPunctMap.get(id);
      if (!entry) {
        entry = { before: [], after: [] };
        tokenPunctMap.set(id, entry);
      }
      return entry;
    };
    const quoteState = {};
    let prevValidId = null;
    let nextValidPtr = 0;

    sortedAllTokens.forEach((tok) => {
      if (tok.pos !== "PUNCT") {
        prevValidId = tok.id;
        while (nextValidPtr < sortedValidIds.length && sortedValidIds[nextValidPtr] <= tok.id) {
          nextValidPtr += 1;
        }
        return;
      }
      const text = String(tok.text || "").trim();
      if (!text) return;

      const nextValidId = nextValidPtr < sortedValidIds.length ? sortedValidIds[nextValidPtr] : null;
      const isOpen = isTreeOpeningPunctToken(tok, quoteState);

      if (isOpen) {
        if (nextValidId !== null) {
          getPunctEntry(nextValidId).before.push(text);
        } else if (prevValidId !== null) {
          getPunctEntry(prevValidId).after.push(text);
        }
      } else {
        if (prevValidId !== null) {
          getPunctEntry(prevValidId).after.push(text);
        } else if (nextValidId !== null) {
          getPunctEntry(nextValidId).before.push(text);
        }
      }
    });
  }

  function buildTokenDisplayText(token) {
    const base = String(token.text || "");
    const entry = tokenPunctMap.get(token.id);
    if (!entry) return base;

    let prefix = "";
    entry.before.forEach((p) => {
      prefix += /^[—–―]|^--$/.test(p) ? `${p} ` : p;
    });

    let suffix = "";
    entry.after.forEach((p) => {
      suffix += /^[—–―]|^--$/.test(p) ? ` ${p}` : p;
    });

    return `${prefix}${base}${suffix}`;
  }

  const padX = 48;
  const wordGap = 16;
  const groupGap = 26;
  const tokenCenterX = {};
  const tokenBoxWidth = {};
  const tokenDisplayText = {};

  let currentX = padX;
  groups.forEach((grp, gIdx) => {
    if (gIdx > 0) currentX += groupGap;
    grp.leftX = currentX;

    grp.tokens.forEach((t, tIdx) => {
      if (tIdx > 0) currentX += wordGap;
      const displayText = buildTokenDisplayText(t);
      tokenDisplayText[t.id] = displayText;
      const posLabel = getPosLabel(t);
      const wordW = calcSvgTextWidth(displayText, 15) + 24;
      const posW = calcSvgTextWidth(posLabel, 10.5) + 20;
      const w = Math.max(wordW, posW, 72);
      tokenBoxWidth[t.id] = w;
      tokenCenterX[t.id] = currentX + w / 2;
      currentX += w;
    });

    grp.rightX = currentX;
  });

  // 3. 逆V字の連結ツリー構造（単語同士の結合 -> 句同士の結合 -> 文）を構築
  const mergeEdges = [];
  const mergeNodes = [];

  function createLeafNode(token, inModClause = false, grayLevel = 0) {
    return {
      x: tokenCenterX[token.id],
      level: 0,
      label: token.text,
      role: token.svocm,
      inModClause,
      grayLevel,
      tokenIds: [token.id]
    };
  }

  function mergeMultipleNodes(nodes, label, role, inModClause = false, grayLevel = 0) {
    const level = Math.max(...nodes.map((n) => n.level)) + 1;
    const x = (nodes[0].x + nodes[nodes.length - 1].x) / 2;
    const isModNode = inModClause || nodes.every((n) => n.inModClause);
    const gLevel = Math.max(grayLevel || 0, ...nodes.map((n) => n.grayLevel || 0));
    const mergedIdSet = new Set();
    nodes.forEach((n) => {
      if (Array.isArray(n.tokenIds)) {
        n.tokenIds.forEach((id) => mergedIdSet.add(id));
      } else if (Array.isArray(n.tokens)) {
        n.tokens.forEach((t) => mergedIdSet.add(t.id));
      }
    });
    const parent = {
      x,
      level,
      label: formatRoleDisplayName(label),
      role: role || "Phrase",
      inModClause: isModNode,
      grayLevel: gLevel,
      tokenIds: Array.from(mergedIdSet).sort((a, b) => a - b)
    };
    mergeEdges.push({ parent, children: nodes });
    mergeNodes.push(parent);
    return parent;
  }

  function mergeTwoNodes(leftNode, rightNode, label, role, inModClause = false, grayLevel = 0) {
    return mergeMultipleNodes([leftNode, rightNode], label, role, inModClause, grayLevel);
  }

  // トークン列内の親子関係マップとルート一覧を構築するヘルパー
  function buildLocalDepGraph(tokSlice) {
    const idSet = new Set(tokSlice.map((t) => t.id));
    const localChildren = {};
    tokSlice.forEach((t) => {
      localChildren[t.id] = [];
    });

    const localRoots = [];
    tokSlice.forEach((t) => {
      if (idSet.has(t.head_id) && t.head_id !== t.id) {
        localChildren[t.head_id].push(t);
      } else {
        localRoots.push(t);
      }
    });
    return { localChildren, localRoots };
  }

  // ローカル依存グラフから単一ヘッドの部分木ノードを組み立てるヘルパー
  function buildLocalDepSubtree(
    headTok,
    localChildren,
    isTopLevel,
    isSingleRoot,
    displayRole,
    role,
    inModClause = false,
    grayLevel = 0
  ) {
    const ch = localChildren[headTok.id] || [];
    const lefts = ch.filter((c) => c.id < headTok.id).sort((a, b) => a.id - b.id);
    const rights = ch.filter((c) => c.id > headTok.id).sort((a, b) => a.id - b.id);

    let cur = createLeafNode(headTok, inModClause, grayLevel);

    const hasRightCoord =
      rights.some((r) => r.dep === "cc") &&
      rights.some((r) => r.dep === "conj");
    let preconjCount = 0;
    if (hasRightCoord) {
      while (preconjCount < lefts.length && lefts[preconjCount].dep === "preconj") {
        preconjCount++;
      }
    }
    const preconjNodes = [];
    for (let p = 0; p < preconjCount; p++) {
      preconjNodes.push(
        buildLocalDepSubtree(lefts[p], localChildren, false, isSingleRoot, displayRole, role, inModClause, grayLevel)
      );
    }

    const leftNodes = [];
    let li = preconjCount;
    while (li < lefts.length) {
      if (
        lefts[li].dep === "mark" &&
        lefts[li].tag !== "TO" &&
        String(lefts[li].lemma || "").toLowerCase() !== "to"
      ) {
        let lj = li + 1;
        while (
          lj < lefts.length &&
          lefts[lj].dep === "mark" &&
          lefts[lj].tag !== "TO" &&
          String(lefts[lj].lemma || "").toLowerCase() !== "to"
        ) {
          lj++;
        }
        if (lj - li >= 2) {
          let markNode = buildLocalDepSubtree(
            lefts[li],
            localChildren,
            false,
            isSingleRoot,
            displayRole,
            role,
            inModClause,
            grayLevel
          );
          for (let mk = li + 1; mk < lj; mk++) {
            const nextMark = buildLocalDepSubtree(
              lefts[mk],
              localChildren,
              false,
              isSingleRoot,
              displayRole,
              role,
              inModClause,
              grayLevel
            );
            markNode = mergeTwoNodes(markNode, nextMark, "句", "Phrase", inModClause, grayLevel);
          }
          leftNodes.push(markNode);
          li = lj;
          continue;
        }
      }

      const isAuxTok =
        (lefts[li].dep === "aux" || lefts[li].dep === "auxpass") &&
        lefts[li].tag !== "TO" &&
        String(lefts[li].lemma || "").toLowerCase() !== "to";
      const nextIsNegTok =
        li + 1 < lefts.length &&
        (lefts[li + 1].dep === "neg" ||
          /^(not|n['’]t)$/i.test(String(lefts[li + 1].text || "")));
      if (isAuxTok && nextIsNegTok) {
        const auxSub = buildLocalDepSubtree(
          lefts[li],
          localChildren,
          false,
          isSingleRoot,
          displayRole,
          role,
          inModClause,
          grayLevel
        );
        const negSub = buildLocalDepSubtree(
          lefts[li + 1],
          localChildren,
          false,
          isSingleRoot,
          displayRole,
          role,
          inModClause,
          grayLevel
        );
        leftNodes.push(mergeTwoNodes(auxSub, negSub, "句", "Phrase", inModClause, grayLevel));
        li += 2;
        continue;
      }

      leftNodes.push(
        buildLocalDepSubtree(lefts[li], localChildren, false, isSingleRoot, displayRole, role, inModClause, grayLevel)
      );
      li++;
    }

    for (let i = leftNodes.length - 1; i >= 0; i--) {
      const isFinalMerge =
        isTopLevel &&
        i === 0 &&
        preconjNodes.length === 0 &&
        rights.length === 0 &&
        isSingleRoot;
      cur = mergeTwoNodes(
        leftNodes[i],
        cur,
        isFinalMerge ? displayRole : "句",
        isFinalMerge ? role : "Phrase",
        inModClause,
        grayLevel
      );
    }

    if (hasRightCoord) {
      const firstCoordIdx = rights.findIndex((r) => r.dep === "cc" || r.dep === "conj");
      for (let i = 0; i < firstCoordIdx; i++) {
        const rightSub = buildLocalDepSubtree(
          rights[i],
          localChildren,
          false,
          isSingleRoot,
          displayRole,
          role,
          inModClause,
          grayLevel
        );
        cur = mergeTwoNodes(cur, rightSub, "句", "Phrase", inModClause, grayLevel);
      }

      let coordEndIdx = firstCoordIdx;
      while (
        coordEndIdx < rights.length &&
        (rights[coordEndIdx].dep === "cc" || rights[coordEndIdx].dep === "conj")
      ) {
        coordEndIdx++;
      }

      const coordParts = [...preconjNodes, cur];
      for (let i = firstCoordIdx; i < coordEndIdx; i++) {
        coordParts.push(
          buildLocalDepSubtree(
            rights[i],
            localChildren,
            false,
            isSingleRoot,
            displayRole,
            role,
            inModClause,
            grayLevel
          )
        );
      }
      const isFinalCoordMerge =
        isTopLevel && coordEndIdx === rights.length && isSingleRoot;
      cur = mergeMultipleNodes(
        coordParts,
        isFinalCoordMerge ? displayRole : "句",
        isFinalCoordMerge ? role : "Phrase",
        inModClause,
        grayLevel
      );

      for (let i = coordEndIdx; i < rights.length; i++) {
        const rightSub = buildLocalDepSubtree(
          rights[i],
          localChildren,
          false,
          isSingleRoot,
          displayRole,
          role,
          inModClause,
          grayLevel
        );
        const isFinalMerge = isTopLevel && i === rights.length - 1 && isSingleRoot;
        cur = mergeTwoNodes(
          cur,
          rightSub,
          isFinalMerge ? displayRole : "句",
          isFinalMerge ? role : "Phrase",
          inModClause,
          grayLevel
        );
      }
    } else {
      for (let i = 0; i < rights.length; i++) {
        const rightSub = buildLocalDepSubtree(
          rights[i],
          localChildren,
          false,
          isSingleRoot,
          displayRole,
          role,
          inModClause,
          grayLevel
        );
        const isFinalMerge = isTopLevel && i === rights.length - 1 && isSingleRoot;
        cur = mergeTwoNodes(
          cur,
          rightSub,
          isFinalMerge ? displayRole : "句",
          isFinalMerge ? role : "Phrase",
          inModClause,
          grayLevel
        );
      }
    }

    return cur;
  }

  // spaCyの親子関係(head_id)を直接たどってチャンク内部の逆V字結合を組み立てる
  function buildIntraGroupTree(tokSlice, displayRole, role, inModClause = false, grayLevel = 0) {
    if (tokSlice.length === 1) {
      return createLeafNode(tokSlice[0], inModClause, grayLevel);
    }

    const { localChildren, localRoots } = buildLocalDepGraph(tokSlice);
    const isSingleRoot = localRoots.length === 1;
    const rootNodes = localRoots.map((r) =>
      buildLocalDepSubtree(r, localChildren, true, isSingleRoot, displayRole, role, inModClause, grayLevel)
    );
    let combined = rootNodes[0];
    for (let i = 1; i < rootNodes.length; i++) {
      const isFinal = (i === rootNodes.length - 1);
      combined = mergeTwoNodes(
        combined,
        rootNodes[i],
        isFinal ? displayRole : "句",
        isFinal ? role : "Phrase",
        inModClause,
        grayLevel
      );
    }
    combined.label = formatRoleDisplayName(displayRole);
    combined.role = role;
    combined.inModClause = inModClause;
    combined.grayLevel = grayLevel;
    return combined;
  }

  // 各葉チャンクの頂点ノードを遅延生成・キャッシュするヘルパー
  const leafChunkNodeCache = new Map();
  function getLeafChunkNode(gIdx) {
    if (leafChunkNodeCache.has(gIdx)) {
      return leafChunkNodeCache.get(gIdx);
    }
    const grp = groups[gIdx];
    const node = buildIntraGroupTree(
      grp.tokens,
      grp.displayRole || grp.role,
      grp.role,
      grp.inModClause,
      grp.grayLevel
    );
    node.role = grp.role;
    node.chunkRole = grp.role;
    node.clauseType = grp.clauseType || null;
    node.displayRoleLabel = grp.displayRole || grp.role;
    node.tokens = grp.tokens;
    node.inModClause = grp.inModClause;
    node.grayLevel = grp.grayLevel;
    node.coordGroup = grp.coordGroup || null;
    node.apposGroup = grp.apposGroup || null;
    node.isAppos = Boolean(grp.isAppos);
    leafChunkNodeCache.set(gIdx, node);
    return node;
  }

  // 2つのツリーノード間にカンマ・セミコロンが存在するか判定するヘルパー
  function hasCommaBetweenTreeNodes(prevNode, nextNode) {
    if (!prevNode || !nextNode) return true;
    const prevToks = prevNode.tokens;
    const nextToks = nextNode.tokens;
    if (!Array.isArray(prevToks) || !Array.isArray(nextToks) || prevToks.length === 0 || nextToks.length === 0) {
      return true;
    }
    const prevEndId = prevToks[prevToks.length - 1].id;
    const nextStartId = nextToks[0].id;
    return tokens.some((t) => t.id > prevEndId && t.id < nextStartId && /^[,;]$/.test(t.text));
  }

  // 同じ役割の並列チャンク列（A, B, and C や both A and B：S/O/C/M/強調部分/並列述部/並列節の並列）を先に1つの並列ノードへ束ねるヘルパー
  function collapseCoordinatedArgRuns(nodesList, inModClause = false, grayLevel = 0) {
    const coordTargetRoles = ["S", "O", "C", "C / M", "M", "強調部分", "同格", "並列述部", "並列節"];
    const result = [];
    let i = 0;
    while (i < nodesList.length) {
      let hasLeadPreconj = false;
      let firstRoleIdx = i;
      const leadText = nodesList[i].tokens
        ? nodesList[i].tokens.map((t) => t.text).join(" ")
        : (nodesList[i].label || "");

      const isNotContrastLead =
        nodesList[i].chunkRole === "M" &&
        !NOT_ONLY_LEAD_REGEX.test(String(leadText).trim()) &&
        Array.isArray(nodesList[i].tokens) &&
        nodesList[i].tokens.length > 0 &&
        /^not$/i.test(String(nodesList[i].tokens[0].text || "").trim()) &&
        nodesList[i].tokens
          .slice(1)
          .every((t) => t.pos === "ADV" || t.dep === "advmod");

      if (
        (
          (nodesList[i].chunkRole === "Conj" && CORRELATIVE_LEAD_REGEX.test(String(leadText).trim())) ||
          (nodesList[i].chunkRole === "M" && NOT_ONLY_LEAD_REGEX.test(String(leadText).trim())) ||
          isNotContrastLead
        ) &&
        i + 1 < nodesList.length &&
        coordTargetRoles.includes(nodesList[i + 1].chunkRole)
      ) {
        hasLeadPreconj = true;
        firstRoleIdx = i + 1;
      }

      const role = nodesList[firstRoleIdx].chunkRole;
      if (coordTargetRoles.includes(role)) {
        const baseKey = getSpecialRoleKey(nodesList[firstRoleIdx]);
        const firstCoordGroup = nodesList[firstRoleIdx].coordGroup;
        const isCoordPeer = (candNode) => {
          if (!candNode) return false;
          const aHasG = hasCoordGroup(firstCoordGroup);
          const bHasG = hasCoordGroup(candNode.coordGroup);
          if (aHasG && bHasG) {
            return firstCoordGroup === candNode.coordGroup;
          }
          if (aHasG !== bHasG) {
            return false;
          }
          return candNode.chunkRole === role && getSpecialRoleKey(candNode) === baseKey;
        };

        let j = firstRoleIdx + 1;
        let hasConj = false;
        while (j < nodesList.length) {
          if (
            nodesList[j].chunkRole === "Conj" &&
            j + 1 < nodesList.length &&
            isCoordPeer(nodesList[j + 1])
          ) {
            hasConj = true;
            j += 2;
          } else if (
            !hasConj &&
            isCoordPeer(nodesList[j]) &&
            hasCommaBetweenTreeNodes(nodesList[j - 1], nodesList[j])
          ) {
            // カンマ区切りの A, B, and C のうち、後ろに Conj + 同ロール が続く場合のみ同一並列グループに含める
            let k = j + 1;
            let conjAhead = false;
            while (k < nodesList.length) {
              if (
                nodesList[k].chunkRole === "Conj" &&
                k + 1 < nodesList.length &&
                isCoordPeer(nodesList[k + 1])
              ) {
                conjAhead = true;
                break;
              } else if (
                isCoordPeer(nodesList[k]) &&
                hasCommaBetweenTreeNodes(nodesList[k - 1], nodesList[k])
              ) {
                k++;
              } else {
                break;
              }
            }
            if (conjAhead) {
              j++;
            } else {
              break;
            }
          } else {
            break;
          }
        }

        const hasContrastConjInSeq =
          !isNotContrastLead ||
          nodesList.slice(firstRoleIdx, j).some((n) => {
            if (n.chunkRole !== "Conj") return false;
            const cTxt = n.tokens
              ? n.tokens.map((t) => t.text).join(" ").trim()
              : String(n.label || "").trim();
            return /^(?:but(?:\s+(?:also|rather|instead))?|rather\s+than)$/i.test(cTxt);
          });

        const startSliceIdx = hasLeadPreconj ? i : firstRoleIdx;
        if (hasConj && j - firstRoleIdx >= 3 && hasContrastConjInSeq) {
          const seq = nodesList.slice(startSliceIdx, j);
          const allCombinedTokens = [];
          seq.forEach((n) => {
            if (Array.isArray(n.tokens)) allCombinedTokens.push(...n.tokens);
          });
          const leadNode = hasLeadPreconj ? nodesList[i] : null;
          const roleNodes = seq.filter((n) => n.chunkRole !== "Conj" && n !== leadNode);
          const allAreClauses =
            roleNodes.length > 0 &&
            roleNodes.every(
              (n) =>
                Boolean(n.isClauseContainer) &&
                (!n.clauseType || /節|構文/.test(n.clauseType))
            );
          const isCoordVp = role === "並列述部";
          const isCoordClause = role === "並列節";
          const mergedRoleKey = isCoordVp || isCoordClause ? "VP" : role;
          const finalCoordLabel = isCoordVp
            ? "VP (並列述部)"
            : (isCoordClause
              ? "並列節"
              : (allAreClauses ? `${role} (並列節)` : `${role} (並列句)`));

          const coordNode = mergeMultipleNodes(
            seq,
            finalCoordLabel,
            mergedRoleKey,
            inModClause,
            grayLevel
          );
          coordNode.chunkRole = isCoordVp ? "V" : role;
          coordNode.displayRoleLabel = isCoordVp || isCoordClause
            ? finalCoordLabel
            : (nodesList[firstRoleIdx].displayRoleLabel || finalCoordLabel);
          coordNode.tokens = allCombinedTokens;
          coordNode.isClauseContainer = allAreClauses || isCoordClause;
          result.push(coordNode);
          i = j;
          continue;
        }
      }
      result.push(nodesList[i]);
      i++;
    }
    return result;
  }

  // 節内部（または主節）のチャンクノード列を結合して1つの節/文ノードにするヘルパー
  function buildClauseTreeFromNodes(rawNodesSlice, isTopSentence, inModClause = false, grayLevel = 0) {
    let nodesSlice = collapseCoordinatedArgRuns(rawNodesSlice, inModClause, grayLevel);
    if (nodesSlice.length === 1) {
      if (isTopSentence && nodesSlice[0].chunkRole === "並列節") {
        nodesSlice[0].label = "文 (重文)";
        nodesSlice[0].role = "Sentence";
      }
      return nodesSlice[0];
    }

    if (
      (nodesSlice[0].chunkRole === "Conj" ||
        nodesSlice[0].chunkRole === "関係詞" ||
        nodesSlice[0].chunkRole === "間接疑問") &&
      nodesSlice.length > 1
    ) {
      const leadText = nodesSlice[0].tokens
        ? nodesSlice[0].tokens.map((t) => t.text).join(" ")
        : (nodesSlice[0].label || "");
      const isCorrelativeForVerb =
        nodesSlice[0].chunkRole === "Conj" &&
        CORRELATIVE_LEAD_REGEX.test(String(leadText).trim()) &&
        (nodesSlice[1].chunkRole === "V" || isToInfinitiveRole(nodesSlice[1].chunkRole));

      if (!isCorrelativeForVerb) {
        const restTree = buildClauseTreeFromNodes(nodesSlice.slice(1), false, inModClause, grayLevel);
        const leadLabel =
          nodesSlice[0].chunkRole === "間接疑問"
            ? "間接疑問 + 節"
            : (nodesSlice[0].chunkRole === "関係詞" ? "関係詞 + 節" : "Conj + 節");
        const topLbl = isTopSentence ? "文 (Sentence)" : leadLabel;
        return mergeTwoNodes(nodesSlice[0], restTree, topLbl, isTopSentence ? "Sentence" : "VP", inModClause, grayLevel);
      }
    }

    // 1. 重文（S1 V1 ..., S2 V2 ..., and S3 V3 ...）および並列動詞句の分割点となるVインデックスを収集
    //    （助動詞＋副詞＋本動詞、句動詞粒子、および部分倒置 Aux + S + V の分割Vは除外）
    let vIndicesAll = [];
    nodesSlice.forEach((n, idx) => {
      if (n.chunkRole !== "V" && !isToInfinitiveRole(n.chunkRole)) return;
      if (vIndicesAll.length === 0) {
        vIndicesAll.push(idx);
        return;
      }
      const prevV = vIndicesAll[vIndicesAll.length - 1];
      const betweenSlice = nodesSlice.slice(prevV + 1, idx);
      const hasSubjBetween = betweenSlice.some(
        (ch) => ch.chunkRole === "S" && ch.displayRoleLabel !== "S (真主語)"
      );
      let localClauseStart = 0;
      for (let k = prevV - 1; k >= 0; k--) {
        if (
          nodesSlice[k].chunkRole === "V" ||
          isToInfinitiveRole(nodesSlice[k].chunkRole) ||
          nodesSlice[k].chunkRole === "Conj"
        ) {
          localClauseStart = k + 1;
          break;
        }
        const prevToks = nodesSlice[k].tokens;
        const nextToks = nodesSlice[k + 1].tokens;
        if (
          Array.isArray(prevToks) &&
          prevToks.length > 0 &&
          Array.isArray(nextToks) &&
          nextToks.length > 0 &&
          tokens.some(
            (t) =>
              t.id > prevToks[prevToks.length - 1].id &&
              t.id < nextToks[0].id &&
              /^[.!?;:]$/.test(t.text)
          )
        ) {
          localClauseStart = k + 1;
          break;
        }
      }
      const hasSubjBeforePrevV = nodesSlice.slice(localClauseStart, prevV).some(
        (ch) => ch.chunkRole === "S" && ch.displayRoleLabel !== "S (真主語)"
      );
      const hasConjBetween = betweenSlice.some((ch) => ch.chunkRole === "Conj");
      const hasCommaBetween = hasCommaBetweenTreeNodes(nodesSlice[prevV], n);
      const isAuxSubjVerbInversion =
        hasSubjBetween && !hasSubjBeforePrevV && !hasConjBetween && !hasCommaBetween;
      if (!isAuxSubjVerbInversion && (hasSubjBetween || hasConjBetween || hasCommaBetween)) {
        vIndicesAll.push(idx);
      }
    });

    if (vIndicesAll.length >= 2) {
      const clauseStarts = [0];
      for (let vi = 1; vi < vIndicesAll.length; vi++) {
        const prevV = vIndicesAll[vi - 1];
        const currV = vIndicesAll[vi];
        const sIdxBetween = nodesSlice
          .slice(prevV + 1, currV)
          .findIndex(
            (n) =>
              n.chunkRole === "S" &&
              n.displayRoleLabel !== "S (真主語)"
          );
        if (sIdxBetween !== -1) {
          let splitPos = prevV + 1 + sIdxBetween;
          let scanBack = splitPos - 1;
          while (scanBack > prevV && nodesSlice[scanBack].chunkRole === "M") {
            scanBack -= 1;
          }
          if (scanBack > prevV && nodesSlice[scanBack].chunkRole === "Conj") {
            splitPos = scanBack;
          } else if (splitPos > 0 && nodesSlice[splitPos - 1].chunkRole === "Conj") {
            splitPos -= 1;
          }
          clauseStarts.push(splitPos);
        }
      }

      if (clauseStarts.length >= 2) {
        const clauseTreeUnits = [];
        for (let ci = 0; ci < clauseStarts.length; ci++) {
          const st = clauseStarts[ci];
          const ed = ci + 1 < clauseStarts.length ? clauseStarts[ci + 1] : nodesSlice.length;
          const seg = nodesSlice.slice(st, ed);
          if (seg[0].chunkRole === "Conj" && seg.length > 1) {
            clauseTreeUnits.push(seg[0]);
            clauseTreeUnits.push(buildClauseTreeFromNodes(seg.slice(1), false, inModClause, grayLevel));
          } else {
            clauseTreeUnits.push(buildClauseTreeFromNodes(seg, false, inModClause, grayLevel));
          }
        }
        return mergeMultipleNodes(
          clauseTreeUnits,
          isTopSentence ? "文 (重文)" : "並列節",
          isTopSentence ? "Sentence" : "VP",
          inModClause,
          grayLevel
        );
      }

      const firstVIdx = vIndicesAll[0];
      const secondVIdx = vIndicesAll[1];
      const lastVIdx = vIndicesAll[vIndicesAll.length - 1];
      const hasSubjBetweenFirstTwoV = nodesSlice
        .slice(firstVIdx + 1, secondVIdx)
        .some((n) => n.chunkRole === "S" && n.displayRoleLabel !== "S (真主語)");
      const isPhrasalVerbSplit =
        vIndicesAll.length === 2 &&
        !nodesSlice.some((n) => n.chunkRole === "Conj") &&
        nodesSlice[secondVIdx].tokens &&
        nodesSlice[secondVIdx].tokens.every((t) => t.tag === "RP" || t.dep === "prt");

      // 2-A. 動詞単体の並列＋共通の目的語/補語（例: He [bought, cooked, and ate] the fish. / carefully designed and thoroughly tested a new algorithm）
      //      先に動詞同士を1つの「V (並列動詞)」ノードに結合し、続けて後続の共通目的語・補語と結合させる
      const isSimpleAdvModNode = (n) => {
        if (!n || n.chunkRole !== "M" || n.isClauseContainer || n.clauseType) {
          return false;
        }
        if (!Array.isArray(n.tokens) || n.tokens.length === 0) {
          return false;
        }
        const txt = n.tokens.map((t) => t.text).join(" ").trim();
        if (NOT_ONLY_LEAD_REGEX.test(txt)) {
          return false;
        }
        return n.tokens.every(
          (t) =>
            t.pos === "ADV" ||
            t.pos === "PART" ||
            t.dep === "advmod" ||
            t.dep === "neg"
        );
      };

      const hasConjBetweenVerbs = nodesSlice
        .slice(firstVIdx + 1, lastVIdx)
        .some((n) => n.chunkRole === "Conj");
      const betweenVerbSlice = nodesSlice.slice(firstVIdx, lastVIdx + 1);
      const onlyVerbsAndConjBetween = betweenVerbSlice.every(
        (n) =>
          n.chunkRole === "V" ||
          isToInfinitiveRole(n.chunkRole) ||
          n.chunkRole === "Conj"
      );
      const onlyVerbsConjAndAdvBetween =
        !onlyVerbsAndConjBetween &&
        betweenVerbSlice.every(
          (n) =>
            n.chunkRole === "V" ||
            isToInfinitiveRole(n.chunkRole) ||
            n.chunkRole === "Conj" ||
            isSimpleAdvModNode(n)
        );
      const firstVTokenIds = new Set(
        (nodesSlice[firstVIdx].tokens || []).map((t) => t.id)
      );
      const hasSharedHeadArgAfterLastV =
        firstVTokenIds.size > 0 &&
        nodesSlice
          .slice(lastVIdx + 1)
          .some(
            (n) =>
              (n.chunkRole === "O" || n.chunkRole === "C" || n.chunkRole === "C / M") &&
              Array.isArray(n.tokens) &&
              n.tokens.some((t) => firstVTokenIds.has(t.head_id))
          );
      const hasSharedArgsAfterLastV = nodesSlice
        .slice(lastVIdx + 1)
        .some((n) => n.chunkRole === "O" || n.chunkRole === "C" || n.chunkRole === "M");

      if (
        !hasSubjBetweenFirstTwoV &&
        !isPhrasalVerbSplit &&
        hasConjBetweenVerbs &&
        (
          (onlyVerbsAndConjBetween && hasSharedArgsAfterLastV) ||
          (onlyVerbsConjAndAdvBetween && hasSharedHeadArgAfterLastV)
        )
      ) {
        let vSpanStart = firstVIdx;
        while (
          onlyVerbsConjAndAdvBetween &&
          vSpanStart > 0 &&
          isSimpleAdvModNode(nodesSlice[vSpanStart - 1]) &&
          nodesSlice[vSpanStart - 1].tokens.some((t) => firstVTokenIds.has(t.head_id))
        ) {
          vSpanStart -= 1;
        }
        if (vSpanStart > 0 && nodesSlice[vSpanStart - 1].chunkRole === "Conj") {
          const prevTxt = nodesSlice[vSpanStart - 1].tokens
            ? nodesSlice[vSpanStart - 1].tokens.map((t) => t.text).join(" ")
            : "";
          if (CORRELATIVE_LEAD_REGEX.test(String(prevTxt).trim())) {
            vSpanStart -= 1;
          }
        }
        const vSeq = nodesSlice.slice(vSpanStart, lastVIdx + 1);
        const vWithAdvSeq = [];
        let vi = 0;
        while (vi < vSeq.length) {
          if (isSimpleAdvModNode(vSeq[vi])) {
            let vj = vi + 1;
            while (vj < vSeq.length && isSimpleAdvModNode(vSeq[vj])) {
              vj++;
            }
            if (
              vj < vSeq.length &&
              (vSeq[vj].chunkRole === "V" || isToInfinitiveRole(vSeq[vj].chunkRole))
            ) {
              let vUnit = vSeq[vj];
              const unitToks = [...(vUnit.tokens || [])];
              for (let ak = vj - 1; ak >= vi; ak--) {
                vUnit = mergeTwoNodes(vSeq[ak], vUnit, "M + V", "V", inModClause, grayLevel);
                unitToks.unshift(...(vSeq[ak].tokens || []));
              }
              vUnit.chunkRole = "V";
              vUnit.tokens = unitToks;
              vWithAdvSeq.push(vUnit);
              vi = vj + 1;
              continue;
            }
            if (vWithAdvSeq.length > 0 && vWithAdvSeq[vWithAdvSeq.length - 1].chunkRole === "V") {
              let vUnit = vWithAdvSeq.pop();
              const unitToks = [...(vUnit.tokens || [])];
              for (let ak = vi; ak < vj; ak++) {
                vUnit = mergeTwoNodes(vUnit, vSeq[ak], "V + M", "V", inModClause, grayLevel);
                unitToks.push(...(vSeq[ak].tokens || []));
              }
              vUnit.chunkRole = "V";
              vUnit.tokens = unitToks;
              vWithAdvSeq.push(vUnit);
              vi = vj;
              continue;
            }
          }
          vWithAdvSeq.push(vSeq[vi]);
          vi++;
        }

        const allCoordVTokens = [];
        vWithAdvSeq.forEach((n) => {
          if (Array.isArray(n.tokens)) allCoordVTokens.push(...n.tokens);
        });
        const coordVNode = mergeMultipleNodes(
          vWithAdvSeq,
          "V (並列動詞)",
          "V",
          inModClause,
          grayLevel
        );
        coordVNode.chunkRole = "V";
        coordVNode.tokens = allCoordVTokens;
        nodesSlice = [
          ...nodesSlice.slice(0, vSpanStart),
          coordVNode,
          ...nodesSlice.slice(lastVIdx + 1)
        ];
        vIndicesAll = [vSpanStart];
      } else if (!hasSubjBetweenFirstTwoV && !isPhrasalVerbSplit && hasConjBetweenVerbs) {
        // 2-B. 並列動詞句（VP1, VP2, and VP3：例 Acquire knowledge, process information, and make decisions）の分割・結合
        let vpSpanStart = firstVIdx;
        if (
          vpSpanStart > 0 &&
          (nodesSlice[vpSpanStart - 1].chunkRole === "Conj" || nodesSlice[vpSpanStart - 1].chunkRole === "M")
        ) {
          const prevTxt = nodesSlice[vpSpanStart - 1].tokens
            ? nodesSlice[vpSpanStart - 1].tokens.map((t) => t.text).join(" ")
            : "";
          if (
            (nodesSlice[vpSpanStart - 1].chunkRole === "Conj" && CORRELATIVE_LEAD_REGEX.test(String(prevTxt).trim())) ||
            (nodesSlice[vpSpanStart - 1].chunkRole === "M" && NOT_ONLY_LEAD_REGEX.test(String(prevTxt).trim()))
          ) {
            vpSpanStart -= 1;
          }
        }

        const prefixNodes = nodesSlice.slice(0, vpSpanStart);
        const vpSegments = [];

        const vpBounds = vIndicesAll.map((vIdx, vi) => {
          if (vi === 0) {
            return {
              conjIdx: vpSpanStart < firstVIdx ? vpSpanStart : -1,
              startIdx: vIdx
            };
          }
          const prevVIdx = vIndicesAll[vi - 1];
          let conjIdx = -1;
          for (let k = vIdx - 1; k > prevVIdx; k--) {
            if (nodesSlice[k].chunkRole === "Conj") {
              conjIdx = k;
              break;
            }
          }
          let startIdx = vIdx;
          if (conjIdx !== -1 && conjIdx + 1 < vIdx) {
            const allModBetween = nodesSlice
              .slice(conjIdx + 1, vIdx)
              .every((n) => n.chunkRole === "M");
            if (allModBetween) {
              startIdx = conjIdx + 1;
            }
          }
          return { conjIdx, startIdx };
        });

        for (let vi = 0; vi < vIndicesAll.length; vi++) {
          const { conjIdx, startIdx } = vpBounds[vi];
          const nextBound = vi + 1 < vIndicesAll.length ? vpBounds[vi + 1] : null;
          const vEnd = nextBound
            ? (nextBound.conjIdx !== -1 ? nextBound.conjIdx : nextBound.startIdx)
            : nodesSlice.length;

          const singleVpNodes = nodesSlice.slice(startIdx, vEnd);
          const vpTree = buildClauseTreeFromNodes(singleVpNodes, false, inModClause, grayLevel);
          if (conjIdx !== -1) {
            vpSegments.push(nodesSlice[conjIdx]);
          }
          vpSegments.push(vpTree);
        }

        const isTopHere = isTopSentence && prefixNodes.length === 0;
        let combinedVp = mergeMultipleNodes(
          vpSegments,
          isTopHere ? "文 (Sentence)" : "VP (並列述部)",
          isTopHere ? "Sentence" : "VP",
          inModClause,
          grayLevel
        );

        for (let i = prefixNodes.length - 1; i >= 0; i--) {
          const isTop = isTopSentence && i === 0;
          const pRole = prefixNodes[i].chunkRole;
          const pLabel = isTop ? "文 (Sentence)" : (pRole === "S" ? "S + VP" : `${pRole} + 節`);
          combinedVp = mergeTwoNodes(
            prefixNodes[i],
            combinedVp,
            pLabel,
            isTop ? "Sentence" : "VP",
            inModClause,
            grayLevel
          );
        }
        return combinedVp;
      }
    }

    const isVerbalRole = (r) =>
      r === "V" || r === "動名詞" || r === "分詞" || isToInfinitiveRole(r);
    const vIdx = nodesSlice.findIndex((n) => isVerbalRole(n.chunkRole));
    if (vIdx === -1) {
      const hasParallelClause = nodesSlice.some((n) => n.chunkRole === "並列節");
      const allParallelOrClauseMod =
        hasParallelClause &&
        nodesSlice.every(
          (n) =>
            n.chunkRole === "並列節" ||
            n.chunkRole === "M" ||
            n.chunkRole === "Conj"
        );
      const startsWithPrep = nodesSlice[0].chunkRole === "前置詞";
      let cur = nodesSlice[0];
      for (let i = 1; i < nodesSlice.length; i++) {
        const isTop = isTopSentence && i === nodesSlice.length - 1;
        let lbl;
        let mRole;
        if (allParallelOrClauseMod) {
          if (isTop) {
            lbl = "文 (重文)";
          } else if (nodesSlice[i].chunkRole === "M") {
            const mLbl = String(
              nodesSlice[i].label || nodesSlice[i].displayRoleLabel || ""
            );
            lbl = mLbl.includes("挿入") ? "節 + 挿入節" : "節 + M";
          } else {
            lbl = "節 + 節";
          }
          mRole = isTop ? "Sentence" : "VP";
        } else if (startsWithPrep) {
          lbl = isTop
            ? "文 (Sentence)"
            : (i === nodesSlice.length - 1 ? "PP (前置詞句)" : "PP");
          mRole = isTop ? "Sentence" : "M";
        } else if (
          cur.chunkRole === "S" &&
          ["O", "C", "C / M", "M"].includes(nodesSlice[i].chunkRole)
        ) {
          const rightRole =
            nodesSlice[i].chunkRole === "C / M" ? "C" : nodesSlice[i].chunkRole;
          lbl = `S + ${rightRole}`;
          mRole = isTop ? "Sentence" : "Phrase";
        } else {
          lbl = isTop ? "文 (Sentence)" : "句";
          mRole = isTop ? "Sentence" : "Phrase";
        }
        cur = mergeTwoNodes(cur, nodesSlice[i], lbl, mRole, inModClause, grayLevel);
      }
      return cur;
    }

    const secondVIdx = nodesSlice.findIndex((n, idx) => idx > vIdx && isVerbalRole(n.chunkRole));
    const hasSubjBetweenV = secondVIdx !== -1 && nodesSlice.slice(vIdx + 1, secondVIdx).some((n) => n.chunkRole === "S");

    if (hasSubjBetweenV) {
      let mainVp = nodesSlice[secondVIdx];
      for (let i = secondVIdx + 1; i < nodesSlice.length; i++) {
        const nextRole = nodesSlice[i].chunkRole;
        const lbl = (nextRole === "O" || nextRole === "C") ? "VP (動詞句)" : "VP (述部)";
        mainVp = mergeTwoNodes(mainVp, nodesSlice[i], lbl, "VP", inModClause, grayLevel);
      }
      for (let i = secondVIdx - 1; i > vIdx; i--) {
        mainVp = mergeTwoNodes(nodesSlice[i], mainVp, "S + VP", "VP", inModClause, grayLevel);
      }
      let invNode = mergeTwoNodes(
        nodesSlice[vIdx],
        mainVp,
        isTopSentence && vIdx === 0 ? "文 (倒置)" : "Aux + S + VP",
        isTopSentence && vIdx === 0 ? "Sentence" : "VP",
        inModClause,
        grayLevel
      );
      for (let i = vIdx - 1; i >= 0; i--) {
        const isTop = isTopSentence && i === 0;
        invNode = mergeTwoNodes(nodesSlice[i], invNode, isTop ? "文 (倒置)" : "倒置節", isTop ? "Sentence" : "VP", inModClause, grayLevel);
      }
      return invNode;
    }

    let lastVIdx = vIdx;
    for (let i = vIdx + 1; i < nodesSlice.length; i++) {
      if (isVerbalRole(nodesSlice[i].chunkRole)) lastVIdx = i;
    }

    const mainVerbTok = nodesSlice[vIdx].tokens ? nodesSlice[vIdx].tokens[nodesSlice[vIdx].tokens.length - 1] : null;
    const mainVerbText = mainVerbTok ? mainVerbTok.text : "";

    let vpNode = nodesSlice[vIdx];
    let hasSeenObjAfterV = false;
    let hasSeenCompAfterV = false;

    for (let i = vIdx + 1; i < nodesSlice.length; i++) {
      const nextNode = nodesSlice[i];
      const nextRole = nextNode.chunkRole;
      const isLastRight = (i === nodesSlice.length - 1) && (vIdx === 0);

      if (i <= lastVIdx) {
        if (nextRole === "V" || isToInfinitiveRole(nextRole)) {
          const isParticle = nextNode.tokens && nextNode.tokens.every((t) => t.tag === "RP" || t.dep === "prt");
          if (isParticle) {
            const prtText = nextNode.tokens.map((t) => t.text).join(" ");
            const pvLabel = mainVerbText ? `VP (句動詞: ${mainVerbText} ... ${prtText})` : "VP (句動詞)";
            vpNode = mergeTwoNodes(vpNode, nextNode, pvLabel, "V", inModClause, grayLevel);
          } else {
            vpNode = mergeTwoNodes(vpNode, nextNode, "V (述語動詞)", "V", inModClause, grayLevel);
          }
        } else {
          vpNode = mergeTwoNodes(vpNode, nextNode, "V + " + nextRole, "VP", inModClause, grayLevel);
        }
      } else {
        let mergeLabel = "VP (述部)";
        if ((nextRole === "O" && hasSeenObjAfterV && hasSeenCompAfterV) || nextNode.displayRoleLabel === "O (真目的語)") {
          mergeLabel = "VP + O (真目的語)";
        } else if (nextRole === "O" || nextRole === "C" || nextRole === "C / M") {
          mergeLabel = "VP (動詞句)";
        } else if (nextNode.displayRoleLabel === "S (真主語)") {
          mergeLabel = "述部 + S (真主語)";
        } else if (nextRole === "S") {
          mergeLabel = "V + S (倒置)";
        } else if (
          isAppositiveChunk({
            role: nextRole,
            clause_type: nextNode.clauseType
          })
        ) {
          mergeLabel = "＝ 同格";
        }
        if (nextRole === "O") hasSeenObjAfterV = true;
        if (nextRole === "C" || nextRole === "C / M") hasSeenCompAfterV = true;

        if (isTopSentence && isLastRight) mergeLabel = "文 (Sentence)";
        vpNode = mergeTwoNodes(vpNode, nextNode, mergeLabel, isTopSentence && isLastRight ? "Sentence" : "VP", inModClause, grayLevel);
      }
    }

    // 主語(S)の直後に切り離された前置詞句・後置修飾節(M)がある場合、先にSと結合して「S (主部)」にまとめる
    const rawLeftNodes = nodesSlice.slice(0, vIdx);
    const leftNodes = [];
    for (let i = 0; i < rawLeftNodes.length; i++) {
      const currLeft = rawLeftNodes[i];
      if (
        currLeft.chunkRole === "M" &&
        leftNodes.length > 0 &&
        leftNodes[leftNodes.length - 1].chunkRole === "S"
      ) {
        const mLabel = String(currLeft.label || currLeft.displayRoleLabel || "");
        const isInsertion = mLabel.includes("挿入");
        const isPureAdverb =
          !isInsertion &&
          Array.isArray(currLeft.tokens) &&
          currLeft.tokens.length > 0 &&
          currLeft.tokens[0].pos === "ADV" &&
          !/節|分詞|不定詞|句/.test(mLabel);

        if (!isInsertion && !isPureAdverb) {
          const prevS = leftNodes.pop();
          const mergedS = mergeTwoNodes(prevS, currLeft, "S (主部)", "S", inModClause, grayLevel);
          mergedS.chunkRole = "S";
          mergedS.displayRoleLabel = prevS.displayRoleLabel || "S";
          mergedS.tokens = [...(prevS.tokens || []), ...(currLeft.tokens || [])];
          leftNodes.push(mergedS);
          continue;
        }
      }
      leftNodes.push(currLeft);
    }

    let currentRight = vpNode;
    for (let i = leftNodes.length - 1; i >= 0; i--) {
      const isTop = isTopSentence && i === 0;
      const lRole = leftNodes[i].chunkRole;
      const lLabel = String(leftNodes[i].label || leftNodes[i].displayRoleLabel || "");
      let label = "S + VP";
      if (isTop) {
        label = "文 (Sentence)";
      } else if (lRole === "M" && i > 0 && leftNodes[i - 1].chunkRole === "S") {
        label = lLabel.includes("挿入") ? "挿入節 + VP" : "M + VP";
      } else if (lRole !== "S") {
        label = `${lRole} + 節`;
      }
      currentRight = mergeTwoNodes(leftNodes[i], currentRight, label, isTop ? "Sentence" : "VP", inModClause, grayLevel);
    }
    return currentRight;
  }

  // 4. 階層構造(hierarchyRoots)からボトムアップで節ノード・先行詞＋関係詞節ノードを組み立て、最後に主節を結合する
  function getItemTokens(hItem) {
    const out = [];
    if (!hItem || !Array.isArray(hItem.leafIndices)) return out;
    hItem.leafIndices.forEach((gi) => {
      if (groups[gi] && Array.isArray(groups[gi].tokens)) {
        out.push(...groups[gi].tokens);
      }
    });
    return out;
  }

  function isTightPostPrepNode(postNode) {
    if (!postNode || postNode.chunkRole !== "M") return false;
    const ct = postNode.clauseType || "";
    if (ct && ct !== "前置詞句") return false;
    if (ct === "前置詞句") return true;
    const toks = postNode.tokens;
    if (!Array.isArray(toks) || toks.length < 2) return false;
    if (toks[0].pos === "ADP") return true;
    if (
      toks[0].pos === "ADV" &&
      toks[0].dep === "advmod" &&
      toks.some((t) => t.id === toks[0].head_id && t.pos === "ADP")
    ) {
      return true;
    }
    return false;
  }

  function analyzeNominalHeadDecomposition(grp) {
    if (!grp || !Array.isArray(grp.tokens) || grp.tokens.length < 2) return null;
    const { localChildren, localRoots } = buildLocalDepGraph(grp.tokens);
    if (localRoots.length !== 1) return null;
    const headTok = localRoots[0];
    if (headTok.pos !== "NOUN" && headTok.pos !== "PROPN") return null;

    const ch = localChildren[headTok.id] || [];
    const lefts = ch.filter((c) => c.id < headTok.id).sort((a, b) => a.id - b.id);
    const rights = ch.filter((c) => c.id > headTok.id).sort((a, b) => a.id - b.id);
    if (lefts.length === 0) return null;
    if (rights.some((r) => r.dep === "cc" || r.dep === "conj")) return null;

    let coreStart = lefts.length;
    while (coreStart > 0 && lefts[coreStart - 1].dep === "compound") {
      coreStart--;
    }
    let detEnd = 0;
    while (
      detEnd < coreStart &&
      (lefts[detEnd].dep === "predet" ||
        lefts[detEnd].dep === "det" ||
        lefts[detEnd].dep === "poss" ||
        lefts[detEnd].dep === "preconj")
    ) {
      detEnd++;
    }
    const detLefts = lefts.slice(0, detEnd);
    const modLefts = lefts.slice(detEnd, coreStart);
    const coreLefts = lefts.slice(coreStart);
    if (detLefts.length === 0 && modLefts.length === 0) return null;

    return { headTok, localChildren, detLefts, modLefts, coreLefts, rights };
  }

  function buildNodeFromHierarchyItem(item) {
    if (!item.isContainer) {
      return getLeafChunkNode(item.groupIdx);
    }

    const isPhraseContainer =
      !item.clauseType &&
      !isCoordContainerRole(item.role) &&
      !item.children.some((ci) => {
        const ciClauseType = ci.isContainer
          ? ci.clauseType
          : (groups[ci.groupIdx] && groups[ci.groupIdx].clauseType);
        return (
          ["V", "動名詞", "分詞", "並列述部", "並列節"].includes(ci.role) ||
          (isToInfinitiveRole(ci.role) && !(ciClauseType && /後置修飾/.test(ciClauseType)))
        );
      });

    let combined = null;
    const allChildTokens = [];

    if (isPhraseContainer) {
      const containerTokenIds = new Set();
      const childTokLists = item.children.map((ci) => {
        const toks = getItemTokens(ci);
        toks.forEach((t) => containerTokenIds.add(t.id));
        return toks;
      });
      const itemHasExternalHead = (idx) =>
        childTokLists[idx].some(
          (t) => t.head_id === t.id || !containerTokenIds.has(t.head_id)
        );

      let rawHeadIdx = -1;
      if (item.role !== "M") {
        rawHeadIdx = item.children.findIndex(
          (ci, idx) => ci.role === item.role && itemHasExternalHead(idx)
        );
        if (rawHeadIdx === -1) {
          rawHeadIdx = item.children.findIndex((ci) => ci.role === item.role);
        }
      }
      if (rawHeadIdx === -1) {
        rawHeadIdx = item.children.findIndex((_, idx) => itemHasExternalHead(idx));
      }
      if (rawHeadIdx === -1) {
        rawHeadIdx = 0;
      }

      const headChildItem = item.children[rawHeadIdx];
      const headDecomp =
        headChildItem &&
        !headChildItem.isContainer &&
        rawHeadIdx < item.children.length - 1
          ? analyzeNominalHeadDecomposition(groups[headChildItem.groupIdx])
          : null;

      let usedXBarBuild = false;
      if (headDecomp !== null) {
        const rightBuilt = item.children
          .slice(rawHeadIdx + 1)
          .map((ci) => buildNodeFromHierarchyItem(ci));
        const collapsedRight = collapseCoordinatedArgRuns(
          rightBuilt,
          item.inModClause,
          item.grayLevel
        );
        let tightCount = 0;
        while (
          tightCount < collapsedRight.length &&
          isTightPostPrepNode(collapsedRight[tightCount])
        ) {
          tightCount++;
        }

        if (tightCount > 0) {
          usedXBarBuild = true;
          const headGrp = groups[headChildItem.groupIdx];
          const leftBuilt = item.children
            .slice(0, rawHeadIdx)
            .map((ci) => buildNodeFromHierarchyItem(ci));
          const collapsedLeft = collapseCoordinatedArgRuns(
            leftBuilt,
            item.inModClause,
            item.grayLevel
          );
          const tightPostNodes = collapsedRight.slice(0, tightCount);
          const outerPostNodes = collapsedRight.slice(tightCount);

          const { headTok, localChildren, detLefts, modLefts, coreLefts, rights } =
            headDecomp;
          const buildPart = (tok) =>
            buildLocalDepSubtree(
              tok,
              localChildren,
              false,
              false,
              headGrp.displayRole || headGrp.role,
              headGrp.role,
              headGrp.inModClause,
              headGrp.grayLevel
            );

          let cur = createLeafNode(headTok, headGrp.inModClause, headGrp.grayLevel);
          for (let i = coreLefts.length - 1; i >= 0; i--) {
            cur = mergeTwoNodes(
              buildPart(coreLefts[i]),
              cur,
              "句",
              "Phrase",
              headGrp.inModClause,
              headGrp.grayLevel
            );
          }
          for (let i = 0; i < rights.length; i++) {
            cur = mergeTwoNodes(
              cur,
              buildPart(rights[i]),
              "句",
              "Phrase",
              headGrp.inModClause,
              headGrp.grayLevel
            );
          }
          for (let i = 0; i < tightPostNodes.length; i++) {
            cur = mergeTwoNodes(
              cur,
              tightPostNodes[i],
              "句",
              "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          for (let i = modLefts.length - 1; i >= 0; i--) {
            cur = mergeTwoNodes(
              buildPart(modLefts[i]),
              cur,
              "句",
              "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          for (let i = detLefts.length - 1; i >= 0; i--) {
            cur = mergeTwoNodes(
              buildPart(detLefts[i]),
              cur,
              "句",
              "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          for (let i = collapsedLeft.length - 1; i >= 0; i--) {
            cur = mergeTwoNodes(
              collapsedLeft[i],
              cur,
              "句",
              "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          for (let i = 0; i < outerPostNodes.length; i++) {
            cur = mergeTwoNodes(
              cur,
              outerPostNodes[i],
              "句",
              "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          combined = cur;
          leftBuilt.forEach((cn) => {
            if (Array.isArray(cn.tokens)) allChildTokens.push(...cn.tokens);
          });
          allChildTokens.push(...headGrp.tokens);
          rightBuilt.forEach((cn) => {
            if (Array.isArray(cn.tokens)) allChildTokens.push(...cn.tokens);
          });
        } else {
          const leftBuilt = item.children
            .slice(0, rawHeadIdx)
            .map((ci) => buildNodeFromHierarchyItem(ci));
          const headNode = getLeafChunkNode(headChildItem.groupIdx);
          const childNodes = [...leftBuilt, headNode, ...rightBuilt];
          const collapsedChildren = collapseCoordinatedArgRuns(
            childNodes,
            item.inModClause,
            item.grayLevel
          );
          const hasExternalHead = (n) =>
            Array.isArray(n.tokens) &&
            n.tokens.some(
              (t) => t.head_id === t.id || !containerTokenIds.has(t.head_id)
            );
          let headIdx = -1;
          if (item.role !== "M") {
            headIdx = collapsedChildren.findIndex(
              (n) => n.chunkRole === item.role && hasExternalHead(n)
            );
            if (headIdx === -1) {
              headIdx = collapsedChildren.findIndex(
                (n) => n.chunkRole === item.role
              );
            }
          }
          if (headIdx === -1) {
            headIdx = collapsedChildren.findIndex((n) => hasExternalHead(n));
          }
          if (headIdx === -1) {
            headIdx = 0;
          }
          combined = collapsedChildren[headIdx];
          for (let i = headIdx - 1; i >= 0; i--) {
            const isFinal = i === 0 && headIdx === collapsedChildren.length - 1;
            combined = mergeTwoNodes(
              collapsedChildren[i],
              combined,
              isFinal ? item.role : "句",
              isFinal ? item.role : "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          for (let i = headIdx + 1; i < collapsedChildren.length; i++) {
            const isFinal = i === collapsedChildren.length - 1;
            combined = mergeTwoNodes(
              combined,
              collapsedChildren[i],
              isFinal ? item.role : "句",
              isFinal ? item.role : "Phrase",
              item.inModClause,
              item.grayLevel
            );
          }
          childNodes.forEach((cn) => {
            if (Array.isArray(cn.tokens)) allChildTokens.push(...cn.tokens);
          });
          usedXBarBuild = true;
        }
      }

      if (!usedXBarBuild) {
        const expandLeftPremodIfNeeded = (ci, idx) => {
          if (idx >= rawHeadIdx || ci.isContainer || ci.role !== "M") {
            return [buildNodeFromHierarchyItem(ci)];
          }
          const grp = groups[ci.groupIdx];
          if (!grp || grp.clauseType || !Array.isArray(grp.tokens) || grp.tokens.length < 2) {
            return [buildNodeFromHierarchyItem(ci)];
          }
          const { localChildren, localRoots } = buildLocalDepGraph(grp.tokens);
          if (localRoots.length < 2) {
            return [buildNodeFromHierarchyItem(ci)];
          }
          const allAttachRightInContainer = localRoots.every(
            (r) => containerTokenIds.has(r.head_id) && r.head_id > r.id
          );
          if (!allAttachRightInContainer) {
            return [buildNodeFromHierarchyItem(ci)];
          }
          return localRoots.map((r) => {
            const subNode = buildLocalDepSubtree(
              r,
              localChildren,
              false,
              false,
              grp.displayRole || grp.role,
              grp.role,
              grp.inModClause,
              grp.grayLevel
            );
            const subIdSet = new Set(subNode.tokenIds || [r.id]);
            subNode.chunkRole = grp.role;
            subNode.role = grp.role;
            subNode.displayRoleLabel = grp.displayRole || grp.role;
            subNode.tokens = grp.tokens.filter((t) => subIdSet.has(t.id));
            subNode.inModClause = grp.inModClause;
            subNode.grayLevel = grp.grayLevel;
            subNode.coordGroup = grp.coordGroup || null;
            subNode.apposGroup = grp.apposGroup || null;
            subNode.isAppos = Boolean(grp.isAppos);
            return subNode;
          });
        };

        const childNodes = [];
        item.children.forEach((ci, idx) => {
          childNodes.push(...expandLeftPremodIfNeeded(ci, idx));
        });
        const collapsedChildren = collapseCoordinatedArgRuns(
          childNodes,
          item.inModClause,
          item.grayLevel
        );
        const hasExternalHead = (n) =>
          Array.isArray(n.tokens) &&
          n.tokens.some(
            (t) => t.head_id === t.id || !containerTokenIds.has(t.head_id)
          );

        let headIdx = -1;
        if (item.role !== "M") {
          headIdx = collapsedChildren.findIndex(
            (n) => n.chunkRole === item.role && hasExternalHead(n)
          );
          if (headIdx === -1) {
            headIdx = collapsedChildren.findIndex((n) => n.chunkRole === item.role);
          }
        }
        if (headIdx === -1) {
          headIdx = collapsedChildren.findIndex((n) => hasExternalHead(n));
        }
        if (headIdx === -1) {
          headIdx = 0;
        }

        combined = collapsedChildren[headIdx];
        for (let i = headIdx - 1; i >= 0; i--) {
          const isFinal = i === 0 && headIdx === collapsedChildren.length - 1;
          combined = mergeTwoNodes(
            collapsedChildren[i],
            combined,
            isFinal ? item.role : "句",
            isFinal ? item.role : "Phrase",
            item.inModClause,
            item.grayLevel
          );
        }
        for (let i = headIdx + 1; i < collapsedChildren.length; i++) {
          const isFinal = i === collapsedChildren.length - 1;
          combined = mergeTwoNodes(
            combined,
            collapsedChildren[i],
            isFinal ? item.role : "句",
            isFinal ? item.role : "Phrase",
            item.inModClause,
            item.grayLevel
          );
        }
        childNodes.forEach((cn) => {
          if (Array.isArray(cn.tokens)) allChildTokens.push(...cn.tokens);
        });
      }
    } else {
      const childNodes = item.children.map((ci) => buildNodeFromHierarchyItem(ci));
      combined = buildClauseTreeFromNodes(childNodes, false, item.inModClause, item.grayLevel);
      childNodes.forEach((cn) => {
        if (Array.isArray(cn.tokens)) allChildTokens.push(...cn.tokens);
      });
    }
    const nodeLabel = item.isInnerHead
      ? "句"
      : (item.isAppos || item.apposTarget || item.apposLink
        ? getChunkDisplayRoleText(
          {
            role: item.role,
            displayRoleLabel: item.displayRoleLabel,
            clause_type: item.clauseType,
            appos_link: item.apposLink,
            appos_target: item.apposTarget
          },
          true
        )
        : (item.isAntecedent
          ? `${item.role} (先行詞)`
          : (item.displayRoleLabel
            ? item.displayRoleLabel
            : (isCoordContainerRole(item.role)
              ? (item.clauseType || item.role)
              : (item.clauseType ? `${item.role} (${item.clauseType})` : item.role)))));
    combined.label = formatRoleDisplayName(nodeLabel);
    combined.role = item.isInnerHead ? "Phrase" : item.role;
    combined.chunkRole = item.role;
    combined.clauseType = item.clauseType || null;
    combined.displayRoleLabel = item.displayRoleLabel || nodeLabel;
    combined.tokens = allChildTokens;
    combined.isClauseContainer = Boolean(item.clauseType) || isCoordContainerRole(item.role);
    combined.inModClause = item.inModClause;
    combined.grayLevel = item.grayLevel;
    combined.coordGroup = item.coordGroup || null;
    combined.apposGroup = item.apposGroup || null;
    combined.isAppos = Boolean(item.isAppos);
    return combined;
  }

  const topLevelNodes = hierarchyRoots.map((item) => buildNodeFromHierarchyItem(item));
  if (topLevelNodes.length > 1) {
    buildClauseTreeFromNodes(topLevelNodes, true, false, 0);
  }

  // 5. 枝と他ノードの干渉回避（ボトムアップ自動高さ調整＋必要時のみ上凸アーチ曲線で迂回）
  const parentOf = new Map();
  mergeEdges.forEach((edge) => {
    const children = Array.isArray(edge.children) ? edge.children : [edge.left, edge.right];
    children.forEach((c) => {
      if (c) parentOf.set(c, edge.parent);
    });
  });

  function isDescendantOf(node, ancestor) {
    let cur = node;
    while (cur) {
      if (cur === ancestor) return true;
      cur = parentOf.get(cur);
    }
    return false;
  }

  const nodeHalfPillW = new Map();
  mergeNodes.forEach((node) => {
    const pillW = Math.max(calcSvgTextWidth(node.label, 11) + 28, 46);
    nodeHalfPillW.set(node, pillW / 2 + 8);
  });

  function collectBlockingObstacles(parent, child) {
    const dx = parent.x - child.x;
    if (Math.abs(dx) < 1) return [];
    const minX = Math.min(parent.x, child.x);
    const maxX = Math.max(parent.x, child.x);
    const clearance = 0.55;
    const blockers = [];

    mergeNodes.forEach((obs) => {
      if (obs === parent || obs === child) return;
      if (isDescendantOf(parent, obs)) return;

      const halfW = nodeHalfPillW.get(obs) || 32;
      const obsLeft = obs.x - halfW;
      const obsRight = obs.x + halfW;
      if (obsRight <= minX || obsLeft >= maxX) return;

      let xCheck;
      if (child.x < parent.x) {
        if (obsLeft > child.x) {
          xCheck = Math.min(obsLeft, parent.x);
        } else if (obs.x > child.x) {
          xCheck = obs.x;
        } else {
          return;
        }
      } else {
        if (obsRight < child.x) {
          xCheck = Math.max(obsRight, parent.x);
        } else if (obs.x < child.x) {
          xCheck = obs.x;
        } else {
          return;
        }
      }

      const t = (xCheck - child.x) / dx;
      if (t <= 0.02 || t >= 0.99) return;

      const lineLevelAtCheck = child.level + (parent.level - child.level) * t;
      const reqLevel = obs.level + clearance;
      const isSiblingBranch = isDescendantOf(obs, parent) && !isDescendantOf(obs, child);

      if (isSiblingBranch) {
        if (lineLevelAtCheck < reqLevel) {
          blockers.push({ obs, xCheck, t, reqLevel });
        }
      } else {
        const xNearP = child.x < parent.x
          ? Math.min(obsRight, parent.x)
          : Math.max(obsLeft, parent.x);
        const tNearP = (xNearP - child.x) / dx;
        const lineLevelNearP = child.level + (parent.level - child.level) * tNearP;
        const segMinL = Math.min(lineLevelAtCheck, lineLevelNearP);
        const segMaxL = Math.max(lineLevelAtCheck, lineLevelNearP);
        if (segMaxL >= obs.level - 0.45 && segMinL < reqLevel) {
          blockers.push({ obs, xCheck, t, reqLevel });
        }
      }
    });

    return blockers;
  }

  const MAX_EXTRA_LEVEL = 3.5;
  const MIN_STRAIGHT_T = 0.25;
  mergeEdges.forEach((edge) => {
    const parent = edge.parent;
    const children = (Array.isArray(edge.children) ? edge.children : [edge.left, edge.right]).filter(Boolean);
    if (children.length === 0) return;

    const baseLevel = Math.max(...children.map((c) => c.level)) + 1;
    if (parent.level < baseLevel) {
      parent.level = baseLevel;
    }

    let targetLevel = parent.level;
    children.forEach((child) => {
      const blockers = collectBlockingObstacles(parent, child);
      blockers.forEach(({ t, reqLevel }) => {
        if (t >= MIN_STRAIGHT_T) {
          const needed = child.level + (reqLevel - child.level) / t;
          if (needed - baseLevel <= MAX_EXTRA_LEVEL && needed > targetLevel) {
            targetLevel = needed;
          }
        }
      });
    });

    if (targetLevel > parent.level) {
      parent.level = Math.ceil(targetLevel * 2) / 2;
    }
  });

  const renderedEdges = [];
  let maxCurvePeakLevel = 0;

  mergeEdges.forEach((edge) => {
    const parent = edge.parent;
    const children = (Array.isArray(edge.children) ? edge.children : [edge.left, edge.right]).filter(Boolean);
    children.forEach((child) => {
      const blockers = collectBlockingObstacles(parent, child);
      if (blockers.length === 0) {
        renderedEdges.push({ parent, child, controlLevel: null });
        return;
      }

      let controlLevel = Math.max(parent.level, child.level) + 0.8;
      blockers.forEach(({ t, reqLevel }) => {
        const u = Math.min(Math.max(1 - t, 0.08), 0.92);
        const denom = 2 * (1 - u) * u;
        const qLevel = (reqLevel - (1 - u) * (1 - u) * parent.level - u * u * child.level) / denom;
        if (qLevel > controlLevel) {
          controlLevel = qLevel;
        }
      });

      const denomPeak = 2 * controlLevel - parent.level - child.level;
      let peakLevel = Math.max(parent.level, child.level);
      if (denomPeak > 1e-6) {
        const uPeak = (controlLevel - parent.level) / denomPeak;
        if (uPeak > 0 && uPeak < 1) {
          peakLevel =
            (1 - uPeak) * (1 - uPeak) * parent.level +
            2 * (1 - uPeak) * uPeak * controlLevel +
            uPeak * uPeak * child.level;
        }
      }
      if (peakLevel > maxCurvePeakLevel) {
        maxCurvePeakLevel = peakLevel;
      }

      renderedEdges.push({ parent, child, controlLevel });
    });
  });

  // 6. 高さとY座標・横幅の計算（接合部楕円が左右にはみ出さないよう余白を確保）
  let maxRightEdge = currentX + padX;
  mergeNodes.forEach((node) => {
    const halfPill = (calcSvgTextWidth(node.label, 11) + 32) / 2;
    if (node.x + halfPill + 20 > maxRightEdge) {
      maxRightEdge = node.x + halfPill + 20;
    }
  });
  const svgWidth = Math.max(Math.ceil(maxRightEdge), 520);

  const maxNodeLevel = mergeNodes.reduce((max, n) => Math.max(max, n.level), 0);
  const maxLevel = Math.max(maxNodeLevel, maxCurvePeakLevel);
  const maxBracketDepth = clauseBrackets.reduce((max, b) => Math.max(max, b.depth || 1), 0);
  const levelStepY = 50;
  const topPadY = 42;
  const treeBaseY = topPadY + maxLevel * levelStepY + 12;

  const boxTopY = treeBaseY;
  const wordY = boxTopY + 26;
  const posY = boxTopY + 46;
  const boxBottomY = boxTopY + 58;
  const svgHeight = boxBottomY + (maxBracketDepth > 0 ? 38 + maxBracketDepth * 32 : 36);

  function getNodeY(node) {
    return treeBaseY - node.level * levelStepY;
  }

  let svgContent = "";

  // (A) 逆V字の枝（直線・必要時のみ上凸アーチ曲線）を描画
  renderedEdges.forEach(({ parent, child, controlLevel }) => {
    const px = parent.x;
    const py = getNodeY(parent);
    const cx = child.x;
    const cy = getNodeY(child);
    const childIdsAttr = Array.isArray(child.tokenIds) ? child.tokenIds.join(",") : "";
    const parentIdsAttr = Array.isArray(parent.tokenIds) ? parent.tokenIds.join(",") : "";
    if (controlLevel === null) {
      svgContent += `<line class="tree-hl-edge" data-hl-ids="${childIdsAttr}" data-hl-parent-ids="${parentIdsAttr}" x1="${px}" y1="${py}" x2="${cx}" y2="${cy}" stroke="#475569" stroke-width="2" stroke-linecap="round" />`;
    } else {
      const qx = (px + cx) / 2;
      const qy = treeBaseY - controlLevel * levelStepY;
      svgContent += `<path class="tree-hl-edge" data-hl-ids="${childIdsAttr}" data-hl-parent-ids="${parentIdsAttr}" d="M ${px} ${py} Q ${qx} ${qy} ${cx} ${cy}" fill="none" stroke="#475569" stroke-width="2" stroke-linecap="round" />`;
    }
  });

  // (B) 逆V字の結合点ラベル（楕円形：背景は階層グレー/SVOC維持、並列グループは枠線色のみ統一）を描画
  mergeNodes.forEach((node) => {
    const nx = node.x;
    const ny = getNodeY(node);
    const isSentence = node.role === "Sentence";
    let st;
    if (isSentence) {
      st = { fill: "#0f172a", stroke: "#0f172a", text: "#ffffff" };
    } else if (node.isAppos) {
      st = roleStyle["同格"];
    } else if (
      node.inModClause ||
      node.role === "M" ||
      node.role === "関係詞" ||
      node.role === "間接疑問" ||
      node.role === "前置詞" ||
      isCoordContainerRole(node.role)
    ) {
      st = getRoleVisualStyle(node.role, node.grayLevel || 0, true, false);
    } else {
      st = roleStyle[node.role] || { fill: "#ffffff", stroke: "#64748b", text: "#334155" };
    }
    const groupStroke = isSentence ? null : getGroupBorderStroke(node.coordGroup, node.apposGroup);
    const strokeColor = groupStroke || st.stroke;
    const strokeWidth = groupStroke ? "2.2" : "1.5";

    const labelText = node.label;
    const textWidth = calcSvgTextWidth(labelText, 11);
    const pillW = Math.max(textWidth + 28, 46);
    const pillH = 24;
    const nodeIdsAttr = Array.isArray(node.tokenIds) ? node.tokenIds.join(",") : "";

    svgContent += `<g class="tree-hl-item tree-hl-node" data-hl-ids="${nodeIdsAttr}" data-hl-kind="node" data-node-role="${escapeHtml(node.role || "")}" data-node-label="${escapeHtml(labelText)}" data-cx="${nx}" data-cy="${ny}">`;
    svgContent += `<rect class="tree-node-pill" x="${nx - pillW / 2}" y="${ny - pillH / 2}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" ry="${pillH / 2}" fill="${st.fill}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />`;
    svgContent += `<text x="${nx}" y="${ny + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${st.text}">${escapeHtml(labelText)}</text>`;
    svgContent += `</g>`;
  });

  // (C) チャンクの囲み枠と下部ラベルを描画（背景は階層グレー/SVOC維持、並列・同格グループは枠線色のみ統一）
  groups.forEach((grp) => {
    const st = getRoleVisualStyle(grp.role, grp.grayLevel || 0, grp.inModClause, Boolean(grp.isAppos));
    const groupStroke = getGroupBorderStroke(grp.coordGroup, grp.apposGroup);
    const strokeColor = groupStroke || st.stroke;
    const strokeWidth = groupStroke ? "2.5" : "2";
    const x = grp.leftX - 6;
    const w = (grp.rightX - grp.leftX) + 12;
    const h = boxBottomY - boxTopY;
    const grpIdsAttr = grp.tokens.map((t) => t.id).join(",");

    svgContent += `<g class="tree-hl-item tree-hl-group" data-hl-ids="${grpIdsAttr}" data-hl-kind="group">`;
    svgContent += `<rect class="tree-group-box" x="${x}" y="${boxTopY}" width="${w}" height="${h}" rx="8" fill="${st.fill}" stroke="${strokeColor}" stroke-width="${strokeWidth}" />`;

    if (grp.role !== "Other") {
      const badgeLabel = formatRoleDisplayName(grp.displayRole || grp.role);
      const badgeW = Math.max(calcSvgTextWidth(badgeLabel, 11.5) + 16, 36);
      const badgeH = 20;
      const bx = x + w / 2 - badgeW / 2;
      const by = boxBottomY - badgeH / 2 + 2;
      svgContent += `<rect class="tree-group-badge" x="${bx}" y="${by}" width="${badgeW}" height="${badgeH}" rx="6" fill="${st.badge}" />`;
      svgContent += `<text x="${x + w / 2}" y="${by + 14}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#ffffff">${escapeHtml(badgeLabel)}</text>`;
    }
    svgContent += `</g>`;
  });

  // (C2) 従属節・関係詞節・分詞構文・分詞句・並列コンテナをまとめる下部アンダーブラケットを描画
  clauseBrackets.forEach((br) => {
    if (br.subGroupIndices.length === 0) return;
    const firstGrp = groups[br.subGroupIndices[0]];
    const lastGrp = groups[br.subGroupIndices[br.subGroupIndices.length - 1]];
    const st = getRoleVisualStyle(br.role, br.grayLevel || 0, br.inModClause, Boolean(br.isAppos));
    const groupStroke = getGroupBorderStroke(br.coordGroup, br.apposGroup);
    const strokeColor = groupStroke || st.stroke;
    const strokeWidth = groupStroke ? "3" : "2.5";

    const depth = br.depth || 1;
    const x1 = firstGrp.leftX - 6;
    const x2 = lastGrp.rightX + 6;
    const midX = (x1 + x2) / 2;
    const bracketY = boxBottomY + 30 * depth;
    const legTopY = bracketY - 12;

    const brIdSet = new Set();
    br.subGroupIndices.forEach((gi) => {
      if (groups[gi] && Array.isArray(groups[gi].tokens)) {
        groups[gi].tokens.forEach((t) => brIdSet.add(t.id));
      }
    });
    const brIdsAttr = Array.from(brIdSet).sort((a, b) => a - b).join(",");

    svgContent += `<g class="tree-hl-item tree-hl-bracket" data-hl-ids="${brIdsAttr}" data-hl-kind="bracket">`;
    svgContent += `<path class="tree-bracket-path" d="M ${x1} ${legTopY} L ${x1} ${bracketY} L ${x2} ${bracketY} L ${x2} ${legTopY}" fill="none" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linecap="round" />`;
    const bText = formatRoleDisplayName(br.label || `${br.role} (節)`);
    const bw = Math.max(calcSvgTextWidth(bText, 11) + 24, 58);
    const bh = 22;
    svgContent += `<rect class="tree-bracket-badge" x="${midX - bw / 2}" y="${bracketY - bh / 2}" width="${bw}" height="${bh}" rx="8" fill="${st.badge}" />`;
    svgContent += `<text x="${midX}" y="${bracketY + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">${escapeHtml(bText)}</text>`;
    svgContent += `</g>`;
  });

  // (D) 1行の英単語（句読点を含む）と、その下の品詞を描画
  validTokens.forEach((t) => {
    const cx = tokenCenterX[t.id];
    const w = tokenBoxWidth[t.id] || 72;
    const posLabel = getPosLabel(t);
    const displayText = tokenDisplayText[t.id] || buildTokenDisplayText(t);
    const tokenTopY = boxTopY + 4;

    svgContent += `<g class="tree-hl-item tree-hl-token" data-hl-ids="${t.id}" data-hl-kind="token" data-token-id="${t.id}" data-head-id="${t.head_id}" data-token-text="${escapeHtml(t.text)}" data-cx="${cx}" data-top-y="${tokenTopY}">`;
    svgContent += `<rect class="tree-token-hit" x="${cx - w / 2}" y="${tokenTopY}" width="${w}" height="${boxBottomY - boxTopY - 14}" rx="6" fill="transparent" />`;
    svgContent += `<text x="${cx}" y="${wordY}" text-anchor="middle" font-size="15" font-weight="700" fill="#0f172a">${escapeHtml(displayText)}</text>`;
    svgContent += `<text x="${cx}" y="${posY}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#475569">${escapeHtml(posLabel)}</text>`;
    svgContent += `</g>`;
  });

  // (E) 編集モード時のドラッグ接続線レイヤー（最前面）
  svgContent += `<g class="tree-edit-drag-layer"></g>`;

  const svg = `<svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg" style="display: block; margin: 0 auto;">${svgContent}</svg>`;
  return { svg, width: svgWidth, height: svgHeight };
}