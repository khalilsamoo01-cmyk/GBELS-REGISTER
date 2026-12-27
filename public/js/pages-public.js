import { $, ask, box, busy, clearErrors, html, icon, input, post, set, showErrors } from './ui.js';
import { bindStudentForm, studentForm } from './form.js';
import { app, go, refreshStart } from './app.js';
import { onDevice, phoneApp } from './device.js';

const OWNER = 'khalilsamoo01@gmail.com';
const page = (title, lead, body) => html`<div class="narrow"><div class="page-head"><h1>${title}</h1></div>${lead ? html`<p class="lead">${lead}</p>` : ''}${body}</div>`;
const sent = (title, steps, { no, mark = 'check' } = {}) => html`<div class="narrow"><div class="sent">${icon(mark, `sent-mark ${mark === 'waiting' ? 'wait' : ''}`)}<h1>${title}</h1>${no ? html`<p class="form-no">Form number <b>${no}</b></p>` : ''}${steps}<p><a class="button" href="/">School page</a></p></div></div>`;
const done = (el, content) => { delete $('form', el)?.dataset.dirty; set(el, content); scrollTo(0, 0); };
// On a family's own phone the form travels by email. The page says honestly whether it has gone.
const byMail = (r, what) => (r.sent ? sent(`${what} is sent to the school`, html`<p>The school office will read it and contact you. Bring the child’s B-Form or birth certificate and the father’s CNIC to the school.</p>`)
  : sent(`${what} is waiting on this phone`, html`<p>It could not go to the school yet. Keep the internet on and open this page again later. You can also visit the school office.</p>`, { mark: 'waiting' }));

export const admissionForm = {
  title: 'Admission form', bare: true,
  async render() { return page('Admission form', 'Write the child’s details. The school office checks every form, then gives the G.R. number.', html`<form class="entry" data-form novalidate>${studentForm('family')}<p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button wide">${icon('admission-form')}<span>Send the form</span></button></div></form>`); },
  bind(el) {
    const form = $('[data-form]', el); const f = bindStudentForm(form, 'family');
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const p = $('.problem', form); p.hidden = true; const b = $('button:not([type])', form); b.disabled = true; b.setAttribute('aria-busy', 'true');
      try {
        const r = await f.submit((d) => post('/family/admission', { ...d, website: form.elements.website.value }));
        done(el, r.byEmail ? byMail(r, 'The form') : sent('The form is sent', html`<p>The form is now waiting at the school. The child is admitted after the office checks it.</p><p>Visit the school office with the child’s B-Form or birth certificate and the father’s CNIC. Tell them the form number.</p>`, { no: r.no }));
      } catch (err) { p.textContent = err.message; p.hidden = false; } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
    });
  },
};
export const leavingRequest = {
  title: 'Leaving certificate request', bare: true,
  async render() {
    return page('Ask for a leaving certificate', 'The office checks the register first. Then you can collect the certificate from the school.', html`<form class="entry" data-form novalidate><fieldset class="part"><legend>The child</legend><div class="boxes">
      ${box('gr', 'G.R. number', input('gr', '', 'maxlength="30"'), { hint: 'It is written on the result card or old school papers' })}${box('name', 'Student’s name', input('name', '', 'maxlength="120" autocapitalize="words"'))}${box('father', 'Father’s name', input('father', '', 'maxlength="120" autocapitalize="words"'))}
      ${box('contact', 'Contact number', input('contact', '', 'type="tel" inputmode="tel" placeholder="0300 1234567" maxlength="60"'))}${box('reason', 'Why is the child leaving?', html`<textarea id="f-reason" name="reason" rows="2" maxlength="240"></textarea>`, { wide: true })}</div></fieldset>
      <div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div><p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button wide">${icon('leaving-certificate')}<span>Send the request</span></button></div></form>`);
  },
  bind(el) { simpleForm($('[data-form]', el), async (d) => { const r = await post('/family/leaving', d); done(el, r.byEmail ? byMail(r, 'The request') : sent('The request is sent', html`<p>The certificate is not made yet. The school office checks the register and confirms it first.</p><p>Visit the school office and tell them the form number.</p>`, { no: r.no })); }); },
};

// A plain form: sends its boxes, shows problems beside them.
export function simpleForm(form, work) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrors(form); const p = $('.problem', form); if (p) p.hidden = true;
    const b = $('button:not([type])', form); b.disabled = true; b.setAttribute('aria-busy', 'true');
    try { await work(Object.fromEntries(new FormData(form)), form); } catch (err) {
      if (!err.status && !err.body) console.error(err);
      if (err.body?.errors) showErrors(form, err.body.errors);
      if (p) { p.textContent = err.message; p.hidden = false; }
    } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
  });
}
const secret = (id, label, kind, hint) => box(id, label, html`<input id="f-${id}" name="${id}" type="password" autocomplete="${kind}">`, { hint });
const oneColumn = (legend, boxes) => html`<fieldset class="part"><legend class="hidden-legend">${legend}</legend><div class="boxes one">${boxes}</div></fieldset><p class="problem" role="alert" hidden></p>`;

export const signIn = {
  title: 'Office sign in', bare: true,
  async render() {
    if (app.user && !app.user.closed) return page(`Signed in as ${app.user.name}`, '', html`<div class="actions"><a class="button" href="/dashboard">${icon('dashboard')}<span>Open the register</span></a><button class="button quiet" data-out>${icon('sign-out')}<span>Sign out</span></button></div>`);
    const online = app.site?.online; const first = onDevice && !app.ownerReady;
    return page('School office', 'For Khalil Ahmed and the people he has approved.', html`${online && phoneApp && onDevice ? html`<div class="done">${icon('school-page')}<div><b>The school has one online register</b><p>${new URL(online).host}. Sign in there to see the same register as everyone else.</p><button class="button small" data-online>Open the online register</button></div></div>` : ''}
      <form class="entry" data-form novalidate>${oneColumn('Sign in', html`${box('email', 'Email', html`<input id="f-email" name="email" type="email" autocomplete="username" autocapitalize="none" inputmode="email">`)}${secret('password', 'Password', 'current-password')}<label class="tick"><input type="checkbox" name="keep" value="1"><span>Keep me signed in here. Do not tick this on a shared phone.</span></label>`)}
        <div class="save-bar"><button class="button">${icon('sign-in')}<span>Sign in</span></button><a class="button quiet" href="/sign-up">${icon('add-student')}<span>Create account</span></a></div></form>
      ${first ? html`<div class="sheet-page start-here"><h2>Khalil Ahmed</h2><p>Is this the school’s own phone? Start the office here once.</p><a class="button quiet" href="/owner-setup">${icon('administrators')}<span>Start the school office</span></a></div>`
        : html`<p class="hint">Forgot the password? Ask Khalil Ahmed to set a new one.${onDevice ? html` The owner can <a href="/owner-setup">use his recovery code</a>.` : ''}</p>`}${!onDevice && !app.ownerReady ? html`<p class="hint">The owner account is not made yet. <a href="/owner-setup">Make the owner account</a>.</p>` : ''}`);
  },
  bind(el) {
    $('[data-out]', el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => { await post('/sign-out'); app.user = null; go('/', true); }));
    $('[data-online]', el)?.addEventListener('click', () => phoneApp.setOnline(app.site.online));
    const f = $('[data-form]', el); if (f) simpleForm(f, async (d) => {
      try { app.user = (await post('/sign-in', { ...d, keep: Boolean(d.keep) })).user; go('/dashboard', true); } catch (e) { if (!e.body?.waiting) throw e; done(el, waitingPage(d.email)); }
    });
  },
};
const waitingPage = (email) => sent('Waiting for approval', html`<p>Khalil Ahmed has not approved <b>${email}</b> yet. When he does, you will get a message. Then sign in with your email and your password.</p><p><a class="button quiet" href="/sign-in">Try to sign in</a></p>`, { mark: 'waiting' });
export const signUp = {
  title: 'Create account', bare: true,
  async render() {
    return page('Create account', 'Khalil Ahmed gets an email about your request. You can sign in after he approves it.', html`<form class="entry" data-form novalidate>${oneColumn('Your account', html`${box('name', 'Your name', input('name', '', 'maxlength="80" autocapitalize="words"'))}${box('email', 'Email', html`<input id="f-email" name="email" type="email" autocomplete="username" autocapitalize="none" inputmode="email">`)}
      ${box('phone', 'Mobile number', input('phone', '', 'type="tel" inputmode="tel" placeholder="0300 1234567" maxlength="40"'), { hint: 'So he can tell you when the account is active' })}${secret('password', 'Choose a password', 'new-password', 'At least 8 letters or numbers. Nobody else sees it.')}
      ${onDevice ? '' : box('code', 'Code from the message', input('code', '', 'maxlength="12" autocapitalize="characters" spellcheck="false"'), { optional: true, hint: 'If Khalil Ahmed sent you a code, you can start at once' })}`)}
      <div class="save-bar"><button class="button">${icon('send')}<span>Ask for approval</span></button><a class="button quiet" href="/sign-in">I have an account</a></div></form>`);
  },
  bind(el) { simpleForm($('[data-form]', el), async (d) => { const r = await post('/sign-up', d); if (r.active) { app.user = (await post('/sign-in', { email: d.email, password: d.password })).user; go('/dashboard', true); } else done(el, waitingPage(d.email.trim())); }); },
};
export const ownerSetup = {
  title: 'Owner account', bare: true,
  async render() {
    const again = app.ownerReady; const token = onDevice && !again && app.site?.repo;
    return page(again ? 'Set a new owner password' : 'Make the owner account', onDevice ? (again ? 'Type the recovery code that was shown when the account was made.' : 'Only Khalil Ahmed should do this. The register is kept on this phone.') : again ? 'To do this, first put a new OWNER_SETUP_CODE in the hosting settings.' : 'Only Khalil Ahmed can do this. The setup code is in the hosting settings.', html`<form class="entry" data-form novalidate>${oneColumn('Owner', html`
      <div class="box"><span class="label">Email</span><p class="fixed-value">${OWNER}</p></div>${!onDevice || again ? box('code', onDevice ? 'Recovery code' : 'Setup code', input('code', '', 'autocapitalize="none" spellcheck="false"')) : ''}${token ? secret('token', 'GitHub token of the school page', 'off', `This app belongs to ${app.site.repo}. The token shows that you are the owner.`) : ''}${secret('password', 'New password', 'new-password', 'At least 8 letters or numbers')}`)}
      <div class="save-bar"><button class="button">${icon('administrators')}<span>${again ? 'Set the password' : 'Make the account'}</span></button></div></form>`);
  },
  bind(el) {
    simpleForm($('[data-form]', el), async (d) => {
      const r = await post('/owner-setup', d); app.ownerReady = true;
      if (r.recovery) await ask({ title: 'Write this code on paper', ok: 'I have written it down', firm: true, body: html`<p>If you forget the password, only this code can open the register again. It is not shown a second time and it is not emailed.</p><dl class="keys big"><div><dt>Recovery code</dt><dd>${r.recovery}</dd></div></dl>` });
      app.user = (await post('/sign-in', { email: OWNER, password: d.password })).user; go(onDevice ? '/dashboard' : '/administrators', true);
    });
  },
};
export const connect = {
  title: 'Connect to the school page', bare: true,
  async render({ query }) {
    if (!onDevice) { go('/', true); return html``; }
    return page('Connect to the school page', 'Then this app shows the school’s news, events and links, and updates by itself.', html`<form class="entry" data-form novalidate>${oneColumn('School page', box('address', 'Address of the school page', input('address', query.get('repo') || '', 'inputmode="url" autocapitalize="none" spellcheck="false" placeholder="https://name.github.io/school/"'), { hint: 'Ask the school for it' }))}<div class="save-bar"><button class="button">${icon('links')}<span>Connect</span></button></div></form>`);
  },
  bind(el) { const f = $('[data-form]', el); if (f) simpleForm(f, async (d) => { await post('/school', d); await post('/site/refresh'); await refreshStart(); location.hash = '#/'; location.reload(); }); },
};
export const closed = {
  title: 'Register closed', bare: true,
  async render() { return page('This register is closed to you', html`You are signed in as ${app.user?.email || 'an account'} but this account is not allowed to open the register. Ask Khalil Ahmed if you need it.`, html`<p><button class="button" data-out>${icon('sign-out')}<span>Sign out</span></button></p>`); },
  bind(el) { $('[data-out]', el).addEventListener('click', (e) => busy(e.currentTarget, async () => { await post('/sign-out'); app.user = null; go('/', true); })); },
};
