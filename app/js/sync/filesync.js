// Mindloft — sync through a file you keep in iCloud Drive (or any folder).
//
// iPhone/iPad: "Save sync file" puts one file in Files (choose iCloud Drive);
// on the other device "Open sync file" merges it in, then save it again.
// Computers with Chrome or Edge can link the file once and sync with one tap.
// The file can be encrypted with a passphrase (same encryption as GitHub sync).

import * as S from '../store.js';
import { writeZip, readZip } from '../core/zip.js';
import { mergeRecord } from '../core/merge.js';
import { createKeyInfo, unlockKeyInfo, encryptBytes, decryptBytes } from '../core/crypto.js';
import { recordHash } from '../core/util.js';

export const FILE_FORMAT = 'mindloft-filesync';
export const FILE_NAME = 'Mindloft Sync.zip';
const COMPRESSED = /^(image\/(jpeg|png|gif|webp|heic|heif|avif)|video\/|audio\/(mpeg|mp4|aac|ogg|webm)|application\/(zip|pdf))/;

export function fileSyncConfig() { return S.getLocalRaw('fileSync', null) || { encrypt: false, includeMedia: true }; }
export async function setFileSyncConfig(patch) { await S.setSetting('fileSync', { ...fileSyncConfig(), ...patch }); }

// ----- the passphrase key (kept on this device as a non-extractable key) -----

async function storedKey() { return S.db.getLocal('fileSyncKey', null); }

/** Set (or change) the file passphrase. */
export async function setFilePassphrase(passphrase) {
  const { key, info } = await createKeyInfo(passphrase);
  await S.db.setLocal('fileSyncKey', { key, info });
  return info;
}

async function keyForInfo(info, askPassphrase) {
  const st = await storedKey();
  if (st && st.info?.salt === info.salt) return st.key;
  for (let tries = 0; tries < 5; tries++) {
    const pass = await askPassphrase?.({ mode: 'unlock', what: 'file' });
    if (pass == null) throw new Error('This sync file is encrypted. Enter its passphrase to open it.');
    try {
      const key = await unlockKeyInfo(pass, info);
      await S.db.setLocal('fileSyncKey', { key, info }); // reuse the same key for files we write
      return key;
    } catch { /* wrong passphrase: ask again */ }
  }
  throw new Error('Wrong passphrase.');
}

// ----- build / read -----

export async function buildSyncFile({ askPassphrase, onProgress } = {}) {
  const cfg = fileSyncConfig();
  S.emit('flush');
  const records = S.allRecords();
  const files = [{ name: 'mindloft-sync.json', data: JSON.stringify({ format: FILE_FORMAT, version: 1, at: Date.now(), deviceId: S.store.deviceId, records }) }];
  if (cfg.includeMedia !== false) {
    const media = records.filter(r => r.kind === 'media' && !r.deleted);
    let i = 0;
    for (const m of media) {
      const b = await S.db.getBlob(m.id);
      if (b) files.push({ name: `media/${m.id}`, data: new Uint8Array(await b.arrayBuffer()), compress: !COMPRESSED.test(m.mime || '') });
      onProgress?.(++i, media.length);
    }
  }
  let bytes = await writeZip(files, { compress: true });
  if (cfg.encrypt) {
    let st = await storedKey();
    if (!st) {
      const pass = await askPassphrase?.({ mode: 'create', what: 'file' });
      if (!pass) throw new Error('Choose a passphrase to encrypt the sync file.');
      await setFilePassphrase(pass);
      st = await storedKey();
    }
    const ct = await encryptBytes(st.key, bytes);
    bytes = await writeZip([
      { name: 'mindloft-sync.enc.json', data: JSON.stringify({ format: FILE_FORMAT, version: 1, encrypted: true, keyInfo: st.info }) },
      { name: 'data.bin', data: ct, compress: false },
    ], { compress: false });
  }
  return { bytes, records };
}

/** After a file was written successfully, remember what it holds (the merge base). */
export async function markExported(records) {
  const base = { ...(S.getLocalRaw('fileSyncBase', {}) || {}) };
  for (const r of records) base[r.id] = recordHash(r);
  await S.setSetting('fileSyncBase', base);
  await setFileSyncConfig({ lastExport: Date.now() });
}

export async function readSyncFile(bytes, { askPassphrase } = {}) {
  let entries;
  try { entries = readZip(bytes); } catch { throw new Error('This is not a Mindloft sync file.'); }
  const encMeta = entries.find(e => e.name === 'mindloft-sync.enc.json');
  if (encMeta) {
    const meta = JSON.parse(await encMeta.text());
    const key = await keyForInfo(meta.keyInfo, askPassphrase);
    const data = entries.find(e => e.name === 'data.bin');
    if (!data) throw new Error('The sync file is damaged.');
    entries = readZip(await decryptBytes(key, await data.bytes()));
  }
  const main = entries.find(e => e.name === 'mindloft-sync.json') || entries.find(e => e.name === 'mindloft-backup.json');
  if (!main) throw new Error('This is not a Mindloft sync file.');
  const payload = JSON.parse(await main.text());
  if (!Array.isArray(payload.records)) throw new Error('The sync file is damaged.');
  const media = new Map();
  for (const e of entries) { const m = /(?:^|\/)media\/([^/]+)$/.exec(e.name); if (m && !e.isDir) media.set(m[1], e); }
  return { payload, media };
}

/** Three-way merge of a sync file into this device. */
export async function mergeSyncFile({ payload, media }) {
  const base = S.getLocalRaw('fileSyncBase', {}) || {};
  const joining = !Object.keys(base).length && S.isStarterOnly() && payload.records.some(r => r.kind === 'space' && !r.deleted);
  if (joining) {
    const st = S.getLocalRaw('starter', null);
    await S.forgetRecords([st.spaceId, st.welcomeId]);
  }
  const local = new Map(S.allRecords().map(r => [r.id, r]));
  const toWrite = [];
  const newBase = { ...base };
  const report = { taken: 0, kept: 0, conflicts: 0, same: 0, media: 0 };
  for (const remote of payload.records) {
    if (!remote || !remote.id || !remote.kind) continue;
    const r = mergeRecord(local.get(remote.id) || null, remote, base[remote.id] || null);
    if (r.action === 'take') { toWrite.push(r.result); report.taken++; }
    else if (r.action === 'keep') report.kept++;
    else report.same++;
    if (r.conflictCopy) { toWrite.push(r.conflictCopy); report.conflicts++; }
    newBase[remote.id] = recordHash(remote);
  }
  for (let i = 0; i < toWrite.length; i += 500) await S.writeExternal(toWrite.slice(i, i + 500));
  for (const [id, e] of media) {
    if (await S.db.hasBlob(id)) continue;
    const meta = S.get(id);
    if (!meta || meta.deleted) continue;
    await S.db.putBlob(id, new Blob([await e.bytes()], { type: meta.mime || '' }));
    report.media++;
  }
  await S.setSetting('fileSyncBase', newBase);
  await setFileSyncConfig({ lastImport: Date.now() });
  if (!S.currentSpace()) { const sp = S.spaces()[0]; if (sp) await S.setSetting('currentSpace', sp.id); }
  return report;
}

// ----- one-tap sync with a linked file (Chrome / Edge on a computer) -----

export const canLinkFile = () => typeof window !== 'undefined' && 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;

export async function linkedFile() { return S.db.getLocal('fileSyncHandle', null); }

export async function linkFile({ existing = false } = {}) {
  const types = [{ description: 'Mindloft sync file', accept: { 'application/zip': ['.zip'] } }];
  const handle = existing ? (await window.showOpenFilePicker({ types, multiple: false }))[0] : await window.showSaveFilePicker({ suggestedName: FILE_NAME, types });
  await S.db.setLocal('fileSyncHandle', handle);
  await setFileSyncConfig({ linkedName: handle.name });
  return handle;
}

export async function unlinkFile() { await S.db.setLocal('fileSyncHandle', null); await setFileSyncConfig({ linkedName: null }); }

/** Read the linked file, merge it, write everything back. Must run from a tap (permission). */
export async function syncLinkedFile({ askPassphrase, onProgress } = {}) {
  const handle = await linkedFile();
  if (!handle) throw new Error('No sync file is linked yet.');
  let perm = await handle.queryPermission?.({ mode: 'readwrite' });
  if (perm !== 'granted') perm = await handle.requestPermission?.({ mode: 'readwrite' });
  if (perm !== 'granted') throw new Error('Permission to use the sync file was not given.');
  const file = await handle.getFile();
  let report = null;
  if (file.size > 0) report = await mergeSyncFile(await readSyncFile(new Uint8Array(await file.arrayBuffer()), { askPassphrase }));
  const { bytes, records } = await buildSyncFile({ askPassphrase, onProgress });
  const w = await handle.createWritable();
  await w.write(bytes);
  await w.close();
  await markExported(records);
  return report || { taken: 0, kept: 0, conflicts: 0, same: 0, media: 0 };
}
