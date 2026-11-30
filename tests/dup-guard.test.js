// Rev 2.32.450 (DUP-GUARD, Крок 1, клас C): єдине правило ключа назви, відмова сервера (23505) без повторів, відновлення з копії, імпорт.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
const h = buildSandbox({ isDirty: r => !!r.dirty, isSubcategoryDirty: r => !!r.dirty }, ['nameKey', 'NAME_UNIQ_CONSTRAINT', 'nameTakenError', 'nameTakenMarkHtml', 'planCategoriesPush', 'planSubcategoriesPush']);

test('nameKey: регістр, початкові емодзі/знаки, пробіли; порожній ключ для самих емодзі', () => {
  assert.equal(h.nameKey('  🍔  Їжа  '), 'їжа');
  assert.equal(h.nameKey('ЇЖА'), 'їжа');
  assert.equal(h.nameKey('Моно   Чорна'), 'моно чорна');
  assert.equal(h.nameKey('🍔'), '');
  assert.equal(h.nameKey(null), '');
  assert.equal(h.nameKey('2 Картка'), '2 картка', 'цифра на початку лишається');
});
test('nameTakenError: лише 23505 по індексу назви своєї таблиці; інші 23505 (id, слово) — ні', () => {
  const e = (code, msg) => ({ code, message: msg });
  assert.equal(h.nameTakenError(e('23505', 'duplicate key value violates unique constraint "categories_live_name_uniq"'), 'categories'), true);
  assert.equal(h.nameTakenError(e('23505', 'duplicate key ... "categories_pkey"'), 'categories'), false);
  assert.equal(h.nameTakenError(e('23505', '"subcategories_live_name_uniq"'), 'categories'), false, 'чужа таблиця');
  assert.equal(h.nameTakenError(e('42501', '"categories_live_name_uniq"'), 'categories'), false);
  assert.equal(h.nameTakenError(null, 'categories'), false);
});
test('план push: запис із nameTaken не відправляється, доки його не перейменовано; решта — як було', () => {
  const a = { name: 'A', dirty: true, nameTaken: true }, b = { name: 'B', dirty: true }, c = { name: 'C' };
  assert.deepEqual(h.planCategoriesPush([a, b, c], null).push.map(x => x.name), ['B']);
  assert.deepEqual(h.planSubcategoriesPush([a, b, c], null, {}).push.map(x => x.name), ['B']);
  delete a.nameTaken;
  assert.deepEqual(h.planCategoriesPush([a, b, c], null).push.map(x => x.name), ['A', 'B']);
});
test('мітка «Назва зайнята — перейменуйте» лише на записі з nameTaken', () => {
  assert.match(h.nameTakenMarkHtml({ nameTaken: true }), /Назва зайнята — перейменуйте/);
  assert.equal(h.nameTakenMarkHtml({}), ''); assert.equal(h.nameTakenMarkHtml(null), '');
});
test('джерело: усі чотири push-цикли паркують запис, специфікації мають keyConstraint, перейменування знімає позначку', () => {
  assert.equal((SRC.match(/parkNameTaken\(/g) || []).length >= 6, true);
  for (const t of ['categories', 'subcategories', 'bank_accounts', 'installment_accounts']) assert.match(SRC, new RegExp('keyConstraint: NAME_UNIQ_CONSTRAINT\\.' + t));
  assert.match(SRC, /delete cat\.nameTaken/); assert.match(SRC, /delete sub\.nameTaken/); assert.match(SRC, /delete acc\.nameTaken/);
  assert.match(SRC, /nameKey\(a\.name\)===nameKey\(label\)/, 'імпорт Excel (ОЧ) на тому самому правилі');
});
