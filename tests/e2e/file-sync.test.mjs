// iCloud Drive file sync (no account): device A saves an encrypted sync file,
// device B opens it, edits, saves; A opens B's file and gets the edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readZip } from '../../app/js/core/zip.js';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const PASS = 'a long file passphrase';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mindloft-file-'));

async function passphrase(page, { create }) {
  await page.waitForSelector('.sheet-title:text("' + (create ? 'Choose a passphrase' : 'Passphrase') + '")');
  const inputs = page.locator('.sheet input[type=password]');
  await inputs.nth(0).fill(PASS);
  if (create) await inputs.nth(1).fill(PASS);
  await page.locator('.sheet-foot button', { hasText: create ? 'Set passphrase' : 'Unlock' }).click();
}

async function saveFile(page, name, { create }) {
  await nav(page, '#/settings/sync', '.settings-group');
  await page.locator('button', { hasText: 'Save sync file' }).click();
  if (create !== null) await passphrase(page, { create });
  await page.waitForSelector('.file-card');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.sheet-foot button', { hasText: 'Save…' }).click()]);
  const p = path.join(tmp, name);
  await dl.saveAs(p);
  return p;
}

async function openFile(page, file, { ask }) {
  await nav(page, '#/settings/sync', '.settings-group');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button', { hasText: 'Open sync file' }).click()]);
  await chooser.setFiles(file);
  if (ask) await passphrase(page, { create: false });
  await page.waitForSelector('.toast:has-text("updated from the file"), .toast:has-text("Already up to date")');
}

test('iCloud Drive sync file between two devices', async (t) => {
  const A = await openApp();
  const B = await openApp({ phone: true });
  try {
    let id, fileA, fileB;
    await t.test('A saves an encrypted sync file', async () => {
      id = await inApp(A.page, async (S, md) => (await S.createObject({ typeId: 'page', title: 'Trip plan', blocks: [md.newBlock('p', 'pack the blue tent')] })).id);
      await inApp(A.page, async () => (await import('/js/sync/filesync.js')).setFileSyncConfig({ encrypt: true }));
      fileA = await saveFile(A.page, 'A.zip', { create: true });
      const raw = fs.readFileSync(fileA);
      assert.ok(!raw.toString('latin1').includes('blue tent'), 'no plaintext in the file');
      const names = readZip(new Uint8Array(raw)).map(e => e.name);
      assert.ok(names.includes('mindloft-sync.enc.json'), names.join(', '));
    });
    await t.test('B opens it with the passphrase and gets the note (one space, not two)', async () => {
      await openFile(B.page, fileA, { ask: true });
      const r = await inApp(B.page, (S, md, id) => ({ text: S.get(id)?.blocks[0].text, spaces: S.spaces().length }), id);
      assert.equal(r.text, 'pack the blue tent');
      assert.equal(r.spaces, 1);
    });
    await t.test('B edits and saves; A opens B’s file and has the edit', async () => {
      await inApp(B.page, async (S, md, id) => { const o = S.get(id); await S.updateObject(id, { blocks: [...o.blocks, md.newBlock('todo', 'buy stove gas')] }); }, id);
      await inApp(B.page, async () => (await import('/js/sync/filesync.js')).setFileSyncConfig({ encrypt: true }));
      fileB = await saveFile(B.page, 'B.zip', { create: null });
      await openFile(A.page, fileB, { ask: false });
      const texts = await inApp(A.page, (S, md, id) => S.get(id).blocks.map(b => b.text), id);
      assert.deepEqual(texts, ['pack the blue tent', 'buy stove gas']);
    });
    assert.deepEqual(A.errors, []);
    assert.deepEqual(B.errors, []);
  } finally { await A.close(); await B.close(); }
});
