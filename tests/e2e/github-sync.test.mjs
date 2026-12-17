// Two devices (separate browser profiles) sync through GitHub. GitHub is replaced by
// an in-memory fake, so no account or network is used. Checks: setup with a
// passphrase, only ciphertext leaves the device, joining from a second device,
// edits flow both ways, photos arrive on the other device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';
import { FakeGitHub, routeToFake } from '../helpers/fake-github.mjs';

const PASS = 'correct horse battery staple';

async function connect(page, { create }) {
  await nav(page, '#/settings/sync', '.settings-group');
  await page.fill('input[placeholder="your-github-username"]', 'me');
  await page.fill('input[placeholder="mindloft-sync"]', 'notes');
  await page.fill('input[placeholder="github_pat_…"]', 'tok');
  await page.locator('button', { hasText: 'Connect and sync' }).click();
  await page.waitForSelector('.sheet-title:text("' + (create ? 'Choose a passphrase' : 'Passphrase') + '")');
  const inputs = page.locator('.sheet input[type=password]');
  await inputs.nth(0).fill(PASS);
  if (create) await inputs.nth(1).fill(PASS);
  await page.locator('.sheet-foot button', { hasText: create ? 'Set passphrase' : 'Unlock' }).click();
  await page.waitForSelector('.toast:has-text("Sync is on")', { timeout: 30000 });
}

const syncNow = page => inApp(page, async () => { const m = await import('/js/sync/sync.js'); const r = await m.syncNow({ throwErrors: true }); return r; });

test('GitHub sync between two devices', async (t) => {
  const fake = new FakeGitHub();
  const A = await openApp();
  const B = await openApp({ phone: true });
  await routeToFake(A.context, fake);
  await routeToFake(B.context, fake);
  try {
    let noteId;
    await t.test('device A sets up sync; GitHub only receives encrypted data', async () => {
      noteId = await inApp(A.page, async (S, md) => (await S.createObject({ typeId: 'page', title: 'Shared idea', blocks: [md.newBlock('p', 'written on device A, secret words')] })).id);
      await connect(A.page, { create: true });
      const files = fake.files();
      assert.ok(files.has('mindloft/v1/manifest.json'));
      const shards = [...files.keys()].filter(p => p.endsWith('.bin'));
      assert.ok(shards.length > 0);
      for (const [p, buf] of files) {
        assert.ok(!buf.toString('latin1').includes('secret words'), `${p} contains plaintext`);
        if (p.endsWith('.bin')) assert.equal(buf.subarray(0, 3).toString(), 'ML1', `${p} is encrypted`);
      }
    });

    await t.test('device B joins with the passphrase and gets the note (no duplicate starter space)', async () => {
      await connect(B.page, { create: false });
      const r = await inApp(B.page, (S, md, id) => ({ note: S.get(id)?.blocks[0].text, spaces: S.spaces().map(s => s.name), welcomes: S.allRecords().filter(x => x.title === 'Welcome to Mindloft' && !x.deleted).length }), noteId);
      assert.equal(r.note, 'written on device A, secret words');
      assert.deepEqual(r.spaces, ['My Space'], 'one space, not two');
      assert.equal(r.welcomes, 1, 'one welcome note, not two');
    });

    await t.test('an edit on B reaches A', async () => {
      await inApp(B.page, async (S, md, id) => { const o = S.get(id); await S.updateObject(id, { blocks: [...o.blocks, md.newBlock('todo', 'added on the phone')] }); }, noteId);
      await syncNow(B.page);
      await syncNow(A.page);
      const texts = await inApp(A.page, (S, md, id) => S.get(id).blocks.map(b => b.text), noteId);
      assert.deepEqual(texts, ['written on device A, secret words', 'added on the phone']);
    });

    await t.test('a photo added on A appears on B', async () => {
      await inApp(A.page, async (S, md, id) => {
        const png = await (await fetch('/icons/icon-192.png')).blob();
        const meta = await S.addMedia(png, { name: 'photo.png', mime: 'image/png' });
        const o = S.get(id);
        await S.updateObject(id, { blocks: [...o.blocks, md.newBlock('media', '', { mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size })] });
      }, noteId);
      await syncNow(A.page);
      assert.ok([...fake.files().keys()].some(p => p.startsWith('mindloft/v1/media/')), 'photo uploaded (encrypted)');
      await syncNow(B.page);
      await nav(B.page, '#/o/' + encodeURIComponent(noteId), '.media-stage');
      await B.page.waitForFunction(() => document.querySelector('.media-stage img')?.naturalWidth > 0, null, { timeout: 15000 });
      assert.equal(await B.page.evaluate(() => document.querySelector('.media-stage img').naturalWidth), 192);
    });

    await t.test('the sync status dot shows "synced" on Home', async () => {
      await nav(A.page, '#/', '#sync-dot');
      assert.match(await A.page.getAttribute('#sync-dot', 'class'), /s-ok/);
    });

    assert.deepEqual(A.errors, []);
    assert.deepEqual(B.errors, []);
  } finally { await A.close(); await B.close(); }
});
