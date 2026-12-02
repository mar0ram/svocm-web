// 文末として分割しない略語（小文字で比較）
const NON_TERMINAL_ABBREVIATIONS = new Set([
    // 敬称・役職
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "rev", "fr", "mt",
    "gen", "col", "lt", "sgt", "capt", "gov", "sen", "rep", "pres", "hon",
    // 学術・一般略語
    "vs", "fig", "eq", "vol", "no", "nos", "p", "pp", "ch", "sec", "par",
    "ed", "eds", "est", "approx", "min", "max", "dept", "univ", "tel", "ext",
    "al", "cf", "op", "cit", "viz",
    // 月・曜日
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
    "mon", "tue", "tues", "wed", "thu", "thur", "thurs", "fri", "sat", "sun"
]);

// 連続ピリオド略語（U.S., e.g., i.e., a.m., Ph.D. 等）
const MULTI_DOT_ABBREV_REGEX = /(?:^|[\s(\["'“‘])(?:[A-Za-z]\.){2,}$/;
const COMMON_DOTTED_ABBREV_REGEX = /(?:^|[\s(\["'“‘])(?:e\.g\.|i\.e\.|a\.m\.|p\.m\.|ph\.d\.|b\.c\.|a\.d\.|u\.s\.|u\.k\.|u\.n\.|e\.u\.|d\.c\.)$/i;
const SINGLE_INITIAL_REGEX = /(?:^|[\s(\["'“‘])[A-Z]\.$/;
const LIST_NUMBER_REGEX = /(?:^|\s)\d+\.$/;
const CLOSING_TRAIL_CHARS = new Set(['"', "'", "”", "’", ")", "]", "}"]);

function normalizeParagraphWhitespace(raw) {
    return String(raw || "")
        .replace(/\r\n?/g, "\n")
        .trim();
}

function shouldKeepPeriodInsideSentence(text, periodIdx, nextNonSpaceChar) {
    const beforeWithDot = text.slice(0, periodIdx + 1);

    // 1. 連続ピリオド略語（U.S., e.g., i.e., a.m., Ph.D. 等）
    if (COMMON_DOTTED_ABBREV_REGEX.test(beforeWithDot) || MULTI_DOT_ABBREV_REGEX.test(beforeWithDot)) {
        // 後ろが小文字・カンマ・セミコロン・数字なら確実に文継続
        if (!nextNonSpaceChar || /^[a-z0-9,;:]/.test(nextNonSpaceChar)) {
            return true;
        }
        // U.S. President / e.g. Apple のように大文字が続くケースも誤分割を避ける
        return true;
    }

    // 2. イニシャル1文字（例: John F. Kennedy, J. K. Rowling）
    if (SINGLE_INITIAL_REGEX.test(beforeWithDot)) {
        return true;
    }

    // 3. 箇条書き番号（例: 1. First item）
    if (LIST_NUMBER_REGEX.test(beforeWithDot)) {
        return true;
    }

    // 4. 既知の略語（Mr., Dr., Fig., Jan. 等）
    const wordMatch = beforeWithDot.match(/([A-Za-z]+)\.$/);
    if (wordMatch) {
        const wordLower = wordMatch[1].toLowerCase();
        if (NON_TERMINAL_ABBREVIATIONS.has(wordLower)) {
            return true;
        }
        // etc. / inc. / ltd. / corp. の後ろが小文字やカンマなら文継続
        if (
            (wordLower === "etc" || wordLower === "inc" || wordLower === "ltd" || wordLower === "corp") &&
            nextNonSpaceChar &&
            /^[a-z,;:]/.test(nextNonSpaceChar)
        ) {
            return true;
        }
    }

    // 5. ピリオドの直後（空白挟み）が小文字で始まる場合は文継続とみなす
    if (nextNonSpaceChar && /^[a-z]/.test(nextNonSpaceChar)) {
        return true;
    }

    return false;
}

function splitSingleParagraph(paragraphText) {
    const text = paragraphText.replace(/[ \t]*\n[ \t]*/g, " ").replace(/\s+/g, " ").trim();
    if (!text) return [];

    const sentences = [];
    let start = 0;
    let i = 0;

    while (i < text.length) {
        const ch = text[i];

        if (ch === "." || ch === "?" || ch === "!") {
            // 連続する文末記号（... / ?! / !! 等）をまとめて消費
            let punctEnd = i;
            while (
                punctEnd + 1 < text.length &&
                (text[punctEnd + 1] === "." || text[punctEnd + 1] === "?" || text[punctEnd + 1] === "!")
            ) {
                punctEnd += 1;
            }

            // 直後の閉じ引用符・閉じ括弧も文末に含める
            let endIdx = punctEnd;
            while (endIdx + 1 < text.length && CLOSING_TRAIL_CHARS.has(text[endIdx + 1])) {
                endIdx += 1;
            }

            // 末尾に到達した場合
            if (endIdx + 1 >= text.length) {
                const chunk = text.slice(start).trim();
                if (chunk) sentences.push(chunk);
                start = text.length;
                break;
            }

            // 文末記号の直後が空白でなければ（例: 3.14, example.com, U.S.A.）分割しない
            if (!/\s/.test(text[endIdx + 1])) {
                i = endIdx + 1;
                continue;
            }

            // 次の非空白文字を確認
            let nextIdx = endIdx + 1;
            while (nextIdx < text.length && /\s/.test(text[nextIdx])) {
                nextIdx += 1;
            }
            const nextChar = nextIdx < text.length ? text[nextIdx] : "";

            // 単一ピリオドの場合のみ略語・イニシャル判定を行う
            const isSinglePeriod = ch === "." && punctEnd === i;
            if (isSinglePeriod && shouldKeepPeriodInsideSentence(text, i, nextChar)) {
                i = nextIdx;
                continue;
            }

            // 三点リーダー（...）の直後が小文字なら文継続
            const isEllipsis = ch === "." && punctEnd > i;
            if (isEllipsis && nextChar && /^[a-z]/.test(nextChar)) {
                i = nextIdx;
                continue;
            }

            const sentence = text.slice(start, endIdx + 1).trim();
            if (sentence) {
                sentences.push(sentence);
            }
            start = nextIdx;
            i = nextIdx;
            continue;
        }

        i += 1;
    }

    if (start < text.length) {
        const rest = text.slice(start).trim();
        if (rest) {
            sentences.push(rest);
        }
    }

    return sentences;
}

/**
 * 英文テキスト（単文または複数文のパラグラフ）を1文ずつの配列へ分割して返す。
 * @param {string} rawText
 * @returns {string[]}
 */
export function splitEnglishSentences(rawText) {
    const normalized = normalizeParagraphWhitespace(rawText);
    if (!normalized) return [];

    // 空行で段落を分割し、各段落内を文単位に分割
    const paragraphs = normalized.split(/\n\s*\n+/);
    const result = [];

    for (const para of paragraphs) {
        const trimmed = para.trim();
        if (!trimmed) continue;
        const parts = splitSingleParagraph(trimmed);
        for (const part of parts) {
            if (part) result.push(part);
        }
    }

    return result;
}