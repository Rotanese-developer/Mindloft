// Mindloft — the page of one object (note, book, person, image…):
// Content | Properties | Map tabs, find-in-note, search jumps, history, backlinks.

import * as S from '../store.js';
import { h, ic, iconBtn, btn, menu, toast, sheet, promptDialog, confirmDialog, segmented, objIcon, objRow, tagPill, displayTitle, formatDate, relTime, select, pickObject, shareOrDownload, field } from '../ui.js';
import { createEditor } from '../editor.js';
import { mountGraph } from './graph.js';
import { mediaView } from '../media.js';
import { textStats, titleKey, plainText, findInPlain } from '../core/text.js';
import { blocksToMarkdown, newBlock } from '../core/markdown.js';
import { debounce, safeFileName, localDateKey, addDays, deepClone, escapeHtml } from '../core/util.js';
import { go, scroller } from '../router.js';
import { queryResults, queryEditor } from './lists.js';

export async function objectView(ctx) {
  const id = ctx.params.id;
  let obj = S.get(id);
  if (!obj || obj.purged) {
    ctx.host.appendChild(h('div', { class: 'empty-state' }, ic('warning', { size: 36 }), h('h3', {}, 'Not found'), h('p', {}, 'This note does not exist on this device. It may have been deleted, or not synced yet.'), btn('Go home', { cls: 'primary', onClick: () => go('#/') })));
    return {};
  }
  if (obj.typeId === 'aichat') { go(`#/ai/${encodeURIComponent(id)}`, { replace: true }); return {}; }
  S.touchRecent(id);
  if (obj.spaceId !== S.currentSpaceId() && !S.visibleSpaceIds().has(obj.spaceId) && S.get(obj.spaceId)) await S.setSetting('currentSpace', obj.spaceId);

  const host = ctx.host;
  host.classList.add('view-object');
  const isNew = ctx.query.get('new') === '1';
  const type = () => S.typeOf(S.get(id));
  let tab = ctx.query.get('tab') || 'content';
  let editor = null, graph = null;
  const cleanups = [];

  // ---------- header ----------
  const pinBtn = iconBtn('pin', 'Pin', async () => { const o = S.get(id); await S.updateObject(id, { pinned: !o.pinned }, { snapshot: false }); paintPin(); toast(o.pinned ? 'Unpinned' : 'Pinned to Home'); });
  const paintPin = () => { const p = !!S.get(id)?.pinned; pinBtn.classList.toggle('on', p); pinBtn.setAttribute('aria-pressed', String(p)); };
  const header = h('header', { class: 'topbar' },
    iconBtn('back', 'Back', () => (history.length > 1 ? history.back() : go('#/'))),
    h('div', { class: 'topbar-title crumbs' }),
    h('span', { class: 'topbar-spacer' }),
    iconBtn('search', 'Find in note', () => openFind()),
    pinBtn,
    iconBtn('more', 'More', () => moreMenu()));
  paintPin();
  const crumbs = header.querySelector('.crumbs');
  const paintCrumbs = () => {
    const o = S.get(id);
    const sp = S.get(o.spaceId);
    const t = type();
    crumbs.replaceChildren(
      h('button', { type: 'button', class: 'crumb', onclick: () => go(`#/type/${encodeURIComponent(t.id)}`) }, objIcon(o, 15), h('span', {}, t.name)),
      h('span', { class: 'crumb-sep' }, '·'),
      h('span', { class: 'crumb dim' }, `${sp?.icon || ''} ${sp?.name || ''}`));
  };
  paintCrumbs();

  // ---------- find bar ----------
  const findInput = h('input', { class: 'input find-input', type: 'search', placeholder: 'Find in this note', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Find in this note' });
  const findCount = h('span', { class: 'find-count', 'aria-live': 'polite' });
  const findBar = h('div', { class: 'find-bar' }, ic('search', { size: 16 }), findInput, findCount,
    iconBtn('up', 'Previous match', () => editor?.findStep(-1) || paintFind()),
    iconBtn('down', 'Next match', () => editor?.findStep(1) || paintFind()),
    iconBtn('close', 'Close find', () => closeFind()));
  findBar.hidden = true;
  const paintFind = () => {
    const f = editor?.find;
    findCount.textContent = !f || !f.q ? '' : f.hits.length ? `${f.idx + 1} of ${f.hits.length}` : 'No matches';
  };
  const runFind = debounce(() => { if (tab !== 'content') switchTab('content'); editor?.setFind(findInput.value); paintFind(); }, 120);
  findInput.addEventListener('input', runFind);
  findInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); editor?.findStep(e.shiftKey ? -1 : 1); paintFind(); } if (e.key === 'Escape') closeFind(); });
  function openFind(q = '') { findBar.hidden = false; if (q) findInput.value = q; findInput.focus(); if (q) { runFind(); runFind.flush(); } }
  function closeFind() { findBar.hidden = true; findInput.value = ''; editor?.endFind(); paintFind(); }

  // ---------- title ----------
  const titleEl = h('textarea', { class: 'title-input', rows: 1, placeholder: 'Untitled', 'aria-label': 'Title', spellcheck: 'true', autocapitalize: 'sentences', enterkeyhint: 'next' });
  titleEl.value = obj.title || '';
  const autosizeTitle = () => { titleEl.style.height = 'auto'; titleEl.style.height = titleEl.scrollHeight + 'px'; };
  let titleAtFocus = obj.title || '';
  const saveTitle = debounce(async () => { const v = titleEl.value.replace(/\n/g, ' '); if (v !== S.get(id).title) { await S.updateObject(id, { title: v }, { source: 'title' }); } }, 400);
  titleEl.addEventListener('focus', () => { titleAtFocus = S.get(id).title || ''; });
  titleEl.addEventListener('input', () => { if (titleEl.value.includes('\n')) titleEl.value = titleEl.value.replace(/\n/g, ' '); autosizeTitle(); saveTitle(); });
  titleEl.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveTitle.flush(); editor?.focusStart(); } });
  titleEl.addEventListener('blur', async () => {
    saveTitle.flush();
    const now = titleEl.value.trim();
    if (titleKey(now) !== titleKey(titleAtFocus) && titleAtFocus.trim()) {
      const n = await S.rewriteLinksTo(titleAtFocus, now, id);
      if (n) toast(`Updated links in ${n} note${n > 1 ? 's' : ''}`);
    }
    const dups = S.duplicateTitles(now, id);
    if (now && dups.length) toast('Another note has the same title. [[Links]] will go to the most recently edited one.', { duration: 5000 });
  });
  const isDaily = obj.typeId === 'daily';
  if (isDaily) { titleEl.readOnly = true; titleEl.classList.add('readonly'); }

  // ---------- layout ----------
  const top = h('div', { class: 'obj-top' });
  const tabs = segmented([{ value: 'content', label: 'Content' }, { value: 'props', label: 'Properties' }, { value: 'graph', label: 'Map' }], tab, v => switchTab(v), { cls: 'obj-tabs' });
  const pane = h('div', { class: 'obj-pane' });
  const titleWrap = h('div', { class: 'title-wrap' }, titleEl);
  const page = h('div', { class: 'page obj-page' }, top, titleWrap, tabs, pane);
  host.append(header, findBar, page);
  requestAnimationFrame(autosizeTitle);

  function renderTop() {
    const o = S.get(id);
    top.replaceChildren();
    if (isDaily) {
      const key = o.data?.daily || o.props?.date;
      top.appendChild(h('div', { class: 'daily-nav' },
        iconBtn('back', 'Previous day', () => openDaily(addDays(key, -1))),
        h('button', { type: 'button', class: 'chip', onclick: () => openDaily(localDateKey()) }, 'Today'),
        iconBtn('forward', 'Next day', () => openDaily(addDays(key, 1))),
        h('button', { type: 'button', class: 'chip', onclick: () => go(`#/calendar/${key.slice(0, 7)}`) }, ic('calendar', { size: 14 }), 'Calendar')));
    }
    if (o.data?.mediaId) {
      const b = { mediaId: o.data.mediaId, name: o.props?.fileName || o.title, mime: o.data.mime, size: o.data.size };
      top.appendChild(mediaView(b, {}));
    }
    if (o.props?.url && (o.typeId === 'weblink' || o.typeId === 'book' || o.typeId === 'podcast')) {
      const url = String(o.props.url);
      if (/^https?:\/\//i.test(url)) top.appendChild(h('a', { class: 'url-card', href: url, target: '_blank', rel: 'noopener noreferrer' }, ic('globe', { size: 18 }), h('span', { class: 'url-text' }, url.replace(/^https?:\/\//, '')), ic('external', { size: 16 })));
    }
    if (o.typeId === 'query') {
      top.appendChild(queryResults(o));
    }
  }

  async function openDaily(key) {
    const { dailyTitle } = await import('../ui.js');
    const { parseDateKey } = await import('../core/util.js');
    const d = await S.getOrCreateDaily(key, S.get(id).spaceId, () => dailyTitle(parseDateKey(key)));
    go(`#/o/${encodeURIComponent(d.id)}`, { replace: true });
  }

  // ---------- tabs ----------
  function switchTab(v) {
    tab = v;
    for (const b of tabs.children) { const on = b.textContent === { content: 'Content', props: 'Properties', graph: 'Map' }[v]; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
    if (v !== 'content' && editor) { editor.flush(); }
    graph?.destroy(); graph = null;
    pane.replaceChildren();
    if (v === 'content') renderContent();
    else if (v === 'props') renderProps();
    else renderGraph();
  }

  function renderContent() {
    if (editor && !editor.destroyed) { pane.appendChild(editor.root); pane.appendChild(backlinksBox()); return; }
    editor = createEditor(pane, S.get(id), { scroller: scroller() });
    pane.appendChild(backlinksBox());
  }

  function backlinksBox() {
    const o = S.get(id);
    const box = h('section', { class: 'backlinks' });
    const refs = S.backlinks(o);
    const tagged = [];
    box.appendChild(h('h3', { class: 'section-title' }, ic('link', { size: 16 }), `Linked here (${refs.length})`));
    if (!refs.length) box.appendChild(h('p', { class: 'hint' }, `Mention this note anywhere with [[${o.title || 'its title'}]] and it will show up here.`));
    for (const r of refs.slice(0, 50)) {
      const blocks = S.mentionBlocks(r, o).slice(0, 2);
      const snip = h('span', { class: 'obj-row-sub' }, blocks.map(b => plainText(b.text)).join(' · ').slice(0, 160) || S.typeOf(r)?.name);
      box.appendChild(objRow(r, { snippetEl: snip, onClick: () => { const b = blocks[0]; go(`#/o/${encodeURIComponent(r.id)}` + (b ? `?b=${encodeURIComponent(b.id)}&q=${encodeURIComponent(o.title)}` : '')); } }));
    }
    void tagged;
    return box;
  }

  function renderGraph() {
    if (editor) editor.flush();
    const stage = h('div', { class: 'graph-stage local' });
    pane.appendChild(stage);
    graph = mountGraph(stage, { mode: 'local', obj: S.get(id) });
  }

  function renderProps() {
    const o = S.get(id);
    const t = type();
    const box = h('div', { class: 'props' });
    // Type & space
    box.appendChild(h('div', { class: 'prop-grid' },
      propRow('Type', h('button', { type: 'button', class: 'chip', onclick: () => changeType() }, objIcon(o, 14), t.name)),
      propRow('Space', h('button', { type: 'button', class: 'chip', onclick: () => moveSpace() }, `${S.get(o.spaceId)?.icon || ''} ${S.get(o.spaceId)?.name || ''}`)),
    ));
    // Tags
    const tagsWrap = h('div', { class: 'chips tag-chips' });
    const paintTags = () => {
      const cur = S.get(id);
      const inline = S.objectTags(cur).filter(x => !(cur.tags || []).some(y => titleKey(y) === titleKey(x)));
      tagsWrap.replaceChildren(
        ...(cur.tags || []).map(tg => h('span', { class: 'tag-edit' }, tagPill(tg), h('button', { type: 'button', class: 'tag-x', 'aria-label': `Remove tag ${tg}`, onclick: async () => { await S.updateObject(id, { tags: cur.tags.filter(x => x !== tg) }); paintTags(); } }, '×'))),
        ...inline.map(tg => h('span', { class: 'tag-edit inline', title: 'From the text of the note' }, tagPill(tg))),
        h('button', { type: 'button', class: 'chip add', onclick: addTag }, ic('plus', { size: 14 }), 'Add tag'));
    };
    async function addTag() {
      const name = await pickTag();
      if (!name) return;
      const cur = S.get(id);
      if ((cur.tags || []).some(x => titleKey(x) === titleKey(name))) return;
      await S.updateObject(id, { tags: [...(cur.tags || []), name] });
      paintTags();
    }
    paintTags();
    box.appendChild(h('div', { class: 'prop-section' }, h('div', { class: 'field-label' }, 'Tags'), tagsWrap));

    // Type properties + custom properties
    const defs = [...(t.props || [])];
    const custom = Object.keys(o.props || {}).filter(k => !defs.some(d => d.key === k) && !['date', 'fileName'].includes(k));
    const propBox = h('div', { class: 'prop-grid' });
    for (const d of defs) propBox.appendChild(propRow(d.name, propInput(d, o.props?.[d.key], v => setProp(d.key, v))));
    for (const k of custom) propBox.appendChild(propRow(k, propInput({ key: k, kind: guessKind(o.props[k]) }, o.props[k], v => setProp(k, v)), () => removeProp(k)));
    box.appendChild(h('div', { class: 'prop-section' }, h('div', { class: 'field-label' }, 'Properties'), propBox,
      h('button', { type: 'button', class: 'chip add', onclick: addProp }, ic('plus', { size: 14 }), 'Add property')));

    // Description / statistics
    const st = textStats(o.blocks);
    const statGrid = h('div', { class: 'stat-grid' },
      stat('Words', st.words), stat('Sentences', st.sentences), stat('Paragraphs', st.paragraphs),
      stat('Characters', st.characters), stat('Without spaces', st.charactersNoSpaces), stat('Reading time', st.readingMinutes ? `${st.readingMinutes} min` : '—'));
    box.appendChild(h('div', { class: 'prop-section' }, h('div', { class: 'field-label' }, 'Description'), statGrid,
      h('div', { class: 'prop-grid' },
        propRow('Created', h('span', {}, formatDate(o.createdAt, { time: true }))),
        propRow('Last updated', h('span', {}, `${formatDate(o.updatedAt, { time: true })} (${relTime(o.updatedAt)})`)),
        propRow('Blocks', h('span', {}, String((o.blocks || []).length))))));

    // Links
    const out = S.outgoing(o);
    const back = S.backlinks(o);
    const linkBox = h('div', { class: 'prop-section' }, h('div', { class: 'field-label' }, `Links to (${out.resolved.length})`));
    for (const r of out.resolved) linkBox.appendChild(objRow(r));
    if (out.missing.length) linkBox.appendChild(h('p', { class: 'hint' }, `Not created yet: ${out.missing.map(x => `[[${x}]]`).join(', ')}`));
    linkBox.appendChild(h('div', { class: 'field-label' }, `Linked from (${back.length})`));
    for (const r of back) linkBox.appendChild(objRow(r));
    box.appendChild(linkBox);
    pane.appendChild(box);
    highlightProp();
  }

  function stat(label, v) { return h('div', { class: 'stat' }, h('div', { class: 'stat-v' }, typeof v === 'number' ? v.toLocaleString() : v), h('div', { class: 'stat-l' }, label)); }

  function propRow(label, control, onRemove) {
    return h('div', { class: 'prop-row', dataset: { prop: label } }, h('div', { class: 'prop-label' }, label), h('div', { class: 'prop-value' }, control), onRemove ? iconBtn('close', `Remove ${label}`, onRemove, 'small') : null);
  }

  async function setProp(key, v) {
    const o = S.get(id);
    const props = { ...(o.props || {}) };
    if (v === '' || v == null) delete props[key]; else props[key] = v;
    await S.updateObject(id, { props });
    if (key === 'url') renderTop();
  }
  async function removeProp(key) { await setProp(key, null); switchTab('props'); }

  function guessKind(v) {
    if (typeof v === 'number') return 'number';
    if (typeof v === 'boolean') return 'checkbox';
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return 'date';
    if (typeof v === 'string' && /^https?:\/\//.test(v)) return 'url';
    return 'text';
  }

  function propInput(d, value, onChange) {
    const save = debounce(onChange, 400);
    if (d.kind === 'select') {
      return select([{ value: '', label: '—' }, ...(d.options || []).map(x => ({ value: x, label: x }))], value || '', v => onChange(v));
    }
    if (d.kind === 'rating') {
      const wrap = h('div', { class: 'rating', role: 'radiogroup', 'aria-label': d.name });
      const paint = (v) => { [...wrap.children].forEach((s, i) => s.classList.toggle('on', i < v)); };
      for (let i = 1; i <= 5; i++) {
        const s = h('button', { type: 'button', class: 'star', role: 'radio', 'aria-label': `${i} star${i > 1 ? 's' : ''}` }, ic('star', { size: 20 }));
        s.addEventListener('click', () => { const nv = Number(value) === i ? 0 : i; value = nv; paint(nv); onChange(nv || null); });
        wrap.appendChild(s);
      }
      paint(Number(value) || 0);
      return wrap;
    }
    if (d.kind === 'checkbox') { const c = h('input', { type: 'checkbox', class: 'switch' }); c.checked = !!value; c.addEventListener('change', () => onChange(c.checked)); return c; }
    const type = d.kind === 'date' ? 'date' : d.kind === 'number' ? 'number' : d.kind === 'url' ? 'url' : 'text';
    const input = h('input', { class: 'input', type, value: value == null ? '' : (Array.isArray(value) ? value.join(', ') : String(value)), placeholder: d.kind === 'url' ? 'https://' : '' });
    input.addEventListener('input', () => save(d.kind === 'number' ? (input.value === '' ? null : Number(input.value)) : input.value));
    input.addEventListener('blur', () => save.flush());
    return input;
  }

  async function addProp() {
    const name = await promptDialog('New property', { placeholder: 'e.g. Source, Mood, Project', ok: 'Add' });
    if (!name || !name.trim()) return;
    const key = name.trim().slice(0, 40);
    const o = S.get(id);
    if (o.props && key in o.props) { toast('That property already exists.'); return; }
    await S.updateObject(id, { props: { ...(o.props || {}), [key]: '' } });
    switchTab('props');
  }

  async function pickTag() {
    return new Promise(resolve => {
      let result = null;
      const input = h('input', { class: 'input', placeholder: 'Tag name', autocomplete: 'off', autocapitalize: 'none' });
      const list = h('div', { class: 'chips' });
      const render = () => {
        const q = input.value.trim().replace(/^#/, '').toLowerCase();
        list.replaceChildren(...S.allTags().filter(t => !q || t.name.toLowerCase().includes(q)).slice(0, 30).map(t => {
          const c = h('button', { type: 'button', class: 'chip' }, '#' + t.name);
          c.addEventListener('click', () => { result = t.name; s.close(); });
          return c;
        }));
      };
      input.addEventListener('input', render);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = input.value.trim().replace(/^#/, '').replace(/\s+/g, '_'); if (v) { result = v; s.close(); } } });
      const s = sheet({ title: 'Add tag', cls: 'sheet-small', content: h('div', { class: 'stack' }, input, list), actions: [btn('Add', { cls: 'primary', onClick: () => { const v = input.value.trim().replace(/^#/, '').replace(/\s+/g, '_'); if (v) result = v; s.close(); } })], onClose: () => resolve(result) });
      render();
      setTimeout(() => input.focus(), 60);
    });
  }

  async function changeType() {
    const o = S.get(id);
    menu(S.types().filter(t => t.id !== 'aichat' && t.id !== 'daily').map(t => ({ label: t.name, icon: t.icon, checked: t.id === o.typeId, onClick: async () => { await S.updateObject(id, { typeId: t.id }); paintCrumbs(); renderTop(); switchTab(tab); } })), { title: 'Change type' });
  }

  async function moveSpace() {
    const o = S.get(id);
    menu(S.spaces().map(sp => ({ label: `${sp.icon} ${sp.name}`, checked: sp.id === o.spaceId, onClick: async () => { await S.updateObject(id, { spaceId: sp.id }); toast(`Moved to ${sp.name}`); paintCrumbs(); if (tab === 'props') switchTab('props'); } })), { title: 'Move to space' });
  }

  function moreMenu() {
    const o = S.get(id);
    const launch = S.getSetting('launch');
    menu([
      { label: o.pinned ? 'Unpin from Home' : 'Pin to Home', icon: 'pin', onClick: () => pinBtn.click() },
      { label: 'Find in note', icon: 'search', onClick: () => openFind() },
      { label: launch?.kind === 'object' && launch.id === id ? 'Opens when the app starts ✓' : 'Open this when the app starts', icon: 'bolt', onClick: async () => { await S.setSetting('launch', { kind: 'object', id }); toast('This note will open when you start Mindloft.'); } },
      { label: 'Change type', icon: 'type', onClick: changeType },
      { label: 'Move to space', icon: 'space', onClick: moveSpace },
      { label: 'Version history', icon: 'history', onClick: history_ },
      { label: 'Duplicate', icon: 'copy', onClick: duplicate },
      { label: 'Copy link (for Shortcuts)', icon: 'link', onClick: () => copyText(location.origin + location.pathname + `#/o/${encodeURIComponent(id)}`, 'Link copied') },
      { label: 'Export as Markdown', icon: 'download', onClick: exportMd },
      '-',
      { label: 'Move to Trash', icon: 'trash', danger: true, onClick: trashIt },
    ]);
  }

  async function copyText(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg); } catch { await promptDialog('Copy this', { value: t }); } }

  async function duplicate() {
    editor?.flush();
    const o = S.get(id);
    const copy = await S.createObject({ typeId: o.typeId === 'daily' ? 'page' : o.typeId, spaceId: o.spaceId, title: `${o.title || 'Untitled'} (copy)`, blocks: deepClone(o.blocks).map(b => ({ ...b, id: newBlock().id })), props: deepClone(o.props), tags: [...(o.tags || [])] });
    go(`#/o/${encodeURIComponent(copy.id)}`);
  }

  async function exportMd() {
    editor?.flush();
    const o = S.get(id);
    const md = `# ${o.title || 'Untitled'}\n\n` + blocksToMarkdown(o.blocks);
    await shareOrDownload(new Blob([md], { type: 'text/markdown' }), safeFileName(o.title || 'Untitled') + '.md');
  }

  async function trashIt() {
    editor?.flush();
    await S.moveToTrash(id);
    toast('Moved to Trash', { action: 'Undo', onAction: async () => { await S.restoreFromTrash(id); go(`#/o/${encodeURIComponent(id)}`); } });
    history.length > 1 ? history.back() : go('#/');
  }

  async function history_() {
    editor?.flush();
    const versions = await S.versionsOf(id);
    const list = h('div', { class: 'version-list' });
    const s = sheet({ title: 'Version history', content: h('div', { class: 'stack' }, h('p', { class: 'hint' }, 'A snapshot is kept at most every 3 minutes while you edit (last 40, on this device).'), list) });
    if (!versions.length) { list.appendChild(h('p', { class: 'empty' }, 'No earlier versions yet.')); return; }
    for (const v of versions) {
      const words = textStats(v.blocks).words;
      const row = h('button', { type: 'button', class: 'obj-row' }, ic('history'), h('span', { class: 'obj-row-main' }, h('span', { class: 'obj-row-title' }, formatDate(v.at, { time: true })), h('span', { class: 'obj-row-sub' }, `${v.title || 'Untitled'} · ${words} words`)));
      row.addEventListener('click', () => previewVersion(v, s));
      list.appendChild(row);
    }
  }
  function previewVersion(v, parent) {
    const md = blocksToMarkdown(v.blocks);
    const s = sheet({
      title: formatDate(v.at, { time: true }), full: true,
      content: h('pre', { class: 'version-preview' }, md),
      actions: [btn('Close', { cls: 'ghost', onClick: () => s.close() }), btn('Restore this version', { cls: 'primary', onClick: async () => {
        editor?.destroy(); editor = null;
        await S.restoreVersion(id, v);
        s.close(); parent.close();
        titleEl.value = S.get(id).title; autosizeTitle();
        switchTab('content');
        toast('Version restored. The version before it is in the history too.');
      } })],
    });
  }

  // ---------- search jump & highlight ----------
  function highlightProp() {
    const pk = ctx.query.get('p');
    if (!pk) return;
    const row = pane.querySelector(`.prop-row[data-prop="${CSS.escape(S.typeOf(S.get(id)).props?.find(d => d.key === pk)?.name || pk)}"]`);
    if (row) { row.classList.add('jump'); row.scrollIntoView({ block: 'center' }); setTimeout(() => row.classList.remove('jump'), 2400); }
  }

  function jumpFromQuery() {
    const q = ctx.query;
    const field = q.get('f');
    if (field === 'prop' || field === 'tag') { switchTab('props'); return; }
    if (field === 'title') {
      const s = Number(q.get('s')), e = Number(q.get('e'));
      titleEl.classList.add('jump');
      setTimeout(() => titleEl.classList.remove('jump'), 2400);
      if (Number.isFinite(s) && Number.isFinite(e)) markTitle(s, e);
      return;
    }
    const b = q.get('b');
    if (b) {
      let s = Number(q.get('s')), e = Number(q.get('e'));
      const blk = S.get(id).blocks.find(x => x.id === b);
      const query = q.get('q');
      if (blk && query && typeof blk.text === 'string') {
        // Trust the offsets only if they still point at a match of the query (the note
        // may have changed since the search, e.g. on another device). Otherwise use the
        // match nearest to where it was.
        const { findInRaw } = textMod;
        const found = blk.type === 'code' ? findInPlain(blk.text, query) : findInRaw(blk.text, query);
        const valid = Number.isFinite(s) && Number.isFinite(e) && found.some(m => m.start === s && m.end === e);
        if (!valid && found.length) {
          const at = Number.isFinite(s) ? s : 0;
          const best = found.reduce((a, m) => (Math.abs(m.start - at) < Math.abs(a.start - at) ? m : a), found[0]);
          s = best.start; e = best.end;
        }
      }
      setTimeout(() => editor?.jumpTo({ blockId: b, start: s || 0, end: e || 0 }), 30);
    }
  }
  function markTitle(s, e) {
    const mark = h('div', { class: 'title-mark', html: `${escapeHtml(titleEl.value.slice(0, s))}<mark class="hit cur flash">${escapeHtml(titleEl.value.slice(s, e))}</mark>` });
    titleWrap.appendChild(mark);
    setTimeout(() => mark.remove(), 2600);
  }

  const textMod = await import('../core/text.js');

  // ---------- live updates ----------
  cleanups.push(S.on('change', e => {
    if (!e.ids.includes(id)) return;
    const o = S.get(id);
    if (!o || o.deleted) return;
    if (e.source !== 'title' && document.activeElement !== titleEl && titleEl.value !== o.title) { titleEl.value = o.title || ''; autosizeTitle(); }
    paintPin();
  }));

  renderTop();
  switchTab(tab);
  jumpFromQuery();
  if (isNew && !isDaily) setTimeout(() => titleEl.focus(), 80);
  else if (ctx.query.get('edit') === '1') setTimeout(() => editor?.focusEnd(), 80);
  const fq = ctx.query.get('find');
  if (fq) openFind(fq);

  return {
    editor: () => editor,
    openFind,
    destroy() {
      saveTitle.flush();
      editor?.destroy();
      graph?.destroy();
      cleanups.forEach(f => f());
      // Drop a brand-new note that was left completely empty.
      const o = S.get(id);
      if (o && !o.deleted && isNew && !(o.title || '').trim() && !(o.blocks || []).some(b => b.text || b.type === 'media' || b.type === 'chart' || b.type === 'divider') && !Object.values(o.props || {}).some(Boolean) && !(o.tags || []).length) {
        S.purge([id]);
      }
    },
  };
}
