import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { config, ROOT } from './src/config.js';
import { setting } from './src/db.js';
import { sendFile, sweepFiles } from './src/files.js';
import { sendMail } from './src/mail.js';
import { announceSetup, whoIs } from './src/auth.js';
import { publicPicture } from './src/site.js';
import { answerFor, makeApi } from './src/api.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.secure ? 1 : false);

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https://raw.githubusercontent.com; style-src 'self' 'unsafe-inline'; object-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    ...(config.secure ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
  });
  next();
});

const picture = async (which, file) => {
  if (file) return `/school/picture/${file}`;
  const id = await setting(`${which}File`);
  if (id) return `/school/${which}?v=${id.slice(0, 8)}`;
  const ext = ['png', 'jpg', 'jpeg', 'webp', 'svg'].find((e) => existsSync(path.join(ROOT, 'public/school', `${which}.${e}`)));
  return ext ? `/school/${which}.${ext}` : null;
};
app.use('/api', makeApi(express, picture));
app.get('/school/picture/:id', async (req, res) => ((await publicPicture(req.params.id)) || (await whoIs(req)) ? sendFile(res, req.params.id, { cache: 'public, max-age=31536000, immutable' }) : res.sendStatus(404)));
app.get('/school/:which', async (req, res, next) => {
  if (!['seal', 'courtyard'].includes(req.params.which)) return next();
  const id = await setting(`${req.params.which}File`);
  return id ? sendFile(res, id, { cache: 'public, max-age=31536000, immutable' }) : res.sendStatus(404);
});
app.use('/fonts', express.static(path.join(ROOT, 'public/fonts'), { maxAge: '1y', immutable: true }));
app.use(express.static(path.join(ROOT, 'public'), { index: false, cacheControl: true, maxAge: 0 }));
app.get(/^\/(?!.*\.[a-z0-9]{2,5}$).*/, (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(ROOT, 'public/index.html')));

app.use((err, _req, res, _next) => { const [status, body] = answerFor(err); res.status(status).json(body); });

const server = app.listen(config.port, async () => {
  console.log(`Register running at ${config.publicUrl}`);
  if (config.onFreeDisk) console.warn('\nWARNING: this host clears its disk when it restarts. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN before entering real students.\n');
  await announceSetup();
  sweepFiles().catch((e) => console.error('Sweep:', e.message));
  sendMail();
});
setInterval(() => sendMail(), 10 * 60e3).unref();
setInterval(() => sweepFiles().catch((e) => console.error('Sweep:', e.message)), 6 * 3600e3).unref();
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
