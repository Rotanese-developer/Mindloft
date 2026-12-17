// Writes the list of app files and a content hash into each app's sw.js (app/ and crumbs/).
// Any change to any file of an app gives that app a new VERSION, so installed copies update.
//   node tools/stamp-sw.mjs          (write)
//   node tools/stamp-sw.mjs --check  (exit 1 if a sw.js is out of date)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const APPS = ['app', 'crumbs'];
const SKIP = new Set(['sw.js']);
const check = process.argv.includes('--check');
let stale = 0;

function walk(root, dir = root, out = []) {
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(root, p, out);
    else out.push(path.relative(root, p).split(path.sep).join('/'));
  }
  return out;
}

for (const app of APPS) {
  const root = path.join(repo, app);
  const files = walk(root).filter(f => !SKIP.has(f));
  const hash = crypto.createHash('sha256');
  for (const f of files) { hash.update(f + '\0'); hash.update(fs.readFileSync(path.join(root, f))); }
  const version = hash.digest('hex').slice(0, 12);
  const list = ['./', ...files.map(f => './' + f)];

  const swPath = path.join(root, 'sw.js');
  const src = fs.readFileSync(swPath, 'utf8');
  const next = src
    .replace(/^const VERSION = .*$/m, `const VERSION = '${version}';`)
    .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(list)};`);

  if (check) {
    if (next !== src) { console.error(`${app}/sw.js is out of date: run node tools/stamp-sw.mjs`); stale++; }
    else console.log(`${app}/sw.js up to date (${version}, ${list.length} files)`);
  } else {
    fs.writeFileSync(swPath, next);
    console.log(`${app}/sw.js stamped: ${version}, ${list.length} files`);
  }
}
if (stale) process.exit(1);
