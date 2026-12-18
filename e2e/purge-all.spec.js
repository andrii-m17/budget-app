// Rev 2.32.641 (PURGE-ALL): відповідь сервера record_purged для категорій, підкатегорій, слів, карток і ОЧ прибирає запис локально (як для витрат), без повторної вставки з новим id (синтетичні дані, мок).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return errors;
}
const CASES = [
  { name: 'категорія', table: 'categories', list: 'CATEGORIES', edit: 'x.type = x.type === "Гнучка" ? "Скорочувана" : "Гнучка";', push: 'pushCategoriesPilot', save: 'saveCategoriesLocal', pull: 'pullCategoriesCore' },
  { name: 'підкатегорія', table: 'subcategories', list: 'SUBCATEGORIES', edit: 'x.active = x.active === false;', push: 'pushSubcategoriesPilot', save: 'saveSubcategoriesLocal', pull: 'pullSubcategoriesCore' },
  { name: 'слово', table: 'dictionary', list: 'DICTIONARY', edit: 'x.kw = x.kw + "я";', push: 'pushDictionaryPilot', save: 'saveDictionaryLocal', pull: 'pullDictionaryCore' },
  { name: 'картка', table: 'bank_accounts', list: 'bankAccounts', edit: 'x.creditLimit = 7777;', push: 'pushBankAccountsPilot', save: 'saveBankAccountsLocal', pull: 'pullBankAccountsCore' },
  { name: 'ОЧ', table: 'installment_accounts', list: 'installmentAccounts', edit: 'x.initialAmount = (x.initialAmount || 0) + 1000;', push: 'pushInstallmentAccountsPilot', save: 'saveInstallmentAccountsLocal', pull: 'pullInstallmentAccountsCore' },
];
for (const c of CASES) {
  test('X1. ' + c.name + ': record_purged → запис прибрано локально, нового рядка на сервері немає', async ({ page }) => {
    test.setTimeout(90000);
    const errors = await boot(page);
    const info = await page.evaluate(async (c) => {
      const x = window[c.list] ? window[c.list].find(r => r.cloudId && !r.deletedAt) : null;
      const arr = eval(c.list); const rec = arr.find(r => r.cloudId && !r.deletedAt);
      if (!rec) return null;
      window.__pid = rec.cloudId; window.__pname = rec.name || rec.kw;
      return { id: rec.cloudId, n: arr.length, srv: window.MockCloud.state.tables[c.table].length };
    }, c);
    expect(info, 'у фікстурі є синхронізований запис').toBeTruthy();
    await page.evaluate((c) => { window.MockCloud.otherDevice({ table: c.table, id: window.__pid, op: 'harddelete' }); }, c);
    await page.evaluate(async (c) => { const arr = eval(c.list); const x = arr.find(r => r.cloudId === window.__pid); eval(c.edit); x.updatedAt = new Date().toISOString(); await eval(c.save + '()'); await eval(c.push + '()'); }, c);
    await page.waitForTimeout(800);
    const after = await page.evaluate((c) => ({ local: eval(c.list).some(r => r.cloudId === window.__pid || r.clientId === window.__pid), srvHas: window.MockCloud.state.tables[c.table].some(r => r.id === window.__pid), srvN: window.MockCloud.state.tables[c.table].length }), c);
    expect(after.local, 'прибрано локально').toBe(false);
    expect(after.srvHas, 'старий id не воскрес').toBe(false);
    expect(after.srvN, 'нового рядка не створено').toBe(info.srv - 1);
    await page.evaluate(async (c) => { await eval(c.push + '()'); await eval(c.pull + '()'); }, c);
    expect(await page.evaluate((c) => window.MockCloud.state.tables[c.table].length, c), 'повторна синхронізація теж не створює').toBe(info.srv - 1);
    expect(errors).toEqual([]);
  });
}

test('X2/X3. категорія з підкатегоріями й словами: гілка зникає, витрати лишаються з назвою; журнал видалених не повертає її зі старого списку', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const info = await page.evaluate(async () => {
    const cat = CATEGORIES.find(c => c.cloudId && !c.deletedAt && SUBCATEGORIES.some(s => s.category === c.name && s.cloudId));
    if (!cat) return null;
    const used = expenses.filter(e => e.category === cat.name).length;
    window.__pid = cat.cloudId; window.__pname = cat.name;
    window.MockCloud.otherDevice({ table: 'categories', id: cat.cloudId, op: 'harddelete' });
    const old = JSON.parse(JSON.stringify(CATEGORIES));
    cat.type = cat.type === 'Гнучка' ? 'Скорочувана' : 'Гнучка'; cat.updatedAt = new Date().toISOString(); await saveCategoriesLocal(); await pushCategoriesPilot(); await new Promise(r => setTimeout(r, 600)); // відповідь record_purged обробляється асинхронно
    return { used, subsBefore: SUBCATEGORIES.filter(s => s.category === cat.name).length, expAfter: expenses.filter(e => e.category === cat.name).length, subsAfter: SUBCATEGORIES.filter(s => s.category === cat.name).length, catGone: !CATEGORIES.some(c => c.cloudId === cat.cloudId), words: DICTIONARY.filter(d => d.cat === cat.name).length, filtered: filterPurgedTaxonomy(old, readPurgedTaxonomy(), 'categoryIds').some(c => c.cloudId === cat.cloudId) };
  });
  expect(info, 'є категорія з підкатегоріями').toBeTruthy();
  expect(info.catGone).toBe(true);
  expect(info.subsAfter, 'підкатегорії гілки прибрано').toBe(0);
  expect(info.words, 'слова гілки прибрано').toBe(0);
  expect(info.expAfter, 'витрати не губляться').toBe(info.used);
  expect(info.filtered, 'зі старого списку (імпорт/відновлення) категорія не повертається').toBe(false);
  expect(errors).toEqual([]);
});

test('X5. дві однойменні картки: видалена на іншому пристрої зникає за id, друга з боргами без змін, повторної вставки немає', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const a = bankAccounts.find(x => x.cloudId && !x.deletedAt); if (!a) return null;
    const sib = JSON.parse(JSON.stringify(a)); sib.cloudId = 'sib-' + a.cloudId.slice(4); delete sib.serverBase; sib.syncedUpdatedAt = sib.updatedAt;
    bankAccounts.push(sib); await saveBankAccountsLocal();
    const sibDebts = debts.filter(d => d.kind === 'card' && d.accountId === sib.cloudId).length + 0;
    const d0 = { id: 'dsib-1', kind: 'card', name: a.name, month: debts[0] ? debts[0].month : '2026-01', accountId: sib.cloudId, amount: 100, updatedAt: new Date().toISOString() };
    debts.push(d0);
    const nameDebtsBefore = debts.filter(d => d.kind === 'card' && d.name === a.name && d.accountId !== a.cloudId).length;
    const srv0 = window.MockCloud.state.tables.bank_accounts.length;
    window.MockCloud.otherDevice({ table: 'bank_accounts', id: a.cloudId, op: 'harddelete' });
    await onRecordPurged("bank_accounts", [a.cloudId]); // відповідь сервера (однойменні записи пушем не відправляються, тож обробник викликаємо напряму)
    await new Promise(r => setTimeout(r, 800));
    return { goneA: !bankAccounts.some(x => x.cloudId === a.cloudId), sibKept: bankAccounts.some(x => x.cloudId === sib.cloudId), sibDebtKept: debts.some(d => d.id === 'dsib-1'), srvA: window.MockCloud.state.tables.bank_accounts.some(x => x.id === a.cloudId), srvDelta: window.MockCloud.state.tables.bank_accounts.length - srv0 };
  });
  expect(r).toBeTruthy();
  expect(r.goneA).toBe(true); expect(r.sibKept).toBe(true); expect(r.sibDebtKept).toBe(true);
  expect(r.srvA).toBe(false); expect(r.srvDelta).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
