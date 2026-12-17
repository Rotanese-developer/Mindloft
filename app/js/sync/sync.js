// Mindloft — when to sync, sync status, and wiring GitHub sync to the store.
// Sync is off until you set it up in Settings → Sync.

import * as S from '../store.js';
import * as GH from './github.js';
import { unlockKeyInfo, createKeyInfo } from '../core/crypto.js';

let running = null;
let again = false;
let timer = null;
let status = { state: 'off', at: 0, message: '' };
let ui = null; // { askPassphrase({mode}), wrongPassphrase() } set by the app
let keyCache = null; // { salt, key }

export function setSyncUI(handlers) { ui = handlers; }
export function syncStatus() { return status; }
function setStatus(patch) { status = { ...status, ...patch }; S.emit('sync', status); }

export function githubConfig() { return S.getLocalRaw('github', null); }
export function isConfigured() { const c = githubConfig(); return !!(c && c.enabled && c.token && c.owner && c.repo); }

export async function saveGithubConfig(c) {
  await S.setSetting('github', c);
  setStatus({ state: isConfigured() ? (status.state === 'off' ? 'idle' : status.state) : 'off' });
}

/** Forget sync on this device (keeps all notes; the repository is untouched). */
export async function disconnectGithub() {
  await S.setSetting('github', null);
  await S.setSetting('ghState', null);
  await S.db.setLocal('ghKey', null);
  keyCache = null;
  setStatus({ state: 'off', message: '' });
}

export function client(c = githubConfig()) { return new GH.GitHubClient(c || {}); }

async function keyFor(manifest, interactive) {
  const salt = manifest.keyInfo?.salt;
  if (keyCache?.salt === salt) return keyCache.key;
  const stored = await S.db.getLocal('ghKey', null);
  if (stored && stored.salt === salt && stored.key) { keyCache = stored; return stored.key; }
  if (!interactive || !ui?.askPassphrase) throw new GH.SyncError('Sync is locked on this device. Open Settings → Sync and enter your passphrase.', { kind: 'locked' });
  for (let tries = 0; tries < 5; tries++) {
    const pass = await ui.askPassphrase({ mode: 'unlock', what: 'github' });
    if (pass == null) throw new GH.SyncError('Sync stays locked until you enter your passphrase.', { kind: 'locked' });
    try {
      const key = await unlockKeyInfo(pass, manifest.keyInfo);
      keyCache = { salt, key };
      await S.db.setLocal('ghKey', keyCache);
      return key;
    } catch { ui.wrongPassphrase?.(); }
  }
  throw new GH.SyncError('Wrong passphrase.', { kind: 'locked' });
}

function summary(r) {
  const parts = [];
  if (r.created) parts.push('Encrypted sync set up');
  if (r.downloaded) parts.push(`${r.downloaded} received`);
  if (r.uploaded) parts.push(`${r.uploaded} sent`);
  if (r.mediaUp) parts.push(`${r.mediaUp} file${r.mediaUp === 1 ? '' : 's'} uploaded`);
  if (r.conflicts) parts.push(`${r.conflicts} conflict cop${r.conflicts === 1 ? 'y' : 'ies'} made`);
  if (r.mediaSkipped) parts.push(`${r.mediaSkipped} large file${r.mediaSkipped === 1 ? '' : 's'} kept on this device only`);
  return parts.join(' · ') || 'Up to date';
}

/**
 * Sync now. interactive: may ask for the passphrase (only from a tap).
 * Resolves to the report, or null when skipped / failed (failures go to status).
 */
export function syncNow({ interactive = false, throwErrors = false } = {}) {
  if (!isConfigured()) return Promise.resolve(null);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { setStatus({ state: 'offline', message: 'Offline — will sync when back online' }); return Promise.resolve(null); }
  if (running) { again = true; return running; }
  running = (async () => {
    setStatus({ state: 'syncing', message: 'Syncing…' });
    S.emit('flush');
    await new Promise(r => setTimeout(r, 30));
    const c = githubConfig();
    let created = null;
    const env = {
      client: client(c),
      state: S.getLocalRaw('ghState', null) || {},
      getKey: m => keyFor(m, interactive),
      newKey: async () => {
        if (created) return created;
        if (!interactive || !ui?.askPassphrase) throw new GH.SyncError('Finish setting up sync in Settings → Sync.', { kind: 'locked' });
        const pass = await ui.askPassphrase({ mode: 'create', what: 'github' });
        if (!pass) throw new GH.SyncError('Sync was not set up (no passphrase).', { kind: 'locked' });
        created = await createKeyInfo(pass);
        keyCache = { salt: created.info.salt, key: created.key };
        await S.db.setLocal('ghKey', keyCache);
        return created;
      },
      onJoin: async () => {
        if (S.isStarterOnly()) { const st = S.getLocalRaw('starter', null); await S.forgetRecords([st.spaceId, st.welcomeId]); }
      },
      records: () => S.allRecords(),
      apply: list => S.writeExternal(list),
      getBlob: id => S.db.getBlob(id),
      deviceLabel: c.deviceName || '',
      onProgress: t => setStatus({ state: 'syncing', message: t }),
    };
    const out = await GH.sync(env);
    await S.setSetting('ghState', out.state);
    if (!S.currentSpace()) { const sp = S.spaces()[0]; if (sp) await S.setSetting('currentSpace', sp.id); }
    setStatus({ state: 'ok', at: Date.now(), message: summary(out.report) });
    return out.report;
  })().catch(e => {
    console.warn('sync failed', e);
    setStatus({ state: e.kind === 'network' ? 'offline' : e.kind === 'locked' ? 'locked' : 'error', message: e.message || String(e) });
    if (throwErrors) throw e;
    return null;
  }).finally(() => {
    running = null;
    if (again) { again = false; schedule(1500); }
  });
  return running;
}

export function schedule(ms = 30000) {
  if (!isConfigured()) return;
  clearTimeout(timer);
  timer = setTimeout(() => syncNow(), ms);
}

/** Media another device uploaded: fetched on demand, then kept on this device. */
async function fetchMediaFromGithub(id) {
  if (!isConfigured()) return null;
  const st = S.getLocalRaw('ghState', null);
  const sha = st?.media?.[id];
  if (!sha) return null;
  let key = keyCache?.salt === st.keySalt ? keyCache.key : null;
  if (!key) { const stored = await S.db.getLocal('ghKey', null); if (stored?.salt === st.keySalt) { keyCache = stored; key = stored.key; } }
  if (!key) return null;
  return GH.fetchMedia(client(), key, sha, S.get(id)?.mime);
}

/** Start automatic syncing: on launch, after edits, when coming back, when online. */
export function initSync() {
  S.setMediaFetcher(fetchMediaFromGithub);
  setStatus({ state: isConfigured() ? 'idle' : 'off' });
  if (!isConfigured()) { /* still listen, in case it gets configured */ }
  S.on('change', e => { if (!e || e.external) return; schedule(45000); });
  document.addEventListener('visibilitychange', () => {
    if (!isConfigured()) return;
    if (document.visibilityState === 'hidden') { clearTimeout(timer); syncNow(); }
    else if (Date.now() - (status.at || 0) > 60000) schedule(800);
  });
  window.addEventListener('online', () => schedule(1000));
  window.addEventListener('offline', () => { if (isConfigured()) setStatus({ state: 'offline', message: 'Offline — changes are saved on this device' }); });
  setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - (status.at || 0) > 5 * 60000) syncNow(); }, 60000);
  if (isConfigured()) schedule(1500);
}
