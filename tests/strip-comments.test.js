// Rev 2.32.5xx (МІН-1, номер — під час злиття): копія сайту без коментарів (scripts/build/strip-comments.js) — рядки збігаються з джерелом, код не змінюється.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../scripts/build/strip-comments.js');

test('JS: рядкові й блокові коментарі прибрано, переноси рядків лишились', () => {
  const src = 'const a = 1; // хвіст\n// цілий рядок\n/* два\n рядки */\nconst b = 2;\n';
  const out = S.stripJs(src);
  assert.equal(out, 'const a = 1;\n\n\n\nconst b = 2;\n');
  assert.equal(out.split('\n').length, src.split('\n').length);
});

test('JS: «//» і «/*» у рядках, шаблонах і регулярних виразах не чіпаються', () => {
  const src = "const u = 'https://x.y/*z'; const t = `a // b ${1 /* c */} d`; const r = /\\/\\*[^*]*\\*\\//g; const s = \"/* ні */\";\n";
  const out = S.stripJs(src);
  assert.match(out, /'https:\/\/x\.y\/\*z'/);
  assert.match(out, /`a \/\/ b \$\{1\} d`/);
  assert.match(out, /\/\\\/\\\*\[\^\*\]\*\\\*\\\/\/g/);
  assert.match(out, /"\/\* ні \*\/"/);
});

test('JS: лексеми навколо вбудованого коментаря не злипаються', () => {
  assert.equal(S.stripJs('return/**/x;'), 'return x;');
  assert.equal(S.stripJs('f(a /* b */, c);'), 'f(a, c);');
});

test('CSS: коментарі прибрано, рядки в content лишились', () => {
  const src = '/* шапка\n*/\n.a{ content:"/* не коментар */"; } /* хвіст */\n';
  const out = S.stripCss(src);
  assert.equal(out, '\n\n.a{ content:"/* не коментар */"; }\n');
});

test('HTML: <!-- --> і коментарі вбудованих скриптів прибрано; скрипти з src і рядки «<!--» у коді лишились', () => {
  const src = '<!-- шапка -->\n<script src="./a.js?v=1"></script>\n<script>\n// коментар\nconst s = "<!-- ні -->"; /* блок */\n</script>\n<div>x</div><!-- хвіст -->\n';
  const out = S.stripHtml(src);
  assert.equal(out, '\n<script src="./a.js?v=1"></script>\n<script>\n\nconst s = "<!-- ні -->";\n</script>\n<div>x</div>\n');
});

test('Увесь сайт: кількість рядків кожного файлу як у джерелі, усі скрипти розбираються, обсяг менший', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-site-'));
  try {
    const r = S.build(dir);
    assert.ok(r.files >= 10, 'файлів ' + r.files);
    assert.ok(r.after < r.before * 0.75, r.before + ' → ' + r.after);
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.match(html, /const APP_VERSION = '/);
    assert.match(html, /Money Tree · Rev /);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
