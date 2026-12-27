// OCH-STACK (Rev 2.32.816, B): модель стосу пропущених платежів у шторці ОЧ.
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
const c = buildSandbox({}, ['ochStackModel', 'ochStackDate', 'PAY_MONTHS_GEN']);
const M = (n) => Array.from({ length: n }, (_, i) => ({ month: '2026-0' + (i + 1), date: '2026-0' + (i + 1) + '-21', amount: 1000, k: i + 3, n: 12 }));
test('0 / 1 / 2 / 8 пропущених: заголовок, сума, краї', () => {
  assert.equal(c.ochStackModel([], 'auto', '2026-12-28'), null);
  const view = (n) => { const m = c.ochStackModel(M(n), 'auto', '2026-12-28'); return [m.title, m.sum, m.edges]; };
  assert.equal(JSON.stringify([view(1), view(2), view(8)]), JSON.stringify([['Не внесено', 1000, 0], ['Не внесено · 2', 2000, 1], ['Не внесено · 8', 8000, 2]]));
});
test('«Вношу вручну» — активний лише найстаріший; дата з роком, якщо рік інший', () => {
  assert.equal(c.ochStackModel(M(3), 'manual', '2026-12-28').rows.map((r) => r.active).join(), 'true,false,false');
  assert.equal(c.ochStackModel(M(3), 'auto', '2026-12-28').rows.map((r) => r.active).join(), 'true,true,true');
  assert.equal(c.ochStackModel(M(1), 'auto', '2026-12-28').rows[0].date, '21 січня');
  assert.equal(c.ochStackModel(M(1), 'auto', '2027-01-05').rows[0].date, '21 січня 2026');
});
