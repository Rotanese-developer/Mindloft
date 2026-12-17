// Mindloft — inline text engine.
// Parses the lightweight inline syntax used inside blocks and keeps an exact
// map from every visible character back to its position in the raw text.
// That map is what lets search jump to the precise spot of a match.
//
// Inline syntax:
//   **bold**  *italic*  _italic_  ~~strike~~  ==highlight==  `code`
//   [[Note title]]  [[Note title|shown text]]  [text](https://url)
//   #tag  https://bare.url
//
// Pure module: no DOM access, works in browsers and Node.

const WORD = /[\p{L}\p{N}_]/u;
const TAG_CHAR = /[\p{L}\p{N}_\-\/]/u;

function isWordChar(ch) { return !!ch && WORD.test(ch); }

/**
 * Tokenize raw block text.
 * Each token: { kind, start, end, display, src, target? }
 *  - start/end: raw range the token occupies
 *  - display: the text a reader sees
 *  - src: raw index of display[0]; display[i] === raw[src + i] (linear map)
 */
export function tokenize(raw) {
  const out = [];
  const s = String(raw ?? '');
  const n = s.length;
  let i = 0;
  let textStart = 0;

  const flushText = (upto) => {
    if (upto > textStart) out.push({ kind: 'text', start: textStart, end: upto, display: s.slice(textStart, upto), src: textStart });
  };
  const push = (tok) => { flushText(tok.start); out.push(tok); i = tok.end; textStart = i; };

  while (i < n) {
    const ch = s[i];
    // `code`
    if (ch === '`') {
      const close = s.indexOf('`', i + 1);
      if (close > i + 1) { push({ kind: 'code', start: i, end: close + 1, display: s.slice(i + 1, close), src: i + 1 }); continue; }
    }
    // [[link]] or [[link|alias]]
    if (ch === '[' && s[i + 1] === '[') {
      const close = s.indexOf(']]', i + 2);
      if (close > i + 2) {
        const inner = s.slice(i + 2, close);
        if (!inner.includes('\n') && !inner.includes('[[')) {
          const bar = inner.indexOf('|');
          let target = inner, display = inner, src = i + 2;
          if (bar > 0 && bar < inner.length - 1) { target = inner.slice(0, bar); display = inner.slice(bar + 1); src = i + 2 + bar + 1; }
          push({ kind: 'link', start: i, end: close + 2, display, src, target: target.trim() });
          continue;
        }
      }
    }
    // [text](url)
    if (ch === '[') {
      const m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(s.slice(i));
      if (m) { push({ kind: 'mdlink', start: i, end: i + m[0].length, display: m[1], src: i + 1, target: m[2] }); continue; }
    }
    // **bold**
    if (ch === '*' && s[i + 1] === '*') {
      const close = s.indexOf('**', i + 2);
      if (close > i + 2 && !/\s/.test(s[i + 2]) && !/\s/.test(s[close - 1])) {
        push({ kind: 'bold', start: i, end: close + 2, display: s.slice(i + 2, close), src: i + 2 }); continue;
      }
    }
    // ~~strike~~
    if (ch === '~' && s[i + 1] === '~') {
      const close = s.indexOf('~~', i + 2);
      if (close > i + 2) { push({ kind: 'strike', start: i, end: close + 2, display: s.slice(i + 2, close), src: i + 2 }); continue; }
    }
    // ==highlight==
    if (ch === '=' && s[i + 1] === '=') {
      const close = s.indexOf('==', i + 2);
      if (close > i + 2 && !/\s/.test(s[i + 2])) { push({ kind: 'mark', start: i, end: close + 2, display: s.slice(i + 2, close), src: i + 2 }); continue; }
    }
    // *italic*
    if (ch === '*' && s[i + 1] !== '*' && s[i + 1] && !/\s/.test(s[i + 1])) {
      let close = i + 1;
      while (true) {
        close = s.indexOf('*', close);
        if (close < 0 || s[close + 1] !== '*') break;
        close += 2;
      }
      if (close > i + 1 && !/\s/.test(s[close - 1]) && !s.slice(i + 1, close).includes('\n')) {
        push({ kind: 'italic', start: i, end: close + 1, display: s.slice(i + 1, close), src: i + 1 }); continue;
      }
    }
    // _italic_ (only at word boundaries, so snake_case stays plain)
    if (ch === '_' && !isWordChar(s[i - 1]) && s[i + 1] && !/[\s_]/.test(s[i + 1])) {
      let close = s.indexOf('_', i + 1);
      while (close > 0 && isWordChar(s[close + 1])) close = s.indexOf('_', close + 1);
      if (close > i + 1 && !/\s/.test(s[close - 1]) && !s.slice(i + 1, close).includes('\n')) {
        push({ kind: 'italic', start: i, end: close + 1, display: s.slice(i + 1, close), src: i + 1 }); continue;
      }
    }
    // #tag
    if (ch === '#' && (i === 0 || /[\s(\[{,;]/.test(s[i - 1]))) {
      let j = i + 1;
      while (j < n && TAG_CHAR.test(s[j])) j++;
      while (j > i + 1 && /[\-\/]/.test(s[j - 1])) j--; // no trailing dash/slash
      const name = s.slice(i + 1, j);
      if (name && /[^\d]/.test(name)) { push({ kind: 'tag', start: i, end: j, display: s.slice(i, j), src: i, target: name }); continue; }
    }
    // bare URL
    if ((ch === 'h' || ch === 'H') && /^https?:\/\//i.test(s.slice(i, i + 8)) && !isWordChar(s[i - 1])) {
      let j = i;
      while (j < n && !/\s/.test(s[j])) j++;
      while (j > i && /[.,;:!?)\]'"»”’]/.test(s[j - 1])) j--;
      if (j > i + 8) { push({ kind: 'url', start: i, end: j, display: s.slice(i, j), src: i, target: s.slice(i, j) }); continue; }
    }
    i++;
  }
  flushText(n);
  return out;
}

/** Visible text plus a map: plain index -> raw index (map has one extra entry for the end). */
export function toPlain(raw) {
  const toks = tokenize(raw);
  let plain = '';
  const map = [];
  for (const t of toks) {
    for (let k = 0; k < t.display.length; k++) map.push(t.src + k);
    plain += t.display;
  }
  map.push(String(raw ?? '').length);
  return { plain, map, tokens: toks };
}

/** Plain text only. */
export function plainText(raw) { return toPlain(raw).plain; }

const FOLD = {
  '‘': "'", '’': "'", '‚': "'", '‛': "'", '′': "'", '`': "'",
  '“': '"', '”': '"', '„': '"', '‟': '"', '″': '"', '«': '"', '»': '"',
  '‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-', '−': '-',
  '…': '...', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ı': 'i',
};

/**
 * Normalize for matching (case, accents, smart quotes, dashes, runs of whitespace)
 * while recording, for every normalized char, the [start, end) range of the
 * original code point that produced it.
 */
export function normalizeWithMap(str) {
  const s = String(str ?? '');
  let norm = '';
  const start = [];
  const end = [];
  let lastWasSpace = false;
  let idx = 0;
  for (const cp of s) {
    const len = cp.length;
    let n;
    if (/\s/.test(cp)) {
      if (lastWasSpace) { idx += len; continue; }
      n = ' ';
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
      const lower = cp.toLowerCase();
      n = FOLD[lower] ?? lower.normalize('NFKD').replace(/[̀-ͯ᪰-᫿⃐-⃿︠-︯]/g, '');
      if (FOLD[n]) n = FOLD[n];
    }
    for (let k = 0; k < n.length; k++) { norm += n[k]; start.push(idx); end.push(idx + len); }
    idx += len;
  }
  return { norm, start, end };
}

export function normalize(str) { return normalizeWithMap(str).norm; }

/** Normalize a search query: same folding, trimmed. */
export function normalizeQuery(q) { return normalize(String(q ?? '').trim()); }

/**
 * Find every occurrence of `query` in the *visible* text of `raw`.
 * Returns ranges in RAW offsets: [{ start, end, plainStart, plainEnd }]
 */
export function findInRaw(raw, query, { max = 1000 } = {}) {
  const q = normalizeQuery(query);
  if (!q) return [];
  const { plain, map } = toPlain(raw);
  const nm = normalizeWithMap(plain);
  const res = [];
  let from = 0;
  while (res.length < max) {
    const k = nm.norm.indexOf(q, from);
    if (k < 0) break;
    const plainStart = nm.start[k];
    const plainEnd = nm.end[k + q.length - 1];
    const start = map[plainStart];
    const end = map[plainEnd - 1] + 1;
    res.push({ start, end, plainStart, plainEnd });
    from = k + q.length;
  }
  return res;
}

/** Find in already-plain text (titles, property values). Offsets are plain offsets. */
export function findInPlain(plain, query, { max = 1000 } = {}) {
  const q = normalizeQuery(query);
  if (!q) return [];
  const nm = normalizeWithMap(plain);
  const res = [];
  let from = 0;
  while (res.length < max) {
    const k = nm.norm.indexOf(q, from);
    if (k < 0) break;
    res.push({ start: nm.start[k], end: nm.end[k + q.length - 1] });
    from = k + q.length;
  }
  return res;
}

/** A short snippet around [start,end) of a plain string. */
export function snippet(plain, start, end, radius = 48) {
  let a = Math.max(0, start - radius);
  let b = Math.min(plain.length, end + radius);
  // Drop the partial word at either edge so the snippet starts and ends on whole words.
  if (a > 0 && !/\s/.test(plain[a - 1])) { const sp = plain.slice(a, start).search(/\s/); if (sp >= 0) a = a + sp + 1; }
  if (b < plain.length && !/\s/.test(plain[b])) { const tail = plain.slice(end, b); const sp = tail.search(/\s\S*$/); if (sp >= 0) b = end + sp; }
  return {
    before: (a > 0 ? '…' : '') + plain.slice(a, start).replace(/\s+/g, ' '),
    match: plain.slice(start, end),
    after: plain.slice(end, b).replace(/\s+/g, ' ') + (b < plain.length ? '…' : ''),
  };
}

/** Link targets ([[...]]) referenced in raw text. */
export function extractLinks(raw) {
  return tokenize(raw).filter(t => t.kind === 'link').map(t => t.target);
}

/** Inline #tags referenced in raw text (without the #). */
export function extractTags(raw) {
  return tokenize(raw).filter(t => t.kind === 'tag').map(t => t.target);
}

const hasSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';

export function countWords(plain) {
  if (!plain.trim()) return 0;
  if (hasSegmenter) {
    let c = 0;
    for (const seg of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(plain)) if (seg.isWordLike) c++;
    return c;
  }
  return (plain.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
}

export function countSentences(plain) {
  const t = plain.trim();
  if (!t) return 0;
  if (hasSegmenter) {
    let c = 0;
    for (const seg of new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(t)) if (/[\p{L}\p{N}]/u.test(seg.segment)) c++;
    return c;
  }
  return t.split(/(?<=[.!?…])\s+/).filter(x => /[\p{L}\p{N}]/u.test(x)).length;
}

/** Text statistics for a list of blocks (only text-bearing blocks count). */
export function textStats(blocks) {
  const texts = (blocks || []).filter(b => b && typeof b.text === 'string' && b.type !== 'code' && b.type !== 'divider' && b.type !== 'media' && b.type !== 'chart')
    .map(b => plainText(b.text));
  const nonEmpty = texts.filter(t => t.trim());
  const all = nonEmpty.join('\n');
  const words = nonEmpty.reduce((a, t) => a + countWords(t), 0);
  const sentences = nonEmpty.reduce((a, t) => a + countSentences(t), 0);
  const characters = [...all.replace(/\n/g, '')].length;
  const charactersNoSpaces = [...all.replace(/\s/g, '')].length;
  return {
    words,
    sentences,
    paragraphs: nonEmpty.length,
    characters,
    charactersNoSpaces,
    readingMinutes: words === 0 ? 0 : Math.max(1, Math.round(words / 220)),
  };
}

/** Normalized key used to match [[links]] to titles. */
export function titleKey(title) {
  return normalize(String(title ?? '').trim());
}
