// Import a Capacities-style export (.zip) through Settings, then back up,
// erase the device, and restore from the backup. Also Markdown export.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeZip, readZip } from '../../app/js/core/zip.js';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const PNG = fs.readFileSync(new URL('../../app/icons/favicon-32.png', import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mindloft-e2e-'));

async function capacitiesZip() {
  const enc = s => new TextEncoder().encode(s);
  const files = {
    'Export/Second Brain/Pages/Intel for my classes.md': '---\ntitle: Intel for my classes\ntags:\n  - "[Computer_Apps_Fundamentals](../Tags/Computer_Apps_Fundamentals.md)"\ncreatedAt: 2026-11-02T16:23:00Z\n---\n# Intel for my classes\n\nSee [Reading list](../Books/Reading%20list.md) and [site](https://example.com).\n\n- [ ] Give my camera a try\n  - nested point\n\n![photo](../media/pic.png)\n',
    'Export/Second Brain/Books/Reading list.md': '---\nauthor: Someone\nrating: 5\n---\nGreat book about **focus**.',
    'Export/Second Brain/DailyNotes/2026-11-03.md': 'Today I learned about spaced repetition.',
    'Export/Second Brain/Tags/Computer_Apps_Fundamentals.md': 'Class tag',
    'Export/Second Brain/media/pic.png': PNG,
    'Export/Essential Information/Pages/Passport.md': 'Renew in 2027.',
  };
  const list = Object.entries(files).map(([name, data]) => ({ name, data: typeof data === 'string' ? enc(data) : new Uint8Array(data) }));
  const bytes = await writeZip(list);
  const file = path.join(tmp, 'Capacities export.zip');
  fs.writeFileSync(file, bytes);
  return file;
}

async function chooseFile(page, buttonText, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button', { hasText: buttonText }).first().click()]);
  await chooser.setFiles(file);
}

test('import from Capacities, back up, erase, restore', async (t) => {
  const app = await openApp();
  const { page } = app;
  try {
    const zip = await capacitiesZip();
    let backupPath;

    await t.test('import preview shows spaces and counts; import creates everything', async () => {
      await nav(page, '#/settings/data', '.settings-group');
      await chooseFile(page, 'Choose export .zip', zip);
      await page.waitForSelector('.import-space');
      const spaces = await page.locator('.import-space strong').allTextContents();
      assert.equal(spaces.length, 2);
      assert.ok(spaces.some(s => s.startsWith('Second Brain')) && spaces.some(s => s.startsWith('Essential Information')));
      await page.locator('.sheet-foot button', { hasText: /^Import \d+ notes$/ }).click();
      await page.waitForSelector('.sheet-title:text("Import finished")');
      const done = await page.locator('.dialog-text').last().textContent();
      assert.match(done, /notes and 1 files imported into 2 new space/);

      const r = await inApp(page, async (S) => {
        const sp = S.spaces().map(s => s.name);
        const sb = S.spaces().find(s => s.name === 'Second Brain');
        const objs = S.objects({ spaceIds: new Set([sb.id]) });
        const intel = objs.find(o => o.title === 'Intel for my classes');
        const link = S.resolveLink('Reading list', sb.id);
        const media = intel.blocks.find(b => b.type === 'media');
        const blob = media && await S.mediaBlob(media.mediaId);
        const daily = objs.find(o => o.typeId === 'daily');
        return {
          spaces: sp, tags: S.objectTags(intel), linkOk: !!link && link.typeId === 'book', author: link?.props?.author,
          todo: intel.blocks.find(b => b.type === 'todo')?.text, nestedIndent: intel.blocks.find(b => b.text === 'nested point')?.indent,
          mediaSize: blob?.size, dailyId: daily?.id, created: intel.createdAt,
        };
      });
      assert.ok(r.spaces.includes('Second Brain') && r.spaces.includes('Essential Information'));
      assert.deepEqual(r.tags, ['Computer_Apps_Fundamentals']);
      assert.ok(r.linkOk, '[[Reading list]] resolves to the imported book');
      assert.equal(r.author, 'Someone');
      assert.equal(r.todo, 'Give my camera a try');
      assert.equal(r.nestedIndent, 1);
      assert.equal(r.mediaSize, PNG.length, 'image bytes imported intact');
      assert.ok(r.dailyId && r.dailyId.endsWith(':2026-11-03'));
      assert.equal(r.created, Date.parse('2026-11-02T16:23:00Z'));
    });

    await t.test('the imported image shows in the note', async () => {
      await page.locator('.sheet-foot button, .sheet-body button', { hasText: 'Go to Home' }).click().catch(() => {});
      const id = await inApp(page, S => S.allRecords().find(r => r.title === 'Intel for my classes').id);
      await nav(page, '#/o/' + encodeURIComponent(id), '.media-stage img');
      await page.waitForFunction(() => document.querySelector('.media-stage img')?.naturalWidth > 0);
      assert.equal(await page.evaluate(() => document.querySelector('.media-stage img').naturalWidth), 32);
    });

    await t.test('download a backup', async () => {
      await nav(page, '#/settings/data', '.settings-group');
      await page.locator('button', { hasText: 'Download backup' }).click();
      await page.waitForSelector('.file-card');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.sheet-foot button', { hasText: 'Save…' }).click()]);
      backupPath = path.join(tmp, dl.suggestedFilename());
      await dl.saveAs(backupPath);
      const entries = readZip(new Uint8Array(fs.readFileSync(backupPath))).map(e => e.name);
      assert.ok(entries.some(n => n.endsWith('.json')), 'backup has the data file: ' + entries.join(', '));
      assert.ok(entries.some(n => n.startsWith('media/')), 'backup has the image');
    });

    await t.test('erase everything, then restore the backup', async () => {
      await page.locator('button', { hasText: 'Erase everything' }).click();
      await page.fill('.sheet .input', 'ERASE');
      await Promise.all([page.waitForEvent('load'), page.locator('.sheet-foot button', { hasText: 'Erase' }).click()]);
      await page.waitForSelector('#tabbar .tab');
      const left = await inApp(page, S => S.allRecords().filter(r => r.kind === 'object').map(r => r.title));
      assert.deepEqual(left, ['Welcome to Mindloft'], 'device is fresh again');

      await nav(page, '#/settings/data', '.settings-group');
      await chooseFile(page, 'Restore a backup', backupPath);
      await page.waitForSelector('.sheet-title:text("Restore backup")');
      await page.locator('.sheet-foot button', { hasText: 'Restore' }).click();
      await page.waitForSelector('.toast:has-text("Restored")');
      const r = await inApp(page, async (S) => {
        const intel = S.allRecords().find(o => o.title === 'Intel for my classes');
        const media = intel?.blocks.find(b => b.type === 'media');
        return { spaces: S.spaces().map(s => s.name).sort(), has: !!intel, mediaSize: media ? (await S.mediaBlob(media.mediaId))?.size : 0 };
      });
      assert.ok(r.has);
      assert.ok(r.spaces.includes('Second Brain') && r.spaces.includes('Essential Information'));
      assert.equal(r.mediaSize, PNG.length);
    });

    await t.test('export as Markdown', async () => {
      await page.locator('button', { hasText: 'Export as Markdown' }).click();
      await page.waitForSelector('.file-card');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.sheet-foot button', { hasText: 'Save…' }).click()]);
      const p = path.join(tmp, dl.suggestedFilename());
      await dl.saveAs(p);
      const entries = readZip(new Uint8Array(fs.readFileSync(p)));
      const intel = entries.find(e => e.name.endsWith('Intel for my classes.md'));
      assert.ok(intel, entries.map(e => e.name).join(', '));
      const text = await intel.text();
      assert.match(text, /\[\[Reading list\]\]/);
      assert.match(text, /- \[ \] Give my camera a try/);
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
