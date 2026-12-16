// Rev 2.32.522 (MONTH-BIND): форма пише в місяць, з яким відкрита. Чиста formMonthOf + структурні охоронці (немає живого selectedMonth у записі).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
const c = buildSandbox({ selectedMonth: '2027-01' }, ['formMonthOf']);

test('formMonthOf: місяць форми має пріоритет; шторку закрито (null) або сміття — живий selectedMonth', function(){
  assert.equal(c.formMonthOf({ month: '2026-12' }), '2026-12');
  assert.equal(c.formMonthOf({ month: null }), '2027-01');
  assert.equal(c.formMonthOf({}), '2027-01');
  assert.equal(c.formMonthOf(null), '2027-01');
  assert.equal(c.formMonthOf({ month: 'abc' }), '2027-01');
});
const nc = function(t){ return t.replace(/\/\/[^\n]*/g, ''); };
function body(name){ const i = SRC.indexOf('function ' + name + '('); assert.ok(i > 0, name); const j = SRC.indexOf('\nfunction ', i + 10), k = SRC.indexOf('\nasync function ', i + 10); return SRC.slice(i, Math.min(j < 0 ? 1e9 : j, k < 0 ? 1e9 : k)); }
test('збереження: запис і пошук місяця лише з контексту форми, не з живого selectedMonth', function(){
  [['saveCardDebtDrawerCore', /findAccountMonthDebt\(debts, acc, fMonth, 'card'\)[\s\S]*kind:'card', month:fMonth/], ['saveInstallmentDrawerCore', /findAccountMonthDebt\(debts, acc, fMonth, 'installment'\)[\s\S]*month:fMonth/], ['saveIncomeDrawerCore', /===fMonth[\s\S]*date: fMonth\+'-01'/]].forEach(function(p){
    const b = SRC.slice(SRC.indexOf('async function ' + p[0] + '('));
    assert.match(b.slice(0, 12000), p[1], p[0]);
  });
  const inc = body('saveIncomeDrawerCore'); assert.ok(!/monthKey\(inc\.date\)===selectedMonth|date: selectedMonth/.test(inc));
});
test('відкриття фіксує місяць, закриття скидає', function(){
  assert.match(SRC, /function openCardDebtEditor\(i\)\{[\s\S]*?cdd\.month = selectedMonth;/);
  assert.match(SRC, /function openAddBankModal\(\)\{[\s\S]*?cdd\.month = selectedMonth;/);
  assert.match(SRC, /function openIncomeEditor\(i\)\{[\s\S]*?incSheet\.month = selectedMonth;/);
  assert.match(SRC, /function openInstallmentEditor\(i\)\{[\s\S]*?IDD\.month = selectedMonth;/);
  assert.match(SRC, /function openAddInstallmentModal\(\)\{[\s\S]*?IDD\.month = selectedMonth;/);
  assert.match(SRC, /function closeCardDebtEditor\(\)\{\n  cdd\.month = null;/);
  assert.match(SRC, /function closeIncomeEditor\(\)\{\n  incSheet\.month = null;/);
  assert.match(SRC, /function closeInstallmentEditor\(\)\{\n  if\(typeof IDD !== 'undefined'\)\{ IDD\.month = null;/);
});
test('підписи й підтвердження доходу, оновлення з синхронізації — за місяцем форми', function(){
  assert.match(body('incClearStart'), /formMonthOf\(incSheet\)/);
  assert.match(body('incAddPartStart'), /formMonthOf\(incSheet\)/);
  assert.match(body('incSheetDataChanged'), /formMonthOf\(incSheet\)/);
  assert.ok(!/selectedMonth/.test(nc(body('incSheetDataChanged'))));
  assert.match(body('iddMonthRender'), /formMonthOf\(IDD\)/);
  assert.ok(!/selectedMonth/.test(nc(body('iddMonthRender'))));
});
test('incSheetDataChanged: присвоєння incSheet.saved у гілці «Додати частину» не закоментовано', function(){
  assert.match(nc(body('incSheetDataChanged')), /const nowAdd = incomeAmountOf\(s\.id, formMonthOf\(incSheet\)\); incSheet\.saved = nowAdd > 0 \? nowAdd : 0;/);
});
