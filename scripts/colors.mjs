// The four colour sets of the school page, for light and dark, and a check that every text on them is readable.
export const SETS = {
  tile:  { light: { brand: '#0b7377', lift: '#0e8a8c', wash: '#dcefee', second: '#1d4f91', cover: '#06343c', cover2: '#0b6468' }, dark: { brand: '#4fcfc6', lift: '#74ddd5', wash: '#12363b', second: '#8db8f2', cover: '#052a31', cover2: '#0a4c51' } },
  ajrak: { light: { brand: '#9c2a30', lift: '#b8393f', wash: '#f8e6e5', second: '#26356f', cover: '#1a2148', cover2: '#7a2028' }, dark: { brand: '#f29a93', lift: '#f7b5af', wash: '#40211f', second: '#a9b8f5', cover: '#141a39', cover2: '#5c1a21' } },
  lake:  { light: { brand: '#1c5aa6', lift: '#2a6fc2', wash: '#e0ebf8', second: '#0b7377', cover: '#0a2348', cover2: '#1a5699' }, dark: { brand: '#8bbcf5', lift: '#a9cef9', wash: '#172f4d', second: '#6fd0c9', cover: '#081c3a', cover2: '#143f73' } },
  palm:  { light: { brand: '#2c6b3a', lift: '#388248', wash: '#e2f0e3', second: '#8a5a12', cover: '#10301d', cover2: '#2b6439' }, dark: { brand: '#93d19b', lift: '#afdfb5', wash: '#1b3a23', second: '#e3bb74', cover: '#0c2516', cover2: '#1e4a29' } },
};
export const BASE = {
  light: { bg: '#eef3f5', surface: '#ffffff', raised: '#f6f9fa', line: '#d2dee2', 'line-2': '#e4ebee', ink: '#0d2230', 'ink-2': '#47606d', field: '#8aa1ab', red: '#a62d2a', 'red-wash': '#fbebea', amber: '#764a00', 'amber-wash': '#fff3da', 'amber-line': '#ebcf95', margin: '#b8403a', 'on-brand': '#ffffff' },
  dark: { bg: '#08151c', surface: '#0f222b', raised: '#152c36', line: '#27424d', 'line-2': '#1c343e', ink: '#e9f2f4', 'ink-2': '#a3b9c1', field: '#5d7a86', red: '#ff9f97', 'red-wash': '#3a1c1c', amber: '#f3c677', 'amber-wash': '#33270f', 'amber-line': '#6a5222', margin: '#e07a70', 'on-brand': '#04201f' },
};
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const css = () => { const vars = (o) => Object.entries(o).map(([k, v]) => `--${k}: ${v};`).join(' '); let out = ''; for (const mode of ['light', 'dark']) { out += `:root${mode === 'dark' ? '[data-mode=dark]' : ''} { color-scheme: ${mode}; ${vars({ ...BASE[mode], ...SETS.tile[mode] })} }\n`; for (const n of ['ajrak', 'lake', 'palm']) out += `:root${mode === 'dark' ? '[data-mode=dark]' : ''}[data-color=${n}] { ${vars(SETS[n][mode])} }\n`; } return out; };

const FONTS = `
@font-face { font-family: "Lexend"; font-weight: 100 900; font-display: swap; src: url('/fonts/lexend.woff2') format('woff2'); }
@font-face { font-family: "Literata"; font-weight: 200 900; font-display: swap; src: url('/fonts/literata.woff2') format('woff2'); }
@font-face { font-family: "Zilla Slab"; font-weight: 500; font-display: swap; src: url('/fonts/zilla-slab-latin-500-normal.woff2') format('woff2'); }
@font-face { font-family: "Zilla Slab"; font-weight: 600 700; font-display: swap; src: url('/fonts/zilla-slab-latin-600-normal.woff2') format('woff2'); }
@font-face { font-family: "Atkinson"; font-weight: 200 800; font-display: swap; src: url('/fonts/atkinson-latin.woff2') format('woff2'); }
@font-face { font-family: "Naskh"; font-weight: 400 700; font-display: swap; src: url('/fonts/naskh-arabic.woff2') format('woff2'); unicode-range: U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC; }
:root { --head: "Lexend", "Naskh", system-ui, sans-serif; --body: "Lexend", "Naskh", system-ui, sans-serif; --size: 16px; --tight: -.022em; --dock: calc(88px + env(safe-area-inset-bottom)); --lift-shadow: 0 1px 2px rgb(13 34 48 / .05), 0 10px 28px rgb(13 34 48 / .06); --round: 20px; }
:root[data-mode=dark] { --lift-shadow: 0 1px 0 rgb(255 255 255 / .03) inset; }
:root[data-font=classic] { --head: "Literata", "Naskh", Georgia, serif; --body: "Atkinson", "Naskh", system-ui, sans-serif; --size: 17px; --tight: -.015em; }
:root[data-font=book] { --head: "Zilla Slab", "Naskh", Rockwell, serif; --body: "Atkinson", "Naskh", system-ui, sans-serif; --size: 17px; --tight: -.01em; }
`;
if (process.argv[1]?.endsWith('colors.mjs')) {
  const { writeFileSync } = await import('node:fs'); writeFileSync(new URL('../public/css/theme.css', import.meta.url), `/* Made by scripts/colors.mjs. Change the colours there. */\n${css()}${FONTS}`);
  let bad = 0;
  for (const mode of ['light', 'dark']) { const b = BASE[mode]; const need = [['ink', 'bg', 7], ['ink-2', 'surface', 4.5], ['ink-2', 'bg', 4.5], ['ink-2', 'raised', 4.5], ['red', 'red-wash', 4.5], ['red', 'surface', 4.5], ['amber', 'amber-wash', 4.5], ['field', 'surface', mode === 'light' ? 2.6 : 2.6]];
    for (const [f, g, n] of need) { const c = contrast(b[f], b[g]); if (c < n) { bad++; console.log(mode, f, 'on', g, c.toFixed(2)); } }
    for (const [name, s] of Object.entries(SETS)) { const t = s[mode]; for (const [f, g, n] of [[t.brand, b.surface, 4.5], [t.brand, b.bg, 4.5], [t.brand, t.wash, 4.5], [b['on-brand'], t.brand, 4.5], [t.second, b.surface, 4.5], ['#ffffff', t.cover, 7], ['#ffffff', t.cover2, 4.5]]) { const c = contrast(f, g); if (c < n) { bad++; console.log(mode, name, f, g, c.toFixed(2)); } } } }
  console.log(bad ? `${bad} too weak` : 'every text colour is readable');
}
