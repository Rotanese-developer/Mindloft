// Mindloft — backups (everything in one .zip you keep), restore, Markdown
// export (readable anywhere, no lock-in) and applying an import plan
// (Capacities full export or any folder of Markdown files).

import * as S from '../store.js';
import { writeZip, readZip } from '../core/zip.js';
import { mergeSets } from '../core/merge.js';
import { blocksToMarkdown, writeFrontMatter, newBlock } from '../core/markdown.js';
import { buildImportPlan } from '../core/importer.js';
import { localDateKey, safeFileName, uid } from '../core/util.js';
import { titleKey } from '../core/text.js';

export const BACKUP_FORMAT = 'mindloft-backup';
const COMPRESSED_MEDIA = /^(image\/(jpeg|png|gif|webp|heic|heif|avif)|video\/|audio\/(mpeg|mp4|aac|ogg|webm)|application\/(zip|pdf))/;

const today = () => localDateKey();

// ---------------------------------------------------------------------------
// Full backup

export async function buildBackup({ includeMedia = true, onProgress } = {}) {
  const records = S.allRecords();
  const files = [{ name: 'mindloft-backup.json', data: JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: Date.now(), deviceId: S.store.deviceId, records }) }];
  let missing = 0;
  if (includeMedia) {
    const media = records.filter(r => r.kind === 'media' && !r.deleted);
    let i = 0;
    for (const m of media) {
      const b = await S.db.getBlob(m.id);
      if (b) files.push({ name: `media/${m.id}`, data: new Uint8Array(await b.arrayBuffer()), compress: !COMPRESSED_MEDIA.test(m.mime || '') });
      else missing++;
      onProgress?.(++i, media.length);
    }
  }
  const zip = await writeZip(files, { compress: true });
  return { blob: new Blob([zip], { type: 'application/zip' }), name: `mindloft-backup-${today()}.zip`, missingMedia: missing, records: records.length };
}

export async function readBackup(file) {
  const entries = readZip(new Uint8Array(await file.arrayBuffer()));
  const main = entries.find(e => e.name === 'mindloft-backup.json' || e.name.endsWith('/mindloft-backup.json'));
  if (!main) throw new Error('This is not a Mindloft backup (mindloft-backup.json is missing).');
  let data;
  try { data = JSON.parse(await main.text()); } catch { throw new Error('The backup file is damaged (could not read its data).'); }
  if (data.format !== BACKUP_FORMAT || !Array.isArray(data.records)) throw new Error('This is not a Mindloft backup.');
  const media = new Map();
  for (const e of entries) {
    const m = /(?:^|\/)media\/([^/]+)$/.exec(e.name);
    if (m && !e.isDir) media.set(m[1], e);
  }
  return { data, media };
}

/**
 * Restore a backup.
 * mode 'merge': adds what's missing and takes newer versions; keeps newer local edits.
 * mode 'replace': this device becomes exactly the backup (the page reloads).
 */
export async function restoreBackup(file, { mode = 'merge', onProgress } = {}) {
  const { data, media } = await readBackup(file);
  if (mode === 'replace') {
    await S.db.clearContent();
    for (let i = 0; i < data.records.length; i += 500) await S.db.putRecords(data.records.slice(i, i + 500));
    let n = 0;
    for (const [id, e] of media) { await S.db.putBlob(id, new Blob([await e.bytes()], { type: data.records.find(r => r.id === id)?.mime || '' })); onProgress?.(++n, media.size); }
    const sp = data.records.find(r => r.kind === 'space' && !r.deleted);
    if (sp) await S.setSetting('currentSpace', sp.id);
    await S.setSetting('starter', null);
    return { replaced: true, records: data.records.length, media: media.size };
  }
  const local = new Map(S.allRecords().map(r => [r.id, r]));
  const { toWrite, stats } = mergeSets(local, data.records, { lastSyncAt: data.exportedAt || 0 });
  for (let i = 0; i < toWrite.length; i += 500) await S.writeExternal(toWrite.slice(i, i + 500), { silent: i + 500 < toWrite.length });
  let n = 0, added = 0;
  for (const [id, e] of media) {
    if (!(await S.db.hasBlob(id))) { const meta = S.get(id); await S.db.putBlob(id, new Blob([await e.bytes()], { type: meta?.mime || '' })); added++; }
    onProgress?.(++n, media.size);
  }
  return { replaced: false, stats, media: added };
}

// ---------------------------------------------------------------------------
// Markdown export: Space/Type/Title.md with YAML front matter, media/ folder.

export async function exportMarkdown({ spaceIds = null, includeMedia = true, onProgress } = {}) {
  const ids = spaceIds || new Set(S.spaces().map(s => s.id));
  const objs = S.objects({ spaceIds: ids });
  const files = [];
  const usedNames = new Set();
  const mediaFiles = new Map(); // mediaId -> path in zip
  const mediaName = id => {
    if (mediaFiles.has(id)) return mediaFiles.get(id);
    const meta = S.get(id);
    const p = `media/${id.replace(/^media-/, '')}-${safeFileName(meta?.name || 'file')}`;
    mediaFiles.set(id, p);
    return p;
  };
  for (const o of objs) {
    const sp = S.get(o.spaceId);
    const t = S.typeOf(o);
    const dir = `${safeFileName(sp?.name || 'Space')}/${safeFileName(t?.plural || t?.name || 'Pages')}`;
    let base = safeFileName(o.title || 'Untitled');
    let path = `${dir}/${base}.md`;
    for (let i = 2; usedNames.has(path.toLowerCase()); i++) path = `${dir}/${base} (${i}).md`;
    usedNames.add(path.toLowerCase());
    const fm = { title: o.title || '', type: t?.name || o.typeId, created: new Date(o.createdAt).toISOString(), updated: new Date(o.updatedAt).toISOString() };
    const tags = S.objectTags(o);
    if (tags.length) fm.tags = tags;
    for (const d of S.typeProps(o.typeId)) { const v = o.props?.[d.key]; if (v != null && v !== '') fm[d.name] = v; }
    for (const [k, v] of Object.entries(o.props || {})) if (!S.typeProps(o.typeId).some(d => d.key === k) && v != null && v !== '') fm[k] = v;
    if (o.data?.daily) fm.date = o.data.daily;
    let body = '';
    if (o.data?.mediaId) {
      const meta = S.get(o.data.mediaId);
      const p = mediaName(o.data.mediaId);
      body += `${/^image\//.test(meta?.mime || '') ? '!' : ''}[${(meta?.name || o.title || 'file').replace(/[[\]]/g, '')}](../../${encodeURI(p)})\n\n`;
    }
    if (o.typeId === 'aichat') {
      body += (o.data?.messages || []).filter(m => !m.excluded).map(m => `**${m.role === 'user' ? 'You' : 'Assistant'}:** ${m.content}`).join('\n\n') + '\n';
    } else {
      body += blocksToMarkdown(o.blocks || [], { mediaPath: b => (b.mediaId ? `../../${mediaName(b.mediaId)}` : (b.name || 'file')) });
    }
    files.push({ name: path, data: writeFrontMatter(fm) + `# ${o.title || 'Untitled'}\n\n` + body, date: new Date(o.updatedAt) });
  }
  let i = 0, missing = 0;
  if (includeMedia) {
    for (const [id, p] of mediaFiles) {
      const b = await S.db.getBlob(id);
      if (b) files.push({ name: p, data: new Uint8Array(await b.arrayBuffer()), compress: !COMPRESSED_MEDIA.test(b.type || '') });
      else missing++;
      onProgress?.(++i, mediaFiles.size);
    }
  }
  const zip = await writeZip(files, { compress: true });
  return { blob: new Blob([zip], { type: 'application/zip' }), name: `mindloft-markdown-${today()}.zip`, notes: objs.length, missingMedia: missing };
}

// ---------------------------------------------------------------------------
// Import (Capacities full export, Obsidian-style folders, loose Markdown)

/** Turn picked files into zip-like entries. Zips are opened; other files are used as they are. */
export async function entriesFromFiles(files) {
  const out = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed') {
      const entries = readZip(new Uint8Array(await f.arrayBuffer()));
      out.push(...entries);
    } else {
      const name = f.webkitRelativePath || f.name;
      out.push({ name, size: f.size, isDir: false, bytes: async () => new Uint8Array(await f.arrayBuffer()), text: () => f.text() });
    }
  }
  return out;
}

export async function planImport(files, { sourceName = 'Imported' } = {}) {
  const entries = await entriesFromFiles(files);
  if (!entries.length) throw new Error('No files found.');
  return buildImportPlan(entries, { sourceName });
}

const TYPE_COLORS = ['blue', 'teal', 'amber', 'rose', 'indigo', 'green', 'orange', 'cyan'];

/**
 * Write an import plan.
 * @param plan from planImport
 * @param opts.spaceMode 'separate' (one Mindloft space per exported space) | 'current'
 * @param opts.skipExisting skip notes whose title already exists in the target space
 */
export async function applyImport(plan, { spaceMode = 'separate', skipExisting = true, onProgress } = {}) {
  const report = { notes: 0, skipped: 0, media: 0, spaces: 0, types: 0, tags: 0, mergedDaily: 0, failedMedia: 0 };
  const progress = (step, done, total) => onProgress?.({ step, done, total });

  // Spaces
  const spaceIdFor = new Map();
  const existingSpaces = S.spaces();
  for (const sp of plan.spaces) {
    if (spaceMode === 'current') { spaceIdFor.set(sp.key, S.currentSpaceId()); continue; }
    const match = existingSpaces.find(x => titleKey(x.name) === titleKey(sp.name));
    if (match) spaceIdFor.set(sp.key, match.id);
    else { const ns = await S.createSpace({ name: sp.name, icon: '📥', color: TYPE_COLORS[report.spaces % TYPE_COLORS.length] }); spaceIdFor.set(sp.key, ns.id); report.spaces++; }
  }

  // Custom types
  const typeIdFor = new Map();
  for (const ct of plan.customTypes) {
    const match = S.types().find(t => titleKey(t.name) === titleKey(ct.name) || titleKey(t.plural || '') === titleKey(ct.name));
    if (match) {
      const props = [...(match.props || [])];
      for (const p of ct.props) if (!props.some(x => x.key === p.key)) props.push({ key: p.key, name: p.name, kind: 'text' });
      if (props.length !== (match.props || []).length) await S.saveType({ ...match, props });
      typeIdFor.set(ct.key, match.id);
    } else {
      const name = ct.name.replace(/s$/i, '') || ct.name;
      const t = await S.saveType({ name: name.charAt(0).toUpperCase() + name.slice(1), plural: ct.name.charAt(0).toUpperCase() + ct.name.slice(1), icon: 'page', color: TYPE_COLORS[report.types % TYPE_COLORS.length], props: ct.props.map(p => ({ key: p.key, name: p.name, kind: 'text' })) });
      typeIdFor.set(ct.key, t.id);
      report.types++;
    }
  }
  const typeId = key => typeIdFor.get(key) || (S.typeOf(key) ? key : 'page');

  // Tags (descriptions)
  for (const t of plan.tags) {
    if (t.description) await S.setTagMeta(t.name, { description: t.description });
    report.tags++;
  }

  // Media
  const mediaIdFor = new Map();
  let i = 0;
  for (const m of plan.media) {
    try {
      const bytes = await m.entry.bytes();
      const doc = plan.docs.find(d => d.mediaKey === m.key) || plan.docs.find(d => (d.blocks || []).some(b => b.mediaKey === m.key));
      const spaceId = doc ? spaceIdFor.get(doc.spaceKey) : S.currentSpaceId();
      const meta = await S.addMedia(new Blob([bytes], { type: m.mime }), { name: m.name, mime: m.mime, spaceId });
      mediaIdFor.set(m.key, meta);
      report.media++;
    } catch (e) { console.warn('media import failed', m.name, e); report.failedMedia++; }
    progress('media', ++i, plan.media.length);
  }

  // Notes
  const fixBlocks = blocks => (blocks || []).map(b => {
    if (b.type !== 'media' || !b.mediaKey) return b;
    const meta = mediaIdFor.get(b.mediaKey);
    const { mediaKey, ...rest } = b;
    return meta ? { ...rest, mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size } : newBlock('p', `[missing file: ${b.name || 'file'}]`);
  });
  const existingTitles = new Map();
  for (const o of S.objects({ spaceIds: new Set(S.spaces().map(s => s.id)) })) existingTitles.set(`${o.spaceId}|${titleKey(o.title)}`, o);
  const batch = [];
  const newDaily = new Map();
  const flush = async () => { if (batch.length) { await S.writeExternal(batch.splice(0), { silent: true }); } };
  i = 0;
  const now = Date.now();
  for (const d of plan.docs) {
    progress('notes', ++i, plan.docs.length);
    const spaceId = spaceIdFor.get(d.spaceKey) || S.currentSpaceId();
    const blocks = fixBlocks(d.blocks);
    if (d.typeKey === 'daily' && d.dailyDate) {
      const did = S.dailyId(d.dailyDate, spaceId);
      const pending = batch.find(x => x.id === did);
      if (pending) { pending.blocks = [...pending.blocks, ...blocks]; report.mergedDaily++; continue; }
      if (newDaily.has(did) && S.get(did)) { await S.updateObject(did, { blocks: [...S.get(did).blocks, ...blocks] }, { silent: true, snapshot: false }); report.mergedDaily++; continue; }
      const existing = S.findDaily(d.dailyDate, spaceId);
      if (existing) {
        const keep = (existing.blocks || []).filter((b, k, arr) => !(arr.length === 1 && b.type === 'p' && !b.text));
        const already = new Set(keep.map(b => (b.text || '') + '|' + (b.type)));
        const add = blocks.filter(b => !already.has((b.text || '') + '|' + b.type));
        if (add.length) { await S.updateObject(existing.id, { blocks: [...keep, ...add] }, { silent: true }); report.mergedDaily++; }
        else report.skipped++;
        continue;
      }
    }
    const tkey = `${spaceId}|${titleKey(d.title)}`;
    if (skipExisting && d.typeKey !== 'daily' && existingTitles.has(tkey)) { report.skipped++; continue; }
    const created = d.createdAt || d.updatedAt || now;
    const o = S.makeObject({
      id: d.typeKey === 'daily' && d.dailyDate ? S.dailyId(d.dailyDate, spaceId) : undefined,
      typeId: typeId(d.typeKey), spaceId, title: d.title, blocks: blocks.length ? blocks : undefined, props: d.props, tags: d.tags, createdAt: created,
      data: d.typeKey === 'daily' && d.dailyDate ? { daily: d.dailyDate } : (d.mediaKey && mediaIdFor.get(d.mediaKey) ? { mediaId: mediaIdFor.get(d.mediaKey).id, mime: mediaIdFor.get(d.mediaKey).mime, size: mediaIdFor.get(d.mediaKey).size } : undefined),
    });
    if (d.typeKey === 'daily' && d.dailyDate) o.props = { ...o.props, date: d.dailyDate };
    if (d.mediaKey) o.props = { ...o.props, fileName: mediaIdFor.get(d.mediaKey)?.name };
    o.updatedAt = d.updatedAt || created;
    o.importedFrom = plan.sourceName;
    existingTitles.set(tkey, o);
    if (o.data?.daily) newDaily.set(o.id, o);
    batch.push(o);
    report.notes++;
    if (batch.length >= 200) await flush();
  }
  await flush();
  S.emit('change', { ids: [], external: true, import: true });
  return report;
}

export { uid };

// ---------------------------------------------------------------------------
// One-tap helpers used by Settings and the command list

export async function downloadBackup({ includeMedia = true } = {}) {
  const { toast, offerFile } = await import('../ui.js');
  const hide = toast('Preparing backup…', { duration: 120000 });
  let r;
  try { r = await buildBackup({ includeMedia }); }
  catch (e) { hide(); toast('Backup failed: ' + (e.message || e), { kind: 'error' }); return null; }
  hide();
  const res = await offerFile(r.blob, r.name, {
    title: 'Backup ready',
    text: `${r.records} items${includeMedia ? '' : ' (without photos and files)'}${r.missingMedia ? `; ${r.missingMedia} file(s) are not on this device yet` : ''}. Keep it somewhere safe, for example iCloud Drive.`,
  });
  if (res && res !== 'cancelled') await S.setSetting('lastBackupAt', Date.now());
  return res;
}
