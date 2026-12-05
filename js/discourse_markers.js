export const DISCOURSE_CATEGORIES = {
    contrast: {
        key: "contrast",
        label: "逆接・対比",
        className: "dm-contrast"
    },
    cause: {
        key: "cause",
        label: "因果・理由",
        className: "dm-cause"
    },
    example: {
        key: "example",
        label: "例示",
        className: "dm-example"
    },
    addition: {
        key: "addition",
        label: "追加・類似",
        className: "dm-addition"
    },
    summary: {
        key: "summary",
        label: "換言・要約",
        className: "dm-summary"
    }
};

// condition:
//   "always"      : 語境界が一致すれば常に検出（明確な論理マーカー）
//   "clause_edge" : 文頭 / カンマ・セミコロン・ダッシュ直後、または直後にカンマがある場合のみ検出
//   "start_comma" : 文頭（またはセミコロン直後）かつ直後にカンマがある場合のみ検出
//   "that_is"     : 文頭 / 区切り記号直後 かつ 直後にカンマがある場合のみ検出（関係代名詞の誤検出防止）
const FIXED_MARKER_RULES = [
    // 逆接・対比（contrast）
    { phrase: "on the other hand", category: "contrast", condition: "always" },
    { phrase: "on the one hand", category: "contrast", condition: "always" },
    { phrase: "on the contrary", category: "contrast", condition: "always" },
    { phrase: "despite the fact that", category: "contrast", condition: "always" },
    { phrase: "in spite of the fact that", category: "contrast", condition: "always" },
    { phrase: "in contrast to", category: "contrast", condition: "always" },
    { phrase: "in contrast with", category: "contrast", condition: "always" },
    { phrase: "by contrast", category: "contrast", condition: "always" },
    { phrase: "in contrast", category: "contrast", condition: "always" },
    { phrase: "in spite of", category: "contrast", condition: "always" },
    { phrase: "at the same time", category: "contrast", condition: "clause_edge" },
    { phrase: "even though", category: "contrast", condition: "always" },
    { phrase: "even so", category: "contrast", condition: "clause_edge" },
    { phrase: "even if", category: "contrast", condition: "always" },
    { phrase: "instead of", category: "contrast", condition: "always" },
    { phrase: "nevertheless", category: "contrast", condition: "always" },
    { phrase: "nonetheless", category: "contrast", condition: "always" },
    { phrase: "alternatively", category: "contrast", condition: "clause_edge" },
    { phrase: "conversely", category: "contrast", condition: "clause_edge" },
    { phrase: "otherwise", category: "contrast", condition: "clause_edge" },
    { phrase: "however", category: "contrast", condition: "always" },
    { phrase: "although", category: "contrast", condition: "always" },
    { phrase: "whereas", category: "contrast", condition: "always" },
    { phrase: "despite", category: "contrast", condition: "always" },
    { phrase: "instead", category: "contrast", condition: "clause_edge" },
    { phrase: "though", category: "contrast", condition: "always" },
    { phrase: "still", category: "contrast", condition: "start_comma" },

    // 因果・理由・結論（cause）
    { phrase: "as a consequence of", category: "cause", condition: "always" },
    { phrase: "as a consequence", category: "cause", condition: "always" },
    { phrase: "as a result of", category: "cause", condition: "always" },
    { phrase: "as a result", category: "cause", condition: "always" },
    { phrase: "in consequence of", category: "cause", condition: "always" },
    { phrase: "in consequence", category: "cause", condition: "always" },
    { phrase: "for this reason", category: "cause", condition: "always" },
    { phrase: "for that reason", category: "cause", condition: "always" },
    { phrase: "for these reasons", category: "cause", condition: "always" },
    { phrase: "on account of", category: "cause", condition: "always" },
    { phrase: "because of", category: "cause", condition: "always" },
    { phrase: "owing to", category: "cause", condition: "always" },
    { phrase: "due to", category: "cause", condition: "always" },
    { phrase: "thanks to", category: "cause", condition: "always" },
    { phrase: "consequently", category: "cause", condition: "always" },
    { phrase: "accordingly", category: "cause", condition: "clause_edge" },
    { phrase: "therefore", category: "cause", condition: "always" },
    { phrase: "because", category: "cause", condition: "always" },
    { phrase: "hence", category: "cause", condition: "always" },
    { phrase: "thus", category: "cause", condition: "always" },

    // 例示・具体化（example）
    { phrase: "for example", category: "example", condition: "always" },
    { phrase: "for instance", category: "example", condition: "always" },
    { phrase: "in particular", category: "example", condition: "always" },
    { phrase: "such as", category: "example", condition: "always" },
    { phrase: "to illustrate", category: "example", condition: "clause_edge" },
    { phrase: "specifically", category: "example", condition: "clause_edge" },
    { phrase: "particularly", category: "example", condition: "start_comma" },
    { phrase: "namely", category: "example", condition: "always" },

    // 追加・列挙・類似（addition）
    { phrase: "by the same token", category: "addition", condition: "always" },
    { phrase: "in the first place", category: "addition", condition: "always" },
    { phrase: "in addition to", category: "addition", condition: "always" },
    { phrase: "on top of that", category: "addition", condition: "always" },
    { phrase: "what is more", category: "addition", condition: "always" },
    { phrase: "first of all", category: "addition", condition: "always" },
    { phrase: "to begin with", category: "addition", condition: "clause_edge" },
    { phrase: "in addition", category: "addition", condition: "always" },
    { phrase: "as well as", category: "addition", condition: "always" },
    { phrase: "not only", category: "addition", condition: "always" },
    { phrase: "but also", category: "addition", condition: "always" },
    { phrase: "furthermore", category: "addition", condition: "always" },
    { phrase: "additionally", category: "addition", condition: "always" },
    { phrase: "moreover", category: "addition", condition: "always" },
    { phrase: "similarly", category: "addition", condition: "clause_edge" },
    { phrase: "likewise", category: "addition", condition: "clause_edge" },
    { phrase: "besides", category: "addition", condition: "clause_edge" },
    { phrase: "firstly", category: "addition", condition: "clause_edge" },
    { phrase: "secondly", category: "addition", condition: "clause_edge" },
    { phrase: "thirdly", category: "addition", condition: "clause_edge" },
    { phrase: "lastly", category: "addition", condition: "clause_edge" },
    { phrase: "finally", category: "addition", condition: "start_comma" },
    { phrase: "first", category: "addition", condition: "start_comma" },
    { phrase: "second", category: "addition", condition: "start_comma" },
    { phrase: "third", category: "addition", condition: "start_comma" },

    // 換言・要約・強調（summary）
    { phrase: "as a matter of fact", category: "summary", condition: "always" },
    { phrase: "that is to say", category: "summary", condition: "always" },
    { phrase: "in other words", category: "summary", condition: "always" },
    { phrase: "in conclusion", category: "summary", condition: "always" },
    { phrase: "in summary", category: "summary", condition: "always" },
    { phrase: "to conclude", category: "summary", condition: "clause_edge" },
    { phrase: "to sum up", category: "summary", condition: "clause_edge" },
    { phrase: "in short", category: "summary", condition: "clause_edge" },
    { phrase: "in brief", category: "summary", condition: "clause_edge" },
    { phrase: "above all", category: "summary", condition: "clause_edge" },
    { phrase: "after all", category: "summary", condition: "clause_edge" },
    { phrase: "in fact", category: "summary", condition: "clause_edge" },
    { phrase: "that is", category: "summary", condition: "that_is" },
    { phrase: "indeed", category: "summary", condition: "clause_edge" },
    { phrase: "overall", category: "summary", condition: "start_comma" },
    { phrase: "ultimately", category: "summary", condition: "start_comma" },
    { phrase: "essentially", category: "summary", condition: "start_comma" },
    { phrase: "basically", category: "summary", condition: "start_comma" }
];

const POLYSEMOUS_WORDS = new Set(["for", "yet", "so", "while", "since", "but"]);
const SO_NON_CAUSE_NEXT_RE =
    /^(that|as|much|many|few|little|long|far|soon|well|often|on|forth|called)\b/i;
const SINCE_TIME_NEXT_RE =
    /^(\d{3,4}\b|then\b|that\s+time\b|childhood\b|yesterday\b|last\b|january\b|february\b|march\b|april\b|may\b|june\b|july\b|august\b|september\b|october\b|november\b|december\b)/i;
const BUT_PREP_PREV_RE =
    /\b(nothing|anything|everything|all|everyone|everybody|anyone|anybody|no\s+one|nobody|none|little|help)\s*$/i;

function isWordChar(ch) {
    return Boolean(ch && /[A-Za-z0-9'’]/.test(ch));
}

function normalizeForMatch(str) {
    return String(str || "")
        .toLowerCase()
        .replace(/[’‘]/g, "'");
}

function isAtSentenceStart(text, start) {
    const prefix = text.slice(0, start);
    return /^[\s"'“‘(\[]*$/.test(prefix);
}

function isAfterClauseBoundary(text, start) {
    if (isAtSentenceStart(text, start)) return true;
    const prefix = text.slice(0, start).replace(/\s+$/, "");
    if (!prefix) return true;
    return /[,;:—–―]$|--$/.test(prefix);
}

function isAfterMajorBoundary(text, start) {
    if (isAtSentenceStart(text, start)) return true;
    const prefix = text.slice(0, start).replace(/\s+$/, "");
    if (!prefix) return true;
    return /[;:—–―]$|--$/.test(prefix);
}

function isFollowedByComma(text, end) {
    return /^\s*,/.test(text.slice(end));
}

function isFollowedByPunctOrEnd(text, end) {
    return /^\s*(?:$|[.,;:!?)\]”’"'])/.test(text.slice(end));
}

function checkFixedCondition(condition, text, start, end) {
    if (condition === "always") return true;
    if (condition === "clause_edge") {
        return isAfterClauseBoundary(text, start) || isFollowedByComma(text, end);
    }
    if (condition === "start_comma") {
        return isAfterMajorBoundary(text, start) && isFollowedByComma(text, end);
    }
    if (condition === "that_is") {
        return isAfterClauseBoundary(text, start) && isFollowedByComma(text, end);
    }
    return false;
}

function alignTokensToSentence(sentenceText, tokens) {
    if (!Array.isArray(tokens) || tokens.length === 0) return [];
    const normText = normalizeForMatch(sentenceText);
    const aligned = [];
    let cursor = 0;

    tokens.forEach((tok) => {
        if (!tok || typeof tok.text !== "string" || !tok.text) return;
        const normTok = normalizeForMatch(tok.text);
        if (!normTok) return;
        const found = normText.indexOf(normTok, cursor);
        if (found === -1) return;
        const end = found + normTok.length;
        aligned.push({
            token: tok,
            lower: normTok,
            start: found,
            end
        });
        cursor = end;
    });

    return aligned;
}

function buildMarkerSpan(sentenceText, start, end, categoryKey, priority = 1) {
    const cat = DISCOURSE_CATEGORIES[categoryKey];
    if (!cat) return null;
    return {
        start,
        end,
        text: sentenceText.slice(start, end),
        category: cat.key,
        label: cat.label,
        className: cat.className,
        priority
    };
}

function collectFixedMarkerSpans(sentenceText) {
    const normText = normalizeForMatch(sentenceText);
    const spans = [];

    FIXED_MARKER_RULES.forEach((rule) => {
        const target = rule.phrase;
        const len = target.length;
        let searchFrom = 0;

        while (searchFrom <= normText.length - len) {
            const idx = normText.indexOf(target, searchFrom);
            if (idx === -1) break;
            const end = idx + len;

            const leftChar = idx > 0 ? sentenceText[idx - 1] : "";
            const rightChar = end < sentenceText.length ? sentenceText[end] : "";
            if (
                !isWordChar(leftChar) &&
                !isWordChar(rightChar) &&
                checkFixedCondition(rule.condition, sentenceText, idx, end)
            ) {
                const span = buildMarkerSpan(sentenceText, idx, end, rule.category, 2);
                if (span) spans.push(span);
            }

            searchFrom = idx + 1;
        }
    });

    return spans;
}

function evaluatePolysemousWithToken(entry, sentenceText) {
    const { token, lower, start, end } = entry;
    const pos = String(token.pos || "").toUpperCase();
    const dep = String(token.dep || "").toLowerCase();

    if (lower === "for") {
        if (pos === "CCONJ" || dep === "cc") {
            return "cause";
        }
        return null;
    }

    if (lower === "yet") {
        if (pos === "CCONJ" || dep === "cc") {
            return "contrast";
        }
        if (isAfterMajorBoundary(sentenceText, start) && isFollowedByComma(sentenceText, end)) {
            return "contrast";
        }
        return null;
    }

    if (lower === "so") {
        const rest = sentenceText.slice(end).trimStart();
        if (SO_NON_CAUSE_NEXT_RE.test(rest)) {
            return null;
        }
        if (pos === "CCONJ" || dep === "cc" || dep === "mark") {
            return "cause";
        }
        if (isAfterMajorBoundary(sentenceText, start) && isFollowedByComma(sentenceText, end)) {
            return "cause";
        }
        return null;
    }

    if (lower === "while") {
        if (pos === "SCONJ" || dep === "mark") {
            return "contrast";
        }
        return null;
    }

    if (lower === "since") {
        if (pos === "SCONJ" || dep === "mark") {
            return "cause";
        }
        return null;
    }

    if (lower === "but") {
        const prefix = sentenceText.slice(0, start);
        if (BUT_PREP_PREV_RE.test(prefix)) {
            return null;
        }
        if (pos === "CCONJ" || dep === "cc") {
            return "contrast";
        }
        return null;
    }

    return null;
}

function evaluatePolysemousHeuristic(word, sentenceText, start, end) {
    const rest = sentenceText.slice(end).trimStart();

    if (word === "for") {
        // 前置詞 for の誤爆を避けるため、未解析時は色分けせず解析完了後にハイブリッド判定する
        return null;
    }

    if (word === "yet") {
        if (isAtSentenceStart(sentenceText, start) && !isFollowedByPunctOrEnd(sentenceText, end)) {
            return "contrast";
        }
        if (isAfterClauseBoundary(sentenceText, start) && !isFollowedByPunctOrEnd(sentenceText, end)) {
            return "contrast";
        }
        return null;
    }

    if (word === "so") {
        if (SO_NON_CAUSE_NEXT_RE.test(rest)) {
            return null;
        }
        if (isAfterMajorBoundary(sentenceText, start) && isFollowedByComma(sentenceText, end)) {
            return "cause";
        }
        if (isAfterClauseBoundary(sentenceText, start) && !isAtSentenceStart(sentenceText, start)) {
            return "cause";
        }
        return null;
    }

    if (word === "while") {
        if (isAfterClauseBoundary(sentenceText, start) && !isFollowedByPunctOrEnd(sentenceText, end)) {
            return "contrast";
        }
        return null;
    }

    if (word === "since") {
        if (isAtSentenceStart(sentenceText, start) && rest && !SINCE_TIME_NEXT_RE.test(rest)) {
            return "cause";
        }
        return null;
    }

    if (word === "but") {
        const prefix = sentenceText.slice(0, start);
        if (BUT_PREP_PREV_RE.test(prefix)) {
            return null;
        }
        if (isAfterClauseBoundary(sentenceText, start) && !isFollowedByPunctOrEnd(sentenceText, end)) {
            return "contrast";
        }
        return null;
    }

    return null;
}

function collectPolysemousSpans(sentenceText, tokens) {
    const spans = [];
    const aligned = alignTokensToSentence(sentenceText, tokens);

    if (aligned.length > 0) {
        aligned.forEach((entry) => {
            if (!POLYSEMOUS_WORDS.has(entry.lower)) return;
            const category = evaluatePolysemousWithToken(entry, sentenceText);
            if (category) {
                const span = buildMarkerSpan(sentenceText, entry.start, entry.end, category, 1);
                if (span) spans.push(span);
            }
        });
        return spans;
    }

    const wordRegex = /\b(for|yet|so|while|since|but)\b/gi;
    let match;
    while ((match = wordRegex.exec(sentenceText)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        const lower = match[0].toLowerCase();
        const category = evaluatePolysemousHeuristic(lower, sentenceText, start, end);
        if (category) {
            const span = buildMarkerSpan(sentenceText, start, end, category, 1);
            if (span) spans.push(span);
        }
    }

    return spans;
}

function resolveOverlappingSpans(candidates) {
    if (!Array.isArray(candidates) || candidates.length === 0) return [];
    const sorted = candidates.slice().sort((a, b) => {
        if (a.start !== b.start) return a.start - b.start;
        const lenDiff = (b.end - b.start) - (a.end - a.start);
        if (lenDiff !== 0) return lenDiff;
        return (b.priority || 0) - (a.priority || 0);
    });

    const accepted = [];
    let lastEnd = -1;
    sorted.forEach((span) => {
        if (span.start < lastEnd) return;
        accepted.push(span);
        lastEnd = span.end;
    });
    return accepted;
}

export function findDiscourseMarkers(sentenceText, tokens = null) {
    const text = String(sentenceText || "");
    if (!text) return [];
    const candidates = [
        ...collectFixedMarkerSpans(text),
        ...collectPolysemousSpans(text, tokens)
    ];
    return resolveOverlappingSpans(candidates);
}

export function appendHighlightedSentenceNodes(parentEl, sentenceText, options = {}) {
    if (!parentEl) return;
    const text = String(sentenceText || "");
    const enabled = options.enabled !== false;
    const tokens = Array.isArray(options.tokens) ? options.tokens : null;

    if (!enabled || !text) {
        parentEl.appendChild(document.createTextNode(text));
        return;
    }

    const markers = findDiscourseMarkers(text, tokens);
    if (markers.length === 0) {
        parentEl.appendChild(document.createTextNode(text));
        return;
    }

    let cursor = 0;
    markers.forEach((m) => {
        if (m.start > cursor) {
            parentEl.appendChild(document.createTextNode(text.slice(cursor, m.start)));
        }
        const markEl = document.createElement("span");
        markEl.className = `discourse-marker ${m.className}`;
        markEl.dataset.discourseCategory = m.category;
        markEl.title = `論理マーカー：${m.label}`;
        markEl.textContent = text.slice(m.start, m.end);
        parentEl.appendChild(markEl);
        cursor = m.end;
    });

    if (cursor < text.length) {
        parentEl.appendChild(document.createTextNode(text.slice(cursor)));
    }
}