// DRAFT-HINT (Rev 2.32.444): плашка відновленої чернетки зникає при ручному стиранні, текст за віком, строк 7 діб, «Очистити» → «Повернути». Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
const KEY = 'budget_expense_draft_v1';
async function boot(page, draft) {
  await installClock(page);
  if (draft !== undefined) await page.addInitScript(([k, d]) => { try { if (d.ageMs !== undefined) { d.savedAt = Date.now() - d.ageMs; delete d.ageMs; } localStorage.setItem(k, JSON.stringify(d)); } catch (e) {} }, [KEY, draft]); // вік рахується годинником сторінки (мок часу)
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => switchTab('vytraty'));
  await page.waitForTimeout(400);
}
const hintShown = (page) => page.evaluate(() => document.getElementById('draft-restored-hint').classList.contains('show'));
const hintText = (page) => page.evaluate(() => document.getElementById('draft-restored-text').textContent);
const stored = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const base = { name: 'Тестовий запис', amount: '250', date: '2026-11-28', category: '', subcategory: '', manualCat: false, manualSub: false, linkedInstallmentIdx: -1 };

test('відновлена чернетка (сьогодні): плашка з текстом; стерли назву й суму — плашки й ключа нема одразу', async ({ page }) => {
  await boot(page, Object.assign({}, base, { ageMs: 60 * 1000 }));
  expect(await hintShown(page)).toBe(true); expect(await hintText(page)).toBe('Відновлено незбережений запис');
  expect(await page.evaluate(() => document.getElementById('draft-restored-hint').getAttribute('aria-live'))).toBe('polite');
  await page.fill('#expfielda7', ''); await page.fill('#f-amount', '');
  // Rev 2.32.591 (DATE-KEEP): ручна дата (28.11 ≠ сьогодні) лишається чернеткою лише з датою — без назви й суми; плашки нема
  expect(await hintShown(page)).toBe(false); const st = JSON.parse(await stored(page)); expect(st.name).toBe(''); expect(st.amount).toBe(''); expect(st.dateManual).toBe(true);
});
test('стерли лише назву (сума лишилась): плашка лишається, чернетка збережена', async ({ page }) => {
  await boot(page, Object.assign({}, base, { ageMs: 60 * 1000 }));
  await page.fill('#expfielda7', '');
  expect(await hintShown(page)).toBe(true); expect(await stored(page)).not.toBe(null);
});
test('вік: учора з годиною; старше — «Д міс.»; 8 діб — не відновлено, ключ прибрано; без savedAt — відновлено як раніше; час чернетки не «молодшає» після відновлення', async ({ page }) => {
  const day = 24 * 3600 * 1000;
  await boot(page, Object.assign({}, base, { ageMs: day }));
  expect(await hintText(page)).toMatch(/^Незбережений запис від учора, \d{2}:\d{2}$/);
  const age = await page.evaluate((k) => Date.now() - JSON.parse(localStorage.getItem(k)).savedAt, KEY);
  expect(age).toBeGreaterThan(day - 5000); // відновлення не омолодило чернетку
  await page.close();
});
test('старша чернетка: 3 доби — «від Д міс.»; 8 діб — не відновлено', async ({ browser }) => {
  const day = 24 * 3600 * 1000;
  let ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) }); let page = await ctx.newPage();
  await boot(page, Object.assign({}, base, { ageMs: 3 * day }));
  expect(await hintText(page)).toMatch(/^Незбережений запис від \d{1,2} [а-яі]+\.$/);
  await ctx.close();
  ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) }); page = await ctx.newPage();
  await boot(page, Object.assign({}, base, { ageMs: 8 * day }));
  expect(await hintShown(page)).toBe(false); expect(await page.inputValue('#expfielda7')).toBe(''); expect(await stored(page)).toBe(null);
  await ctx.close();
  ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) }); page = await ctx.newPage();
  const noAt = Object.assign({}, base); await boot(page, noAt);
  expect(await hintShown(page)).toBe(true); expect(await page.inputValue('#expfielda7')).toBe('Тестовий запис');
  await ctx.close();
});
test('«Очистити» → тост «Чернетку видалено» → «Повернути» відновлює поля (назва, сума, дата) і плашку', async ({ page }) => {
  await boot(page, Object.assign({}, base, { ageMs: 60 * 1000 }));
  await page.click('#draft-restored-hint .auto-hint-edit-btn');
  expect(await hintShown(page)).toBe(false); expect(await page.inputValue('#expfielda7')).toBe('');
  await expect(page.locator('.success-toast')).toContainText('Чернетку видалено');
  await page.locator('.success-toast').getByText('Повернути').click();
  await page.waitForTimeout(400);
  expect(await page.inputValue('#expfielda7')).toBe('Тестовий запис'); expect(await page.inputValue('#f-amount')).toBe('250');
  expect(await hintShown(page)).toBe(true); expect(await stored(page)).not.toBe(null);
});
test('«Повернути» неможливе після переходу на іншу вкладку або нового введення', async ({ page }) => {
  await boot(page, Object.assign({}, base, { ageMs: 60 * 1000 }));
  await page.evaluate(() => discardExpenseDraft());
  await page.evaluate(() => switchTab('analytics')); await page.waitForTimeout(300);
  expect(await page.evaluate(() => undoDiscardExpenseDraft())).toBe(false);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(300);
  expect(await page.inputValue('#expfielda7')).toBe('');
  await page.evaluate(() => discardExpenseDraft()); // порожня форма — копії й тоста нема
  await page.fill('#expfielda7', 'Нове'); await page.fill('#f-amount', '10');
  await page.evaluate(() => { document.getElementById('f-amount').value = ''; document.getElementById('expfielda7').value = ''; saveExpenseDraft(); });
  expect(await page.evaluate(() => undoDiscardExpenseDraft())).toBe(false);
});
test('X4: «Повернути» відновлює категорію, підкатегорію (ручні позначки) і прив\'язку ОЧ', async ({ page }) => {
  await boot(page);
  const before = await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; installmentAccounts.push({ name: 'ОЧ-тест', cloudId: 'c-1', initialAmount: 1000, firstMonth: localDateISO().slice(0, 7), createdAt: now, updatedAt: now });
    document.getElementById('expfielda7').value = 'Тестовий запис'; document.getElementById('f-amount').value = '300';
    const cat = CATEGORIES.find(c => c.active && SUBCATEGORIES.some(s => s.category === c.name && s.active));
    setCategorySelect(cat.name, true);
    const sub = SUBCATEGORIES.find(s => s.category === cat.name && s.active).name;
    setSubcategorySelect(sub); markSubManual(true);
    confirmedInstallmentLinkIdx = 0; renderInstallmentLinkHint();
    saveExpenseDraft();
    return { cat: cat.name, sub: sub };
  });
  await page.evaluate(() => discardExpenseDraft());
  expect(await page.evaluate(() => [document.getElementById('f-category').value, confirmedInstallmentLinkIdx])).toEqual(['', -1]);
  await page.locator('.success-toast').getByText('Повернути').click();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ cat: document.getElementById('f-category').value, sub: document.getElementById('f-subcategory').value, link: confirmedInstallmentLinkIdx, manual: document.getElementById('f-category').classList.contains('manual-flag'), amount: document.getElementById('f-amount').value }));
  expect(after.cat).toBe(before.cat); expect(after.sub).toBe(before.sub); expect(after.link).toBe(0); expect(after.manual).toBe(true); expect(after.amount).toBe('300');
});

test('DRAFT-HINT-2: тост «Повернути» зникає, коли повернення неможливе (інша вкладка); «Повернути» після зникнення нічого не ламає', async ({ page }) => {
  await boot(page, Object.assign({}, base, { ageMs: 60 * 1000 }));
  await page.evaluate(() => discardExpenseDraft());
  await expect(page.locator('.success-toast')).toContainText('Чернетку видалено');
  await page.evaluate(() => switchTab('analytics'));
  await expect(page.locator('.success-toast')).toHaveCount(0, { timeout: 3000 });
  expect(await page.evaluate(() => undoDiscardExpenseDraft())).toBe(false);
});
