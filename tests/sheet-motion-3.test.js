// SHEET-MOTION-3 (Rev 2.32.491, клас C): рух шторки з клавіатурою лише зсувами (kbMotionV2).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox, readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
function mk(opts){
  opts = opts || {};
  const store = { 'budget-kb-motion-v2-off': opts.flag === false ? '1' : null };
  const ctx = buildSandbox({
    localStorage: { getItem: k => store[k] == null ? null : store[k], setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    navigator: { userAgent: opts.ua || IPHONE, platform: 'iPhone', maxTouchPoints: 5 },
    window: { innerWidth: opts.w || 390, innerHeight: opts.h || 844 },
  }, ['kbMotionV2On', 'KB_V2_OFF_KEY', 'kbgDeviceClass', 'kbV2Eligible', 'KB_V2_IDS', 'kbV2Plan']);
  return ctx;
}
const drawer = id => ({ id, classList: { contains: c => c === 'drawer' } });

test('kbV2Plan: шторка влазить — підйом повний, під клавіатурою нічого', () => {
  const ctx = mk();
  assert.deepEqual({ ...ctx.kbV2Plan({ Lfull: 300, restTop: 500, topMin: 67 }) }, { L: 300, hid: 0 });
});
test('kbV2Plan: висока шторка — підйом обмежено верхом, різниця ховається під клавіатуру', () => {
  const ctx = mk();
  assert.deepEqual({ ...ctx.kbV2Plan({ Lfull: 300, restTop: 200, topMin: 67 }) }, { L: 133, hid: 167 });
});
test('kbV2Plan: від’ємний або нульовий підйом не чіпається', () => {
  const ctx = mk();
  assert.deepEqual({ ...ctx.kbV2Plan({ Lfull: 0, restTop: 200, topMin: 67 }) }, { L: 0, hid: 0 });
  assert.equal(ctx.kbV2Plan({ Lfull: -12, restTop: 200, topMin: 67 }).L, -12);
});
test('kbV2Plan: шторка вище дозволеного верху (restTop < topMin) — не рухається, усе під клавіатурою', () => {
  const ctx = mk();
  assert.deepEqual({ ...ctx.kbV2Plan({ Lfull: 300, restTop: 40, topMin: 67 }) }, { L: 0, hid: 300 });
});
test('kbV2Eligible: прапор вимкнено — ні; вмикається лише ОЧ і картка на iPhone у портреті', () => {
  assert.equal(mk({ flag: false }).kbV2Eligible(drawer('installment-drawer')), false);
  const ctx = mk();
  assert.equal(ctx.kbV2Eligible(drawer('installment-drawer')), true);
  assert.equal(ctx.kbV2Eligible(drawer('card-debt-drawer')), true);
  assert.equal(ctx.kbV2Eligible(drawer('income-drawer')), false, 'інші шторки на старому шляху');
});
test('kbV2Eligible: iPad і ландшафт — старий шлях навіть з прапором', () => {
  assert.equal(mk({ ua: IPAD }).kbV2Eligible(drawer('installment-drawer')), false);
  assert.equal(mk({ w: 844, h: 390 }).kbV2Eligible(drawer('installment-drawer')), false);
});

// Структурні гарантії: у v2 жодних анімацій інших властивостей, крім transform, і жодної зміни висоти/обрізання
function body(name){
  const i = SRC.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name);
  let d = 0, j = SRC.indexOf('{', i);
  for(let k = j; k < SRC.length; k++){ if(SRC[k] === '{') d++; else if(SRC[k] === '}'){ d--; if(d === 0) return SRC.slice(i, k + 1); } }
  throw new Error('no end');
}
const noComments = s => s.replace(/\/\/[^\n]*/g, '');
test('v2: функції руху анімують лише transform (немає clipPath/height/maxHeight/translate)', () => {
  ['kbV2Sync', 'kbV2Close', 'kbV2Enter', 'kbV2Cap', 'kbV2Leave', 'kbV2MoveBar', 'kbV2Probe'].forEach(n => {
    const b = noComments(body(n));
    assert.ok(!/clipPath|clip-path|maxHeight|'height'|\bheight:/.test(b.replace(/offsetHeight|scrollHeight|contentH|getComputedStyle\(drawerEl\)\.maxHeight/g, '')), n + ': без обрізання й зміни висоти');
  });
  const anim = noComments(body('kbV2MoveBar')) + noComments(body('kbV2Close'));
  const kfs = anim.match(/animate\(\[[^\]]*\]/g) || [];
  assert.equal(kfs.length, 3); // Rev 2.32.801: третя — «Видалити» разом із рядом кнопок (теж лише transform)
  kfs.forEach(k => assert.ok(/transform:/.test(k) && !/(clipPath|height|opacity:|translate:)/.test(k), k));
});
test('v2: CSS kb-v2 не містить clip-path/height-анімацій і не змінює max-height інакше, ніж значенням спокою', () => {
  const rules = SRC.split('\n').filter(l => /html\.kb-sheet\.kb-v2/.test(l));
  assert.ok(rules.length >= 4);
  rules.forEach(r => { assert.ok(!/clip-path|transition|animation/.test(r), r.slice(0, 80)); });
  assert.ok(rules.some(r => /max-height:var\(--kb-v2-mh/.test(r)));
});
test('v2: foldMotion передає керування kbV2Fold до будь-яких clip-path анімацій', () => {
  const b = body('foldMotion');
  assert.ok(b.indexOf('kbV2Fold') > 0 && b.indexOf('kbV2Fold') < b.indexOf('clipPath'));
});
test('v2: хуки в конвеєрі — підйом обмежено, ряд синхронізується, закриття й вихід чистять стан', () => {
  assert.match(body('kbPipeAnimate'), /kbV2Cap\(computeSheetLift/);
  assert.match(body('kbPipeAnimate'), /kbSetLift\(L\);\s*kbV2Sync\(\)/);
  assert.match(body('exitKbSheet'), /kbV2Close\(drawerEl, closeLiftAnim\)/);
  assert.match(body('exitKbSheet'), /kbV2Leave\(\)/);
  assert.match(body('enterKbSheet'), /kbV2Enter\(drawerEl, restBottom, naturalHeight\)/);
});
test('v2: увімкнено за замовчуванням, аварійне вимкнення — перемикач у «Для розробника»', () => {
  assert.match(SRC, /id="kbv2-btn"[^>]*aria-checked="true"[^>]*onclick="toggleKbV2\(\)"/);
  assert.match(SRC, /function kbMotionV2On\(\)\{ try\{ return localStorage\.getItem\(KB_V2_OFF_KEY\) !== '1'/);
});

test('KB-V2-ZERO: закриття у v2 з готовим зсувом — жодних записів змінних, читань розкладки й класів; лише WAAPI transform', () => {
  const calls = [], anims = [];
  const bar = { getBoundingClientRect(){ calls.push('rect'); return { top: 0 }; }, animate(kf, o){ const a = { kf, o, startTime: null }; anims.push(a); return a; } };
  const el = { querySelector: () => bar, classList: { add(){ calls.push('cls'); }, remove(){ calls.push('cls'); } }, style: {} };
  const ctx = buildSandbox({
    document: { documentElement: { style: { setProperty(){ calls.push('set'); }, removeProperty(){ calls.push('set'); } }, classList: { add(){ calls.push('cls'); }, remove(){ calls.push('cls'); } } } },
    kbSheetActive: true, kbV2: null, kbLiftObj: null,
  }, ['KB_MOTION_DUR', 'KB_MOTION_CURVE', 'KB_MOTION_EASING', 'KB_CLOSE_CURVE', 'KB_CLOSE_EASING', 'KB_CLOSE_DELAY', 'kbV2BarOf', 'kbV2MoveBar', 'kbV2BgAnim', 'kbV2Close']);
  evalInSandbox(ctx, 'kbV2 = null;');
  ctx.__el = el; evalInSandbox(ctx, 'kbV2 = { el: __el, hid: 120, m: 120, anim: null };');
  const t0 = Date.now(); ctx.kbV2Close(el, { startTime: 5 });
  assert.equal(calls.length, 0, 'жодних записів/читань на старті закриття');
  assert.equal(anims.filter(a => !a.o.pseudoElement).length, 1); assert.equal(anims.filter(a => a.o.pseudoElement === '::before').length, 1, 'підкладка: opacity на ::before');
  const main = anims.find(a => !a.o.pseudoElement);
  assert.equal(main.kf.map(k => Object.keys(k).join()).join('|'), 'transform|transform');
  assert.equal(main.kf[1].transform, 'translateY(120px)');
  assert.equal(main.o.fill, 'both'); assert.equal(main.o.delay, 33);
  assert.equal(main.startTime, 5);
  assert.ok(Date.now() - t0 < 50);
});

test('KB-CLOSE-CURVE: крива закриття = ease клавіатури iOS (виміряно з відео), відкриття не змінено, закриття її використовує', () => {
  const ctx = buildSandbox({}, ['KB_MOTION_CURVE', 'KB_MOTION_EASING', 'KB_CLOSE_CURVE', 'KB_CLOSE_EASING']);
  assert.equal(JSON.stringify(evalInSandbox(ctx, 'KB_CLOSE_CURVE')), '[0.25,0.1,0.25,1]');
  assert.equal(evalInSandbox(ctx, 'KB_CLOSE_EASING'), 'cubic-bezier(0.25, 0.1, 0.25, 1)');
  assert.equal(JSON.stringify(evalInSandbox(ctx, 'KB_MOTION_CURVE')), '[0.38,0.7,0.125,1]', 'відкриття без змін');
  assert.match(SRC, /c = elOverride \? KB_CLOSE_CURVE : KB_MOTION_CURVE/, 'підйом на закритті (kbSetLift)');
  assert.equal((SRC.match(/KB_MOTION_DUR, KB_CLOSE_EASING/g) || []).length, 4, 'FLIP вмісту на закритті (kbCloseScroll + 3 у exitKbSheet)');
  assert.match(body('kbV2Close'), /easing: KB_CLOSE_EASING/);
  assert.match(body('kbV2MoveBar'), /closing \? KB_CLOSE_EASING : KB_MOTION_EASING/);
});

test('KB-CLOSE-PHASE2: усі анімації закриття мають delay KB_CLOSE_DELAY і утримують початок; відкриття без затримки; стеля finishExit більша за рух', () => {
  const ctx = buildSandbox({}, ['KB_CLOSE_DELAY']);
  assert.equal(evalInSandbox(ctx, 'KB_CLOSE_DELAY'), 33);
  assert.match(body('kbSetLift'), /fill: elOverride \? 'both' : 'forwards', delay: elOverride \? KB_CLOSE_DELAY : 0/);
  const fs = body('kbFlipScroll');
  assert.match(fs, /easing === KB_CLOSE_EASING\) \? \{ duration: dur, easing: easing, fill: 'both', delay: KB_CLOSE_DELAY \} : \{ duration: dur, easing: easing, fill: 'none' \}/);
  assert.equal((fs.match(/fOpt\)/g) || []).length, 3, 'діти, ряд extras і clip — усі з fOpt');
  assert.match(body('kbV2Close'), /fill: 'both', delay: KB_CLOSE_DELAY/);
  assert.match(body('kbV2MoveBar'), /fill: closing \? 'both' : 'none', delay: closing \? KB_CLOSE_DELAY : 0/);
  assert.match(SRC, /\}, 320\);\n  \}else\{\n    finishExit\(\);/, 'стеля 320 мс > 250 + 33');
  assert.ok(320 > 250 + evalInSandbox(ctx, 'KB_CLOSE_DELAY'));
});
