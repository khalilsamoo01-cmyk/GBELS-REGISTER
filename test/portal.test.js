// Runs the real server on a throwaway database, with a stand-in for the mail service.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import ExcelJS from 'exceljs';
import { fakeGithub } from './fake-github.mjs';
import JSZip from 'jszip';
import { checkStudent, formatDate, parseClass, parseDate, sessionFor, todayPK, warningsFor } from '../public/js/shared.js';

const DEVICE = Boolean(process.env.TEST_DEVICE); // the same rules, run inside the single page instead of the server
const PORT = 3977; const MAIL = 3978; const base = `http://localhost:${PORT}/api`;
const dir = mkdtempSync(path.join(os.tmpdir(), 'gbels-')); let child; let mailServer; let hub;
const mailbox = { confirmed: false, got: [], tries: 0, referers: new Set() };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function client() {
  let cookie = '';
  const call = async (method, url, body, raw) => {
    const r = await fetch(base + url, { method, headers: { 'X-Register': '1', cookie, ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...(raw || {}) }, body: body ? (raw ? body : JSON.stringify(body)) : undefined });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const type = r.headers.get('content-type') || '';
    return { status: r.status, body: type.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()), headers: r.headers };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b), put: (u, b) => call('PUT', u, b), file: (u, b) => call('POST', u, b, { 'Content-Type': 'application/octet-stream', 'X-File-Name': 'old%20register.xlsx' }) };
}
const owner = client(); const anon = client(); const clerk = client();
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]).toString('base64');
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300, 32)]).toString('base64');
const child1 = (x = {}) => ({ entryType: 'current', gr: '101', name: 'Ali Raza Samoo', father: 'Ghulam Hussain', gender: 'Boy', dob: '27-12-2019', admissionDate: '05-04-2025', admittedClass: 'Katchi', currentClass: 'Class I', session: '2025-26', bform: '4140112345671', cnic: '41401-7654321-3', contact: '0300 1234567', caste: 'Samoo', religion: 'Islam', medium: 'Sindhi', status: 'Studying', ...x });
const add = async (x, extra = {}) => { const r = await owner.post('/students', { student: child1(x), ...extra }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const byGr = async (gr) => (await owner.get(`/students?q=${encodeURIComponent(gr)}`)).body.students.find((s) => s.gr === gr);
const full = async (gr) => (await owner.get(`/students/${(await byGr(gr)).id}`)).body;
async function sheet(rows, name = 'Sheet1') { const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(name); rows.forEach((r) => ws.addRow(r)); return Buffer.from(await wb.xlsx.writeBuffer()); }

before(async () => {
  mailServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*'); if (req.method === 'OPTIONS') { res.end(); return; }
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      mailbox.tries++; mailbox.referers.add(req.headers.referer); res.setHeader('Content-Type', 'application/json');
      if (!req.headers.referer) return res.end(JSON.stringify({ success: 'false', message: 'Make sure you open this page through a web server' }));
      if (!mailbox.confirmed) return res.end(JSON.stringify({ success: 'false', message: "This form needs Activation. We've sent you an email containing an 'Activate Form' link." }));
      mailbox.got.push(JSON.parse(b)); return res.end(JSON.stringify({ success: 'true', message: 'The form was submitted successfully.' }));
    });
  }).listen(MAIL);
  hub = fakeGithub(3979);
  child = spawn(process.execPath, [DEVICE ? 'test/device-bridge.mjs' : 'server.js'], { env: { ...process.env, PORT, DATA_DIR: dir, OWNER_SETUP_CODE: 'khalil-2026', MAIL_URL: `http://localhost:${MAIL}/ajax`, PUBLIC_URL: `http://localhost:${PORT}`, GITHUB_API: 'http://localhost:3979', GITHUB_RAW: 'http://localhost:3979/raw', TURSO_DATABASE_URL: process.env.TEST_DB_URL || '' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 200; i++) { try { await fetch(`${base}/start`); return; } catch { await wait(100); } }
  throw new Error('server did not start');
});
after(() => { child.kill(); mailServer.close(); hub.server.close(); rmSync(dir, { recursive: true, force: true }); });

test('small rules: classes, dates, sessions, ages', () => {
  assert.equal(parseClass('Kachi'), 'Katchi'); assert.equal(parseClass('5th'), 'Class V'); assert.equal(parseClass('Class IX'), null);
  assert.equal(parseDate('27-12-2016'), '2016-12-27'); assert.equal(parseDate('2016-12-27'), '2016-12-27'); assert.equal(parseDate('30-02-2016'), null);
  assert.equal(formatDate('2016-12-27'), '27-12-2016'); assert.equal(sessionFor('2026-04-01'), '2026-27'); assert.equal(sessionFor('2026-03-31'), '2025-26');
  assert.ok(warningsFor({ dob: '2010-01-01', admissionDate: '2025-04-05', admittedClass: 'Katchi', currentClass: 'Katchi', status: 'Studying', bform: '', cnic: '' }, '2025-05-01').length === 3);
  assert.ok(checkStudent({ gr: '1', name: 'A', father: 'B', admittedClass: 'Katchi', status: 'Left' }).errors.leavingDate);
  assert.ok(checkStudent({ gr: '1', name: 'A', father: 'B', admittedClass: 'Katchi', bform: '123' }).errors.bform);
});

test('the register is closed until the owner account is made with the setup code', async () => {
  assert.equal((await anon.get('/students')).status, 401);
  if (DEVICE) {
    const first = await owner.post('/owner-setup', { password: 'first-pass-1' }); assert.match(first.body.recovery, /^\w{4}-\w{4}-\w{4}$/);
    assert.equal((await anon.post('/owner-setup', { password: 'someone-else' })).status, 403, 'nobody can take the account over'); assert.equal((await anon.post('/owner-setup', { code: 'wrong', password: 'someone-else' })).status, 403);
    const again = await owner.post('/owner-setup', { code: first.body.recovery.toUpperCase(), password: 'samoo-owner-1' }); assert.equal(again.status, 200, 'the recovery code sets a new password'); assert.notEqual(again.body.recovery, first.body.recovery);
    assert.equal((await owner.post('/sign-in', { email: 'khalilsamoo01@gmail.com', password: 'first-pass-1' })).status, 401);
  } else {
    assert.equal((await owner.post('/owner-setup', { code: 'wrong', password: 'samoo-owner-1' })).status, 403);
    assert.equal((await owner.post('/owner-setup', { code: 'khalil-2026', password: 'samoo-owner-1' })).status, 200);
    assert.equal((await anon.post('/owner-setup', { code: 'khalil-2026', password: 'someone-else' })).status, 403, 'the code works once');
  }
  assert.equal((await owner.post('/sign-in', { email: 'KhalilSamoo01@gmail.com', password: 'samoo-owner-1' })).body.user.role, 'owner');
  assert.equal((await anon.post('/sign-in', { email: 'stranger@example.com', password: 'whatever1' })).status, 401);
});

test('serial numbers start at 1; G.R. numbers are unique; new entries need the main boxes', async () => {
  assert.equal((await add({})).serial, 1);
  assert.equal((await add({ gr: '102', name: 'Bilal Ahmed', caste: 'Khaskheli', nameLocal: 'بلال احمد' })).serial, 2);
  const dup = await owner.post('/students', { student: child1({ gr: ' 0101 ', name: 'Other Child' }) });
  assert.equal(dup.status, 409); assert.match(dup.body.errors.gr, /Ali Raza/);
  const bad = await owner.post('/students', { student: child1({ gr: '', dob: '31-02-2019', bform: '12' }) });
  assert.deepEqual(Object.keys(bad.body.errors).sort(), ['bform', 'dob', 'gr']);
});

test('same name, father and date of birth stops until the box is ticked', async () => {
  const twin = child1({ gr: '103', name: '  ali  raza samoo' });
  const r = await owner.post('/students', { student: twin });
  assert.equal(r.status, 409); assert.equal(r.body.duplicates[0].gr, '101');
  assert.equal((await owner.post('/students', { student: twin, keepBoth: true })).status, 200);
});

test('old register entries: earlier years and children who already left', async () => {
  const no = await owner.post('/students', { student: child1({ entryType: 'old', gr: '12', name: 'Old Boy', status: 'Left', dob: '', admissionDate: '' }) });
  assert.match(no.body.errors.leavingDate, /leaving date/);
  await add({ entryType: 'old', gr: '12', name: 'Old Boy', status: 'Left', leavingDate: '31-03-2005', leavingReason: 'Finished', dob: '01-02-1994', admissionDate: '01-04-2000', admittedClass: 'Class I', currentClass: 'Class V' });
  const s = await full('12'); assert.equal(s.entryType, 'old'); assert.equal(s.admittedClass, 'Class I'); assert.equal(s.currentClass, 'Class V'); assert.equal(s.leavingDate, '2005-03-31');
});

test('search and separate filters', async () => {
  const names = async (q) => (await owner.get(`/students?${q}`)).body.students.map((s) => s.gr).sort();
  assert.deepEqual(await names('q=bilal'), ['102']); assert.deepEqual(await names(`q=${encodeURIComponent('بلال')}`), ['102']);
  assert.deepEqual(await names('q=41401-7654321-3&caste=Khaskheli'), ['102']); assert.deepEqual(await names('q=ghulam&status=Left'), ['12']);
  assert.deepEqual(await names('admitted=Class%20I'), ['12']); assert.deepEqual(await names('current=Class%20I'), ['101', '102', '103'], 'current class must not match admitted class');
  assert.deepEqual(await names('year=2000'), ['12']); assert.deepEqual(await names('religion=Hinduism'), []);
});

test('photograph and scan are stored with the profile, and only the office can open them', async () => {
  await add({ gr: '104', name: 'Photo Child' }, { photo: JPG, document: PDF });
  const s = await full('104');
  assert.equal((await owner.get(`/files/${s.docId}`)).headers.get('content-type'), 'application/pdf');
  assert.equal((await anon.get(`/files/${s.docId}`)).status, 401);
  assert.equal((await owner.post('/students', { student: child1({ gr: '105', name: 'X' }), document: Buffer.from('<html>bad</html>').toString('base64') })).status, 400);
  assert.equal((await owner.post('/students', { student: child1({ gr: '105', name: 'X' }), document: Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(2.6 * 1048576)]).toString('base64') })).status, 400);
});

test('dashboard counts studying students with missing papers', async () => {
  await add({ gr: '106', name: 'No Papers', bform: '', cnic: '', gender: 'Girl', admissionDate: formatDate(todayPK()) });
  const d = (await owner.get('/dashboard')).body;
  assert.equal(d.counts.all, 6); assert.equal(d.counts.studying, 5); assert.equal(d.counts.old, 1); assert.equal(d.counts.month, 1); assert.equal(d.counts.girls, 1); assert.equal(d.counts.boys, 4);
  assert.equal(d.counts.missing, 4, 'three without a scan, one without anything'); assert.equal(d.counts.noBform, 1);
  assert.deepEqual(d.classes.map((c) => c.class)[0], 'Katchi'); assert.equal(d.classes[1].count, 5);
  assert.deepEqual(d.completed.map((s) => s.gr), ['12']);
});

test('a family form waits and never becomes a student by itself', async () => {
  const r = await anon.post('/family/admission', { student: { ...child1({ gr: '999', serial: 77, name: 'Waiting Child', status: 'Left', currentClass: 'Class VIII' }) }, photo: JPG });
  assert.equal(r.status, 200); assert.equal(r.body.no, 1);
  assert.equal((await owner.get('/students?q=Waiting')).body.total, 0);
  const [w] = (await owner.get('/waiting')).body; assert.equal(w.data.gr, undefined); assert.equal(w.data.currentClass, undefined);
  assert.equal((await owner.post(`/waiting/${w.id}/admit`, { student: { ...w.data, admissionDate: '05-04-2026' } })).status, 400, 'needs a G.R. number');
  assert.equal((await owner.post(`/waiting/${w.id}/admit`, { student: { ...w.data, gr: '107', admissionDate: '05-04-2026', currentClass: 'Katchi' } })).status, 200);
  const s = await full('107'); assert.ok(s.photoId); assert.equal(s.status, 'Studying');
  assert.equal((await owner.get('/waiting')).body.length, 0);
  assert.equal((await owner.post(`/waiting/${w.id}/admit`, { student: { ...w.data, gr: '108', admissionDate: '05-04-2026' } })).status, 409, 'cannot be admitted twice');
});

test('a leaving request waits; confirming marks the student Left as an old entry', async () => {
  assert.equal((await anon.post('/family/leaving', { gr: '102' })).status, 400);
  const sent = await anon.post('/family/leaving', { gr: '102', name: 'Bilal Ahmed', father: 'Ghulam Husain', reason: 'Moving to Karachi', contact: '03001234567' });
  assert.deepEqual(Object.keys(sent.body), ['no'], 'the family is not told what is on the register');
  assert.equal((await full('102')).status, 'Studying');
  const [w] = (await owner.get('/waiting')).body; const d = (await owner.get(`/waiting/${w.id}`)).body;
  assert.equal(d.match.gr, '102'); assert.equal(d.match.sameName, true); assert.equal(d.match.sameFather, false);
  assert.equal((await owner.post(`/waiting/${w.id}/issue`, { studentId: d.match.id, leavingDate: '20-12-2026', leavingReason: 'Moving to Karachi', conduct: 'Good' })).status, 200);
  const s = await full('102'); assert.equal(s.status, 'Left'); assert.equal(s.entryType, 'old'); assert.equal(s.leavingDate, '2026-12-20'); assert.equal(s.leavingReason, 'Moving to Karachi');
});

test('promotion needs a tick, moves current class only, and Class VIII stays', async () => {
  await add({ gr: '201', name: 'Eight', dob: '01-01-2012', admittedClass: 'Class V', currentClass: 'Class VIII' }); await add({ gr: '202', name: 'Seven', dob: '01-01-2013', admittedClass: 'Class II', currentClass: 'Class VII' });
  assert.equal((await owner.post('/promote', { session: '2026-27' })).status, 400);
  const r = await owner.post('/promote', { session: '2026-27', confirm: true }); assert.equal(r.body.stayed, 1);
  const seven = await full('202'); assert.equal(seven.currentClass, 'Class VIII'); assert.equal(seven.admittedClass, 'Class II'); assert.equal(seven.session, '2026-27');
  assert.equal((await full('201')).currentClass, 'Class VIII'); assert.equal((await full('107')).currentClass, 'Class I'); assert.equal((await full('102')).currentClass, 'Class I', 'a child who left is not promoted');
});

test('certificates open only for the right classes', async () => {
  const eight = await full('202'); const two = await full('101');
  assert.equal((await owner.post(`/students/${eight.id}/printed`, { kind: 'class-viii' })).status, 200); assert.equal((await owner.post(`/students/${eight.id}/printed`, { kind: 'class-v' })).status, 200);
  assert.equal((await owner.post(`/students/${two.id}/printed`, { kind: 'class-v' })).status, 400);
  assert.equal((await owner.post(`/students/${two.id}/leaving`, { leavingDate: '', leavingReason: 'x' })).status, 400);
});

test('Excel download: master sheet, class sheets, dates, no pictures', async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load((await owner.get('/excel/register')).body);
  assert.equal(wb.worksheets[0].name, 'Admission Register'); assert.deepEqual(wb.worksheets.slice(1).map((w) => w.name), ['Class I', 'Class II', 'Class V', 'Class VIII']);
  const ws = wb.worksheets[0]; const heads = ws.getRow(1).values.slice(1); const col = (h) => heads.indexOf(h) + 1;
  for (const h of ['Serial number', 'G.R. number', 'Full name', 'Father’s name', 'Admitted in class', 'Current class', 'Register entry', 'Photograph file', 'B-Form or birth certificate']) assert.ok(heads.includes(h), h);
  const row = ws.getSheetValues().slice(2).find((r) => r[col('G.R. number')] === '104');
  assert.equal(ws.getColumn(col('Date of birth')).numFmt, 'dd-mm-yyyy'); assert.equal(row[col('Date of birth')].toISOString().slice(0, 10), '2019-12-27');
  assert.equal(row[col('B-Form number')], '41401-1234567-1'); assert.equal(row[col('Photograph file')], '104 - Photo Child.jpg'); assert.equal(row[col('B-Form or birth certificate')], 'On file');
  assert.equal(ws.getImages().length, 0);
  const zip = await JSZip.loadAsync((await owner.get('/excel/photographs')).body); assert.deepEqual(Object.keys(zip.files).sort(), ['104 - Photo Child.jpg', '107 - Waiting Child.jpg']);
});

test('Excel import shows a preview first, then saves in one step', async () => {
  const before = (await owner.get('/dashboard')).body.counts.all;
  const file = await sheet([
    ['GBELS Gul Hassan Samoo'], ['S.No', 'GR No.', 'Name of Student', 'Fathers Name', 'D.O.B', 'Cast', 'Class Admitted', 'Class', 'CNIC No', 'Mobile', 'Status', 'Date of leaving'],
    [1, 301, 'Import One', 'Father One', '2017-05-06', 'Jat', 'Kachi', '2nd', 4140112345675, 3001234567, '', ''],
    [2, 302, 'Import Two', 'Father Two', '06-05-2016', 'Jat', 'Class 3', '', '4140', '', '', ''],
    [3, 104, 'Photo Child', 'Ghulam Hussain', '', 'Samejo', '', 'III', '', '', '', ''],
    [4, '', 'No GR', 'Father', '', '', 'I', '', '', '', '', ''], [5, 303, 'Bad Class', 'Father', '', '', 'Nursery', '', '', '', '', ''],
    [6, 301, 'Twice', 'Father', '', '', 'I', '', '', '', '', ''], [7, 304, 'Left No Date', 'Father', '', '', 'I', '', '', '', 'Left', ''],
    [8, 305, 'Bad Date', 'Father', '31-31-2016', '', 'I', '', '', '', '', ''], [9, 306, 'Ali Raza Samoo', 'Ghulam Hussain', new Date(Date.UTC(2019, 11, 27)), '', 'I', '', '', '', '', ''],
    [10, 101, 'Ali Raza Samoo', 'Ghulam Hussain', '', '', '', '', '', '', '', ''],
  ]);
  const p = (await owner.file('/import/preview', file)).body;
  assert.deepEqual(p.add.map((a) => a.gr), ['301', '302']); assert.match(p.add[1].notes[0], /13 digits/);
  assert.deepEqual(p.rewrite.map((r) => [r.gr, r.changes.map((c) => c.field)]), [['104', ['Caste', 'Current class']]]);
  assert.equal(p.same, 1); assert.deepEqual(p.skip.map((s) => s.why.slice(0, 14)), ['G.R. number is', 'Admitted in cl', 'G.R. 301 is al', 'Write the leav', 'Date of birth ']);
  assert.deepEqual(p.ask.map((a) => a.gr), ['306']);
  assert.equal((await owner.get('/dashboard')).body.counts.all, before, 'the preview saves nothing');
  await add({ gr: '399', name: 'In Between' });
  const late = await owner.post('/import/confirm', { id: p.id }); assert.equal(late.status, 409); assert.ok(late.body.preview, 'a changed register gives a new preview');
  const r = await owner.post('/import/confirm', { id: p.id, keepBoth: [p.ask[0].row] }); assert.deepEqual(r.body, { added: 3, rewritten: 1, skipped: 5 });
  const s = await full('104'); assert.equal(s.currentClass, 'Class III'); assert.equal(s.caste, 'Samejo'); assert.ok(s.photoId && s.docId, 'photograph and scan stay'); assert.equal(s.dob, '2019-12-27', 'a blank cell wipes nothing');
  const one = await full('301'); assert.equal(one.contact, '03001234567'); assert.equal(one.admittedClass, 'Katchi'); assert.equal(one.currentClass, 'Class II'); assert.equal(one.dob, '2017-05-06');
  assert.ok(await byGr('201'), 'students missing from the file stay');
  const again = (await owner.file('/import/preview', (await owner.get('/excel/register')).body)).body; assert.deepEqual([again.add.length, again.rewrite.length, again.skip.length, again.ask.length], [0, 0, 0, 0], 'our own file reads back with no changes');
});

test('delete asks for the G.R. number; a deleted row comes back from a backup', async () => {
  const s = await full('104');
  assert.equal((await owner.post(`/students/${s.id}/delete`, { confirmGr: '1' })).status, 400);
  assert.equal((await owner.post(`/students/${s.id}/delete`, { confirmGr: '104' })).status, 200);
  await add({ gr: '400', name: 'After Delete' }); assert.notEqual((await full('400')).serial, s.serial, 'a used serial number is not given again');
  const list = (await owner.get('/backups')).body; const b = list.find((x) => x.reason.includes('deleting Photo Child')); assert.equal(b.by, 'Khalil Ahmed');
  const d = (await owner.get(`/backups/${b.id}`)).body; assert.deepEqual(d.gone.map((x) => x.gr), ['104']); assert.deepEqual(d.lost.map((x) => x.gr), ['400']);
  assert.equal((await owner.post(`/backups/${b.id}/bring-back`, { studentId: s.id })).status, 200); assert.equal((await full('104')).serial, s.serial); assert.ok((await full('104')).photoId);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load((await owner.get(`/backups/${b.id}/file`)).body); assert.equal(wb.worksheets[0].name, 'Admission Register');
});

test('restore replaces the register and keeps photographs stored since', async () => {
  const s = await full('101'); await owner.put(`/students/${s.id}`, { student: { name: 'Changed Name' }, photo: JPG, updatedAt: s.updatedAt });
  const b = (await owner.get('/backups')).body[0]; assert.match(b.reason, /editing Ali Raza Samoo/);
  assert.equal((await owner.post(`/backups/${b.id}/restore`, {})).status, 400);
  assert.equal((await owner.post(`/backups/${b.id}/restore`, { confirm: true })).status, 200);
  const back = await full('101'); assert.equal(back.name, 'Ali Raza Samoo'); assert.ok(back.photoId, 'the newer photograph stays');
  assert.equal((await owner.put(`/students/${s.id}`, { student: { name: 'Late' }, updatedAt: '2020-01-01' })).status, 409, 'two people cannot overwrite each other');
});

test('only 20 backups are kept', async () => {
  for (let i = 0; i < 12; i++) await add({ gr: `5${i}0`, name: `Extra ${i}` });
  assert.equal((await owner.get('/backups')).body.length, 20);
});

test('administrators: only the owner adds, sets passwords and removes', async () => {
  assert.equal((await owner.post('/administrators', { name: 'Clerk', email: 'Clerk@Example.com', password: 'short' })).status, 400);
  assert.equal((await owner.post('/administrators', { name: 'Clerk', email: 'Clerk@Example.com', password: 'clerk-pass-1' })).status, 200);
  assert.equal((await clerk.post('/sign-in', { email: 'clerk@example.com', password: 'clerk-pass-1' })).body.user.closed, false);
  assert.ok((await clerk.get('/dashboard')).body.counts.all > 10, 'one register shared by all');
  assert.equal((await clerk.post('/administrators', { name: 'X', email: 'x@example.com', password: 'xxxxxxxx1' })).status, 403);
  const me = (await owner.get('/administrators')).body.people.find((p) => p.email === 'clerk@example.com'); assert.equal(me.pass, undefined);
  assert.equal((await owner.post(`/administrators/${me.id}/password`, { password: 'new-pass-22' })).status, 200); assert.equal((await clerk.get('/dashboard')).status, 401, 'old sign-in ends');
  await clerk.post('/sign-in', { email: 'clerk@example.com', password: 'new-pass-22' });
  assert.equal((await owner.post(`/administrators/${me.id}/remove`)).status, 200);
  const shut = await clerk.get('/dashboard'); assert.equal(shut.status, 403); assert.equal(shut.body.closed, true); assert.equal((await clerk.post('/sign-in', { email: 'clerk@example.com', password: 'new-pass-22' })).body.user.closed, true);
});

test('email: waits for Activate Form, then every change is sent once, with nothing private', async () => {
  let m = (await owner.get('/administrators')).body.mail; assert.equal(m.counts.sent, undefined); assert.ok(m.counts.activation > 30); assert.equal(m.confirmed, false);
  assert.equal(mailbox.tries, 1, 'the owner is not sent an activation email for every change');
  mailbox.confirmed = true; const total = m.counts.activation; m = (await owner.post('/mail/send')).body; if (m.counts.activation) m = (await owner.post('/mail/send')).body;
  assert.equal(m.counts.sent, total); assert.equal(mailbox.got.length, total); assert.equal(mailbox.referers.size, 1);
  const text = JSON.stringify(mailbox.got); for (const secret of ['samoo-owner-1', 'clerk-pass-1', 'new-pass-22', 'khalil-2026', '4140112345671', '41401-1234567', '7654321', '%PDF']) assert.ok(!text.includes(secret), secret);
  const kinds = mailbox.got.map((x) => x.Change).join('|');
  for (const k of ['Student admitted', 'Old register entry added', 'Student details edited', 'Student deleted', 'Excel file imported', 'Register restored from a backup', 'Students promoted one class', 'Leaving certificate issued', 'Class VIII completion certificate printed', 'Administrator added', 'Administrator removed']) assert.ok(kinds.includes(k), k);
  const del = mailbox.got.find((x) => x.Change === 'Student deleted'); assert.deepEqual([del['Changed by'], del.Student, del['G.R. number'], del.Class, del.Status], ['Khalil Ahmed', 'Photo Child', '104', 'Class III', 'Studying']);
  const n = mailbox.got.length; await add({ gr: '900', name: 'After Confirm' }); await wait(300); assert.equal(mailbox.got.length, n + 1);
});

test('a failed import leaves the register exactly as it was', { skip: DEVICE }, async () => {
  const { createClient } = await import('@libsql/client'); const url = process.env.TEST_DB_URL || `file:${path.join(dir, 'register.db')}`; const db = createClient({ url });
  await db.execute(`CREATE TRIGGER stop_here BEFORE INSERT ON students WHEN NEW.gr = '7003' BEGIN SELECT RAISE(ABORT, 'power cut'); END`);
  const before = (await owner.get('/dashboard')).body.counts.all; const copies = (await owner.get('/backups')).body[0].id;
  const p = (await owner.file('/import/preview', await sheet([['G.R. number', 'Full name', 'Father name', 'Class'], ...[1, 2, 3, 4].map((i) => [7000 + i, `Row ${i}`, `Father ${i}`, 'II'])]))).body; assert.equal(p.add.length, 4);
  const r = await owner.post('/import/confirm', { id: p.id }); assert.equal(r.status, 500); assert.match(r.body.error, /nothing was saved/);
  assert.equal((await owner.get('/dashboard')).body.counts.all, before); assert.equal(await byGr('7001'), undefined); assert.equal((await owner.get('/backups')).body[0].id, copies);
  await db.execute('DROP TRIGGER stop_here'); db.close();
  assert.equal((await owner.post('/import/confirm', { id: p.id })).body.added, 4, 'the same preview can be saved afterwards');
});

test('a full copy carries students, photographs, scans and waiting forms', async () => {
  await clerk.post('/sign-in', { email: 'clerk@example.com', password: 'new-pass-22' }); assert.equal((await clerk.get('/full-copy')).status, 403, 'only the owner');
  await anon.post('/family/admission', { student: child1({ name: 'Still Waiting' }), photo: JPG });
  const before = (await owner.get('/dashboard')).body.counts; const s = await full('104'); const copy = (await owner.get('/full-copy')).body;
  const zip = await JSZip.loadAsync(copy); const text = await zip.file('register.json').async('string'); for (const secret of ['clerk@example.com', '"pass"']) assert.ok(!text.includes(secret), secret);
  await owner.post(`/students/${s.id}/delete`, { confirmGr: '104' }); const [w] = (await owner.get('/waiting')).body; await owner.post(`/waiting/${w.id}/decline`); await add({ gr: '1234', name: 'Later Child' });
  assert.equal((await owner.file('/full-copy', Buffer.from('not a zip'))).status, 400);
  assert.deepEqual((await owner.file('/full-copy', copy)).body, { count: before.all, waiting: before.waiting });
  const now = (await owner.get('/dashboard')).body.counts; assert.deepEqual(now, before); const back = await full('104'); assert.equal(back.serial, s.serial);
  assert.equal((await owner.get(`/files/${back.docId}`)).headers.get('content-type'), 'application/pdf'); assert.equal(await byGr('1234'), undefined);
  const b = (await owner.get('/backups')).body[0]; assert.match(b.reason, /opening the full copy/);
});

const guest = client(); const second = client(); const TOKEN = 'github_pat_owner_full_access';
test('a new account waits: no sign-in before the owner approves, then the person is told', async () => {
  assert.deepEqual(Object.keys((await guest.post('/sign-up', { name: '', email: 'x', password: 'guest-pass-1' })).body.errors), ['name', 'email']);
  const ask = await guest.post('/sign-up', { name: 'Sajid Ali', email: 'Sajid@Example.com', phone: '0300 1112223', password: 'guest-pass-1' }); assert.deepEqual(ask.body, { waiting: true });
  assert.equal((await guest.post('/sign-up', { name: 'Thief', email: 'sajid@example.com', password: 'other-pass-1' })).body.again, true, 'a second request cannot change the password');
  const no = await guest.post('/sign-in', { email: 'sajid@example.com', password: 'guest-pass-1' }); assert.equal(no.status, 403); assert.equal(no.body.waiting, true); assert.equal((await guest.get('/dashboard')).status, 401);
  assert.equal((await owner.get('/dashboard')).body.accounts, 1); const p = (await owner.get('/administrators')).body.people.find((x) => x.email === 'sajid@example.com'); assert.equal(p.status, 'pending'); assert.equal(p.pass, undefined); assert.equal(p.code, undefined);
  const r = await owner.post(`/administrators/${p.id}/approve`); assert.equal(r.status, 200); assert.equal(r.body.person.phone, '0300 1112223'); assert.match(r.body.message, /active now/);
  assert.equal((await guest.post('/sign-in', { email: 'sajid@example.com', password: 'guest-pass-1' })).body.user.closed, false); assert.equal((await guest.get('/dashboard')).status, 200); assert.equal((await guest.get('/dashboard')).body.accounts, 0);
  await wait(500); const asked = mailbox.got.find((m) => m.Change === 'New account is waiting for your approval' && m.Email === 'sajid@example.com'); assert.ok(asked); const told = mailbox.got.find((m) => m._cc === 'sajid@example.com'); assert.match(told.Message, /active now/); assert.ok(!JSON.stringify([asked, told]).includes('guest-pass-1'));
});
test('the owner allows an email first; a declined person stays out', async () => {
  const r = await owner.post('/administrators', { name: 'Naveed', email: 'naveed@example.com', phone: '03331234567' }); assert.equal(r.status, 200); assert.match(r.body.message, /allowed you/);
  assert.equal((await second.post('/sign-in', { email: 'naveed@example.com', password: 'anything-1' })).status, 401);
  if (!DEVICE) {
    assert.match(r.body.code, /^\w{4}-\w{4}$/); assert.equal((await second.post('/sign-up', { name: 'Naveed', email: 'naveed@example.com', password: 'naveed-pass-1', code: 'AAAA-BBBB' })).status, 400);
    assert.deepEqual((await second.post('/sign-up', { name: 'Naveed', email: 'naveed@example.com', password: 'naveed-pass-1', code: r.body.code.toLowerCase() })).body, { active: true }); assert.equal((await second.post('/sign-in', { email: 'naveed@example.com', password: 'naveed-pass-1' })).status, 200);
  }
  await second.post('/sign-up', { name: 'Unknown', email: 'unknown@example.com', password: 'unknown-pass-1' }); const u = (await owner.get('/administrators')).body.people.find((x) => x.email === 'unknown@example.com');
  assert.equal((await owner.post(`/administrators/${u.id}/decline`)).status, 200); assert.equal((await second.post('/sign-in', { email: 'unknown@example.com', password: 'unknown-pass-1' })).status, 403); assert.ok(!(await owner.get('/administrators')).body.people.some((x) => x.email === 'unknown@example.com'));
});
test('GitHub: a wrong or weak token is refused and the token is never shown again', async () => {
  assert.equal((await guest.post('/github', { repo: 'khalil/school', token: TOKEN })).status, 403, 'only the owner');
  assert.match((await owner.post('/github', { repo: 'khalil/school', token: 'x'.repeat(30) })).body.errors.token, /does not accept/);
  const none = await owner.post('/github', { repo: 'https://github.com/khalil/school', token: TOKEN }); assert.equal(none.status, 404); assert.equal(none.body.canMake, true); assert.equal((await owner.post('/github', { repo: 'someone/else', token: TOKEN })).body.canMake, false);
  hub.add('khalil/old-site', { 'index.html': '<h1>My other website</h1>' }); assert.match((await owner.post('/github', { repo: 'khalil/old-site', token: 'github_pat_reader_only_token' })).body.error, /only read/);
  const ok = await owner.post('/github', { repo: 'khalil/school', token: TOKEN, make: true }); assert.equal(ok.body.connected, true); assert.equal(ok.body.address, 'https://khalil.github.io/school/'); assert.ok(!JSON.stringify(ok.body).includes(TOKEN));
  hub.add('khalil/empty'); assert.equal((await owner.post('/github', { repo: 'khalil/empty', token: TOKEN })).body.repo, 'khalil/empty', 'an empty repository is started'); await owner.post('/github', { repo: 'khalil/school', token: TOKEN });
});
test('news and events: edit, publish, a folder for each event, clean-up', async () => {
  const pic = async (n) => (await owner.post('/site/picture', { picture: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, n)]).toString('base64') })).body.id; const [a, b, c, dp] = [await pic(1), await pic(2), await pic(3), await pic(4)];
  assert.equal((await guest.put('/site/draft', { about: { name: 'Me' } })).status, 403, 'only the owner changes the about page');
  const d = await owner.put('/site/draft', { about: { name: 'Khalil Ahmed', role: 'Teacher', bio: 'Line one\nLine two', photo: { id: dp } }, links: { phone: '0300 1234567', facebook: 'facebook.com/gbels', map: 'javascript:alert(1)' }, theme: { color: 'ajrak', font: 'classic', mode: 'dark' } }); assert.equal(d.status, 200, JSON.stringify(d.body)); assert.equal(d.body.links.map, undefined); assert.equal(d.body.links.facebook, 'https://facebook.com/gbels'); assert.equal(d.body.changed, true);
  const g = await guest.put('/site/draft', { posts: [{ id: 'p1', title: 'Admissions are open', text: 'Come to the office.', date: '01-04-2027' }], events: [{ id: 'e1', title: 'Sports Day', text: '', date: '14-08-2026', images: [{ id: a }, { id: b }] }] }); assert.equal(g.status, 200, 'an approved administrator can write news');
  assert.equal((await anon.get('/site')).body.posts.length, 0, 'a draft is not public');
  const p = await owner.post('/site/publish'); assert.equal(p.status, 200, JSON.stringify(p.body)); assert.equal(p.body.changed, false);
  const s = (await anon.get('/site')).body; assert.equal(s.posts[0].title, 'Admissions are open'); assert.equal(s.events[0].images.length, 2); assert.equal(s.theme.color, 'ajrak');
  const paths = hub.paths('khalil/school'); assert.equal(paths.filter((x) => x.startsWith('events/2026-08-14-sports-day/photo-')).length, 2); assert.ok(paths.includes('site/content.json') && paths.includes('site/access.json'));
  const text = hub.text('khalil/school', 'site/content.json'); for (const secret of [TOKEN, 'Ali Raza', '4140112345671', 'sajid@example.com']) assert.ok(!text.includes(secret), secret); assert.ok(!hub.text('khalil/school', 'site/access.json').includes('@'), 'emails are not readable in the list');
  const before = hub.calls.filter((x) => x.includes('blobs')).length; await owner.put('/site/draft', { events: [{ ...s.events[0], title: 'Sports Day 2026', images: [s.events[0].images[1], { id: c }] }] }); await owner.post('/site/publish');
  const after = hub.paths('khalil/school').filter((x) => x.startsWith('events/')); assert.equal(after.length, 2); assert.ok(after.every((x) => x.startsWith('events/2026-08-14-sports-day/')), 'the folder keeps its name'); assert.equal(hub.calls.filter((x) => x.includes('blobs')).length - before, 3, 'only the new photograph and the two lists are sent');
});
test('the page goes on GitHub Pages, but never over another website', async () => {
  const html = Buffer.from('<meta name="generator" content="gbels-register-page">'.padEnd(500, ' ')); const r = await owner.file('/github/page', html); assert.deepEqual(r.body, { address: 'https://khalil.github.io/school/', page: true }); assert.ok(hub.paths('khalil/school').includes('index.html')); assert.equal((await owner.file('/github/page', html)).status, 200, 'a newer page replaces ours');
  await owner.post('/github', { repo: 'khalil/old-site', token: TOKEN }); const other = await owner.file('/github/page', html); assert.equal(other.status, 409); assert.equal(other.body.otherSite, true); assert.equal(hub.text('khalil/old-site', 'index.html'), '<h1>My other website</h1>'); await owner.post('/github', { repo: 'khalil/school', token: TOKEN });
});
test('a form code from an email goes to Waiting, not to the register', async () => {
  const { gzipSync } = await import('node:zlib'); const code = gzipSync(JSON.stringify({ kind: 'admission', data: { name: 'Email Child', father: 'Email Father', gender: 'Boy', dob: '2020-02-02', admittedClass: 'Katchi', contact: '03001234567' } })).toString('base64url');
  assert.equal((await owner.post('/waiting/paste', { code: 'hello' })).status, 400); const before = (await owner.get('/waiting')).body.length; assert.equal((await owner.post('/waiting/paste', { code: `Form code: GBELS.${code.slice(0, 40)}\n ${code.slice(40)}.END` })).status, 200);
  assert.equal((await owner.get('/waiting')).body.length, before + 1); assert.equal((await owner.get('/students?q=Email')).body.total, 0);
});
