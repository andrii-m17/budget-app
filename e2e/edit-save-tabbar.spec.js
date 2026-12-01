// Rev 2.32.452 (EDIT-SAVE-TABBAR, B): під час редагування витрати у журналі «Зберегти» повністю видима над таббаром і натискається справжнім кліком.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
async function boot(page, w, h){
  await page.setViewportSize({ width: w, height: h }); await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { switchTab('vytraty'); openJournal(); });
  await page.waitForTimeout(700);
}
const rowIds = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.expense-row[data-rec-id]')).map(r => r.getAttribute('data-rec-id')));
const geom = (page) => page.evaluate(() => { const b = document.querySelector('.record-edit-panel .rce-save').getBoundingClientRect(), t = document.querySelector('nav.tabbar .tabbar-glass').getBoundingClientRect(), tabHidden = getComputedStyle(document.querySelector('nav.tabbar')).display === 'none'; return { bottom: b.bottom, top: b.top, tabTop: t.top, tabHidden, vh: innerHeight }; });
const SIZES = [[320, 667], [390, 667], [390, 844], [440, 956]];
for (const [w, h] of SIZES) {
  test('X1/X2 ' + w + '×' + h + ': перша, середня й остання витрата — «Зберегти» над таббаром, справжній клік зберігає @both', async ({ page }) => {
    test.setTimeout(120000);
    await boot(page, w, h);
    const ids = await rowIds(page); expect(ids.length).toBeGreaterThan(5);
    for (const [label, id] of [['перша', ids[0]], ['середня', ids[Math.floor(ids.length / 2)]], ['остання', ids[ids.length - 1]]]) {
      await page.evaluate(i => startEditRecord('expense', i), id); await page.waitForTimeout(800);
      const g = await geom(page);
      expect(g.bottom, label + ': нижній край «Зберегти» не нижчий за верх таббара').toBeLessThanOrEqual(g.tabTop);
      expect(g.top, label + ': «Зберегти» у межах екрана').toBeGreaterThanOrEqual(0);
      const before = await page.evaluate(i => expenses.find(e => String(e.id) === String(i)).amount, id);
      await page.fill('#edit-amount-' + id, String(Math.round(before) + 7));
      await page.waitForTimeout(300);
      await page.locator('.expense-row[data-rec-id="' + id + '"]:visible .rce-save').click({ timeout: 5000 }); // справжній клік, без dispatchEvent
      await page.waitForFunction(([i, a]) => expenses.find(e => String(e.id) === String(i)).amount === a, [id, Math.round(before) + 7], { timeout: 5000 });
      await page.waitForTimeout(500);
    }
  });
}
test('X1: стиснений таббар (mini) — «Зберегти» теж над ним', async ({ page }) => {
  await boot(page, 390, 844);
  const ids = await rowIds(page);
  await page.evaluate(() => document.querySelector('nav.tabbar').classList.add('mini'));
  await page.evaluate(i => startEditRecord('expense', i), ids[ids.length - 1]); await page.waitForTimeout(800);
  const g = await geom(page); expect(g.bottom).toBeLessThanOrEqual(g.tabTop);
});
test('X1: якщо «Зберегти» вже видима (високий екран, перша витрата) — прокрутка не змінюється', async ({ page }) => {
  await boot(page, 440, 1400);
  const ids = await rowIds(page);
  const y0 = await page.evaluate(() => document.getElementById('main-col').scrollTop);
  await page.evaluate(i => startEditRecord('expense', i), ids[0]); await page.waitForTimeout(800);
  const g = await geom(page); expect(g.bottom).toBeLessThanOrEqual(g.tabTop);
  expect(await page.evaluate(() => document.getElementById('main-col').scrollTop), 'без зайвої прокрутки').toBe(y0);
});
test('X1: з фокусом у полі суми (клавіатура) — «Зберегти» не під таббаром: таббар сховано або кнопка над ним', async ({ page }) => {
  await boot(page, 390, 844);
  const ids = await rowIds(page);
  await page.evaluate(i => startEditRecord('expense', i), ids[ids.length - 1]); await page.waitForTimeout(800);
  await page.locator('#edit-amount-' + ids[ids.length - 1]).focus(); await page.waitForTimeout(500);
  const g = await geom(page);
  expect(g.tabHidden || g.bottom <= g.tabTop, 'таббар сховано клавіатурою або «Зберегти» над ним').toBe(true);
});
test('X1/X2: після закриття клавіатури (поле суми втратило фокус) «Зберегти» знову над таббаром, справжній клік спрацьовує', async ({ page }) => {
  await boot(page, 390, 664);
  const ids = await rowIds(page); const id = ids[ids.length - 1];
  await page.evaluate(i => startEditRecord('expense', i), id); await page.waitForTimeout(800);
  await page.locator('#edit-amount-' + id).fill('4321'); await page.waitForTimeout(500);
  await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(700);
  const g = await geom(page); expect(g.tabHidden).toBe(false); expect(g.bottom).toBeLessThanOrEqual(g.tabTop);
  await page.locator('.expense-row[data-rec-id="' + id + '"]:visible .rce-save').click({ timeout: 5000 });
  await page.waitForFunction(i => Math.round(expenses.find(e => String(e.id) === String(i)).amount) === 4321, id, { timeout: 5000 });
});
