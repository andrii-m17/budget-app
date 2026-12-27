// OCH-MONO (Rev 2.32.818, C): збіг операції Monobank з пропущеним платежем ОЧ і пошук дубля. Синтетичні дані.
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['ochMonoMatch', 'ochMonoOpDate', 'monoDupFind', 'monoNetUah', 'kyivParts', 'kyivView', 'ochExpenseIsMine', 'ppPad', 'ppDayDiff', 'ppDaysInMonth', 'ppClampDate', 'ppNextMonth', 'ppPrevMonth']);
const ACC = { name: 'ОЧ', cloudId: 'c1', dueDay: 10 };
const MISSED = [{ month: '2026-10', date: '2026-10-10', amount: 1000 }, { month: '2026-11', date: '2026-11-10', amount: 1000 }];
const op = (id, date, amount, o) => Object.assign({ id, status: 'new', tx_time: date + 'T10:00:00Z', amount_uah: amount }, o || {});
const got = (ops) => { const m = c.ochMonoMatch(MISSED, ops, ACC); return Object.keys(m).map((k) => k + ':' + m[k].id).join(); };
test('запропонована ця ОЧ (сума будь-яка) або без пропозиції й сума ±1 ₴; дата ±3 дні', () => {
  assert.equal(got([op('a', '2026-11-12', 1500, { suggested_installment_id: 'c1' })]), '2026-11:a');
  assert.equal(got([op('b', '2026-10-08', 1001)]), '2026-10:b');
  assert.equal(got([op('c', '2026-11-12', 1002)]), '');
  assert.equal(got([op('d', '2026-11-14', 1000)]), '');
  assert.equal(got([op('e', '2026-11-10', 1000, { suggested_installment_id: 'c2' })]), '');
  assert.equal(got([op('f', '2026-11-10', 1000, { status: 'added' })]), '');
});
test('неоднозначно → збігу немає; одна операція — один платіж', () => {
  assert.equal(got([op('a', '2026-11-09', 1000), op('b', '2026-11-11', 1000)]), '');
  assert.equal(got([op('a', '2026-10-11', 1000), op('b', '2026-11-11', 1000)]), '2026-10:a,2026-11:b');
});
test('дубль: прив\'язана витрата в межах ±15 днів від дати внеску', () => {
  const e = (date, o) => Object.assign({ date, linkedInstallment: 'ОЧ', linkedInstallmentId: 'c1' }, o || {});
  const o = op('a', '2026-11-12', 1000);
  assert.equal(c.monoDupFind(o, ACC, [e('2026-10-28')]), '2026-10-28');
  assert.equal(c.monoDupFind(o, ACC, [e('2026-10-10'), e('2026-12-10')]), null);
  assert.equal(c.monoDupFind(o, ACC, [e('2026-11-10', { deletedAt: '2026-11-11' }), e('2026-11-10', { linkedInstallmentId: 'c2' })]), null);
  assert.equal(c.monoDupFind(o, null, [e('2026-11-10')]), null);
});
