// Mindloft — hash router. Routes are also the deep links used by iOS Shortcuts:
//   #/today  #/braindump  #/capture?text=…  #/search?q=…  #/new/page  #/o/<id>

const routes = [];
let current = null;
let viewHost = null;
let onAfter = null;
const scrollMemory = new Map();

export function route(pattern, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/\//g, '\\/').replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '\\/?$');
  routes.push({ re, keys, handler });
}

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#/, '') || '/';
  const qi = raw.indexOf('?');
  const path = qi >= 0 ? raw.slice(0, qi) : raw;
  const query = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : '');
  return { path: path.startsWith('/') ? path : '/' + path, query, raw };
}

export function go(hash, { replace = false } = {}) {
  const h = hash.startsWith('#') ? hash : '#' + hash;
  if (replace) { history.replaceState(null, '', h); render(); }
  else if (location.hash === h) render();
  else location.hash = h;
}

export function back(fallback = '#/') {
  if (history.length > 1 && document.referrer !== undefined && sessionStorage.getItem('ml-nav') === '1') history.back();
  else go(fallback);
}

let renderSeq = 0;

export async function render() {
  const seq = ++renderSeq;
  const { path, query, raw } = parseHash();
  if (current) {
    scrollMemory.set(current.raw, scroller().scrollTop);
    try { current.view?.destroy?.(); } catch (e) { console.error(e); }
    current = null;
  }
  let matched = null, params = {};
  for (const r of routes) {
    const m = r.re.exec(path);
    if (m) { matched = r; r.keys.forEach((k, i) => { try { params[k] = decodeURIComponent(m[i + 1]); } catch { params[k] = m[i + 1]; } }); break; }
  }
  if (!matched) { go('#/', { replace: true }); return; }
  // Each render gets its own container, so a slow view that finishes after the
  // user has moved on cannot write into the page that replaced it.
  const host = document.createElement('div');
  host.className = 'view';
  viewHost.replaceChildren(host);
  const ctx = { params, query, raw, host };
  let view = null;
  try { view = await matched.handler(ctx); }
  catch (e) {
    console.error(e);
    host.replaceChildren();
    const p = document.createElement('div');
    p.className = 'empty-state';
    p.textContent = 'Something went wrong: ' + (e?.message || e);
    host.appendChild(p);
  }
  if (seq !== renderSeq) { try { view?.destroy?.(); } catch (e) { console.error(e); } return; }
  current = { raw, view };
  const y = scrollMemory.get(raw);
  if (!view?.manageScroll) scroller().scrollTop = y || 0;
  onAfter?.(ctx, view);
}

export function scroller() { return document.scrollingElement || document.documentElement; }

export function start(host, after) {
  viewHost = host;
  onAfter = after;
  window.addEventListener('hashchange', () => { sessionStorage.setItem('ml-nav', '1'); render(); });
  render();
}

export function currentView() { return current?.view; }
