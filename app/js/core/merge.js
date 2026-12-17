// Mindloft — merge rules shared by file sync, backup merge and GitHub sync.
// Records carry: id, kind, updatedAt (ms), deviceId, deleted.
// Rule summary:
//   * Same content -> nothing to do.
//   * Only one side changed since the last agreed version (the "base") -> take that side.
//   * Both changed -> newer edit wins; for notes the older edit is kept as a
//     "conflict copy" so nothing is silently lost. An edit beats a deletion.

import { recordHash, deepClone } from './util.js';

function newer(a, b) {
  if ((a.updatedAt || 0) !== (b.updatedAt || 0)) return (a.updatedAt || 0) > (b.updatedAt || 0) ? a : b;
  return String(a.deviceId || '') >= String(b.deviceId || '') ? a : b;
}

/**
 * @param {object|null} local
 * @param {object|null} remote
 * @param {string|null} baseHash - hash of the version both sides last agreed on (null if unknown)
 * @param {object} opts - { bothChangedFallback: (local, remote) => boolean } used when baseHash is unknown
 * @returns {{ action: 'keep'|'take'|'none', result: object|null, conflictCopy?: object, reason: string }}
 *   action 'take' = write remote (or merged) into local; 'keep' = local stays and remote must be updated.
 */
export function mergeRecord(local, remote, baseHash = null, opts = {}) {
  if (!local && !remote) return { action: 'none', result: null, reason: 'empty' };
  if (!local) return { action: 'take', result: remote, reason: 'new-remote' };
  if (!remote) return { action: 'keep', result: local, reason: 'new-local' };
  const lh = recordHash(local);
  const rh = recordHash(remote);
  if (lh === rh) return { action: 'none', result: local, reason: 'same' };

  let localChanged, remoteChanged;
  if (baseHash) {
    localChanged = lh !== baseHash;
    remoteChanged = rh !== baseHash;
  } else {
    const both = opts.bothChangedFallback ? opts.bothChangedFallback(local, remote) : true;
    if (both) { localChanged = true; remoteChanged = true; }
    else {
      const w = newer(local, remote);
      localChanged = w === local;
      remoteChanged = w === remote;
    }
  }
  if (remoteChanged && !localChanged) return { action: 'take', result: remote, reason: 'remote-changed' };
  if (localChanged && !remoteChanged) return { action: 'keep', result: local, reason: 'local-changed' };

  // Both changed.
  if (local.deleted && !remote.deleted) return { action: 'take', result: remote, reason: 'edit-beats-delete' };
  if (remote.deleted && !local.deleted) return { action: 'keep', result: local, reason: 'edit-beats-delete' };
  const winner = newer(local, remote);
  const loser = winner === local ? remote : local;
  const out = { action: winner === local ? 'keep' : 'take', result: winner, reason: 'both-changed' };
  if (local.kind === 'object' && !loser.deleted && !winner.deleted && contentDiffers(local, remote)) {
    out.conflictCopy = makeConflictCopy(loser);
  }
  return out;
}

function contentDiffers(a, b) {
  return JSON.stringify([a.title, a.blocks, a.props, a.tags]) !== JSON.stringify([b.title, b.blocks, b.props, b.tags]);
}

export function makeConflictCopy(rec, idFn = defaultId) {
  const c = deepClone(rec);
  c.id = idFn();
  const when = new Date(rec.updatedAt || Date.now());
  const stamp = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
  c.title = `${rec.title || 'Untitled'} (conflict copy ${stamp})`;
  c.conflictOf = rec.id;
  c.pinned = false;
  if (c.data && c.data.daily) delete c.data.daily; // a copy must not claim the day
  return c;
}

function defaultId() {
  const b = new Uint8Array(10);
  globalThis.crypto.getRandomValues(b);
  return 'c' + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Merge two whole record sets (used for file sync and backup merge).
 * @returns { toWrite: [], conflicts: [], stats }
 */
export function mergeSets(localMap, incomingList, { lastSyncAt = 0 } = {}) {
  const toWrite = [];
  const conflicts = [];
  const stats = { added: 0, updated: 0, unchanged: 0, keptLocal: 0, conflicts: 0 };
  for (const inc of incomingList) {
    if (!inc || !inc.id || !inc.kind) continue;
    const loc = localMap.get(inc.id) || null;
    const r = mergeRecord(loc, inc, null, {
      bothChangedFallback: (l, rm) => (l.updatedAt || 0) > lastSyncAt && (rm.updatedAt || 0) > lastSyncAt,
    });
    if (r.action === 'take') { toWrite.push(r.result); loc ? stats.updated++ : stats.added++; }
    else if (r.action === 'keep') stats.keptLocal++;
    else stats.unchanged++;
    if (r.conflictCopy) { conflicts.push(r.conflictCopy); toWrite.push(r.conflictCopy); stats.conflicts++; }
  }
  return { toWrite, conflicts, stats };
}

/**
 * Three-way merge of a note's blocks, used by the open editor when the same note is
 * saved from somewhere else (sync, the Tasks list, a title or property save) while
 * typing may not be saved yet.
 *   base:   the blocks as last saved / loaded by the editor
 *   local:  the editor's blocks now (may hold unsaved typing)
 *   remote: the blocks now in the store
 * Rules: a block changed here keeps this version; otherwise the other version is taken.
 * Blocks added on either side are kept; local additions stay after the block they
 * followed. A deleted block stays deleted unless the other side edited it (an edit
 * wins over a deletion). Order follows the remote list for blocks both sides have.
 */
export function mergeBlockLists(base, local, remote) {
  const key = b => JSON.stringify(b);
  const B = new Map((base || []).map(b => [b.id, key(b)]));
  const L = new Map((local || []).map(b => [b.id, b]));
  const R = new Map((remote || []).map(b => [b.id, b]));
  const changedHere = id => !B.has(id) || key(L.get(id)) !== B.get(id);
  const changedThere = id => !B.has(id) || key(R.get(id)) !== B.get(id);
  const out = [];
  for (const r of remote || []) {
    if (L.has(r.id)) out.push(changedHere(r.id) ? L.get(r.id) : r);
    else if (!B.has(r.id) || changedThere(r.id)) out.push(r); // added there, or edited there and deleted here
  }
  const list = local || [];
  for (let i = 0; i < list.length; i++) {
    const l = list[i];
    if (R.has(l.id)) continue;
    if (B.has(l.id) && !changedHere(l.id)) continue; // deleted there, untouched here
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findIndex(x => x.id === list[j].id);
      if (k >= 0) { at = k + 1; break; }
    }
    out.splice(at, 0, l);
  }
  return deepClone(out);
}
