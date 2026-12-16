// Rev 2.32.582 (AMOUNT-GATE, C): єдина перевірка сум. Невалідне чи неоднозначне ніколи не стирає чинне й не означає «видалити».
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
const c = buildSandbox({ noteAmountRejected: function(){} }, ['AMOUNT_MAX', 'AMOUNT_ERRORS', 'normalizeAmount', 'parseAmount']);
const NBSP = ' ', NNBSP = ' ';
// [ввід, значення | null, причина, allowZero]
const T = [
  ['1250', 1250], ['1 250', 1250], ['12 345 678', 12345678], ['1' + NBSP + '250', 1250], ['1' + NNBSP + '250', 1250], ['1 250\n', 1250],
  ['12,5', 13], ['12,50', 13], ['12.24', 12], ['12,49', 12], ['1 250,50', 1251], ['1.250,50', 1251], ['1,250.50', 1251], ['1.250.000', 1250000], ['1,250,000', 1250000],
  ['0', null, 'zero'], ['0', 0, null, true], ['0,00', 0, null, true],
  ['0,49', null, 'too-small'], ['0,49', null, 'too-small', true], ['0,5', 1, null, true],
  ['1,250', null, 'ambiguous'], ['1.250', null, 'ambiguous'], ['12.50,00', null, 'non-numeric'], ['1 25', null, 'non-numeric'], ['1  250', null, 'non-numeric'],
  ['125 ₴\n40 ₴', null, 'multiple'], ['125\t40', null, 'multiple'], ['125 ₴ 40 ₴', null, 'multiple'], ['1\n2', null, 'multiple'],
  ['-1', null, 'negative'], ['abc', null, 'non-numeric'], ['12345678901', null, 'too-big'],
  ['2147483647', 2147483647], ['2147483648', null, 'too-big'], ['2 147 483 647', 2147483647],
  ['1 250 ₴', 1250], ['1250 грн', 1250], ['+7', 7],
];
T.forEach(function(row){
  test('AG: normalizeAmount(' + JSON.stringify(row[0]) + (row[3] ? ', allowZero' : '') + ') → ' + (row[1] == null ? row[2] : row[1]), function(){
    const r = c.normalizeAmount(row[0], row[3] ? { allowZero: true } : undefined);
    if(row[1] != null){ assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.value, row[1]); }
    else{ assert.equal(r.ok, false); assert.equal(r.reason, row[2]); assert.ok(r.error); }
  });
});
test('AG: числа Excel — 0,49 не стає 0 навіть з allowZero; точний 0 лишається', function(){
  assert.equal(c.normalizeAmount(0.49, { allowZero: true }).reason, 'too-small');
  assert.equal(c.normalizeAmount(0, { allowZero: true }).value, 0);
  assert.equal(c.normalizeAmount(12.24, { allowZero: true }).value, 12);
});
test('AG: parseAmount повертає NaN для неоднозначного і для додатного < 0,5', function(){
  assert.ok(isNaN(c.parseAmount('1,250')));
  assert.ok(isNaN(c.parseAmount('0,49')));
  assert.equal(c.parseAmount('0'), 0);
});
test('AG: тексти помилок для нових причин', function(){
  assert.ok(c.normalizeAmount('1,250').error && c.normalizeAmount('1\n2').error);
});

// Рев'ю 2.32.582: JSON-відновлення — від'ємний залишок боргу (Excel-імпорт його зберігає) і надгробки не губляться.
const cs = buildSandbox({ noteAmountRejected: function(){} }, ['sanitizeBackupAmounts', 'RESTORE_AMOUNT_REJECTS']);
test('AG: sanitizeBackupAmounts — від\'ємний залишок боргу лишається, надгробок без суми проходить, сміття відсікається', function(){
  const out = cs.sanitizeBackupAmounts([
    { id: 'a', balance: -500.4 }, { id: 'b', balance: null, deletedAt: '2025-01-01' }, { id: 'c', balance: '1,250' }, { id: 'd', balance: 12.4, minPayment: null },
  ], [['balance', true, true, true], ['minPayment', false, true]]);
  assert.equal(JSON.stringify(out.map(function(x){ return x.id; })), JSON.stringify(['a', 'b', 'd']));
  assert.equal(out[0].balance, -500); assert.equal(out[2].balance, 12);
});
