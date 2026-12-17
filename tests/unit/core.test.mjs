import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, toPlain, findInRaw, findInPlain, normalizeWithMap, textStats, extractLinks, extractTags, snippet } from '../../app/js/core/text.js';
import { searchObjects, rankCommands } from '../../app/js/core/search.js';
import { mergeRecord, mergeSets } from '../../app/js/core/merge.js';
import { writeZip, readZip, crc32 } from '../../app/js/core/zip.js';
import { deriveKey, encryptJSON, decryptJSON, createKeyInfo, unlockKeyInfo, randomBytes } from '../../app/js/core/crypto.js';
import { parseFrontMatter, writeFrontMatter, blocksToMarkdown, markdownToBlocks } from '../../app/js/core/markdown.js';
import { recordHash, localDateKey, addDays, stableStringify } from '../../app/js/core/util.js';
import { buildImportPlan, parseCSV } from '../../app/js/core/importer.js';

// ---------------- text ----------------
test('tokenize: links, tags, bold, code, urls keep exact source offsets', () => {
  const raw = 'See [[My Note]] and **bold** text #Computer_Apps_Fundamentals at https://ex.com/a.';
  const toks = tokenize(raw);
  for (const t of toks) {
    assert.equal(raw.slice(t.src, t.src + t.display.length), t.display, `display maps linearly for ${t.kind}`);
  }
  assert.deepEqual(toks.filter(t => t.kind === 'link').map(t => t.target), ['My Note']);
  assert.deepEqual(toks.filter(t => t.kind === 'tag').map(t => t.target), ['Computer_Apps_Fundamentals']);
  assert.equal(toks.find(t => t.kind === 'url').target, 'https://ex.com/a');
  assert.equal(toks.find(t => t.kind === 'bold').display, 'bold');
});

test('snake_case words are not italic; *italic* and _italic_ are', () => {
  assert.ok(!tokenize('my_snake_case_word').some(t => t.kind === 'italic'));
  assert.equal(tokenize('an *em* word').find(t => t.kind === 'italic').display, 'em');
  assert.equal(tokenize('an _em_ word').find(t => t.kind === 'italic').display, 'em');
  assert.ok(!tokenize('2 * 3 * 4').some(t => t.kind === 'italic'));
});

test('link alias shows alias text but targets the title', () => {
  const t = tokenize('go [[Real Title|shown]] now').find(x => x.kind === 'link');
  assert.equal(t.target, 'Real Title');
  assert.equal(t.display, 'shown');
});

test('headings-like "#1" and "# " are not tags', () => {
  assert.equal(extractTags('#1 item and # heading and #ok').join(','), 'ok');
});

test('findInRaw maps visible matches to exact raw offsets across markup', () => {
  const raw = 'Start **important idea** then [[Linked Page]] end';
  const [m] = findInRaw(raw, 'important idea');
  assert.equal(raw.slice(m.start, m.end), 'important idea');
  const [m2] = findInRaw(raw, 'linked page');
  assert.equal(raw.slice(m2.start, m2.end), 'Linked Page');
  // Text spanning a markup boundary still matches visible text.
  const raw3 = 'a **bold** word';
  const [m3] = findInRaw(raw3, 'bold word');
  assert.equal(m3.start, 4);
  assert.equal(raw3.slice(m3.start, m3.end), 'bold** word');
});

test('search folds case, accents, smart quotes and dashes, keeping positions', () => {
  const raw = 'Café — it’s “great”';
  const [a] = findInRaw(raw, 'cafe');
  assert.equal(raw.slice(a.start, a.end), 'Café');
  const [b] = findInRaw(raw, "it's");
  assert.equal(raw.slice(b.start, b.end), 'it’s');
  const [c] = findInRaw(raw, '"great"');
  assert.equal(raw.slice(c.start, c.end), '“great”');
  const [d] = findInRaw(raw, 'cafe - it');
  assert.equal(raw.slice(d.start, d.end), 'Café — it');
});

test('emoji and surrogate pairs do not shift offsets', () => {
  const raw = '😀 hello 🎉 world';
  const [m] = findInRaw(raw, 'world');
  assert.equal(raw.slice(m.start, m.end), 'world');
  const [e] = findInRaw(raw, '🎉');
  assert.equal(raw.slice(e.start, e.end), '🎉');
});

test('repeated whitespace in text matches a single space in the query', () => {
  const raw = 'two   spaces\there';
  const [m] = findInRaw(raw, 'two spaces here');
  assert.equal(raw.slice(m.start, m.end), 'two   spaces\there');
});

test('all occurrences are found, non-overlapping', () => {
  assert.equal(findInRaw('aaaa', 'aa').length, 2);
  assert.equal(findInPlain('Note note NOTE', 'note').length, 3);
});

test('normalizeWithMap handles expanding characters (ß -> ss)', () => {
  const s = 'Straße x';
  const r = findInPlain(s, 'strasse');
  assert.equal(s.slice(r[0].start, r[0].end), 'Straße');
});

test('textStats counts words, sentences, paragraphs, characters', () => {
  const st = textStats([
    { type: 'p', text: 'Hello there. How are you?' },
    { type: 'p', text: '' },
    { type: 'todo', text: 'Buy **milk** today' },
    { type: 'code', text: 'not counted here' },
  ]);
  assert.equal(st.words, 8);
  assert.equal(st.sentences, 3);
  assert.equal(st.paragraphs, 2);
  assert.equal(st.characters, 'Hello there. How are you?Buy milk today'.length);
});

test('extractLinks', () => {
  assert.deepEqual(extractLinks('[[A]] x [[B|b]] [not](x)'), ['A', 'B']);
});

test('snippet trims to words around the match', () => {
  const s = snippet('the quick brown fox jumps over the lazy dog', 16, 19, 10);
  assert.equal(s.match, 'fox');
  assert.ok(s.before.endsWith('brown '));
});

// ---------------- search ----------------
const objs = [
  { id: '1', title: 'Biology notes', updatedAt: Date.now(), tags: ['school'], props: { author: 'Ann' }, blocks: [
    { id: 'b1', type: 'p', text: 'Cells are the **basic unit** of life.' },
    { id: 'b2', type: 'todo', text: 'Review mitochondria chapter' },
  ] },
  { id: '2', title: 'Recipes', updatedAt: Date.now() - 86400000 * 30, tags: [], props: {}, blocks: [
    { id: 'b3', type: 'p', text: 'Basic bread: flour, water, salt. The basic unit of baking is patience.' },
  ] },
  { id: '3', title: 'Deleted', deleted: true, updatedAt: Date.now(), blocks: [{ id: 'x', type: 'p', text: 'basic unit' }] },
];

test('searchObjects returns exact block and offsets for each match', () => {
  const res = searchObjects(objs, 'basic unit');
  assert.equal(res.length, 2);
  for (const r of res) {
    for (const m of r.matches) {
      const b = r.obj.blocks.find(x => x.id === m.blockId);
      assert.equal(b.text.slice(m.start, m.end).toLowerCase().replace(/\*/g, ''), 'basic unit');
    }
  }
  assert.ok(!res.some(r => r.obj.id === '3'), 'deleted objects excluded');
});

test('searchObjects ranks title matches first and finds tags/props', () => {
  const r = searchObjects(objs, 'biology');
  assert.equal(r[0].obj.id, '1');
  assert.equal(r[0].matches[0].field, 'title');
  assert.equal(searchObjects(objs, '#school')[0].matches[0].field, 'tag');
  assert.equal(searchObjects(objs, 'ann')[0].matches[0].field, 'prop');
});

test('multi-word query falls back to all-words mode', () => {
  const r = searchObjects(objs, 'mitochondria cells');
  assert.equal(r.length, 1);
  assert.equal(r[0].mode, 'words');
});

test('rankCommands', () => {
  const cmds = [{ title: 'New page' }, { title: 'Open settings', keywords: 'preferences' }, { title: 'Toggle theme' }];
  assert.equal(rankCommands(cmds, 'pref')[0].title, 'Open settings');
  assert.equal(rankCommands(cmds, 'new')[0].title, 'New page');
});

// ---------------- merge ----------------
const base = { id: 'a', kind: 'object', title: 'T', blocks: [], props: {}, tags: [], updatedAt: 1, deviceId: 'A' };
test('merge: only remote changed -> take remote', () => {
  const remote = { ...base, title: 'T2', updatedAt: 5, deviceId: 'B' };
  const r = mergeRecord(base, remote, recordHash(base));
  assert.equal(r.action, 'take');
  assert.equal(r.result.title, 'T2');
});
test('merge: only local changed -> keep local', () => {
  const local = { ...base, title: 'L', updatedAt: 5 };
  const r = mergeRecord(local, base, recordHash(base));
  assert.equal(r.action, 'keep');
});
test('merge: both changed -> newer wins and a conflict copy keeps the other', () => {
  const local = { ...base, title: 'Local edit', updatedAt: 10 };
  const remote = { ...base, title: 'Remote edit', updatedAt: 20, deviceId: 'B' };
  const r = mergeRecord(local, remote, recordHash(base));
  assert.equal(r.action, 'take');
  assert.equal(r.result.title, 'Remote edit');
  assert.ok(r.conflictCopy.title.startsWith('Local edit (conflict copy'));
  assert.notEqual(r.conflictCopy.id, 'a');
});
test('merge: edit beats delete', () => {
  const local = { ...base, deleted: true, updatedAt: 30 };
  const remote = { ...base, title: 'edited', updatedAt: 20 };
  const r = mergeRecord(local, remote, recordHash(base));
  assert.equal(r.action, 'take');
  assert.equal(r.result.title, 'edited');
});
test('merge: identical content is a no-op even with different timestamps', () => {
  const r = mergeRecord(base, { ...base, updatedAt: 99, deviceId: 'Z' }, null);
  assert.equal(r.action, 'none');
});
test('mergeSets (file sync) uses last sync time to detect true conflicts', () => {
  const local = new Map([['a', { ...base, title: 'mine', updatedAt: 50 }]]);
  const incoming = [{ ...base, title: 'theirs', updatedAt: 60 }, { id: 'n', kind: 'object', title: 'new', updatedAt: 1 }];
  const r1 = mergeSets(local, incoming, { lastSyncAt: 40 });
  assert.equal(r1.stats.conflicts, 1);
  assert.equal(r1.stats.added, 1);
  const r2 = mergeSets(local, incoming, { lastSyncAt: 55 });
  assert.equal(r2.stats.conflicts, 0);
  assert.equal(r2.stats.updated, 1);
});

// ---------------- zip ----------------
test('zip round trip (stored + deflated, unicode names, binary)', async () => {
  const bin = randomBytes(5000);
  const big = 'hello '.repeat(2000);
  const z = await writeZip([
    { name: 'a.txt', data: 'small' },
    { name: 'folder/ünïcode 📝.md', data: big },
    { name: 'media/x.bin', data: bin },
    { name: 'a.txt', data: 'dup name' },
  ]);
  const entries = readZip(z);
  assert.equal(entries.length, 4);
  assert.equal(await entries[0].text(), 'small');
  assert.equal(entries[1].name, 'folder/ünïcode 📝.md');
  assert.equal(await entries[1].text(), big);
  assert.deepEqual(await entries[2].bytes(), bin);
  assert.equal(entries[3].name, 'a (2).txt');
});
test('zip reader rejects non-zip and detects corruption', async () => {
  assert.throws(() => readZip(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23])), /not a ZIP/);
  const z = await writeZip([{ name: 'a.txt', data: 'abcdefgh', }], { compress: false });
  const bad = z.slice();
  bad[30 + 5 + 2] ^= 0xff; // flip a data byte
  await assert.rejects(readZip(bad)[0].bytes(), /integrity/);
});
test('crc32 known value', () => { assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926); });

// ---------------- crypto ----------------
test('encrypt/decrypt round trip and wrong passphrase rejection', async () => {
  const { key, info } = await createKeyInfo('correct horse battery', 2000);
  const data = { hello: 'world', n: [1, 2, 3], emoji: '🧠' };
  const ct = await encryptJSON(key, data);
  assert.deepEqual(await decryptJSON(key, ct), data);
  const again = await unlockKeyInfo('correct horse battery', info);
  assert.deepEqual(await decryptJSON(again, ct), data);
  await assert.rejects(unlockKeyInfo('wrong passphrase!!', info), /Wrong passphrase/);
  const tampered = ct.slice(); tampered[tampered.length - 1] ^= 1;
  await assert.rejects(decryptJSON(key, tampered), /Could not decrypt/);
  await assert.rejects(deriveKey('short', randomBytes(16)), /at least 8/);
});

// ---------------- markdown ----------------
test('front matter parse/write round trip', () => {
  const fm = writeFrontMatter({ title: 'A: B', tags: ['x', 'y z'], rating: 4, ok: true, empty: [] });
  const { data, body } = parseFrontMatter(fm + 'Body text');
  assert.deepEqual(data, { title: 'A: B', tags: ['x', 'y z'], rating: 4, ok: true, empty: [] });
  assert.equal(body, 'Body text');
  const flow = parseFrontMatter('---\ntags: [a, "b, c"]\ndesc: |\n  line1\n  line2\n---\nX');
  assert.deepEqual(flow.data.tags, ['a', 'b, c']);
  assert.equal(flow.data.desc, 'line1\nline2');
});
test('markdown -> blocks -> markdown keeps structure', () => {
  const md = '# Title\n\nPara one\nline two\n\n- a\n  - b\n1. one\n2. two\n- [ ] task (due: 2026-12-12) !!\n- [x] done\n> quote\n\n```js\nlet x = 1;\n```\n\n---\n';
  const blocks = markdownToBlocks(md);
  assert.deepEqual(blocks.map(b => b.type), ['h1', 'p', 'bullet', 'bullet', 'num', 'num', 'todo', 'todo', 'quote', 'code', 'divider']);
  assert.equal(blocks[1].text, 'Para one\nline two');
  assert.equal(blocks[3].indent, 1);
  assert.equal(blocks[6].due, '2026-12-12');
  assert.equal(blocks[6].priority, 2);
  assert.equal(blocks[6].text, 'task');
  assert.equal(blocks[7].checked, true);
  assert.equal(blocks[9].lang, 'js');
  const back = markdownToBlocks(blocksToMarkdown(blocks));
  assert.deepEqual(back.map(b => [b.type, b.text, b.indent, !!b.checked]), blocks.map(b => [b.type, b.text, b.indent, !!b.checked]));
});

// ---------------- util ----------------
test('recordHash ignores updatedAt/deviceId; stableStringify sorts keys', () => {
  assert.equal(recordHash({ a: 1, updatedAt: 1, deviceId: 'x' }), recordHash({ a: 1, updatedAt: 2, deviceId: 'y' }));
  assert.equal(stableStringify({ b: 1, a: { d: 1, c: 2 } }), '{"a":{"c":2,"d":1},"b":1}');
});
test('local date helpers never shift days', () => {
  assert.equal(localDateKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
});

// ---------------- importer ----------------
function fakeEntries(map) {
  return Object.entries(map).map(([name, data]) => ({
    name, isDir: false, size: typeof data === 'string' ? data.length : data.length,
    text: async () => (typeof data === 'string' ? data : new TextDecoder().decode(data)),
    bytes: async () => (typeof data === 'string' ? new TextEncoder().encode(data) : data),
  }));
}

test('CSV parser handles quotes, commas and newlines', () => {
  assert.deepEqual(parseCSV('title,x\n"A, b","line\n2"\nC,"say ""hi"""\n'), [['title', 'x'], ['A, b', 'line\n2'], ['C', 'say "hi"']]);
});

test('import plan: Capacities-style multi-space export with links, tags, media, daily notes, collections', async () => {
  const entries = fakeEntries({
    'Export/Second Brain/Pages/Intel for my classes.md': '---\ntitle: Intel for my classes\ntags:\n  - "[Computer_Apps_Fundamentals](../Tags/Computer_Apps_Fundamentals.md)"\ncreatedAt: 2026-12-10T16:23:00Z\n---\n# Intel for my classes\n\nSee [Reading list](../Books/Reading%20list.md) and [site](https://ex.com).\n\n- [ ] Give Claude Code your camera\n\n![photo](../media/pic.png)\n',
    'Export/Second Brain/Books/Reading list.md': '---\nauthor: Someone\nrating: 5\n---\nGreat book.',
    'Export/Second Brain/DailyNotes/2026-12-10.md': 'Today I learned.',
    'Export/Second Brain/Tags/Computer_Apps_Fundamentals.md': 'Class tag',
    'Export/Second Brain/Secondbrainsssss/Idea one.md': '---\nmood: happy\n---\nIdea body',
    'Export/Second Brain/media/pic.png': new Uint8Array([137, 80, 78, 71]),
    'Export/Second Brain/media/lonely.pdf': new Uint8Array([37, 80, 68, 70]),
    'Export/Essential Information/Pages/Passport.md': 'Renew in 2027',
    'Export/Second Brain/Favourites.csv': 'Title,Type\nReading list,Book\nMissing,Page\n',
  });
  const plan = await buildImportPlan(entries, { sourceName: 'Capacities' });
  assert.deepEqual(plan.spaces.map(s => s.name).sort(), ['Essential Information', 'Second Brain']);
  const intel = plan.docs.find(d => d.title === 'Intel for my classes');
  assert.equal(intel.typeKey, 'page');
  assert.deepEqual(intel.tags, ['Computer_Apps_Fundamentals']);
  assert.ok(intel.blocks.some(b => b.text.includes('[[Reading list]]')), 'local .md link became [[link]]');
  assert.ok(intel.blocks.some(b => b.text.includes('[site](https://ex.com)')), 'external link kept');
  assert.ok(intel.blocks.some(b => b.type === 'todo' && b.text === 'Give Claude Code your camera'));
  assert.ok(intel.blocks.some(b => b.type === 'media' && b.name === 'pic.png'));
  assert.ok(!intel.blocks.some(b => b.type === 'h1'), 'duplicate H1 title removed');
  assert.equal(intel.createdAt, Date.parse('2026-12-10T16:23:00Z'));
  const book = plan.docs.find(d => d.title === 'Reading list');
  assert.equal(book.typeKey, 'book');
  assert.equal(book.props.author, 'Someone');
  assert.ok(book.tags.includes('Favourites'), 'CSV collection became a tag');
  const daily = plan.docs.find(d => d.typeKey === 'daily');
  assert.equal(daily.dailyDate, '2026-12-10');
  assert.ok(plan.tags.some(t => t.name === 'Computer_Apps_Fundamentals' && t.description === 'Class tag'));
  const custom = plan.customTypes.find(t => t.name === 'Secondbrainsssss');
  assert.ok(custom && custom.props.some(p => p.key === 'mood'));
  assert.ok(plan.docs.some(d => d.typeKey === 'pdf' && d.title === 'lonely'), 'unreferenced media becomes its own object');
  assert.ok(!plan.docs.some(d => d.typeKey === '#tag'));
  assert.ok(plan.warnings.length === 0, plan.warnings.join('; '));
});

test('import plan: single-space folder export (type folders at top level)', async () => {
  const plan = await buildImportPlan(fakeEntries({
    'Pages/A.md': 'Link to [[B]]',
    'Pages/Sub/B.md': 'Nested',
    'Weblinks/Site.md': '---\nurl: https://example.org\n---\n',
    'loose.md': 'top-level note',
  }), { sourceName: 'My Space' });
  assert.deepEqual(plan.spaces.map(s => s.name), ['My Space']);
  assert.equal(plan.docs.find(d => d.title === 'Site').props.url, 'https://example.org');
  assert.equal(plan.docs.find(d => d.title === 'B').typeKey, 'page');
  assert.equal(plan.docs.find(d => d.title === 'loose').typeKey, 'page');
});

test('mergeBlockLists: typing here survives a save from elsewhere', async () => {
  const { mergeBlockLists } = await import('../../app/js/core/merge.js');
  const p = (id, text, extra = {}) => ({ id, type: 'p', text, ...extra });
  const base = [p('a', 'one'), p('b', 'two'), p('c', 'three')];
  // Nothing changed elsewhere (e.g. only the title was saved): local wins entirely.
  const local1 = [p('a', 'one!'), p('b', 'two'), p('n', 'new here'), p('c', 'three')];
  assert.deepEqual(mergeBlockLists(base, local1, base), local1);
  // Remote edited b and checked nothing else; local edited a and added n after b.
  const remote2 = [p('a', 'one'), p('b', 'TWO'), p('c', 'three'), p('r', 'added there')];
  const local2 = [p('a', 'one!'), p('b', 'two'), p('n', 'new here'), p('c', 'three')];
  assert.deepEqual(mergeBlockLists(base, local2, remote2).map(b => b.id + ':' + b.text),
    ['a:one!', 'b:TWO', 'n:new here', 'c:three', 'r:added there']);
  // Same block changed on both sides: the editor's version wins (it is what is on screen).
  const remote3 = [p('a', 'ONE'), p('b', 'two'), p('c', 'three')];
  assert.equal(mergeBlockLists(base, [p('a', 'one!'), p('b', 'two'), p('c', 'three')], remote3)[0].text, 'one!');
  // Deleted there, untouched here -> gone. Deleted there, edited here -> kept.
  const remote4 = [p('a', 'one'), p('c', 'three')];
  assert.deepEqual(mergeBlockLists(base, base, remote4).map(b => b.id), ['a', 'c']);
  assert.deepEqual(mergeBlockLists(base, [p('a', 'one'), p('b', 'two edited'), p('c', 'three')], remote4).map(b => b.id + ':' + b.text), ['a:one', 'b:two edited', 'c:three']);
  // Deleted here, edited there -> the edit wins. Deleted here, untouched there -> gone.
  assert.deepEqual(mergeBlockLists(base, [p('a', 'one'), p('c', 'three')], [p('a', 'one'), p('b', 'two edited'), p('c', 'three')]).map(b => b.id), ['a', 'b', 'c']);
  assert.deepEqual(mergeBlockLists(base, [p('a', 'one'), p('c', 'three')], base).map(b => b.id), ['a', 'c']);
  // A to-do checked in the Tasks list while its note is open keeps the check.
  const remote5 = [p('a', 'one'), { id: 'b', type: 'todo', text: 'two', checked: true }, p('c', 'three')];
  const baseT = [p('a', 'one'), { id: 'b', type: 'todo', text: 'two', checked: false }, p('c', 'three')];
  assert.equal(mergeBlockLists(baseT, [p('a', 'one typed'), baseT[1], baseT[2]], remote5)[1].checked, true);
  // Empty base (a brand-new note): both sides' blocks are kept, nothing duplicated.
  assert.deepEqual(mergeBlockLists([], [p('x', 'F')], []).map(b => b.id), ['x']);
  // The result is a copy: changing it does not change the inputs.
  const out = mergeBlockLists(base, local1, base); out[0].text = 'changed';
  assert.equal(local1[0].text, 'one!');
});
