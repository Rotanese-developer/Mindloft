// Mindloft — small UI toolkit: element builder, toasts, sheets, dialogs, menus, pickers, formatting.

import { icon } from './icons.js';
import { escapeHtml, parseDateKey, localDateKey, formatBytes } from './core/util.js';
import * as S from './store.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Hyperscript: h('div', {class:'x', onclick: fn}, child, 'text', [more]) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

export function ic(name, opts) {
  const span = document.createElement('span');
  span.className = 'icw';
  span.innerHTML = icon(name, opts);
  return span;
}

/** A button with an icon and optional label. */
export function btn(label, { icon: name, cls = '', onClick, title, attrs = {} } = {}) {
  const b = h('button', { type: 'button', class: `btn ${cls}`, title: title || (name && !label ? '' : null), 'aria-label': title || label || name, ...attrs });
  if (name) b.appendChild(ic(name));
  if (label) b.appendChild(h('span', { class: 'btn-label' }, label));
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

export function iconBtn(name, title, onClick, cls = '') {
  return btn('', { icon: name, title, onClick, cls: `icon-btn ${cls}` });
}

// ---------- toasts ----------
let toastHost = null;
export function toast(message, { action, onAction, duration = 3200, kind = '' } = {}) {
  if (!toastHost) { toastHost = h('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(toastHost); }
  const t = h('div', { class: `toast ${kind}` }, h('span', {}, message));
  if (action) t.appendChild(h('button', { type: 'button', class: 'toast-action', onclick: () => { onAction?.(); dismiss(); } }, action));
  toastHost.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  let timer = setTimeout(dismiss, duration);
  function dismiss() { clearTimeout(timer); t.classList.remove('in'); setTimeout(() => t.remove(), 250); }
  return dismiss;
}

// ---------- sheets (modal panels that slide up) ----------
const openSheets = [];
export function sheet({ title = '', content, actions = [], onClose, cls = '', full = false, closeLabel = 'Close', noHeader = false } = {}) {
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const body = h('div', { class: 'sheet-body' });
  if (content) append(body, [content]);
  const head = noHeader ? null : h('div', { class: 'sheet-head' },
    h('div', { class: 'sheet-title' }, title),
    iconBtn('close', closeLabel, () => close()));
  const foot = actions.length ? h('div', { class: 'sheet-foot' }, actions) : null;
  const panel = h('div', { class: `sheet ${full ? 'sheet-full' : ''} ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog' }, head, body, foot);
  const wrap = h('div', { class: 'sheet-wrap' }, backdrop, panel);
  backdrop.addEventListener('click', () => close());
  document.body.appendChild(wrap);
  const prevFocus = document.activeElement;
  requestAnimationFrame(() => wrap.classList.add('in'));
  let closed = false;
  const api = { el: panel, body, wrap, close, get closed() { return closed; } };
  function close(result) {
    if (closed) return;
    closed = true;
    wrap.classList.remove('in');
    const i = openSheets.indexOf(api);
    if (i >= 0) openSheets.splice(i, 1);
    setTimeout(() => wrap.remove(), 220);
    try { prevFocus?.focus?.({ preventScroll: true }); } catch {}
    onClose?.(result);
  }
  openSheets.push(api);
  return api;
}
export function closeTopSheet() { const s = openSheets[openSheets.length - 1]; if (s) { s.close(); return true; } return false; }
export function anySheetOpen() { return openSheets.length > 0; }
/** Close every open sheet (used when leaving a page, e.g. Back). */
export function closeAllSheets() { for (const s of [...openSheets].reverse()) s.close(); }

export function confirmDialog(message, { ok = 'OK', cancel = 'Cancel', danger = false, title = '' } = {}) {
  return new Promise(resolve => {
    let result = false;
    const s = sheet({
      title, cls: 'sheet-small',
      content: h('p', { class: 'dialog-text' }, message),
      actions: [
        btn(cancel, { cls: 'ghost', onClick: () => s.close() }),
        btn(ok, { cls: danger ? 'danger' : 'primary', onClick: () => { result = true; s.close(); } }),
      ],
      onClose: () => resolve(result),
    });
    setTimeout(() => s.el.querySelector('.sheet-foot .btn:last-child')?.focus(), 50);
  });
}

export function promptDialog(title, { value = '', placeholder = '', ok = 'Save', multiline = false, type = 'text', hint = '' } = {}) {
  return new Promise(resolve => {
    let result = null;
    const input = multiline
      ? h('textarea', { class: 'input', rows: 5, placeholder })
      : h('input', { class: 'input', type, placeholder, autocomplete: 'off' });
    input.value = value;
    const submit = () => { result = input.value; s.close(); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !multiline && !e.isComposing) { e.preventDefault(); submit(); } });
    const s = sheet({
      title, cls: 'sheet-small',
      content: h('div', { class: 'stack' }, input, hint ? h('p', { class: 'hint' }, hint) : null),
      actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn(ok, { cls: 'primary', onClick: submit })],
      onClose: () => resolve(result),
    });
    setTimeout(() => { input.focus(); input.select?.(); }, 60);
  });
}

/** Action sheet / menu. items: [{label, icon, onClick, danger, checked, hint, disabled}] or '-' separators. */
export function menu(items, { title = '' } = {}) {
  const list = h('div', { class: 'menu-list', role: 'menu' });
  const s = sheet({ title, content: list, cls: 'sheet-menu', noHeader: !title });
  for (const it of items) {
    if (!it) continue;
    if (it === '-') { list.appendChild(h('div', { class: 'menu-sep' })); continue; }
    const row = h('button', { type: 'button', class: `menu-item ${it.danger ? 'danger' : ''}`, role: 'menuitem', disabled: it.disabled || null },
      it.icon ? ic(it.icon) : h('span', { class: 'icw' }),
      h('span', { class: 'menu-label' }, it.label, it.hint ? h('small', { class: 'menu-hint' }, it.hint) : null),
      it.checked ? ic('check', { cls: 'menu-check' }) : null);
    row.addEventListener('click', () => { s.close(); setTimeout(() => it.onClick?.(), 10); });
    list.appendChild(row);
  }
  if (!title) list.appendChild(h('button', { type: 'button', class: 'menu-item menu-cancel', onclick: () => s.close() }, h('span', { class: 'icw' }), h('span', { class: 'menu-label' }, 'Cancel')));
  return s;
}

// ---------- type & object display ----------
export function typeIconName(t) { return t?.icon || 'page'; }

export function objIcon(o, size = 18) {
  const t = S.typeOf(o);
  const el = h('span', { class: `obj-icon c-${t?.color || 'slate'}` });
  if (o?.icon) el.textContent = o.icon;
  else el.innerHTML = icon(typeIconName(t), { size });
  return el;
}

export function displayTitle(o) {
  if (!o) return 'Untitled';
  return (o.title || '').trim() || (S.typeOf(o)?.id === 'daily' ? formatDateKey(o.data?.daily || o.props?.date) : 'Untitled');
}

export function objRow(o, { onClick, sub, right, snippetEl } = {}) {
  const t = S.typeOf(o);
  const row = h('button', { type: 'button', class: 'obj-row', dataset: { id: o.id } },
    objIcon(o),
    h('span', { class: 'obj-row-main' },
      h('span', { class: 'obj-row-title' }, displayTitle(o)),
      snippetEl || h('span', { class: 'obj-row-sub' }, sub ?? `${t?.name || 'Page'} · ${relTime(o.updatedAt)}`)),
    right || null);
  row.addEventListener('click', () => (onClick ? onClick(o) : (location.hash = `#/o/${encodeURIComponent(o.id)}`)));
  return row;
}

export function tagPill(name, { onClick, small = false } = {}) {
  const el = h('button', { type: 'button', class: `tag-pill c-${S.tagColor(name)} ${small ? 'small' : ''}` }, '#' + name);
  el.addEventListener('click', e => { e.stopPropagation(); onClick ? onClick(name) : (location.hash = `#/tag/${encodeURIComponent(name)}`); });
  return el;
}

// ---------- formatting ----------
export function dateFormat() { return S.getSetting('dateFormat'); }

export function formatDate(ts, { time = false, weekday = false } = {}) {
  if (ts == null || ts === '') return '—';
  const d = typeof ts === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ts) ? parseDateKey(ts) : new Date(ts);
  if (!d || isNaN(d)) return String(ts);
  if (dateFormat() === 'iso') {
    const base = localDateKey(d);
    return time ? `${base} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : base;
  }
  const opts = { year: 'numeric', month: 'short', day: 'numeric' };
  if (weekday) opts.weekday = 'short';
  if (time) { opts.hour = 'numeric'; opts.minute = '2-digit'; }
  return d.toLocaleString(undefined, opts);
}

export function formatDateKey(key, { weekday = true } = {}) {
  const d = parseDateKey(key);
  if (!d) return key || '';
  if (dateFormat() === 'iso') return key;
  return d.toLocaleDateString(undefined, { weekday: weekday ? 'long' : undefined, year: 'numeric', month: 'long', day: 'numeric' });
}

export function dailyTitle(d) {
  if (dateFormat() === 'iso') return localDateKey(d);
  return d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export function relTime(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr} h ago`;
  const days = Math.round(hr / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return formatDate(ts);
}

export function dueLabel(due) {
  if (!due) return '';
  const today = localDateKey();
  if (due === today) return 'Today';
  const d = parseDateKey(due), t = parseDateKey(today);
  const diff = Math.round((d - t) / 86400000);
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return formatDate(due);
}

// ---------- object picker (for links, moving, launch target) ----------
export function pickObject({ title = 'Choose a note', allowCreate = true, filter = null, initial = '' } = {}) {
  return new Promise(resolve => {
    let result = null;
    const input = h('input', { class: 'input', type: 'search', placeholder: 'Type a title…', autocomplete: 'off', enterkeyhint: 'go' });
    input.value = initial;
    const list = h('div', { class: 'picker-list' });
    const s = sheet({ title, content: h('div', { class: 'stack' }, input, list), onClose: () => resolve(result) });
    const render = () => {
      list.innerHTML = '';
      const q = input.value.trim();
      const items = matchTitles(q, { filter, limit: 30 });
      if (allowCreate && q && !items.some(o => o.title.trim().toLowerCase() === q.toLowerCase())) {
        list.appendChild(h('button', { type: 'button', class: 'obj-row create', onclick: () => { result = { create: q }; s.close(); } },
          h('span', { class: 'obj-icon' }, ic('plus')), h('span', { class: 'obj-row-main' }, h('span', { class: 'obj-row-title' }, `Create “${q}”`))));
      }
      for (const o of items) list.appendChild(objRow(o, { onClick: () => { result = o; s.close(); } }));
      if (!list.children.length) list.appendChild(h('p', { class: 'empty' }, 'Nothing found.'));
    };
    input.addEventListener('input', render);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('.obj-row')?.click(); } });
    render();
    setTimeout(() => input.focus(), 60);
  });
}

export function matchTitles(q, { filter = null, limit = 20, spaceIds } = {}) {
  const all = S.objects(spaceIds ? { spaceIds } : {}).filter(o => !filter || filter(o));
  if (!q) return S.recents(limit).filter(o => !filter || filter(o)).concat(all.sort((a, b) => b.updatedAt - a.updatedAt)).filter((o, i, arr) => arr.indexOf(o) === i).slice(0, limit);
  const nq = q.toLowerCase();
  const scored = [];
  for (const o of all) {
    const t = displayTitle(o).toLowerCase();
    const i = t.indexOf(nq);
    if (i < 0) continue;
    scored.push({ o, s: (i === 0 ? 100 : 0) + (t === nq ? 100 : 0) - i - t.length * 0.01 + (o.updatedAt / 1e13) });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map(x => x.o);
}

export function emptyState(iconName, title, text, action) {
  return h('div', { class: 'empty-state' }, ic(iconName, { size: 36 }), h('h3', {}, title), text ? h('p', {}, text) : null, action || null);
}

export function segmented(options, value, onChange, { cls = '' } = {}) {
  const wrap = h('div', { class: `segmented ${cls}`, role: 'tablist' });
  for (const o of options) {
    const b = h('button', { type: 'button', role: 'tab', class: o.value === value ? 'on' : '', 'aria-selected': o.value === value ? 'true' : 'false' }, o.icon ? ic(o.icon, { size: 16 }) : null, o.label ? h('span', {}, o.label) : null);
    b.addEventListener('click', () => {
      for (const x of wrap.children) { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); }
      b.classList.add('on'); b.setAttribute('aria-selected', 'true');
      onChange(o.value);
    });
    wrap.appendChild(b);
  }
  return wrap;
}

export function toggle(checked, onChange, label) {
  const input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', 'aria-label': label || '' });
  input.checked = !!checked;
  input.addEventListener('change', () => onChange(input.checked));
  return input;
}

export function field(label, control, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('span', { class: 'hint' }, hint) : null);
}

export function settingRow(label, control, hint) {
  return h('div', { class: 'setting-row' }, h('div', { class: 'setting-text' }, h('div', { class: 'setting-label' }, label), hint ? h('div', { class: 'hint' }, hint) : null), control);
}

export function select(options, value, onChange, attrs = {}) {
  const s = h('select', { class: 'input select', ...attrs });
  for (const o of options) {
    const opt = h('option', { value: o.value }, o.label);
    if (o.value === value) opt.selected = true;
    s.appendChild(opt);
  }
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
}

/** Share a file with the iOS share sheet when possible (Save to Files / iCloud Drive), else download. */
export async function shareOrDownload(blob, name, { title = name } = {}) {
  try {
    const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  downloadBlob(blob, name);
  return 'downloaded';
}

/** Show a ready file with a Save button (a fresh tap lets iOS open the share sheet). Resolves 'shared' | 'downloaded' | 'cancelled' | null. */
export function offerFile(blob, name, { title = 'Your file is ready', text = '' } = {}) {
  return new Promise(resolve => {
    let res = null;
    const s = sheet({
      title, cls: 'sheet-small',
      content: h('div', { class: 'stack' },
        h('p', { class: 'dialog-text' }, text || 'Tap Save, then choose “Save to Files” (for example iCloud Drive) or share it.'),
        h('div', { class: 'file-card' }, ic('file', { size: 22 }), h('span', { class: 'file-card-name' }, name), h('small', {}, formatBytes(blob.size)))),
      actions: [
        btn('Close', { cls: 'ghost', onClick: () => s.close() }),
        btn('Save…', { cls: 'primary', icon: 'share', onClick: async () => { res = await shareOrDownload(blob, name); if (res !== 'cancelled') s.close(); } }),
      ],
      onClose: () => resolve(res),
    });
  });
}

export function pickFiles({ accept = '', multiple = false, capture = null } = {}) {
  return new Promise(resolve => {
    const input = h('input', { type: 'file', accept, style: { position: 'fixed', left: '-9999px' } });
    if (multiple) input.multiple = true;
    if (capture) input.setAttribute('capture', capture);
    let done = false;
    input.addEventListener('change', () => { done = true; resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { if (!done) resolve([]); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

export { escapeHtml };
