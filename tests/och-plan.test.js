// OCH-PLAN (Rev 2.32.815, C): платіж закриває свій місяць (payMode auto), після кінця графіка внесків немає, пропущені місяці.
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['ochAllocate', 'ochResidual', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentChainCalc', 'installmentTypicalPay', 'ochOpeningBalance', 'ochPlannedPaymentsBefore', 'ochMonthIndex', 'ppNextMonth', 'ppPad', 'ppAddDays', 'ppDayDiff', 'ppDaysInMonth', 'ppClampDate', 'ppPrevMonth', 'monthKey', 'ochExpenseIsMine', 'ochPaidForMonth', 'installmentDuePassed', 'ochRowDue', 'ochMissed']);
const J = (x) => JSON.parse(JSON.stringify(x));
const ACC = (o) => Object.assign({ name: 'ОЧ', cloudId: 'c1', initialAmount: 3000, termMonths: 3, payment: 1000, firstMonth: '2026-09', dueDay: 10, payMode: 'auto' }, o);
const E = (id, date, amount) => ({ id, date, amount, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1', createdAt: date + 'T10:00:00Z' });
const states = (r) => r.rows.map((x) => x.state);

test('листопад раніше за жовтень: «Автоматично» закриває свій місяць (±5 днів від дати), жовтень чекає', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-09-10', 1000), E('b', '2026-11-12', 1000)]);
  assert.deepEqual(J(states(r)), ['paid', 'none', 'paid']);
  assert.deepEqual(J(r.rows[2].ids), ['b']);
});
test('після закриття пізнішого місяця наступний чек поза вікном іде в найстаріший незакритий', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-11-10', 1000), E('b', '2026-11-25', 1000)]);
  assert.deepEqual(J(states(r)), ['paid', 'none', 'paid']);
  assert.deepEqual(J(r.rows[0].ids), ['b']);
});
test('дві частини в одному місяці закривають той самий внесок', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-10-08', 400), E('b', '2026-10-13', 600)]);
  assert.deepEqual(J(states(r)), ['none', 'paid', 'none']);
});
test('«Вношу вручну» й без режиму — як раніше: найстаріший незакритий', () => {
  for(const payMode of ['manual', undefined]){
    const r = c.ochAllocate(ACC({ payMode }), [], [E('a', '2026-11-10', 1000)]);
    assert.deepEqual(J(states(r)), ['paid', 'none', 'none'], String(payMode));
  }
});
test('залишок за банком після пропуску закриває найстаріші незакриті, доки закритих не стане скільки треба', () => {
  // закрито вересень і листопад (чеками); банк каже «лишилось 1 000» → закрито 2 внески з 3: жовтень лишається відкритим
  const two = c.ochAllocate(ACC(), [{ month: '2026-12', balance: 1000 }], [E('a', '2026-09-10', 1000), E('b', '2026-11-10', 1000)]);
  assert.deepEqual(J(states(two)), ['paid', 'none', 'paid']);
  // закрито лише листопад; банк каже те саме → додатково закривається вересень, не жовтень
  const one = c.ochAllocate(ACC(), [{ month: '2026-12', balance: 1000 }], [E('b', '2026-11-10', 1000)]);
  assert.deepEqual(J(states(one)), ['paid', 'none', 'paid']);
});
test('ochMissed: прострочені незакриті за всі місяці, від найстарішого; часткові — залишком', () => {
  const inst = ACC();
  const r = c.ochAllocate(inst, [], [E('a', '2026-10-10', 400)]);
  assert.deepEqual(J(c.ochMissed(inst, r, '2027-01-15')), [
    { k: 1, n: 3, month: '2026-09', date: '2026-09-10', amount: 1000 },
    { k: 2, n: 3, month: '2026-10', date: '2026-10-10', amount: 600 },
    { k: 3, n: 3, month: '2026-11', date: '2026-11-10', amount: 1000 }]);
  assert.equal(c.ochMissed(inst, r, '2026-09-11').length, 0); // пільговий день
  assert.equal(c.ochMissed(ACC({ dueDay: null }), r, '2027-01-15').length, 0);
  assert.equal(c.ochMissed(inst, null, '2027-01-15').length, 0);
});
const u = buildSandbox({ findAccountMonthDebt: () => null }, ['upcomingPayments', 'ochAllocate', 'ochResidual', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentChainCalc', 'installmentTypicalPay', 'ochOpeningBalance', 'ochPlannedPaymentsBefore', 'ochMonthIndex', 'ppNextMonth', 'ppPad', 'ppAddDays', 'ppDayDiff', 'ppDaysInMonth', 'ppClampDate', 'ppPrevMonth', 'monthKey', 'ochExpenseIsMine', 'ochPaidForMonth', 'installmentDuePassed', 'ochRowDue', 'installmentExpectedPayment', 'installmentPaidFull', 'installmentPayAmount', 'installmentStartMonth', 'cardCreatedMonth']);
test('ОЧ на 3 місяці: у 4-му й 5-му місяцях платежу в «Платежах» немає', () => {
  for(const today of ['2026-12-05', '2027-01-05']){
    const r = u.upcomingPayments({ today, horizonDays: 40, installments: [ACC()], cards: [], debtsByMonth: [], expenses: [E('a', '2026-09-10', 1000)] });
    const months = [].concat(r.items, r.later, r.unconfirmed).map((x) => x.month);
    assert.ok(months.every((m) => m <= '2026-11'), today + ': ' + months.join(','));
  }
});
const t = buildSandbox({}, ['installmentListTotals']);
test('після кінця графіка: очікуваного внеску немає, а справжній запізнілий платіж рахується в «Платежах за місяць»', () => {
  const none = t.installmentListTotals([{ active: true, ended: true, paid: false, pay: null, balance: 2000 }]);
  assert.deepEqual([none.count, none.payAll, none.balance], [0, 0, 2000]);
  const late = t.installmentListTotals([{ active: true, ended: true, paid: false, pay: 1000, balance: 1000 }]);
  assert.deepEqual([late.count, late.paidN, late.payAll, late.payDone], [1, 1, 1000, 1000]);
});
