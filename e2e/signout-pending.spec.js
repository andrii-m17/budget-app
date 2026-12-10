// SIGNOUT-PENDING (C; ретест 2.32.564). Мок хмари, синтетичні дані.
// Діалог «Вийти» має попереджати про невідправлені зміни карток і ОЧ (хмара відхилила запис) і про витрату, що чекає «Повторити»; без попередження локальні правки не стираються.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  // хмара відхиляє запис у вибрані таблиці (читання працює)
  await page.evaluate(() => {
    window.__reject = [];
    const orig = window.MockCloud.fetch;
    window.MockCloud.fetch = function(){
      const a = arguments; const req = a[0]; const init = a[1] || {};
      const url = String(typeof req === 'string' ? req : (req && req.url) || '');
      const method = String(init.method || (req && req.method) || 'GET').toUpperCase();
      if (method !== 'GET' && window.__reject.some(t => url.indexOf('/rest/v1/' + t) !== -1)) return Promise.resolve(new Response(JSON.stringify({ message: 'rejected', code: '42501' }), { status: 403, headers: { 'content-type': 'application/json' } }));
      return orig.apply(window.MockCloud, a);
    };
  });
  await page.waitForTimeout(1500);
}
async function openSignOut(page) {
  await page.evaluate(() => { signOutCloudAccount(); });
  await expect(page.locator('#app-modal-confirm-btn')).toHaveText('Вийти');
  await page.locator('#app-modal-confirm-btn').click();
}
const signedIn = (page) => page.evaluate(() => !!(cloudSession && cloudSession.user));

test('ліміт картки відхилено хмарою: «Вийти» попереджає, «Скасувати» лишає сесію й правку', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.evaluate(() => { window.__reject = ['bank_accounts']; const a = bankAccounts.find(x => !x.nameTaken); a.creditLimit = 12345; a.updatedAt = new Date().toISOString(); return saveBankAccounts(); });
  await openSignOut(page);
  await expect(page.locator('#app-modal-confirm-btn')).toHaveText('Вийти все одно', { timeout: 20000 });
  await expect(page.locator('#app-modal-text')).toContainText('карток');
  await page.locator('#app-modal-cancel-btn').click();
  await page.waitForTimeout(600);
  expect(await signedIn(page)).toBe(true);
  expect(await page.evaluate(() => bankAccounts.some(x => x.creditLimit === 12345))).toBe(true);
});

test('витрата чекає «Повторити»: «Вийти» попереджає про неї', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.evaluate(() => {
    window.__reject = ['expenses'];
    const orig = window.saveExpenses; window.saveExpenses = function(){ return Promise.resolve({ success: false, error: 'QuotaExceededError' }); }; window.__origSave = orig;
    ADD_EXPENSE_PENDING.push({ id: 'sim-pending-1', name: 'Тест Інша', amount: 40, date: new Date().toISOString().slice(0, 10), category: 'Тест', subcategory: '', updatedAt: new Date().toISOString() });
  });
  await openSignOut(page);
  await expect(page.locator('#app-modal-confirm-btn')).toHaveText('Вийти все одно', { timeout: 30000 });
  await expect(page.locator('#app-modal-text')).toContainText('Повторити');
  await page.locator('#app-modal-cancel-btn').click();
  await page.waitForTimeout(600);
  expect(await signedIn(page)).toBe(true);
  expect(await page.evaluate(() => ADD_EXPENSE_PENDING.length)).toBe(1);
});

test('без невідправленого: «Вийти» не показує попередження про зміни', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.evaluate(() => { window.performSignOut = function(){ window.__signedOut = true; }; });
  await openSignOut(page);
  await page.waitForFunction(() => window.__signedOut === true, null, { timeout: 20000 });
});
