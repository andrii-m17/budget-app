// OCH-LAST (Rev 2.32.597, C): графік як у банку. Різниця округлення договору — в останньому внеску, зайвого внеску немає.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['ochResidual', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'ochOvalsModel', 'ochPaymentNumber', 'installmentExpectedPayment', 'OCH_OVALS_MAX']);
const ACC = { initialAmount: 10019, termMonths: 24 }; // std = 417, residual = 11
test('ochResidual: total − std × term; без даних — 0', () => {
  assert.equal(c.ochResidual(ACC), 11);
  assert.equal(c.ochResidual({ initialAmount: 10000, termMonths: 24 }), -8);
  assert.equal(c.ochResidual({ initialAmount: 10000, termMonths: 24, payment: 400 }), 400 * 0 + 10000 - 400 * 24);
  assert.equal(c.ochResidual({ initialAmount: null, termMonths: 24 }), 0);
  assert.equal(c.ochResidual({ initialAmount: 1000 }), 0);
});
test('X1: 10 019 / 24 — 23 внески по 417, 24-й = 428, після нього внесків немає', () => {
  const res = c.ochResidual(ACC); let bal = 10019; const pays = [];
  for(let k = 1; k <= 24; k++){
    const left = c.installmentPaymentsLeft(bal, 417, res), num = c.ochPaymentNumber(24, bal, 417, res), pay = c.installmentPayAmount(417, bal, res);
    assert.equal(num.k, k, 'номер внеску ' + k); assert.equal(left, 25 - k, 'лишилось перед ' + k);
    pays.push(pay); bal -= pay;
  }
  assert.equal(bal, 0); assert.equal(pays[23], 428); assert.ok(pays.slice(0, 23).every((p) => p === 417));
  assert.equal(c.installmentPaymentsLeft(0, 417, res), 0, 'після 24-го внесків немає');
});
test('від\'ємна різниця: останній внесок менший за звичайний (409)', () => {
  const res = c.ochResidual({ initialAmount: 10000, termMonths: 24 }); let bal = 10000;
  for(let k = 1; k <= 23; k++) bal -= c.installmentPayAmount(417, bal, res);
  assert.equal(bal, 409); assert.equal(c.installmentPayAmount(417, bal, res), 409); assert.equal(c.ochPaymentNumber(24, bal, 417, res).k, 24);
});
test('без residual (старі виклики) і ПУМБ-переплата не зливається', () => {
  assert.equal(c.installmentPayAmount(417, 428), 417); // старий виклик без residual — як було
  assert.equal(c.installmentPayAmount(417, 600, 0), 417); // переплата 600 → 417 + 183, без злиття
  assert.equal(c.installmentPayAmount(417, 183, 0), 183);
});
test('installmentExpectedPayment: останній внесок за залишком із residual', () => {
  assert.equal(c.installmentExpectedPayment({ monthPay: null, lastPay: 417, prevBalance: 428, residual: 11 }), 428);
  assert.equal(c.installmentExpectedPayment({ monthPay: null, lastPay: 417, prevBalance: 428 }), 417);
  assert.equal(c.installmentExpectedPayment({ monthPay: null, lastPay: 417, prevBalance: 900, residual: 11 }), 417);
});
test('ochOvalsModel: початок договору 24 з 24, перед останнім — 23 сплачено', () => {
  assert.equal(c.ochOvalsModel(24, 10019, 417, 11).done, 0);
  assert.equal(c.ochOvalsModel(24, 428, 417, 11).done, 23);
  assert.equal(c.ochOvalsModel(24, 0, 417, 11).done, 24);
});
