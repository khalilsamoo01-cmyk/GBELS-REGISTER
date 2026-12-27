import { randomUUID } from 'node:crypto';
import { MAX_DOC_BYTES } from '../public/js/shared.js';
import { all, one, run } from './db.js';
import { refuse } from './errors.js';

const sniff = (b) => {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  return null;
};

// Takes base64 from the browser. The type is read from the file itself, never from its name.
export function prepareFile(base64, { pdf = false, max = MAX_DOC_BYTES, what = 'file' } = {}) {
  if (!base64) return null;
  const data = Buffer.from(String(base64).replace(/^data:[^,]*,/, ''), 'base64');
  if (data.length > max) refuse(400, `The ${what} is too big. It must be under ${(max / 1048576).toFixed(1).replace('.0', '')} MB.`);
  const mime = sniff(data);
  if (!mime || (mime === 'application/pdf' && !pdf)) refuse(400, pdf ? `The ${what} must be a photo or a PDF.` : `The ${what} must be a photo.`);
  const id = randomUUID();
  return { id, statement: { sql: 'INSERT INTO files (id, mime, size, data, createdAt) VALUES (?, ?, ?, ?, ?)', args: [id, mime, data.length, new Uint8Array(data), new Date().toISOString()] } };
}

export async function readFileRow(id) {
  const f = await one('SELECT mime, size, data FROM files WHERE id = ?', [String(id)]);
  return f ? { mime: f.mime, data: Buffer.from(f.data) } : null;
}

export async function sendFile(res, id, { cache = 'private, max-age=86400', name } = {}) {
  const f = await readFileRow(id);
  if (!f) return res.status(404).json({ error: 'This file is not here any more.' });
  res.set({ 'Content-Type': f.mime, 'Cache-Control': cache, 'Content-Disposition': `inline${name ? `; filename="${name}"` : ''}` });
  return res.send(f.data);
}

// Clears files that no student, waiting form, backup or school picture points to any more.
export async function sweepFiles(now = Date.now()) {
  const dayAgo = new Date(now - 864e5).toISOString();
  await run(`DELETE FROM waiting WHERE status = 'declined' AND handledAt < ?`, [new Date(now - 30 * 864e5).toISOString()]);
  await run(`DELETE FROM imports WHERE createdAt < ?`, [dayAgo]);
  await run(`DELETE FROM sessions WHERE expiresAt < ?`, [new Date(now).toISOString()]);
  const old = await all('SELECT id FROM files WHERE createdAt < ?', [dayAgo]);
  if (!old.length) return 0;
  const used = new Set();
  for (const r of await all('SELECT photoId, docId FROM students UNION ALL SELECT photoId, docId FROM waiting')) { used.add(r.photoId); used.add(r.docId); }
  for (const r of await all('SELECT fileIds FROM backups')) for (const id of JSON.parse(r.fileIds)) used.add(id);
  for (const r of await all(`SELECT value FROM settings WHERE key IN ('sealFile', 'courtyardFile')`)) used.add(r.value);
  for (const id of await (await import('./site.js')).siteFiles()) used.add(id);
  let n = 0;
  for (const { id } of old) if (!used.has(id)) { await run('DELETE FROM files WHERE id = ?', [id]); n++; }
  return n;
}
