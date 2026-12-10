// Rev 2.32.569 (OCH-SHEET-ID, клас C): відкрита шторка ОЧ діє саме на свою ОЧ, навіть якщо іншу ОЧ видалили на другому пристрої, поки шторка відкрита.
// Продовження PAY-LINK-ID (2.32.564): шторка тримала позицію (editingInstallmentIdx) → «Оплатити», «Зберегти», «Видалити» після зсуву списку діяли на сусідню ОЧ. Мок Cloud, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    const mk = (name, id) => ({ name, cloudId: id, initialAmount: 10000, termMonths: 10, payment: 1000, dueDay: 20, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now });
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push(mk('Тест ОЧ Перша', 'c-1'), mk('Тест ОЧ Друга', 'c-2'), mk('Тест ОЧ Третя', 'c-3'));
    renderAll(); switchTab('vytraty');
    openInstallmentEditor(1);
  });
  await expect(page.locator('#iddfielda1')).toHaveValue(/Друга/);
}
const tombstone = (page, id) => page.evaluate((cid) => pullAccountTombstone('installment', { id: cid, deleted_at: new Date().toISOString() }), id);
const names = (page) => page.evaluate(() => installmentAccounts.map(a => a.name));

test('«Оплатити» у шторці 2-ї ОЧ після видалення 1-ї на іншому пристрої — платіж для 2-ї', async ({ page }) => {
  await boot(page);
  await tombstone(page, 'c-1');
  await page.locator('#idd-pay-now').click();
  await expect(page.locator('#expfielda7')).toHaveValue('Тест ОЧ Друга');
});

test('«Зберегти» у шторці 2-ї ОЧ після видалення 1-ї — змінюється 2-га, 3-тя без змін', async ({ page }) => {
  await boot(page);
  await tombstone(page, 'c-1');
  await page.evaluate(() => { const el = document.getElementById('iddfielda1'); el.value = 'Тест ОЧ Друга нова'; el.dispatchEvent(new Event('input', { bubbles: true })); }); // поле в згорнутому «Договорі»
  await page.waitForTimeout(300);
  await page.locator('#idd-save').click();
  await page.waitForTimeout(600);
  expect(await names(page)).toEqual(['Тест ОЧ Друга нова', 'Тест ОЧ Третя']);
});

test('«Видалити ОЧ» у шторці 2-ї після видалення 1-ї — приховано 2-гу, не 3-тю', async ({ page }) => {
  await boot(page);
  await tombstone(page, 'c-1');
  await page.locator('#idd-delete').click();
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(400);
  const hidden = await page.evaluate(() => Object.keys(hiddenFrom).filter(k => !hiddenFrom[k].deletedAt).map(k => (hiddenFrom[k].accountName || '') + '|' + k));
  expect(hidden.some(k => /Друга|c-2/.test(k))).toBe(true);
  expect(hidden.some(k => /Третя|c-3/.test(k))).toBe(false);
});

test('видалено саму відкриту ОЧ: «Зберегти» не чіпає інші, пояснення, шторка закрита', async ({ page }) => {
  await boot(page);
  await tombstone(page, 'c-2');
  await page.evaluate(() => { const el = document.getElementById('iddfielda1'); el.value = 'Тест ОЧ Друга нова'; el.dispatchEvent(new Event('input', { bubbles: true })); }); // поле в згорнутому «Договорі»
  await page.waitForTimeout(300);
  await page.locator('#idd-save').click();
  await page.waitForTimeout(600);
  expect(await names(page)).toEqual(['Тест ОЧ Перша', 'Тест ОЧ Третя']);
  await expect(page.getByText(/ОЧ «Тест ОЧ Друга» видалено/)).toBeVisible();
  await expect(page.locator('#installment-drawer')).not.toHaveClass(/\bopen\b/);
});
