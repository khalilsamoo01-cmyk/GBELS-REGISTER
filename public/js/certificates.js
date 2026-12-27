import { SCHOOL, childOf, classNo, dateInWords, formatDate, parseDate, parseSession, todayPK } from './shared.js';
import { $, box, busy, get, html, icon, input, post, set } from './ui.js';
import { bindMasks, dateBox } from './form.js';
import { sealImage } from './app.js';
import { printPage } from './device.js';
import { tiles } from './look.js';

const KINDS = {
  'class-v': { title: 'Class V completion certificate', done: 'Class V', ok: (s) => classNo(s.currentClass) >= 5, why: 'This certificate opens when the student reaches Class V.' },
  'class-viii': { title: 'Class VIII completion certificate', done: 'Class VIII', ok: (s) => s.currentClass === 'Class VIII', why: 'This certificate opens when the student is in Class VIII.' },
  leaving: { title: 'School leaving certificate', ok: (s) => s.status === 'Left' && s.leavingDate, why: 'Issue the leaving certificate from the student’s profile first.' },
};
const line = (label, value, cls = '') => html`<div class="${cls}"><dt>${label}</dt><dd>${value || html`<span class="write-here"></span>`}</dd></div>`;

function paper(kind, s, x) {
  const k = KINDS[kind]; const leaving = kind === 'leaving';
  return html`<article class="paper"><div class="paper-in">${tiles()}
    <header>${sealImage('paper-seal')}<h2>${SCHOOL.full}</h2><p class="paper-village">${SCHOOL.village}</p><p>${SCHOOL.place}</p><p>SEMIS code ${SCHOOL.semis}</p></header>
    <h1>${k.title}</h1>
    <p class="says">This is to certify that <b>${s.name}</b>, ${childOf(s.gender)} <b>${s.father}</b>, G.R. number <b>${s.gr}</b>, ${leaving ? html`was a student of this school and left from <b>${s.currentClass}</b> on <b>${formatDate(s.leavingDate)}</b>.` : html`has completed <b>${k.done}</b> at this school.`}</p>
    <dl class="paper-lines">
      ${line('Date of birth', s.dob && html`${formatDate(s.dob)}<small>${dateInWords(s.dob)}</small>`, 'full')}
      ${line('Date of admission', formatDate(s.admissionDate))}${line('Admitted in class', s.admittedClass)}
      ${line(leaving ? 'Leaving class' : 'Current class', s.currentClass)}${line('Academic session', x.session)}
      ${leaving ? html`${line('Leaving date', formatDate(s.leavingDate))}${line('Conduct', x.conduct)}${line('Reason for leaving', s.leavingReason, 'full')}` : line('Conduct', x.conduct)}
      ${line('Date of issue', formatDate(x.date))}
    </dl>
    <footer><div class="stamp">Head teacher’s stamp</div><div class="sign"><span></span><b>${SCHOOL.signatory}</b></div></footer></div></article>`;
}

export const certificate = {
  title: ({ params }) => KINDS[params.kind]?.title || 'Certificate',
  async render({ params }) {
    const s = await get(`/students/${params.id}`); const k = KINDS[params.kind]; this.s = s;
    const back = html`<a class="back no-print" href="/students/${s.id}">${icon('back')}<span>${s.name}</span></a>`;
    if (!k?.ok(s)) return html`${back}<div class="empty">${icon('certificate')}<h1>Not open for ${s.name}</h1><p>${k?.why || 'There is no such certificate.'} ${s.name} is in ${s.currentClass}, ${s.status}.</p></div>`;
    const later = k.done && s.currentClass !== k.done; this.x = { session: later ? '' : s.session, conduct: s.conduct, date: todayPK() };
    return html`${back}<div class="no-print"><div class="page-head"><div><h1>${k.title}</h1></div><div class="actions"><button class="button" data-print>${icon('print')}<span>Print</span></button></div></div>
      <form class="sheet-page cert-form" data-form><div class="boxes">${box('session', later ? `Session when ${k.done} was finished` : 'Academic session', input('session', this.x.session, 'maxlength="9" placeholder="2026-27"'), { hint: later ? `The child is now in ${s.currentClass}. Leave blank to write it by hand.` : '' })}${box('conduct', 'Conduct', html`<input id="f-conduct" name="conduct" value="${s.conduct}" list="conducts" maxlength="60"><datalist id="conducts"><option value="Excellent"><option value="Very good"><option value="Good"><option value="Satisfactory"></datalist>`)}${dateBox('date', this.x.date, { label: 'Date of issue' })}</div><p class="hint">These boxes change this paper only. A blank box prints as a line to write on.</p></form></div>
      <div class="paper-view" data-view><div data-paper>${paper(params.kind, s, this.x)}</div></div>`;
  },
  bind(el, { params, query }) {
    const view = $('[data-view]', el); if (!view) return; const holder = $('[data-paper]', view);
    const fit = () => { const sheet = $('.paper', holder); sheet.classList.remove('tight'); if (sheet.offsetHeight > 1124) sheet.classList.add('tight'); const k = Math.min(1, view.clientWidth / 794); holder.style.setProperty('--fit', k); view.style.height = `${holder.offsetHeight * k}px`; };
    const form = $('[data-form]', el); bindMasks(form); form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('input', () => { const d = Object.fromEntries(new FormData(form)); this.x = { session: parseSession(d.session) || '', conduct: d.conduct.trim(), date: parseDate(d.date) || '' }; set(holder, paper(params.kind, this.s, this.x)); fit(); });
    new ResizeObserver(fit).observe(view); fit(); document.fonts?.ready.then(fit);
    let told = query.get('new') === '1'; // issuing already sent its message
    $('[data-print]', el).addEventListener('click', (e) => { const b = e.currentTarget; if (!told) { told = true; busy(b, () => post(`/students/${this.s.id}/printed`, { kind: params.kind })); } printPage(`${KINDS[params.kind].title}, ${this.s.name}`, 0); });
  },
};
