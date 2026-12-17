// FORM-SAFE (Rev 2.32.591–593, C): дата, Enter, тост «Повернути», назви. Мок хмари; у живу базу нічого не пишеться.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
const KEY = 'budget_expense_draft_v1';
async function boot(page, draft) {
  await installClock(page);
  if (draft !== undefined) await page.addInitScript(([k, d]) => { try { if (d.ageMs !== undefined) { d.savedAt = Date.now() - d.ageMs; delete d.ageMs; } if (!localStorage.getItem('__ft')) { localStorage.setItem(k, JSON.stringify(d)); localStorage.setItem('__ft', '1'); } } catch (e) {} }, [KEY, draft]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => switchTab('vytraty'));
  await page.waitForTimeout(300);
}
const dateOf = (page) => page.evaluate(() => document.getElementById('f-date').value);
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const setDateManually = (page, v) => page.evaluate((v) => { const el = document.getElementById('f-date'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); updateDateCaption(); saveExpenseDraft(); }, v);
const countExp = (page) => page.evaluate(() => expenses.filter(e => !e.deletedAt).length);
const fill = (page, name, amount) => page.evaluate(([n, a]) => { document.getElementById('expfielda7').value = n; document.getElementById('f-amount').value = a; }, [name, amount]);

test.describe('591 DATE-KEEP', () => {
  test('X1: ручна дата без назви й суми переживає перехід на іншу вкладку', async ({ page }) => {
    await boot(page);
    const d = daysAgo(3);
    await setDateManually(page, d);
    await page.evaluate(() => switchTab('analityka'));
    await page.evaluate(() => switchTab('vytraty'));
    expect(await dateOf(page)).toBe(d);
  });
  test('X1б: …і перезапуск (чернетка лише з датою)', async ({ page }) => {
    await boot(page);
    const d = daysAgo(3);
    await setDateManually(page, d);
    expect(await page.evaluate((k) => !!localStorage.getItem(k), KEY)).toBe(true);
    await page.reload();
    await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
    await page.waitForTimeout(800);
    expect(await dateOf(page)).toBe(d);
  });
  test('X1в: чернетка лише з датою від учора зникає (до кінця дня), дата — сьогодні', async ({ page }) => {
    await boot(page, { name: '', amount: '', date: daysAgo(3), dateManual: true, category: '', subcategory: '', manualCat: false, manualSub: false, linkedInstallmentIdx: -1, ageMs: 26 * 3600 * 1000 });
    expect(await dateOf(page)).toBe(await page.evaluate(() => localDateISO()));
  });
  test('X2: «Внести» з календаря на минулу дату → після збереження форма показує сьогодні', async ({ page }) => {
    await boot(page);
    const d = daysAgo(5);
    await page.evaluate((d) => { document.getElementById('f-date').value = d; rolloverState.dateSource = 'calendar'; rolloverState.dateManual = true; document.getElementById('expfielda7').value = 'Платіж'; document.getElementById('f-amount').value = '360'; }, d);
    const before = await countExp(page);
    await page.evaluate(() => addExpense());
    await page.waitForTimeout(800);
    expect(await countExp(page)).toBe(before + 1);
    expect(await dateOf(page)).toBe(await page.evaluate(() => localDateISO()));
  });
  test('X3 (контроль): звичайна ручна дата після збереження лишається', async ({ page }) => {
    await boot(page);
    const d = daysAgo(2);
    await setDateManually(page, d);
    await fill(page, 'Чек', '120');
    await page.evaluate(() => addExpense());
    await page.waitForTimeout(800);
    expect(await dateOf(page)).toBe(d);
  });
  test('X4: порожня дата → не збережено, пояснення «Вкажіть дату»', async ({ page }) => {
    await boot(page);
    await fill(page, 'Чек', '120');
    await page.evaluate(() => { document.getElementById('f-date').value = ''; });
    const before = await countExp(page);
    await page.evaluate(() => addExpense());
    await page.waitForTimeout(500);
    expect(await countExp(page)).toBe(before);
    await expect(page.getByText('Вкажіть дату')).toBeVisible();
  });
});

