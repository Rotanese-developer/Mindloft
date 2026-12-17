// Portions: plural words, fractions, typed amounts, quick picks and +/- steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { altAmount, portionHint, handOptions, HAND_GUIDE, unitLabel, formatQty, formatAmount, quickAmounts, stepFor, parseQty } from '../../crumbs/js/units.js';

test('unitLabel: plurals read naturally', () => {
  assert.equal(unitLabel('slice', 1), 'slice');
  assert.equal(unitLabel('slice', 2), 'slices');
  assert.equal(unitLabel('slice', 0.5), 'slice');
  assert.equal(unitLabel('oz', 3), 'oz');
  assert.equal(unitLabel('fl oz', 8), 'fl oz');
  assert.equal(unitLabel('large', 2), 'large');
  assert.equal(unitLabel('half', 2), 'halves');
  assert.equal(unitLabel('glass', 2), 'glasses');
  assert.equal(unitLabel('patty', 2), 'patties');
  assert.equal(unitLabel('dash', 3), 'dashes');
  assert.equal(unitLabel('box', 2), 'boxes');
  assert.equal(unitLabel('piece', 3), 'pieces');
});

test('formatQty and formatAmount use kitchen fractions', () => {
  assert.equal(formatQty(1), '1');
  assert.equal(formatQty(0.5), '½');
  assert.equal(formatQty(1.5), '1½');
  assert.equal(formatQty(0.25), '¼');
  assert.equal(formatQty(2.75), '2¾');
  assert.equal(formatQty(1 / 3), '⅓');
  assert.equal(formatQty(2.4), '2.4');
  assert.equal(formatAmount(2, 'slice'), '2 slices');
  assert.equal(formatAmount(1.5, 'cup'), '1½ cups');
  assert.equal(formatAmount(6, 'oz'), '6 oz');
});

test('parseQty understands what people type', () => {
  assert.equal(parseQty('2'), 2);
  assert.equal(parseQty('1 1/2'), 1.5);
  assert.equal(parseQty('3/4'), 0.75);
  assert.equal(parseQty('1½'), 1.5);
  assert.equal(parseQty('½'), 0.5);
  assert.equal(parseQty('.5'), 0.5);
  assert.equal(parseQty('2,5'), 2.5);
  assert.equal(parseQty(' 3 '), 3);
  for (const bad of ['', 'abc', '0', '-1', '1/0', '2x', null]) assert.equal(parseQty(bad), null, `"${bad}"`);
});

test('quick amounts and steps fit the unit', () => {
  assert.deepEqual(quickAmounts('g'), [25, 50, 100, 150, 200, 250]);
  assert.deepEqual(quickAmounts('oz'), [1, 2, 3, 4, 6, 8]);
  assert.ok(quickAmounts('slice').includes(0.5));
  assert.equal(stepFor('g'), 10);
  assert.equal(stepFor('slice'), 0.5);
  assert.equal(stepFor('lb'), 0.25);
});

test('altAmount converts for MyFitnessPal (oz ↔ g, fl oz ↔ ml, cups, tbsp)', () => {
  assert.equal(altAmount(3, 'oz'), '85 g');
  assert.equal(altAmount(8, 'oz'), '225 g');
  assert.equal(altAmount(100, 'g'), '3.5 oz');
  assert.equal(altAmount(12, 'fl oz'), '355 ml');
  assert.equal(altAmount(250, 'ml'), '8.5 fl oz');
  assert.equal(altAmount(1, 'cup'), '240 ml');
  assert.equal(altAmount(2, 'tbsp'), '6 tsp');
  assert.equal(altAmount(1, 'lb'), '455 g');
  assert.equal(altAmount(1, 'piece'), '');
  assert.equal(altAmount(0, 'oz'), '');
});

test('portionHint: grams plus a hand or object you can picture', () => {
  assert.equal(portionHint(3, 'oz', 'meat'), '≈ 85 g · about your palm (a deck of cards)');
  assert.equal(portionHint(6, 'oz', 'poultry'), '≈ 170 g · about 2 palms');
  assert.equal(portionHint(3, 'oz', 'dairy'), '≈ 85 g', 'palms only for meat, fish and tofu');
  assert.equal(portionHint(1, 'cup'), '≈ 240 ml · about a fist (a baseball)');
  assert.equal(portionHint(0.5, 'cup'), '≈ 120 ml · about half a fist');
  assert.equal(portionHint(1, 'tbsp'), '= 3 tsp · about your whole thumb');
  assert.equal(portionHint(1, 'tsp'), 'about a thumb tip');
  assert.equal(portionHint(2, 'slice'), '');
});

test('hand guide: only the hands that fit the food’s portions', () => {
  assert.equal(HAND_GUIDE.length, 4);
  assert.deepEqual(handOptions(['oz', 'piece', 'serving', 'g'], 'poultry').map(g => g.id), ['palm']);
  assert.deepEqual(handOptions(['cup', 'bowl', 'oz', 'g'], 'grains').map(g => g.id), ['fist']);
  assert.deepEqual(handOptions(['tbsp', 'tsp', 'g'], 'nuts').map(g => g.id), ['thumb', 'tip']);
  assert.deepEqual(handOptions(['piece', 'g'], 'fruit'), []);
});
