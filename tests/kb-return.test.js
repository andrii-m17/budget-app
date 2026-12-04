// KB-RETURN (Rev 2.32.505): експеримент kb-return — вибір варіанта, обгортки й охоронні перевірки структури.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const DIAG = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'diag.js'), 'utf8');
const store = {};
const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const c = ex.buildSandbox({ localStorage: ls }, ['TEST_VARIANTS_LS_KEY', 'TEST_VARIANTS', 'readTestVariantsMap', 'writeTestVariantsMap', 'findTestVariant', 'getVariant', 'setVariant', 'kbReturnVariant']);

test('kb-return: типовий варіант hold; обрані reset і catch читаються; зіпсований вибір → hold', () => {
  assert.equal(c.kbReturnVariant(), 'hold');
  assert.equal(c.setVariant('kb-return', 'reset'), true); assert.equal(c.kbReturnVariant(), 'reset');
  assert.equal(c.setVariant('kb-return', 'catch'), true); assert.equal(c.kbReturnVariant(), 'catch');
  assert.equal(c.setVariant('kb-return', 'zzz'), false);
  store['budget_variants_v1'] = '{зіпсовано'; assert.equal(c.kbReturnVariant(), 'hold');
});
test('kb-return: B/C не входять у keep-lift, hold лишає поле поза шторкою у фокусі; шторка B/C миттєво в спокої', () => {
  assert.match(SRC, /function kbKeepDecide\(\)\{[\s\S]{0,400}if\(kbReturnVariant\(\) !== 'hold'\) return out;/);
  assert.match(SRC, /if\(!kbSheetActive && \(why === 'hidden' \|\| why === 'pagehide'\) && kbReturnVariant\(\) === 'hold'\) return;/);
  assert.match(SRC, /if\(retDrawer && kbReturnVariant\(\) !== 'hold'\) kbRetRestNow\(retDrawer\);/);
});
test('kb-return: C — blur і focus({preventScroll}) у click і touchend, лише 10 с після повернення, без клавіатури, не для полів входу', () => {
  const i = SRC.indexOf('function kbRetCatch(e){'), j = SRC.indexOf("document.addEventListener('touchend', kbRetCatch, true);", i);
  assert.ok(i > 0 && j > i);
  const f = SRC.slice(i, j);
  assert.match(f, /kbReturnVariant\(\) !== 'catch'/); assert.match(f, /kbIsPlatformField\(t\)/); assert.match(f, /isKeyboardLikelyClosed\(/);
  assert.match(f, /t\.blur\(\);\s*t\.focus\(\{ preventScroll: true \}\);/);
  assert.match(SRC, /document\.addEventListener\('click', kbRetCatch, true\);/);
  assert.match(SRC, /armedUntil = kbReturnVariant\(\) === 'catch' \? performance\.now\(\) \+ 10000 : 0/);
});
test('kb-return: подія й ключі в білих списках самописця', () => {
  assert.match(DIAG, /const REC_ALLOWED_TYPES = \[[^\]]*'kb-return'/);
  ['variant', 'kbRestoredMs', 'tabbarMs', 'taps', 'firstTapKbMs', 'jumpMax', 'panMax', 'ghost', 'caught'].forEach(k => assert.match(DIAG, new RegExp("const REC_ALLOWED_KEYS = \\[[^\\]]*'" + k + "'")));
  assert.match(SRC, /captureDebugGeometry\('kb-return', o\)/);
});
