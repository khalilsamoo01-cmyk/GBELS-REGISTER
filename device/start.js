import { Buffer } from 'buffer';
import './style.js';
globalThis.Buffer ??= Buffer;

// Two open copies would write over each other, so only one page may hold the register.
const alone = !navigator.locks ? true : await new Promise((ok) => { navigator.locks.request('gbels-register', { ifAvailable: true }, (lock) => { ok(Boolean(lock)); return lock ? new Promise(() => {}) : undefined; }).catch(() => ok(true)); });
if (!alone) {
  document.querySelector('#app').innerHTML = '<div class="empty"><h1>The register is already open</h1><p>It is open in another tab or window. Close that one, then open this page again.</p></div>';
} else {
  const [{ makeApi, answerFor }, { web, reply }, { setting }, { readFileRow, sweepFiles }, { sendMail }, { canKeep }] = await Promise.all([import('../src/api.js'), import('./web.js'), import('../src/db.js'), import('../src/files.js'), import('../src/mail.js'), import('./driver.js')]);
  const urls = new Map();
  const fileUrl = async (id) => { if (!urls.has(id)) { const f = await readFileRow(id); if (!f) return null; urls.set(id, URL.createObjectURL(new Blob([f.data], { type: f.mime }))); } return urls.get(id); };
  const { publicSite, useAddresses } = await import('../src/site.js'); useAddresses(fileUrl);
  const api = makeApi(web, async (which, file) => { const id = file || (await setting(`${which}File`)); if (id) return fileUrl(id); const s = await publicSite(); return (which === 'seal' ? s.seal : s.cover)?.url || null; });

  const answer = async ({ method, url, headers = {}, bytes, ip = 'phone' }) => {
    const u = new URL(url, 'http://register'); const res = reply();
    const req = { method, path: u.pathname, query: Object.fromEntries(u.searchParams), headers, bytes, ip };
    try { await api.handle(req, res); } catch (e) { const [status, body] = answerFor(e instanceof SyntaxError ? Object.assign(e, { type: 'entity.parse.failed' }) : e); res.status(status).json(body); }
    return res.out;
  };
  const NAME = 'gbels_register'; const jar = { get: () => { try { return sessionStorage.getItem(NAME) || localStorage.getItem(NAME) || jar.v || ''; } catch { return jar.v || ''; } }, set(c) { jar.v = c.value; try { sessionStorage.removeItem(NAME); localStorage.removeItem(NAME); if (c.value) (c.keep ? localStorage : sessionStorage).setItem(NAME, c.value); } catch { /* kept in memory */ } } };
  window.REGISTER = {
    onDevice: true, canKeep, fileUrl, answer,
    async fetch(path, { method = 'GET', headers = {}, body } = {}) {
      const bytes = body === undefined ? undefined : typeof body === 'string' ? new TextEncoder().encode(body) : new Uint8Array(await new Response(body).arrayBuffer());
      const out = await answer({ method, url: path, bytes, headers: { ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])), cookie: `${NAME}=${jar.get()}` } });
      if (out.cookie) jar.set(out.cookie);
      return new Response(out.body, { status: out.status, headers: out.headers });
    },
  };
  navigator.storage?.persist?.().catch(() => {});
  await (await import('../public/js/app.js')).start();
  sweepFiles().catch((e) => console.error('Sweep:', e.message)); sendMail();
  addEventListener('online', () => sendMail()); setInterval(() => sendMail(), 10 * 60e3);
}
