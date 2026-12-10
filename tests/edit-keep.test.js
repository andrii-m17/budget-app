// Rev 2.32.568 (EDIT-KEEP, C): які поля відкритої панелі редагування переносяться в нову панель після перебудови списку синхронізацією.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');

const ctx = buildSandbox({}, ['editFieldsChanged', 'editDraftChangedFields']);
const base = { name: 'Кава', amount: '1 477', date: '2026-12-10', cat: 'Їжа', sub: '', inst: '' };

test('незмінена форма: переносити нічого', () => {
  assert.deepEqual(Array.from(ctx.editDraftChangedFields(base, Object.assign({}, base))), []);
});
test('змінена назва: лише назва', () => {
  assert.deepEqual(Array.from(ctx.editDraftChangedFields(base, Object.assign({}, base, { name: 'Кава з собою' }))), ['name']);
});
test('сума з іншими пробілами тисяч і назва з пробілом у кінці — не зміна', () => {
  assert.deepEqual(Array.from(ctx.editDraftChangedFields(base, Object.assign({}, base, { amount: '1477', name: 'Кава ' }))), []);
});
test('кілька полів: сума, категорія, ОЧ', () => {
  assert.deepEqual(Array.from(ctx.editDraftChangedFields(base, Object.assign({}, base, { amount: '4 321', cat: 'Дім', inst: 'Телефон' }))), ['amount', 'cat', 'inst']);
});
test('немає знімка чи полів — порожньо', () => {
  assert.deepEqual(Array.from(ctx.editDraftChangedFields(null, base)), []);
  assert.deepEqual(Array.from(ctx.editDraftChangedFields(base, null)), []);
});
