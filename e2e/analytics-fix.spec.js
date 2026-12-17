// Rev 2.32.613+ (ANALYTICS-FIX): перевірки аналітики на моку (нічого не пишеться в живу базу).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
}
test('613 X2: відкрита деталізація оновлюється, коли змінилась лише загальна сума (підкатегорії ті самі)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(() => {
    const e1 = [{ category: 'Продукти', subcategory: 'Щоденні', amount: 600 }, { category: 'Продукти', amount: 400 }];
    const e2 = [{ category: 'Продукти', subcategory: 'Щоденні', amount: 600 }, { category: 'Продукти', amount: 900 }];
    renderCatCard(e1, '2026-12'); setCatMode('sub');
    document.getElementById('bal-sheet-cats').classList.add('open');
    renderCatsSheet(true);
    const rowsOf = () => Array.from(document.querySelectorAll('#bal-sheet-cats-body .bal-cam')).map(x => x.parentElement.textContent).join('|');
    const before = rowsOf();
    renderCatCard(e2, '2026-12');
    const after = rowsOf();
    window.__rows = [before, after];
    return { before, after };
  });
  expect(r.after, 'відсотки в деталізації перераховані').not.toBe(r.before);
});
