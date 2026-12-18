// Mindloft — Home: space switcher, Brain Dump / Today, pinned, recent, types, tags.

import * as S from '../store.js';
import { h, ic, iconBtn, objRow, tagPill, emptyState, formatDateKey, btn } from '../ui.js';
import { isConfigured } from '../sync/sync.js';
import { fileSyncConfig } from '../sync/filesync.js';
import { localDateKey } from '../core/util.js';
import { go } from '../router.js';
import { openBrainDump, openToday, spaceSwitcher, newObject } from './common.js';
import { card } from './lists.js';

export function homeView(ctx) {
  const host = ctx.host;
  host.classList.add('view-home');
  const render = () => {
    host.replaceChildren();
    const sp = S.currentSpace();
    const linked = [...S.visibleSpaceIds()].filter(x => x !== sp?.id).map(x => S.get(x)?.name).filter(Boolean);
    host.appendChild(h('header', { class: 'topbar home-top' },
      h('button', { type: 'button', class: 'space-btn', onclick: spaceSwitcher, 'aria-label': 'Switch space' },
        h('span', { class: `space-ico c-${sp?.color || 'violet'}` }, sp?.icon || '🧠'),
        h('span', { class: 'space-name' }, h('strong', {}, sp?.name || 'Space'), linked.length ? h('small', {}, `+ ${linked.join(', ')}`) : null),
        ic('down', { size: 16 })),
      h('span', { class: 'topbar-spacer' }),
      h('span', { class: 'sync-dot', id: 'sync-dot', title: 'Sync status' }),
      iconBtn('settings', 'Settings', () => go('#/settings'))));
    const page = h('div', { class: 'page home' });
    host.appendChild(page);

    const today = localDateKey();
    const tasks = S.allTasks().filter(t => !t.block.checked);
    const dueToday = tasks.filter(t => t.block.due && t.block.due <= today).length;
    page.appendChild(h('p', { class: 'home-date' }, formatDateKey(today)));
    if (showSyncHint()) page.appendChild(syncHint());
    page.appendChild(h('div', { class: 'quick-tiles' },
      tile('brain', 'Brain Dump', 'Capture anything', () => openBrainDump(), 'violet'),
      tile('calendarDay', 'Today', 'Daily note', () => openToday(), 'amber'),
      tile('tasks', 'Tasks', dueToday ? `${dueToday} due` : `${tasks.length} open`, () => go('#/tasks'), dueToday ? 'red' : 'teal'),
      tile('graph', 'Map', 'Connections', () => go('#/graph'), 'blue')));

    const pinned = S.objects().filter(o => o.pinned).sort((a, b) => b.updatedAt - a.updatedAt);
    if (pinned.length) page.appendChild(section('Pinned', 'pin', h('div', { class: 'card-row' }, pinned.map(card))));

    const rec = S.recents(8).filter(o => S.visibleSpaceIds().has(o.spaceId));
    page.appendChild(section('Recently opened', 'clock', rec.length ? h('div', { class: 'list' }, rec.map(o => objRow(o))) : h('p', { class: 'hint' }, 'Notes you open will show up here.')));

    const counts = new Map();
    for (const o of S.objects()) counts.set(o.typeId, (counts.get(o.typeId) || 0) + 1);
    const types = S.types().filter(t => counts.get(t.id) || ['page', 'book', 'person', 'weblink', 'image', 'audio'].includes(t.id));
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    page.appendChild(section('Collections', 'type', h('div', { class: 'type-grid' },
      typeTile({ id: 'all', plural: 'All notes', icon: 'grid', color: 'slate' }, total),
      types.map(t => typeTile(t, counts.get(t.id) || 0)))));

    const tags = S.allTags().slice(0, 16);
    if (tags.length) page.appendChild(section('Tags', 'tag', h('div', { class: 'chips' }, tags.map(t => tagPill(t.name)), h('button', { type: 'button', class: 'chip', onclick: () => go('#/tags') }, 'All tags'))));

    page.appendChild(h('div', { class: 'home-links' },
      link('chart', 'Insights', '#/insights'), link('history', 'Trash', '#/trash'), link('settings', 'Settings', '#/settings')));
    if (!total) page.appendChild(emptyState('sparkle', 'Your second brain is empty', 'Tap + to capture your first thought, or import your notes in Settings → Data.'));
  };
  function tile(icon, title, sub, onClick, color) {
    const b = h('button', { type: 'button', class: 'quick-tile' }, h('span', { class: `qt-ico c-${color}` }, ic(icon, { size: 22 })), h('span', { class: 'qt-title' }, title), h('span', { class: 'qt-sub' }, sub));
    b.addEventListener('click', onClick);
    return b;
  }
  function typeTile(t, n) {
    const b = h('button', { type: 'button', class: 'type-tile' }, h('span', { class: `obj-icon c-${t.color}` }, ic(t.icon, { size: 18 })), h('span', { class: 'tt-name' }, t.plural || t.name), h('span', { class: 'tt-count' }, String(n)));
    b.addEventListener('click', () => go(`#/type/${encodeURIComponent(t.id)}`));
    b.addEventListener('contextmenu', e => { e.preventDefault(); if (t.id !== 'all') newObject(t.id); });
    return b;
  }
  // On a device where no sync is set up (for example a new iPhone), say how to bring
  // the notes from your other devices here. Hidden for good once sync is on or dismissed.
  function showSyncHint() {
    if (isConfigured() || S.getLocalRaw('syncHintDismissed', false)) return false;
    const fc = fileSyncConfig();
    return !(fc.lastImport || fc.lastExport || fc.linkedName);
  }
  function syncHint() {
    return h('section', { class: 'sync-hint', 'aria-label': 'Set up sync' },
      h('span', { class: 'sync-hint-ico' }, ic('sync', { size: 20 })),
      h('div', { class: 'sync-hint-body' },
        h('strong', {}, 'Using Mindloft on another device too?'),
        h('p', {}, 'Notes stay on each device until you turn on sync. Connect this device to see the same notes everywhere.'),
        h('div', { class: 'btn-row' },
          btn('Set up sync', { icon: 'sync', cls: 'primary', onClick: () => go('#/settings/sync') }),
          btn('Not now', { cls: 'ghost', onClick: async () => { await S.setSetting('syncHintDismissed', true); render(); } }))));
  }
  function section(title, icon, body) { return h('section', { class: 'home-section' }, h('h2', { class: 'section-title' }, ic(icon, { size: 16 }), title), body); }
  function link(icon, label, hash) { const a = h('a', { class: 'home-link', href: hash }, ic(icon, { size: 16 }), label); return a; }
  render();
  const off1 = S.on('change', e => { if (!e.silent) render(); });
  const off2 = S.on('settings', e => { if (['currentSpace', 'includeLinkedSpaces', 'dateFormat'].includes(e.key)) render(); });
  return { destroy() { off1(); off2(); } };
}
