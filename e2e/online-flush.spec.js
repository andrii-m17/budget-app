// ONLINE-FLUSH (Rev 2.32.562, C): мережа повертається за кілька секунд після офлайн-зміни ліміту картки чи терміну ОЧ — зміна йде на сервер одразу, а не через ≥ 30 с (обмеження інтервалу перевірки «голів»). Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.addInitScript(() => { window.__offline = false; Object.defineProperty(navigator, 'onLine', { get: () => !window.__offline, configurable: true }); });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.evaluate(() => { const orig = window.MockCloud.fetch; window.MockCloud.fetch = function(){ const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if(window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('offline')); return orig.apply(window.MockCloud, a); }; });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); });
}
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
const goOnline = (page) => page.evaluate(() => { window.__offline = false; window.dispatchEvent(new Event('online')); });

test('ліміт картки: офлайн-зміна доходить на сервер за кілька секунд після появи мережі', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.evaluate(async () => { await addBankAccount('Тест Ліміт', 20000); });
  await page.waitForFunction(() => (MockCloud.state.tables.bank_accounts || []).some(r => r.name === 'Тест Ліміт'), null, { timeout: 10000 });
  await page.evaluate(() => syncCheck('test', { force: true })); await page.waitForTimeout(500); // недавня перевірка: наступна звичайна обмежена 30 с
  const i = await page.evaluate(() => bankAccounts.findIndex(a => a.name === 'Тест Ліміт'));
  await page.evaluate(() => { window.__offline = true; window.dispatchEvent(new Event('offline')); });
  await page.evaluate((i) => openCardDebtEditor(i), i); await page.waitForTimeout(600);
  await setVal(page, 'cdd-limit', '23 456');
  await page.evaluate(() => saveCardDebtDrawer()); await page.waitForTimeout(600);
  expect(await page.evaluate((i) => bankAccounts[i].creditLimit, i)).toBe(23456);
  await page.waitForTimeout(2000);
  await goOnline(page);
  await page.waitForFunction(() => (MockCloud.state.tables.bank_accounts || []).some(r => r.name === 'Тест Ліміт' && Number(r.credit_limit) === 23456), null, { timeout: 8000 });
});
test('термін ОЧ: офлайн-зміна доходить на сервер за кілька секунд після появи мережі', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.evaluate(async () => { await addInstallmentAccount('Тест Термін', 12000); });
  await page.waitForFunction(() => (MockCloud.state.tables.installment_accounts || []).some(r => r.name === 'Тест Термін'), null, { timeout: 10000 });
  await page.evaluate(() => syncCheck('test', { force: true })); await page.waitForTimeout(500);
  const i = await page.evaluate(() => installmentAccounts.findIndex(a => a.name === 'Тест Термін'));
  await page.evaluate(() => { window.__offline = true; window.dispatchEvent(new Event('offline')); });
  await page.evaluate((i) => openInstallmentEditor(i), i); await page.waitForTimeout(600);
  await setVal(page, 'idd-term', '18');
  await page.evaluate(() => saveInstallmentDrawer()); await page.waitForTimeout(600);
  expect(await page.evaluate((i) => installmentAccounts[i].termMonths, i)).toBe(18);
  await page.waitForTimeout(2000);
  await goOnline(page);
  await page.waitForFunction(() => (MockCloud.state.tables.installment_accounts || []).some(r => r.name === 'Тест Термін' && Number(r.term_months) === 18), null, { timeout: 8000 });
});
