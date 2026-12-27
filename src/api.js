// Every address the screens talk to. The website server and the phone app both use this same list.
import { formatDate, todayPK } from '../public/js/shared.js';
import { config } from './config.js';
import { db, setting, setSetting } from './db.js';
import { Refuse, refuse } from './errors.js';
import { prepareFile, sendFile } from './files.js';
import { mailLog, mailStatement, sendMail } from './mail.js';
import * as auth from './auth.js';
import * as reg from './register.js';
import { photoZip, readRegisterFile, registerWorkbook } from './excel.js';
import { makeFullCopy, openFullCopy } from './fullcopy.js';
import * as hub from './github.js';
import * as site from './site.js';

export function makeApi(web, picture) {
const api = web.Router();
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.headers['x-register'] !== '1') refuse(403, 'This request did not come from the register.');
  next();
});
const small = web.json({ limit: '200kb' });
const large = web.json({ limit: '6mb' });
const ok = (fn) => async (req, res) => res.json((await fn(req, res)) ?? { ok: true });

/* ---------- open to everyone ---------- */
api.get('/start', ok(async (req) => ({ user: await auth.whoIs(req), seal: await picture('seal'), courtyard: await picture('courtyard'), ownerReady: await auth.ownerExists(), onDevice: Boolean(config.onDevice), site: await site.publicSite() })));
api.get('/site', ok(() => site.publicSite()));
api.post('/site/refresh', ok(() => site.refreshSite()));
api.post('/sign-up', small, ok((req) => auth.signUp(req, req.body)));
if (config.onDevice) api.post('/school', small, ok((req) => hub.joinPage(req.body.address)));
api.post('/sign-in', small, ok(async (req, res) => ({ user: await auth.signIn(req, res, req.body) })));
api.post('/sign-out', ok((req, res) => auth.signOut(req, res)));
api.post('/owner-setup', small, ok((req) => auth.setupOwner(req, req.body)));

// Many families can share one mobile connection, so this limit is wide. It only stops floods.
const door = (req, _res, next) => {
  if (!auth.allowed(`form:${req.ip}`, 60, 60) || !auth.allowed('form:all', 400, 60 * 24)) refuse(429, 'Too many forms were sent from here. Please try again in an hour, or visit the school office.');
  next();
};
const trap = (fn) => ok((req) => (req.body?.website ? { no: 0 } : fn(req.body)));
api.post('/family/admission', door, large, trap(reg.familyAdmission));
api.post('/family/leaving', door, small, trap(reg.familyLeaving));

/* ---------- office only ---------- */
api.use(auth.office);
api.get('/dashboard', ok(async (req) => ({ ...(await reg.dashboard()), accounts: req.user.role === 'owner' ? await auth.pendingCount() : 0 })));

/* the school page and GitHub */
api.get('/site/draft', ok(() => site.draftSite()));
api.put('/site/draft', web.json({ limit: '1mb' }), ok((req) => site.saveDraft(req.user, req.body)));
api.post('/site/picture', large, ok(async (req) => { const f = prepareFile(req.body.picture, { what: 'picture' }) || refuse(400, 'Choose a picture first.'); await db.batch([f.statement], 'write'); return { id: f.id, url: await picture(null, f.id) }; }));
api.post('/site/publish', ok((req) => site.publish(req.user)));
api.get('/github', auth.ownerOnly, ok(() => hub.status()));
api.post('/github', auth.ownerOnly, small, ok(async (req) => { const s = await hub.connect(req.body); await db.batch([mailStatement('GitHub connected', req.user.name, { Repository: s.repo })], 'write'); sendMail(); return s; }));
api.post('/github/disconnect', auth.ownerOnly, ok(() => hub.disconnect()));
api.post('/github/page', auth.ownerOnly, web.raw({ type: () => true, limit: '15mb' }), ok((req) => hub.publishPage(new TextDecoder().decode(req.body), req.query.replace === '1')));
api.get('/students', ok((req) => reg.searchStudents(req.query)));
api.post('/students', large, ok((req) => reg.addStudent(req.user, req.body)));
api.get('/students/:id', ok((req) => reg.getStudent(req.params.id)));
api.put('/students/:id', large, ok((req) => reg.editStudent(req.user, req.params.id, req.body)));
api.post('/students/:id/status', small, ok((req) => reg.setStatus(req.user, req.params.id, req.body)));
api.post('/students/:id/delete', small, ok((req) => reg.deleteStudent(req.user, req.params.id, req.body)));
api.post('/students/:id/leaving', small, ok((req) => reg.issueLeaving(req.user, req.params.id, req.body)));
api.post('/students/:id/printed', small, ok((req) => reg.certificatePrinted(req.user, req.params.id, req.body.kind)));
api.get('/files/:id', (req, res) => sendFile(res, req.params.id));
api.get('/class-lists', ok(() => reg.classLists()));
api.post('/promote', small, ok((req) => reg.promote(req.user, req.body)));

api.get('/waiting', ok(() => reg.listWaiting()));
api.post('/waiting/paste', small, ok((req) => reg.pasteForm(req.body.code)));
api.get('/waiting/:id', ok((req) => reg.getWaiting(req.params.id)));
api.post('/waiting/:id/admit', large, ok((req) => reg.admit(req.user, req.params.id, req.body)));
api.post('/waiting/:id/issue', small, ok((req) => reg.issueLeaving(req.user, req.body.studentId, req.body, req.params.id)));
api.post('/waiting/:id/decline', ok((req) => reg.decline(req.user, req.params.id)));

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const download = (res, name, type, data) => res.set({ 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"` }).send(data);
api.get('/excel/register', async (_req, res) => download(res, `GBELS Admission Register ${formatDate(todayPK())}.xlsx`, XLSX, await registerWorkbook((await reg.load()).students)));
api.get('/excel/blank', async (_req, res) => download(res, 'GBELS Admission Register blank.xlsx', XLSX, await registerWorkbook([])));
api.get('/excel/photographs', async (_req, res) => download(res, `GBELS photographs ${formatDate(todayPK())}.zip`, 'application/zip', await photoZip((await reg.load()).students)));
api.post('/import/preview', web.raw({ type: () => true, limit: '15mb' }), ok(async (req) => {
  if (!req.body?.length) refuse(400, 'Choose an Excel file first.');
  let name = 'Excel file'; try { name = decodeURIComponent(req.headers['x-file-name'] || name).slice(0, 120); } catch { /* keep the plain name */ }
  return reg.previewImport(await readRegisterFile(req.body), name);
}));
api.post('/import/confirm', small, ok((req) => reg.confirmImport(req.user, req.body)));

api.get('/backups', ok(() => reg.listBackups()));
api.get('/backups/:id', ok((req) => reg.backupDetail(req.params.id)));
api.get('/backups/:id/file', async (req, res) => { const { b, students } = await reg.backupStudents(req.params.id); download(res, `GBELS backup ${b.createdAt.slice(0, 16).replace(/[T:]/g, '-')}.xlsx`, XLSX, await registerWorkbook(students)); });
api.post('/backups/:id/restore', small, ok((req) => reg.restoreBackup(req.user, req.params.id, req.body)));
api.post('/backups/:id/bring-back', small, ok((req) => reg.bringBack(req.user, req.params.id, req.body)));

api.get('/administrators', ok(async (req) => ({ people: await auth.listAdmins(), mail: await mailLog(), onFreeDisk: Boolean(config.onFreeDisk), lastFullCopy: await setting('lastFullCopy') })));
api.post('/mail/send', ok(async () => { await sendMail({ force: true }); return mailLog(); }));
api.post('/administrators', auth.ownerOnly, small, ok((req) => auth.addAdmin(req.user, req.body)));
api.post('/administrators/:id/remove', auth.ownerOnly, ok((req) => auth.removeAdmin(req.user, req.params.id)));
api.post('/administrators/:id/approve', auth.ownerOnly, ok((req) => auth.approve(req.user, req.params.id)));
api.post('/administrators/:id/decline', auth.ownerOnly, ok((req) => auth.declineAccount(req.user, req.params.id)));
api.post('/administrators/:id/password', auth.ownerOnly, small, ok((req) => auth.setAdminPassword(req.user, req.params.id, req.body.password)));
api.post('/my-password', auth.ownerOnly, small, ok((req) => auth.changeOwnPassword(req, req.body)));
api.post('/school-picture/:which', auth.ownerOnly, large, ok(async (req) => {
  const which = { seal: 'seal', courtyard: 'courtyard' }[req.params.which] || refuse(404, 'No such picture.');
  const f = prepareFile(req.body.picture, { what: 'picture' }) || refuse(400, 'Choose a picture first.');
  await db.batch([f.statement, setSetting(`${which}File`, f.id), mailStatement(which === 'seal' ? 'School seal picture changed' : 'Courtyard photograph changed', req.user.name)], 'write');
  sendMail();
  return { url: await picture(which) };
}));
// The full copy: students, waiting forms, photographs, scans and school pictures in one file.
api.get('/full-copy', auth.ownerOnly, async (req, res) => download(res, `GBELS full copy ${formatDate(todayPK())}.zip`, 'application/zip', await makeFullCopy(req.user)));
api.post('/full-copy', auth.ownerOnly, web.raw({ type: () => true, limit: '80mb' }), ok((req) => openFullCopy(req.user, req.body)));
api.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
return api;
}

// Turns a problem into words for the clerk.
export function answerFor(err) {
  if (err instanceof Refuse) return [err.status, { error: err.message, ...err.extra }];
  if (err.type === 'entity.too.large') return [413, { error: 'The file is too big. A B-Form scan must be under 2.5 MB, an Excel file under 15 MB and a full copy under 80 MB.' }];
  if (err.type === 'entity.parse.failed') return [400, { error: 'The form could not be read. Try again.' }];
  if (/UNIQUE constraint failed: students\.grKey/.test(String(err.message))) return [409, { error: 'This G.R. number was just used by someone else.', errors: { gr: 'Already used.' } }];
  console.error(err);
  return [500, { error: err.storageFull ? 'The phone’s storage is full. Nothing was saved. Free some space and try again.' : 'Something went wrong and nothing was saved. Try again.' }];
}
