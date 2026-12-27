import { randomUUID } from 'node:crypto';
import { timePK } from '../public/js/shared.js';
import { config } from './config.js';
import { all, one, run, db, setting, setSetting } from './db.js';

// Every change is written to the "mail" table in the same step as the change itself, then sent.
// The mail service throws away anything sent before the mailbox is confirmed,
// so each message stays here until the service says it has accepted it.

export function mailStatement(change, by, details = {}) {
  const now = new Date().toISOString();
  const body = { Change: change, 'Changed by': by, ...Object.fromEntries(Object.entries(details).filter(([, v]) => v !== '' && v != null)), When: timePK(now) };
  const tail = details['G.R. number'] ? `, G.R. ${details['G.R. number']}` : '';
  return { sql: 'INSERT INTO mail (id, createdAt, subject, body) VALUES (?, ?, ?, ?)', args: [randomUUID(), now, `School register: ${change}${tail}`, JSON.stringify(body)] };
}
// A short message for someone else. The mail service sends it to the owner with a copy to that person.
export const userMessage = (to, name, subject, text) => ({ sql: 'INSERT INTO mail (id, createdAt, subject, body, toUser) VALUES (?, ?, ?, ?, ?)', args: [randomUUID(), new Date().toISOString(), subject, JSON.stringify({ Change: subject, For: name, Message: text }), to] });
export const studentLines = (s) => ({ Student: s.name, 'G.R. number': s.gr, Class: s.currentClass, Status: s.status });

async function post(m) {
  const page = `${config.publicUrl}/`; const content = JSON.parse(m.body);
  if (m.toUser) { content._cc = m.toUser; delete content.Change; }
  const r = await fetch(config.mailUrl, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    // The service ties its confirmation to this page address, so it must always be the same.
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Referer: page, Origin: config.publicUrl },
    body: JSON.stringify({ _subject: m.subject, _template: 'table', _captcha: 'false', ...content }),
  });
  const text = await r.text();
  let reply = {};
  try { reply = JSON.parse(text); } catch { /* the service answered with a web page */ }
  if (String(reply.success) === 'true') return { sent: true };
  if (/activat/i.test(reply.message || '')) return { activation: true };
  return { error: clip(reply.message || `The mail service answered ${r.status}.`) };
}
const clip = (s) => String(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);

let busy = null;
const PROBE_GAP = 12 * 3600e3;
export function sendMail({ force = false } = {}) {
  if (config.mailOff) return Promise.resolve();
  busy = (busy || Promise.resolve()).then(() => pump(force)).catch((e) => console.error('Mail:', e.message));
  return busy;
}
async function pump(force) {
  const waitingSince = Number(await setting('mailProbe')) || 0;
  const unconfirmed = (await setting('mailConfirmed')) !== '1';
  // Each try before the mailbox is confirmed can send another "Activate Form" email, so do not nag.
  if (!force && unconfirmed && waitingSince && Date.now() - waitingSince < PROBE_GAP) {
    await run(`UPDATE mail SET status = 'activation' WHERE status = 'queued'`);
    return;
  }
  for (let i = 0; i < 40; i++) {
    const m = await one(`SELECT * FROM mail WHERE status != 'sent' ORDER BY createdAt LIMIT 1`);
    if (!m) return;
    let out;
    try { out = await post(m); } catch (e) { out = { error: clip(e.name === 'TimeoutError' ? 'The mail service did not answer in time.' : 'The mail service could not be reached.') }; }
    if (out.sent) {
      await db.batch([{ sql: `UPDATE mail SET status = 'sent', sentAt = ?, error = '', attempts = attempts + 1 WHERE id = ?`, args: [new Date().toISOString(), m.id] }, setSetting('mailConfirmed', '1')], 'write');
      await new Promise((r) => setTimeout(r, config.mailUrl.includes('formsubmit.co') ? 1200 : 0));
      continue;
    }
    if (out.activation) {
      await db.batch([setSetting('mailConfirmed', '0'), setSetting('mailProbe', Date.now()), `UPDATE mail SET status = 'activation', error = '' WHERE status != 'sent'`], 'write');
      return;
    }
    await run(`UPDATE mail SET status = 'queued', error = ?, attempts = attempts + 1 WHERE id = ?`, [out.error, m.id]);
    return; // try again later, oldest first
  }
}
export async function mailLog(limit = 60) {
  const rows = await all('SELECT id, createdAt, subject, body, status, error, sentAt, toUser FROM mail ORDER BY createdAt DESC LIMIT ?', [limit]);
  const counts = Object.fromEntries((await all('SELECT status, COUNT(*) AS n FROM mail GROUP BY status')).map((r) => [r.status, Number(r.n)]));
  return { messages: rows.map((r) => ({ ...r, body: JSON.parse(r.body) })), counts, confirmed: (await setting('mailConfirmed')) === '1', off: config.mailOff };
}
