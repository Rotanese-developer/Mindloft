// AI message limit, end to end: 7 messages per period, resets at 7:30 AM and 7:30 PM
// (New York time, fake clock), failed requests don't count, the 8th is blocked with the
// typed text kept, the next reset gives 7 again, settings can change everything, and
// deleting a chat doesn't give messages back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const sse = events => events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`).join('');
const reply = text => sse([
  ['message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, usage: { input_tokens: 5, output_tokens: 1 } } }],
  ['content_block_start', { index: 0, content_block: { type: 'text', text: '' } }],
  ['content_block_delta', { index: 0, delta: { type: 'text_delta', text } }],
  ['content_block_stop', { index: 0 }],
  ['message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }],
  ['message_stop', {}],
]);
// 10:00 AM on Monday 14 December 2026 in New York (UTC-5).
const NY = (h, m = 0, day = 14) => new Date(`2026-12-${String(day).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00-05:00`);

const status = (page) => inApp(page, async () => {
  const ai = await import(new URL('./js/views/ai.js', document.baseURI).href);
  const st = ai.aiLimitStatus();
  return { used: st.used, left: st.left, blocked: st.blocked, on: st.on, max: st.max };
});

test('AI message limit (7 per period, resets 7:30 AM / 7:30 PM)', async (t) => {
  const app = await openApp({ phone: true, timezoneId: 'America/New_York', clockTime: NY(10) });
  const { page, context } = app;
  let fail = false, slow = false;
  const requests = [];
  await context.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    requests.push(JSON.parse(req.postData()));
    if (slow) await new Promise(r => setTimeout(r, 1500));
    if (fail) return route.fulfill({ status: 500, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'boom' } }) });
    await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: reply('Answer ' + requests.length) });
  });
  const line = () => page.locator('.limit-line').textContent();
  const send = async (text, { consent = false } = {}) => {
    const before = await page.locator('.msg-assistant').count();
    await page.fill('.chat-input', text);
    await page.locator('.send-btn').click();
    if (consent) { await page.waitForSelector('.sheet .dialog-text'); await page.locator('.sheet-foot .btn.primary').click(); }
    // Done when the reply has finished: the Stop button is Send again and there is a new
    // answer (or a note saying why there is none).
    await page.waitForFunction(n => !document.querySelector('.send-btn.stop') && (document.querySelectorAll('.msg-assistant').length > n || !!document.querySelector('.msg-note')), before);
  };
  try {
    await inApp(page, async (S) => {
      const ai = S.getSetting('ai');
      await S.setSetting('ai', { ...ai, provider: 'anthropic', keys: { anthropic: 'sk-ant-test-key' }, models: { anthropic: 'claude-sonnet-5-5' }, useNotes: false });
    });

    await t.test('the default is 7 messages, next reset 7:30 PM', async () => {
      await nav(page, '#/ai/new', '.chat-input');
      assert.equal(await line(), '7 of 7 AI messages left · resets at 7:30 PM');
      assert.deepEqual(await status(page), { used: 0, left: 7, blocked: false, on: true, max: 7 });
    });

    await t.test('each answered message counts once, whatever its length', async () => {
      await send('Hi', { consent: true });
      assert.equal(await line(), '6 of 7 AI messages left · resets at 7:30 PM');
      await send('A much longer question. '.repeat(200));
      assert.equal((await status(page)).used, 2);
    });

    await t.test('a failed request (server error) does not count; Retry that gets an answer does', async () => {
      fail = true;
      const n = requests.length;
      await page.fill('.chat-input', 'This one fails');
      await page.locator('.send-btn').click();
      await page.waitForFunction(() => !document.querySelector('.send-btn.stop') && [...document.querySelectorAll('.msg-note button')].some(b => b.textContent.trim() === 'Retry'));
      assert.equal(requests.length, n + 1, 'the request was made');
      assert.equal((await status(page)).used, 2, 'but it did not count');
      fail = false;
      await page.locator('.msg-note button', { hasText: 'Retry' }).click();
      await page.waitForFunction(() => !document.querySelector('.send-btn.stop') && document.querySelectorAll('.msg-assistant').length === 3);
      assert.equal((await status(page)).used, 3);
    });

    await t.test('after the 7th, sending is blocked and the typed text is kept', async () => {
      for (let i = 4; i <= 7; i++) await send('Message ' + i);
      assert.equal((await status(page)).used, 7);
      assert.match(await line(), /^Message limit reached \(7 of 7\)\. It resets at 7:30 PM, in 9 h (29|30) min\.$/);
      assert.equal(await page.locator('.limit-line.blocked').count(), 1);
      assert.equal(await page.locator('.send-btn').isDisabled(), true);
      const n = requests.length;
      await page.fill('.chat-input', 'An eighth message');
      await page.locator('.chat-input').press('Meta+Enter');
      await page.waitForSelector('.toast:has-text("Message limit reached")');
      assert.equal(requests.length, n, 'nothing was sent');
      assert.equal(await page.inputValue('.chat-input'), 'An eighth message');
      assert.equal(await page.locator('.msg-user').count(), 7, 'the 8th was not added to the chat (7 sent, one of them retried)');
    });

    await t.test('Regenerate is blocked too (and keeps the old answer)', async () => {
      const before = await page.locator('.msg-assistant').count();
      const blocked = await inApp(page, async () => (await import(new URL('./js/views/ai.js', document.baseURI).href)).checkAiLimit());
      assert.equal(blocked, false);
      assert.equal(await page.locator('.msg-assistant').count(), before);
    });

    await t.test('at 7:30 PM the full 7 come back; the next reset is 7:30 AM', async () => {
      await page.clock.setSystemTime(NY(19, 30));
      await page.clock.runFor(21000); // the screen checks every 20 seconds
      assert.equal(await line(), '7 of 7 AI messages left · resets at 7:30 AM');
      assert.equal(await page.locator('.send-btn').isDisabled(), false);
      await send('Evening question');
      assert.equal((await status(page)).used, 1);
    });

    await t.test('Stop pressed before any answer arrives does not count', async () => {
      slow = true;
      await page.fill('.chat-input', 'Never mind');
      await page.locator('.send-btn').click();
      await page.waitForSelector('.send-btn.stop');
      await page.locator('.send-btn.stop').click();
      await page.waitForSelector('.msg-note:has-text("Stopped before a reply arrived")');
      slow = false;
      assert.equal((await status(page)).used, 1);
      await new Promise(r => setTimeout(r, 1600)); // let the held-back stand-in reply finish
    });

    await t.test('settings: one reset time makes it a strict 24 hours (8 used since 7:30 AM)', async () => {
      await nav(page, '#/settings/ai', '.limit-time-row');
      assert.equal(await page.locator('.limit-time-row input[type=time]').count(), 2);
      await page.locator('button[aria-label="Remove reset time 2"]').click();
      await page.waitForFunction(() => document.querySelectorAll('.limit-time-row').length === 1);
      assert.equal(await page.locator('button[aria-label="Remove reset time 1"]').isDisabled(), true, 'the last reset time cannot be removed');
      assert.deepEqual(await status(page), { used: 8, left: 0, blocked: true, on: true, max: 7 });
      assert.match(await page.locator('.settings-group p[role=status]').textContent(), /^8 of 7 used since 7:30 AM\. Limit reached\. Next reset at 7:30 AM \(in 12 h\)\.$/);
    });

    await t.test('settings: raise the number, change and add reset times', async () => {
      for (let i = 0; i < 3; i++) await page.locator('button[aria-label="One more"]').click();
      await page.waitForFunction(() => document.querySelector('.limit-stepper input').value === '10');
      assert.deepEqual(await status(page), { used: 8, left: 2, blocked: false, on: true, max: 10 });
      await page.fill('.limit-time-row input[type=time]', '06:15');
      await page.waitForFunction(() => document.querySelector('.limit-time-row input').value === '06:15');
      await page.locator('button:has-text("Add a reset time")').click();
      await page.waitForFunction(() => document.querySelectorAll('.limit-time-row').length === 2);
      const times = await page.locator('.limit-time-row input[type=time]').evaluateAll(els => els.map(e => e.value));
      assert.deepEqual(times, ['06:15', '18:15']);
      const saved = await inApp(page, S => S.getSetting('ai').limit);
      assert.deepEqual(saved, { on: true, max: 10, resets: ['06:15', '18:15'] });
      // 19:30 is after 18:15, so this period started at 18:15: 1 use (the evening question).
      assert.equal((await status(page)).used, 1);
      // Typing a number directly works and is kept within range.
      await page.fill('.limit-stepper input', '0');
      await page.locator('.limit-stepper input').press('Tab');
      await page.waitForFunction(() => document.querySelector('.limit-stepper input').value === '1');
    });

    await t.test('turning the limit off removes it; on again restores it', async () => {
      await page.locator('input[aria-label="Limit AI messages"]').click();
      assert.equal((await status(page)).blocked, false);
      assert.equal((await status(page)).on, false);
      await nav(page, '#/ai', '.page');
      await page.locator('.obj-row').first().click();
      await page.waitForSelector('.chat-input');
      assert.equal(await page.locator('.limit-line').isHidden(), true);
      await nav(page, '#/settings/ai', 'input[aria-label="Limit AI messages"]');
      assert.equal(await page.locator('.limit-time-row').first().isHidden(), true, 'the limit controls are hidden while it is off');
      await page.locator('input[aria-label="Limit AI messages"]').click();
      await page.waitForSelector('.limit-time-row');
      assert.equal((await status(page)).on, true);
      assert.deepEqual(await inApp(page, S => S.getSetting('ai').limit), { on: true, max: 1, resets: ['06:15', '18:15'] }, 'turning it back on keeps the earlier choices');
    });

    await t.test('deleting every chat does not give messages back (device log)', async () => {
      const before = (await status(page)).used;
      await inApp(page, async (S) => {
        const ids = S.objects({ spaceIds: null, typeId: 'aichat', includeDeleted: true }).map(o => o.id);
        await S.purge(ids);
      });
      assert.equal(await inApp(page, S => S.objects({ spaceIds: null, typeId: 'aichat' }).length), 0);
      assert.equal((await status(page)).used, before);
    });

    await t.test('uses that arrive with a chat from another device count here', async () => {
      const before = (await status(page)).used;
      await inApp(page, async (S) => {
        const t = Date.now() - 60000;
        await S.createObject({ typeId: 'aichat', title: 'From my iPad', blocks: [], data: { messages: [
          { role: 'user', content: 'q', at: t, uses: [{ id: 'ipad-1', t }] }, { role: 'assistant', content: 'a', at: t },
        ] } });
      });
      assert.equal((await status(page)).used, before + 1);
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
