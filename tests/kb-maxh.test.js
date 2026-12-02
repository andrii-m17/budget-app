// KB-MAXH (Rev 2.32.465, клас C): закон руху верху шторки при закритті клавіатури, верхній/нижній зазор, свіжа натуральна висота.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
const ctx = buildSandbox({}, ['closeTopTrajectory', 'computeSheetMaxHeight', 'computeSheetLift', 'kbMeasureNatural']);
const easeOut = function(t){ return 1 - Math.pow(1 - t, 3); };
const frames = function(n){ const a = []; for(let i = 0; i <= n; i++) a.push(easeOut(i / n)); return a; };

test('closeTopTrajectory: старт = kbTop − hClamp, кінець = restBottom − N', function(){
  const t = ctx.closeTopTrajectory(574, 566, 856, 633, [0, 1]);
  assert.equal(t[0], 574 - 566);
  assert.equal(t[1], 856 - 633);
});
test('closeTopTrajectory: монотонний, коли шторка опускається більше, ніж росте (D ≤ хід), і лишається між стартом і кінцем', function(){
  const t = ctx.closeTopTrajectory(574, 566, 856, 633, frames(15));
  for(let i = 1; i < t.length; i++) assert.ok(t[i] >= t[i - 1] - 1e-9, 'кадр ' + i);
  const lo = Math.min(t[0], t[t.length - 1]), hi = Math.max(t[0], t[t.length - 1]);
  t.forEach(function(v){ assert.ok(v >= lo - 1e-9 && v <= hi + 1e-9); });
});
test('closeTopTrajectory: верх ніколи не вище видимої області (стартовий верх ≥ верхнього зазору), навіть коли висота росте більше за хід', function(){
  // клавіатурний хід малий (iPad/плаваюча), висота росте на 120: верх рухається вгору, але між стартом і кінцем, які обидва в межах екрана
  const t = ctx.closeTopTrajectory(600, 560, 640, 680, frames(15));
  t.forEach(function(v){ assert.ok(v >= Math.min(600 - 560, 640 - 680) - 1e-9, 'верх ' + v); });
  assert.equal(t[t.length - 1], 640 - 680);
});
test('closeTopTrajectory: без зміни висоти (D=0) верх їде разом з низом', function(){
  const t = ctx.closeTopTrajectory(574, 499, 856, 499, [0, 0.5, 1]);
  assert.deepEqual(Array.from(t), [75, 216, 357]);
});
test('E: верхній зазор 8 для всіх, нижній 0 для .drawer і 8 для .app-modal (розділено)', function(){
  assert.match(SRC, /function kbSheetTopGap\(\)\{ return 8; \}/);
  assert.match(SRC, /function kbSheetBottomGap\(\)\{ return kbSheetSplit \? 0 : 8; \}/);
  assert.ok(!/kbSheetGapPt/.test(SRC), 'старого спільного зазору немає');
  assert.equal((SRC.match(/computeSheetMaxHeight\([^)]*kbSheetTopGap\(\)/g) || []).length, 4, 'усі виклики max-height беруть верхній зазор');
  assert.equal((SRC.match(/gap: kbSheetBottomGap\(\)/g) || []).length, 3, 'усі виклики підйому беруть нижній зазор');
});
test('E: шторка, що впирається в стелю, має висоту vvH − 8; та, що влазить, — натуральну', function(){
  assert.equal(ctx.computeSheetMaxHeight(574, 8, 633), 566);
  assert.equal(ctx.computeSheetMaxHeight(574, 8, 499), 499);
  assert.equal(ctx.computeSheetMaxHeight(574, 8, 566), 566);
});
test('C: натуральна оновлюється після foldMotion і в cddUi/iddUi; закриття міряє її без обмеження й стелю спокою', function(){
  assert.match(SRC, /window\.kbSheetNaturalRefresh\(drawer, open\)/);
  assert.match(SRC, /window\.kbSheetNaturalSync\(kd\)/g);
  assert.match(SRC, /function kbMeasureNatural\(el\)\{[\s\S]{0,700}style\.maxHeight = 'none'[\s\S]{0,200}scrollTop/);
  assert.match(SRC, /kbFlipScroll\(drawerEl, function\(\)\{ kbMotionVar\('--sheet-max-h', N \+ 'px'\); drawerEl\.scrollTop = 0; \}, KB_MOTION_DUR, KB_MOTION_EASING, \{ D: N - hClamp, drawer: drawerEl, extras: true \}\)/);
  assert.match(SRC, /hJump: Math\.round\(hJumpMax\)/);
});
test('B: рух без анімації height/max-height (лише translate, clip-path, transform)', function(){
  const i = SRC.indexOf('function kbFlipScroll('), j = SRC.indexOf('function kbScrollParentOf');
  const body = SRC.slice(i, j);
  assert.ok(!/animate\(\[\{ (max-)?height/.test(body));
  assert.match(body, /clipPath: clip\(GD\)/);
  assert.ok(!/(sc|drawer)\.animate\(\[\{ translate/.test(body), 'без translate на самій шторці (translate лише на кнопках ОЧ, Rev 2.32.476)');
  assert.ok(!/translate: '0px/.test(body.replace(/exEls\.forEach[^\n]*\n/, '')), 'translate лише в exEls.forEach');
});
test('kbMeasureNatural: міряє без обмеження, повертає inline max-height і зберігає scrollTop (мок DOM)', function(){
  const c = buildSandbox({}, ['kbMeasureNatural']);
  const el = { style: { maxHeight: '300px' }, _st: 120, get scrollTop(){ return this._st; }, set scrollTop(v){ this._st = v; }, get offsetHeight(){ if(this.style.maxHeight === 'none'){ this._st = 0; return 633; } return 300; } };
  assert.equal(c.kbMeasureNatural(el), 633);
  assert.equal(el.style.maxHeight, '300px');
  assert.equal(el.scrollTop, 120);
});
test('B: новий фокус під час закриття скасовує анімації росту (enterKbSheet)', function(){
  assert.match(SRC, /if\(wasClosing && kbFlipAnims\.length\)\{ kbFlipAnims\.forEach/);
});
