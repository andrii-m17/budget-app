// Rev 2.32.453 (OFF-1, клас C): застосунок не вантажить нічого зі сторонніх серверів; vendor/ ↔ sw.js ↔ index.html узгоджені.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const INDEX = rd('index.html'), SW = rd('sw.js'), FONTS = rd('css/fonts.css');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
test('X3: у коді (HTML-розмітка, css, js, sw) немає адрес fonts.*, cdnjs, jsdelivr, unpkg', () => {
  const files = ['index.html', 'sw.js', 'css/app.css', 'css/tokens.css', 'css/fonts.css'].concat(fs.readdirSync(path.join(ROOT, 'js')).map(f => 'js/' + f));
  files.forEach(f => { const c = code(rd(f)); assert.ok(!/fonts\.googleapis|fonts\.gstatic|cdnjs\.cloudflare|cdn\.jsdelivr|unpkg\.com/.test(c), f + ': сторонній CDN'); });
  assert.ok(!/<script[^>]+src="https?:/.test(INDEX) && !/<link[^>]+href="https?:/.test(INDEX), 'жодних зовнішніх <script>/<link> у index.html');
});
test('vendor/: файли з точними версіями існують і мають ліцензії; константи index.html вказують на них', () => {
  const urls = ['IDB_LIB_URL', 'SUPABASE_SDK_URL', 'EXCEL_LIB_URL'].map(n => { const m = INDEX.match(new RegExp('const ' + n + " = '([^']+)'")); assert.ok(m, n); return m[1]; });
  urls.forEach(u => { assert.match(u, /^\.\/vendor\/[a-z-]+-\d+\.\d+\.\d+[\w.-]*\.js$/); assert.ok(fs.existsSync(path.join(ROOT, u.slice(2))), u); });
  ['ISC-idb.txt', 'MIT-supabase-js.txt', 'Apache-2.0-xlsx.txt', 'OFL-Inter.txt', 'OFL-JetBrainsMono.txt'].forEach(l => assert.ok(fs.existsSync(path.join(ROOT, 'vendor/licenses', l)), l));
});
test('шрифти: накреслення Inter 400/500/600/700 і JetBrains Mono 400/500/700 у трьох підмножинах; ₴ покрито cyrillic-ext; усі woff2 існують і в APP_SHELL', () => {
  const faces = FONTS.match(/@font-face\{[^}]+\}/g) || [];
  assert.equal(faces.length, 21);
  const key = faces.map(f => f.match(/font-family:'([^']+)'/)[1] + ' ' + f.match(/font-weight:(\d+)/)[1] + ' ' + f.match(/vendor\/fonts\/([\w-]+)\.woff2/)[1]);
  ['Inter', 'JetBrains Mono'].forEach(fam => { const ws = fam === 'Inter' ? [400, 500, 600, 700] : [400, 500, 700]; ws.forEach(w => ['cyrillic', 'cyrillic-ext', 'latin'].forEach(sub => assert.ok(key.includes(fam + ' ' + w + ' ' + (fam === 'Inter' ? 'inter' : 'jetbrains-mono') + '-' + sub), fam + w + sub))); });
  assert.ok(faces.every(f => /font-display:swap/.test(f)));
  assert.match(faces.find(f => /inter-cyrillic-ext/.test(f)), /U\+20B4/);
  const woff = Array.from(new Set(FONTS.match(/vendor\/fonts\/[\w-]+\.woff2/g)));
  assert.equal(woff.length, 6);
  woff.forEach(w => { assert.ok(fs.existsSync(path.join(ROOT, w)), w); assert.ok(SW.indexOf("'./" + w + "'") !== -1, 'APP_SHELL: ' + w); });
});
test('sw.js: idb і supabase у APP_SHELL; SheetJS у окремому кеші з версією; activate лишає лише поточні кеші; пре-кеш по одному (не атомарно)', () => {
  assert.match(SW, /'\.\/vendor\/idb-8\.0\.4\.umd\.js'/); assert.match(SW, /'\.\/vendor\/supabase-js-2\.119\.0\.umd\.min\.js'/);
  assert.match(SW, /const VENDOR_CACHE = 'budget-vendor-xlsx-0\.18\.5'/);
  assert.match(SW, /const VENDOR_XLSX_URL = '\.\/vendor\/xlsx-0\.18\.5\.full\.min\.js'/);
  assert.match(SW, /k !== CACHE_NAME && k !== VENDOR_CACHE/);
  assert.ok(!/cache\.addAll\(/.test(code(SW)), 'без атомарного addAll');
  assert.ok(fs.existsSync(path.join(ROOT, 'vendor/xlsx-0.18.5.full.min.js')));
});
test('Excel: лінивий loadExcelLibrary; <script> з бібліотекою не в index.html; кнопки Excel не вимикаються', () => {
  assert.ok(!/<script[^>]+xlsx/.test(INDEX));
  assert.match(INDEX, /function loadExcelLibrary\(\)/);
  assert.match(INDEX, /async function exportToExcel\(\)/); assert.match(INDEX, /async function handleImportFile\(event\)/);
  assert.ok(!/tryLoadExcelLibrary/.test(INDEX.replace(/\/\/[^\n]*/g, '')));
});

// OFF-1 (рев'ю чату): сценарій 32 викликає очищення напряму, тож виклик у послідовності старту охороняємо за текстом коду.
test('охорона: cleanupOrphanHiddenOnce() викликається в loadAll() після завантаження приховувань і рахунків; loadAll() викликається зі старту (initApp)', () => {
  const src = INDEX;
  const i = src.indexOf('async function loadAll()');
  assert.ok(i > 0, 'loadAll знайдено');
  const body = src.slice(i, src.indexOf('\n}\n', i));
  const at = body.indexOf('await cleanupOrphanHiddenOnce();');
  assert.ok(at > 0, 'cleanupOrphanHiddenOnce() викликається в loadAll()');
  ['await loadHiddenFrom();', 'await loadInstallmentAccounts();', 'await loadBankAccounts();'].forEach(s => { const k = body.indexOf(s); assert.ok(k >= 0 && k < at, s + ' — до очищення'); });
  const init = src.slice(src.indexOf('(async function initApp()'));
  assert.match(init, /await loadAll\(\)/, 'initApp викликає loadAll()');
});
