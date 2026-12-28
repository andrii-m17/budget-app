// OCH-ANCHOR (Rev 2.32.828+, C, гроші). Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, acc, checks, recs) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(([a, ch, rc]) => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Тест ОЧ', cloudId: 'c1', dueDay: 10, payMode: 'manual', createdAt: now, updatedAt: now }, a));
    ch.forEach(([date, amount], i) => expenses.push({ id: 'k' + i, name: 'п', amount: amount, date: date, category: '', linkedInstallment: 'Тест ОЧ', linkedInstallmentId: 'c1', createdAt: now, updatedAt: now }));
    rc.forEach((r) => debts.push(Object.assign({ name: 'Тест ОЧ', kind: 'installment', accountId: 'c1', updatedAt: now }, r)));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  }, [acc, checks, recs]);
}
const open = async (page) => { await page.evaluate(() => openInstallmentEditor(0)); await page.waitForTimeout(600); };

test('828 «Сплачено N з M» у шторці — за закритими внесками, а не за залишком', async ({ page }) => {
  await boot(page, { initialAmount: 15000, termMonths: 10, payment: 1500, firstMonth: '2026-05', startDate: '2026-05-01' },
    ['05', '06', '07', '08', '09', '10', '11'].map((m) => ['2026-' + m + '-10', 2000]), []);
  await open(page);
  await expect(page.locator('#idd-prog-txt')).toContainText('Сплачено 7 з 10');
  await expect(page.locator('#idd-sub')).toContainText('7 з 10');
  await expect(page.locator('#idd-ovals .och-oval.on')).toHaveCount(7);
});
test('828 сума за місяць без витрати й запису — та сама в рядку, підсумку й шторці, і не більша за борг', async ({ page }) => {
  await boot(page, { initialAmount: 15000, termMonths: 8, payment: null, firstMonth: '2026-09', startDate: '2026-09-01' },
    [['2026-09-10', 2000], ['2026-10-10', 2000], ['2026-11-10', 2000]],
    ['2026-09', '2026-10', '2026-11'].map((month) => ({ month: month, balance: null, monthlyPayment: 2000 })));
  await expect(page.locator('#installment-row-0 .cdr-amounts')).toContainText(/2\s000/);
  await expect(page.locator('#installment-summary-pay')).toContainText(/з\s*2\s000/);
  await open(page);
  await expect(page.locator('#idd-month-txt')).toContainText(/2\s000/);
  await page.evaluate(() => { closeInstallmentEditor(); installmentAccounts[0].initialAmount = 6500; renderAll(); populateInstallmentTable(); }); // борг 500 при внеску 2 000
  await expect(page.locator('#installment-row-0 .cdr-amounts')).toContainText(/500/);
  await expect(page.locator('#installment-row-0 .cdr-amounts')).not.toContainText(/2\s000/);
});
