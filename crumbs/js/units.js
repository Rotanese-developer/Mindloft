// Portions: the unit lists each food offers, and how amounts are shown ("1½ slices").
// Pure module, no DOM: unit-tested in tests/unit/crumbs-units.test.mjs.

/** Unit lists by kind of food. The first unit is the food's default. */
export const UNIT_SETS = {
  whole:      ['piece', 'cup', 'oz', 'g'],
  berry:      ['cup', 'handful', 'piece', 'oz', 'g'],
  melon:      ['slice', 'cup', 'wedge', 'oz', 'g'],
  halfFruit:  ['half', 'piece', 'cup', 'oz', 'g'],
  avocado:    ['half', 'piece', 'slice', 'cup', 'oz', 'g'],
  dried:      ['oz', 'handful', 'tbsp', 'cup', 'piece', 'g'],
  pouch:      ['cup', 'pouch', 'container', 'oz', 'g'],
  veg:        ['cup', 'piece', 'oz', 'g'],
  snackVeg:   ['piece', 'handful', 'cup', 'oz', 'g'],
  leafy:      ['cup', 'handful', 'oz', 'g'],
  stalk:      ['stalk', 'cup', 'oz', 'g'],
  spear:      ['spear', 'cup', 'oz', 'g'],
  ear:        ['ear', 'cup', 'oz', 'g'],
  clove:      ['clove', 'tsp', 'tbsp', 'g'],
  bread:      ['slice', 'piece', 'oz', 'g'],
  roll:       ['piece', 'oz', 'g'],
  bagel:      ['piece', 'half', 'oz', 'g'],
  tortilla:   ['piece', 'oz', 'g'],
  grain:      ['cup', 'bowl', 'serving', 'oz', 'g'],
  cereal:     ['cup', 'bowl', 'oz', 'g'],
  oats:       ['cup', 'packet', 'bowl', 'oz', 'g'],
  meat:       ['oz', 'piece', 'serving', 'g'],
  ground:     ['oz', 'cup', 'patty', 'g'],
  patty:      ['patty', 'oz', 'g'],
  deli:       ['slice', 'oz', 'g'],
  strip:      ['strip', 'slice', 'oz', 'g'],
  link:       ['link', 'piece', 'oz', 'g'],
  wing:       ['piece', 'oz', 'g'],
  fish:       ['oz', 'fillet', 'piece', 'g'],
  canFish:    ['can', 'oz', 'cup', 'g'],
  shell:      ['piece', 'oz', 'cup', 'g'],
  egg:        ['egg', 'oz', 'g'],
  eggDish:    ['piece', 'serving', 'egg', 'g'],
  cheese:     ['slice', 'oz', 'cup', 'stick', 'g'],
  softCheese: ['tbsp', 'oz', 'cup', 'g'],
  milk:       ['cup', 'glass', 'fl oz', 'ml'],
  yogurt:     ['container', 'cup', 'oz', 'g'],
  creamer:    ['tbsp', 'tsp', 'fl oz', 'ml', 'packet'],
  butter:     ['tbsp', 'tsp', 'pat', 'g'],
  oil:        ['tbsp', 'tsp', 'ml', 'g'],
  spray:      ['spray', 'serving'],
  nut:        ['oz', 'handful', 'piece', 'cup', 'g'],
  seed:       ['tbsp', 'oz', 'cup', 'g'],
  nutButter:  ['tbsp', 'tsp', 'g'],
  beans:      ['cup', 'can', 'oz', 'g'],
  tofu:       ['oz', 'cup', 'piece', 'g'],
  chips:      ['oz', 'bag', 'handful', 'piece', 'g'],
  cracker:    ['piece', 'serving', 'oz', 'g'],
  popcorn:    ['cup', 'bag', 'oz', 'g'],
  bar:        ['bar', 'piece', 'oz', 'g'],
  candy:      ['piece', 'bag', 'oz', 'g'],
  choc:       ['square', 'bar', 'piece', 'oz', 'g'],
  cookie:     ['piece', 'oz', 'g'],
  cake:       ['slice', 'piece', 'oz', 'g'],
  pastry:     ['piece', 'oz', 'g'],
  iceCream:   ['scoop', 'cup', 'bar', 'oz', 'g'],
  cone:       ['cone', 'cup', 'oz', 'g'],
  water:      ['cup', 'bottle', 'glass', 'fl oz', 'ml', 'l'],
  coffee:     ['cup', 'mug', 'fl oz', 'ml'],
  cafe:       ['medium', 'small', 'large', 'cup', 'fl oz', 'ml'],
  espresso:   ['shot', 'fl oz', 'ml'],
  drinkCup:   ['cup', 'glass', 'bottle', 'fl oz', 'ml'],
  box:        ['box', 'fl oz', 'ml'],
  can:        ['can', 'bottle', 'cup', 'fl oz', 'ml'],
  bottle:     ['bottle', 'cup', 'fl oz', 'ml'],
  beer:       ['can', 'bottle', 'pint', 'fl oz', 'ml'],
  wine:       ['glass', 'fl oz', 'ml', 'bottle'],
  spirit:     ['shot', 'fl oz', 'ml'],
  cocktail:   ['drink', 'fl oz', 'ml'],
  sauce:      ['tbsp', 'tsp', 'packet', 'cup', 'g'],
  dash:       ['tsp', 'dash', 'tbsp'],
  dip:        ['tbsp', 'cup', 'oz', 'g'],
  dressing:   ['tbsp', 'packet', 'fl oz', 'g'],
  spice:      ['pinch', 'tsp', 'dash', 'tbsp', 'g'],
  herb:       ['tbsp', 'sprig', 'handful', 'tsp', 'g'],
  juice:      ['squeeze', 'tsp', 'tbsp', 'fl oz', 'ml'],
  cube:       ['cube', 'tsp', 'g'],
  sweetener:  ['tsp', 'packet', 'tbsp', 'cube', 'g'],
  syrup:      ['tbsp', 'fl oz', 'ml', 'g'],
  jam:        ['tbsp', 'tsp', 'packet', 'g'],
  soup:       ['cup', 'bowl', 'fl oz', 'ml'],
  dish:       ['serving', 'plate', 'bowl', 'cup', 'oz', 'g'],
  bowl:       ['bowl', 'cup', 'serving', 'oz', 'g'],
  plate:      ['plate', 'serving', 'g'],
  side:       ['cup', 'serving', 'oz', 'g'],
  burger:     ['piece', 'oz', 'g'],
  pizza:      ['slice', 'piece', 'oz', 'g'],
  sandwich:   ['piece', 'half', 'oz', 'g'],
  wrap:       ['piece', 'half', 'oz', 'g'],
  taco:       ['piece', 'oz', 'g'],
  fries:      ['medium', 'small', 'large', 'serving', 'oz', 'g'],
  shake:      ['medium', 'small', 'large', 'cup', 'fl oz', 'ml'],
  nuggets:    ['piece', 'serving', 'oz', 'g'],
  sushi:      ['piece', 'roll', 'oz', 'g'],
  dumpling:   ['piece', 'serving', 'oz', 'g'],
  skewer:     ['skewer', 'piece', 'oz', 'g'],
  slicePiece: ['slice', 'piece', 'serving', 'g'],
  protein:    ['scoop', 'serving', 'g'],
  rtd:        ['bottle', 'fl oz', 'ml'],
  pill:       ['capsule', 'tablet', 'serving'],
  gummy:      ['piece', 'serving'],
  packet:     ['packet', 'serving', 'g'],
  frozenMeal: ['package', 'serving', 'g'],
  generic:    ['serving', 'piece', 'cup', 'oz', 'g'],
};

/** Every unit someone can pick under "More units", in a sensible order. */
export const ALL_UNITS = [
  'serving', 'piece', 'slice', 'cup', 'oz', 'g', 'lb', 'kg', 'tbsp', 'tsp', 'fl oz', 'ml', 'l',
  'handful', 'bowl', 'plate', 'half', 'small', 'medium', 'large',
  'can', 'bottle', 'glass', 'mug', 'box', 'pint', 'shot', 'drink',
  'scoop', 'bar', 'packet', 'pouch', 'bag', 'container', 'package',
  'stick', 'strip', 'link', 'fillet', 'patty', 'pat', 'egg', 'square', 'wedge', 'clove', 'stalk', 'spear', 'ear',
  'roll', 'cone', 'skewer', 'sheet', 'cube', 'dash', 'pinch', 'sprig', 'squeeze', 'spray', 'capsule', 'tablet',
];

// Units that read the same in the plural ("3 oz", "2 large").
const INVARIANT = new Set(['oz', 'g', 'lb', 'kg', 'tbsp', 'tsp', 'fl oz', 'ml', 'l', 'small', 'medium', 'large']);
const IRREGULAR = { half: 'halves', glass: 'glasses', box: 'boxes', patty: 'patties', pinch: 'pinches', dash: 'dashes', serving: 'servings' };

/** The unit's name for an amount: unitLabel('slice', 2) → 'slices'. */
export function unitLabel(unit, qty) {
  if (INVARIANT.has(unit)) return unit;
  if (qty > 0 && qty <= 1) return unit;
  if (IRREGULAR[unit]) return IRREGULAR[unit];
  if (/(s|sh|ch|x)$/.test(unit)) return unit + 'es';
  return unit + 's';
}

const FRACTIONS = [[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1 / 3, '⅓'], [2 / 3, '⅔'], [0.125, '⅛']];

/** Shows a quantity the way a person would write it: 1.5 → '1½', 0.25 → '¼', 2.4 → '2.4'. */
export function formatQty(q) {
  const n = Number(q);
  if (!Number.isFinite(n)) return '';
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  if (frac < 1e-6) return String(whole);
  for (const [v, s] of FRACTIONS) if (Math.abs(frac - v) < 0.01) return (whole ? String(whole) : '') + s;
  return String(Math.round(n * 100) / 100);
}

/** '1½ cups', '3 oz', '1 large'. */
export function formatAmount(qty, unit) {
  return `${formatQty(qty)} ${unitLabel(unit, Number(qty))}`;
}

const METRIC = new Set(['g', 'ml']);
const OUNCES = new Set(['oz', 'fl oz']);

/** Quick-pick amounts for a unit: grams get 50/100/150…, ounces 1/2/3/4/6/8, counts ¼/½/1… */
export function quickAmounts(unit) {
  if (METRIC.has(unit)) return [25, 50, 100, 150, 200, 250];
  if (OUNCES.has(unit)) return [1, 2, 3, 4, 6, 8];
  if (unit === 'lb' || unit === 'kg' || unit === 'l') return [0.25, 0.5, 1, 1.5, 2];
  return [0.25, 0.5, 1, 1.5, 2, 3];
}

/** How much + and − change the amount. */
export function stepFor(unit) {
  if (METRIC.has(unit)) return 10;
  if (unit === 'lb' || unit === 'kg' || unit === 'l') return 0.25;
  return 0.5;
}

/** Turns typed text into a quantity: '1 1/2', '1½', '.5', '2,5' → numbers; nonsense → null. */
export function parseQty(text) {
  if (typeof text === 'number') return Number.isFinite(text) && text > 0 ? text : null;
  let s = String(text || '').trim().replace(',', '.');
  if (!s) return null;
  const glyph = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  let total = 0;
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*([¼½¾⅓⅔⅛])$/);
  if (m) { total = (m[1] ? Number(m[1]) : 0) + glyph[m[2]]; return total > 0 ? total : null; }
  const mixed = s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (mixed) {
    const d = Number(mixed[3]);
    if (!d) return null;
    total = (mixed[1] ? Number(mixed[1]) : 0) + Number(mixed[2]) / d;
    return total > 0 ? total : null;
  }
  if (!/^\d*\.?\d+$/.test(s)) return null;
  total = Number(s);
  return total > 0 ? total : null;
}

// ---------------------------------------------------------------- portion helpers

/**
 * Rough hand sizes, from public health handouts (MedlinePlus; Clemson and University of
 * Georgia Extension): fist ≈ 1 cup, palm ≈ 3 oz of meat or fish, whole thumb ≈ 1 tbsp,
 * thumb tip ≈ 1 tsp. Hands differ, so these are estimates, not measurements.
 */
export const HAND_GUIDE = [
  { id: 'fist', emoji: '✊', name: 'Fist', qty: 1, unit: 'cup', tip: 'rice, pasta, cereal, fruit, vegetables' },
  { id: 'palm', emoji: '✋', name: 'Palm', qty: 3, unit: 'oz', tip: 'meat, chicken, fish (palm only, no fingers)' },
  { id: 'thumb', emoji: '👍', name: 'Thumb', qty: 1, unit: 'tbsp', tip: 'peanut butter, dressing, mayo' },
  { id: 'tip', emoji: '☝️', name: 'Thumb tip', qty: 1, unit: 'tsp', tip: 'butter, oil, sugar' },
];

/** Hand guides that make sense for a food's units (fist needs cups, palm needs oz on a meaty food…). */
export function handOptions(units, cat = '') {
  const has = new Set(units || []);
  return HAND_GUIDE.filter(g => {
    if (g.id === 'palm') return has.has('oz') && ['meat', 'poultry', 'seafood', 'plant'].includes(cat);
    return has.has(g.unit);
  });
}

const r1 = n => Math.round(n * 10) / 10;
function roundMetric(n) { return n >= 100 ? Math.round(n / 5) * 5 : n >= 10 ? Math.round(n) : r1(n); }
function roundOz(n) { return n >= 10 ? Math.round(n) : r1(n); }

/** The same amount in the other system, for MyFitnessPal: '3 oz' → '85 g'. '' when there's no simple match. */
export function altAmount(qty, unit) {
  const q = Number(qty);
  if (!(q > 0)) return '';
  switch (unit) {
    case 'oz': return `${roundMetric(q * 28.35)} g`;
    case 'g': return `${roundOz(q / 28.35)} oz`;
    case 'lb': return `${roundMetric(q * 453.6)} g`;
    case 'kg': return `${r1(q * 2.205)} lb`;
    case 'fl oz': return `${roundMetric(q * 29.57)} ml`;
    case 'ml': return `${roundOz(q / 29.57)} fl oz`;
    case 'l': return `${roundOz(q * 33.81)} fl oz`;
    case 'cup': return `${roundMetric(q * 240)} ml`; // US nutrition labels count a cup as 240 ml
    case 'tbsp': return `${formatQty(q * 3)} tsp`;
    default: return '';
  }
}

const HAND_WORDS = { 0.5: 'half', 1: '1', 1.5: '1½', 2: '2', 3: '3' };

/** A plain hint under the amount: '≈ 85 g · about your palm (a deck of cards)'. */
export function portionHint(qty, unit, cat = '') {
  const q = Number(qty);
  if (!(q > 0)) return '';
  const parts = [];
  const alt = altAmount(q, unit);
  if (alt) parts.push(unit === 'tbsp' ? `= ${alt}` : `≈ ${alt}`);
  const n = (x) => HAND_WORDS[Math.round(x * 100) / 100];
  if (unit === 'cup' && n(q)) parts.push(q === 1 ? 'about a fist (a baseball)' : q === 0.5 ? 'about half a fist' : `about ${n(q)} fists`);
  if (unit === 'oz' && ['meat', 'poultry', 'seafood', 'plant'].includes(cat) && n(q / 3)) {
    parts.push(q === 3 ? 'about your palm (a deck of cards)' : q === 1.5 ? 'about half a palm' : `about ${n(q / 3)} palms`);
  }
  if (unit === 'tbsp' && n(q)) parts.push(q === 1 ? 'about your whole thumb' : q === 0.5 ? 'about half a thumb' : `about ${n(q)} thumbs`);
  if (unit === 'tsp' && q === 1) parts.push('about a thumb tip');
  return parts.join(' · ');
}
