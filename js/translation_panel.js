// 構造ベース日本語訳（①チャンク別訳・②構造直訳・③自然な意訳）
import {
  formatRoleDisplayName,
  getApposBorderClass,
  getChunkDisplayRoleText,
  getCoordBorderClass,
  hasAdnominalModifierSubChunk,
  isAdnominalHeadSubChunk,
  isCoordContainerRole,
  joinChunkSpanText
} from "./chunk_logic.js";
import {
  getHistoryTranslation,
  saveHistoryTranslation
} from "./history.js";

const TRANSLATION_MAX_DEPTH = 3;
const TRANSLATION_SUBDIVIDE_MIN_WORDS = 6;
const TRANSLATION_LONG_MOD_WORDS = 4;
const TRANSLATION_CLAUSE_TYPE_REGEX =
  /節|分詞構文|付帯状況|挿入|同格|不定詞句|動名詞句|分詞句|並列動詞句|並列節|等位節/;

function hasClauseBreakPunctBetweenIds(prevIds, nextIds, tokens) {
  if (!Array.isArray(tokens) || !prevIds.length || !nextIds.length) return false;
  const prevEnd = prevIds[prevIds.length - 1];
  const nextStart = nextIds[0];
  if (nextStart <= prevEnd) return false;
  return tokens.some(
    (t) => t && t.id > prevEnd && t.id < nextStart && /^[,;:—–―]$/.test(t.text)
  );
}

function getTranslationChunkDisplayRole(chunk) {
  if (!chunk || typeof chunk !== "object") return "M";
  const label = String(getChunkDisplayRoleText(chunk, true) || chunk.role || "").trim();
  return label || "M";
}

function normalizeTranslationWord(word) {
  return String(word || "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

function extractChunkTokenIdsFromTokens(chunk, validTokenIds) {
  if (!chunk || typeof chunk !== "object") return [];
  if (Number.isFinite(chunk.start) && Number.isFinite(chunk.end)) {
    if (Array.isArray(validTokenIds) && validTokenIds.length > 0) {
      return validTokenIds.filter((id) => id >= chunk.start && id <= chunk.end);
    }
    const ids = [];
    for (let id = chunk.start; id <= chunk.end; id++) ids.push(id);
    return ids;
  }
  if (Array.isArray(chunk.sub_chunks) && chunk.sub_chunks.length > 0) {
    const idSet = new Set();
    chunk.sub_chunks.forEach((sc) => {
      extractChunkTokenIdsFromTokens(sc, validTokenIds).forEach((id) => idSet.add(id));
    });
    return Array.from(idSet).sort((a, b) => a - b);
  }
  return [];
}

function shouldSubdivideTranslationChunk(chunk, tokenIds, depth) {
  if (depth >= TRANSLATION_MAX_DEPTH) return false;
  if (!chunk || !Array.isArray(chunk.sub_chunks)) return false;
  const validSubs = chunk.sub_chunks.filter(
    (sc) => sc && typeof sc === "object" && !sc.is_equal_sep
  );
  if (validSubs.length < 2) return false;

  const wordCount = tokenIds.length;
  if (wordCount < 5) return false;

  if (
    isCoordContainerRole(chunk.role) ||
    /等位節|並列動詞句|並列節/.test(String(chunk.clause_type || ""))
  ) {
    return true;
  }
  if (wordCount >= TRANSLATION_SUBDIVIDE_MIN_WORDS) {
    return true;
  }
  if (wordCount === 5) {
    return validSubs.some(
      (sc) => Array.isArray(sc.sub_chunks) && sc.sub_chunks.length > 0
    );
  }
  return false;
}

function isStandaloneTranslationSubUnit(chunk, tokenIds, depth) {
  const wordCount = tokenIds.length;
  if (wordCount === 0) return false;
  if (shouldSubdivideTranslationChunk(chunk, tokenIds, depth)) return true;
  if (isCoordContainerRole(chunk.role)) return true;

  const hasSubs =
    Array.isArray(chunk.sub_chunks) &&
    chunk.sub_chunks.some((sc) => sc && typeof sc === "object" && !sc.is_equal_sep);
  if (hasSubs && wordCount >= 3) return true;

  if (
    TRANSLATION_CLAUSE_TYPE_REGEX.test(String(chunk.clause_type || "")) &&
    wordCount >= 3
  ) {
    return true;
  }

  if (
    (chunk.role === "M" || chunk.role === "C / M" || chunk.role === "同格") &&
    wordCount >= TRANSLATION_LONG_MOD_WORDS
  ) {
    return true;
  }
  return false;
}

function flattenAdnominalSubsForTranslation(subChunks, validTokenIds) {
  const flattened = [];
  subChunks.forEach((sc) => {
    if (hasAdnominalModifierSubChunk(sc)) {
      const scIds = extractChunkTokenIdsFromTokens(sc, validTokenIds);
      const hasClauseOrLongMod = sc.sub_chunks.some((m) => {
        if (!m || m.is_equal_sep || isAdnominalHeadSubChunk(m, sc)) return false;
        const mIds = extractChunkTokenIdsFromTokens(m, validTokenIds);
        return (
          (Array.isArray(m.sub_chunks) && m.sub_chunks.length > 0) ||
          TRANSLATION_CLAUSE_TYPE_REGEX.test(String(m.clause_type || "")) ||
          mIds.length >= TRANSLATION_LONG_MOD_WORDS
        );
      });
      if (scIds.length >= TRANSLATION_SUBDIVIDE_MIN_WORDS || hasClauseOrLongMod) {
        sc.sub_chunks.forEach((inner) => {
          if (!inner || typeof inner !== "object" || inner.is_equal_sep) return;
          if (isAdnominalHeadSubChunk(inner, sc)) {
            flattened.push({
              ...inner,
              role: inner.role || sc.role
            });
          } else {
            flattened.push(inner);
          }
        });
        return;
      }
    }
    flattened.push(sc);
  });
  return flattened;
}

function buildCompactTranslationBufferRole(units) {
  if (!Array.isArray(units) || units.length === 0) return "M";
  if (units.length === 1) {
    return units[0].displayRole || units[0].role || "M";
  }

  const hasNonModRole = units.some((u) => {
    const r = String(u.role || "").trim();
    return r && r !== "Conj" && r !== "M";
  });

  const tags = [];
  units.forEach((u) => {
    const r = String(u.role || "").trim();
    if (!r || r === "Conj") return;
    if (r === "M" && hasNonModRole) return;

    let tag = "";
    if (r === "C / M") {
      tag = "C";
    } else if (r.startsWith("to不定詞")) {
      tag = "to不定詞";
    } else if (
      [
        "S",
        "V",
        "O",
        "C",
        "強調部分",
        "同格",
        "関係詞",
        "間接疑問",
        "前置詞",
        "動名詞",
        "分詞",
        "M"
      ].includes(r)
    ) {
      tag = r;
    }

    if (tag && tags[tags.length - 1] !== tag) {
      tags.push(tag);
    }
  });

  return tags.length > 0 ? tags.join("+") : "M";
}

function buildMergedTranslationLeafNode(units, tokens) {
  if (!Array.isArray(units) || units.length === 0) return null;
  if (units.length === 1) {
    const u = units[0];
    return {
      text: u.text,
      role: u.role || "M",
      display_role: u.displayRole || u.role || "M",
      token_ids: u.tokenIds
    };
  }

  const idSet = new Set();
  units.forEach((u) => {
    (u.tokenIds || []).forEach((id) => idSet.add(id));
  });
  const tokenIds = Array.from(idSet).sort((a, b) => a - b);
  const text =
    tokenIds.length > 0
      ? joinChunkSpanText(
        [{ start: tokenIds[0], end: tokenIds[tokenIds.length - 1] }],
        tokens
      ) || units.map((u) => u.text).join(" ")
      : units.map((u) => u.text).join(" ");
  const compactRole = buildCompactTranslationBufferRole(units);

  return {
    text: text.trim(),
    role: compactRole,
    display_role: compactRole,
    token_ids: tokenIds
  };
}

function buildTranslationNode(chunk, validTokenIds, tokens, depth) {
  if (!chunk || typeof chunk !== "object" || chunk.is_equal_sep) return null;
  const text = typeof chunk.text === "string" ? chunk.text.trim() : "";
  if (!text) return null;

  const tokenIds = extractChunkTokenIdsFromTokens(chunk, validTokenIds);
  const role = typeof chunk.role === "string" && chunk.role ? chunk.role : "M";
  const displayRole = getTranslationChunkDisplayRole(chunk);

  const entry = {
    text,
    role,
    display_role: displayRole,
    token_ids: tokenIds
  };

  if (!shouldSubdivideTranslationChunk(chunk, tokenIds, depth)) {
    return entry;
  }

  const validSubs = chunk.sub_chunks.filter(
    (sc) => sc && typeof sc === "object" && !sc.is_equal_sep
  );
  const isSelfAdnominal = hasAdnominalModifierSubChunk(chunk);
  const workingSubs = isSelfAdnominal
    ? validSubs
    : flattenAdnominalSubsForTranslation(validSubs, validTokenIds);

  const children = [];
  let coreBuffer = [];

  function flushCoreBuffer() {
    if (coreBuffer.length === 0) return;
    const node = buildMergedTranslationLeafNode(coreBuffer, tokens);
    if (node && node.text) {
      children.push(node);
    }
    coreBuffer = [];
  }

  workingSubs.forEach((sub) => {
    const subText = typeof sub.text === "string" ? sub.text.trim() : "";
    if (!subText) return;
    const subIds = extractChunkTokenIdsFromTokens(sub, validTokenIds);
    const subRole = typeof sub.role === "string" && sub.role ? sub.role : "M";
    const subDisplayRole =
      isSelfAdnominal && isAdnominalHeadSubChunk(sub, chunk)
        ? getTranslationChunkDisplayRole({ ...sub, role: subRole || role })
        : getTranslationChunkDisplayRole(sub);

    if (isStandaloneTranslationSubUnit(sub, subIds, depth + 1)) {
      flushCoreBuffer();
      const childNode = buildTranslationNode(sub, validTokenIds, tokens, depth + 1);
      if (childNode) {
        children.push(childNode);
      }
      return;
    }

    if (coreBuffer.length > 0) {
      const lastUnit = coreBuffer[coreBuffer.length - 1];
      const bufferWords = coreBuffer.reduce(
        (sum, u) => sum + (u.tokenIds ? u.tokenIds.length : 0),
        0
      );
      const lastIsIntro =
        ["Conj", "関係詞", "間接疑問", "前置詞"].includes(lastUnit.role) &&
        lastUnit.tokenIds.length <= 2;
      const hasPunct = hasClauseBreakPunctBetweenIds(
        lastUnit.tokenIds,
        subIds,
        tokens
      );
      const isLongSubjectBeforeVerb =
        subRole === "V" &&
        bufferWords >= 4 &&
        coreBuffer.every((u) =>
          ["S", "Conj", "関係詞", "間接疑問", "M"].includes(u.role)
        ) &&
        coreBuffer.some((u) => u.role === "S");
      const isCoordConjBetweenLong =
        subRole === "Conj" &&
        /^(and|but|or|nor|yet|but\s+also|as\s+well\s+as)$/i.test(subText) &&
        bufferWords >= 4;

      if (
        !lastIsIntro &&
        ((hasPunct && bufferWords >= 3) ||
          isLongSubjectBeforeVerb ||
          isCoordConjBetweenLong)
      ) {
        flushCoreBuffer();
      }
    }

    coreBuffer.push({
      text: subText,
      role: subRole,
      displayRole: subDisplayRole,
      tokenIds: subIds
    });
  });

  flushCoreBuffer();

  if (children.length === 1) {
    if (Array.isArray(children[0].sub_chunks) && children[0].sub_chunks.length >= 2) {
      entry.sub_chunks = children[0].sub_chunks;
    }
    return entry;
  }

  if (children.length >= 2) {
    entry.sub_chunks = children;
  }
  return entry;
}

function buildTranslationChunkHierarchy(chunks, tokens = []) {
  if (!Array.isArray(chunks)) return [];
  const validTokenIds = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];

  const result = [];
  chunks.forEach((item) => {
    const node = buildTranslationNode(item, validTokenIds, tokens, 0);
    if (node) {
      result.push(node);
    }
  });
  return result;
}

function getTranslationRoleClass(role) {
  const r = String(role || "").trim();
  if (!r) return "role-M";
  if (r === "VC") return "role-VC";
  if (/^S(?:\s|\(|'|$)/.test(r)) return "role-S";
  if (/^V(?:\s|\(|'|$)/.test(r)) return "role-V";
  if (/^O(?:\s|\(|'|$)/.test(r)) return "role-O";
  if (/^C(?:\s|\(|'|$)/.test(r)) return "role-C";
  if (r.startsWith("強調部分")) return "role-強調部分";
  if (r.startsWith("同格")) return "role-同格";
  if (r === "Conj" || r === "接続詞") return "role-Conj";
  return "role-M";
}

function buildTranslationChunkTokenSpans(displayChunks, tokens) {
  if (!Array.isArray(displayChunks)) return [];
  const validTokenIds = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];
  return displayChunks
    .filter((item) => item && typeof item === "object" && !item.is_equal_sep)
    .map((item) => ({
      text: typeof item.text === "string" ? item.text.trim() : "",
      tokenIds: extractChunkTokenIdsFromTokens(item, validTokenIds)
    }))
    .filter((entry) => entry.text.length > 0);
}

function buildTranslationGroupStyleMap(displayChunks, tokens) {
  const styleMap = new Map();
  if (!Array.isArray(displayChunks)) return styleMap;
  const validTokenIds = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];

  function registerNode(node) {
    if (!node || typeof node !== "object" || node.is_equal_sep) return;
    const hasCoord = node.coord_group !== null && node.coord_group !== undefined;
    const hasAppos = node.appos_group !== null && node.appos_group !== undefined;
    if (hasCoord || hasAppos) {
      const ids = extractChunkTokenIdsFromTokens(node, validTokenIds);
      if (ids.length > 0) {
        const key = ids.join(",");
        const prev = styleMap.get(key) || { coordGroup: null, apposGroup: null };
        styleMap.set(key, {
          coordGroup: prev.coordGroup ?? (hasCoord ? node.coord_group : null),
          apposGroup: prev.apposGroup ?? (hasAppos ? node.appos_group : null)
        });
      }
    }
    if (Array.isArray(node.sub_chunks)) {
      node.sub_chunks.forEach(registerNode);
    }
  }

  displayChunks.forEach(registerNode);
  return styleMap;
}

function getTranslationGroupBorderClasses(hlIds, ctx) {
  if (!Array.isArray(hlIds) || hlIds.length === 0 || !ctx || !ctx.groupStyleByIds) {
    return "";
  }
  const styleInfo = ctx.groupStyleByIds.get(hlIds.join(","));
  if (!styleInfo) return "";
  const classes = [];
  const coordCls = getCoordBorderClass(styleInfo.coordGroup);
  if (coordCls) classes.push(coordCls);
  const apposCls = getApposBorderClass(styleInfo.apposGroup);
  if (apposCls) classes.push(apposCls);
  return classes.join(" ");
}

function resolveTranslationChunkTokenIds(
  item,
  idx,
  totalItems,
  ctx,
  tokenCursorRef,
  isTopLevel = true
) {
  if (item && Array.isArray(item.token_ids) && item.token_ids.length > 0) {
    const directIds = item.token_ids
      .filter((n) => Number.isInteger(n) && n >= 0)
      .sort((a, b) => a - b);
    if (directIds.length > 0) {
      return Array.from(new Set(directIds));
    }
  }

  if (!ctx) return [];
  const spans = Array.isArray(ctx.chunkTokenSpans) ? ctx.chunkTokenSpans : [];
  const itemWords = String((item && item.english) || "")
    .split(/\s+/)
    .map(normalizeTranslationWord)
    .filter(Boolean);

  if (
    isTopLevel &&
    spans.length === totalItems &&
    spans[idx] &&
    spans[idx].tokenIds.length > 0
  ) {
    return spans[idx].tokenIds;
  }

  const validTokens = Array.isArray(ctx.validTokens) ? ctx.validTokens : [];
  if (itemWords.length > 0 && validTokens.length > 0) {
    const normTokens = validTokens.map((t) => normalizeTranslationWord(t.text));
    const searchStarts = [tokenCursorRef.pos, 0];
    for (const startFrom of searchStarts) {
      const limit = normTokens.length - itemWords.length;
      for (let i = startFrom; i <= limit; i++) {
        let matched = true;
        for (let k = 0; k < itemWords.length; k++) {
          if (normTokens[i + k] !== itemWords[k]) {
            matched = false;
            break;
          }
        }
        if (matched) {
          tokenCursorRef.pos = i + itemWords.length;
          return validTokens.slice(i, i + itemWords.length).map((t) => t.id);
        }
      }
    }
  }

  if (isTopLevel && spans[idx] && spans[idx].tokenIds.length > 0) {
    return spans[idx].tokenIds;
  }
  return [];
}

function isTranslationOpeningPunctToken(tok, quoteState) {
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

function buildTranslationPunctContext(tokens) {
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
    const isOpen = isTranslationOpeningPunctToken(tok, quoteState);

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

function formatTranslationSpaceBeforePunct(prevChar, punctText) {
  if (/^[—–―]|^--$/.test(punctText)) {
    return prevChar && !/\s/.test(prevChar) ? ` ${punctText}` : punctText;
  }
  return punctText;
}

function formatTranslationSpaceAfterOpeningPunct(punctText, nextChar) {
  if (/^[—–―]|^--$/.test(punctText)) {
    return nextChar && !/\s/.test(nextChar) ? `${punctText} ` : punctText;
  }
  return punctText;
}

function findTranslationTokenMatchInText(text, lowerText, tokText, startPos, nextTokText = "") {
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

function decorateTranslationEnglishWithPunct(rawText, tokenIds, punctContext) {
  let result = String(rawText || "");
  if (
    !result ||
    !Array.isArray(tokenIds) ||
    tokenIds.length === 0 ||
    !punctContext ||
    !punctContext.punctMap ||
    punctContext.punctMap.size === 0
  ) {
    return result;
  }

  const { validTokenById, punctMap } = punctContext;
  if (!tokenIds.some((id) => punctMap.has(id))) {
    return result;
  }

  let cursor = 0;
  for (let i = 0; i < tokenIds.length; i++) {
    const tokId = tokenIds[i];
    const tok = validTokenById ? validTokenById.get(tokId) : null;
    const entry = punctMap.get(tokId);
    if (!tok || !tok.text) continue;

    const nextTok =
      i + 1 < tokenIds.length && validTokenById
        ? validTokenById.get(tokenIds[i + 1])
        : null;
    const lowerResult = result.toLowerCase();
    const pos = findTranslationTokenMatchInText(
      result,
      lowerResult,
      tok.text,
      cursor,
      nextTok ? nextTok.text : ""
    );

    if (pos === -1) {
      if (entry && i === 0 && entry.before.length > 0) {
        let checkEnd = 0;
        for (let bi = entry.before.length - 1; bi >= 0; bi--) {
          const p = entry.before[bi];
          const trimmedStart = result.replace(/^\s+/, "");
          if (!trimmedStart.startsWith(p)) {
            const ins = formatTranslationSpaceAfterOpeningPunct(p, result[checkEnd] || "");
            result = ins + result;
          }
        }
      }
      if (entry && i === tokenIds.length - 1 && entry.after.length > 0) {
        for (let ai = 0; ai < entry.after.length; ai++) {
          const p = entry.after[ai];
          const trimmedEnd = result.replace(/\s+$/, "");
          if (!trimmedEnd.endsWith(p)) {
            const prevCh = trimmedEnd.length > 0 ? trimmedEnd[trimmedEnd.length - 1] : "";
            const ins = formatTranslationSpaceBeforePunct(prevCh, p);
            result = trimmedEnd + ins;
          }
        }
      }
      continue;
    }

    let tokStart = pos;
    let tokEnd = pos + tok.text.length;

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
          const ins = formatTranslationSpaceAfterOpeningPunct(p, nextCh);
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
          const ins = formatTranslationSpaceBeforePunct(prevCh, p);
          result = result.slice(0, afterCursor) + ins + result.slice(afterCursor);
          afterCursor += ins.length;
        }
      }
    }

    cursor = afterCursor;
  }

  return result;
}

export function initTranslationPanel({
  apiBaseUrl = "",
  modeBadge = null,
  modelBadge = null,
  toggleBtn = null,
  translateBtn = null,
  errorEl = null,
  loadingEl = null,
  bodyEl = null,
  chunksEl = null,
  literalEl = null,
  naturalEl = null,
  getAuthToken = () => "",
  getConfiguredModel = () => "",
  getAnalysisState = () => ({}),
  onAuthError = () => {},
  onServerOnline = () => {},
  onRendered = () => {},
  onReset = () => {},
  onPrepare = () => {}
} = {}) {
  let currentTranslationContext = null;
  let translationAbortController = null;
  let isTranslationCollapsedByUser = false;
  const translationCache = new Map();

  function abortActiveTranslation() {
    if (translationAbortController) {
      translationAbortController.abort();
      translationAbortController = null;
    }
  }

  function showTranslationError(msg) {
    if (!errorEl) return;
    errorEl.textContent = msg;
    errorEl.classList.remove("hidden");
  }

  function clearTranslationError() {
    if (!errorEl) return;
    errorEl.textContent = "";
    errorEl.classList.add("hidden");
  }

  function setTranslationCollapsed(collapsed, options = {}) {
    const nextCollapsed = Boolean(collapsed);
    if (options && options.updateUserPref) {
      isTranslationCollapsedByUser = nextCollapsed;
    }
    if (bodyEl) {
      bodyEl.classList.toggle("is-collapsed", nextCollapsed);
      bodyEl.setAttribute("aria-hidden", String(nextCollapsed));
    }
    if (toggleBtn) {
      toggleBtn.textContent = nextCollapsed ? "開く" : "閉じる";
      toggleBtn.setAttribute("aria-expanded", String(!nextCollapsed));
    }
  }

  function syncTranslationModelBadge(usedModel = "") {
    if (!modelBadge) return;
    const configured = String(getConfiguredModel() || "").trim();
    const resolvedModel =
      (typeof usedModel === "string" ? usedModel.trim() : "") ||
      configured ||
      "";
    if (resolvedModel) {
      modelBadge.textContent = resolvedModel;
      modelBadge.classList.remove("hidden");
    } else {
      modelBadge.textContent = "";
      modelBadge.classList.add("hidden");
    }
  }

  function resetTranslationView() {
    abortActiveTranslation();
    currentTranslationContext = null;
    isTranslationCollapsedByUser = false;
    onReset();
    clearTranslationError();
    if (loadingEl) loadingEl.classList.add("hidden");
    if (bodyEl) bodyEl.classList.add("hidden");
    setTranslationCollapsed(false);
    if (toggleBtn) toggleBtn.classList.add("hidden");
    if (chunksEl) chunksEl.innerHTML = "";
    if (literalEl) literalEl.textContent = "";
    if (naturalEl) naturalEl.textContent = "";
    if (modeBadge) {
      modeBadge.textContent = "";
      modeBadge.classList.add("hidden");
    }
    syncTranslationModelBadge();
    if (translateBtn) {
      translateBtn.disabled = false;
      translateBtn.textContent = "日本語訳を表示";
    }
  }

  function buildTranslationChunkNode(
    item,
    idx,
    totalAtLevel,
    depth,
    idxPath,
    tokenCursorRef,
    punctContext
  ) {
    const subChunks = Array.isArray(item.sub_chunks) ? item.sub_chunks : [];
    const cursorBeforeGroup = tokenCursorRef.pos;
    let hlIds = resolveTranslationChunkTokenIds(
      item,
      idx,
      totalAtLevel,
      currentTranslationContext,
      tokenCursorRef,
      depth === 0
    );

    if (subChunks.length > 0) {
      tokenCursorRef.pos = cursorBeforeGroup;
      const groupEl = document.createElement("div");
      groupEl.className = `translation-chunk-group${depth > 0 ? " is-nested-group" : ""} ${getTranslationRoleClass(item.role)}`;

      const head = document.createElement("div");
      head.className = "translation-chunk-group-head";

      const roleSpan = document.createElement("span");
      roleSpan.className = "translation-chunk-role";
      roleSpan.textContent = formatRoleDisplayName(item.role || "M");
      head.appendChild(roleSpan);

      const subWrap = document.createElement("div");
      subWrap.className = "translation-sub-chunks";

      const childIdSet = new Set();

      subChunks.forEach((subItem, subIdx) => {
        if (subIdx > 0) {
          const subSlash = document.createElement("span");
          subSlash.className = "translation-sub-slash";
          subSlash.setAttribute("aria-hidden", "true");
          subSlash.textContent = "/";
          subWrap.appendChild(subSlash);
        }
        const childNode = buildTranslationChunkNode(
          subItem,
          subIdx,
          subChunks.length,
          depth + 1,
          `${idxPath}.${subIdx}`,
          tokenCursorRef,
          punctContext
        );
        subWrap.appendChild(childNode.el);
        if (Array.isArray(childNode.hlIds)) {
          childNode.hlIds.forEach((id) => childIdSet.add(id));
        }
      });

      if (hlIds.length === 0 && childIdSet.size > 0) {
        hlIds = Array.from(childIdSet).sort((a, b) => a - b);
      }

      const groupBorderCls = getTranslationGroupBorderClasses(
        hlIds,
        currentTranslationContext
      );
      if (groupBorderCls) {
        groupEl.className += ` ${groupBorderCls}`;
      }

      if (hlIds.length > 0) {
        groupEl.classList.add("translation-hl-item");
        groupEl.dataset.hlIds = hlIds.join(",");
        groupEl.dataset.hlKind = "translation-group";
        groupEl.dataset.hlIdx = idxPath;
        groupEl.setAttribute("role", "button");
        groupEl.setAttribute("tabindex", "0");
      }

      groupEl.appendChild(head);
      groupEl.appendChild(subWrap);

      return {
        el: groupEl,
        hlIds
      };
    }

    const box = document.createElement("div");
    const itemBorderCls = getTranslationGroupBorderClasses(
      hlIds,
      currentTranslationContext
    );
    box.className = `translation-chunk-item ${getTranslationRoleClass(item.role)}${itemBorderCls ? ` ${itemBorderCls}` : ""}`;

    if (hlIds.length > 0) {
      box.classList.add("translation-hl-item");
      box.dataset.hlIds = hlIds.join(",");
      box.dataset.hlKind = "translation";
      box.dataset.hlIdx = idxPath;
      box.setAttribute("role", "button");
      box.setAttribute("tabindex", "0");
    }

    const head = document.createElement("div");
    head.className = "translation-chunk-head";

    const roleSpan = document.createElement("span");
    roleSpan.className = "translation-chunk-role";
    roleSpan.textContent = formatRoleDisplayName(item.role || "M");

    const enSpan = document.createElement("span");
    enSpan.className = "translation-chunk-en";
    enSpan.textContent = decorateTranslationEnglishWithPunct(
      item.english || "",
      hlIds,
      punctContext
    );

    head.appendChild(roleSpan);
    head.appendChild(enSpan);

    const jaDiv = document.createElement("div");
    jaDiv.className = "translation-chunk-ja";
    jaDiv.textContent = item.japanese || "";

    box.appendChild(head);
    box.appendChild(jaDiv);

    return {
      el: box,
      hlIds
    };
  }

  function renderTranslationResult(data, options = {}) {
    if (!bodyEl || !chunksEl || !literalEl || !naturalEl) {
      return;
    }

    const collapsed = Boolean(options && options.collapsed);
    const punctContext =
      currentTranslationContext && currentTranslationContext.punctContext
        ? currentTranslationContext.punctContext
        : null;

    chunksEl.innerHTML = "";
    const chunkItems = Array.isArray(data.chunk_translations) ? data.chunk_translations : [];
    const tokenCursorRef = { pos: 0 };

    chunkItems.forEach((item, idx) => {
      if (idx > 0) {
        const slash = document.createElement("span");
        slash.className = "translation-chunk-slash";
        slash.setAttribute("aria-hidden", "true");
        slash.textContent = "/";
        chunksEl.appendChild(slash);
      }

      const builtNode = buildTranslationChunkNode(
        item,
        idx,
        chunkItems.length,
        0,
        String(idx),
        tokenCursorRef,
        punctContext
      );
      chunksEl.appendChild(builtNode.el);
    });

    literalEl.textContent = data.literal_translation || "";
    naturalEl.textContent = data.natural_translation || "";
    bodyEl.classList.remove("hidden");
    setTranslationCollapsed(collapsed);

    syncTranslationModelBadge(data.model);

    if (toggleBtn) {
      toggleBtn.classList.remove("hidden");
    }

    if (translateBtn) {
      translateBtn.disabled = false;
      translateBtn.textContent = "再翻訳";
    }

    onRendered();
  }

  function prepareTranslationForInterpretation(
    viewData,
    fullText,
    displayChunks,
    interpretationLabel = "",
    options = {}
  ) {
    abortActiveTranslation();
    clearTranslationError();
    if (loadingEl) loadingEl.classList.add("hidden");

    const preserveCollapsed = Boolean(options && options.preserveCollapsed);
    onPrepare({ preserveCollapsed });

    const tokens = Array.isArray(options && options.tokens) ? options.tokens : [];
    const validTokens = tokens.filter((t) => t && t.pos !== "PUNCT");
    const punctContext = buildTranslationPunctContext(tokens);
    const analysisState = getAnalysisState() || {};
    const isAiView = Boolean(analysisState.isAiView);
    const baseType = analysisState.baseType || "base";
    const baseOverrides = Array.isArray(analysisState.baseOverrides)
      ? analysisState.baseOverrides
      : [];
    const overrides = Array.isArray(analysisState.overrides)
      ? analysisState.overrides
      : [];
    const chunkOps = Array.isArray(analysisState.chunkOps)
      ? analysisState.chunkOps
      : [];

    const isManualView =
      !isAiView &&
      (baseOverrides.length > 0 || overrides.length > 0 || chunkOps.length > 0);
    const manualSig = isManualView
      ? [
        `manual:${baseType}`,
        baseOverrides
          .map(
            (o) =>
              `${o.token_id}>${o.head_id}${o.dep ? `:${o.dep}` : ""}${o.pos ? `@${o.pos}` : ""}${o.tag ? `#${o.tag}` : ""}`
          )
          .join(","),
        overrides
          .map(
            (o) =>
              `${o.token_id}>${o.head_id}${o.dep ? `:${o.dep}` : ""}${o.pos ? `@${o.pos}` : ""}${o.tag ? `#${o.tag}` : ""}`
          )
          .join(","),
        chunkOps
          .map(
            (op) =>
              `${op.op}:${op.start}-${op.end}${op.split_after !== undefined ? `@${op.split_after}` : ""}`
          )
          .join(",")
      ].join("|")
      : "";
    const interpKey = viewData.key || interpretationLabel || "default";
    const pattern = viewData.pattern || "";
    const baseTranslationKey = `${interpKey}::${pattern}`;
    const translationKey = isAiView
      ? `ai::${baseTranslationKey}`
      : (isManualView ? `${manualSig}::${baseTranslationKey}` : baseTranslationKey);
    const cacheKey = `${fullText}::${translationKey}`;

    currentTranslationContext = {
      cacheKey,
      translationKey,
      isAiView,
      isManualView,
      text: fullText,
      pattern,
      chunks: buildTranslationChunkHierarchy(displayChunks, tokens),
      chunkTokenSpans: buildTranslationChunkTokenSpans(displayChunks, tokens),
      groupStyleByIds: buildTranslationGroupStyleMap(displayChunks, tokens),
      validTokens,
      punctContext,
      interpretationLabel
    };

    if (modeBadge) {
      if (interpretationLabel) {
        modeBadge.textContent = interpretationLabel;
        modeBadge.classList.remove("hidden");
      } else {
        modeBadge.textContent = "";
        modeBadge.classList.add("hidden");
      }
    }

    const cached =
      translationCache.get(cacheKey) ||
      (!isAiView && !isManualView ? getHistoryTranslation(fullText, translationKey) : null);
    if (cached) {
      translationCache.set(cacheKey, cached);
      const shouldCollapse = preserveCollapsed ? isTranslationCollapsedByUser : true;
      isTranslationCollapsedByUser = shouldCollapse;
      renderTranslationResult(cached, {
        collapsed: shouldCollapse
      });
      return;
    }

    if (bodyEl) bodyEl.classList.add("hidden");
    setTranslationCollapsed(preserveCollapsed && isTranslationCollapsedByUser);
    if (toggleBtn) toggleBtn.classList.add("hidden");
    syncTranslationModelBadge();
    if (chunksEl) chunksEl.innerHTML = "";
    if (literalEl) literalEl.textContent = "";
    if (naturalEl) naturalEl.textContent = "";
    if (translateBtn) {
      translateBtn.disabled = false;
      translateBtn.textContent = "日本語訳を表示";
    }
  }

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      if (!bodyEl || bodyEl.classList.contains("hidden")) {
        return;
      }
      const willCollapse = !bodyEl.classList.contains("is-collapsed");
      isTranslationCollapsedByUser = willCollapse;
      setTranslationCollapsed(willCollapse);
    });
  }

  if (translateBtn) {
    translateBtn.addEventListener("click", async () => {
      const ctx = currentTranslationContext;
      if (!ctx) return;

      const token = getAuthToken();
      if (!token) {
        onAuthError();
        return;
      }

      abortActiveTranslation();
      const controller = new AbortController();
      translationAbortController = controller;

      isTranslationCollapsedByUser = false;
      clearTranslationError();
      if (bodyEl) bodyEl.classList.add("hidden");
      setTranslationCollapsed(false);
      if (toggleBtn) toggleBtn.classList.add("hidden");
      syncTranslationModelBadge();
      if (loadingEl) loadingEl.classList.remove("hidden");
      translateBtn.disabled = true;
      translateBtn.textContent = "翻訳中...";

      try {
        const response = await fetch(`${apiBaseUrl}/translate/english`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            text: ctx.text,
            pattern: ctx.pattern,
            chunks: ctx.chunks,
            interpretation_label: ctx.interpretationLabel
          }),
          signal: controller.signal
        });

        if (response.status === 401 || response.status === 403) {
          onAuthError();
          throw new Error("パスワードが正しくありません。再度入力してください。");
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            data.detail || `日本語訳の取得に失敗しました (Status: ${response.status})`
          );
        }

        onServerOnline();

        translationCache.set(ctx.cacheKey, data);
        if (!ctx.isAiView && !ctx.isManualView) {
          saveHistoryTranslation(ctx.text, ctx.translationKey, data);
        }

        if (currentTranslationContext && currentTranslationContext.cacheKey === ctx.cacheKey) {
          renderTranslationResult(data);
        }
      } catch (err) {
        if (err && err.name === "AbortError") {
          return;
        }
        if (currentTranslationContext && currentTranslationContext.cacheKey === ctx.cacheKey) {
          showTranslationError(
            err.message || "日本語訳の取得に失敗しました。通信状況を確認して再度お試しください。"
          );
          translateBtn.textContent = translationCache.has(ctx.cacheKey)
            ? "再翻訳"
            : "日本語訳を表示";
        }
      } finally {
        if (translationAbortController === controller) {
          translationAbortController = null;
          if (loadingEl) loadingEl.classList.add("hidden");
          translateBtn.disabled = false;
        }
      }
    });
  }

  return {
    abort: abortActiveTranslation,
    reset: resetTranslationView,
    prepare: prepareTranslationForInterpretation,
    setCollapsed: setTranslationCollapsed,
    hasTranslation: () => Boolean(bodyEl && !bodyEl.classList.contains("hidden")),
    isExpanded: () =>
      Boolean(
        bodyEl &&
        !bodyEl.classList.contains("hidden") &&
        !bodyEl.classList.contains("is-collapsed")
      ),
    syncModelBadgeIfHidden: () => {
      if (modelBadge && (!bodyEl || bodyEl.classList.contains("hidden"))) {
        syncTranslationModelBadge();
      }
    },
    clearCacheByPrefix: (prefix) => {
      for (const key of Array.from(translationCache.keys())) {
        if (key.startsWith(prefix)) {
          translationCache.delete(key);
        }
      }
    }
  };
}