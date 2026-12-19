// Rev 2.32.642 (FILTER-ID): фільтри Журналу за id; службовий стан окремо від назви (синтетичні дані).
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const ctx = buildSandbox({}, ['taxIdOf', 'journalResolveFilter', 'journalFilterOptions', 'journalApplyTaxFilter']);
const cats = [{ name: 'Їжа', cloudId: 'c1' }, { name: 'Дім', clientId: 'c2' }, { name: '__none__', cloudId: 'c3' }];
test('resolve: id → назва; перейменування змінює підпис, не значення', () => {
  assert.equal(ctx.journalResolveFilter('c1', cats).name, 'Їжа');
  const renamed = [{ name: 'Харчі', cloudId: 'c1' }];
  assert.equal(ctx.journalResolveFilter('c1', renamed).name, 'Харчі');
});
test('resolve: зникла категорія → missing; n: → назва поза довідником; службовий окремо', () => {
  assert.equal(ctx.journalResolveFilter('zzz', cats).kind, 'missing');
  assert.equal(ctx.journalResolveFilter('n:Стара', cats).name, 'Стара');
  assert.equal(ctx.journalResolveFilter('__none__', cats).kind, 'none');
  assert.equal(ctx.journalResolveFilter('c3', cats).name, '__none__'); // справжня категорія з такою назвою — звичайна
});
test('options: id для довідника, n: для сторонніх, службовий ПЕРШИМ (RETEST-A п.4); активний вибір завжди видно', () => {
  const o = Array.from(ctx.journalFilterOptions(cats, ['Їжа', 'Стороння'], true, 'c2', 'Не визначено')).map(x => x.value);
  assert.ok(o.includes('c1') && o.includes('n:Стороння') && o.includes('c2') && o[0] === '__none__');
});
test('apply: службовий і назва', () => {
  const recs = [{ kind: 'expense', category: 'Їжа' }, { kind: 'expense', category: '' }, { kind: 'expense', category: '__none__' }];
  const none = ctx.journalApplyTaxFilter(recs, { kind: 'none' }, null);
  assert.equal(none.length, 1);
  const real = ctx.journalApplyTaxFilter(recs, { kind: 'name', name: '__none__' }, null);
  assert.equal(real.length, 1); assert.equal(real[0].category, '__none__');
});
