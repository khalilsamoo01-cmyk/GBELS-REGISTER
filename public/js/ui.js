import { ICONS } from './icons.js';
import { fillFiles, keepFile, request } from './device.js';

/* ---------- safe HTML: everything put into a template is escaped unless it is already HTML ---------- */
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const put = (v) => (v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : esc(v));
export const html = (s, ...v) => new Raw(s.reduce((out, part, i) => out + put(v[i - 1]) + part));
export const icon = (name, cls = '') => new Raw(`<svg class="icon ${cls}" data-icon="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`);
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const set = (el, content) => { el.innerHTML = put(content); fillFiles(el); return el; };
export const local = (text) => (text ? html`<span class="local" dir="rtl" lang="sd">${text}</span>` : '');

/* ---------- talking to the server ---------- */
export class ApiError extends Error { constructor(status, body) { super(body.error || 'Something went wrong. Try again.'); this.status = status; this.body = body; } }
export async function api(method, url, body, headers) {
  let r;
  try {
    r = await request(url, { method, headers: { 'X-Register': '1', ...(body && !headers ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? (headers ? body : JSON.stringify(body)) : undefined });
  } catch (e) {
    if (window.REGISTER) console.error(e); throw new ApiError(0, { error: 'No connection to the register. Check the internet and try again. Nothing was saved.' }); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && url !== '/sign-in') window.dispatchEvent(new CustomEvent('signed-out')); if (data.closed) window.dispatchEvent(new CustomEvent('closed')); throw new ApiError(r.status, data); }
  return data;
}
export const get = (u) => api('GET', u);
export const post = (u, b) => api('POST', u, b);
export async function save(url, button) {
  await busy(button, async () => {
    const r = await request(url);
    if (!r.ok) throw new ApiError(r.status, await r.json().catch(() => ({})));
    const name = decodeURIComponent((r.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'register.xlsx');
    const where = await keepFile(await r.blob(), name);
    toast(where || `${name} is downloaded.`);
  });
}

/* ---------- small feedback ---------- */
export function toast(text, kind = 'good') {
  const el = document.createElement('div'); el.className = `toast ${kind}`;
  set(el, html`${icon(kind === 'good' ? 'check' : 'warning')}<span>${text}</span>`);
  const all = $$('.toast', $('#toasts')); all.filter((x) => x.textContent.trim() === String(text).trim()).forEach((x) => x.remove()); if (all.length > 1) all[0].remove();
  $('#toasts').append(el); setTimeout(() => el.remove(), kind === 'good' ? 4500 : 8000);
}
// Runs work while the button shows it is busy, and shows any problem as a message.
export async function busy(button, work) {
  if (button?.disabled) return undefined;
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
  try { return await work(); } catch (e) { if (!(e instanceof ApiError)) console.error(e); toast(e.message || 'Something went wrong.', 'bad'); return undefined; } finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
}

/* ---------- dialog: returns what onOk returns, or null when closed ---------- */
export function ask({ title, body, ok, danger = false, cancel = 'Cancel', firm = false, onOk = () => true, onOpen }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog'); d.className = 'sheet';
    set(d, html`<form method="dialog" novalidate><header><h2>${title}</h2>${firm ? '' : html`<button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button>`}</header>
      <div class="sheet-body">${body}<p class="problem" role="alert" hidden></p></div>
      <footer>${firm ? '' : html`<button type="button" class="button quiet" data-close>${cancel}</button>`}<button class="button ${danger ? 'danger' : ''}" data-ok>${ok}</button></footer></form>`);
    document.body.append(d);
    const end = (v) => { d.close(); d.remove(); resolve(v); };
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => end(null)));
    d.addEventListener('cancel', (e) => { e.preventDefault(); if (!firm) end(null); });
    d.addEventListener('click', (e) => { if (e.target === d && !firm) end(null); });
    $('form', d).addEventListener('submit', async (e) => {
      e.preventDefault(); const b = $('[data-ok]', d); b.disabled = true; b.setAttribute('aria-busy', 'true'); clearErrors(d); $('.problem', d).hidden = true;
      try { end((await onOk(d)) ?? true); } catch (err) {
        b.disabled = false; b.removeAttribute('aria-busy');
        if (err.body?.errors) showErrors(d, err.body.errors);
        const p = $('.problem', d); p.textContent = err.message; p.hidden = false;
      }
    });
    d.showModal(); onOpen?.(d);
  });
}

/* ---------- boxes and their messages ---------- */
export const box = (id, label, control, { hint, optional, wide } = {}) => html`<div class="box ${wide ? 'wide' : ''}" data-box="${id}">
  <label for="f-${id}">${label}${optional ? html` <span class="optional">if you have it</span>` : ''}</label>${control}${hint ? html`<p class="hint" id="h-${id}">${hint}</p>` : ''}<p class="error" id="e-${id}" hidden></p></div>`;
export const input = (id, value = '', attrs = '') => html`<input id="f-${id}" name="${id}" value="${value ?? ''}" aria-describedby="e-${id}" autocomplete="off" ${new Raw(attrs)}>`;
export const raw = (s) => new Raw(s);
export function clearErrors(el) { $$('.box.wrong', el).forEach((b) => { b.classList.remove('wrong'); const p = $('.error', b); p.hidden = true; p.textContent = ''; $('input,select,textarea', b)?.removeAttribute('aria-invalid'); }); }
export function showErrors(el, errors) {
  let first;
  for (const [k, msg] of Object.entries(errors)) {
    const b = $(`[data-box="${k}"]`, el); if (!b) continue;
    b.classList.add('wrong'); const p = $('.error', b); p.textContent = msg; p.hidden = false;
    const c = $('input,select,textarea', b); c?.setAttribute('aria-invalid', 'true');
    if (!first || (b.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) first = b;
  }
  if (first) { first.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('input,select,textarea', first)?.focus({ preventScroll: true }); }
  return first;
}

/* ---------- typing helpers: 27-12-2016 and 41401-1234567-1 ---------- */
export function maskDate(el) {
  el.addEventListener('input', (e) => {
    if (e.inputType?.startsWith('delete') || e.inputType === 'insertFromPaste') return;
    let v = el.value.replace(/[/. ]/g, '-').replace(/^(\d)-$/, '0$1-').replace(/^(\d\d-)(\d)-$/, '$10$2-');
    if (/^\d{4}-/.test(v)) return;
    const d = v.replace(/\D/g, '').slice(0, 8);
    v = d.length < 2 ? d : d.length < 4 ? `${d.slice(0, 2)}-${d.slice(2)}` : `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}`;
    if (v !== el.value) el.value = v;
  });
}
export function maskCnic(el) {
  el.addEventListener('input', (e) => {
    if (e.inputType?.startsWith('delete')) return;
    const d = el.value.replace(/\D/g, '').slice(0, 13);
    el.value = d.length < 5 ? d : d.length < 12 ? `${d.slice(0, 5)}-${d.slice(5)}` : `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
  });
}

/* ---------- pictures: made smaller on the phone before they are sent ---------- */
const toBase64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
async function draw(file, size) {
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('This picture cannot be opened. Choose a JPG or PNG photo.'); }
  const { sx = 0, sy = 0, sw = bmp.width, sh = bmp.height, w, h } = size(bmp);
  const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height); bmp.close?.();
  return (q, type = 'image/jpeg') => new Promise((r) => c.toBlob(r, type, q));
}
const fit = (max) => (b) => { const k = Math.min(1, max / Math.max(b.width, b.height)); return { w: b.width * k, h: b.height * k }; };
export async function passportPhoto(file) {
  const out = await draw(file, (b) => { const sw = Math.min(b.width, b.height * 7 / 9); const sh = sw * 9 / 7; return { sx: (b.width - sw) / 2, sy: (b.height - sh) * 0.3, sw, sh, w: 420, h: 540 }; });
  const blob = await out(0.85); return { data: await toBase64(blob), url: URL.createObjectURL(blob) };
}
export async function documentFile(file) {
  const max = 2.5 * 1048576;
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > max) throw new Error('This PDF is bigger than 2.5 MB. Take a photo of the paper instead.');
    return { data: await toBase64(file), name: file.name };
  }
  const out = await draw(file, fit(2200)); let blob;
  for (const q of [0.85, 0.7, 0.5, 0.35]) { blob = await out(q); if (blob.size < max) break; }
  return { data: await toBase64(blob), name: file.name };
}
export async function schoolPicture(file, which) {
  if (which === 'seal') { const out = await draw(file, fit(640)); const blob = await out(1, 'image/webp'); return toBase64(blob.size < 900000 ? blob : await out(0.9, 'image/webp')); }
  const out = await draw(file, fit(which === 'face' ? 1000 : which === 'courtyard' ? 1920 : 1600)); return toBase64(await out(which === 'face' ? 0.86 : 0.8));
}
