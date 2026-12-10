// SAVE-TERMS (Rev 2.32.560, C; ретест 2.32.558): умови картки (ліміт) і розстрочки (термін) не показують «Збережено», якщо зміну не записано ні на пристрої, ні в хмарі. Шторка лишається відкритою з новим значенням, повтор зберігає. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); });
}
// Пристрій: сховище рахунків відмовляє (QuotaExceededError); мережа моку вимкнена
async function breakAll(page) {
  await page.evaluate(() => {
    window.__quota = true;
    const b = saveBankAccountsLocal, i = saveInstallmentAccountsLocal, d = saveDebts;
    saveBankAccountsLocal = function(){ return window.__quota ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : b(); };
    saveInstallmentAccountsLocal = function(){ return window.__quota ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : i(); };
    saveDebts = function(){ return window.__quota ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : d(); };
    const orig = window.MockCloud.fetch; window.__offline = true;
    window.MockCloud.fetch = function(){ const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if(window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('offline')); return orig.apply(window.MockCloud, a); };
  });
}
const toastText = (page) => page.evaluate(() => { const h = document.getElementById('success-toast-host'); return h ? h.textContent : ''; });
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);

test('ліміт картки: не збережено ніде — шторка відкрита з новим лімітом, у пам\'яті старий, без «Збережено»; повтор зберігає', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await page.evaluate(async () => { await addBankAccount('Тест Картка', 20000); });
  const i = await page.evaluate(() => bankAccounts.findIndex(a => a.name === 'Тест Картка'));
  await page.evaluate((i) => openCardDebtEditor(i), i); await page.waitForTimeout(700);
  await breakAll(page);
  await setVal(page, 'cdd-limit', '23 456');
  await page.evaluate(() => saveCardDebtDrawer());
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(true);
  expect((await page.inputValue('#cdd-limit')).replace(/\s/g, '')).toBe('23456');
  expect(await page.evaluate((i) => bankAccounts[i].creditLimit, i)).toBe(20000);
  const t = await toastText(page);
  expect(t).not.toContain('Збережено');
  expect(t).toContain('не збережено');
  await page.evaluate(() => { window.__quota = false; window.__offline = false; });
  await page.evaluate(() => saveCardDebtDrawer());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  expect(await page.evaluate((i) => bankAccounts[i].creditLimit, i)).toBe(23456);
});
test('термін розстрочки: не збережено ніде — шторка відкрита з новим терміном, у пам\'яті старий, без «Збережено»; повтор зберігає', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await page.evaluate(async () => { await addInstallmentAccount('Тест Розстрочка', 12000); });
  const i = await page.evaluate(() => installmentAccounts.findIndex(a => a.name === 'Тест Розстрочка'));
  await page.evaluate((i) => openInstallmentEditor(i), i); await page.waitForTimeout(700); // спершу звичайне збереження терміну 12 через шторку
  await setVal(page, 'idd-term', '12'); await page.evaluate(() => saveInstallmentDrawer()); await page.waitForTimeout(800);
  expect(await page.evaluate((i) => installmentAccounts[i].termMonths, i)).toBe(12);
  await page.evaluate((i) => openInstallmentEditor(i), i); await page.waitForTimeout(700);
  await breakAll(page);
  await setVal(page, 'idd-term', '18');
  await page.evaluate(() => saveInstallmentDrawer());
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getElementById('installment-drawer').classList.contains('open'))).toBe(true);
  expect(await page.inputValue('#idd-term')).toBe('18');
  expect(await page.evaluate((i) => installmentAccounts[i].termMonths, i)).toBe(12);
  const t = await toastText(page);
  expect(t).not.toContain('Збережено');
  expect(t).toContain('не збережено');
  await page.evaluate(() => { window.__quota = false; window.__offline = false; });
  await page.evaluate(() => saveInstallmentDrawer());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.getElementById('installment-drawer').classList.contains('open'))).toBe(false);
  expect(await page.evaluate((i) => installmentAccounts[i].termMonths, i)).toBe(18);
});
test('ліміт картки: сховище відмовляє, але хмара на зв\'язку — зміна в хмарі, шторка закривається, ліміт новий', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await page.evaluate(async () => { await addBankAccount('Тест Хмара', 20000); });
  await page.waitForTimeout(1500); // картка дійшла в хмару (має id)
  const i = await page.evaluate(() => bankAccounts.findIndex(a => a.name === 'Тест Хмара'));
  await page.evaluate((i) => openCardDebtEditor(i), i); await page.waitForTimeout(700);
  await breakAll(page);
  await page.evaluate(() => { window.__offline = false; });
  await setVal(page, 'cdd-limit', '30 000');
  await page.evaluate(() => saveCardDebtDrawer());
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  expect(await page.evaluate((i) => bankAccounts[i].creditLimit, i)).toBe(30000);
});
test('перейменування картки: збій — без «Збережено»; повтор записує нову назву на пристрій (рев\'ю Р1)', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await page.evaluate(async () => { await addBankAccount('Тест Стара', 20000); });
  const i = await page.evaluate(() => bankAccounts.findIndex(a => a.name === 'Тест Стара'));
  await page.evaluate((i) => openCardDebtEditor(i), i); await page.waitForTimeout(700);
  await breakAll(page);
  await setVal(page, 'cddfielda1', 'Тест Нова');
  await page.evaluate(() => saveCardDebtDrawer()); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(true);
  expect(await toastText(page)).not.toContain('Збережено');
  await page.evaluate(() => { window.__quota = false; window.__offline = false; window.__saved = null; const b = saveBankAccountsLocal; saveBankAccountsLocal = function(){ window.__saved = JSON.stringify(bankAccounts.map(a => a.name)); return b(); }; });
  await page.evaluate(() => saveCardDebtDrawer()); await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  expect(await page.evaluate(() => window.__saved)).toContain('Тест Нова');
});
test('нова картка: не збережено ніде — шторка лишається з введеним, картки в пам\'яті немає; повтор створює одну', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await breakAll(page);
  await page.evaluate(() => openAddBankModal()); await page.waitForTimeout(700);
  const opened = await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'));
  test.skip(!opened, 'шторку створення картки відкрито інакше');
  await setVal(page, 'cddfielda1', 'Тест Створення'); await setVal(page, 'cdd-limit', '15 000');
  await page.evaluate(() => saveCardDebtDrawer()); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(true);
  expect(await page.evaluate(() => bankAccounts.filter(a => a.name === 'Тест Створення').length)).toBe(0);
  expect(await toastText(page)).toContain('Картку не збережено');
  await page.evaluate(() => { window.__quota = false; window.__offline = false; });
  await page.evaluate(() => saveCardDebtDrawer()); await page.waitForTimeout(800);
  expect(await page.evaluate(() => bankAccounts.filter(a => a.name === 'Тест Створення').length)).toBe(1);
});
