// Rev 2.32.564 (PAY-LINK-ID, клас C): «Оплатити» з картки ОЧ прив'язує платіж саме до цієї ОЧ, навіть якщо іншу ОЧ видалили на другому пристрої, поки форма відкрита.
// Сценарій власника (2.32.560–561): «Оплатити» 2-ї з трьох → на другому пристрої видалено 1-шу (синхронізація: pullAccountTombstone) → «Зберегти» прив'язувало до 3-ї. Мок Cloud, синтетичні дані.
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
  });
}
async function payFromCard(page, idx) {
  await page.evaluate((i) => openInstallmentEditor(i), idx);
  await page.locator('#idd-pay-now').click();
  await expect(page.locator('#expfielda7')).toHaveValue('Тест ОЧ Друга');
}
async function deleteOnOtherDevice(page, cloudId) {
  await page.evaluate((id) => pullAccountTombstone('installment', { id: id, deleted_at: new Date().toISOString() }), cloudId);
}
async function save(page) {
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.waitForTimeout(400);
  await page.locator('.submit-btn.expense').click();
  await page.waitForTimeout(600);
}

test('«Оплатити» 2-ї ОЧ, на іншому пристрої видалено 1-шу: платіж прив\'язано до 2-ї', async ({ page }) => {
  await boot(page);
  await payFromCard(page, 1);
  await page.locator('#f-amount').fill('1000');
  await deleteOnOtherDevice(page, 'c-1');
  expect(await page.evaluate(() => installmentAccounts.map(a => a.name))).toEqual(['Тест ОЧ Друга', 'Тест ОЧ Третя']);
  await save(page);
  const recs = await page.evaluate(() => expenses.map(e => ({ name: e.name, link: e.linkedInstallment || null })));
  expect(recs).toEqual([{ name: 'Тест ОЧ Друга', link: 'Тест ОЧ Друга' }]);
});

test('видалено саму вибрану ОЧ: іншу не підставлено, пояснення; друге «Зберегти» — без прив\'язки', async ({ page }) => {
  await boot(page);
  await payFromCard(page, 1);
  await page.locator('#f-amount').fill('1000');
  await deleteOnOtherDevice(page, 'c-2');
  await save(page);
  expect(await page.evaluate(() => expenses.length)).toBe(0);
  await expect(page.locator('#expfielda7')).toHaveValue('Тест ОЧ Друга');
  await expect(page.getByText(/ОЧ «Тест ОЧ Друга» видалено/)).toBeVisible();
  await save(page);
  const recs = await page.evaluate(() => expenses.map(e => ({ name: e.name, link: e.linkedInstallment || null })));
  expect(recs).toEqual([{ name: 'Тест ОЧ Друга', link: null }]);
});

test('рев\'ю В1: чернетка прив\'язаного платежу, ОЧ видалено до відновлення — пояснення на «Зберегти», не тиха втрата', async ({ page }) => {
  await boot(page);
  await payFromCard(page, 1);
  await page.locator('#f-amount').fill('1000');
  await page.evaluate(() => { window.__d = collectExpenseDraft(); resetExpenseForm(); });
  await deleteOnOtherDevice(page, 'c-2');
  await page.evaluate(() => applyExpenseDraft(window.__d, 'Відновлено', Date.now()));
  await save(page);
  expect(await page.evaluate(() => expenses.length)).toBe(0);
  await expect(page.getByText(/ОЧ «Тест ОЧ Друга» видалено/)).toBeVisible();
});

// Rev 2.32.575 (OLD-DRAFT-LINK): ретест власника — чернетка з 2.32.563 (лише позиція ОЧ) після зміни списку прив'язувалась до іншої ОЧ
test('стара чернетка без id ОЧ після зміни списку: прив\'язку не відновлено за позицією, просимо вибрати ОЧ заново', async ({ page }) => {
  await boot(page);
  await deleteOnOtherDevice(page, 'c-1');
  await page.evaluate(() => applyExpenseDraft({ name: 'Тест ОЧ Друга', amount: '1000', date: localDateISO(), category: '', subcategory: '', manualCat: false, manualSub: false, linkedInstallmentIdx: 1 }, 'Відновлено', Date.now()));
  expect(await page.evaluate(() => confirmedInstallmentLinkIdx)).toBe(-1);
  await expect(page.getByText('Виберіть ОЧ заново')).toBeVisible();
  expect(await page.evaluate(() => document.getElementById('installment-link-hint').classList.contains('suggest'))).toBe(true); // «Прив'язати» за назвою
  await save(page);
  const recs = await page.evaluate(() => expenses.map(e => ({ name: e.name, link: e.linkedInstallment || null })));
  expect(recs).toEqual([{ name: 'Тест ОЧ Друга', link: null }]);
});
