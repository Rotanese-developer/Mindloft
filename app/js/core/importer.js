// Mindloft — importer for Markdown exports (Capacities full export, Obsidian-style folders,
// or loose .md files). Uses only the user's own exported files: no account access,
// no private APIs, no scraping.
//
// Capacities documents its full export as: a zip of Markdown files (properties as
// YAML front matter), collections as CSV files, media in separate folders, and links
// rewritten as local links. Folder layout is detected rather than assumed, and the
// result is shown to the user as a preview before anything is written.

import { parseFrontMatter, markdownToBlocks, newBlock } from './markdown.js';
import { titleKey } from './text.js';

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif',
  mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
  pdf: 'application/pdf', txt: 'text/plain', json: 'application/json', csv: 'text/csv', md: 'text/markdown',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', zip: 'application/zip',
};

export function mimeFromName(name) {
  const ext = String(name).toLowerCase().split('.').pop();
  return MIME[ext] || 'application/octet-stream';
}

export function mediaKindFromMime(mime) {
  if (/^image\//.test(mime)) return 'image';
  if (/^video\//.test(mime)) return 'video';
  if (/^audio\//.test(mime)) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  return 'file';
}

// Folder / type names -> built-in type ids.
const TYPE_ALIASES = {
  page: 'page', pages: 'page', note: 'page', notes: 'page', document: 'page', documents: 'page',
  dailynote: 'daily', dailynotes: 'daily', daily: 'daily', journal: 'daily', journals: 'daily', day: 'daily', days: 'daily',
  book: 'book', books: 'book',
  podcast: 'podcast', podcasts: 'podcast', episode: 'podcast', episodes: 'podcast',
  weblink: 'weblink', weblinks: 'weblink', link: 'weblink', links: 'weblink', bookmark: 'weblink', bookmarks: 'weblink', website: 'weblink', websites: 'weblink',
  person: 'person', people: 'person', persons: 'person', contact: 'person', contacts: 'person',
  image: 'image', images: 'image', photo: 'image', photos: 'image',
  video: 'video', videos: 'video',
  audio: 'audio', audios: 'audio', recording: 'audio', recordings: 'audio',
  pdf: 'pdf', pdfs: 'pdf',
  file: 'file', files: 'file', attachment: 'file', attachments: 'file',
  aichat: 'aichat', aichats: 'aichat', chat: 'aichat', chats: 'aichat',
  tag: '#tag', tags: '#tag',
  query: 'query', queries: 'query',
};

const MEDIA_FOLDERS = new Set(['media', 'assets', 'attachments', 'files', 'images', 'resources', '_media', '_resources', 'uploads']);

function typeKeyFor(name) {
  const k = String(name || '').toLowerCase().replace(/[\s_\-]+/g, '');
  return TYPE_ALIASES[k] || null;
}

function stripExt(name) { return name.replace(/\.[^./]+$/, ''); }
function baseName(path) { return path.split('/').pop(); }
function dirName(path) { const i = path.lastIndexOf('/'); return i < 0 ? '' : path.slice(0, i); }

function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }

function joinPath(dir, rel) {
  const parts = (dir ? dir.split('/') : []);
  for (const seg of safeDecode(rel).split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop(); else parts.push(seg);
  }
  return parts.join('/');
}

/** Parse CSV text (RFC 4180-ish: quotes, escaped quotes, newlines inside quotes). */
export function parseCSV(text) {
  const rows = [];
  let row = [], cur = '', q = false;
  const s = String(text ?? '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

/** "[Name](../Tags/Name.md)" | "[[Name]]" | "#Name" | "Name" -> "Name" */
function linkLabel(v) {
  const s = String(v ?? '').trim();
  let m = /^\[([^\]]+)\]\([^)]*\)$/.exec(s);
  if (m) return m[1].trim();
  m = /^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(s);
  if (m) return m[1].trim();
  return s.replace(/^#/, '').trim();
}

function toTagName(s) {
  return String(s).trim().replace(/^#/, '').replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_\-\/]/gu, '');
}

function listify(v) {
  if (v == null || v === '') return [];
  if (Array.isArray(v)) return v.flatMap(listify);
  const s = String(v);
  // "[A](a.md), [B](b.md)" or "a, b"
  const links = s.match(/\[[^\]]+\]\([^)]*\)|\[\[[^\]]+\]\]/g);
  if (links) return links.map(linkLabel);
  return s.split(',').map(x => x.trim()).filter(Boolean);
}

function parseDate(v) {
  if (v == null || v === '') return null;
  const t = Date.parse(String(v));
  return Number.isFinite(t) ? t : null;
}

const KNOWN_KEYS = new Set(['title', 'name', 'type', 'objecttype', 'tags', 'tag', 'created', 'createdat', 'created_at', 'creationdate', 'datecreated', 'updated', 'updatedat', 'lastupdated', 'modified', 'modifiedat', 'datemodified', 'id', 'aliases']);

function slugKey(k) { return String(k).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'field'; }

/**
 * Build an import plan from zip entries (or any [{name, text(), bytes(), size}]).
 * Nothing is written; the app shows the plan and then applies it.
 */
export async function buildImportPlan(entries, { sourceName = 'Imported' } = {}) {
  const warnings = [];
  const files = entries.filter(e => !e.isDir && !/(^|\/)(__MACOSX|\.DS_Store|\._)/.test(e.name) && !/(^|\/)\.[^/]+$/.test(e.name));
  // Strip a single common top folder (e.g. "Capacities Export/").
  const firstSegs = new Set(files.map(f => f.name.includes('/') ? f.name.split('/')[0] : ''));
  let prefix = '';
  if (firstSegs.size === 1 && !firstSegs.has('')) {
    const only = [...firstSegs][0];
    const restFirst = new Set(files.map(f => f.name.split('/')[1] || ''));
    // Keep it if the top folder itself looks like a type folder in a single-space export.
    if (!typeKeyFor(only) || [...restFirst].some(x => typeKeyFor(x))) prefix = only + '/';
  }
  const rel = (f) => prefix && f.name.startsWith(prefix) ? f.name.slice(prefix.length) : f.name;

  const mdFiles = files.filter(f => /\.(md|markdown)$/i.test(f.name));
  const csvFiles = files.filter(f => /\.csv$/i.test(f.name));
  const mediaFiles = files.filter(f => !/\.(md|markdown|csv)$/i.test(f.name));

  // Decide whether the first folder is a space or a type.
  let spaceMode = false;
  const firstDirs = new Map();
  for (const f of mdFiles) {
    const segs = rel(f).split('/');
    if (segs.length >= 3) firstDirs.set(segs[0], (firstDirs.get(segs[0]) || 0) + 1);
  }
  if (firstDirs.size) {
    const anyTypeFirst = mdFiles.some(f => { const s = rel(f).split('/'); return s.length >= 2 && typeKeyFor(s[0]); });
    const anyTypeSecond = mdFiles.some(f => { const s = rel(f).split('/'); return s.length >= 3 && typeKeyFor(s[1]); });
    spaceMode = anyTypeSecond && !anyTypeFirst;
    if (!anyTypeFirst && !anyTypeSecond) spaceMode = [...firstDirs.keys()].length > 1;
  }

  const spaces = new Map(); // key -> { key, name, count, types: Map }
  const customTypes = new Map(); // key -> { key, name, props: Map(slug -> name) }
  const tags = new Map(); // name -> { name, description }
  const docs = [];

  const pathTitle = new Map(); // relative path (no prefix) -> title
  const parsed = [];
  for (const f of mdFiles) {
    let text;
    try { text = await f.text(); } catch (e) { warnings.push(`Skipped ${f.name}: ${e.message}`); continue; }
    const p = rel(f);
    const { data, body } = parseFrontMatter(text);
    const lower = {};
    for (const [k, v] of Object.entries(data)) lower[k.toLowerCase().replace(/[\s-]/g, '')] = { k, v };
    let title = (lower.title && String(lower.title.v).trim()) || (lower.name && String(lower.name.v).trim()) || '';
    let bodyText = body;
    const h1 = /^\s*#\s+(.+)\s*\n?/.exec(body);
    if (!title && h1) title = h1[1].trim();
    if (h1 && title && h1[1].trim() === title) bodyText = body.slice(h1[0].length);
    if (!title) title = safeDecode(stripExt(baseName(p)));
    parsed.push({ f, p, data, lower, title, bodyText });
    pathTitle.set(p, title);
    pathTitle.set(stripExt(p), title);
  }

  // Media lookup by relative path and by bare file name.
  const mediaByPath = new Map();
  const mediaByName = new Map();
  const media = [];
  for (const f of mediaFiles) {
    const p = rel(f);
    const item = { path: p, name: baseName(p), mime: mimeFromName(p), size: f.size, entry: f, used: false, key: 'm' + media.length };
    media.push(item);
    mediaByPath.set(p, item);
    if (!mediaByName.has(item.name)) mediaByName.set(item.name, item);
  }
  const findMedia = (dir, src) => {
    const clean = safeDecode(String(src).split(/[?#]/)[0]);
    if (/^[a-z]+:\/\//i.test(clean)) return null;
    return mediaByPath.get(joinPath(dir, clean)) || mediaByPath.get(clean.replace(/^\.?\//, '')) || mediaByName.get(baseName(clean)) || null;
  };

  for (const d of parsed) {
    const segs = d.p.split('/');
    const dirs = segs.slice(0, -1);
    let spaceName = sourceName, typeFolder = '';
    if (spaceMode && dirs.length >= 1) { spaceName = dirs[0]; typeFolder = dirs[1] || ''; }
    else if (dirs.length >= 1) typeFolder = dirs[0];
    if (MEDIA_FOLDERS.has(typeFolder.toLowerCase()) && !typeKeyFor(typeFolder)) typeFolder = '';
    const fmType = d.lower.type || d.lower.objecttype;
    const typeName = fmType && String(fmType.v).trim() ? linkLabel(fmType.v) : typeFolder;
    let typeKey = typeKeyFor(typeName) || (typeName ? null : 'page');
    if (!typeKey) {
      const ck = 'custom:' + slugKey(typeName);
      if (!customTypes.has(ck)) customTypes.set(ck, { key: ck, name: typeName.replace(/[_-]+/g, ' ').trim() || 'Imported', props: new Map() });
      typeKey = ck;
    }
    if (!spaces.has(spaceName)) spaces.set(spaceName, { key: spaceName, name: spaceName, count: 0, types: new Map() });
    const sp = spaces.get(spaceName);

    // Tags
    const tagList = [];
    for (const key of ['tags', 'tag']) if (d.lower[key]) for (const t of listify(d.lower[key].v)) { const n = toTagName(t); if (n) tagList.push(n); }

    if (typeKey === '#tag') {
      const n = toTagName(d.title);
      if (n) tags.set(n, { name: n, description: d.bodyText.trim().slice(0, 2000) });
      continue;
    }

    const dir = dirName(d.p);
    const blocks = markdownToBlocks(d.bodyText, {
      rewriteInline: (t) => t
        .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (all, label, href) => {
          if (/^[a-z]+:/i.test(href)) return all; // external URL stays a link
          const clean = safeDecode(href.split('#')[0]);
          if (/\.(md|markdown)$/i.test(clean) || !/\.[a-z0-9]{1,5}$/i.test(clean)) {
            const target = pathTitle.get(joinPath(dir, clean)) || pathTitle.get(stripExt(joinPath(dir, clean))) || label;
            return target === label ? `[[${target}]]` : `[[${target}|${label}]]`;
          }
          return label;
        }),
      media: (src, alt) => {
        const m = findMedia(dir, src);
        if (!m) return null;
        m.used = true;
        return newBlock('media', alt && alt !== m.name ? alt : '', { mediaKey: m.key, name: m.name, mime: m.mime });
      },
    });
    // Also catch non-image file links alone on a line: [file.pdf](media/file.pdf)
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.type !== 'p') continue;
      const m = /^\s*!?\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(b.text);
      if (!m) continue;
      const mf = findMedia(dir, m[2]);
      if (mf) { mf.used = true; blocks[i] = newBlock('media', '', { mediaKey: mf.key, name: mf.name, mime: mf.mime }); }
    }

    // Properties
    const props = {};
    let createdAt = null, updatedAt = null, dailyDate = null;
    for (const [lk, { k, v }] of Object.entries(d.lower)) {
      if (['created', 'createdat', 'created_at', 'creationdate', 'datecreated'].includes(lk)) { createdAt = parseDate(v); continue; }
      if (['updated', 'updatedat', 'lastupdated', 'modified', 'modifiedat', 'datemodified'].includes(lk)) { updatedAt = parseDate(v); continue; }
      if (KNOWN_KEYS.has(lk)) continue;
      if (lk === 'date' && typeKey === 'daily') { const dm = /(\d{4}-\d{2}-\d{2})/.exec(String(v)); if (dm) dailyDate = dm[1]; continue; }
      const val = Array.isArray(v) ? listify(v).join(', ') : (v && typeof v === 'object' ? JSON.stringify(v) : (v == null ? '' : String(v)));
      const cleaned = val.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (all, label, href) => (/^[a-z]+:/i.test(href) ? href : `[[${label}]]`));
      if (cleaned === '') continue;
      const slug = slugKey(k);
      // Map common fields onto built-in property keys.
      const builtin = { url: 'url', link: 'url', source: 'url', author: 'author', authors: 'author', rating: 'rating', status: 'status', description: 'description', host: 'host', email: 'email', phone: 'phone', company: 'company', birthday: 'birthday' }[slug];
      const pk = builtin || slug;
      props[pk] = cleaned;
      if (!builtin && typeKey.startsWith('custom:')) customTypes.get(typeKey).props.set(pk, k);
      else if (!builtin) props[pk] = cleaned;
    }
    if (typeKey === 'daily' && !dailyDate) { const dm = /(\d{4}-\d{2}-\d{2})/.exec(d.p); if (dm) dailyDate = dm[1]; }
    if (typeKey === 'daily' && !dailyDate) typeKey = 'page';

    sp.count++;
    sp.types.set(typeKey, (sp.types.get(typeKey) || 0) + 1);
    docs.push({ tmpId: 'd' + docs.length, spaceKey: spaceName, typeKey, title: d.title, blocks, props, tags: [...new Set(tagList)], createdAt, updatedAt, dailyDate, srcPath: d.p });
  }

  // Media not referenced by any note becomes its own object (Image, PDF, Audio, Video, File).
  for (const m of media) {
    if (m.used) continue;
    const segs = m.path.split('/');
    const spaceName = spaceMode && segs.length >= 2 ? segs[0] : sourceName;
    if (!spaces.has(spaceName)) spaces.set(spaceName, { key: spaceName, name: spaceName, count: 0, types: new Map() });
    const sp = spaces.get(spaceName);
    const typeKey = mediaKindFromMime(m.mime);
    m.used = true;
    sp.count++;
    sp.types.set(typeKey, (sp.types.get(typeKey) || 0) + 1);
    docs.push({ tmpId: 'd' + docs.length, spaceKey: spaceName, typeKey, title: stripExt(m.name), blocks: [newBlock('media', '', { mediaKey: m.key, name: m.name, mime: m.mime })], props: {}, tags: [], createdAt: null, updatedAt: null, dailyDate: null, srcPath: m.path, mediaKey: m.key });
  }

  // Collections (CSV): each row's object gets a tag named after the collection.
  const typeFolderNames = new Set(docs.map(d => d.srcPath.split('/').slice(-2, -1)[0]).filter(Boolean).map(s => s.toLowerCase()));
  const collections = [];
  for (const f of csvFiles) {
    const name = stripExt(baseName(rel(f)));
    if (typeFolderNames.has(name.toLowerCase()) || typeKeyFor(name)) continue;
    let rows;
    try { rows = parseCSV(await f.text()); } catch (e) { warnings.push(`Could not read ${f.name}: ${e.message}`); continue; }
    if (rows.length < 2) continue;
    const header = rows[0].map(h => h.trim().toLowerCase());
    let col = header.findIndex(h => h === 'title' || h === 'name');
    if (col < 0) col = 0;
    const tag = toTagName(name);
    let hits = 0;
    const byKey = new Map(docs.map(d => [titleKey(d.title), d]));
    for (const r of rows.slice(1)) {
      const t = linkLabel(r[col] || '');
      const d = byKey.get(titleKey(t));
      if (d) { if (!d.tags.includes(tag)) d.tags.push(tag); hits++; }
    }
    if (hits) { collections.push({ name, tag, count: hits }); tags.set(tag, tags.get(tag) || { name: tag, description: `Collection "${name}" imported from CSV.` }); }
    else warnings.push(`Collection "${name}" (CSV) matched no notes by title; skipped.`);
  }
  for (const d of docs) for (const t of d.tags) if (!tags.has(t)) tags.set(t, { name: t, description: '' });

  return {
    sourceName,
    spaces: [...spaces.values()].map(s => ({ key: s.key, name: s.name, count: s.count, types: Object.fromEntries(s.types) })),
    customTypes: [...customTypes.values()].map(t => ({ key: t.key, name: t.name, props: [...t.props.entries()].map(([key, name]) => ({ key, name })) })),
    tags: [...tags.values()],
    collections,
    docs,
    media: media.filter(m => m.used),
    warnings,
    stats: { notes: docs.length, media: media.filter(m => m.used).length, tags: tags.size, files: files.length },
  };
}
