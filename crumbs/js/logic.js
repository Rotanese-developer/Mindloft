// Pure helpers: days and meals, food search, the end-of-day memory check, text/CSV export
// and backup merging. No DOM and no storage, so it is unit-tested in Node
// (tests/unit/crumbs-logic.test.mjs).

import { formatAmount } from './units.js';

/** MyFitnessPal's four default diary sections, in diary order. */
export const MEALS = [
  { id: 'breakfast', name: 'Breakfast', emoji: '🌅', defaultTime: '08:00' },
  { id: 'lunch', name: 'Lunch', emoji: '☀️', defaultTime: '12:30' },
  { id: 'dinner', name: 'Dinner', emoji: '🌙', defaultTime: '18:30' },
  { id: 'snacks', name: 'Snacks', emoji: '🍿', defaultTime: '15:30' },
];
export const MEAL_BY_ID = Object.fromEntries(MEALS.map(m => [m.id, m]));

export const DEFAULT_SETTINGS = {
  dayStartHour: 4,      // food eaten before 4 AM counts toward the previous day
  breakfastUntil: 10.5, // 10:30
  lunchUntil: 14.5,     // 14:30
  dinnerFrom: 17,       // 17:00 (between lunch and dinner: Snacks)
  dinnerUntil: 21,      // 21:00 (after: Snacks)
  instantLog: false,    // tapping a usual food logs it straight away
  reminderTimes: { lunch: '13:30', dinner: '19:30', evening: '21:00' },
  badge: false,         // show the number of items not yet in MyFitnessPal on the app icon
};

const pad = n => String(n).padStart(2, '0');

/** The diary day (YYYY-MM-DD, local time) a moment belongs to. */
export function dayKey(date = new Date(), dayStartHour = DEFAULT_SETTINGS.dayStartHour) {
  const d = new Date(date.getTime() - dayStartHour * 3600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Midday on a diary day, as a Date (midday avoids daylight-saving edge cases). */
export function dayDate(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(day, n) {
  const d = dayDate(day);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDay(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }

/** 'Today', 'Yesterday', or 'Mon, Dec 14' (with the year if it isn't this year). */
export function dayLabel(day, today) {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  if (day === addDays(today, 1)) return 'Tomorrow';
  const d = dayDate(day);
  const sameYear = d.getFullYear() === dayDate(today).getFullYear();
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** Which diary section a time of day most likely belongs to. */
export function mealForTime(date = new Date(), s = DEFAULT_SETTINGS) {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h < s.dayStartHour) return 'snacks';
  if (h < s.breakfastUntil) return 'breakfast';
  if (h < s.lunchUntil) return 'lunch';
  if (h < s.dinnerFrom) return 'snacks';
  if (h < s.dinnerUntil) return 'dinner';
  return 'snacks';
}

/** 'HH:MM' of a Date. */
export function hhmm(date) { return `${pad(date.getHours())}:${pad(date.getMinutes())}`; }

/** '1:05 PM' from 'HH:MM'. */
export function timeLabel(t) {
  if (!/^\d{2}:\d{2}$/.test(t || '')) return '';
  let [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${pad(m)} ${ap}`;
}

/** Minutes after the diary day starts (so 1 AM sorts after 11 PM when the day starts at 4 AM). */
export function dayMinutes(t, dayStartHour = DEFAULT_SETTINGS.dayStartHour) {
  if (!/^\d{2}:\d{2}$/.test(t || '')) return 0;
  const [h, m] = t.split(':').map(Number);
  return ((h - dayStartHour + 24) % 24) * 60 + m;
}

// ---------------------------------------------------------------- search

/** Lower case, no accents, no punctuation: "Jalapeño Poppers!" → "jalapeno poppers". */
export function normalize(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9%]+/g, ' ').trim();
}

/** Crude singular: "cherries" → "cherry", "potatoes" → "potato", "eggs" → "egg". */
export function singular(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

function words(s) { return normalize(s).split(' ').filter(Boolean).map(singular); }

/** Edit distance, capped: only used for one-letter typos. */
function within1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Precomputes what search needs for a food (cached on the object). */
function index(food) {
  if (food._ix) return food._ix;
  const name = normalize(food.name);
  const nameWords = words(food.name);
  const aliasText = (food.aliases || []).map(normalize);
  const aliasWords = [...new Set(aliasText.flatMap(a => a.split(' ').filter(Boolean).map(singular)))];
  Object.defineProperty(food, '_ix', { value: { name, nameWords, aliasText, aliasWords }, enumerable: false });
  return food._ix;
}

/**
 * Ranks foods for a search box. Every typed word must match the start of a word in the
 * name or aliases (or, for words of 4+ letters, match with one typo). Foods you log often
 * rank higher. Returns [] for an empty query.
 */
export function searchFoods(query, foods, usage = {}, limit = 80) {
  const q = normalize(query);
  if (!q) return [];
  const qWords = q.split(' ').filter(Boolean).map(singular);
  const scored = [];
  for (const f of foods) {
    const ix = index(f);
    // Best to worst: the name itself, a whole alias, the start of the name, every word in the
    // name, the start of an alias, words spread over name and aliases, one-letter typos.
    let score = 0;
    // Typing a whole alias ("coffee" for Black coffee, "pepper" for Black pepper) beats a longer
    // name that merely starts with it (Coffee cake, Pepper jack, Pepperoni).
    if (ix.name === q) score = 120;
    else if (ix.aliasText.some(a => a === q)) score = 105;
    else if (ix.name.startsWith(q + ' ')) score = 100;
    else if (ix.name.startsWith(q)) score = 85;
    if (!score) {
      let ok = true, inName = 0, fuzzy = 0;
      for (const w of qWords) {
        if (ix.nameWords.some(n => n.startsWith(w))) { inName++; continue; }
        if (ix.aliasWords.some(n => n.startsWith(w))) continue;
        if (w.length >= 4 && [...ix.nameWords, ...ix.aliasWords].some(n => within1(n, w))) { fuzzy++; continue; }
        ok = false; break;
      }
      if (!ok) continue;
      if (inName === qWords.length) score = 70 + (ix.nameWords[0]?.startsWith(qWords[0]) ? 8 : 0);
      else if (ix.aliasText.some(a => a.startsWith(q))) score = 62;
      else score = 45;
      score -= fuzzy * 25;
    }
    const u = usage[f.id];
    if (u) score += Math.min(25, u.count * 3);
    if (f.custom) score += 5;
    scored.push([score, f]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name));
  return scored.slice(0, limit).map(s => s[1]);
}

/** Your most-logged foods, recent ones first among similar counts. */
export function usualFoods(foodsById, usage = {}, n = 12, now = Date.now()) {
  const rows = [];
  for (const [id, u] of Object.entries(usage)) {
    const f = foodsById.get(id);
    if (!f || !u || !u.count) continue;
    const days = Math.max(0, (now - (u.last || 0)) / 86400_000);
    rows.push([u.count / (1 + days / 14), f]);
  }
  rows.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name));
  return rows.slice(0, n).map(r => r[1]);
}

/** Records one more use of a food and remembers the portion for next time. */
export function bumpUsage(usage, foodId, { qty, unit, at = Date.now() }) {
  if (!foodId) return usage;
  const prev = usage[foodId] || { count: 0 };
  return { ...usage, [foodId]: { ...prev, count: prev.count + 1, last: at, qty, unit } };
}

// ---------------------------------------------------------------- add-ons (seasonings, sauces, fats)

/** Categories that are usually *on* something else; they're offered as add-ons, not as "usual" tiles. */
export const ADDON_CATS = new Set(['seasonings', 'sauces', 'fats']);

const S = (x) => x.split(' ').map(id => id.replace(/^s:/, 'seasonings.').replace(/^f:/, 'fats.').replace(/^sa:/, 'sauces.').replace(/^d:/, 'dairy.').replace(/^v:/, 'veg.').replace(/^fr:/, 'fruit.').replace(/^n:/, 'nuts.'));

/** Add-on suggestions by kind of food, most likely first. Ids are checked by the unit tests. */
export const ADDON_GROUPS = {
  savory:    S('s:salt s:black-pepper f:olive-oil f:butter s:garlic-powder s:seasoning-blend sa:hot-sauce s:lemon-juice f:cooking-spray sa:ketchup'),
  meat:      S('s:salt s:black-pepper f:olive-oil f:butter s:garlic-powder s:steak-seasoning sa:bbq-sauce sa:hot-sauce sa:ketchup f:cooking-spray'),
  poultry:   S('s:salt s:black-pepper f:olive-oil s:garlic-powder f:butter s:poultry-seasoning sa:bbq-sauce sa:hot-sauce sa:buffalo-sauce sa:ranch-dressing f:cooking-spray'),
  seafood:   S('s:salt s:black-pepper s:lemon-juice f:butter f:olive-oil s:old-bay sa:tartar-sauce sa:cocktail-sauce s:garlic-powder sa:soy-sauce'),
  eggs:      S('s:salt s:black-pepper f:butter f:cooking-spray d:shredded-cheese sa:hot-sauce sa:ketchup sa:salsa f:olive-oil s:chives'),
  plant:     S('s:salt sa:soy-sauce f:olive-oil f:sesame-oil sa:sriracha s:garlic-powder s:cumin s:black-pepper'),
  veg:       S('s:salt s:black-pepper f:olive-oil f:butter s:garlic-powder sa:ranch-dressing s:lemon-juice d:parmesan sa:hummus f:cooking-spray'),
  grains:    S('f:butter s:salt f:olive-oil d:parmesan s:black-pepper sa:soy-sauce d:sour-cream sa:ketchup sa:marinara-sauce d:shredded-cheese'),
  bread:     S('f:butter n:peanut-butter f:jam d:cream-cheese f:honey f:plant-butter f:olive-oil fr:avocado'),
  breakfast: S('d:2-milk f:brown-sugar f:maple-syrup f:pancake-syrup f:honey s:cinnamon f:butter fr:blueberries fr:banana n:peanut-butter d:whipped-cream'),
  coffee:    S('d:coffee-creamer d:half-and-half d:2-milk d:oat-milk f:sugar f:sweetener-packet f:honey d:whipped-cream'),
  salad:     S('sa:ranch-dressing sa:caesar-dressing sa:italian-dressing sa:balsamic-vinaigrette f:olive-oil sa:croutons d:shredded-cheese d:parmesan sa:bacon-bits s:salt s:black-pepper s:lemon-juice'),
  fastfood:  S('sa:ketchup sa:mustard sa:mayonnaise d:american-cheese v:pickles sa:hot-sauce sa:ranch-dressing sa:bbq-sauce v:lettuce v:tomato v:onion'),
  pizza:     S('d:parmesan s:red-pepper-flakes sa:ranch-dressing s:oregano s:garlic-powder sa:hot-sauce'),
  latin:     S('sa:salsa d:sour-cream sa:guacamole d:shredded-cheese sa:hot-sauce s:lime-juice s:cilantro v:onion v:jalapeno'),
  asian:     S('sa:soy-sauce sa:sriracha sa:chili-crisp sa:sweet-chili-sauce sa:hoisin-sauce f:sesame-oil v:green-onion s:lime-juice s:furikake n:sesame-seeds'),
  southasian: S('southasian.raita southasian.mango-chutney f:ghee s:cilantro s:lemon-juice s:chaat-masala sa:hot-sauce s:garam-masala'),
  mideast:   S('sa:hummus sa:tahini f:olive-oil s:za-atar s:lemon-juice s:sumac d:feta sa:aioli s:salt'),
  soups:     S('snacks.saltine-crackers d:shredded-cheese d:sour-cream sa:hot-sauce s:salt s:black-pepper d:parmesan'),
  fruit:     S('n:peanut-butter s:tajin d:greek-yogurt-plain d:whipped-cream f:honey s:cinnamon s:lime-juice'),
  snacks:    S('sa:ranch-dressing sa:salsa sa:hummus sa:queso-dip sa:french-onion-dip sa:guacamole n:peanut-butter'),
  desserts:  S('d:whipped-cream desserts.ice-cream fr:strawberries s:cinnamon'),
  yogurt:    S('f:honey breakfast.granola fr:blueberries fr:strawberries s:cinnamon f:maple-syrup'),
};

const NO_ADDONS = new Set(['seasonings', 'sauces', 'fats', 'alcohol', 'sweets', 'supplements', 'nuts']);
const COFFEE_RE = /\b(coffee|tea|latte|cappuccino|espresso|americano|mocha|chai|matcha|cold brew)\b/;

/** Which add-on list fits a food (or null for foods that rarely get extras: drinks, candy…). */
export function addonGroupFor(food) {
  if (!food) return null;
  const name = normalize(food.name);
  if (NO_ADDONS.has(food.cat)) return null;
  if (food.cat === 'drinks') return COFFEE_RE.test(name) ? 'coffee' : null;
  if (/\bpizza\b/.test(name)) return 'pizza';
  if (/\bsalad\b/.test(name)) return 'salad';
  if (food.cat === 'dairy') return /yogurt|cottage|parfait/.test(name) ? 'yogurt' : null;
  if (['fastfood', 'sandwiches'].includes(food.cat) || /\b(burger|sandwich|hot dog|sub|fries|nugget)/.test(name)) return 'fastfood';
  if (ADDON_GROUPS[food.cat]) return food.cat;
  return 'savory';
}

/**
 * Up to n add-on foods for a food: the ones you put on it last time first, then the usual
 * suspects for that kind of food, nudged by how often you use them.
 */
export function addonSuggestions(food, foodsById, usage = {}, n = 8) {
  const last = (usage[food?.id]?.addons || []).map(a => a.id);
  const group = ADDON_GROUPS[addonGroupFor(food)] || [];
  const curated = group.map((id, i) => [id, i]).sort((a, b) => (usage[b[0]]?.count || 0) - (usage[a[0]]?.count || 0) || a[1] - b[1]).map(x => x[0]);
  const ids = [...new Set([...last, ...curated])].filter(id => id !== food?.id && foodsById.has(id));
  return ids.slice(0, n).map(id => foodsById.get(id));
}

/** The amount to suggest for an add-on: what you used on this food last time, else your last portion, else 1 of its first unit. */
export function addonPortion(addon, mainFoodId, usage = {}) {
  const prev = (usage[mainFoodId]?.addons || []).find(a => a.id === addon.id);
  if (prev && prev.qty > 0 && prev.unit) return { qty: prev.qty, unit: prev.unit };
  const u = usage[addon.id];
  if (u && u.qty > 0 && u.unit) return { qty: u.qty, unit: u.unit };
  return { qty: 1, unit: (addon.units || ['serving'])[0] };
}

/** Remembers which add-ons went on a food, for "Same as last time". */
export function rememberAddons(usage, foodId, addons) {
  if (!foodId || !usage[foodId]) return usage;
  return { ...usage, [foodId]: { ...usage[foodId], addons: addons.map(a => ({ id: a.id, qty: a.qty, unit: a.unit })) } };
}

// ---------------------------------------------------------------- habits: around now, regulars, since last

/** A key that matches the same food across days: the food id, or the typed name. */
export function entryKey(e) { return e.foodId || `name:${normalize(e.name)}`; }

function tally(entries, keep = () => true) {
  const m = new Map();
  for (const e of entries) {
    if (e.addonOf || !keep(e)) continue;
    const k = entryKey(e);
    const cur = m.get(k) || { key: k, foodId: e.foodId || null, name: e.name, emoji: e.emoji, days: new Set(), meals: {}, latest: e };
    cur.days.add(e.day);
    cur.meals[e.meal] = (cur.meals[e.meal] || 0) + 1;
    if (`${e.day} ${e.time}` >= `${cur.latest.day} ${cur.latest.time}`) { cur.latest = e; cur.name = e.name; cur.emoji = e.emoji; }
    m.set(k, cur);
  }
  return [...m.values()].map(x => ({
    key: x.key, foodId: x.foodId, name: x.name, emoji: x.emoji, days: x.days.size,
    meal: Object.entries(x.meals).sort((a, b) => b[1] - a[1])[0][0],
    qty: x.latest.qty, unit: x.latest.unit, time: x.latest.time, lastDay: x.latest.day,
  })).sort((a, b) => b.days - a.days || b.lastDay.localeCompare(a.lastDay) || a.name.localeCompare(b.name));
}

/**
 * Foods you often have at this meal (on 2+ different days in `recent`), minus what's already
 * logged in that meal today. For the Add screen's "Around now" row.
 */
export function usualForMeal(recent, meal, { todayEntries = [], n = 8, minDays = 2 } = {}) {
  const have = new Set(todayEntries.filter(e => e.meal === meal).map(entryKey));
  return tally(recent, e => e.meal === meal).filter(x => x.days >= minDays && !have.has(x.key)).slice(0, n);
}

/**
 * Your regulars that are missing from a day: foods logged on at least `minDays` of the
 * days in `recent` (which should not include that day) but not on it. For the memory check.
 */
export function regularsMissing(recent, dayEntries, { minDays = 3, n = 6 } = {}) {
  const have = new Set(dayEntries.map(entryKey));
  return tally(recent).filter(x => x.days >= minDays && !have.has(x.key)).slice(0, n);
}

/**
 * When it's been a while since the last thing logged today: { last, minutes }. Null when
 * nothing is logged (the screen handles that) or the last entry is recent.
 */
export function sinceLast(entries, nowTime, { dayStartHour = DEFAULT_SETTINGS.dayStartHour, minHours = 2.5 } = {}) {
  const timed = entries.filter(e => /^\d{2}:\d{2}$/.test(e.time || ''));
  // Name the food, not the salt that went on it.
  const list = timed.some(e => !e.addonOf) ? timed.filter(e => !e.addonOf) : timed;
  if (!list.length || !/^\d{2}:\d{2}$/.test(nowTime || '')) return null;
  const last = list.reduce((a, b) => (dayMinutes(b.time, dayStartHour) > dayMinutes(a.time, dayStartHour) ? b : a));
  const minutes = dayMinutes(nowTime, dayStartHour) - dayMinutes(last.time, dayStartHour);
  return minutes >= minHours * 60 ? { last, minutes } : null;
}

// ---------------------------------------------------------------- reminders with hints

export const DEFAULT_REMINDERS = [
  { id: 'lunch', label: 'After lunch', time: '13:30', meal: 'lunch' },
  { id: 'dinner', label: 'After dinner', time: '19:30', meal: 'dinner' },
  { id: 'evening', label: 'Evening memory check', time: '21:00', meal: null },
];

const joinNames = (list) => list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}`;

/**
 * Text for a reminder, built from what you usually eat (recent entries) so the alert itself
 * jogs your memory: "Usually: chicken bowl, iced tea. Sauce, oil or a drink with it?"
 */
export function reminderText(rem, recent) {
  const lower = (s) => s.toLowerCase();
  // Snacks you tend to have in the hours before this reminder (morning ones before lunch, and so on).
  const snacksBetween = (from, to) => tally(recent, e => e.meal === 'snacks' && dayMinutes(e.time) >= dayMinutes(from) && dayMinutes(e.time) < dayMinutes(to))
    .filter(x => x.days >= 2).slice(0, 2).map(x => lower(x.name));
  if (rem.meal) {
    const usual = tally(recent, e => e.meal === rem.meal).filter(x => x.days >= 2).slice(0, 3).map(x => lower(x.name));
    const snacks = rem.meal === 'lunch' ? snacksBetween('04:00', '12:00') : snacksBetween('12:00', '19:00');
    const meal = MEAL_BY_ID[rem.meal].name.toLowerCase();
    const title = `Crumbs: log ${meal}`;
    const parts = [usual.length ? `Usually: ${usual.join(', ')}.` : `What did you have for ${meal}?`,
      'Oil, butter, sauce, dressing or seasoning on it? A drink with it?'];
    if (rem.meal === 'lunch') parts.push(snacks.length ? `Anything since breakfast, like ${joinNames(snacks)}?` : 'Anything since breakfast: coffee, a snack?');
    if (rem.meal === 'dinner') parts.push(snacks.length ? `An afternoon snack, like ${joinNames(snacks)}?` : 'An afternoon snack or drink?');
    return { title, body: parts.join(' ') };
  }
  const late = snacksBetween('19:00', '03:59');
  return {
    title: 'Crumbs: memory check, then MyFitnessPal',
    body: ['Drinks, sweets, snacks, bites while cooking, extras on your food.',
      late.length ? `Evening snack, like ${joinNames(late)}?` : '',
      'Then tick each item off as you enter it in MyFitnessPal.'].filter(Boolean).join(' '),
  };
}

function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }

/** Folds a content line at 75 bytes (RFC 5545), never inside a character. */
function icsFold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const icsStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * A calendar file with one daily repeating event per reminder, each with an alert at its time.
 * Times are "floating" (your phone's local time). `startDay` is the first day (YYYY-MM-DD).
 */
export function buildICS(reminders, { startDay, url = '', now = new Date() } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crumbs//Food log reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const r of reminders) {
    const [hh, mm] = r.time.split(':').map(Number);
    const endMin = hh * 60 + mm + 5;
    const date = startDay.replace(/-/g, '');
    const start = `${date}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`;
    const end = `${date}T${String(Math.floor(endMin / 60) % 24).padStart(2, '0')}${String(endMin % 60).padStart(2, '0')}00`;
    lines.push('BEGIN:VEVENT',
      `UID:crumbs-${r.id}-${newId('r').slice(2)}@crumbs`,
      `DTSTAMP:${icsStamp(now)}`,
      `DTSTART:${start}`,
      endMin < 24 * 60 ? `DTEND:${end}` : 'DURATION:PT5M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${icsEscape(r.title)}`,
      `DESCRIPTION:${icsEscape(r.body + (url ? `\n${url}` : ''))}`,
      ...(url ? [`URL:${url}`] : []),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(r.title)}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- end-of-day memory check

/**
 * Prompts for foods people commonly leave out, modelled on the "forgotten foods" pass of
 * the USDA Automated Multiple-Pass Method (beverages, sweets, savory snacks, fruits and
 * vegetables, cheese, breads) plus add-ons that are easy to miss when logging.
 */
export const MEMORY_PROMPTS = [
  { id: 'drinks', emoji: '☕', title: 'Drinks', hint: 'Coffee or tea and what went in it, juice, soda, energy drinks, smoothies, milk', cats: ['drinks', 'dairy'] },
  { id: 'alcohol', emoji: '🍷', title: 'Alcohol', hint: 'Beer, wine, a cocktail, a drink with dinner', cats: ['alcohol'] },
  { id: 'sweets', emoji: '🍫', title: 'Sweets', hint: 'Chocolate, candy, cookies, a bite of dessert, a pastry', cats: ['sweets', 'desserts'] },
  { id: 'snacks', emoji: '🍿', title: 'Snacks', hint: 'Chips, crackers, nuts, a bar, something from your desk, bag or car', cats: ['snacks', 'nuts'] },
  { id: 'fruitveg', emoji: '🍎', title: 'Fruit and vegetables', hint: 'A piece of fruit, a side salad, veggies with a dip', cats: ['fruit', 'veg'] },
  { id: 'bread', emoji: '🧀', title: 'Bread, rolls and cheese', hint: 'Toast, a roll with a meal, cheese on or with something', cats: ['bread', 'dairy'] },
  { id: 'extras', emoji: '🧂', title: 'Sauces, oil and seasonings', hint: 'Dressing, ketchup, mayo, butter on toast, oil in the pan, salt and spice rubs, creamer, sugar', cats: ['sauces', 'fats', 'seasonings'] },
  { id: 'tastes', emoji: '🤏', title: 'Bites and tastes', hint: 'Samples, tasting while cooking, finishing someone else’s plate', cats: [] },
  { id: 'supplements', emoji: '💪', title: 'Shakes and supplements', hint: 'Protein shake or bar, vitamins, electrolyte drinks', cats: ['supplements'] },
];

/**
 * Time gaps worth asking about: before the first entry, gaps of more than 4½ hours between
 * entries, and after the last one (unless it was late in the evening). Times are 'HH:MM'. Returns [{ kind, from?, to?, text }].
 */
export function memoryGaps(entries, { dayStartHour = DEFAULT_SETTINGS.dayStartHour, gapHours = 4.5, isToday = false, nowTime = null } = {}) {
  const times = entries.map(e => e.time).filter(t => /^\d{2}:\d{2}$/.test(t || ''))
    .sort((a, b) => dayMinutes(a, dayStartHour) - dayMinutes(b, dayStartHour));
  if (!times.length) return [{ kind: 'empty', text: 'Nothing logged yet. Walk through the day: morning, midday, afternoon, evening.' }];
  const out = [];
  const first = times[0], last = times[times.length - 1];
  if (dayMinutes(first, dayStartHour) >= dayMinutes('11:00', dayStartHour)) out.push({ kind: 'before', to: first, text: `Anything before ${timeLabel(first)}?` });
  for (let i = 1; i < times.length; i++) {
    const gap = dayMinutes(times[i], dayStartHour) - dayMinutes(times[i - 1], dayStartHour);
    if (gap > gapHours * 60) out.push({ kind: 'gap', from: times[i - 1], to: times[i], text: `Anything between ${timeLabel(times[i - 1])} and ${timeLabel(times[i])}?` });
  }
  const endRef = isToday && nowTime ? nowTime : '23:59';
  if (dayMinutes(endRef, dayStartHour) - dayMinutes(last, dayStartHour) >= gapHours * 60 / 2 && dayMinutes(last, dayStartHour) < dayMinutes('21:00', dayStartHour)) {
    out.push({ kind: 'after', from: last, text: `Anything after ${timeLabel(last)}?` });
  }
  return out;
}

// ---------------------------------------------------------------- display and export

export function sortEntries(entries, dayStartHour = DEFAULT_SETTINGS.dayStartHour) {
  const order = Object.fromEntries(MEALS.map((m, i) => [m.id, i]));
  return [...entries].sort((a, b) => (order[a.meal] ?? 9) - (order[b.meal] ?? 9)
    || dayMinutes(a.time, dayStartHour) - dayMinutes(b.time, dayStartHour)
    || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

export function groupByMeal(entries, dayStartHour) {
  const sorted = sortEntries(entries, dayStartHour);
  return MEALS.map(m => ({ meal: m, entries: sorted.filter(e => e.meal === m.id) }));
}

export function entryLine(e) {
  return `${formatAmount(e.qty, e.unit)} ${e.name}${e.note ? ` (${e.note})` : ''}`;
}

/** Plain text of a day, by meal — for copying into Notes or a message. */
export function dayText(entries, label, dayStartHour) {
  const lines = [`${label} — food log`];
  for (const g of groupByMeal(entries, dayStartHour)) {
    if (!g.entries.length) continue;
    lines.push('', g.meal.name);
    for (const e of g.entries) lines.push(`${e.done ? '✓' : '•'} ${entryLine(e)}`);
  }
  if (!entries.length) lines.push('', '(nothing logged)');
  return lines.join('\n');
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) || /^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
}

/** CSV for spreadsheets. Cells that could run as formulas are prefixed with ' . */
export function entriesToCSV(entries, dayStartHour) {
  const rows = [['date', 'time', 'meal', 'food', 'amount', 'unit', 'note', 'entered_in_myfitnesspal']];
  const sorted = [...entries].sort((a, b) => a.day.localeCompare(b.day));
  for (const day of [...new Set(sorted.map(e => e.day))]) {
    for (const e of sortEntries(sorted.filter(x => x.day === day), dayStartHour)) {
      rows.push([e.day, e.time || '', MEAL_BY_ID[e.meal]?.name || e.meal, e.name, e.qty, e.unit, e.note || '', e.done ? 'yes' : 'no']);
    }
  }
  return rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- entries and backups

export function newId(prefix = 'e') {
  const rnd = (globalThis.crypto && crypto.getRandomValues) ? [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('') : Math.random().toString(16).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rnd}`;
}

/** Checks an entry has what the app needs; returns a clean copy or null. */
export function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  if (typeof e.id !== 'string' || !isDay(e.day) || typeof e.name !== 'string' || !e.name.trim()) return null;
  const qty = Number(e.qty);
  if (!(qty > 0) || qty > 100000) return null;
  return {
    id: e.id, day: e.day, time: /^\d{2}:\d{2}$/.test(e.time || '') ? e.time : '12:00',
    meal: MEAL_BY_ID[e.meal] ? e.meal : 'snacks',
    foodId: typeof e.foodId === 'string' ? e.foodId : null,
    name: e.name.trim().slice(0, 120), emoji: typeof e.emoji === 'string' && e.emoji ? e.emoji.slice(0, 16) : '🍽️',
    qty, unit: typeof e.unit === 'string' && e.unit ? e.unit.slice(0, 20) : 'serving',
    note: typeof e.note === 'string' ? e.note.slice(0, 300) : '',
    photoId: typeof e.photoId === 'string' ? e.photoId : null,
    addonOf: typeof e.addonOf === 'string' ? e.addonOf : null,
    done: !!e.done,
    createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
    updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : new Date().toISOString(),
  };
}

export function cleanCustomFood(f) {
  if (!f || typeof f !== 'object' || typeof f.id !== 'string' || typeof f.name !== 'string' || !f.name.trim()) return null;
  const units = Array.isArray(f.units) ? f.units.filter(u => typeof u === 'string' && u).slice(0, 12) : [];
  return {
    id: f.id, name: f.name.trim().slice(0, 80), emoji: typeof f.emoji === 'string' && f.emoji ? f.emoji.slice(0, 16) : '🍽️',
    cat: typeof f.cat === 'string' ? f.cat : 'dishes', units: units.length ? units : ['serving', 'piece', 'cup', 'oz', 'g'],
    aliases: [], custom: true,
    updatedAt: typeof f.updatedAt === 'string' ? f.updatedAt : new Date().toISOString(),
  };
}

/** Checks a saved meal (a set of foods logged together); returns a clean copy or null. */
export function cleanMeal(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || typeof m.name !== 'string' || !m.name.trim()) return null;
  const items = (Array.isArray(m.items) ? m.items : []).map(it => {
    if (!it || typeof it.name !== 'string' || !it.name.trim()) return null;
    const qty = Number(it.qty);
    if (!(qty > 0) || qty > 100000) return null;
    return {
      foodId: typeof it.foodId === 'string' ? it.foodId : null, name: it.name.trim().slice(0, 120),
      emoji: typeof it.emoji === 'string' && it.emoji ? it.emoji.slice(0, 16) : '🍽️',
      qty, unit: typeof it.unit === 'string' && it.unit ? it.unit.slice(0, 20) : 'serving',
      addon: !!it.addon,
    };
  }).filter(Boolean).slice(0, 30);
  if (!items.length) return null;
  return {
    id: m.id, name: m.name.trim().slice(0, 60), emoji: typeof m.emoji === 'string' && m.emoji ? m.emoji.slice(0, 16) : items[0].emoji,
    meal: MEAL_BY_ID[m.meal] ? m.meal : null, items,
    updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : new Date().toISOString(),
  };
}

/** A suggested name for a saved meal: "Eggs, toast & coffee". */
export function mealName(items) {
  const names = items.map(i => i.name);
  if (names.length <= 1) return names[0] || 'My meal';
  const short = names.slice(0, 3);
  const text = `${short.slice(0, -1).join(', ')} & ${short[short.length - 1]}`;
  return (names.length > 3 ? `${text} +${names.length - 3}` : text).slice(0, 60);
}

function cleanUsage(u) {
  const out = { count: u.count, last: Number(u.last) || 0, qty: Number(u.qty) || 1, unit: String(u.unit || 'serving').slice(0, 20) };
  if (Array.isArray(u.addons)) {
    out.addons = u.addons.filter(a => a && typeof a.id === 'string' && Number(a.qty) > 0 && typeof a.unit === 'string')
      .slice(0, 12).map(a => ({ id: a.id, qty: Number(a.qty), unit: a.unit.slice(0, 20) }));
  }
  return out;
}

/**
 * Merges a backup into what's on the device. For the same id (entry, food or saved meal),
 * the newer updatedAt wins. Usage counts keep the larger count. Settings on this device are kept.
 */
export function mergeBackup(local, incoming) {
  if (!incoming || incoming.kind !== 'crumbs-backup') throw new Error('This file is not a Crumbs backup.');
  const byId = (arr, clean) => {
    const m = new Map();
    for (const x of arr || []) { const c = clean(x); if (c) m.set(c.id, c); }
    return m;
  };
  const merge = (a, b) => {
    const out = new Map(a);
    let added = 0, updated = 0;
    for (const [id, x] of b) {
      const cur = out.get(id);
      if (!cur) { out.set(id, x); added++; }
      else if (String(x.updatedAt) > String(cur.updatedAt)) { out.set(id, x); updated++; }
    }
    return { list: [...out.values()], added, updated };
  };
  const entries = merge(byId(local.entries, cleanEntry), byId(incoming.entries, cleanEntry));
  const foods = merge(byId(local.foods, cleanCustomFood), byId(incoming.foods, cleanCustomFood));
  const meals = merge(byId(local.meals, cleanMeal), byId(incoming.meals, cleanMeal));
  const usage = { ...(local.usage || {}) };
  for (const [id, u] of Object.entries(incoming.usage || {})) {
    if (!u || typeof u.count !== 'number') continue;
    if (!usage[id] || usage[id].count < u.count) usage[id] = cleanUsage(u);
  }
  const days = { ...(incoming.days || {}), ...(local.days || {}) };
  const photos = [...(local.photos || [])];
  const have = new Set(photos.map(p => p.id));
  for (const p of incoming.photos || []) if (p && typeof p.id === 'string' && typeof p.data === 'string' && p.data.startsWith('data:image/') && !have.has(p.id)) photos.push({ id: p.id, data: p.data });
  return {
    entries: entries.list, foods: foods.list, meals: meals.list, usage, days, photos,
    stats: { entriesAdded: entries.added, entriesUpdated: entries.updated, foodsAdded: foods.added, mealsAdded: meals.added },
  };
}
