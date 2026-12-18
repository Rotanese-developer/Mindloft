// Mindloft — Settings.

import * as S from '../store.js';
import { h, ic, iconBtn, btn, toast, sheet, closeAllSheets, menu, confirmDialog, promptDialog, segmented, toggle, field, settingRow, select, pickObject, displayTitle, pickFiles, offerFile, shareOrDownload, formatDate, formatDateKey, relTime, objIcon } from '../ui.js';
import { go } from '../router.js';
import * as T from '../themes.js';
import { ICON_NAMES } from '../icons.js';
import { PROVIDERS, listModels, streamChat } from '../core/llm.js';
import { aiSettings, activeProvider, activeModel, modelLabel, systemPrompt, aiLimit, aiLimitStatus, clockTime, checkAiLimit, newAiUse, recordAiUse } from './ai.js';
import { normalizeLimit, parseTime, formatHHMM, untilText, MAX_RESETS, MAX_MESSAGES } from '../core/ailimit.js';
import { formatBytes, localDateKey, uid } from '../core/util.js';
import { titleKey } from '../core/text.js';
import { syncNow, syncStatus, isConfigured, githubConfig, saveGithubConfig, disconnectGithub, client as ghClient } from '../sync/sync.js';
import { checkRepo, MEDIA_LIMIT } from '../sync/github.js';
import * as FS from '../sync/filesync.js';
import { downloadBackup, readBackup, restoreBackup, exportMarkdown, planImport, applyImport } from '../sync/backup.js';

export const APP_VERSION = '1.0.0';

const SECTIONS = [
  { id: 'appearance', icon: 'palette', title: 'Appearance', sub: 'Themes, text size, custom themes', render: appearance },
  { id: 'editor', icon: 'edit', title: 'Editor', sub: 'Lists, links, spelling, quick capture', render: editorSec },
  { id: 'startup', icon: 'bolt', title: 'Startup', sub: 'What opens when you start the app', render: startup },
  { id: 'datetime', icon: 'clock', title: 'Date & time', sub: 'Date format, first day of the week', render: datetime },
  { id: 'spaces', icon: 'space', title: 'Spaces', sub: 'Separate areas, linked spaces', render: spacesSec },
  { id: 'types', icon: 'type', title: 'Object types', sub: 'Pages, books, people… and your own', render: typesSec },
  { id: 'ai', icon: 'sparkle', title: 'AI assistant', sub: 'Claude, Gemini, OpenRouter, DeepSeek', render: aiSec },
  { id: 'sync', icon: 'sync', title: 'Sync', sub: 'Encrypted GitHub sync or an iCloud Drive file', render: syncSec },
  { id: 'data', icon: 'download', title: 'Data & backup', sub: 'Backup, restore, import, export, storage', render: dataSec },
  { id: 'shortcuts', icon: 'bolt', title: 'Home Screen & Shortcuts', sub: 'Open it like an app, quick links', render: shortcutsSec },
  { id: 'about', icon: 'info', title: 'About & privacy', render: aboutSec },
];

function topbar(title, backTo = '#/settings') {
  return h('header', { class: 'topbar' },
    iconBtn('back', 'Back', () => go(backTo)),
    h('div', { class: 'topbar-title' }, h('span', {}, title)),
    h('span', { class: 'topbar-spacer' }));
}
const group = (title, ...children) => h('section', { class: 'settings-group' }, title ? h('h3', { class: 'group-title' }, title) : null, ...children.flat().filter(Boolean));
const note = (text, cls = '') => h('p', { class: `hint ${cls}` }, text);

export function settingsView(ctx) {
  const host = ctx.host;
  host.classList.add('view-settings');
  const id = ctx.params.section;
  const sec = SECTIONS.find(s => s.id === id);
  const offs = [];
  const render = () => {
    const y = document.scrollingElement.scrollTop;
    host.replaceChildren();
    if (!sec) {
      host.appendChild(topbar('Settings', '#/'));
      const page = h('div', { class: 'page settings-index' });
      const list = h('div', { class: 'list settings-list' });
      for (const s of SECTIONS) list.appendChild(h('a', { class: 'settings-link', href: `#/settings/${s.id}` }, h('span', { class: 'obj-icon' }, ic(s.icon, { size: 18 })), h('span', { class: 'settings-link-text' }, h('strong', {}, s.title), s.sub ? h('small', {}, s.sub) : null), ic('forward', { size: 16 })));
      list.appendChild(h('a', { class: 'settings-link', href: '#/tags' }, h('span', { class: 'obj-icon' }, ic('tag', { size: 18 })), h('span', { class: 'settings-link-text' }, h('strong', {}, 'Tags'), h('small', {}, 'Colours, descriptions, rename')), ic('forward', { size: 16 })));
      list.appendChild(h('a', { class: 'settings-link', href: '#/trash' }, h('span', { class: 'obj-icon' }, ic('trash', { size: 18 })), h('span', { class: 'settings-link-text' }, h('strong', {}, 'Trash')), ic('forward', { size: 16 })));
      page.appendChild(list);
      page.appendChild(note(`Mindloft ${APP_VERSION} · private, offline-first · no ads, no tracking`, 'center'));
      host.appendChild(page);
      return;
    }
    host.appendChild(topbar(sec.title));
    const page = h('div', { class: 'page settings-page' });
    host.appendChild(page);
    sec.render(page, ctx, render, offs);
    requestAnimationFrame(() => { document.scrollingElement.scrollTop = y; });
  };
  render();
  return { destroy() { offs.forEach(f => f()); } };
}

// ---------------------------------------------------------------------------
// Appearance

function themeCard(t, selected, onPick) {
  const [bg, surface, text, accent] = t.preview;
  const b = h('button', { type: 'button', class: `theme-card${selected ? ' on' : ''}`, 'aria-pressed': String(selected), title: t.name },
    h('span', { class: 'theme-swatch', style: { background: bg } },
      h('span', { class: 'theme-sheet', style: { background: surface } },
        h('span', { class: 'theme-line', style: { background: text } }),
        h('span', { class: 'theme-line short', style: { background: text, opacity: '0.55' } }),
        h('span', { class: 'theme-dot', style: { background: accent } }))),
    h('span', { class: 'theme-name' }, t.name, selected ? ic('check', { size: 14 }) : null));
  b.addEventListener('click', onPick);
  return b;
}

function appearance(page, ctx, re) {
  const mode = S.getSetting('themeMode') === 'fixed' ? 'fixed' : 'system';
  const all = T.allThemes();
  const grid = (key, list) => h('div', { class: 'theme-grid' }, list.map(t => themeCard(t, S.getSetting(key) === t.id, async () => { await S.setSetting(key, t.id); T.applyTheme(); re(); })));
  page.appendChild(group('Theme',
    segmented([{ value: 'system', label: 'Match device' }, { value: 'fixed', label: 'Always one theme' }], mode, async v => { await S.setSetting('themeMode', v); T.applyTheme(); re(); }),
    mode === 'fixed'
      ? grid('theme', all)
      : [h('h4', { class: 'sub-title' }, ic('sun', { size: 14 }), ' When the device is in light mode'), grid('lightTheme', all.filter(t => t.mode === 'light')),
        h('h4', { class: 'sub-title' }, ic('moon', { size: 14 }), ' When the device is in dark mode'), grid('darkTheme', all.filter(t => t.mode === 'dark'))],
    note('Midnight is a high-contrast theme: black background, navy panels, white text and a bright yellow accent.')));

  const pct = v => Math.round(v * 100) + '%';
  const scale = Number(S.getSetting('fontScale')) || 1;
  const out = h('output', { class: 'range-out' }, pct(scale));
  const range = h('input', { type: 'range', min: '0.8', max: '1.5', step: '0.05', class: 'range', 'aria-label': 'Text size' });
  range.value = String(scale);
  range.addEventListener('input', () => { out.textContent = pct(+range.value); document.documentElement.style.setProperty('--fs', range.value); });
  range.addEventListener('change', async () => { await S.setSetting('fontScale', +range.value); T.applyTheme(); });
  page.appendChild(group('Text',
    h('div', { class: 'range-row' }, h('span', { class: 'aa small' }, 'A'), range, h('span', { class: 'aa big' }, 'A'), out),
    h('p', { class: 'font-preview' }, 'The quick brown fox jumps over the lazy dog. Your notes will look like this.'),
    settingRow('Font', segmented([{ value: 'system', label: 'System' }, { value: 'serif', label: 'Serif' }, { value: 'rounded', label: 'Rounded' }, { value: 'mono', label: 'Mono' }], S.getSetting('fontFamily') || 'system', async v => { await S.setSetting('fontFamily', v); T.applyTheme(); })),
    settingRow('Wide layout', toggle(S.getSetting('wideLayout'), async v => { await S.setSetting('wideLayout', v); T.applyTheme(); }, 'Wide layout'), 'Use more of the screen on iPad and computers.')));

  const customs = T.customThemes();
  page.appendChild(group('Custom themes',
    customs.length ? h('div', { class: 'list' }, customs.map(t => h('div', { class: 'obj-row' },
      h('span', { class: 'theme-mini', style: { background: t.colors.bg, borderColor: t.colors.accent } }, h('i', { style: { background: t.colors.accent } })),
      h('span', { class: 'obj-row-main' }, h('span', { class: 'obj-row-title' }, t.name), h('small', { class: 'obj-row-sub' }, t.mode === 'dark' ? 'Dark' : 'Light')),
      iconBtn('edit', 'Edit theme', () => themeEditor(t, re)),
      iconBtn('share', 'Export theme', () => shareOrDownload(new Blob([JSON.stringify({ name: t.name, mode: t.mode, colors: t.colors }, null, 2)], { type: 'application/json' }), `${t.name.replace(/[^\w -]/g, '')}.json`)),
      iconBtn('trash', 'Delete theme', async () => { if (await confirmDialog(`Delete the theme “${t.name}”?`, { ok: 'Delete', danger: true })) { await T.deleteCustomTheme(t.id); T.applyTheme(); re(); } })))) : note('Import a theme file (.json), paste one, or make your own from the current theme.'),
    h('div', { class: 'btn-row' },
      btn('Import file', { icon: 'upload', onClick: async () => { const [f] = await pickFiles({ accept: '.json,application/json' }); if (f) importTheme(await f.text(), re); } }),
      btn('Paste JSON', { icon: 'paste', onClick: async () => { const t = await promptDialog('Paste theme JSON', { multiline: true, ok: 'Import', placeholder: JSON.stringify(T.SAMPLE_THEME, null, 2) }); if (t) importTheme(t, re); } }),
      btn('Create from current', { icon: 'palette', onClick: () => themeEditor(null, re) }),
      btn('Sample file', { icon: 'download', cls: 'ghost', onClick: () => shareOrDownload(new Blob([JSON.stringify(T.SAMPLE_THEME, null, 2)], { type: 'application/json' }), 'ocean-night-theme.json') })),
    note('A theme is a small JSON file: a name, "light" or "dark", and hex colours (bg, surface, surface2, border, text, text2, text3, accent, accentText, link, highlight, searchHit, danger, tabBar). Only colours are read — never code.')));
}

async function importTheme(text, re) {
  try {
    const { theme, warnings } = T.validateTheme(text);
    if (T.customThemes().some(t => t.id === theme.id)) theme.id = uid(8);
    await T.saveCustomTheme(theme);
    const key = S.getSetting('themeMode') === 'fixed' ? 'theme' : theme.mode === 'dark' ? 'darkTheme' : 'lightTheme';
    await S.setSetting(key, 'custom:' + theme.id);
    T.applyTheme();
    toast(`Theme “${theme.name}” added${warnings.length ? ' — ' + warnings.join(' ') : ''}`, { duration: warnings.length ? 6000 : 3200 });
    re();
  } catch (e) { toast(e.message, { kind: 'error', duration: 6000 }); }
}

function themeEditor(existing, re) {
  const start = existing ? { name: existing.name, mode: existing.mode, colors: { ...existing.colors } } : JSON.parse(T.exportThemeJSON());
  if (!existing) start.name = 'My theme';
  const name = h('input', { class: 'input', value: start.name, maxlength: '40' });
  let mode = start.mode;
  const labels = { bg: 'Background', surface: 'Panels', surface2: 'Raised panels', border: 'Borders', text: 'Text', text2: 'Secondary text', text3: 'Faint text', accent: 'Accent', accentText: 'Text on accent', link: 'Links', highlight: 'Highlight', searchHit: 'Search match', danger: 'Danger', tabBar: 'Tab bar' };
  const inputs = {};
  const rows = Object.keys(T.THEME_KEYS).map(k => {
    const v = /^#[0-9a-f]{6}$/i.test(start.colors[k] || '') ? start.colors[k] : (k === 'bg' ? '#ffffff' : '#888888');
    const inp = h('input', { type: 'color', value: v, 'aria-label': labels[k] });
    inputs[k] = inp;
    inp.addEventListener('input', preview);
    return h('label', { class: 'color-row' }, inp, h('span', {}, labels[k]));
  });
  const warn = h('p', { class: 'hint' });
  function current() { const colors = {}; for (const [k, i] of Object.entries(inputs)) colors[k] = i.value; return { id: existing?.id || uid(8), name: name.value.trim() || 'My theme', mode, colors }; }
  function preview() {
    const t = current();
    const c = T.contrast(t.colors.text, t.colors.bg);
    warn.textContent = `Text contrast ${c.toFixed(1)}:1 ${c >= 7 ? '— excellent' : c >= 4.5 ? '— good' : '— too low; aim for 4.5:1 or more'}`;
  }
  const s = sheet({
    title: existing ? 'Edit theme' : 'New theme', full: true,
    content: h('div', { class: 'stack' }, field('Name', name), segmented([{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], mode, v => { mode = v; }), h('div', { class: 'color-grid' }, rows), warn),
    actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn('Save theme', { cls: 'primary', onClick: async () => {
      const { theme } = T.validateTheme(current());
      theme.id = existing?.id || theme.id;
      await T.saveCustomTheme(theme);
      const key = S.getSetting('themeMode') === 'fixed' ? 'theme' : theme.mode === 'dark' ? 'darkTheme' : 'lightTheme';
      await S.setSetting(key, 'custom:' + theme.id);
      T.applyTheme(); s.close(); re();
    } })],
  });
  preview();
}

// ---------------------------------------------------------------------------
// Editor

function editorSec(page) {
  const row = (label, key, hint, invert = false) => settingRow(label, toggle(invert ? !S.getSetting(key) : S.getSetting(key), v => S.setSetting(key, invert ? !v : v), label), hint);
  page.appendChild(group('Writing',
    row('Disable automatic numbered lists', 'autoNumberedLists', 'When off, typing “1. ” starts a numbered list.', true),
    row('Show type icons on links', 'showLinkIcons', 'Links to other notes show a small icon of the note’s type.'),
    row('Spell check', 'spellcheck', 'Underline spelling mistakes while typing.')));
  page.appendChild(group('Quick capture',
    settingRow('Captures go to', select([{ value: 'braindump', label: 'Brain Dump' }, { value: 'today', label: "Today's note" }, { value: 'new', label: 'A new note' }], S.getSetting('captureTarget'), v => S.setSetting('captureTarget', v)), 'You can still choose each time in the capture sheet.')));
  page.appendChild(group('Toolbar tips',
    note('Above the keyboard: checkbox, outdent, indent, # tag, + insert, @ link, list, undo, redo, turn into, clipboard (last 5 copies), select all, record, due date, and hide keyboard. Long-press a block for more.')));
}

// ---------------------------------------------------------------------------
// Startup

function startup(page, ctx, re) {
  const cur = S.getSetting('launch') || { kind: 'home' };
  const target = cur.kind === 'object' ? S.get(cur.id) : null;
  const opts = [
    { kind: 'home', icon: 'home', label: 'Home' },
    { kind: 'braindump', icon: 'brain', label: 'Brain Dump' },
    { kind: 'today', icon: 'calendarDay', label: "Today's note" },
    { kind: 'capture', icon: 'plus', label: 'Quick capture' },
    { kind: 'search', icon: 'search', label: 'Search' },
    { kind: 'object', icon: 'pin', label: target ? `This note: ${displayTitle(target)}` : 'A note or image you choose…' },
  ];
  page.appendChild(group('When Mindloft opens, show',
    h('div', { class: 'list' }, opts.map(o => {
      const on = cur.kind === o.kind;
      const b = h('button', { type: 'button', class: `menu-item${on ? ' on' : ''}`, role: 'radio', 'aria-checked': String(on) }, ic(o.icon), h('span', { class: 'menu-label' }, o.label), on ? ic('check', { cls: 'menu-check' }) : null);
      b.addEventListener('click', async () => {
        if (o.kind === 'object') {
          const picked = await pickObject({ title: 'Open this at start', allowCreate: false });
          if (!picked || !picked.id) return;
          await S.setSetting('launch', { kind: 'object', id: picked.id });
        } else await S.setSetting('launch', { kind: o.kind });
        re();
      });
      return b;
    })),
    cur.kind === 'object' && !target ? note('The chosen note no longer exists; Home will open instead.', 'warn') : null,
    note('Tip: in any note, the ⋯ menu has “Open this when the app starts”. Links from Shortcuts (Settings → Home Screen & Shortcuts) always win over this.')));
}

// ---------------------------------------------------------------------------
// Date & time

function datetime(page, ctx, re) {
  const today = localDateKey();
  const localized = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { tz = 'unknown'; }
  page.appendChild(group('Dates',
    settingRow('Date format', segmented([{ value: 'localized', label: 'Localized' }, { value: 'iso', label: 'ISO' }], S.getSetting('dateFormat'), async v => { await S.setSetting('dateFormat', v); re(); }), S.getSetting('dateFormat') === 'iso' ? `Example: ${today}` : `Example: ${localized}`),
    settingRow('Week starts on', select([{ value: '0', label: 'Sunday' }, { value: '1', label: 'Monday' }, { value: '6', label: 'Saturday' }], String(S.getSetting('weekStart')), v => S.setSetting('weekStart', +v))),
    settingRow('Time zone', h('span', { class: 'value' }, tz), 'Mindloft follows your device’s time zone. Daily notes use the local date.')));
}

// ---------------------------------------------------------------------------
// Spaces

function spacesSec(page, ctx, re) {
  const all = S.spaces();
  const counts = new Map();
  for (const o of S.objects({ spaceIds: new Set(all.map(s => s.id)) })) counts.set(o.spaceId, (counts.get(o.spaceId) || 0) + 1);
  page.appendChild(group('Your spaces',
    note('Spaces keep different parts of life apart (for example School, Work, Personal). Linked spaces share their notes, tags and search with each other.'),
    h('div', { class: 'list' }, all.map(sp => {
      const linked = (sp.linked || []).map(id => S.get(id)?.name).filter(Boolean);
      const b = h('button', { type: 'button', class: 'obj-row' },
        h('span', { class: `space-ico c-${sp.color || 'violet'}` }, sp.icon || '📁'),
        h('span', { class: 'obj-row-main' }, h('span', { class: 'obj-row-title' }, sp.name, sp.id === S.currentSpaceId() ? h('small', { class: 'badge' }, 'current') : null),
          h('small', { class: 'obj-row-sub' }, `${counts.get(sp.id) || 0} notes${linked.length ? ' · linked with ' + linked.join(', ') : ''}`)),
        ic('forward', { size: 16 }));
      b.addEventListener('click', () => spaceEditor(sp, re));
      return b;
    })),
    btn('New space', { icon: 'plus', cls: 'primary', onClick: () => spaceEditor(null, re) })));
  page.appendChild(group('Linked spaces',
    settingRow('Show notes from linked spaces', toggle(S.getSetting('includeLinkedSpaces'), v => S.setSetting('includeLinkedSpaces', v), 'Show notes from linked spaces'), 'In lists, search, tags, tasks and the map of the current space.')));
  if (ctx.query.get('new') === '1') { history.replaceState(null, '', '#/settings/spaces'); setTimeout(() => spaceEditor(null, re), 50); }
}

function spaceEditor(sp, re) {
  const isNew = !sp;
  const name = h('input', { class: 'input', value: sp?.name || '', placeholder: 'e.g. School', maxlength: '60' });
  const emoji = h('input', { class: 'input emoji-input', value: sp?.icon || '📁', maxlength: '4', 'aria-label': 'Icon (an emoji)' });
  const desc = h('textarea', { class: 'input', rows: '2', placeholder: 'What is this space for? (optional)' });
  desc.value = sp?.description || '';
  let color = sp?.color || 'blue';
  const colorRow = h('div', { class: 'color-chips' }, S.COLORS.map(c => {
    const b = h('button', { type: 'button', class: `color-chip c-${c}${c === color ? ' on' : ''}`, 'aria-label': c, title: c });
    b.addEventListener('click', () => { color = c; for (const x of colorRow.children) x.classList.toggle('on', x === b); });
    return b;
  }));
  const others = S.spaces().filter(x => x.id !== sp?.id);
  const linked = new Set(sp?.linked || []);
  const linkRows = others.map(o => settingRow(`${o.icon || '📁'} ${o.name}`, toggle(linked.has(o.id), v => { v ? linked.add(o.id) : linked.delete(o.id); }, `Link with ${o.name}`)));
  const s = sheet({
    title: isNew ? 'New space' : 'Edit space', full: true,
    content: h('div', { class: 'stack' },
      h('div', { class: 'row-2' }, field('Icon', emoji), field('Name', name)),
      field('Colour', colorRow),
      field('Description', desc),
      others.length ? h('div', {}, h('h4', { class: 'sub-title' }, ic('link', { size: 14 }), ' Linked with'), note('Linked spaces see each other’s notes, tags and tasks. Good for spaces that share a topic.'), ...linkRows) : null,
      !isNew ? h('div', { class: 'btn-row' },
        sp.id !== S.currentSpaceId() ? btn('Switch to this space', { icon: 'space', onClick: async () => { await S.setSetting('currentSpace', sp.id); s.close(); toast(`Switched to ${sp.name}`); re(); } }) : null,
        btn('Delete space', { icon: 'trash', cls: 'danger ghost', onClick: async () => {
          if (S.spaces().length <= 1) { toast('You need at least one space.'); return; }
          const n = S.objects({ spaceIds: new Set([sp.id]) }).length;
          if (!(await confirmDialog(`Delete “${sp.name}”? Its ${n} note(s) go to the Trash, where you can still restore them.`, { ok: 'Delete space', danger: true }))) return;
          await S.deleteSpace(sp.id); s.close(); re();
        } })) : null),
    actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn(isNew ? 'Create' : 'Save', { cls: 'primary', onClick: async () => {
      const nm = name.value.trim();
      if (!nm) { name.focus(); return; }
      let rec;
      if (isNew) rec = await S.createSpace({ name: nm, icon: emoji.value.trim() || '📁', color, description: desc.value.trim() });
      else { rec = { ...S.get(sp.id), name: nm, icon: emoji.value.trim() || '📁', color, description: desc.value.trim() }; await S.save(rec); }
      await S.setSpaceLinks(rec.id, [...linked]);
      if (isNew && await confirmDialog(`Switch to “${nm}” now?`, { ok: 'Switch' })) await S.setSetting('currentSpace', rec.id);
      s.close(); re();
    } })],
  });
  if (isNew) setTimeout(() => name.focus(), 80);
}

// ---------------------------------------------------------------------------
// Object types

const TYPE_ICONS = ['page', 'book', 'person', 'globe', 'audio', 'video', 'image', 'pdf', 'file', 'chat', 'query', 'star', 'flag', 'brain', 'calendar', 'tasks', 'code', 'quote', 'heading', 'list', 'grid', 'tag', 'hash', 'key', 'lock', 'bolt', 'sparkle', 'mic', 'camera', 'clock', 'pin', 'inbox', 'chart', 'palette', 'space', 'link'].filter(n => ICON_NAMES.includes(n));
const PROP_KINDS = [{ value: 'text', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'date', label: 'Date' }, { value: 'url', label: 'Link (URL)' }, { value: 'select', label: 'Choice' }, { value: 'rating', label: 'Rating (stars)' }, { value: 'checkbox', label: 'Checkbox' }];

function typesSec(page, ctx, re) {
  const counts = new Map();
  for (const o of S.objects({ spaceIds: new Set(S.spaces().map(s => s.id)) })) counts.set(o.typeId, (counts.get(o.typeId) || 0) + 1);
  const ts = S.types().sort((a, b) => (a.builtin === b.builtin ? (a.name || '').localeCompare(b.name || '') : a.builtin ? -1 : 1));
  page.appendChild(group('Types',
    note('Every note has a type. Types decide the icon, colour and the properties a note has (for example a Book has Author and Rating).'),
    h('div', { class: 'list' }, ts.map(t => {
      const b = h('button', { type: 'button', class: 'obj-row' }, h('span', { class: `obj-icon c-${t.color || 'slate'}` }, ic(t.icon || 'page', { size: 18 })),
        h('span', { class: 'obj-row-main' }, h('span', { class: 'obj-row-title' }, t.plural || t.name), h('small', { class: 'obj-row-sub' }, `${counts.get(t.id) || 0} · ${t.builtin ? 'built-in' : 'yours'}${(t.props || []).length ? ` · ${(t.props || []).length} properties` : ''}`)),
        ic('forward', { size: 16 }));
      b.addEventListener('click', () => typeEditor(t, re));
      return b;
    })),
    btn('New object type', { icon: 'plus', cls: 'primary', onClick: () => typeEditor(null, re) })));
}

function typeEditor(t, re) {
  const isNew = !t;
  const builtin = !!t?.builtin;
  const name = h('input', { class: 'input', value: t?.name || '', placeholder: 'e.g. Recipe', maxlength: '40', disabled: builtin || null });
  const plural = h('input', { class: 'input', value: t?.plural || '', placeholder: 'e.g. Recipes', maxlength: '40', disabled: builtin || null });
  let icon = t?.icon || 'page';
  let color = t?.color || 'blue';
  const iconGrid = h('div', { class: 'icon-grid' }, TYPE_ICONS.map(n => {
    const b = h('button', { type: 'button', class: `icon-pick${n === icon ? ' on' : ''}`, 'aria-label': n }, ic(n, { size: 20 }));
    b.addEventListener('click', () => { icon = n; for (const x of iconGrid.children) x.classList.toggle('on', x === b); });
    return b;
  }));
  const colorRow = h('div', { class: 'color-chips' }, S.COLORS.map(c => {
    const b = h('button', { type: 'button', class: `color-chip c-${c}${c === color ? ' on' : ''}`, 'aria-label': c });
    b.addEventListener('click', () => { color = c; for (const x of colorRow.children) x.classList.toggle('on', x === b); });
    return b;
  }));
  const props = (t?.props || []).map(p => ({ ...p }));
  const propList = h('div', { class: 'prop-defs' });
  const renderProps = () => {
    propList.replaceChildren();
    props.forEach((p, i) => {
      const nm = h('input', { class: 'input', value: p.name, placeholder: 'Property name' });
      nm.addEventListener('input', () => { p.name = nm.value; });
      const kind = select(PROP_KINDS, p.kind || 'text', v => { p.kind = v; renderProps(); }, { 'aria-label': 'Kind' });
      const opts = p.kind === 'select' ? h('input', { class: 'input', value: (p.options || []).join(', '), placeholder: 'Choices, separated by commas' }) : null;
      opts?.addEventListener('input', () => { p.options = opts.value.split(',').map(x => x.trim()).filter(Boolean); });
      propList.appendChild(h('div', { class: 'prop-def' }, nm, kind, iconBtn('trash', 'Remove property', () => { props.splice(i, 1); renderProps(); }), opts));
    });
  };
  renderProps();
  const s = sheet({
    title: isNew ? 'New object type' : `${t.name} type`, full: true,
    content: h('div', { class: 'stack' },
      h('div', { class: 'row-2' }, field('Name', name), field('Plural', plural)),
      builtin ? note('Built-in types keep their name, but you can change the icon and colour and add properties.') : null,
      field('Icon', iconGrid), field('Colour', colorRow),
      h('h4', { class: 'sub-title' }, 'Properties'), propList,
      btn('Add property', { icon: 'plus', onClick: () => { props.push({ key: '', name: '', kind: 'text' }); renderProps(); propList.lastElementChild?.querySelector('input')?.focus(); } }),
      !isNew && !builtin ? btn('Delete this type', { icon: 'trash', cls: 'danger ghost', onClick: async () => {
        const n = S.objects({ spaceIds: new Set(S.spaces().map(x => x.id)), typeId: t.id }).length;
        if (n) { toast(`${n} note(s) still use this type. Change their type first.`, { duration: 5000 }); return; }
        if (!(await confirmDialog(`Delete the type “${t.name}”?`, { ok: 'Delete', danger: true }))) return;
        await S.save({ ...t, deleted: true }); s.close(); re();
      } }) : null),
    actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn('Save', { cls: 'primary', onClick: async () => {
      const nm = name.value.trim();
      if (!nm) { name.focus(); return; }
      const used = new Set();
      const clean = props.filter(p => p.name.trim()).map(p => {
        let key = p.key || titleKey(p.name).replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'prop';
        while (used.has(key)) key += '_';
        used.add(key);
        const out = { key, name: p.name.trim(), kind: p.kind || 'text' };
        if (out.kind === 'select') out.options = p.options || [];
        return out;
      });
      await S.saveType({ ...(t || {}), name: nm, plural: plural.value.trim() || nm + 's', icon, color, props: clean });
      s.close(); re();
    } })],
  });
}

// ---------------------------------------------------------------------------
// AI

function aiSec(page, ctx, re, offs) {
  const cfg = aiSettings();
  const pid = activeProvider(cfg);
  const p = PROVIDERS[pid];
  const save = async patch => { await S.setSetting('ai', { ...aiSettings(), ...patch }); };

  page.appendChild(group('Provider',
    h('div', { class: 'provider-grid' }, Object.values(PROVIDERS).map(x => {
      const b = h('button', { type: 'button', class: `provider-card${x.id === pid ? ' on' : ''}`, 'aria-pressed': String(x.id === pid) },
        h('strong', {}, x.name), h('small', {}, x.cost), cfg.keys?.[x.id] ? h('span', { class: 'badge ok' }, 'key added') : null);
      b.addEventListener('click', async () => { await save({ provider: x.id }); re(); });
      return b;
    })),
    note(p.keyHelp)));

  // Key
  const keyInput = h('input', { class: 'input mono', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: `${p.short} API key`, 'aria-label': `${p.short} API key` });
  keyInput.value = cfg.keys?.[pid] || '';
  const show = iconBtn('eye', 'Show or hide key', () => { keyInput.type = keyInput.type === 'password' ? 'text' : 'password'; });
  const keyWarn = h('p', { class: 'hint warn' });
  const checkKey = () => { const v = keyInput.value.trim(); keyWarn.textContent = v && !p.keyPattern.test(v) ? `This doesn't look like a ${p.short} key. Check you copied all of it.` : ''; };
  keyInput.addEventListener('input', checkKey);
  checkKey();
  page.appendChild(group(`${p.short} key`,
    h('div', { class: 'input-row' }, keyInput, show),
    keyWarn,
    h('div', { class: 'btn-row' },
      btn('Save key', { icon: 'check', cls: 'primary', onClick: async () => { const keys = { ...(aiSettings().keys || {}) }; const v = keyInput.value.trim(); if (v) keys[pid] = v; else delete keys[pid]; await save({ keys }); toast(v ? 'Key saved on this device' : 'Key removed'); re(); } }),
      cfg.keys?.[pid] ? btn('Test', { icon: 'bolt', onClick: () => testAI() }) : null,
      cfg.keys?.[pid] ? btn('Remove', { icon: 'trash', cls: 'ghost', onClick: async () => { const keys = { ...(aiSettings().keys || {}) }; delete keys[pid]; await save({ keys }); re(); } }) : null),
    note('Keys are stored only on this device. They are not synced and not included in backups. “Test” sends one tiny message (costs a fraction of a cent on paid plans).')));

  // Model
  const known = [...p.models];
  for (const m of cfg.modelCache?.[pid] || []) if (!known.some(k => k.id === m.id)) known.push(m);
  const curModel = activeModel(cfg);
  if (curModel && !known.some(k => k.id === curModel)) known.unshift({ id: curModel, label: curModel });
  const modelSel = select([{ value: '', label: known.length ? 'Choose a model…' : 'Load the list first' }, ...known.map(m => ({ value: m.id, label: `${m.label}${m.free ? ' (free)' : ''}${m.note ? ' — ' + m.note : ''}` }))], curModel, async v => { await save({ models: { ...(aiSettings().models || {}), [pid]: v } }); re(); }, { 'aria-label': 'Model' });
  const custom = h('input', { class: 'input mono', placeholder: 'or type a model id', autocapitalize: 'off', spellcheck: 'false' });
  page.appendChild(group('Model',
    modelSel,
    h('div', { class: 'input-row' }, custom, btn('Use', { onClick: async () => { const v = custom.value.trim(); if (!v) return; await save({ models: { ...(aiSettings().models || {}), [pid]: v } }); re(); } })),
    btn(`Load ${p.short}'s current models`, { icon: 'download', onClick: async () => {
      if (pid !== 'openrouter' && !cfg.keys?.[pid]) { toast('Save your key first.'); return; }
      const hide = toast('Loading models…', { duration: 20000 });
      try {
        // Keep the whole list (OpenRouter has hundreds): a paid model you want must not be cut off.
        const list = await listModels(pid, cfg.keys?.[pid]);
        await save({ modelCache: { ...(aiSettings().modelCache || {}), [pid]: list.slice(0, 2000).map(m => ({ id: m.id, label: m.label, free: m.free || undefined })) } });
        hide(); toast(`${list.length} models found`); re();
      } catch (e) { hide(); toast(e.message, { kind: 'error', duration: 6000 }); }
    } }),
    pid === 'anthropic' ? note('Sonnet 5.5 is the default: strong and well priced. Opus 5.5 is the most capable and costs more. Haiku 5.5 is the fastest and cheapest.') : null,
    pid === 'openrouter' ? note('Free models are listed first. They have daily limits and some may use your prompts for training — check each model’s page on OpenRouter.') : null,
    pid === 'gemini' ? note('Load the list to see the Gemini models your key can use (for example the Pro and Flash models).') : null));

  if (pid === 'anthropic') {
    page.appendChild(group('How hard Claude thinks',
      segmented([{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }], cfg.effort || 'low', v => save({ effort: v })),
      note('Low is fastest and cheapest — right for most chat. Medium or High think longer before answering (slower, more tokens).'),
      note('For Sonnet and Opus, Mindloft turns on Anthropic’s automatic fallback: if Claude declines a request for safety reasons, Anthropic may retry it on another Claude model. Replies show which model answered.')));
  }

  page.appendChild(limitGroup(save, offs));

  const instr = h('textarea', { class: 'input', rows: '4', placeholder: 'e.g. I am a university student. Answer briefly, in British English.' });
  instr.value = cfg.instructions || '';
  instr.addEventListener('change', () => save({ instructions: instr.value.trim() }));
  page.appendChild(group('Your instructions',
    instr, note('Added to every chat. Changing them makes Claude re-read earlier turns without its earlier private reasoning, which is fine.'),
    settingRow('Search my notes for each question', toggle(cfg.useNotes !== false, v => save({ useNotes: v }), 'Search my notes'), 'Finds up to 5 related notes on this device and sends them with your question. You can turn it off per chat.')));

  page.appendChild(group('Privacy',
    note('The assistant only works when you send a message. Then your message, any notes you attach, and the notes found by “Search my notes” go to the provider you chose, under their privacy terms. Nothing is sent in the background. Your chats are saved as notes in Mindloft.'),
    btn('Forget all keys and permissions', { icon: 'trash', cls: 'ghost', onClick: async () => { if (await confirmDialog('Remove every AI key from this device?', { ok: 'Remove', danger: true })) { await save({ keys: {}, consent: {} }); re(); } } })));

  async function testAI() {
    const c = aiSettings();
    if (!checkAiLimit()) return;
    const hide = toast('Testing…', { duration: 30000 });
    const use = newAiUse();
    try {
      const r = await streamChat({ provider: pid, key: c.keys?.[pid], model: activeModel(c), system: systemPrompt(c), sysHash: 'test', messages: [{ role: 'user', content: 'Reply with exactly: ready' }], effort: pid === 'anthropic' ? 'low' : undefined });
      hide();
      await recordAiUse(use); // the test is a real request, so it counts too
      if (r.stop === 'refusal') toast('The model declined the test message.', { kind: 'error' });
      else toast(`It works — ${modelLabel(pid, r.model)} replied: “${r.text.trim().slice(0, 60)}”`, { duration: 5000 });
    } catch (e) { hide(); toast(e.message, { kind: 'error', duration: 7000 }); }
  }
}

// Message limit: how many AI messages per period, and the reset times that start each period.
function limitGroup(save, offs) {
  const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
  const paintStatus = () => {
    const st = aiLimitStatus();
    status.textContent = !st.on
      ? 'Off: there is no limit on this device.'
      : `${st.used} of ${st.max} used since ${clockTime(st.start)}.${st.blocked ? ' Limit reached.' : ''} Next reset at ${clockTime(st.end)} (${untilText(st.end - Date.now())}).`;
  };
  const saveLimit = async patch => { await save({ limit: normalizeLimit({ ...aiLimit(), ...patch }) }); paintStatus(); };

  const lim = aiLimit();
  const maxIn = h('input', { class: 'input num-input', type: 'number', inputmode: 'numeric', min: '1', max: String(MAX_MESSAGES), step: '1', value: String(lim.max), 'aria-label': 'Messages per period' });
  const setMax = v => { const n = normalizeLimit({ max: v }).max; maxIn.value = String(n); return saveLimit({ max: n }); };
  maxIn.addEventListener('change', () => setMax(maxIn.value));
  const stepper = h('div', { class: 'input-row limit-stepper' },
    iconBtn('minus', 'One fewer', () => setMax((+maxIn.value || 1) - 1)), maxIn, iconBtn('plus', 'One more', () => setMax((+maxIn.value || 0) + 1)));

  const times = h('div', { class: 'limit-times' });
  const renderTimes = () => {
    const cur = aiLimit().resets;
    times.replaceChildren(...cur.map((t, i) => {
      const inp = h('input', { class: 'input', type: 'time', value: t, required: true, 'aria-label': `Reset time ${i + 1}` });
      inp.addEventListener('change', async () => {
        if (parseTime(inp.value) == null) { inp.value = t; return; } // cleared or invalid: keep the old time
        const next = aiLimit().resets.slice(); next[i] = inp.value;
        if (new Set(next).size < next.length) toast('That reset time is already in the list.');
        await saveLimit({ resets: next }); renderTimes();
      });
      const rm = iconBtn('close', `Remove reset time ${i + 1}`, async () => { await saveLimit({ resets: aiLimit().resets.filter((_, j) => j !== i) }); renderTimes(); });
      rm.disabled = cur.length <= 1;
      return h('div', { class: 'limit-time-row' }, h('span', { class: 'value' }, `Reset ${i + 1}`), inp, rm);
    }));
    addBtn.hidden = cur.length >= MAX_RESETS;
  };
  const addBtn = btn('Add a reset time', { icon: 'plus', cls: 'ghost', onClick: async () => {
    const cur = aiLimit().resets;
    // Suggest 12 hours after the last one, or the first free whole hour.
    let m = (parseTime(cur[cur.length - 1]) + 12 * 60) % 1440;
    while (cur.includes(formatHHMM(m))) m = (m + 60) % 1440;
    await saveLimit({ resets: [...cur, formatHHMM(m)] }); renderTimes();
  } });

  const onToggle = async v => { await saveLimit({ on: v }); body.hidden = !v; };
  const body = h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('span', { class: 'field-label', id: 'limit-max-label' }, 'Messages allowed per period'), stepper,
      h('span', { class: 'hint' }, 'Every message you send counts the same, short or long. So do Retry, Regenerate and Test.')),
    h('div', { class: 'field-label' }, 'Reset times'), times, addBtn,
    note('Each reset time gives you the full number of messages again. With 7:30 AM and 7:30 PM you get 7 in the morning-to-evening period and 7 more overnight. Keep one reset time for a strict 7 per 24 hours.'),
    note('A message counts once the AI service answers. It doesn’t count if the service never answers (no connection, a wrong key, a server error) or you press Stop before any text appears. Uses travel with your chats when sync is on, so the limit covers all your devices; the limit settings themselves are set on each device.'));
  body.hidden = !lim.on;
  renderTimes();
  paintStatus();
  const timer = setInterval(paintStatus, 20000);
  const off = S.on('settings', e => { if (e.key === 'aiUses') paintStatus(); });
  offs.push(() => clearInterval(timer), off);
  return group('Message limit',
    settingRow('Limit AI messages', toggle(lim.on, onToggle, 'Limit AI messages'), 'A cap you set for yourself, to keep costs and habits in check.'),
    status, body);
}

// ---------------------------------------------------------------------------
// Sync

/** Passphrase prompt used by sync (registered by main.js). */
export function askPassphrase({ mode = 'unlock', what = 'github' } = {}) {
  return new Promise(resolve => {
    let result = null;
    const p1 = h('input', { class: 'input', type: 'password', autocomplete: mode === 'create' ? 'new-password' : 'current-password', placeholder: 'Passphrase', 'aria-label': 'Passphrase' });
    const p2 = mode === 'create' ? h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Type it again', 'aria-label': 'Repeat passphrase' }) : null;
    const err = h('p', { class: 'error-text', role: 'alert' });
    const text = mode === 'create'
      ? (what === 'file' ? 'Choose a passphrase for your sync file. You will type the same one on your other devices.' : 'Choose a passphrase. Your notes are encrypted with it on this device before anything goes to GitHub. Use the same passphrase on your other devices.')
      : (what === 'file' ? 'This sync file is encrypted. Enter its passphrase.' : 'Enter your sync passphrase to unlock sync on this device.');
    const submit = () => {
      const v = p1.value;
      if (v.length < 8) { err.textContent = 'Use at least 8 characters.'; return; }
      if (p2 && p2.value !== v) { err.textContent = 'The two passphrases don’t match.'; return; }
      result = v; s.close();
    };
    for (const i of [p1, p2]) i?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    const s = sheet({
      title: mode === 'create' ? 'Choose a passphrase' : 'Passphrase', cls: 'sheet-small',
      content: h('div', { class: 'stack' }, h('p', { class: 'dialog-text' }, text), p1, p2, err,
        mode === 'create' ? note('Write it down somewhere safe. If you forget it, the synced copy can’t be decrypted — the notes on your devices are not affected.', 'warn') : null),
      actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn(mode === 'create' ? 'Set passphrase' : 'Unlock', { cls: 'primary', onClick: submit })],
      onClose: () => resolve(result),
    });
    setTimeout(() => p1.focus(), 80);
  });
}

function guessDevice() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows PC';
  if (/Android/.test(ua)) return 'Android';
  return 'Browser';
}

function syncSec(page, ctx, re, offs) {
  const st = syncStatus();
  const statusLine = h('div', { class: `sync-status s-${st.state}` }, h('span', { class: 'sync-dot' }), h('span', {}, statusText(st)));
  offs.push(S.on('sync', s => { statusLine.className = `sync-status s-${s.state}`; statusLine.lastChild.textContent = statusText(s); }));

  // ----- GitHub -----
  const c = githubConfig();
  if (isConfigured()) {
    const ghs = S.getLocalRaw('ghState', null);
    page.appendChild(group('GitHub (encrypted)', statusLine,
      settingRow('Repository', h('span', { class: 'value mono' }, `${c.owner}/${c.repo}`), `Branch ${c.branch || 'main'} · this device: ${c.deviceName || guessDevice()}`),
      ghs?.lastSyncAt ? note(`Last synced ${relTime(ghs.lastSyncAt)}.`) : null,
      h('div', { class: 'btn-row' },
        btn('Sync now', { icon: 'sync', cls: 'primary', onClick: async () => { try { const r = await syncNow({ interactive: true, throwErrors: true }); if (r) toast(syncStatus().message); } catch (e) { toast(e.message, { kind: 'error', duration: 7000 }); } re(); } }),
        btn('New token', { icon: 'key', onClick: async () => { const t = await promptDialog('New access token', { type: 'password', ok: 'Save', hint: 'Paste a fine-grained token with Contents: Read and write on this repository.' }); if (t && t.trim()) { await saveGithubConfig({ ...c, token: t.trim() }); toast('Token updated'); re(); } } }),
        btn('Lock', { icon: 'lock', cls: 'ghost', onClick: async () => { await S.db.setLocal('ghKey', null); location.reload(); } }),
        btn('Disconnect', { icon: 'close', cls: 'ghost danger', onClick: async () => { if (await confirmDialog('Stop syncing this device? Your notes stay on this device and in the repository.', { ok: 'Disconnect' })) { await disconnectGithub(); re(); } } })),
      note(`Sync runs when the app opens, about a minute after you stop editing, and when you leave the app. Photos and files up to ${formatBytes(MEDIA_LIMIT)} each are synced; larger ones stay on the device where you added them (backups still include them).`)));
  } else {
    const owner = h('input', { class: 'input', placeholder: 'your-github-username', autocapitalize: 'off', spellcheck: 'false', value: c?.owner || '' });
    const repo = h('input', { class: 'input', placeholder: 'mindloft-sync', autocapitalize: 'off', spellcheck: 'false', value: c?.repo || '' });
    const branch = h('input', { class: 'input', value: c?.branch || 'main', autocapitalize: 'off', spellcheck: 'false' });
    const token = h('input', { class: 'input mono', type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const dev = h('input', { class: 'input', value: c?.deviceName || guessDevice() });
    page.appendChild(group('GitHub (encrypted) — works on every device',
      h('div', { class: 'callout' },
        h('strong', {}, 'Already syncing on another device?'),
        h('p', {}, 'Skip steps 1 and 2. Fill in the ', h('strong', {}, 'same'), ' owner and repository as on that device, then an access token: the same one, or a new one made the same way (step 2). When asked, enter the ', h('strong', {}, 'same passphrase'), '. Don’t create a second repository.')),
      h('ol', { class: 'steps' },
        h('li', {}, h('strong', {}, 'First device only: '), 'on github.com, create a new ', h('strong', {}, 'private'), ' repository (for example “mindloft-sync”). Leave it empty.'),
        h('li', {}, 'Create a fine-grained personal access token: Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate. Under “Repository access” choose ', h('em', {}, 'Only select repositories'), ' and pick that repository. Under “Permissions” set ', h('strong', {}, 'Contents: Read and write'), '. Pick an expiry date you are happy with.'),
        h('li', {}, 'Fill in the fields below on each device, with the same passphrase.')),
      field('Owner (your username)', owner), field('Repository', repo),
      h('details', {}, h('summary', {}, 'More options'), field('Branch', branch), field('This device’s name', dev, 'Shown in the repository history.')),
      field('Access token', token, 'Stored only on this device.'),
      btn('Connect and sync', { icon: 'cloud', cls: 'primary wide', onClick: async () => {
        const cfg = { enabled: true, owner: owner.value.trim(), repo: repo.value.trim().replace(/\.git$/, ''), branch: branch.value.trim() || 'main', token: token.value.trim(), deviceName: dev.value.trim() || guessDevice() };
        if (!cfg.owner || !cfg.repo || !cfg.token) { toast('Fill in owner, repository and token.'); return; }
        const hide = toast('Checking the repository…', { duration: 20000 });
        try {
          const info = await checkRepo(ghClient(cfg));
          hide();
          if (!info.canPush) { toast('This token can’t write to the repository. Give it Contents: Read and write.', { kind: 'error', duration: 7000 }); return; }
          if (!info.private && !(await confirmDialog('This repository is PUBLIC. Your notes would still be encrypted, but anyone could download the encrypted files. Use a private repository instead?', { ok: 'Use it anyway', cancel: 'Go back', danger: true }))) return;
          await saveGithubConfig(cfg);
          const r = await syncNow({ interactive: true, throwErrors: true });
          toast(r ? `Sync is on — ${syncStatus().message}` : 'Sync is on', { duration: 5000 });
        } catch (e) { hide(); toast(e.message, { kind: 'error', duration: 8000 }); if (e.kind === 'locked') await saveGithubConfig({ ...cfg }); }
        re();
      } }),
      st.state === 'error' ? statusLine : null,
      note('Why GitHub? It’s free for private repositories, works on iPhone, iPad, Mac, Windows and Android, and keeps a history. Mindloft encrypts everything before upload, so GitHub only stores unreadable data.')));
  }

  // ----- iCloud Drive / file -----
  const fc = FS.fileSyncConfig();
  const opts = h('div', {},
    settingRow('Encrypt the file', toggle(fc.encrypt, v => FS.setFileSyncConfig({ encrypt: v }), 'Encrypt the file'), 'Asks for a passphrase the first time.'),
    settingRow('Include photos and files', toggle(fc.includeMedia !== false, v => FS.setFileSyncConfig({ includeMedia: v }), 'Include photos and files'), 'Bigger file, but complete.'));
  const linked = FS.canLinkFile();
  page.appendChild(group('iCloud Drive file (no account needed)',
    note('Keep one sync file in iCloud Drive (or Dropbox, OneDrive, a USB stick…). On iPhone and iPad: tap “Open sync file” to merge changes from your other devices, then “Save sync file” and choose iCloud Drive in the share sheet, replacing the old file.'),
    opts,
    h('div', { class: 'btn-row' },
      btn('Open sync file…', { icon: 'upload', onClick: () => openSyncFile(re) }),
      btn('Save sync file', { icon: 'download', cls: 'primary', onClick: () => saveSyncFile() })),
    fc.lastImport || fc.lastExport ? note(`Last opened ${fc.lastImport ? relTime(fc.lastImport) : 'never'} · last saved ${fc.lastExport ? relTime(fc.lastExport) : 'never'}.`) : null,
    linked ? h('div', { class: 'subgroup' },
      h('h4', { class: 'sub-title' }, ic('link', { size: 14 }), ' On this computer: one-tap sync'),
      fc.linkedName ? note(`Linked to “${fc.linkedName}”.`) : note('Link the sync file once (for example in your iCloud Drive folder). Then one tap merges and saves.'),
      h('div', { class: 'btn-row' },
        fc.linkedName ? btn('Sync with linked file', { icon: 'sync', cls: 'primary', onClick: async () => {
          const hide = toast('Syncing with the file…', { duration: 60000 });
          try { const r = await FS.syncLinkedFile({ askPassphrase }); hide(); toast(fileReport(r)); re(); } catch (e) { hide(); toast(e.message, { kind: 'error', duration: 7000 }); }
        } }) : null,
        btn(fc.linkedName ? 'Link another file' : 'Create sync file', { icon: 'file', onClick: async () => { try { await FS.linkFile({ existing: false }); re(); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { kind: 'error' }); } } }),
        btn('Link existing file', { icon: 'attach', cls: 'ghost', onClick: async () => { try { await FS.linkFile({ existing: true }); re(); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { kind: 'error' }); } } }),
        fc.linkedName ? btn('Unlink', { cls: 'ghost', onClick: async () => { await FS.unlinkFile(); re(); } }) : null)) : null));

  page.appendChild(group('How merging works',
    note('Edits to different notes always combine. If the same note was changed on two devices, the newer edit wins and the other one is kept as a “conflict copy” note, so nothing is lost. An edit wins over a deletion.')));
}

function statusText(st) {
  if (st.state === 'off') return 'GitHub sync is off';
  if (st.state === 'syncing') return st.message || 'Syncing…';
  if (st.state === 'ok') return `Synced ${st.at ? relTime(st.at) : ''}${st.message ? ' — ' + st.message : ''}`;
  if (st.state === 'offline') return st.message || 'Offline';
  if (st.state === 'locked') return st.message || 'Locked — tap Sync now and enter your passphrase';
  if (st.state === 'idle') return 'Waiting to sync';
  return st.message || 'Sync problem';
}

function fileReport(r) {
  if (!r) return 'Done';
  const parts = [];
  if (r.taken) parts.push(`${r.taken} updated from the file`);
  if (r.conflicts) parts.push(`${r.conflicts} conflict cop${r.conflicts === 1 ? 'y' : 'ies'}`);
  if (r.media) parts.push(`${r.media} file(s) added`);
  return parts.join(' · ') || 'Already up to date';
}

async function saveSyncFile() {
  const hide = toast('Preparing sync file…', { duration: 120000 });
  try {
    const { bytes, records } = await FS.buildSyncFile({ askPassphrase });
    hide();
    const res = await offerFile(new Blob([bytes], { type: 'application/zip' }), FS.FILE_NAME, { title: 'Sync file ready', text: 'Tap Save, choose “Save to Files”, pick iCloud Drive and replace the old “Mindloft Sync” file.' });
    if (res && res !== 'cancelled') { await FS.markExported(records); toast('Saved. Open it on your other devices.'); }
  } catch (e) { hide(); toast(e.message, { kind: 'error', duration: 7000 }); }
}

async function openSyncFile(re) {
  const [f] = await pickFiles({ accept: '.zip,application/zip' });
  if (!f) return;
  const hide = toast('Merging…', { duration: 120000 });
  try {
    const r = await FS.mergeSyncFile(await FS.readSyncFile(new Uint8Array(await f.arrayBuffer()), { askPassphrase }));
    hide();
    toast(fileReport(r), { action: 'Save file now', onAction: () => saveSyncFile(), duration: 8000 });
    re();
  } catch (e) { hide(); toast(e.message, { kind: 'error', duration: 7000 }); }
}

// ---------------------------------------------------------------------------
// Data

function dataSec(page, ctx, re) {
  const last = S.getLocalRaw('lastBackupAt', 0);
  page.appendChild(group('Backup',
    note(last ? `Last backup: ${formatDate(last, { time: true })}.` : 'No backup yet. A backup is one .zip file with everything (notes, settings of types and spaces, photos, audio, files).'),
    h('div', { class: 'btn-row' },
      btn('Download backup', { icon: 'download', cls: 'primary', onClick: async () => { await downloadBackup({ includeMedia: true }); re(); } }),
      btn('Without photos & files', { icon: 'download', cls: 'ghost', onClick: async () => { await downloadBackup({ includeMedia: false }); re(); } })),
    btn('Restore a backup…', { icon: 'upload', onClick: () => restoreFlow() })));

  page.appendChild(group('Import',
    note('From Capacities: make a full export of your space(s) as Markdown, which gives you a .zip file, and choose it here. Your notes, spaces, object types, properties, tags, daily notes, links between notes, images and files are brought in. You’ll see a preview first.'),
    note('Also works with any folder of Markdown files (Obsidian, Bear, Notion exports and similar).'),
    h('div', { class: 'btn-row' },
      btn('Choose export .zip…', { icon: 'upload', cls: 'primary', onClick: async () => { const fs = await pickFiles({ accept: '.zip,application/zip,application/x-zip-compressed' }); if (fs.length) importFlow(fs, re); } }),
      btn('Markdown files…', { icon: 'file', onClick: async () => { const fs = await pickFiles({ accept: '.md,.markdown,text/markdown,.csv,image/*,application/pdf', multiple: true }); if (fs.length) importFlow(fs, re); } }),
      'webkitdirectory' in document.createElement('input') && !/iPhone|iPad/.test(navigator.userAgent) ? btn('A folder…', { icon: 'inbox', cls: 'ghost', onClick: async () => { const fs = await pickFolder(); if (fs.length) importFlow(fs, re); } }) : null)));

  page.appendChild(group('Export',
    note('Readable Markdown files in folders (Space / Type / Title.md) with your photos and files. Opens in any notes app — no lock-in.'),
    btn('Export as Markdown', { icon: 'share', onClick: async () => {
      const hide = toast('Preparing export…', { duration: 120000 });
      try { const r = await exportMarkdown({}); hide(); await offerFile(r.blob, r.name, { title: 'Export ready', text: `${r.notes} notes as Markdown.` }); }
      catch (e) { hide(); toast('Export failed: ' + e.message, { kind: 'error' }); }
    } })));

  const storageBox = h('div', {}, note('Checking storage…'));
  page.appendChild(group('Storage on this device', storageBox));
  (async () => {
    const est = await S.storageEstimate();
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    storageBox.replaceChildren(
      settingRow('Used', h('span', { class: 'value' }, est.usage != null ? formatBytes(est.usage) : 'unknown'), est.quota ? `About ${formatBytes(est.quota)} available to Mindloft.` : null),
      settingRow('Kept safe from clean-up', h('span', { class: 'value' }, est.persisted ? 'Yes' : 'Not confirmed'), est.persisted ? 'The browser promised not to delete Mindloft’s data when space runs low.' : 'Ask the browser to keep your data. Opening Mindloft from the Home Screen also helps.'),
      !est.persisted ? btn('Ask to keep my data', { icon: 'lock', onClick: async () => { const ok = await S.requestPersist(); toast(ok ? 'Done — your data is kept.' : 'The browser decides this itself; keep regular backups.'); re(); } }) : null,
      !standalone ? note('Tip: on iPhone, add Mindloft to your Home Screen (Settings → Home Screen & Shortcuts). Its data is separate from Safari’s.', 'warn') : null);
  })();

  page.appendChild(group('Danger zone',
    btn('Erase everything on this device…', { icon: 'trash', cls: 'danger ghost', onClick: async () => {
      const t = await promptDialog('Erase this device', { ok: 'Erase', hint: 'This deletes all notes, files and settings on this device. Synced copies and backups are not touched. Type ERASE to confirm.' });
      if (t !== 'ERASE') { if (t != null) toast('Nothing was erased.'); return; }
      await S.resetEverything();
      location.hash = '#/';
      location.reload();
    } })));
}

function pickFolder() {
  return new Promise(resolve => {
    const input = h('input', { type: 'file', style: { position: 'fixed', left: '-9999px' } });
    input.webkitdirectory = true;
    input.multiple = true;
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

async function restoreFlow() {
  const [f] = await pickFiles({ accept: '.zip,application/zip' });
  if (!f) return;
  let info;
  try { info = await readBackup(f); } catch (e) { toast(e.message, { kind: 'error', duration: 6000 }); return; }
  const n = info.data.records.filter(r => r.kind === 'object' && !r.deleted).length;
  const when = info.data.exportedAt ? formatDate(info.data.exportedAt, { time: true }) : 'unknown date';
  let mode = 'merge';
  const s = sheet({
    title: 'Restore backup', cls: 'sheet-small',
    content: h('div', { class: 'stack' },
      h('p', { class: 'dialog-text' }, `Backup from ${when} with ${n} notes and ${info.media.size} files.`),
      segmented([{ value: 'merge', label: 'Merge' }, { value: 'replace', label: 'Replace all' }], mode, v => { mode = v; }),
      note('Merge adds what’s missing and keeps the newer version of each note. Replace all makes this device exactly like the backup (anything newer on this device is lost).')),
    actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn('Restore', { cls: 'primary', onClick: async () => {
      if (mode === 'replace' && !(await confirmDialog('Replace everything on this device with the backup?', { ok: 'Replace', danger: true }))) return;
      s.close();
      const hide = toast('Restoring…', { duration: 300000 });
      try {
        const r = await restoreBackup(f, { mode });
        hide();
        if (r.replaced) { await S.setSetting('ghState', null); await S.setSetting('fileSyncBase', null); location.hash = '#/'; location.reload(); return; }
        toast(`Restored: ${r.stats.added} added, ${r.stats.updated} updated, ${r.media} files${r.stats.conflicts ? `, ${r.stats.conflicts} conflict copies` : ''}.`, { duration: 6000 });
      } catch (e) { hide(); toast('Restore failed: ' + e.message, { kind: 'error', duration: 7000 }); }
    } })],
  });
}

async function importFlow(files, re) {
  const hide = toast('Reading files…', { duration: 300000 });
  let plan;
  try { plan = await planImport(files, { sourceName: 'Imported' }); }
  catch (e) { hide(); toast('Import failed: ' + e.message, { kind: 'error', duration: 7000 }); return; }
  hide();
  if (!plan.docs.length) { toast('No notes found in these files.', { kind: 'error' }); return; }
  let spaceMode = plan.spaces.length > 1 ? 'separate' : 'current';
  let skipExisting = true;
  const typeName = key => S.typeOf(key)?.plural || plan.customTypes.find(t => t.key === key)?.name || key;
  const spacesTable = h('div', { class: 'import-spaces' }, plan.spaces.map(sp => h('div', { class: 'import-space' },
    h('strong', {}, sp.name, h('small', {}, ` · ${sp.count} items`)),
    h('div', { class: 'chips' }, Object.entries(sp.types).map(([k, n]) => h('span', { class: 'chip' }, `${typeName(k)}: ${n}`))))));
  const progress = h('p', { class: 'hint', 'aria-live': 'polite' });
  const s = sheet({
    title: 'Import preview', full: true,
    content: h('div', { class: 'stack' },
      h('div', { class: 'stat-row' },
        stat(plan.stats.notes, 'notes'), stat(plan.stats.media, 'files'), stat(plan.stats.tags, 'tags'), stat(plan.spaces.length, plan.spaces.length === 1 ? 'space' : 'spaces')),
      spacesTable,
      plan.customTypes.length ? note(`New object types: ${plan.customTypes.map(t => t.name).join(', ')}`) : null,
      plan.collections.length ? note(`Collections become tags: ${plan.collections.map(c => `#${c.tag} (${c.count})`).join(', ')}`) : null,
      settingRow('Spaces', segmented([{ value: 'separate', label: 'Keep separate' }, { value: 'current', label: 'All into current space' }], spaceMode, v => { spaceMode = v; })),
      settingRow('Skip notes that already exist', toggle(skipExisting, v => { skipExisting = v; }, 'Skip existing'), 'Same title in the same space. Daily notes are merged instead.'),
      plan.warnings.length ? h('details', {}, h('summary', {}, `${plan.warnings.length} note(s) about this import`), h('ul', { class: 'warnings' }, plan.warnings.slice(0, 100).map(w => h('li', {}, w)))) : null,
      progress),
    actions: [btn('Cancel', { cls: 'ghost', onClick: () => s.close() }), btn(`Import ${plan.stats.notes} notes`, { cls: 'primary', onClick: async e => {
      const b = e.currentTarget; b.disabled = true;
      try {
        const r = await applyImport(plan, { spaceMode, skipExisting, onProgress: p => { progress.textContent = `${p.step === 'media' ? 'Copying files' : 'Adding notes'}… ${p.done} / ${p.total}`; } });
        s.close();
        sheet({ title: 'Import finished', cls: 'sheet-small', content: h('div', { class: 'stack' },
          h('p', { class: 'dialog-text' }, `${r.notes} notes and ${r.media} files imported${r.spaces ? ` into ${r.spaces} new space(s)` : ''}.`),
          r.skipped ? note(`${r.skipped} skipped because they already existed.`) : null,
          r.mergedDaily ? note(`${r.mergedDaily} daily note(s) merged with existing days.`) : null,
          r.failedMedia ? note(`${r.failedMedia} file(s) could not be read.`, 'warn') : null,
          btn('Go to Home', { cls: 'primary', onClick: () => { closeAllAndGo('#/'); } })) });
        re();
      } catch (err) { b.disabled = false; progress.textContent = ''; toast('Import failed: ' + err.message, { kind: 'error', duration: 8000 }); }
    } })],
  });
}

function closeAllAndGo(hash) { closeAllSheets(); go(hash); }
function stat(n, label) { return h('div', { class: 'stat' }, h('strong', {}, String(n)), h('small', {}, label)); }

// ---------------------------------------------------------------------------
// Home Screen & Shortcuts

function shortcutsSec(page) {
  const base = location.origin + location.pathname;
  const links = [
    ['Quick capture', '#/capture'],
    ['Capture this text', '#/capture?text=TEXT'],
    ['Brain Dump', '#/braindump'],
    ["Today's note", '#/today'],
    ['Search', '#/search?q=WORDS'],
    ['New page', '#/new/page'],
    ['Tasks', '#/tasks'],
    ['Ask AI', '#/ai/new?q=QUESTION'],
    ['Map', '#/graph'],
  ];
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  page.appendChild(group('Put Mindloft on your Home Screen',
    standalone ? note('You’re using the Home Screen app. ✓', 'ok') : null,
    h('ol', { class: 'steps' },
      h('li', {}, 'Open this page in Safari on your iPhone or iPad.'),
      h('li', {}, 'Tap the Share button, then “Add to Home Screen”. Keep “Open as Web App” on if you see it.'),
      h('li', {}, 'Open Mindloft from its new icon. It runs full-screen and works offline.')),
    note('No App Store and no licence are needed for your own use. Note: the Home Screen app keeps its own data, separate from Safari — use the Home Screen app as your main place.', 'warn')));
  page.appendChild(group('Links for Shortcuts, widgets and bookmarks',
    note('Replace the CAPITAL words. In the Shortcuts app use “URL” then “Open URLs”.'),
    h('div', { class: 'list' }, links.map(([label, hash]) => {
      const url = base + hash;
      return h('div', { class: 'link-row' }, h('div', {}, h('strong', {}, label), h('code', {}, hash)),
        iconBtn('copy', `Copy link for ${label}`, async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url, { duration: 8000 }); } }));
    })),
    note('Good to know on iPhone: Shortcuts opens links in Safari, not in the Home Screen app, and Safari has its own separate copy of Mindloft. To make captures from Shortcuts reach your Home Screen app, turn on GitHub sync in both. On a computer, links open in your browser where Mindloft already is.', 'warn')));
  page.appendChild(group('Keyboard (iPad keyboard or computer)',
    h('div', { class: 'kbd-list' }, [
      ['⌘K', 'Search and commands'], ['⌘Z / ⇧⌘Z', 'Undo / redo'], ['Tab / ⇧Tab', 'Indent / outdent'], ['⌘B / ⌘I', 'Bold / italic'], ['⇧⌘H', 'Highlight'],
      ['⌘Enter', 'Check / uncheck a to-do'], ['⌘A twice', 'Select all blocks'], ['[[', 'Link a note'], ['#', 'Add a tag'], ['@', 'Mention a note'], ['Esc', 'Close / stop selecting'],
    ].map(([k, d]) => h('div', { class: 'kbd-row' }, h('kbd', {}, k), h('span', {}, d))))));
}

// ---------------------------------------------------------------------------
// About

function aboutSec(page) {
  page.appendChild(group(`Mindloft ${APP_VERSION}`,
    note('A private, offline-first second brain: notes, tags, daily notes, tasks, a map of connections, charts, an AI assistant and sync — made for personal use.'),
    note('Built with plain web technology and no third-party code, fonts or icons, so there are no outside licences to follow. It is not affiliated with Capacities or any other app.')));
  page.appendChild(group('Privacy',
    h('ul', { class: 'plain-list' },
      h('li', {}, 'No accounts, ads, analytics or trackers.'),
      h('li', {}, 'Your notes live on this device (in the browser’s storage for this app).'),
      h('li', {}, 'Data leaves the device only when you turn something on: GitHub sync (encrypted on the device first), a sync file you save, a backup you download, or an AI message you send.'),
      h('li', {}, 'API keys and access tokens stay on this device; they are not synced or put in backups.'))));
}
