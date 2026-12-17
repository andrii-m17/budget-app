// OCH-ALLOC (Rev 2.32.598, C): розподіл прив'язаних оплат ОЧ за чеками на найстаріший незакритий внесок графіка.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['ochAllocate', 'ochResidual', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentChainCalc', 'installmentTypicalPay', 'ochOpeningBalance', 'ochPlannedPaymentsBefore', 'ochMonthIndex', 'ppNextMonth', 'ppPad', 'ppAddDays', 'ppDaysInMonth', 'ppClampDate', 'monthKey', 'ochExpenseIsMine', 'ochPaidForMonth']);
const J = (x) => JSON.parse(JSON.stringify(x));
const ACC = (o) => Object.assign({ name: 'ОЧ', cloudId: 'c1', initialAmount: 12000, termMonths: 12, payment: 1000, firstMonth: '2026-01', dueDay: 28 }, o);
const E = (id, date, amount, o) => Object.assign({ id, date, amount, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1', createdAt: date + 'T10:00:00Z' }, o || {});
const rowOf = (r, m) => r.rows.find((x) => x.month === m);
test('вчасно: щомісячні оплати закривають свої місяці, без «наперед»', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-01-28', 1000), E('b', '2026-02-27', 1000)]);
  assert.equal(rowOf(r, '2026-01').state, 'paid'); assert.equal(rowOf(r, '2026-02').state, 'paid');
  assert.ok(!rowOf(r, '2026-01').advance && !rowOf(r, '2026-02').advance); assert.equal(rowOf(r, '2026-03').state, 'none');
});
test('X2: 31.01 оплата, січень уже сплачено → лютий «наперед · 31.01», один чек; наступний внесок — березень', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-01-20', 1000), E('b', '2026-01-31', 1000)]);
  assert.equal(rowOf(r, '2026-02').state, 'paid'); assert.equal(rowOf(r, '2026-02').advance, true); assert.equal(rowOf(r, '2026-02').paidAt, '2026-01-31');
  assert.equal(rowOf(r, '2026-03').state, 'none');
});
test('із запізненням: січень пропущено, оплата 5.02 закриває січень, лютий чекає', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-02-05', 1000)]);
  assert.equal(rowOf(r, '2026-01').state, 'paid'); assert.equal(rowOf(r, '2026-01').late, true); assert.equal(rowOf(r, '2026-02').state, 'none');
});
test('часткові: 400 + 600 → один внесок; без другого — «½»', () => {
  const both = c.ochAllocate(ACC(), [], [E('a', '2026-01-10', 400), E('b', '2026-01-20', 600)]);
  assert.equal(rowOf(both, '2026-01').state, 'paid'); assert.deepEqual(J(rowOf(both, '2026-01').ids), ['a', 'b']); assert.equal(rowOf(both, '2026-02').state, 'none');
  const one = c.ochAllocate(ACC(), [], [E('a', '2026-01-10', 400)]);
  assert.equal(rowOf(one, '2026-01').state, 'partial'); assert.equal(rowOf(one, '2026-01').paid, 400);
});
test('лишок понад внесок не переходить на наступний місяць (300 + 1 700 при внеску 1 000)', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-01-10', 300), E('b', '2026-01-20', 1700)]);
  assert.equal(rowOf(r, '2026-01').state, 'paid'); assert.equal(rowOf(r, '2026-02').state, 'none');
});
test('щомісячні оплати на 50 % більші за розрахунковий стандарт: жодного «наперед»', () => {
  const recs = [{ kind: 'installment', name: 'ОЧ', month: '2026-01', monthlyPayment: 1500, balance: 12000 }];
  const r = c.ochAllocate(ACC({ payment: null, initialAmount: 12000 }), recs, [E('a', '2026-01-28', 1500), E('b', '2026-02-27', 1500), E('c', '2026-03-28', 1500)]);
  ['2026-01', '2026-02', '2026-03'].forEach((m) => { assert.equal(rowOf(r, m).state, 'paid', m); assert.ok(!rowOf(r, m).advance, m); });
});
test('ОЧ, почата за 18 місяців до першого чека, із записом залишку: поточний місяць ✓ після звичайного чека', () => {
  // договір 36 міс., 18 внесків сплачено поза застосунком; запис залишку на початок 2026-06 = 18 000 при внеску 1 000
  const recs = [{ kind: 'installment', name: 'ОЧ', month: '2026-06', balance: 18000, monthlyPayment: 1000 }];
  const r = c.ochAllocate(ACC({ initialAmount: 36000, termMonths: 36, firstMonth: null, startDate: null }), recs, [E('a', '2026-06-28', 1000)]);
  assert.equal(rowOf(r, '2026-06').state, 'paid'); assert.ok(!rowOf(r, '2026-06').advance); assert.equal(rowOf(r, '2026-07').state, 'none');
  assert.equal(r.rows[0].month, '2026-06'); assert.equal(r.rows.length, 18);
});
test('видалення чека перераховує розподіл; без терміну — null (старий шлях)', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-01-10', 1000), E('b', '2026-01-31', 1000, { deletedAt: 'x' })]);
  assert.equal(rowOf(r, '2026-02').state, 'none');
  assert.equal(c.ochAllocate(ACC({ termMonths: null }), [], [E('a', '2026-01-10', 1000)]), null);
});
test('останній внесок за OCH-LAST: 10 019 / 24 → 24-й due = 428', () => {
  const r = c.ochAllocate(ACC({ initialAmount: 10019, termMonths: 24, payment: null }), [], []);
  assert.equal(r.rows.length, 24); assert.equal(r.rows[23].due, 428); assert.equal(r.rows[22].due, 417);
});
test('«Залишок за банком» — межа: пропущений березневий чек, запис у квітні → з квітня без «із запізненням»', () => {
  const recs = [{ kind: 'installment', name: 'ОЧ', month: '2026-04', balance: 9000, monthlyPayment: 1000 }]; // закрито 3 внески (січ–бер)
  const pays = [E('a', '2026-01-28', 1000), E('b', '2026-02-27', 1000), E('d', '2026-04-28', 1000), E('e', '2026-05-28', 1000)];
  const r = c.ochAllocate(ACC(), recs, pays);
  assert.equal(rowOf(r, '2026-03').state, 'paid'); assert.equal(rowOf(r, '2026-03').bank, true);
  ['2026-04', '2026-05'].forEach((m) => { assert.equal(rowOf(r, m).state, 'paid', m); assert.ok(!rowOf(r, m).late && !rowOf(r, m).advance, m); });
  const no = c.ochAllocate(ACC(), [], pays);
  assert.equal(rowOf(no, '2026-03').late, true, 'без запису залишку — як раніше: запізнення');
});
test('межа за банком не зменшує закрите чеками', () => {
  const recs = [{ kind: 'installment', name: 'ОЧ', month: '2026-03', balance: 11000, monthlyPayment: 1000 }];
  const r = c.ochAllocate(ACC(), recs, [E('a', '2026-01-10', 1000), E('b', '2026-01-31', 1000), E('d', '2026-02-20', 1000)]);
  assert.equal(rowOf(r, '2026-03').state, 'paid'); // три чеки закрили три внески; залишок 11 000 каже «закрито 1» — не відкочуємо
});
// Rev 2.32.600 (OCH-DUE): єдине очікуване значення внеску = ochAllocate.due; явний «Платіж на місяць» договору важливіший за моду старих записів
test('OCH-DUE: договір 1000 → 1350: місяці без власного запису мають due 1350, записи минулих місяців — свої', () => {
  const recs = [{ kind: 'installment', name: 'ОЧ', month: '2026-01', balance: 12000, monthlyPayment: 1000 }, { kind: 'installment', name: 'ОЧ', month: '2026-02', balance: 11000, monthlyPayment: 1000 }];
  const r = c.ochAllocate(ACC({ payment: 1350 }), recs, []);
  assert.equal(rowOf(r, '2026-01').due, 1000); assert.equal(rowOf(r, '2026-02').due, 1000); assert.equal(rowOf(r, '2026-03').due, 1350);
});
test('OCH-DUE: partial — зберігається внесене, залишок = due − paid', () => {
  const r = c.ochAllocate(ACC(), [], [E('a', '2026-01-10', 400)]);
  assert.equal(rowOf(r, '2026-01').state, 'partial'); assert.equal(rowOf(r, '2026-01').due - rowOf(r, '2026-01').paid, 600);
});
// Rev 2.32.602 (OCH-START-WARN): вплив зсуву початку на наявні дані
const c2 = buildSandbox({}, ['ochStartShiftImpact', 'ochExpenseIsMine', 'monthKey']);
test('OCH-START-WARN: перелік платежів і записів залишку, що опиняться поза новим графіком', () => {
  const acc = { name: 'ОЧ', cloudId: 'c1' };
  const exps = [{ id: 'a', date: '2026-01-10', amount: 1000, linkedInstallmentId: 'c1', linkedInstallment: 'ОЧ' }, { id: 'b', date: '2026-03-10', amount: 500, linkedInstallmentId: 'c1', linkedInstallment: 'ОЧ' }, { id: 'x', date: '2026-01-11', amount: 7, linkedInstallment: 'інша' }, { id: 'd', date: '2026-01-12', amount: 9, deletedAt: 'z', linkedInstallmentId: 'c1' }];
  const debts2 = [{ kind: 'installment', name: 'ОЧ', month: '2026-01', balance: 10000 }, { kind: 'installment', name: 'ОЧ', month: '2026-04', balance: 5000 }, { kind: 'card', name: 'ОЧ', month: '2026-01', balance: 1 }];
  assert.deepEqual(J(c2.ochStartShiftImpact(acc, '2026-03-01', exps, debts2)), { payments: 1, paymentsSum: 1000, records: 1 });
  assert.deepEqual(J(c2.ochStartShiftImpact(acc, '2026-01-01', exps, debts2)), { payments: 0, paymentsSum: 0, records: 0 });
});
// Rev 2.32.603 (OCH-REACTIVE)
test('OCH-REACTIVE: прихована ОЧ із боргом → у списку; без боргу чи не прихована → ні', () => {
  const c3 = buildSandbox({ PAIDOFF_THRESHOLD: 0, hiddenFrom: {}, activeExpenses: () => [], activeDebts: () => [] }, ['ochReactivateList', 'installmentPaidOffState', 'installmentStandardPayment', 'installmentChainCalc', 'installmentTypicalPay', 'ochOpeningBalance', 'ochPlannedPaymentsBefore', 'ochMonthIndex', 'isInstallmentPaidOff', 'ppNextMonth', 'ppPad', 'ppAddDays', 'ppDaysInMonth', 'ppClampDate', 'ochResidual']);
  const acc = { name: 'ОЧ', cloudId: 'c1', initialAmount: 3000, termMonths: 3, payment: 1000, firstMonth: '2026-01', dueDay: 5 };
  const pay = (id, d) => ({ id, date: d, amount: 1000, linkedInstallmentId: 'c1', linkedInstallment: 'ОЧ' });
  const hid = { month: '2026-04' };
  const all = [pay('a', '2026-01-05'), pay('b', '2026-02-05'), pay('c', '2026-03-05')];
  assert.deepEqual(J(c3.ochReactivateList([acc], () => hid, all, [])), [], 'погашена — нічого');
  assert.deepEqual(J(c3.ochReactivateList([acc], () => hid, all.slice(0, 2), [])), [{ name: 'ОЧ', balance: 1000 }], 'видалено останній платіж — є борг');
  assert.deepEqual(J(c3.ochReactivateList([acc], () => null, all.slice(0, 2), [])), [], 'не прихована — нічого');
  assert.deepEqual(J(c3.ochReactivateList([acc], () => ({ month: '2026-04', deletedAt: 'x' }), all.slice(0, 2), [])), [], 'приховання знято — нічого');
});
