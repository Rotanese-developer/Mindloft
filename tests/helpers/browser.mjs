// Starts the static server and a Chromium page for end-to-end tests.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  return require(execSync('npm root -g').toString().trim() + '/playwright');
}
export const pw = loadPlaywright();

/**
 * @param {{ phone?: boolean, dark?: boolean, offlineSW?: boolean }} opts
 * phone: emulate an iPhone-sized touch screen (Chromium with iPhone viewport + UA).
 * app: 'crumbs' opens the Crumbs food log (served at <base>crumbs/) instead of Mindloft.
 */
export async function openApp({ phone = false, dark = false, permissions = [], args = [], base = '/', timezoneId, clockTime, app = 'mindloft' } = {}) {
  const served = await serve(0, { base });
  const server = served.server;
  const url = app === 'crumbs' ? served.url + 'crumbs/' : served.url;
  const browser = await pw.chromium.launch({ args });
  const ctxOpts = phone
    ? { ...pw.devices['iPhone 13'], deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' }
    : { viewport: { width: 1100, height: 850 }, colorScheme: dark ? 'dark' : 'light' };
  delete ctxOpts.defaultBrowserType;
  const context = await browser.newContext({ ...ctxOpts, permissions, ...(timezoneId ? { timezoneId } : {}) });
  const page = await context.newPage();
  // clockTime: start the page's clock at this moment (it then runs on; tests can move it).
  if (clockTime != null) await page.clock.install({ time: clockTime });
  const errors = [];
  const networkErrors = []; // the browser's own "Failed to load resource" lines (e.g. an expected 404/409)
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (/^Failed to load resource/.test(m.text())) networkErrors.push(m.text());
    else errors.push('console: ' + m.text());
  });
  await page.goto(url);
  await page.waitForSelector('#tabbar .tab');
  return {
    browser, context, page, url, siteUrl: served.url, errors, networkErrors,
    async newPage() { const p = await context.newPage(); p.on('pageerror', e => errors.push('pageerror: ' + e.message)); await p.goto(url); await p.waitForSelector('#tabbar .tab'); return p; },
    async close() { await browser.close(); await new Promise(r => server.close(r)); },
  };
}

/** Navigate by hash and wait until the router has rendered. */
export async function nav(page, hash, waitFor) {
  await page.evaluate(h => { location.hash = h; }, hash);
  if (waitFor) await page.waitForSelector(waitFor);
  else await page.waitForTimeout(250);
}

/** Run code in the page with the app's own modules (same instances the app uses).
 * Sent as a DevTools expression, so the page's strict CSP (no eval) stays on. */
export function inApp(page, fn, arg) {
  return page.evaluate(`(async () => {
    const S = await import(new URL('./js/store.js', document.baseURI).href);
    const md = await import(new URL('./js/core/markdown.js', document.baseURI).href);
    return (${fn.toString()})(S, md, ${JSON.stringify(arg === undefined ? null : arg)});
  })()`);
}
