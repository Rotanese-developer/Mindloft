// Mindloft — lists: all objects of a type, a tag page, the trash, and saved queries.

import * as S from '../store.js';
import { h, ic, iconBtn, btn, menu, toast, sheet, confirmDialog, promptDialog, objRow, objIcon, tagPill, displayTitle, relTime, segmented, emptyState, formatDate } from '../ui.js';
import { searchObjects } from '../core/search.js';
import { titleKey, plainText } from '../core/text.js';
import { go } from '../router.js';
import { newObject } from './common.js';

function topbar(title, sub, ...right) {
  return h('header', { class: 'topbar' },
    iconBtn('back', 'Back', () => (history.length > 1 ? history.back() : go('#/'))),
    h('div', { class: 'topbar-title' }, h('span', {}, title), sub ? h('small', {}, sub) : null),
    h('span', { class: 'topbar-spacer' }), ...right);
}

const SORTS = [
  { value: 'updated', label: 'Recently edited' },
  { value: 'created', label: 'Recently created' },
  { value: 'title', label: 'Title A–Z' },
];

export function sortObjects(list, sort) {
  const l = list.slice();
  if (sort === 'created') l.sort((a, b) => b.createdAt - a.createdAt);
  else if (sort === 'title') l.sort((a, b) => displayTitle(a).localeCompare(displayTitle(b), undefined, { sensitivity: 'base', numeric: true }));
  else if (sort === 'date') l.sort((a, b) => String(b.data?.daily || b.props?.date || '').localeCompare(String(a.data?.daily || a.props?.date || '')));
  else l.sort((a, b) => b.updatedAt - a.updatedAt);
  return l;
}

// ---------- type list ----------
export function typeView(ctx) {
  const typeId = ctx.params.id;
  const isAll = typeId === 'all';
  const t = isAll ? { id: 'all', name: 'All notes', plural: 'All notes', icon: 'grid' } : S.typeOf(typeId);
  if (!isAll && (!t || t.id !== typeId)) { go('#/', { replace: true }); return {}; }
  const host = ctx.host;
  let sort = S.getLocalRaw('sort:' + typeId, typeId === 'daily' ? 'date' : 'updated');
  let mode = S.getLocalRaw('mode:' + typeId, t.media === 'image' ? 'grid' : 'list');
  let filter = '';
  const list = h('div', { class: 'list' });
  const count = h('small', {});
  const head = topbar(t.plural || t.name, null,
    iconBtn(mode === 'grid' ? 'list' : 'grid', 'Change view', e => { mode = mode === 'grid' ? 'list' : 'grid'; S.setSetting('mode:' + typeId, mode); e.currentTarget.innerHTML = ''; render(); }),
    iconBtn('sort', 'Sort', () => menu(SORTS.concat(typeId === 'daily' ? [{ value: 'date', label: 'By date' }] : []).map(s => ({ label: s.label, checked: s.value === sort, onClick: () => { sort = s.value; S.setSetting('sort:' + typeId, sort); render(); } })), { title: 'Sort by' })),
    !isAll && typeId !== 'daily' ? btn('New', { icon: 'plus', cls: 'primary small', onClick: () => newObject(typeId) }) : null);
  head.querySelector('.topbar-title').appendChild(count);
  const filterInput = h('input', { class: 'input', type: 'search', placeholder: `Filter ${(t.plural || t.name).toLowerCase()}…`, 'aria-label': 'Filter by title' });
  filterInput.addEventListener('input', () => { filter = filterInput.value.trim().toLowerCase(); render(); });
  const page = h('div', { class: 'page' }, h('div', { class: 'list-tools' }, filterInput), list);
  host.append(head, page);
  function render() {
    let objs = S.objects(isAll ? {} : { typeId });
    if (filter) objs = objs.filter(o => displayTitle(o).toLowerCase().includes(filter));
    objs = sortObjects(objs, sort);
    count.textContent = `${objs.length} item${objs.length === 1 ? '' : 's'}`;
    list.className = mode === 'grid' ? 'grid-list' : 'list';
    list.replaceChildren();
    if (!objs.length) { list.appendChild(emptyState(t.icon || 'page', filter ? 'No matches' : `No ${(t.plural || t.name).toLowerCase()} yet`, filter ? 'Try another word.' : 'Create one with the + button.')); return; }
    const shown = objs.slice(0, 500);
    for (const o of shown) list.appendChild(mode === 'grid' ? card(o) : objRow(o, { sub: rowSub(o) }));
    if (objs.length > shown.length) list.appendChild(h('p', { class: 'hint' }, `Showing 500 of ${objs.length}. Use the filter or Search to find the rest.`));
  }
  render();
  const off = S.on('change', () => render());
  return { destroy: off };
}

function rowSub(o) {
  const first = (o.blocks || []).find(b => b.text && b.type !== 'code');
  const txt = first ? plainText(first.text).slice(0, 90) : '';
  return [txt, relTime(o.updatedAt)].filter(Boolean).join(' · ');
}

export function card(o) {
  const c = h('button', { type: 'button', class: 'obj-card' });
  const thumb = h('div', { class: 'obj-card-thumb' }, objIcon(o, 26));
  const mediaId = o.data?.mediaId || (o.blocks || []).find(b => b.type === 'media' && /^image\//.test(b.mime || ''))?.mediaId;
  if (mediaId && (/^image\//.test(o.data?.mime || '') || !o.data?.mediaId)) {
    S.mediaURL(mediaId).then(url => { if (url) thumb.replaceChildren(h('img', { src: url, alt: '', loading: 'lazy' })); });
  }
  c.append(thumb, h('div', { class: 'obj-card-title' }, displayTitle(o)), h('div', { class: 'obj-card-sub' }, relTime(o.updatedAt)));
  c.addEventListener('click', () => go(`#/o/${encodeURIComponent(o.id)}`));
  return c;
}

// ---------- tag page ----------
export function tagView(ctx) {
  const name = ctx.params.name;
  const host = ctx.host;
  const meta = () => S.tagRecord(name);
  const head = topbar('#' + name, null, iconBtn('more', 'Tag options', () => tagMenu()));
  const desc = h('p', { class: 'tag-desc' });
  const list = h('div', { class: 'list' });
  const page = h('div', { class: 'page' }, h('div', { class: 'tag-hero' }, tagPill(name), desc), list);
  host.append(head, page);
  function render() {
    desc.textContent = meta()?.description || '';
    const objs = sortObjects(S.objectsWithTag(name), 'updated');
    head.querySelector('.topbar-title small')?.remove();
    head.querySelector('.topbar-title').appendChild(h('small', {}, `${objs.length} note${objs.length === 1 ? '' : 's'}`));
    list.replaceChildren();
    if (!objs.length) { list.appendChild(emptyState('tag', 'Nothing tagged yet', `Type #${name} in any note or add it under Properties.`)); return; }
    for (const o of objs) list.appendChild(objRow(o, { sub: `${S.typeOf(o)?.name} · ${relTime(o.updatedAt)}` }));
  }
  function tagMenu() {
    menu([
      { label: 'Edit description', icon: 'edit', onClick: async () => { const d = await promptDialog('Description', { value: meta()?.description || '', multiline: true }); if (d != null) { await S.setTagMeta(name, { description: d }); render(); } } },
      { label: 'Change colour', icon: 'palette', onClick: () => menu(S.COLORS.map(c => ({ label: c[0].toUpperCase() + c.slice(1), icon: 'dot', onClick: async () => { await S.setTagMeta(name, { color: c }); go(`#/tag/${encodeURIComponent(name)}`, { replace: true }); } })), { title: 'Colour' }) },
      { label: 'Rename tag everywhere', icon: 'text', onClick: async () => { const n = await promptDialog('Rename tag', { value: name }); if (n && n.trim() && n.trim() !== name) { await S.renameTag(name, n); toast('Tag renamed'); go(`#/tag/${encodeURIComponent(n.trim().replace(/^#/, '').replace(/\s+/g, '_'))}`, { replace: true }); } } },
      { label: 'Remove from all notes', icon: 'trash', danger: true, hint: 'Text #tags inside notes stay', onClick: async () => { if (await confirmDialog(`Remove #${name} from every note's tag list?`, { ok: 'Remove', danger: true })) { await S.removeTagEverywhere(name); toast('Tag removed'); render(); } } },
    ]);
  }
  render();
  const off = S.on('change', render);
  return { destroy: off };
}

// ---------- all tags ----------
export function tagsView(ctx) {
  const host = ctx.host;
  const tags = S.allTags();
  host.append(topbar('Tags', `${tags.length}`), h('div', { class: 'page' },
    tags.length ? h('div', { class: 'chips big' }, tags.map(t => h('span', { class: 'tag-count' }, tagPill(t.name), h('small', {}, String(t.count))))) : emptyState('tag', 'No tags yet', 'Type #something in a note to create a tag.')));
  return {};
}

// ---------- trash ----------
export function trashView(ctx) {
  const host = ctx.host;
  const list = h('div', { class: 'list' });
  const empty = btn('Empty trash', { cls: 'ghost danger small', onClick: async () => {
    const items = S.trash();
    if (!items.length) return;
    if (await confirmDialog(`Permanently delete ${items.length} item${items.length > 1 ? 's' : ''}? This cannot be undone.`, { ok: 'Delete forever', danger: true })) { await S.purge(items.map(o => o.id)); render(); toast('Trash emptied'); }
  } });
  host.append(topbar('Trash', null, empty), h('div', { class: 'page' }, h('p', { class: 'hint' }, 'Deleted notes stay here until you delete them forever.'), list));
  function render() {
    const items = S.trash();
    list.replaceChildren();
    if (!items.length) { list.appendChild(emptyState('trash', 'Trash is empty', '')); return; }
    for (const o of items) {
      list.appendChild(h('div', { class: 'trash-row' },
        objRow(o, { sub: `Deleted ${relTime(o.deletedAt)}`, onClick: () => {} }),
        btn('Restore', { cls: 'small ghost', onClick: async () => { await S.restoreFromTrash(o.id); toast('Restored'); render(); } }),
        iconBtn('trash', 'Delete forever', async () => { if (await confirmDialog(`Delete “${displayTitle(o)}” forever?`, { ok: 'Delete', danger: true })) { await S.purge([o.id]); render(); } }, 'danger')));
    }
  }
  render();
  return {};
}

// ---------- saved queries (filter by each object's own fields) ----------
export function runQuery(q = {}, selfId) {
  const spaceIds = q.allSpaces ? new Set(S.spaces().map(s => s.id)) : S.visibleSpaceIds();
  let objs = S.objects({ spaceIds }).filter(o => o.id !== selfId && o.typeId !== 'query');
  if (q.types?.length) objs = objs.filter(o => q.types.includes(o.typeId));
  if (q.tags?.length) {
    const keys = q.tags.map(titleKey);
    objs = objs.filter(o => { const ot = S.objectTags(o).map(titleKey); return q.tagMode === 'any' ? keys.some(k => ot.includes(k)) : keys.every(k => ot.includes(k)); });
  }
  if (q.within) { const since = Date.now() - q.within * 86400000; objs = objs.filter(o => (q.dateField === 'created' ? o.createdAt : o.updatedAt) >= since); }
  if (q.hasOpenTasks) objs = objs.filter(o => (o.blocks || []).some(b => b.type === 'todo' && !b.checked));
  if (q.text && q.text.trim()) {
    const hits = searchObjects(objs, q.text, { limit: 1000 });
    objs = hits.map(r => r.obj);
    if (q.sort && q.sort !== 'relevance') objs = sortObjects(objs, q.sort);
    return objs;
  }
  return sortObjects(objs, q.sort || 'updated');
}

export function queryResults(o) {
  const q = o.data?.query || {};
  const box = h('section', { class: 'query-box' });
  const res = runQuery(q, o.id);
  const summary = describeQuery(q);
  box.append(h('div', { class: 'query-head' }, h('div', {}, h('strong', {}, `${res.length} result${res.length === 1 ? '' : 's'}`), h('div', { class: 'hint' }, summary)),
    btn('Filters', { icon: 'filter', cls: 'small ghost', onClick: async () => { const nq = await queryEditor(q); if (nq) { await S.updateObject(o.id, { data: { ...(S.get(o.id).data || {}), query: nq } }); go(`#/o/${encodeURIComponent(o.id)}`, { replace: true }); } } })));
  const list = h('div', { class: 'list' });
  for (const r of res.slice(0, 100)) list.appendChild(objRow(r));
  if (res.length > 100) list.appendChild(h('p', { class: 'hint' }, `First 100 of ${res.length} shown.`));
  box.appendChild(list);
  return box;
}

function describeQuery(q) {
  const parts = [];
  if (q.types?.length) parts.push(q.types.map(t => S.typeOf(t)?.plural || t).join(' or '));
  else parts.push('Everything');
  if (q.tags?.length) parts.push(`tagged ${q.tags.map(t => '#' + t).join(q.tagMode === 'any' ? ' or ' : ' and ')}`);
  if (q.text) parts.push(`containing “${q.text}”`);
  if (q.within) parts.push(`${q.dateField === 'created' ? 'created' : 'edited'} in the last ${q.within} days`);
  if (q.hasOpenTasks) parts.push('with open tasks');
  if (q.allSpaces) parts.push('in all spaces');
  return parts.join(', ');
}

export function queryEditor(initial = {}) {
  return new Promise(resolve => {
    const q = { types: [], tags: [], tagMode: 'all', text: '', within: 0, dateField: 'updated', sort: 'updated', hasOpenTasks: false, allSpaces: false, ...initial };
    let result = null;
    const typeChips = h('div', { class: 'chips' }, S.types().filter(t => t.id !== 'query').map(t => {
      const c = h('button', { type: 'button', class: `chip${q.types.includes(t.id) ? ' on' : ''}` }, t.plural || t.name);
      c.addEventListener('click', () => { q.types = q.types.includes(t.id) ? q.types.filter(x => x !== t.id) : [...q.types, t.id]; c.classList.toggle('on'); });
      return c;
    }));
    const tagChips = h('div', { class: 'chips' }, S.allTags().slice(0, 60).map(t => {
      const c = h('button', { type: 'button', class: `chip${q.tags.some(x => titleKey(x) === titleKey(t.name)) ? ' on' : ''}` }, '#' + t.name);
      c.addEventListener('click', () => { const has = q.tags.some(x => titleKey(x) === titleKey(t.name)); q.tags = has ? q.tags.filter(x => titleKey(x) !== titleKey(t.name)) : [...q.tags, t.name]; c.classList.toggle('on'); });
      return c;
    }));
    const text = h('input', { class: 'input', type: 'search', placeholder: 'Contains text (optional)', value: q.text });
    text.addEventListener('input', () => { q.text = text.value; });
    const within = h('select', { class: 'input select' }, [0, 1, 7, 30, 90, 365].map(d => h('option', { value: d, selected: q.within === d || null }, d ? `Last ${d} day${d > 1 ? 's' : ''}` : 'Any time')));
    within.addEventListener('change', () => { q.within = Number(within.value); });
    const s = sheet({
      title: 'Query filters', full: true,
      content: h('div', { class: 'stack' },
        h('div', { class: 'field-label' }, 'Types (none = all)'), typeChips,
        h('div', { class: 'field-label' }, 'Tags'), segmented([{ value: 'all', label: 'Has all' }, { value: 'any', label: 'Has any' }], q.tagMode, v => { q.tagMode = v; }), tagChips,
        h('div', { class: 'field-label' }, 'Text'), text,
        h('div', { class: 'field-label' }, 'Time'), segmented([{ value: 'updated', label: 'Edited' }, { value: 'created', label: 'Created' }], q.dateField, v => { q.dateField = v; }), within,
        h('label', { class: 'check-row' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = q.hasOpenTasks; c.addEventListener('change', () => { q.hasOpenTasks = c.checked; }); return c; })(), 'Only notes with open tasks'),
        h('label', { class: 'check-row' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = q.allSpaces; c.addEventListener('change', () => { q.allSpaces = c.checked; }); return c; })(), 'Search all spaces'),
        h('div', { class: 'field-label' }, 'Sort'), segmented(SORTS.concat([{ value: 'relevance', label: 'Relevance' }]).map(x => ({ value: x.value, label: x.label.replace('Recently ', '') })), q.sort, v => { q.sort = v; })),
      actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn('Apply', { cls: 'primary', onClick: () => { result = q; s.close(); } })],
      onClose: () => resolve(result),
    });
  });
}

export { topbar, formatDate };
