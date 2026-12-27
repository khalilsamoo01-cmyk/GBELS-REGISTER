import { SCHOOL, digits, longDate } from './shared.js';
import { $, $$, html, icon, set } from './ui.js';
import { app, sealImage } from './app.js';
import { onDevice, phoneApp } from './device.js';
import { lattice, tiles } from './look.js';

/* ---------- pieces ---------- */
// Plain text from the editor: a blank line starts a new paragraph, and web addresses become links.
export const prose = (t) => html`<div class="prose">${String(t || '').split(/\n{2,}/).filter(Boolean).map((p) => html`<p>${p.split('\n').map((l, i) => html`${i ? html`<br>` : ''}${l.split(/(https?:\/\/[^\s]+)/).map((x, j) => (j % 2 ? html`<a href="${x}" target="_blank" rel="noopener">${x}</a>` : x))}`)}</p>`)}</div>`;
export const forPhone = (v) => { const d = digits(v); return d.startsWith('0') ? `92${d.slice(1)}` : d; };
const NAMES = { phone: 'Call', whatsapp: 'WhatsApp', email: 'Email', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', telegram: 'Telegram', map: 'Map', app: 'Get the app' };
const hrefOf = (k, v) => (k === 'phone' ? `tel:+${forPhone(v)}` : k === 'whatsapp' ? `https://wa.me/${forPhone(v)}` : k === 'email' ? `mailto:${v}` : v);
const reach = (l) => html`<div class="reach">${Object.entries(NAMES).filter(([k]) => l[k] && !(k === 'app' && phoneApp)).map(([k, name]) => html`<a href="${hrefOf(k, l[k])}" target="_blank" rel="noopener">${icon(k)}<span>${name}</span></a>`)}</div>`;
const newsRow = (p, first) => html`<a class="story ${first ? 'first' : ''} ${p.image ? '' : 'no-image'}" href="/news/${p.id}">${p.image ? html`<img src="${p.image.url}" alt="" loading="lazy">` : ''}<div><time datetime="${p.date}">${longDate(p.date)}</time><h3>${p.title}</h3><p>${p.text}</p></div></a>`;
const eventCard = (e) => html`<a class="event" href="/events/${e.id}">${e.images[0] ? html`<img src="${e.images[0].url}" alt="" loading="lazy">` : lattice()}<div><time datetime="${e.date}">${longDate(e.date)}</time><h3>${e.title}</h3></div></a>`;
const partHead = (title, href, more) => html`<div class="part-head"><h2>${title}</h2>${href ? html`<a href="${href}">${more}</a>` : ''}</div>`;
const none = (ic, title, text) => html`<div class="empty">${icon(ic)}<h2>${title}</h2><p>${text}</p></div>`;
const person = (a) => html`<div class="person">${a.photo ? html`<img class="portrait-big" src="${a.photo.url}" alt="${a.name}">` : html`<div class="portrait-big">${lattice()}${icon('user')}</div>`}<div><h2>${a.name}</h2>${a.role ? html`<p class="role">${a.role}</p>` : ''}${a.bio ? prose(a.bio) : ''}</div></div>`;
const facts = () => html`<dl class="facts-line"><div><dt>SEMIS code</dt><dd>${SCHOOL.semis}</dd></div><div><dt>Union council</dt><dd>${SCHOOL.uc}</dd></div><div><dt>Taluka</dt><dd>${SCHOOL.taluka}</dd></div><div><dt>District</dt><dd>${SCHOOL.district}, ${SCHOOL.province}</dd></div></dl>`;
const foot = () => {
  const s = app.site; const onPhone = /android/i.test(navigator.userAgent) && onDevice && !phoneApp && s.repo;
  return html`<footer class="foot"><span>${SCHOOL.full}, ${SCHOOL.village}</span>${onPhone ? html`<a href="gbelsregister://school?repo=${encodeURIComponent(s.repo)}">Open in the school app</a>` : phoneApp && onDevice && !s.repo && !app.ownerReady ? html`<a href="/connect">Connect to the school page</a>` : ''}</footer>`;
};

/* ---------- pages ---------- */
export const home = {
  title: 'School', bare: true, cls: 'home',
  async render() {
    const s = app.site; const any = Object.keys(s.links).length;
    return html`<section class="hero">${lattice()}<div class="hero-photo" data-courtyard></div><div class="hero-in">${sealImage('hero-seal')}<h1>${SCHOOL.full}</h1><p>${SCHOOL.village}</p><p class="place">${SCHOOL.place}</p>
        <div class="actions"><a class="button" href="/admission-form">${icon('admission-form')}<span>Admission form</span></a><a class="button glass" href="/leaving-request">${icon('leaving-certificate')}<span>Leaving certificate</span></a></div></div></section>${tiles()}
      ${s.welcome ? html`<p class="welcome">${s.welcome}</p>` : ''}
      ${s.posts.length ? html`<section class="school-part">${partHead('News', s.posts.length > 3 ? '/news' : '', 'All news')}${s.posts.slice(0, 3).map((p, i) => newsRow(p, i === 0 && p.image))}</section>` : ''}
      ${s.events.length ? html`<section class="school-part">${partHead('Events', '/events', 'All events')}<div class="events">${s.events.slice(0, 8).map(eventCard)}</div></section>` : ''}
      ${s.about.bio || s.about.photo ? html`<section class="school-part">${person(s.about)}</section>` : ''}
      ${any ? html`<section class="school-part">${partHead('Reach the school')}${reach(s.links)}</section>` : ''}
      <section class="school-part">${facts()}</section>${foot()}`;
  },
};
export const news = { title: 'News', bare: true, async render() { const l = app.site.posts; return html`<div class="page-head"><h1>News</h1></div>${l.length ? l.map((p, i) => newsRow(p, i === 0 && p.image)) : none('news', 'No news yet', 'What the school writes will appear here.')}`; } };
const one = (list, id) => app.site[list].find((x) => x.id === id);
const storyPage = {
  title: ({ params }) => one('posts', params.id)?.title || 'News', bare: true, cls: '',
  async render({ params }) { const p = one('posts', params.id); return html`<article class="narrow"><a class="back" href="/news">${icon('back')}<span>News</span></a>${p ? html`<h1>${p.title}</h1><p class="lead">${longDate(p.date)}</p>${p.image ? html`<img src="${p.image.url}" alt="" class="story-photo">` : ''}${prose(p.text)}` : none('news', 'This news is not here any more', 'It may have been removed.')}</article>`; },
};
export { storyPage as story };
export const events = { title: 'Events', bare: true, async render() { const l = app.site.events; return html`<div class="page-head"><h1>Events</h1></div>${l.length ? html`<div class="event-grid">${l.map(eventCard)}</div>` : none('events', 'No events yet', 'Photographs of school events will appear here.')}`; } };
export const event = {
  title: ({ params }) => one('events', params.id)?.title || 'Event', bare: true,
  async render({ params }) { const e = one('events', params.id); return html`<a class="back" href="/events">${icon('back')}<span>Events</span></a>${e ? html`<h1>${e.title}</h1><p class="lead">${longDate(e.date)}</p>${e.text ? prose(e.text) : ''}<div class="gallery">${e.images.map((p, i) => html`<button type="button" data-see="${i}" aria-label="Photograph ${i + 1} of ${e.images.length}"><img src="${p.url}" alt="" loading="lazy"></button>`)}</div>` : none('events', 'This event is not here any more', 'It may have been removed.')}`; },
  bind(el, { params }) { const e = one('events', params.id); $$('[data-see]', el).forEach((b) => b.addEventListener('click', () => see(e, Number(b.dataset.see)))); },
};
function see(e, at) {
  const d = document.createElement('dialog'); d.className = 'viewer'; const n = e.images.length;
  set(d, html`<img alt=""><button class="icon-button" data-shut aria-label="Close">${icon('close')}</button>${n > 1 ? html`<button class="icon-button" data-go="-1" aria-label="Photograph before">${icon('back')}</button><button class="icon-button" data-go="1" aria-label="Next photograph">${icon('next')}</button>` : ''}<p></p>`);
  const turn = (i) => { at = (i + n) % n; const m = $('img', d); m.src = e.images[at].url; m.alt = `${e.title}, photograph ${at + 1}`; $('p', d).textContent = `${at + 1} of ${n}`; }; const end = () => { d.close(); d.remove(); };
  $$('[data-go]', d).forEach((b) => b.addEventListener('click', () => turn(at + Number(b.dataset.go)))); $('[data-shut]', d).addEventListener('click', end); d.addEventListener('cancel', () => d.remove());
  d.addEventListener('keydown', (k) => { if (k.key === 'ArrowRight') turn(at + 1); if (k.key === 'ArrowLeft') turn(at - 1); }); let x0 = 0; d.addEventListener('touchstart', (t) => { x0 = t.touches[0].clientX; }, { passive: true }); d.addEventListener('touchend', (t) => { const m = t.changedTouches[0].clientX - x0; if (Math.abs(m) > 50) turn(at + (m < 0 ? 1 : -1)); });
  document.body.append(d); turn(at); d.showModal();
}
export const about = { title: 'About', bare: true, async render() { const s = app.site; return html`<div class="page-head"><h1>About</h1></div><section class="school-part">${person(s.about)}</section>${Object.keys(s.links).length ? html`<section class="school-part">${partHead('Reach the school')}${reach(s.links)}</section>` : ''}<section class="school-part">${facts()}</section>${foot()}`; } };
