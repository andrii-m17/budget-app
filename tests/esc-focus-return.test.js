// Rev 2.32.556 (ESC-FOCUS): після закриття шторки клавішею Escape фокус повертається на кнопку, що її відкрила.
// Дотик і миша як раніше (6D.198): кнопку не фокусуємо, щоб на iOS не з'являлось кільце фокуса.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, readIndexWithCss } = require('./extract');

function el(tag, inert){ return { tagName: tag, focused: 0, inert: !!inert, focus(){ if(!this.inert) this.focused++; }, closest(sel){ return sel === '[inert]' && this.inert ? {} : null; } }; }
function ctx(){
  return buildSandbox({ document: { contains(){ return true; }, activeElement: null }, Promise: Promise, lastFocusedBeforeDialog: null, restoreFocusKeyboard: false }, ['restoreFocus', 'withKeyboardFocusReturn']);
}

test('Escape: фокус повертається на кнопку-тригер', () => {
  const c = ctx(); const btn = el('BUTTON');
  c.lastFocusedBeforeDialog = btn;
  c.withKeyboardFocusReturn(function(){ c.restoreFocus(); });
  assert.equal(btn.focused, 1);
});
test('без клавіатури (дотик, «×», затемнення): кнопку не фокусуємо, як раніше', () => {
  const c = ctx(); const btn = el('BUTTON');
  c.lastFocusedBeforeDialog = btn;
  c.restoreFocus();
  assert.equal(btn.focused, 0);
});
test('поле вводу повертає фокус в обох випадках; прапорець знімається навіть після помилки', () => {
  const c = ctx(); const inp = el('INPUT');
  c.lastFocusedBeforeDialog = inp; c.restoreFocus(); assert.equal(inp.focused, 1);
  assert.throws(function(){ c.withKeyboardFocusReturn(function(){ throw new Error('x'); }); });
  const btn = el('BUTTON'); c.lastFocusedBeforeDialog = btn; c.restoreFocus();
  assert.equal(btn.focused, 0, 'після винятку кнопка знову не фокусується без клавіатури');
});
test('обробник Escape загортає закриття в withKeyboardFocusReturn', () => {
  const SRC = readIndexWithCss();
  assert.match(SRC, /e\.key==='Escape'\)\{ withKeyboardFocusReturn\(function\(\)\{ if\(closeTopSheet\(\)\) return;/);
});
test('кнопка в #main-col під inert (фон ще заблоковано): Escape фокусує її після зняття inert у тій самій дії', async () => {
  const c = ctx(); const btn = el('BUTTON', true);
  c.lastFocusedBeforeDialog = btn;
  c.withKeyboardFocusReturn(function(){ c.restoreFocus(); btn.inert = false; /* unlockBackgroundScroll() після restoreFocus() */ });
  assert.equal(btn.focused, 0);
  await Promise.resolve();
  assert.equal(btn.focused, 1);
});
test('Escape, але фокус уже в іншій відкритій шторці: не перехоплюємо', async () => {
  const c = ctx(); const btn = el('BUTTON', true);
  c.document.activeElement = { closest(){ return {}; } };
  c.lastFocusedBeforeDialog = btn;
  c.withKeyboardFocusReturn(function(){ c.restoreFocus(); btn.inert = false; });
  await Promise.resolve();
  assert.equal(btn.focused, 0);
});
