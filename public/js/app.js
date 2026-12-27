import { SCHOOL } from './shared.js';
import { $, $$, ask, busy, get, html, icon, post, set, toast } from './ui.js';
import * as school from './pages-school.js';
import * as pub from './pages-public.js';
import * as off from './pages-office.js';
import * as edit from './pages-publish.js';
import * as cert from './certificates.js';
import { stuck, here, onDevice, openScan, turnTo } from './device.js';
import { applyLook, lattice, modeNow, setMode } from './look.js';

export const app = { user: null, seal: null, courtyard: null, ownerReady: true, waiting: 0, accounts: 0, site: null };
export const sealImage = (cls = '') => (app.seal ? html`<img class="seal ${cls}" src="${app.seal}" alt="School seal">` : html`<span class="seal no-seal ${cls}">${icon('school')}</span>`);

const NAV = [
  ['/dashboard', 'dashboard', 'Dashboard'], ['/add-student', 'add-student', 'Add student'], ['/students', 'students', 'Students'], ['/waiting', 'waiting', 'Waiting'],
  ['/class-lists', 'class-lists', 'Class lists'], ['/excel', 'excel', 'Excel'], ['/school-page', 'school-page', 'School page'], ['/github', 'github', 'GitHub'], ['/administrators', 'administrators', 'Administrators'],
];
const mine = () => NAV.filter(([h]) => h !== '/github' || app.user?.role === 'owner');
const OFFICE_DOCK = [['/dashboard', 'dashboard', 'Dashboard'], ['/students', 'students', 'Students'], ['/add-student', 'add-student', 'Add'], ['/waiting', 'waiting', 'Waiting'], [null, 'more', 'More']];
const SCHOOL_DOCK = [['/', 'home', 'Home'], ['/news', 'news', 'News'], ['/events', 'events', 'Events'], ['/about', 'about', 'About'], ['/sign-in', 'sign-in', 'Office']];

const ROUTES = [
  ['/', school.home], ['/news', school.news], ['/news/:id', school.story], ['/events', school.events], ['/events/:id', school.event], ['/about', school.about],
  ['/admission-form', pub.admissionForm], ['/leaving-request', pub.leavingRequest], ['/sign-in', pub.signIn], ['/sign-up', pub.signUp], ['/owner-setup', pub.ownerSetup], ['/closed', pub.closed], ['/connect', pub.connect],
  ['/dashboard', off.dashboard], ['/add-student', off.addStudent], ['/students', off.students], ['/students/:id', off.profile], ['/students/:id/edit', off.editStudent], ['/students/:id/leaving', off.leaving],
  ['/waiting', off.waiting], ['/waiting/:id', off.waitingForm], ['/class-lists', off.classLists], ['/excel', off.excel], ['/backups/:id', off.backup], ['/administrators', off.administrators],
  ['/school-page', edit.schoolPage], ['/school-page/pictures', edit.pictures], ['/school-page/about', edit.aboutForm], ['/school-page/links', edit.linksForm], ['/school-page/look', edit.lookForm], ['/school-page/news/:id', edit.newsForm], ['/school-page/events/:id', edit.eventForm], ['/github', edit.github],
  ['/certificate/:kind/:id', cert.certificate],
];
const match = (path) => {
  for (const [pattern, page] of ROUTES) {
    const keys = []; const m = path.match(new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`));
    if (m) return { page, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
};

/* ---------- the two frames: the school page for everybody, and the office ---------- */
const badge = (n = app.waiting, name = 'waiting') => html`<span class="badge" data-badge="${name}" ${n ? '' : 'hidden'}>${n}</span>`;
const lamp = () => html`<button type="button" class="icon-button" data-lamp aria-label="${modeNow() === 'dark' ? 'Light screen' : 'Dark screen'}">${icon(modeNow() === 'dark' ? 'light' : 'dark')}</button>`;
const dockOf = (list) => html`<nav class="dock no-print" aria-label="Pages"><span class="travel" aria-hidden="true"></span>${list.map(([href, ic, label]) => (href ? html`<a href="${href}" data-nav="${href}">${icon(ic)}<span>${label}</span>${href === '/waiting' ? badge() : ''}</a>` : html`<button type="button" data-more aria-haspopup="dialog">${icon(ic)}<span>${label}</span></button>`))}</nav>`;
function frame(zone) {
  if ($(`.${zone}`)) return;
  const top = (nav) => html`<header class="topline no-print"><a href="${zone === 'office' ? '/dashboard' : '/'}">${sealImage('tiny-seal')}<span>${SCHOOL.short}</span></a>${nav}<div class="right">${lamp()}</div></header>`;
  if (zone === 'school') set($('#app'), html`<div class="school"><a class="skip" href="#page">Go to the page</a>${top(html`<nav aria-label="Pages">${SCHOOL_DOCK.map(([href, , label]) => html`<a href="${href}" data-nav="${href}">${label}</a>`)}</nav>`)}<main class="leaf" id="page" tabindex="-1"></main>${dockOf(SCHOOL_DOCK)}</div>`);
  else {
    set($('#app'), html`<div class="office"><a class="skip" href="#page">Go to the page</a>
      <aside class="spine no-print">${lattice()}<a class="spine-head" href="/">${sealImage('spine-seal')}<span><b>${SCHOOL.short}</b>SEMIS ${SCHOOL.semis}</span></a>
        <nav class="tabs" aria-label="Office"><span class="travel" aria-hidden="true"></span>${mine().map(([href, ic, label]) => html`<a href="${href}" data-nav="${href}">${icon(ic)}<span>${label}</span>${href === '/waiting' ? badge() : href === '/administrators' ? badge(app.accounts, 'accounts') : ''}</a>`)}</nav>
        <div class="spine-foot"><p>${app.user.name}<span>${app.user.role === 'owner' ? 'Owner' : 'Administrator'}</span></p>${lamp()}<button class="icon-button" data-sign-out aria-label="Sign out">${icon('sign-out')}</button></div></aside>
      <div>${top('')}<main class="leaf" id="page" tabindex="-1"></main></div>${dockOf(OFFICE_DOCK)}</div>`);
    $('[data-sign-out]').addEventListener('click', (e) => signOut(e.currentTarget)); $('[data-more]').addEventListener('click', more);
  }
}
export const newFrame = () => { $('.school, .office')?.remove(); };
const signOut = (b) => busy(b, async () => { await post('/sign-out'); app.user = null; go('/', true); });
function more() {
  const d = document.createElement('dialog'); d.className = 'sheet more-sheet';
  set(d, html`<header><h2>More</h2><button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button></header>
    <nav class="more-list">${mine().slice(4).map(([href, ic, label]) => html`<a href="${href}">${icon(ic)}<span>${label}</span>${href === '/administrators' ? badge(app.accounts, 'accounts') : ''}</a>`)}<a href="/">${icon('home')}<span>See the school page</span></a><button type="button" data-out>${icon('sign-out')}<span>Sign out</span></button></nav><p class="hint">Signed in as ${app.user.name}</p>`);
  document.body.append(d); const end = () => { d.close(); d.remove(); };
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close], a')) end(); if (e.target.closest('[data-out]')) { end(); signOut(); } });
  d.addEventListener('cancel', () => d.remove()); d.showModal();
}
function mark(path, zone) {
  const first = `/${path.split('/')[1]}`; let at = path.startsWith('/certificate') ? '/students' : first === '/backups' ? '/excel' : first;
  if (zone === 'school' && ['/sign-up', '/owner-setup', '/closed', '/connect'].includes(first)) at = '/sign-in'; if (['/admission-form', '/leaving-request'].includes(first)) at = '/';
  $$('[data-nav]').forEach((a) => (a.dataset.nav === at ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const list = zone === 'school' ? SCHOOL_DOCK : OFFICE_DOCK; const i = list.findIndex(([href]) => href === at); $('.dock').style.setProperty('--at', i < 0 ? list.length - 1 : i); $('[data-more]')?.toggleAttribute('data-here', i < 0);
  const rail = $('.tabs .travel'); if (rail) { const j = mine().findIndex(([href]) => href === at); rail.hidden = j < 0; rail.style.setProperty('--at', Math.max(0, j)); }
}
const count = (name, n) => { app[name] = n; $$(`[data-badge="${name}"]`).forEach((b) => { b.textContent = n; b.hidden = !n; }); };
export const setWaiting = (n) => count('waiting', n); export const setAccounts = (n) => count('accounts', n);

/* ---------- moving between pages ---------- */
let visit = 0;
export function go(url, replace = false) { turnTo(url, replace); return show(); }
export async function show({ keepPlace = false } = {}) {
  const me = ++visit; const { pathname, search } = here(); const hit = match(pathname.replace(/(.)\/$/, '$1'));
  if (!hit) return go('/', true);
  const { page, params } = hit; const zone = page.bare ? 'school' : 'office';
  if (!page.bare && !app.user) return go('/sign-in', true);
  if (!page.bare && app.user.closed) return go('/closed', true);
  document.body.classList.add('turning');
  try {
    const ctx = { params, query: new URLSearchParams(search) }; const content = await page.render(ctx);
    if (me !== visit) return undefined;
    document.title = `${typeof page.title === 'function' ? page.title(ctx) : page.title}, ${SCHOOL.short}`;
    const swap = () => {
      frame(zone); const root = $('#page'); root.className = `leaf ${page.cls || ''}`; set(root, content); mark(pathname, zone);
      $$('[data-courtyard]', root).forEach((e) => { if (app.courtyard) { e.style.backgroundImage = `url("${app.courtyard}")`; e.classList.add('has-photo'); } });
      page.bind?.(root, ctx); if (!keepPlace) scrollTo(0, 0);
    };
    swap();
  } catch (e) {
    if (me !== visit || e.status === 401 || e.body?.closed) return undefined;
    if (!e.status) console.error(e);
    frame(zone); mark(pathname, zone);
    set($('#page'), html`<div class="empty">${icon('warning')}<h1>This page did not open</h1><p>${e.message}</p><p><button class="button" data-again>Try again</button></p></div>`);
    $('[data-again]').addEventListener('click', () => show());
  } finally { if (me === visit) document.body.classList.remove('turning'); }
  return undefined;
}
const dirty = () => $('form[data-dirty]');
const mayLeave = async () => !dirty() || (await ask({ title: 'Leave this form?', body: html`<p>What you wrote here is not saved.</p>`, ok: 'Leave without saving', cancel: 'Stay here', danger: true }));
document.addEventListener('click', async (e) => {
  const lampButton = e.target.closest('[data-lamp]'); if (lampButton) { setMode(modeNow() === 'dark' ? 'light' : 'dark'); $$('[data-lamp]').forEach((b) => { set(b, icon(modeNow() === 'dark' ? 'light' : 'dark')); b.setAttribute('aria-label', modeNow() === 'dark' ? 'Light screen' : 'Dark screen'); }); return; }
  const scan = e.target.closest('[data-scan]'); if (scan) { busy(scan, () => openScan(scan.dataset.scan)); return; }
  const a = e.target.closest('a[href^="/"]');
  if (!a || a.target || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); if (await mayLeave()) go(a.getAttribute('href'));
});
addEventListener('popstate', () => { turnTo(null); show(); });
addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
// The phone's Back button: close what is open, then go back a page. Returns 'leave' when there is nothing left to go back to.
window.registerBack = () => {
  const d = $$('dialog[open]').pop(); if (d) { ($('[data-close], [data-shut]', d) || d).click(); return 'done'; }
  const { pathname } = here(); if (pathname === '/' || pathname === '/dashboard') return 'leave';
  mayLeave().then((yes) => { if (yes) { delete dirty()?.dataset.dirty; const up = pathname.split('/').length > 2 ? `/${pathname.split('/')[1].replace('backups', 'excel').replace('certificate', 'students')}` : app.user && !hitIsPublic(pathname) ? '/dashboard' : '/'; if (history.length > 1 && !stuck()) history.back(); else go(up, true); } });
  return 'done';
};
const hitIsPublic = (p) => Boolean(match(p)?.page.bare);
addEventListener('signed-out', () => { app.user = null; toast('You were signed out. Please sign in again.', 'bad'); go('/sign-in', true); });
addEventListener('closed', () => { if (app.user) app.user.closed = true; go('/closed', true); });
// The dock steps aside while the keyboard is open, so it never covers the box being filled.
const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea';
addEventListener('focusin', (e) => document.body.classList.toggle('typing', e.target.matches?.(TYPING)));
addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches(TYPING)) document.body.classList.remove('typing'); }, 60));

export async function refreshStart() { Object.assign(app, await get('/start')); applyLook(app.site?.theme); }
// Apps on other phones look for a newer school page when they open and when they come back to the front.
let looked = 0;
async function lookForNews() {
  if (!onDevice || Date.now() - looked < 60000) return; looked = Date.now();
  const r = await post('/site/refresh').catch(() => null); if (!r?.changed) return;
  const old = JSON.stringify([app.seal, app.site?.publishedAt]); await refreshStart();
  if (JSON.stringify([app.seal, app.site?.publishedAt]) !== old && !dirty() && !$('dialog[open]')) { newFrame(); show({ keepPlace: true }); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) lookForNews(); });
export async function start() {
  applyLook({ color: 'tile', font: 'modern', mode: 'auto' });
  if (onDevice && !window.REGISTER.canKeep) { const p = document.createElement('p'); p.className = 'strip no-print'; p.textContent = 'This is only a preview. Nothing you write here will stay. Save the file and open it in Chrome.'; document.body.prepend(p); }
  try {
    await refreshStart();
    if (app.user && !app.user.closed) get('/waiting').then((w) => setWaiting(w.length)).catch(() => {});
    await show(); lookForNews();
  } catch (e) {
    set($('#app'), html`<div class="empty"><h1>The register did not open</h1><p>${e.message}</p><p><button class="button" id="again">Try again</button></p></div>`); $('#again').addEventListener('click', () => location.reload());
  }
}
