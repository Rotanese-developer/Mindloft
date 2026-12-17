// Editor on a touch screen: typing, markdown shortcuts, indent/outdent, undo/redo,
// to-dos, select all, clipboard history (max 5), word count, persistence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const blocksOf = (page, id) => inApp(page, async (S, md, id) => { S.emit('flush'); await new Promise(r => setTimeout(r, 30)); return S.get(id).blocks.map(b => ({ type: b.type, text: b.text, indent: b.indent || 0, checked: !!b.checked })); }, id);
const kb = (page, label) => page.locator(`.kb-bar button[aria-label="${label}"]`).click();

test('editor on an iPhone-size touch screen', async (t) => {
  const app = await openApp({ phone: true });
  const { page } = app;
  try {
    await nav(page, '#/new/page');
    await page.waitForFunction(() => location.hash.startsWith('#/o/'));
    const id = decodeURIComponent(await page.evaluate(() => location.hash.slice(4).split('?')[0]));
    await page.waitForFunction(() => document.activeElement?.classList.contains('title-input'));

    await t.test('title, then Enter moves into the note; typing and Enter make blocks', async () => {
      await page.keyboard.type('Editor test');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.blk-input');
      await page.keyboard.type('First line');
      await page.keyboard.press('Enter');
      await page.keyboard.type('Second line');
      const b = await blocksOf(page, id);
      assert.deepEqual(b.map(x => x.text), ['First line', 'Second line']);
      assert.equal(await inApp(page, (S, md, id) => S.get(id).title, id), 'Editor test');
      assert.ok(await page.locator('.kb-bar').isVisible(), 'keyboard toolbar is shown while editing');
      assert.ok(!(await page.locator('#tabbar').isVisible()), 'tab bar is hidden in a note');
    });

    await t.test('indent / outdent from the toolbar (one level under the line above), with undo and redo', async () => {
      await kb(page, 'Indent');
      assert.equal((await blocksOf(page, id))[1].indent, 1);
      assert.equal(await page.locator('.blk').nth(1).evaluate(el => el.style.getPropertyValue('--ind').trim()), '1');
      // Outline rule: at most one level deeper than the line above.
      await kb(page, 'Indent');
      assert.equal((await blocksOf(page, id))[1].indent, 1);
      await page.waitForSelector('.toast', { hasText: 'Nothing to indent under' });
      await kb(page, 'Undo');
      assert.equal((await blocksOf(page, id))[1].indent, 0);
      await kb(page, 'Redo');
      assert.equal((await blocksOf(page, id))[1].indent, 1);
      await kb(page, 'Outdent');
      assert.equal((await blocksOf(page, id))[1].indent, 0);
    });

    await t.test('undo restores typed text', async () => {
      await page.keyboard.type(' plus more');
      assert.equal((await blocksOf(page, id))[1].text, 'Second line plus more');
      await kb(page, 'Undo');
      assert.equal((await blocksOf(page, id))[1].text, 'Second line');
      await kb(page, 'Redo');
      assert.equal((await blocksOf(page, id))[1].text, 'Second line plus more');
    });

    await t.test('"- " makes a bullet; the To-do button makes a to-do', async () => {
      await page.keyboard.press('Enter');
      await page.keyboard.type('- Bullet item');
      await page.keyboard.press('Enter');
      // Enter on a bullet continues the list; turn it into a to-do from the toolbar.
      await kb(page, 'To-do');
      await page.keyboard.type('Buy seeds');
      const b = await blocksOf(page, id);
      assert.deepEqual(b.slice(2).map(x => [x.type, x.text]), [['bullet', 'Bullet item'], ['todo', 'Buy seeds']]);
    });

    await t.test('tapping the checkbox completes the to-do', async () => {
      await page.locator('.blk.t-todo .chk').first().click();
      await page.waitForTimeout(100);
      const b = await blocksOf(page, id);
      assert.equal(b[3].checked, true);
      assert.equal(await page.locator('.blk.t-todo .chk').first().getAttribute('aria-checked'), 'true');
    });

    await t.test('select all blocks shows the selection bar', async () => {
      await page.locator('.blk').nth(1).locator('.blk-text').click();
      await page.waitForSelector('.blk-input');
      await kb(page, 'Select all blocks');
      await page.waitForSelector('.sel-bar:not([hidden])');
      const n = (await blocksOf(page, id)).length;
      assert.equal(await page.locator('.sel-count').textContent(), `${n} selected`);
      assert.equal(await page.locator('.blk.sel').count(), n);
    });

    await t.test('clipboard history keeps the last 5', async () => {
      await page.locator('.sel-btn', { hasText: 'Copy' }).click();
      await page.waitForSelector('.sel-bar', { state: 'hidden' });
      let clip = await inApp(page, S => S.clipboard());
      assert.equal(clip.length, 1);
      assert.equal(clip[0].blocks.length, 4);
      for (let i = 0; i < 6; i++) await inApp(page, (S, md, i) => S.pushClipboard([md.newBlock('p', 'clip ' + i)]), i);
      clip = await inApp(page, S => S.clipboard());
      assert.equal(clip.length, 5);
      assert.equal(clip[0].blocks[0].text, 'clip 5', 'newest first');
      // Paste one from the panel.
      await page.locator('.blk').nth(0).locator('.blk-text').click();
      await page.waitForSelector('.blk-input');
      await page.keyboard.press('End');
      await kb(page, 'Clipboard history');
      await page.waitForSelector('.clip-row');
      assert.equal(await page.locator('.clip-row').count(), 5);
      await page.locator('.clip-main').first().click();
      await page.waitForTimeout(150);
      const texts = (await blocksOf(page, id)).map(b => b.text);
      assert.ok(texts.some(x => x.includes('clip 5')), 'pasted text is in the note: ' + JSON.stringify(texts));
    });

    await t.test('word count and other statistics', async () => {
      await page.locator('.obj-tabs button', { hasText: 'Properties' }).click();
      await page.waitForSelector('.stat-grid');
      const words = await page.locator('.stat', { hasText: 'Words' }).locator('.stat-v').textContent();
      const expected = await inApp(page, async (S, md, id) => { const { textStats } = await import('/js/core/text.js'); return textStats(S.get(id).blocks).words; }, id);
      assert.equal(Number(words.replace(/\D/g, '')), expected);
      assert.ok(expected >= 8);
    });

    await t.test('everything is still there after closing and reopening', async () => {
      const before = await blocksOf(page, id);
      await page.reload();
      await page.waitForSelector('.blk');
      const after = await blocksOf(page, id);
      assert.deepEqual(after, before);
      assert.equal(await page.inputValue('.title-input'), 'Editor test');
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

// Regression: a save of the same note from elsewhere (the title, the Tasks list, sync)
// used to replace the editor's blocks with the stored ones, losing typing that had not
// been saved yet (seen as a lost first letter after Enter in the title).
test('typing is never lost when the same note is saved from elsewhere', async (t) => {
  const app = await openApp({ phone: true });
  const { page } = app;
  try {
    const id = await inApp(page, async (S, md) => (await S.createObject({ typeId: 'page', title: 'Race', blocks: [md.newBlock('p', 'top line'), md.newBlock('todo', 'buy milk'), md.newBlock('p', 'bottom line')] })).id);
    await nav(page, '#/o/' + encodeURIComponent(id), '.blk');

    await t.test('a title save while typing keeps the typing', async () => {
      await page.locator('.blk .blk-text', { hasText: 'bottom line' }).click();
      await page.waitForSelector('.blk-input');
      await page.keyboard.press('End');
      await page.keyboard.type(' A');
      // Not saved yet (the editor waits for a pause). Save the title from outside now.
      await inApp(page, (S, md, id) => S.updateObject(id, { title: 'Race 2' }, { source: 'title' }), id);
      await page.keyboard.type('B');
      const b = await blocksOf(page, id);
      assert.equal(b[2].text, 'bottom line AB');
      assert.equal(await inApp(page, (S, md, id) => S.get(id).title, id), 'Race 2');
    });

    await t.test('a change to another line (as from sync or the Tasks list) is merged in, and typing continues in place', async () => {
      await page.keyboard.type(' C');
      await inApp(page, (S, md, id) => {
        const o = S.get(id);
        const blocks = o.blocks.map(b => b.type === 'todo' ? { ...b, checked: true } : b.text === 'top line' ? { ...b, text: 'top line (edited on phone)' } : b);
        return S.updateObject(id, { blocks });
      }, id);
      await page.waitForTimeout(50);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('blk-input')), true, 'still typing in the same line');
      await page.keyboard.type('D');
      const b = await blocksOf(page, id);
      assert.deepEqual(b.map(x => [x.text, x.checked]), [['top line (edited on phone)', false], ['buy milk', true], ['bottom line AB CD', false]]);
      assert.ok(await page.locator('.blk.t-todo.done').count() === 1, 'the checked to-do shows as done');
      assert.ok(await page.locator('.blk .blk-text', { hasText: 'top line (edited on phone)' }).count() === 1, 'the other line shows the new text');
    });

    await t.test('the merged note is saved and survives a reload', async () => {
      await page.waitForTimeout(700);
      await page.reload();
      await page.waitForSelector('.blk');
      const b = await blocksOf(page, id);
      assert.deepEqual(b.map(x => x.text), ['top line (edited on phone)', 'buy milk', 'bottom line AB CD']);
    });

    await t.test('two saves of one note at the same moment keep both changes (title + text)', async () => {
      const r = await inApp(page, async (S, md) => {
        const o = await S.createObject({ typeId: 'page', title: 'Old title', blocks: [md.newBlock('p', 'old text')] });
        // The first save stops to keep a version snapshot; the second finishes during that pause.
        await Promise.all([
          S.updateObject(o.id, { title: 'New title' }),
          S.updateObject(o.id, { blocks: [md.newBlock('p', 'new text')] }),
        ]);
        const n = S.get(o.id);
        return { title: n.title, text: n.blocks[0].text };
      });
      assert.deepEqual(r, { title: 'New title', text: 'new text' });
    });

    await t.test('Enter in the title, then typing at once, keeps every letter (10 tries)', async () => {
      for (let i = 0; i < 10; i++) {
        await nav(page, '#/new/page');
        await page.waitForFunction(() => document.activeElement?.classList.contains('title-input'));
        const nid = decodeURIComponent(await page.evaluate(() => location.hash.slice(4).split('?')[0]));
        await page.keyboard.type('T' + i);
        await page.keyboard.press('Enter');
        await page.keyboard.type('First line');
        const b = await blocksOf(page, nid);
        assert.equal(b[0].text, 'First line', 'try ' + i);
      }
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
