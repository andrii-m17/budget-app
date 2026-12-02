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
  assert.ok(/samplesScroll\.push\(\[/.test(INDEX) && /samplesVisTop\.push\(\[/.test(INDEX) && /samplesBtn\.push\(\[/.test(INDEX) && /samplesBtn: phase === 'close'/.test(INDEX) && /samplesScroll: phase === 'close'/.test(INDEX));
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
