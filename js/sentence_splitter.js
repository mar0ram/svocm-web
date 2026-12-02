// 常に後続の語句と結びつくため文末とみなさない略語（小文字・末尾ピリオドなし）
const NON_TERMINAL_ABBREVIATIONS = new Set([
    "mr", "mrs", "ms", "miss", "dr", "prof", "sr", "jr",
    "st", "mt", "ft", "ave", "blvd", "rd",
    "gen", "col", "lt", "sgt", "capt", "cmdr", "adm", "maj", "cpl", "pvt",
    "rev", "hon", "pres", "gov", "sen", "rep", "amb",
    "fig", "figs", "no", "nos", "vol", "vols", "ch", "chap", "pp", "p", "sec", "art", "par",
    "dept", "div", "est", "approx", "min", "max", "avg", "tel", "ext",
    "vs", "v", "cf", "ed", "eds", "trans", "et", "al",
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
    "mon", "tue", "tues", "wed", "thu", "thur", "thurs", "fri", "sat", "sun"
]);

// 文中にも文末にも現れうる略語（次語が文開始の典型語または改行の場合のみ分割）
const CONTEXTUAL_ABBREVIATIONS = new Set([
    "etc", "inc", "ltd", "co", "corp", "llc", "bros", "univ", "assn", "assoc", "intl"
]);

// 複数ピリオド略語のうち、原則として後ろに説明語句が続くもの
const NON_TERMINAL_MULTI_DOT = new Set([
    "e.g.", "i.e.", "viz.", "cf.", "op.cit.", "loc.cit."
]);

// 文末略語の直後に来た場合、新文の開始とみなす典型的な文頭語
const SENTENCE_STARTER_WORDS = new Set([
    "The", "A", "An",
    "I", "You", "He", "She", "It", "We", "They",
    "This", "That", "These", "Those", "There", "Here",
    "My", "Your", "His", "Her", "Its", "Our", "Their",
    "All", "Some", "Many", "Most", "Few", "Several", "Each", "Every", "Both", "Either", "Neither", "No", "None", "One", "Another", "Other", "Others",
    "However", "Therefore", "Thus", "Hence", "Moreover", "Furthermore", "Nevertheless", "Nonetheless",
    "Meanwhile", "Instead", "Otherwise", "Consequently", "Accordingly", "Indeed", "Actually", "Finally",
    "First", "Second", "Third", "Next", "Then", "Now", "Soon", "Later", "Today", "Yesterday", "Tomorrow",
    "In", "On", "At", "For", "From", "With", "Without", "By", "To", "Of", "Into", "Over", "Under", "Through", "During", "Between", "Among", "Against", "About", "After", "Before", "Until", "Since", "As",
    "When", "While", "Where", "If", "Unless", "Although", "Though", "Even", "Because", "Once", "Whether",
    "And", "But", "Or", "So", "Yet", "Nor",
    "What", "Who", "Whom", "Whose", "Which", "Why", "How",
    "Do", "Does", "Did", "Can", "Could", "Will", "Would", "Shall", "Should", "May", "Might", "Must", "Have", "Has", "Had", "Is", "Are", "Was", "Were"
]);

const CLOSING_PUNCT_SET = new Set(['"', "'", "”", "’", ")", "]", "}"]);
const OPENING_PUNCT_SET = new Set(['"', "'", "“", "‘", "(", "[", "{"]);

function normalizeParagraphWhitespace(text) {
    return String(text || "")
        .replace(/\r\n?/g, "\n")
        .replace(/\u3000/g, " ")
        .replace(/[‘’′]/g, "'")
        .replace(/[“”″]/g, '"')
        .replace(/[ \t]+/g, " ")
        .trim();
}

function getWordBeforeDot(text, dotIdx) {
    let start = dotIdx;
    while (start > 0 && /[A-Za-z0-9.']/.test(text[start - 1])) {
        start--;
    }
    return {
        token: text.slice(start, dotIdx + 1),
        startIdx: start
    };
}

function getNextWordInfo(text, fromIdx) {
    let idx = fromIdx;
    let crossedNewline = false;
    while (idx < text.length && /\s/.test(text[idx])) {
        if (text[idx] === "\n") crossedNewline = true;
        idx++;
    }
    if (idx >= text.length) return null;

    let hasOpeningPunct = false;
    while (idx < text.length && OPENING_PUNCT_SET.has(text[idx])) {
        hasOpeningPunct = true;
        idx++;
    }
    if (idx >= text.length) return null;

    const firstChar = text[idx];
    let end = idx;
    while (end < text.length && /[A-Za-z0-9'-]/.test(text[end])) {
        end++;
    }
    const word = text.slice(idx, end);

    return {
        firstChar,
        word,
        hasOpeningPunct,
        crossedNewline,
        startIdx: idx
    };
}

function isSentenceStartCandidate(nextInfo) {
    if (!nextInfo) return false;
    const ch = nextInfo.firstChar;
    return /[A-Z0-9]/.test(ch);
}

function isListNumberPrefix(text, dotIdx, wordInfo) {
    // 行頭または文頭の番号表記（例: "1. First..." / "12. Second..."）
    if (!/^\d+\.$/.test(wordInfo.token)) return false;
    const before = text.slice(0, wordInfo.startIdx).trim();
    return before.length === 0 || /[\n.!?]$/.test(before);
}

function shouldBreakAtTerminal(text, termIdx, endIdx, parenDepth) {
    const ch = text[termIdx];

    // 丸括弧の内部では途中で分割しない（補足文や "(see Fig. 1)" などの保護）
    if (parenDepth > 0) {
        return false;
    }

    // 終止符＋閉じ記号の直後は空白または文字列末尾が必要
    const nextChar = text[endIdx + 1];
    if (nextChar === undefined) {
        return false;
    }
    if (!/\s/.test(nextChar)) {
        return false;
    }

    const nextInfo = getNextWordInfo(text, endIdx + 1);
    if (!nextInfo) {
        return false;
    }

    // 閉じ引用符の直後が小文字で続く場合は発話タグ（例: "Wait!" she said.）なので分割しない
    const hadClosingQuote =
        endIdx > termIdx &&
        ['"', "'", "”", "’"].includes(text[endIdx]);
    if (hadClosingQuote && /^[a-z]/.test(nextInfo.firstChar)) {
        return false;
    }

    // 疑問符・感嘆符は、小文字開始でなければ文境界とみなす
    if (ch === "!" || ch === "?") {
        return isSentenceStartCandidate(nextInfo) || nextInfo.crossedNewline;
    }

    // 以下はピリオド "." の判定
    // 省略記号 "..." の場合は、次が大文字・開き引用符開始または改行のときのみ分割
    const isEllipsis =
        (termIdx > 0 && text[termIdx - 1] === ".") ||
        (termIdx + 1 < text.length && text[termIdx + 1] === ".");
    if (isEllipsis) {
        if (termIdx + 1 < text.length && text[termIdx + 1] === ".") {
            return false;
        }
        return isSentenceStartCandidate(nextInfo) || nextInfo.crossedNewline;
    }

    // 次語が文頭候補でなく、改行も挟んでいなければ分割しない
    if (!isSentenceStartCandidate(nextInfo)) {
        return false;
    }

    const wordInfo = getWordBeforeDot(text, termIdx);
    const rawToken = wordInfo.token;
    const lowerToken = rawToken.toLowerCase();
    const bareLower = lowerToken.slice(0, -1);

    // 1. 文頭・行頭の番号（例: "1. Reading..."）
    if (isListNumberPrefix(text, termIdx, wordInfo)) {
        return false;
    }

    // 2. 複数ピリオドを含む略語（例: "e.g.", "i.e.", "U.S.", "p.m.", "Ph.D."）
    const dotCount = (rawToken.match(/\./g) || []).length;
    if (dotCount >= 2) {
        if (NON_TERMINAL_MULTI_DOT.has(lowerToken)) {
            return false;
        }
        if (
            nextInfo.crossedNewline ||
            nextInfo.hasOpeningPunct ||
            SENTENCE_STARTER_WORDS.has(nextInfo.word)
        ) {
            return true;
        }
        return false;
    }

    // 3. 1文字イニシャル（例: "J. K. Rowling", "John F. Kennedy"）
    if (/^[A-Z]\.$/.test(rawToken)) {
        // 一人称代名詞 "I." が文末にある場合のみ、文頭語・改行・引用開始で分割を許可
        if (rawToken === "I.") {
            const beforeChar = wordInfo.startIdx > 0 ? text[wordInfo.startIdx - 1] : "";
            const isStandalonePronoun = wordInfo.startIdx === 0 || /\s/.test(beforeChar);
            if (
                isStandalonePronoun &&
                (nextInfo.crossedNewline ||
                    nextInfo.hasOpeningPunct ||
                    SENTENCE_STARTER_WORDS.has(nextInfo.word))
            ) {
                return true;
            }
        }
        return false;
    }

    // 4. 常に後続語を伴う敬称・略語（例: "Mr.", "Dr.", "Fig.", "No.", "vs."）
    if (NON_TERMINAL_ABBREVIATIONS.has(bareLower)) {
        return false;
    }

    // 5. 文末にも文中にもなりうる略語（例: "etc.", "Inc.", "Ltd."）
    if (CONTEXTUAL_ABBREVIATIONS.has(bareLower)) {
        return (
            nextInfo.crossedNewline ||
            nextInfo.hasOpeningPunct ||
            SENTENCE_STARTER_WORDS.has(nextInfo.word)
        );
    }

    return true;
}

function splitSingleParagraph(paragraphText) {
    const normalized = String(paragraphText || "").trim();
    if (!normalized) return [];

    const sentences = [];
    let start = 0;
    let parenDepth = 0;
    let i = 0;

    while (i < normalized.length) {
        const ch = normalized[i];

        if (ch === "(" || ch === "[") {
            parenDepth += 1;
            i += 1;
            continue;
        }
        if (ch === ")" || ch === "]") {
            parenDepth = Math.max(0, parenDepth - 1);
            i += 1;
            continue;
        }

        if (ch === "." || ch === "!" || ch === "?") {
            let termIdx = i;
            while (
                termIdx + 1 < normalized.length &&
                (normalized[termIdx + 1] === "." ||
                    normalized[termIdx + 1] === "!" ||
                    normalized[termIdx + 1] === "?")
            ) {
                termIdx += 1;
            }

            let endIdx = termIdx;
            let tempParenDepth = parenDepth;
            while (
                endIdx + 1 < normalized.length &&
                CLOSING_PUNCT_SET.has(normalized[endIdx + 1])
            ) {
                const closeCh = normalized[endIdx + 1];
                if (closeCh === ")" || closeCh === "]") {
                    tempParenDepth = Math.max(0, tempParenDepth - 1);
                }
                endIdx += 1;
            }

            if (shouldBreakAtTerminal(normalized, termIdx, endIdx, tempParenDepth)) {
                const piece = normalized
                    .slice(start, endIdx + 1)
                    .replace(/\s*\n\s*/g, " ")
                    .replace(/[ \t]+/g, " ")
                    .trim();
                if (piece) {
                    sentences.push(piece);
                }
                parenDepth = tempParenDepth;
                let nextStart = endIdx + 1;
                while (nextStart < normalized.length && /\s/.test(normalized[nextStart])) {
                    nextStart += 1;
                }
                start = nextStart;
                i = nextStart;
                continue;
            }

            parenDepth = tempParenDepth;
            i = endIdx + 1;
            continue;
        }

        i += 1;
    }

    const tail = normalized
        .slice(start)
        .replace(/\s*\n\s*/g, " ")
        .replace(/[ \t]+/g, " ")
        .trim();
    if (tail) {
        sentences.push(tail);
    }

    return sentences;
}

export function splitEnglishParagraphs(rawText) {
    const cleaned = normalizeParagraphWhitespace(rawText);
    if (!cleaned) {
        return { sentences: [], paragraphs: [] };
    }

    const rawParagraphs = cleaned
        .split(/\n[ \t]*\n+/)
        .map((p) => p.trim())
        .filter(Boolean);

    const sentences = [];
    const paragraphs = [];

    rawParagraphs.forEach((para) => {
        const paraSentences = splitSingleParagraph(para);
        if (paraSentences.length === 0) return;
        const sentenceIndices = [];
        paraSentences.forEach((sent) => {
            sentenceIndices.push(sentences.length);
            sentences.push(sent);
        });
        paragraphs.push({ sentenceIndices });
    });

    return { sentences, paragraphs };
}

export function splitEnglishSentences(rawText) {
    return splitEnglishParagraphs(rawText).sentences;
}