// OCH-SAFE (Rev 2.32.823+, C, гроші й видалення). Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Тест ОЧ', cloudId: 'c1', initialAmount: 5000, termMonths: 5, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-10', startDate: '2026-10-01', createdAt: now, updatedAt: now });
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
}
const date = (page) => page.locator('#f-date');

test('823 «Платежі → Внести»: після запису й повернення звичайна витрата — сьогодні', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { switchTab('analytics'); openPaymentsScreen(); payWaitPay({ name: 'Тест ОЧ', accountId: 'c1', month: '2026-10' }); });
  await expect(date(page)).toHaveValue('2026-10-10');
  await page.evaluate(() => addExpense()); await page.waitForTimeout(900);
  await page.evaluate(() => { closePaymentsScreen(); switchTab('vytraty'); });
  await expect(date(page)).toHaveValue('2026-12-15');
});
test('823 стос із затримкою запису 1200 мс: наступна витрата, яку вже вводять, — сьогодні', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { openInstallmentEditor(0); }); await page.waitForTimeout(600);
  await page.locator('#idd-stack .ids-pay').click(); await page.waitForTimeout(500);
  await expect(date(page)).toHaveValue('2026-10-10');
  await page.evaluate(async () => {
    const save = window.saveRecordSafely;
    window.saveRecordSafely = async (...a) => { await new Promise((r) => setTimeout(r, 1200)); return save(...a); };
    const p = addExpense();
    await new Promise((r) => setTimeout(r, 300));
    const f = document.getElementById('expfielda7'); f.value = 'Хліб'; f.dispatchEvent(new Event('input', { bubbles: true }));
    await p;
  });
  await expect(page.locator('#expfielda7')).toHaveValue('Хліб');
  await expect(date(page)).toHaveValue('2026-12-15');
  expect(await page.evaluate(() => expenses.map((e) => e.date))).toEqual(['2026-10-10']);
});
test('823 дату, змінену вручну, не чіпаємо; спорожнена форма внеску — знову сьогодні', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { switchTab('vytraty'); document.getElementById('f-date').value = '2026-12-01'; rolloverState.dateManual = true; rolloverState.dateSource = 'manual';
    document.getElementById('expfielda7').value = 'Хліб'; document.getElementById('f-amount').value = '50'; });
  await page.evaluate(() => addExpense()); await page.waitForTimeout(700);
  await expect(date(page)).toHaveValue('2026-12-01');
  await page.evaluate(() => { document.getElementById('expfielda7').value = 'ОЧ'; rolloverState.dateSource = 'schedule'; document.getElementById('f-date').value = '2026-10-10'; document.getElementById('expfielda7').value = ''; saveExpenseDraft(); });
  await expect(date(page)).toHaveValue('2026-12-15');
});
