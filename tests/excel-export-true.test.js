'use strict';
// Rev 2.32.620 (EXPORT-TRUE): серійні дати Excel і залишок ОЧ як в «Обліку».
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const ctx = buildSandbox({ monthLabel: m => m, debtDisplayName: d => d.name, resolveInstallmentFact: (n, m, d) => ({ balance: d.__resolved === undefined ? d.balance : d.__resolved }) }, ['excelDateSerial', 'excelExportDebtRow']);
test('X5: серійне число дат — коректне сортування 30.11 перед 01.12; неіснуюча дата — null', () => {
  assert.ok(ctx.excelDateSerial('2026-11-30') < ctx.excelDateSerial('2026-12-01'));
  assert.equal(ctx.excelDateSerial('2026-12-01') - ctx.excelDateSerial('2026-11-30'), 1);
  assert.equal(ctx.excelDateSerial('2026-02-30'), null); assert.equal(ctx.excelDateSerial('не дата'), null);
  assert.equal(ctx.excelDateSerial('1900-03-01'), 61, 'дата після помилкового 29.02.1900 збігається з Excel');
});
test('X5: залишок ОЧ в експорті = розрахунок «Обліку» (3 100 → 2 500 з прив\'язаним платежем); картка — як збережено', () => {
  const inst = { name: 'ОЧ', month: '2026-12', kind: 'installment', balance: 3100, __resolved: 2500 };
  assert.equal(ctx.excelExportDebtRow(inst)['Залишок'], 2500);
  assert.equal(ctx.excelExportDebtRow({ name: 'К', month: '2026-12', kind: 'card', balance: 700, __resolved: 1 })['Залишок'], 700);
});
