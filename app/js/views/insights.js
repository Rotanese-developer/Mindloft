// Mindloft — Insights: a few honest charts about your own notes (all computed on this device).

import * as S from '../store.js';
import { h, ic, iconBtn, segmented } from '../ui.js';
import { renderChart } from '../charts.js';
import { textStats } from '../core/text.js';
import { localDateKey, addDays, parseDateKey } from '../core/util.js';
import { go } from '../router.js';

function weekStartKey(ts, ws) {
  const d = new Date(ts);
  const diff = (d.getDay() - ws + 7) % 7;
  d.setDate(d.getDate() - diff);
  return localDateKey(d);
}

export function weeklyCounts(timestamps, weeks, ws = 0, now = Date.now()) {
  const thisWeek = weekStartKey(now, ws);
  const keys = [];
  for (let i = weeks - 1; i >= 0; i--) keys.push(addDays(thisWeek, -7 * i));
  const counts = new Map(keys.map(k => [k, 0]));
  for (const t of timestamps) { const k = weekStartKey(t, ws); if (counts.has(k)) counts.set(k, counts.get(k) + 1); }
  return keys.map(k => [parseDateKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), counts.get(k)]);
}

export function insightsView(ctx) {
  const host = ctx.host;
  let weeks = 12;
  host.appendChild(h('header', { class: 'topbar' },
    iconBtn('back', 'Back', () => (history.length > 1 ? history.back() : go('#/'))),
    h('div', { class: 'topbar-title' }, h('span', {}, 'Insights'), h('small', {}, `${S.currentSpace()?.name || ''}`)),
    h('span', { class: 'topbar-spacer' })));
  const body = h('div', { class: 'insights' });
  const range = segmented([{ value: 8, label: '8 weeks' }, { value: 12, label: '12 weeks' }, { value: 26, label: '6 months' }], weeks, v => { weeks = v; render(); });
  host.appendChild(h('div', { class: 'page' }, h('div', { class: 'filter-row' }, range), body));

  function render() {
    body.replaceChildren();
    const ws = Number(S.getSetting('weekStart')) || 0;
    const objs = S.objects();
    const tasks = S.allTasks();
    let words = 0;
    for (const o of objs) words += textStats(o.blocks).words;
    const open = tasks.filter(t => !t.block.checked).length;
    const overdue = tasks.filter(t => !t.block.checked && t.block.due && t.block.due < localDateKey()).length;
    body.appendChild(h('div', { class: 'stat-tiles' },
      tile('Notes', objs.length.toLocaleString()), tile('Words written', words.toLocaleString()),
      tile('Open tasks', open.toLocaleString()), tile('Overdue', overdue.toLocaleString()),
      tile('Tags', S.allTags().length.toLocaleString()), tile('Links', objs.reduce((a, o) => a + S.outgoing(o).resolved.length, 0).toLocaleString())));
    const created = weeklyCounts(objs.map(o => o.createdAt), weeks, ws);
    body.appendChild(card(renderChart({ kind: 'column', title: 'Notes created per week', subtitle: `Week starting · last ${weeks} weeks`, rows: created })));
    const done = weeklyCounts(tasks.filter(t => t.block.checked && t.block.doneAt).map(t => t.block.doneAt), weeks, ws);
    body.appendChild(card(renderChart({ kind: 'line', title: 'Tasks completed per week', subtitle: 'Counts tasks checked off in Mindloft', rows: done })));
    const byType = new Map();
    for (const o of objs) byType.set(o.typeId, (byType.get(o.typeId) || 0) + 1);
    body.appendChild(card(renderChart({ kind: 'bar', title: 'Notes by type', rows: [...byType].map(([t, n]) => [S.typeOf(t)?.plural || t, n]) })));
    const tags = S.allTags().filter(t => t.count).slice(0, 10);
    if (tags.length) body.appendChild(card(renderChart({ kind: 'bar', title: 'Most used tags (top 10)', rows: tags.map(t => ['#' + t.name, t.count]) })));
    const tAll = tasks.length;
    if (tAll) body.appendChild(card(renderChart({ kind: 'split', title: 'Tasks by status', rows: [['Done', tAll - open], ['Open, not overdue', open - overdue], ['Overdue', overdue]] })));
  }
  function tile(label, value) { return h('div', { class: 'stat-tile' }, h('div', { class: 'st-label' }, label), h('div', { class: 'st-value' }, value)); }
  function card(el) { return h('section', { class: 'chart-card' }, el); }
  render();
  return {};
}

export { ic };
