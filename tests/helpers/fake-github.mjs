// A small in-memory stand-in for the parts of the GitHub REST API that
// Mindloft sync uses (Git Data API + one Contents API call). Used by unit
// tests (as a fetch replacement) and by browser tests (via request routing).
import { createHash } from 'node:crypto';

const sha1 = s => createHash('sha1').update(s).digest('hex');

export class FakeGitHub {
  constructor({ owner = 'me', repo = 'notes', token = 'tok', branch = 'main', isPrivate = true } = {}) {
    Object.assign(this, { owner, repo, token, branch, isPrivate });
    this.blobs = new Map();   // sha -> base64
    this.trees = new Map();   // sha -> Map(path -> sha)
    this.commits = new Map(); // sha -> { tree, parents, message }
    this.head = null;
    this.calls = [];
    this.beforeRefUpdate = null; // hook to simulate another device pushing first
  }

  putBlob(b64) { const s = sha1('blob:' + b64); this.blobs.set(s, b64); return s; }
  putTree(map) { const s = sha1('tree:' + JSON.stringify([...map.entries()].sort())); this.trees.set(s, map); return s; }
  putCommit(tree, parents, message) { const s = sha1('commit:' + tree + parents.join(',') + message + Math.random()); this.commits.set(s, { tree, parents, message }); return s; }

  /** Files at the branch tip: Map(path -> Buffer). */
  files() {
    if (!this.head) return new Map();
    const t = this.trees.get(this.commits.get(this.head).tree);
    return new Map([...t.entries()].map(([p, s]) => [p, Buffer.from(this.blobs.get(s), 'base64')]));
  }

  json(status, body) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }); }

  /** fetch-compatible handler */
  fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || 'GET').toUpperCase();
    this.calls.push(`${method} ${u.pathname}`);
    const auth = (init.headers && (init.headers.authorization || init.headers.Authorization)) || '';
    if (auth !== `Bearer ${this.token}`) return this.json(401, { message: 'Bad credentials' });
    const base = `/repos/${this.owner}/${this.repo}`;
    if (!u.pathname.startsWith(base)) return this.json(404, { message: 'Not Found' });
    const p = u.pathname.slice(base.length);
    const body = init.body ? JSON.parse(init.body) : null;
    if (p === '' && method === 'GET') return this.json(200, { full_name: `${this.owner}/${this.repo}`, private: this.isPrivate, default_branch: this.branch, permissions: { push: true, pull: true } });
    if (p === `/git/ref/heads/${this.branch}` && method === 'GET') {
      if (!this.head) return this.json(409, { message: 'Git Repository is empty.' });
      return this.json(200, { ref: `refs/heads/${this.branch}`, object: { sha: this.head, type: 'commit' } });
    }
    let m;
    if ((m = /^\/git\/commits\/(\w+)$/.exec(p)) && method === 'GET') {
      const c = this.commits.get(m[1]);
      return c ? this.json(200, { sha: m[1], tree: { sha: c.tree }, parents: c.parents.map(sha => ({ sha })) }) : this.json(404, { message: 'Not Found' });
    }
    if ((m = /^\/git\/trees\/(\w+)$/.exec(p)) && method === 'GET') {
      const t = this.trees.get(m[1]);
      if (!t) return this.json(404, { message: 'Not Found' });
      return this.json(200, { sha: m[1], truncated: false, tree: [...t.entries()].map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha, size: Buffer.from(this.blobs.get(sha), 'base64').length })) });
    }
    if ((m = /^\/git\/blobs\/(\w+)$/.exec(p)) && method === 'GET') {
      const b = this.blobs.get(m[1]);
      // GitHub wraps base64 at 60 characters; do the same to test the client.
      return b ? this.json(200, { sha: m[1], encoding: 'base64', content: b.replace(/(.{60})/g, '$1\n') }) : this.json(404, { message: 'Not Found' });
    }
    if (p === '/git/blobs' && method === 'POST') return this.json(201, { sha: this.putBlob(body.content) });
    if (p === '/git/trees' && method === 'POST') {
      const map = new Map(body.base_tree ? this.trees.get(body.base_tree) : []);
      for (const e of body.tree) { if (e.sha === null) map.delete(e.path); else map.set(e.path, e.sha); }
      return this.json(201, { sha: this.putTree(map) });
    }
    if (p === '/git/commits' && method === 'POST') return this.json(201, { sha: this.putCommit(body.tree, body.parents, body.message) });
    if (p === `/git/refs/heads/${this.branch}` && method === 'PATCH') {
      if (this.beforeRefUpdate) { const f = this.beforeRefUpdate; this.beforeRefUpdate = null; await f(); }
      const c = this.commits.get(body.sha);
      if (!c) return this.json(422, { message: 'Object does not exist' });
      if (!body.force && this.head && !c.parents.includes(this.head)) return this.json(422, { message: 'Update is not a fast forward' });
      this.head = body.sha;
      return this.json(200, { object: { sha: body.sha } });
    }
    if ((m = /^\/contents\/(.+)$/.exec(p)) && method === 'PUT') {
      const path = decodeURIComponent(m[1]);
      const map = new Map(this.head ? this.trees.get(this.commits.get(this.head).tree) : []);
      map.set(path, this.putBlob(body.content));
      this.head = this.putCommit(this.putTree(map), this.head ? [this.head] : [], body.message);
      return this.json(201, { content: { path, sha: map.get(path) } });
    }
    return this.json(404, { message: 'Not Found' });
  };
}

/** Route a Playwright browser context's GitHub API calls to a FakeGitHub. */
export async function routeToFake(context, fake) {
  await context.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };
    if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    const res = await fake.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postData() || undefined });
    await route.fulfill({ status: res.status, headers: { ...cors, 'content-type': 'application/json' }, body: await res.text() });
  });
}
