// A small stand-in for the parts of GitHub the portal uses: repositories, blobs, trees, commits, Pages and raw files.
import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
export function fakeGithub(port) {
  const repos = {}; const tokens = { 'github_pat_owner_full_access': { login: 'khalil', write: true }, 'github_pat_reader_only_token': { login: 'khalil', write: false } }; const calls = [];
  const add = (name, files = null, isPrivate = false) => { const r = { name, private: isPrivate, blobs: {}, trees: {}, commits: {}, head: null, pages: false }; repos[name.toLowerCase()] = r; if (files) { const t = {}; for (const [p, c] of Object.entries(files)) { const s = randomUUID(); r.blobs[s] = Buffer.from(c); t[p] = s; } commit(r, t, 'start'); } return r; };
  const commit = (r, tree, message, parent = r.head) => { const t = randomUUID(); r.trees[t] = tree; const c = randomUUID(); r.commits[c] = { tree: t, message, parent }; r.head = c; return c; };
  const files = (r) => (r.head ? r.trees[r.commits[r.head].tree] : {});
  const server = http.createServer(async (q, s) => {
    const parts = []; for await (const d of q) parts.push(d); const u = new URL(q.url, 'http://x'); const body = parts.length ? JSON.parse(Buffer.concat(parts)) : null;
    s.setHeader('Access-Control-Allow-Origin', '*'); s.setHeader('Access-Control-Allow-Headers', '*'); s.setHeader('Access-Control-Allow-Methods', '*'); if (q.method === 'OPTIONS') return s.end();
    const send = (code, o) => { s.statusCode = code; s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify(o)); };
    if (u.pathname.startsWith('/raw/')) { const [, , o, n, , ...p] = u.pathname.split('/'); const r = repos[`${o}/${n}`.toLowerCase()]; const f = r && !r.private && r.blobs[files(r)[p.join('/')]]; if (!f) { s.statusCode = 404; return s.end(); } return s.end(f); }
    calls.push(`${q.method} ${u.pathname}`); const me = tokens[(q.headers.authorization || '').replace('Bearer ', '')]; if (!me) return send(401, { message: 'Bad credentials' });
    if (u.pathname === '/user') return send(200, { login: me.login });
    if (u.pathname === '/user/repos') { add(`${me.login}/${body.name}`, { 'README.md': 'x' }); return send(201, {}); }
    const m = u.pathname.match(/^\/repos\/([^/]+\/[^/]+)(.*)$/); const r = m && repos[m[1].toLowerCase()]; if (!r) return send(404, { message: 'Not Found' }); const p = m[2]; const write = () => me.write || (send(403, { message: 'Resource not accessible by personal access token' }), false);
    if (!p) return send(200, { full_name: r.name, default_branch: 'main', private: r.private, permissions: { push: me.write } });
    if (p.startsWith('/git/') && !r.head && q.method !== 'OPTIONS') return send(409, { message: 'Git Repository is empty.' });
    if (p === '/git/ref/heads/main') return send(200, { object: { sha: r.head } });
    if (p === '/git/blobs') { if (!write()) return 0; const data = Buffer.from(body.content, 'base64'); const sha = createHash('sha1').update(data).digest('hex'); r.blobs[sha] = data; return send(201, { sha }); }
    if (p.startsWith('/git/commits/')) return send(200, { tree: { sha: r.commits[p.split('/').pop()].tree } });
    if (p === '/git/trees') { const t = { ...r.trees[body.base_tree] }; for (const e of body.tree) { if (e.sha === null) { if (!t[e.path]) return send(422, { message: 'GitRPC::BadObjectState' }); delete t[e.path]; } else t[e.path] = e.sha; } const id = randomUUID(); r.trees[id] = t; return send(201, { sha: id }); }
    if (p === '/git/commits') { const id = randomUUID(); r.commits[id] = { tree: body.tree, message: body.message, parent: body.parents[0] }; return send(201, { sha: id }); }
    if (p === '/git/refs/heads/main') { if (r.commits[body.sha].parent !== r.head) return send(422, { message: 'Update is not a fast forward' }); r.head = body.sha; return send(200, {}); }
    if (p.startsWith('/contents/')) { const path = decodeURIComponent(p.slice(10)); if (q.method === 'PUT') { if (!write()) return 0; const sha = randomUUID(); r.blobs[sha] = Buffer.from(body.content, 'base64'); commit(r, { ...files(r), [path]: sha }, body.message); return send(201, {}); } const b = r.blobs[files(r)[path]]; return b ? send(200, { size: b.length, content: b.length < 1e6 ? b.toString('base64') : '' }) : send(404, { message: 'Not Found' }); }
    if (p === '/pages') { if (q.method === 'POST') { if (r.pages) return send(409, {}); r.pages = true; return send(201, {}); } return r.pages ? send(200, {}) : send(404, {}); }
    return send(404, { message: `no ${p}` });
  }).listen(port);
  return { server, repos, add, calls, paths: (n) => Object.keys(files(repos[n.toLowerCase()])).sort(), text: (n, p) => { const r = repos[n.toLowerCase()]; return r.blobs[files(r)[p]]?.toString('utf8'); }, count: (n) => Object.keys(repos[n.toLowerCase()].commits).length };
}
