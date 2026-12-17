// Mindloft — Tasks: every to-do from every note, grouped by when it is due.

import * as S from '../store.js';
import { h, ic, iconBtn, menu, toast, segmented, dueLabel, displayTitle, emptyState, dailyTitle } from '../ui.js';
import { renderInline } from '../render.js';
import { localDateKey, addDays, parseDateKey } from '../core/util.js';
import { newBlock } from '../core/markdown.js';
import { icon } from '../icons.js';
import { dueSheet } from '../editor.js';
import { go } from '../router.js';

export function groupTasks(tasks, today = localDateKey()) {
  const groups = { overdue: [], today: [], tomorrow: [], week: [], later: [], none: [] };
  const tomorrow = addDays(today, 1), week = addDays(today, 7);
  for (const t of tasks) {
    const d = t.block.due;
    if (!d) groups.none.push(t);
    else if (d < today) groups.overdue.push(t);
    else if (d === today) groups.today.push(t);
    else if (d === tomorrow) groups.tomorrow.push(t);
    else if (d <= week) groups.week.push(t);
    else groups.later.push(t);
  }
  const by = (a, b) => (b.block.priority || 0) - (a.block.priority || 0) || String(a.block.due || '').localeCompare(String(b.block.due || '')) || b.obj.updatedAt - a.obj.updatedAt;
  for (const k of Object.keys(groups)) groups[k].sort(by);
  return groups;
}

export function tasksView(ctx) {
  const host = ctx.host;
  host.classList.add('view-tasks');
  let mode = ctx.query.get('show') === 'done' ? 'done' : 'open';
  host.appendChild(h('header', { class: 'topbar' }, h('div', { class: 'topbar-title' }, h('span', {}, 'Tasks')), h('span', { class: 'topbar-spacer' }),
    segmented([{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }], mode, v => { mode = v; render(); })));
  // Quick add
  let due = localDateKey();
  const input = h('input', { class: 'input', placeholder: 'Add a task…', enterkeyhint: 'done', 'aria-label': 'New task' });
  const dueBtn = h('button', { type: 'button', class: 'chip on' }, ic('calendar', { size: 14 }), h('span', {}, 'Today'));
  dueBtn.addEventListener('click', () => {
    menu([['Today', localDateKey()], ['Tomorrow', addDays(localDateKey(), 1)], ['Next week', addDays(localDateKey(), 7)], ['No date', '']].map(([l, v]) => ({ label: l, checked: due === v, onClick: () => { due = v; dueBtn.lastChild.textContent = l; dueBtn.classList.toggle('on', !!v); } })), { title: 'Due' });
  });
  const add = async () => {
    const text = input.value.trim();
    if (!text) return;
    const key = localDateKey();
    const d = await S.getOrCreateDaily(key, S.currentSpaceId(), () => dailyTitle(parseDateKey(key)));
    const cur = S.get(d.id);
    const keep = (cur.blocks || []).filter(b => !(b.type === 'p' && !b.text && cur.blocks.length === 1));
    await S.updateObject(d.id, { blocks: [...keep, newBlock('todo', text, { checked: false, ...(due ? { due } : {}) })] });
    input.value = '';
    toast("Added to today's note");
    render();
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
  const list = h('div', { class: 'task-groups' });
  host.appendChild(h('div', { class: 'page' }, h('div', { class: 'task-add' }, input, dueBtn, h('button', { type: 'button', class: 'btn primary small', onclick: add }, 'Add')), list));

  function render() {
    list.replaceChildren();
    const all = S.allTasks();
    if (mode === 'done') {
      const done = all.filter(t => t.block.checked).sort((a, b) => (b.block.doneAt || b.obj.updatedAt) - (a.block.doneAt || a.obj.updatedAt)).slice(0, 200);
      if (!done.length) { list.appendChild(emptyState('check', 'Nothing done yet', 'Completed tasks show up here.')); return; }
      list.appendChild(group('Completed', done));
      return;
    }
    const open = all.filter(t => !t.block.checked);
    if (!open.length) { list.appendChild(emptyState('tasks', 'No open tasks', 'Add one above, or type [ ] at the start of any line in a note.')); return; }
    const g = groupTasks(open);
    const labels = { overdue: 'Overdue', today: 'Today', tomorrow: 'Tomorrow', week: 'Next 7 days', later: 'Later', none: 'No date' };
    for (const [k, label] of Object.entries(labels)) if (g[k].length) list.appendChild(group(label, g[k], k));
  }

  function group(label, items, key = '') {
    const sec = h('section', { class: `task-group g-${key}` }, h('h3', { class: 'section-title' }, label, h('span', { class: 'count' }, String(items.length))));
    for (const t of items) sec.appendChild(taskRow(t));
    return sec;
  }

  function taskRow({ obj, block }) {
    const chk = h('button', { type: 'button', class: 'chk', role: 'checkbox', 'aria-checked': block.checked ? 'true' : 'false', 'aria-label': block.checked ? 'Mark not done' : 'Mark done', html: block.checked ? icon('check', { size: 14 }) : '' });
    const text = h('div', { class: 'task-text' });
    text.innerHTML = renderInline(block.text, { resolve: t => S.resolveLink(t, obj.spaceId), tagColor: S.tagColor }) || '<span class="dim">(empty task)</span>';
    const meta = h('div', { class: 'task-meta' });
    if (block.due) meta.appendChild(h('span', { class: `due-chip${!block.checked && block.due < localDateKey() ? ' overdue' : ''}${block.due === localDateKey() ? ' today' : ''}` }, ic('calendar', { size: 12 }), dueLabel(block.due)));
    if (block.priority) meta.appendChild(h('span', { class: `prio p${block.priority}` }, ic('flag', { size: 12 }), ['', 'Low', 'Medium', 'High'][block.priority]));
    meta.appendChild(h('a', { class: 'task-src', href: `#/o/${encodeURIComponent(obj.id)}?b=${encodeURIComponent(block.id)}` }, displayTitle(obj)));
    const row = h('div', { class: `task-row${block.checked ? ' done' : ''}` }, chk, h('div', { class: 'task-body' }, text, meta), iconBtn('more', 'Task options', () => taskMenu(obj, block)));
    chk.addEventListener('click', async () => {
      await S.toggleTask(obj.id, block.id);
      const nowChecked = !block.checked;
      row.classList.toggle('done', nowChecked);
      chk.innerHTML = nowChecked ? icon('check', { size: 14 }) : '';
      chk.setAttribute('aria-checked', String(nowChecked));
      toast(nowChecked ? 'Done' : 'Marked as not done', { action: 'Undo', onAction: async () => { await S.toggleTask(obj.id, block.id); render(); } });
      setTimeout(render, 700);
    });
    return row;
  }

  function taskMenu(obj, block) {
    menu([
      { label: 'Due date & priority', icon: 'calendar', onClick: async () => { const r = await dueSheet(block); if (r) { await S.updateBlock(obj.id, block.id, r); render(); } } },
      { label: 'Open in note', icon: 'page', onClick: () => go(`#/o/${encodeURIComponent(obj.id)}?b=${encodeURIComponent(block.id)}`) },
      { label: 'Delete task', icon: 'trash', danger: true, onClick: async () => { const o = S.get(obj.id); await S.updateObject(obj.id, { blocks: o.blocks.filter(b => b.id !== block.id) }); toast('Task deleted'); render(); } },
    ]);
  }

  render();
  const off = S.on('change', e => { if (e.source !== 'tasks') render(); });
  return { destroy: off };
}
