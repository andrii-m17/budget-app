// AMOUNT-EDIT (Rev 2.32.552, MT-03): чисті функції набору й вставки суми. Синтетичні суми.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const raw = buildSandbox({}, ['amountTypedState', 'amountPasteResult', 'AMOUNT_MAX_DIGITS', 'formatThousands', 'normalizeAmount', 'AMOUNT_MAX', 'AMOUNT_ERRORS']);
const sp = (v) => JSON.parse(JSON.stringify(v, (k, x) => typeof x === 'string' ? x.replace(/[  ]/g, ' ') : x));
const T = (v, c) => sp(raw.amountTypedState(v, c));
const P = (v, s, e, t) => sp(raw.amountPasteResult(v, s, e, t));

test('набір: пробіли тисяч, курсор після тієї ж цифри', function(){
  assert.deepEqual(T('69753', 5), { value: '69 753', caret: 6, over: false });
  assert.deepEqual(T('6 9753', 3), { value: '69 753', caret: 2, over: false });
  assert.deepEqual(T('1234', 1), { value: '1 234', caret: 1, over: false });
  assert.deepEqual(T('12 3456', 0), { value: '123 456', caret: 0, over: false });
  assert.deepEqual(T('', 0), { value: '', caret: 0, over: false });
});
test('набір: літери ігноруються; кома, крапка й мінус лишаються для перевірки на виході (12,50 не стає 1 250)', function(){
  assert.equal(T('0012a345', 8).value, '12 345');
  assert.equal(T('12,50', 5).value, '12,50');
  assert.equal(T('99.99', 5).value, '99.99');
  assert.equal(T('-5', 2).value, '-5');
  assert.equal(T('5-', 2).value, '5', 'мінус не на початку прибирається');
  assert.equal(T('0', 1).value, '0');
  assert.deepEqual(T('05', 2), { value: '5', caret: 1, over: false });
});
test('правка посередині: Backspace першої цифри в «1 000» не губить нулі', function(){
  assert.deepEqual(T(' 000', 0), { value: '000', caret: 0, over: false });
  assert.deepEqual(T('2000', 1), { value: '2 000', caret: 1, over: false });
});
test('набір: понад 10 цифр — over, значення не чіпається', function(){
  assert.equal(T('1234567890', 10).value, '1 234 567 890');
  assert.equal(T('12345678901', 11).over, true);
  assert.equal(T('00001234567890', 14).over, false, 'нулі на початку не рахуються');
});
test('вставка цифр у курсор: «12» + «00» = 1 200; у середину «1 477»', function(){
  assert.deepEqual(P('12', 2, 2, '00'), { ok: true, value: '1 200', caret: 5 });
  assert.deepEqual(P('1 477', 1, 1, '0'), { ok: true, value: '10 477', caret: 2 });
  assert.equal(P('1 477', 2, 5, '9').value, '19', 'часткове виділення замінюється');
});
test('вставка повної суми замінює поле й нормалізує', function(){
  assert.deepEqual(P('1 200', 2, 2, '1 484,50 ₴'), { ok: true, value: '1 485', caret: 5 });
  assert.equal(P('1 200', 0, 5, '1484').value, '1 484', 'усе виділено — заміна');
  assert.equal(P('', 0, 0, '1484 грн').value, '1 484');
  assert.equal(P('', 0, 0, '0').value, '0', 'нуль допустимий для доходу (витрату перевіряє збереження)');
});
test('вставка: нечислове, від\'ємне, завелике — відмова, поле не змінюється', function(){
  assert.equal(P('1 477', 0, 0, 'кава').ok, false);
  assert.equal(P('1 477', 0, 0, '-5').reason, 'negative');
  assert.equal(P('1 477', 5, 5, '999999999').reason, 'too-big');
});
