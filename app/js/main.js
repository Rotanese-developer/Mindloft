// Mindloft — app start: storage, theme, routes, tab bar, startup note, sync, offline.

import * as S from './store.js';
import { route, start, go, parseHash } from './router.js';
import { h, ic, toast, closeTopSheet, closeAllSheets, anySheetOpen, dailyTitle } from './ui.js';
import { applyTheme, watchSystemTheme } from './themes.js';
import { setSyncUI, initSync, syncStatus, isConfigured, syncNow } from './sync/sync.js';
import { localDateKey, parseDateKey } from './core/util.js';

const lazy = (path, name) => async (ctx) => (await import(path))[name](ctx);

// ---------------------------------------------------------------- routes
function registerRoutes() {
  route('/', lazy('./views/home.js', 'homeView'));
  route('/o/:id', lazy('./views/object.js', 'objectView'));
  route('/type/:id', lazy('./views/lists.js', 'typeView'));
  route('/tag/:name', lazy('./views/lists.js', 'tagView'));
  route('/tags', lazy('./views/lists.js', 'tagsView'));
  route('/trash', lazy('./views/lists.js', 'trashView'));
  route('/search', lazy('./views/search.js', 'searchView'));
  route('/tasks', lazy('./views/tasks.js', 'tasksView'));
  route('/calendar', lazy('./views/calendar.js', 'calendarView'));
  route('/calendar/:month', lazy('./views/calendar.js', 'calendarView'));
  route('/graph', lazy('./views/graph.js', 'graphView'));
  route('/insights', lazy('./views/insights.js', 'insightsView'));
  route('/ai', lazy('./views/ai.js', 'aiHomeView'));
  route('/ai/:id', lazy('./views/ai.js', 'aiChatView'));
  route('/settings', lazy('./views/settings.js', 'settingsView'));
  route('/settings/:section', lazy('./views/settings.js', 'settingsView'));

  // ----- action routes (deep links for the Home Screen, Shortcuts and bookmarks) -----
  // They replace their own URL, so Back and reloads do not repeat the action.
  route('/capture', async (ctx) => {
    const { homeView } = await import('./views/home.js');
    const { quickCapture } = await import('./views/common.js');
    const q = ctx.query;
    history.replaceState(null, '', '#/');
    const view = homeView(ctx);
    quickCapture({ text: q.get('text') || '', title: q.get('title') || '', url: q.get('url') || '' });
    return view;
  });
  route('/today', async () => {
    const key = localDateKey();
    const d = await S.getOrCreateDaily(key, S.currentSpaceId(), () => dailyTitle(parseDateKey(key)));
    go(`#/o/${encodeURIComponent(d.id)}`, { replace: true });
  });
  route('/braindump', async () => {
    const bd = await S.getOrCreateBrainDump();
    go(`#/o/${encodeURIComponent(bd.id)}`, { replace: true });
  });
  route('/new/:type', async (ctx) => {
    const typeId = ctx.params.type;
    const t = S.typeOf(typeId);
    if (typeId === 'aichat') { go('#/ai/new', { replace: true }); return; }
    if (typeId === 'daily') { go('#/today', { replace: true }); return; }
    const { homeView } = await import('./views/home.js');
    history.replaceState(null, '', '#/');
    if (!t || t.media) {
      const view = homeView(ctx);
      toast(t ? `Tap + to add ${t.name.toLowerCase() === 'image' ? 'an image' : 'a ' + t.name.toLowerCase()}` : `There is no “${typeId}” type`);
      return view;
    }
    const view = homeView(ctx);
    const { newObject } = await import('./views/common.js');
    await newObject(typeId, { title: ctx.query.get('title') || '', replace: true });
    return view;
  });
}

// ---------------------------------------------------------------- tab bar
const TABS = [
  { id: 'home', label: 'Home', icon: 'home', hash: '#/' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', hash: '#/calendar' },
  { id: 'tasks', label: 'Tasks', icon: 'tasks', hash: '#/tasks' },
  { id: 'plus' },
  { id: 'ai', label: 'Assistant', icon: 'sparkle', hash: '#/ai' },
  { id: 'search', label: 'Search', icon: 'search', hash: '#/search' },
];

function buildTabbar(bar) {
  bar.setAttribute('aria-label', 'Main');
  bar.replaceChildren(...TABS.map(t => {
    if (t.id === 'plus') {
      return h('button', { type: 'button', class: 'tab tab-plus', 'aria-label': 'Capture or create', onclick: async () => (await import('./views/common.js')).quickCapture() },
        h('span', { class: 'plus-circle' }, ic('plus', { size: 26 })));
    }
    return h('a', { class: 'tab', href: t.hash, dataset: { tab: t.id } }, ic(t.icon, { size: 22 }), h('span', {}, t.label));
  }));
}

function paintChrome() {
  const { path } = parseHash();
  const tab = path === '/' ? 'home'
    : path.startsWith('/calendar') ? 'calendar'
    : path.startsWith('/tasks') ? 'tasks'
    : path.startsWith('/ai') ? 'ai'
    : path.startsWith('/search') ? 'search' : '';
  for (const a of document.querySelectorAll('#tabbar .tab[data-tab]')) {
    const on = a.dataset.tab === tab;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  // A note and a chat use the whole screen (the editor and composer need the bottom edge).
  document.body.classList.toggle('no-tabs', /^\/o\//.test(path) || /^\/ai\/[^/]+/.test(path));
  paintSyncDot();
}

// ---------------------------------------------------------------- sync status dot
function paintSyncDot(st = syncStatus()) {
  const dot = document.getElementById('sync-dot');
  if (!dot) return;
  dot.className = `sync-dot s-${st.state || 'off'}`;
  const label = st.state === 'off' ? 'Sync is off (tap to set up)' : st.message || st.state;
  dot.title = label;
  dot.setAttribute('role', 'button');
  dot.setAttribute('tabindex', '0');
  dot.setAttribute('aria-label', `Sync status: ${label}`);
}

function onSyncDot() {
  if (!isConfigured()) { go('#/settings/sync'); return; }
  const st = syncStatus();
  if (st.state === 'syncing') { toast(st.message || 'Syncing…'); return; }
  syncNow({ interactive: true }).then(r => {
    const s = syncStatus();
    if (r) toast(s.message || 'Synced');
    else if (s.state === 'error' || s.state === 'locked') toast(s.message, { kind: 'error', action: 'Settings', onAction: () => go('#/settings/sync') });
  });
}

// ---------------------------------------------------------------- startup note
function launchHash() {
  const l = S.getSetting('launch') || { kind: 'home' };
  switch (l.kind) {
    case 'braindump': return '#/braindump';
    case 'today': return '#/today';
    case 'capture': return '#/capture';
    case 'search': return '#/search';
    case 'object': { const o = l.id && S.get(l.id); return o && !o.deleted ? `#/o/${encodeURIComponent(o.id)}` : '#/'; }
    default: return '#/';
  }
}

// ---------------------------------------------------------------- offline indicator
function watchOnline() {
  let pill = null;
  const paint = () => {
    const off = navigator.onLine === false;
    if (off && !pill) {
      pill = h('div', { class: 'offline-pill', role: 'status' }, ic('wifiOff', { size: 13 }), 'Offline — everything still works');
      document.body.appendChild(pill);
    } else if (!off && pill) { pill.remove(); pill = null; }
  };
  window.addEventListener('online', () => { paint(); });
  window.addEventListener('offline', () => { paint(); });
  paint();
}

// ---------------------------------------------------------------- service worker
let updateAsked = false;
function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = (w) => {
      if (!w) return;
      toast('A new version of Mindloft is ready', { duration: 15000, action: 'Update', onAction: () => { updateAsked = true; w.postMessage({ type: 'skipWaiting' }); } });
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    // Look for updates when the app comes back to the foreground.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(e => console.warn('service worker not registered', e));
  // Reload only when the person tapped Update. The very first install also changes
  // the controller (clients.claim), and reloading then would lose what they are typing.
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !updateAsked) return;
    reloading = true;
    S.emit('flush');
    setTimeout(() => location.reload(), 150);
  });
}

// ---------------------------------------------------------------- errors
function showFatal(err) {
  console.error(err);
  const box = document.getElementById('view') || document.body;
  const msg = String(err?.message || err);
  const privateHint = /indexeddb|database|storage|quota|security/i.test(msg)
    ? 'Your browser did not let Mindloft open its storage. In Safari, this happens in Private Browsing or when “Block all cookies” is on. Open Mindloft in a normal window.'
    : 'Try reloading. If it keeps happening, your notes are still stored on this device.';
  box.replaceChildren(h('div', { class: 'boot-error stack' },
    h('h2', {}, 'Mindloft could not start'),
    h('p', {}, privateHint),
    h('pre', { class: 'version-preview' }, msg),
    h('button', { type: 'button', class: 'btn primary', onclick: () => location.reload() }, 'Reload')));
}

// ---------------------------------------------------------------- boot
async function boot() {
  const viewEl = document.getElementById('view');
  const bar = document.getElementById('tabbar');
  let info;
  try { info = await S.init(); }
  catch (e) { showFatal(e); return; }

  applyTheme();
  watchSystemTheme();
  S.on('settings', e => {
    if (['theme', 'themeMode', 'lightTheme', 'darkTheme', 'fontScale', 'fontFamily', 'wideLayout'].includes(e.key)) applyTheme();
  });
  // Custom themes are synced as records; re-apply when they change.
  S.on('change', e => { if (e?.ids?.some(id => id === 'pref:customThemes')) applyTheme(); });

  buildTabbar(bar);
  registerRoutes();

  // Sync: passphrase prompts come from Settings; status shows in the dot on Home.
  setSyncUI({
    askPassphrase: async (opts) => (await import('./views/settings.js')).askPassphrase(opts),
    wrongPassphrase: () => toast('That passphrase does not match. Try again.', { kind: 'error' }),
  });
  S.on('sync', st => paintSyncDot(st));
  document.addEventListener('click', e => { if (e.target.closest?.('#sync-dot')) onSyncDot(); });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target?.id === 'sync-dot') { e.preventDefault(); onSyncDot(); } });

  // Android share sheet (Web Share Target): ./index.html?title=&text=&url=
  const qs = new URLSearchParams(location.search);
  let shared = null;
  if (qs.get('share') || qs.has('text') || qs.has('url') || qs.has('title')) {
    shared = { title: qs.get('title') || '', text: qs.get('text') || '', url: qs.get('url') || '' };
    history.replaceState(null, '', location.pathname + '#/');
  }

  // Cold start with no deep link: open what Settings → Startup says.
  if (!shared && (!location.hash || location.hash === '#' || location.hash === '#/')) {
    const lh = launchHash();
    if (lh !== '#/') history.replaceState(null, '', lh);
  }

  start(viewEl, () => paintChrome());
  // Leaving a page (Back, a link, a deep link) closes any sheet left open on it.
  window.addEventListener('hashchange', () => { closeAllSheets(); paintChrome(); });

  if (shared) (await import('./views/common.js')).quickCapture(shared);

  // Keyboard: ⌘K search, Esc closes the top sheet.
  window.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (anySheetOpen()) closeTopSheet(); go('#/search'); }
    else if (e.key === 'Escape' && anySheetOpen()) { e.preventDefault(); e.stopImmediatePropagation(); closeTopSheet(); }
  }, true);

  // Save the note being edited whenever the app may be put away.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') S.emit('flush'); });
  window.addEventListener('pagehide', () => S.emit('flush'));

  watchOnline();
  initSync();
  registerServiceWorker();

  // Ask the browser to keep the data (Safari may otherwise clear it after weeks unused).
  if (info.firstRun) S.requestPersist().catch(() => {});
  else if (!S.getSetting('persistAsked')) { S.requestPersist().catch(() => {}); S.setSetting('persistAsked', true); }
}

window.addEventListener('error', e => console.error('Uncaught', e.error || e.message));
window.addEventListener('unhandledrejection', e => console.error('Unhandled', e.reason));
boot();
