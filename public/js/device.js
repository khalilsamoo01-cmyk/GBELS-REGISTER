// Where the screens are running: on the website, inside one page, or in the phone app.
export const onDevice = Boolean(window.REGISTER);
export const phoneApp = window.GBELSApp || null;
export const request = (path, options) => (onDevice ? window.REGISTER.fetch(path, options) : fetch(`/api${path}`, options));

/* ---------- page addresses: /students on the website, #/students inside one page ---------- */
let fixed = null; // some previews do not let a page change its address; then the place is only remembered here
export const stuck = () => fixed !== null;
export function turnTo(path, replace = false) {
  if (path === null) { fixed = null; return; }
  try { history[replace ? 'replaceState' : 'pushState']({}, '', onDevice ? `#${path}` : path); fixed = null; } catch { fixed = path; }
}
export const here = () => { const u = new URL(onDevice ? fixed ?? (location.hash.slice(1) || '/') : location.pathname + location.search, 'http://register'); return { pathname: u.pathname, search: u.search }; };

/* ---------- photographs and scans ---------- */
export async function fillFiles(el) {
  for (const img of el.querySelectorAll('img[data-file]')) {
    const id = img.dataset.file; img.removeAttribute('data-file');
    if (!onDevice) img.src = `/api/files/${id}`; else window.REGISTER.fileUrl(id).then((u) => { if (u) img.src = u; });
  }
}
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(blob); });
async function toPhone(blob, name, action) {
  const id = phoneApp.begin(name, blob.type || 'application/octet-stream', action); const step = 384 * 1024;
  for (let i = 0; i < blob.size; i += step) if (!phoneApp.chunk(id, await base64(blob.slice(i, i + step)))) throw new Error('The phone could not save this file. Check the free space.');
  return phoneApp.finish(id);
}
export async function openScan(id) {
  if (!phoneApp) { window.open(onDevice ? await window.REGISTER.fileUrl(id) : `/api/files/${id}`, '_blank', 'noopener'); return; }
  const r = onDevice ? await fetchScan(id) : await fetch(`/api/files/${id}`); const blob = await r.blob();
  await toPhone(blob, `B-Form scan.${{ 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'jpg'}`, 'open');
}
const fetchScan = (id) => window.REGISTER.fetch(`/files/${id}`);

/* ---------- saving a file and printing ---------- */
export async function keepFile(blob, name) {
  if (phoneApp) return toPhone(blob, name, 'save');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); return '';
}
export const printPage = (title, margin = 11) => (phoneApp ? phoneApp.print(title, margin) : window.print());
