// JOURNAL-GUARD (Rev 2.32.661–664, C): незбережена правка рядка Журналу не губиться мовчки.
// 661: повторне «Редагувати» того самого рядка нічого не скидає. 662: рядок, що редагується, лишається видимим під пошуком/фільтром.
// 663: зміна місяця Журналу і закриття Журналу питають (діалог E1), якщо є зміни. 664: оновлення PWA чекає, поки є незбережене.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=two-devices');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && typeof cloudFamilyId !== 'undefined' && !!cloudFamilyId && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => switchTab('vytraty'));
  return errors;
}
const firstId = (page) => page.evaluate(() => { const r = document.querySelector('#records-list .expense-row[data-rec-id]'); return r && r.getAttribute('data-rec-id'); });
async function openEdit(page, id) {
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
}
test('661: повторне «Редагувати» (кнопка у свайпі й програмний шлях) не скидає введене й повертає фокус у поле', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await firstId(page);
  await openEdit(page, id);
  const field = page.locator('#edtfielda1-' + id);
  await field.fill('Нова назва 661');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  // шлях 1: програмний виклик, як з кнопки «Редагувати»
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Нова назва 661');
  expect(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.record-edit-panel')))).toBe(true);
  expect(await page.evaluate(() => activeEditDirty())).toBe(true);
  // шлях 2: справжній клік по кнопці у свайпі
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.locator('#records-list .expense-row-swipe:has([data-rec-id="' + id + '"]) .swipe-edit-btn').dispatchEvent('click');
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Нова назва 661');
  expect(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.record-edit-panel')))).toBe(true);
  expect(errors).toEqual([]);
});
async function openJournalWithEdit(page) {
  await page.evaluate(() => openJournal());
  await expect(page.locator('#journal-list .expense-row[data-rec-id]').first()).toBeVisible();
  const id = await page.evaluate(() => document.querySelector('#journal-list .expense-row[data-rec-id]').getAttribute('data-rec-id'));
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
  return id;
}
test('662: пошук, під який рядок не підпадає, не ховає рядок, що редагується; «Знайдено N» рахує лише збіги; після скасування фільтр діє як звичайно', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await openJournalWithEdit(page);
  await page.locator('#edtfielda1-' + id).fill('Правка 662');
  await page.evaluate(() => { const i = document.getElementById('journal-search-input'); i.value = 'qqqzzz-немає-такого'; onJournalSearchChange(); });
  await page.waitForTimeout(500);
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Правка 662'); // рядок на місці з правкою
  expect(await page.evaluate(() => document.getElementById('journal-search-summary').textContent)).toMatch(/Знайдено 0/);
  expect(await page.evaluate(() => !!document.querySelector('#journal-list .empty-state'))).toBe(false);
  await page.evaluate(() => cancelEditRecord());
  await page.waitForTimeout(500);
  expect(await page.evaluate((i) => !!document.getElementById('edtfielda1-' + i) || !!document.querySelector('#journal-list .expense-row[data-rec-id="' + i + '"]'), id)).toBe(false); // після скасування фільтр звичайний
  expect(await page.evaluate(() => !!document.querySelector('#journal-list .empty-state'))).toBe(true);
  expect(errors).toEqual([]);
});
