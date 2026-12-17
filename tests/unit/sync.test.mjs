// Tests for encrypted GitHub sync (against an in-memory fake of the GitHub API)
// and for the AI provider module (against fake streaming responses).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeGitHub } from '../helpers/fake-github.mjs';
import { GitHubClient, sync, fetchMedia, shardIndex, DEFAULT_SHARDS } from '../../app/js/sync/github.js';
import { createKeyInfo, unlockKeyInfo } from '../../app/js/core/crypto.js';
import { recordHash } from '../../app/js/core/util.js';
import { createSSEParser, streamChat, toAnthropicMessages, buildAnthropicRequest, rankNotes, AIError } from '../../app/js/core/llm.js';

const ITER = 2000; // fast key derivation for tests (the app uses 600,000)

function device(name, gh, passphrase = 'correct horse battery') {
  const d = {
    name,
    records: new Map(),
    blobs: new Map(),
    state: {},
    key: null,
    client: new GitHubClient({ token: gh.token, owner: gh.owner, repo: gh.repo, fetchImpl: gh.fetch }),
    passphrase,
    joined: false,
    put(rec) { this.records.set(rec.id, { deviceId: name, ...rec }); },
    edit(id, patch, at) { const r = this.records.get(id); this.records.set(id, { ...r, ...patch, updatedAt: at, deviceId: name }); },
    async sync() {
      const out = await sync({
        client: d.client,
        state: d.state,
        getKey: async m => (d.key = await unlockKeyInfo(d.passphrase, m.keyInfo)),
        newKey: async () => { const k = await createKeyInfo(d.passphrase, ITER); d.key = k.key; return k; },
        onJoin: async () => { d.joined = true; },
        records: () => [...d.records.values()],
        apply: async list => { for (const r of list) d.records.set(r.id, r); },
        getBlob: async id => d.blobs.get(id) || null,
        deviceLabel: name,
      });
      d.state = out.state;
      return out.report;
    },
  };
  return d;
}

const note = (id, title, at, extra = {}) => ({ id, kind: 'object', typeId: 'page', spaceId: 'sp', title, blocks: [{ id: 'b' + id, type: 'p', text: title + ' body', indent: 0 }], props: {}, tags: [], createdAt: at, updatedAt: at, ...extra });

test('github sync: first device sets up an empty repo, second device joins and receives everything', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh);
  a.put({ id: 'sp', kind: 'space', name: 'Main', createdAt: 1, updatedAt: 1 });
  a.put(note('n1', 'Secret diary entry', 10));
  const r1 = await a.sync();
  assert.equal(r1.created, true);
  assert.ok(gh.files().has('mindloft/v1/manifest.json'));
  // Nothing readable on GitHub except the manifest.
  for (const [path, buf] of gh.files()) {
    if (path.endsWith('manifest.json')) continue;
    assert.ok(!buf.toString('latin1').includes('Secret diary'), `${path} must be encrypted`);
    assert.equal(buf.subarray(0, 3).toString(), 'ML1');
  }
  const b = device('B', gh);
  const r2 = await b.sync();
  assert.equal(b.joined, true);
  assert.equal(r2.downloaded, 2);
  assert.equal(b.records.get('n1').title, 'Secret diary entry');
  // Syncing again with no changes uploads nothing and makes no commit.
  const commitsBefore = gh.commits.size;
  const r3 = await b.sync();
  assert.equal(r3.uploaded, 0);
  assert.equal(gh.commits.size, commitsBefore);
});

test('github sync: edits on two devices to different notes both arrive', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh), b = device('B', gh);
  a.put(note('n1', 'One', 10)); a.put(note('n2', 'Two', 10));
  await a.sync(); await b.sync();
  a.edit('n1', { title: 'One (edited on A)' }, 20);
  b.edit('n2', { title: 'Two (edited on B)' }, 21);
  b.put(note('n3', 'Three from B', 22));
  await a.sync(); await b.sync(); await a.sync();
  for (const d of [a, b]) {
    assert.equal(d.records.get('n1').title, 'One (edited on A)');
    assert.equal(d.records.get('n2').title, 'Two (edited on B)');
    assert.equal(d.records.get('n3').title, 'Three from B');
  }
});

test('github sync: the same note edited on both devices -> newer wins, older kept as a conflict copy', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh), b = device('B', gh);
  a.put(note('n1', 'Plan', 10));
  await a.sync(); await b.sync();
  a.edit('n1', { title: 'Plan — A version' }, 30);
  b.edit('n1', { title: 'Plan — B version' }, 40);
  await a.sync();
  const rb = await b.sync();
  await a.sync();
  for (const d of [a, b]) {
    assert.equal(d.records.get('n1').title, 'Plan — B version');
    const copies = [...d.records.values()].filter(r => r.conflictOf === 'n1');
    assert.equal(copies.length, 1, `${d.name} has one conflict copy`);
    assert.ok(copies[0].title.startsWith('Plan — A version (conflict copy'));
  }
  assert.equal(rb.conflicts, 1);
});

test('github sync: another device pushing at the same moment is detected and retried', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh), b = device('B', gh);
  a.put(note('n1', 'Base', 10));
  await a.sync(); await b.sync();
  b.put(note('nb', 'From B', 50));
  a.put(note('na', 'From A', 51));
  // While A is committing, B gets its commit in first.
  gh.beforeRefUpdate = () => b.sync();
  await a.sync();
  await b.sync();
  for (const d of [a, b]) { assert.ok(d.records.has('na')); assert.ok(d.records.has('nb')); }
  assert.ok(gh.calls.some(c => c.startsWith('PATCH')), 'ref updates happened');
});

test('github sync: deletions (tombstones) propagate and an edit beats a delete', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh), b = device('B', gh);
  a.put(note('n1', 'Keep me', 10)); a.put(note('n2', 'Delete me', 10));
  await a.sync(); await b.sync();
  a.edit('n2', { deleted: true, deletedAt: 20 }, 20);
  a.edit('n1', { deleted: true, deletedAt: 21 }, 21);
  b.edit('n1', { title: 'Keep me (edited)' }, 22);
  await a.sync(); await b.sync(); await a.sync();
  for (const d of [a, b]) {
    assert.equal(d.records.get('n2').deleted, true);
    assert.ok(!d.records.get('n1').deleted, 'edit beats delete');
    assert.equal(d.records.get('n1').title, 'Keep me (edited)');
  }
});

test('github sync: wrong passphrase is refused and nothing is changed', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh);
  a.put(note('n1', 'x', 1));
  await a.sync();
  const b = device('B', gh, 'not the right one');
  await assert.rejects(() => b.sync(), /passphrase/i);
  assert.equal(b.records.size, 0);
});

test('github sync: media files are encrypted, uploaded once, and fetched on another device', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh), b = device('B', gh);
  const bytes = new Uint8Array(5000).map((_, i) => i % 251);
  a.put({ id: 'media-1', kind: 'media', name: 'photo.jpg', mime: 'image/jpeg', size: bytes.length, createdAt: 1, updatedAt: 1 });
  a.blobs.set('media-1', new Blob([bytes], { type: 'image/jpeg' }));
  const ra = await a.sync();
  assert.equal(ra.mediaUp, 1);
  assert.equal((await a.sync()).mediaUp, 0, 'not uploaded twice');
  await b.sync();
  assert.ok(b.state.media['media-1']);
  const blob = await fetchMedia(b.client, b.key, b.state.media['media-1'], 'image/jpeg');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
});

test('github sync: bad token gives a clear message', async () => {
  const gh = new FakeGitHub();
  const c = new GitHubClient({ token: 'wrong', owner: gh.owner, repo: gh.repo, fetchImpl: gh.fetch });
  await assert.rejects(() => c.repoInfo(), /rejected the access token/);
});

test('github sync: records spread across shards and one edit re-uploads one shard only', async () => {
  const gh = new FakeGitHub();
  const a = device('A', gh);
  for (let i = 0; i < 300; i++) a.put(note('n' + i, 'Note ' + i, 5));
  await a.sync();
  const shardFiles = [...gh.files().keys()].filter(p => /s\d{3}\.bin$/.test(p));
  assert.ok(shardFiles.length > 50, `used ${shardFiles.length} shards`);
  const blobsBefore = gh.blobs.size;
  a.edit('n7', { title: 'changed' }, 9);
  const r = await a.sync();
  assert.equal(r.uploaded, 1);
  assert.equal(gh.blobs.size, blobsBefore + 1);
  assert.ok(shardIndex('n7', DEFAULT_SHARDS) >= 0);
});

// ---------------- AI provider module ----------------

test('SSE parser handles CRLF, split chunks, comments and multi-line data', () => {
  const got = [];
  const p = createSSEParser(e => got.push(e));
  const text = ': ping\r\nevent: a\r\ndata: {"x":1}\r\n\r\ndata: line1\ndata: line2\n\nevent: b\rdata: z\r\r';
  for (const ch of text) p.push(ch); // worst case: one character at a time
  p.end();
  assert.deepEqual(got, [{ event: 'a', data: '{"x":1}' }, { event: 'message', data: 'line1\nline2' }, { event: 'b', data: 'z' }]);
});

function sseResponse(events) {
  const body = events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
  return new Response(new Blob([body]).stream(), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

test('Claude streaming: text deltas, served model, thinking blocks kept for replay', async () => {
  let sent;
  const fetchImpl = async (url, init) => {
    sent = { url, init };
    return sseResponse([
      { type: 'message_start', message: { model: 'claude-sonnet-5-5', usage: { input_tokens: 12 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig123' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Hello ' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'there.' } },
      { type: 'content_block_stop', index: 1 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } },
      { type: 'message_stop' },
    ]);
  };
  const seen = [];
  const out = await streamChat({ provider: 'anthropic', key: 'sk-ant-test', model: 'claude-sonnet-5-5', system: 'sys', sysHash: 'h', messages: [{ role: 'user', content: 'hi', sent: 'hi' }], effort: 'low', fetchImpl, onText: t => seen.push(t) });
  assert.equal(out.text, 'Hello there.');
  assert.deepEqual(seen, ['Hello ', 'Hello there.']);
  assert.equal(out.model, 'claude-sonnet-5-5');
  assert.equal(out.stop, 'end');
  assert.deepEqual(out.usage, { input: 12, output: 5 });
  assert.deepEqual(out.blocks, [{ type: 'thinking', thinking: '', signature: 'sig123' }, { type: 'text', text: 'Hello there.' }]);
  const body = JSON.parse(sent.init.body);
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.init.headers['anthropic-version'], '2026-10-21');
  assert.equal(sent.init.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(sent.init.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.equal(body.fallbacks, 'default');
  assert.deepEqual(body.output_config, { effort: 'low' });
  assert.equal(body.stream, true);
  assert.ok(!('temperature' in body) && !('thinking' in body));
});

test('Claude: Haiku requests carry no fallbacks; refusals discard partial text', async () => {
  const req = buildAnthropicRequest({ key: 'k', model: 'claude-haiku-5-5', system: 's', messages: [] });
  assert.ok(!('fallbacks' in JSON.parse(req.init.body)));
  assert.ok(!req.init.headers['anthropic-beta']);
  const fetchImpl = async () => sseResponse([
    { type: 'message_start', message: { model: 'claude-sonnet-5-5', usage: {} } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Partial' } },
    { type: 'message_delta', delta: { stop_reason: 'refusal', stop_details: { category: 'cyber' } }, usage: { output_tokens: 1 } },
    { type: 'message_stop' },
  ]);
  const out = await streamChat({ provider: 'anthropic', key: 'k', model: 'claude-sonnet-5-5', messages: [{ role: 'user', content: 'x' }], fetchImpl });
  assert.equal(out.stop, 'refusal');
  assert.equal(out.text, '');
  assert.equal(out.blocks, null);
  assert.equal(out.refusalCategory, 'cyber');
});

test('Claude history: replays its own blocks only while the system prompt is unchanged; merges same-role turns', () => {
  const msgs = [
    { role: 'user', content: 'a', sent: 'A full' },
    { role: 'assistant', content: 'b', provider: 'anthropic', blocks: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: 'b' }], sys: 'h1' },
    { role: 'user', content: 'failed', excluded: true },
    { role: 'user', content: 'c' },
  ];
  const same = toAnthropicMessages(msgs, 'h1');
  assert.equal(same.length, 3);
  assert.equal(same[0].content, 'A full');
  assert.ok(Array.isArray(same[1].content));
  assert.equal(same[2].content, 'c');
  const changed = toAnthropicMessages(msgs, 'h2');
  assert.equal(changed[1].content, 'b');
});

test('OpenAI-style and Gemini streams; HTTP errors become friendly messages', async () => {
  const oa = async () => new Response(new Blob(['data: {"model":"m","choices":[{"delta":{"content":"Hi"}}]}\n\ndata: {"choices":[{"delta":{"content":"!"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n']).stream(), { status: 200 });
  const o = await streamChat({ provider: 'openrouter', key: 'k', model: 'x:free', system: 's', messages: [{ role: 'user', content: 'q' }], fetchImpl: oa });
  assert.equal(o.text, 'Hi!');
  const gm = async (url, init) => {
    assert.ok(url.includes(':streamGenerateContent?alt=sse'));
    assert.equal(init.headers['x-goog-api-key'], 'g');
    return new Response(new Blob(['data: {"candidates":[{"content":{"parts":[{"text":"thinking","thought":true},{"text":"Yes"}]}}]}\r\n\r\ndata: {"candidates":[{"content":{"parts":[{"text":"."}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":3,"candidatesTokenCount":2}}\r\n\r\n']).stream(), { status: 200 });
  };
  const g = await streamChat({ provider: 'gemini', key: 'g', model: 'gemini-x', system: 's', messages: [{ role: 'user', content: 'q' }], fetchImpl: gm });
  assert.equal(g.text, 'Yes.');
  const bad = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), { status: 401 });
  await assert.rejects(() => streamChat({ provider: 'anthropic', key: 'k', model: 'm', messages: [{ role: 'user', content: 'q' }], fetchImpl: bad }), e => e instanceof AIError && e.kind === 'auth' && /rejected the API key/.test(e.message));
});

test('rankNotes prefers notes that cover more of the question', () => {
  const objs = [
    { id: 1, title: 'Groceries', text: 'milk eggs bread', updatedAt: 1 },
    { id: 2, title: 'Trip to Japan', text: 'Kyoto temples, ramen in Osaka, train pass', updatedAt: 1 },
    { id: 3, title: 'Japan visa', text: 'visa not needed for short stays', updatedAt: 1 },
  ];
  const r = rankNotes(objs, 'What did I plan for my Japan trip and the train pass?', o => o.text);
  assert.equal(r[0].obj.id, 2);
  assert.ok(!r.some(x => x.obj.id === 1));
});

test('recordHash ignores sync bookkeeping fields', () => {
  assert.equal(recordHash({ id: 'a', title: 'x', updatedAt: 1, deviceId: 'A' }), recordHash({ id: 'a', title: 'x', updatedAt: 2, deviceId: 'B' }));
});
