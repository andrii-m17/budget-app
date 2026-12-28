// LIVE-DATA (Rev 2.32.830–833): живі дані на відкритих екранах. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; hiddenFrom = {};
    window.__acc = (name, cloudId, o) => Object.assign({ name, cloudId, initialAmount: 3000, termMonths: 3, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-10', startDate: '2026-10-01', createdAt: now, updatedAt: now }, o || {});
    window.__exp = (id, date, amount, acc, o) => Object.assign({ id, name: 'Платіж', amount, date, category: CATEGORIES.find(c => c.active).name, subcategory: '', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId, createdAt: now, updatedAt: now }, o || {});
    window.__rec = (acc, month, balance) => ({ id: 'd-' + acc.cloudId + month, kind: 'installment', name: acc.name, accountId: acc.cloudId, month, balance, monthlyPayment: 1000, createdAt: now, updatedAt: now });
  });
  return errors;
}
const txt = (page, id) => page.locator('#' + id).evaluate(e => e.textContent.replace(/\s/g, ' '));

test('830 закрита ОЧ (залишок 5 ₴) не в сумі, відсотку й кількості; пропущені — «Не внесено», а не «Усі сплачено»', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const a = __acc('Тест закрита', 'c1', { initialAmount: 3005, startDate: '2026-08-01', firstMonth: '2026-08' });
    const b = __acc('Тест чинна', 'c2', { initialAmount: 12000, termMonths: 12, startDate: '2026-10-01' });
    installmentAccounts.push(a, b);
    ['2026-09', '2026-10', '2026-11'].forEach(m => expenses.push(__exp('e' + m, m + '-10', 1000, a)));
    debts.push(__rec(a, '2026-11', 1005), __rec(b, '2026-11', 9000));
    populateMonths(); selectedMonth = '2026-11'; renderAll(); switchTab('analytics');
  });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toBe('залишок 9 000 ₴');
  await page.evaluate(() => openInstSheet());
  const sheet = page.locator('#bal-sheet-inst-body');
  await expect(sheet).toContainText('1 активна');
  await expect(sheet).not.toContainText('Тест закрита');
  // залишків немає взагалі, а платежі пропущені
  await page.evaluate(() => { closeInstSheet(); debts.length = 0; expenses.length = 0; installmentAccounts.splice(0, 1); selectedMonth = '2026-12'; renderAll(); });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toMatch(/^Не внесено \d+ плат[іе]ж/);
  expect(errors).toEqual([]);
});

test('830 місяць оформлення з першим платежем наступного — «Внесків ще немає»', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    installmentAccounts.push(__acc('Тест новий', 'c3', { startDate: '2026-12-05', firstMonth: '2026-12', firstPayment: 'next_month' }));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('analytics');
  });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toBe('Внесків ще немає');
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); });
  await expect(page.locator('#installment-summary-pay')).toHaveText('Внесків ще немає');
  expect(errors).toEqual([]);
});
