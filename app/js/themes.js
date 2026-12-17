// Mindloft — themes: five built-in themes plus importable custom themes.
// Custom themes are plain JSON with hex colours only (validated, never raw CSS).

import * as S from './store.js';

export const BUILTIN_THEMES = [
  { id: 'light', name: 'Light', mode: 'light', preview: ['#f7f7f5', '#ffffff', '#1c1c1e', '#0e7c6b'] },
  { id: 'paper', name: 'Light Dimmed', mode: 'light', preview: ['#e9e7e0', '#f4f2ec', '#26241f', '#0d6f60'] },
  { id: 'dark', name: 'Dark', mode: 'dark', preview: ['#111113', '#1d1d1f', '#ececec', '#3cc4a8'] },
  { id: 'dimmed', name: 'Dark Dimmed', mode: 'dark', preview: ['#22262e', '#2b303a', '#d3d8e0', '#5fc9b2'] },
  { id: 'midnight', name: 'Midnight (high contrast)', mode: 'dark', preview: ['#000000', '#0a1a3a', '#ffffff', '#ffd60a'] },
];

// Keys a custom theme may set, and the CSS variable each maps to.
export const THEME_KEYS = {
  bg: '--bg', surface: '--surface', surface2: '--surface-2', border: '--border',
  text: '--text', text2: '--text-2', text3: '--text-3',
  accent: '--accent', accentText: '--accent-ink', link: '--link',
  highlight: '--mark', searchHit: '--hit', danger: '--danger', tabBar: '--tab-bg',
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function customThemes() { return S.pref('customThemes', []) || []; }

export function allThemes() {
  return [...BUILTIN_THEMES, ...customThemes().map(t => ({ id: 'custom:' + t.id, name: t.name, mode: t.mode, custom: t, preview: [t.colors.bg, t.colors.surface, t.colors.text, t.colors.accent].map(x => x || '#888') }))];
}

export function themeById(id) { return allThemes().find(t => t.id === id) || BUILTIN_THEMES[0]; }

/** Which theme should be showing right now. */
export function activeThemeId() {
  const mode = S.getSetting('themeMode');
  if (mode === 'fixed') return S.getSetting('theme') || 'light';
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return dark ? (S.getSetting('darkTheme') || 'dark') : (S.getSetting('lightTheme') || 'light');
}

export function applyTheme() {
  const root = document.documentElement;
  const t = themeById(activeThemeId());
  for (const v of [...Object.values(THEME_KEYS), '--graph-bg', '--graph-edge']) root.style.removeProperty(v);
  if (t.custom) {
    root.dataset.theme = t.mode === 'dark' ? 'dark' : 'light';
    const cols = t.custom.colors || {};
    for (const [k, v] of Object.entries(cols)) if (THEME_KEYS[k] && HEX.test(v)) root.style.setProperty(THEME_KEYS[k], v);
    // The map canvas reads these two; keep them in step with the custom colours.
    if (HEX.test(cols.bg || '')) root.style.setProperty('--graph-bg', cols.bg);
    if (HEX.test(cols.border || '')) root.style.setProperty('--graph-edge', cols.border);
  } else root.dataset.theme = t.id;
  root.dataset.mode = t.mode;
  root.style.colorScheme = t.mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  if (meta && bg) meta.setAttribute('content', bg);
  // Font size and family.
  const scale = Math.max(0.8, Math.min(1.5, Number(S.getSetting('fontScale')) || 1));
  root.style.setProperty('--fs', String(scale));
  root.dataset.font = S.getSetting('fontFamily') || 'system';
  root.classList.toggle('wide-layout', !!S.getSetting('wideLayout'));
}

let mq = null;
export function watchSystemTheme() {
  if (mq || !window.matchMedia) return;
  mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener?.('change', () => applyTheme());
}

// ---------- custom theme import/export ----------
function luminance(hex) {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  c = c.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Validate a custom theme object. Returns { theme, warnings } or throws with a clear message. */
export function validateTheme(input) {
  let obj = input;
  if (typeof input === 'string') {
    try { obj = JSON.parse(input); } catch { throw new Error('This is not valid JSON. Check for missing commas or quotes.'); }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('A theme must be a JSON object.');
  const name = String(obj.name ?? '').trim().slice(0, 40);
  if (!name) throw new Error('The theme needs a "name".');
  const mode = obj.mode === 'dark' ? 'dark' : obj.mode === 'light' ? 'light' : null;
  if (!mode) throw new Error('"mode" must be "light" or "dark".');
  const colors = {};
  const src = obj.colors && typeof obj.colors === 'object' ? obj.colors : {};
  const unknown = [];
  for (const [k, v] of Object.entries(src)) {
    if (!THEME_KEYS[k]) { unknown.push(k); continue; }
    if (typeof v !== 'string' || !HEX.test(v.trim())) throw new Error(`Colour "${k}" must be a hex value like #1a2b3c.`);
    colors[k] = v.trim();
  }
  for (const req of ['bg', 'surface', 'text', 'accent']) if (!colors[req]) throw new Error(`The theme needs a "${req}" colour.`);
  const warnings = [];
  if (unknown.length) warnings.push(`Ignored unknown keys: ${unknown.join(', ')}`);
  const c1 = contrast(colors.text, colors.bg), c2 = contrast(colors.text, colors.surface);
  if (c1 < 4.5 || c2 < 4.5) warnings.push(`Text contrast is low (${Math.min(c1, c2).toFixed(1)}:1). 4.5:1 or more is easier to read.`);
  return { theme: { id: String(obj.id || '').replace(/[^\w-]/g, '').slice(0, 24) || Math.random().toString(36).slice(2, 10), name, mode, colors }, warnings };
}

export async function saveCustomTheme(theme) {
  const list = customThemes().filter(t => t.id !== theme.id);
  list.push(theme);
  await S.setPref('customThemes', list);
}

export async function deleteCustomTheme(id) {
  await S.setPref('customThemes', customThemes().filter(t => t.id !== id));
  for (const key of ['theme', 'lightTheme', 'darkTheme']) if (S.getSetting(key) === 'custom:' + id) await S.setSetting(key, key === 'darkTheme' ? 'dark' : 'light');
}

/** Read the live colours of a theme so they can be exported as a starting point. */
export function exportThemeJSON(id = activeThemeId()) {
  const t = themeById(id);
  if (t.custom) return JSON.stringify({ name: t.custom.name, mode: t.custom.mode, colors: t.custom.colors }, null, 2);
  const probe = document.createElement('div');
  probe.dataset.theme = t.id;
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const colors = {};
  for (const [k, v] of Object.entries(THEME_KEYS)) {
    const val = cs.getPropertyValue(v).trim();
    if (HEX.test(val)) colors[k] = val;
  }
  probe.remove();
  return JSON.stringify({ name: `${t.name} (copy)`, mode: t.mode, colors }, null, 2);
}

export const SAMPLE_THEME = {
  name: 'Ocean Night',
  mode: 'dark',
  colors: { bg: '#06121f', surface: '#0d2033', surface2: '#15304a', border: '#24476a', text: '#e8f1fb', text2: '#a9c1da', accent: '#4fd1c5', accentText: '#04201d', link: '#7cc4ff', highlight: '#5c4a00', searchHit: '#7a5d00' },
};
