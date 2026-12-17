// Mindloft — Search: every action, recently opened notes, and full-text results.
// Each result knows the exact block and character range of the match, so opening
// it scrolls to that spot and highlights exactly the matched text.

import * as S from '../store.js';
import { h, ic, iconBtn, objIcon, displayTitle, relTime, segmented, select } from '../ui.js';
import { searchObjects, rankCommands } from '../core/search.js';
import { findInPlain } from '../core/text.js';
import { debounce } from '../core/util.js';
import { go } from '../router.js';
import { commands } from './common.js';

export function jumpHash(obj, m, query) {
  const base = obj.typeId === 'aichat' ? `#/ai/${encodeURIComponent(obj.id)}` : `#/o/${encodeURIComponent(obj.id)}`;
  const p = new URLSearchParams();
  if (query) p.set('q', query);
  if (m) {
    p.set('f', m.field);
    if (m.field === 'block') { p.set('b', m.blockId); p.set('s', String(m.start)); p.set('e', String(m.end)); }
    else if (m.field === 'title') { p.set('s', String(m.start)); p.set('e', String(m.end)); }
    else if (m.field === 'prop') p.set('p', m.propKey);
    else if (m.field === 'chat') { p.set('m', String(m.msgIndex)); p.set('s', String(m.plainStart)); p.set('e', String(m.plainEnd)); }
  }
  return `${base}?${p.toString()}`;
}

function markText(text, ranges) {
  const out = [];
  let i = 0;
  for (const r of ranges) {
    if (r.start > i) out.push(text.slice(i, r.start));
    out.push(h('mark', { class: 'hit' }, text.slice(r.start, r.end)));
    i = r.end;
  }
  out.push(text.slice(i));
  return out;
}

export function searchView(ctx) {
  const host = ctx.host;
  host.classList.add('view-search');
  let q = ctx.query.get('q') || '';
  let scope = S.getLocalRaw('searchScope', 'space');
  let typeFilter = '';
  const input = h('input', { class: 'input search-input', type: 'search', placeholder: 'Search notes, tasks, tags, actions…', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', 'aria-label': 'Search' });
  input.value = q;
  const clearBtn = iconBtn('close', 'Clear', () => { input.value = ''; q = ''; input.focus(); run(); });
  host.appendChild(h('header', { class: 'topbar search-top' },
    h('div', { class: 'search-field' }, ic('search', { size: 18 }), input, clearBtn),
    h('button', { type: 'button', class: 'link-btn', onclick: () => (history.length > 1 ? history.back() : go('#/')) }, 'Cancel')));
  const filters = h('div', { class: 'search-filters' },
    segmented([{ value: 'space', label: 'This space' }, { value: 'all', label: 'All spaces' }], scope, v => { scope = v; S.setSetting('searchScope', v); run(); }),
    select([{ value: '', label: 'All types' }, ...S.types().map(t => ({ value: t.id, label: t.plural || t.name }))], '', v => { typeFilter = v; run(); }, { 'aria-label': 'Type filter' }));
  const results = h('div', { class: 'search-results', role: 'listbox', 'aria-label': 'Results' });
  const status = h('div', { class: 'search-status', 'aria-live': 'polite' });
  host.appendChild(h('div', { class: 'page search-page' }, filters, status, results));
  let rows = [];
  let sel = -1;

  function addRow(el, onOpen) {
    el.setAttribute('role', 'option');
    el.dataset.idx = rows.length;
    rows.push({ el, onOpen });
    el.addEventListener('click', onOpen);
    return el;
  }

  function run() {
    q = input.value;
    clearBtn.hidden = !q;
    rows = []; sel = -1;
    results.replaceChildren();
    const query = q.trim();
    history.replaceState(null, '', '#/search' + (query ? '?q=' + encodeURIComponent(query) : ''));
    if (!query) { renderIdle(); status.textContent = ''; return; }
    // Actions
    const cmds = rankCommands(commands(), query).slice(0, 5);
    if (cmds.length) {
      results.appendChild(h('h3', { class: 'section-title' }, ic('bolt', { size: 14 }), 'Actions'));
      for (const c of cmds) results.appendChild(addRow(h('button', { type: 'button', class: 'cmd-row' }, ic(c.icon, { size: 18 }), h('span', {}, c.title)), () => { remember(query); c.run(); }));
    }
    // Notes
    const spaceIds = scope === 'all' ? new Set(S.spaces().map(s => s.id)) : S.visibleSpaceIds();
    let objs = S.objects({ spaceIds });
    if (typeFilter) objs = objs.filter(o => o.typeId === typeFilter);
    const t0 = performance.now();
    const res = searchObjects(objs, query, { limit: 150, perObject: 30, propNamesFor: o => Object.fromEntries((S.typeOf(o).props || []).map(d => [d.key, d.name])) });
    const ms = Math.round(performance.now() - t0);
    const total = res.reduce((a, r) => a + r.total, 0);
    status.textContent = res.length ? `${res.length} note${res.length === 1 ? '' : 's'} · ${total} match${total === 1 ? '' : 'es'}${res.some(r => r.mode === 'words') ? ' (some match all words, not the exact phrase)' : ''} · ${ms} ms` : 'No matches.';
    if (res.length) results.appendChild(h('h3', { class: 'section-title' }, ic('page', { size: 14 }), 'Notes'));
    for (const r of res) results.appendChild(resultCard(r, query));
  }

  function resultCard(r, query) {
    const o = r.obj;
    const title = displayTitle(o);
    const tRanges = findInPlain(title, query);
    const sp = S.get(o.spaceId);
    const card = h('div', { class: 'result' });
    const first = r.matches.find(m => m.field === 'block') || r.matches[0];
    const head = addRow(h('button', { type: 'button', class: 'result-head' }, objIcon(o),
      h('span', { class: 'result-title' }, ...(tRanges.length ? markText(title, tRanges) : [title])),
      h('span', { class: 'result-meta' }, `${S.typeOf(o)?.name || ''}${scope === 'all' || S.visibleSpaceIds().size > 1 ? ' · ' + (sp?.name || '') : ''} · ${relTime(o.updatedAt)}`)), () => open(o, first, query));
    card.appendChild(head);
    const snippets = r.matches.filter(m => m.field !== 'title').slice(0, 4);
    for (const m of snippets) {
      const where = m.field === 'prop' ? `${m.propName}: ` : m.field === 'tag' ? 'Tag: ' : m.field === 'chat' ? (m.role === 'user' ? 'You: ' : 'AI: ') : '';
      const sn = m.snippet;
      const row = addRow(h('button', { type: 'button', class: 'snippet' },
        where ? h('span', { class: 'snip-where' }, where) : null,
        h('span', {}, sn.before, h('mark', { class: 'hit' }, sn.match), sn.after)), () => open(o, m, query));
      card.appendChild(row);
    }
    const more = r.total - snippets.length - (tRanges.length ? 1 : 0);
    if (more > 0) card.appendChild(h('button', { type: 'button', class: 'link-btn more-matches', onclick: () => { remember(query); go(`#/o/${encodeURIComponent(o.id)}?find=${encodeURIComponent(query)}`); } }, `+${more} more in this note — find all`));
    return card;
  }

  function open(o, m, query) {
    remember(query);
    go(jumpHash(o, m, query));
  }

  function remember(query) {
    if (!query) return;
    const list = (S.getLocalRaw('recentSearches', []) || []).filter(x => x !== query);
    list.unshift(query);
    S.setSetting('recentSearches', list.slice(0, 10));
  }

  function renderIdle() {
    const recSearches = S.getLocalRaw('recentSearches', []) || [];
    if (recSearches.length) {
      results.appendChild(h('h3', { class: 'section-title' }, ic('history', { size: 14 }), 'Recent searches'));
      results.appendChild(h('div', { class: 'chips' }, recSearches.map(s => h('button', { type: 'button', class: 'chip', onclick: () => { input.value = s; run(); } }, s))));
    }
    const rec = S.recents(8);
    results.appendChild(h('h3', { class: 'section-title' }, ic('clock', { size: 14 }), 'Recently opened'));
    if (!rec.length) results.appendChild(h('p', { class: 'hint' }, 'Nothing opened yet.'));
    for (const o of rec) results.appendChild(addRow(h('button', { type: 'button', class: 'result-head' }, objIcon(o), h('span', { class: 'result-title' }, displayTitle(o)), h('span', { class: 'result-meta' }, `${S.typeOf(o)?.name} · ${relTime(o.updatedAt)}`)), () => go(o.typeId === 'aichat' ? `#/ai/${encodeURIComponent(o.id)}` : `#/o/${encodeURIComponent(o.id)}`)));
    results.appendChild(h('h3', { class: 'section-title' }, ic('bolt', { size: 14 }), 'Everything you can do'));
    const grid = h('div', { class: 'cmd-grid' });
    for (const c of commands().filter(c => !c.id.startsWith('list:') && !c.id.startsWith('space:'))) grid.appendChild(addRow(h('button', { type: 'button', class: 'cmd-row' }, ic(c.icon, { size: 18 }), h('span', {}, c.title)), () => c.run()));
    results.appendChild(grid);
  }

  const debounced = debounce(run, 120);
  input.addEventListener('input', debounced);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      debounced.flush();
      if (!rows.length) return;
      sel = e.key === 'ArrowDown' ? Math.min(rows.length - 1, sel + 1) : Math.max(0, sel - 1);
      rows.forEach((r, i) => r.el.classList.toggle('kb-sel', i === sel));
      rows[sel].el.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      debounced.flush();
      const r = rows[sel >= 0 ? sel : (q.trim() ? rows.findIndex(x => x.el.classList.contains('result-head')) : 0)] || rows[0];
      r?.onOpen();
    } else if (e.key === 'Escape') { history.length > 1 ? history.back() : go('#/'); }
  });
  run();
  setTimeout(() => input.focus(), 50);
  return {};
}
