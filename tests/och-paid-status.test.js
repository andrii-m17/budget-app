// OCH-PAIDSTATUS (Rev 2.32.596): єдиний розрахунок «внесено» для ОЧ.
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['ochExpenseIsMine', 'ochPaidForMonth', 'installmentPaymentState', 'installmentPaidFull', 'installmentDuePassed', 'ppAddDays', 'ppClampDate', 'ppDayDiff', 'ppPrevMonth', 'ppDaysInMonth', 'ppNextMonth', 'ppPad']);
test('ochPaidForMonth: за id ОЧ; запис без id — за назвою; чужий id не рахується; місяць за датою', () => {
  const list = [
    { id: 'a', date: '2026-02-28', amount: 1000, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1' },
    { id: 'b', date: '2026-02-10', amount: 200, linkedInstallment: 'ОЧ' },
    { id: 'c', date: '2026-02-11', amount: 500, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c2' },
    { id: 'd', date: '2026-03-01', amount: 900, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1' },
    { id: 'e', date: '2026-02-12', amount: 70, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1', deletedAt: 'x' }];
  const r = JSON.parse(JSON.stringify(c.ochPaidForMonth(list, { month: '2026-02', accountId: 'c1', accountName: 'ОЧ' })));
  assert.deepEqual(r, { sum: 1200, count: 2, last: { date: '2026-02-28', amount: 1000 } });
});
test('installmentPaymentState: внесок за наступний місяць → «сплачено»; без внеску — «немає»', () => {
  const base = { dueDay: 28, month: '2026-02', today: '2026-01-31', days: 2, expected: 1000, firstMonth: '2026-01' };
  assert.equal(c.installmentPaymentState(Object.assign({ linked: 1000 }, base)).kind, 'paid');
  assert.equal(c.installmentPaymentState(Object.assign({ linked: 400 }, base)).kind, 'partial');
  assert.equal(c.installmentPaymentState(Object.assign({ linked: 0 }, base)).kind, 'none');
});
test('структура: «сплачено» для ОЧ у календарі, «Обліку» й ланцюжку іде через один предикат', () => {
  const P = fs.readFileSync(path.join(__dirname, '..', 'js', 'payments.js'), 'utf8'), H = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(P, /const linkedSum = ochPaidForMonth\(expenses,/);
  assert.match(P, /function linkedExpensesSum[\s\S]{0,400}ochPaidForMonth\(/);
  assert.match(H, /ochExpenseIsMine\(e, \{ accountId: accId, accountName: name \}\)/);
  assert.ok(!/e\.linkedInstallment === inst\.name && String\(e\.date\)/.test(P), 'календар не зіставляє за назвою окремо');
});
