// INC-SAVE-ISO (Rev 2.32.594): знімок збереження доходу береться з аргументів, а не з живих змінних.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const J = (x) => JSON.parse(JSON.stringify(x));
test('incSaveSnapshot: «Очистити» бере джерело, місяць і token з аргументів, суму — порожню; без аргументів — з поточної шторки', () => {
  const els = { 'ind-amount': { value: ' 1 900 ' }, fldinc2: { value: '300' } };
  const c = buildSandbox({ editingIncomeIdx: 1, INCOME_SOURCES: [{ id: 'a' }, { id: 'b' }], selectedMonth: '2026-12', incSheet: { mode: 'add', month: '2026-12', token: 7 }, document: { getElementById: (id) => els[id] || null } }, ['formMonthOf', 'incSaveSnapshot']);
  assert.deepEqual(J(c.incSaveSnapshot({})), { sourceId: 'b', month: '2026-12', raw: '1 900', addRaw: '300', mode: 'add', token: 7, clear: false });
  assert.deepEqual(J(c.incSaveSnapshot({ clear: true, raw: '', sourceId: 'a', month: '2026-11', token: 3 })), { sourceId: 'a', month: '2026-11', raw: '', addRaw: '300', mode: 'add', token: 3, clear: true });
});
test('структура: збереження доходу не використовує спільну заслінку й не читає editingIncomeIdx після await', () => {
  const SRC = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  const core = SRC.slice(SRC.indexOf('async function saveIncomeDrawerCore('), SRC.indexOf('function flashField('));
  assert.ok(!/editingIncomeIdx|actionGateEnter/.test(core), 'ядро працює лише зі знімком');
  const outer = SRC.slice(SRC.indexOf('async function saveIncomeDrawer('), SRC.indexOf('async function saveIncomeDrawerCore('));
  assert.ok(!/actionGateEnter\('saveIncomeDrawer'\)/.test(outer));
});
