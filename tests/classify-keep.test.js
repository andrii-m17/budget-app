// Rev 2.32.589 (CLASSIFY-KEEP): тип категорії за назвою — активна категорія першою; вибір форми за id.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
test('getCategoryType: видалена категорія з такою самою назвою не визначає тип активній (Аналітика)', () => {
  const c = buildSandbox({ CATEGORIES: [{ name: 'Дім', type: 'Гнучка', active: false }, { name: 'Дім', type: "Обов'язкова", active: true }, { name: 'Старе', type: 'Гнучка', active: false }] }, ['getCategoryType']);
  assert.equal(c.getCategoryType('Дім'), "Обов'язкова");
  assert.equal(c.getCategoryType('Старе'), 'Гнучка', 'лише видалена — тип лишається (категорія відома)');
  assert.equal(c.getCategoryType('Нема'), null);
});
test('catById/subById знаходять за cloudId або clientId; entIdOf віддає cloudId раніше clientId', () => {
  const c = buildSandbox({ CATEGORIES: [{ name: 'A', cloudId: 'x', clientId: 'y' }, { name: 'B', clientId: 'z' }], SUBCATEGORIES: [{ name: 'S', category: 'A', clientId: 's1' }] }, ['entIdOf', 'catById', 'subById']);
  assert.equal(c.catById('x').name, 'A'); assert.equal(c.catById('y').name, 'A'); assert.equal(c.catById('z').name, 'B'); assert.equal(c.catById('q'), undefined); assert.equal(c.subById('s1').name, 'S');
  assert.equal(c.entIdOf({ cloudId: 'x', clientId: 'y' }), 'x'); assert.equal(c.entIdOf({ clientId: 'z' }), 'z'); assert.equal(c.entIdOf(null), '');
});
