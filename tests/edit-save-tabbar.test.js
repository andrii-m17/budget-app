// Rev 2.32.452 (EDIT-SAVE-TABBAR, B): охоронні перевірки — «Зберегти» під час редагування прокручується над таббар; поведінку міряє e2e/edit-save-tabbar.spec.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
test('нижній запас прокрутки .main-col = --tabbar-h + --sp-3, лише без клавіатури; revealEditSave викликається при відкритті редагування й пропускає kb-open', () => {
  assert.match(SRC, /body:not\(\.kb-open\) \.main-col\{ scroll-padding-bottom:calc\(var\(--tabbar-h\) \+ var\(--sp-3\)\); \}/);
  assert.match(SRC, /--tabbar-h: 112px;/, 'TABBAR-TOKEN: одне значення резерву під таббар');
  assert.match(SRC, /if\(!closing\) revealEditSave\(\);/);
  const fn = SRC.slice(SRC.indexOf('function revealEditSave()'), SRC.indexOf('function revealEditSave()') + 500);
  assert.match(fn, /classList\.contains\('kb-open'\)\) return;/);
  assert.match(fn, /scrollIntoView\(\{ block: 'nearest'/);
});
