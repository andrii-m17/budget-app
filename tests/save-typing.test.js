// Rev 2.32.554 (SAVE-TYPING, клас C): поки зберігається попередня витрата (повільний запис на пристрій або очікування хмари SAVE-KEEP до 15 с), користувач уже вводить наступну. Раніше після збереження resetExpenseForm() стирала нове введення; попередня витрата зберігалась.
// Тепер очищаються лише поля, яких після натискання «Зберегти» не торкались; змінене лишається у формі (і в чернетці).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();

const NEW = ['EXPENSE_FORM_EDITS', 'expenseFormMark', 'expenseFormKept'].filter(function(n){ return SRC.indexOf(n) !== -1; });

function slowSandbox(local){
  const fields = { expfielda7: { value: 'Кава' }, 'f-amount': { value: '50' }, 'f-date': { value: '2026-10-10' }, 'f-category': { value: '' }, 'f-subcategory': { value: '' } };
  const log = { resets: 0, partial: [], pushes: [] };
  let release, n = 0;
  const gate = new Promise(function(r){ release = r; });
  const ctx = buildSandbox({
    actionGateState: {}, debugRecordingActive: false, document: { getElementById: function(id){ return fields[id]; } },
    expenses: [], installmentAccounts: [], confirmedInstallmentLinkIdx: -1, cloudSession: { user: { id: 'user-A' } },
    readPositiveAmount: function(el){ return parseFloat(String(el.value).replace(/\s/g, '')); }, autocategorize: function(){ return null; },
    generateUUID: function(){ n++; return 'id-' + n; }, localDateISO: function(){ return '2026-10-10'; },
    reportSaveResult: function(r){ return r; }, showStorageErrorBanner: function(){}, hideStorageErrorBanner: function(){},
    saveExpenses: function(){ return gate.then(function(){ return local ? local() : { success: true }; }); },
    pushExpenseRecordPilot: function(rec){ log.pushes.push(rec.id); return new Promise(function(){}); },
    resetExpenseForm: function(){ log.resets++; fields.expfielda7.value = ''; fields['f-amount'].value = ''; },
    resetExpenseFormKeepingNew: function(kept){ log.partial.push(kept); if(!kept.name) fields.expfielda7.value = ''; if(!kept.amount) fields['f-amount'].value = ''; },
    populateMonths: function(){}, renderAll: function(){}, flashField: function(){},
    draftUndoInvalidate: function(){}, installmentPaidOffNow: function(){ return true; }, offerPaidOffOnTransition: function(){},
    showToast: function(){}, recErr: function(){}, idbWithTimeout: function(p){ return p; },
  }, ['ACTION_GATE_HOLD_MS', 'actionGateEnter', 'actionGateLeave', 'addExpense', 'addExpenseCore', 'localAuthorId', 'debugAddResult', 'ADD_EXPENSE_RETRY', 'saveRecordSafely', 'recInCloud', 'saveKeepSnapshot', 'saveKeepRollback', 'saveKeepLate', 'saveKeepNotice', 'SAVE_KEEP_CLOUD_MS'].concat(NEW));
  // Введення користувача: значення поля + подія input (як у браузері; лічильник веде слухач документа)
  function type(id, value){ fields[id].value = value; if(NEW.length) evalInSandbox(ctx, 'EXPENSE_FORM_EDITS[' + JSON.stringify(id) + '] = (EXPENSE_FORM_EDITS[' + JSON.stringify(id) + '] || 0) + 1'); }
  return { ctx, log, fields, release: function(){ release(); }, type };
}
const tick = function(){ return new Promise(function(r){ setTimeout(r, 0); }); };

test('повільне збереження: нова назва й сума, введені під час запису, не стираються; попередня витрата збережена', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Таксі'); s.type('f-amount', '120');
  s.release(); await p;
  assert.equal(s.ctx.expenses.length, 1);
  assert.equal(s.ctx.expenses[0].name, 'Кава');
  assert.equal(s.ctx.expenses[0].amount, 50);
  assert.equal(s.log.resets, 0, 'повне очищення не викликано');
  assert.equal(s.fields.expfielda7.value, 'Таксі');
  assert.equal(s.fields['f-amount'].value, '120');
});
test('почав лише назву: назва лишається, стара сума очищається', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Та');
  s.release(); await p;
  assert.equal(s.fields.expfielda7.value, 'Та');
  assert.equal(s.fields['f-amount'].value, '', 'сума попередньої витрати не лишається для наступної');
});
test('почав лише суму: стара назва очищається, нова сума лишається', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.type('f-amount', '7');
  s.release(); await p;
  assert.equal(s.fields.expfielda7.value, '');
  assert.equal(s.fields['f-amount'].value, '7');
});
test('ввів ту саму назву ще раз (друга кава): не стирається, бо поле редагували', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', ''); s.type('expfielda7', 'Кава');
  s.release(); await p;
  assert.equal(s.fields.expfielda7.value, 'Кава');
});
test('нічого не вводив під час збереження: форма очищається повністю, як раніше', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.release(); await p;
  assert.equal(s.log.resets, 1);
  assert.equal(s.log.partial.length, 0);
});
test('значення змінено без події input (вибір підказки назви): теж вважається новим введенням', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.fields.expfielda7.value = 'Таксі додому';
  s.release(); await p;
  assert.equal(s.fields.expfielda7.value, 'Таксі додому');
  assert.equal(s.log.resets, 0);
});

// Рев'ю Р1/Р2/Р5: справжня resetExpenseFormKeepingNew (DOM і помічники форми — заглушки)
function partialSandbox(){
  const cls = function(){ const set = new Set(); return { add: function(c){ set.add(c); }, remove: function(c){ set.delete(c); }, contains: function(c){ return set.has(c); } }; };
  const fields = { expfielda7: { value: 'Таксі', classList: cls() }, 'f-amount': { value: '50', classList: cls() }, 'f-category': { value: 'Тест Кат', classList: cls() }, 'f-subcategory': { value: 'Тест Під', classList: cls() } };
  const log = { manual: [], sub: [], onName: 0, hideSug: 0, draftHint: 0 };
  const ctx = buildSandbox({
    document: { getElementById: function(id){ return fields[id]; } },
    pendingInstallmentMatchIndices: [2], confirmedInstallmentLinkIdx: 2, payLinkMonth: '2026-10',
    populateSubcategorySelect: function(c){ fields['f-subcategory'].value = ''; }, markManual: function(v){ log.manual.push(v); }, markSubManual: function(v){ log.sub.push(v); },
    onNameInput: function(ev){ log.onName++; }, hideNameSuggestions: function(){ log.hideSug++; }, hideDraftHint: function(){ log.draftHint++; },
  }, ['resetExpenseFormKeepingNew']);
  return { ctx, fields, log };
}
test('часткове очищення: категорія попередньої (і ручна) скидається, прив\'язка ОЧ скинута, автокатегорію перераховує onNameInput', function(){
  const s = partialSandbox();
  s.ctx.resetExpenseFormKeepingNew({ name: true, amount: false, cat: false });
  assert.equal(s.fields.expfielda7.value, 'Таксі');
  assert.equal(s.fields['f-amount'].value, '');
  assert.equal(s.fields['f-category'].value, '');
  assert.deepEqual(s.log.manual, [false]); assert.deepEqual(s.log.sub, [false]);
  assert.equal(evalInSandbox(s.ctx, 'confirmedInstallmentLinkIdx'), -1);
  assert.equal(evalInSandbox(s.ctx, 'payLinkMonth'), null);
  assert.equal(s.log.onName, 1);
  assert.equal(s.log.hideSug, 0, 'назву вводять — підказки назви не ховаємо примусово');
});
test('часткове очищення: категорію, вибрану вручну під час збереження, не скидаємо; стара назва очищається', function(){
  const s = partialSandbox();
  s.ctx.resetExpenseFormKeepingNew({ name: false, amount: false, cat: true });
  assert.equal(s.fields['f-category'].value, 'Тест Кат');
  assert.deepEqual(s.log.manual, []);
  assert.equal(s.fields.expfielda7.value, '');
  assert.equal(s.fields['f-amount'].value, '');
  assert.equal(s.log.hideSug, 1);
});
test('лише вибір категорії під час збереження: назва попередньої не лишається (Р2)', async function(){
  const s = slowSandbox();
  const p = s.ctx.addExpense();
  await tick();
  s.type('f-category', 'Тест Кат');
  s.release(); await p;
  assert.equal(s.log.resets, 0);
  assert.equal(s.log.partial.length, 1);
  assert.equal(s.log.partial[0].name, false);
  assert.equal(s.log.partial[0].cat, true);
});
