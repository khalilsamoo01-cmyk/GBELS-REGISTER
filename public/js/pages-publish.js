import { longDate, parseDate, todayPK } from './shared.js';
import { $, $$, api, ask, box, busy, get, html, icon, input, post, raw, schoolPicture, set, toast } from './ui.js';
import { bindMasks, dateBox } from './form.js';
import { simpleForm } from './pages-public.js';
import { app, go, newFrame, refreshStart, show } from './app.js';
import { onDevice } from './device.js';

const put = (part) => api('PUT', '/site/draft', part);
const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
const head = (title, lead = '', back = '/school-page', label = 'School page') => html`${back ? html`<a class="back" href="${back}">${icon('back')}<span>${label}</span></a>` : ''}<div class="page-head"><div><h1>${title}</h1>${lead ? html`<p class="lead">${lead}</p>` : ''}</div></div>`;
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join('');
const bare = (p) => p && { id: p.id, path: p.path };
const strip = (list) => list.map((x) => ({ ...x, ...(x.images ? { images: x.images.map(bare) } : { image: bare(x.image) }) }));

/* ---------- one place for everything on the school page ---------- */
export const schoolPage = {
  title: 'School page',
  async render() {
    const s = await get('/site/draft'); const owner = app.user.role === 'owner'; const row = (href, ic, title, text, image) => html`<li><a class="row-link" href="${href}">${image ? html`<img src="${image}" alt="">` : icon(ic)}<span><b>${title}</b><span>${text}</span></span>${icon('open')}</a></li>`;
    const filled = Object.keys(s.links).length;
    return html`${head('School page', 'What everybody sees on the website and in the app. Change it here, then publish.', '')}
      <div class="publish-bar"><p><b>${s.changed ? 'You have changes to publish' : 'Everything is published'}</b><small>${s.publishedAt ? `Last published ${day(s.publishedAt)}${s.publishedBy ? ` by ${s.publishedBy}` : ''}` : 'Not published yet'}</small></p><button class="button" data-publish ${s.changed ? '' : raw('disabled')}>${icon('publish')}<span>Publish</span></button></div>
      <section class="sheet-page"><h2>News</h2>${s.posts.length ? html`<ul class="lines">${s.posts.slice(0, 30).map((p) => row(`/school-page/news/${p.id}`, 'news', p.title, longDate(p.date), p.image?.url))}</ul>` : html`<p>Write the first news: admissions, holidays, results.</p>`}<a class="button" href="/school-page/news/new">${icon('news')}<span>Write news</span></a></section>
      <section class="sheet-page"><h2>Events</h2>${s.events.length ? html`<ul class="lines">${s.events.slice(0, 30).map((e) => row(`/school-page/events/${e.id}`, 'events', e.title, `${longDate(e.date)}, ${some(e.images.length, 'photograph')}`, e.images[0]?.url))}</ul>` : html`<p>Add an event with its photographs. Each event gets its own folder on GitHub.</p>`}<a class="button" href="/school-page/events/new">${icon('add-photograph')}<span>Add an event</span></a></section>
      ${owner ? html`<section class="sheet-page"><h2>The page itself</h2><ul class="lines">${row('/school-page/pictures', 'photograph', 'Cover photograph and seal', app.courtyard ? 'The cover is set' : 'No cover yet', app.courtyard)}${row('/school-page/about', 'about', 'About', s.about.bio ? s.about.name : `${s.about.name}. Add your picture and a few lines`, s.about.photo?.url)}${row('/school-page/links', 'links', 'Numbers and social accounts', filled ? some(filled, 'link') : 'Phone, WhatsApp, Facebook and more')}${row('/school-page/look', 'look', 'Colours and writing style', `${LOOKS[s.theme.color][0]}, ${STYLES[s.theme.font][0]}`)}</ul></section>` : ''}`;
  },
  bind(el) {
    $('[data-publish]', el).addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const r = await post('/site/publish'); await refreshStart();
      toast(r.github ? `Published. The website and the app show it in a few minutes.${r.sent ? ` ${some(r.sent, 'picture')} sent to GitHub.` : ''}` : onDevice ? 'Published on this phone only. Connect GitHub so other phones see it.' : 'Published on this website.'); newFrame(); show({ keepPlace: true });
    }));
  },
};

/* ---------- news and events ---------- */
const dropBar = (isNew, what) => html`<p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('check')}<span>Save</span></button>${isNew ? '' : html`<button type="button" class="button quiet danger-text" data-drop>${icon('delete')}<span>Remove this ${what}</span></button>`}</div>`;
const title = (v) => box('title', 'Title', input('title', v, 'maxlength="140"')); const words = (v, label, rows) => box('text', label, html`<textarea id="f-text" name="text" rows="${rows}" maxlength="4000">${v || ''}</textarea>`, { wide: true });
const needTitle = (d) => { if (!d.title.trim()) throw Object.assign(new Error('Write a title.'), { body: { errors: { title: 'Write a title.' } } }); if (d.date && !parseDate(d.date)) throw Object.assign(new Error('Check the date.'), { body: { errors: { date: 'Write the date as day-month-year.' } } }); };
async function upload(file, kind = 'event') { return post('/site/picture', { picture: await schoolPicture(file, kind) }); }
const dropItem = (el, list, item, what) => $('[data-drop]', el)?.addEventListener('click', async () => { const s = await get('/site/draft'); if (await ask({ title: `Remove this ${what}?`, danger: true, ok: 'Remove', body: html`<p>${item.title}</p><p>It goes from the website and the app when you publish.</p>`, onOk: () => put({ [list]: strip(s[list].filter((x) => x.id !== item.id)) }) })) { delete $('form', el)?.dataset.dirty; toast('Removed. Publish to finish.'); go('/school-page', true); } });
const saveItem = async (list, item) => { const s = await get('/site/draft'); await put({ [list]: strip([item, ...s[list].filter((x) => x.id !== item.id)]) }); };

export const newsForm = {
  title: 'News',
  async render({ params }) {
    const s = await get('/site/draft'); const p = s.posts.find((x) => x.id === params.id) || { id: newId(), date: todayPK(), isNew: true }; this.p = p;
    return html`${head(p.isNew ? 'Write news' : 'Edit news')}<form class="entry" data-form novalidate><fieldset class="part"><legend>News</legend><div class="boxes">${title(p.title)}${dateBox('date', p.date, { label: 'Date' })}${words(p.text, 'What do you want to say?', 7)}</div></fieldset>
      <fieldset class="part"><legend>Picture</legend><div class="picture-row" style="border:0;padding:0"><div class="picture" data-image>${p.image ? html`<img src="${p.image.url}" alt="">` : icon('news')}</div><div><p>One picture, if you have it.</p><label class="button small quiet file-button">${icon('add-photograph')}<span>Choose picture</span><input type="file" accept="image/*" data-pick></label></div></div></fieldset>${dropBar(p.isNew, 'news')}</form>`;
  },
  bind(el) {
    const p = this.p; const form = $('[data-form]', el); bindMasks(form); form.addEventListener('input', () => { form.dataset.dirty = '1'; });
    $('[data-pick]', el).addEventListener('change', (e) => busy(null, async () => { const f = e.target.files[0]; if (!f) return; p.image = await upload(f); set($('[data-image]', el), html`<img src="${p.image.url}" alt="">`); }));
    simpleForm(form, async (d) => { needTitle(d); await saveItem('posts', { id: p.id, title: d.title, text: d.text, date: d.date, image: p.image || null }); delete form.dataset.dirty; toast('Saved. Publish when you are ready.'); go('/school-page', true); }); dropItem(el, 'posts', p, 'news');
  },
};
export const eventForm = {
  title: 'Event',
  async render({ params }) {
    const s = await get('/site/draft'); const e = s.events.find((x) => x.id === params.id) || { id: newId(), date: todayPK(), images: [], isNew: true }; this.e = e;
    return html`${head(e.isNew ? 'Add an event' : 'Edit event')}<form class="entry" data-form novalidate><fieldset class="part"><legend>Event</legend><div class="boxes">${title(e.title)}${dateBox('date', e.date, { label: 'Date of the event' })}${words(e.text, 'A few lines about it', 4)}</div></fieldset>
      <fieldset class="part"><legend>Photographs</legend><p>Choose many at once. Up to 40 for one event.${e.folder ? html` Folder on GitHub: <b>events/${e.folder}</b>` : ''}</p><ul class="thumbs" data-thumbs></ul><p><label class="button quiet file-button">${icon('add-photograph')}<span data-many>Add photographs</span><input type="file" accept="image/*" multiple data-pick></label></p></fieldset>${dropBar(e.isNew, 'event')}</form>`;
  },
  bind(el) {
    const e = this.e; const form = $('[data-form]', el); const list = $('[data-thumbs]', el); bindMasks(form); form.addEventListener('input', () => { form.dataset.dirty = '1'; });
    const draw = () => set(list, html`${e.images.map((p, i) => html`<li><img src="${p.url}" alt="Photograph ${i + 1}"><button type="button" data-cut="${i}" aria-label="Remove photograph ${i + 1}">${icon('close')}</button></li>`)}`); draw();
    list.addEventListener('click', (x) => { const b = x.target.closest('[data-cut]'); if (b) { e.images.splice(Number(b.dataset.cut), 1); form.dataset.dirty = '1'; draw(); } });
    $('[data-pick]', el).addEventListener('change', async (x) => {
      const files = [...x.target.files].slice(0, 40 - e.images.length); x.target.value = ''; const label = $('[data-many]', el); const save = $('.save-bar button', el); save.disabled = true; let bad = 0;
      for (const [i, f] of files.entries()) { label.textContent = `Adding ${i + 1} of ${files.length}`; try { e.images.push(await upload(f)); draw(); } catch { bad++; } }
      label.textContent = 'Add photographs'; save.disabled = false; form.dataset.dirty = '1'; if (bad) toast(`${some(bad, 'picture')} could not be opened.`, 'bad');
    });
    simpleForm(form, async (d) => { needTitle(d); await saveItem('events', { id: e.id, title: d.title, text: d.text, date: d.date, images: e.images }); delete form.dataset.dirty; toast('Saved. Publish when you are ready.'); go('/school-page', true); }); dropItem(el, 'events', e, 'event');
  },
};

/* ---------- cover, about, links, looks ---------- */
export const pictures = {
  title: 'Cover photograph and seal',
  async render() {
    const one = (which, name, text, url) => html`<div class="picture-row"><div class="picture ${which}-picture">${url ? html`<img src="${url}" alt="${name}">` : icon(which === 'seal' ? 'school' : 'photograph')}</div><div><b>${name}</b><p>${text}</p><label class="button small quiet file-button">${icon('upload')}<span>${url ? 'Change picture' : 'Choose picture'}</span><input type="file" accept="image/*" data-picture="${which}"></label></div></div>`;
    const s = await get('/site/draft');
    return html`${head('Cover photograph and seal')}<section class="sheet-page">${one('courtyard', 'Cover photograph', 'The large picture that opens the school page, and the dashboard banner.', app.courtyard)}${one('seal', 'School seal', 'The logo on every page, profile and certificate.', app.seal)}</section>
      <form data-form novalidate class="sheet-page"><h2>Welcome line</h2>${box('welcome', 'One or two sentences under the cover', html`<textarea id="f-welcome" name="welcome" rows="3" maxlength="400">${s.welcome}</textarea>`)}<p class="problem" role="alert" hidden></p><button class="button">${icon('check')}<span>Save</span></button></form>`;
  },
  bind(el) {
    $$('[data-picture]', el).forEach((i) => i.addEventListener('change', () => busy(null, async () => { const f = i.files[0]; if (!f) return; await post(`/school-picture/${i.dataset.picture}`, { picture: await schoolPicture(f, i.dataset.picture) }); await refreshStart(); newFrame(); toast('The picture is saved. Publish so other phones see it.'); show({ keepPlace: true }); })));
    simpleForm($('[data-form]', el), async (d) => { await put({ welcome: d.welcome }); toast('Saved. Publish when you are ready.'); });
  },
};
export const aboutForm = {
  title: 'About',
  async render() {
    const { about: a } = await get('/site/draft'); this.photo = a.photo;
    return html`${head('About', 'Who looks after the school page and the register.')}<form class="entry" data-form novalidate><fieldset class="part"><legend>Your profile</legend><div class="picture-row" style="border:0;padding-top:0"><div class="picture" data-image>${a.photo ? html`<img src="${a.photo.url}" alt="">` : icon('user')}</div><div><b>Your picture</b><p>A clear picture of your face.</p><label class="button small quiet file-button">${icon('photograph')}<span>Choose picture</span><input type="file" accept="image/*" data-pick></label></div></div>
      <div class="boxes">${box('name', 'Name', input('name', a.name, 'maxlength="80" autocapitalize="words"'))}${box('role', 'Position', input('role', a.role, 'maxlength="100"'), { hint: 'For example, your post at the school' })}${box('bio', 'About you or the school', html`<textarea id="f-bio" name="bio" rows="7" maxlength="2000">${a.bio}</textarea>`, { wide: true })}</div></fieldset><p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('check')}<span>Save</span></button></div></form>`;
  },
  bind(el) {
    $('[data-pick]', el).addEventListener('change', (e) => busy(null, async () => { const f = e.target.files[0]; if (!f) return; this.photo = await upload(f, 'face'); set($('[data-image]', el), html`<img src="${this.photo.url}" alt="">`); }));
    simpleForm($('[data-form]', el), async (d) => { await put({ about: { ...d, photo: bare(this.photo) } }); toast('Saved. Publish when you are ready.'); go('/school-page', true); });
  },
};
const LINKS = [['phone', 'Phone number', '0300 1234567', 'tel'], ['whatsapp', 'WhatsApp number', '0300 1234567', 'tel'], ['email', 'Email', '', 'email'], ['facebook', 'Facebook', 'https://facebook.com/', 'url'], ['instagram', 'Instagram', 'https://instagram.com/', 'url'], ['youtube', 'YouTube', 'https://youtube.com/', 'url'], ['tiktok', 'TikTok', 'https://tiktok.com/', 'url'], ['telegram', 'Telegram', 'https://t.me/', 'url'], ['map', 'Google Maps link', 'https://maps.app.goo.gl/', 'url'], ['app', 'Link to download the app', 'https://', 'url']];
export const linksForm = {
  title: 'Numbers and social accounts',
  async render() { const s = await get('/site/draft'); return html`${head('Numbers and social accounts', 'Leave a box blank to hide it.')}<form class="entry" data-form novalidate><fieldset class="part"><legend>How people reach the school</legend><div class="boxes">${LINKS.map(([k, label, hint, mode]) => box(k, label, input(k, s.links[k] || '', `inputmode="${mode}" autocapitalize="none" spellcheck="false" placeholder="${hint}" maxlength="300"`)))}</div></fieldset>
      <fieldset class="part"><legend>Online register</legend><div class="boxes">${box('online', 'Address of the online register', input('online', s.online, 'inputmode="url" autocapitalize="none" spellcheck="false" placeholder="https://"'), { wide: true, hint: 'Only if the register runs on a website server. The app on every phone then offers to open it.' })}</div></fieldset><p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('check')}<span>Save</span></button></div></form>`; },
  bind(el) {
    const help = { tel: 'Write the full number.', email: 'Check the email address.', url: 'Copy the whole address, for example https://facebook.com/school' };
    simpleForm($('[data-form]', el), async (d) => {
      const { online, ...links } = d; const r = await put({ links, online }); const errors = {};
      for (const [k, , , mode] of LINKS) if (links[k].trim() && !r.links[k]) errors[k] = help[mode];
      if (online.trim() && !r.online) errors.online = 'Write the full address with https://';
      if (Object.keys(errors).length) throw Object.assign(new Error('The other boxes are saved. These need fixing.'), { body: { errors } });
      toast('Saved. Publish when you are ready.'); go('/school-page', true);
    });
  },
};
const LOOKS = { tile: ['Blue tile', '#0b7377', '#06343c', '#1d4f91'], ajrak: ['Ajrak', '#9c2a30', '#1a2148', '#26356f'], lake: ['Keenjhar lake', '#1c5aa6', '#0a2348', '#0b7377'], palm: ['Date palm', '#2c6b3a', '#10301d', '#8a5a12'] };
const STYLES = { modern: ['Modern', 'Lexend', '"Lexend"'], classic: ['Classic', 'Literata and Atkinson', '"Literata"'], book: ['School book', 'Zilla Slab and Atkinson', '"Zilla Slab"'] };
const MODES = [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];
export const lookForm = {
  title: 'Colours and writing style',
  async render() {
    const { theme: t } = await get('/site/draft'); const pick = (name, v, now) => html`<input type="radio" name="${name}" value="${v}" ${v === now ? raw('checked') : ''}>`;
    return html`${head('Colours and writing style', 'For the website and the app. Every person can still switch between light and dark with the sun or moon button.')}<form class="entry" data-form novalidate>
      <fieldset class="part"><legend>Colours</legend><div class="swatches">${Object.entries(LOOKS).map(([k, [name, a, b, c]]) => html`<label>${pick('color', k, t.color)}<span><i style="--c1:${a};--c2:${b};--c3:${c}"></i>${name}</span></label>`)}</div></fieldset>
      <fieldset class="part"><legend>Writing style</legend><div class="samples">${Object.entries(STYLES).map(([k, [name, family, css]]) => html`<label>${pick('font', k, t.font)}<span><b style='font-family:${raw(css)}'>${name}</b><small>${family}</small></span></label>`)}</div></fieldset>
      <fieldset class="part"><legend>Light or dark</legend><div class="choice">${MODES.map(([k, name]) => html`<label>${pick('mode', k, t.mode)}<span>${name}</span></label>`)}</div></fieldset><p class="problem" role="alert" hidden></p><div class="save-bar"><button class="button">${icon('check')}<span>Save</span></button></div></form>`;
  },
  bind(el) {
    const form = $('[data-form]', el); const root = document.documentElement; form.addEventListener('change', () => { const d = Object.fromEntries(new FormData(form)); root.dataset.color = d.color; root.dataset.font = d.font; }); // shows the choice at once
    simpleForm(form, async (d) => { await put({ theme: d }); toast('Saved. Publish when you are ready.'); go('/school-page', true); });
  },
};

/* ---------- GitHub: the control page ---------- */
const TOKEN_PAGE = 'https://github.com/settings/personal-access-tokens/new';
export const github = {
  title: 'GitHub',
  async render() {
    const g = await get('/github'); this.g = g; const ext = (href, text) => html`<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
    const form = (open) => html`<form data-form novalidate><div class="boxes">${box('repo', 'Repository', input('repo', g.repo || '', 'autocapitalize="none" spellcheck="false" placeholder="your-name/gbels-school"'), { hint: 'Use a new repository only for the school. If it is not there yet, it can be made for you.' })}${box('token', 'Token', html`<input id="f-token" name="token" type="password" autocomplete="off" spellcheck="false">`, { hint: `It is kept ${onDevice ? 'on this phone' : 'on the server'} and never shown again.` })}</div><p class="problem" role="alert" hidden></p><button class="button">${icon('github')}<span>${open ? 'Connect' : 'Save the new token'}</span></button></form>`;
    if (!g.connected) return html`${head('GitHub', 'GitHub carries the school page to the website and to the app on every phone.', '')}
      <section class="sheet-page"><h2>Connect</h2>${form(true)}</section>
      <section class="sheet-page"><h2>How to get the token</h2><ol class="steps"><li>Sign in on ${ext('https://github.com', 'github.com')} and open ${ext(TOKEN_PAGE, 'the new token page')}.</li><li>Name it GBELS and choose how long it lasts. When it ends, make a new one here.</li><li>Under Repository access, choose <b>Only select repositories</b> and pick the school’s repository.</li><li>Under Permissions, set <b>Contents</b> to Read and write. To put the page online from here, also set <b>Pages</b> and <b>Administration</b> to Read and write.</li><li>Press Generate token, copy it, and paste it above.</li></ol></section>
      <div class="notes">${icon('warning')}<div><b>Never send the token to anyone.</b> Whoever has it can change the school page. No student data goes to GitHub.</div></div>`;
    return html`${head('GitHub', 'GitHub carries the school page to the website and to the app on every phone.', '')}
      <section class="sheet-page"><div class="state-line">${icon('github')}<div><b>${g.repo}</b><p>Connected${g.login ? ` as ${g.login}` : ''}. Token ending in ${g.tokenEnd}.</p></div></div>${g.private ? html`<div class="notes" style="margin-top:14px">${icon('warning')}<div><b>This repository is private.</b> The website and other phones cannot read it. Make it public in GitHub under Settings.</div></div>` : ''}<div class="actions"><a class="button" href="/school-page">${icon('school-page')}<span>Edit and publish</span></a><a class="button quiet" href="https://github.com/${g.repo}" target="_blank" rel="noopener">${icon('open')}<span>See it on GitHub</span></a></div></section>
      <section class="sheet-page"><h2>School website</h2>${g.page ? html`<p>The address of the school page:</p><p><b>${ext(g.address, g.address)}</b></p><p class="hint">After the first time, GitHub needs a few minutes to open it.</p>` : html`<p>Put this page online at <b>${g.address}</b>. Anyone can then see the news and events, and send forms to the school by email.</p>`}${onDevice ? html`<button class="button ${g.page ? 'quiet' : ''}" data-online>${icon('publish')}<span>${g.page ? 'Send the newest page' : 'Put the page online'}</span></button>` : html`<p class="hint">The page is sent from the school app. This website already shows the same school page.</p>`}</section>
      <section class="sheet-page"><h2>Other phones</h2><p>Install the app on the other phone, open the school website there in Chrome, and press <b>Open in the school app</b>. You can also open the app, press <b>Connect to the school page</b>, and write:</p><p><b>${g.address}</b></p></section>
      <section class="sheet-page"><h2>Change the token</h2>${form(false)}</section><section class="sheet-page"><h2>Disconnect</h2><p>The token is erased from here. The published page stays on GitHub.</p><button class="button quiet danger-text" data-cut>${icon('delete')}<span>Disconnect GitHub</span></button></section>`;
  },
  bind(el) {
    simpleForm($('[data-form]', el), async (d) => {
      const send = (make) => post('/github', { ...d, make });
      try { await send(false); } catch (e) { if (!e.body?.canMake) throw e; if (!(await ask({ title: 'Make this repository?', ok: 'Make it', body: html`<p><b>${d.repo.trim()}</b> is not on GitHub yet. It will be a new public repository for the school page.</p>`, onOk: () => send(true) }))) return; }
      toast('GitHub is connected.'); await refreshStart(); show();
    });
    $('[data-online]', el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const text = await pageText(); const send = (q) => api('POST', `/github/page${q}`, new Blob([text]), { 'Content-Type': 'text/html' });
      let r; try { r = await send(''); } catch (x) { if (!x.body?.otherSite) throw x; r = await ask({ title: 'Another website is here', danger: true, ok: 'Replace that website', body: html`<p><b>${this.g.repo}</b> already has a website in it. Putting the school page here removes its front page.</p><p>It is safer to cancel and connect a new repository.</p>`, onOk: () => send('?replace=1') }); if (!r) return; }
      toast(r.page ? 'The page is on its way. It opens in a few minutes.' : 'The page is sent. Now open GitHub, Settings, Pages, and choose the branch main.', r.page ? 'good' : 'bad'); show();
    }));
    $('[data-cut]', el)?.addEventListener('click', async () => { if (await ask({ title: 'Disconnect GitHub?', danger: true, ok: 'Disconnect', body: html`<p>You need a token to connect again.</p>`, onOk: () => post('/github/disconnect') })) { toast('GitHub is disconnected.'); show(); } });
  },
};
// The page sends itself. A page opened as a file cannot read its own file, so it asks for it.
async function pageText() {
  if (/^https?:/.test(location.protocol)) { const r = await fetch(location.pathname, { cache: 'no-store' }).catch(() => null); const t = r?.ok ? await r.text() : ''; if (t.includes('gbels-register-page')) return t; }
  const f = await new Promise((ok) => { ask({ title: 'Choose index.html', ok: 'Close', body: html`<p>This page is open as a file, so choose the same index.html file once.</p><label class="button quiet file-button">${icon('upload')}<span>Choose index.html</span><input type="file" accept=".html,text/html" data-html></label>`, onOpen: (d) => $('[data-html]', d).addEventListener('change', (e) => { ok(e.target.files[0]); $('[data-ok]', d).click(); }) }).then(() => ok(null)); });
  if (!f) throw new Error('No file was chosen.'); return f.text();
}
