// OCH-DATA (Rev 2.32.599–603, C).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, over) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((over) => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Проба ОЧ', cloudId: 'c-1', initialAmount: 10000, termMonths: 10, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now }, over || {}));
    window.__m0 = m0;
    window.__E = (id, date, amount) => ({ id, name: 'платіж', amount, date, category: '', subcategory: '', createdAt: date + 'T10:00:00Z', updatedAt: date + 'T10:00:00Z', linkedInstallment: 'Проба ОЧ', linkedInstallmentId: 'c-1' });
    populateMonths(); renderAll(); switchTab('vytraty');
  }, over);
}
const seg = (page, id) => page.evaluate((id) => document.getElementById(id).getAttribute('data-value'), id);
const typeName = async (page, v) => { await page.evaluate((v) => { const el = document.getElementById('iddfielda1'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); };
test('599 X6: нова ОЧ — типові умови за назвою при введенні; ручний вибір не перезаписується', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => openAddInstallmentModal()).catch(() => {});
  await expect(page.locator('#installment-drawer.open')).toHaveCount(1);
  await typeName(page, 'PUMB Dyson');
  expect([await seg(page, 'idd-first'), await seg(page, 'idd-mode')]).toEqual(['next_month', 'manual']);
  await typeName(page, 'monobank Ноутбук');
  expect([await seg(page, 'idd-first'), await seg(page, 'idd-mode')]).toEqual(['same_day', 'auto']);
  await page.evaluate(() => ochSegPick('idd-mode', 'manual')); // користувач обрав сам
  await typeName(page, 'ПриватБанк Телефон');
  expect(await seg(page, 'idd-mode')).toBe('manual');
  await typeName(page, 'ПУМБ Диван');
  expect(await seg(page, 'idd-first')).toBe('next_month');
});
