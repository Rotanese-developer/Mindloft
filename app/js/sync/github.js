// Mindloft — end-to-end encrypted sync through a private GitHub repository you own.
//
// Everything is encrypted on your device (AES-GCM; the key comes from your
// passphrase and never leaves the device) before upload. GitHub stores only
// ciphertext plus a small manifest (format version + key salt + a check value).
//
// Layout in the repository:
//   mindloft/v1/manifest.json        plain JSON: format, shard count, key info
//   mindloft/v1/sNNN.bin             encrypted JSON array of records (by id hash)
//   mindloft/v1/media/<mediaId>.bin  encrypted file bytes
//
// Each sync is ONE commit made with the Git Data API (blobs -> tree -> commit
// -> move the branch). Moving the branch is refused if another device pushed
// in between (not a fast-forward); then we fetch again, merge, and retry.
// This module has no UI and no store imports so it can be tested with a fake.

import { encryptJSON, decryptJSON, encryptBytes, decryptBytes, createKeyInfo } from '../core/crypto.js';
import { mergeRecord } from '../core/merge.js';
import { bytesToBase64, base64ToBytes, hashString, recordHash, enc, dec } from '../core/util.js';

export const API = 'https://api.github.com';
export const ROOT = 'mindloft/v1';
export const DEFAULT_SHARDS = 128;
export const MEDIA_LIMIT = 40 * 1024 * 1024;

export function shardIndex(id, shards) { return parseInt(hashString(String(id)), 36) % shards; }
export function shardPath(i) { return `${ROOT}/s${String(i).padStart(3, '0')}.bin`; }
export function mediaPath(id) { return `${ROOT}/media/${encodeURIComponent(id)}.bin`; }

export class SyncError extends Error {
  constructor(message, { kind = 'error', status = 0 } = {}) { super(message); this.name = 'SyncError'; this.kind = kind; this.status = status; }
}

// ---------------------------------------------------------------------------
// Minimal GitHub REST client

export class GitHubClient {
  constructor({ token, owner, repo, branch = 'main', fetchImpl } = {}) {
    this.token = String(token || '').trim();
    this.owner = String(owner || '').trim();
    this.repo = String(repo || '').trim();
    this.branch = String(branch || 'main').trim() || 'main';
    this.f = fetchImpl || globalThis.fetch.bind(globalThis);
  }

  get base() { return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`; }

  async req(method, path, body) {
    let res;
    try {
      res = await this.f(API + path, {
        method,
        headers: { authorization: `Bearer ${this.token}`, accept: 'application/vnd.github+json', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch (e) {
      throw new SyncError("Couldn't reach GitHub. Check your internet connection.", { kind: 'network' });
    }
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch { /* ignore */ }
      const s = res.status;
      if (s === 401) throw new SyncError('GitHub rejected the access token (it may have expired). Create a new one and paste it in Settings → Sync.', { kind: 'auth', status: s });
      if (s === 403 && /rate limit/i.test(msg)) throw new SyncError('GitHub rate limit reached. Sync will work again within an hour.', { kind: 'rate', status: s });
      if (s === 403) throw new SyncError('The token is not allowed to change this repository. Give it “Contents: Read and write” access to this repository.', { kind: 'auth', status: s });
      if (s === 404) throw new SyncError('Repository not found. Check the owner and name, and that the token has access to it.', { kind: 'notfound', status: s });
      if (s === 409 && /empty/i.test(msg)) throw new SyncError('Repository is empty.', { kind: 'empty', status: s });
      if (s === 422 && /fast forward/i.test(msg)) throw new SyncError('Another device synced at the same time.', { kind: 'race', status: s });
      throw new SyncError(`GitHub error ${s}${msg ? ': ' + msg : ''}`, { kind: 'http', status: s });
    }
    return res.status === 204 ? null : res.json();
  }

  repoInfo() { return this.req('GET', this.base); }

  /** Commit sha at the tip of the branch, or null for an empty repository / missing branch. */
  async head() {
    try { const r = await this.req('GET', `${this.base}/git/ref/heads/${encodeURIComponent(this.branch)}`); return r.object.sha; }
    catch (e) { if (e.kind === 'empty' || e.kind === 'notfound' || e.status === 409) return null; throw e; }
  }
  commit(sha) { return this.req('GET', `${this.base}/git/commits/${sha}`); }
  async tree(sha) {
    const t = await this.req('GET', `${this.base}/git/trees/${sha}?recursive=1`);
    if (t.truncated) throw new SyncError('The repository has too many files for sync. Use a separate repository just for Mindloft.', { kind: 'toolarge' });
    return t;
  }
  async blobBytes(sha) {
    const b = await this.req('GET', `${this.base}/git/blobs/${sha}`);
    return base64ToBytes(String(b.content || '').replace(/\s+/g, ''));
  }
  createBlob(bytes) { return this.req('POST', `${this.base}/git/blobs`, { content: bytesToBase64(bytes), encoding: 'base64' }); }
  createTree(baseTree, tree) { return this.req('POST', `${this.base}/git/trees`, baseTree ? { base_tree: baseTree, tree } : { tree }); }
  createCommit(message, tree, parents) { return this.req('POST', `${this.base}/git/commits`, { message, tree, parents }); }
  updateRef(sha) { return this.req('PATCH', `${this.base}/git/refs/heads/${encodeURIComponent(this.branch)}`, { sha, force: false }); }
  createRef(sha) { return this.req('POST', `${this.base}/git/refs`, { ref: `refs/heads/${this.branch}`, sha }); }
  /** Only used to put the first file into an empty repository (the Git Data API needs one commit). */
  putFile(path, bytes, message) {
    return this.req('PUT', `${this.base}/contents/${path.split('/').map(encodeURIComponent).join('/')}`, { message, content: bytesToBase64(bytes), branch: this.branch });
  }
}

/** Check a repository before connecting: exists, private, writable. */
export async function checkRepo(client) {
  const info = await client.repoInfo();
  const perms = info.permissions || {};
  return {
    fullName: info.full_name,
    private: !!info.private,
    canPush: perms.push !== false,
    defaultBranch: info.default_branch || 'main',
  };
}

// ---------------------------------------------------------------------------
// One sync pass

/**
 * env = {
 *   client: GitHubClient,
 *   state: { head, shards: {path: sha}, base: {id: hash}, media: {id: sha}, keySalt } (device-local, may be {}),
 *   getKey(manifest, { created }) -> CryptoKey   (asks for / unlocks the passphrase; may throw)
 *   newKey() -> { key, info }                     (first setup: asks for a new passphrase)
 *   records() -> Array                            (all local records, current)
 *   apply(list) -> Promise                        (write merged records locally, timestamps kept)
 *   getBlob(id) -> Promise<Blob|null>             (local media only)
 *   onJoin() -> Promise                           (optional: first sync of this device to existing data)
 *   deviceLabel, onProgress(text)
 * }
 * Returns { state, report }. Throws SyncError (kind 'race' means: run again).
 */
export async function syncPass(env) {
  const { client } = env;
  const say = t => env.onProgress?.(t);
  const report = { downloaded: 0, uploaded: 0, conflicts: 0, mediaUp: 0, mediaSkipped: 0, created: false };
  const state = { head: null, shards: {}, base: {}, media: {}, keySalt: null, ...structuredCloneSafe(env.state || {}) };

  say('Checking GitHub…');
  let head = await client.head();
  let manifest = null;
  let key = null;
  let files = new Map();
  let baseTree = null;

  if (head) {
    const commit = await client.commit(head);
    baseTree = commit.tree.sha;
    const tree = await client.tree(baseTree);
    for (const e of tree.tree || []) if (e.type === 'blob') files.set(e.path, e.sha);
    const mf = files.get(`${ROOT}/manifest.json`);
    if (mf) {
      try { manifest = JSON.parse(dec.decode(await client.blobBytes(mf))); } catch { throw new SyncError('The sync manifest in the repository is damaged.', { kind: 'manifest' }); }
      if (manifest.format !== 'mindloft-sync') throw new SyncError('This repository holds something other than Mindloft sync data.', { kind: 'manifest' });
      if ((manifest.version || 1) > 1) throw new SyncError('This sync data was written by a newer Mindloft. Update the app on this device.', { kind: 'manifest' });
    }
  }

  let newManifestBytes = null;
  if (!manifest) {
    // First device: create the key and the manifest.
    say('Setting up encrypted sync…');
    const { key: k, info } = await env.newKey();
    key = k;
    manifest = { format: 'mindloft-sync', version: 1, shards: DEFAULT_SHARDS, createdAt: new Date().toISOString(), keyInfo: info, note: 'Mindloft sync data. Everything except this file is encrypted on the device.' };
    newManifestBytes = enc.encode(JSON.stringify(manifest, null, 2));
    report.created = true;
    if (!head) {
      // Empty repository: the first commit must go through the Contents API.
      await client.putFile(`${ROOT}/manifest.json`, newManifestBytes, 'Mindloft: set up encrypted sync');
      newManifestBytes = null;
      head = await client.head();
      if (!head) throw new SyncError('GitHub did not create the first commit. Try again.', { kind: 'race' });
      const commit = await client.commit(head);
      baseTree = commit.tree.sha;
      files = new Map();
      for (const e of (await client.tree(baseTree)).tree || []) if (e.type === 'blob') files.set(e.path, e.sha);
    }
    state.shards = {}; state.base = {}; state.media = {};
  } else {
    key = await env.getKey(manifest);
    if (state.keySalt && state.keySalt !== manifest.keyInfo?.salt) { state.shards = {}; state.base = {}; state.media = {}; }
    // First sync of this device against existing data (e.g. drop untouched starter notes).
    if (!state.head && env.onJoin) await env.onJoin();
  }
  state.keySalt = manifest.keyInfo?.salt || null;
  const shards = manifest.shards || DEFAULT_SHARDS;

  // ---- download what changed remotely ----
  const local = new Map(env.records().map(r => [r.id, r]));
  const changedPaths = [];
  for (const [path, sha] of files) {
    if (!/\/s\d{3}\.bin$/.test(path)) continue;
    if (state.shards[path] !== sha) changedPaths.push([path, sha]);
  }
  const toApply = [];
  const newBase = { ...state.base };
  let n = 0;
  for (const [path, sha] of changedPaths) {
    say(`Downloading changes… ${++n}/${changedPaths.length}`);
    let list;
    try { list = await decryptJSON(key, await client.blobBytes(sha)); }
    catch (e) { throw new SyncError(e.message && /passphrase/i.test(e.message) ? e.message : 'Could not decrypt synced data (wrong passphrase or damaged file).', { kind: 'decrypt' }); }
    for (const remote of list) {
      if (!remote || !remote.id) continue;
      const loc = local.get(remote.id) || null;
      const r = mergeRecord(loc, remote, state.base[remote.id] || null);
      if (r.action === 'take') { toApply.push(r.result); local.set(r.result.id, r.result); report.downloaded++; }
      if (r.conflictCopy) { toApply.push(r.conflictCopy); local.set(r.conflictCopy.id, r.conflictCopy); report.conflicts++; }
      // The remote version is now known; it is the base for this record unless we keep ours.
      newBase[remote.id] = recordHash(remote);
    }
  }
  if (toApply.length) { say('Saving downloaded changes…'); await env.apply(toApply); }

  // ---- decide what to upload ----
  const byShard = new Map();
  for (const r of local.values()) {
    const i = shardIndex(r.id, shards);
    if (!byShard.has(i)) byShard.set(i, []);
    byShard.get(i).push(r);
  }
  const entries = [];
  const uploadedHash = {};
  const dirtyShards = [];
  for (const [i, list] of byShard) {
    const path = shardPath(i);
    const remoteKnown = files.has(path);
    const dirty = !remoteKnown || list.some(r => newBase[r.id] !== recordHash(r));
    if (!dirty) continue;
    dirtyShards.push([i, path, list]);
  }
  n = 0;
  const shaFor = {};
  for (const [, path, list] of dirtyShards) {
    say(`Uploading changes… ${++n}/${dirtyShards.length}`);
    list.sort((a, b) => (a.id < b.id ? -1 : 1));
    const bytes = await encryptJSON(key, list);
    const blob = await client.createBlob(bytes);
    entries.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
    shaFor[path] = blob.sha;
    for (const r of list) uploadedHash[r.id] = recordHash(r);
    report.uploaded += list.filter(r => newBase[r.id] !== recordHash(r)).length;
  }
  if (newManifestBytes) {
    const blob = await client.createBlob(newManifestBytes);
    entries.push({ path: `${ROOT}/manifest.json`, mode: '100644', type: 'blob', sha: blob.sha });
  }

  // ---- media ----
  const remoteMedia = new Map();
  for (const [path, sha] of files) {
    const m = /^mindloft\/v1\/media\/(.+)\.bin$/.exec(path);
    if (m) remoteMedia.set(decodeURIComponent(m[1]), sha);
  }
  const mediaRecs = [...local.values()].filter(r => r.kind === 'media');
  const upMedia = mediaRecs.filter(r => !r.deleted && !remoteMedia.has(r.id));
  n = 0;
  const newMedia = {};
  for (const m of upMedia) {
    if ((m.size || 0) > MEDIA_LIMIT) { report.mediaSkipped++; continue; }
    const blob = await env.getBlob(m.id);
    if (!blob) continue; // not on this device; another device will upload it
    if (blob.size > MEDIA_LIMIT) { report.mediaSkipped++; continue; }
    say(`Uploading files… ${++n}/${upMedia.length}`);
    const bytes = await encryptBytes(key, new Uint8Array(await blob.arrayBuffer()));
    const b = await client.createBlob(bytes);
    entries.push({ path: mediaPath(m.id), mode: '100644', type: 'blob', sha: b.sha });
    newMedia[m.id] = b.sha;
    report.mediaUp++;
  }
  for (const m of mediaRecs) {
    if (m.deleted && remoteMedia.has(m.id)) entries.push({ path: mediaPath(m.id), mode: '100644', type: 'blob', sha: null });
  }

  // ---- commit ----
  let newHead = head;
  if (entries.length) {
    say('Saving to GitHub…');
    const tree = await client.createTree(baseTree, entries);
    const commit = await client.createCommit(`Mindloft sync${env.deviceLabel ? ' from ' + env.deviceLabel : ''}`, tree.sha, head ? [head] : []);
    await client.updateRef(commit.sha); // throws kind 'race' if another device got there first
    newHead = commit.sha;
  }

  // ---- remember what is now in sync ----
  const shardsState = {};
  for (const [path, sha] of files) if (/\/s\d{3}\.bin$/.test(path)) shardsState[path] = sha;
  Object.assign(shardsState, shaFor);
  const mediaState = {};
  for (const [id, sha] of remoteMedia) mediaState[id] = sha;
  Object.assign(mediaState, newMedia);
  for (const e of entries) if (e.sha === null) { const m = /^mindloft\/v1\/media\/(.+)\.bin$/.exec(e.path); if (m) delete mediaState[decodeURIComponent(m[1])]; }
  Object.assign(newBase, uploadedHash);
  return { state: { head: newHead, shards: shardsState, base: newBase, media: mediaState, keySalt: state.keySalt, lastSyncAt: Date.now() }, report, key };
}

function structuredCloneSafe(v) { try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); } }

/** Run syncPass, retrying when another device synced at the same moment. */
export async function sync(env, { attempts = 4 } = {}) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      const out = await syncPass(env);
      return out;
    } catch (e) {
      last = e;
      if (e.kind !== 'race') throw e;
      await new Promise(r => setTimeout(r, 400 + Math.random() * 800 * (i + 1)));
    }
  }
  throw last;
}

/** Fetch one media file that another device uploaded. */
export async function fetchMedia(client, key, sha, mime) {
  const bytes = await decryptBytes(key, await client.blobBytes(sha));
  return new Blob([bytes], { type: mime || '' });
}

export { createKeyInfo };
