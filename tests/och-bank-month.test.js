// OCH-ANCHOR (Rev 2.32.827, C, гроші; рішення власника): «Залишок за банком» місяця M — борг ДО платежу місяця M, тому закриває лише внески місяців раніше за M.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');

const c = buildSandbox({}, ['ochAllocate']);
const ACC = { name: 'Тест ОЧ', cloudId: 'c1', initialAmount: 15000, termMonths: 10, payment: 1500, dueDay: 10, payMode: 'manual', firstMonth: '2026-05', startDate: '2026-05-01' };
const chk = (month, amount, i) => ({ id: 'e' + month + (i || ''), date: month + '-10', amount: amount || 2000, linkedInstallment: ACC.name, linkedInstallmentId: 'c1', createdAt: month + '-10T0' + (i || 1) + ':00:00Z' });
const all = () => ['05', '06', '07', '08', '09', '10', '11'].map((m) => chk('2026-' + m));
const bal = (month, balance) => ({ name: ACC.name, kind: 'installment', month: month, balance: balance });
const rows = (checks, recs) => c.ochAllocate(ACC, recs || [], checks).rows;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('переплати й залишок за вересень: кожен чек у своєму місяці, грудень не внесено, «наперед» немає', () => {
  const r = rows(all(), [bal('2026-09', 7000)]);
  assert.deepEqual(plain(r.slice(0, 7).map((x) => x.ids)), all().map((e) => [e.id]));
  assert.equal(r[7].month, '2026-12'); assert.notEqual(r[7].state, 'paid');
  assert.equal(r.some((x) => x.advance), false);
});
test('другий чек у листопаді закриває грудень наперед', () => {
  const r = rows(all().concat([chk('2026-11', 2000, 2)]), [bal('2026-09', 7000)]);
  assert.equal(r[7].state, 'paid'); assert.equal(r[7].advance, true);
});
test('залишок 0 (чи в межах порога) закриває всі внески', () => {
  [0, 10].forEach((b) => assert.equal(rows(all().slice(0, 4), [bal('2026-09', b)]).every((x) => x.state === 'paid'), true, 'залишок ' + b));
});
test('без переплат результат той самий, що й без запису залишку', () => {
  const checks = ['05', '06', '07', '08', '09', '10', '11'].map((m) => chk('2026-' + m, 1500));
  const view = (r) => plain(r.map((x) => [x.month, x.state, x.ids]));
  assert.deepEqual(view(rows(checks, [bal('2026-09', 9000)])), view(rows(checks)));
});
test('давній місяць без чека перед залишком банк закриває, навіть коли пізніший уже закрито чеком', () => {
  const acc = Object.assign({}, ACC, { payMode: 'auto', dueDay: 2 });
  const on = (date, i) => Object.assign(chk(date.slice(0, 7), 1500, i), { date: date });
  const checks = [on('2026-06-02'), on('2026-07-02'), on('2026-08-02'), on('2026-08-28', 2)]; // останній — у межах ±5 днів від вересневої дати
  const r = c.ochAllocate(acc, [bal('2026-09', 7500)], checks).rows;
  assert.equal(r[0].month, '2026-05'); assert.equal(r[0].state, 'paid'); assert.equal(r[4].state, 'paid');
  assert.equal(r[5].state === 'paid', false);
});
