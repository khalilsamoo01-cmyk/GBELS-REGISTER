// Opens the single page in Chrome and passes every test request to the register inside it.
import http from 'node:http';
import { readFileSync } from 'node:fs';
const { chromium } = (await import(process.env.PLAYWRIGHT || 'playwright')).default;
const html = readFileSync(new URL('../dist/test.html', import.meta.url));
const site = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end(q.url === '/' ? html : ''); }).listen(Number(process.env.PORT) + 5);
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage(); page.on('pageerror', (e) => console.error('page:', e.message));
await page.addInitScript((o) => { window.GBELS_TEST = o; }, { mailUrl: process.env.MAIL_URL, githubApi: process.env.GITHUB_API, githubRaw: process.env.GITHUB_RAW });
await page.goto(`http://localhost:${Number(process.env.PORT) + 5}/`); await page.waitForFunction(() => window.REGISTER);
const server = http.createServer(async (q, r) => {
  const parts = []; for await (const d of q) parts.push(d);
  const out = await page.evaluate(async ({ method, url, headers, b64 }) => {
    const bytes = b64 ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : undefined;
    const o = await window.REGISTER.answer({ method, url: url.replace(/^\/api/, ''), headers, bytes }); let s = ''; const body = new Uint8Array(o.body); for (let i = 0; i < body.length; i += 32768) s += String.fromCharCode(...body.subarray(i, i + 32768));
    return { ...o, body: btoa(s) };
  }, { method: q.method, url: q.url, headers: q.headers, b64: Buffer.concat(parts).toString('base64') });
  if (out.cookie) r.setHeader('Set-Cookie', `${out.cookie.name}=${out.cookie.value}; Path=/`);
  r.writeHead(out.status, out.headers); r.end(Buffer.from(out.body, 'base64'));
});
server.listen(Number(process.env.PORT));
process.on('SIGTERM', async () => { site.close(); server.close(); await browser.close(); process.exit(0); });
