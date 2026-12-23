// Rev 2.32.553 (SAVE-KEEP, клас C): запис, не збережений ні на пристрої, ні в хмарі, не губиться — форма лишається заповненою, пам'ять повертається до збереженого стану, повтор можливий.
// Сценарій зі звіту власника: офлайн + переповнене сховище (QuotaExceededError) → раніше форма очищалась, витрата жила лише в пам'яті й зникала після перезапуску.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();

const HELPERS = ['SAVE_KEEP_CLOUD_MS', 'ADD_EXPENSE_RETRY', 'recInCloud', 'saveRecordSafely', 'saveKeepSnapshot', 'saveKeepRollback', 'saveKeepLate', 'saveKeepNotice', 'EXPENSE_FORM_EDITS', 'expenseFormMark', 'expenseFormKept', 'ADD_EXPENSE_PENDING', 'expensePendingNotice', 'RETRY_PENDING_AGAIN', 'retryPendingExpenses'].filter(function(n){ return SRC.indexOf(n) !== -1; });
const quotaFail = function(){ const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; return { success: false, error: e.message }; };

function addSandbox(o){
  const fields = { expfielda7: { value: 'Кава' }, 'f-amount': { value: '50' }, 'f-date': { value: '2026-10-10' }, 'f-category': { value: 'Тест Кат' }, 'f-subcategory': { value: '' } };
  const log = { resets: 0, toasts: [], pushes: [], banner: [], saved: [] };
  let n = 0;
  const ctx = buildSandbox({
    actionGateState: {}, debugRecordingActive: false, document: { getElementById: function(id){ return fields[id]; } },
    expenses: [], installmentAccounts: [], confirmedInstallmentLinkIdx: -1, confirmedInstallmentLinkRef: null, installmentLinkLostName: '', cloudSession: { user: { id: 'user-A' } },
    readPositiveAmount: function(el){ return parseFloat(el.value); }, autocategorize: function(){ return null; },
    generateUUID: function(){ n++; return 'id-' + n; }, localDateISO: function(){ return '2026-10-10'; },
    reportSaveResult: function(r){ log.banner.push(r && r.success === false ? 'show' : 'hide'); return r; },
    showStorageErrorBanner: function(){ log.banner.push('show'); }, hideStorageErrorBanner: function(){ log.banner.push('hide'); },
    saveExpenses: function(){ const r = o.local(); if(r.success) log.saved.push(JSON.stringify(ctx.expenses)); return Promise.resolve(r); },
    pushExpenseRecordPilot: function(rec){ log.pushes.push(rec.id); return o.push(rec); },
    resetExpenseForm: function(){ log.resets++; }, populateMonths: function(){}, renderAll: function(){}, flashField: function(){},
    draftUndoInvalidate: function(){}, installmentPaidOffNow: function(){ return true; }, offerPaidOffOnTransition: function(){},
    showToast: function(t){ log.toasts.push(t); }, recErr: function(){},
    idbWithTimeout: function(p){ return p; },
  }, ['ACTION_GATE_HOLD_MS', 'accountNameKey', 'stripLeadingEmoji', 'ochLinkFindIdx', 'rememberInstallmentLink', 'resolveInstallmentLink', 'installmentLinkLostNotice', 'actionGateEnter', 'actionGateLeave', 'addExpense', 'addExpenseCore', 'localAuthorId', 'debugAddResult'].concat(HELPERS));
  return { ctx, log, fields };
}
const offline = function(){ return Promise.resolve({ success: false, error: 'TypeError: Failed to fetch' }); };
const online = function(rec){ rec.syncedUpdatedAt = rec.updatedAt; return Promise.resolve({ success: true }); };

test('офлайн + переповнене сховище: форма не очищається, витрати немає в пам\'яті (як і після перезапуску), показано помилку', async function(){
  const { ctx, log } = addSandbox({ local: quotaFail, push: offline });
  await ctx.addExpense();
  assert.equal(log.resets, 0, 'форма лишилась заповненою');
  assert.equal(ctx.expenses.length, 0, 'у пам\'яті немає «примарної» витрати, якої немає ніде');
  assert.ok(log.toasts.some(function(t){ return t.kind === 'error' && /не збережено/i.test(t.title); }), 'зрозуміла помилка');
});
test('повтор після появи місця: та сама витрата (той самий id) зберігається, форма очищається', async function(){
  const st = { local: quotaFail, push: offline };
  const { ctx, log } = addSandbox({ local: function(){ return st.local(); }, push: function(r){ return st.push(r); } });
  await ctx.addExpense();
  st.local = function(){ return { success: true }; };
  await ctx.addExpense();
  assert.equal(log.resets, 1);
  assert.equal(ctx.expenses.length, 1);
  assert.equal(ctx.expenses[0].id, 'id-1', 'повтор не плодить дублів у хмарі: той самий id');
  assert.equal(JSON.parse(log.saved[0])[0].id, 'id-1', 'збережено на пристрої');
});
test('переповнене сховище, але хмара на зв\'язку: витрата в хмарі — форма очищається, запис лишається', async function(){
  const { ctx, log } = addSandbox({ local: quotaFail, push: online });
  await ctx.addExpense();
  assert.equal(log.resets, 1);
  assert.equal(ctx.expenses.length, 1);
  assert.ok(!log.toasts.some(function(t){ return t.kind === 'error'; }));
});
test('звичайний шлях (місце є, офлайн): як раніше — зберегли на пристрої, форма очищена, push не чекаємо', async function(){
  const { ctx, log } = addSandbox({ local: function(){ return { success: true }; }, push: function(){ return new Promise(function(){}); } });
  await ctx.addExpense();
  assert.equal(log.resets, 1);
  assert.equal(ctx.expenses.length, 1);
});
test('без хмарної сесії і без місця: не очищаємо (хмара «успіх» без запиту не вважається збереженням)', async function(){
  const { ctx, log } = addSandbox({ local: quotaFail, push: function(){ return Promise.resolve({ success: true }); } });
  await ctx.addExpense();
  assert.equal(log.resets, 0);
  assert.equal(ctx.expenses.length, 0);
});
test('Rev 2.32.624 (STABLE-ID): правка суми після невдачі лишає той самий id наміру (повтор — upsert, не новий запис)', async function(){
  const st = { local: quotaFail };
  const { ctx, fields } = addSandbox({ local: function(){ return st.local(); }, push: offline });
  await ctx.addExpense();
  fields['f-amount'].value = '70';
  st.local = function(){ return { success: true }; };
  await ctx.addExpense();
  assert.equal(ctx.expenses.length, 1);
  assert.equal(ctx.expenses[0].id, 'id-1');
});

function helpersCtx(extra, names){
  return buildSandbox(Object.assign({ reportSaveResult: function(r){ return r; }, hideStorageErrorBanner: function(){}, showToast: function(){}, recErr: function(){}, idbWithTimeout: function(p){ return p; } }, extra), HELPERS.concat(names || []));
}
test('saveRecordSafely: localStorage-шлях кидає QuotaExceededError — це «не збережено на пристрої», а не виняток', async function(){
  const c = helpersCtx({});
  const r = await c.saveRecordSafely(function(){ const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }, function(){ return Promise.resolve({ success: false }); }, { id: 'a', updatedAt: 't' });
  assert.equal(r, 'none');
});
test('saveRecordSafely: push, що зависає, обмежено межею часу (не тримає кнопку назавжди)', async function(){
  const c = helpersCtx({ idbWithTimeout: function(p, ms){ assert.equal(ms, 15000); return Promise.reject(new Error('timeout')); } });
  const r = await c.saveRecordSafely(function(){ return Promise.resolve({ success: false, error: 'quota' }); }, function(){ return new Promise(function(){}); }, { id: 'a', updatedAt: 't' });
  assert.equal(r, 'none');
});
test('saveKeepRollback: правка повертається до знімка (зайві поля прибрано), новий запис прибирається зі списку', function(){
  const c = helpersCtx({});
  const rec = { id: 'a', amount: 100, updatedAt: 't1' };
  const snap = c.saveKeepSnapshot(rec);
  rec.amount = 150; rec.updatedAt = 't2'; rec.editedAt = 't2';
  c.saveKeepRollback([rec], rec, snap);
  assert.deepEqual(JSON.parse(JSON.stringify(rec)), { id: 'a', amount: 100, updatedAt: 't1' });
  const fresh = { id: 'b' }, list = [fresh, rec];
  c.saveKeepRollback(list, fresh, null);
  assert.deepEqual(list.map(function(x){ return x.id; }), ['a']);
});
test('редагування витрати: не збережено ніде — значення в пам\'яті повертаються, редагування лишається відкритим', async function(){
  const els = { 'edtfielda1-e1': { value: 'Кава' }, 'edit-amount-e1': { value: '150' }, 'edit-date-e1': { value: '2026-10-10' }, 'edit-cat-e1': { value: 'К' }, 'edit-sub-e1': { value: '' } };
  const c = helpersCtx({ expenses: [{ id: 'e1', name: 'Кава', amount: 100, date: '2026-10-10', category: 'К', subcategory: '', updatedAt: '2026-10-10T00:00:00.000Z' }],
    document: { getElementById: function(id){ return els[id] || null; } }, flashField: function(){}, readPositiveAmount: function(el){ return Number(el.value); },
    saveExpenses: function(){ return Promise.resolve(quotaFail()); }, pushExpenseRecordPilot: offline, editingRecordKey: 'x', populateMonths: function(){}, renderAll: function(){} },
    ['expenseEditChanged', 'saveRecordEditCore', 'readEditFields', 'editFieldsChanged', 'saveKeepNewerNotice']);
  assert.equal(await c.saveRecordEditCore('e1'), false);
  assert.equal(c.expenses[0].amount, 100);
  assert.equal(c.expenses[0].editedAt, undefined);
  assert.equal(c.editingRecordKey, 'x', 'рядок лишається в редагуванні');
});
test('дохід: не збережено ніде — новий запис прибрано, шторка не закрита; є місце — закрита', async function(){
  for(const ok of [false, true]){
    let closed = 0;
    const c = helpersCtx({ INCOME_SOURCES: [{ id: 'salary_1' }], editingIncomeIdx: 0, selectedMonth: '2026-10', incomes: [], incSheet: { mode: 'add', token: 1, month: '2026-10' },
      document: { getElementById: function(){ return { value: '1000' }; } }, normalizeAmount: function(){ return { ok: true }; }, parseAmount: function(v){ return Number(v); },
      sameIncomeSource: function(a, b){ return a === b; }, monthKey: function(d){ return d.slice(0, 7); }, generateUUID: function(){ return 'i1'; },
      saveIncomes: function(){ return Promise.resolve(ok ? { success: true } : quotaFail()); }, pushIncomeRecordPilot: offline,
      closeIncomeEditor: function(){ closed++; }, renderAll: function(){}, showTextToast: function(){}, flashField: function(){}, actionGateState: {} }, ['formMonthOf', 'amountFieldIssue', 'saveIncomeDrawer', 'saveIncomeDrawerCore', 'incSaveSnapshot', 'ACTION_GATE_HOLD_MS', 'actionGateEnter', 'actionGateLeave']);
    await c.saveIncomeDrawer();
    assert.equal(closed, ok ? 1 : 0);
    assert.equal(c.incomes.length, ok ? 1 : 0);
  }
});
test('борги картки й ОЧ: залишок місяця йде через saveRecordSafely з відкотом (шторка не закривається при «none»)', function(){
  for(const fn of ['saveCardDebtDrawer', 'saveInstallmentDrawer']){
    const i = SRC.indexOf('async function ' + fn + 'Core('), code = SRC.slice(i, SRC.indexOf('\n}\n', i));
    assert.match(code, /saveRecordSafely\(saveDebts, pushDebtRecordPilot, pushedRecord, debts, keepSnap\) === 'none'\)\{[\s\S]*?saveKeepNotice\([^)]*\);\s*return;/, fn);
    assert.match(SRC, new RegExp('async function ' + fn + '\\(confirmedDup\\)\\{[^\\n]*\\n  if\\(!actionGateEnter\\(\'' + fn + '\'\\)\\) return;'), fn + ': другий натиск під час очікування не виконується');
    assert.ok(!/pushDebtRecordPilot\(pushedRecord\);/.test(code), fn + ': немає push «у фоні» повз перевірку');
  }
});

test('дохід: другий натиск «Зберегти», поки перший чекає хмару, не виконується (рев\'ю Р1)', async function(){
  let release; const pending = new Promise(function(r){ release = r; });
  let closed = 0;
  const c = helpersCtx({ INCOME_SOURCES: [{ id: 'salary_1' }], editingIncomeIdx: 0, selectedMonth: '2026-10', incomes: [], incSheet: { mode: 'add', token: 1, month: '2026-10' },
    document: { getElementById: function(){ return { value: '1000' }; } }, normalizeAmount: function(){ return { ok: true }; }, parseAmount: function(v){ return Number(v); },
    sameIncomeSource: function(a, b){ return a === b; }, monthKey: function(d){ return d.slice(0, 7); }, generateUUID: function(){ return 'i1'; },
    saveIncomes: function(){ return Promise.resolve(quotaFail()); }, pushIncomeRecordPilot: function(){ return pending.then(function(){ return { success: false }; }); },
    closeIncomeEditor: function(){ closed++; }, renderAll: function(){}, showTextToast: function(){}, flashField: function(){}, actionGateState: {} },
    ['formMonthOf', 'amountFieldIssue', 'saveIncomeDrawer', 'saveIncomeDrawerCore', 'incSaveSnapshot', 'ACTION_GATE_HOLD_MS', 'actionGateEnter', 'actionGateLeave']);
  const first = c.saveIncomeDrawer();
  await new Promise(function(r){ setTimeout(r, 5); });
  await c.saveIncomeDrawer();
  assert.equal(closed, 0, 'другий натиск не закрив шторку тостом «Збережено»');
  release(); await first;
  assert.equal(c.incomes.length, 0);
  assert.equal(closed, 0);
});
test('пізня відповідь хмари (після межі часу): витрата повертається в пам\'ять із надісланими значеннями й позначкою «у хмарі» (рев\'ю Р2)', async function(){
  let release; const gate = new Promise(function(r){ release = r; });
  const list = []; const saves = []; const toasts = [];
  const c = helpersCtx({ idbWithTimeout: function(){ return Promise.reject(new Error('timeout')); }, showToast: function(t){ toasts.push(t); }, populateMonths: function(){}, renderAll: function(){} });
  const rec = { id: 'n1', amount: 50, updatedAt: 't1', localRev: 1 };
  list.unshift(rec);
  const push = function(r){ return gate.then(function(){ r.syncedUpdatedAt = r.updatedAt; r.serverUpdatedAt = 's1'; r.syncedRev = r.localRev; return { success: true }; }); };
  const res = await c.saveRecordSafely(function(){ return Promise.resolve(quotaFail()); }, push, rec, list, null);
  assert.equal(res, 'none'); assert.equal(list.length, 0);
  release(); await gate; await new Promise(function(r){ setTimeout(r, 5); });
  assert.equal(list.length, 1); assert.equal(list[0].amount, 50);
  assert.equal(list[0].syncedUpdatedAt, 't1'); assert.equal(list[0].serverUpdatedAt, 's1');
  assert.ok(toasts.some(function(t){ return t.kind === 'success'; }));
});
test('пізня відповідь для правки: у пам\'яті надіслані значення, а не відкочені «чисті» старі (рев\'ю Р2)', async function(){
  let release; const gate = new Promise(function(r){ release = r; });
  const c = helpersCtx({ idbWithTimeout: function(){ return Promise.reject(new Error('timeout')); }, populateMonths: function(){}, renderAll: function(){} });
  const rec = { id: 'e1', amount: 100, updatedAt: 't0', syncedUpdatedAt: 't0', localRev: 1, syncedRev: 1, serverUpdatedAt: 's0' };
  const list = [rec]; const snap = c.saveKeepSnapshot(rec);
  rec.amount = 150; rec.updatedAt = 't1'; rec.localRev = 2;
  const push = function(r){ const sentAt = r.updatedAt, rev = r.localRev; return gate.then(function(){ r.syncedUpdatedAt = sentAt; r.serverUpdatedAt = 's1'; if(r.localRev === rev) r.syncedRev = rev; return { success: true }; }); };
  assert.equal(await c.saveRecordSafely(function(){ return Promise.resolve(quotaFail()); }, push, rec, list, snap), 'none');
  assert.equal(rec.amount, 100);
  release(); await gate; await new Promise(function(r){ setTimeout(r, 5); });
  assert.equal(rec.amount, 150); assert.equal(rec.updatedAt, 't1'); assert.equal(rec.syncedUpdatedAt, 't1');
  assert.equal(rec.localRev, 2); assert.equal(rec.syncedRev, 2, 'запис чистий саме з новими значеннями');
  assert.equal(rec.serverUpdatedAt, 's1');
});
test('пізня невдача: нічого не повертається', async function(){
  let release; const gate = new Promise(function(r){ release = r; });
  const c = helpersCtx({ idbWithTimeout: function(){ return Promise.reject(new Error('timeout')); }, populateMonths: function(){}, renderAll: function(){} });
  const rec = { id: 'n2', updatedAt: 't1' }; const list = [rec];
  await c.saveRecordSafely(function(){ return Promise.resolve(quotaFail()); }, function(){ return gate.then(function(){ return { success: false }; }); }, rec, list, null);
  release(); await gate; await new Promise(function(r){ setTimeout(r, 5); });
  assert.equal(list.length, 0);
});
