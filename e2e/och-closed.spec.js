// OCH-CLOSED (Rev 2.32.820): сплачена ОЧ зникає з наступного місяця й лежить у «Закритих ОЧ». Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test('820 закрити → «Закриті ОЧ» → видалити платіж → повернулась; «Видалити назавжди»', async ({ page }) => {
  test.setTimeout(90000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; hiddenFrom = {};
    const acc = (name, cloudId) => ({ name, cloudId, initialAmount: 3000, termMonths: 3, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-10', startDate: '2026-10-01', createdAt: now, updatedAt: now });
    installmentAccounts.push(acc('Тест пральна машина', 'c1'), acc('Тест чинна', 'c2'));
    installmentAccounts[1].termMonths = 12; installmentAccounts[1].initialAmount = 12000;
    ['2026-10', '2026-11'].forEach(m => expenses.push({ id: 'e-' + m, name: 'Платіж', amount: 1000, date: m + '-10', category: CATEGORIES.find(c => c.active).name, subcategory: '', linkedInstallment: 'Тест пральна машина', linkedInstallmentId: 'c1', createdAt: now, updatedAt: now }));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
  const link = page.locator('#och-closed-link'), table = page.locator('#installment-table'), screen = page.locator('#och-closed-screen');
  await expect(link).toBeHidden();
  // останній платіж
  await page.evaluate(() => { const c = installmentAccounts[0]; expenses.push(Object.assign({}, expenses[0], { id: 'e-last', date: '2026-12-10' })); renderAll(); offerHidePaidOffInstallment(c.name); });
  await expect(page.getByText('ОЧ закрито. З січня вона буде в «Закритих ОЧ»')).toBeVisible();
  await expect(table).toContainText('Тест пральна машина'); // грудень без змін
  await page.evaluate(() => { selectedMonth = '2027-01'; renderAll(); });
  await expect(table).not.toContainText('Тест пральна машина');
  await expect(link).toBeVisible();
  await link.click();
  await expect(screen).toContainText('Закрито в грудні 2026');
  await screen.locator('.ochc-row').click();
  await expect(screen.locator('.ochc-more')).toContainText('3 місяці');
  await expect(screen.locator('.ochc-more')).toContainText('Внесено платежів3');
  await page.screenshot({ path: 'docs/ui/och-closed/closed-dark-390.png' });
  // видалили платіж → повернулась сама, на сервер і в hiddenFrom нічого не писалось
  await page.evaluate(() => { expenses.find(e => e.id === 'e-last').deletedAt = new Date().toISOString(); closeClosedOchScreen(); renderAll(); });
  await expect(table).toContainText('Тест пральна машина');
  await expect(link).toBeHidden();
  expect(await page.evaluate(() => Object.keys(hiddenFrom).length)).toBe(0);
  // «Видалити назавжди» з чинним підтвердженням
  await page.evaluate(() => { delete expenses.find(e => e.id === 'e-last').deletedAt; renderAll(); });
  await link.click();
  await screen.locator('.ochc-row').click();
  await screen.locator('.ochc-purge').click();
  await expect(page.locator('#app-modal')).toContainText('Видалити назавжди?');
  await page.locator('#app-modal').getByRole('button', { name: 'Видалити назавжди' }).click();
  await expect.poll(() => page.evaluate(() => installmentAccounts.map(a => a.name))).toEqual(['Тест чинна']);
  await expect(screen).toContainText('Закритих ОЧ немає');
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).length)).toBe(3);
  expect(errors).toEqual([]);
});
