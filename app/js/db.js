// Mindloft — IndexedDB wrapper. All data lives on this device.
// Stores:
//   records  : every syncable record (spaces, types, objects, tags, media info, synced prefs)
//   blobs    : media file bytes, keyed by media id
//   versions : recent snapshots of notes (version history)
//   local    : device-only settings (theme, API keys, sync config, recents, clipboard)

const DB_NAME = 'mindloft';
const DB_VERSION = 1;
let dbp = null;

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export function openDB(name = DB_NAME) {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(name, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('records')) {
        const s = db.createObjectStore('records', { keyPath: 'id' });
        s.createIndex('kind', 'kind');
      }
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('versions')) {
        const v = db.createObjectStore('versions', { keyPath: 'vid', autoIncrement: true });
        v.createIndex('objectId', 'objectId');
      }
      if (!db.objectStoreNames.contains('local')) db.createObjectStore('local', { keyPath: 'key' });
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('The database is open in another tab with an older version. Close other Mindloft tabs and reload.'));
  });
  return dbp;
}

async function tx(stores, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Database transaction aborted'));
    Promise.resolve(fn(t)).then(r => { result = r; }, e => { try { t.abort(); } catch {} reject(e); });
  });
}

export async function getAllRecords() {
  return tx(['records'], 'readonly', t => req(t.objectStore('records').getAll()));
}

export async function putRecords(list) {
  if (!list.length) return;
  return tx(['records'], 'readwrite', t => { const s = t.objectStore('records'); for (const r of list) s.put(r); });
}

export async function deleteRecords(ids) {
  return tx(['records'], 'readwrite', t => { const s = t.objectStore('records'); for (const id of ids) s.delete(id); });
}

export async function putBlob(id, blob) {
  return tx(['blobs'], 'readwrite', t => { t.objectStore('blobs').put({ id, blob }); });
}

export async function getBlob(id) {
  const r = await tx(['blobs'], 'readonly', t => req(t.objectStore('blobs').get(id)));
  return r ? r.blob : null;
}

export async function hasBlob(id) {
  const r = await tx(['blobs'], 'readonly', t => req(t.objectStore('blobs').getKey(id)));
  return r !== undefined;
}

export async function deleteBlobs(ids) {
  return tx(['blobs'], 'readwrite', t => { const s = t.objectStore('blobs'); for (const id of ids) s.delete(id); });
}

export async function allBlobIds() {
  return tx(['blobs'], 'readonly', t => req(t.objectStore('blobs').getAllKeys()));
}

export async function addVersion(v) {
  return tx(['versions'], 'readwrite', t => { t.objectStore('versions').add(v); });
}

export async function getVersions(objectId) {
  const list = await tx(['versions'], 'readonly', t => req(t.objectStore('versions').index('objectId').getAll(objectId)));
  return list.sort((a, b) => b.at - a.at);
}

export async function pruneVersions(objectId, keep) {
  const list = await getVersions(objectId);
  const drop = list.slice(keep).map(v => v.vid);
  if (!drop.length) return;
  return tx(['versions'], 'readwrite', t => { const s = t.objectStore('versions'); for (const k of drop) s.delete(k); });
}

export async function deleteVersionsFor(objectIds) {
  const set = new Set(objectIds);
  return tx(['versions'], 'readwrite', t => new Promise((resolve) => {
    const c = t.objectStore('versions').openCursor();
    c.onsuccess = () => {
      const cur = c.result;
      if (!cur) return resolve();
      if (set.has(cur.value.objectId)) cur.delete();
      cur.continue();
    };
  }));
}

export async function getLocal(key, fallback = undefined) {
  const r = await tx(['local'], 'readonly', t => req(t.objectStore('local').get(key)));
  return r === undefined ? fallback : r.value;
}

export async function setLocal(key, value) {
  return tx(['local'], 'readwrite', t => { t.objectStore('local').put({ key, value }); });
}

export async function getAllLocal() {
  const list = await tx(['local'], 'readonly', t => req(t.objectStore('local').getAll()));
  return Object.fromEntries(list.map(x => [x.key, x.value]));
}

export async function clearAll() {
  return tx(['records', 'blobs', 'versions', 'local'], 'readwrite', t => {
    for (const s of ['records', 'blobs', 'versions', 'local']) t.objectStore(s).clear();
  });
}

export async function clearContent() {
  return tx(['records', 'blobs', 'versions'], 'readwrite', t => {
    for (const s of ['records', 'blobs', 'versions']) t.objectStore(s).clear();
  });
}
