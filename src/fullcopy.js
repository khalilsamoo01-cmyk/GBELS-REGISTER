import JSZip from 'jszip';
import { all, run, setSetting } from './db.js';
import { readFileRow } from './files.js';
import { change, insert, load } from './register.js';
import { mailStatement } from './mail.js';
import { refuse } from './errors.js';
import { siteFiles } from './site.js';

// One file that holds the whole register. It moves the register to another phone or to the website.
// Accounts and passwords are not in it.
const KEEP = ['site', 'sitePublished', 'sitePaths', 'schoolRepo', 'nextSerial', 'nextForm', 'lastPromotion', 'sealFile', 'courtyardFile'];

export async function makeFullCopy() {
  const { students } = await load(); const waiting = await all(`SELECT * FROM waiting WHERE status = 'waiting'`);
  const settings = Object.fromEntries((await all('SELECT key, value FROM settings')).filter((r) => KEEP.includes(r.key)).map((r) => [r.key, r.value]));
  const zip = new JSZip(); const files = {};
  for (const id of new Set([...students, ...waiting].flatMap((s) => [s.photoId, s.docId]).concat(settings.sealFile, settings.courtyardFile, await siteFiles()).filter(Boolean))) {
    const f = await readFileRow(id); if (!f) continue;
    files[id] = f.mime; zip.file(`files/${id}`, f.data);
  }
  zip.file('register.json', JSON.stringify({ kind: 'gbels-register', made: new Date().toISOString(), students, waiting, settings, files }), { compression: 'DEFLATE' });
  const data = Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'STORE' }));
  const s = setSetting('lastFullCopy', new Date().toISOString()); await run(s.sql, s.args);
  return data;
}

export async function openFullCopy(user, data) {
  let copy; let zip;
  try { zip = await JSZip.loadAsync(data); copy = JSON.parse(await zip.file('register.json').async('string')); } catch { copy = null; }
  if (copy?.kind !== 'gbels-register' || !Array.isArray(copy.students)) refuse(400, 'This is not a full copy of the register. Choose the file named “GBELS full copy”.');
  const now = new Date().toISOString();
  // Pictures first. If anything stops here, the register has not been touched.
  for (const [id, mime] of Object.entries(copy.files)) {
    const f = zip.file(`files/${id}`); if (!f || !/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(mime)) continue;
    const bytes = await f.async('uint8array');
    await run('INSERT OR IGNORE INTO files (id, mime, size, data, createdAt) VALUES (?, ?, ?, ?, ?)', [id, mime, bytes.length, bytes, now]);
  }
  return change(user, async (reg) => ({
    reason: `Before opening the full copy of ${String(copy.made).slice(0, 10).split('-').reverse().join('-')}`,
    statements: ['DELETE FROM students', ...copy.students.map(insert), 'DELETE FROM waiting',
      ...copy.waiting.map((w) => ({ sql: 'INSERT INTO waiting (id, no, kind, status, data, photoId, docId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', args: [w.id, Number(w.no), w.kind, 'waiting', w.data, w.photoId ?? null, w.docId ?? null, w.createdAt] })),
      ...Object.entries(copy.settings).filter(([k]) => KEEP.includes(k)).map(([k, v]) => setSetting(k, v))],
    nextSerial: Number(copy.settings.nextSerial) || 1,
    mail: mailStatement('Register opened from a full copy', user.name, { 'Students now': String(copy.students.length), 'Students before': String(reg.students.length) }),
    result: { count: copy.students.length, waiting: copy.waiting.length },
  }));
}
