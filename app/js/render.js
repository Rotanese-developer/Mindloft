// Mindloft — renders block text to HTML.
// Every visible text run carries data-s (the raw offset of its first character),
// so a tap on rendered text maps back to the exact raw position, and search
// highlights land on exactly the matched characters.

import { tokenize, titleKey } from './core/text.js';
import { escapeHtml } from './core/util.js';
import { icon } from './icons.js';

const SAFE_URL = /^(https?:|mailto:|tel:)/i;

/** Split [a,b) raw range into runs at highlight boundaries. */
function runs(display, src, highlights, tokenEnd) {
  const out = [];
  if (!display.length) return '';
  const cuts = new Set([0, display.length]);
  for (const hl of highlights) {
    const s = hl.start - src, e = hl.end - src;
    if (e <= 0 || s >= display.length) continue;
    cuts.add(Math.max(0, s)); cuts.add(Math.min(display.length, e));
  }
  const pts = [...cuts].sort((x, y) => x - y);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a === b) continue;
    const rs = src + a, re = src + b;
    const hl = highlights.find(x => x.start < re && x.end > rs);
    const cls = hl ? ` class="${hl.cls || 'hit'}"` : '';
    const endAttr = i === pts.length - 2 && tokenEnd != null && tokenEnd !== re ? ` data-e="${tokenEnd}"` : '';
    out.push(`<span data-s="${rs}"${endAttr}${cls}>${escapeHtml(display.slice(a, b))}</span>`);
  }
  return out.join('');
}

/**
 * Render raw inline text to HTML.
 * opts.highlights: [{start, end, cls}] in raw offsets
 * opts.resolve(target) -> object|null  (for [[links]])
 * opts.linkIcons: bool, opts.iconFor(obj) -> icon name
 * opts.tagColor(name) -> color name
 */
export function renderInline(raw, opts = {}) {
  const s = String(raw ?? '');
  const hls = (opts.highlights || []).filter(x => x.end > x.start);
  if (!s) return '';
  const toks = tokenize(s);
  let html = '';
  for (const t of toks) {
    const inner = runs(t.display, t.src, hls, t.end);
    switch (t.kind) {
      case 'text': html += inner; break;
      case 'bold': html += `<strong>${inner}</strong>`; break;
      case 'italic': html += `<em>${inner}</em>`; break;
      case 'strike': html += `<s>${inner}</s>`; break;
      case 'mark': html += `<mark class="hl">${inner}</mark>`; break;
      case 'code': html += `<code class="ic-code">${inner}</code>`; break;
      case 'link': {
        const o = opts.resolve ? opts.resolve(t.target) : null;
        const ico = o && opts.linkIcons && opts.iconFor ? `<span class="wl-ico c-${opts.colorFor ? opts.colorFor(o) : 'slate'}">${icon(opts.iconFor(o), { size: 14 })}</span>` : '';
        html += `<a class="wl${o ? '' : ' missing'}" data-link="${escapeHtml(t.target)}"${o ? ` data-id="${escapeHtml(o.id)}" href="#/o/${encodeURIComponent(o.id)}"` : ' href="#"'}>${ico}${inner}</a>`;
        break;
      }
      case 'mdlink':
        if (SAFE_URL.test(t.target)) html += `<a class="ext" href="${escapeHtml(t.target)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
        else html += inner;
        break;
      case 'url':
        html += `<a class="ext" href="${escapeHtml(t.target)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
        break;
      case 'tag': {
        const c = opts.tagColor ? opts.tagColor(t.target) : 'brown';
        html += `<a class="tg c-${c}" data-tag="${escapeHtml(t.target)}" href="#/tag/${encodeURIComponent(t.target)}">${inner}</a>`;
        break;
      }
      default: html += inner;
    }
  }
  return html;
}

/** Render text verbatim (code blocks) with offsets and highlights. */
export function renderPlain(raw, highlights = []) {
  return runs(String(raw ?? ''), 0, highlights.filter(x => x.end > x.start), null);
}

/** Map a viewport point inside `container` to a raw text offset. */
export function rawOffsetAtPoint(container, x, y, rawLength) {
  let node = null, offset = 0;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (p) { node = p.offsetNode; offset = p.offset; }
  } else if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    if (r) { node = r.startContainer; offset = r.startOffset; }
  }
  if (!node || !container.contains(node)) return rawLength;
  return rawOffsetFromDom(container, node, offset, rawLength);
}

/** Map a DOM position (node, offset) inside a rendered block to a raw offset. */
export function rawOffsetFromDom(container, node, offset, rawLength) {
  if (node.nodeType === 3) {
    const span = node.parentElement?.closest('[data-s]');
    if (span && container.contains(span)) {
      const s = +span.dataset.s;
      if (offset >= node.length && span.dataset.e) return +span.dataset.e;
      return Math.min(rawLength, s + offset);
    }
    return rawLength;
  }
  // Element: look at the child at `offset`.
  const kids = node.childNodes;
  if (offset < kids.length) {
    const el = kids[offset].nodeType === 1 ? kids[offset] : kids[offset].parentElement;
    const span = el?.matches?.('[data-s]') ? el : el?.querySelector?.('[data-s]');
    if (span && container.contains(span)) return +span.dataset.s;
  }
  const spans = node.querySelectorAll ? node.querySelectorAll('[data-s]') : [];
  const last = spans[spans.length - 1];
  if (last) return last.dataset.e ? +last.dataset.e : +last.dataset.s + last.textContent.length;
  return rawLength;
}

/** Number list items: returns Map(blockId -> number) for consecutive 'num' blocks per indent. */
export function numbering(blocks) {
  const map = new Map();
  const counters = [];
  let prevType = null;
  for (const b of blocks) {
    const ind = b.indent || 0;
    if (b.type === 'num') {
      if (prevType !== 'num' && !(prevType && ind > 0)) counters.length = 0;
      counters.length = Math.min(counters.length, ind + 1);
      counters[ind] = (counters[ind] || 0) + 1;
      map.set(b.id, counters[ind]);
    } else if (ind === 0 || !['bullet', 'todo', 'num', 'p'].includes(b.type)) {
      counters.length = 0;
    } else {
      counters.length = Math.min(counters.length, ind);
    }
    prevType = b.type;
  }
  return map;
}

export function numLabel(n, indent) {
  const lvl = indent % 3;
  if (lvl === 1) return toAlpha(n) + '.';
  if (lvl === 2) return toRoman(n) + '.';
  return n + '.';
}
function toAlpha(n) { let s = ''; while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); } return s; }
function toRoman(n) {
  const r = [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, l] of r) while (n >= v) { s += l; n -= v; }
  return s || String(n);
}

export { titleKey };
