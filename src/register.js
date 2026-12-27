import { randomUUID } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { CLASSES, FIELD, FIELDS, checkStudent, classNo, digits, dupKey, fold, formatDate, grKey, missingPapers, parseDate, parseSession, readField, sessionFor, showValue, todayPK, warningsFor } from '../public/js/shared.js';
import { all, db, one, setting, setSetting } from './db.js';
import { config } from './config.js';
import { mailStatement, sendMail, studentLines } from './mail.js';
import { prepareFile } from './files.js';
import { refuse } from './errors.js';

const KEEP_BACKUPS = 20;
const COLS = ['id', 'serial', 'grKey', ...FIELDS.map((f) => f.key), 'photoId', 'docId', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'];
const quoted = COLS.map((c) => `"${c}"`).join(', ');

/* ---------- the live register, kept in memory and checked against its version number ---------- */
let cache = { version: -1, students: [], byId: new Map() };
const searchText = (s) => [s.name, s.nameLocal, s.father, s.gr].map(fold).join(' | ') + ` | ${s.bform} | ${s.cnic}`;
export async function load() {
  const version = Number(await setting('version'));
  if (version === cache.version) return cache;
  const students = (await all(`SELECT ${quoted} FROM students ORDER BY serial`)).map((s) => ({ ...s, serial: Number(s.serial) }));
  for (const s of students) Object.defineProperty(s, 'search', { value: searchText(s), enumerable: false });
  cache = { version, students, byId: new Map(students.map((s) => [s.id, s])) };
  return cache;
}

/* ---------- every change goes through here: one at a time, copy first, all or nothing ---------- */
let line = Promise.resolve();
const oneAtATime = (fn) => { const next = line.then(fn, fn); line = next.catch(() => {}); return next; };

export function change(user, work) {
  return oneAtATime(async () => {
    const reg = await load();
    const taken = new Set(reg.students.map((s) => s.serial));
    let next = reg.students.length ? Math.max(Number(await setting('nextSerial')) || 1, ...reg.students.slice(-1).map((s) => s.serial + 1)) : 1;
    const nextSerial = () => { while (taken.has(next)) next++; taken.add(next); return next++; };
    const plan = await work(reg, { nextSerial });
    if (!plan.statements?.length) return plan.result;
    const now = new Date().toISOString();
    const copy = gzipSync(JSON.stringify(reg.students));
    const fileIds = [...new Set(reg.students.flatMap((s) => [s.photoId, s.docId]).filter(Boolean))];
    await db.batch([
      { sql: 'INSERT INTO backups (id, createdAt, by, reason, count, fileIds, data) VALUES (?, ?, ?, ?, ?, ?, ?)', args: [randomUUID(), now, user.name, plan.reason, reg.students.length, JSON.stringify(fileIds), new Uint8Array(copy)] },
      `DELETE FROM backups WHERE id NOT IN (SELECT id FROM backups ORDER BY createdAt DESC, rowid DESC LIMIT ${KEEP_BACKUPS})`,
      ...plan.statements,
      setSetting('nextSerial', plan.nextSerial ?? next),
      `UPDATE settings SET value = CAST(value AS INTEGER) + 1 WHERE key = 'version'`,
      ...(plan.mail ? [plan.mail] : []),
    ], 'write');
    await load();
    sendMail();
    return plan.result;
  });
}

export const insert = (s) => ({ sql: `INSERT INTO students (${quoted}) VALUES (${COLS.map(() => '?').join(', ')})`, args: COLS.map((c) => s[c] ?? (c === 'photoId' || c === 'docId' ? null : '')) });
const UPDATE = COLS.filter((c) => !['id', 'serial', 'createdAt', 'createdBy'].includes(c));
const update = (s) => ({ sql: `UPDATE students SET ${UPDATE.map((c) => `"${c}" = ?`).join(', ')} WHERE id = ?`, args: [...UPDATE.map((c) => s[c] ?? (c === 'photoId' || c === 'docId' ? null : '')), s.id] });
const fresh = (user, value, serial) => { const now = new Date().toISOString(); return { ...value, id: randomUUID(), serial, grKey: grKey(value.gr), photoId: null, docId: null, createdAt: now, createdBy: user.name, updatedAt: now, updatedBy: user.name }; };
const touched = (user, s) => ({ ...s, grKey: grKey(s.gr), updatedAt: new Date().toISOString(), updatedBy: user.name });

const brief = (s) => ({ id: s.id, serial: s.serial, gr: s.gr, name: s.name, nameLocal: s.nameLocal, father: s.father, gender: s.gender, dob: s.dob, currentClass: s.currentClass, admittedClass: s.admittedClass, section: s.section, status: s.status, contact: s.contact, admissionDate: s.admissionDate, leavingDate: s.leavingDate, entryType: s.entryType, photoId: s.photoId, updatedAt: s.updatedAt, updatedBy: s.updatedBy });
const find = (reg, id) => reg.byId.get(String(id)) || refuse(404, 'This student is not on the register.');

function guard(reg, s, { selfId, keepBoth }) {
  const sameGr = reg.students.find((x) => x.grKey === grKey(s.gr) && x.id !== selfId);
  if (sameGr) refuse(409, `G.R. number ${s.gr} already belongs to ${sameGr.name}.`, { errors: { gr: `Already used by ${sameGr.name}, ${childLine(sameGr)}.` } });
  if (keepBoth) return;
  const before = selfId && reg.byId.get(selfId);
  if (before && dupKey(before) === dupKey(s)) return;
  const same = reg.students.filter((x) => x.id !== selfId && dupKey(x) === dupKey(s));
  if (same.length) refuse(409, 'A student with the same name, father and date of birth is already on the register.', { duplicates: same.map(brief) });
}
const childLine = (s) => `${s.currentClass}, ${s.status}`;
const checked = (input, mode) => { const c = checkStudent(input, mode); if (!c.ok) refuse(400, 'Some boxes need fixing.', { errors: c.errors }); return c.value; };

/* ---------- one student ---------- */
function attach(s, { photo, document, removePhoto, removeDocument }) {
  const statements = [];
  const p = prepareFile(photo, { what: 'photograph', max: 1.5 * 1048576 }); const d = prepareFile(document, { pdf: true, what: 'B-Form or birth certificate' });
  if (p) { statements.push(p.statement); s.photoId = p.id; } else if (removePhoto) s.photoId = null;
  if (d) { statements.push(d.statement); s.docId = d.id; } else if (removeDocument) s.docId = null;
  return statements;
}

export const addStudent = (user, body) => change(user, (reg, { nextSerial }) => {
  const value = checked(body.student, body.student?.entryType === 'old' ? 'old' : 'new');
  guard(reg, value, { keepBoth: body.keepBoth });
  const s = fresh(user, value, nextSerial());
  const files = attach(s, body);
  return { reason: `Before adding ${s.name}, G.R. ${s.gr}`, statements: [...files, insert(s)], mail: mailStatement(s.entryType === 'old' ? 'Old register entry added' : 'Student admitted', user.name, studentLines(s)), result: { id: s.id, serial: s.serial } };
});

export const editStudent = (user, id, body) => change(user, (reg) => {
  const old = find(reg, id);
  if (body.updatedAt && body.updatedAt !== old.updatedAt) refuse(409, `${old.updatedBy} changed this student while you were writing. Open the student again to see the new details.`);
  const value = checked({ ...old, ...body.student }, 'old');
  guard(reg, value, { selfId: old.id, keepBoth: body.keepBoth });
  const s = touched(user, { ...old, ...value });
  const files = attach(s, body);
  const changed = FIELDS.filter((f) => (old[f.key] || '') !== (s[f.key] || '')).map((f) => f.label);
  if (old.photoId !== s.photoId) changed.push('Photograph');
  if (old.docId !== s.docId) changed.push('B-Form scan');
  if (!changed.length) return { result: { id: s.id, changed } };
  return { reason: `Before editing ${old.name}, G.R. ${old.gr}`, statements: [...files, update(s)], mail: mailStatement('Student details edited', user.name, { ...studentLines(s), 'What changed': changed.join(', ') }), result: { id: s.id, changed } };
});

// Left, Migrated or Struck off, or back to Studying.
export const setStatus = (user, id, { status, leavingDate, leavingReason }) => change(user, (reg) => {
  const old = find(reg, id);
  const value = checked({ ...old, status, leavingDate, leavingReason, entryType: status === 'Studying' ? 'current' : 'old' }, 'old');
  const s = touched(user, { ...old, ...value });
  return { reason: `Before marking ${old.name}, G.R. ${old.gr}, as ${s.status}`, statements: [update(s)], mail: mailStatement(`Student marked ${s.status}`, user.name, studentLines(s)), result: { id: s.id } };
});

export const deleteStudent = (user, id, { confirmGr }) => change(user, (reg) => {
  const s = find(reg, id);
  if (grKey(confirmGr) !== s.grKey) refuse(400, 'Type the G.R. number exactly to delete this student.', { errors: { confirmGr: 'This does not match the G.R. number.' } });
  return { reason: `Before deleting ${s.name}, G.R. ${s.gr}`, statements: [{ sql: 'DELETE FROM students WHERE id = ?', args: [s.id] }], mail: mailStatement('Student deleted', user.name, studentLines(s)), result: { ok: true } };
});

export async function getStudent(id) {
  const s = find(await load(), id);
  return { ...s, warnings: warningsFor(s), missing: missingPapers(s) };
}

/* ---------- finding students ---------- */
export async function searchStudents(q) {
  const { students } = await load();
  const words = fold(q.q || '').split(' ').filter(Boolean);
  const number = digits(q.q); const isNumber = number.length >= 5 && !/[^\d\s\-]/.test(String(q.q).trim());
  const month = todayPK().slice(0, 7);
  const casteKey = q.caste ? fold(q.caste) : '';
  const hits = students.filter((s) => (
    (!words.length || words.every((w) => s.search.includes(w)) || (isNumber && (s.bform.includes(number) || s.cnic.includes(number))))
    && (!q.year || s.admissionDate.slice(0, 4) === q.year)
    && (!q.current || s.currentClass === q.current)
    && (!q.admitted || s.admittedClass === q.admitted)
    && (!q.religion || s.religion === q.religion)
    && (!casteKey || fold(s.caste) === casteKey)
    && (!q.status || s.status === q.status)
    && (!q.gender || s.gender === q.gender)
    && (!q.entry || s.entryType === q.entry)
    && (!q.show || (q.show === 'missing' ? missingPapers(s).length > 0 : q.show === 'month' ? s.admissionDate.startsWith(month) : true))
  ));
  const exact = grKey(q.q || '');
  if (exact) hits.sort((a, b) => (b.grKey === exact) - (a.grKey === exact) || a.serial - b.serial);
  const size = 40; const page = Math.max(1, Number(q.page) || 1);
  const castes = new Map(); for (const s of students) if (s.caste && !castes.has(fold(s.caste))) castes.set(fold(s.caste), s.caste);
  return {
    total: hits.length, page, more: hits.length > page * size, register: students.length,
    students: hits.slice((page - 1) * size, page * size).map(brief),
    years: [...new Set(students.map((s) => s.admissionDate.slice(0, 4)).filter(Boolean))].sort().reverse(),
    castes: [...castes.values()].sort((a, b) => a.localeCompare(b)),
  };
}

export async function classLists() {
  const { students } = await load();
  const studying = students.filter((s) => s.status === 'Studying');
  return CLASSES.map((c) => ({ class: c, students: studying.filter((s) => s.currentClass === c).map(brief) })).filter((g) => g.students.length);
}

/* ---------- dashboard ---------- */
export async function dashboard() {
  const { students } = await load(); const month = todayPK().slice(0, 7);
  const studying = students.filter((s) => s.status === 'Studying');
  const missing = studying.filter((s) => missingPapers(s).length);
  const waiting = await one(`SELECT COUNT(*) AS n FROM waiting WHERE status = 'waiting'`);
  return {
    counts: {
      all: students.length, studying: studying.length, old: students.filter((s) => s.entryType === 'old').length,
      month: students.filter((s) => s.admissionDate.startsWith(month)).length,
      boys: studying.filter((s) => s.gender === 'Boy').length, girls: studying.filter((s) => s.gender === 'Girl').length,
      waiting: Number(waiting.n), missing: missing.length,
      noBform: studying.filter((s) => !s.bform).length, noScan: studying.filter((s) => !s.docId).length, noCnic: studying.filter((s) => !s.cnic).length,
    },
    classes: CLASSES.map((c) => ({ class: c, count: studying.filter((s) => s.currentClass === c).length })),
    completedTotal: students.filter((s) => classNo(s.currentClass) >= 5).length,
    completed: students.filter((s) => classNo(s.currentClass) >= 5).sort((a, b) => (b.status === 'Studying') - (a.status === 'Studying') || classNo(b.currentClass) - classNo(a.currentClass) || a.serial - b.serial).slice(0, 400).map(brief),
    latest: [...students].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.serial - a.serial).slice(0, 6).map(brief),
    lastPromotion: JSON.parse((await setting('lastPromotion')) || 'null'),
    session: sessionFor(todayPK()),
    copyDue: Boolean(config.onDevice) && students.length > 0 && Date.now() - new Date((await setting('lastFullCopy')) || 0) > 7 * 864e5,
  };
}

/* ---------- promotion ---------- */
export const promote = (user, { session, confirm }) => change(user, async (reg) => {
  if (confirm !== true) refuse(400, 'Tick the box to confirm the promotion.');
  const stamp = parseSession(session);
  if (stamp === null) refuse(400, 'Write the session like 2026-27.', { errors: { session: 'Write the session like 2026-27.' } });
  const studying = reg.students.filter((s) => s.status === 'Studying');
  if (!studying.length) refuse(400, 'No student is studying at the moment.');
  const last = CLASSES.length - 1; let moved = 0; const statements = [];
  for (const s of studying) {
    const at = classNo(s.currentClass); const up = at >= 0 && at < last;
    if (up) moved++;
    if (up || (stamp && stamp !== s.session)) statements.push(update(touched(user, { ...s, currentClass: up ? CLASSES[at + 1] : s.currentClass, session: stamp || s.session })));
  }
  const stayed = studying.length - moved;
  statements.push(setSetting('lastPromotion', JSON.stringify({ at: new Date().toISOString(), by: user.name, moved, session: stamp })));
  return { reason: `Before promoting ${moved} students one class`, statements, mail: mailStatement('Students promoted one class', user.name, { 'Students promoted': String(moved), 'Stayed in Class VIII': String(stayed), Session: stamp }), result: { moved, stayed, session: stamp } };
});

/* ---------- certificates ---------- */
export const issueLeaving = (user, id, body, waitingId) => change(user, async (reg) => {
  const old = find(reg, id);
  let form = null;
  if (waitingId) { form = await one(`SELECT * FROM waiting WHERE id = ? AND kind = 'leaving' AND status = 'waiting'`, [String(waitingId)]); if (!form) refuse(409, 'This request was already handled.'); }
  if (!parseDate(body.leavingDate)) refuse(400, 'Write the leaving date.', { errors: { leavingDate: 'Write the date as day-month-year, for example 27-12-2016.' } });
  if (!String(body.leavingReason || '').trim()) refuse(400, 'Write the reason for leaving.', { errors: { leavingReason: 'Write the reason.' } });
  const status = old.status === 'Studying' ? 'Left' : old.status;
  const value = checked({ ...old, status: 'Left', leavingDate: body.leavingDate, leavingReason: body.leavingReason, conduct: body.conduct || old.conduct, entryType: 'old' }, 'old');
  const s = touched(user, { ...old, ...value });
  const statements = [update(s)];
  if (form) statements.push({ sql: `UPDATE waiting SET status = 'issued', studentId = ?, handledAt = ?, handledBy = ? WHERE id = ?`, args: [s.id, new Date().toISOString(), user.name, form.id] });
  return { reason: `Before the leaving certificate of ${old.name}, G.R. ${old.gr}${status === 'Left' ? '' : ` (was ${status})`}`, statements, mail: mailStatement('Leaving certificate issued', user.name, studentLines(s)), result: { id: s.id } };
});

const CERT = { 'class-v': ['Class V completion certificate', (s) => classNo(s.currentClass) >= 5], 'class-viii': ['Class VIII completion certificate', (s) => s.currentClass === 'Class VIII'], leaving: ['Leaving certificate', (s) => s.status === 'Left' && s.leavingDate] };
export async function certificatePrinted(user, id, kind) {
  const s = find(await load(), id); const c = CERT[kind];
  if (!c || !c[1](s)) refuse(400, 'This certificate is not open for this student.');
  await db.batch([mailStatement(`${c[0]} printed`, user.name, studentLines(s))], 'write');
  sendMail();
}

/* ---------- waiting forms ---------- */
const FORM_KEYS = ['name', 'nameLocal', 'father', 'gender', 'dob', 'birthPlace', 'caste', 'religion', 'medium', 'bform', 'cnic', 'contact', 'guardianContact', 'address', 'admittedClass', 'prevSchool', 'prevGr'];
async function putWaiting(kind, data, files, statements, mail) {
  const no = Number(await setting('nextForm')) || 1;
  await db.batch([...statements,
    { sql: 'INSERT INTO waiting (id, no, kind, data, photoId, docId, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)', args: [randomUUID(), no, kind, JSON.stringify(data), files.photoId ?? null, files.docId ?? null, new Date().toISOString()] },
    setSetting('nextForm', no + 1), mail], 'write');
  sendMail();
  return { no };
}
const officeHere = async () => !config.onDevice || Boolean(await one(`SELECT id FROM users WHERE role = 'owner'`));
const byEmail = async (change, details, form) => {
  if (config.mailOff) refuse(400, 'This page cannot send forms. Use the school app or the school website, or visit the school office.');
  const code = gzipSync(JSON.stringify(form)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const m = mailStatement(change, 'A family, on their own phone', { ...details, 'Form code': `GBELS.${code}.END`, 'What to do': 'Copy the whole form code. In the app open Waiting and press Add a form from an email.' });
  await db.batch([m], 'write'); await sendMail();
  return { byEmail: true, sent: (await one('SELECT status FROM mail WHERE id = ?', [m.args[0]]))?.status === 'sent' };
};
// Reads the code from such an email and puts the form in the waiting queue.
export async function pasteForm(text) {
  const m = String(text || '').replace(/\s+/g, '').match(/GBELS\.([\w-]+)\.END/); let form = null;
  try { form = JSON.parse(gunzipSync(Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64'))); } catch { /* answered below */ }
  if (!form) refuse(400, 'This is not a whole form code. Copy everything from GBELS. to .END', { errors: { code: 'Copy the whole code again.' } });
  return form.kind === 'leaving' ? familyLeaving(form.data) : familyAdmission({ student: form.data });
}
export const familyAdmission = async (body) => {
  if (!(await officeHere())) {
    const v = checked(Object.fromEntries(FORM_KEYS.map((k) => [k, body.student?.[k]])), 'public'); const data = Object.fromEntries(FORM_KEYS.filter((k) => !['bform', 'cnic'].includes(k)).map((k) => [k, v[k]]));
    return byEmail('Admission form from a family', { Student: v.name, Father: v.father, 'Date of birth': formatDate(v.dob), 'Class wanted': v.admittedClass, 'Contact number': v.contact, Address: v.address }, { kind: 'admission', data });
  }
  return keepAdmission(body);
};
const keepAdmission = (body) => oneAtATime(async () => {
  const input = Object.fromEntries(FORM_KEYS.map((k) => [k, body.student?.[k]]));
  const value = checked(input, 'public');
  const files = {}; const statements = attach(files, { photo: body.photo, document: body.document });
  return putWaiting('admission', Object.fromEntries(FORM_KEYS.map((k) => [k, value[k]])), files, statements, mailStatement('New admission form is waiting', 'A family, on the public form', { Student: value.name, Class: value.admittedClass, Status: 'Waiting, not on the register' }));
});
export const familyLeaving = (body) => oneAtATime(async () => {
  const data = {}; const errors = {};
  for (const [k, label] of [['gr', 'G.R. number'], ['name', 'Student’s name'], ['father', 'Father’s name'], ['reason', 'Reason'], ['contact', 'Contact number']]) {
    data[k] = String(body[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, k === 'reason' ? 240 : 120);
    if (!data[k]) errors[k] = `${label} is needed.`;
  }
  if (data.contact && digits(data.contact).length < 7) errors.contact = 'Write the full number, for example 0300 1234567.';
  if (Object.keys(errors).length) refuse(400, 'Some boxes need fixing.', { errors });
  if (!(await officeHere())) return byEmail('Leaving certificate request from a family', { Student: data.name, Father: data.father, 'G.R. number': data.gr, Reason: data.reason, 'Contact number': data.contact }, { kind: 'leaving', data });
  return putWaiting('leaving', data, {}, [], mailStatement('Leaving certificate request is waiting', 'A family, on the public form', { Student: data.name, 'G.R. number': data.gr, Status: 'Waiting, not issued' }));
});

const shape = (w) => ({ id: w.id, no: Number(w.no), kind: w.kind, status: w.status, data: JSON.parse(w.data), photoId: w.photoId, docId: w.docId, createdAt: w.createdAt });
export const listWaiting = async () => (await all(`SELECT * FROM waiting WHERE status = 'waiting' ORDER BY createdAt`)).map(shape);
export async function getWaiting(id) {
  const w = await one(`SELECT * FROM waiting WHERE id = ? AND status = 'waiting'`, [String(id)]);
  if (!w) refuse(404, 'This form is not waiting any more. Someone may have handled it already.');
  const out = shape(w); const { students } = await load();
  if (w.kind === 'leaving') {
    const s = students.find((x) => x.grKey === grKey(out.data.gr));
    out.match = s ? { ...brief(s), leavingReason: s.leavingReason, conduct: s.conduct, sameName: fold(s.name) === fold(out.data.name), sameFather: fold(s.father) === fold(out.data.father) } : null;
  } else out.warnings = warningsFor({ ...out.data, status: 'Studying', currentClass: out.data.admittedClass, admissionDate: '' });
  return out;
}
export const admit = (user, id, body) => change(user, async (reg, { nextSerial }) => {
  const w = await one(`SELECT * FROM waiting WHERE id = ? AND kind = 'admission' AND status = 'waiting'`, [String(id)]);
  if (!w) refuse(409, 'This form was already handled.');
  const value = checked({ ...body.student, status: 'Studying', entryType: 'current' }, 'new');
  guard(reg, value, { keepBoth: body.keepBoth });
  const s = fresh(user, value, nextSerial()); s.photoId = w.photoId; s.docId = w.docId;
  const files = attach(s, body);
  return { reason: `Before admitting ${s.name}, G.R. ${s.gr}`, statements: [...files, insert(s), { sql: `UPDATE waiting SET status = 'admitted', studentId = ?, handledAt = ?, handledBy = ? WHERE id = ?`, args: [s.id, new Date().toISOString(), user.name, w.id] }], mail: mailStatement('Student admitted from a waiting form', user.name, studentLines(s)), result: { id: s.id, serial: s.serial } };
});
export const decline = (user, id) => oneAtATime(async () => {
  const w = await one(`SELECT * FROM waiting WHERE id = ? AND status = 'waiting'`, [String(id)]);
  if (!w) refuse(409, 'This form was already handled.');
  const d = JSON.parse(w.data);
  await db.batch([{ sql: `UPDATE waiting SET status = 'declined', handledAt = ?, handledBy = ? WHERE id = ?`, args: [new Date().toISOString(), user.name, w.id] },
    mailStatement(w.kind === 'leaving' ? 'Leaving certificate request removed' : 'Admission form removed from waiting', user.name, { Student: d.name, 'G.R. number': d.gr, Class: d.admittedClass, Status: 'Not on the register' })], 'write');
  sendMail();
});

/* ---------- Excel import: look first, write only after confirming ---------- */
// rows: [{ row, values: { key: raw text } }] from the reader in excel.js
export function planImport(rows, students, keepBoth = new Set()) {
  const byGr = new Map(students.map((s) => [s.grKey, s])); const byDup = new Map();
  for (const s of students) byDup.set(dupKey(s), [...(byDup.get(dupKey(s)) || []), s]);
  const seen = new Map(); const plan = { add: [], rewrite: [], same: [], skip: [], ask: [] };
  for (const { row, place = `Row ${row}`, values: v } of rows) {
    const at = { row, place, gr: values(v, 'gr'), name: values(v, 'name') };
    const skip = (why) => plan.skip.push({ ...at, why });
    const lacking = ['gr', 'name', 'father'].filter((k) => !values(v, k)).map((k) => FIELD[k].label);
    if (lacking.length) { skip(`${lacking.join(' and ')} ${lacking.length > 1 ? 'are' : 'is'} blank`); continue; }
    const key = grKey(v.gr);
    if (seen.has(key)) { skip(`G.R. ${at.gr} is already used in this file (${seen.get(key)})`); continue; }
    seen.set(key, place);
    const old = byGr.get(key); const input = {}; const notes = []; let stop = '';
    for (const f of FIELDS) {
      if (!(f.key in v)) continue;
      const r = readField(f, v[f.key]);
      if (r.error) {
        // Class, status and dates run the register, so a row with an unreadable one waits for a fix in the file.
        if (['class', 'status', 'date'].includes(f.type)) { stop = `${f.label} “${v[f.key]}” cannot be read`; break; }
        notes.push(`${f.label} “${v[f.key]}” ${f.type === 'cnic' ? 'does not have 13 digits, so it is left out' : 'cannot be read, so it is left out'}`);
      } else if (r.value !== '') input[f.key] = r.value; // a blank cell never wipes what is on the register
    }
    if (stop) { skip(stop); continue; }
    if (!old && !input.admittedClass && !input.currentClass) { skip('No class is written'); continue; }
    if (!input.status && input.leavingDate && !old) input.status = 'Left';
    const c = checkStudent({ ...(old || {}), ...input }, 'old');
    if (!c.ok) { skip(Object.values(c.errors)[0].replace(/\.$/, '')); continue; }
    if (old) {
      const changes = FIELDS.filter((f) => f.key !== 'gr' && (old[f.key] || '') !== (c.value[f.key] || '')).map((f) => ({ field: f.label, from: showValue(f.key, old[f.key]), to: showValue(f.key, c.value[f.key]) }));
      c.value.gr = old.gr;
      (changes.length ? plan.rewrite : plan.same).push({ ...at, id: old.id, changes, notes, value: c.value });
      continue;
    }
    const twins = byDup.get(dupKey(c.value));
    const item = { ...at, father: c.value.father, class: c.value.currentClass, status: c.value.status, notes, value: c.value };
    if (twins && !keepBoth.has(row)) plan.ask.push({ ...item, twins: twins.map((t) => ({ gr: t.gr, inFile: t.place || '', name: t.name, father: t.father, dob: t.dob, currentClass: t.currentClass })) });
    else { plan.add.push(item); byDup.set(dupKey(c.value), [...(twins || []), { ...c.value, place }]); }
  }
  return plan;
}
const values = (v, k) => String(v[k] ?? '').trim();

const trim = ({ value, ...rest }) => rest;
const preview = (plan) => ({ add: plan.add.map(trim), rewrite: plan.rewrite.map(trim), same: plan.same.length, skip: plan.skip, ask: plan.ask.map(trim) });

export async function previewImport(rows, fileName) {
  const reg = await load(); const id = randomUUID();
  const plan = planImport(rows, reg.students);
  await db.batch([{ sql: 'INSERT INTO imports (id, createdAt, fileName, version, rows) VALUES (?, ?, ?, ?, ?)', args: [id, new Date().toISOString(), fileName, reg.version, JSON.stringify(rows)] }], 'write');
  return { id, fileName, rows: rows.length, ...preview(plan) };
}
export const confirmImport = (user, { id, keepBoth }) => change(user, async (reg, { nextSerial }) => {
  const job = await one('SELECT * FROM imports WHERE id = ?', [String(id)]);
  if (!job) refuse(410, 'This preview is too old. Choose the file again.');
  const rows = JSON.parse(job.rows);
  if (Number(job.version) !== reg.version) {
    await db.batch([{ sql: 'UPDATE imports SET version = ? WHERE id = ?', args: [reg.version, job.id] }], 'write');
    refuse(409, 'The register changed after this preview. Here is a new preview. Check it and confirm again.', { preview: { id, fileName: job.fileName, rows: rows.length, ...preview(planImport(rows, reg.students)) } });
  }
  const plan = planImport(rows, reg.students, new Set((keepBoth || []).map(Number)));
  if (!plan.add.length && !plan.rewrite.length) refuse(400, 'There is nothing to save in this file.');
  const statements = [
    ...plan.add.map((a) => insert(fresh(user, a.value, nextSerial()))),
    ...plan.rewrite.map((r) => update(touched(user, { ...reg.byId.get(r.id), ...r.value }))), // photograph and scan stay as they are
    { sql: 'DELETE FROM imports WHERE id = ?', args: [job.id] },
  ];
  const names = [...plan.add, ...plan.rewrite].slice(0, 10).map((x) => `${x.name} (G.R. ${x.gr})`).join(', ');
  const more = plan.add.length + plan.rewrite.length - 10;
  return { reason: `Before importing ${job.fileName}`, statements, mail: mailStatement('Excel file imported', user.name, { File: job.fileName, 'Students added': String(plan.add.length), 'Students rewritten': String(plan.rewrite.length), 'Rows left out': String(plan.skip.length + plan.ask.length), Students: names + (more > 0 ? ` and ${more} more` : '') }), result: { added: plan.add.length, rewritten: plan.rewrite.length, skipped: plan.skip.length + plan.ask.length } };
});

/* ---------- backups ---------- */
const openCopy = (b) => JSON.parse(gunzipSync(Buffer.from(b.data)));
const backupRow = async (id) => (await one('SELECT * FROM backups WHERE id = ?', [String(id)])) || refuse(404, 'This backup is not kept any more. Only the latest 20 stay.');
export const listBackups = () => all('SELECT id, createdAt, by, reason, count FROM backups ORDER BY createdAt DESC, rowid DESC');
export async function backupStudents(id) { const b = await backupRow(id); return { b, students: openCopy(b) }; }
export async function backupDetail(id) {
  const { b, students } = await backupStudents(id); const reg = await load(); const kept = new Set(students.map((s) => s.id));
  return { id: b.id, createdAt: b.createdAt, by: b.by, reason: b.reason, count: Number(b.count), now: reg.students.length, gone: students.filter((s) => !reg.byId.has(s.id)).map(brief), lost: reg.students.filter((s) => !kept.has(s.id)).map(brief) };
}
export const restoreBackup = (user, id, { confirm }) => change(user, async (reg) => {
  if (confirm !== true) refuse(400, 'Tick the box to confirm.');
  const { b, students } = await backupStudents(id);
  const have = new Set((await all('SELECT id FROM files')).map((f) => f.id));
  const file = (live, copy) => live || (copy && have.has(copy) ? copy : null); // a photograph already stored on the same student stays
  const statements = ['DELETE FROM students', ...students.map((s) => { const live = reg.byId.get(s.id); return insert({ ...s, photoId: file(live?.photoId, s.photoId), docId: file(live?.docId, s.docId) }); }),
    // a form admitted after this copy was made goes back to waiting, so the family's details are not lost
    `UPDATE waiting SET status = 'waiting', studentId = NULL, handledAt = NULL, handledBy = NULL WHERE status = 'admitted' AND studentId NOT IN (SELECT id FROM students)`];
  return { reason: `Before restoring the copy of ${b.createdAt.slice(0, 10).split('-').reverse().join('-')}`, statements, mail: mailStatement('Register restored from a backup', user.name, { 'Backup note': b.reason, 'Students now': String(students.length), 'Students before': String(reg.students.length) }), result: { count: students.length } };
});
export const bringBack = (user, id, { studentId }) => change(user, async (reg, { nextSerial }) => {
  const s = (await backupStudents(id)).students.find((x) => x.id === studentId);
  if (!s) refuse(404, 'This student is not in that backup.');
  if (reg.byId.has(s.id)) refuse(409, 'This student is already on the register.');
  guard(reg, s, { keepBoth: true });
  const have = async (f) => (f && (await one('SELECT id FROM files WHERE id = ?', [f])) ? f : null);
  const back = touched(user, { ...s, serial: reg.students.some((x) => x.serial === s.serial) ? nextSerial() : s.serial, photoId: await have(s.photoId), docId: await have(s.docId) });
  return { reason: `Before bringing back ${s.name}, G.R. ${s.gr}`, statements: [insert(back)], mail: mailStatement('Deleted student brought back', user.name, studentLines(back)), result: { id: back.id } };
});
