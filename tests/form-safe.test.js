// FORM-SAFE (Rev 2.32.591–593): чисті допоміжні функції; спершу червоні.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const J = (x) => JSON.parse(JSON.stringify(x));

// --- 591 DATE-KEEP
test('draftDateOnlyKeep: ручна дата без назви й суми живе лише до кінця того ж дня; без прапорця — ні', () => {
  const c = buildSandbox({ kyivTodayISO: (d) => (d || new Date()).toISOString().slice(0, 10) }, ['draftDateOnlyKeep']);
  const now = new Date('2026-12-17T10:00:00Z');
  assert.equal(c.draftDateOnlyKeep({ date: '2026-12-14', dateManual: true, savedAt: Date.parse('2026-12-17T08:00:00Z') }, now), true);
  assert.equal(c.draftDateOnlyKeep({ date: '2026-12-14', dateManual: true, savedAt: Date.parse('2026-12-16T22:00:00Z') }, now), false, 'вчорашня');
  assert.equal(c.draftDateOnlyKeep({ date: '2026-12-14', dateManual: false, savedAt: now.getTime() }, now), false);
  assert.equal(c.draftDateOnlyKeep({ date: '', dateManual: true, savedAt: now.getTime() }, now), false);
  assert.equal(c.draftDateOnlyKeep(null, now), false);
});

// --- 592 KEYS-TOAST
test('toastHasAction: кнопка «Повернути» або actions[]', () => {
  const c = buildSandbox({}, ['toastHasAction']);
  assert.equal(c.toastHasAction({ actionLabel: 'Повернути' }), true);
  assert.equal(c.toastHasAction({ actions: [{ label: 'x' }] }), true);
  assert.equal(c.toastHasAction({ title: 'Текст' }), false);
  assert.equal(c.toastHasAction({ actions: [] }), false);
  assert.equal(c.toastHasAction(null), false);
});
test('expenseEnterSaves: SELECT, набір тексту (composing/229) і поле дати не зберігають; суми й назви зберігають', () => {
  const c = buildSandbox({}, ['expenseEnterSaves']);
  const ev = (o) => Object.assign({ key: 'Enter', isComposing: false, keyCode: 13, target: { tagName: 'INPUT', id: 'f-amount', type: 'text' } }, o);
  assert.equal(c.expenseEnterSaves(ev({})), true);
  assert.equal(c.expenseEnterSaves(ev({ target: { tagName: 'SELECT', id: 'f-category' } })), false);
  assert.equal(c.expenseEnterSaves(ev({ isComposing: true })), false);
  assert.equal(c.expenseEnterSaves(ev({ keyCode: 229 })), false);
  assert.equal(c.expenseEnterSaves(ev({ target: { tagName: 'INPUT', id: 'f-date', type: 'date' } })), false);
  assert.equal(c.expenseEnterSaves(ev({ key: 'a' })), false);
});

// --- 593 NAME-NORM
test('visibleName: нульова ширина, керувальні й пробіли → порожньо; видимий текст лишається', () => {
  const c = buildSandbox({}, ['visibleName']);
  assert.equal(c.visibleName('​'), ''); assert.equal(c.visibleName(' ﻿‍ \t'), ''); assert.equal(c.visibleName('\u0007'), '');
  assert.equal(c.visibleName('  Кава​ '), 'Кава');
});
test('nameUniqKey: NFC, регістр, апострофи, невидимі — однаковий ключ; nameKey не змінено', () => {
  const c = buildSandbox({}, ['nameKey', 'visibleName', 'nameUniqKey']);
  assert.equal(c.nameUniqKey('Кафе їжа'), c.nameUniqKey('КАФЕ ЇЖА'));
  assert.equal(c.nameUniqKey('Їжа'), c.nameUniqKey('Їжа'), 'два кодування «ї»');
  assert.equal(c.nameUniqKey("П'ятірочка"), c.nameUniqKey('П’ятірочка'));
  assert.equal(c.nameUniqKey('Ка​ва'), c.nameUniqKey('Кава'));
  assert.equal(c.nameKey('​Кава'), 'кава', 'поведінка nameKey для збережених даних лишається');
  assert.notEqual(c.nameKey('Їжа'), c.nameKey('Їжа'), 'nameKey не нормалізує (зіставлення збережених даних не чіпаємо)');
});
test('entityNameCheck: дубль з іншим «ї»/регістром відхиляється, повідомлення називає наявну назву; невидима назва — порожня', () => {
  const c = buildSandbox({ CATEGORIES: [{ name: 'Їжа', active: true }], SUBCATEGORIES: [], bankAccounts: [], installmentAccounts: [] }, ['nameKey', 'visibleName', 'nameUniqKey', 'entityNameCheck', 'NAME_TAKEN_MSG', 'NAME_EMPTY_MSG']);
  const r = J(c.entityNameCheck('category', 'їжа')); assert.equal(r.ok, false); assert.equal(r.reason, 'taken'); assert.match(r.message, /Їжа/);
  const e = J(c.entityNameCheck('category', '​')); assert.equal(e.ok, false); assert.equal(e.reason, 'empty');
  assert.equal(c.entityNameCheck('category', 'Транспорт').ok, true);
});
test('dictWordTaken: слово словника в іншому регістрі/кодуванні вважається дублем; видалене — ні', () => {
  const c = buildSandbox({ DICTIONARY: [{ kw: 'кава', cat: 'A' }, { kw: 'піца', cat: 'A', deletedAt: 'x' }] }, ['nameKey', 'visibleName', 'nameUniqKey', 'dictWordTaken']);
  assert.equal(J(c.dictWordTaken('КАВА')).cat, 'A'); assert.equal(c.dictWordTaken('піца'), null);
});
