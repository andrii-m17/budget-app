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
// KB-RESUME-V2-2 (Rev 2.32.510): ціль keep-lift у v2 — центр поля не нижче (innerH − kbH)/2 − 2 (інакше iOS досуває сторінку).
test('kb-resume-v2-2: kbKeepV2ScrollNeed — звіт MT-1205-6710 (innerH 894, kbH 388, центр поля 263 → потрібно 12 пт, pan 0); обмеження кінцем прокрутки; поле вже над ціллю — 0', () => {
  const c = ex.buildSandbox({}, ['kbKeepV2ScrollNeed']);
  const need = c.kbKeepV2ScrollNeed({ innerH: 894, kbH: 388, fieldCenter: 263, scrollTop: 0, maxScroll: 300 });
  assert.equal(need, 12);
  assert.ok(263 - need <= (894 - 388) / 2 - 2 + 1e-9, 'після прокрутки центр на цілі або вище: iOS не досуває (pan 0)');
  assert.equal(c.kbKeepV2ScrollNeed({ innerH: 894, kbH: 388, fieldCenter: 263, scrollTop: 295, maxScroll: 300 }), 5);
  assert.equal(c.kbKeepV2ScrollNeed({ innerH: 894, kbH: 388, fieldCenter: 240, scrollTop: 0, maxScroll: 300 }), 0);
  assert.equal(c.kbKeepV2ScrollNeed({ innerH: 894, kbH: 388, fieldCenter: 263, scrollTop: 300, maxScroll: 300 }), 0);
});
test('kb-ghost-2: suspend-gap скидає лише при повній vv; подія має acted; kbReleaseIfFull на resize і після скидання', () => {
  assert.match(SRC, /captureDebugGeometry\('kb-suspend-gap', \{ gapMs: Math\.round\(gap\), acted: acted, vvH: vvf \? Math\.round\(vvf\.height\) : 0, armed: had, cleaned: cleaned \}\)/);
  assert.doesNotMatch(SRC, /isKeyboardLikelyClosed\(getBaseViewportHeight\(\), vvf\.height\)\) kbResetOnBackground\('suspend-gap'\)/, 'KB-GHOST-3: без умови vv');
  assert.match(SRC, /document\.addEventListener\('focusin', function\(\)\{ kbPulseStart\(\); \}, true\)/);
  assert.match(SRC, /kbReleaseIfFull\('vv-full'\); \/\/ Rev 2\.32\.510/);
  assert.match(SRC, /kbOpenReleaseIfIdle\('bg-reset'\); \/\/ Rev 2\.32\.446 \(KB-TABBAR\)\n\s*kbReleaseWatch\(\);/);
  assert.match(DIAG, /const REC_ALLOWED_KEYS = \[[^\]]*'acted'/);
});
test('kb-ghost-3: пульс іде з focusin, виняток — дотик чи клавіша за 800 мс, пульс не зупиняється на window focus і не має ліміту 60 с', () => {
  assert.match(SRC, /const acted = \(n - kbUserTouchAt < 800\) \|\| \(n - kbUserKeyAt < 800\)/);
  assert.doesNotMatch(SRC, /window\.addEventListener\('focus', kbPulseStop\)/);
  assert.doesNotMatch(SRC, /n - st\.started > 60000/);
});
test('kb-ghost-4: пульс озброюється на hidden/visible/blur на 60 с, службове поле fldsvc1 очищає панель WebKit, isKeyboardField його ігнорує, ключі armed/cleaned у білому списку', () => {
  assert.match(SRC, /function kbPulseArm\(\)\{ kbPulseArmUntil = performance\.now\(\) \+ 60000; kbPulseStart\(\); \}/);
  assert.match(SRC, /document\.addEventListener\('visibilitychange', function\(\)\{ kbPulseArm\(\); \}\)/);
  assert.match(SRC, /kbSvcEl\.focus\(\{ preventScroll: true \}\); kbSvcEl\.blur\(\)/);
  assert.match(SRC, /if\(el\.id === 'fldsvc1'\) return false;/);
  assert.match(DIAG, /const REC_ALLOWED_KEYS = \[[^\]]*'armed', 'cleaned'/);
});
test('kb-restore-miss: kbRestoreActed повертає причину (touch/key/focusin), дії рахуються лише при hasFocus true; подія пишеться завжди з actedBy; білі списки', () => {
  assert.match(SRC, /function kbRestoreActed\(\)\{[^\n]*'touch'[^\n]*'key'[^\n]*'focusin'/);
  assert.match(SRC, /if\(document\.hasFocus\(\) && e\.target && e\.target\.closest/);
  assert.match(SRC, /captureDebugGeometry\('kb-restore-miss', actedNow \? \{ waitMs: KB_SHOT_CONFIRM_MS, acted: true, actedBy: actedBy \}/);
  assert.doesNotMatch(SRC, /if\(kbRestoreActed\(\)\) return;/);
  assert.match(DIAG, /REC_ALLOWED_TYPES = \[[^\]]*'kb-restore-miss'/);
  assert.match(DIAG, /REC_ALLOWED_KEYS = \[[^\]]*'waitMs', 'actedBy'/);
});
test('RETURN-STABLE (2.32.763): чергування способів прибирання панелі прибрано', () => {
  ['KB_CLEAN_ORDER', 'kbCleanStart', 'kbCleanWin', 'winForced', 'kbOwnFocusUntil', '__kbCleanFrom', "method === 'late'", "method === 'win'"].forEach(n => assert.equal(SRC.indexOf(n), -1, n));
});
