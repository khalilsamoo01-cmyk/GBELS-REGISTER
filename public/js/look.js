import { phoneApp } from './device.js';
import { raw } from './ui.js';

/* ---------- light, dark and the school's own colours ---------- */
const root = document.documentElement; const KEY = 'gbels_mode'; let school = { color: 'tile', font: 'modern', mode: 'auto' }; let held = null;
const stored = () => { try { return localStorage.getItem(KEY); } catch { return held; } };
const night = matchMedia('(prefers-color-scheme: dark)');
export const modeNow = () => root.dataset.mode || 'light';
export function applyLook(theme) {
  if (theme) school = theme;
  const want = stored() || school.mode; root.dataset.mode = want === 'auto' ? (night.matches ? 'dark' : 'light') : want; root.dataset.color = school.color; root.dataset.font = school.font;
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim(); document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
  try { phoneApp?.bars?.(bg, modeNow() === 'light'); } catch { /* an older app */ }
}
export function setMode(mode) { held = mode; try { localStorage.setItem(KEY, mode); } catch { /* only until the page is closed */ } applyLook(); }
night.addEventListener('change', () => applyLook());

/* ---------- glazed tiles, after the blue tile work of the Shah Jahan Mosque in Thatta ---------- */
const star = (c, r, q = 0.7654) => Array.from({ length: 16 }, (_, i) => { const a = (Math.PI / 8) * i; const d = i % 2 ? r * q : r; return `${(c + d * Math.sin(a)).toFixed(2)},${(c - d * Math.cos(a)).toFixed(2)}`; }).join(' ');
let count = 0;
export function tiles(cls = '') {
  const id = `tile-${++count}`;
  return raw(`<svg class="tiles ${cls}" aria-hidden="true" width="100%" height="36"><defs><pattern id="${id}" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" class="t-ground"/><path d="M0 0h7L0 7zM36 0v7l-7-7zM0 36v-7l7 7zM36 36h-7l7-7z" class="t-corner"/><polygon points="${star(18, 16)}" class="t-star"/><polygon points="${star(18, 9)}" class="t-heart"/><circle cx="18" cy="18" r="2.6" class="t-star"/></pattern></defs><rect width="100%" height="36" fill="url(#${id})"/></svg>`);
}
export function lattice(cls = '') {
  const id = `lattice-${++count}`;
  return raw(`<svg class="lattice ${cls}" aria-hidden="true" width="100%" height="100%"><defs><pattern id="${id}" width="84" height="84" patternUnits="userSpaceOnUse"><g fill="none" stroke="currentColor" stroke-width="1.2"><polygon points="${star(42, 38)}"/><polygon points="${star(42, 21)}"/><path d="M42 4V0M42 80v4M4 42H0M80 42h4M15.1 15.100 0 0M68.900 15.100 84 0M15.100 68.900 0 84M68.900 68.900 84 84"/></g></pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`);
}
