// Rev 2.32.688 (KB-CARET, C): охорона від повторення. Прямий .focus() дозволений лише у функціях зі списку нижче; нова функція з .focus() не пройде, доки її не класифіковано (поле в шторці/модалці має іти через механізм курсора: kbAutofocusOpen → kbPreHideCaret / kb-sheet-moving). Правило: docs/PLATFORM_LIMITS.md («Курсор у шторках»).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const FILES = ['index.html'].concat(fs.readdirSync(path.join(ROOT, 'js')).filter(function(f){ return /\.js$/.test(f); }).map(function(f){ return 'js/' + f; }));
// A: проходять через клавіатурний механізм (проксі, kbPreHideCaret, фокус на контейнері)
const A = ['incFocusField', 'openAddInstallmentModal', 'cddFocus', 'focusFirstIn', 'focusCardFieldSafe', 'focusCardField', 'beginKbFocusProxy', 'focusWithoutScrollIfSupported', 'detectPreventScrollSupport', 'kbSvcClean'];
// B: фокус на контейнері/кнопці/меню, а не на полі вводу
const B = ['openPayAction', 'openCardDebtEditor', 'openStructForm', 'restoreFocus', 'trapTabKey', 'initMonthSwitcher', 'performSwitchTab'];
// C: перехід між полями при вже відкритій сесії клавіатури: перехоплює focusin (handleKeyboardFieldFocusIn → kbPreHideCaret / beginSheetMoving 'switch'). НЕ ПЕРЕВІРЕНО окремо при закритій клавіатурі (відео власника)
const C = ['ochEnterNext', 'loginEnterKey', 'iddInactiveTap', 'cddInactiveTap', 'ffSync'];
// D: поза шторками (форма «Нова витрата», панель редагування запису в Журналі, пошук, «Перевірки»): курсор не рухається разом зі шторкою
const D = ['payQuickApply', 'payInstallmentQuick', 'payApplyPrefill', 'selectNameSuggestion', 'focusActiveEditField', 'editDraftRestore', 'returnToEditCard', 'onEditGuardFocusIn', 'pickEditNameSuggestion', 'appModalCancelAction', 'clearJournalSearchText', 'checksWireItem'];
const ALLOWED = new Set([].concat(A, B, C, D));
function owners(){
  const out = [];
  FILES.forEach(function(f){
    const L = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
    L.forEach(function(ln, i){
      if(!/\.focus\(/.test(ln) || /^\s*\/\//.test(ln)) return;
      let name = '?';
      for(let j = i; j >= 0; j--){
        const m = L[j].match(/^\s*(?:async )?function\s+([\w$]+)\(/) || L[j].match(/^\s*(?:window\.)?([\w$]+)\s*=\s*(?:async )?function/);
        if(m){ name = m[1]; break; }
      }
      out.push({ f: f, line: i + 1, name: name });
    });
  });
  return out;
}
test('KB-CARET: прямий .focus() лише у класифікованих функціях', function(){
  const bad = owners().filter(function(o){ return !ALLOWED.has(o.name); });
  assert.deepEqual(bad.map(function(o){ return o.f + ':' + o.line + ' ' + o.name; }), [], 'нова функція з .focus(): додай її у тест, класифікувавши (A/B/C/D), і для поля в шторці — через kbAutofocusOpen/kbPreHideCaret');
});
test('KB-CARET: автошлях ховає курсор до фокуса, а перенесення фокуса не знімає його', function(){
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const i = src.indexOf('function beginKbFocusProxy(');
  const seg = src.slice(i, i + 3000);
  const hide = seg.indexOf('kbPreHideCaret()'), focus = seg.indexOf('proxy.focus({ preventScroll: true })');
  assert.ok(hide > 0 && focus > 0 && hide < focus, 'kbPreHideCaret() має йти до proxy.focus() у гілці auto');
  assert.match(src, /kbAutoOpenAt && Date\.now\(\) - kbAutoOpenAt <= KB_AUTO_CARET_MS/, 'focusin не знімає клас руху під час автовідкриття');
});
test('KB-CARET: розгортання блоку ховає курсор (foldMotion → kbFoldCaret → beginSheetMoving), Rev 2.32.722', function(){
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const fold = src.slice(src.indexOf('function foldMotion('), src.indexOf('function foldMotion(') + 900);
  assert.ok(fold.indexOf('window.kbFoldCaret(drawer)') > 0 && fold.indexOf('window.kbFoldCaret(drawer)') < fold.indexOf('window.kbV2Fold('), 'курсор ховається до зміни розмітки');
  assert.match(src, /window\.kbFoldCaret = function[\s\S]{0,300}beginSheetMoving\(drawer, 'fold'/);
});
test('KB-CARET: дотик по цифрах після повернення ховає курсор до фокуса, Rev 2.32.733', function(){
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const i = src.indexOf('if(start.returnTap){'), seg = src.slice(i, i + 600);
  const hide = seg.indexOf('kbPreHideCaret()'), focus = seg.indexOf('focusWithoutScrollIfSupported(f');
  assert.ok(i > 0 && hide > 0 && hide < focus);
});
