// Rev 2.32.572 (PAY-MARK-ID) і 2.32.573 (PAY-MARK-SAVE), клас C: «Позначити сплаченим» у «Платежах» — саме для своєї картки й лише після справжнього запису.
// Сценарії власника (ретест 2.32.564): 1) шторку платежу 400 ₴ відкрито, на іншому пристрої картку перейменовано й додано нову зі старою назвою (777 ₴) → позначалась нова; 2) офлайн + сховище відмовляє → «Позначено сплаченим», платіж зникав, після перечитування знову «не внесено». Мок Cloud, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO()), day = +localDateISO().slice(8, 10);
    bankAccounts.length = 0; debts.length = 0;
    bankAccounts.push({ name: 'Тест Картка', cloudId: 'b-1', clientId: 'b-1', limit: 20000, paymentDay: day, createdAt: now, updatedAt: now });
    debts.push({ id: 'd-1', kind: 'card', name: 'Тест Картка', accountId: 'b-1', month: m0, balance: 5000, minPayment: 400, minPaymentDone: false, createdAt: now, updatedAt: now });
    await saveDebts(); renderAll();
    openPaymentsScreen(null);
  });
  await page.waitForTimeout(500);
  await page.locator('#payments-screen .pay-line', { hasText: 'Тест Картка' }).first().click();
  await expect(page.locator('#pay-action-drawer')).toHaveClass(/\bopen\b/);
}
const done = (page) => page.evaluate(() => debts.filter(d => d.kind === 'card' && !d.deletedAt).map(d => d.name + ':' + d.minPayment + ':' + !!d.minPaymentDone));

test('PAY-MARK-ID: картку перейменовано й додано нову зі старою назвою — сплаченою стає початкова (400 ₴)', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    bankAccounts[0].name = 'Тест Картка Інша'; debts[0].name = 'Тест Картка Інша'; // перейменування з іншого пристрою (каскад на борги)
    bankAccounts.push({ name: 'Тест Картка', cloudId: 'b-2', clientId: 'b-2', limit: 10000, paymentDay: 1, createdAt: now, updatedAt: now });
    debts.push({ id: 'd-2', kind: 'card', name: 'Тест Картка', accountId: 'b-2', month: m0, balance: 3000, minPayment: 777, minPaymentDone: false, createdAt: now, updatedAt: now });
  });
  await page.locator('#pay-action-primary').click();
  await page.waitForTimeout(500);
  expect(await done(page)).toEqual(['Тест Картка Інша:400:true', 'Тест Картка:777:false']);
});

test('PAY-MARK-SAVE: офлайн + сховище відмовляє — без «Позначено сплаченим», шторка відкрита, позначки нема; повтор зберігає', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await page.evaluate(() => {
    window.__quota = true; const d = saveDebts;
    saveDebts = function(){ return window.__quota ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : d(); };
    const orig = window.MockCloud.fetch; window.__offline = true;
    window.MockCloud.fetch = function(){ const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if(window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('offline')); return orig.apply(window.MockCloud, a); };
  });
  await page.locator('#pay-action-primary').click();
  // очікування хмари SAVE_KEEP_CLOUD_MS (15 с), далі тост відмови
  await expect(page.getByText('Позначку не збережено')).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('Позначено сплаченим')).toHaveCount(0);
  expect(await done(page)).toEqual(['Тест Картка:400:false']);
  await expect(page.locator('#pay-action-drawer')).toHaveClass(/\bopen\b/);
  await page.evaluate(() => { window.__quota = false; window.__offline = false; });
  await page.locator('#pay-action-primary').click();
  await page.waitForTimeout(800);
  expect(await done(page)).toEqual(['Тест Картка:400:true']);
  await expect(page.locator('#pay-action-drawer')).not.toHaveClass(/\bopen\b/);
});
