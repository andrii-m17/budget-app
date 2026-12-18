// Rev 2.32.629 (LOGIN-LAST, клас C): вхід — остання явна спроба; кнопка зайнята на час запиту; помилка лише для своєї спроби. Мережі немає (підмінений signInWithPassword).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.beforeEach(async ({ page }) => { await installClock(page); });

async function boot(page) {
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    window.__calls = [];
    window.__af = new Set(); const _m = Element.prototype.matches; Element.prototype.matches = function (sel) { if (sel === ':-webkit-autofill') return window.__af.has(this.id); return _m.call(this, sel); };
    window.loadSupabaseSdk = async function () {};
    window.getSupabaseClient = function () { return { auth: { signInWithPassword: function (a) { window.__calls.push(a.password); return new Promise(r => setTimeout(() => r(a.password === 'good' ? { error: null } : { error: { message: 'bad creds' } }), 1200)); } } }; };
    window.openProfileLoginDrawer();
  });
  await page.waitForTimeout(500);
}

test('629 X4: пароль виправлено під час запиту → після відповіді йде друга спроба з новим паролем; перша помилка не показується', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.locator('#cldfielda1').fill('a@x.test');
  await page.locator('#cloud-password').fill('bad');
  await page.locator('#cloud-password').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.locator('#cloud-password').fill('good');
  await page.keyboard.press('Enter'); // явна друга спроба під час першого запиту
  await page.waitForTimeout(1200); // відповідь на першу вже прийшла
  expect(await page.evaluate(() => document.getElementById('cloud-auth-error').textContent)).toBe(''); // стара помилка над новим введенням не з'являється
  await page.waitForFunction(() => window.__calls.length === 2, null, { timeout: 8000 });
  expect(await page.evaluate(() => window.__calls)).toEqual(['bad', 'good']);
});
test('629: на час запиту кнопка «Увійти» зайнята (aria-busy), потім звільняється', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.locator('#cldfielda1').fill('a@x.test');
  await page.locator('#cloud-password').fill('bad');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelector('#cloud-login-form-el button[type="submit"]').getAttribute('aria-busy'))).toBe('true');
  await page.waitForFunction(() => document.querySelector('#cloud-login-form-el button[type="submit"]').getAttribute('aria-busy') !== 'true', null, { timeout: 5000 });
  await expect(page.locator('#cloud-auth-error')).toContainText('Не вдалося увійти');
});
test('629: те саме введення двічі під час запиту — один виклик (як раніше)', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.locator('#cldfielda1').fill('a@x.test');
  await page.locator('#cloud-password').fill('bad');
  await page.locator('#cloud-password').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => window.__calls.length)).toBe(1);
});
