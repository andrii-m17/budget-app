// Rev 2.32.569 (PAY-MONTH-WARN, клас C): платіж ОЧ із «Платежів» за інший місяць, ніж дата у формі, — попередження перед збереженням. Лише синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['PAY_MONTHS_SHORT', 'payDateShort', 'UA_MONTHS', 'payMonthMismatch', 'payMonthTargetDate', 'payMonthWarnText']);

test('payMonthMismatch: лише прив\'язаний платіж із місяцем з «Платежів», що відрізняється від місяця дати', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(c.payMonthMismatch('2026-11', '2026-12-03', true))), { payMonth: '2026-11', dateMonth: '2026-12' });
  assert.equal(c.payMonthMismatch('2026-11', '2026-11-30', true), null, 'той самий місяць');
  assert.equal(c.payMonthMismatch('2026-11', '2026-12-03', false), null, 'прив\'язку знято');
  assert.equal(c.payMonthMismatch(null, '2026-12-03', true), null, 'не з «Платежів» (ручна прив\'язка)');
  assert.equal(c.payMonthMismatch('бла', '2026-12-03', true), null, 'невірний місяць');
  assert.deepEqual(JSON.parse(JSON.stringify(c.payMonthMismatch('2026-12', '2027-01-01', true))), { payMonth: '2026-12', dateMonth: '2027-01' }, 'грудень → січень');
});
test('payMonthTargetDate: дата платежу з «Платежів», інакше останній день місяця платежу', () => {
  assert.equal(c.payMonthTargetDate('2026-11', '2026-11-04'), '2026-11-04');
  assert.equal(c.payMonthTargetDate('2026-11', '2026-12-10'), '2026-11-30', 'дата іншого місяця не підходить');
  assert.equal(c.payMonthTargetDate('2026-11', null), '2026-11-30');
  assert.equal(c.payMonthTargetDate('2028-02', null), '2028-02-29', 'високосний лютий');
  assert.equal(c.payMonthTargetDate('2027-02', null), '2027-02-28');
  assert.equal(c.payMonthTargetDate('2026-12', null), '2026-12-31');
});
test('payMonthWarnText: місяць платежу, дата і місяць зарахування', () => {
  assert.equal(c.payMonthWarnText('2026-11', '2026-12-03'), 'Платіж за листопад із датою 3 гру зарахується в грудень, а листопад лишиться неоплаченим.');
});
