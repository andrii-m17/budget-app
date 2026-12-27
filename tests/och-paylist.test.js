// OCH-PAYLIST (Rev 2.32.819): «Чекає внесення» — усі пропущені платежі ОЧ, один рядок на ОЧ. Синтетичні дані.
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({ findAccountMonthDebt: () => null }, ['upcomingPayments', 'paymentsScreenModel', 'ochAllocate', 'ochResidual', 'installmentStandardPayment', 'installmentStartMonth', 'ochExpenseIsMine', 'ochGraphStart', 'ochChainStart', 'installmentChainCalc', 'ppPad', 'ppDaysInMonth', 'ppClampDate', 'ppNextMonth', 'ppPrevMonth', 'ppAddDays', 'ppDayDiff', 'installmentDuePassed', 'ochPaidForMonth', 'installmentExpectedPayment', 'installmentPaidFull', 'installmentPayAmount', 'installmentTypicalPay', 'ochRowDue', 'ochAfterEnd', 'ochMissed', 'installmentPaidOffState', 'payWeekEnd', 'payMonthLast', 'paySum', 'paySumText', 'payRowModel', 'payDayLabel', 'payDayGroups', 'payTilesModel', 'payFmt', 'payPlural', 'pluralUa', 'payDow', 'payDateShort', 'PAY_DOW', 'PAY_MONTHS_SHORT', 'PAY_MONTHS_NOM', 'PAY_MONTHS_LOC']);
const inst = (o) => Object.assign({ name: 'ОЧ', cloudId: 'c1', initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-04', startDate: '2026-04-01' }, o || {});
const run = (today, installments) => { const r = c.upcomingPayments({ today, horizonDays: 14, installments, cards: [], debtsByMonth: [], expenses: [], hidden: {} }); return { r, m: c.paymentsScreenModel(r, today) }; };
test('0 пропущених: нічого не чекає', () => {
  const { r, m } = run('2026-04-05', [inst()]);
  assert.equal(r.unconfirmed.length, 0); assert.equal(m.wait.length, 0);
});
test('1 пропущений: рядок без «і ще»', () => {
  const { r, m } = run('2026-04-20', [inst()]);
  assert.equal(r.unconfirmed.length, 1); assert.equal(m.wait.length, 1); assert.doesNotMatch(m.wait[0].text, /і ще/);
});
test('8 пропущених: один рядок «і ще 7», кількість і суми — за всі платежі', () => {
  const { r, m } = run('2026-11-20', [inst()]);
  assert.equal(r.unconfirmed.length, 8);
  assert.equal(m.wait.length, 1); assert.match(m.wait[0].text, /^Платіж 10 кві · 1\s000 ₴ і\sще\s7$/);
  assert.match(m.waitTitle, /^Чекає внесення · 8 · 8\s000 ₴$/);
  assert.equal(m.tiles[0].count, 8); assert.equal(m.tiles[0].sum.num, 8000);
  assert.equal(m.waitGroups.length, 1); assert.equal(m.waitGroups[0].count, 8); assert.equal(m.waitGroups[0].sum.num, 8000);
});
test('дві ОЧ і межа року: кожна у групі місяця свого найстарішого платежу, минулий рік підписано', () => {
  const { m } = run('2027-01-20', [inst({ startDate: '2026-11-01', firstMonth: '2026-11' }), inst({ name: 'ОЧ-2', cloudId: 'c2', startDate: '2027-01-01', firstMonth: '2027-01', payment: 500, initialAmount: 6000 })]);
  assert.deepEqual(JSON.parse(JSON.stringify(m.waitGroups.map((g) => [g.title, g.rows.length, g.count, g.sum.num]))), [['Листопад 2026', 1, 3, 3000], ['Січень', 1, 1, 500]]);
  assert.match(m.waitTitle, /· 4 ·/);
});
