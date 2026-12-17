// Whole-app checks: themes (incl. navy high-contrast and a custom theme), text size,
// startup note, deep links (Shortcuts), offline after first visit, map, charts,
// tasks, and recording audio (with a fake microphone).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const cssVar = (page, v) => page.evaluate(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), v);
const bodyBg = page => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('themes and text size', async (t) => {
  const app = await openApp({ dark: true });
  const { page } = app;
  try {
    await t.test('"Match device" follows the system: dark device → Dark theme', async () => {
      assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
      assert.equal(await bodyBg(page), 'rgb(17, 17, 19)');
    });
    await t.test('navy-and-black high-contrast theme', async () => {
      await nav(page, '#/settings/appearance', '.theme-card');
      await page.locator('.theme-card', { hasText: 'Midnight' }).click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'midnight');
      assert.equal(await page.getAttribute('html', 'data-theme'), 'midnight');
      assert.equal(await bodyBg(page), 'rgb(0, 0, 0)');
      assert.equal(await cssVar(page, '--surface'), '#0a1a3a');
      assert.equal(await page.getAttribute('meta[name="theme-color"]', 'content'), '#000000');
    });
    await t.test('"Always one theme" keeps Light even on a dark device', async () => {
      await page.locator('.segmented button', { hasText: 'Always one theme' }).click();
      await page.locator('.theme-card', { hasText: /^Light$/ }).first().click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
      assert.equal(await page.getAttribute('html', 'data-theme'), 'light');
      assert.equal(await bodyBg(page), 'rgb(247, 247, 245)');
    });
    await t.test('text size slider scales the app', async () => {
      await page.locator('input.range').fill('1.3');
      await page.locator('input.range').dispatchEvent('change');
      await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--fs') === '1.3');
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '20.8px');
    });
    await t.test('import a custom theme (JSON) and use it', async () => {
      const json = await page.evaluate(async () => JSON.stringify((await import('/js/themes.js')).SAMPLE_THEME));
      await page.locator('button', { hasText: 'Paste JSON' }).click();
      await page.fill('.sheet textarea', json);
      await page.locator('.sheet-foot button', { hasText: 'Import' }).click();
      await page.waitForSelector('.theme-card:has-text("Ocean Night")');
      await page.locator('.theme-card', { hasText: 'Ocean Night' }).click();
      await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(6, 18, 31)');
      assert.equal(await bodyBg(page), 'rgb(6, 18, 31)');
      assert.equal(await cssVar(page, '--accent'), '#4fd1c5');
      assert.equal(await cssVar(page, '--graph-bg'), '#06121f', 'the map follows the custom colours');
    });
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('startup note, deep links, offline', async (t) => {
  const app = await openApp({ phone: true });
  const { page, url } = app;
  try {
    await t.test('"Always open my Brain Dump" at start', async () => {
      await nav(page, '#/settings/startup', '.menu-item, .settings-group');
      await inApp(page, S => S.setSetting('launch', { kind: 'braindump' }));
      await page.goto(url); // cold start, no deep link
      await page.waitForFunction(() => location.hash.startsWith('#/o/braindump'));
      await page.waitForSelector('.title-input');
      assert.equal(await page.inputValue('.title-input'), 'Brain Dump');
    });
    await t.test('a deep link still wins over the startup note', async () => {
      await page.goto(url + '#/tasks');
      await page.waitForSelector('.task-add');
      assert.equal(await page.evaluate(() => location.hash), '#/tasks');
    });
    await t.test('#/capture?text=… opens quick capture with the text (Shortcuts)', async () => {
      await page.goto(url + '#/capture?text=' + encodeURIComponent('Idea from Siri'));
      await page.waitForSelector('.capture-input');
      assert.equal(await page.inputValue('.capture-input'), 'Idea from Siri');
      assert.equal(await page.evaluate(() => location.hash), '#/', 'the link does not repeat on reload');
      await page.locator('.sheet-foot button', { hasText: /^Save$/ }).click();
      await page.waitForSelector('.toast:has-text("Saved to Brain Dump")');
      const last = await inApp(page, S => S.get(S.brainDumpId()).blocks.at(-1).text);
      assert.equal(last, 'Idea from Siri');
    });
    await t.test('#/today opens today’s daily note', async () => {
      await page.goto(url + '#/today');
      await page.waitForFunction(() => /^#\/o\/daily/.test(location.hash));
      const key = await page.evaluate(() => decodeURIComponent(location.hash).split(':').pop());
      assert.match(key, /^\d{4}-\d{2}-\d{2}$/);
    });
    await t.test('#/new/page creates and opens a page', async () => {
      await page.goto(url + '#/new/page');
      await page.waitForFunction(() => /^#\/o\/.+\?new=1/.test(location.hash));
    });
    await t.test('works offline after the first visit (service worker)', async () => {
      await page.goto(url);
      await page.waitForFunction(async () => (await navigator.serviceWorker.ready) && !!navigator.serviceWorker.controller, null, { timeout: 15000 });
      await app.context.setOffline(true);
      await page.reload();
      await page.waitForSelector('#tabbar .tab');
      await page.waitForSelector('.offline-pill');
      await nav(page, '#/search', '.search-input');
      await page.fill('.search-input', 'Idea from Siri');
      await page.waitForSelector('.result');
      await app.context.setOffline(false);
    });
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('works from a sub-folder, as on GitHub Pages (/mindloft/)', async (t) => {
  const app = await openApp({ phone: true, base: '/mindloft/' });
  const { page, url } = app;
  try {
    await t.test('the app, its files and icons all load from the sub-folder', async () => {
      assert.ok(url.endsWith('/mindloft/'));
      const bad = await page.evaluate(async () => {
        const hrefs = [...document.querySelectorAll('link[href]')].map(l => l.href);
        const out = [];
        for (const h of hrefs) { const r = await fetch(h); if (!r.ok) out.push(h + ' ' + r.status); }
        return out;
      });
      assert.deepEqual(bad, []);
    });
    await t.test('Home Screen manifest: start page, scope and shortcuts stay inside the sub-folder', async () => {
      const m = await page.evaluate(async () => {
        const href = document.querySelector('link[rel=manifest]').href;
        const j = await (await fetch(href)).json();
        const abs = u => new URL(u, href).href;
        return { start: abs(j.start_url), scope: abs(j.scope), shortcuts: (j.shortcuts || []).map(s => abs(s.url)), icons: await Promise.all(j.icons.map(async i => (await fetch(abs(i.src))).status)) };
      });
      assert.equal(m.start, url);
      assert.equal(m.scope, url);
      assert.ok(m.shortcuts.length >= 3);
      for (const s of m.shortcuts) assert.ok(s.startsWith(url), s);
      assert.ok(m.icons.every(s => s === 200), String(m.icons));
    });
    await t.test('deep link #/braindump opens the Brain Dump', async () => {
      await page.goto(url + '#/braindump');
      await page.waitForSelector('.title-input');
      assert.equal(await page.inputValue('.title-input'), 'Brain Dump');
    });
    await t.test('offline after the first visit, with the service worker scoped to the sub-folder', async () => {
      await page.goto(url);
      const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
      assert.equal(scope, url);
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
      await app.context.setOffline(true);
      await page.reload();
      await page.waitForSelector('#tabbar .tab');
      await nav(page, '#/settings', '.settings-link');
      await app.context.setOffline(false);
    });
    assert.deepEqual(app.errors, []);
    assert.deepEqual(app.networkErrors, [], 'no file failed to load');
  } finally { await app.close(); }
});

test('map, charts, tasks, recording', async (t) => {
  const app = await openApp({ permissions: ['microphone'], args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const { page } = app;
  try {
    await inApp(page, async (S, md) => {
      const a = await S.createObject({ typeId: 'page', title: 'Alpha', blocks: [md.newBlock('p', 'Links to [[Beta]] and #topic'), md.newBlock('todo', 'Water plants', { due: '2020-01-01' })] });
      await S.createObject({ typeId: 'page', title: 'Beta', blocks: [md.newBlock('p', 'Back to [[Alpha]]')] });
      return a.id;
    });
    await t.test('map draws notes, links and tags', async () => {
      await nav(page, '#/graph', '.graph-canvas');
      await page.waitForTimeout(600);
      const labels = await page.locator('.graph-list li').allTextContents();
      for (const l of ['Alpha', 'Beta', '#topic']) assert.ok(labels.includes(l), `${l} in ${labels}`);
      const painted = await page.evaluate(() => { const c = document.querySelector('.graph-canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i + 3]) n++; return n; });
      assert.ok(painted > 100, 'canvas has drawing');
      for (const name of ['Show tags', 'Show labels', 'Download as image', 'Fit to screen', 'Zoom out', 'Zoom in', 'Filters']) assert.ok(await page.locator(`.graph-bar [aria-label="${name}"]`).count(), name);
    });
    await t.test('insights draws charts with a table view', async () => {
      await nav(page, '#/insights', 'figure.chart');
      assert.ok(await page.locator('figure.chart svg.chart-svg').count() >= 2);
      await page.locator('.chart-table-btn').first().click();
      assert.ok(await page.locator('.chart-table').first().isVisible());
    });
    await t.test('overdue task shows in Tasks and can be checked off there', async () => {
      await nav(page, '#/tasks', '.task-row');
      const row = page.locator('.task-row', { hasText: 'Water plants' });
      assert.match(await row.locator('.due-chip').getAttribute('class'), /overdue/);
      await row.locator('.chk').click();
      await page.waitForTimeout(150);
      const done = await inApp(page, S => S.allRecords().find(o => o.title === 'Alpha').blocks.find(b => b.text === 'Water plants').checked);
      assert.equal(done, true);
    });
    await t.test('record an audio note (fake microphone)', async () => {
      await nav(page, '#/search', '.search-input');
      await page.fill('.search-input', 'record audio');
      await page.locator('.cmd-row', { hasText: 'Record audio note' }).click();
      await page.waitForSelector('.rec-box');
      await page.waitForTimeout(1600);
      await page.locator('.sheet-foot button', { hasText: 'Stop & save' }).click();
      await page.waitForFunction(() => location.hash.startsWith('#/o/'), null, { timeout: 10000 });
      await page.waitForSelector('.media-stage audio');
      const info = await inApp(page, async S => { const o = S.allRecords().find(r => r.typeId === 'audio'); const b = await S.mediaBlob(o.data.mediaId); return { size: b?.size || 0, type: b?.type }; });
      assert.ok(info.size > 500, 'audio was recorded: ' + JSON.stringify(info));
      assert.match(info.type, /^audio\//);
    });
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
