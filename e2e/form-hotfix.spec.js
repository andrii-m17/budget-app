// Rev 2.32.679 (FORM-HOTFIX П1): помаранчевої підсвітки порожніх полів немає; на першому порожньому — фокус (зелена рамка). Мок, синтетичні дані.
const { test, expect } = require('@playwright/test');
async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
}
async function openCard(page) {
  await page.evaluate(() => {
    const now = new Date().toISOString();
    bankAccounts.push({ name: 'FH Картка', creditLimit: 50000, paymentDay: 10, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'fh-card' });
    populateBankDebtTable(); switchTab('accounting'); switchAccountingTab('debts');
    openCardDebtEditor(bankAccounts.findIndex(a => a.name === 'FH Картка'));
  });
  await page.waitForTimeout(900);
}
const orange = (page) => page.evaluate(() => [...document.querySelectorAll('#card-debt-drawer .ff, #card-debt-drawer input')].filter(e => /245, 158, 11|0\.960784 0\.619608 0\.043137/.test(getComputedStyle(e).boxShadow) || /245, 158, 11/.test(getComputedStyle(e).borderTopColor)).length);
for (const scheme of ['dark', 'light']) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });
    test(`П1 (${scheme}): шторка картки «не внесено» — жодної помаранчевої рамки; фокус на першому порожньому полі`, async ({ page }) => {
      test.setTimeout(60000);
      await boot(page);
      if (scheme === 'light') await page.evaluate(() => { try { setTheme('light'); } catch (e) {} });
      await openCard(page);
      expect(await orange(page)).toBe(0);
      expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('cdd-balance');
      expect(typeof (await page.evaluate(() => typeof hintField))).toBe('string');
      expect(await page.evaluate(() => typeof hintField)).toBe('undefined');
      if (scheme === 'dark') await page.screenshot({ path: 'e2e-results/form-hotfix-dark-390.png' });
    });
  });
}
