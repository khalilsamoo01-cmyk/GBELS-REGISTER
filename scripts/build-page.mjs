// Puts the whole register (screens, rules, database, Excel, fonts) into one index.html.
import { build, transform } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const test = process.argv.includes('--test'); const name = test ? 'dist/test.html' : 'dist/index.html';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const at = (p) => path.join(root, p);
const font = (f) => `data:font/woff2;base64,${readFileSync(at(`public/fonts/${f}`)).toString('base64')}`;

const swap = {
  name: 'device', setup(b) {
    b.onResolve({ filter: /^node:/ }, () => ({ path: at('device/node.js') }));
    b.onResolve({ filter: /^@libsql\/client$/ }, () => ({ path: at('device/driver.js') }));
    b.onResolve({ filter: /^exceljs$/ }, () => ({ path: at('node_modules/exceljs/dist/exceljs.min.js') }));
    b.onResolve({ filter: /^jszip$/ }, () => ({ path: at('node_modules/jszip/dist/jszip.min.js') }));
    b.onResolve({ filter: /^buffer$/ }, () => ({ path: at('node_modules/buffer/index.js') }));
    b.onResolve({ filter: /^\.\/(config|workbook)\.js$/ }, (a) => (a.importer.includes(`${path.sep}src${path.sep}`) ? { path: at(`device/${path.basename(a.path)}`) } : undefined));
    b.onResolve({ filter: /^(fs|path|crypto)$/ }, () => ({ path: at('device/node.js') }));
    b.onLoad({ filter: /\.css$/ }, async (a) => ({ loader: 'text', contents: (await transform(readFileSync(a.path, 'utf8').replace(/url\('\/fonts\/([^']+)'\)/g, (_, f) => `url('${font(f)}')`), { loader: 'css', minify: true, target: 'chrome105' })).code }));
  },
};
const out = await build({ entryPoints: [at('device/start.js')], bundle: true, format: 'esm', platform: 'browser', target: 'chrome105', minify: true, write: false, splitting: false, legalComments: 'none', loader: { '.wasm': 'binary' }, define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"', SCHOOL_REPO: JSON.stringify(process.env.SCHOOL_REPO || '') }, plugins: [swap], logLevel: 'warning' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const icon = readFileSync(at('public/icon.svg')).toString('base64');
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob: https://raw.githubusercontent.com${test ? ' http://localhost:*' : ''}; font-src data:; object-src blob:; connect-src 'self' https://formsubmit.co https://api.github.com https://raw.githubusercontent.com${test ? ' http://localhost:*' : ''}; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#084548">
<meta name="generator" content="gbels-register-page">
<title>Student Admission Register, GBELS Gul Hassan Samoo</title>
<link rel="icon" href="data:image/svg+xml;base64,${icon}">
</head>
<body>
<div id="app"><p class="opening" style="padding:64px 24px;text-align:center;font:18px sans-serif">Opening the register</p></div>
<div id="toasts" class="toasts no-print" role="status" aria-live="polite"></div>
<noscript><p>This page needs JavaScript.</p></noscript>
<script>if (!window.CSS || !CSS.supports('selector(:has(a))')) document.getElementById('app').innerHTML = '<p style="padding:48px 24px;font:18px/1.5 sans-serif">This browser is too old for the register. Open the Play Store, update <b>Chrome</b> and <b>Android System WebView</b>, then open this again.</p>';</script>
<script type="module">${js}</script>
</body>
</html>
`;
mkdirSync(at('dist'), { recursive: true }); writeFileSync(at(name), page);
if (!test) {
  mkdirSync(at('docs'), { recursive: true });
  writeFileSync(at('docs/index.html'), page);
}
console.log(`${name} ${(page.length / 1048576).toFixed(1)} MB`);
