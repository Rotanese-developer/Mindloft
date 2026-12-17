// Mindloft — the in-memory model, backed by IndexedDB.
// Every change goes through here so the link index, search cache, version history
// and sync bookkeeping stay correct.

import * as db from './db.js';
import { uid, deepClone, localDateKey, parseDateKey, recordHash } from './core/util.js';
import { tokenize, titleKey, extractLinks, extractTags, plainText } from './core/text.js';
import { newBlock, TEXT_TYPES } from './core/markdown.js';
import { clearSearchCache } from './core/search.js';

// ---------- built-in object types ----------
export const BUILTIN_TYPES = [
  { id: 'page', name: 'Page', plural: 'Pages', icon: 'page', color: 'slate', props: [] },
  { id: 'daily', name: 'Daily Note', plural: 'Daily Notes', icon: 'calendarDay', color: 'amber', props: [] },
  { id: 'book', name: 'Book', plural: 'Books', icon: 'book', color: 'violet', props: [
    { key: 'author', name: 'Author', kind: 'text' },
    { key: 'status', name: 'Status', kind: 'select', options: ['To read', 'Reading', 'Finished', 'Abandoned'] },
    { key: 'rating', name: 'Rating', kind: 'rating' },
    { key: 'started', name: 'Started', kind: 'date' },
    { key: 'finished', name: 'Finished', kind: 'date' },
    { key: 'url', name: 'Link', kind: 'url' },
  ] },
  { id: 'podcast', name: 'Podcast', plural: 'Podcasts', icon: 'mic', color: 'orange', props: [
    { key: 'host', name: 'Host', kind: 'text' },
    { key: 'status', name: 'Status', kind: 'select', options: ['Want to listen', 'Listening', 'Done'] },
    { key: 'rating', name: 'Rating', kind: 'rating' },
    { key: 'url', name: 'Link', kind: 'url' },
  ] },
  { id: 'weblink', name: 'Weblink', plural: 'Weblinks', icon: 'globe', color: 'blue', props: [
    { key: 'url', name: 'URL', kind: 'url' },
    { key: 'description', name: 'Description', kind: 'text' },
  ] },
  { id: 'person', name: 'Person', plural: 'People', icon: 'person', color: 'teal', props: [
    { key: 'email', name: 'Email', kind: 'text' },
    { key: 'phone', name: 'Phone', kind: 'text' },
    { key: 'company', name: 'Company', kind: 'text' },
    { key: 'birthday', name: 'Birthday', kind: 'date' },
    { key: 'url', name: 'Website', kind: 'url' },
  ] },
  { id: 'image', name: 'Image', plural: 'Images', icon: 'image', color: 'pink', props: [], media: 'image' },
  { id: 'video', name: 'Video', plural: 'Videos', icon: 'video', color: 'red', props: [], media: 'video' },
  { id: 'audio', name: 'Audio', plural: 'Audios', icon: 'audio', color: 'rose', props: [], media: 'audio' },
  { id: 'pdf', name: 'PDF', plural: 'PDFs', icon: 'pdf', color: 'red', props: [], media: 'pdf' },
  { id: 'file', name: 'File', plural: 'Files', icon: 'file', color: 'gray', props: [], media: 'file' },
  { id: 'aichat', name: 'AI Chat', plural: 'AI Chats', icon: 'chat', color: 'purple', props: [] },
  { id: 'query', name: 'Query', plural: 'Queries', icon: 'query', color: 'slate', props: [] },
];

export const COLORS = ['slate', 'gray', 'red', 'rose', 'orange', 'amber', 'yellow', 'green', 'teal', 'cyan', 'blue', 'indigo', 'violet', 'purple', 'pink', 'brown'];

export const DEFAULT_SETTINGS = {
  themeMode: 'system', theme: 'light', lightTheme: 'light', darkTheme: 'dark',
  fontScale: 1, fontFamily: 'system', wideLayout: false,
  autoNumberedLists: true, showLinkIcons: true, spellcheck: true,
  launch: { kind: 'home' },
  dateFormat: 'localized', weekStart: 0,
  captureTarget: 'braindump',
  includeLinkedSpaces: true,
  ai: { provider: 'anthropic', keys: {}, models: { anthropic: 'claude-sonnet-5-5' }, effort: 'low', useNotes: true },
};

// ---------- event bus ----------
const listeners = new Map();
export function on(evt, fn) {
  if (!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(fn);
  return () => listeners.get(evt).delete(fn);
}
export function emit(evt, data) {
  for (const fn of listeners.get(evt) || []) { try { fn(data); } catch (e) { console.error(e); } }
}

// ---------- state ----------
const recs = new Map();
let local = {};
let deviceId = '';
const linksOut = new Map(); // objectId -> Set(titleKey)
const linksIn = new Map();  // titleKey -> Set(objectId)
const titleIndex = new Map(); // titleKey -> Set(objectId)
const mediaUrls = new Map();
const versionClock = new Map();
let mediaFetcher = null; // set by sync: async (mediaId) => Blob|null

export const store = {
  get deviceId() { return deviceId; },
};

export function setMediaFetcher(fn) { mediaFetcher = fn; }

// ---------- init ----------
export async function init() {
  const [all, loc] = await Promise.all([db.getAllRecords(), db.getAllLocal()]);
  local = loc;
  if (!local.deviceId) { local.deviceId = uid(10); await db.setLocal('deviceId', local.deviceId); }
  deviceId = local.deviceId;
  for (const r of all) recs.set(r.id, r);
  await ensureDefaults();
  rebuildIndexes();
  return { firstRun: all.length === 0 };
}

async function ensureDefaults() {
  const now = Date.now();
  const writes = [];
  for (const t of BUILTIN_TYPES) {
    if (!recs.has(t.id)) writes.push({ ...deepClone(t), kind: 'type', builtin: true, createdAt: now, updatedAt: 0, deviceId: 'builtin' });
  }
  if (!spaces().length) {
    const sp = { id: 'space-' + uid(8), kind: 'space', name: 'My Space', icon: '🧠', color: 'violet', description: '', linked: [], order: 0, createdAt: now, updatedAt: now, deviceId };
    writes.push(sp);
    recs.set(sp.id, sp);
    const welcome = makeObject({ typeId: 'page', spaceId: sp.id, title: 'Welcome to Mindloft', blocks: welcomeBlocks() });
    welcome.pinned = true;
    writes.push(welcome);
    await setSetting('currentSpace', sp.id);
    // Remember the starter content so joining a sync later can drop it if untouched.
    await setSetting('starter', { spaceId: sp.id, welcomeId: welcome.id, spaceHash: recordHash(sp), welcomeHash: recordHash(welcome) });
  }
  for (const w of writes) recs.set(w.id, w);
  if (writes.length) await db.putRecords(writes);
}

function welcomeBlocks() {
  const B = (type, text, extra) => newBlock(type, text, extra);
  return [
    B('p', 'This is your private second brain. Everything stays on this device unless you turn on sync.'),
    B('h2', 'Quick start'),
    B('todo', 'Tap the **+** button to capture a thought, a photo, a voice memo or a link'),
    B('todo', 'Type [[ to link to another note, or # to add a tag like #ideas'),
    B('todo', 'Open **Search** to find any text — it jumps to the exact spot'),
    B('todo', 'Check off tasks here or in the **Tasks** tab', { due: localDateKey() }),
    B('h2', 'Good to know'),
    B('bullet', 'Indent with the toolbar arrows (or Tab), undo/redo from the toolbar'),
    B('bullet', 'Settings → Startup lets the app always open your Brain Dump'),
    B('bullet', 'Settings → Data & backup: download a backup now and then'),
  ];
}

function rebuildIndexes() {
  linksOut.clear(); linksIn.clear(); titleIndex.clear();
  for (const r of recs.values()) if (r.kind === 'object' && !r.deleted) indexObject(r);
}

function objectLinkKeys(o) {
  const keys = new Set();
  for (const b of o.blocks || []) if (typeof b.text === 'string' && b.text.includes('[[')) for (const t of extractLinks(b.text)) keys.add(titleKey(t));
  for (const v of Object.values(o.props || {})) if (typeof v === 'string' && v.includes('[[')) for (const t of extractLinks(v)) keys.add(titleKey(t));
  return keys;
}

function unindexObject(id) {
  const old = linksOut.get(id);
  if (old) for (const k of old) linksIn.get(k)?.delete(id);
  linksOut.delete(id);
  for (const [k, set] of titleIndex) if (set.delete(id) && !set.size) titleIndex.delete(k);
}

function indexObject(o) {
  unindexObject(o.id);
  if (o.deleted) return;
  const keys = objectLinkKeys(o);
  linksOut.set(o.id, keys);
  for (const k of keys) { if (!linksIn.has(k)) linksIn.set(k, new Set()); linksIn.get(k).add(o.id); }
  const tk = titleKey(o.title);
  if (tk) { if (!titleIndex.has(tk)) titleIndex.set(tk, new Set()); titleIndex.get(tk).add(o.id); }
}

// ---------- settings (device-local) ----------
export function getSetting(key) {
  const v = local[key];
  if (v === undefined) return deepClone(DEFAULT_SETTINGS[key]);
  if (DEFAULT_SETTINGS[key] && typeof DEFAULT_SETTINGS[key] === 'object' && !Array.isArray(DEFAULT_SETTINGS[key])) return { ...deepClone(DEFAULT_SETTINGS[key]), ...v };
  return v;
}
export async function setSetting(key, value) {
  local[key] = value;
  await db.setLocal(key, value);
  emit('settings', { key, value });
}
export function getLocalRaw(key, fallback) { return local[key] === undefined ? fallback : local[key]; }

// ---------- getters ----------
export function get(id) { return recs.get(id) || null; }
export function allRecords() { return [...recs.values()]; }
export function spaces() { return [...recs.values()].filter(r => r.kind === 'space' && !r.deleted).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt); }
export function types() { return [...recs.values()].filter(r => r.kind === 'type' && !r.deleted); }
export function typeOf(objOrTypeId) {
  const id = typeof objOrTypeId === 'string' ? objOrTypeId : objOrTypeId?.typeId;
  return recs.get(id) || recs.get('page');
}

export function currentSpaceId() {
  const id = getSetting('currentSpace');
  const sp = id && recs.get(id);
  if (sp && sp.kind === 'space' && !sp.deleted) return id;
  return spaces()[0]?.id;
}
export function currentSpace() { return recs.get(currentSpaceId()); }

/** Spaces whose content is visible from `spaceId`: itself plus linked spaces (if enabled). */
export function visibleSpaceIds(spaceId = currentSpaceId(), includeLinked = getSetting('includeLinkedSpaces')) {
  const sp = recs.get(spaceId);
  const ids = new Set([spaceId]);
  if (includeLinked && sp) {
    for (const l of sp.linked || []) if (recs.get(l) && !recs.get(l).deleted) ids.add(l);
    for (const other of spaces()) if ((other.linked || []).includes(spaceId)) ids.add(other.id);
  }
  return ids;
}

export function objects({ spaceIds = visibleSpaceIds(), typeId = null, includeDeleted = false } = {}) {
  const out = [];
  for (const r of recs.values()) {
    if (r.kind !== 'object') continue;
    if (!includeDeleted && r.deleted) continue;
    if (spaceIds && !spaceIds.has(r.spaceId)) continue;
    if (typeId && r.typeId !== typeId) continue;
    out.push(r);
  }
  return out;
}

export function trash() { return [...recs.values()].filter(r => r.kind === 'object' && r.deleted && !r.purged).sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0)); }

// ---------- writing ----------
function stamp(r) { r.updatedAt = Date.now(); r.deviceId = deviceId; return r; }

/** Write records that came from outside (sync/import) without changing their timestamps. */
export async function writeExternal(list, { silent = false } = {}) {
  if (!list.length) return;
  await db.putRecords(list);
  for (const r of list) {
    recs.set(r.id, r);
    if (r.kind === 'object') { indexObject(r); clearSearchCache(r.id); }
  }
  if (!silent) emit('change', { ids: list.map(r => r.id), external: true });
}

export async function save(rec, { silent = false, source = null } = {}) {
  stamp(rec);
  recs.set(rec.id, rec);
  if (rec.kind === 'object') { indexObject(rec); clearSearchCache(rec.id); }
  await db.putRecords([rec]);
  if (!silent) emit('change', { ids: [rec.id], source });
  return rec;
}

export async function saveMany(list) {
  for (const r of list) { stamp(r); recs.set(r.id, r); if (r.kind === 'object') { indexObject(r); clearSearchCache(r.id); } }
  await db.putRecords(list);
  emit('change', { ids: list.map(r => r.id) });
}

export function makeObject({ id, typeId = 'page', spaceId = currentSpaceId(), title = '', blocks, props = {}, tags = [], data = undefined, createdAt } = {}) {
  const now = Date.now();
  const o = {
    id: id || uid(),
    kind: 'object',
    spaceId,
    typeId,
    title,
    blocks: blocks && blocks.length ? blocks : [newBlock('p', '')],
    props: { ...props },
    tags: [...new Set(tags)],
    pinned: false,
    createdAt: createdAt || now,
    updatedAt: now,
    deviceId,
  };
  if (data !== undefined) o.data = data;
  return o;
}

export async function createObject(opts) {
  const o = makeObject(opts);
  await save(o);
  return o;
}

/** Update an object; snapshots the previous version for history (at most every 3 minutes). */
export async function updateObject(id, patch, { silent = false, snapshot = true, source = null } = {}) {
  let cur = recs.get(id);
  if (!cur) throw new Error('Note not found');
  if (snapshot) {
    await maybeSnapshot(cur);
    // Another save may have finished while the snapshot was written: patch the latest copy,
    // or that save (e.g. a title change during typing) would be undone.
    cur = recs.get(id) || cur;
  }
  const next = { ...cur, ...deepClone(patch) };
  if (patch.title !== undefined && patch.title !== cur.title) next.title = String(patch.title);
  return save(next, { silent, source });
}

async function maybeSnapshot(cur) {
  const last = versionClock.get(cur.id) || 0;
  const now = Date.now();
  if (now - last < 3 * 60 * 1000) return;
  versionClock.set(cur.id, now);
  const hasContent = (cur.blocks || []).some(b => b.text || b.type === 'media' || b.type === 'chart') || cur.title;
  if (!hasContent) return;
  try {
    await db.addVersion({ objectId: cur.id, at: cur.updatedAt || now, title: cur.title, blocks: deepClone(cur.blocks), props: deepClone(cur.props), tags: deepClone(cur.tags) });
    await db.pruneVersions(cur.id, 40);
  } catch (e) { console.warn('version snapshot failed', e); }
}

export async function versionsOf(id) { return db.getVersions(id); }

export async function restoreVersion(id, version) {
  versionClock.delete(id);
  return updateObject(id, { title: version.title, blocks: version.blocks, props: version.props, tags: version.tags });
}

export async function moveToTrash(id) {
  const o = recs.get(id);
  if (!o) return;
  await updateObject(id, { deleted: true, deletedAt: Date.now(), pinned: false }, { snapshot: true });
}

export async function restoreFromTrash(id) {
  const o = recs.get(id);
  if (!o) return;
  const next = { ...o };
  delete next.deleted; delete next.deletedAt;
  if (!recs.get(next.spaceId) || recs.get(next.spaceId).deleted) next.spaceId = currentSpaceId();
  await save(next);
}

/** Permanently erase content; a small tombstone remains so other devices delete it too. */
export async function purge(ids) {
  const list = [];
  for (const id of ids) {
    const o = recs.get(id);
    if (!o) continue;
    list.push({ id: o.id, kind: o.kind, spaceId: o.spaceId, typeId: o.typeId, title: '', blocks: [], props: {}, tags: [], deleted: true, purged: true, deletedAt: o.deletedAt || Date.now(), createdAt: o.createdAt });
    const mediaIds = (o.blocks || []).filter(b => b.type === 'media' && b.mediaId).map(b => b.mediaId);
    for (const mid of mediaIds) if (!isMediaUsedElsewhere(mid, id)) await deleteMedia(mid);
  }
  await saveMany(list);
  await db.deleteVersionsFor(ids);
}

function isMediaUsedElsewhere(mediaId, exceptId) {
  for (const r of recs.values()) {
    if (r.kind !== 'object' || r.id === exceptId || r.purged) continue;
    if ((r.blocks || []).some(b => b.mediaId === mediaId)) return true;
  }
  return false;
}

// ---------- links ----------
export function resolveLink(target, fromSpaceId = currentSpaceId()) {
  const ids = titleIndex.get(titleKey(target));
  if (!ids || !ids.size) return null;
  const vis = visibleSpaceIds(fromSpaceId, true);
  let best = null;
  for (const id of ids) {
    const o = recs.get(id);
    if (!o || o.deleted) continue;
    const score = (o.spaceId === fromSpaceId ? 2 : vis.has(o.spaceId) ? 1 : 0);
    if (!best || score > best.score || (score === best.score && o.updatedAt > best.o.updatedAt)) best = { o, score };
  }
  return best && best.score > 0 ? best.o : (best ? best.o : null);
}

export function duplicateTitles(title, exceptId) {
  const ids = titleIndex.get(titleKey(title));
  return ids ? [...ids].filter(id => id !== exceptId && recs.get(id) && !recs.get(id).deleted) : [];
}

/** Objects that link to `obj` (by title), limited to visible spaces. */
export function backlinks(obj, spaceIds = visibleSpaceIds(obj.spaceId)) {
  const ids = linksIn.get(titleKey(obj.title));
  if (!ids) return [];
  return [...ids].map(id => recs.get(id)).filter(o => o && !o.deleted && o.id !== obj.id && spaceIds.has(o.spaceId));
}

/** Objects that `obj` links to (resolved). Unresolved titles are returned separately. */
export function outgoing(obj) {
  const resolved = [], missing = [];
  const seen = new Set();
  for (const b of obj.blocks || []) {
    if (typeof b.text !== 'string') continue;
    for (const t of extractLinks(b.text)) {
      const k = titleKey(t);
      if (seen.has(k)) continue;
      seen.add(k);
      const o = resolveLink(t, obj.spaceId);
      if (o && o.id !== obj.id) resolved.push(o); else if (!o) missing.push(t);
    }
  }
  return { resolved, missing };
}

/** Blocks in `src` that mention `target` (for backlink context). */
export function mentionBlocks(src, target) {
  const k = titleKey(target.title);
  return (src.blocks || []).filter(b => typeof b.text === 'string' && extractLinks(b.text).some(t => titleKey(t) === k));
}

/** Rename an object and rewrite [[links]] that point at it. */
export async function renameObject(id, newTitle) {
  const o = recs.get(id);
  if (!o) return;
  const oldTitle = o.title;
  await updateObject(id, { title: newTitle });
  await rewriteLinksTo(oldTitle, newTitle, id);
}

/**
 * After a title change, point [[Old title]] links at the new title.
 * Skipped when another note still has the old title (the links would be ambiguous).
 */
export async function rewriteLinksTo(oldTitle, newTitle, exceptId) {
  const oldKey = titleKey(oldTitle);
  if (!oldKey || !String(newTitle).trim() || titleKey(newTitle) === oldKey || duplicateTitles(oldTitle, exceptId).length) return 0;
  const refs = [...(linksIn.get(oldKey) || [])].map(x => recs.get(x)).filter(Boolean);
  const changed = [];
  for (const r of refs) {
    let touched = false;
    const blocks = (r.blocks || []).map(b => {
      if (typeof b.text !== 'string' || !b.text.includes('[[')) return b;
      const toks = tokenize(b.text).filter(t => t.kind === 'link' && titleKey(t.target) === oldKey);
      if (!toks.length) return b;
      let text = b.text;
      for (const t of toks.reverse()) {
        const hasAlias = t.src !== t.start + 2;
        const alias = hasAlias ? `|${t.display}` : '';
        text = text.slice(0, t.start) + `[[${newTitle}${alias}]]` + text.slice(t.end);
      }
      touched = true;
      return { ...b, text };
    });
    if (touched) changed.push({ ...r, blocks });
  }
  if (changed.length) await saveMany(changed);
  return changed.length;
}

// ---------- tags ----------
export function tagRecord(name) { return recs.get('tag:' + titleKey(name)) || null; }

export function tagColor(name) {
  const r = tagRecord(name);
  if (r && r.color) return r.color;
  // Tags are rust-brown pills unless you pick a colour on the tag's page.
  return 'brown';
}

export function objectTags(o) {
  const set = new Map();
  for (const t of o.tags || []) set.set(titleKey(t), t);
  for (const b of o.blocks || []) if (typeof b.text === 'string' && b.text.includes('#')) for (const t of extractTags(b.text)) if (!set.has(titleKey(t))) set.set(titleKey(t), t);
  return [...set.values()];
}

export function allTags(spaceIds = visibleSpaceIds()) {
  const map = new Map();
  for (const o of objects({ spaceIds })) for (const t of objectTags(o)) {
    const k = titleKey(t);
    if (!map.has(k)) map.set(k, { name: t, count: 0 });
    map.get(k).count++;
  }
  for (const r of recs.values()) if (r.kind === 'tag' && !r.deleted && !map.has(titleKey(r.name))) map.set(titleKey(r.name), { name: r.name, count: 0 });
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function objectsWithTag(name, spaceIds = visibleSpaceIds()) {
  const k = titleKey(name);
  return objects({ spaceIds }).filter(o => objectTags(o).some(t => titleKey(t) === k));
}

export async function setTagMeta(name, patch) {
  const id = 'tag:' + titleKey(name);
  const cur = recs.get(id) || { id, kind: 'tag', name, color: tagColor(name), description: '', createdAt: Date.now() };
  await save({ ...cur, ...patch });
}

export async function renameTag(oldName, newName) {
  const clean = String(newName).trim().replace(/^#/, '').replace(/\s+/g, '_');
  if (!clean) return;
  const ok = titleKey(oldName);
  const changed = [];
  for (const o of objects({ spaceIds: null })) {
    let touched = false;
    const tags = (o.tags || []).map(t => (titleKey(t) === ok ? (touched = true, clean) : t));
    const blocks = (o.blocks || []).map(b => {
      if (typeof b.text !== 'string' || !b.text.includes('#')) return b;
      const toks = tokenize(b.text).filter(t => t.kind === 'tag' && titleKey(t.target) === ok);
      if (!toks.length) return b;
      let text = b.text;
      for (const t of toks.reverse()) text = text.slice(0, t.start) + '#' + clean + text.slice(t.end);
      touched = true;
      return { ...b, text };
    });
    if (touched) changed.push({ ...o, tags: [...new Set(tags)], blocks });
  }
  if (changed.length) await saveMany(changed);
  const meta = tagRecord(oldName);
  if (meta) {
    await save({ ...meta, deleted: true });
    await setTagMeta(clean, { color: meta.color, description: meta.description });
  }
}

export async function removeTagEverywhere(name) {
  const k = titleKey(name);
  const changed = [];
  for (const o of objects({ spaceIds: null })) {
    if ((o.tags || []).some(t => titleKey(t) === k)) changed.push({ ...o, tags: o.tags.filter(t => titleKey(t) !== k) });
  }
  if (changed.length) await saveMany(changed);
  const meta = tagRecord(name);
  if (meta) await save({ ...meta, deleted: true });
}

// ---------- tasks ----------
export function allTasks(spaceIds = visibleSpaceIds()) {
  const out = [];
  for (const o of objects({ spaceIds })) {
    (o.blocks || []).forEach((b, index) => { if (b.type === 'todo') out.push({ obj: o, block: b, index }); });
  }
  return out;
}

export async function updateBlock(objId, blockId, patch) {
  const o = recs.get(objId);
  if (!o) return;
  const blocks = o.blocks.map(b => (b.id === blockId ? { ...b, ...patch } : b));
  await updateObject(objId, { blocks });
}

export async function toggleTask(objId, blockId) {
  const o = recs.get(objId);
  const b = o?.blocks.find(x => x.id === blockId);
  if (!b) return;
  const checked = !b.checked;
  await updateBlock(objId, blockId, { checked, doneAt: checked ? Date.now() : undefined });
}

// ---------- daily notes & brain dump ----------
export function dailyId(dateKey, spaceId = currentSpaceId()) { return `daily:${spaceId}:${dateKey}`; }

export function findDaily(dateKey, spaceId = currentSpaceId()) {
  const direct = recs.get(dailyId(dateKey, spaceId));
  if (direct && !direct.deleted) return direct;
  for (const o of objects({ spaceIds: new Set([spaceId]), typeId: 'daily' })) if (o.data?.daily === dateKey || o.props?.date === dateKey) return o;
  return null;
}

export async function getOrCreateDaily(dateKey = localDateKey(), spaceId = currentSpaceId(), formatTitle) {
  const found = findDaily(dateKey, spaceId);
  if (found) return found;
  const id = dailyId(dateKey, spaceId);
  const existing = recs.get(id);
  const d = parseDateKey(dateKey) || new Date();
  const title = formatTitle ? formatTitle(d) : dateKey;
  if (existing && existing.deleted) {
    const next = { ...existing, title, blocks: [newBlock('p', '')], props: { date: dateKey }, tags: [], data: { daily: dateKey } };
    delete next.deleted; delete next.deletedAt; delete next.purged;
    return save(next);
  }
  return createObject({ id, typeId: 'daily', spaceId, title, props: { date: dateKey }, data: { daily: dateKey }, createdAt: d.getTime() + 12 * 3600 * 1000 });
}

export function brainDumpId(spaceId = currentSpaceId()) { return `braindump:${spaceId}`; }

export async function getOrCreateBrainDump(spaceId = currentSpaceId()) {
  const id = brainDumpId(spaceId);
  const o = recs.get(id);
  if (o && !o.deleted) return o;
  if (o && o.deleted) { const next = { ...o }; delete next.deleted; delete next.deletedAt; delete next.purged; if (!next.title) next.title = 'Brain Dump'; if (!next.blocks?.length) next.blocks = [newBlock('p', '')]; return save(next); }
  return createObject({ id, typeId: 'page', spaceId, title: 'Brain Dump', blocks: [newBlock('p', '')] });
}

/** Append captured text (and optional extra blocks) to the Brain Dump. */
export async function appendToBrainDump(text, extraBlocks = [], spaceId = currentSpaceId()) {
  const bd = await getOrCreateBrainDump(spaceId);
  const blocks = (bd.blocks || []).filter((b, i, arr) => !(arr.length === 1 && b.type === 'p' && !b.text));
  const stampText = new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const added = [];
  if (text && text.trim()) {
    const lines = text.trim().split('\n');
    added.push(newBlock('p', lines.join('\n'), { captured: stampText }));
  }
  added.push(...extraBlocks);
  await updateObject(bd.id, { blocks: [...added, ...blocks] });
  return { obj: recs.get(bd.id), blockIds: added.map(b => b.id) };
}

// ---------- recents & clipboard (device-local) ----------
export async function touchRecent(id) {
  const list = (getLocalRaw('recents', []) || []).filter(x => x !== id);
  list.unshift(id);
  await setSetting('recents', list.slice(0, 30));
}
export function recents(limit = 10) {
  return (getLocalRaw('recents', []) || []).map(id => recs.get(id)).filter(o => o && !o.deleted).slice(0, limit);
}

export const CLIPBOARD_MAX = 5;
export function clipboard() { return getLocalRaw('clipboard', []) || []; }
export async function pushClipboard(blocks) {
  const entry = { id: uid(8), at: Date.now(), blocks: deepClone(blocks), preview: blocks.map(b => b.type === 'media' ? `[${b.name || 'media'}]` : plainText(b.text || '')).join(' · ').slice(0, 140) };
  const list = [entry, ...clipboard()].slice(0, CLIPBOARD_MAX);
  await setSetting('clipboard', list);
  return entry;
}
export async function removeClipboard(id) { await setSetting('clipboard', clipboard().filter(e => e.id !== id)); }

// ---------- spaces ----------
export async function createSpace({ name, icon = '📁', color = 'blue', description = '' }) {
  const sp = { id: 'space-' + uid(8), kind: 'space', name: name || 'New space', icon, color, description, linked: [], order: spaces().length, createdAt: Date.now() };
  await save(sp);
  return sp;
}

export async function setSpaceLinks(spaceId, linkedIds) {
  const sp = recs.get(spaceId);
  if (!sp) return;
  const want = new Set(linkedIds.filter(id => id !== spaceId));
  const changed = [{ ...sp, linked: [...want] }];
  // Keep links symmetric.
  for (const other of spaces()) {
    if (other.id === spaceId) continue;
    const has = (other.linked || []).includes(spaceId);
    if (want.has(other.id) && !has) changed.push({ ...other, linked: [...(other.linked || []), spaceId] });
    if (!want.has(other.id) && has) changed.push({ ...other, linked: other.linked.filter(x => x !== spaceId) });
  }
  await saveMany(changed);
}

export async function deleteSpace(spaceId) {
  const sp = recs.get(spaceId);
  if (!sp || spaces().length <= 1) throw new Error('You need at least one space.');
  const objs = objects({ spaceIds: new Set([spaceId]) });
  for (const o of objs) await moveToTrash(o.id);
  await setSpaceLinks(spaceId, []);
  await save({ ...recs.get(spaceId), deleted: true });
  if (getSetting('currentSpace') === spaceId) await setSetting('currentSpace', spaces()[0].id);
}

// ---------- types ----------
export async function saveType(t) {
  const rec = { ...t, kind: 'type' };
  if (!rec.id) rec.id = 'type-' + uid(8);
  if (!rec.createdAt) rec.createdAt = Date.now();
  await save(rec);
  return rec;
}

// ---------- media ----------
export async function addMedia(blob, { name, mime, spaceId = currentSpaceId() } = {}) {
  const id = 'media-' + uid();
  const meta = { id, kind: 'media', spaceId, name: name || 'file', mime: mime || blob.type || 'application/octet-stream', size: blob.size, createdAt: Date.now() };
  await db.putBlob(id, blob);
  await save(meta, { silent: true });
  return meta;
}

export async function mediaBlob(id) {
  let b = await db.getBlob(id);
  if (!b && mediaFetcher) {
    try { b = await mediaFetcher(id); if (b) await db.putBlob(id, b); } catch (e) { console.warn('media fetch failed', e); }
  }
  return b;
}

export async function mediaURL(id) {
  if (mediaUrls.has(id)) return mediaUrls.get(id);
  const b = await mediaBlob(id);
  if (!b) return null;
  const meta = recs.get(id);
  const typed = meta && meta.mime && b.type !== meta.mime ? new Blob([b], { type: meta.mime }) : b;
  const url = URL.createObjectURL(typed);
  mediaUrls.set(id, url);
  return url;
}

async function deleteMedia(id) {
  const meta = recs.get(id);
  if (mediaUrls.has(id)) { URL.revokeObjectURL(mediaUrls.get(id)); mediaUrls.delete(id); }
  await db.deleteBlobs([id]);
  if (meta) await save({ ...meta, deleted: true }, { silent: true });
}

export async function storageEstimate() {
  try {
    const e = await navigator.storage?.estimate?.();
    const persisted = await navigator.storage?.persisted?.();
    return { usage: e?.usage, quota: e?.quota, persisted: !!persisted };
  } catch { return { usage: undefined, quota: undefined, persisted: false }; }
}

export async function requestPersist() {
  try { return !!(await navigator.storage?.persist?.()); } catch { return false; }
}

// ---------- synced preferences (custom themes) ----------
export function pref(id, fallback) { const r = recs.get('pref:' + id); return r && !r.deleted ? r.value : fallback; }
export async function setPref(id, value) { await save({ id: 'pref:' + id, kind: 'pref', value, createdAt: recs.get('pref:' + id)?.createdAt || Date.now() }); }

// ---------- helpers for other modules ----------
export function typeProps(typeId) { return typeOf(typeId)?.props || []; }

export function isTextBlock(b) { return TEXT_TYPES.has(b.type); }

export function hashOf(id) { return recordHash(recs.get(id)); }

/** True when this device holds only the untouched starter space and welcome page. */
export function isStarterOnly() {
  const st = getLocalRaw('starter', null);
  if (!st) return false;
  const objs = [...recs.values()].filter(r => r.kind === 'object');
  const sps = [...recs.values()].filter(r => r.kind === 'space');
  if (sps.length !== 1 || sps[0].id !== st.spaceId || recordHash(sps[0]) !== st.spaceHash) return false;
  if (objs.length > 1) return false;
  if (objs.length === 1 && (objs[0].id !== st.welcomeId || recordHash(objs[0]) !== st.welcomeHash)) return false;
  return true;
}

/** Remove records from this device only (no tombstones), e.g. starter content before joining a sync. */
export async function forgetRecords(ids) {
  for (const id of ids) { const r = recs.get(id); recs.delete(id); if (r?.kind === 'object') unindexObject(id); clearSearchCache(id); }
  await db.deleteRecords(ids);
}

export async function resetEverything() {
  await db.clearAll();
  recs.clear();
  local = {};
}

export { db };
