// A realistic "second device" check: a computer with a big imported library
// (several spaces, ~1,500 notes, daily notes, tasks, tags, links, photos and one
// video over the sync size limit) turns on GitHub sync, then a brand-new phone
// joins with the same repository and passphrase. Everything that should sync must
// arrive unchanged, and the phone must not keep its own starter space.
// GitHub is an in-memory fake (no network, no account).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';
import { FakeGitHub, routeToFake } from '../helpers/fake-github.mjs';

const OWNER = 'Rotanese-developer';
const REPO = 'Mindloft-database';
const PASS = 'a long passphrase only I know 42';

async function connect(page, { create }) {
  await nav(page, '#/settings/sync', '.settings-group');
  await page.fill('input[placeholder="your-github-username"]', OWNER);
  await page.fill('input[placeholder="mindloft-sync"]', REPO);
  await page.fill('input[placeholder="github_pat_…"]', 'tok');
  await page.locator('button', { hasText: 'Connect and sync' }).click();
  await page.waitForSelector('.sheet-title:text("' + (create ? 'Choose a passphrase' : 'Passphrase') + '")');
  const inputs = page.locator('.sheet input[type=password]');
  await inputs.nth(0).fill(PASS);
  if (create) await inputs.nth(1).fill(PASS);
  await page.locator('.sheet-foot button', { hasText: create ? 'Set passphrase' : 'Unlock' }).click();
  await page.waitForSelector('.toast:has-text("Sync is on")', { timeout: 180000 });
}

/** What must be identical on both devices: every synced record, by id. */
const snapshot = page => inApp(page, async (S) => {
  const keep = r => ['object', 'space', 'type', 'tag'].includes(r.kind) && !r.deleted;
  const out = {};
  for (const r of S.allRecords().filter(keep)) {
    out[r.id] = JSON.stringify({ kind: r.kind, title: r.title ?? r.name ?? null, spaceId: r.spaceId ?? null, typeId: r.typeId ?? null, tags: r.tags ?? null, props: r.props ?? null, blocks: (r.blocks || []).map(b => [b.type, b.text, b.checked ?? null, b.indent ?? 0, b.mediaId ?? null]), linked: r.linked ?? null });
  }
  return out;
});

/** SHA-256 of every media file this device can open, by media id. */
const mediaDigests = (page, ids) => inApp(page, async (S, md, ids) => {
  const out = {};
  for (const id of ids) {
    const b = await S.mediaBlob(id).catch(() => null);
    out[id] = b ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('') : null;
  }
  return out;
}, ids);

test('a new phone joins a big library synced from a computer', { timeout: 600000 }, async (t) => {
  const fake = new FakeGitHub({ owner: OWNER, repo: REPO });
  const PC = await openApp();                    // the Windows computer
  const phone = await openApp({ phone: true });  // the iPhone, never used before
  await routeToFake(PC.context, fake);
  await routeToFake(phone.context, fake);
  let media = [];
  try {
    await t.test('the computer builds a library like an imported Capacities export', async () => {
      media = await inApp(PC.page, async (S, md) => {
        const home = S.currentSpaceId();
        const uni = await S.createSpace({ name: 'University', icon: '🎓' });
        const health = await S.createSpace({ name: 'Health & sport', icon: '🏃' });
        await S.setSpaceLinks(home, [uni.id]);
        const spaces = [home, uni.id, health.id];
        const words = 'memory habit sprint recovery lecture essay protein sleep focus review chapter goal'.split(' ');
        const list = [];
        for (let i = 0; i < 1500; i++) {
          const sp = spaces[i % 3];
          const w = words[i % words.length];
          list.push(S.makeObject({
            id: 'imp-' + i, typeId: i % 10 === 0 ? 'book' : 'page', spaceId: sp, title: `Note ${i} about ${w}`,
            tags: [w, i % 2 ? 'imported' : 'capacities'],
            blocks: [
              md.newBlock('h2', `Section ${i}`),
              md.newBlock('p', `Body of note ${i}: ${w} ${words[(i + 3) % words.length]} — see [[Note ${(i + 1) % 1500} about ${words[(i + 1) % words.length]}]] ✓ ünïcödé`),
              md.newBlock('todo', `Task ${i}`, { checked: i % 4 === 0 }),
              md.newBlock('bullet', `Point ${i}`, { indent: i % 3 }),
            ],
          }));
        }
        await S.saveMany(list);
        for (let d = 1; d <= 60; d++) await S.getOrCreateDaily(`2026-10-${String((d % 28) + 1).padStart(2, '0')}`, spaces[d % 3]);
        await S.appendToBrainDump('Remember to set up sync on the iPhone');
        // Photos (random bytes, 40 KB – 2.5 MB) and one video just over the 40 MB limit.
        const out = [];
        for (let k = 0; k < 12; k++) {
          const size = 40000 + k * 210000;
          const bytes = new Uint8Array(size);
          for (let off = 0; off < size; off += 65536) crypto.getRandomValues(bytes.subarray(off, Math.min(size, off + 65536)));
          const meta = await S.addMedia(new Blob([bytes], { type: 'image/jpeg' }), { name: `photo-${k}.jpg`, mime: 'image/jpeg', spaceId: spaces[k % 3] });
          out.push({ id: meta.id, big: false });
          await S.updateObject('imp-' + k, { blocks: [...S.get('imp-' + k).blocks, md.newBlock('media', '', { mediaId: meta.id, name: meta.name, mime: meta.mime, size: meta.size })] });
        }
        const video = await S.addMedia(new Blob([new Uint8Array(41 * 1024 * 1024)], { type: 'video/mp4' }), { name: 'long-video.mp4', mime: 'video/mp4' });
        out.push({ id: video.id, big: true });
        await S.updateObject('imp-20', { blocks: [...S.get('imp-20').blocks, md.newBlock('media', '', { mediaId: video.id, name: video.name, mime: video.mime, size: video.size })] });
        return out;
      });
      const n = await inApp(PC.page, S => S.allRecords().filter(r => r.kind === 'object' && !r.deleted).length);
      assert.ok(n >= 1560, `computer has ${n} notes`);
    });

    await t.test('a device without sync says how to set it up; "Not now" hides that for good', async () => {
      await nav(phone.page, '#/', '.sync-hint');
      await phone.page.locator('.sync-hint button', { hasText: 'Set up sync' }).click();
      await phone.page.waitForSelector('.callout:has-text("Already syncing on another device?")');
      assert.equal(await phone.page.evaluate(() => location.hash), '#/settings/sync');
      await nav(phone.page, '#/search?q=github', '.page');
      await phone.page.waitForFunction(() => document.body.innerText.includes('Set up sync on this device'));
      await nav(PC.page, '#/', '.sync-hint');
      await PC.page.locator('.sync-hint button', { hasText: 'Not now' }).click();
      await PC.page.waitForFunction(() => !document.querySelector('.sync-hint'));
      await PC.page.reload(); await PC.page.waitForSelector('#tabbar .tab');
      await nav(PC.page, '#/', '#sync-dot');
      assert.equal(await PC.page.locator('.sync-hint').count(), 0);
    });

    await t.test('the computer turns on sync; GitHub gets only encrypted data', async () => {
      const t0 = Date.now();
      await connect(PC.page, { create: true });
      t.diagnostic(`first upload took ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      const files = fake.files();
      for (const [p, buf] of files) {
        assert.ok(!buf.toString('latin1').includes('Body of note'), `${p} contains plaintext`);
      }
      const mediaFiles = [...files.keys()].filter(p => p.startsWith('mindloft/v1/media/'));
      assert.equal(mediaFiles.length, 12, '12 photos uploaded; the 41 MB video stays on the computer');
    });

    await t.test('the new phone joins and receives everything, unchanged', async () => {
      const t0 = Date.now();
      await connect(phone.page, { create: false });
      t.diagnostic(`joining took ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      const a = await snapshot(PC.page);
      const b = await snapshot(phone.page);
      const missing = Object.keys(a).filter(id => !(id in b));
      const extra = Object.keys(b).filter(id => !(id in a));
      const differ = Object.keys(a).filter(id => id in b && a[id] !== b[id]);
      assert.deepEqual({ missing: missing.slice(0, 5), extra: extra.slice(0, 5), differ: differ.slice(0, 5) }, { missing: [], extra: [], differ: [] });
      assert.ok(Object.keys(b).length >= 1560 + 3);
      const spaces = await inApp(phone.page, S => S.spaces().map(s => s.name).sort());
      assert.deepEqual(spaces, ['Health & sport', 'My Space', 'University'], 'the phone keeps no extra starter space');
      await nav(phone.page, '#/', '#sync-dot');
      assert.equal(await phone.page.locator('.sync-hint').count(), 0, 'the setup card is gone once sync is on');
    });

    await t.test('photos arrive byte for byte; the oversized video is explained, not broken', async () => {
      const ids = media.map(m => m.id);
      const pc = await mediaDigests(PC.page, ids);
      const ph = await mediaDigests(phone.page, ids);
      for (const m of media) {
        if (m.big) assert.equal(ph[m.id], null, 'video over 40 MB is not on the phone');
        else assert.equal(ph[m.id], pc[m.id], `photo ${m.id} identical`);
      }
      await nav(phone.page, '#/o/imp-20', '.editor');
      assert.deepEqual(phone.errors, []);
    });

    await t.test('search on the phone finds a note from another space', async () => {
      await nav(phone.page, '#/search?q=' + encodeURIComponent('Note 1499'), '.result');
      assert.match(await phone.page.locator('.result-title').first().innerText(), /Note 1499 about/);
    });

    await t.test('an edit on the phone reaches the computer', async () => {
      await inApp(phone.page, async (S, md) => { const o = S.get('imp-777'); await S.updateObject('imp-777', { blocks: [...o.blocks, md.newBlock('p', 'typed on the iPhone')] }); });
      await inApp(phone.page, async () => { const m = await import(new URL('./js/sync/sync.js', document.baseURI).href); await m.syncNow({ throwErrors: true }); });
      await inApp(PC.page, async () => { const m = await import(new URL('./js/sync/sync.js', document.baseURI).href); await m.syncNow({ throwErrors: true }); });
      const last = await inApp(PC.page, S => S.get('imp-777').blocks.at(-1).text);
      assert.equal(last, 'typed on the iPhone');
    });

    assert.deepEqual(PC.errors, []);
    assert.deepEqual(phone.errors, []);
  } finally { await PC.close(); await phone.close(); }
});
