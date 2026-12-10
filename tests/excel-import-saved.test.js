// Rev 2.32.577 (XLS-SAVED, клас C): підсумок імпорту рахує лише записане на пристрій; незбережені нові записи прибираються з пам'яті, щоб повтор не звав їх дублікатами.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
function plain(x){ return JSON.parse(JSON.stringify(x)); }
function sandbox(){
  return buildSandbox({}, ['importSaveDomain', 'importSummaryText']);
}

/* ---- 2. Підсумок лише зі збереженого, відкат пам'яті ---- */
test('сховище відхилило: додані записи прибрано з пам\'яті, лічильник 0, причина є', async () => {
  const ctx = sandbox();
  const list = evalInSandbox(ctx, '[{id:"old"}]');
  const added = evalInSandbox(ctx, '[{id:"n1"},{id:"n2"}]');
  list.push(added[0], added[1]);
  const r = plain(await ctx.importSaveDomain(async () => ({ success: false, error: 'QuotaExceededError' }), list, added));
  assert.deepEqual(r, { ok: false, saved: 0, failed: 2, error: 'QuotaExceededError' });
  assert.deepEqual(plain(list), [{ id: 'old' }]);
});
test('сховище кинуло виняток (localStorage) — так само відкат', async () => {
  const ctx = sandbox();
  const added = evalInSandbox(ctx, '[{id:"n1"}]');
  const list = evalInSandbox(ctx, '[]'); list.push(added[0]);
  const r = plain(await ctx.importSaveDomain(async () => { throw new Error('quota'); }, list, added));
  assert.equal(r.ok, false); assert.equal(r.failed, 1); assert.equal(list.length, 0);
});
test('збережено: пам\'ять не чіпаємо, saved = кількість доданих', async () => {
  const ctx = sandbox();
  const added = evalInSandbox(ctx, '[{id:"n1"}]');
  const list = evalInSandbox(ctx, '[]'); list.push(added[0]);
  const r = plain(await ctx.importSaveDomain(async () => ({ success: true }), list, added));
  assert.deepEqual(r, { ok: true, saved: 1, failed: 0, error: null });
  assert.equal(list.length, 1);
});
test('нічого не додано й збереження впало: не помилка імпорту (0 втрачено)', async () => {
  const ctx = sandbox();
  const r = plain(await ctx.importSaveDomain(async () => ({ success: false, error: 'x' }), evalInSandbox(ctx, '[]'), evalInSandbox(ctx, '[]')));
  assert.equal(r.failed, 0);
});
test('підсумок: витрату не збережено, дохід збережено → без «Готово», з кількістю незбереженого', () => {
  const ctx = sandbox();
  const t = ctx.importSummaryText({ expenses: 0, incomes: 1, debts: 0 }, { expenses: 1, incomes: 0, debts: 0 });
  assert.doesNotMatch(t, /Готово/);
  assert.match(t, /Збережено: 0 витрат, 1 доходів, 0 записів боргів/);
  assert.match(t, /Не збережено на пристрої: 1 витрат/);
  assert.match(t, /ще раз/);
});
test('підсумок: усе збережено → «Готово. Імпортовано: …» як раніше', () => {
  const ctx = sandbox();
  assert.equal(ctx.importSummaryText({ expenses: 2, incomes: 1, debts: 3 }, { expenses: 0, incomes: 0, debts: 0 }),
    'Готово. Імпортовано: 2 витрат, 1 доходів, 3 записів боргів.');
});
