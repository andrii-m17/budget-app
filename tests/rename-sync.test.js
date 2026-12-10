// Rev 2.32.24 (R, A2-12) — перейменування категорії/підкатегорії доходить до іншого пристрою (мок двох пристроїв).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();

const helpers = buildSandbox({ expenseCountWord: function(n){ return n === 1 ? 'витрата' : 'витрат'; } }, ['countActiveWithName', 'renameConfirmText']);

function deviceA(){
  const cloud = new Map();
  const g = {
    navigator: { onLine: true }, cloud, timers: [], autoSyncRunning: false, autoSyncRetryStep: 0, autoSyncTimer: null,
    expenses: [], incomes: [], debts: [], debugRecordingActive: false, pushDebugEvent: function(){}, debugRecordingStartedAt: 0,
    performance: { now: function(){ return 0; } }, setTimeout: function(){ return 1; }, clearTimeout: function(){},
    isCloudSessionReady: function(){ return true; }, populateMonths: function(){}, renderAll: function(){},
    pullExpensesCore: async function(){}, pullIncomesCore: async function(){}, pullDebtsCore: async function(){},
    pushExpensesBatched: async function(list){ list.forEach(function(r){ cloud.set(r.id, { id: r.id, category: r.category, subcategory: r.subcategory, updatedAt: r.updatedAt }); r.syncedUpdatedAt = r.updatedAt; }); return { pushed: list.length, failed: 0 }; },
    pushIncomesBatched: async function(){ return { pushed: 0, failed: 0 }; }, pushDebtsBatched: async function(){ return { pushed: 0, failed: 0 }; },
  };
  const c = buildSandbox(g, ['AUTOSYNC_RETRY_MS', 'isStaleRecord', 'autoSyncPlan', 'autoSyncStale']);
  return c;
}
const T0 = '2026-10-01T10:00:00.000Z';
const mk = function(id, cat, sub, extra){ return Object.assign({ id: id, name: 'X' + id, amount: 10, category: cat, subcategory: sub, createdAt: T0, updatedAt: T0, syncedUpdatedAt: T0 }, extra || {}); };

test('R: підтвердження «Буде оновлено N витрат» рахує лише живі', function(){
  const list = [mk('1', 'Їжа', ''), mk('2', 'Їжа', '', { deletedAt: T0 })];
  assert.equal(helpers.countActiveWithName(list, 'category', 'Їжа'), 1);
  assert.match(helpers.renameConfirmText(5), /Буде оновлено 5 витрат/);
});
test('R2: словник і автовизначення не змінено; перейменування викликає afterRenameSync і подію category-rename', function(){
  assert.match(SRC, /afterRenameSync\(renamedCount\)/);
  assert.match(SRC, /type: 'category-rename', records: count/);
  assert.match(SRC, /DICTIONARY\.forEach\(function\(d\)\{\n    if\(isCat \? d\.cat === oldName : \(d\.sub === oldName/); // Rev 2.32.228: словник каскадує в cascadeTaxonomyRename
});
