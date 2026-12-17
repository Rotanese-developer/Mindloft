// Parses every file of both apps (app/ and crumbs/) as an ES module, the way the browser does.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [];
function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.m?js$/.test(f)) files.push(p); } }
for (const app of ['app', 'crumbs']) walk(path.join(root, app));
let bad = 0;
for (const f of files) {
  try { execFileSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(f), stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (e) { bad++; console.error('✗ ' + path.relative(root, f) + '\n' + String(e.stderr).split('\n').slice(0, 5).join('\n')); }
}
console.log(bad ? `${bad} file(s) failed` : `✓ ${files.length} files parse as modules`);
process.exit(bad ? 1 : 0);
