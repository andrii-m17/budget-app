// Rev 2.32.69 — пропозиція приховати погашену ОЧ.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const base = ['ppPad', 'ppNextMonth', 'PAY_MONTHS_GEN', 'isInstallmentPaidOff', 'paidOffHideLabel'];
const c = buildSandbox({}, base);
const R = function(month, balance, monthlyPayment){ return { month: month, balance: balance, monthlyPayment: monthlyPayment }; };
test('isInstallmentPaidOff: залишок 0 у останньому записі', function(){
  assert.equal(c.isInstallmentPaidOff([R('2026-08', 300, 100), R('2026-09', 0, 300)]), true);
  assert.equal(c.isInstallmentPaidOff([R('2026-09', -5, 100)]), true);
});
test('isInstallmentPaidOff: платіж дорівнює (або більший за) попередній залишок', function(){
  assert.equal(c.isInstallmentPaidOff([R('2026-08', 300, 100), R('2026-09', 300, 300)]), true);
  assert.equal(c.isInstallmentPaidOff([R('2026-08', 300, 100), R('2026-09', 200, 350)]), true);
});
test('isInstallmentPaidOff: залишок > 0 і платіж менший — не погашена; без записів — ні; порожній залишок — ні', function(){
  assert.equal(c.isInstallmentPaidOff([R('2026-08', 300, 100), R('2026-09', 200, 100)]), false);
  assert.equal(c.isInstallmentPaidOff([]), false); assert.equal(c.isInstallmentPaidOff(null), false);
  assert.equal(c.isInstallmentPaidOff([R('2026-09', null, undefined)]), false);
  assert.equal(c.isInstallmentPaidOff([R('2026-09', 100, 500)]), false); // немає попереднього залишку — платіж не порівнюється
});
test('записи неупорядковані — береться останній за місяцем', function(){
  assert.equal(c.isInstallmentPaidOff([R('2026-09', 0, 100), R('2026-07', 500, 100)]), true);
  assert.equal(c.isInstallmentPaidOff([R('2026-10', 100, 50), R('2026-09', 0, 100)]), false); // новіший запис із залишком > 0 — не погашена
});
test('installmentPaidOffOffer: приховані й непогашені не пропонуються', function(){
  const mk = function(debts, hidden){ return buildSandbox({ activeDebts: function(){ return debts; }, monthKey2: function(m){ return m; }, isHiddenForMonth: function(n, k, m){ return !!hidden && m >= hidden; } }, base.concat(['installmentPaidOffOffer', 'installmentPaidOffState', 'PAIDOFF_THRESHOLD', 'OCH_OVALS_MAX', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'installmentTypicalPay', 'ochMonthIndex', 'ochPlannedPaymentsBefore', 'ochOpeningBalance', 'installmentChainCalc'])); };
  const paid = [{ kind: 'installment', name: 'A', month: '2026-09', balance: 0, monthlyPayment: 100 }];
  assert.deepEqual(JSON.parse(JSON.stringify(mk(paid).installmentPaidOffOffer('A'))), { from: '2026-10', label: 'жовтня' });
  assert.equal(mk(paid, '2026-10').installmentPaidOffOffer('A'), null); // вже прихована
  assert.equal(mk([{ kind: 'installment', name: 'A', month: '2026-09', balance: 50, monthlyPayment: 10 }]).installmentPaidOffOffer('A'), null);
  assert.equal(mk(paid).installmentPaidOffOffer('Інша'), null);
});
test('Rev 2.32.820 (OCH-CLOSED): замість вікна — тост; нічого не приховується й не зберігається', function(){
  const shown = [];
  const ctx = buildSandbox({ installmentPaidOffOffer: function(){ return { from: '2027-01', label: 'січня' }; }, showTextToast: function(t){ shown.push(t); } }, ['offerHidePaidOffInstallment']);
  assert.equal(ctx.offerHidePaidOffInstallment('Телефон'), true);
  assert.deepEqual(shown, ['ОЧ закрито. З січня вона буде в «Закритих ОЧ»']);
});
test('діалог не з\'являється без пропозиції (залишок > 0 / прихована)', function(){
  const ctx = buildSandbox({ installmentPaidOffOffer: function(){ return null; }, showConfirmModal: function(){ throw new Error('не повинно'); } }, ['offerHidePaidOffInstallment']);
  assert.equal(ctx.offerHidePaidOffInstallment('X'), false);
});
test('охоронні: діалог після збереження лише при нульовому залишку; підпис у рядку ОЧ; той самий механізм у removeInstallmentAccount; кнопка «Не зараз»', function(){
  assert.match(SRC, /if\(!paidBefore && installmentPaidOffNow\(newName\)\) setTimeout\(function\(\)\{ offerHidePaidOffInstallment\(newName\); \}, 350\);/); // Rev 2.32.441 (OCH-CLOSE): перехід «не погашено» -> «погашено», поріг 10 грн
  assert.match(SRC, /<span class="cdr-paidoff">Закрито<\/span>/); // Rev 2.32.820: ховати вручну не треба
  assert.match(SRC, /hideEntityFromMonth\(hideKey\(name,'installment'\), fromMonth, hideKeyLegacy\(name,'installment'\), name\);/);
  assert.match(SRC, /function applyHideInstallmentFrom\(name, fromMonth\)\{\n  hideEntityFromMonth\(hideKey\(name, 'installment'\), fromMonth, hideKeyLegacy\(name, 'installment'\), name\);/);
  assert.ok(!/hideEntityFromMonth\([^)]*\);\s*\/\/ авто/.test(SRC), 'автоматичного приховування немає');
  const offer = SRC.slice(SRC.indexOf('function offerHidePaidOffInstallment'), SRC.indexOf('function removeInstallmentAccount'));
  assert.ok(offer.indexOf('hideEntityFromMonth') === -1, 'тост нічого не ховає: видимість обчислюється');
});
