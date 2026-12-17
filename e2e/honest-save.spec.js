// HONEST-SAVE (C, 2.32.605–611): повідомлення про успіх лише за справжнім результатом.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
}
const status = (page) => page.evaluate(() => document.getElementById('backup-status').innerText);

test('605 X2: перерване відновлення → «Відновлення не завершено · Продовжити»; продовження добирає відсутнє без дублів', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const id = await page.evaluate(() => {
    const d = buildBackupPayloadData(); const e = Object.assign({}, expenses.find(x => !x.deletedAt));
    e.id = crypto.randomUUID(); e.name = 'Тест Копія'; d[LS_KEY_EXP] = JSON.stringify([e]); window.__bk = d; window.__origApply = applyBackupData;
    applyBackupData = async function () { throw new Error('перервано'); };
    return e.id;
  });
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня' }));
  await page.evaluate(() => renderBackupStatus());
  expect(await page.evaluate(() => !!localStorage.getItem('budget_restore_pending_v1')), 'ознака лишилась').toBe(true);
  const s1 = await status(page);
  expect(s1).toContain('Відновлення не завершено'); expect(s1).toContain('Продовжити'); expect(s1).not.toContain('Дані повернуто');
  await page.evaluate(() => { applyBackupData = window.__origApply; });
  await page.evaluate(() => restoreContinue());
  expect(await page.evaluate(() => localStorage.getItem('budget_restore_pending_v1')), 'ознаку знято після кінця').toBeNull();
  expect(await page.evaluate((i) => expenses.filter(e => e.id === i).length, id), 'витрата є й одна').toBe(1);
  await page.evaluate(() => restoreContinue());
  expect(await page.evaluate((i) => expenses.filter(e => e.id === i).length, id), 'без дублів').toBe(1);
});

test('605 X4: підсумок — «На пристрої» і «У хмарі» окремо; офлайн у хмарі 0, після синхронізації рядок оновлюється', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(() => {
    const orig = window.MockCloud.fetch; window.__offline = false;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
    const d = buildBackupPayloadData(); const e = Object.assign({}, expenses.find(x => !x.deletedAt));
    e.id = crypto.randomUUID(); e.name = 'Тест Копія'; d[LS_KEY_EXP] = JSON.stringify([e]); window.__bk = d; window.__offline = true;
  });
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня' }));
  await page.evaluate(() => renderBackupStatus());
  const s1 = await status(page);
  expect(s1).toMatch(/На пристрої: 1 запис/); expect(s1).toMatch(/У хмарі: 0 із 1/);
  await page.evaluate(async () => { window.__offline = false; await pushExpensesBatched(expenses.filter(e => e.syncedUpdatedAt !== e.updatedAt)); await renderBackupStatus(); });
  expect(await status(page)).toMatch(/У хмарі: 1 із 1/);
});
