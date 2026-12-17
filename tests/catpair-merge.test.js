// Rev 2.32.590 (CATPAIR-MERGE): категорія й підкатегорія зливаються як одне поле (пара); неможлива пара «Дім → Кава» не з'являється.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const J = x => JSON.parse(JSON.stringify(x));
const dom = { key: 'expenses', fields: ['amount', 'category', 'subcategory', 'name'], pairs: [['category', 'subcategory']] };
function sb(extra){
  return buildSandbox(Object.assign({ SUBCATEGORIES: [{ name: 'Кава', category: 'Кафе', active: true }, { name: 'Прибирання', category: 'Дім', active: true }], mdFieldEq: (f, a, b) => (a == null ? '' : a) === (b == null ? '' : b) }, extra || {}), ['mdMerge', 'catPairFix']);
}
const base = { amount: 10, name: 'x', category: 'Кафе', subcategory: 'Кава' };
test('X8: один пристрій змінив категорію, інший підкатегорію → пара не змішується, серверна пара + конфлікт обох полів', () => {
  const c = sb();
  const local = Object.assign({}, base, { subcategory: 'Кава', category: 'Кафе' });
  const mineCat = Object.assign({}, base, { category: 'Дім', subcategory: '' });       // локально: Дім без підкатегорії
  const server = Object.assign({}, base, { subcategory: 'Кава' });                      // сервер: Кафе → Кава (інша підкатегорія не змінена)
  const srv2 = Object.assign({}, base, { category: 'Кафе', subcategory: 'Кава' });
  // локальна зміна лише категорії, серверна лише підкатегорії → різні значення пари: пара з обох боків змінена
  const loc = { amount: 10, name: 'x', category: 'Дім', subcategory: 'Кава' };         // локальна пара = категорія змінена, підкатегорія стара
  const srv = { amount: 10, name: 'x', category: 'Кафе', subcategory: 'Прибирання' };  // серверна: підкатегорія змінена
  const r = c.mdMerge(dom, base, loc, srv);
  assert.deepEqual([r.values.category, r.values.subcategory], ['Кафе', 'Прибирання'], 'береться серверна пара цілком');
  assert.deepEqual(J(r.conflicts.map(x => x.field)).sort(), ['category', 'subcategory']);
  assert.ok(!(r.values.category === 'Дім' && r.values.subcategory === 'Кава'), 'неможлива пара не записується');
});
test('пара змінена лише з одного боку → береться пара з цього боку (локальна лишається, серверна приймається)', () => {
  const c = sb();
  const r1 = c.mdMerge(dom, base, { amount: 10, name: 'x', category: 'Дім', subcategory: 'Прибирання' }, base);
  assert.deepEqual([r1.values.category, r1.values.subcategory], ['Дім', 'Прибирання']); assert.equal(r1.conflicts.length, 0);
  const r2 = c.mdMerge(dom, base, base, { amount: 10, name: 'x', category: 'Дім', subcategory: 'Прибирання' });
  assert.deepEqual([r2.values.category, r2.values.subcategory], ['Дім', 'Прибирання']); assert.equal(r2.conflicts.length, 0);
});
test('контроль: інші поля зливаються як раніше (сума локально, пара з сервера)', () => {
  const c = sb();
  const r = c.mdMerge(dom, base, { amount: 99, name: 'x', category: 'Кафе', subcategory: 'Кава' }, { amount: 10, name: 'x', category: 'Дім', subcategory: 'Прибирання' });
  assert.equal(r.values.amount, 99); assert.deepEqual([r.values.category, r.values.subcategory], ['Дім', 'Прибирання']); assert.equal(r.conflicts.length, 0);
});
test('catPairFix: підкатегорія з іншої категорії очищується; невідома (поза довідником) і порожні лишаються', () => {
  const c = sb();
  assert.deepEqual(J(c.catPairFix('Дім', 'Кава')), { category: 'Дім', subcategory: '', fixed: true });
  assert.deepEqual(J(c.catPairFix('Кафе', 'Кава')), { category: 'Кафе', subcategory: 'Кава', fixed: false });
  assert.deepEqual(J(c.catPairFix('Стара', 'Невідома')), { category: 'Стара', subcategory: 'Невідома', fixed: false });
  assert.deepEqual(J(c.catPairFix('', '')), { category: '', subcategory: '', fixed: false });
});
test('без base: різна пара → серверна пара й конфлікт обох полів з одним pair', () => {
  const c = sb();
  const r = c.mdMerge(dom, null, { amount: 10, name: 'x', category: 'Дім', subcategory: 'Кава' }, { amount: 10, name: 'x', category: 'Кафе', subcategory: 'Кава' });
  assert.deepEqual([r.values.category, r.values.subcategory], ['Кафе', 'Кава']);
  assert.equal(r.conflicts.length, 2); assert.equal(r.conflicts[0].pair, r.conflicts[1].pair);
});
