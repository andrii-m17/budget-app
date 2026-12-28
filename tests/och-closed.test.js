// OCH-CLOSED (Rev 2.32.820, C): сплачена ОЧ сама зникає з наступного місяця; «Закриті ОЧ» окремо від «Видалених даних». Синтетичні дані.
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
let expenses = [], hidden = {};
const c = buildSandbox({ activeExpenses: () => expenses.filter((e) => !e.deletedAt), activeDebts: () => [], installmentAccounts: [], installmentStartMonthFor: () => null, isHiddenForMonth: (n, k, m) => !!hidden[n] && m >= hidden[n] },
  ['isInstallmentVisibleForMonth', 'ochClosedFrom', 'ochIsClosed', 'ochCloseState', 'ochStateOf', 'ochClosedReset', 'ochClosedModel', 'buildTrashItems', 'trashTabOf', 'trashSortKey', 'TRASH_HIDDEN_LEGACY_EPOCH', 'installmentPaidOffState', 'isInstallmentPaidOff', 'PAIDOFF_THRESHOLD', 'installmentChainCalc', 'ochChainStart', 'ochGraphStart', 'ochFirstDueMonth', 'installmentStandardPayment', 'ochResidual', 'ochExpenseIsMine', 'ppPad', 'ppNextMonth', 'ppPrevMonth', 'ppDaysInMonth', 'ppClampDate'], { lets: ['ochClosedCache'] });
const ACC = { name: 'ОЧ', cloudId: 'c1', initialAmount: 3000, termMonths: 3, payment: 1000, startDate: '2026-10-01', firstMonth: '2026-10', dueDay: 10 };
const pay = (m, amount) => ({ id: m, date: m + '-10', amount: amount || 1000, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1' });
const all = () => [pay('2026-10'), pay('2026-11'), pay('2026-12')];
const vis = (m) => { c.ochClosedReset(); return c.isInstallmentVisibleForMonth(ACC, m); };
const state = (a) => c.installmentPaidOffState(a, expenses.filter((e) => !e.deletedAt), []);
test('зникає з місяця після останнього платежу; минулі місяці без змін', () => {
  expenses = all(); hidden = {};
  assert.equal(vis('2026-11'), true); assert.equal(vis('2026-12'), true); assert.equal(vis('2027-01'), false);
});
test('платіж видалили або змінили → ОЧ повертається', () => {
  expenses = all(); expenses[2].deletedAt = '2026-12-20';
  assert.equal(vis('2027-01'), true);
  expenses = all(); expenses[2].amount = 500;
  assert.equal(vis('2027-01'), true);
});
test('борг до 10 ₴ вважається закритим, 11 ₴ — ні', () => {
  expenses = [pay('2026-10'), pay('2026-11'), pay('2026-12', 990)]; assert.equal(vis('2027-01'), false);
  expenses = [pay('2026-10'), pay('2026-11'), pay('2026-12', 989)]; assert.equal(vis('2027-01'), true);
});
test('запис боргу «погашено» не ховає ОЧ, якщо розрахований залишок більший за 10 ₴', () => {
  assert.equal(c.ochIsClosed({ paidOff: true, balance: 3000 }), false);
  assert.equal(c.ochIsClosed({ paidOff: true, balance: 10 }), true);
  assert.equal(c.ochIsClosed({ paidOff: true, balance: null }), true);
});
test('однакові назви: платежі без id нікого не закривають', () => {
  const list = [ACC, Object.assign({}, ACC, { cloudId: 'c2' })], noId = all().map((e) => Object.assign({}, e, { linkedInstallmentId: undefined }));
  assert.equal(c.ochCloseState(list[1], list, noId, []).paidOff, false);
  assert.equal(c.ochCloseState(ACC, list, all(), []).paidOff, true);
});
test('прихована без боргу — у «Закритих», а не у «Видалених даних»; з боргом — навпаки', () => {
  const trash = () => c.buildTrashItems({ expenses: expenses, debts: [], installmentAccounts: [ACC], hiddenFrom: { 'installment:ОЧ': { month: '2027-03', updatedAt: '2026-12-01T00:00:00Z' } } }).filter((x) => x.type === 'installment').length;
  const closed = (upTo, isHidden) => c.ochClosedModel([ACC], state, () => isHidden, expenses, upTo).length;
  expenses = all();
  assert.equal(trash(), 0); assert.equal(closed('2026-12', true), 1); assert.equal(closed('2026-12', false), 0); assert.equal(closed('2027-01', false), 1);
  expenses = [pay('2026-10')];
  assert.equal(trash(), 1); assert.equal(closed('2027-01', true), 0);
});
