// Rev 2.32.646 (YEAR-4): рік дати 2000–2100; monthKey не зливає некоректні роки (синтетичні дані).
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const ctx = buildSandbox({}, ['dateYearOk', 'monthKey']);
test('dateYearOk: межі 2000–2100, п\'ятизначний рік, сміття після дати', () => {
  assert.equal(ctx.dateYearOk('1999-12-31'), false);
  assert.equal(ctx.dateYearOk('2000-01-01'), true);
  assert.equal(ctx.dateYearOk('2100-12-31'), true);
  assert.equal(ctx.dateYearOk('2101-01-01'), false);
  assert.equal(ctx.dateYearOk('20270-01-05'), false);
  assert.equal(ctx.dateYearOk('2026-01-05xyz'), false);
  assert.equal(ctx.dateYearOk('2026-01-05T10:00:00Z'), true);
  assert.equal(ctx.dateYearOk(''), false);
});
test('monthKey: коректний рік → YYYY-MM; некоректний → порожньо (місяці не зливаються)', () => {
  assert.equal(ctx.monthKey('2026-05-17'), '2026-05');
  assert.equal(ctx.monthKey('2026-05'), '2026-05');
  assert.equal(ctx.monthKey('20270-01-05'), '');
  assert.equal(ctx.monthKey('1999-01-01'), '');
  assert.equal(ctx.monthKey(''), '');
  assert.equal(ctx.monthKey(undefined), '');
});
