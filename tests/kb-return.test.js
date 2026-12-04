// KB-STALE (Rev 2.32.506): стан клавіатури не залежить від застарілої vv після повернення; експеримент kb-return завершено.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const DIAG = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'diag.js'), 'utf8');
test('kb-stale: kbIsOpen = поле у фокусі (або проксі) І vv коротша на ≥ 100 пт', () => {
  assert.match(SRC, /function kbIsOpen\(\)\{[^\n]*kbFocusInTextField\(\) \|\| kbProxyActive\) && isKeyboardOpen\(getBaseViewportHeight\(\), vv\.height\)/);
});
test('kb-stale: повернення — scrollBy(0,1) і назад, у першому кадрі фокус без клавіатури скидається без 300 мс, лише за keep-lift нічого', () => {
  const i = SRC.indexOf('function kbStaleOnReturn(why){'), j = SRC.indexOf("window.addEventListener('focus', function(){ if(performance.now() - kbRet.visibleAt", i);
  assert.ok(i > 0 && j > i); const f = SRC.slice(i, j);
  assert.match(f, /window\.scrollBy\(0, 1\); window\.scrollBy\(0, -1\);/); assert.match(f, /requestAnimationFrame\(/);
  assert.match(f, /kbResetOnBackground\('return'\)/); assert.match(f, /kbIsPlatformField|kbShotLoginField\(\)/); assert.match(f, /if\(kbKeep/);
});
test('kb-stale: без поля у фокусі застаріла коротка vv не тримає kb-open (resize-слухач і kbOpenReleaseIfIdle), у 800 мс після focusout — тримає', () => {
  assert.match(SRC, /isKeyboardLikelyClosed\(getBaseViewportHeight\(\), window\.visualViewport\.height\) && \(kbFocusInTextField\(\) \|\| kbProxyActive \|\| performance\.now\(\) - kbLastFocusoutPerf < 800\)/);
  assert.match(SRC, /why !== 'visible' && why !== 'return' && why !== 'bg-reset'\) return false;/);
});
test('kb-stale: варіанти B/C і перемикач прибрано; подія kb-return і ключі лишились', () => {
  ['kbReturnVariant', 'kbRetCatch', 'kbRetRestNow', "getVariant('kb-return')"].forEach(n => assert.equal(SRC.indexOf(n), -1, n));
  assert.match(DIAG, /const REC_ALLOWED_TYPES = \[[^\]]*'kb-return'/);
  ['variant', 'kbRestoredMs', 'tabbarMs', 'taps', 'firstTapKbMs', 'jumpMax', 'panMax', 'ghost'].forEach(k => assert.match(DIAG, new RegExp("const REC_ALLOWED_KEYS = \\[[^\\]]*'" + k + "'")));
});
