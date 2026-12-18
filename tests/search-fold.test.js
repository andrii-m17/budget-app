// Rev 2.32.633 (SEARCH-FOLD): пошук Журналу й підказки назви порівнюють текст після нормалізації (NFC, регістр, NBSP, апостроф); варіанти однієї назви об'єднуються (синтетичні дані).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['textFoldKey', 'nameUniqKey', 'visibleName', 'filterJournalRecords', 'nameSuggestionsFor', 'NAME_SUGGEST_MIN', 'NAME_SUGGEST_MAX']);
const rec = n => ({ name: n, kind: 'expense', category: '', subcategory: '' });
const names = rs => JSON.parse(JSON.stringify(rs)).map(r => r.name);
test('textFoldKey: NFC, регістр, NBSP і вузькі пробіли, три апострофи', () => {
  assert.equal(c.textFoldKey('КАВА\u00A0Лате'), 'кава лате');
  assert.equal(c.textFoldKey('Їжа'), c.textFoldKey('І\u0308жа'));
  assert.equal(c.textFoldKey('Дев\u2019ятка'), c.textFoldKey("Дев'ятка"));
  assert.equal(c.textFoldKey("Дев\u02BCятка"), c.textFoldKey("Дев'ятка"));
  assert.equal(c.textFoldKey('a\u202Fb\u2009c'), 'a b c');
});
test('X1: пошук Журналу знаходить інше кодування «ї», апостроф, NBSP, регістр', () => {
  const list = [rec('Їжа дому'), rec("Дев'ятка"), rec('Кава\u00A0Лате'), rec('Хліб')];
  assert.deepEqual(names(c.filterJournalRecords(list, 'І\u0308жа', '', '')), ['Їжа дому']);
  assert.deepEqual(names(c.filterJournalRecords(list, 'дев\u2019ят', '', '')), ["Дев'ятка"]);
  assert.deepEqual(names(c.filterJournalRecords(list, 'кава лате', '', '')), ['Кава\u00A0Лате']);
  assert.deepEqual(names(c.filterJournalRecords(list, 'КАВА', '', '')), ['Кава\u00A0Лате']);
});
test('X2: шість написань «Кава Лате» не витісняють «Кава Мока»', () => {
  const map = {};
  ['Кава Лате', 'кава лате', 'КАВА ЛАТЕ', 'Кава\u00A0Лате', 'Кава  Лате', 'Кава Лате '].forEach((n, i) => { map[n] = { count: 5, lastDate: '2026-01-0' + (i + 1), lastCategory: '', lastSubcategory: '' }; });
  map['Кава Мока'] = { count: 2, lastDate: '2026-01-09', lastCategory: '', lastSubcategory: '' };
  const out = JSON.parse(JSON.stringify(c.nameSuggestionsFor(map, 'кава')));
  assert.equal(out.length, 2);
  assert.ok(out.some(n => /Мока/.test(n)));
  assert.ok(out.some(n => c.textFoldKey(n) === 'кава лате'));
});
test('підказки: показується найчастіший варіант написання; точний збіг виключено', () => {
  const map = { 'кава лате': { count: 1, lastDate: '2026-01-01' }, 'Кава Лате': { count: 7, lastDate: '2026-01-02' }, 'Кава': { count: 9, lastDate: '2026-01-03' } };
  const out = JSON.parse(JSON.stringify(c.nameSuggestionsFor(map, 'кава')));
  assert.deepEqual(out, ['Кава Лате']);
});
test('підказки: «ї» у іншому кодуванні й апостроф збігаються', () => {
  const map = { "Дев'ятка": { count: 1, lastDate: '2026-01-01' }, 'Їжа': { count: 1, lastDate: '2026-01-01' } };
  assert.deepEqual(JSON.parse(JSON.stringify(c.nameSuggestionsFor(map, 'дев\u2019я'))), ["Дев'ятка"]);
  assert.deepEqual(JSON.parse(JSON.stringify(c.nameSuggestionsFor(map, 'і\u0308ж'))), ['Їжа']);
});
