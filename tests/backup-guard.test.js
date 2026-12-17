'use strict';
// Rev 2.32.619 (JSON-GUARD): перевірка файлу копії до відновлення.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const G = { LS_KEY_EXP: 'e', LS_KEY_INC: 'i', LS_KEY_DEBT: 'd', LS_KEY_BANKS: 'b', LS_KEY_INSTALLMENTS: 'n', LS_KEY_HIDDEN: 'h', LS_KEY_CATEGORIES: 'c', LS_KEY_SUBCATEGORIES: 's', LS_KEY_SUBCATEGORY_PRIORITY: 'p', LS_KEY_DICTIONARY: 'dc', LS_KEY_IGNORED_DIVERGENCES: 'ig', LS_KEY_SCHEMA_VERSION: 'sv', SCHEMA_VERSION: 1 };
const ctx = buildSandbox(G, ['BACKUP_SECTION_LABELS', 'backupGuard']);
const g = (p) => JSON.parse(JSON.stringify(ctx.backupGuard(p)));
test('X8: новіша schemaVersion — блок, без відновлення', () => {
  const r = g({ schemaVersion: 2, data: { e: '[]' } });
  assert.match(r.block, /новішої версії застосунку/); assert.match(r.block, /Оновіть застосунок/);
});
test('X8: порожні data — «У файлі немає даних»', () => {
  assert.match(g({ data: {} }).block, /немає даних/); assert.match(g({}).block, /немає даних/);
  
});
test('X8: пошкоджена секція витрат пропускається з назвою, решта лишається', () => {
  const r = g({ schemaVersion: 1, data: { e: '{не json', i: '[{"id":"1"}]', d: '"рядок"' } });
  assert.equal(r.block, null); assert.deepEqual(r.bad.sort(), ['борги', 'витрати'].sort());
  assert.equal(r.cleanData.e, null); assert.equal(r.cleanData.d, null); assert.equal(r.cleanData.i, '[{"id":"1"}]');
});
test('справний файл — без блоку й без пошкоджених секцій', () => {
  const r = g({ schemaVersion: 1, data: { e: '[{"id":"a"}]', c: '[]', dc: '{}' } });
  assert.equal(r.block, null); assert.deepEqual(r.bad, []);
});
test('рев\'ю п.5–6: більша з двох версій; словник-число — пошкоджена секція', () => {
  assert.match(g({ schemaVersion: 1, data: { e: '[]', sv: '5' } }).block, /новішої версії/);
  const r = g({ schemaVersion: 1, data: { e: '[]', dc: '5' } });
  assert.deepEqual(r.bad, ['словник']);
});
test('правка чату: копія лише з налаштуваннями не блокується (settingsOnly); зовсім порожня — блок', () => {
  const r = g({ schemaVersion: 1, data: { sv: '1' } });
  assert.equal(r.block, null); assert.equal(r.settingsOnly, true);
  assert.match(g({ data: {} }).block, /немає даних/);
});
