// Crumbs food log, end to end on an iPhone-sized screen: logging from categories, search,
// typed foods and your own foods; portions; the Day screen and its MyFitnessPal checkboxes;
// the evening memory check; history; settings; backup and restore; CSV; offline; and
// living next to Mindloft on the same site without the two service workers clashing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openApp } from '../helpers/browser.mjs';

const sheet = 'dialog.sheet[open]';

async function logFromSheet(page, { qty, unit, meal } = {}) {
  await page.waitForSelector(sheet);
  if (unit) await page.locator(`${sheet} .chip`, { hasText: new RegExp(`^${unit}$`) }).first().click();
  if (qty != null) await page.fill(`${sheet} .qty-input`, String(qty));
  if (meal) await page.locator(`${sheet} .seg-btn`, { hasText: meal }).click();
  await page.locator(`${sheet} button[type=submit]`).click();
  await page.waitForSelector(sheet, { state: 'detached' });
}

/** Go to a screen and wait until it has finished drawing. */
async function nav(page, hash, waitFor) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForFunction(h => document.getElementById('view').dataset.route === h, hash);
  if (waitFor) await page.waitForSelector(waitFor);
}

const entries = (page) => page.evaluate(async () => {
  const DB = await import(new URL('./js/db.js', document.baseURI).href);
  return (await DB.allEntries()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
});

test('Crumbs: log food, check it off for MyFitnessPal, memory check', async (t) => {
  // 12:40 on a weekday: lunch time.
  const app = await openApp({ phone: true, app: 'crumbs', clockTime: new Date(2026, 2, 10, 12, 40) });
  const { page } = app;
  try {
    await t.test('first visit: welcome card and all 31 food categories', async () => {
      assert.equal(await page.title(), 'Crumbs');
      await page.waitForSelector('.card.intro');
      assert.equal(await page.locator('.grid.cats .tile').count(), 31);
      assert.match(await page.textContent('.top-sub'), /Today · Lunch/);
    });

    await t.test('category → food → portion sheet → logged, with Undo', async () => {
      await page.locator('.card.intro button', { hasText: 'Got it' }).click();
      await page.locator('.grid.cats .tile', { hasText: 'Fruits' }).click();
      await page.waitForFunction(() => location.hash.includes('cat=fruit'));
      await page.locator('.tile', { hasText: /^🍌Banana$/ }).click();
      await page.waitForSelector(sheet);
      assert.equal(await page.inputValue(`${sheet} .qty-input`), '1');
      assert.equal(await page.textContent(`${sheet} .qty-unit`), 'piece');
      assert.equal(await page.getAttribute(`${sheet} .seg-btn[aria-pressed="true"]`, 'aria-pressed'), 'true');
      assert.match(await page.textContent(`${sheet} .seg-btn[aria-pressed="true"]`), /Lunch/);
      await page.locator(`${sheet} .chip`, { hasText: /^½$/ }).click();
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForSelector('.toast:has-text("Logged")');
      assert.match(await page.textContent('.toast'), /Logged ½ piece Banana · Lunch/);
      const list = await entries(page);
      assert.equal(list.length, 1);
      assert.equal(list[0].qty, 0.5);
      assert.equal(list[0].day, '2026-03-10');
      assert.match(list[0].time, /^12:4\d$/);
    });

    await t.test('Undo removes it again', async () => {
      await page.locator('.toast-act', { hasText: 'Undo' }).click();
      await page.waitForFunction(async () => {
        const DB = await import(new URL('./js/db.js', document.baseURI).href);
        return (await DB.allEntries()).length === 0;
      });
    });

    await t.test('search with a typo, change unit to oz and type an amount', async () => {
      await nav(page, '#/add', '.search');
      await page.fill('.search', 'chiken brest');
      await page.locator('.results .tile', { hasText: 'Chicken breast' }).first().click();
      await logFromSheet(page, { unit: 'oz', qty: '6' });
      const e = (await entries(page)).at(-1);
      assert.deepEqual([e.name, e.qty, e.unit, e.meal], ['Chicken breast', 6, 'oz', 'lunch']);
      await page.waitForFunction(() => document.querySelector('.search').value === '', null, { timeout: 5000 }); // search clears for the next item
    });

    await t.test('"anything with it?" suggests the extras people forget', async () => {
      await page.waitForSelector('.card.with-it');
      await page.locator('.card.with-it .chip', { hasText: 'A drink' }).click();
      await page.waitForFunction(() => location.hash.includes('cat=drinks') && location.hash.includes('meal=lunch'));
      await page.locator('.tile', { hasText: 'Iced tea' }).first().click();
      await logFromSheet(page, { unit: 'fl oz', qty: '16' });
      const e = (await entries(page)).at(-1);
      assert.deepEqual([e.name, e.qty, e.unit, e.meal], ['Iced tea', 16, 'fl oz', 'lunch']);
    });

    await t.test('a food that is not in the list is logged as typed', async () => {
      await nav(page, '#/add', '.search');
      await page.fill('.search', "grandma's lasagna rolls");
      await page.locator('.typed button', { hasText: /as typed/ }).click();
      await page.waitForSelector(sheet);
      assert.equal(await page.inputValue(`${sheet} input[aria-label="Food name"]`), "Grandma's lasagna rolls");
      assert.equal(await page.textContent(`${sheet} .log-emoji`), '🍝', 'icon borrowed from Lasagna');
      await logFromSheet(page, { meal: 'Dinner' });
      const e = (await entries(page)).at(-1);
      assert.equal(e.name, "Grandma's lasagna rolls");
      assert.equal(e.foodId, null);
      assert.equal(e.meal, 'dinner');
      assert.equal(e.unit, 'serving');
    });

    await t.test('save your own food with an icon and portions, then find it in search', async () => {
      await page.fill('.search', 'Protein cookie dough bites');
      await page.locator('.typed button', { hasText: 'Save as my food' }).click();
      await page.waitForSelector(`${sheet} .emoji-grid`);
      await page.locator(`${sheet} .emoji-btn[aria-label="Icon 🍪"]`).click();
      await page.selectOption(`${sheet} select`, 'snacks');
      await page.locator(`${sheet} button[type=submit]`).click();
      // Saving opens its portion sheet straight away.
      await page.waitForSelector(`${sheet} .qty-input`);
      await logFromSheet(page, { qty: '3', unit: 'piece' });
      const e = (await entries(page)).at(-1);
      assert.equal(e.name, 'Protein cookie dough bites');
      assert.equal(e.emoji, '🍪');
      assert.match(e.foodId, /^my\./);
      await page.fill('.search', 'cookie dough');
      await page.waitForSelector('.results .tile:has-text("Protein cookie dough bites")');
    });

    await t.test('"Your usual" remembers the last portion; one-tap logging uses it', async () => {
      await page.fill('.search', '');
      await page.waitForSelector('.section-head:has-text("Your usual")');
      const tile = page.locator('.tile', { hasText: 'Chicken breast' }).first();
      assert.match(await tile.textContent(), /6 oz/);
      await nav(page, '#/more', '.switch input');
      await page.locator('.switch', { hasText: 'One-tap logging' }).locator('input').check();
      await nav(page, '#/add', '.search');
      const before = (await entries(page)).length;
      await page.locator('.tile', { hasText: 'Chicken breast' }).first().click();
      await page.waitForSelector('.toast:has-text("Logged 6 oz Chicken breast")');
      assert.equal(await page.locator(sheet).count(), 0, 'no sheet with one-tap logging');
      assert.equal((await entries(page)).length, before + 1);
      // Change on the message opens it to adjust.
      await page.locator('.toast-act', { hasText: 'Change' }).click();
      await page.waitForSelector(`${sheet} .qty-input`);
      await page.fill(`${sheet} .qty-input`, '4');
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForSelector(sheet, { state: 'detached' });
      assert.equal((await entries(page)).at(-1).qty, 4);
      await nav(page, '#/more', '.switch input');
      await page.locator('.switch', { hasText: 'One-tap logging' }).locator('input').uncheck();
    });

    await t.test('Day screen: grouped by MyFitnessPal meal, tick items off, edit, delete with Undo', async () => {
      await nav(page, '#/day', '.meal');
      const heads = await page.locator('.meal-head h2').allTextContents();
      assert.deepEqual(heads.map(s => s.replace(/[^\w ·\d]/gu, '').trim().split(' ')[0]), ['Breakfast', 'Lunch', 'Dinner', 'Snacks']);
      assert.match(await page.textContent('.summary'), /5 things logged/);
      assert.match(await page.textContent('.summary'), /0 of 5 in MyFitnessPal/);
      await page.locator('.entry', { hasText: 'Iced tea' }).locator('.check input').check();
      await page.waitForFunction(() => /1 of 5 in MyFitnessPal/.test(document.querySelector('.summary').textContent));
      await page.reload();
      await page.waitForSelector('.entry.done:has-text("Iced tea")');
      // Edit
      await page.locator('.entry', { hasText: "Grandma's lasagna rolls" }).locator('.entry-main').click();
      await page.waitForSelector(`${sheet} .qty-input`);
      await page.fill(`${sheet} .qty-input`, '1 1/2');
      await page.fill(`${sheet} input[aria-label="Note"]`, 'with garlic bread');
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForFunction(() => /1½ servings · 12:4\d PM · with garlic bread/.test(document.querySelector('.page.day').textContent));
      // Delete, then Undo
      await page.locator('.entry', { hasText: 'Protein cookie dough bites' }).locator('.entry-main').click();
      await page.locator(`${sheet} button`, { hasText: 'Delete' }).click();
      await page.waitForSelector('.entry:has-text("Protein cookie dough bites")', { state: 'detached' });
      await page.locator('.toast-act', { hasText: 'Undo' }).click();
      await page.waitForSelector('.entry:has-text("Protein cookie dough bites")');
    });

    await t.test('copy the day as text', async () => {
      await app.context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.locator('button[aria-label="Copy this day as text"]').click();
      await page.waitForSelector('.toast:has-text("Copied")');
      const text = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(text, /^Today — food log/);
      assert.match(text, /Lunch\n• 6 oz Chicken breast/);
      assert.match(text, /✓ 16 fl oz Iced tea/);
    });

    await t.test('memory check: gaps, forgotten-food prompts, adding from a prompt, then back', async () => {
      await page.clock.setFixedTime(new Date(2026, 2, 10, 21, 15));
      await nav(page, '#/review/2026-03-10', '.prompts');
      assert.ok(await page.locator('.prompt').count() >= 7);
      assert.match(await page.textContent('.prompt:has-text("Drinks")'), /Logged: Iced tea/);
      assert.match(await page.textContent('.gaps'), /Anything before 12:4\d PM\?/);
      assert.match(await page.textContent('.gaps'), /Anything after 12:4\d PM\?/);
      await page.locator('.prompt', { hasText: 'Sweets' }).locator('a', { hasText: 'Add' }).click();
      await page.waitForSelector('.banner:has-text("Back to memory check")');
      await page.locator('.tile', { hasText: 'Dark chocolate' }).first().click();
      await logFromSheet(page, { unit: 'square', qty: '2', meal: 'Snacks' });
      await page.locator('.banner a', { hasText: 'Back to memory check' }).click();
      await page.waitForSelector('.prompts');
      assert.match(await page.textContent('.prompt:has-text("Sweets")'), /Logged: Dark chocolate/);
      await page.locator('.prompt', { hasText: 'Alcohol' }).locator('button', { hasText: 'No' }).click();
      await page.waitForSelector('.prompt.answered:has-text("Alcohol")');
    });

    await t.test('checklist for MyFitnessPal, then finish the day', async () => {
      await page.locator('a', { hasText: 'Next: enter in MyFitnessPal' }).click();
      await page.waitForSelector('.steps li.now:has-text("Enter in MyFitnessPal")');
      for (const name of ['Chicken breast', 'Dark chocolate']) await page.locator('.entry', { hasText: name }).first().locator('.check input').check();
      await page.waitForFunction(() => /3 of 6 entered/.test(document.querySelector('.summary').textContent));
      await page.locator('button', { hasText: 'Finish day' }).click();
      await page.waitForSelector(`${sheet}:has-text("Finish anyway?")`);
      await page.locator(`${sheet} button`, { hasText: 'Finish' }).click();
      await page.waitForSelector('.done-card');
      assert.match(await page.textContent('.done-card'), /6 things logged/);
    });

    await t.test('history shows the day, its count and that it was checked', async () => {
      await nav(page, '#/history', '.day-list');
      const row = page.locator('.day-row', { hasText: 'Today' });
      assert.match(await row.textContent(), /6 · 3\/6 in MFP/);
      assert.match(await row.textContent(), /checked/);
      assert.match(await page.textContent('.history .summary'), /Logged on 1 of the last 7 days/);
    });

    await t.test('after midnight, food counts toward the day before (until 4 AM)', async () => {
      await page.clock.setFixedTime(new Date(2026, 2, 11, 0, 50));
      await nav(page, '#/add', '.search');
      assert.match(await page.textContent('.top-sub'), /Today · Snacks/);
      await page.fill('.search', 'popcorn');
      await page.locator('.results .tile').first().click();
      await logFromSheet(page);
      const e = (await entries(page)).at(-1);
      assert.equal(e.day, '2026-03-10');
      assert.equal(e.time, '00:50');
      assert.equal(e.meal, 'snacks');
    });

    await t.test('the layout fits a small iPhone without sideways scrolling', async () => {
      await page.setViewportSize({ width: 320, height: 640 });
      for (const hash of ['#/add', '#/add?cat=asian', '#/day/2026-03-10', '#/review/2026-03-10', '#/review/2026-03-10?step=2', '#/history', '#/more', '#/foods']) {
        await nav(page, hash, '.page');
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(over <= 0, `${hash} overflows by ${over}px`);
      }
      await page.setViewportSize({ width: 390, height: 664 });
    });

    await t.test('every button and link has a name a screen reader can read', async () => {
      for (const hash of ['#/add', '#/day/2026-03-10', '#/review/2026-03-10', '#/more']) {
        await nav(page, hash, '.page');
        const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, a, input, select')]
          .filter(el => el.offsetParent !== null || el.type === 'checkbox')
          .filter(el => !(el.getAttribute('aria-label') || el.textContent.trim() || el.closest('label')?.textContent.trim() || el.placeholder))
          .map(el => el.outerHTML.slice(0, 80)));
        assert.deepEqual(unnamed, [], hash);
      }
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('Crumbs: backup, restore, CSV, delete everything', async (t) => {
  const app = await openApp({ phone: true, app: 'crumbs', clockTime: new Date(2026, 4, 2, 8, 15) });
  const { page } = app;
  const dir = fs.mkdtempSync('/tmp/crumbs-e2e-');
  try {
    await t.test('log two things', async () => {
      await page.fill('.search', 'oatmeal');
      await page.locator('.results .tile').first().click();
      await logFromSheet(page);
      await page.fill('.search', 'black coffee');
      await page.locator('.results .tile', { hasText: 'Black coffee' }).click();
      await logFromSheet(page, { qty: '12', unit: 'fl oz' });
      assert.equal((await entries(page)).length, 2);
    });

    let backupPath;
    await t.test('back up: a JSON file with the entries', async () => {
      await nav(page, '#/more', '.more');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Back up' }).click()]);
      assert.equal(dl.suggestedFilename(), 'crumbs-backup-2026-05-02.json');
      backupPath = dir + '/backup.json';
      await dl.saveAs(backupPath);
      const data = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
      assert.equal(data.kind, 'crumbs-backup');
      assert.equal(data.entries.length, 2);
      assert.ok(data.usage && Object.keys(data.usage).length === 2);
      await page.waitForSelector('.card:has-text("Last backup: May 2, 2026")');
    });

    await t.test('CSV export for a spreadsheet', async () => {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Export spreadsheet' }).click()]);
      const p = dir + '/log.csv';
      await dl.saveAs(p);
      const csv = fs.readFileSync(p, 'utf8').trim().split('\r\n');
      assert.equal(csv.length, 3);
      assert.equal(csv[0], 'date,time,meal,food,amount,unit,note,entered_in_myfitnesspal');
      assert.match(csv[2], /^2026-05-02,08:15,Breakfast,Black coffee,12,fl oz,,no$/);
    });

    await t.test('delete everything asks first, then empties the app', async () => {
      await page.locator('button', { hasText: 'Delete everything' }).click();
      await page.locator(`${sheet} button`, { hasText: 'Delete everything' }).click();
      await page.waitForSelector('.card.intro');
      assert.equal((await entries(page)).length, 0);
    });

    await t.test('restore brings it all back, including your usual foods', async () => {
      await nav(page, '#/more', '.more');
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button', { hasText: 'Restore' }).click()]);
      await chooser.setFiles(backupPath);
      await page.waitForSelector(`${sheet}:has-text("It adds 2 entries")`);
      await page.locator(`${sheet} button`, { hasText: 'Restore' }).click();
      await page.waitForSelector('.toast:has-text("Restored")');
      assert.equal((await entries(page)).length, 2);
      await nav(page, '#/add', '.search');
      await page.waitForSelector('.section-head:has-text("Your usual")');
      assert.match(await page.textContent('.tile:has-text("Black coffee")'), /12 fl oz/);
    });

    await t.test('a file that is not a backup is refused', async () => {
      const bad = dir + '/bad.json';
      fs.writeFileSync(bad, JSON.stringify({ hello: 'world' }));
      await nav(page, '#/more', '.more');
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button', { hasText: 'Restore' }).click()]);
      await chooser.setFiles(bad);
      await page.waitForSelector('.toast:has-text("not a Crumbs backup")');
      assert.equal((await entries(page)).length, 2);
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Crumbs and Mindloft on one site (as on GitHub Pages)', async (t) => {
  const app = await openApp({ phone: true, app: 'crumbs', base: '/Mindloft/' });
  const { page, url, siteUrl } = app;
  try {
    await t.test('files, icons and the Home Screen manifest stay inside /crumbs/', async () => {
      assert.ok(url.endsWith('/Mindloft/crumbs/'));
      const m = await page.evaluate(async () => {
        const bad = [];
        for (const l of document.querySelectorAll('link[href]')) { const r = await fetch(l.href); if (!r.ok) bad.push(l.href); }
        const href = document.querySelector('link[rel=manifest]').href;
        const j = await (await fetch(href)).json();
        const abs = u => new URL(u, href).href;
        return { bad, start: abs(j.start_url), scope: abs(j.scope), icons: await Promise.all(j.icons.map(async i => (await fetch(abs(i.src))).status)) };
      });
      assert.deepEqual(m.bad, []);
      assert.equal(m.scope, url);
      assert.equal(m.start, url + '#/add');
      assert.ok(m.icons.every(s => s === 200));
    });

    await t.test('works offline after the first visit', async () => {
      const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
      assert.equal(scope, url);
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
      await app.context.setOffline(true);
      await page.reload();
      await page.waitForSelector('.grid.cats .tile');
      await page.fill('.search', 'mango');
      await page.locator('.results .tile', { hasText: /^🥭Mango$/ }).click();
      await logFromSheet(page);
      assert.equal((await entries(page)).length, 1);
      await app.context.setOffline(false);
    });

    await t.test("Mindloft's service worker leaves /crumbs/ alone, and the other way round", async () => {
      // A fresh browser profile that opens Mindloft first: its worker (scope /Mindloft/) then
      // sees the navigation to /Mindloft/crumbs/ and must let Crumbs load, not Mindloft's page.
      const ctx = await app.browser.newContext({ viewport: { width: 390, height: 664 } });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      try {
        await p.goto(siteUrl);
        await p.waitForSelector('#tabbar .tab');
        await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
        assert.equal(await p.title(), 'Mindloft');
        await p.goto(url);
        await p.waitForSelector('.grid.cats .tile');
        assert.equal(await p.title(), 'Crumbs');
        assert.equal(await p.evaluate(async () => (await navigator.serviceWorker.ready).scope), url);
        await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
        // Offline, each app still opens its own page.
        await ctx.setOffline(true);
        await p.goto(url + '#/day');
        await p.waitForSelector('.page.day');
        assert.equal(await p.title(), 'Crumbs');
        await p.goto(siteUrl);
        await p.waitForSelector('#tabbar .tab');
        assert.equal(await p.title(), 'Mindloft');
        await ctx.setOffline(false);
        const keys = await p.evaluate(async () => (await caches.keys()).sort());
        assert.ok(keys.some(k => k.startsWith('crumbs-')) && keys.some(k => k.startsWith('mindloft-')), String(keys));
        const dbs = await p.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
        assert.ok(dbs.includes('crumbs') && dbs.includes('mindloft'), 'separate databases: ' + dbs);
        assert.deepEqual(errs, []);
      } finally { await ctx.close(); }
    });

    assert.deepEqual(app.errors, []);
    assert.deepEqual(app.networkErrors, [], 'no file failed to load');
  } finally { await app.close(); }
});

test('Crumbs: seasonings, add-ons, hand portions, saved meals, habit hints, reminders', async (t) => {
  // Monday lunchtime. The clock is moved forward day by day to build up habits.
  const app = await openApp({ phone: true, app: 'crumbs', clockTime: new Date(2026, 2, 2, 12, 30) });
  const { page } = app;
  const setTime = async (d) => { await page.clock.setFixedTime(d); await nav(page, '#/history', '.history'); };
  const forDay = async (day) => (await entries(page)).filter(e => e.day === day);
  const dir = fs.mkdtempSync('/tmp/crumbs-e2e-');
  try {
    await t.test('Seasonings, Herbs & Spices: its own category, pinch portions; Back stays in the app', async () => {
      await nav(page, '#/add?cat=seasonings', '.grid .tile');
      assert.ok(await page.locator('.grid .tile').count() >= 50);
      await page.locator('.tile', { hasText: /^🧂Salt$/ }).click();
      await page.waitForSelector(`${sheet} .qty-input`);
      assert.equal(await page.textContent(`${sheet} .qty-unit`), 'pinch');
      assert.equal(await page.locator(`${sheet} .addons`).count(), 1, 'add-on picker is there');
      await page.locator(`${sheet} button[aria-label=Close]`).click();
      await page.locator('button[aria-label="All foods"]').click();
      await page.waitForFunction(() => location.hash === '#/add' && document.getElementById('view').dataset.route === '#/add');
      await page.waitForSelector('.grid.cats .tile');
    });

    await t.test('portion sheet: gram conversion, hand guide, and add-ons logged as their own entries', async () => {
      await page.fill('.search', 'chicken breast');
      await page.locator('.results .tile', { hasText: 'Chicken breast' }).first().click();
      await page.waitForSelector(sheet);
      await page.locator(`${sheet} .chip`, { hasText: /^oz$/ }).click();
      await page.locator(`${sheet} .chip`, { hasText: 'Use your hand' }).click();
      await page.locator(`${sheet} .hand-btn`, { hasText: 'Palm' }).click();
      assert.equal(await page.inputValue(`${sheet} .qty-input`), '3');
      assert.equal(await page.textContent(`${sheet} .portion-hint`), '≈ 85 g · about your palm (a deck of cards)');
      await page.locator(`${sheet} .addons .chip`, { hasText: /\bSalt$/ }).click();
      await page.locator(`${sheet} .addons .chip`, { hasText: /\bOlive oil$/ }).click();
      await page.locator(`${sheet} .addons .chip`, { hasText: 'More…' }).click();
      await page.fill(`${sheet} input[aria-label="Search add-ons"]`, 'smoked papr');
      await page.locator(`${sheet} .addon-results .chip`, { hasText: 'Smoked paprika' }).click();
      await page.locator(`${sheet} button[aria-label="More Olive oil"]`).click();
      await page.selectOption(`${sheet} select[aria-label="Smoked paprika portion"]`, 'tsp');
      assert.equal(await page.textContent(`${sheet} button[type=submit]`), 'Log it + 3 extras');
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForSelector('.toast:has-text("Logged 3 oz Chicken breast + salt, olive oil, smoked paprika · Lunch")');
      const list = await entries(page);
      assert.equal(list.length, 4);
      const main = list.find(e => e.name === 'Chicken breast');
      const extras = list.filter(e => e.addonOf === main.id);
      assert.deepEqual(extras.map(e => [e.name, e.qty, e.unit]).sort(), [['Olive oil', 1.5, 'tbsp'], ['Salt', 1, 'pinch'], ['Smoked paprika', 1, 'tsp']]);
      assert.ok(extras.every(e => e.meal === 'lunch' && e.time === main.time && e.note === 'with chicken breast'));
    });

    await t.test('next time, "Same as last time" picks the same add-ons in one tap', async () => {
      await page.fill('.search', 'chicken breast');
      await page.locator('.results .tile', { hasText: 'Chicken breast' }).first().click();
      await page.waitForSelector(sheet);
      assert.equal(await page.inputValue(`${sheet} .qty-input`), '3', 'remembers 3 oz');
      await page.locator(`${sheet} .chip`, { hasText: 'Same as last time' }).click();
      assert.equal(await page.textContent(`${sheet} button[type=submit]`), 'Log it + 3 extras');
      assert.equal(await page.locator(`${sheet} .addon-rows li`).count(), 3);
      await page.locator(`${sheet} button[aria-label=Close]`).click();
      await page.waitForSelector(sheet, { state: 'detached' });
    });

    await t.test('Day screen tucks add-ons under their food; deleting the food takes them along (with Undo)', async () => {
      await nav(page, '#/day', '.meal');
      assert.equal(await page.locator('.entry.addon').count(), 3);
      await page.locator('.entry:not(.addon)', { hasText: 'Chicken breast' }).locator('.entry-main').click();
      await page.locator(`${sheet} button`, { hasText: 'Delete' }).click();
      await page.waitForSelector('.toast:has-text("Deleted Chicken breast and 3 extras")');
      assert.equal((await entries(page)).length, 0);
      await page.locator('.toast-act', { hasText: 'Undo' }).click();
      await page.waitForSelector('.entry.addon');
      assert.equal((await entries(page)).length, 4);
    });

    await t.test('save the meal, then log it again the next day, unticking what you skipped', async () => {
      await page.locator('button[aria-label="Save lunch as a meal"]').click();
      await page.waitForSelector(`${sheet} input[aria-label=Name]`);
      assert.equal(await page.inputValue(`${sheet} input[aria-label=Name]`), 'Chicken breast');
      await page.fill(`${sheet} input[aria-label=Name]`, 'Chicken lunch');
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForSelector('.toast:has-text("Saved “Chicken lunch”")');
      await setTime(new Date(2026, 2, 3, 12, 35));
      await nav(page, '#/add', '.meal-card');
      await page.locator('.meal-card', { hasText: 'Chicken lunch' }).click();
      await page.waitForSelector(`${sheet} .meal-item`);
      assert.equal(await page.locator(`${sheet} .meal-item input:checked`).count(), 4);
      await page.locator(`${sheet} .meal-item`, { hasText: 'Smoked paprika' }).locator('input').uncheck();
      assert.equal(await page.textContent(`${sheet} button[type=submit]`), 'Log 3 items');
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForSelector('.toast:has-text("Logged Chicken lunch (3 items) · Lunch")');
      const day = await forDay('2026-03-03');
      assert.deepEqual(day.map(e => e.name).sort(), ['Chicken breast', 'Olive oil', 'Salt']);
      const main = day.find(e => e.name === 'Chicken breast');
      assert.ok(day.filter(e => e !== main).every(e => e.addonOf === main.id), 'add-ons stay linked');
    });

    await t.test('"Anything since?" nudge after a few quiet hours', async () => {
      await setTime(new Date(2026, 2, 3, 16, 0));
      await nav(page, '#/add', '.card.nudge');
      assert.match(await page.textContent('.card.nudge'), /3 hours since your chicken breast \(12:35 PM\)\. Anything since\?/);
      await page.locator('.card.nudge button', { hasText: 'Nothing' }).click();
      await page.waitForSelector('.card.nudge', { state: 'detached' });
    });

    await t.test('"Usually at lunch" offers what you had at lunch on other days', async () => {
      await setTime(new Date(2026, 2, 4, 12, 20));
      await nav(page, '#/add', '.search');
      assert.match(await page.textContent('.card.nudge'), /Nothing logged yet today/);
      const head = page.locator('.section-head', { hasText: 'Usually at lunch' });
      await head.waitFor();
      const tile = page.locator('.grid').first().locator('.tile', { hasText: 'Chicken breast' });
      assert.match(await tile.textContent(), /3 oz/);
      const usualText = await page.locator('.section-head:has-text("Your usual") + .grid').textContent().catch(() => '');
      assert.ok(!/Salt|Olive oil/.test(usualText), 'seasonings and oils are add-ons, not "usual" tiles');
      await tile.click();
      await logFromSheet(page);
      assert.equal((await forDay('2026-03-04')).length, 1);
    });

    await t.test('memory check: your regulars that are missing today, added in one tap', async () => {
      await setTime(new Date(2026, 2, 5, 21, 0));
      await nav(page, '#/review/2026-03-05', '.regulars');
      const card = await page.textContent('.regulars');
      assert.match(card, /Chicken breast/);
      assert.match(card, /Usually 3 oz · lunch · 3 of 14 days/);
      assert.ok(!/Salt/.test(card), 'add-ons are not listed as regulars');
      await page.locator('.regulars .prompt', { hasText: 'Chicken breast' }).locator('button', { hasText: 'Add' }).click();
      await page.waitForSelector('.toast:has-text("Added 3 oz Chicken breast · Lunch")');
      const e = (await forDay('2026-03-05'))[0];
      assert.deepEqual([e.name, e.meal, e.qty, e.unit], ['Chicken breast', 'lunch', 3, 'oz']);
      assert.ok(await page.locator('details.cues').count() === 1, 'memory cues are offered');
    });

    await t.test('MyFitnessPal checklist shows grams next to ounces', async () => {
      await nav(page, '#/review/2026-03-05?step=2', '.entries');
      assert.match(await page.textContent('.entries'), /3 oz \(≈ 85 g\)/);
    });

    await t.test('reminders: hints from your foods, your own times, a calendar file with alerts, copyable text', async () => {
      await nav(page, '#/more', '.rems');
      const lunch = page.locator('.rem', { hasText: 'After lunch' });
      assert.match(await lunch.textContent(), /Usually: chicken breast\./);
      await lunch.locator('input[type=time]').fill('13:15');
      await lunch.locator('input[type=time]').dispatchEvent('change');
      await page.waitForFunction(async () => {
        const DB = await import(new URL('./js/db.js', document.baseURI).href);
        return (await DB.getKV('settings'))?.reminderTimes?.lunch === '13:15';
      });
      await page.reload();
      await page.waitForSelector('.rems');
      assert.equal(await page.inputValue('.rem:has-text("After lunch") input[type=time]'), '13:15');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.rem', { hasText: 'After lunch' }).locator('button', { hasText: 'Add' }).click()]);
      assert.equal(dl.suggestedFilename(), 'crumbs-lunch.ics');
      const p = dir + '/lunch.ics';
      await dl.saveAs(p);
      const ics = fs.readFileSync(p, 'utf8').replace(/\r\n /g, '');
      assert.match(ics, /BEGIN:VEVENT[\s\S]*DTSTART:20260305T131500[\s\S]*RRULE:FREQ=DAILY[\s\S]*SUMMARY:Crumbs: log lunch[\s\S]*Usually: chicken breast[\s\S]*BEGIN:VALARM[\s\S]*TRIGGER:PT0M[\s\S]*END:VEVENT/);
      const [all] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Add all three to Calendar' }).click()]);
      await all.saveAs(dir + '/all.ics');
      assert.equal((fs.readFileSync(dir + '/all.ics', 'utf8').match(/BEGIN:VEVENT/g) || []).length, 3);
      await app.context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.locator('button', { hasText: 'Copy reminder text' }).click();
      await page.waitForSelector('.toast:has-text("Copied")');
      const text = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(text, /^1:15 PM {2}Crumbs: log lunch\n/);
      assert.match(text, /9:00 PM {2}Crumbs: memory check, then MyFitnessPal/);
    });

    await t.test('one-tap logging on another day uses that meal’s usual time, add-ons included', async () => {
      await page.locator('.switch', { hasText: 'One-tap logging' }).locator('input').check();
      await nav(page, '#/add?day=2026-03-04&meal=dinner', '.search');
      await page.locator('.tile', { hasText: 'Chicken breast' }).first().click();
      await page.waitForSelector('.toast:has-text("Logged 3 oz Chicken breast + salt, olive oil, smoked paprika")');
      const dinner = (await forDay('2026-03-04')).filter(e => e.meal === 'dinner');
      assert.equal(dinner.length, 4);
      assert.ok(dinner.every(e => e.time === '18:30'), 'dinner time, not the snack time');
      await nav(page, '#/more', '.switch input');
      await page.locator('.switch', { hasText: 'One-tap logging' }).locator('input').uncheck();
    });

    await t.test('backups include saved meals', async () => {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Back up' }).click()]);
      await dl.saveAs(dir + '/b.json');
      const data = JSON.parse(fs.readFileSync(dir + '/b.json', 'utf8'));
      assert.equal(data.meals.length, 1);
      assert.equal(data.meals[0].name, 'Chicken lunch');
      assert.ok(data.usage['poultry.chicken-breast'].addons.length === 3);
    });

    await t.test('Your foods and meals: rename and delete a saved meal', async () => {
      await nav(page, '#/foods', '.foods');
      await page.locator('button[aria-label="Rename Chicken lunch"]').click();
      await page.fill(`${sheet} input[aria-label=Name]`, 'Gym lunch');
      await page.locator(`${sheet} button[type=submit]`).click();
      await page.waitForSelector('.food-list:has-text("Gym lunch")');
      await page.locator('button[aria-label="Delete Gym lunch"]').click();
      await page.locator(`${sheet} button`, { hasText: 'Delete' }).click();
      await page.waitForSelector('.card:has-text("None yet. On the Today screen")');
    });

    await t.test('new screens fit 320px and every control has a name', async () => {
      await page.setViewportSize({ width: 320, height: 640 });
      await nav(page, '#/add', '.search');
      await page.fill('.search', 'black coffee');
      await page.locator('.results .tile', { hasText: 'Black coffee' }).click();
      await page.waitForSelector(sheet);
      await page.locator(`${sheet} .addons .chip`, { hasText: 'Coffee creamer' }).click();
      await page.locator(`${sheet} .addons .chip`, { hasText: 'More…' }).click();
      const over = await page.evaluate(() => { const b = document.querySelector('dialog.sheet[open] .sheet-body'); return b.scrollWidth - b.clientWidth; });
      assert.ok(over <= 0, `sheet overflows by ${over}px`);
      const unnamed = await page.evaluate(() => [...document.querySelectorAll('dialog.sheet[open] button, dialog.sheet[open] input, dialog.sheet[open] select')]
        .filter(el => !(el.getAttribute('aria-label') || el.textContent.trim() || el.closest('label')?.textContent.trim() || el.placeholder))
        .map(el => el.outerHTML.slice(0, 80)));
      assert.deepEqual(unnamed, []);
      await page.locator(`${sheet} button[aria-label=Close]`).click();
      for (const hash of ['#/add', '#/review/2026-03-05', '#/more', '#/foods']) {
        await nav(page, hash, '.page');
        const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(o <= 0, `${hash} overflows by ${o}px`);
      }
      await page.setViewportSize({ width: 390, height: 664 });
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
