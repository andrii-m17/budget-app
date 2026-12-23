// Rev 2.32.564 (PAY-LINK-ID, клас C): платіж ОЧ прив'язується саме до тієї ОЧ, з якої його почали, а не до позиції в списку.
// Сценарій зі звіту власника (2.32.560–561): «Оплатити» для 2-ї ОЧ з трьох → на іншому пристрої видалено 1-шу → синхронізація прибрала її зі списку → «Зберегти» прив'язувало платіж до 3-ї. Лише синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();

const HELPERS = ['OCH_DUP_OK', 'SAVE_KEEP_CLOUD_MS', 'ADD_EXPENSE_RETRY', 'recInCloud', 'saveRecordSafely', 'saveKeepSnapshot', 'saveKeepRollback', 'saveKeepLate', 'saveKeepNotice', 'EXPENSE_FORM_EDITS', 'expenseFormMark', 'expenseFormKept', 'ADD_EXPENSE_PENDING', 'expensePendingNotice', 'retryPendingExpenses',
  'accountNameKey', 'stripLeadingEmoji', 'monthKey', 'ochLinkFindIdx', 'rememberInstallmentLink', 'resolveInstallmentLink', 'installmentLinkLostNotice', 'confirmInstallmentLink', 'cancelInstallmentLink'].filter(function(n){ return SRC.indexOf(n) !== -1; });

const ACC = function(){ return [{ name: 'Тест ОЧ Перша', cloudId: 'c-1' }, { name: 'Тест ОЧ Друга', cloudId: 'c-2' }, { name: 'Тест ОЧ Третя', cloudId: 'c-3' }]; };
function sandbox(accounts){
  const fields = { expfielda7: { value: 'Тест ОЧ Друга' }, 'f-amount': { value: '1000' }, 'f-date': { value: '2026-10-10' }, 'f-category': { value: 'Тест Кат' }, 'f-subcategory': { value: '' } };
  const log = { resets: 0, toasts: [], pushes: [] };
  let n = 0;
  const ctx = buildSandbox({
    actionGateState: {}, debugRecordingActive: false, document: { getElementById: function(id){ return fields[id]; } },
    expenses: [], activeExpenses: function(){ return []; }, ochAllocFor: function(){ return null; }, installmentAccounts: accounts, confirmedInstallmentLinkIdx: -1, confirmedInstallmentLinkRef: null, installmentLinkLostName: '', pendingInstallmentMatchIndices: [], payLinkMonth: null, cloudSession: { user: { id: 'user-A' } },
    readPositiveAmount: function(el){ return parseFloat(el.value); }, autocategorize: function(){ return null; },
    generateUUID: function(){ n++; return 'id-' + n; }, localDateISO: function(){ return '2026-10-10'; },
    reportSaveResult: function(r){ return r; }, showStorageErrorBanner: function(){}, hideStorageErrorBanner: function(){},
    saveExpenses: function(){ return Promise.resolve({ success: true }); },
    pushExpenseRecordPilot: function(rec){ log.pushes.push(rec.linkedInstallment || ''); return Promise.resolve({ success: true }); },
    saveExpenseDraft: function(){}, resetExpenseForm: function(){ log.resets++; }, populateMonths: function(){}, renderAll: function(){}, flashField: function(){}, renderInstallmentLinkHint: function(){},
    draftUndoInvalidate: function(){}, installmentPaidOffNow: function(){ return true; }, offerPaidOffOnTransition: function(){},
    showToast: function(t){ log.toasts.push(t); }, recErr: function(){}, idbWithTimeout: function(p){ return p; },
  }, ['ACTION_GATE_HOLD_MS', 'actionGateEnter', 'actionGateLeave', 'addExpense', 'addExpenseCore', 'localAuthorId', 'debugAddResult'].concat(HELPERS));
  return { ctx, log, fields };
}

test('«Оплатити» для 2-ї ОЧ, на іншому пристрої видалено 1-шу: платіж іде на 2-гу, не на 3-тю', async function(){
  const { ctx, log } = sandbox(ACC());
  ctx.confirmInstallmentLink(1); // «Оплатити» / «Прив'язати» другої ОЧ
  evalInSandbox(ctx, 'installmentAccounts.splice(0, 1)'); // синхронізація прибрала видалену на іншому пристрої
  await ctx.addExpense();
  assert.equal(ctx.expenses.length, 1);
  assert.equal(ctx.expenses[0].linkedInstallment, 'Тест ОЧ Друга', 'прив\'язка до тієї ОЧ, з якої почали');
  assert.deepEqual(log.pushes, ['Тест ОЧ Друга'], 'у хмару йде правильна прив\'язка');
});

test('список перебудовано новими об\'єктами (той самий cloudId): прив\'язка знаходиться за id', async function(){
  const { ctx } = sandbox(ACC());
  ctx.confirmInstallmentLink(1);
  evalInSandbox(ctx, 'installmentAccounts.length = 0; installmentAccounts.push({ name: "Тест ОЧ Третя", cloudId: "c-3" }, { name: "Тест ОЧ Друга", cloudId: "c-2" })');
  await ctx.addExpense();
  assert.equal(ctx.expenses[0].linkedInstallment, 'Тест ОЧ Друга');
});

test('видалено саму вибрану ОЧ: іншу не підставляємо, витрату не збережено, зрозуміле повідомлення; повторне «Зберегти» — без прив\'язки', async function(){
  const { ctx, log } = sandbox(ACC());
  ctx.confirmInstallmentLink(1);
  evalInSandbox(ctx, 'installmentAccounts.splice(1, 1)');
  await ctx.addExpense();
  assert.equal(ctx.expenses.length, 0, 'не збережено з чужою прив\'язкою');
  assert.equal(log.resets, 0, 'форма лишилась заповненою');
  assert.ok(log.toasts.some(function(t){ return /видалено/i.test(t.title) && /Тест ОЧ Друга/.test(t.title); }), 'повідомлення називає видалену ОЧ');
  assert.equal(ctx.confirmedInstallmentLinkIdx, -1, 'прив\'язку знято');
  await ctx.addExpense();
  assert.equal(ctx.expenses.length, 1, 'друге натискання зберігає');
  assert.equal(ctx.expenses[0].linkedInstallment, undefined, 'без прив\'язки до будь-якої ОЧ');
});

test('видалено вибрану ОЧ м\'яко (deletedAt): теж не підставляємо', async function(){
  const { ctx } = sandbox(ACC());
  ctx.confirmInstallmentLink(1);
  evalInSandbox(ctx, 'installmentAccounts[1].deletedAt = "2026-10-10T00:00:00Z"');
  await ctx.addExpense();
  assert.equal(ctx.expenses.length, 0);
});

test('ochLinkFindIdx: за об\'єктом, за cloudId, без cloudId за єдиною назвою', function(){
  const { ctx } = sandbox([]);
  const a = ACC();
  assert.equal(ctx.ochLinkFindIdx(a, { acc: a[1] }), 1);
  assert.equal(ctx.ochLinkFindIdx(a.slice(1), { acc: a[1] }), 0);
  assert.equal(ctx.ochLinkFindIdx(a, { acc: { name: 'x', cloudId: 'c-3' } }), 2, 'інший об\'єкт, той самий cloudId');
  assert.equal(ctx.ochLinkFindIdx(a, { acc: { name: 'Тест ОЧ Друга' } }), -1, 'локальна ОЧ без id, якої вже нема, — не шукаємо за назвою');
  assert.equal(ctx.ochLinkFindIdx(a, { cloudId: 'c-9', name: 'Тест ОЧ Друга' }), -1, 'id є, але ОЧ нема — назва не рятує');
  assert.equal(ctx.ochLinkFindIdx(a, { name: ' тест оч друга ' }), 1, 'стара чернетка без id — за назвою');
  assert.equal(ctx.ochLinkFindIdx(a.concat([{ name: 'Тест ОЧ Друга' }]), { name: 'Тест ОЧ Друга' }), -1, 'дві однакові назви — не вгадуємо');
  assert.equal(ctx.ochLinkFindIdx(a, null), -1);
});

test('чернетка зберігає id і назву ОЧ, відновлення знаходить її за id після зсуву списку', function(){
  assert.match(SRC, /d\.linkedInstallmentId = ref\.cloudId/, 'чернетка пише id прив\'язаної ОЧ');
  assert.match(SRC, /ochLinkFindIdx\(installmentAccounts, \{ cloudId: draft\.linkedInstallmentId/, 'відновлення шукає за id');
});

test('рев\'ю В4: ОЧ ще не в хмарі (лише clientId), список перебудовано новими об\'єктами — знаходиться за clientId', function(){
  const { ctx } = sandbox([]);
  const a = [{ name: 'Тест ОЧ А', clientId: 'l-1' }, { name: 'Тест ОЧ Б', clientId: 'l-2' }];
  assert.equal(ctx.ochLinkFindIdx(a, { acc: { name: 'Тест ОЧ Б', clientId: 'l-2' } }), 1);
  assert.equal(ctx.ochLinkFindIdx([{ name: 'Тест ОЧ Б', cloudId: 'l-2' }], { acc: { name: 'Тест ОЧ Б', clientId: 'l-2' } }), 0, 'сервер узяв clientId як id');
  assert.equal(ctx.ochLinkFindIdx(a, { acc: { name: 'Тест ОЧ Б', clientId: 'l-9' } }), -1);
});
test('рев\'ю В2: після «видалено» скидання форми (rememberInstallmentLink(-1)) знімає пояснення — наступна витрата зберігається', async function(){
  const { ctx } = sandbox(ACC());
  ctx.confirmInstallmentLink(1);
  evalInSandbox(ctx, 'installmentAccounts.splice(1, 1); resolveInstallmentLink()'); // синхронізація + перемальовування підказки
  assert.equal(evalInSandbox(ctx, 'installmentLinkLostName'), 'Тест ОЧ Друга');
  ctx.rememberInstallmentLink(-1); // «Очистити» / скидання форми
  await ctx.addExpense();
  assert.equal(ctx.expenses.length, 1, 'інша витрата не блокується поясненням про ОЧ');
  for(const re of [/pendingInstallmentMatchIndices = \[\]; rememberInstallmentLink\(-1\); payLinkMonth = null; \/\/ Rev 2\.32\.449 \(OCH-LINK-TOKEN\); Rev 2\.32\.564/, /pendingInstallmentMatchIndices = \[\]; rememberInstallmentLink\(-1\); payLinkMonth = null; \/\/ Rev 2\.32\.564\n  if\(!kept\.cat\)/])
    assert.match(SRC, re, 'скидання форми використовує rememberInstallmentLink(-1)');
});
test('рев\'ю В1: відновлена чернетка з видаленою ОЧ не губить прив\'язку мовчки — «Зберегти» пояснить', function(){
  assert.match(SRC, /if\(draftLinkIdx === -1 && \(draft\.linkedInstallmentId \|\| draft\.linkedInstallmentName\)\) installmentLinkLostName = /);
});
