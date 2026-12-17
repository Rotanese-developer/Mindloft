// Mindloft — small, theme-aware charts drawn as inline SVG.
// Forms: ranked bars, columns, a line, and a part-to-whole segmented bar
// (used instead of a pie/donut). Colours come from CSS variables set per theme,
// so a theme change recolours every chart without redrawing it.
// Every chart has hover/focus tooltips and a table view.

import { h, sheet, btn, ic, segmented, confirmDialog } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const KINDS = [
  { value: 'bar', label: 'Bars', icon: 'list', hint: 'Compare and rank values' },
  { value: 'column', label: 'Columns', icon: 'chart', hint: 'Values across categories or time' },
  { value: 'line', label: 'Line', icon: 'graph', hint: 'A trend over time' },
  { value: 'split', label: 'Parts', icon: 'grid', hint: 'How one whole splits (up to 6 parts)' },
];

function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of kids) if (c) el.appendChild(c);
  return el;
}
function txt(str, attrs) { const t = svg('text', attrs); t.textContent = str; return t; }

export function cleanRows(rows) {
  return (rows || [])
    .map(r => [String(r?.[0] ?? '').trim(), parseNum(r?.[1])])
    .filter(r => r[0] !== '' && Number.isFinite(r[1]));
}
function parseNum(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/[\s,]/g, '').replace(/%$/, '');
  if (!s) return NaN;
  return Number(s);
}

const fmtFull = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const fmtCompact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
export function fmt(n, unit = '') { return fmtFull.format(n) + (unit ? ` ${unit}` : ''); }
function fmtAxis(n, max) { return Math.abs(max) >= 10000 ? fmtCompact.format(n) : fmtFull.format(n); }

function niceTicks(lo, hi, count = 4) {
  if (lo === hi) { hi = lo + 1; }
  const span = hi - lo;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = a; v <= b + step * 1e-9; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}

function textWidth(str, size = 11) { return [...String(str)].length * size * 0.56; }
function clip(str, maxW, size = 11) {
  const s = String(str);
  if (textWidth(s, size) <= maxW) return s;
  const n = Math.max(1, Math.floor(maxW / (size * 0.56)) - 1);
  return s.slice(0, n) + '…';
}

/** Rounded at the data end (4px), square at the baseline. */
function barPath(x, y, w, hgt, dir) {
  const r = Math.min(4, Math.abs(dir === 'up' || dir === 'down' ? w : hgt) / 2, Math.abs(dir === 'up' || dir === 'down' ? hgt : w));
  if (dir === 'up') return `M${x},${y + hgt}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt}Z`;
  if (dir === 'down') return `M${x},${y}V${y + hgt - r}Q${x},${y + hgt} ${x + r},${y + hgt}H${x + w - r}Q${x + w},${y + hgt} ${x + w},${y + hgt - r}V${y}Z`;
  // right
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt - r}Q${x + w},${y + hgt} ${x + w - r},${y + hgt}H${x}Z`;
}

/**
 * Render a chart. chart = { kind, title, rows:[[label, value]], unit, keepOrder, subtitle }
 * Returns a <figure> that redraws itself when its width changes.
 */
export function renderChart(chart = {}, { height } = {}) {
  const rows = cleanRows(chart.rows);
  const kind = chart.kind || 'bar';
  const fig = h('figure', { class: `chart chart-${kind}`, role: 'group', 'aria-label': chart.title || 'Chart' });
  if (chart.title) fig.appendChild(h('figcaption', { class: 'chart-title' }, chart.title));
  if (chart.subtitle) fig.appendChild(h('div', { class: 'chart-sub' }, chart.subtitle));
  const plot = h('div', { class: 'chart-plot' });
  const tip = h('div', { class: 'chart-tip', role: 'status', 'aria-live': 'polite' });
  tip.hidden = true;
  fig.append(plot, tip);
  if (!rows.length) { plot.appendChild(h('p', { class: 'chart-empty' }, 'No data yet — add some rows.')); return fig; }
  const legend = h('div', { class: 'chart-legend' });
  const table = buildTable(rows, chart, kind);
  table.hidden = true;
  const tbBtn = h('button', { type: 'button', class: 'chart-table-btn link-btn' }, 'Show table');
  tbBtn.addEventListener('click', e => { e.stopPropagation(); table.hidden = !table.hidden; tbBtn.textContent = table.hidden ? 'Show table' : 'Hide table'; });
  fig.append(legend, h('div', { class: 'chart-foot' }, tbBtn), table);

  let lastW = 0;
  const draw = () => {
    const w = Math.round(plot.clientWidth || 320);
    if (w === lastW) return;
    lastW = w;
    plot.replaceChildren();
    legend.replaceChildren();
    const ctx = { w, rows, chart, tip, fig, legend, height };
    let el;
    if (kind === 'column') el = drawColumns(ctx);
    else if (kind === 'line') el = drawLine(ctx);
    else if (kind === 'split') el = drawSplit(ctx);
    else el = drawBars(ctx);
    plot.appendChild(el);
  };
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => draw());
    ro.observe(plot);
  }
  requestAnimationFrame(draw);
  fig._draw = () => { lastW = 0; draw(); };
  return fig;
}

function buildTable(rows, chart, kind) {
  const total = rows.reduce((a, r) => a + r[1], 0);
  const t = h('table', { class: 'chart-table' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Label'), h('th', {}, chart.unit ? `Value (${chart.unit})` : 'Value'), kind === 'split' ? h('th', {}, 'Share') : null)),
    h('tbody', {}, rows.map(r => h('tr', {}, h('td', {}, r[0]), h('td', { class: 'num' }, fmt(r[1])), kind === 'split' ? h('td', { class: 'num' }, total ? Math.round((r[1] / total) * 100) + '%' : '—') : null))));
  return t;
}

function showTip(ctx, x, y, value, label) {
  const { tip, fig } = ctx;
  tip.replaceChildren(h('strong', {}, value), h('span', {}, label));
  tip.hidden = false;
  const fr = fig.getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let left = x - tw / 2, top = y - th - 10;
  left = Math.max(4, Math.min(fr.width - tw - 4, left));
  if (top < 0) top = y + 14;
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}
function hideTip(ctx) { ctx.tip.hidden = true; }

function bindHit(ctx, el, getInfo) {
  el.setAttribute('tabindex', '0');
  const show = (ev) => {
    const info = getInfo();
    const fr = ctx.fig.getBoundingClientRect();
    let x, y;
    if (ev && ev.clientX != null && ev.type !== 'focus') { x = ev.clientX - fr.left; y = ev.clientY - fr.top; }
    else { const r = el.getBoundingClientRect(); x = r.left + r.width / 2 - fr.left; y = r.top - fr.top; }
    showTip(ctx, x, y, info.value, info.label);
    info.mark?.classList.add('lift');
  };
  const hide = () => { hideTip(ctx); getInfo().mark?.classList.remove('lift'); };
  el.addEventListener('pointermove', show);
  el.addEventListener('pointerdown', show);
  el.addEventListener('pointerleave', hide);
  el.addEventListener('focus', show);
  el.addEventListener('blur', hide);
}

// ---------- ranked horizontal bars ----------
function drawBars(ctx) {
  const { w, chart } = ctx;
  const rows = chart.keepOrder ? ctx.rows.slice() : ctx.rows.slice().sort((a, b) => b[1] - a[1]);
  const max = Math.max(0, ...rows.map(r => r[1]));
  const min = Math.min(0, ...rows.map(r => r[1]));
  const rowH = 30, bar = 18;
  const labelW = Math.min(Math.round(w * 0.38), Math.max(...rows.map(r => textWidth(r[0], 12))) + 8);
  const valW = Math.max(...rows.map(r => textWidth(fmt(r[1]), 11))) + 10;
  const x0 = labelW + 4, plotW = Math.max(40, w - x0 - valW);
  const scale = v => ((v - min) / ((max - min) || 1)) * plotW;
  const base = x0 + scale(0);
  const H = rows.length * rowH + 8;
  const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': `${chart.title || 'Bar chart'}: ` + rows.map(r => `${r[0]} ${fmt(r[1])}`).join(', ') });
  s.appendChild(svg('line', { x1: base, x2: base, y1: 2, y2: H - 4, class: 'ch-axis' }));
  rows.forEach((r, i) => {
    const y = 4 + i * rowH + (rowH - bar) / 2;
    const v = r[1];
    const x1 = v >= 0 ? base : x0 + scale(v);
    const bw = Math.abs(scale(v) - scale(0));
    s.appendChild(txt(clip(r[0], labelW - 6, 12), { x: labelW - 4 + 4, y: y + bar / 2 + 4, 'text-anchor': 'end', class: 'ch-label', transform: `translate(-4,0)` }));
    let mark = null;
    if (bw > 0.5) {
      mark = svg('path', { d: v >= 0 ? barPath(x1, y, bw, bar, 'right') : mirrorLeft(x1, y, bw, bar), class: 'ch-s1 ch-mark' });
      s.appendChild(mark);
    }
    s.appendChild(txt(fmt(v), { x: v >= 0 ? x1 + bw + 5 : x1 - 5, y: y + bar / 2 + 4, 'text-anchor': v >= 0 ? 'start' : 'end', class: 'ch-value' }));
    const hit = svg('rect', { x: 0, y: 4 + i * rowH, width: w, height: rowH, class: 'ch-hit', 'aria-label': `${r[0]}: ${fmt(v, chart.unit)}` });
    bindHit(ctx, hit, () => ({ value: fmt(v, chart.unit), label: r[0], mark }));
    s.appendChild(hit);
  });
  return s;
}
function mirrorLeft(x, y, w, hgt) {
  const r = Math.min(4, hgt / 2, w);
  return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + hgt - r}Q${x},${y + hgt} ${x + r},${y + hgt}H${x + w}Z`;
}

// ---------- columns ----------
function drawColumns(ctx) {
  const { w, rows, chart } = ctx;
  const H = ctx.height || 220;
  const vals = rows.map(r => r[1]);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 4);
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const axisW = Math.max(...ticks.map(t => textWidth(fmtAxis(t, hi), 11))) + 8;
  const top = 20, bottom = 26, left = axisW, right = 6;
  const plotW = w - left - right, plotH = H - top - bottom;
  const y = v => top + plotH - ((v - lo) / ((hi - lo) || 1)) * plotH;
  const n = rows.length;
  const slot = plotW / n;
  const bw = Math.max(2, Math.min(24, slot * 0.62));
  const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': `${chart.title || 'Column chart'}: ` + rows.map(r => `${r[0]} ${fmt(r[1])}`).join(', ') });
  for (const t of ticks) {
    s.appendChild(svg('line', { x1: left, x2: w - right, y1: y(t), y2: y(t), class: t === 0 ? 'ch-axis' : 'ch-grid' }));
    s.appendChild(txt(fmtAxis(t, hi), { x: left - 6, y: y(t) + 4, 'text-anchor': 'end', class: 'ch-tick' }));
  }
  const labelEvery = Math.max(1, Math.ceil((Math.max(...rows.map(r => textWidth(r[0], 11))) + 6) / slot));
  let maxI = 0;
  rows.forEach((r, i) => { if (r[1] > rows[maxI][1]) maxI = i; });
  rows.forEach((r, i) => {
    const cx = left + slot * i + slot / 2;
    const v = r[1];
    const y0 = y(0), y1 = y(v);
    const hgt = Math.abs(y1 - y0);
    let mark = null;
    if (hgt > 0.5) {
      mark = svg('path', { d: barPath(cx - bw / 2, Math.min(y0, y1), bw, hgt, v >= 0 ? 'up' : 'down'), class: 'ch-s1 ch-mark' });
      s.appendChild(mark);
    }
    if ((i === maxI || i === n - 1) && n > 1 || n === 1) s.appendChild(txt(fmt(v), { x: cx, y: v >= 0 ? y1 - 6 : y1 + 14, 'text-anchor': 'middle', class: 'ch-value' }));
    if (i % labelEvery === 0 || i === n - 1 && labelEvery === 1) s.appendChild(txt(clip(r[0], slot * labelEvery - 4), { x: cx, y: H - 8, 'text-anchor': 'middle', class: 'ch-tick' }));
    const hit = svg('rect', { x: left + slot * i, y: top - 10, width: slot, height: plotH + 10, class: 'ch-hit', 'aria-label': `${r[0]}: ${fmt(v, chart.unit)}` });
    bindHit(ctx, hit, () => ({ value: fmt(v, chart.unit), label: r[0], mark }));
    s.appendChild(hit);
  });
  return s;
}

// ---------- line ----------
function drawLine(ctx) {
  const { w, rows, chart } = ctx;
  const H = ctx.height || 220;
  const vals = rows.map(r => r[1]);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(...vals, 0), 4);
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const axisW = Math.max(...ticks.map(t => textWidth(fmtAxis(t, hi), 11))) + 8;
  const endLabelW = textWidth(fmt(vals[vals.length - 1]), 11) + 12;
  const top = 14, bottom = 26, left = axisW, right = Math.max(10, endLabelW);
  const plotW = w - left - right, plotH = H - top - bottom;
  const n = rows.length;
  const x = i => left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = v => top + plotH - ((v - lo) / ((hi - lo) || 1)) * plotH;
  const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': `${chart.title || 'Line chart'}: ` + rows.map(r => `${r[0]} ${fmt(r[1])}`).join(', ') });
  for (const t of ticks) {
    s.appendChild(svg('line', { x1: left, x2: left + plotW, y1: y(t), y2: y(t), class: t === lo ? 'ch-axis' : 'ch-grid' }));
    s.appendChild(txt(fmtAxis(t, hi), { x: left - 6, y: y(t) + 4, 'text-anchor': 'end', class: 'ch-tick' }));
  }
  const pts = rows.map((r, i) => [x(i), y(r[1])]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
  if (n > 1) {
    s.appendChild(svg('path', { d: `${line}L${pts[n - 1][0]},${y(Math.max(lo, 0))}L${pts[0][0]},${y(Math.max(lo, 0))}Z`, class: 'ch-area' }));
    s.appendChild(svg('path', { d: line, class: 'ch-line' }));
  }
  const last = pts[n - 1];
  s.appendChild(svg('circle', { cx: last[0], cy: last[1], r: 4, class: 'ch-dot' }));
  s.appendChild(txt(fmt(vals[n - 1]), { x: last[0] + 8, y: last[1] + 4, class: 'ch-value' }));
  const slotW = plotW / Math.max(1, n - 1);
  const labelEvery = Math.max(1, Math.ceil((Math.max(...rows.map(r => textWidth(r[0], 11))) + 8) / Math.max(1, slotW)));
  rows.forEach((r, i) => {
    if (i % labelEvery === 0) s.appendChild(txt(clip(r[0], slotW * labelEvery - 4), { x: x(i), y: H - 8, 'text-anchor': i === 0 && n > 1 ? 'start' : (i === n - 1 && n > 1 ? 'end' : 'middle'), class: 'ch-tick' }));
  });
  // Crosshair that snaps to the nearest point.
  const cross = svg('line', { y1: top, y2: top + plotH, class: 'ch-cross', visibility: 'hidden' });
  const hot = svg('circle', { r: 5, class: 'ch-dot', visibility: 'hidden' });
  s.append(cross, hot);
  const hit = svg('rect', { x: left - 10, y: 0, width: plotW + 20, height: H, class: 'ch-hit', 'aria-label': 'Chart values; use arrow keys' });
  hit.setAttribute('tabindex', '0');
  let cur = n - 1;
  const showAt = (i) => {
    cur = Math.max(0, Math.min(n - 1, i));
    const [px, py] = pts[cur];
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    hot.setAttribute('cx', px); hot.setAttribute('cy', py); hot.setAttribute('visibility', 'visible');
    const fr = ctx.fig.getBoundingClientRect(), sr = s.getBoundingClientRect();
    showTip(ctx, px + sr.left - fr.left, py + sr.top - fr.top, fmt(rows[cur][1], chart.unit), rows[cur][0]);
  };
  const fromEvent = e => { const sr = s.getBoundingClientRect(); const px = e.clientX - sr.left; return Math.round(n === 1 ? 0 : ((px - left) / plotW) * (n - 1)); };
  hit.addEventListener('pointermove', e => showAt(fromEvent(e)));
  hit.addEventListener('pointerdown', e => showAt(fromEvent(e)));
  const hide = () => { cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); hideTip(ctx); };
  hit.addEventListener('pointerleave', hide);
  hit.addEventListener('focus', () => showAt(cur));
  hit.addEventListener('blur', hide);
  hit.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); showAt(cur - 1); } if (e.key === 'ArrowRight') { e.preventDefault(); showAt(cur + 1); } });
  s.appendChild(hit);
  return s;
}

// ---------- part-to-whole: tall segmented bar ----------
export function foldParts(rows, maxParts = 6) {
  const pos = rows.filter(r => r[1] > 0);
  if (pos.length <= maxParts) return pos;
  const sorted = pos.slice().sort((a, b) => b[1] - a[1]);
  const keep = sorted.slice(0, maxParts - 1);
  const rest = sorted.slice(maxParts - 1).reduce((a, r) => a + r[1], 0);
  const order = new Map(pos.map((r, i) => [r, i]));
  keep.sort((a, b) => order.get(a) - order.get(b));
  return [...keep, ['Other', rest]];
}

function drawSplit(ctx) {
  const { w, chart, legend } = ctx;
  const parts = foldParts(ctx.rows);
  const total = parts.reduce((a, r) => a + r[1], 0);
  const H = 28, gap = 2;
  const s = svg('svg', { width: w, height: H + 4, viewBox: `0 0 ${w} ${H + 4}`, class: 'chart-svg', role: 'img', 'aria-label': `${chart.title || 'Parts of a whole'}: ` + parts.map(r => `${r[0]} ${fmt(r[1])} (${Math.round((r[1] / total) * 100)}%)`).join(', ') });
  if (!total) return s;
  const usable = w - gap * (parts.length - 1);
  let x = 0;
  parts.forEach((r, i) => {
    const bw = (r[1] / total) * usable;
    const slot = i + 1;
    const mark = svg('rect', { x, y: 2, width: Math.max(0, bw), height: H, rx: 4, class: `ch-s${slot} ch-mark` });
    s.appendChild(mark);
    const share = Math.round((r[1] / total) * 100) + '%';
    if (textWidth(share, 12) + 12 <= bw) s.appendChild(txt(share, { x: x + 6, y: 2 + H / 2 + 4, class: `ch-in ch-in${slot}` }));
    const hit = svg('rect', { x: x - 1, y: 0, width: bw + 2, height: H + 4, class: 'ch-hit', 'aria-label': `${r[0]}: ${fmt(r[1], chart.unit)}, ${share}` });
    bindHit(ctx, hit, () => ({ value: `${fmt(r[1], chart.unit)} · ${share}`, label: r[0], mark }));
    s.appendChild(hit);
    legend.appendChild(h('span', { class: 'lg-item' }, h('span', { class: `lg-sw ch-bg${slot}` }), h('span', {}, r[0])));
    x += bw + gap;
  });
  return s;
}

// ---------- chart editor ----------
export function editChart(chart) {
  return new Promise(resolve => {
    let result = null;
    const state = { kind: chart?.kind || 'column', title: chart?.title || '', unit: chart?.unit || '', rows: (chart?.rows && chart.rows.length ? chart.rows : [['Mon', 3], ['Tue', 5], ['Wed', 2]]).map(r => [String(r[0] ?? ''), r[1] == null ? '' : String(r[1])]) };
    const preview = h('div', { class: 'chart-preview' });
    const rowsBox = h('div', { class: 'chart-rows' });
    const title = h('input', { class: 'input', placeholder: 'Chart title', value: state.title });
    const unit = h('input', { class: 'input', placeholder: 'Unit (optional), e.g. hours', value: state.unit });
    title.addEventListener('input', () => { state.title = title.value; refresh(); });
    unit.addEventListener('input', () => { state.unit = unit.value; refresh(); });
    const kindHint = h('p', { class: 'hint' });
    const kinds = segmented(KINDS.map(k => ({ value: k.value, label: k.label })), state.kind, v => { state.kind = v; refresh(); });
    const paste = h('textarea', { class: 'input', rows: 3, placeholder: 'Or paste rows: one per line, “label, value” or label<TAB>value' });
    paste.addEventListener('input', () => {
      const lines = paste.value.split(/\r?\n/).map(l => l.split(/\t|,(?=[^,]*$)/)).filter(p => p.length >= 2 && p[0].trim());
      if (lines.length) { state.rows = lines.map(p => [p[0].trim(), p[1].trim()]); renderRows(); refresh(); }
    });
    function renderRows() {
      rowsBox.replaceChildren();
      state.rows.forEach((r, i) => {
        const l = h('input', { class: 'input', placeholder: 'Label', value: r[0], 'aria-label': `Row ${i + 1} label` });
        const v = h('input', { class: 'input num', placeholder: '0', value: r[1], inputmode: 'decimal', 'aria-label': `Row ${i + 1} value` });
        l.addEventListener('input', () => { r[0] = l.value; refresh(); });
        v.addEventListener('input', () => { r[1] = v.value; refresh(); });
        const del = h('button', { type: 'button', class: 'btn icon-btn', 'aria-label': 'Remove row' }, ic('close', { size: 16 }));
        del.addEventListener('click', () => { state.rows.splice(i, 1); renderRows(); refresh(); });
        rowsBox.appendChild(h('div', { class: 'chart-row' }, l, v, del));
      });
    }
    function refresh() {
      kindHint.textContent = KINDS.find(k => k.value === state.kind)?.hint || '';
      const c = toChart();
      const bad = state.rows.filter(r => r[0].trim() && r[1] !== '' && !Number.isFinite(parseNum(r[1]))).length;
      preview.replaceChildren(renderChart(c), bad ? h('p', { class: 'hint warn' }, `${bad} value${bad > 1 ? 's are' : ' is'} not a number and will be left out.`) : null);
      if (state.kind === 'split' && cleanRows(c.rows).filter(r => r[1] > 0).length > 6) preview.appendChild(h('p', { class: 'hint' }, 'More than 6 parts: the smallest are grouped as “Other”.'));
    }
    const toChart = () => ({ kind: state.kind, title: state.title.trim(), unit: state.unit.trim(), rows: state.rows.filter(r => r[0].trim() || r[1] !== '').map(r => [r[0].trim(), Number.isFinite(parseNum(r[1])) ? parseNum(r[1]) : r[1]]) });
    const addRow = btn('Add row', { icon: 'plus', cls: 'ghost small', onClick: () => { state.rows.push(['', '']); renderRows(); rowsBox.lastChild?.querySelector('input')?.focus(); } });
    const actions = [];
    if (chart) actions.push(btn('Delete', { cls: 'ghost danger', onClick: async () => { if (await confirmDialog('Delete this chart?', { ok: 'Delete', danger: true })) { result = 'delete'; s.close(); } } }));
    actions.push(btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn('Save', { cls: 'primary', onClick: () => { result = toChart(); s.close(); } }));
    const s = sheet({
      title: chart ? 'Edit chart' : 'New chart', full: true,
      content: h('div', { class: 'stack' }, title, kinds, kindHint, preview, h('div', { class: 'field-label' }, 'Data'), rowsBox, addRow, paste, unit),
      actions, onClose: () => resolve(result),
    });
    renderRows();
    refresh();
  });
}
