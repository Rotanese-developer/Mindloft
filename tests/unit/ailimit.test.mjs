// AI message limit: periods between reset times, counting, settings clean-up.
// Runs in a time zone with daylight saving so the DST edges are covered.
process.env.TZ = 'America/New_York';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTime, normalizeLimit, periodAt, countUses, limitStatus, pruneUses, untilText, DEFAULT_LIMIT } from '../../app/js/core/ailimit.js';

const at = (y, mo, d, h, mi = 0, s = 0) => +new Date(y, mo - 1, d, h, mi, s);
const R = ['07:30', '19:30'];

test('time zone for these tests is New York (has daylight saving)', () => {
  assert.equal(new Date(2026, 0, 15).getTimezoneOffset(), 300);
  assert.equal(new Date(2026, 6, 15).getTimezoneOffset(), 240);
});

test('parseTime accepts HH:MM only', () => {
  assert.equal(parseTime('07:30'), 450);
  assert.equal(parseTime('7:30'), 450);
  assert.equal(parseTime('00:00'), 0);
  assert.equal(parseTime('23:59'), 1439);
  for (const bad of ['24:00', '12:60', '7.30', '', null, undefined, 'abc', '07:3', '-1:00']) assert.equal(parseTime(bad), null, String(bad));
});

test('defaults: 7 messages, resets at 7:30 and 19:30', () => {
  assert.deepEqual(DEFAULT_LIMIT, { on: true, max: 7, resets: ['07:30', '19:30'] });
  assert.deepEqual(normalizeLimit(undefined), DEFAULT_LIMIT);
});

test('normalizeLimit sorts, removes duplicates and bad times, keeps max sane', () => {
  assert.deepEqual(normalizeLimit({ resets: ['19:30', '7:30', '07:30', 'nope'] }).resets, ['07:30', '19:30']);
  assert.deepEqual(normalizeLimit({ resets: [] }).resets, ['07:30', '19:30'], 'no valid time -> defaults');
  assert.equal(normalizeLimit({ max: 0 }).max, 1);
  assert.equal(normalizeLimit({ max: 9999 }).max, 500);
  assert.equal(normalizeLimit({ max: '12' }).max, 12);
  assert.equal(normalizeLimit({ max: 'x' }).max, 7);
  assert.equal(normalizeLimit({ max: 6.6 }).max, 7);
  assert.equal(normalizeLimit({ on: false }).on, false);
  assert.equal(normalizeLimit({ resets: Array.from({ length: 10 }, (_, i) => `0${i}:00`) }).resets.length, 6);
});

test('periods with two resets (7:30 and 19:30)', () => {
  // Morning, after the 7:30 reset
  assert.deepEqual(periodAt(at(2026, 12, 14, 10), R), { start: at(2026, 12, 14, 7, 30), end: at(2026, 12, 14, 19, 30) });
  // Before 7:30: still in the period that started at 19:30 yesterday
  assert.deepEqual(periodAt(at(2026, 12, 14, 6, 0), R), { start: at(2026, 12, 13, 19, 30), end: at(2026, 12, 14, 7, 30) });
  // Evening, after 19:30, until 7:30 tomorrow
  assert.deepEqual(periodAt(at(2026, 12, 14, 23, 59), R), { start: at(2026, 12, 14, 19, 30), end: at(2026, 12, 15, 7, 30) });
  // Exactly at a reset: the new period starts there
  assert.equal(periodAt(at(2026, 12, 14, 7, 30), R).start, at(2026, 12, 14, 7, 30));
  assert.equal(periodAt(at(2026, 12, 14, 7, 29, 59), R).end, at(2026, 12, 14, 7, 30));
  // Month and year boundaries
  assert.deepEqual(periodAt(at(2027, 1, 1, 3), R), { start: at(2026, 12, 31, 19, 30), end: at(2027, 1, 1, 7, 30) });
});

test('one reset time = a strict 24-hour period', () => {
  const p = periodAt(at(2026, 12, 14, 6), ['07:30']);
  assert.deepEqual(p, { start: at(2026, 12, 13, 7, 30), end: at(2026, 12, 14, 7, 30) });
  assert.equal(p.end - p.start, 24 * 3600 * 1000);
});

test('daylight saving: periods follow the clock on the wall', () => {
  // US 2026: clocks go forward Sun Mar 8 at 2:00, back Sun Nov 1 at 2:00.
  const spring = periodAt(at(2026, 3, 8, 12), ['07:30']);
  assert.equal(new Date(spring.start).getHours(), 7);
  assert.equal(new Date(spring.end).getHours(), 7);
  assert.equal(spring.end - spring.start, 24 * 3600 * 1000);
  const before = periodAt(at(2026, 3, 8, 1), ['07:30']);
  assert.equal(before.end - before.start, 23 * 3600 * 1000, 'the day the clocks go forward is 23 hours');
  const fall = periodAt(at(2026, 11, 1, 1), ['07:30']);
  assert.equal(fall.end - fall.start, 25 * 3600 * 1000, 'the day the clocks go back is 25 hours');
  // A reset inside the skipped hour (2:30 on Mar 8) still happens once, right after the jump.
  const skipped = periodAt(at(2026, 3, 8, 4), ['02:30']);
  assert.ok(skipped.start <= at(2026, 3, 8, 4) && skipped.start >= at(2026, 3, 8, 3), new Date(skipped.start).toString());
});

test('counting: only uses inside the period, each id once', () => {
  const s = at(2026, 12, 14, 7, 30), e = at(2026, 12, 14, 19, 30);
  const uses = [
    { id: 'a', t: s - 1 },        // before: not counted
    { id: 'b', t: s },            // at the start: counted
    { id: 'c', t: s + 1000 },
    { id: 'c', t: s + 1000 },     // the same use seen twice (chat + device log)
    { id: 'd', t: e },            // at the end: belongs to the next period
    { id: 'e', t: NaN }, null, { t: s + 5 },
  ];
  assert.equal(countUses(uses, s, e), 2);
});

test('limitStatus: 7 allowed, the 8th is blocked until the next reset', () => {
  const now = at(2026, 12, 14, 12);
  const uses = Array.from({ length: 6 }, (_, i) => ({ id: 'u' + i, t: at(2026, 12, 14, 8, i) }));
  let st = limitStatus({ cfg: undefined, uses, now });
  assert.deepEqual([st.used, st.left, st.blocked], [6, 1, false]);
  uses.push({ id: 'u6', t: at(2026, 12, 14, 11) });
  st = limitStatus({ cfg: undefined, uses, now });
  assert.deepEqual([st.used, st.left, st.blocked], [7, 0, true]);
  assert.equal(st.end, at(2026, 12, 14, 19, 30));
  // After the 19:30 reset everything is available again
  st = limitStatus({ cfg: undefined, uses, now: at(2026, 12, 14, 19, 30) });
  assert.deepEqual([st.used, st.left, st.blocked], [0, 7, false]);
  // Turned off: never blocked
  st = limitStatus({ cfg: { on: false }, uses, now });
  assert.equal(st.blocked, false);
  assert.equal(st.left, Infinity);
  // Lowering the limit below what was already used blocks at once
  st = limitStatus({ cfg: { max: 3 }, uses, now });
  assert.deepEqual([st.left, st.blocked], [0, true]);
});

test('pruneUses keeps recent, valid, unique entries', () => {
  const now = at(2026, 12, 14, 12);
  const out = pruneUses([{ id: 'old', t: now - 4 * 86400000 }, { id: 'a', t: now - 1000 }, { id: 'a', t: now - 1000 }, { id: 'b', t: now }, { t: now }], now);
  assert.deepEqual(out.map(u => u.id), ['a', 'b']);
});

test('untilText', () => {
  assert.equal(untilText(0), 'in less than a minute');
  assert.equal(untilText(30 * 1000), 'in 1 min');
  assert.equal(untilText(59 * 60000), 'in 59 min');
  assert.equal(untilText(60 * 60000), 'in 1 h');
  assert.equal(untilText(3 * 3600000 + 5 * 60000), 'in 3 h 5 min');
});
