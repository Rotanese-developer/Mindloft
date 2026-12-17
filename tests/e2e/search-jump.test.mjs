// Search → open → exact position. The highlighted text must be exactly the
// searched text, in the right note, in the right block, and on screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const NEEDLE_BLOCK = 'Before the target there is **bold text** and then the code zebra-42 appears here.';

async function seed(page) {
  return inApp(page, async (S, md, NEEDLE) => {
    const filler = n => Array.from({ length: n }, (_, i) => md.newBlock('p', `Filler paragraph ${i} with ordinary words so the page is long enough to scroll.`));
    const long = await S.createObject({
      typeId: 'page', title: 'Garden journal',
      blocks: [
        ...filler(12),
        md.newBlock('p', 'First mention of alpha beta here.'),
        ...filler(20),
        md.newBlock('p', 'Meeting notes: the **important meeting** is on Friday.'),
        md.newBlock('bullet', 'A cozy Café au lait on the terrace', { indent: 1 }),
        ...filler(10),
        md.newBlock('p', NEEDLE),
        ...filler(10),
        md.newBlock('todo', 'Second mention of alpha beta, much later.'),
        md.newBlock('p', 'See [[Project Alpha]] for the plan and #gardening ideas.'),
        ...filler(15),
      ],
    });
    const other = await S.createObject({ typeId: 'page', title: 'Quarterly review of plans', blocks: [md.newBlock('p', 'Nothing special here.')] });
    const chat = await S.createObject({
      typeId: 'aichat', title: 'Garden chat',
      data: { messages: [
        { role: 'user', content: 'How do I plan the garden?' },
        { role: 'assistant', content: 'Plant **tomatoes** in spring.\n\nThen water the tomatoes daily, early in the morning.' },
      ] },
    });
    return { long: long.id, other: other.id, chat: chat.id, blocks: long.blocks.map(b => ({ id: b.id, text: b.text, type: b.type })) };
  }, NEEDLE_BLOCK);
}

/** Type a query in Search and click the snippet whose highlighted text matches. */
async function searchAndOpen(page, query, { snippetIndex = 0, head = false } = {}) {
  await nav(page, '#/search', '.search-input');
  await page.fill('.search-input', query);
  await page.waitForSelector('.result');
  if (head) await page.locator('.result-head').first().click();
  else await page.locator('.result .snippet').nth(snippetIndex).click();
}

/** What is highlighted as the current hit, which block it is in, and whether it is on screen. */
async function currentHit(page) {
  await page.waitForSelector('.hit.cur', { timeout: 5000 });
  await page.waitForTimeout(250); // let scrollIntoView settle
  return page.evaluate(() => {
    const hits = [...document.querySelectorAll('.hit.cur')];
    const blk = hits[0].closest('.blk, .msg, .title-wrap');
    const r = hits[0].getBoundingClientRect();
    const vh = window.visualViewport ? window.visualViewport.height : innerHeight;
    return {
      text: hits.map(x => x.textContent).join(''),
      count: hits.length,
      blockId: blk?.dataset.id || null,
      msg: blk?.dataset.i ?? null,
      onScreen: r.top >= 0 && r.bottom <= vh && r.width > 0,
      hash: location.hash,
    };
  });
}

for (const phone of [false, true]) {
  test(`search jumps to the exact text (${phone ? 'iPhone-size touch screen' : 'desktop'})`, async (t) => {
    const app = await openApp({ phone });
    const { page } = app;
    try {
      const ids = await seed(page);
      const blockWith = s => ids.blocks.find(b => b.text.includes(s));

      await t.test('plain word deep in a long note', async () => {
        await searchAndOpen(page, 'zebra-42');
        const hit = await currentHit(page);
        assert.equal(hit.text, 'zebra-42');
        assert.equal(hit.blockId, blockWith('zebra-42').id);
        assert.ok(hit.onScreen, 'highlight is scrolled into view');
        const q = new URLSearchParams(hit.hash.split('?')[1]);
        assert.equal(Number(q.get('s')), NEEDLE_BLOCK.indexOf('zebra-42'), 'raw start offset');
        assert.equal(Number(q.get('e')), NEEDLE_BLOCK.indexOf('zebra-42') + 'zebra-42'.length, 'raw end offset');
      });

      await t.test('phrase across bold formatting', async () => {
        await searchAndOpen(page, 'important meeting is');
        const hit = await currentHit(page);
        assert.equal(hit.text, 'important meeting is');
        assert.equal(hit.blockId, blockWith('important meeting').id);
        assert.ok(hit.onScreen);
      });

      await t.test('accents and case do not matter, the original text is highlighted', async () => {
        await searchAndOpen(page, 'CAFE AU');
        const hit = await currentHit(page);
        assert.equal(hit.text, 'Café au');
        assert.equal(hit.blockId, blockWith('Café').id);
      });

      await t.test('second occurrence opens the second place, not the first', async () => {
        await searchAndOpen(page, 'alpha beta', { snippetIndex: 1 });
        const hit = await currentHit(page);
        assert.equal(hit.text, 'alpha beta');
        assert.equal(hit.blockId, blockWith('Second mention').id);
        assert.ok(hit.onScreen);
        await searchAndOpen(page, 'alpha beta', { snippetIndex: 0 });
        const first = await currentHit(page);
        assert.equal(first.blockId, blockWith('First mention').id);
      });

      await t.test('text inside a [[link]]', async () => {
        await searchAndOpen(page, 'project alpha');
        const hit = await currentHit(page);
        assert.equal(hit.text, 'Project Alpha');
        assert.equal(hit.blockId, blockWith('[[Project Alpha]]').id);
      });

      await t.test('title match highlights the title', async () => {
        await searchAndOpen(page, 'quarterly review', { head: true });
        const hit = await currentHit(page);
        assert.equal(hit.text, 'Quarterly review');
        assert.ok(hit.hash.startsWith('#/o/' + encodeURIComponent(ids.other)));
      });

      await t.test('AI chat message, inside markdown', async () => {
        await searchAndOpen(page, 'water the tomatoes');
        const hit = await currentHit(page);
        assert.equal(hit.text, 'water the tomatoes');
        assert.equal(hit.msg, '1');
        assert.ok(hit.hash.startsWith('#/ai/' + encodeURIComponent(ids.chat)));
        const composer = await page.inputValue('.chat-input');
        assert.equal(composer, '', 'the search words are not pasted into the message box');
      });

      await t.test('offsets that went stale (note edited elsewhere) still land on the text', async () => {
        const b = blockWith('zebra-42');
        // Insert text before the match after the search link was made.
        await inApp(page, async (S, md, { id, bid }) => {
          const o = S.get(id);
          await S.updateObject(id, { blocks: o.blocks.map(x => (x.id === bid ? { ...x, text: 'NEW WORDS IN FRONT. ' + x.text } : x)) });
        }, { id: ids.long, bid: b.id });
        const s = NEEDLE_BLOCK.indexOf('zebra-42');
        await nav(page, `#/o/${encodeURIComponent(ids.long)}?q=zebra-42&f=block&b=${encodeURIComponent(b.id)}&s=${s}&e=${s + 8}`);
        const hit = await currentHit(page);
        assert.equal(hit.text, 'zebra-42');
        assert.equal(hit.blockId, b.id);
      });

      await t.test('the note is still editable after a jump', async () => {
        await page.locator('.hit.cur').first().click();
        await page.waitForSelector('.blk-input');
        const ta = page.locator('.blk-input');
        const before = await ta.inputValue();
        assert.ok(before.includes('zebra-42'));
        await page.keyboard.type('!');
        await page.waitForTimeout(50);
        assert.equal((await ta.inputValue()).length, before.length + 1);
      });

      await t.test('empty search shows recently opened notes and every action; typing finds actions too', async () => {
        const title = await page.inputValue('.title-input');
        await nav(page, '#/search', '.search-input');
        await page.waitForSelector('.section-title:has-text("Recently opened")');
        const recent = await page.locator('.result-title').allTextContents();
        assert.equal(recent[0], title, 'the last opened note comes first');
        assert.ok(await page.locator('.section-title:has-text("Everything you can do") ~ .cmd-grid .cmd-row').count() >= 15);
        await page.fill('.search-input', 'record');
        await page.waitForSelector('.cmd-row:has-text("Record audio note")');
      });

      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });
}
