import { CLASSES, FIELD, RELIGIONS, SCHOOL, STATUSES, classNo, formatDate, longDate, showValue, timePK, todayPK } from './shared.js';
import { $, $$, api, ask, box, busy, get, html, icon, input, local, post, raw, save, set, toast } from './ui.js';
import { bindMasks, bindStudentForm, dateBox, studentForm } from './form.js';
import { simpleForm } from './pages-public.js';
import { app, go, newFrame, refreshStart, sealImage, setAccounts, setWaiting, show } from './app.js';
import { lattice } from './look.js';
import { forPhone } from './pages-school.js';
import { turnTo, onDevice, phoneApp, printPage } from './device.js';

const when = (iso) => timePK(iso).replace(/-/g, '-\u2060'); // keeps a date on one line
const n = (x) => Number(x).toLocaleString('en-US');
const some = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
export const statusMark = (s) => html`<span class="status s-${s.replace(' ', '-').toLowerCase()}">${s}</span>`;
export const printHead = (title) => html`<header class="print-head">${sealImage('print-seal')}<div><b>${SCHOOL.full}, ${SCHOOL.village}</b><span>SEMIS ${SCHOOL.semis}. ${SCHOOL.place}</span></div><h2>${title}</h2></header>`;
const head = (title, actions = '', lead = '') => html`<div class="page-head"><div><h1>${title}</h1>${lead ? html`<p class="lead">${lead}</p>` : ''}</div>${actions ? html`<div class="actions">${actions}</div>` : ''}</div>`;
const empty = (ic, title, text, action = '') => html`<div class="empty">${icon(ic)}<h2>${title}</h2><p>${text}</p>${action}</div>`;
// The first few rows, with the rest behind one tap.
const fold = (list, first, word, cls, row) => html`<ul class="${cls}">${list.slice(0, first).map(row)}</ul>${list.length > first ? html`<details class="rest"><summary>Show ${some(list.length - first, word)}</summary><ul class="${cls}">${list.slice(first).map(row)}</ul></details>` : ''}`;
const photo = (s, cls = 'thumb') => (s.photoId ? html`<img class="${cls}" data-file="${s.photoId}" alt="">` : html`<span class="${cls} blank">${icon('photograph')}</span>`);

// The register page itself: serial number, the red margin line, then the student.
const ledger = (list) => html`<table class="ledger"><thead><tr><th class="no">Serial</th><th>G.R. number</th><th>Student</th><th>Father</th><th>Current class</th><th>Admitted in</th><th>Date of birth</th><th>Status</th></tr></thead>
  <tbody>${list.map((s) => html`<tr><td class="no">${s.serial}</td><td class="gr"><span class="cell-label">G.R. </span>${s.gr}</td><td class="who"><a href="/students/${s.id}">${s.name}</a>${local(s.nameLocal)}</td><td class="father">${s.father}</td>
    <td class="class">${s.currentClass}${s.section ? ` ${s.section}` : ''}</td><td class="admitted">${s.admittedClass}</td><td class="dob">${formatDate(s.dob)}</td><td class="state">${statusMark(s.status)}</td></tr>`)}</tbody></table>`;

/* ---------- dashboard ---------- */
export const dashboard = {
  title: 'Dashboard',
  async render() {
    const d = await get('/dashboard'); this.data = d; const c = d.counts; setWaiting(c.waiting);
    const cell = (href, value, label, cls = '') => html`<a class="tally-cell ${cls}" href="${href}"><b>${n(value)}</b><span>${label}</span></a>`;
    const top = Math.max(1, ...d.classes.map((x) => x.count)); const unknown = c.studying - c.boys - c.girls; setAccounts(d.accounts);
    return html`<section class="banner">${lattice()}<div class="banner-photo" data-courtyard></div><div class="banner-text">${sealImage('banner-seal')}<div><h1>${SCHOOL.full}</h1><p>${SCHOOL.village}</p><p class="banner-place">SEMIS ${SCHOOL.semis}. ${SCHOOL.place}</p></div></div></section>
    <section class="tally" aria-label="Counts"><div class="tally-main"><a href="/students?status=Studying"><b>${n(c.studying)}</b><span>studying now</span></a>${c.studying ? html`<div class="share" aria-hidden="true"><i data-n="${c.boys}" ${c.boys ? '' : raw('data-none')}></i><i data-n="${c.girls}" ${c.girls ? '' : raw('data-none')}></i></div>` : ''}<div class="share-key"><a href="/students?status=Studying&gender=Boy"><b>${n(c.boys)}</b> boys</a><a href="/students?status=Studying&gender=Girl"><b>${n(c.girls)}</b> girls</a></div>${unknown > 0 ? html`<p class="hint">${some(unknown, 'student')} without a gender written.</p>` : ''}</div>
      ${cell('/students', c.all, 'All students')}${cell('/students?entry=old', c.old, 'Old entries')}${cell('/students?show=month', c.month, 'New this month')}${cell('/waiting', c.waiting, 'Waiting forms', c.waiting ? 'look' : '')}${cell('/students?show=missing', c.missing, 'Missing B-Form or CNIC', c.missing ? 'look' : '')}</section>
    ${d.accounts ? html`<div class="notes">${icon('add-student')}<div><b>${some(d.accounts, 'person', 'people')} ${d.accounts === 1 ? 'asks' : 'ask'} for an account</b><p>Nobody can sign in before you approve.</p><a class="button small" href="/administrators">${icon('administrators')}<span>Look at the request</span></a></div></div>` : ''}
    ${d.copyDue ? html`<div class="notes copy-due">${icon('backup')}<div><b>Save a full copy</b><p>This register is only on this ${phoneApp ? 'phone' : 'device'}. If it is lost or broken, only a full copy can bring the register back.</p><a class="button small" href="/administrators">${icon('download')}<span>Go to full copy</span></a></div></div>` : ''}
    ${!c.all ? html`<section class="sheet-page start"><h2>Start the register</h2><p>Add students one by one, or bring the old register in from an Excel file.</p><div class="actions"><a class="button" href="/add-student">${icon('add-student')}<span>Add the first student</span></a><a class="button quiet" href="/excel">${icon('excel')}<span>Import from Excel</span></a></div></section>` : html`
    <div class="two"><section class="sheet-page"><h2>Studying students in each class</h2>
      <ol class="bars" aria-label="Studying students in each class">${d.classes.map((x) => html`<li><a href="/students?status=Studying&current=${encodeURIComponent(x.class)}" aria-label="${x.class}, ${x.count}"><span class="bar-count">${x.count}</span><span class="bar" data-height="${(x.count / top).toFixed(4)}"></span><span class="bar-name">${x.class.replace('Class ', '')}</span></a></li>`)}</ol></section>
    <div class="stack">
      <section class="sheet-page"><h2>Papers still missing</h2>${c.missing ? html`<p>${some(c.missing, 'studying student')} ${c.missing === 1 ? 'has' : 'have'} a paper missing.</p><ul class="facts"><li><b>${n(c.noBform)}</b> without a B-Form number</li><li><b>${n(c.noScan)}</b> without a B-Form or birth certificate scan</li><li><b>${n(c.noCnic)}</b> without the father’s CNIC</li></ul><a class="button small quiet" href="/students?show=missing">${icon('document')}<span>Show these students</span></a>` : html`<p>Every studying student has a B-Form, a scan and the father’s CNIC.</p>`}</section>
      <section class="sheet-page"><h2>Move everyone up one class</h2><p>Do this once a year, when the new session starts in April.${d.lastPromotion ? ` Last done on ${when(d.lastPromotion.at).split(',')[0]} by ${d.lastPromotion.by}.` : ''}</p><button class="button small" data-promote>${icon('promote')}<span>Promote studying students</span></button></section></div></div>
    <section class="sheet-page"><h2>Reached Class V or above</h2>${d.completed.length ? html`${fold(d.completed.slice(0, 400), 8, 'more student', 'lines', (s) => html`<li class="cert-line"><div><a href="/students/${s.id}">${s.name}</a><span>G.R. ${s.gr}, ${s.currentClass}${s.status === 'Studying' ? '' : `, ${s.status}`}</span></div><div class="actions"><a class="button small quiet" href="/certificate/class-v/${s.id}">${icon('certificate')}<span>Class V</span></a>${s.currentClass === 'Class VIII' ? html`<a class="button small quiet" href="/certificate/class-viii/${s.id}">${icon('certificate')}<span>Class VIII</span></a>` : ''}</div></li>`)}${d.completedTotal > 400 ? html`<p class="hint">There are ${n(d.completedTotal)} in all. Find the others on the Students page.</p>` : ''}` : html`<p>No student has reached Class V yet. Completion certificates will open here.</p>`}</section>
    <section class="sheet-page flush"><h2>Latest records</h2>${ledger(d.latest)}</section>`}`;
  },
  bind(el) {
    $$('[data-height]', el).forEach((b) => { b.style.setProperty('--h', b.dataset.height); }); $$('[data-n]', el).forEach((i) => i.style.setProperty('--n', i.dataset.n));
    $('[data-promote]', el)?.addEventListener('click', () => promote(this.data));
  },
};

async function promote(d) {
  const at = (c) => d.classes[classNo(c)].count; const moving = d.classes.slice(0, 8).reduce((a, x) => a + x.count, 0); const recent = d.lastPromotion && Date.now() - new Date(d.lastPromotion.at) < 120 * 864e5;
  if (!d.counts.studying) return toast('No student is studying at the moment.', 'bad');
  const r = await ask({
    title: 'Promote studying students', ok: `Promote ${some(moving, 'student')}`,
    body: html`${recent ? html`<div class="notes">${icon('warning')}<div><b>This was already done on ${when(d.lastPromotion.at).split(',')[0]}.</b> ${some(d.lastPromotion.moved, 'student')} moved up then. Doing it again moves them one more class.</div></div>` : ''}
      <ul class="moves">${CLASSES.slice(0, 8).map((c, i) => (at(c) ? html`<li><b>${at(c)}</b> ${c} to ${CLASSES[i + 1]}</li>` : ''))}${at('Class VIII') ? html`<li><b>${at('Class VIII')}</b> stay in Class VIII. If they have finished school, mark them Left first.</li>` : ''}</ul>
      <p>“Admitted in class” does not change. A backup is made first.</p>
      ${box('session', 'New session', input('session', d.session, 'maxlength="9" placeholder="2026-27"'), { hint: 'Leave blank to keep each student’s session as it is' })}
      <label class="tick"><input type="checkbox" name="confirm"><span>Yes, move ${some(moving, 'student')} up one class.</span></label>`,
    onOk: (x) => post('/promote', { session: $('[name=session]', x).value, confirm: $('[name=confirm]', x).checked }),
  });
  if (r) { toast(`${some(r.moved, 'student')} moved up one class.`); show(); }
  return undefined;
}

/* ---------- add ---------- */
export const addStudent = {
  title: 'Add student', carry: null,
  async render() {
    const start = this.carry || {};
    return html`${head('Add student', '', 'The serial number is given by itself when you save.')}<div data-saved></div><form class="entry" data-form novalidate>${studentForm('add', start)}
      <p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('add-student')}<span>Save to the register</span></button></div></form>`;
  },
  bind(el) {
    const form = $('[data-form]', el); const f = bindStudentForm(form, 'add', this.carry || {});
    if (this.saved) { set($('[data-saved]', el), html`<div class="done">${icon('check')}<div><b>${this.saved.name} is on the register</b><p>Serial number ${this.saved.serial}, G.R. number ${this.saved.gr}. The class, dates and medium below are kept for the next student.</p><a class="button small quiet" href="/students/${this.saved.id}">Open the profile</a></div></div>`); this.saved = null; }
    form.addEventListener('submit', (e) => submitForm(e, form, f, async (d) => {
      const r = await post('/students', d); const s = d.student;
      this.carry = Object.fromEntries(['entryType', 'admissionDate', 'session', 'admittedClass', 'currentClass', 'section', 'medium', 'religion', 'status', 'leavingDate'].map((k) => [k, s[k]]));
      this.saved = { ...r, name: s.name, gr: s.gr }; return () => show();
    }));
  },
};
async function submitForm(e, form, f, send) {
  e.preventDefault(); const p = $('.problem', form); p.hidden = true; const b = $('.save-bar button:not([type])', form); b.disabled = true; b.setAttribute('aria-busy', 'true');
  try { const next = await f.submit(send); next?.(); } catch (err) { p.textContent = err.message; p.hidden = Boolean(err.body?.duplicates); if (!err.shown && !err.status) console.error(err); } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
}

/* ---------- the list ---------- */
const FILTERS = [['year', 'Year of admission'], ['current', 'Current class'], ['admitted', 'Admitted class'], ['religion', 'Religion'], ['caste', 'Caste'], ['status', 'Status']];
const EXTRA = { entry: { old: 'Old register entries', current: 'Current entries' }, gender: { Boy: 'Boys', Girl: 'Girls' }, show: { missing: 'Missing B-Form or CNIC', month: 'Admitted this month' } };
export const students = {
  title: 'Students',
  async render({ query }) {
    const r = await get(`/students?${query}`); const q = (k) => query.get(k) || ''; this.r = r;
    const lists = { year: r.years, current: CLASSES, admitted: CLASSES, religion: RELIGIONS, caste: r.castes, status: STATUSES };
    const on = FILTERS.filter(([k]) => q(k)).length; const chips = Object.entries(EXTRA).filter(([k, v]) => v[q(k)]);
    return html`${head('Students', html`<a class="button" href="/add-student">${icon('add-student')}<span>Add student</span></a>`)}
      <form class="finder" data-finder role="search"><div class="search"><label class="hidden-legend" for="q">Search</label>${icon('search')}<input id="q" name="q" type="search" value="${q('q')}" placeholder="Name, G.R., B-Form or CNIC" autocomplete="off" enterkeyhint="search"></div>
        <details class="filters" ${on || matchMedia('(min-width: 960px)').matches ? raw('open') : ''}><summary class="button quiet">${icon('filter')}<span>Filters${on ? ` (${on})` : ''}</span></summary><div class="filter-boxes">${FILTERS.map(([k, label]) => html`<div class="box"><label for="x-${k}">${label}</label><select id="x-${k}" name="${k}"><option value="">All</option>${lists[k].map((o) => html`<option ${o === q(k) ? raw('selected') : ''}>${o}</option>`)}</select></div>`)}</div></details></form>
      <div class="found"><p role="status">${r.total === r.register && !on && !chips.length ? some(r.total, 'student') : `${n(r.total)} of ${some(r.register, 'student')}`}</p>${chips.map(([k, v]) => html`<button class="chip" data-drop="${k}">${v[q(k)]} ${icon('close')}</button>`)}${on || q('q') || chips.length ? html`<a class="plain-link" href="/students">Clear all</a>` : ''}</div>
      ${r.total ? html`<div class="sheet-page flush" data-list>${ledger(r.students)}</div>${r.more ? html`<p class="more-row"><button class="button quiet" data-next>Show more students</button></p>` : ''}` : r.register ? empty('search', 'No student matches', 'Check the spelling, or clear a filter.', html`<a class="button quiet" href="/students">Clear all</a>`) : empty('students', 'The register is empty', 'Add the first student, or import the old register from Excel.', html`<div class="actions"><a class="button" href="/add-student">Add student</a><a class="button quiet" href="/excel">Import from Excel</a></div>`)}`;
  },
  bind(el, { query }) {
    const form = $('[data-finder]', el); let timer; let page = 1;
    const apply = (focus) => {
      const q = new URLSearchParams(); for (const [k, v] of new FormData(form)) if (String(v).trim()) q.set(k, String(v).trim()); for (const k of Object.keys(EXTRA)) if (query.get(k)) q.set(k, query.get(k));
      turnTo(`/students${q.size ? `?${q}` : ''}`, true);
      show({ keepPlace: true }).then(() => { if (focus) { const i = $('#q'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); } });
    };
    $('#q', el).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => apply(true), 350); });
    form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); $('#q').blur(); apply(false); });
    $$('select', form).forEach((s) => s.addEventListener('change', () => apply(false)));
    $$('[data-drop]', el).forEach((b) => b.addEventListener('click', () => { query.delete(b.dataset.drop); apply(false); }));
    $('[data-next]', el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const q = new URLSearchParams(query); q.set('page', ++page); const r = await get(`/students?${q}`);
      const t = document.createElement('div'); set(t, ledger(r.students)); $('[data-list] tbody', el).append(...$$('tbody tr', t)); if (!r.more) $('.more-row', el).remove();
    }));
  },
};

/* ---------- one student ---------- */
const GROUPS = [['The student', ['gender', 'dob', 'birthPlace', 'caste', 'religion', 'medium', 'bform']], ['Father and home', ['father', 'cnic', 'contact', 'guardianContact', 'address']], ['Admission and class', ['admissionDate', 'session', 'admittedClass', 'currentClass', 'section', 'status', 'leavingDate', 'leavingReason', 'entryType']], ['Earlier school and notes', ['prevSchool', 'prevGr', 'conduct', 'remarks']]];
export const profile = {
  title() { return this.s?.name || 'Student'; },
  async render({ params }) {
    const s = await get(`/students/${params.id}`); this.s = s; const five = classNo(s.currentClass) >= 5; const eight = s.currentClass === 'Class VIII'; const studying = s.status === 'Studying';
    return html`<article class="profile">${printHead('Student profile')}
      <div class="profile-top">${photo(s, 'portrait')}<div class="profile-name"><h1>${s.name}</h1>${s.nameLocal ? html`<p class="big-local">${local(s.nameLocal)}</p>` : ''}
        <dl class="keys"><div><dt>G.R. number</dt><dd>${s.gr}</dd></div><div><dt>Serial number</dt><dd>${s.serial}</dd></div><div><dt>Current class</dt><dd>${s.currentClass}${s.section ? ` ${s.section}` : ''}</dd></div></dl>${statusMark(s.status)}</div></div>
      <div class="actions no-print"><a class="button" href="/students/${s.id}/edit">${icon('edit')}<span>Edit</span></a><button class="button quiet" data-print>${icon('print')}<span>Print profile</span></button>${s.docId ? html`<button class="button quiet" data-scan="${s.docId}">${icon('document')}<span>Open B-Form scan</span></button>` : ''}</div>
      ${s.warnings.length || s.missing.includes('B-Form scan') ? html`<div class="notes no-print">${icon('warning')}<div><b>Please check</b><ul>${s.warnings.map((w) => html`<li>${w.text}</li>`)}${s.missing.includes('B-Form scan') ? html`<li>No B-Form or birth certificate scan is on file.</li>` : ''}</ul></div></div>` : ''}
      <div class="detail-groups">${GROUPS.map(([title, keys]) => html`<section class="sheet-page"><h2>${title}</h2><dl class="details">${keys.filter((k) => !(studying && k.startsWith('leaving'))).map((k) => html`<div><dt>${FIELD[k].label}</dt><dd>${showValue(k, s[k]) || html`<span class="nothing">Not written</span>`}${k === 'dob' && s.dob ? html`<small>${longDate(s.dob)}</small>` : ''}</dd></div>`)}</dl></section>`)}</div>
      <section class="sheet-page no-print"><h2>Certificates</h2><div class="actions">${five ? html`<a class="button quiet" href="/certificate/class-v/${s.id}">${icon('certificate')}<span>Class V completion</span></a>` : ''}${eight ? html`<a class="button quiet" href="/certificate/class-viii/${s.id}">${icon('certificate')}<span>Class VIII completion</span></a>` : ''}
        ${s.status === 'Left' && s.leavingDate ? html`<a class="button quiet" href="/certificate/leaving/${s.id}">${icon('leaving-certificate')}<span>Print leaving certificate</span></a>` : html`<a class="button quiet" href="/students/${s.id}/leaving">${icon('leaving-certificate')}<span>Issue leaving certificate</span></a>`}</div>${five ? '' : html`<p class="hint">Completion certificates open from Class V.</p>`}</section>
      <section class="sheet-page no-print"><h2>Close or reopen this record</h2><p>${studying ? 'When a child stops coming, mark the record. It stays on the register.' : `Marked ${s.status} on ${formatDate(s.leavingDate)}.`}</p><div class="actions">${studying ? html`<button class="button quiet" data-status>${icon('leaving')}<span>Mark Left, Migrated or Struck off</span></button>` : html`<button class="button quiet" data-status>${icon('edit')}<span>Change leaving details</span></button><button class="button quiet" data-reopen>${icon('restore')}<span>Put back as Studying</span></button>`}
        <button class="button quiet danger-text" data-delete>${icon('delete')}<span>Delete</span></button></div></section>
      <p class="hint">Added by ${s.createdBy} on ${when(s.createdAt)}. Last changed by ${s.updatedBy} on ${when(s.updatedAt)}.</p></article>`;
  },
  bind(el) {
    const s = this.s; $('[data-print]', el).addEventListener('click', () => printPage(`${s.name}, G.R. ${s.gr}`));
    $('[data-status]', el).addEventListener('click', async () => {
      const r = await ask({
        title: 'Close this record', ok: 'Save', onOpen: bindMasks,
        body: html`<p>${s.name}, G.R. ${s.gr}, ${s.currentClass}</p>${box('status', 'Mark as', html`<select id="f-status" name="status">${STATUSES.slice(1).map((x) => html`<option ${x === s.status ? raw('selected') : ''}>${x}</option>`)}</select>`)}${dateBox('leavingDate', s.leavingDate || todayPK())}${box('leavingReason', 'Reason for leaving', input('leavingReason', s.leavingReason, 'maxlength="240"'))}`,
        onOk: (d) => post(`/students/${s.id}/status`, Object.fromEntries(new FormData($('form', d)))),
      }); if (r) { toast('The record is saved.'); show({ keepPlace: true }); }
    });
    $('[data-reopen]', el)?.addEventListener('click', async () => { if (await ask({ title: 'Put back as Studying?', body: html`<p>${s.name} will count as a studying student in ${s.currentClass} again. The leaving date and reason are removed.</p>`, ok: 'Put back', onOk: () => post(`/students/${s.id}/status`, { status: 'Studying' }) })) { toast(`${s.name} is studying again.`); show(); } });
    $('[data-delete]', el).addEventListener('click', async () => {
      const r = await ask({ title: 'Delete this student?', ok: 'Delete from the register', danger: true, body: html`<p><b>${s.name}</b>, father ${s.father}, G.R. ${s.gr}</p><p>If the child left the school, close this and mark the record Left instead. Delete only a row that should never have been written.</p>${box('confirmGr', `Type the G.R. number ${s.gr} to delete`, input('confirmGr', ''))}`, onOk: (d) => post(`/students/${s.id}/delete`, { confirmGr: $('[name=confirmGr]', d).value }) });
      if (r) { toast(`${s.name} is deleted. A backup is on the Excel page.`); go('/students', true); }
    });
  },
};
export const editStudent = {
  title: 'Edit student',
  async render({ params }) { const s = await get(`/students/${params.id}`); this.s = s; return html`<a class="back" href="/students/${s.id}">${icon('back')}<span>${s.name}</span></a>${head('Edit student', '', `Serial number ${s.serial}`)}<form class="entry" data-form novalidate>${studentForm('edit', s)}<p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('check')}<span>Save changes</span></button><a class="button quiet" href="/students/${s.id}">Cancel</a></div></form>`; },
  bind(el) { const s = this.s; const form = $('[data-form]', el); const f = bindStudentForm(form, 'edit', s); form.addEventListener('submit', (e) => submitForm(e, form, f, async (d) => { const r = await api('PUT', `/students/${s.id}`, { ...d, updatedAt: s.updatedAt }); return () => { toast(r.changed.length ? 'The changes are saved.' : 'Nothing was different, so nothing was changed.'); go(`/students/${s.id}`); }; })); },
};

/* ---------- leaving certificate: issue ---------- */
const leavingForm = (s, d = {}) => html`<form class="entry" data-form novalidate><fieldset class="part"><legend>Leaving details</legend><div class="boxes">${dateBox('leavingDate', s.leavingDate || todayPK())}${box('conduct', 'Conduct', html`<input id="f-conduct" name="conduct" value="${s.conduct || 'Good'}" list="conducts" maxlength="60"><datalist id="conducts"><option value="Excellent"><option value="Very good"><option value="Good"><option value="Satisfactory"></datalist>`)}${box('leavingReason', 'Reason for leaving', input('leavingReason', d.reason || s.leavingReason, 'maxlength="240"'), { wide: true })}</div></fieldset>
  <p>This marks ${s.name} as <b>Left</b>, writes the date and reason, and makes the row an old register entry.</p><p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('leaving-certificate')}<span>Issue and open the certificate</span></button>${d.extra || ''}</div></form>`;
export const leaving = {
  title: 'Issue leaving certificate',
  async render({ params }) { const s = await get(`/students/${params.id}`); this.s = s; return html`<a class="back" href="/students/${s.id}">${icon('back')}<span>${s.name}</span></a>${head('Issue leaving certificate', '', `${s.name}, father ${s.father}, G.R. ${s.gr}, ${s.currentClass}`)}${leavingForm(s)}`; },
  bind(el) { const form = $('[data-form]', el); bindMasks(form); simpleForm(form, async (d) => { await post(`/students/${this.s.id}/leaving`, d); toast('The certificate is issued.'); go(`/certificate/leaving/${this.s.id}?new=1`, true); }); },
};

/* ---------- waiting ---------- */
export const waiting = {
  title: 'Waiting',
  async render() {
    const list = await get('/waiting'); setWaiting(list.length);
    const group = (kind, title, ic) => { const l = list.filter((w) => w.kind === kind); return l.length ? html`<section class="sheet-page"><h2>${title}</h2><ul class="lines">${l.map((w) => html`<li><a class="row-link" href="/waiting/${w.id}">${icon(ic)}<span><b>${w.data.name}</b><span>${kind === 'admission' ? `Father ${w.data.father}, wants ${w.data.admittedClass}` : `G.R. ${w.data.gr}, father ${w.data.father}`}</span><small>Form ${w.no}, sent ${when(w.createdAt)}</small></span>${icon('open')}</a></li>`)}</ul></section>` : ''; };
    return html`${head('Waiting', html`<button class="button quiet" data-paste>${icon('mail')}<span>Add a form from an email</span></button>`, 'Forms sent by families. Nothing here is on the register until you confirm it.')}${list.length ? html`${group('admission', 'Admission forms', 'admission-form')}${group('leaving', 'Leaving certificate requests', 'leaving-certificate')}` : empty('waiting', 'No form is waiting', 'When a family sends a form from the school page, it comes here.')}`;
  },
  bind(el) {
    $('[data-paste]', el).addEventListener('click', async () => {
      const r = await ask({ title: 'Add a form from an email', ok: 'Add to Waiting', body: html`<p>A family can fill the form on their own phone. It comes to khalilsamoo01@gmail.com with a form code. Copy the whole code and paste it here.</p>${box('code', 'Form code', html`<textarea id="f-code" name="code" rows="5" autocapitalize="none" spellcheck="false" placeholder="GBELS. ... .END"></textarea>`)}`, onOk: (d) => post('/waiting/paste', { code: $('[name=code]', d).value }) });
      if (r) { toast(`The form is waiting. Form number ${r.no}.`); show(); }
    });
  },
};
export const waitingForm = {
  title: 'Waiting form',
  async render({ params }) {
    const w = await get(`/waiting/${params.id}`); this.w = w; const back = html`<a class="back" href="/waiting">${icon('back')}<span>Waiting</span></a>`;
    const drop = html`<button type="button" class="button quiet danger-text" data-decline>${icon('delete')}<span>Remove this form</span></button>`;
    if (w.kind === 'admission') return html`${back}${head(`Admission form ${w.no}`, w.docId ? html`<button class="button quiet" data-scan="${w.docId}">${icon('document')}<span>Open B-Form scan</span></button>` : '', `Sent on ${when(w.createdAt)}. Check the details, write the G.R. number, then admit.`)}
      <form class="entry" data-form novalidate>${studentForm('admit', { ...w.data, photoId: w.photoId, docId: w.docId })}<p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('add-student')}<span>Admit and write on the register</span></button>${drop}</div></form>`;
    const m = w.match; const same = (ok, label, asked, has) => html`<tr class="${ok ? '' : 'differs'}"><th>${label}</th><td>${asked}</td><td>${has}</td><td>${ok ? html`${icon('check')}<span class="hidden-legend">Same</span>` : html`${icon('warning')}<span class="hidden-legend">Different</span>`}</td></tr>`;
    return html`${back}${head(`Leaving request ${w.no}`, '', `Sent on ${when(w.createdAt)}. Contact ${w.data.contact}.`)}
      <section class="sheet-page"><h2>Reason given</h2><p>${w.data.reason}</p></section>
      ${m ? html`<section class="sheet-page"><h2>Check against the register</h2><div class="scroll-x"><table class="compare"><thead><tr><th></th><th>Family</th><th>Register</th><th></th></tr></thead><tbody>${same(true, 'G.R.', w.data.gr, m.gr)}${same(m.sameName, 'Student', w.data.name, m.name)}${same(m.sameFather, 'Father', w.data.father, m.father)}</tbody></table></div>${m.sameName && m.sameFather ? '' : html`<div class="notes">${icon('warning')}<div><b>The names are not the same.</b> Make sure this is the right child before you issue the certificate.</div></div>`}<p>${m.currentClass}, ${m.status}, born ${formatDate(m.dob) || 'date not written'}. <a href="/students/${m.id}">Open the profile</a></p></section>
        ${m.status === 'Studying' ? leavingForm(m, { reason: w.data.reason, extra: drop }) : html`<div class="notes">${icon('warning')}<div><b>This student is already marked ${m.status}.</b> Issuing again writes the new date and reason.</div></div>${leavingForm(m, { reason: m.leavingReason || w.data.reason, extra: drop })}`}`
      : html`<div class="notes">${icon('warning')}<div><b>No student has G.R. number ${w.data.gr}.</b> The family wrote ${w.data.name}, father ${w.data.father}. Search the register, or call ${w.data.contact}.</div></div><div class="actions"><a class="button" href="/students?q=${encodeURIComponent(w.data.name)}">${icon('search')}<span>Search for ${w.data.name}</span></a>${drop}</div>`}`;
  },
  bind(el) {
    const w = this.w; const form = $('[data-form]', el);
    if (w.kind === 'admission') { const f = bindStudentForm(form, 'admit', { ...w.data }); form.addEventListener('submit', (e) => submitForm(e, form, f, async (d) => { const r = await post(`/waiting/${w.id}/admit`, d); return () => { setWaiting(Math.max(0, app.waiting - 1)); toast(`${d.student.name} is admitted. Serial number ${r.serial}.`); go(`/students/${r.id}`, true); }; })); } else if (form) {
      bindMasks(form); simpleForm(form, async (d) => { await post(`/waiting/${w.id}/issue`, { ...d, studentId: w.match.id }); setWaiting(Math.max(0, app.waiting - 1)); toast('The certificate is issued.'); go(`/certificate/leaving/${w.match.id}?new=1`, true); });
    }
    $('[data-decline]', el).addEventListener('click', async () => { if (await ask({ title: 'Remove this form?', danger: true, ok: 'Remove', body: html`<p>The form of ${w.data.name} leaves the waiting list. Nothing changes on the register.</p>`, onOk: () => post(`/waiting/${w.id}/decline`) })) { toast('The form is removed.'); if (form) delete form.dataset.dirty; go('/waiting', true); } });
  },
};

/* ---------- class lists ---------- */
export const classLists = {
  title: 'Class lists',
  async render({ query }) {
    const all = await get('/class-lists'); const only = query.get('class') || ''; const show = only ? all.filter((g) => g.class === only) : all;
    return html`<div class="no-print">${head('Class lists', all.length ? html`<button class="button" data-print>${icon('print')}<span>Print ${only || 'all classes'}</span></button>` : '', 'Studying students, by current class. Each class prints on its own page.')}
      ${all.length ? html`<div class="pick" role="group" aria-label="Class"><a class="${only ? '' : 'on'}" href="/class-lists">All<span>${all.reduce((a, g) => a + g.students.length, 0)}</span></a>${all.map((g) => html`<a class="${only === g.class ? 'on' : ''}" href="/class-lists?class=${encodeURIComponent(g.class)}" aria-label="${g.class}, ${some(g.students.length, 'student')}">${g.class.replace('Class ', '')}<span>${g.students.length}</span></a>`)}</div>` : empty('class-lists', 'No studying students yet', 'Class lists appear when students are on the register.', html`<a class="button" href="/add-student">Add student</a>`)}</div>
      ${show.map((g) => html`<section class="class-sheet sheet-page flush">${printHead(`${g.class}, ${some(g.students.length, 'student')}`)}<h2 class="no-print">${g.class}</h2>
        <table class="ledger roll"><thead><tr><th class="no">No.</th><th>G.R. number</th><th>Name</th><th>Father</th><th>Date of birth</th><th>Contact</th></tr></thead><tbody>${g.students.map((s, i) => html`<tr><td class="no">${i + 1}</td><td class="gr"><span class="cell-label">G.R. </span>${s.gr}</td><td class="who"><a href="/students/${s.id}">${s.name}</a></td><td class="father">${s.father}</td><td class="dob">${formatDate(s.dob)}</td><td class="contact">${s.contact || s.guardianContact}</td></tr>`)}</tbody></table>
        <p class="print-foot">Printed on ${formatDate(todayPK())}</p></section>`)}`;
  },
  bind(el) { $('[data-print]', el)?.addEventListener('click', () => printPage('Class lists')); },
};

/* ---------- Excel, photographs, backups ---------- */
export const excel = {
  title: 'Excel', preview: null,
  async render() {
    const b = await get('/backups');
    return html`${head('Excel')}
      <section class="sheet-page"><h2>Download</h2><p>One workbook with the whole register, and a sheet for each class.</p><div class="actions"><button class="button" data-save="/excel/register">${icon('excel')}<span>Download the register</span></button><button class="button quiet" data-save="/excel/photographs">${icon('photograph')}<span>Download photographs (zip)</span></button></div></section>
      <section class="sheet-page"><h2>Bring in old data</h2><p>Choose an .xlsx file with columns for G.R. number, student name and father’s name. You will see what changes first. Nothing is saved until you confirm.</p><div class="actions"><label class="button file-button">${icon('upload')}<span data-choose>Choose an Excel file</span><input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-import></label><button class="button quiet" data-save="/excel/blank">${icon('download')}<span>Blank sheet with headings</span></button></div><div data-preview></div></section>
      <section class="sheet-page"><h2>Backups</h2><p>A copy is made before every change. The latest 20 are kept.</p>${b.length ? fold(b, 5, 'older backup', 'lines', (x) => html`<li><a class="row-link" href="/backups/${x.id}">${icon('backup')}<span><b>${x.reason}</b><span>${some(x.count, 'student')} in this copy</span><small>${when(x.createdAt)}, by ${x.by}</small></span>${icon('open')}</a></li>`) : html`<p class="hint">No backup yet. The first one is made with the first change.</p>`}</section>`;
  },
  bind(el) {
    $$('[data-save]', el).forEach((b) => b.addEventListener('click', () => save(b.dataset.save, b)));
    const pick = $('[data-import]', el); const place = $('[data-preview]', el);
    pick.addEventListener('change', () => busy(null, async () => {
      const f = pick.files[0]; if (!f) return; pick.value = '';
      if (!/\.xlsx$/i.test(f.name)) { toast('Choose a file that ends in .xlsx. In Excel, use “Save as” and pick Excel Workbook.', 'bad'); return; }
      const label = $('[data-choose]', el); label.textContent = 'Reading the file'; pick.disabled = true;
      try { showPreview(place, await api('POST', '/import/preview', f, { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(f.name) })); } finally { label.textContent = 'Choose another file'; pick.disabled = false; }
    }));
  },
};
function showPreview(place, p, note = '') {
  const LIMIT = 100; const rest = (l) => (l.length > LIMIT ? html`<p class="hint">And ${some(l.length - LIMIT, 'more row')}.</p>` : '');
  const notes = (x) => (x.notes?.length ? html`<small>${x.notes.join('. ')}.</small>` : '');
  const part = (title, l, line, open) => (l.length ? html`<details class="part-list" ${open ? raw('open') : ''}><summary><b>${n(l.length)}</b> ${title}</summary><ul class="lines tight">${l.slice(0, LIMIT).map(line)}</ul>${rest(l)}</details>` : '');
  set(place, html`<div class="preview" tabindex="-1"><h3>What this file will do</h3><p>${p.fileName}, ${some(p.rows, 'row')}. Nothing is saved yet.</p>${note ? html`<div class="notes">${icon('warning')}<div>${note}</div></div>` : ''}
    ${p.ask.length ? html`<div class="stop">${icon('warning')}<div><b>${some(p.ask.length, 'row')} may be a child who is already written</b><p>Same name, father and date of birth, but another G.R. number. Tick a row only if it is a different child. Rows without a tick are left out.</p>${p.ask.map((a) => html`<label class="tick"><input type="checkbox" data-keep="${a.row}"><span><b>${a.name}</b>, G.R. ${a.gr}, father ${a.father}. Already written as G.R. ${a.twins[0].gr}${a.twins[0].inFile ? ` in this file (${a.twins[0].inFile})` : `, ${a.twins[0].currentClass}`}.</span></label>`)}</div></div>` : ''}
    ${part(p.add.length === 1 ? 'student will be added' : 'students will be added', p.add, (a) => html`<li><b>${a.name}</b>, G.R. ${a.gr}, father ${a.father}, ${a.class}, ${a.status}${notes(a)}</li>`)}
    ${part(p.rewrite.length === 1 ? 'student will be rewritten' : 'students will be rewritten', p.rewrite, (r) => html`<li><b>${r.name}</b>, G.R. ${r.gr}<ul class="changes">${r.changes.map((c) => html`<li>${c.field}: <del>${c.from || 'blank'}</del> becomes <ins>${c.to || 'blank'}</ins></li>`)}</ul>${notes(r)}</li>`, true)}
    ${part(p.skip.length === 1 ? 'row will be left out' : 'rows will be left out', p.skip, (s) => html`<li><b>${s.place}</b>${s.name ? `, ${s.name}` : ''}${s.gr ? `, G.R. ${s.gr}` : ''}: ${s.why}</li>`, true)}
    ${p.same ? html`<p>${some(p.same, 'student')} already match and stay as they are.</p>` : ''}<p class="hint">Students who are not in the file stay on the register. Photographs and scans are never removed by an import.</p>
    <div class="actions"><button class="button" data-confirm></button><button class="button quiet" data-cancel>Cancel</button></div></div>`);
  const button = $('[data-confirm]', place); const ticks = $$('[data-keep]', place);
  const count = () => { const t = p.add.length + p.rewrite.length + ticks.filter((x) => x.checked).length; button.disabled = !t; button.textContent = t ? `Save ${some(t, 'student')} to the register` : 'Nothing to save'; };
  ticks.forEach((t) => t.addEventListener('change', count)); count();
  $('[data-cancel]', place).addEventListener('click', () => { place.innerHTML = ''; toast('The file was not saved.'); });
  button.addEventListener('click', () => busy(button, async () => {
    try { const r = await post('/import/confirm', { id: p.id, keepBoth: ticks.filter((t) => t.checked).map((t) => Number(t.dataset.keep)) }); toast(`${some(r.added, 'student')} added, ${n(r.rewritten)} rewritten.`); show(); } catch (e) { if (!e.body?.preview) throw e; showPreview(place, e.body.preview, e.message); }
  }));
  $('.preview', place).scrollIntoView({ block: 'start' });
}
export const backup = {
  title: 'Backup',
  async render({ params }) {
    const b = await get(`/backups/${params.id}`); this.b = b;
    return html`<a class="back" href="/excel">${icon('back')}<span>Excel and backups</span></a>${head('Backup', html`<button class="button quiet" data-save="/backups/${b.id}/file">${icon('download')}<span>Download this copy</span></button>`, `${b.reason}. Made ${when(b.createdAt)} by ${b.by}.`)}
      <section class="sheet-page"><h2>Students in this copy who are not on the register now</h2>${b.gone.length ? html`<ul class="lines">${b.gone.slice(0, 200).map((s) => html`<li class="cert-line"><div><b>${s.name}</b><span>G.R. ${s.gr}, father ${s.father}, ${s.currentClass}, ${s.status}</span></div><button class="button small quiet" data-bring="${s.id}">${icon('restore')}<span>Bring back</span></button></li>`)}</ul>` : html`<p>None. Every student in this copy is still on the register.</p>`}</section>
      <section class="sheet-page"><h2>Replace the whole register</h2><p>This copy has ${some(b.count, 'student')}. The register now has ${some(b.now, 'student')}. Restoring puts every student back as in this copy.</p>${b.lost.length ? html`<p>${some(b.lost.length, 'student')} added after this copy will go: ${b.lost.slice(0, 6).map((s) => s.name).join(', ')}${b.lost.length > 6 ? ` and ${b.lost.length - 6} more` : ''}.</p>` : ''}<button class="button danger" data-restore>${icon('restore')}<span>Restore this copy</span></button></section>`;
  },
  bind(el) {
    const b = this.b; $('[data-save]', el).addEventListener('click', (e) => save(e.currentTarget.dataset.save, e.currentTarget));
    $$('[data-bring]', el).forEach((x) => x.addEventListener('click', () => busy(x, async () => { const r = await post(`/backups/${b.id}/bring-back`, { studentId: x.dataset.bring }); toast('The student is back on the register.'); go(`/students/${r.id}`); })));
    $('[data-restore]', el).addEventListener('click', async () => { const r = await ask({ title: 'Replace the whole register?', danger: true, ok: 'Restore this copy', body: html`<p>The register will go from ${some(b.now, 'student')} to ${some(b.count, 'student')}. A backup of the register as it is now is made first, so this can be undone. Photographs already stored stay.</p><label class="tick"><input type="checkbox" name="confirm"><span>Yes, replace the register with this copy.</span></label>`, onOk: (d) => post(`/backups/${b.id}/restore`, { confirm: $('[name=confirm]', d).checked }) }); if (r) { toast(`The register is restored with ${some(r.count, 'student')}.`); go('/dashboard'); } });
  },
};

/* ---------- administrators ---------- */
const MAIL = { sent: ['check', 'Sent'], activation: ['waiting', 'Waiting for Activate Form'], queued: ['waiting', 'Not sent yet, will try again'] };
const suggest = () => { const a = 'abcdefghjkmnpqrstuvwxyz'; const d = '23456789'; const r = crypto.getRandomValues(new Uint32Array(12)); return [...r].map((x, i) => (i % 4 === 3 ? d[x % d.length] : a[x % a.length])).join('').replace(/(.{4})(?=.)/g, '$1-'); };
const passwordBox = (label = 'Password') => box('password', label, html`<div class="joined"><input id="f-password" name="password" type="text" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="button" class="button quiet" data-suggest>Suggest one</button></div>`, { hint: 'At least 8 letters or numbers. Write it down. You tell it to them yourself, it is never emailed.' });
const bindSuggest = (el) => $('[data-suggest]', el)?.addEventListener('click', () => { $('[name=password]', el).value = suggest(); });
// The message for a new person, ready to send from this phone in one tap.
const tell = ({ person, message, list, code }, title) => {
  const t = encodeURIComponent(message); const p = person.phone ? forPhone(person.phone) : '';
  return ask({ title, ok: 'Done', cancel: 'Close', body: html`<p>${message}</p>${code ? html`<dl class="keys big"><div><dt>Code</dt><dd>${code}</dd></div></dl>` : ''}
    <p class="hint">An email with this message goes to ${person.email}. To be sure, send it yourself too:</p><div class="actions">${p ? html`<a class="button small quiet" href="https://wa.me/${p}?text=${t}" target="_blank" rel="noopener">${icon('whatsapp')}<span>WhatsApp</span></a><a class="button small quiet" href="sms:+${p}?body=${t}" target="_blank" rel="noopener">${icon('sms')}<span>SMS</span></a>` : ''}<a class="button small quiet" href="mailto:${person.email}?subject=${encodeURIComponent('School register account')}&body=${t}" target="_blank" rel="noopener">${icon('mail')}<span>Email</span></a></div>
    ${list === 'failed' ? html`<p class="problem">The list on GitHub was not updated, so this person cannot sign in on another phone yet. Check the internet, then press Publish on the School page.</p>` : list === 'off' && onDevice ? html`<div class="notes" style="margin-top:14px">${icon('warning')}<div>GitHub is not connected. This person can sign in on this ${phoneApp ? 'phone' : 'device'} only.</div></div>` : ''}` });
};
const face = (p) => html`<span class="face" aria-hidden="true">${p.name.trim().charAt(0).toUpperCase()}</span>`;
export const administrators = {
  title: 'Administrators',
  async render() {
    const d = await get('/administrators'); this.d = d; const owner = app.user.role === 'owner'; const pending = d.people.filter((p) => p.status === 'pending'); const people = d.people.filter((p) => ['active', 'invited'].includes(p.status)); const m = d.mail; const held = (m.counts.activation || 0) + (m.counts.queued || 0); setAccounts(owner ? pending.length : 0);
    const say = (p) => (p.role === 'owner' ? 'Owner' : p.status === 'invited' ? 'Allowed, has not made a password yet' : `Administrator since ${when(p.createdAt).split(',')[0]}`);
    return html`${head('Administrators', '', owner ? 'Only the people you approve can open the register.' : 'Only Khalil Ahmed can change this list.')}
      ${d.onFreeDisk ? html`<div class="stop">${icon('warning')}<div><b>Do not enter real students yet</b><p>This website is on a free server that wipes its disk when it restarts. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the hosting settings first. The setup guide shows how.</p></div></div>` : ''}
      ${owner && pending.length ? html`<section class="sheet-page"><h2>Waiting for your approval</h2><ul class="lines">${pending.map((p) => html`<li class="cert-line with-face"><div>${face(p)}<div><b>${p.name}</b><span>${p.email}</span><small>${p.phone ? `${p.phone}. ` : ''}Asked ${when(p.createdAt)}</small></div></div><div class="actions"><button class="button small" data-approve="${p.id}">${icon('check')}<span>Approve</span></button><button class="button small quiet danger-text" data-no="${p.id}">${icon('close')}<span>Decline</span></button></div></li>`)}</ul></section>` : ''}
      <section class="sheet-page"><h2>Who can open the register</h2><ul class="lines">${people.map((p) => html`<li class="cert-line with-face"><div>${face(p)}<div><b>${p.name}</b><span>${p.email}</span><small>${say(p)}</small></div></div>${owner ? html`<div class="actions">${p.role === 'owner' ? html`<button class="button small quiet" data-mine>${icon('administrators')}<span>Change my password</span></button>` : html`<button class="button small quiet" data-password="${p.id}">${icon('administrators')}<span>Set password</span></button><button class="button small quiet danger-text" data-remove="${p.id}">${icon('delete')}<span>Remove</span></button>`}</div>` : ''}</li>`)}</ul></section>
      ${owner ? html`<section class="sheet-page"><h2>Allow an email</h2><p>The person gets a message, then makes an account with this email and chooses a password.</p><form data-add novalidate style="margin-top:16px"><div class="boxes">${box('name', 'Name', input('name', '', 'maxlength="80" autocapitalize="words"'))}${box('email', 'Email', html`<input id="f-email" name="email" type="email" autocomplete="off" autocapitalize="none">`)}${box('phone', 'Mobile number', input('phone', '', 'type="tel" inputmode="tel" placeholder="0300 1234567" maxlength="40"'), { hint: 'For the WhatsApp or SMS message' })}</div>
        <details class="more-boxes"><summary>Or set the password yourself</summary>${passwordBox()}</details><p class="problem" role="alert" hidden></p><button class="button">${icon('add-student')}<span>Allow this email</span></button></form></section>` : ''}
      <section class="sheet-page"><h2>Emails to khalilsamoo01@gmail.com</h2>
        ${m.off ? html`<p>${onDevice ? 'This page is open as a file, and the mail service does not accept messages from a file. Changes are written below. Emails go out from the phone app or the website.' : 'Email is switched off on this server.'}</p>` : m.counts.activation ? html`<div class="notes">${icon('mail')}<div><b>Confirm the mailbox first</b><p>The mail service, FormSubmit, has sent an email to khalilsamoo01@gmail.com. Open it and press <b>Activate Form</b>. Look in Spam too. ${some(m.counts.activation, 'message')} wait here and go out after that.</p><button class="button small" data-mail>${icon('mail')}<span>I pressed Activate Form. Send them now</span></button></div></div>`
          : held ? html`<p>${some(held, 'message')} could not be sent yet. The portal tries again by itself.</p><button class="button small quiet" data-mail>${icon('mail')}<span>Try now</span></button>` : html`<p>Every change in the portal sends a short message. All ${m.counts.sent ? some(m.counts.sent, 'message') : 'messages'} so far ${m.counts.sent ? 'are sent' : 'will show here'}.</p>`}
        ${m.messages.length ? fold(m.messages, 8, 'older message', 'lines mail', (x) => html`<li><span class="mail-state ${m.off ? 'off' : x.status}">${icon(m.off ? 'mail' : MAIL[x.status][0])}<span>${m.off ? 'Written here, not emailed' : MAIL[x.status][1]}</span></span><b>${x.body.Change}</b><span>${x.toUser ? `To ${x.toUser}` : [x.body.Student || x.body.Administrator || x.body.Name || x.body.File || x.body.Repository, x.body['G.R. number'] && `G.R. ${x.body['G.R. number']}`, x.body.Class, x.body.Status].filter(Boolean).join(', ')}</span><small>${when(x.createdAt)}${x.body['Changed by'] ? `, by ${x.body['Changed by']}` : ''}${x.error ? `. ${x.error}` : ''}</small></li>`) : ''}</section>
      ${owner ? html`<section class="sheet-page"><h2>Full copy of the register</h2><p>One file with every student, photograph, scan and waiting form. ${onDevice ? 'Keep it on another phone, a computer or Google Drive.' : 'Use it to bring in a register that was kept on a phone.'} Passwords and the GitHub token are not in it.${d.lastFullCopy ? ` Last saved on ${when(d.lastFullCopy)}.` : ''}</p><div class="actions"><button class="button" data-copy>${icon('download')}<span>Save a full copy</span></button><label class="button quiet file-button">${icon('upload')}<span>Open a full copy</span><input type="file" accept=".zip,application/zip" data-open-copy></label></div></section>` : ''}
      ${phoneApp ? html`<section class="sheet-page"><h2>Online register</h2>${onDevice ? html`<p>This app keeps the register on this phone only. When the register runs on a website server, write its address here. Then every administrator sees the same register.</p><form data-online class="online" novalidate>${box('online', 'Website address', html`<input id="f-online" name="online" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="https://">`)}<p class="problem" role="alert" hidden></p><button class="button quiet">${icon('open')}<span>Open the online register</span></button></form>` : html`<p>This app is showing the online register.</p><button class="button quiet" data-offline>${icon('phone')}<span>Use the register on this phone</span></button>`}</section>` : ''}`;
  },
  bind(el) {
    const person = (id) => this.d.people.find((p) => p.id === id); const add = $('[data-add]', el);
    if (add) { bindSuggest(add); simpleForm(add, async (d) => { const r = await post('/administrators', d); await tell(r, `${d.name} is allowed`); if (d.password) await ask({ title: 'Tell the password yourself', ok: 'I have written it down', firm: true, body: html`<p>It is never emailed and not shown again.</p><dl class="keys big"><div><dt>Email</dt><dd>${d.email}</dd></div><div><dt>Password</dt><dd>${d.password}</dd></div></dl>` }); show(); }); }
    $$('[data-approve]', el).forEach((b) => b.addEventListener('click', () => busy(b, async () => { const p = person(b.dataset.approve); const r = await post(`/administrators/${p.id}/approve`); await tell(r, `${p.name} is approved`); show({ keepPlace: true }); })));
    $$('[data-no]', el).forEach((b) => b.addEventListener('click', async () => { const p = person(b.dataset.no); if (await ask({ title: `Decline ${p.name}?`, danger: true, ok: 'Decline', body: html`<p>${p.email} will not be able to sign in.</p>`, onOk: () => post(`/administrators/${p.id}/decline`) })) { toast('The request is declined.'); show({ keepPlace: true }); } }));
    $$('[data-password]', el).forEach((b) => b.addEventListener('click', async () => { const p = person(b.dataset.password); const r = await ask({ title: `New password for ${p.name}`, ok: 'Set password', onOpen: bindSuggest, body: html`${passwordBox('New password')}<p>They will be signed out and must use the new password.</p>`, onOk: (d) => post(`/administrators/${p.id}/password`, { password: $('[name=password]', d).value }) }); if (r) { toast(`The new password for ${p.name} is set. Tell them yourself.`); show({ keepPlace: true }); } }));
    $$('[data-remove]', el).forEach((b) => b.addEventListener('click', async () => { const p = person(b.dataset.remove); if (await ask({ title: `Remove ${p.name}?`, danger: true, ok: 'Remove', body: html`<p>${p.email} will not be able to open the register from now. Their past work stays.</p>`, onOk: () => post(`/administrators/${p.id}/remove`) })) { toast(`${p.name} is removed.`); show({ keepPlace: true }); } }));
    $('[data-mine]', el)?.addEventListener('click', async () => { if (await ask({ title: 'Change my password', ok: 'Change password', body: html`${box('current', 'Old password', html`<input id="f-current" name="current" type="password" autocomplete="current-password">`)}${box('password', 'New password', html`<input id="f-password" name="password" type="password" autocomplete="new-password">`, { hint: 'At least 8 letters or numbers' })}`, onOk: (d) => post('/my-password', Object.fromEntries(new FormData($('form', d)))) })) toast('Your password is changed.'); });
    $('[data-copy]', el)?.addEventListener('click', async (e) => { await save('/full-copy', e.currentTarget); show({ keepPlace: true }); });
    $('[data-open-copy]', el)?.addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return; e.target.value = '';
      const r = await ask({ title: 'Replace the register with this copy?', danger: true, ok: 'Open this copy', body: html`<p><b>${f.name}</b></p><p>Every student now on this register is replaced by the students in the file. A backup is made first.</p><label class="tick"><input type="checkbox" name="confirm"><span>Yes, replace the register.</span></label>`, onOk: (d) => { if (!$('[name=confirm]', d).checked) throw new Error('Tick the box to confirm.'); return api('POST', '/full-copy', f, { 'Content-Type': 'application/zip' }); } });
      if (r) { await refreshStart(); newFrame(); toast(`The register now has ${some(r.count, 'student')}.`); go('/dashboard'); }
    });
    const online = $('[data-online]', el); if (online) simpleForm(online, async (d) => { let u; try { u = new URL(/^https?:/i.test(d.online.trim()) ? d.online.trim() : `https://${d.online.trim()}`); } catch { u = null; } if (!u || u.protocol !== 'https:' || !u.hostname.includes('.')) throw Object.assign(new Error('Check the address.'), { body: { errors: { online: 'Write the full address, for example https://school.onrender.com' } } }); if (await ask({ title: 'Open the online register?', ok: 'Open', body: html`<p>The app will open <b>${u.host}</b> from now on. The register on this phone stays where it is.</p>` })) phoneApp.setOnline(u.origin); });
    $('[data-offline]', el)?.addEventListener('click', () => phoneApp.setOnline(''));
    $('[data-mail]', el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => { const m = await post('/mail/send'); toast(m.counts.activation ? 'The mailbox is not confirmed yet. Look for the FormSubmit email, also in Spam.' : m.counts.queued ? 'Some messages are still waiting. The portal keeps trying.' : 'All messages are sent.', m.counts.activation || m.counts.queued ? 'bad' : 'good'); show({ keepPlace: true }); }));
  },
};
