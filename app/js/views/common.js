// Mindloft — shared actions: creating objects, quick capture, daily note / brain dump, the command list.

import * as S from '../store.js';
import { h, ic, btn, sheet, toast, segmented, pickFiles, dailyTitle, menu } from '../ui.js';
import { newBlock, pasteToBlocks } from '../core/markdown.js';
import { localDateKey, parseDateKey } from '../core/util.js';
import { recordAudio, captureFiles, kindOf } from '../media.js';
import { go } from '../router.js';

const MEDIA_TYPES = { image: 'image/*', video: 'video/*', audio: 'audio/*', pdf: 'application/pdf', file: '' };

export async function openToday(spaceId = S.currentSpaceId()) {
  const key = localDateKey();
  const d = await S.getOrCreateDaily(key, spaceId, () => dailyTitle(parseDateKey(key)));
  go(`#/o/${encodeURIComponent(d.id)}`);
  return d;
}

export async function openDaily(key, spaceId = S.currentSpaceId(), { replace = false } = {}) {
  const d = await S.getOrCreateDaily(key, spaceId, () => dailyTitle(parseDateKey(key)));
  go(`#/o/${encodeURIComponent(d.id)}`, { replace });
  return d;
}

export async function openBrainDump({ replace = false } = {}) {
  const bd = await S.getOrCreateBrainDump();
  go(`#/o/${encodeURIComponent(bd.id)}`, { replace });
  return bd;
}

/** Create a new object of a type and open it. Media types ask for the file first. */
export async function newObject(typeId = 'page', { title = '', spaceId = S.currentSpaceId(), props = {}, replace = false } = {}) {
  const t = S.typeOf(typeId);
  if (typeId === 'daily') return openToday(spaceId);
  if (typeId === 'aichat') { go('#/ai/new'); return null; }
  if (typeId === 'query') {
    const { queryEditor } = await import('./lists.js');
    const q = await queryEditor({});
    if (!q) return null;
    const o = await S.createObject({ typeId, spaceId, title: title || 'New query', data: { query: q } });
    go(`#/o/${encodeURIComponent(o.id)}?new=1`, { replace });
    return o;
  }
  if (t && t.media) {
    const files = await pickFiles({ accept: MEDIA_TYPES[t.media] ?? '', multiple: true });
    if (!files.length) return null;
    let last = null;
    for (const f of files) last = await createMediaObject(f, { spaceId, forceType: typeId });
    if (last) go(`#/o/${encodeURIComponent(last.id)}`, { replace });
    if (files.length > 1) toast(`Added ${files.length} files`);
    return last;
  }
  const o = await S.createObject({ typeId, spaceId, title, props });
  go(`#/o/${encodeURIComponent(o.id)}?new=1`, { replace });
  return o;
}

/** A file becomes its own Image/Video/Audio/PDF/File object. */
export async function createMediaObject(file, { spaceId = S.currentSpaceId(), forceType = null, title = null, mime = null } = {}) {
  const type = mime || file.type || 'application/octet-stream';
  const meta = await S.addMedia(file, { name: file.name || 'file', mime: type, spaceId });
  const typeId = forceType || ({ image: 'image', video: 'video', audio: 'audio', pdf: 'pdf' }[kindOf(type)] || 'file');
  return S.createObject({ typeId, spaceId, title: title || (file.name || 'File').replace(/\.[^.]+$/, ''), props: { fileName: file.name }, data: { mediaId: meta.id, mime: type, size: file.size } });
}

export function isUrl(s) { return /^https?:\/\/[^\s]+$/i.test(String(s || '').trim()); }

export async function createWeblink(url, title = '', spaceId = S.currentSpaceId()) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch {}
  return S.createObject({ typeId: 'weblink', spaceId, title: title || host || url, props: { url } });
}

/** Save captured text (+ media blocks) to the chosen place. Returns the object it went to. */
export async function saveCapture({ text = '', blocks = [], target = S.getSetting('captureTarget') || 'braindump', spaceId = S.currentSpaceId() }) {
  const trimmed = text.trim();
  if (!trimmed && !blocks.length) return null;
  if (target === 'new') {
    const lines = trimmed.split('\n');
    const title = lines[0].slice(0, 120);
    const rest = lines.slice(1).join('\n').trim();
    const body = [...(rest ? (pasteToBlocks(rest + '\n') || [newBlock('p', rest)]) : []), ...blocks];
    return S.createObject({ typeId: 'page', spaceId, title, blocks: body.length ? body : [newBlock('p', '')] });
  }
  if (target === 'today') {
    const key = localDateKey();
    const d = await S.getOrCreateDaily(key, spaceId, () => dailyTitle(parseDateKey(key)));
    const cur = S.get(d.id);
    const keep = (cur.blocks || []).filter(b => !(b.type === 'p' && !b.text && cur.blocks.length === 1));
    const add = [];
    if (trimmed) add.push(...(trimmed.includes('\n') ? (pasteToBlocks(trimmed + '\n') || [newBlock('p', trimmed)]) : [newBlock('p', trimmed)]));
    add.push(...blocks);
    await S.updateObject(d.id, { blocks: [...keep, ...add] });
    return S.get(d.id);
  }
  const r = await S.appendToBrainDump(trimmed, blocks, spaceId);
  return r.obj;
}

let captureOpen = null;
/** The quick-capture sheet (also used by #/capture deep links from iOS Shortcuts). */
export function quickCapture({ text = '', title = '', url = '', target = null } = {}) {
  if (captureOpen && !captureOpen.closed) { captureOpen.close(); }
  const pending = []; // media blocks waiting to be saved
  let dest = target || S.getSetting('captureTarget') || 'braindump';
  const ta = h('textarea', { class: 'input capture-input', rows: 4, placeholder: 'Capture a thought, a task (start with [ ] ), or paste a link…', 'aria-label': 'Capture text', enterkeyhint: 'enter' });
  ta.value = [title, text, url].filter(Boolean).join('\n');
  const attachList = h('div', { class: 'capture-attach' });
  const paintAttach = () => attachList.replaceChildren(...pending.map((b, i) => h('span', { class: 'chip' }, ic(kindOf(b.mime) === 'image' ? 'image' : kindOf(b.mime) === 'audio' ? 'audio' : 'file', { size: 14 }), b.name, h('button', { type: 'button', class: 'tag-x', 'aria-label': 'Remove', onclick: () => { pending.splice(i, 1); paintAttach(); } }, '×'))));
  const addFiles = async (files) => {
    for (const f of files) {
      const meta = await S.addMedia(f, { name: f.name || 'file', mime: f.type });
      pending.push(newBlock('media', '', { mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size }));
    }
    paintAttach();
  };
  const tools = h('div', { class: 'capture-tools' },
    btn('Photo', { icon: 'image', cls: 'ghost small', onClick: async () => addFiles(await pickFiles({ accept: 'image/*,video/*', multiple: true })) }),
    btn('Camera', { icon: 'camera', cls: 'ghost small', onClick: async () => addFiles(await captureFiles()) }),
    btn('Record', { icon: 'mic', cls: 'ghost small', onClick: async () => { const r = await recordAudio(); if (r) { const meta = await S.addMedia(r.blob, { name: r.name, mime: r.mime }); pending.push(newBlock('media', '', { mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size })); paintAttach(); } } }),
    btn('File', { icon: 'attach', cls: 'ghost small', onClick: async () => addFiles(await pickFiles({ multiple: true })) }));
  const destSeg = segmented([{ value: 'braindump', label: 'Brain Dump' }, { value: 'today', label: 'Today' }, { value: 'new', label: 'New note' }], dest, v => { dest = v; });
  const linkHint = h('p', { class: 'hint' });
  const updateHint = () => { linkHint.textContent = isUrl(ta.value) ? 'Tip: “Save as weblink” keeps this link as its own object.' : ''; weblinkBtn.hidden = !isUrl(ta.value); };
  const weblinkBtn = btn('Save as weblink', { icon: 'globe', cls: 'ghost', onClick: async () => { const o = await createWeblink(ta.value.trim()); s.close(); toast('Weblink saved', { action: 'Open', onAction: () => go(`#/o/${encodeURIComponent(o.id)}`) }); } });
  ta.addEventListener('input', updateHint);
  const save = async (open = false) => {
    const raw = ta.value;
    const blocksFromTask = /^\s*\[\s?\]\s+/.test(raw) && !raw.trim().includes('\n') ? [newBlock('todo', raw.replace(/^\s*\[\s?\]\s+/, '').trim(), { checked: false })] : null;
    const o = await saveCapture(blocksFromTask ? { text: '', blocks: [...blocksFromTask, ...pending], target: dest } : { text: raw, blocks: pending, target: dest });
    if (!o) { toast('Nothing to save'); return; }
    S.setSetting('captureTarget', dest === 'new' ? S.getSetting('captureTarget') : dest);
    s.close();
    if (open) go(`#/o/${encodeURIComponent(o.id)}`);
    else toast(`Saved to ${dest === 'braindump' ? 'Brain Dump' : dest === 'today' ? "today's note" : 'a new note'}`, { action: 'Open', onAction: () => go(`#/o/${encodeURIComponent(o.id)}`) });
  };
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(false); } });
  const createGrid = h('div', { class: 'create-grid' }, S.types().filter(t => !['daily'].includes(t.id)).map(t => {
    const b = h('button', { type: 'button', class: 'create-item' }, h('span', { class: `obj-icon c-${t.color}` }, ic(t.icon, { size: 20 })), h('span', {}, t.name));
    b.addEventListener('click', () => { s.close(); newObject(t.id); });
    return b;
  }));
  const s = sheet({
    title: 'Capture',
    content: h('div', { class: 'stack' }, ta, attachList, tools, h('div', { class: 'field-label' }, 'Save to'), destSeg, linkHint, h('div', { class: 'field-label' }, 'Or create'), createGrid),
    actions: [weblinkBtn, btn('Save & open', { cls: 'ghost', onClick: () => save(true) }), btn('Save', { cls: 'primary', onClick: () => save(false) })],
  });
  captureOpen = s;
  updateHint();
  setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 80);
  return s;
}

/** Everything the app can do, for the command part of Search. */
export function commands() {
  const C = (id, title, icon, run, keywords = '') => ({ id, title, icon, run, keywords });
  const list = [
    C('capture', 'Quick capture', 'plus', () => quickCapture(), 'add new thought inbox'),
    C('braindump', 'Open Brain Dump', 'brain', () => openBrainDump(), 'inbox dump'),
    C('today', "Open today's note", 'calendarDay', () => openToday(), 'daily journal date'),
    C('tasks', 'Tasks', 'tasks', () => go('#/tasks'), 'todo to-do checklist due'),
    C('calendar', 'Calendar', 'calendar', () => go('#/calendar'), 'month daily'),
    C('graph', 'Map of connections', 'graph', () => go('#/graph'), 'graph network links'),
    C('insights', 'Insights & charts', 'chart', () => go('#/insights'), 'stats statistics charts'),
    C('ai', 'Ask AI', 'sparkle', () => go('#/ai'), 'chat assistant bot claude gemini deepseek'),
    C('record', 'Record audio note', 'mic', async () => { const r = await recordAudio(); if (r) { const o = await createMediaObject(new File([r.blob], r.name, { type: r.mime }), { title: r.name.replace(/\.[^.]+$/, '') }); go(`#/o/${encodeURIComponent(o.id)}`); } }, 'voice memo microphone'),
    C('photo', 'Add photo or video', 'image', async () => { const f = await pickFiles({ accept: 'image/*,video/*', multiple: true }); for (const x of f) { const o = await createMediaObject(x); if (f.length === 1) go(`#/o/${encodeURIComponent(o.id)}`); } }, 'picture image camera'),
    C('tags', 'All tags', 'tag', () => go('#/tags'), 'labels'),
    C('trash', 'Trash', 'trash', () => go('#/trash'), 'deleted restore'),
    C('settings', 'Settings', 'settings', () => go('#/settings'), 'preferences options'),
    C('theme', 'Change theme', 'palette', () => go('#/settings/appearance'), 'dark light midnight navy font size appearance'),
    C('sync', 'Sync now', 'sync', async () => { const { syncNow } = await import('../sync/sync.js'); syncNow({ interactive: true }); }, 'github icloud backup'),
    C('syncsetup', 'Set up sync on this device', 'cloud', () => go('#/settings/sync'), 'github connect device iphone phone computer windows link same notes everywhere'),
    C('backup', 'Download a backup', 'download', async () => { const { downloadBackup } = await import('../sync/backup.js'); downloadBackup(); }, 'export save zip'),
    C('import', 'Import from Capacities / Markdown', 'upload', () => go('#/settings/data'), 'import capacities markdown zip'),
    C('spaces', 'Manage spaces', 'space', () => go('#/settings/spaces'), 'workspace link'),
    C('launch', 'Choose what opens at start', 'bolt', () => go('#/settings/startup'), 'launch startup open brain dump'),
    C('shortcuts', 'Set up iPhone Shortcuts', 'bolt', () => go('#/settings/shortcuts'), 'siri home screen widget'),
    C('newspace', 'New space', 'space', () => go('#/settings/spaces?new=1'), 'create workspace'),
  ];
  for (const t of S.types()) {
    if (t.id === 'daily') continue;
    list.push(C('new:' + t.id, `New ${t.name.toLowerCase()}`, t.icon, () => newObject(t.id), `create add ${t.plural || ''}`));
    list.push(C('list:' + t.id, `All ${(t.plural || t.name).toLowerCase()}`, t.icon, () => go(`#/type/${encodeURIComponent(t.id)}`), 'list browse'));
  }
  for (const sp of S.spaces()) if (sp.id !== S.currentSpaceId()) list.push(C('space:' + sp.id, `Switch to space: ${sp.name}`, 'space', async () => { await S.setSetting('currentSpace', sp.id); go('#/'); toast(`Switched to ${sp.name}`); }, 'space'));
  return list;
}

export function spaceSwitcher() {
  const cur = S.currentSpaceId();
  menu([
    ...S.spaces().map(sp => ({ label: `${sp.icon} ${sp.name}`, checked: sp.id === cur, hint: sp.linked?.length ? `Linked with ${sp.linked.map(x => S.get(x)?.name).filter(Boolean).join(', ')}` : '', onClick: async () => { await S.setSetting('currentSpace', sp.id); go('#/'); } })),
    '-',
    { label: 'Manage spaces', icon: 'settings', onClick: () => go('#/settings/spaces') },
  ], { title: 'Spaces' });
}
