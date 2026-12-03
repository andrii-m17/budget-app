// SHEET-5553 → SHEET-DIAG (Rev 2.32.470): sheet-close писав drawerTop з getBoundingClientRect() — розмітку БЕЗ clip-path (−201 при видимому 8). Тепер події шторки пишуть ще й видимий верх, прокрутку області вмісту, верх «Видалити …», а жест прокрутки — подію sheet-scroll. Усе лише запис.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DIAG = fs.readFileSync(path.join(__dirname, '..', 'js', 'diag.js'), 'utf8');
const INDEX = require('./extract').readIndexWithCss();
const list = (name, endRe) => { const i = DIAG.indexOf('const ' + name + ' = ['); return (DIAG.slice(i, DIAG.indexOf(endRe, i)).match(/'([^']+)'/g) || []).map(x => x.slice(1, -1)); };
const KEYS_REC = list('REC_ALLOWED_KEYS', '];');
const KEYS_DBG = list('DEBUG_EVENT_ALLOWLIST', '\n];');
const TYPES = list('REC_ALLOWED_TYPES', '];');
const NEW_KEYS = ['drawerVisTop', 'bodyScrollTop', 'bodyScrollMax', 'deleteTop', 'samplesScroll', 'samplesVisTop', 'scrollEvents', 'scrollFrom', 'scrollTo', 'scrollMin', 'scrollPeak', 'samplesBtn'];

test('SHEET-DIAG: нові ключі є в обох білих списках (бортовий самописець і ручний запис)', () => {
  for (const k of NEW_KEYS) { assert.ok(KEYS_REC.includes(k), 'REC_ALLOWED_KEYS: ' + k); assert.ok(KEYS_DBG.includes(k), 'DEBUG_EVENT_ALLOWLIST: ' + k); }
});
test('SHEET-DIAG: тип sheet-scroll дозволений, подію пише слухач scroll лише для .drawer.open', () => {
  assert.ok(TYPES.includes('sheet-scroll'));
  assert.ok(/type: 'sheet-scroll'/.test(DIAG) && /document\.addEventListener\('scroll', onSheetScrollRec, \{ capture: true, passive: true \}\)/.test(DIAG));
  assert.ok(/classList\.contains\('drawer'\) \|\| !d\.classList\.contains\('open'\)/.test(DIAG));
});
test('SHEET-DIAG: sheet-open/close/anim отримують видимий верх і прокрутку; kb-geometry теж; sheet-anim (close) — пари [мс, scrollTop] і [мс, видимий верх]', () => {
  assert.ok(/\/\^sheet-\(open\|close\|anim\)\$\/\.test\(type\) \? sheetScrollDiag\(openDrawer\)/.test(DIAG));
  assert.ok(/drawerVisTop: sheetVisTop\(d\), bodyScrollTop/.test(DIAG));
  assert.ok(/samplesScroll\.push\(\[/.test(INDEX) && /samplesVisTop\.push\(\[/.test(INDEX) && /samplesBtn\.push\(\[/.test(INDEX) && /samplesBtn: samplesBtn\.length/.test(INDEX) && /samplesScroll: phase === 'close'/.test(INDEX));
});
test('SHEET-DIAG: видимий верх додає верхній inset clip-path до top розмітки (чиста логіка хелпера)', () => {
  const vm = require('node:vm');
  const src = DIAG.slice(DIAG.indexOf('function sheetVisTop('), DIAG.indexOf('function sheetScrollDiag('));
  const ctx = { getComputedStyle: () => ({ clipPath: 'inset(209px 0px 0px 0px round 20px 20px 0px 0px)' }) };
  vm.runInNewContext(src + '; this.f = sheetVisTop;', ctx);
  assert.equal(ctx.f({ getBoundingClientRect: () => ({ top: -201 }) }), 8);
  ctx.getComputedStyle = () => ({ clipPath: 'none' });
  assert.equal(ctx.f({ getBoundingClientRect: () => ({ top: 73.4 }) }), 73);
});

// Rev 2.32.474 (SHEET-FIT, C): відскок шторок форм.
test('SHEET-FIT: sheetFitScroll — без прокрутки при надлишку ≤ 16, хук у kbMotionVar, вхід виключено, CSS (A)+(C)', () => {
  const H = require('./extract').readIndexWithCss();
  assert.match(H, /const SHEET_FIT_SLACK = 16;/);
  assert.match(H, /d\.id !== 'profile-drawer'/);
  assert.match(H, /toggle\('sheet-noscroll', over <= SHEET_FIT_SLACK\)/);
  assert.match(H, /function kbMotionVar\(name, value\)\{[^}]*if\(name === '--sheet-max-h' && typeof sheetFitSchedule === 'function'\) sheetFitSchedule\(\)/);
  assert.match(H, /html\.kb-sheet \.drawer\.open\.sheet-noscroll\{ overflow-y:hidden; \}/);
  assert.match(H, /\.drawer:has\(\.ff, \.sf-body\):not\(#profile-drawer\)\{ overscroll-behavior-y:none; \}/);
});

test('SHEET-FIT: поведінка sheetFitScroll на моку (поріг 16/17, вхід, без kb-sheet, вміст виріс)', () => {
  const H = require('./extract').readIndexWithCss();
  const a = H.indexOf('const SHEET_FIT_SLACK'), b = H.indexOf('function sheetFitSchedule');
  const vm = require('node:vm');
  const mk = (cls, ctxClasses) => { const set = new Set(cls); return { id: 'x', scrollHeight: 0, clientHeight: 0, classList: { contains: c => set.has(c), remove: c => set.delete(c), toggle: (c, on) => { on ? set.add(c) : set.delete(c); }, _s: set }, querySelector: () => ({}) }; };
  const root = new Set(['kb-sheet']);
  const ctx = vm.createContext({ document: { documentElement: { classList: { contains: c => root.has(c) } } } });
  vm.runInContext(H.slice(a, b) + ';this.fit = sheetFitScroll;', ctx);
  const d = mk(['open']);
  d.scrollHeight = 516; d.clientHeight = 500; ctx.fit(d); assert.ok(d.classList._s.has('sheet-noscroll'), '16 → без прокрутки');
  d.scrollHeight = 517; ctx.fit(d); assert.ok(!d.classList._s.has('sheet-noscroll'), '17 → прокрутка лишається (вміст виріс)');
  d.scrollHeight = 510; ctx.fit(d); assert.ok(d.classList._s.has('sheet-noscroll'));
  const p = mk(['open']); p.id = 'profile-drawer'; p.scrollHeight = 501; p.clientHeight = 500; ctx.fit(p); assert.ok(!p.classList._s.has('sheet-noscroll'), 'вхід не чіпаємо');
  root.delete('kb-sheet'); ctx.fit(d); assert.ok(!d.classList._s.has('sheet-noscroll'), 'без kb-sheet клас знімається');
});

// Rev 2.32.475 (SHEET-FIT рев. 2, C): прокрутка до поля міряє рамку .ff і після розгортання блоку показує поле з фокусом.
test('SHEET-FIT рев. 2: kbFieldBoxOf (рамка .ff), kbStartFieldScroll її використовує, foldMotion показує поле після розгортання', () => {
  const H = require('./extract').readIndexWithCss();
  assert.match(H, /function kbFieldBoxOf\(field, sc\)/);
  assert.match(H, /kbFieldBoxOf\(field, sc\)\.getBoundingClientRect\(\)/);
  assert.match(H, /if\(open && typeof window\.kbMotionReveal === 'function'\)/);
  const vm = require('node:vm'), a = H.indexOf('function kbFieldBoxOf'), b = H.indexOf('\n', a);
  const ctx = vm.createContext({}); vm.runInContext(H.slice(a, b) + ';this.f = kbFieldBoxOf;', ctx);
  const box = {}, inp = { closest: () => box }, sc = { contains: x => x === box };
  assert.equal(ctx.f(inp, sc), box, 'рамка .ff усередині контейнера прокрутки');
  assert.equal(ctx.f({ closest: () => box }, { contains: () => false }) !== box, true, 'рамка поза контейнером — сам input');
});

test('OCH-BTN: kbFlipScroll гасить зсув закріпленого ряду й «Видалити» (translate), finishExit — клацання при знятті kb-sheet', () => {
  const H = require('./extract').readIndexWithCss();
  assert.match(H, /function kbBtnExtras\(sc\)/);
  assert.match(H, /function kbFlipScroll\(sc, setScroll, dur, easing, grow, opts\)/);
  assert.match(H, /const exOwn = exEls\.map\(/);
  assert.match(H, /let exSnap = \[\], exSnapTop = \[\];/);
  assert.match(H, /duration: 160, easing: 'ease-out'/);
});

// Rev 2.32.477 (SHEET-MOTION-2, A): діагностика намальованого кадру: що під низом шторки, затримки, «Оплатити»; ключі в обох білих списках.
test('SHEET-MOTION-2 A: samplesGap (elementFromPoint), firstTickMs, sinceFocusoutMs, payOp/payBg; ключі дозволені, samplesBtn і для відкриття', () => {
  const D = fs.readFileSync(path.join(__dirname, '..', 'js', 'diag.js'), 'utf8');
  assert.match(INDEX, /samplesGap\.push\(\[/);
  assert.match(INDEX, /document\.elementFromPoint\(/);
  assert.match(INDEX, /kbLastFocusoutPerf = performance\.now\(\)/);
  assert.match(INDEX, /if\(phase !== 'close'\)\{ const ab = /);
  for (const k of ['samplesGap', 'firstTickMs', 'sinceFocusoutMs', 'payOp', 'payBg']) {
    assert.ok(D.indexOf("'" + k + "'") !== D.lastIndexOf("'" + k + "'"), k + ' у DEBUG_EVENT_ALLOWLIST і REC_ALLOWED_KEYS');
    assert.ok(new RegExp(k + ':').test(INDEX), k + ' пишеться у sheet-anim');
  }
});

// Rev 2.32.479 (SHEET-MOTION-2 D, C): охорона змін D — кадровий рівень перевіряє e2e S8
test('D: kbMeasureNatural міряє без fold-hold і повертає його (finally); анімація шторки в foldMotion лише при D >= 2', () => {
  const m = INDEX.match(/function kbMeasureNatural\(el\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'kbMeasureNatural є');
  const b = m[0];
  assert.ok(b.indexOf("querySelectorAll('.fold-hold')") > -1 && b.indexOf("classList.remove('fold-hold')") > -1, 'fold-hold знімається на час виміру');
  assert.ok(/finally\s*\{[^}]*classList\.add\('fold-hold'\)/.test(b), 'fold-hold повертається у finally');
  assert.ok(/if\(D >= 2\) anims\.push\(drawer\.animate\(/.test(INDEX), 'анімація шторки лише при D >= 2');
});

// Rev 2.32.480 (SHEET-MOTION-2 B, C): охорона продовження поверхні шторки (кадровий рівень — e2e S10)
test('B: копії фону шторки лише на час руху, без шторки входу й keep-lift; clip-path росту не обрізає низ', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'app.css'), 'utf8');
  const m = css.match(/html\.kb-sheet:is\(\.kb-lift-js, \.kb-sheet-closing\):not\(\.kb-keep\) \.drawer\.open:not\(#profile-drawer\)\{ box-shadow:([^}]*)\}/);
  assert.ok(m, 'правило є й виключає #profile-drawer та kb-keep');
  const offs = (m[1].match(/0 (\d+)px 0 0 var\(--surface\)/g) || []).map(x => +/(\d+)px/.exec(x)[1]);
  assert.deepEqual(offs, [90, 180, 270, 360, 450], 'п’ять копій з кроком 90');
  assert.ok(/var\(--shadow-lg\);?\s*$/.test(m[1].trim()), 'тінь шторки лишається під копіями');
  assert.ok(INDEX.indexOf("'inset(' + s + 'px 0px -1000px 0px round '") > -1, 'clip-path росту не обрізає низ');
});
