// Mindloft — full-text search with exact match positions.
// Every match carries where it is (title, a block, a property, a tag, a chat
// message) and the exact raw offsets, so the app can open the note and
// highlight that precise text.

import { toPlain, normalizeWithMap, normalizeQuery, findInPlain, snippet, plainText } from './text.js';

const cache = new Map(); // object id -> { stamp, fields }

function propToText(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(propToText).filter(Boolean).join(', ');
  if (typeof v === 'object') return v.label || v.title || v.name || '';
  return String(v);
}

/** Build (and cache) the searchable fields of one object. */
export function fieldsOf(obj, { propNames = {} } = {}) {
  const stamp = obj.updatedAt + ':' + (obj.blocks ? obj.blocks.length : 0);
  const hit = cache.get(obj.id);
  if (hit && hit.stamp === stamp) return hit.fields;
  const fields = [];
  const title = obj.title || '';
  fields.push({ field: 'title', plain: title, norm: normalizeWithMap(title) });
  for (const t of obj.tags || []) fields.push({ field: 'tag', tag: t, plain: '#' + t, norm: normalizeWithMap('#' + t) });
  for (const [k, v] of Object.entries(obj.props || {})) {
    const text = propToText(v);
    if (text) fields.push({ field: 'prop', propKey: k, propName: propNames[k] || k, plain: text, norm: normalizeWithMap(text) });
  }
  for (const b of obj.blocks || []) {
    if (typeof b.text !== 'string' || !b.text) continue;
    const isCode = b.type === 'code';
    const pm = isCode ? { plain: b.text, map: [...Array(b.text.length + 1).keys()] } : toPlain(b.text);
    fields.push({ field: 'block', blockId: b.id, blockType: b.type, plain: pm.plain, map: pm.map, norm: normalizeWithMap(pm.plain) });
    if (b.type === 'media' && b.name) fields.push({ field: 'block', blockId: b.id, blockType: 'media', plain: b.name, map: null, norm: normalizeWithMap(b.name) });
  }
  const msgs = obj.data && Array.isArray(obj.data.messages) ? obj.data.messages : [];
  msgs.forEach((m, i) => {
    const t = String(m.content || '');
    if (t) fields.push({ field: 'chat', msgIndex: i, role: m.role, plain: t, norm: normalizeWithMap(t) });
  });
  cache.set(obj.id, { stamp, fields });
  return fields;
}

export function clearSearchCache(id) { if (id) cache.delete(id); else cache.clear(); }

function matchesInField(f, q, max) {
  const out = [];
  let from = 0;
  const { norm, start, end } = f.norm;
  while (out.length < max) {
    const k = norm.indexOf(q, from);
    if (k < 0) break;
    const ps = start[k];
    const pe = end[k + q.length - 1];
    const m = { field: f.field, plainStart: ps, plainEnd: pe, snippet: snippet(f.plain, ps, pe) };
    if (f.field === 'block') {
      m.blockId = f.blockId;
      m.blockType = f.blockType;
      if (f.map) { m.start = f.map[ps]; m.end = f.map[pe - 1] + 1; }
      else { m.start = 0; m.end = 0; }
    } else { m.start = ps; m.end = pe; }
    if (f.field === 'prop') { m.propKey = f.propKey; m.propName = f.propName; }
    if (f.field === 'tag') m.tag = f.tag;
    if (f.field === 'chat') { m.msgIndex = f.msgIndex; m.role = f.role; }
    out.push(m);
    from = k + q.length;
  }
  return out;
}

/**
 * Search objects.
 * @param {Array} objects - object records (already filtered to visible spaces)
 * @param {string} query
 * @param {object} opts - { limit, perObject, propNamesFor(obj), now }
 * @returns [{ obj, score, matches, total, mode: 'phrase'|'words' }]
 */
export function searchObjects(objects, query, opts = {}) {
  const q = normalizeQuery(query);
  if (!q) return [];
  const limit = opts.limit ?? 200;
  const perObject = opts.perObject ?? 40;
  const now = opts.now ?? Date.now();
  const words = q.split(' ').filter(w => w.length > 0);
  const results = [];

  for (const obj of objects) {
    if (!obj || obj.deleted) continue;
    const fields = fieldsOf(obj, { propNames: opts.propNamesFor ? opts.propNamesFor(obj) : {} });
    let matches = [];
    let total = 0;
    let score = 0;
    for (const f of fields) {
      const ms = matchesInField(f, q, perObject);
      if (!ms.length) continue;
      total += ms.length;
      if (f.field === 'title') {
        score += 60;
        const tn = f.norm.norm.trim();
        if (tn === q) score += 80; else if (tn.startsWith(q)) score += 30;
      } else if (f.field === 'tag') score += 20;
      else if (f.field === 'prop') score += 10;
      else score += Math.min(ms.length, 12) * 4;
      if (matches.length < perObject) matches.push(...ms.slice(0, perObject - matches.length));
    }
    let mode = 'phrase';
    if (!total && words.length > 1) {
      // Every word must appear somewhere in the object.
      const firsts = [];
      let ok = true;
      for (const w of words) {
        let found = null;
        for (const f of fields) {
          const ms = matchesInField(f, w, 1);
          if (ms.length) { found = ms[0]; break; }
        }
        if (!found) { ok = false; break; }
        firsts.push(found);
      }
      if (!ok) continue;
      mode = 'words';
      matches = firsts;
      total = firsts.length;
      score = 5 + firsts.filter(m => m.field === 'title').length * 15;
    }
    if (!total) continue;
    const ageDays = Math.max(0, (now - (obj.updatedAt || 0)) / 86400000);
    score += Math.max(0, 6 - Math.log2(1 + ageDays));
    results.push({ obj, score, matches, total, mode });
  }
  results.sort((a, b) => b.score - a.score || (b.obj.updatedAt || 0) - (a.obj.updatedAt || 0));
  return results.slice(0, limit);
}

/** Rank commands (actions) by a query: prefix and word-start matches first. */
export function rankCommands(commands, query) {
  const q = normalizeQuery(query);
  if (!q) return commands.slice();
  const out = [];
  for (const c of commands) {
    const hay = normalizeQuery(c.title + ' ' + (c.keywords || ''));
    const idx = hay.indexOf(q);
    if (idx < 0) continue;
    const s = (idx === 0 ? 30 : 0) + (hay[idx - 1] === ' ' ? 10 : 0) - idx * 0.1;
    out.push({ c, s });
  }
  out.sort((a, b) => b.s - a.s);
  return out.map(x => x.c);
}

export { findInPlain, plainText };
