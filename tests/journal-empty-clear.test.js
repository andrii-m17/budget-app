// Rev 2.32.555 (SEARCH-CLEAR): після пошуку без результатів «×» (чи стерте поле) мусить повернути записи місяця.
// Причина дефекту: порожній стан писав container.innerHTML напряму, а кеш setJournalListHtml (_listHtml) лишався від попереднього списку;
// повернення до того самого списку з keepIfSame вважалось «без змін» і Журнал лишався порожнім.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');

function journal(){
  const els = {
    'journal-list': { innerHTML: '' },
    'journal-search-summary': { textContent: '', classList: { toggle(){} } },
    'journal-month-label': { textContent: '' },
    'journal-date-input': { value: '' },
    'journal-search-input': { value: '', focus(){} },
    'journal-search-category': { value: '' },
    'journal-search-subcategory': { value: '' },
    'journal-search-clear': { classList: { toggle(){} } },
  };
  const recs = [{ id: 'a', name: 'Кава', date: '2026-09-03', amount: 10 }, { id: 'b', name: 'Хліб', date: '2026-09-04', amount: 20 }];
  const ctx = buildSandbox({
    document: { getElementById(id){ return els[id] || null; } },
    journalSearchQuery: '', journalSearchCategory: '', journalSearchSubcategory: '', journalMonth: '2026-09', CATEGORIES: [], SUBCATEGORIES: [], // Rev 2.32.642: фільтри за id
    populateJournalCategoryOptions(){}, updateJournalResetButton(){},
    localDateISO(){ return '2026-09-15'; },
    activeExpenses(){ return recs; },
    recordsForMonth(list){ return list; },
    monthKey(d){ return String(d || '').slice(0, 7); }, expSyncEntries: new Map(), recentlyPulledExpenseState: new Map(), recordKey(k, id){ return k + ':' + id; }, journalChunkGen: 0, journalChunkRest: null, // Rev 2.32.635 (JOURNAL-FAST)
    filterJournalRecords(list, q){ return list.filter(function(r){ return r.name.toLowerCase().indexOf(String(q).trim().toLowerCase()) !== -1; }); },
    compareRecordsForDisplay(){ return 0; },
    monthLabel(){ return 'Вересень 2026'; },
    editingRecordKey: null, editSnapshot: null, // Rev 2.32.568 (EDIT-KEEP): без відкритого редагування перенос правки нічого не робить
    buildRecordGroupsHtml(list){ return '<ul>' + list.map(function(r){ return '<li>' + r.name + '</li>'; }).join('') + '</ul>'; },
  }, ['JOURNAL_CHUNK_MIN', 'JOURNAL_FIRST_ROWS', 'JOURNAL_CHUNK_ROWS', 'writeJournalGroups', 'journalSigOf', 'journalFlushChunks', 'setTextIfChanged', 'isJournalSearchActive', 'writeRecordsListHtml', 'editDraftCapture', 'editDraftRestore', 'setJournalListHtml', 'renderJournalView', 'onJournalSearchChange', 'clearJournalSearchText']);
  return { ctx, els };
}

test('«×» після пошуку без результатів повертає записи місяця', () => {
  const { ctx, els } = journal();
  ctx.renderJournalView();
  assert.match(els['journal-list'].innerHTML, /Кава.*Хліб/);
  els['journal-search-input'].value = 'zzz';
  ctx.onJournalSearchChange();
  assert.match(els['journal-list'].innerHTML, /Нічого не знайдено/);
  ctx.clearJournalSearchText();
  assert.match(els['journal-list'].innerHTML, /Кава.*Хліб/, 'після «×» Журнал знову показує записи');
});

test('стерте вручну поле після порожнього результату теж повертає записи', () => {
  const { ctx, els } = journal();
  els['journal-search-input'].value = 'к'; ctx.onJournalSearchChange();
  assert.match(els['journal-list'].innerHTML, /Кава/);
  els['journal-search-input'].value = 'кзз'; ctx.onJournalSearchChange();
  assert.match(els['journal-list'].innerHTML, /Нічого не знайдено/);
  els['journal-search-input'].value = 'к'; ctx.onJournalSearchChange();
  assert.match(els['journal-list'].innerHTML, /Кава/, 'той самий результат, що до порожнього стану, малюється знову');
});

test('під час набору незмінний список не перебудовується (Rev 2.32.224 лишається)', () => {
  const { ctx, els } = journal();
  els['journal-search-input'].value = 'к'; ctx.onJournalSearchChange();
  let writes = 0; const el = els['journal-list']; let html = el.innerHTML;
  Object.defineProperty(el, 'innerHTML', { get(){ return html; }, set(v){ writes++; html = v; } });
  els['journal-search-input'].value = 'ка'; ctx.onJournalSearchChange();
  assert.equal(writes, 0);
});
