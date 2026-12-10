// Rev 2.32.175 (DUP-NAME) → Rev 2.32.450 (DUP-GUARD): однакова назва картки/ОЧ ЗАБОРОНЕНА (раніше попередження «Створити ще одну?»); перевірка — єдина entityNameCheck.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const h = buildSandbox({}, ['accountNameKey', 'accountNameTaken', 'accountDuplicateMessage']);

test('збіг: без урахування регістру й пробілів по краях; лише живі записи того ж типу; порожня назва — без збігу', function(){
  const list = [{ name: 'Моно Окуляри 2' }, { name: 'ПУМБ Dyson' }];
  assert.equal(h.accountNameTaken(list, 'Моно Окуляри 2'), true);
  assert.equal(h.accountNameTaken(list, '  моно окуляри 2  '), true, 'регістр і пробіли по краях');
  assert.equal(h.accountNameTaken(list, 'пумб DYSON'), true);
  assert.equal(h.accountNameTaken(list, 'Моно Окуляри 3'), false, 'немає збігу');
  assert.equal(h.accountNameTaken(list, 'Моно  Окуляри 2'), false, 'внутрішні пробіли — інша назва');
  assert.equal(h.accountNameTaken(list, ''), false); assert.equal(h.accountNameTaken(list, '   '), false); assert.equal(h.accountNameTaken([], 'x'), false); assert.equal(h.accountNameTaken(null, 'x'), false);
});
test('видалена не враховується (deletedAt); перейменування не збігається саме із собою (exceptIdx), але з іншим записом — так', function(){
  const list = [{ name: 'Дубль', deletedAt: '2026-10-01' }, { name: 'Інша' }, { name: 'Третя' }];
  assert.equal(h.accountNameTaken(list, 'дубль'), false, 'видалений запис не рахується');
  assert.equal(h.accountNameTaken(list, 'інша', 1), false, 'сам запис при перейменуванні (лише регістр)');
  assert.equal(h.accountNameTaken(list, 'інша', 2), true, 'інший запис із такою назвою');
});
test('тексти діалогу: ОЧ — «ОЧ з такою назвою вже є. Створити ще одну?», картка — «Картка з такою назвою вже є. Створити ще одну?»', function(){
  assert.equal(h.accountDuplicateMessage('installment'), 'ОЧ з такою назвою вже є. Створити ще одну?');
  assert.equal(h.accountDuplicateMessage('card'), 'Картка з такою назвою вже є. Створити ще одну?');
});

// ---- модалка створення ----
function modalEnv(){
  const els = {}; const get = id => (els[id] = els[id] || { value: '', textContent: '', style: {}, onclick: null });
  const log = [];
  const g = {
    document: { getElementById: get }, formatThousands: v => String(v == null ? '' : v), parseAmount: v => Number(String(v).replace(/\s/g, '')), flashField: id => log.push('flash:' + id),
    presentAppModal: () => log.push('present'), closeAppModal: () => log.push('close'), focusCardFieldSafe: () => {}, setTimeout: () => 0,
    showConfirmModal: (msg, onConfirm, label, variant) => { log.push('confirm:' + msg + '|' + label + '|' + variant); g.__confirm = onConfirm; },
  };
  const c = buildSandbox(g, ['showInstallmentModal']);
  return { c, get, log, g };
}
const DUP = (list, kind) => ({ check: n => h2.entityNameCheck(kind, n) });
let h2;
function withLists(g){ h2 = buildSandbox(Object.assign({ bankAccounts: [], installmentAccounts: [], CATEGORIES: [], SUBCATEGORIES: [] }, g || {}), ['nameKey', 'NAME_TAKEN_MSG', 'NAME_EMPTY_MSG', 'entityNameCheck']); return h2; }
test('створення зі збігом: заборона з поясненням, нічого не зберігається, вікно не закривається', async function(){
  withLists({ installmentAccounts: [{ name: 'Моно Окуляри 2' }] });
  const e = modalEnv(); const saved = [];
  e.g.nameCheckWarn = (chk, id) => e.log.push('warn:' + chk.message + '|' + id);
  const c = buildSandbox(Object.assign({}, e.g, { nameCheckWarn: e.g.nameCheckWarn }), ['showInstallmentModal']);
  c.showInstallmentModal('Нова ОЧ:', '', '', async (n, a) => { saved.push([n, a]); }, undefined, DUP(null, 'installment'));
  e.get('app-modal-input').value = '  моно окуляри 2 '; e.get('app-modal-amount-input').value = '3 000';
  await e.get('app-modal-confirm-btn').onclick();
  assert.deepEqual(saved, [], 'нічого не створено');
  assert.ok(e.log.includes('warn:Така назва вже є. Оберіть іншу.|app-modal-input'), e.log.join(' | '));
  assert.ok(!e.log.includes('close'), 'вікно не закрито');
  assert.ok(!e.log.some(x => x.startsWith('confirm:')), 'діалогу «Створити ще одну?» більше нема');
});
test('без збігу створення звичайне; той самий запис при перейменуванні (except) не є збігом', async function(){
  withLists({ installmentAccounts: [{ name: 'Моно Окуляри 2' }] });
  const e = modalEnv(); const saved = [];
  const c = buildSandbox(Object.assign({}, e.g, { nameCheckWarn: () => e.log.push('warn') }), ['showInstallmentModal']);
  c.showInstallmentModal('Нова ОЧ:', '', '', async (n, a) => { saved.push([n, a]); }, undefined, DUP(null, 'installment'));
  e.get('app-modal-input').value = 'Приват iPhone'; e.get('app-modal-amount-input').value = '9 000';
  await e.get('app-modal-confirm-btn').onclick();
  assert.deepEqual(saved, [['Приват iPhone', 9000]]); assert.ok(e.log.includes('close')); assert.ok(!e.log.includes('warn'));
  const self = h2.installmentAccounts[0];
  assert.equal(h2.entityNameCheck('installment', 'МОНО окуляри 2', { except: self }).ok, true);
});
test('картка: текст «Така назва вже є…»; видалена не враховується; підключення в openAdd*Modal і зберіганнях', function(){
  withLists({ bankAccounts: [{ name: 'Моно Чорна' }, { name: 'Стара', deletedAt: '2026-10-01' }] });
  assert.equal(h2.entityNameCheck('card', 'МОНО ЧОРНА').ok, false);
  assert.equal(h2.entityNameCheck('card', 'МОНО ЧОРНА').message, 'Така назва вже є. Оберіть іншу.');
  assert.equal(h2.entityNameCheck('card', 'стара').ok, true, 'видалена не рахується');
  assert.match(SRC, /async function iddCreate\(\)\{[\s\S]*?entityNameCheck\('installment', name\)/); // Rev 2.32.462 (FORM-2): створення ОЧ — шторка, перевірка в iddCreate
  assert.match(SRC, /async function cddCreate\(\)\{[\s\S]*?entityNameCheck\('card', name\)/); // Rev 2.32.458 (FORM-1): створення картки — шторка, перевірка в cddCreate
  assert.match(SRC, /async function addInstallmentAccount\(name, amount\)\{[\s\S]*?entityNameCheck\('installment'/);
  assert.match(SRC, /async function addBankAccount\(name, creditLimit, paymentDay\)\{[\s\S]*?entityNameCheck\('card'/);
});
test('перейменування: збіг із іншим записом → заборона до будь-яких змін даних (ОЧ і картка)', function(){
  const inst = SRC.slice(SRC.indexOf('async function saveInstallmentDrawerCore('), SRC.indexOf('async function saveInstallmentDrawerCore(') + 3600);
  assert.match(inst, /entityNameCheck\('installment', newName, \{ except: acc \}\)/);
  assert.ok(inst.indexOf("entityNameCheck('installment'") < inst.indexOf('cascadeInstallmentRename(acc, oldName, newName)'), 'перевірка до будь-яких змін даних');
  const card = SRC.slice(SRC.indexOf('async function saveCardDebtDrawerCore('), SRC.indexOf('async function saveCardDebtDrawerCore(') + 3000);
  assert.match(card, /entityNameCheck\('card', newName, \{ except: acc \}\)/);
});
test('X1: єдине правило ключа — регістр, емодзі/знаки на початку, пробіли; порожній ключ заборонено; підкатегорії — у межах категорії', function(){
  withLists({ CATEGORIES: [{ name: '🍔 Їжа' }], SUBCATEGORIES: [{ name: 'Кафе', category: 'Їжа' }, { name: 'Кафе', category: 'Дозвілля' }] });
  assert.equal(h2.nameKey('🍔  Їжа '), 'їжа');
  assert.equal(h2.entityNameCheck('category', 'їжа').ok, false, 'інший регістр без емодзі = та сама назва');
  assert.equal(h2.entityNameCheck('category', '🍕 ЇЖА').reason, 'taken');
  assert.equal(h2.entityNameCheck('category', '🍕').reason, 'empty');
  assert.equal(h2.entityNameCheck('category', '   ').message, 'Назва має містити хоча б одну літеру чи цифру');
  assert.equal(h2.entityNameCheck('subcategory', 'кафе', { category: 'Їжа' }).ok, false);
  assert.equal(h2.entityNameCheck('subcategory', 'Кафе', { category: 'Транспорт' }).ok, true, 'така сама підкатегорія в іншій категорії — можна');
});
