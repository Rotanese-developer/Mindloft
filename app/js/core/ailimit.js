// Mindloft — AI message limit.
// A self-set cap on how many AI requests can be made per period. A period runs from
// one reset time to the next (local time). Every reset gives the full allowance again.
// Pure functions: the clock and the usage list are passed in, so this is unit-tested.

export const DEFAULT_LIMIT = { on: true, max: 7, resets: ['07:30', '19:30'] };
export const MAX_RESETS = 6;
export const MAX_MESSAGES = 500;

/** 'HH:MM' (24-hour) -> minutes after midnight, or null when not a valid time. */
export function parseTime(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const h = +m[1], min = +m[2];
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function formatHHMM(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Clean up a stored setting: valid, sorted, unique reset times (at least one), a sane max. */
export function normalizeLimit(cfg) {
  const c = { ...DEFAULT_LIMIT, ...(cfg || {}) };
  const max = Math.round(Number(c.max));
  const mins = [...new Set((Array.isArray(c.resets) ? c.resets : []).map(parseTime).filter(v => v != null))].sort((a, b) => a - b).slice(0, MAX_RESETS);
  return {
    on: c.on !== false,
    max: Number.isFinite(max) ? Math.min(MAX_MESSAGES, Math.max(1, max)) : DEFAULT_LIMIT.max,
    resets: (mins.length ? mins : DEFAULT_LIMIT.resets.map(parseTime)).map(formatHHMM),
  };
}

/**
 * The period that contains `now`: from the latest reset at or before now, to the next
 * reset after now. Uses local time, so it follows the device's time zone and daylight
 * saving (a reset that falls in a skipped hour happens at the first valid moment after).
 */
export function periodAt(now, resets) {
  const t = +now;
  const d = new Date(t);
  const mins = normalizeLimit({ resets }).resets.map(parseTime);
  let start = -Infinity, end = Infinity;
  for (let off = -1; off <= 1; off++) {
    for (const m of mins) {
      const c = +new Date(d.getFullYear(), d.getMonth(), d.getDate() + off, Math.floor(m / 60), m % 60, 0, 0);
      if (c <= t && c > start) start = c;
      if (c > t && c < end) end = c;
    }
  }
  return { start, end };
}

/** Number of distinct uses (by id) with start <= t < end. */
export function countUses(uses, start, end) {
  const ids = new Set();
  for (const u of uses || []) if (u && u.id && Number.isFinite(u.t) && u.t >= start && u.t < end) ids.add(u.id);
  return ids.size;
}

/** Everything the screens need: whether sending is allowed, how many are left, when it resets. */
export function limitStatus({ cfg, uses, now = Date.now() }) {
  const c = normalizeLimit(cfg);
  const { start, end } = periodAt(now, c.resets);
  const used = countUses(uses, start, end);
  return { on: c.on, max: c.max, used, left: c.on ? Math.max(0, c.max - used) : Infinity, blocked: c.on && used >= c.max, start, end };
}

/** Drop uses too old to matter (keeps the device log small). */
export function pruneUses(uses, now = Date.now(), keepMs = 3 * 24 * 3600 * 1000) {
  const seen = new Set();
  return (uses || []).filter(u => u && u.id && Number.isFinite(u.t) && u.t > now - keepMs && !seen.has(u.id) && seen.add(u.id));
}

/** "in 3 h 5 min", "in 12 min", "in less than a minute" */
export function untilText(ms) {
  const m = Math.ceil(Math.max(0, ms) / 60000);
  if (m <= 0) return 'in less than a minute';
  const h = Math.floor(m / 60), r = m % 60;
  return 'in ' + (h ? `${h} h${r ? ` ${r} min` : ''}` : `${r} min`);
}
