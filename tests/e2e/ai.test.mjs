// AI assistant against a stand-in for Claude's streaming API (no real key, no network).
// Checks: one-time consent, the exact request (headers, model, streaming, your notes
// as context only when "Search my notes" is on), streamed reply shown and saved,
// and the chat is searchable afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

function sse(events) {
  return events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`).join('');
}
const REPLY = sse([
  ['message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, usage: { input_tokens: 42, output_tokens: 1 } } }],
  ['content_block_start', { index: 0, content_block: { type: 'text', text: '' } }],
  ['content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Your garden plan: water the **tomatoes** ' } }],
  ['content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'every morning.\n\n- [ ] Buy a hose' } }],
  ['content_block_stop', { index: 0 }],
  ['message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 18 } }],
  ['message_stop', {}],
]);

test('AI assistant (Claude, stand-in server)', async (t) => {
  const app = await openApp({ phone: true });
  const { page, context } = app;
  const requests = [];
  await context.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    requests.push({ url: req.url(), headers: req.headers(), body: JSON.parse(req.postData()) });
    await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: REPLY });
  });
  try {
    await inApp(page, async (S, md) => {
      await S.createObject({ typeId: 'page', title: 'Garden plan', blocks: [md.newBlock('p', 'Tomatoes need water every morning in summer.')] });
      const ai = S.getSetting('ai');
      await S.setSetting('ai', { ...ai, provider: 'anthropic', keys: { anthropic: 'sk-ant-test-key' }, models: { anthropic: 'claude-sonnet-5-5' } });
    });

    await t.test('asks once for consent, then sends exactly what is expected', async () => {
      await nav(page, '#/ai/new', '.chat-input');
      await page.fill('.chat-input', 'How often should I water the tomatoes?');
      await page.locator('.send-btn').click();
      await page.waitForSelector('.sheet .dialog-text');
      assert.match(await page.locator('.sheet .dialog-text').textContent(), /api\.anthropic\.com/);
      await page.locator('.sheet-foot .btn.primary').click();
      await page.waitForSelector('.msg-assistant .bubble.md:has-text("every morning")');
      assert.equal(requests.length, 1);
      const { url, headers, body } = requests[0];
      assert.equal(url, 'https://api.anthropic.com/v1/messages');
      assert.equal(headers['x-api-key'], 'sk-ant-test-key');
      assert.ok(headers['anthropic-version']);
      assert.equal(headers['anthropic-dangerous-direct-browser-access'], 'true');
      assert.equal(body.model, 'claude-sonnet-5-5');
      assert.equal(body.stream, true);
      assert.equal(body.thinking, undefined, 'no thinking parameter is sent');
      assert.equal(body.temperature, undefined);
      assert.equal(body.messages.at(-1).role, 'user');
      const sent = JSON.stringify(body.messages.at(-1).content);
      assert.match(sent, /How often should I water the tomatoes\?/);
      assert.match(sent, /Tomatoes need water every morning/, '"Search my notes" (on by default) included the matching note');
    });

    await t.test('the streamed reply is shown as formatted text and saved', async () => {
      assert.equal(await page.locator('.msg-assistant .bubble strong').textContent(), 'tomatoes');
      assert.equal(await page.locator('.msg-assistant .md-todo').count(), 1);
      await page.waitForFunction(() => location.hash.startsWith('#/ai/') && !location.hash.startsWith('#/ai/new'));
      const chat = await inApp(page, S => { const c = S.allRecords().find(r => r.typeId === 'aichat'); return { title: c.title, msgs: c.data.messages.map(m => [m.role, m.content]) }; });
      assert.equal(chat.msgs.length, 2);
      assert.equal(chat.msgs[1][1], 'Your garden plan: water the **tomatoes** every morning.\n\n- [ ] Buy a hose');
    });

    await t.test('no second consent question; "Search my notes" off sends no notes', async () => {
      await page.locator('.toggle-chip').click();
      await page.fill('.chat-input', 'Thanks!');
      await page.locator('.send-btn').click();
      await page.waitForFunction(() => document.querySelectorAll('.msg-assistant').length === 2);
      assert.equal(requests.length, 2);
      assert.equal(await page.locator('.sheet').count(), 0);
      const last = JSON.stringify(requests[1].body.messages.at(-1).content);
      assert.doesNotMatch(last, /Tomatoes need water/);
      assert.equal(requests[1].body.messages.length, 3, 'history is sent: user, assistant, user');
    });

    await t.test('the chat shows up in Search', async () => {
      await nav(page, '#/search', '.search-input');
      await page.fill('.search-input', 'buy a hose');
      await page.waitForSelector('.result .snippet');
      assert.match(await page.locator('.result .snippet').first().textContent(), /Buy a hose/);
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
