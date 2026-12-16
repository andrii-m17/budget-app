// Rev 2.32.63 (P1) — «День платежу» картки.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const j = function(v){ return JSON.parse(JSON.stringify(v)); };
const c = buildSandbox({}, ['normalizePaymentDay', 'paymentDayPayload']);
test('normalizePaymentDay: 1…31 — число; порожнє/0/32/нечисло/дріб — null', function(){
  [1, 15, 31, '7', '31'].forEach(function(v){ assert.equal(c.normalizePaymentDay(v), Number(v)); });
  [null, undefined, '', 0, '0', 32, '32', -1, 1.5, 'abc', NaN].forEach(function(v){ assert.equal(c.normalizePaymentDay(v), null, String(v)); });
});
test('paymentDayPayload: значення відоме → payment_day (null для «Не задано»); undefined → поля немає (не затирає Cloud)', function(){
  assert.deepEqual(j(c.paymentDayPayload({ paymentDay: 12 })), { payment_day: 12 });
  assert.deepEqual(j(c.paymentDayPayload({ paymentDay: null })), { payment_day: null });
  assert.deepEqual(j(c.paymentDayPayload({ paymentDay: 40 })), { payment_day: null });
  assert.deepEqual(j(c.paymentDayPayload({})), {}); assert.deepEqual(j(c.paymentDayPayload(null)), {});
});
test('синхронізація: payment_day у двох місцях push (оновлення за id, вставка з клієнтським id) і в select/pull (оновлення, нові рядки)', function(){
  assert.equal((SRC.match(/\.\.\.paymentDayPayload\(acc\)/g) || []).length, 2); // Rev 2.32.244: reconcile за назвою прибрано
  assert.match(SRC, /fetchDeltaRows\(client, '\w+', 'id,name,credit_limit,payment_day,created_at,updated_at,deleted_at'/);
  assert.match(SRC, /\(byCloudId\.paymentDay \?\? null\) !== \(row\.payment_day \?\? null\)/);
  assert.match(SRC, /byCloudId\.paymentDay = row\.payment_day \?\? null;/);
  assert.match(SRC, /bankAccounts\.push\(\{ name: row\.name, creditLimit: row\.credit_limit, paymentDay: row\.payment_day \?\? null,/);
});
test('форма картки: «День платежу» — числове поле поруч із кредитним лімітом (як у ОЧ); порожнє = null; 0/32 блокують збереження; перейменування/ліміт не стирають значення', function(){
  assert.match(SRC, /<label for="cdd-payday">День платежу<\/label>/);
  assert.match(SRC, /<input type="text" inputmode="numeric" class="mono" id="cdd-payday" maxlength="2"/);
  assert.ok(!/<select id="cdd-payday"|pick-box|fillPaydaySelect|updatePaydayVal/.test(SRC), 'випадаючого списку більше немає');
  const rowHtml = SRC.slice(SRC.indexOf('<label for="cdd-limit">') - 80, SRC.indexOf('id="cdd-payday"') + 400);
  assert.match(rowHtml, /<div class="cdd-pair">/); assert.ok(rowHtml.indexOf('cdd-limit') < rowHtml.indexOf('cdd-payday'));
  const save = SRC.slice(SRC.indexOf('async function saveCardDebtDrawerCore'), SRC.indexOf('async function saveCardDebtDrawerCore') + 6200); // Rev 2.32.560: вікно ширше — у функції додано знімок і відкіт SAVE-TERMS
  assert.match(save, /const paydayParsed = rawPayday \? normalizePaymentDay\(rawPayday\) : null;/);
  assert.match(save, /if\(dirtyC\('payday', rawPayday\) && rawPayday && paydayParsed === null\)\{ cddExpandCard\(\); cddFlash\('cdd-payday'\); return; \}/);
  assert.ok(save.indexOf('paydayParsed === null') < save.indexOf('acc.name = newName'), 'перевірка до будь-яких змін');
  assert.ok(save.indexOf('acc.paymentDay = paydayFromInput;') < save.indexOf('acc.updatedAt = new Date().toISOString();'), 'день платежу входить у той самий штамп оновлення');
  assert.match(SRC, /cddEl\('cdd-payday'\)\.value = acc\.paymentDay \|\| '';/);
});
test('резервна копія: поле переноситься (paymentDay входить у відстежувані поля рахунку, відновлення як правка), клавіатурні файли не чіпались', function(){
  assert.match(SRC, /key: 'bankAccounts'[^\n]*fields: \['creditLimit', 'paymentDay'/);
  assert.ok(!/cdd-payday[^\n]*kb-/.test(SRC));
});
