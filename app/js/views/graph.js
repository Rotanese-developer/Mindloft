// Mindloft — connection map.
// Global map of a space, and a fixed one-hop local map for a single note.
// Force-directed layout (Barnes–Hut) drawn on a canvas. Filters use each
// object's own properties (type, tags, space) only.

import * as S from '../store.js';
import { h, ic, iconBtn, sheet, toggle, settingRow, shareOrDownload, toast, displayTitle } from '../ui.js';
import { titleKey } from '../core/text.js';
import { go } from '../router.js';
import { safeFileName, localDateKey } from '../core/util.js';

const ICON_PATHS = new Map();
async function iconPath(name) {
  if (!ICON_PATHS.size) {
    const { icon } = await import('../icons.js');
    ICON_PATHS.set('__icon', icon);
  }
  if (!ICON_PATHS.has(name)) {
    const svgStr = ICON_PATHS.get('__icon')(name);
    const d = /<path d="([^"]+)"/.exec(svgStr)?.[1] || '';
    ICON_PATHS.set(name, new Path2D(d));
  }
  return ICON_PATHS.get(name);
}

// ---------- graph data ----------
export function buildGlobal({ spaceIds = S.visibleSpaceIds(), types = null, showTags = true, showOrphans = true } = {}) {
  const objs = S.objects({ spaceIds }).filter(o => (!types || types.has(o.typeId)) && o.typeId !== 'aichat');
  const nodes = new Map();
  const edges = [];
  for (const o of objs) nodes.set(o.id, objNode(o));
  const byKey = new Map();
  for (const o of objs) { const k = titleKey(o.title); if (k && !byKey.has(k)) byKey.set(k, o.id); }
  const seen = new Set();
  for (const o of objs) {
    for (const t of S.outgoing(o).resolved) {
      if (!nodes.has(t.id) || t.id === o.id) continue;
      const key = o.id < t.id ? o.id + '|' + t.id : t.id + '|' + o.id;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ a: o.id, b: t.id, kind: 'link' });
    }
    if (showTags) for (const tag of S.objectTags(o)) {
      const tid = 'tag:' + titleKey(tag);
      if (!nodes.has(tid)) nodes.set(tid, tagNode(tag));
      edges.push({ a: o.id, b: tid, kind: 'tag' });
    }
  }
  let list = [...nodes.values()];
  if (!showOrphans) {
    const deg = new Map();
    for (const e of edges) { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); }
    list = list.filter(n => deg.get(n.id));
  }
  return { nodes: list, edges };
}

/** Exactly one hop from the note: what it links to, what links to it, and its tags. */
export function buildLocal(obj, { showTags = true } = {}) {
  const nodes = new Map([[obj.id, { ...objNode(obj), center: true }]]);
  const edges = [];
  for (const t of S.outgoing(obj).resolved) { nodes.set(t.id, objNode(t)); edges.push({ a: obj.id, b: t.id, kind: 'link' }); }
  for (const b of S.backlinks(obj)) { if (!nodes.has(b.id)) nodes.set(b.id, objNode(b)); if (!edges.some(e => e.b === b.id)) edges.push({ a: b.id, b: obj.id, kind: 'link' }); }
  if (showTags) for (const tag of S.objectTags(obj)) { const tid = 'tag:' + titleKey(tag); nodes.set(tid, tagNode(tag)); edges.push({ a: obj.id, b: tid, kind: 'tag' }); }
  return { nodes: [...nodes.values()], edges };
}

function objNode(o) {
  const t = S.typeOf(o);
  return { id: o.id, kind: 'obj', label: displayTitle(o), typeId: o.typeId, icon: t?.icon || 'page', color: t?.color || 'slate' };
}
function tagNode(name) { return { id: 'tag:' + titleKey(name), kind: 'tag', label: '#' + name, tag: name, color: S.tagColor(name) }; }

// ---------- layout (force simulation with Barnes–Hut repulsion) ----------
class Quad {
  constructor(x, y, s) { this.x = x; this.y = y; this.s = s; this.m = 0; this.cx = 0; this.cy = 0; this.node = null; this.kids = null; }
  insert(n) {
    if (!this.m && !this.kids) { this.node = n; this.m = 1; this.cx = n.x; this.cy = n.y; return; }
    if (!this.kids) {
      if (this.s < 1e-3) { this.m++; return; }
      const old = this.node; this.node = null;
      this.kids = [0, 1, 2, 3].map(i => new Quad(this.x + (i & 1) * this.s / 2, this.y + (i >> 1) * this.s / 2, this.s / 2));
      this.put(old);
    }
    this.put(n);
    this.cx = (this.cx * this.m + n.x) / (this.m + 1);
    this.cy = (this.cy * this.m + n.y) / (this.m + 1);
    this.m++;
  }
  put(n) { const i = (n.x >= this.x + this.s / 2 ? 1 : 0) + (n.y >= this.y + this.s / 2 ? 2 : 0); this.kids[i].insert(n); }
}

export class Layout {
  constructor(nodes, edges, { fixedCenter = false, cache = null } = {}) {
    this.nodes = nodes;
    this.index = new Map(nodes.map(n => [n.id, n]));
    this.edges = edges.map(e => ({ a: this.index.get(e.a), b: this.index.get(e.b), kind: e.kind })).filter(e => e.a && e.b);
    const golden = Math.PI * (3 - Math.sqrt(5));
    nodes.forEach((n, i) => {
      const c = cache?.get(n.id);
      if (c) { n.x = c.x; n.y = c.y; }
      else if (n.center) { n.x = 0; n.y = 0; }
      else { const r = 30 * Math.sqrt(i + 1); n.x = Math.cos(i * golden) * r; n.y = Math.sin(i * golden) * r; }
      n.vx = 0; n.vy = 0;
      if (fixedCenter && n.center) n.fixed = true;
    });
    const deg = new Map();
    for (const e of this.edges) { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); }
    for (const n of nodes) n.deg = deg.get(n) || 0;
    this.alpha = cache && nodes.every(n => cache.has(n.id)) ? 0.08 : 1;
  }
  tick() {
    const nodes = this.nodes;
    if (!nodes.length) return;
    const a = this.alpha;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of nodes) { if (n.x < minX) minX = n.x; if (n.y < minY) minY = n.y; if (n.x > maxX) maxX = n.x; if (n.y > maxY) maxY = n.y; }
    const size = Math.max(maxX - minX, maxY - minY) + 1;
    const root = new Quad(minX, minY, size);
    for (const n of nodes) root.insert(n);
    const K = 7000, theta2 = 0.81;
    for (const n of nodes) {
      const stack = [root];
      while (stack.length) {
        const q = stack.pop();
        if (!q.m) continue;
        const dx = q.cx - n.x, dy = q.cy - n.y;
        const d2 = dx * dx + dy * dy + 0.01;
        if (!q.kids || (q.s * q.s) / d2 < theta2) {
          if (q.node === n && q.m === 1) continue;
          const f = (K * q.m * a) / d2;
          const d = Math.sqrt(d2);
          n.vx -= (dx / d) * Math.min(f, 40);
          n.vy -= (dy / d) * Math.min(f, 40);
        } else stack.push(...q.kids);
      }
    }
    for (const e of this.edges) {
      const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const L = e.kind === 'tag' ? 105 : 130;
      const f = ((d - L) / d) * 0.06 * a;
      const wa = 1 / (1 + e.a.deg * 0.15), wb = 1 / (1 + e.b.deg * 0.15);
      e.a.vx += dx * f * wb; e.a.vy += dy * f * wb;
      e.b.vx -= dx * f * wa; e.b.vy -= dy * f * wa;
    }
    // Keep nodes (and the labels under them) from sitting on top of each other.
    if (nodes.length <= 400) {
      const MINX = 96, MINY = 58;
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const q = nodes[j];
          const dx = q.x - p.x, dy = q.y - p.y;
          const ox = MINX - Math.abs(dx), oy = MINY - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          // Push apart along the axis that needs the smaller move.
          const push = 0.5 * Math.max(a, 0.15);
          if (ox / MINX < oy / MINY) { const m = (dx < 0 ? -1 : 1) * ox * push; p.vx -= m; q.vx += m; }
          else { const m = (dy < 0 ? -1 : 1) * oy * push; p.vy -= m; q.vy += m; }
        }
      }
    }
    for (const n of nodes) {
      n.vx -= n.x * 0.008 * a; n.vy -= n.y * 0.008 * a;
      if (n.fixed || n.drag) { n.vx = 0; n.vy = 0; continue; }
      n.vx *= 0.55; n.vy *= 0.55;
      n.x += Math.max(-30, Math.min(30, n.vx));
      n.y += Math.max(-30, Math.min(30, n.vy));
    }
    this.alpha = Math.max(0, a * 0.985 - 0.0005);
  }
  run(n) { for (let i = 0; i < n && this.alpha > 0.005; i++) this.tick(); }
  bounds() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of this.nodes) { minX = Math.min(minX, n.x); minY = Math.min(minY, n.y); maxX = Math.max(maxX, n.x); maxY = Math.max(maxY, n.y); }
    if (!this.nodes.length) return { minX: -100, minY: -100, maxX: 100, maxY: 100 };
    // Room for the labels under each node (they can be wider than the node).
    return { minX: minX - 90, minY: minY - 40, maxX: maxX + 90, maxY: maxY + 60 };
  }
}

const layoutCache = new Map(); // key -> Map(id -> {x,y})

// ---------- canvas view ----------
/**
 * Mount an interactive graph.
 * opts: { mode: 'global'|'local', obj, spaceIds, onOpen(id), height }
 */
export function mountGraph(host, opts = {}) {
  const state = {
    showTags: S.getLocalRaw('graphShowTags', true),
    showLabels: S.getLocalRaw('graphShowLabels', true),
    showOrphans: S.getLocalRaw('graphShowOrphans', true),
    types: null,
    k: 1, tx: 0, ty: 0,
    selected: null, hover: null,
  };
  const wrap = h('div', { class: `graph-wrap graph-${opts.mode || 'global'}` });
  const canvas = h('canvas', { class: 'graph-canvas', role: 'img', 'aria-label': opts.mode === 'local' ? 'Connections of this note' : 'Connection map' });
  const card = h('div', { class: 'graph-card' });
  card.hidden = true;
  const empty = h('div', { class: 'graph-empty' });
  empty.hidden = true;
  const tagsBtn = iconBtn('hash', 'Show tags', () => { state.showTags = !state.showTags; S.setSetting('graphShowTags', state.showTags); rebuild(); paintToggles(); }, 'gt');
  const linksBtn = iconBtn('text', 'Show labels', () => { state.showLabels = !state.showLabels; S.setSetting('graphShowLabels', state.showLabels); draw(); paintToggles(); }, 'gt');
  const bar = h('div', { class: 'graph-bar', role: 'toolbar', 'aria-label': 'Map tools' },
    tagsBtn, linksBtn, h('span', { class: 'gb-sep' }),
    iconBtn('download', 'Download as image', () => download()),
    iconBtn('fit', 'Fit to screen', () => fit(true)),
    iconBtn('zoomOut', 'Zoom out', () => zoomBy(1 / 1.35)),
    iconBtn('zoomIn', 'Zoom in', () => zoomBy(1.35)),
    opts.mode === 'local' ? iconBtn('graph', 'Open full map', () => go('#/graph')) : iconBtn('filter', 'Filters', () => filters()));
  const list = h('ul', { class: 'sr-only graph-list' });
  wrap.append(canvas, empty, card, bar, list);
  host.appendChild(wrap);
  const ctx2d = canvas.getContext('2d');
  let layout = null, raf = 0, destroyed = false, colors = null;

  function paintToggles() {
    tagsBtn.classList.toggle('on', state.showTags); tagsBtn.setAttribute('aria-pressed', String(state.showTags));
    linksBtn.classList.toggle('on', state.showLabels); linksBtn.setAttribute('aria-pressed', String(state.showLabels));
  }
  paintToggles();

  function cacheKey() { return opts.mode === 'local' ? 'local:' + opts.obj.id : 'global:' + [...(opts.spaceIds || S.visibleSpaceIds())].sort().join(','); }

  function rebuild() {
    const data = opts.mode === 'local'
      ? buildLocal(S.get(opts.obj.id) || opts.obj, { showTags: state.showTags })
      : buildGlobal({ spaceIds: opts.spaceIds || S.visibleSpaceIds(), types: state.types, showTags: state.showTags, showOrphans: state.showOrphans });
    const key = cacheKey();
    layout = new Layout(data.nodes, data.edges, { fixedCenter: opts.mode === 'local', cache: layoutCache.get(key) });
    layout.run(layout.alpha >= 1 ? Math.min(220, 40 + data.nodes.length) : 20);
    empty.hidden = data.nodes.length > (opts.mode === 'local' ? 1 : 0);
    empty.replaceChildren(ic('graph', { size: 32 }), h('p', {}, opts.mode === 'local' ? 'No connections yet. Link notes with [[Title]] or add #tags.' : 'Nothing to show yet. Create notes and link them with [[Title]].'));
    list.replaceChildren(...data.nodes.slice(0, 300).map(n => h('li', {}, n.label)));
    fit(false);
    animate();
  }

  function saveCache() {
    if (!layout) return;
    layoutCache.set(cacheKey(), new Map(layout.nodes.map(n => [n.id, { x: n.x, y: n.y }])));
  }

  function size() {
    const r = wrap.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    canvas.style.width = r.width + 'px';
    canvas.style.height = r.height + 'px';
    state.dpr = dpr; state.w = r.width; state.h = r.height;
  }

  function fit(animated) {
    if (!layout) return;
    size();
    const b = layout.bounds();
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const k = Math.max(0.15, Math.min(1.25, Math.min(state.w / bw, (state.h - 56) / bh)));
    const tx = state.w / 2 - ((b.minX + b.maxX) / 2) * k;
    const ty = (state.h - 56) / 2 - ((b.minY + b.maxY) / 2) * k;
    if (animated) tween(k, tx, ty); else { state.k = k; state.tx = tx; state.ty = ty; draw(); }
  }
  function tween(k, tx, ty) {
    const k0 = state.k, x0 = state.tx, y0 = state.ty, t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 220), e = 1 - Math.pow(1 - p, 3);
      state.k = k0 + (k - k0) * e; state.tx = x0 + (tx - x0) * e; state.ty = y0 + (ty - y0) * e;
      draw();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function zoomBy(f, cx = state.w / 2, cy = state.h / 2) {
    const k = Math.max(0.1, Math.min(4, state.k * f));
    const wx = (cx - state.tx) / state.k, wy = (cy - state.ty) / state.k;
    state.k = k; state.tx = cx - wx * k; state.ty = cy - wy * k;
    draw();
  }

  function animate() {
    cancelAnimationFrame(raf);
    const loop = () => {
      if (destroyed || !layout) return;
      if (layout.alpha > 0.005) { layout.tick(); layout.tick(); draw(); raf = requestAnimationFrame(loop); }
      else { saveCache(); draw(); }
    };
    raf = requestAnimationFrame(loop);
  }

  function readColors() {
    const cs = getComputedStyle(wrap);
    const get = v => cs.getPropertyValue(v).trim();
    const named = {};
    for (const c of S.COLORS) named[c] = get('--c-' + c) || '#888';
    colors = { bg: get('--graph-bg') || get('--surface'), node: get('--surface-2'), border: get('--border'), text: get('--text'), text2: get('--text-2'), edge: get('--graph-edge') || get('--border'), accent: get('--accent'), tagInk: get('--tag-ink') || '#fff', named };
  }

  async function draw() {
    if (destroyed || !layout) return;
    if (!colors) readColors();
    const c = ctx2d, dpr = state.dpr || 1, k = state.k;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.setTransform(dpr * k, 0, 0, dpr * k, dpr * state.tx, dpr * state.ty);
    const sel = state.selected;
    const neighbors = new Set();
    if (sel) for (const e of layout.edges) { if (e.a === sel) neighbors.add(e.b); if (e.b === sel) neighbors.add(e.a); }
    // edges
    c.lineWidth = 1.2 / k;
    for (const e of layout.edges) {
      const hot = sel && (e.a === sel || e.b === sel);
      c.strokeStyle = hot ? colors.accent : colors.edge;
      c.globalAlpha = sel && !hot ? 0.35 : 1;
      c.beginPath(); c.moveTo(e.a.x, e.a.y); c.lineTo(e.b.x, e.b.y); c.stroke();
    }
    c.globalAlpha = 1;
    const lod = k < 0.4;
    const fontPx = Math.min(16, Math.max(11, 12 / k)); // labels stay readable (≥12px on screen) when zoomed out
    for (const n of layout.nodes) {
      const dim = sel && n !== sel && !neighbors.has(n);
      c.globalAlpha = dim ? 0.35 : 1;
      if (n.kind === 'tag') {
        c.font = `600 ${fontPx}px system-ui, -apple-system, sans-serif`;
        const tw = c.measureText(n.label).width;
        const w = tw + 14, hh = 20;
        n.hw = w / 2; n.hh = hh / 2;
        c.fillStyle = colors.named[n.color] || '#9a5b3c';
        roundRect(c, n.x - w / 2, n.y - hh / 2, w, hh, 10); c.fill();
        if (n === sel || n === state.hover) { c.lineWidth = 2 / k; c.strokeStyle = colors.accent; c.stroke(); }
        if (!lod) { c.fillStyle = colors.tagInk; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n.label, n.x, n.y + 0.5); }
      } else {
        const s = n.center ? 40 : 32;
        n.hw = s / 2; n.hh = s / 2;
        c.fillStyle = colors.node;
        roundRect(c, n.x - s / 2, n.y - s / 2, s, s, 8); c.fill();
        c.lineWidth = (n === sel || n.center ? 2 : 1) / k;
        c.strokeStyle = n === sel || n.center ? colors.accent : colors.border;
        c.stroke();
        if (!lod) {
          const p = await iconPath(n.icon);
          if (destroyed) return;
          c.save();
          const sc = (s * 0.55) / 24;
          c.translate(n.x - 12 * sc, n.y - 12 * sc);
          c.scale(sc, sc);
          c.lineWidth = 1.9; c.lineCap = 'round'; c.lineJoin = 'round';
          c.strokeStyle = colors.named[n.color] || colors.text2;
          c.stroke(p);
          c.restore();
        }
        if ((state.showLabels && k > 0.55) || n === sel || n === state.hover || n.center) {
          c.font = `${n.center ? 600 : 500} ${fontPx}px system-ui, -apple-system, sans-serif`;
          c.fillStyle = dim ? colors.text2 : colors.text;
          c.textAlign = 'center'; c.textBaseline = 'top';
          c.fillText(trunc(c, n.label, 130), n.x, n.y + s / 2 + 4);
        }
      }
    }
    c.globalAlpha = 1;
  }

  function trunc(c, s, max) {
    if (c.measureText(s).width <= max) return s;
    let t = s;
    while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  }

  // ---------- pointer interaction ----------
  const pointers = new Map();
  let drag = null, pinch = null, moved = false;
  const toWorld = (x, y) => [(x - state.tx) / state.k, (y - state.ty) / state.k];
  const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = (x, y) => {
    const [wx, wy] = toWorld(x, y);
    let best = null;
    for (const n of layout?.nodes || []) {
      const pad = 6 / state.k;
      if (Math.abs(wx - n.x) <= (n.hw || 16) + pad && Math.abs(wy - n.y) <= (n.hh || 16) + pad) best = n;
    }
    return best;
  };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.set(e.pointerId, p);
    moved = false;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: state.k, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
      drag = null;
      return;
    }
    const n = hit(...p);
    drag = n ? { node: n, start: p } : { pan: true, start: p, tx: state.tx, ty: state.ty };
    if (n) { n.drag = true; }
  });
  canvas.addEventListener('pointermove', e => {
    const p = local(e);
    if (!pointers.has(e.pointerId)) {
      const n = hit(...p);
      if (n !== state.hover) { state.hover = n; canvas.style.cursor = n ? 'pointer' : 'grab'; draw(); }
      return;
    }
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const k = Math.max(0.1, Math.min(4, pinch.k * (d / pinch.d)));
      const wx = (pinch.cx - state.tx) / state.k, wy = (pinch.cy - state.ty) / state.k;
      state.k = k; state.tx = pinch.cx - wx * k; state.ty = pinch.cy - wy * k;
      moved = true;
      draw();
      return;
    }
    if (!drag) return;
    if (Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) > 4) moved = true;
    if (!moved) return;
    if (drag.pan) { state.tx = drag.tx + p[0] - drag.start[0]; state.ty = drag.ty + p[1] - drag.start[1]; draw(); }
    else if (drag.node) {
      const [wx, wy] = toWorld(...p);
      drag.node.x = wx; drag.node.y = wy;
      layout.alpha = Math.max(layout.alpha, 0.15);
      animate();
    }
  });
  const end = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!drag) return;
    if (drag.node) { drag.node.drag = false; if (!moved) select(drag.node); saveCache(); }
    else if (!moved) select(null);
    drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoomBy(Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
  canvas.addEventListener('dblclick', e => { const n = hit(...local(e)); if (n) open(n); });

  function select(n) {
    if (n && state.selected === n) { open(n); return; }
    state.selected = n;
    draw();
    if (!n) { card.hidden = true; return; }
    card.hidden = false;
    const isTag = n.kind === 'tag';
    const o = isTag ? null : S.get(n.id);
    const deg = layout.edges.filter(e => e.a === n || e.b === n).length;
    card.replaceChildren(
      h('div', { class: 'gc-main' }, h('div', { class: 'gc-title' }, n.label), h('div', { class: 'gc-sub' }, isTag ? `${S.objectsWithTag(n.tag).length} notes` : `${S.typeOf(o)?.name || 'Page'} · ${deg} connection${deg === 1 ? '' : 's'}`)),
      h('button', { type: 'button', class: 'btn primary small', onclick: () => open(n) }, 'Open'));
  }
  function open(n) {
    if (n.kind === 'tag') go(`#/tag/${encodeURIComponent(n.tag)}`);
    else if (opts.onOpen) opts.onOpen(n.id);
    else go(`#/o/${encodeURIComponent(n.id)}`);
  }

  function filters() {
    const typeList = S.types().filter(t => t.id !== 'aichat');
    const chosen = new Set(state.types || typeList.map(t => t.id));
    const box = h('div', { class: 'stack' },
      settingRow('Show tags', toggle(state.showTags, v => { state.showTags = v; S.setSetting('graphShowTags', v); paintToggles(); })),
      settingRow('Show notes without connections', toggle(state.showOrphans, v => { state.showOrphans = v; S.setSetting('graphShowOrphans', v); })),
      settingRow('Include linked spaces', toggle(S.getSetting('includeLinkedSpaces'), v => S.setSetting('includeLinkedSpaces', v)), 'Spaces you linked together appear in one map.'),
      h('div', { class: 'field-label' }, 'Types'),
      h('div', { class: 'chips' }, typeList.map(t => {
        const c = h('button', { type: 'button', class: `chip${chosen.has(t.id) ? ' on' : ''}` }, t.plural || t.name);
        c.addEventListener('click', () => { chosen.has(t.id) ? chosen.delete(t.id) : chosen.add(t.id); c.classList.toggle('on'); });
        return c;
      })));
    sheet({ title: 'Map filters', content: box, onClose: () => { state.types = chosen.size === typeList.length ? null : chosen; opts.spaceIds = null; rebuild(); } });
  }

  async function download() {
    if (!layout || !layout.nodes.length) { toast('Nothing to download yet.'); return; }
    if (!colors) readColors();
    const b = layout.bounds();
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const scale = Math.min(2, 6000 / Math.max(bw, bh));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(bw * scale));
    out.height = Math.max(1, Math.round(bh * scale));
    const c = out.getContext('2d');
    c.fillStyle = colors.bg || '#ffffff';
    c.fillRect(0, 0, out.width, out.height);
    await drawWith(c, scale, -b.minX * scale, -b.minY * scale);
    out.toBlob(blob => { if (blob) shareOrDownload(blob, safeFileName(`Mindloft map ${localDateKey()}`) + '.png'); else toast('Could not create the image.'); }, 'image/png');
  }
  /** Draw the whole map into an export canvas (all labels shown). */
  async function drawWith(c, k, tx, ty) {
    c.setTransform(k, 0, 0, k, tx, ty);
    c.lineWidth = 1.2 / k;
    c.strokeStyle = colors.edge;
    for (const e of layout.edges) { c.beginPath(); c.moveTo(e.a.x, e.a.y); c.lineTo(e.b.x, e.b.y); c.stroke(); }
    for (const n of layout.nodes) {
      if (n.kind === 'tag') {
        c.font = '600 11px system-ui, -apple-system, sans-serif';
        const w = c.measureText(n.label).width + 14;
        c.fillStyle = colors.named[n.color] || '#9a5b3c';
        roundRect(c, n.x - w / 2, n.y - 10, w, 20, 10); c.fill();
        c.fillStyle = colors.tagInk; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n.label, n.x, n.y + 0.5);
      } else {
        const s = n.center ? 40 : 32;
        c.fillStyle = colors.node; roundRect(c, n.x - s / 2, n.y - s / 2, s, s, 8); c.fill();
        c.lineWidth = 1 / k; c.strokeStyle = colors.border; c.stroke();
        const p = await iconPath(n.icon);
        c.save(); const sc = (s * 0.55) / 24; c.translate(n.x - 12 * sc, n.y - 12 * sc); c.scale(sc, sc);
        c.lineWidth = 1.9; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = colors.named[n.color] || colors.text2; c.stroke(p); c.restore();
        c.font = '500 11px system-ui, -apple-system, sans-serif'; c.fillStyle = colors.text; c.textAlign = 'center'; c.textBaseline = 'top';
        c.fillText(trunc(c, n.label, 130), n.x, n.y + s / 2 + 4);
      }
    }
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { const w = state.w, hh = state.h; size(); if (w && (Math.abs(w - state.w) > 40 || Math.abs(hh - state.h) > 40)) fit(false); else draw(); }) : null;
  ro?.observe(wrap);
  const offTheme = S.on('settings', () => { colors = null; draw(); });
  const themeObs = new MutationObserver(() => { colors = null; draw(); });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  requestAnimationFrame(() => { size(); rebuild(); });

  return {
    el: wrap,
    refresh: rebuild,
    destroy() { destroyed = true; cancelAnimationFrame(raf); saveCache(); ro?.disconnect(); offTheme(); themeObs.disconnect(); wrap.remove(); },
  };
}

function roundRect(c, x, y, w, hh, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + hh, r);
  c.arcTo(x + w, y + hh, x, y + hh, r);
  c.arcTo(x, y + hh, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// ---------- full-screen map route ----------
export function graphView(ctx) {
  const host = ctx.host;
  host.classList.add('view-graph');
  const sp = S.currentSpace();
  host.appendChild(h('header', { class: 'topbar' },
    iconBtn('back', 'Back', () => history.length > 1 ? history.back() : go('#/')),
    h('div', { class: 'topbar-title' }, h('span', {}, 'Map'), h('small', {}, `${sp?.icon || ''} ${sp?.name || ''}${S.visibleSpaceIds().size > 1 ? ' + linked spaces' : ''}`)),
    h('span', { class: 'topbar-spacer' })));
  const stage = h('div', { class: 'graph-stage' });
  host.appendChild(stage);
  const g = mountGraph(stage, { mode: 'global' });
  return { destroy: () => g.destroy(), manageScroll: true };
}
