// BUG-SUBCAT-PAIR (клас C): підкатегорія визначається парою (категорія, назва), а не лише назвою. Дві «Таксі» в різних категоріях не впливають одна на одну.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const J = v => JSON.parse(JSON.stringify(v));
const TAXI = '🚕 Таксі', TR = '🚗 Транспорт', SH = '🛍️ Покупки';
const mkExpenses = () => { const a = []; for(let i = 0; i < 73; i++) a.push({ id: 'e' + i, category: TR, subcategory: TAXI, amount: 100, date: '2026-11-0' + (1 + i % 9), serverBase: { subcategory: TAXI } }); return a; };
const mkState = () => ({
  categories: [{ name: TR, active: true, cloudId: 'c1' }, { name: SH, active: true, cloudId: 'c2' }],
  subcategories: [{ name: TAXI, category: TR, active: true, cloudId: 's1' }, { name: TAXI, category: SH, active: false, cloudId: 's2' }],
  dictionary: [{ kw: 'uber', cat: TR, sub: TAXI, cloudId: 'w1' }, { kw: 'bolt', cat: SH, sub: TAXI, cloudId: 'w2', deletedAt: 'x', deletedVia: 'subcategory' }],
  expenses: mkExpenses(),
});

test('X1: «Видалити назавжди» для «Таксі» в «Покупках» — лічильник 0, дозволено; у «Транспорті» — 73', () => {
  const g = ex.buildSandbox({}, ['taxonomyUsage', 'purgeTaxonomyPlan', 'taxonomyPlural', 'purgeTaxonomyBlockedText']);
  const st = mkState();
  assert.equal(g.taxonomyUsage({ kind: 'subcategory', name: TAXI, category: SH }, st.expenses), 0);
  assert.equal(g.taxonomyUsage({ kind: 'subcategory', name: TAXI, category: TR }, st.expenses), 73);
  const p = J(g.purgeTaxonomyPlan({ kind: 'subcategory', name: TAXI, category: SH }, st));
  assert.equal(p.usedBy, 0); assert.equal(p.blocked, false); assert.equal(p.cloudId, 's2');
  assert.equal(p.wordCount, 1, 'слова лише своєї категорії');
  const q = J(g.purgeTaxonomyPlan({ kind: 'subcategory', name: TAXI, category: TR }, st));
  assert.equal(q.usedBy, 73);
});

test('X2: перейменування «Таксі» в «Покупках» не змінює витрат «Транспорту», слів і зліпків', () => {
  const state = { expenses: mkExpenses(), SUBCATEGORIES: mkState().subcategories, DICTIONARY: [{ kw: 'uber', cat: TR, sub: TAXI, serverBase: { assignment: TR + '|' + TAXI } }, { kw: 'bolt', cat: SH, sub: TAXI, serverBase: { assignment: SH + '|' + TAXI } }], SUBCATEGORY_PRIORITY: {} };
  const g = ex.buildSandbox(state, ['cascadeTaxonomyRename', 'subPrioKey']);
  const info = g.cascadeTaxonomyRename('subcategory', TAXI, '🚕 Таксі 2', SH);
  assert.equal(info.expenses, 0);
  assert.ok(state.expenses.every(e => e.subcategory === TAXI && e.serverBase.subcategory === TAXI));
  assert.equal(state.DICTIONARY[0].sub, TAXI); assert.equal(state.DICTIONARY[1].sub, '🚕 Таксі 2');
});

test('пріоритет — парою: перейменування не чіпає пріоритет іншої категорії, категорія при перейменуванні переносить пари', () => {
  const P = {}; P[TR + '|' + TAXI] = { label: 'Високий', score: 1 }; P[SH + '|' + TAXI] = { label: 'Низький', score: 0.25 };
  const state = { expenses: [], SUBCATEGORIES: mkState().subcategories, DICTIONARY: [], SUBCATEGORY_PRIORITY: P };
  const g = ex.buildSandbox(state, ['cascadeTaxonomyRename', 'subPrioKey']);
  const info = g.cascadeTaxonomyRename('subcategory', TAXI, 'Лише', SH);
  assert.equal(info.priority, true);
  assert.deepEqual(Object.keys(P).sort(), [SH + '|Лише', TR + '|' + TAXI].sort());
  assert.equal(P[TR + '|' + TAXI].score, 1);
  const g2 = ex.buildSandbox(state, ['cascadeTaxonomyRename', 'subPrioKey']);
  const info2 = g2.cascadeTaxonomyRename('category', SH, '🛒 Крамниці');
  assert.equal(info2.priority, true);
  assert.ok(P['🛒 Крамниці|Лише'] && !P[SH + '|Лише'], 'пара переїхала разом з категорією');
});

test('аналітика: потенціал рахує пару окремо (однакова назва в двох категоріях — два рядки зі своїм пріоритетом)', () => {
  const g = ex.buildSandbox({}, ['savingsPotential', 'subPrioKey', 'subPriorityOf']);
  const P = {}; P[TR + '|' + TAXI] = { label: 'Високий', score: 1 }; P[SH + '|' + TAXI] = { label: 'Низький', score: 0.25 };
  const r = J(g.savingsPotential([{ category: TR, subcategory: TAXI, amount: 100 }, { category: SH, subcategory: TAXI, amount: 400 }], P));
  assert.equal(r.items.length, 2);
  assert.deepEqual(r.items.map(i => [i.sum, i.weighted]).sort((a, b) => a[0] - b[0]), [[100, 100], [400, 100]]);
  const legacy = J(g.savingsPotential([{ category: TR, subcategory: 'Кафе', amount: 10 }], { 'Кафе': { label: 'Середній', score: 0.65 } }));
  assert.equal(legacy.items.length, 1, 'старий ключ-назва лишається запасним');
});

test('відновлення підкатегорії повертає лише слова своєї категорії', async () => {
  const st = mkState();
  st.subcategories[1].active = false; st.categories[1].active = true;
  st.dictionary = [{ kw: 'a', cat: SH, sub: TAXI, deletedAt: 'x', deletedVia: 'subcategory' }, { kw: 'b', cat: TR, sub: TAXI, deletedAt: 'x', deletedVia: 'subcategory' }];
  const g = ex.buildSandbox({ CATEGORIES: st.categories, SUBCATEGORIES: st.subcategories, DICTIONARY: st.dictionary, saveDictionary: async () => ({}), saveSubcategories: async () => ({}), saveDictionaryLocal: async () => ({}), saveSubcategoriesLocal: async () => ({}), pushSubcategoriesPilot(){}, pushDictionaryPilot(){}, reportSaveResult(){}, populateMonths(){}, renderAll(){}, renderStructure(){} }, ['nameKey', 'NAME_TAKEN_MSG', 'trashStructSnap', 'trashStructPushAll', 'trashStructPersist', 'trashStructRollback', 'trashSavesFailed', 'restoreSubcategory', 'restoreCascadedWords']);
  const r = await g.restoreSubcategory(SH, TAXI);
  assert.equal(r.success, true);
  assert.equal(st.dictionary[0].deletedAt, undefined, 'слово цієї категорії повернено');
  assert.equal(st.dictionary[1].deletedAt, 'x', 'слово іншої категорії не чіпаємо');
});

test('кошик: лічильник слів підкатегорії рахує лише слова своєї категорії; каскади синхронізації передають категорію', () => {
  assert.match(SRC, /d\.deletedVia === 'subcategory' && d\.sub === x\.name && d\.cat === x\.category/);
  assert.match(SRC, /cascadeTaxonomyRename\('subcategory', oldNameS, row\.name, parentCat\.name, oldCatS\)/, 'pull підкатегорій');
  assert.match(SRC, /cascadeTaxonomyRename\('subcategory', oldName, rec\.name, rec\.category\)/, 'злиття realtime');
});
