// Rev 2.32.555–557: три дефекти з прогону 2.32.553 — «×» після порожнього пошуку, фокус після Escape, текст для пошкодженого Excel.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1000);
}
test('SEARCH-CLEAR: пошук без результатів → «×» → записи місяця знову видно', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { switchTab('vytraty'); openJournal(); });
  const rows = () => page.locator('#journal-list .empty-state').count();
  await expect.poll(rows).toBe(0);
  const before = await page.locator('#journal-list').innerHTML();
  await page.fill('#journal-search-input', 'жжжжжж');
  await expect(page.locator('#journal-list .es-title')).toHaveText('Нічого не знайдено');
  await page.click('#journal-search-clear');
  await expect.poll(rows).toBe(0);
  expect(await page.locator('#journal-list').innerHTML()).toBe(before);
});
test('ESC-FOCUS: шторку відкрито з клавіатури → Escape → фокус на кнопці-тригері', async ({ page }) => {
  await boot(page);
  const btn = page.locator('button.gear-btn[onclick="openSettings()"]');
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#settings-drawer')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings-drawer')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.matches('button.gear-btn[onclick="openSettings()"]'))).toBe(true);
});
test('XLS-BROKEN: пошкоджений і «не таблиця» файли дають зрозумілий текст, кількість витрат не змінюється', async ({ page }) => {
  await boot(page);
  const n0 = await page.evaluate(() => expenses.length);
  const cases = [
    { name: 'broken.xlsx', buffer: Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(300, 7)]), re: /^Не вдалося відкрити файл/ },
    { name: 'text.xlsx', buffer: Buffer.from('це не таблиця'), re: /^У файлі немає аркушів бюджету/ },
  ];
  for (const c of cases){
    await page.setInputFiles('#import-file', { name: c.name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: c.buffer });
    await expect(page.locator('#import-status')).toHaveText(c.re, { timeout: 15000 });
    const t = await page.locator('#import-status').textContent();
    expect(t).not.toMatch(/ZIP|Unsupported|Sheet1|Готово/);
    expect(await page.evaluate(() => document.getElementById('import-file').disabled)).toBe(false);
  }
  expect(await page.evaluate(() => expenses.length)).toBe(n0);
});
