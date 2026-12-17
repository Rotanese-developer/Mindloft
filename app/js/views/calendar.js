// Mindloft — Calendar: daily notes, due tasks and notes created on each day.

import * as S from '../store.js';
import { h, ic, iconBtn, btn, objRow, formatDateKey, dueLabel } from '../ui.js';
import { localDateKey, parseDateKey, addDays } from '../core/util.js';
import { renderInline } from '../render.js';
import { go } from '../router.js';
import { openDaily } from './common.js';

export function calendarView(ctx) {
  const host = ctx.host;
  host.classList.add('view-calendar');
  const today = localDateKey();
  let month = ctx.params.month && /^\d{4}-\d{2}$/.test(ctx.params.month) ? ctx.params.month : today.slice(0, 7);
  let selected = ctx.query.get('d') || (month === today.slice(0, 7) ? today : month + '-01');
  const title = h('span', {});
  host.appendChild(h('header', { class: 'topbar' },
    h('div', { class: 'topbar-title' }, title), h('span', { class: 'topbar-spacer' }),
    iconBtn('back', 'Previous month', () => shift(-1)),
    h('button', { type: 'button', class: 'chip', onclick: () => { month = today.slice(0, 7); selected = today; render(); } }, 'Today'),
    iconBtn('forward', 'Next month', () => shift(1))));
  const grid = h('div', { class: 'cal-grid', role: 'grid' });
  const day = h('div', { class: 'cal-day' });
  host.appendChild(h('div', { class: 'page' }, grid, day));

  function shift(n) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    month = localDateKey(d).slice(0, 7);
    selected = month === today.slice(0, 7) ? today : month + '-01';
    render();
  }

  function index() {
    const spaceIds = S.visibleSpaceIds();
    const daily = new Map(), due = new Map(), created = new Map();
    for (const o of S.objects({ spaceIds })) {
      if (o.typeId === 'daily') { const k = o.data?.daily || o.props?.date; if (k) daily.set(k, o); }
      else { const k = localDateKey(new Date(o.createdAt)); created.set(k, (created.get(k) || 0) + 1); }
      for (const b of o.blocks || []) if (b.type === 'todo' && b.due && !b.checked) due.set(b.due, (due.get(b.due) || 0) + 1);
    }
    return { daily, due, created };
  }

  function render() {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    title.textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    history.replaceState(null, '', `#/calendar/${month}?d=${selected}`);
    const ws = Number(S.getSetting('weekStart')) || 0;
    const idx = index();
    grid.replaceChildren();
    const names = [];
    for (let i = 0; i < 7; i++) names.push(new Date(2024, 0, 7 + ((i + ws) % 7)).toLocaleDateString(undefined, { weekday: 'narrow' }));
    for (const n of names) grid.appendChild(h('div', { class: 'cal-dow', role: 'columnheader' }, n));
    const lead = (first.getDay() - ws + 7) % 7;
    let key = addDays(localDateKey(first), -lead);
    for (let i = 0; i < 42; i++) {
      const d = parseDateKey(key);
      const inMonth = d.getMonth() === m - 1;
      if (i >= 35 && !inMonth) break;
      const k = key;
      const cell = h('button', { type: 'button', class: `cal-cell${inMonth ? '' : ' out'}${k === today ? ' today' : ''}${k === selected ? ' sel' : ''}`, role: 'gridcell', 'aria-label': formatDateKey(k) },
        h('span', { class: 'cal-num' }, String(d.getDate())),
        h('span', { class: 'cal-dots' },
          idx.daily.has(k) ? h('span', { class: 'cd note', title: 'Daily note' }) : null,
          idx.due.get(k) ? h('span', { class: 'cd task', title: `${idx.due.get(k)} due` }) : null,
          idx.created.get(k) ? h('span', { class: 'cd made', title: `${idx.created.get(k)} created` }) : null));
      cell.addEventListener('click', () => { selected = k; if (!inMonth) month = k.slice(0, 7); render(); });
      grid.appendChild(cell);
      key = addDays(key, 1);
    }
    renderDay(idx);
  }

  function renderDay(idx) {
    day.replaceChildren();
    const note = idx.daily.get(selected);
    day.appendChild(h('div', { class: 'cal-day-head' }, h('h2', {}, formatDateKey(selected)),
      btn(note ? 'Open daily note' : 'Create daily note', { icon: 'calendarDay', cls: note ? 'ghost small' : 'primary small', onClick: () => openDaily(selected) })));
    if (note) {
      const prev = (note.blocks || []).filter(b => b.text).slice(0, 4);
      if (prev.length) day.appendChild(h('div', { class: 'cal-preview' }, prev.map(b => h('p', { html: renderInline(b.text, { resolve: t => S.resolveLink(t), tagColor: S.tagColor }) }))));
    }
    const tasks = S.allTasks().filter(t => t.block.due === selected);
    if (tasks.length) {
      day.appendChild(h('h3', { class: 'section-title' }, ic('tasks', { size: 14 }), `Due ${dueLabel(selected).toLowerCase() === 'today' ? 'today' : 'this day'}`));
      for (const t of tasks) day.appendChild(h('a', { class: `cal-task${t.block.checked ? ' done' : ''}`, href: `#/o/${encodeURIComponent(t.obj.id)}?b=${encodeURIComponent(t.block.id)}` }, ic(t.block.checked ? 'check' : 'checkbox', { size: 16 }), h('span', { html: renderInline(t.block.text, {}) })));
    }
    const made = S.objects().filter(o => o.typeId !== 'daily' && localDateKey(new Date(o.createdAt)) === selected);
    const edited = S.objects().filter(o => o.typeId !== 'daily' && localDateKey(new Date(o.updatedAt)) === selected && !made.includes(o));
    if (made.length) { day.appendChild(h('h3', { class: 'section-title' }, ic('plus', { size: 14 }), 'Created')); for (const o of made) day.appendChild(objRow(o)); }
    if (edited.length) { day.appendChild(h('h3', { class: 'section-title' }, ic('edit', { size: 14 }), 'Edited')); for (const o of edited.slice(0, 30)) day.appendChild(objRow(o)); }
  }

  render();
  const off = S.on('change', render);
  return { destroy: off };
}

export { go };
