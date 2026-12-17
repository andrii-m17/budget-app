// INC-SAVE-ISO (Rev 2.32.594, C): збереження доходу ізольоване знімком; друге джерело не губиться й не закриває чужу шторку. Мок хмари; у живу базу нічого не пишеться.
const { test, expect } = require('@playwright/test');
async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { switchTab('oblik'); });
  await page.waitForFunction(() => !!selectedMonth);
}
// затримує КОЖЕН запис доходів на ms (обгортка клієнта в тесті; мок і прод не змінюються)
const delaySaves = (page, ms) => page.evaluate((ms) => { const orig = window.saveIncomes; window.__origSaveIncomes = orig; window.saveIncomes = async function () { await new Promise(r => setTimeout(r, ms)); return orig.apply(this, arguments); }; }, ms);
const open = (page, i, amount) => page.evaluate(([i, a]) => { openIncomeEditor(i); document.getElementById('ind-amount').value = a; document.getElementById('ind-amount').dispatchEvent(new Event('input', { bubbles: true })); }, [i, amount]);
const amountOf = (page, i) => page.evaluate((i) => { const id = INCOME_SOURCES[i].id; const r = incomes.find(x => !x.deletedAt && sameIncomeSource(x.source, id) && monthKey(x.date) === selectedMonth); return r ? r.amount : null; }, i);
const sheet = (page) => page.evaluate(() => ({ open: incSheetOpen(), head: document.getElementById('ind-heading').textContent, val: document.getElementById('ind-amount').value }));

test.describe('INC-SAVE-ISO', () => {
  test('X1: повільне перше збереження, друге джерело (така сама сума) під час нього → обидва записані', async ({ page }) => {
    await boot(page); await delaySaves(page, 700);
    await open(page, 0, '1900');
    await page.evaluate(() => { window.__p1 = saveIncomeDrawer(); });
    await page.evaluate(() => closeIncomeEditor());
    await open(page, 1, '1900');
    await page.evaluate(() => { window.__p2 = saveIncomeDrawer(); });
    await page.evaluate(() => Promise.all([window.__p1, window.__p2]));
    await page.waitForTimeout(300);
    expect(await amountOf(page, 0)).toBe(1900);
    expect(await amountOf(page, 1)).toBe(1900);
  });
  test('X2: завершення першого не закриває й не змінює шторку другого джерела; «Збережено» з джерелом і місяцем', async ({ page }) => {
    await boot(page); await delaySaves(page, 600);
    await open(page, 0, '1900');
    await page.evaluate(() => { window.__p1 = saveIncomeDrawer(); });
    await page.evaluate(() => closeIncomeEditor());
    await open(page, 1, '1900');
    const head1 = await page.evaluate(() => document.getElementById('ind-heading').textContent);
    await page.evaluate(() => { window.__p2 = saveIncomeDrawer(); });
    await page.evaluate(() => window.__p1);
    const s = await sheet(page);
    expect(s.open).toBe(true); expect(s.head).toBe(head1); expect(s.val.replace(/\s/g, '')).toBe('1900');
    const sub = await page.locator('.success-toast-sub').first().textContent();
    expect(sub).toContain(String(await page.evaluate(() => selectedMonth.slice(0, 4))));
    await page.evaluate(() => window.__p2);
    expect((await sheet(page)).open).toBe(false);
  });
  test('те саме джерело двічі (різні форми): підсумок — друга сума', async ({ page }) => {
    await boot(page); await delaySaves(page, 500);
    await open(page, 0, '1000');
    await page.evaluate(() => { window.__p1 = saveIncomeDrawer(); });
    await page.evaluate(() => closeIncomeEditor());
    await open(page, 0, '2000');
    await page.evaluate(() => { window.__p2 = saveIncomeDrawer(); });
    await page.evaluate(() => Promise.all([window.__p1, window.__p2]));
    expect(await amountOf(page, 0)).toBe(2000);
  });
  test('X4: «Очистити» під час збереження іншого джерела діє на своє джерело', async ({ page }) => {
    await boot(page);
    await open(page, 0, '1000'); await page.evaluate(() => saveIncomeDrawer()); await page.waitForTimeout(500);
    expect(await amountOf(page, 0)).toBe(1000);
    await delaySaves(page, 700);
    await open(page, 1, '700');
    await page.evaluate(() => { window.__p1 = saveIncomeDrawer(); });
    await page.evaluate(() => closeIncomeEditor());
    await page.evaluate(() => openIncomeEditor(0));
    await page.evaluate(() => incClearStart());
    await page.locator('#app-modal-confirm-btn').click();
    await page.waitForTimeout(2200);
    expect(await amountOf(page, 0)).toBe(null);
    expect(await amountOf(page, 1)).toBe(700);
  });
  test('контроль: подвійний тап «Зберегти» тієї самої форми — один запис, одне закриття', async ({ page }) => {
    await boot(page); await delaySaves(page, 400);
    await open(page, 0, '1500');
    await page.evaluate(() => { saveIncomeDrawer(); window.__p2 = saveIncomeDrawer(); });
    await page.waitForTimeout(1200);
    expect(await amountOf(page, 0)).toBe(1500);
    expect(await page.evaluate(() => incomes.filter(x => !x.deletedAt).length)).toBe(1);
  });
  test('контроль: послідовне збереження двох джерел', async ({ page }) => {
    await boot(page);
    await open(page, 0, '1900'); await page.evaluate(() => saveIncomeDrawer()); await page.waitForTimeout(600);
    await open(page, 1, '500'); await page.evaluate(() => saveIncomeDrawer()); await page.waitForTimeout(600);
    expect(await amountOf(page, 0)).toBe(1900); expect(await amountOf(page, 1)).toBe(500);
  });
});

test.describe('INC-SAVE-ISO · правка тексту', () => {
  test('помилка першого збереження при іншій шторці → чесний текст, сума повертається при відкритті; «Очистити» → «Очищено»', async ({ page }) => {
    await boot(page);
    // перший запис не вдається ніде: локально — відмова, хмара — відмова
    await page.evaluate(() => { window.__origSave = saveIncomes; saveIncomes = async function () { await new Promise(r => setTimeout(r, 700)); return { success: false, error: 'quota' }; }; window.__origPush = pushIncomeRecordPilot; pushIncomeRecordPilot = async function () { return { success: false }; }; });
    await open(page, 0, '1900');
    await page.evaluate(() => { window.__p1 = saveIncomeDrawer(); });
    await page.evaluate(() => closeIncomeEditor());
    await open(page, 1, '500');
    await page.evaluate(() => window.__p1);
    const t = await page.locator('.success-toast, [class*="toast"]').allTextContents();
    const txt = t.join(' | ');
    expect(txt).toContain('Не вдалося зберегти');
    expect(txt).not.toContain('лишились у формі');
    expect(await sheet(page)).toMatchObject({ open: true });
    await page.evaluate(() => { saveIncomes = window.__origSave; pushIncomeRecordPilot = window.__origPush; closeIncomeEditor(); openIncomeEditor(0); });
    expect((await sheet(page)).val.replace(/\s/g, '')).toBe('1900');
    // «Очистити» при іншій шторці → точно «Очищено» (запис повільний, шторку встигаємо змінити)
    await page.evaluate(() => { document.getElementById('ind-amount').value = '1900'; return saveIncomeDrawer(); });
    await page.waitForTimeout(500);
    await delaySaves(page, 800);
    await page.evaluate(() => { closeIncomeEditor(); openIncomeEditor(0); incClearStart(); });
    await page.locator('#app-modal-confirm-btn').click();
    await page.evaluate(() => { closeIncomeEditor(); openIncomeEditor(1); });
    await page.waitForTimeout(1800);
    const after = (await page.locator('[class*="toast"]').allTextContents()).join(' | ');
    expect(after).toContain('Очищено');
    expect(await amountOf(page, 0)).toBe(null);
  });
});
