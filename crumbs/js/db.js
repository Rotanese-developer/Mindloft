// Storage: everything stays in IndexedDB on this device (database "crumbs").
//   entries  one row per thing you ate         { id, day, time, meal, foodId, name, emoji, qty, unit, note, photoId, done, createdAt, updatedAt }
//   foods    foods you saved yourself          { id, name, emoji, cat, units, custom: true, updatedAt }
//   photos   optional food photos              { id, data: 'data:image/jpeg;base64,…' }
//   kv       small values: settings, usage (your usual foods, portions and add-ons), days (memory check done), plan, meals (saved meals)

const DB_NAME = 'crumbs';
const DB_VERSION = 1;
let dbPromise = null;

function req(r) {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Saving was cancelled.'));
  });
}

export function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) { reject(new Error('This browser has no storage for apps (IndexedDB).')); return; }
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' }).createIndex('day', 'day');
      if (!db.objectStoreNames.contains('foods')) db.createObjectStore('foods', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('Crumbs is open in another tab with an older version. Close it and reload.'));
  });
  return dbPromise;
}

async function store(name, mode = 'readonly') {
  const db = await open();
  const tx = db.transaction(name, mode);
  return { tx, s: tx.objectStore(name) };
}

// ---------------------------------------------------------------- entries

export async function entriesForDay(day) {
  const { s } = await store('entries');
  return req(s.index('day').getAll(IDBKeyRange.only(day)));
}

/** Entries from day `from` to day `to`, inclusive (YYYY-MM-DD strings sort as dates). */
export async function entriesBetween(from, to) {
  const { s } = await store('entries');
  return req(s.index('day').getAll(IDBKeyRange.bound(from, to)));
}

export async function allEntries() {
  const { s } = await store('entries');
  return req(s.getAll());
}

export async function getEntry(id) {
  const { s } = await store('entries');
  return req(s.get(id));
}

export async function putEntry(entry) {
  const { tx, s } = await store('entries', 'readwrite');
  s.put(entry);
  await done(tx);
  return entry;
}

export async function putEntries(list) {
  const { tx, s } = await store('entries', 'readwrite');
  for (const e of list) s.put(e);
  await done(tx);
}

/** Deletes an entry and its photo. Returns what was deleted, so it can be undone. */
export async function deleteEntry(id) {
  const entry = await getEntry(id);
  if (!entry) return { entry: null, photo: null };
  const photo = entry.photoId ? await getPhoto(entry.photoId) : null;
  const db = await open();
  const tx = db.transaction(['entries', 'photos'], 'readwrite');
  tx.objectStore('entries').delete(id);
  if (entry.photoId) tx.objectStore('photos').delete(entry.photoId);
  await done(tx);
  return { entry, photo: photo || null };
}

/** Puts back an entry (and its photo) removed by deleteEntry. */
export async function restoreEntry({ entry, photo }) {
  if (!entry) return;
  const db = await open();
  const tx = db.transaction(['entries', 'photos'], 'readwrite');
  tx.objectStore('entries').put(entry);
  if (photo) tx.objectStore('photos').put(photo);
  await done(tx);
}

// ---------------------------------------------------------------- custom foods

export async function customFoods() {
  const { s } = await store('foods');
  return req(s.getAll());
}

export async function putFood(food) {
  const { tx, s } = await store('foods', 'readwrite');
  s.put(food);
  await done(tx);
  return food;
}

export async function deleteFood(id) {
  const { tx, s } = await store('foods', 'readwrite');
  s.delete(id);
  await done(tx);
}

// ---------------------------------------------------------------- photos

export async function getPhoto(id) {
  const { s } = await store('photos');
  return req(s.get(id));
}

export async function putPhoto(photo) {
  const { tx, s } = await store('photos', 'readwrite');
  s.put(photo);
  await done(tx);
}

export async function deletePhoto(id) {
  const { tx, s } = await store('photos', 'readwrite');
  s.delete(id);
  await done(tx);
}

// ---------------------------------------------------------------- small values

export async function getKV(key, fallback = null) {
  const { s } = await store('kv');
  const row = await req(s.get(key));
  return row ? row.value : fallback;
}

export async function setKV(key, value) {
  const { tx, s } = await store('kv', 'readwrite');
  s.put({ key, value });
  await done(tx);
  return value;
}

// ---------------------------------------------------------------- backup and reset

export async function exportAll() {
  const db = await open();
  const tx = db.transaction(['entries', 'foods', 'photos', 'kv'], 'readonly');
  const [entries, foods, photos, kv] = await Promise.all(['entries', 'foods', 'photos', 'kv'].map(n => req(tx.objectStore(n).getAll())));
  const kvMap = Object.fromEntries(kv.map(r => [r.key, r.value]));
  return { entries, foods, photos, meals: kvMap.meals || [], usage: kvMap.usage || {}, days: kvMap.days || {}, settings: kvMap.settings || null, plan: kvMap.plan || null };
}

/** Replaces entries, foods, photos, saved meals, usage and days with `data` in one transaction. */
export async function replaceAll(data) {
  const db = await open();
  const tx = db.transaction(['entries', 'foods', 'photos', 'kv'], 'readwrite');
  const st = n => tx.objectStore(n);
  st('entries').clear(); st('foods').clear(); st('photos').clear();
  for (const e of data.entries || []) st('entries').put(e);
  for (const f of data.foods || []) st('foods').put(f);
  for (const p of data.photos || []) st('photos').put(p);
  st('kv').put({ key: 'usage', value: data.usage || {} });
  st('kv').put({ key: 'days', value: data.days || {} });
  st('kv').put({ key: 'meals', value: data.meals || [] });
  await done(tx);
}

export async function wipe() {
  const db = await open();
  const tx = db.transaction(['entries', 'foods', 'photos', 'kv'], 'readwrite');
  for (const n of ['entries', 'foods', 'photos', 'kv']) tx.objectStore(n).clear();
  await done(tx);
}
