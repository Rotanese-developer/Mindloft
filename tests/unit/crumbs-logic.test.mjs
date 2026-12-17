// Crumbs logic: diary days, meal guesses, search, usual foods, add-ons (seasonings, sauces,
// fats), habits (around now, regulars, since last), reminders with hints and calendar files,
// the memory check, text/CSV export and merging backups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOODS } from '../../crumbs/js/catalog.js';
import * as L from '../../crumbs/js/logic.js';

const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi);
const names = list => list.map(f => f.name);

test('dayKey: a late-night snack counts toward the day before (day starts at 4 AM)', () => {
  assert.equal(L.dayKey(at(2026, 3, 10, 23, 30)), '2026-03-10');
  assert.equal(L.dayKey(at(2026, 3, 11, 1, 15)), '2026-03-10');
  assert.equal(L.dayKey(at(2026, 3, 11, 4, 0)), '2026-03-11');
  assert.equal(L.dayKey(at(2026, 3, 11, 1, 15), 0), '2026-03-11');
  assert.equal(L.dayKey(at(2026, 1, 1, 2, 0)), '2025-12-31');
});

test('addDays and dayLabel cross months, years and daylight-saving changes', () => {
  assert.equal(L.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(L.addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2026-03-07', 2), '2026-03-09'); // US clocks change on 2026-03-08
  assert.equal(L.addDays('2026-11-01', 1), '2026-11-02');
  assert.equal(L.dayLabel('2026-05-04', '2026-05-04'), 'Today');
  assert.equal(L.dayLabel('2026-05-03', '2026-05-04'), 'Yesterday');
  assert.match(L.dayLabel('2026-05-01', '2026-05-04'), /^Fri, May 1$/);
  assert.match(L.dayLabel('2025-05-01', '2026-05-04'), /2025/);
});

test('mealForTime guesses the diary section from the clock', () => {
  assert.equal(L.mealForTime(at(2026, 1, 5, 7, 30)), 'breakfast');
  assert.equal(L.mealForTime(at(2026, 1, 5, 10, 29)), 'breakfast');
  assert.equal(L.mealForTime(at(2026, 1, 5, 12, 0)), 'lunch');
  assert.equal(L.mealForTime(at(2026, 1, 5, 15, 30)), 'snacks');
  assert.equal(L.mealForTime(at(2026, 1, 5, 18, 45)), 'dinner');
  assert.equal(L.mealForTime(at(2026, 1, 5, 22, 0)), 'snacks');
  assert.equal(L.mealForTime(at(2026, 1, 5, 1, 0)), 'snacks');
});

test('timeLabel and dayMinutes', () => {
  assert.equal(L.timeLabel('00:05'), '12:05 AM');
  assert.equal(L.timeLabel('13:30'), '1:30 PM');
  assert.equal(L.timeLabel('bad'), '');
  assert.ok(L.dayMinutes('01:00') > L.dayMinutes('23:00'), '1 AM sorts after 11 PM in a 4 AM day');
});

test('normalize and singular', () => {
  assert.equal(L.normalize('Jalapeño Poppers!'), 'jalapeno poppers');
  assert.equal(L.normalize('Mac & Cheese'), 'mac and cheese');
  assert.equal(L.singular('cherries'), 'cherry');
  assert.equal(L.singular('potatoes'), 'potato');
  assert.equal(L.singular('eggs'), 'egg');
  assert.equal(L.singular('hummus'), 'hummus');
  assert.equal(L.singular('glass'), 'glass');
});

test('search: names, plurals, aliases, multiple words and one-letter typos', () => {
  const s = (q, n = 5) => names(L.searchFoods(q, FOODS).slice(0, n));
  assert.equal(s('banana')[0], 'Banana');
  assert.ok(s('bananas').includes('Banana'), 'plural');
  assert.ok(s('pizza', 6).every(n => /pizza/i.test(n)), `pizza first: ${s('pizza', 6)}`);
  assert.ok(s('nutella').includes('Hazelnut chocolate spread'), 'alias');
  assert.ok(s('scrambled egg').includes('Scrambled eggs'), 'two words');
  assert.ok(s('chiken breast').includes('Chicken breast'), 'typo');
  assert.ok(s('creme brulee', 3).some(n => /cr[eè]me br[uû]l[eé]e/i.test(n)), 'accents');
  assert.ok(s('jalapeño').length > 0, 'accented query');
  assert.deepEqual(L.searchFoods('', FOODS), []);
  assert.deepEqual(L.searchFoods('zzzzqqq', FOODS), []);
});

test('search: your often-logged and own foods rank higher', () => {
  const plain = names(L.searchFoods('apple', FOODS));
  const target = plain.find(n => n !== 'Apple' && /apple/i.test(n));
  const id = FOODS.find(f => f.name === target).id;
  const boosted = names(L.searchFoods('apple', FOODS, { [id]: { count: 9, last: Date.now(), qty: 1, unit: 'piece' } }));
  assert.ok(boosted.indexOf(target) < plain.indexOf(target), `${target} should move up`);
  const mine = { id: 'my.grandmas-apple-cake-ab12', name: 'Grandma’s apple cake', emoji: '🍰', cat: 'desserts', units: ['slice'], aliases: [], custom: true };
  assert.ok(names(L.searchFoods('apple cake', [mine, ...FOODS])).includes('Grandma’s apple cake'));
});

test('usualFoods and bumpUsage remember counts and the last portion', () => {
  const byId = new Map(FOODS.map(f => [f.id, f]));
  const banana = FOODS.find(f => f.name === 'Banana').id, toast = FOODS.find(f => f.name === 'White bread').id;
  let u = {};
  const now = Date.now();
  u = L.bumpUsage(u, banana, { qty: 1, unit: 'piece', at: now });
  u = L.bumpUsage(u, toast, { qty: 2, unit: 'slice', at: now });
  u = L.bumpUsage(u, toast, { qty: 2, unit: 'slice', at: now });
  assert.deepEqual(u[toast], { count: 2, last: now, qty: 2, unit: 'slice' });
  assert.deepEqual(names(L.usualFoods(byId, u, 5, now)), ['White bread', 'Banana']);
  // An old favourite fades behind something eaten often lately.
  const old = { [banana]: { count: 6, last: now - 120 * 86400_000, qty: 1, unit: 'piece' }, [toast]: { count: 3, last: now, qty: 2, unit: 'slice' } };
  assert.equal(L.usualFoods(byId, old, 5, now)[0].name, 'White bread');
  assert.deepEqual(L.usualFoods(byId, { 'gone.food': { count: 3, last: now } }), []);
});

test('memory check: prompts cover the foods people most often forget', () => {
  const ids = L.MEMORY_PROMPTS.map(p => p.id);
  for (const need of ['drinks', 'alcohol', 'sweets', 'snacks', 'fruitveg', 'bread', 'extras']) assert.ok(ids.includes(need), need);
});

test('memory check: gaps in the day are found', () => {
  assert.equal(L.memoryGaps([])[0].kind, 'empty');
  const gaps = L.memoryGaps([{ time: '12:30' }, { time: '19:00' }]);
  const kinds = gaps.map(g => g.kind);
  assert.ok(kinds.includes('before'), 'nothing before 12:30');
  assert.ok(kinds.includes('gap'), '6½ hours between lunch and dinner');
  assert.equal(gaps.find(g => g.kind === 'gap').text, 'Anything between 12:30 PM and 7:00 PM?');
  assert.ok(kinds.includes('after'), 'evening snacks after a 7 PM dinner are easy to forget');
  assert.ok(!L.memoryGaps([{ time: '09:00' }, { time: '12:30' }, { time: '16:00' }, { time: '21:30' }]).some(g => g.kind === 'after'), 'something logged at 9:30 PM');
  const early = L.memoryGaps([{ time: '07:30' }, { time: '10:00' }, { time: '13:00' }]);
  assert.deepEqual(early.map(g => g.kind), ['after']);
  // Today, mid-afternoon: don't ask about the evening that hasn't happened yet.
  assert.deepEqual(L.memoryGaps([{ time: '08:00' }, { time: '12:30' }], { isToday: true, nowTime: '13:30' }), []);
  // Late-night entries sort after the evening when the day starts at 4 AM.
  assert.deepEqual(L.memoryGaps([{ time: '08:00' }, { time: '11:00' }, { time: '13:00' }, { time: '17:00' }, { time: '20:30' }, { time: '00:30' }]).map(g => g.kind), []);
});

const E = (o) => ({ id: o.id || L.newId(), day: '2026-03-10', time: '12:00', meal: 'lunch', foodId: null, name: 'Thing', emoji: '🍽️', qty: 1, unit: 'serving', note: '', photoId: null, done: false, createdAt: '2026-03-10T12:00:00.000Z', updatedAt: '2026-03-10T12:00:00.000Z', ...o });

test('groupByMeal and dayText follow the diary order: breakfast, lunch, dinner, snacks', () => {
  const list = [
    E({ meal: 'snacks', time: '15:00', name: 'Almonds', qty: 1, unit: 'handful' }),
    E({ meal: 'breakfast', time: '08:00', name: 'Oatmeal', qty: 1, unit: 'cup', done: true }),
    E({ meal: 'dinner', time: '19:00', name: 'Salmon', qty: 6, unit: 'oz', note: 'grilled' }),
    E({ meal: 'snacks', time: '01:00', name: 'Cookie', qty: 2, unit: 'piece' }),
  ];
  assert.deepEqual(L.groupByMeal(list).map(g => g.entries.length), [1, 0, 1, 2]);
  assert.deepEqual(L.groupByMeal(list)[3].entries.map(e => e.name), ['Almonds', 'Cookie']);
  const text = L.dayText(list, 'Tuesday');
  assert.equal(text, ['Tuesday — food log', '', 'Breakfast', '✓ 1 cup Oatmeal', '', 'Dinner', '• 6 oz Salmon (grilled)', '', 'Snacks', '• 1 handful Almonds', '• 2 pieces Cookie'].join('\n'));
  assert.match(L.dayText([], 'Today'), /nothing logged/);
});

test('CSV export: one row per entry, quoted safely, no spreadsheet formulas', () => {
  const csv = L.entriesToCSV([
    E({ day: '2026-03-11', name: 'Toast, buttered', qty: 2, unit: 'slice' }),
    E({ day: '2026-03-10', name: '=HYPERLINK("x")', note: 'say "hi"' }),
  ]);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'date,time,meal,food,amount,unit,note,entered_in_myfitnesspal');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].startsWith('2026-03-10,'), 'sorted by date');
  assert.ok(lines[1].includes(`"'=HYPERLINK(""x"")"`), lines[1]);
  assert.ok(lines[1].includes('"say ""hi"""'));
  assert.ok(lines[2].includes('"Toast, buttered"'));
});

test('cleanEntry keeps good entries and drops broken ones', () => {
  assert.equal(L.cleanEntry(null), null);
  assert.equal(L.cleanEntry(E({ day: 'yesterday' })), null);
  assert.equal(L.cleanEntry(E({ name: '  ' })), null);
  assert.equal(L.cleanEntry(E({ qty: 0 })), null);
  assert.equal(L.cleanEntry(E({ qty: 'lots' })), null);
  const c = L.cleanEntry(E({ meal: 'elevenses', time: '25:99x', name: '  Tea  ' }));
  assert.equal(c.meal, 'snacks');
  assert.equal(c.time, '12:00');
  assert.equal(c.name, 'Tea');
});

test('mergeBackup: adds new things, keeps the newer copy, deletes nothing', () => {
  const local = {
    entries: [E({ id: 'a', name: 'Old name', updatedAt: '2026-03-10T10:00:00.000Z' }), E({ id: 'b', name: 'Only here' })],
    foods: [], photos: [{ id: 'p1', data: 'data:image/jpeg;base64,AAA' }],
    usage: { 'fruit.banana': { count: 5, last: 1, qty: 1, unit: 'piece' } }, days: { '2026-03-10': { reviewedAt: 'x' } },
  };
  const incoming = {
    kind: 'crumbs-backup', version: 1,
    entries: [E({ id: 'a', name: 'New name', updatedAt: '2026-03-11T10:00:00.000Z' }), E({ id: 'c', name: 'From backup' }), { id: 'broken' }],
    foods: [{ id: 'my.x', name: 'Mine', emoji: '⭐', cat: 'snacks', units: ['piece'] }],
    photos: [{ id: 'p2', data: 'data:image/jpeg;base64,BBB' }, { id: 'p3', data: 'javascript:alert(1)' }],
    usage: { 'fruit.banana': { count: 2, last: 9 }, 'fruit.apple': { count: 3, last: 9, qty: 1, unit: 'piece' } },
    days: { '2026-03-09': { reviewedAt: 'y' } },
  };
  const m = L.mergeBackup(local, incoming);
  const byId = Object.fromEntries(m.entries.map(e => [e.id, e]));
  assert.deepEqual(Object.keys(byId).sort(), ['a', 'b', 'c']);
  assert.equal(byId.a.name, 'New name');
  assert.deepEqual(m.stats, { entriesAdded: 1, entriesUpdated: 1, foodsAdded: 1, mealsAdded: 0 });
  assert.equal(m.usage['fruit.banana'].count, 5);
  assert.equal(m.usage['fruit.apple'].count, 3);
  assert.deepEqual(m.photos.map(p => p.id), ['p1', 'p2']);
  assert.ok(m.days['2026-03-09'] && m.days['2026-03-10']);
  assert.equal(m.foods[0].custom, true);
  assert.throws(() => L.mergeBackup(local, { kind: 'something-else' }), /not a Crumbs backup/);
});

test('newId makes unique ids', () => {
  const ids = new Set(Array.from({ length: 500 }, () => L.newId('e')));
  assert.equal(ids.size, 500);
});

// ---------------------------------------------------------------- added in 1.1

const byIdAll = new Map(FOODS.map(f => [f.id, f]));
const F = (id) => byIdAll.get(id);

test('search: a whole alias beats a longer name that merely starts with the word', () => {
  assert.equal(L.searchFoods('pepper', FOODS)[0].name, 'Black pepper');
  assert.equal(L.searchFoods('coffee', FOODS)[0].name, 'Black coffee');
  assert.equal(L.searchFoods('salt', FOODS)[0].name, 'Salt');
  assert.equal(L.searchFoods('tajin', FOODS)[0].name, 'Tajín');
  assert.equal(L.searchFoods('egg', FOODS)[0].name, 'Scrambled eggs');
  assert.ok(names(L.searchFoods('pepper', FOODS, {}, 6)).includes('Pepperoni'), 'Pepperoni still shows');
});

test('add-ons: every suggested id is a real food, and each kind of food gets a fitting list', () => {
  for (const [group, ids] of Object.entries(L.ADDON_GROUPS)) {
    for (const id of ids) assert.ok(byIdAll.has(id), `${group}: unknown food ${id}`);
  }
  assert.equal(L.addonGroupFor(F('poultry.chicken-breast')), 'poultry');
  assert.equal(L.addonGroupFor(F('drinks.black-coffee')), 'coffee');
  assert.equal(L.addonGroupFor(F('drinks.orange-juice')), null);
  assert.equal(L.addonGroupFor(F('seasonings.salt')), null);
  assert.equal(L.addonGroupFor(F('sweets.milk-chocolate')), null);
  assert.equal(L.addonGroupFor(F('fastfood.pepperoni-pizza')), 'pizza');
  assert.equal(L.addonGroupFor(F('dishes.grilled-chicken-salad')), 'salad');
  assert.equal(L.addonGroupFor(F('dairy.greek-yogurt-plain')), 'yogurt');
  assert.equal(L.addonGroupFor(F('dairy.cheddar-cheese')), null);
  assert.equal(L.addonGroupFor({ id: 'adhoc', name: 'Mystery stew', cat: 'dishes' }), 'savory');
});

test('add-ons: last time first, then the usual suspects nudged by how often you use them', () => {
  const chicken = F('poultry.chicken-breast');
  const first = L.addonSuggestions(chicken, byIdAll, {}, 4);
  assert.deepEqual(first.map(f => f.id), ['seasonings.salt', 'seasonings.black-pepper', 'fats.olive-oil', 'seasonings.garlic-powder']);
  const usage = {
    'poultry.chicken-breast': { count: 3, qty: 6, unit: 'oz', addons: [{ id: 'seasonings.smoked-paprika', qty: 0.5, unit: 'tsp' }] },
    'sauces.ranch-dressing': { count: 9, qty: 2, unit: 'tbsp' },
  };
  const next = L.addonSuggestions(chicken, byIdAll, usage, 3).map(f => f.id);
  assert.deepEqual(next, ['seasonings.smoked-paprika', 'sauces.ranch-dressing', 'seasonings.salt']);
  assert.deepEqual(L.addonSuggestions(F('drinks.water'), byIdAll, {}), []);
  // Portions: last time on this food, else your last portion of the add-on, else 1 of its first unit.
  assert.deepEqual(L.addonPortion(F('seasonings.smoked-paprika'), 'poultry.chicken-breast', usage), { qty: 0.5, unit: 'tsp' });
  assert.deepEqual(L.addonPortion(F('sauces.ranch-dressing'), 'poultry.chicken-breast', usage), { qty: 2, unit: 'tbsp' });
  assert.deepEqual(L.addonPortion(F('seasonings.salt'), 'poultry.chicken-breast', usage), { qty: 1, unit: 'pinch' });
});

test('usage: remembering add-ons, and a new use keeps them', () => {
  let u = L.bumpUsage({}, 'poultry.chicken-breast', { qty: 6, unit: 'oz', at: 1 });
  u = L.rememberAddons(u, 'poultry.chicken-breast', [{ id: 'seasonings.salt', qty: 1, unit: 'pinch', extra: 'x' }]);
  assert.deepEqual(u['poultry.chicken-breast'].addons, [{ id: 'seasonings.salt', qty: 1, unit: 'pinch' }]);
  u = L.bumpUsage(u, 'poultry.chicken-breast', { qty: 4, unit: 'oz', at: 2 });
  assert.equal(u['poultry.chicken-breast'].count, 2);
  assert.equal(u['poultry.chicken-breast'].qty, 4);
  assert.equal(u['poultry.chicken-breast'].addons.length, 1);
  assert.deepEqual(L.rememberAddons(u, 'nope', []), u, 'unknown food: unchanged');
});

const R = (day, time, meal, name, extra = {}) => ({ id: `${day}-${time}-${name}`, day, time, meal, name, emoji: '🍽️', foodId: extra.foodId ?? `x.${name.toLowerCase()}`, qty: extra.qty ?? 1, unit: extra.unit ?? 'serving', ...extra });

test('usualForMeal: foods you have at this meal on 2+ days, minus what is already logged', () => {
  const recent = [
    R('2026-03-01', '12:30', 'lunch', 'Burrito bowl'), R('2026-03-02', '12:40', 'lunch', 'Burrito bowl', { qty: 2 }), R('2026-03-04', '12:10', 'lunch', 'Burrito bowl'),
    R('2026-03-02', '12:40', 'lunch', 'Iced tea'), R('2026-03-03', '12:00', 'lunch', 'Iced tea'),
    R('2026-03-03', '12:00', 'lunch', 'Soup'), // one day only
    R('2026-03-01', '08:00', 'breakfast', 'Oatmeal'), R('2026-03-02', '08:00', 'breakfast', 'Oatmeal'),
    R('2026-03-01', '12:30', 'lunch', 'Salt', { addonOf: 'x' }), R('2026-03-02', '12:30', 'lunch', 'Salt', { addonOf: 'y' }),
  ];
  const got = L.usualForMeal(recent, 'lunch');
  assert.deepEqual(got.map(x => [x.name, x.days]), [['Burrito bowl', 3], ['Iced tea', 2]]);
  assert.equal(got[0].qty, 1, 'portion from the most recent time');
  const today = [R('2026-03-05', '12:20', 'lunch', 'Iced tea')];
  assert.deepEqual(L.usualForMeal(recent, 'lunch', { todayEntries: today }).map(x => x.name), ['Burrito bowl']);
  // Typed foods (no id) match by name.
  const typed = [R('2026-03-01', '15:00', 'snacks', 'Mom’s cookies', { foodId: null }), R('2026-03-02', '15:00', 'snacks', 'mom’s cookies', { foodId: null })];
  assert.equal(L.usualForMeal(typed, 'snacks')[0].days, 2);
});

test('regularsMissing: foods on 3+ of the recent days that are missing today', () => {
  const recent = ['01', '02', '03', '04'].flatMap(d => [R(`2026-03-${d}`, '07:30', 'breakfast', 'Latte', { unit: 'medium' }), ...(d < '03' ? [R(`2026-03-${d}`, '20:00', 'snacks', 'Popcorn')] : [])]);
  recent.push(R('2026-03-04', '21:00', 'snacks', 'Popcorn'));
  const missing = L.regularsMissing(recent, [R('2026-03-05', '12:00', 'lunch', 'Salad')]);
  assert.deepEqual(missing.map(x => [x.name, x.days, x.meal, x.unit]), [['Latte', 4, 'breakfast', 'medium'], ['Popcorn', 3, 'snacks', 'serving']]);
  assert.deepEqual(L.regularsMissing(recent, [R('2026-03-05', '07:00', 'breakfast', 'Latte')]).map(x => x.name), ['Popcorn']);
});

test('sinceLast: nudges after 2½ hours without an entry', () => {
  const list = [R('2026-03-05', '08:00', 'breakfast', 'Toast'), R('2026-03-05', '12:30', 'lunch', 'Wrap')];
  assert.equal(L.sinceLast(list, '14:00'), null);
  const s = L.sinceLast(list, '15:10');
  assert.equal(s.last.name, 'Wrap');
  assert.equal(s.minutes, 160);
  assert.equal(L.sinceLast([], '15:00'), null);
  assert.equal(L.sinceLast([R('2026-03-05', '12:30', 'lunch', 'Salt', { addonOf: 'w' }), ...list], '15:10').last.name, 'Wrap', 'names the food, not its add-on');
  // After midnight still counts from the evening entry (day starts at 4 AM).
  assert.equal(L.sinceLast([R('2026-03-05', '21:00', 'snacks', 'Tea')], '00:30').minutes, 210);
});

test('reminderText: hints built from what you usually eat', () => {
  const recent = [
    R('2026-03-01', '12:30', 'lunch', 'Burrito bowl'), R('2026-03-02', '12:40', 'lunch', 'Burrito bowl'),
    R('2026-03-01', '10:30', 'snacks', 'Banana'), R('2026-03-02', '10:00', 'snacks', 'Banana'),
    R('2026-03-01', '15:30', 'snacks', 'Trail mix'), R('2026-03-02', '15:00', 'snacks', 'Trail mix'),
    R('2026-03-01', '21:30', 'snacks', 'Ice cream'), R('2026-03-03', '21:10', 'snacks', 'Ice cream'),
  ];
  const lunch = L.reminderText(L.DEFAULT_REMINDERS[0], recent);
  assert.equal(lunch.title, 'Crumbs: log lunch');
  assert.match(lunch.body, /Usually: burrito bowl\./);
  assert.match(lunch.body, /Oil, butter, sauce, dressing or seasoning/);
  assert.match(lunch.body, /Anything since breakfast, like banana\?/);
  assert.match(L.reminderText(L.DEFAULT_REMINDERS[1], recent).body, /An afternoon snack, like trail mix\?/);
  const evening = L.reminderText(L.DEFAULT_REMINDERS[2], recent);
  assert.match(evening.title, /memory check/);
  assert.match(evening.body, /Evening snack, like ice cream\?/);
  const empty = L.reminderText(L.DEFAULT_REMINDERS[1], []);
  assert.match(empty.body, /What did you have for dinner\?/);
});

test('buildICS: a valid calendar file with a daily event and an alert per reminder', () => {
  const long = 'Usually: chicken, rice, beans; café con leche, jalapeño poppers and a very long list of other things to remember today.';
  const ics = L.buildICS([{ id: 'lunch', time: '13:30', title: 'Crumbs: log lunch', body: long }, { id: 'late', time: '23:58', title: 'Late', body: 'x' }],
    { startDay: '2026-03-10', url: 'https://example.org/crumbs/', now: new Date(Date.UTC(2026, 2, 10, 9, 0, 0)) });
  const lines = ics.split('\r\n');
  assert.equal(lines[0], 'BEGIN:VCALENDAR');
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'every line ends with CRLF');
  for (const l of lines) assert.ok(new TextEncoder().encode(l).length <= 75, `line too long: ${l}`);
  const unfolded = ics.replace(/\r\n /g, '');
  assert.match(unfolded, /DTSTART:20260310T133000\r\nDTEND:20260310T133500\r\nRRULE:FREQ=DAILY/);
  assert.match(unfolded, /DTSTART:20260310T235800\r\nDURATION:PT5M/);
  assert.match(unfolded, /DTSTAMP:20260310T090000Z/);
  assert.match(unfolded, /DESCRIPTION:Usually: chicken\\, rice\\, beans\\; café con leche\\, jalapeño poppers/);
  assert.match(unfolded, /\\nhttps:\/\/example.org\/crumbs\//);
  assert.equal((unfolded.match(/BEGIN:VALARM\r\nACTION:DISPLAY/g) || []).length, 2);
  assert.equal((unfolded.match(/TRIGGER:PT0M/g) || []).length, 2);
  assert.equal(new Set(unfolded.match(/UID:[^\r]+/g)).size, 2);
});

test('saved meals: cleaned, named and merged from backups', () => {
  assert.equal(L.cleanMeal(null), null);
  assert.equal(L.cleanMeal({ id: 'm', name: 'Empty', items: [] }), null);
  const m = L.cleanMeal({ id: 'm1', name: '  Breakfast  ', meal: 'breakfast', items: [{ name: 'Eggs', qty: 2, unit: 'egg', emoji: '🍳' }, { name: 'Salt', qty: 1, unit: 'pinch', addon: true }, { name: '', qty: 1 }, { name: 'Bad', qty: -1 }] });
  assert.equal(m.name, 'Breakfast');
  assert.equal(m.items.length, 2);
  assert.equal(m.items[1].addon, true);
  assert.equal(m.emoji, '🍳');
  assert.equal(L.mealName([{ name: 'Eggs' }, { name: 'Toast' }, { name: 'Coffee' }]), 'Eggs, Toast & Coffee');
  assert.equal(L.mealName([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }]), 'A, B & C +1');
  assert.equal(L.mealName([{ name: 'Oatmeal' }]), 'Oatmeal');
  const merged = L.mergeBackup({ entries: [], meals: [m], usage: {} }, {
    kind: 'crumbs-backup', entries: [],
    meals: [{ ...m, name: 'Newer', updatedAt: '2099-01-01T00:00:00.000Z' }, { id: 'm2', name: 'Lunch', items: [{ name: 'Wrap', qty: 1, unit: 'piece' }] }, { id: 'bad' }],
    usage: { 'poultry.chicken-breast': { count: 4, qty: 6, unit: 'oz', addons: [{ id: 'seasonings.salt', qty: 1, unit: 'pinch' }, { id: 5 }] } },
  });
  assert.deepEqual(merged.meals.map(x => x.name).sort(), ['Lunch', 'Newer']);
  assert.equal(merged.stats.mealsAdded, 1);
  assert.deepEqual(merged.usage['poultry.chicken-breast'].addons, [{ id: 'seasonings.salt', qty: 1, unit: 'pinch' }]);
  assert.equal(L.cleanEntry(E({ addonOf: 'e_1' })).addonOf, 'e_1');
  assert.equal(L.cleanEntry(E({ addonOf: 7 })).addonOf, null);
});
