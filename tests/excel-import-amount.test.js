// Rev 2.32.576 (XLS-AMOUNT, клас C): текстові суми боргів і ОЧ з Excel («1 250,50») обрізались parseFloat до 1; тепер той самий розбір, що й у витратах.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
function plain(x){ return JSON.parse(JSON.stringify(x)); }
function sandbox(){
  return buildSandbox({}, ['AMOUNT_MAX', 'AMOUNT_ERRORS', 'normalizeAmount', 'noteAmountRejected', 'mapExcelDebtColumnsRow', 'mapExcelInstallmentDetailRow', 'excelImportAmount']);
}

/* ---- 1. Текстові суми ---- */
test('борг картки: текст «1 250,50» → 1 251 (як у витратах), а не 1', () => {
  const ctx = sandbox();
  const row = []; row[15] = '1 250,50';
  const out = plain(ctx.mapExcelDebtColumnsRow(row, '2026-03', [{ idx: 15, name: 'Картка', kind: 'card' }]));
  assert.equal(out.length, 1);
  assert.equal(out[0].balance, 1251);
});
test('борг картки: нерозривний пробіл, «₴», число й нуль', () => {
  const ctx = sandbox();
  const cols = [{ idx: 15, name: 'А', kind: 'card' }, { idx: 16, name: 'Б', kind: 'card' }, { idx: 17, name: 'В', kind: 'card' }];
  const row = []; row[15] = '12 345 ₴'; row[16] = 1250.5; row[17] = 0;
  assert.deepEqual(plain(ctx.mapExcelDebtColumnsRow(row, '2026-03', cols)).map(c => c.balance), [12345, 1251, 0]);
});
test('борг картки: нечисловий текст → пропущено; від\'ємний залишок лишається зі знаком (як до виправлення, Rev 2.32.23)', () => {
  const ctx = sandbox();
  const cols = [{ idx: 15, name: 'А', kind: 'card' }, { idx: 16, name: 'Б', kind: 'card' }, { idx: 17, name: 'В', kind: 'card' }, { idx: 18, name: 'Г', kind: 'card' }];
  const row = []; row[15] = '-1 250,50'; row[16] = '12abc'; row[17] = -300.4; row[18] = '1,2,3';
  assert.deepEqual(plain(ctx.mapExcelDebtColumnsRow(row, '2026-03', cols)).map(c => [c.name, c.balance]), [['А', -1251], ['В', -300]]);
});
test('ОЧ («Фінанси»): текстові «2 400,75», «24 000», «1 000,4» → 2 401 / 24 000 / 1 000', () => {
  const ctx = sandbox();
  const row = []; row[1] = 'ОЧ'; row[5] = '1 000,4'; row[6] = '24 000'; row[8] = '2 400,75';
  assert.deepEqual(plain(ctx.mapExcelInstallmentDetailRow(row)), { baseName: 'ОЧ', monthlyPay: 1000, creditSum: 24000, balance: 2401 });
});
test('ОЧ («Фінанси»): текстовий залишок без суми кредиту, порожній платіж', () => {
  const ctx = sandbox();
  const row = []; row[1] = 'ОЧ'; row[5] = ''; row[6] = null; row[8] = '2 400,75';
  const m = ctx.mapExcelInstallmentDetailRow(row);
  assert.equal(m.balance, 2401);
  assert.ok(Number.isNaN(m.monthlyPay));
  assert.ok(Number.isNaN(m.creditSum));
});
