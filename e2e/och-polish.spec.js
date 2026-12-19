// OCH-POLISH (Rev 2.32.665+, C): доробки ОЧ за ретестом. Синтетичні дані, мок.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture) {
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=' + (fixture || 'empty'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  return errors;
}
// ОЧ зі стартом у поточному місяці (день 20), 600 з 1000 уже внесено
const SEED_P1 = () => {
  const t = kyivTodayISO(); const now = t.slice(0, 4) + '-01-01T08:00:00.000Z';
  const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 20, firstMonth: t.slice(0, 7), startDate: t.slice(0, 7) + '-20', firstPayment: 'sameMonth', createdAt: now, updatedAt: now };
  installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
  expenses.push({ id: crypto.randomUUID(), name: 'Проба ОЧ', amount: 600, date: t, category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: 'Проба ОЧ', createdAt: now, updatedAt: now });
  populateMonths(); renderAll();
};
test('П1: «Облік → Оплатити» підставляє залишок внеску (400), а не повну суму (1000); так само, як «Платежі»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await page.evaluate(SEED_P1);
  const pay = await page.evaluate(() => {
    const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: kyivTodayISO(), horizonDays: 40, isHidden: () => false });
    const it = up.items.concat(up.unconfirmed, up.later).find(i => i.kind === 'installment'); return it && it.amount;
  });
  expect(pay).toBe(400);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  await page.waitForTimeout(400);
  expect((await page.locator('#f-amount').inputValue()).replace(/\s|\u00a0/g, '')).toBe('400');
  expect(errors).toEqual([]);
});
