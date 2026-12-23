// Rev 2.32.558 (SAVE-TYPING, клас C): поки зберігається попередня витрата (повільний запис на пристрій або очікування хмари SAVE-KEEP до 15 с), користувач уже вводить наступну. Раніше після збереження resetExpenseForm() стирала нове введення; попередня витрата зберігалась.
// Тепер очищаються лише поля, яких після натискання «Зберегти» не торкались; змінене лишається у формі (і в чернетці).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();

const NEW = ['EXPENSE_FORM_EDITS', 'expenseFormMark', 'expenseFormKept', 'ADD_EXPENSE_PENDING', 'expensePendingNotice', 'RETRY_PENDING_AGAIN', 'retryPendingExpenses'].filter(function(n){ return SRC.indexOf(n) !== -1; });

function slowSandbox(local, push){
  const fields = { expfielda7: { value: 'Кава' }, 'f-amount': { value: '50' }, 'f-date': { value: '2026-10-10' }, 'f-category': { value: '' }, 'f-subcategory': { value: '' } };
  const log = { resets: 0, partial: [], pushes: [], toasts: [] };
  let release, n = 0;
  const gate = new Promise(function(r){ release = r; });
  const ctx = buildSandbox({
    actionGateState: {}, debugRecordingActive: false, document: { getElementById: function(id){ return fields[id]; } },
    expenses: [], activeExpenses: function(){ return []; }, ochAllocFor: function(){ return null; }, installmentAccounts: [], confirmedInstallmentLinkIdx: -1, confirmedInstallmentLinkRef: null, installmentLinkLostName: '', cloudSession: { user: { id: 'user-A' } },
    readPositiveAmount: function(el){ return parseFloat(String(el.value).replace(/\s/g, '')); }, autocategorize: function(){ return null; },
    generateUUID: function(){ n++; return 'id-' + n; }, localDateISO: function(){ return '2026-10-10'; },
    reportSaveResult: function(r){ return r; }, showStorageErrorBanner: function(){}, hideStorageErrorBanner: function(){},
    saveExpenses: function(){ return gate.then(function(){ return local ? local() : { success: true }; }); },
    pushExpenseRecordPilot: function(rec){ log.pushes.push(rec.id); return push ? push(rec) : new Promise(function(){}); },
    resetExpenseForm: function(){ log.resets++; fields.expfielda7.value = ''; fields['f-amount'].value = ''; },
    resetExpenseFormKeepingNew: function(kept){ log.partial.push(kept); if(!kept.name) fields.expfielda7.value = ''; if(!kept.amount) fields['f-amount'].value = ''; },
    populateMonths: function(){}, renderAll: function(){}, flashField: function(){},
    draftUndoInvalidate: function(){}, installmentPaidOffNow: function(){ return true; }, offerPaidOffOnTransition: function(){},
    onNameInput: function(){ log.onName = (log.onName || 0) + 1; }, pendingInstallmentMatchIndices: [], payLinkMonth: null,
    showToast: function(t){ log.toasts.push(t); }, recErr: function(){}, idbWithTimeout: function(p){ return p; },
  }, ['OCH_DUP_OK', 'monthKey', 'ACTION_GATE_HOLD_MS', 'accountNameKey', 'stripLeadingEmoji', 'ochLinkFindIdx', 'rememberInstallmentLink', 'resolveInstallmentLink', 'installmentLinkLostNotice', 'actionGateEnter', 'actionGateLeave', 'addExpense', 'addExpenseCore', 'localAuthorId', 'debugAddResult', 'ADD_EXPENSE_RETRY', 'saveRecordSafely', 'recInCloud', 'saveKeepSnapshot', 'saveKeepRollback', 'saveKeepLate', 'saveKeepNotice', 'SAVE_KEEP_CLOUD_MS'].concat(NEW));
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
    pendingInstallmentMatchIndices: [2], confirmedInstallmentLinkIdx: 2, confirmedInstallmentLinkRef: null, installmentLinkLostName: '', installmentAccounts: [], payLinkMonth: '2026-10',
    populateSubcategorySelect: function(c){ fields['f-subcategory'].value = ''; }, markManual: function(v){ log.manual.push(v); }, markSubManual: function(v){ log.sub.push(v); },
    onNameInput: function(ev){ log.onName++; }, hideNameSuggestions: function(){ log.hideSug++; }, hideDraftHint: function(){ log.draftHint++; },
  }, ['renderPayDateHint', 'paySetDateHint', 'resetExpenseFormKeepingNew', 'rememberInstallmentLink']);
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

// Ретест 2.32.558: подвійний збій першої витрати, коли вже вводиться друга — перша не губиться, друга не чіпається
const quota = function(){ return { success: false, error: 'QuotaExceededError' }; };
const offlinePush = function(){ return Promise.resolve({ success: false, error: 'TypeError: Failed to fetch' }); };
test('подвійний збій першої, друга вже у формі: друга не змінена, перша чекає окремого повтору (тост «Повторити»), повтор зберігає її з тим самим id', async function(){
  const st = { local: quota };
  const s = slowSandbox(function(){ return st.local(); }, offlinePush);
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Таксі'); s.type('f-amount', '120');
  s.release(); await p;
  assert.equal(s.ctx.expenses.length, 0, 'першої немає ніде, у пам\'яті теж');
  assert.equal(s.fields.expfielda7.value, 'Таксі', 'друга витрата у формі не змінена');
  assert.equal(s.fields['f-amount'].value, '120');
  const t = s.log.toasts[s.log.toasts.length - 1];
  assert.ok(t && t.kind === 'error' && t.sticky, 'помилка не зникає сама');
  assert.match(t.title, /Кава/, 'у повідомленні назва першої витрати');
  assert.doesNotMatch(t.subtitle || '', /лишились у формі/i, 'не обіцяємо того, чого у формі немає');
  assert.ok(Array.isArray(t.actions) && t.actions[0].label === 'Повторити');
  st.local = function(){ return { success: true }; };
  await t.actions[0].onClick();
  await tick();
  assert.equal(s.ctx.expenses.length, 1);
  assert.equal(s.ctx.expenses[0].name, 'Кава');
  assert.equal(s.ctx.expenses[0].id, 'id-1', 'той самий id — без дубля в хмарі');
  assert.equal(s.fields.expfielda7.value, 'Таксі', 'повтор не чіпає форму');
  assert.equal(s.fields['f-amount'].value, '120');
});
test('подвійний збій першої, друга у формі: успішне збереження другої зберігає й першу (автоповтор)', async function(){
  const st = { local: quota };
  const s = slowSandbox(function(){ return st.local(); }, offlinePush);
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Таксі'); s.type('f-amount', '120');
  s.release(); await p;
  st.local = function(){ return { success: true }; };
  await s.ctx.addExpense();
  for(let i = 0; i < 5; i++) await tick();
  assert.deepEqual(s.ctx.expenses.map(function(e){ return e.name; }).sort(), ['Кава', 'Таксі']);
  assert.equal(new Set(s.ctx.expenses.map(function(e){ return e.id; })).size, 2);
});
test('без введення другої подвійний збій — як раніше: перша у формі, повідомлення «лишились у формі», окремого повтору немає', async function(){
  const s = slowSandbox(quota, offlinePush);
  const p = s.ctx.addExpense();
  await tick();
  s.release(); await p;
  assert.equal(s.fields.expfielda7.value, 'Кава');
  const t = s.log.toasts[s.log.toasts.length - 1];
  assert.match(t.subtitle, /лишились у формі/);
  assert.ok(!t.actions);
});

test('рев\'ю SAVE-RETRY п.1: прив\'язка ОЧ першої не переходить на другу витрату у формі', async function(){
  const s = slowSandbox(quota, offlinePush);
  evalInSandbox(s.ctx, 'installmentAccounts.push({ name: "Тест ОЧ" }); confirmedInstallmentLinkIdx = 0; payLinkMonth = "2026-10"; document.getElementById("f-category").value = "Тест Кат"');
  const p = s.ctx.addExpense();
  await tick();
  s.type('f-amount', '120');
  s.release(); await p;
  assert.equal(evalInSandbox(s.ctx, 'ADD_EXPENSE_PENDING[0].linkedInstallment'), 'Тест ОЧ', 'перша зберігає свою прив\'язку');
  assert.equal(evalInSandbox(s.ctx, 'confirmedInstallmentLinkIdx'), -1);
  assert.equal(evalInSandbox(s.ctx, 'payLinkMonth'), null);
  assert.ok(s.log.onName >= 1, 'підказку перераховано за назвою у формі');
});
test('повтор знову не вдався: перша лишається в черзі, тост із «Повторити» показано знову', async function(){
  const s = slowSandbox(quota, offlinePush);
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Таксі');
  s.release(); await p;
  const n0 = s.log.toasts.length;
  await s.log.toasts[n0 - 1].actions[0].onClick();
  assert.equal(s.ctx.expenses.length, 0);
  assert.equal(evalInSandbox(s.ctx, 'ADD_EXPENSE_PENDING.length'), 1);
  const t = s.log.toasts[s.log.toasts.length - 1];
  assert.ok(s.log.toasts.length > n0 && t.actions && t.actions[0].label === 'Повторити');
});
test('пізній push повернув першу в список: повтор лише прибирає її з черги, без дубля', async function(){
  const s = slowSandbox(quota, offlinePush);
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Таксі');
  s.release(); await p;
  evalInSandbox(s.ctx, 'expenses.unshift(ADD_EXPENSE_PENDING[0])');
  await evalInSandbox(s.ctx, 'retryPendingExpenses()');
  assert.equal(s.ctx.expenses.length, 1);
  assert.equal(evalInSandbox(s.ctx, 'ADD_EXPENSE_PENDING.length'), 0);
});

// Rev 2.32.563 (RETRY-AGAIN; ретест 2.32.561): мережа повернулась, поки триває «Повторити» — автоповтор (online) не губиться, а йде після поточної спроби
test('повтор під час повтору: друга спроба запланована після першої й зберігає запис один раз', async function(){
  const st = { local: quota, push: offlinePush };
  const s = slowSandbox(function(){ return st.local(); }, function(r){ return st.push(r); });
  const p = s.ctx.addExpense();
  await tick();
  s.type('expfielda7', 'Таксі');
  s.release(); await p;
  // «Повторити»: push повільний, поки він триває, мережа повертається
  let failPush; st.push = function(){ return new Promise(function(res){ failPush = function(){ res({ success: false, error: 'TypeError: Failed to fetch' }); }; }); };
  const first = evalInSandbox(s.ctx, 'retryPendingExpenses()');
  await tick();
  st.local = function(){ return { success: true }; }; st.push = function(){ return new Promise(function(){}); };
  const second = evalInSandbox(s.ctx, 'retryPendingExpenses()'); // подія online під час повтору
  failPush();
  await first; await second;
  for(let i = 0; i < 10; i++) await tick();
  assert.equal(s.ctx.expenses.filter(function(e){ return e.name === 'Кава'; }).length, 1, 'збережено один раз');
  assert.equal(evalInSandbox(s.ctx, 'ADD_EXPENSE_PENDING.length'), 0);
});
