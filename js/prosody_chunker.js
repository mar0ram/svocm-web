import {
  hasAdnominalModifierSubChunk,
  isCoordContainerRole,
  isToInfinitiveRole
} from "./chunk_logic.js";

const DEFAULT_OPTIONS = {
  maxGroupWords: 7,
  decomposeThresholdWords: 6,
  longModifierWords: 4
};

const CLAUSE_TYPE_BOUNDARY_REGEX =
  /節|分詞構文|付帯状況|挿入|同格|付加疑問|並列動詞句|並列節|動詞句/;

const MODIFIER_PHRASE_REGEX =
  /前置詞句|不定詞|分詞|動名詞|後置修飾/;

const SUBORDINATOR_LEAD_REGEX =
  /^(that|if|whether|because|although|though|even\s+though|while|whereas|when|whenever|where|wherever|since|unless|until|till|before|after|as|as\s+if|as\s+though|so\s+that|in\s+order\s+that|provided\s+that|assuming\s+that|once)$/i;

const COORD_CONJ_REGEX =
  /^(and|but|or|nor|yet|so|but\s+also|as\s+well\s+as)$/i;

const ATTACH_TO_NEXT_WORDS_REGEX =
  /^(that|which|who|whom|whose|where|when|why|what|if|whether|because|although|though|while|whereas|since|unless|until|before|after|as|than|and|but|or|nor|yet|so|both|either|neither|not\s+only|not\s+just|not\s+merely|not\s+simply|to|in|on|at|for|from|with|by|of|about|into|onto|over|under|through|during|between|among|against|without|within)$/i;

const TRAILING_PUNCT_REGEX = /^[,.;:!?)\]”’"']+$/;
const BOUNDARY_PUNCT_REGEX = /^[,;:—–―()[\]]$/;

function collectValidTokenIds(chunk, validTokenIdList) {
  if (!chunk || typeof chunk !== "object") return [];
  const hasRange = Number.isFinite(chunk.start) && Number.isFinite(chunk.end);
  if (hasRange) {
    if (Array.isArray(validTokenIdList) && validTokenIdList.length > 0) {
      return validTokenIdList.filter((id) => id >= chunk.start && id <= chunk.end);
    }
    const ids = [];
    for (let id = chunk.start; id <= chunk.end; id++) {
      ids.push(id);
    }
    return ids;
  }
  if (Array.isArray(chunk.sub_chunks) && chunk.sub_chunks.length > 0) {
    const idSet = new Set();
    chunk.sub_chunks.forEach((sc) => {
      collectValidTokenIds(sc, validTokenIdList).forEach((id) => idSet.add(id));
    });
    return Array.from(idSet).sort((a, b) => a - b);
  }
  return [];
}

function getPunctBetweenIds(prevEndId, nextStartId, tokens) {
  if (
    !Array.isArray(tokens) ||
    !Number.isFinite(prevEndId) ||
    !Number.isFinite(nextStartId) ||
    nextStartId <= prevEndId
  ) {
    return [];
  }
  return tokens
    .filter((t) => t.id > prevEndId && t.id < nextStartId && t.pos === "PUNCT")
    .map((t) => String(t.text || "").trim())
    .filter(Boolean);
}

function hasBoundaryPunctBetween(prevUnit, nextUnit, tokens) {
  if (!prevUnit || !nextUnit) return false;
  if (!prevUnit.tokenIds.length || !nextUnit.tokenIds.length) return false;
  const prevEnd = prevUnit.tokenIds[prevUnit.tokenIds.length - 1];
  const nextStart = nextUnit.tokenIds[0];
  const puncts = getPunctBetweenIds(prevEnd, nextStart, tokens);
  return puncts.some((p) => BOUNDARY_PUNCT_REGEX.test(p));
}

function isClauseLikeChunk(chunk) {
  if (!chunk) return false;
  if (isCoordContainerRole(chunk.role)) return true;
  const ct = String(chunk.clause_type || "");
  if (CLAUSE_TYPE_BOUNDARY_REGEX.test(ct)) return true;
  const disp = String(chunk.displayRoleLabel || "");
  if (/等位節|真主語|真目的語/.test(disp)) return true;
  return false;
}

function isModifierLikeUnit(unit) {
  if (!unit) return false;
  if (unit.role === "M" || unit.role === "前置詞" || unit.role === "分詞" || isToInfinitiveRole(unit.role)) {
    return true;
  }
  return MODIFIER_PHRASE_REGEX.test(String(unit.clauseType || ""));
}

function isLeadAttachOnlyUnit(unit) {
  if (!unit) return false;
  if (unit.wordCount > 2) return false;
  if (
    unit.role === "Conj" ||
    unit.role === "関係詞" ||
    unit.role === "間接疑問" ||
    unit.role === "前置詞"
  ) {
    return true;
  }
  const cleanText = String(unit.text || "").trim().toLowerCase();
  if (ATTACH_TO_NEXT_WORDS_REGEX.test(cleanText)) {
    return true;
  }
  return false;
}

function isCoordConjUnit(unit) {
  if (!unit || unit.role !== "Conj") return false;
  const cleanText = String(unit.text || "").trim().toLowerCase();
  return COORD_CONJ_REGEX.test(cleanText);
}

function isSubordinatorStartUnit(unit) {
  if (!unit) return false;
  if (unit.role === "関係詞" || unit.role === "間接疑問") return true;
  if (unit.role === "Conj") {
    const cleanText = String(unit.text || "").trim().toLowerCase();
    return SUBORDINATOR_LEAD_REGEX.test(cleanText);
  }
  return false;
}

function isShortPronounOrDetSubject(unit) {
  if (!unit || unit.role !== "S" || unit.wordCount > 2) return false;
  return !unit.clauseType && !unit.isDecomposed;
}

function isPureSimpleAdverbOrShortArg(unit) {
  if (!unit || unit.wordCount > 2) return false;
  if (unit.clauseType || unit.isDecomposed) return false;
  return ["O", "C", "C / M", "M", "V"].includes(unit.role);
}

function shouldDecomposeChunk(chunk, tokenIds, tokens, opts) {
  if (!chunk || !Array.isArray(chunk.sub_chunks) || chunk.sub_chunks.length < 2) {
    return false;
  }
  const wordCount = tokenIds.length;
  if (wordCount <= 3) return false;

  // 一定語数を超える入れ子チャンクは内部の塊へ展開して再構成する
  if (wordCount > opts.decomposeThresholdWords) {
    return true;
  }

  // 並列述部・並列節・等位節で5語以上なら内部展開する
  if (
    wordCount >= 5 &&
    (isCoordContainerRole(chunk.role) || /等位節|並列動詞句|並列節/.test(String(chunk.clause_type || "")))
  ) {
    return true;
  }

  // 内部にさらに節・独立修飾構造（入れ子）やカンマがあり、かつ5語以上なら展開する
  if (wordCount >= 5) {
    const hasNestedClauseChild = chunk.sub_chunks.some(
      (sc) =>
        sc &&
        !sc.is_equal_sep &&
        ((Array.isArray(sc.sub_chunks) && sc.sub_chunks.length > 0 && isClauseLikeChunk(sc)) ||
          CLAUSE_TYPE_BOUNDARY_REGEX.test(String(sc.clause_type || "")))
    );
    if (hasNestedClauseChild) {
      return true;
    }

    const validSubs = chunk.sub_chunks.filter((sc) => sc && !sc.is_equal_sep);
    for (let i = 1; i < validSubs.length; i++) {
      const prevEnd = validSubs[i - 1].end;
      const nextStart = validSubs[i].start;
      const puncts = getPunctBetweenIds(prevEnd, nextStart, tokens);
      if (puncts.some((p) => BOUNDARY_PUNCT_REGEX.test(p))) {
        return true;
      }
    }
  }

  return false;
}

function createAtomicUnit(chunk, tokenIds, topChunkIndex) {
  return {
    type: "atomic",
    text: String(chunk.text || "").trim(),
    role: String(chunk.role || ""),
    clauseType: String(chunk.clause_type || ""),
    displayRoleLabel: String(chunk.displayRoleLabel || ""),
    coordGroup: chunk.coord_group ?? null,
    isAdnominal: hasAdnominalModifierSubChunk(chunk),
    isClauseLike: isClauseLikeChunk(chunk),
    isDecomposed: false,
    tokenIds,
    wordCount: tokenIds.length,
    topChunkIndices: [topChunkIndex]
  };
}

function createGroupFromUnits(units) {
  const idSet = new Set();
  const topIdxSet = new Set();
  const roles = [];
  const clauseTypes = [];

  units.forEach((u) => {
    (u.tokenIds || []).forEach((id) => idSet.add(id));
    (u.topChunkIndices || []).forEach((idx) => topIdxSet.add(idx));
    if (u.role) roles.push(u.role);
    if (u.clauseType) clauseTypes.push(u.clauseType);
    if (Array.isArray(u.roles)) roles.push(...u.roles);
    if (Array.isArray(u.clauseTypes)) clauseTypes.push(...u.clauseTypes);
  });

  const tokenIds = Array.from(idSet).sort((a, b) => a - b);
  return {
    tokenIds,
    wordCount: tokenIds.length,
    topChunkIndices: Array.from(topIdxSet).sort((a, b) => a - b),
    roles: Array.from(new Set(roles)),
    clauseTypes: Array.from(new Set(clauseTypes)),
    units: units.slice(),
    firstUnit: units[0] || null,
    lastUnit: units[units.length - 1] || null
  };
}

function shouldBreakBetween(bufferUnits, nextUnit, remainingUnits, tokens, opts) {
  if (bufferUnits.length === 0) return false;

  const prevUnit = bufferUnits[bufferUnits.length - 1];
  const bufferWords = bufferUnits.reduce((sum, u) => sum + u.wordCount, 0);
  const nextWords = nextUnit.wordCount;
  const combinedWords = bufferWords + nextWords;

  // 1. 接続詞・関係詞・前置詞・節導入語の直後は絶対に切り離さない
  if (isLeadAttachOnlyUnit(prevUnit)) {
    return false;
  }

  // 2. 句読点（カンマ・セミコロン・コロン・ダッシュ等）がある場合は原則として区切る
  //    ただし短い並列列挙（例: apples, oranges, and bananas）は1塊に保つ
  const hasPunct = hasBoundaryPunctBetween(prevUnit, nextUnit, tokens);
  if (hasPunct) {
    const sameCoordShortList =
      prevUnit.coordGroup != null &&
      nextUnit.coordGroup != null &&
      prevUnit.coordGroup === nextUnit.coordGroup &&
      combinedWords <= opts.maxGroupWords &&
      !prevUnit.isClauseLike &&
      !nextUnit.isClauseLike;
    if (!sameCoordShortList) {
      return true;
    }
  }

  // 3. 従属接続詞・関係詞・間接疑問の開始は新しい節の始まりなので区切る
  //    （ただしバッファが1語かつ同じ節の先頭マーカーなら結合）
  if (isSubordinatorStartUnit(nextUnit) && bufferWords >= 2) {
    return true;
  }

  // 4. 次のユニットが独立した節（名詞節・関係詞節・副詞節・分詞構文・同格節など）の塊
  if (nextUnit.isClauseLike) {
    if (nextWords >= 3 && bufferWords >= 2) {
      return true;
    }
    if (combinedWords > opts.decomposeThresholdWords && bufferWords >= 2) {
      return true;
    }
  }

  // 5. 次のユニットが長い修飾句（前置詞句・不定詞句・分詞句など）
  if (isModifierLikeUnit(nextUnit)) {
    if (nextWords >= opts.longModifierWords && bufferWords >= 2) {
      return true;
    }
    if (combinedWords > opts.maxGroupWords && bufferWords >= 2) {
      return true;
    }
  }

  // 6. 長い主語（3語以上、または節・動名詞・不定詞の主語）の直後に述語動詞Vが来る場合はSとVの間で区切る
  if (
    prevUnit.role === "S" &&
    nextUnit.role === "V" &&
    (bufferWords >= 3 || prevUnit.isClauseLike || prevUnit.isAdnominal)
  ) {
    const restWords = remainingUnits.reduce((sum, u) => sum + u.wordCount, 0);
    if (restWords >= 3) {
      return true;
    }
  }

  // 7. 等位接続詞（and / but / or / yet / so など）の直前での区切り判定
  if (isCoordConjUnit(nextUnit)) {
    const afterConj = remainingUnits.length > 1 ? remainingUnits[1] : null;
    const afterWords = afterConj ? afterConj.wordCount : 0;
    const afterIsVerbOrClause = Boolean(
      afterConj && (afterConj.role === "V" || afterConj.isClauseLike || afterWords >= 3)
    );
    if (
      bufferWords >= 3 &&
      (afterIsVerbOrClause || bufferWords + nextWords + afterWords > opts.maxGroupWords)
    ) {
      return true;
    }
  }

  // 8. 語数上限チェック（動詞直後の1〜2語の短い目的語・補語・副詞は動詞と引き裂かない）
  if (combinedWords > opts.maxGroupWords) {
    if (
      prevUnit.role === "V" &&
      isPureSimpleAdverbOrShortArg(nextUnit) &&
      combinedWords <= opts.maxGroupWords + 2
    ) {
      return false;
    }
    if (bufferWords >= 2) {
      return true;
    }
  }

  // 9. 先行詞＋関係詞節を展開した直後の境界（先行詞が2語以上で次が関係詞節・後置修飾なら区切る）
  if (prevUnit.isAdnominal && isModifierLikeUnit(nextUnit) && nextWords >= 3) {
    return true;
  }

  // 10. 短い主語(S)直後に動詞(V)が続く場合は結合を維持
  if (isShortPronounOrDetSubject(prevUnit) && nextUnit.role === "V") {
    return false;
  }

  return false;
}

function groupMixedEntries(entries, tokens, opts) {
  const groups = [];
  let buffer = [];

  function flushBuffer() {
    if (buffer.length > 0) {
      groups.push(createGroupFromUnits(buffer));
      buffer = [];
    }
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];

    // すでに再帰的に複数グループへ分解済みのチャンクが来た場合
    if (entry.type === "groupList") {
      const subGroups = entry.groups;
      if (subGroups.length === 0) continue;

      // バッファが「接続詞・関係詞・前置詞」等の導入語だけなら、展開された先頭グループへ自然に結合する
      if (
        buffer.length > 0 &&
        buffer.every((u) => isLeadAttachOnlyUnit(u)) &&
        !hasBoundaryPunctBetween(buffer[buffer.length - 1], subGroups[0].firstUnit, tokens)
      ) {
        const mergedFirst = createGroupFromUnits([...buffer, ...subGroups[0].units]);
        buffer = [];
        groups.push(mergedFirst);
        for (let k = 1; k < subGroups.length; k++) {
          groups.push(subGroups[k]);
        }
        continue;
      }

      flushBuffer();
      subGroups.forEach((g) => groups.push(g));
      continue;
    }

    // 原子ユニット（またはコンパクト句）
    const remainingAtomic = [];
    for (let j = i; j < entries.length; j++) {
      if (entries[j].type === "atomic") {
        remainingAtomic.push(entries[j]);
      } else if (entries[j].type === "groupList" && entries[j].groups.length > 0) {
        remainingAtomic.push({
          wordCount: entries[j].groups[0].wordCount,
          role: entries[j].groups[0].roles[0] || "",
          isClauseLike: true
        });
        break;
      }
    }

    if (shouldBreakBetween(buffer, entry, remainingAtomic, tokens, opts)) {
      flushBuffer();
    }
    buffer.push(entry);
  }

  flushBuffer();
  return groups;
}

function decomposeChunkList(chunkList, validTokenIdList, tokens, opts, inheritedTopIdx = null) {
  const entries = [];
  const nonSepChunks = Array.isArray(chunkList)
    ? chunkList.filter((item) => item && typeof item === "object" && !item.is_equal_sep)
    : [];

  nonSepChunks.forEach((chunk, idx) => {
    const topIdx = inheritedTopIdx !== null ? inheritedTopIdx : idx;
    const tokenIds = collectValidTokenIds(chunk, validTokenIdList);
    if (tokenIds.length === 0) return;

    if (shouldDecomposeChunk(chunk, tokenIds, tokens, opts)) {
      const childGroups = decomposeChunkList(
        chunk.sub_chunks,
        validTokenIdList,
        tokens,
        opts,
        topIdx
      );
      if (childGroups.length > 1) {
        entries.push({
          type: "groupList",
          groups: childGroups
        });
        return;
      }
      if (childGroups.length === 1) {
        const single = createAtomicUnit(chunk, tokenIds, topIdx);
        single.isDecomposed = true;
        entries.push(single);
        return;
      }
    }

    entries.push(createAtomicUnit(chunk, tokenIds, topIdx));
  });

  return groupMixedEntries(entries, tokens, opts);
}

function mergeTinyOrphanGroups(groups, tokens, opts) {
  if (groups.length <= 1) return groups;

  const merged = [];
  for (let i = 0; i < groups.length; i++) {
    const curr = groups[i];
    const next = i + 1 < groups.length ? groups[i + 1] : null;
    const prev = merged.length > 0 ? merged[merged.length - 1] : null;

    const currIsLeadOnly =
      curr.units.length > 0 && curr.units.every((u) => isLeadAttachOnlyUnit(u));

    // 導入語（接続詞・関係詞・前置詞等）だけの孤立グループは次のグループへ吸収（カンマ境界を除く）
    if (
      currIsLeadOnly &&
      next &&
      !hasBoundaryPunctBetween(curr.lastUnit, next.firstUnit, tokens)
    ) {
      groups[i + 1] = createGroupFromUnits([...curr.units, ...next.units]);
      continue;
    }

    // 1語だけの孤立グループ（カンマ境界でない場合）を隣接する短いグループへ吸収
    if (curr.wordCount === 1) {
      const hasPunctBefore = prev
        ? hasBoundaryPunctBetween(prev.lastUnit, curr.firstUnit, tokens)
        : false;
      const hasPunctAfter = next
        ? hasBoundaryPunctBetween(curr.lastUnit, next.firstUnit, tokens)
        : false;

      if (!hasPunctBefore && prev && prev.wordCount + 1 <= opts.maxGroupWords + 1) {
        merged[merged.length - 1] = createGroupFromUnits([...prev.units, ...curr.units]);
        continue;
      }
      if (!hasPunctAfter && next && next.wordCount + 1 <= opts.maxGroupWords + 1) {
        groups[i + 1] = createGroupFromUnits([...curr.units, ...next.units]);
        continue;
      }
    }

    merged.push(curr);
  }

  return merged;
}

function buildTextAndWordSpans(tokenIds, tokens, fallbackText = "") {
  if (!Array.isArray(tokenIds) || tokenIds.length === 0) {
    const clean = String(fallbackText || "").trim();
    return { text: clean, words: [] };
  }

  if (!Array.isArray(tokens) || tokens.length === 0) {
    const clean = String(fallbackText || "").trim();
    return { text: clean, words: [] };
  }

  const startId = tokenIds[0];
  const endId = tokenIds[tokenIds.length - 1];
  const tokenIdSet = new Set(tokenIds);

  const startPos = tokens.findIndex((t) => t.id === startId);
  const endPos = tokens.findIndex((t) => t.id === endId);
  if (startPos === -1 || endPos === -1 || endPos < startPos) {
    const clean = String(fallbackText || "").trim();
    return { text: clean, words: [] };
  }

  // グループ末尾の直後に付く句読点（. , ? ! ; : 等）も自然な抑揚のためテキストに含める
  let sliceEndPos = endPos;
  while (
    sliceEndPos + 1 < tokens.length &&
    tokens[sliceEndPos + 1].pos === "PUNCT" &&
    TRAILING_PUNCT_REGEX.test(String(tokens[sliceEndPos + 1].text || "").trim())
  ) {
    sliceEndPos += 1;
  }

  const spanTokens = tokens.slice(startPos, sliceEndPos + 1);
  let text = "";
  let inDoubleQuote = false;
  const words = [];

  spanTokens.forEach((t, idx) => {
    const curr = String(t.text || "");
    const prev = idx > 0 ? String(spanTokens[idx - 1].text || "") : "";
    if (idx > 0) {
      const isClosingDoubleQuote = curr === '"' && inDoubleQuote;
      const isAfterOpeningDoubleQuote = prev === '"' && inDoubleQuote;
      const noSpaceBeforeCurr =
        /^[,.;:!?)}\]”’''%]$/.test(curr) ||
        /^(n['’]t|['’]s|['’]re|['’]ve|['’]ll|['’]d|['’]m|['’])$/i.test(curr) ||
        curr === "-" ||
        isClosingDoubleQuote;
      const noSpaceAfterPrev =
        /^[(\[{“‘``$¥€£]$/.test(prev) ||
        prev === "-" ||
        isAfterOpeningDoubleQuote;
      if (!noSpaceBeforeCurr && !noSpaceAfterPrev) {
        text += " ";
      }
    }

    const charStart = text.length;
    text += curr;
    const charEnd = text.length;

    if (tokenIdSet.has(t.id)) {
      words.push({
        id: t.id,
        text: curr,
        charStart,
        charEnd
      });
    }

    if (curr === '"') {
      inDoubleQuote = !inDoubleQuote;
    }
  });

  return { text: text.trim(), words };
}

export function buildProsodyChunks(displayChunks, tokens = [], options = {}) {
  if (!Array.isArray(displayChunks) || displayChunks.length === 0) {
    return [];
  }

  const opts = { ...DEFAULT_OPTIONS, ...(options || {}) };
  const validTokenIdList = Array.isArray(tokens)
    ? tokens.filter((t) => t && t.pos !== "PUNCT").map((t) => t.id)
    : [];

  let groups = decomposeChunkList(displayChunks, validTokenIdList, tokens, opts, null);
  groups = mergeTinyOrphanGroups(groups, tokens, opts);

  const seenTokenIds = new Set();
  const result = [];

  groups.forEach((grp) => {
    const uniqueIds = grp.tokenIds.filter((id) => !seenTokenIds.has(id));
    if (uniqueIds.length === 0) return;
    uniqueIds.forEach((id) => seenTokenIds.add(id));

    const fallbackText = grp.units
      .map((u) => u.text)
      .filter(Boolean)
      .join(" ");
    const { text, words } = buildTextAndWordSpans(uniqueIds, tokens, fallbackText);
    if (!/[A-Za-z0-9]/.test(text)) return;

    result.push({
      index: result.length,
      text,
      tokenIds: uniqueIds,
      topChunkIndices: grp.topChunkIndices,
      words,
      roles: grp.roles,
      clauseTypes: grp.clauseTypes
    });
  });

  return result;
}