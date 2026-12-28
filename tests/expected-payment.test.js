// Rev 2.32.70 — оцінка платежу ОЧ для картки платежів (окрему функцію expectedPaymentForCard прибрано в Rev 2.32.559: з Rev 2.32.396 не вживалась).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const c = buildSandbox({}, ['ppPad', 'ppDaysInMonth', 'ppAddDays', 'ppDayDiff', 'ppNextMonth', 'ppPrevMonth', 'ppClampDate', 'installmentExpectedPayment', 'installmentPaidFull', 'installmentDuePassed', 'OCH_OVALS_MAX', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'installmentTypicalPay', 'ppPad', 'ppNextMonth', 'ochMonthIndex', 'ochPlannedPaymentsBefore', 'ochOpeningBalance', 'installmentChainCalc', 'installmentStartMonth', 'installmentStartMonthFor', 'cardCreatedMonth', 'upcomingPayments', 'findAccountMonthDebt']);
test('upcomingPayments: оцінка ОЧ без запису місяця використовує нову функцію (з «≈»); сума з запису місяця точна', function(){
  const D = function(m, pay, extra){ return Object.assign({ kind: 'installment', name: 'iPhone', month: m, monthlyPayment: pay, balance: 9000 }, extra || {}); };
  const hist = [D('2026-05', 6000), D('2026-06', 6000), D('2026-07', 6000), D('2026-08', 5000), D('2026-09', 5000)];
  const r = JSON.parse(JSON.stringify(c.upcomingPayments({ today: '2026-10-15', horizonDays: 7, installments: [{ name: 'iPhone', dueDay: 17 }], cards: [], debtsByMonth: hist, expenses: [], hidden: {} })));
  assert.equal(r.items[0].amount, 6000, 'Rev 2.32.396 (FIX-PAY): очікуваний платіж — як в «Обліку» (мода всіх попередніх, 6000×3 проти 5000×2), а не «два найновіші»'); assert.equal(r.items[0].estimated, true);
  const r2 = JSON.parse(JSON.stringify(c.upcomingPayments({ today: '2026-10-15', horizonDays: 7, installments: [{ name: 'iPhone', dueDay: 17 }], cards: [], debtsByMonth: hist.concat([D('2026-10', 6000)]), expenses: [], hidden: {} })));
  assert.equal(r2.items[0].amount, 6000); assert.equal(r2.items[0].estimated, false);
});
test('охоронні: typicalMonthlyPayment і розрахунок залишку не змінено; нова функція використовується лише в upcomingPayments', function(){
  const typical = SRC.slice(SRC.indexOf('function typicalMonthlyPayment'), SRC.indexOf('function typicalMonthlyPayment') + 700);
  assert.ok(!/expectedPaymentForCard/.test(typical));
  const est = SRC.slice(SRC.indexOf('function estimateInstallment'), SRC.indexOf('function estimateInstallment') + 1500);
  assert.match(est, /typicalMonthlyPayment\(name, 'installment', month\)/); assert.ok(!/expectedPaymentForCard/.test(est));
  assert.equal((SRC.match(/expectedPaymentForCard\(/g) || []).length, 0, 'Rev 2.32.559: функцію прибрано; upcomingPayments оцінює як «Облік»');
  assert.match(SRC, /const mode = installmentTypicalPay\(debts\.filter/);
});
