import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.js';
import { all, db, setting, setSetting } from './db.js';
import { refuse } from './errors.js';

// GitHub keeps only what everybody may see: news, events, photographs of events, links, the look of the page,
// and the list of allowed people as scrambled marks. No student is ever sent there.
const sha = (s) => createHash('sha256').update(s).digest('hex');
export const readRepo = (v) => {
  const s = String(v ?? '').trim().replace(/\.git$/, '').replace(/\/+$/, '');
  const site = /^(?:https?:\/\/)?([\w-]+)\.github\.io(?:\/([\w.-]+))?/i.exec(s); if (site) return `${site[1]}/${site[2] || `${site[1]}.github.io`}`;
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w-]+)\/([\w.-]+)$/i.exec(s); return m ? `${m[1]}/${m[2]}` : '';
};
export const github = async () => JSON.parse((await setting('github')) || 'null');
export const schoolRepo = async () => (await github())?.repo || (await setting('schoolRepo')) || config.schoolRepo || '';
export const pageAddress = (repo) => { if (!repo) return ''; const [o, r] = repo.split('/'); return r.toLowerCase() === `${o.toLowerCase()}.github.io` ? `https://${o.toLowerCase()}.github.io/` : `https://${o.toLowerCase()}.github.io/${r}/`; };
export const rawAddress = (repo, branch, path) => `${config.githubRaw}/${repo}/${branch || 'HEAD'}/${path}`;
export async function schoolAddress() { if (!config.onDevice && config.secure) return config.publicUrl; const g = await github(); return g?.page ? pageAddress(g.repo) : ''; }

async function call(token, method, path, body, quiet = []) {
  let r;
  try {
    r = await fetch(config.githubApi + path, { method, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  } catch { refuse(502, 'GitHub could not be reached. Check the internet and try again.'); }
  const data = await r.json().catch(() => ({}));
  if (r.ok || quiet.includes(r.status)) return { status: r.status, data };
  if (r.status === 401) refuse(400, 'GitHub does not accept this token. It may be old or copied wrongly. Make a new one.', { errors: { token: 'GitHub does not accept this token.' } });
  if (r.status === 403 && /rate limit/i.test(data.message || '')) refuse(429, 'GitHub asks to wait a little. Try again in an hour.');
  if (r.status === 403) refuse(400, 'This token is not allowed to change the repository. It needs “Contents: Read and write”.', { errors: { token: 'This token cannot write to the repository.' } });
  if (r.status === 404) refuse(404, 'This repository was not found on GitHub, or the token cannot see it.', { errors: { repo: 'Not found.' } });
  return refuse(502, `GitHub answered: ${String(data.message || r.status).slice(0, 160)}`);
}

async function look(repo, token) {
  const r = await call(token, 'GET', `/repos/${repo}`, null, [404]);
  if (r.status === 404) return null;
  return { repo: r.data.full_name || repo, branch: r.data.default_branch || 'main', private: Boolean(r.data.private), push: Boolean(r.data.permissions?.push) };
}
const base64 = (bytes) => Buffer.from(bytes).toString('base64');

// A brand-new repository has nothing in it, and GitHub refuses the other calls until a first file is there.
async function ready(repo, branch, token) {
  const ref = await call(token, 'GET', `/repos/${repo}/git/ref/heads/${branch}`, null, [404, 409]);
  if (ref.status === 200) return ref.data.object.sha;
  await call(token, 'PUT', `/repos/${repo}/contents/site/README.md`, { message: 'Start the school page', content: base64(Buffer.from('The school app writes in this folder. Please do not change these files by hand.\n')) });
  return (await call(token, 'GET', `/repos/${repo}/git/ref/heads/${branch}`)).data.object.sha;
}

export async function connect({ repo, token, make }) {
  const name = readRepo(repo); const key = String(token ?? '').trim();
  const errors = {}; if (!name) errors.repo = 'Write it like name/school.'; if (key.length < 20) errors.token = 'Paste the whole token.';
  if (Object.keys(errors).length) refuse(400, 'Some boxes need fixing.', { errors });
  const me = (await call(key, 'GET', '/user', null, [403])).data.login || '';
  let at = await look(name, key);
  if (!at) {
    const mine = me && name.split('/')[0].toLowerCase() === me.toLowerCase();
    if (!make) refuse(404, mine ? `There is no repository named ${name} yet.` : 'This repository was not found on GitHub, or the token cannot see it.', { canMake: Boolean(mine), errors: { repo: 'Not found.' } });
    const made = await call(key, 'POST', '/user/repos', { name: name.split('/')[1], description: 'School page', private: false, auto_init: true }, [403, 404]);
    if (made.status !== 201) refuse(400, 'This token may not make repositories. Make it on github.com yourself, then connect again.');
    at = await look(name, key);
  }
  if (!at.push) refuse(400, 'This token may only read the repository. It needs “Contents: Read and write”.', { errors: { token: 'This token cannot write.' } });
  await ready(at.repo, at.branch, key);
  await call(key, 'POST', `/repos/${at.repo}/git/blobs`, { content: 'dGVzdA==', encoding: 'base64' }); // proves that the token can write
  const before = await github(); const same = before?.repo === at.repo;
  await db.batch([setSetting('github', JSON.stringify({ repo: at.repo, branch: at.branch, private: at.private, login: me, token: key, page: same ? before.page : false, at: new Date().toISOString() })), setSetting('schoolRepo', at.repo), ...(same ? [] : [setSetting('sitePaths', '{}')])], 'write');
  return status();
}
export async function status() {
  const g = await github(); if (!g) return { connected: false, repo: await schoolRepo(), onDevice: Boolean(config.onDevice) };
  return { connected: true, repo: g.repo, branch: g.branch, private: g.private, login: g.login, tokenEnd: g.token.slice(-4), page: Boolean(g.page), address: pageAddress(g.repo), at: g.at, onDevice: Boolean(config.onDevice) };
}
export const disconnect = async () => { const repo = await schoolRepo(); await db.batch([`DELETE FROM settings WHERE key = 'github'`, setSetting('schoolRepo', repo)], 'write'); return status(); };

// Writes any number of files in one step, so the page never shows half a change. content null removes a file.
export async function writeFiles(files, message) {
  const g = await github(); if (!g) refuse(400, 'Connect GitHub first.');
  const path = `/repos/${g.repo}/git`; const tree = [];
  for (const f of files) tree.push({ path: f.path, mode: '100644', type: 'blob', sha: f.content === null ? null : (await call(g.token, 'POST', `${path}/blobs`, { content: base64(f.content), encoding: 'base64' })).data.sha });
  for (let turn = 0; ; turn++) {
    const parent = await ready(g.repo, g.branch, g.token);
    const base = (await call(g.token, 'GET', `${path}/commits/${parent}`)).data.tree.sha;
    const made = await call(g.token, 'POST', `${path}/trees`, { base_tree: base, tree: turn ? tree.filter((t) => t.sha) : tree }, [404, 422]);
    if (made.status !== 201) { if (turn) refuse(502, 'GitHub did not accept the files. Try again.'); continue; } // a file to remove may already be gone
    const commit = (await call(g.token, 'POST', `${path}/commits`, { message, tree: made.data.sha, parents: [parent] })).data.sha;
    const moved = await call(g.token, 'PATCH', `${path}/refs/heads/${g.branch}`, { sha: commit }, [409, 422]);
    if (moved.status === 200) return commit;
    if (turn > 2) refuse(409, 'Someone else is changing the repository now. Try again in a minute.');
  }
}

/* ---------- the list of allowed people, for apps on other phones ---------- */
async function accessFile() {
  let salt = await setting('accessSalt'); if (!salt) { salt = randomBytes(8).toString('hex'); await db.batch([setSetting('accessSalt', salt)], 'write'); }
  const people = await all(`SELECT email FROM users WHERE role = 'admin' AND status IN ('active', 'invited')`);
  return { path: 'site/access.json', content: Buffer.from(JSON.stringify({ kind: 'gbels-access', at: new Date().toISOString(), salt, people: people.map((p) => sha(`${salt}|${p.email}`)).sort() })) };
}
export const accessFiles = async () => [await accessFile()];
export async function publishAccess() {
  if (!(await github())) return 'off';
  try { await writeFiles(await accessFiles(), 'Allowed people changed'); return 'sent'; } catch (e) { console.error('Access list:', e.message); return 'failed'; }
}
export async function readRemote(path) {
  const repo = await schoolRepo(); if (!repo) return null;
  try { const r = await fetch(`${rawAddress(repo, '', path)}?t=${Math.floor(Date.now() / 30000)}`, { cache: 'no-store', signal: AbortSignal.timeout(12000) }); return r.ok ? await r.json() : null; } catch { return null; }
}
export async function remoteAllows(email) { const a = await readRemote('site/access.json'); return a?.kind === 'gbels-access' && Array.isArray(a.people) ? a.people.includes(sha(`${a.salt}|${email}`)) : null; }

export async function ownsRepo(token) {
  const repo = await schoolRepo(); if (!repo || (await github())?.repo === repo) return;
  if (!String(token ?? '').trim()) refuse(400, `This app belongs to the school page ${repo}. To start the office here, paste the GitHub token of that page.`, { errors: { token: 'Paste the GitHub token.' }, needsToken: true });
  await connect({ repo, token });
}
export async function joinPage(address) {
  const repo = readRepo(address); if (!repo) refuse(400, 'Check the address.', { errors: { address: 'Write it like name/school or https://name.github.io/school/' } });
  const g = await github(); if (g && g.repo !== repo) refuse(409, 'This app already controls another page. Disconnect GitHub first.');
  const before = await setting('schoolRepo'); await db.batch([setSetting('schoolRepo', repo)], 'write');
  if (!(await readRemote('site/content.json'))) { await db.batch([setSetting('schoolRepo', before || '')], 'write'); refuse(404, 'No school page was found there. Check the address, and publish the page once first.', { errors: { address: 'No school page here.' } }); }
  return { repo };
}

/* ---------- putting this very page on GitHub Pages ---------- */
export async function publishPage(html, replace) {
  const g = await github(); if (!g) refuse(400, 'Connect GitHub first.');
  if (!String(html).includes('gbels-register-page')) refuse(400, 'The page could not be read. Use the app to put the page online.');
  const now = await call(g.token, 'GET', `/repos/${g.repo}/contents/index.html?ref=${g.branch}`, null, [404]);
  // Never wipe another website that lives in the same repository.
  const ours = await call(g.token, 'GET', `/repos/${g.repo}/contents/site/page.json?ref=${g.branch}`, null, [404]);
  if (now.status === 200 && ours.status !== 200 && !replace) refuse(409, `${g.repo} already has another website in it. Use a new, empty repository for the school.`, { otherSite: true });
  await writeFiles([{ path: 'index.html', content: Buffer.from(html) }, { path: '.nojekyll', content: Buffer.from('') }, { path: 'site/page.json', content: Buffer.from('{"kind":"gbels-register-page"}\n') }], 'School page and register');
  const on = await call(g.token, 'POST', `/repos/${g.repo}/pages`, { build_type: 'legacy', source: { branch: g.branch, path: '/' } }, [403, 404, 409, 422]);
  const page = [201, 409].includes(on.status) || (await call(g.token, 'GET', `/repos/${g.repo}/pages`, null, [403, 404])).status === 200;
  await db.batch([setSetting('github', JSON.stringify({ ...g, page: true }))], 'write');
  return { address: pageAddress(g.repo), page };
}
