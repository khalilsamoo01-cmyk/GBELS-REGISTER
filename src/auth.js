import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { all, db, one, run, setting, setSetting } from './db.js';
import { config, OWNER_EMAIL, OWNER_NAME } from './config.js';
import { mailStatement, sendMail, userMessage } from './mail.js';
import { ownsRepo, publishAccess, remoteAllows, schoolAddress } from './github.js';
import { SCHOOL, clean, digits } from '../public/js/shared.js';
import { refuse } from './errors.js';

const scrypt = promisify(scryptCb);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const COOKIE = 'gbels_register';
const emailOf = (v) => String(v ?? '').trim().toLowerCase();

async function hashPassword(pw) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await scrypt(pw, salt, 64)).toString('hex')}`; }
async function samePassword(pw, stored) { const [salt, key] = stored.split(':'); return timingSafeEqual(await scrypt(pw, Buffer.from(salt, 'hex'), 64), Buffer.from(key, 'hex')); }
const DUMMY = await hashPassword(randomUUID());
function checkPassword(pw) { if (typeof pw !== 'string' || pw.length < 8) refuse(400, 'The password must have at least 8 letters or numbers.', { errors: { password: 'Use at least 8 letters or numbers.' } }); if (pw.length > 200) refuse(400, 'The password is too long.'); }

/* ---------- slowing down guesses ---------- */
const tries = new Map();
export function allowed(key, max, minutes) {
  const now = Date.now(); const list = (tries.get(key) || []).filter((t) => now - t < minutes * 60e3);
  if (tries.size > 5000) tries.clear();
  tries.set(key, list);
  if (list.length >= max) return false;
  list.push(now); return true;
}
const forgive = (key) => tries.delete(key);

/* ---------- owner account: only with the setup code ---------- */
let printed = '';
export const ownerExists = async () => Boolean(await one(`SELECT id FROM users WHERE role = 'owner'`));
export async function announceSetup() {
  if (await ownerExists()) return;
  if (!config.setupCode) printed = randomBytes(5).toString('hex');
  console.log(`\nThe owner account is not made yet.\nOpen ${config.publicUrl}/owner-setup and use ${config.setupCode ? 'the OWNER_SETUP_CODE from your settings' : `this setup code: ${printed}`}\n`);
}
export async function setupOwner(req, { code, password, token }) {
  if (!allowed(`setup:${req.ip}`, 6, 30)) refuse(429, 'Too many tries. Wait half an hour and try again.');
  if (config.onDevice) return setupOnDevice(code, password, token);
  const expected = config.setupCode || printed;
  const given = String(code ?? '').trim();
  const used = await setting('usedSetupCode');
  if (!expected || sha(given) !== sha(expected)) refuse(403, 'The setup code is not right.', { errors: { code: 'This is not the setup code.' } });
  const exists = await one(`SELECT id FROM users WHERE role = 'owner'`);
  if (exists && used === sha(expected)) refuse(403, 'This setup code was already used. To set a new password, put a new OWNER_SETUP_CODE in the hosting settings first.');
  checkPassword(password);
  const pass = await hashPassword(password); const now = new Date().toISOString();
  await db.batch([
    exists ? { sql: `UPDATE users SET pass = ?, status = 'active' WHERE id = ?`, args: [pass, exists.id] }
      : { sql: `INSERT INTO users (id, email, name, role, pass, createdAt) VALUES (?, ?, ?, 'owner', ?, ?)`, args: [randomUUID(), OWNER_EMAIL, OWNER_NAME, pass, now] },
    ...(exists ? [{ sql: 'DELETE FROM sessions WHERE userId = ?', args: [exists.id] }] : []),
    setSetting('usedSetupCode', sha(expected)),
    mailStatement(exists ? 'Owner password was set again' : 'Owner account made', OWNER_NAME),
  ], 'write');
  sendMail();
}

// On a phone or a single page there are no hosting settings. The first person to open an empty register makes
// the account and is shown a recovery code. Only that code can set a new password later.
async function setupOnDevice(code, password, token) {
  const exists = await one(`SELECT id FROM users WHERE role = 'owner'`);
  // When the app already belongs to a school page, only someone who can change that page may start an office here.
  if (!exists) await ownsRepo(token);
  if (exists && sha(String(code ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')) !== (await setting('recovery'))) refuse(403, 'The recovery code is not right.', { errors: { code: 'This is not the recovery code.' } });
  checkPassword(password);
  const raw = randomBytes(6).toString('hex'); const pass = await hashPassword(password);
  await db.batch([
    exists ? { sql: `UPDATE users SET pass = ?, status = 'active' WHERE id = ?`, args: [pass, exists.id] }
      : { sql: `INSERT INTO users (id, email, name, role, pass, createdAt) VALUES (?, ?, ?, 'owner', ?, ?)`, args: [randomUUID(), OWNER_EMAIL, OWNER_NAME, pass, new Date().toISOString()] },
    ...(exists ? [{ sql: 'DELETE FROM sessions WHERE userId = ?', args: [exists.id] }] : []),
    setSetting('recovery', sha(raw)), mailStatement(exists ? 'Owner password was set again' : 'Owner account made', OWNER_NAME),
  ], 'write');
  sendMail();
  return { recovery: raw.replace(/(.{4})(?=.)/g, '$1-') };
}

/* ---------- signing in ---------- */
export async function signIn(req, res, { email, password, keep }) {
  const key = `in:${emailOf(email)}:${req.ip}`;
  if (!allowed(key, 8, 15) || !allowed(`in:${req.ip}`, 60, 15)) refuse(429, 'Too many tries. Wait 15 minutes and try again.');
  const u = await one('SELECT * FROM users WHERE email = ?', [emailOf(email)]);
  const ok = await samePassword(String(password ?? ''), u?.pass || DUMMY);
  if (!u || !ok || u.status === 'invited') refuse(401, 'The email or the password is not right.');
  forgive(key);
  if (config.onDevice && u.role !== 'owner') await askSchoolPage(u);
  if (u.status === 'pending') refuse(403, `${OWNER_NAME} has not approved this account yet. You will get a message when he does.`, { waiting: true });
  if (u.status === 'declined') refuse(403, `${OWNER_NAME} did not approve this account. Speak to him at the school.`);
  const token = randomBytes(32).toString('hex'); const life = keep ? 30 * 864e5 : 12 * 36e5;
  await run('INSERT INTO sessions (token, userId, expiresAt) VALUES (?, ?, ?)', [sha(token), u.id, new Date(Date.now() + life).toISOString()]);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.secure, path: '/', ...(keep ? { maxAge: life } : {}) });
  return publicUser(u);
}
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, closed: u.status !== 'active' });
const tokenOf = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
export async function whoIs(req) {
  const t = tokenOf(req); if (!t) return null;
  const u = await one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.userId WHERE s.token = ? AND s.expiresAt > ?', [sha(t), new Date().toISOString()]);
  return u ? publicUser(u) : null;
}
export async function signOut(req, res) { const t = tokenOf(req); if (t) await run('DELETE FROM sessions WHERE token = ?', [sha(t)]); res.clearCookie(COOKIE, { path: '/' }); }

export const office = async (req, _res, next) => {
  const u = await whoIs(req);
  if (!u) refuse(401, 'Please sign in.');
  if (u.closed) refuse(403, 'The register is closed for this account.', { closed: true });
  req.user = u; next();
};
export const ownerOnly = (req, _res, next) => { if (req.user.role !== 'owner') refuse(403, `Only ${OWNER_NAME} can do this.`); next(); };

// On another phone the answer comes from the list that the owner publishes on the school page.
async function askSchoolPage(u) {
  const allows = await remoteAllows(u.email); if (allows === null) return;
  const next = allows && u.status === 'pending' ? 'active' : !allows && u.status === 'active' && u.code === 'list' ? 'removed' : null;
  if (next) { await run('UPDATE users SET status = ?, code = ? WHERE id = ?', [next, 'list', u.id]); u.status = next; }
}

/* ---------- asking for an account: nobody gets in before the owner approves ---------- */
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => { const b = randomBytes(8); let s = ''; for (const x of b) s += letters[x % letters.length]; return `${s.slice(0, 4)}-${s.slice(4)}`; };
const plainCode = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const personOf = ({ name, email, phone }) => {
  const errors = {}; const p = { name: clean(name).slice(0, 80), email: emailOf(email).slice(0, 160), phone: clean(phone).slice(0, 40) };
  if (!p.name) errors.name = 'Write the name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) errors.email = 'This does not look like an email address.';
  if (p.phone && digits(p.phone).length < 7) errors.phone = 'Write the full number, for example 0300 1234567.';
  if (Object.keys(errors).length) refuse(400, 'Some boxes need fixing.', { errors });
  return p;
};
export async function signUp(req, body) {
  if (!allowed(`up:${req.ip}`, 10, 60) || !allowed('up:all', 100, 60 * 24)) refuse(429, 'Too many tries. Wait an hour and try again.');
  const p = personOf(body); checkPassword(body.password);
  const old = await one('SELECT * FROM users WHERE email = ?', [p.email]);
  if (old?.status === 'active') refuse(409, 'This email already has an account. Sign in with it.', { errors: { email: 'This email already has an account.' } });
  const pass = await hashPassword(body.password); const now = new Date().toISOString();
  if (old?.status === 'invited' && plainCode(body.code)) {
    if (sha(plainCode(body.code)) !== old.code) refuse(400, 'The code is not right. Leave it blank to ask for approval instead.', { errors: { code: 'This is not the code from the message.' } });
    await db.batch([{ sql: `UPDATE users SET name = ?, phone = ?, pass = ?, status = 'active', code = '' WHERE id = ?`, args: [p.name, p.phone || old.phone, pass, old.id] }, mailStatement('Administrator made his password', p.name, { Administrator: p.name, Email: p.email })], 'write');
    sendMail(); return { active: true };
  }
  if (old?.status === 'pending') return { waiting: true, again: true };
  await db.batch([
    old ? { sql: `UPDATE users SET name = ?, phone = ?, pass = ?, status = 'pending' WHERE id = ?`, args: [p.name, p.phone, pass, old.id] }
      : { sql: `INSERT INTO users (id, email, name, phone, role, pass, status, createdAt) VALUES (?, ?, ?, ?, 'admin', ?, 'pending', ?)`, args: [randomUUID(), p.email, p.name, p.phone, pass, now] },
    mailStatement('New account is waiting for your approval', p.name, { Name: p.name, Email: p.email, 'Contact number': p.phone, 'What to do': config.onDevice && !(await ownerExists()) ? 'Open Administrators in your app and allow this email.' : 'Open Administrators and press Approve.' }),
  ], 'write');
  sendMail(); return { waiting: true };
}

/* ---------- administrators ---------- */
export const listAdmins = async () => (await all(`SELECT id, email, name, phone, role, status, createdAt FROM users WHERE status != 'declined' ORDER BY role = 'owner' DESC, name`));
export const pendingCount = async () => Number((await one(`SELECT COUNT(*) AS n FROM users WHERE status = 'pending'`)).n);
const activeText = (u, where) => `Assalam-o-Alaikum ${u.name}. Your account for the register of ${SCHOOL.short} is active now. ${where ? `Open ${where} or the school app` : 'Open the school app'} and sign in with ${u.email} and the password you chose.`;
const invitedText = (u, code, where) => `Assalam-o-Alaikum ${u.name}. ${OWNER_NAME} has allowed you to open the register of ${SCHOOL.short}. ${where ? `Open ${where} or the school app` : 'Open the school app'}${code ? ',' : ''} ${code ? `press Create account, and use the email ${u.email} and this code: ${code}. You choose your own password.` : `and sign in with ${u.email}. If you have not made an account yet, press Create account first and choose your own password.`}`;
const told = async (u, text, extra = {}) => ({ person: { name: u.name, email: u.email, phone: u.phone || '' }, message: text, list: await publishAccess(), ...extra });

export async function addAdmin(by, body) {
  const p = personOf(body); const withPassword = Boolean(body.password); if (withPassword) checkPassword(body.password);
  const old = await one('SELECT * FROM users WHERE email = ?', [p.email]);
  if (old?.status === 'active') refuse(409, 'This email is already allowed.', { errors: { email: 'This email is already on the list.' } });
  if (old?.status === 'pending' && !withPassword) return approve(by, old.id);
  const code = withPassword || config.onDevice ? '' : newCode(); const pass = await hashPassword(withPassword ? body.password : randomUUID()); const status = withPassword ? 'active' : 'invited';
  const where = await schoolAddress(); const u = { ...p, phone: p.phone || old?.phone || '' }; const text = withPassword ? `Assalam-o-Alaikum ${u.name}. Your account for the register of ${SCHOOL.short} is active now. Sign in with ${u.email}. ${OWNER_NAME} will tell you the password himself.` : invitedText(u, code, where);
  await db.batch([
    old ? { sql: `UPDATE users SET name = ?, phone = ?, pass = ?, status = ?, code = ? WHERE id = ?`, args: [u.name, u.phone, pass, status, code ? sha(plainCode(code)) : '', old.id] }
      : { sql: `INSERT INTO users (id, email, name, phone, role, pass, status, code, createdAt) VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?)`, args: [randomUUID(), u.email, u.name, u.phone, pass, status, code ? sha(plainCode(code)) : '', new Date().toISOString()] },
    mailStatement('Administrator added', by.name, { Administrator: u.name, Email: u.email }), userMessage(u.email, u.name, withPassword ? 'Your school register account is active' : 'You are allowed to open the school register', text),
  ], 'write');
  sendMail(); return told(u, text, { code });
}
const adminById = async (id) => (await one(`SELECT * FROM users WHERE id = ? AND role = 'admin'`, [id])) || refuse(404, 'This person is not on the list.');
export async function approve(by, id) {
  const u = await adminById(id); if (u.status !== 'pending') refuse(409, 'This request was already handled.');
  const text = activeText(u, await schoolAddress());
  await db.batch([{ sql: `UPDATE users SET status = 'active', code = '' WHERE id = ?`, args: [id] }, mailStatement('Administrator approved', by.name, { Administrator: u.name, Email: u.email }), userMessage(u.email, u.name, 'Your school register account is active', text)], 'write');
  sendMail(); return told(u, text);
}
export async function declineAccount(by, id) {
  const u = await adminById(id); if (u.status !== 'pending') refuse(409, 'This request was already handled.');
  await db.batch([{ sql: `UPDATE users SET status = 'declined' WHERE id = ?`, args: [id] }, mailStatement('Account request declined', by.name, { Name: u.name, Email: u.email })], 'write'); sendMail();
}
export async function removeAdmin(by, id) {
  const u = await adminById(id);
  await db.batch([{ sql: `UPDATE users SET status = 'removed', code = '' WHERE id = ?`, args: [id] }, mailStatement('Administrator removed', by.name, { Administrator: u.name, Email: u.email })], 'write');
  sendMail(); return { list: await publishAccess() };
}
export async function setAdminPassword(by, id, password) {
  const u = await adminById(id); checkPassword(password);
  await db.batch([{ sql: `UPDATE users SET pass = ?, status = CASE status WHEN 'invited' THEN 'active' ELSE status END WHERE id = ?`, args: [await hashPassword(password), id] }, { sql: 'DELETE FROM sessions WHERE userId = ?', args: [id] },
    mailStatement('Administrator password changed', by.name, { Administrator: u.name, Email: u.email })], 'write');
  sendMail();
}
export async function changeOwnPassword(req, { current, password }) {
  if (!allowed(`pw:${req.user.id}`, 8, 15)) refuse(429, 'Too many tries. Wait 15 minutes and try again.');
  const u = await one('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!(await samePassword(String(current ?? ''), u.pass))) refuse(400, 'The old password is not right.', { errors: { current: 'This is not the old password.' } });
  checkPassword(password);
  await db.batch([{ sql: 'UPDATE users SET pass = ? WHERE id = ?', args: [await hashPassword(password), u.id] }, { sql: 'DELETE FROM sessions WHERE userId = ? AND token != ?', args: [u.id, sha(tokenOf(req))] },
    mailStatement('Owner password changed', u.name)], 'write');
  sendMail();
}
