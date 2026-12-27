import { randomUUID } from 'node:crypto';
import { clean, digits, parseDate, todayPK } from '../public/js/shared.js';
import { config, OWNER_NAME } from './config.js';
import { db, one, setting, setSetting } from './db.js';
import { readFileRow } from './files.js';
import { accessFiles, github, rawAddress, readRemote, schoolRepo, writeFiles } from './github.js';
import { mailStatement, sendMail } from './mail.js';
import { refuse } from './errors.js';

/* The school page: news, events, about, links and looks. One draft, one published copy.
   A picture is { id, path }: id is the file kept here, path is where it lives on GitHub after publishing. */
export const COLORS = ['tile', 'ajrak', 'lake', 'palm']; export const FONTS = ['modern', 'classic', 'book']; export const MODES = ['auto', 'light', 'dark'];
const LINKS = ['phone', 'whatsapp', 'email', 'facebook', 'instagram', 'youtube', 'tiktok', 'telegram', 'map', 'app'];
const blank = () => ({ about: { name: OWNER_NAME, role: '', bio: '', photo: null }, links: {}, theme: { color: 'tile', font: 'modern', mode: 'auto' }, online: '', welcome: '', posts: [], events: [], seal: null, cover: null });

const long = (v, max) => String(v ?? '').normalize('NFC').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const picture = (p) => (p && (typeof p.id === 'string' || typeof p.path === 'string') ? { id: String(p.id || '').slice(0, 60), path: /^(site|events|news)\/[\w./-]+$/.test(p.path || '') && !p.path.includes('..') ? p.path : '' } : null);
const web = (v) => { const s = clean(v).slice(0, 300); if (!s) return ''; try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return ['http:', 'https:'].includes(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } };
const pick = (v, list) => (list.includes(v) ? v : list[0]);
// Everything that enters the page passes through here, also what other phones read from GitHub.
export function tidy(s = {}) {
  const b = blank(); const links = {};
  for (const k of LINKS) { const v = s.links?.[k]; const out = ['phone', 'whatsapp'].includes(k) ? (digits(v).length >= 7 ? clean(v).slice(0, 40) : '') : k === 'email' ? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(v)) ? clean(v).slice(0, 160) : '') : web(v); if (out) links[k] = out; }
  const online = web(s.online); const item = (x) => ({ id: String(x.id || randomUUID()).slice(0, 60), title: clean(x.title).slice(0, 140), text: long(x.text, 4000), date: parseDate(x.date) || todayPK() });
  const rows = (l) => (Array.isArray(l) ? l.slice(0, 300) : []);
  return {
    about: { name: clean(s.about?.name).slice(0, 80) || b.about.name, role: clean(s.about?.role).slice(0, 100), bio: long(s.about?.bio, 2000), photo: picture(s.about?.photo) },
    links, theme: { color: pick(s.theme?.color, COLORS), font: pick(s.theme?.font, FONTS), mode: pick(s.theme?.mode, MODES) }, online: online.startsWith('https://') ? new URL(online).origin : '', welcome: long(s.welcome, 400),
    posts: rows(s.posts).map((x) => ({ ...item(x), image: picture(x.image) })).filter((x) => x.title).sort((a, c) => c.date.localeCompare(a.date)),
    events: rows(s.events).map((x) => ({ ...item(x), folder: /^[a-z0-9-]{1,80}$/.test(x.folder || '') ? x.folder : '', images: rows(x.images).map(picture).filter(Boolean).slice(0, 40) })).filter((x) => x.title).sort((a, c) => c.date.localeCompare(a.date)),
    seal: picture(s.seal), cover: picture(s.cover),
  };
}
const read = async (key) => JSON.parse((await setting(key)) || 'null');
const pictures = (s) => [s.about.photo, s.seal, s.cover, ...s.posts.map((p) => p.image), ...s.events.flatMap((e) => e.images)].filter(Boolean);

// The newest of what was published from here and what was read from GitHub.
async function live() {
  const [here, there] = [await read('sitePublished'), await read('siteCache')];
  return !there || (here && here.publishedAt >= there.publishedAt) ? here : there;
}
async function draftNow() {
  const d = await read('site'); const l = await live();
  const s = d && (!l || d.editedAt > l.publishedAt) ? d : l || {};
  const out = tidy(s); // the seal and the cover of the office are the ones in use, so the page shows the same
  for (const [k, key] of [['seal', 'sealFile'], ['cover', 'courtyardFile']]) { const id = await setting(key); if (id) out[k] = { id, path: out[k]?.id === id ? out[k].path : '' }; }
  return out;
}
export async function siteFiles() { const s = await read('site'); const l = await read('sitePublished'); return [s, l].filter(Boolean).flatMap((x) => pictures(tidy(x)).map((p) => p.id)); }

let addressOf = async (id) => `/school/picture/${id}`;
export const useAddresses = (fn) => { addressOf = fn; };
async function show(s, publishedAt) {
  const repo = await schoolRepo(); const g = await github(); const known = new Map();
  for (const p of pictures(s)) if (p.id && !known.has(p.id)) known.set(p.id, Boolean(await one('SELECT id FROM files WHERE id = ?', [p.id])));
  const at = async (p) => { if (!p) return null; const url = p.id && known.get(p.id) ? await addressOf(p.id) : p.path && repo ? rawAddress(repo, g?.branch, p.path) : null; return url ? { ...p, url } : null; };
  const each = async (l) => (await Promise.all(l.map(at))).filter(Boolean);
  return { ...s, about: { ...s.about, photo: await at(s.about.photo) }, seal: await at(s.seal), cover: await at(s.cover), posts: await Promise.all(s.posts.map(async (p) => ({ ...p, image: await at(p.image) }))), events: await Promise.all(s.events.map(async (e) => ({ ...e, images: await each(e.images) }))), publishedAt: publishedAt || '' };
}
export async function publicSite() { const l = await live(); const s = await show(tidy(l || {}), l?.publishedAt); return { ...s, repo: await schoolRepo() }; }
export async function draftSite() {
  const l = await live(); const d = await draftNow(); const bare = (x) => JSON.stringify({ ...tidy(x || {}), posts: tidy(x || {}).posts.map((p) => ({ ...p, image: p.image?.id || p.image?.path })), events: tidy(x || {}).events.map((e) => ({ ...e, folder: '', images: e.images.map((i) => i.id || i.path) })), seal: tidy(x || {}).seal?.id, cover: tidy(x || {}).cover?.id, about: { ...tidy(x || {}).about, photo: tidy(x || {}).about.photo?.id } });
  return { ...(await show(d, l?.publishedAt)), changed: !l || bare(d) !== bare(l), publishedBy: l?.by || '' };
}
export async function publicPicture(id) { const l = await read('sitePublished'); return Boolean(l && pictures(tidy(l)).some((p) => p.id === id)); }

const OWNER_PARTS = ['about', 'links', 'theme', 'online', 'welcome'];
export async function saveDraft(user, part) {
  const wants = Object.keys(part || {}); if (user.role !== 'owner' && wants.some((k) => OWNER_PARTS.includes(k))) refuse(403, `Only ${OWNER_NAME} can change this part.`);
  const d = await draftNow(); const next = tidy({ ...d, ...Object.fromEntries(wants.filter((k) => [...OWNER_PARTS, 'posts', 'events'].includes(k)).map((k) => [k, part[k]])) });
  // Folder names and GitHub places belong to the server's side; the screens cannot change them.
  const places = new Map(pictures(d).filter((p) => p.id).map((p) => [p.id, p.path])); for (const p of pictures(next)) if (p.id && places.has(p.id)) p.path = places.get(p.id);
  for (const e of next.events) e.folder = d.events.find((x) => x.id === e.id)?.folder || '';
  await db.batch([setSetting('site', JSON.stringify({ ...next, editedAt: new Date().toISOString() }))], 'write');
  return draftSite();
}

const slug = (t) => clean(t).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'event';
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export async function publish(user) {
  const s = await draftNow(); const g = await github(); const publishedAt = new Date().toISOString(); const files = []; const paths = {};
  if (g) {
    const before = JSON.parse((await setting('sitePaths')) || '{}'); const folders = new Set(s.events.map((e) => e.folder).filter(Boolean));
    for (const e of s.events) if (!e.folder) { const want = `${e.date}-${slug(e.title)}`; let f = want; for (let i = 2; folders.has(f); i++) f = `${want}-${i}`; folders.add(f); e.folder = f; }
    const place = async (p, folder, name) => {
      if (!p) return;
      if (!p.id || before[p.id]) { p.path = before[p.id] || p.path; paths[p.id || p.path] = p.path; return; } // already on GitHub
      const f = await readFileRow(p.id); if (!f) return;
      p.path = `${folder}/${name}-${p.id.slice(0, 6)}.${EXT[f.mime] || 'jpg'}`; paths[p.id] = p.path; files.push({ path: p.path, content: f.data });
    };
    await place(s.seal, 'site', 'seal'); await place(s.cover, 'site', 'cover'); await place(s.about.photo, 'site', 'profile');
    for (const p of s.posts) await place(p.image, 'news', slug(p.title));
    for (const e of s.events) for (const [i, p] of e.images.entries()) await place(p, `events/${e.folder}`, `photo-${String(i + 1).padStart(2, '0')}`);
    const keep = new Set(Object.values(paths)); for (const old of Object.values(before)) if (!keep.has(old)) files.push({ path: old, content: null });
    const out = JSON.stringify({ kind: 'gbels-school-page', v: 1, publishedAt, by: user.name, ...s }, null, 1);
    await writeFiles([...files, { path: 'site/content.json', content: Buffer.from(out) }, ...(await accessFiles())], `School page published by ${user.name}`);
  }
  const done = JSON.stringify({ ...s, publishedAt, by: user.name }); const n = s.events.reduce((a, e) => a + e.images.length, 0);
  await db.batch([setSetting('site', JSON.stringify({ ...s, editedAt: publishedAt })), setSetting('sitePublished', done), ...(g ? [setSetting('sitePaths', JSON.stringify(paths))] : []),
    mailStatement('School page published', user.name, { News: String(s.posts.length), Events: String(s.events.length), 'Event photographs': String(n), Place: g ? `GitHub, ${g.repo}` : 'This website only' })], 'write');
  sendMail();
  return { ...(await draftSite()), github: Boolean(g), sent: files.filter((f) => f.content).length };
}

// On other phones: fetch the newest page from GitHub and remember it for when there is no internet.
export async function refreshSite() {
  if (!config.onDevice) return { changed: false };
  const c = await readRemote('site/content.json'); if (c?.kind !== 'gbels-school-page') return { changed: false };
  const old = await live(); const publishedAt = String(c.publishedAt || '').slice(0, 30); if (old && old.publishedAt >= publishedAt) return { changed: false };
  await db.batch([setSetting('siteCache', JSON.stringify({ ...tidy(c), publishedAt, by: clean(c.by).slice(0, 80) }))], 'write');
  return { changed: true };
}
