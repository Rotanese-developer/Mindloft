// OpenRouter has hundreds of models. Loading the list in Settings → AI must not drop
// paid models such as "OpenAI: GPT-6.1 Terra" (openai/gpt-6.1-terra), and a chat must
// then send exactly that model id. OpenRouter is a stand-in here: no key, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, nav, inApp } from '../helpers/browser.mjs';

const TERRA = 'openai/gpt-6.1-terra';
const free = Array.from({ length: 30 }, (_, i) => ({ id: `vendor${i}/small-${i}:free`, name: `Vendor ${i}: Small ${i} (free)`, pricing: { prompt: '0', completion: '0' } }));
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const paid = Array.from({ length: 200 }, (_, i) => ({ id: `${letters[i % 26].toLowerCase()}lab/model-${i}`, name: `${letters[i % 26]}Lab: Model ${i}`, pricing: { prompt: '0.000001', completion: '0.000002' } }));
paid.push({ id: TERRA, name: 'OpenAI: GPT-6.1 Terra', pricing: { prompt: '0.000001', completion: '0.000005' } });

test('OpenRouter: every model can be picked, and the chosen id is sent', async (t) => {
  const app = await openApp({ phone: true });
  const { page, context } = app;
  const sent = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await context.route('https://openrouter.ai/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.url().endsWith('/api/v1/models')) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ data: [...paid, ...free] }) });
    sent.push({ body: JSON.parse(req.postData()), auth: req.headers().authorization });
    const body = `data: ${JSON.stringify({ model: TERRA, choices: [{ delta: { content: 'Hello from Terra' } }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`;
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body });
  });
  try {
    await inApp(page, async (S) => {
      const ai = S.getSetting('ai');
      await S.setSetting('ai', { ...ai, provider: 'openrouter', keys: { openrouter: 'sk-or-test' }, models: {}, consent: { openrouter: true } });
    });

    await t.test('"Load models" keeps GPT-6.1 Terra in the list', async () => {
      await nav(page, '#/settings/ai', '.settings-group');
      await page.locator('button', { hasText: "Load OpenRouter's current models" }).click();
      await page.waitForSelector('.toast:has-text("models found")');
      await page.waitForSelector(`select[aria-label="Model"] option[value="${TERRA}"]`, { state: 'attached', timeout: 5000 });
      await page.selectOption('select[aria-label="Model"]', TERRA);
      await page.waitForFunction(id => document.querySelector('select[aria-label="Model"]')?.value === id, TERRA);
    });

    await t.test('a chat sends model "openai/gpt-6.1-terra"', async () => {
      await nav(page, '#/ai/new', '.chat-input');
      await page.fill('.chat-input', 'Hi');
      await page.locator('.send-btn').click();
      await page.waitForFunction(() => document.body.innerText.includes('Hello from Terra'), null, { timeout: 10000 });
      assert.equal(sent.length, 1);
      assert.equal(sent[0].body.model, TERRA);
      assert.equal(sent[0].auth, 'Bearer sk-or-test');
    });

    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
