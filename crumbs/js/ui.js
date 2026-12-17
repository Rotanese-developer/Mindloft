// Small DOM helpers: element builder, sheets (dialogs), toasts, confirm, copy, file save.
// Text always goes in as text nodes, never as HTML, so food names and notes can't inject markup.

/** h('button', { class: 'x', onclick: fn, 'aria-label': '…' }, 'text', child, [more]) */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  let lateValue = null;
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'value' && tag === 'select') { lateValue = v; continue; }
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
      else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  if (lateValue != null) el.value = lateValue;
  return el;
}

/** Replaces an element's children; skips null/false and flattens arrays, like h(). */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Line icons for the tab bar and buttons (24×24, stroke = currentColor). */
const ICONS = {
  add: 'M12 5v14M5 12h14',
  today: 'M4 6h16M4 12h16M4 18h10',
  history: 'M3 9h18M7 3v4M17 3v4M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  back: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
};

export function icon(name, size = 22) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'ic');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', ICONS[name] || ''); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', name === 'more' ? '3.2' : '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}

// ---------------------------------------------------------------- sheets

/**
 * Opens a bottom sheet (a modal <dialog>). build(close) returns its content.
 * Resolves with whatever close(value) is called with (undefined when dismissed).
 */
export function openSheet(title, build, { className = '' } = {}) {
  return new Promise((resolve) => {
    let result;
    const dlg = h('dialog', { class: `sheet ${className}`, 'aria-label': title });
    const close = (value) => { result = value; if (dlg.open) dlg.close(); };
    const head = h('div', { class: 'sheet-head' },
      h('h2', { class: 'sheet-title' }, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => close() }, icon('close')));
    const body = h('div', { class: 'sheet-body' });
    dlg.append(head, body);
    body.append(build(close, dlg));
    // Tapping the dimmed area outside closes it.
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
    // Don't pop the keyboard up straight away on a phone: focus the sheet, not its first field.
    head.querySelector('.sheet-title').setAttribute('tabindex', '-1');
    head.querySelector('.sheet-title').focus({ preventScroll: true });
  });
}

export function closeAllSheets() {
  for (const d of document.querySelectorAll('dialog.sheet[open]')) d.close();
}

export function anySheetOpen() { return !!document.querySelector('dialog.sheet[open]'); }

/** A yes/no question. Resolves true or false. */
export function confirmBox(title, message, { ok = 'OK', cancel = 'Cancel', danger = false } = {}) {
  return openSheet(title, (close) => h('div', { class: 'confirm' },
    h('p', null, message),
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn', type: 'button', onclick: () => close(false) }, cancel),
      h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, type: 'button', onclick: () => close(true) }, ok))),
  { className: 'small' }).then(v => v === true);
}

// ---------------------------------------------------------------- toasts

let toastHost = null;

/** Shows a short message. actions: [{ label, run }]. Returns a function that hides it. */
export function toast(message, { actions = [], ms = 4500 } = {}) {
  if (!toastHost) {
    toastHost = h('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  for (const old of toastHost.querySelectorAll('.toast')) old.remove();
  let timer;
  const hide = () => { clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 200); };
  const el = h('div', { class: 'toast' }, h('span', { class: 'toast-msg' }, message),
    actions.map(a => h('button', { class: 'toast-act', type: 'button', onclick: () => { hide(); a.run(); } }, a.label)));
  toastHost.append(el);
  const arm = () => { timer = setTimeout(hide, actions.length ? Math.max(ms, 7000) : ms); };
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', arm);
  arm();
  return hide;
}

// ---------------------------------------------------------------- clipboard and files

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { readonly: true, style: { position: 'fixed', top: '-1000px', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

/** Offers a file through the share sheet (iPhone: Save to Files, AirDrop…), else downloads it. */
export async function saveFile(name, text, type) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
    // NotAllowedError and friends: fall through to a plain download.
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 5000);
  return 'downloaded';
}

/** Lets the person pick a file; resolves with the File or null. */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, style: { display: 'none' } });
    input.addEventListener('change', () => { resolve(input.files[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

/** Shrinks a photo to at most `max` pixels on its long side and returns a JPEG data URL. */
export async function downscalePhoto(file, max = 900, quality = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('That photo could not be read.'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), hgt = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = hgt;
    c.getContext('2d').drawImage(img, 0, 0, w, hgt);
    return c.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
