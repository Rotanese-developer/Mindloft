// The built-in food list: every food has a unique id and name, an icon, real portions,
// and each category has foods in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOODS, CATEGORIES, CATEGORY_BY_ID, EMOJI_PALETTE, slugify } from '../../crumbs/js/catalog.js';
import { UNIT_SETS, ALL_UNITS } from '../../crumbs/js/units.js';

test('catalog: ids and names are unique', () => {
  const ids = new Set(), names = new Set();
  for (const f of FOODS) {
    assert.ok(!ids.has(f.id), `duplicate id ${f.id}`);
    assert.ok(!names.has(f.name.toLowerCase()), `duplicate name ${f.name}`);
    ids.add(f.id); names.add(f.name.toLowerCase());
  }
});

test('catalog: every food has a name, an icon, a category and a known portion set', () => {
  for (const f of FOODS) {
    assert.ok(f.name && f.name.trim() === f.name, `bad name "${f.name}"`);
    assert.ok(f.emoji && !/^[\x00-\x7f]+$/.test(f.emoji), `${f.name}: missing icon`);
    assert.ok(CATEGORY_BY_ID[f.cat], `${f.name}: unknown category ${f.cat}`);
    assert.ok(UNIT_SETS[f.unitSet], `${f.name}: unknown unit set "${f.unitSet}"`);
    assert.ok(f.units.length >= 2, `${f.name}: needs at least two portions`);
    assert.ok(f.id.startsWith(f.cat + '.'), `${f.name}: id should start with its category`);
  }
});

test('catalog: every unit in every set is one people can also pick under "More units"', () => {
  for (const [name, units] of Object.entries(UNIT_SETS)) {
    assert.equal(new Set(units).size, units.length, `${name} lists a unit twice`);
    for (const u of units) assert.ok(ALL_UNITS.includes(u), `${name}: "${u}" missing from ALL_UNITS`);
  }
});

test('catalog: every category has foods, and the list is broad', () => {
  for (const c of CATEGORIES) {
    const n = FOODS.filter(f => f.cat === c.id).length;
    assert.ok(n >= 10, `${c.name} has only ${n} foods`);
  }
  assert.ok(FOODS.length >= 1000, `only ${FOODS.length} foods`);
});

test('catalog: everyday foods from the request are there (oz, slices, pieces)', () => {
  const need = ['Banana', 'Apple', 'White bread', 'White rice', 'Chicken breast', 'Salmon', 'Milk chocolate', 'Cheddar cheese', 'Potato chips', 'Pepperoni pizza', 'Black coffee', 'Scrambled eggs'];
  const names = new Set(FOODS.map(f => f.name));
  const missing = need.filter(n => !names.has(n));
  assert.deepEqual(missing, [], 'missing everyday foods');
  const bread = FOODS.find(f => f.name === 'White bread');
  assert.equal(bread.units[0], 'slice');
  assert.ok(FOODS.find(f => f.name === 'Chicken breast').units.includes('oz'));
  assert.ok(FOODS.find(f => f.name === 'Banana').units.includes('piece'));
});

test('catalog: icons are emoji that iPhones on iOS 16.4 or later can show (Unicode 15 or older)', () => {
  // Newer emoji (Unicode 15.1+, e.g. lime, brown mushroom; 16, e.g. root vegetable) show as boxes on older phones.
  const tooNew = ['🍋‍🟩', '🍄‍🟫', '🫜', '🫟'];
  for (const f of FOODS) for (const e of tooNew) assert.ok(!f.emoji.includes(e), `${f.name} uses a too-new emoji`);
  for (const e of EMOJI_PALETTE) assert.ok(!tooNew.includes(e));
});

test('slugify makes stable ids', () => {
  assert.equal(slugify('PB&J sandwich'), 'pb-j-sandwich');
  assert.equal(slugify('Crème brûlée'), 'creme-brulee');
  assert.equal(slugify('  Jalapeño!! '), 'jalapeno');
});

test('catalog: seasonings, herbs and spices are there with pinch / tsp portions', () => {
  const sea = FOODS.filter(f => f.cat === 'seasonings');
  assert.ok(sea.length >= 50, `only ${sea.length} seasonings`);
  for (const n of ['Salt', 'Black pepper', 'Garlic powder', 'Paprika', 'Cumin', 'Cinnamon', 'Italian seasoning', 'Taco seasoning', 'Lemon juice', 'Cilantro', 'Old Bay', 'Tajín', 'Everything bagel seasoning']) {
    assert.ok(sea.some(f => f.name === n), `missing ${n}`);
  }
  assert.deepEqual(FOODS.find(f => f.name === 'Salt').units.slice(0, 2), ['pinch', 'tsp']);
  assert.ok(FOODS.find(f => f.name === 'Basil').units.includes('sprig'));
  assert.ok(FOODS.find(f => f.name === 'Lemon juice').units.includes('squeeze'));
});
