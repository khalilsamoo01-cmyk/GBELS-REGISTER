// A very small stand-in for the web server, so the same list of addresses answers inside the page.
import { Buffer } from 'buffer';
const find = (pattern, url) => {
  const keys = []; const m = url.match(new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`));
  return m && Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
};
export const web = {
  json: () => (req, _res, next) => { req.body = req.bytes?.length ? JSON.parse(new TextDecoder().decode(req.bytes)) : {}; next(); },
  raw: () => (req, _res, next) => { req.body = Buffer.from(req.bytes || []); next(); },
  Router() {
    const layers = []; const add = (method) => (path, ...fns) => layers.push({ method, path, fns });
    return {
      use: (...fns) => layers.push({ fns }), get: add('GET'), post: add('POST'), put: add('PUT'),
      async handle(req, res) {
        for (const l of layers) {
          if (l.method && l.method !== req.method) continue;
          const params = l.path ? find(l.path, req.path) : {}; if (!params) continue;
          req.params = params;
          for (const fn of l.fns) {
            const on = await new Promise((go, stop) => { Promise.resolve().then(() => fn(req, res, (e) => (e ? stop(e) : go(true)))).then(() => go(false), stop); });
            if (!on) return;
          }
        }
      },
    };
  },
};
export function reply() {
  const out = { status: 200, headers: {}, cookie: null, body: '' };
  const res = {
    out,
    status(c) { out.status = c; return res; }, set(k, v) { if (typeof k === 'object') for (const [a, b] of Object.entries(k)) out.headers[a.toLowerCase()] = b; else out.headers[k.toLowerCase()] = v; return res; },
    json(b) { out.headers['content-type'] = 'application/json'; out.body = new TextEncoder().encode(JSON.stringify(b)); return res; }, send(b) { out.body = b; return res; },
    cookie(n, v, o) { out.cookie = { name: n, value: v, keep: Boolean(o?.maxAge) }; return res; }, clearCookie(n) { out.cookie = { name: n, value: '' }; return res; },
  };
  return res;
}
