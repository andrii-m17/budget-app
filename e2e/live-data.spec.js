// LIVE-DATA (Rev 2.32.830–833): живі дані на відкритих екранах. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; hiddenFrom = {};
    window.__acc = (name, cloudId, o) => Object.assign({ name, cloudId, initialAmount: 3000, termMonths: 3, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-10', startDate: '2026-10-01', createdAt: now, updatedAt: now }, o || {});
    window.__exp = (id, date, amount, acc, o) => Object.assign({ id, name: 'Платіж', amount, date, category: CATEGORIES.find(c => c.active).name, subcategory: '', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId, createdAt: now, updatedAt: now }, o || {});
    window.__rec = (acc, month, balance) => ({ id: 'd-' + acc.cloudId + month, kind: 'installment', name: acc.name, accountId: acc.cloudId, month, balance, monthlyPayment: 1000, createdAt: now, updatedAt: now });
  });
  return errors;
}
const txt = (page, id) => page.locator('#' + id).evaluate(e => e.textContent.replace(/\s/g, ' '));

test('830 закрита ОЧ (залишок 5 ₴) не в сумі, відсотку й кількості; пропущені — «Не внесено», а не «Усі сплачено»', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const a = __acc('Тест закрита', 'c1', { initialAmount: 3005, startDate: '2026-08-01', firstMonth: '2026-08' });
    const b = __acc('Тест чинна', 'c2', { initialAmount: 12000, termMonths: 12, startDate: '2026-10-01' });
    installmentAccounts.push(a, b);
    ['2026-09', '2026-10', '2026-11'].forEach(m => expenses.push(__exp('e' + m, m + '-10', 1000, a)));
    debts.push(__rec(a, '2026-11', 1005), __rec(b, '2026-11', 9000));
    populateMonths(); selectedMonth = '2026-11'; renderAll(); switchTab('analytics');
  });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toBe('залишок 9 000 ₴');
  await page.evaluate(() => openInstSheet());
  const sheet = page.locator('#bal-sheet-inst-body');
  await expect(sheet).toContainText('1 активна');
  await expect(sheet).not.toContainText('Тест закрита');
  // залишків немає взагалі, а платежі пропущені
  await page.evaluate(() => { closeInstSheet(); debts.length = 0; expenses.length = 0; installmentAccounts.splice(0, 1); selectedMonth = '2026-12'; renderAll(); });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toMatch(/^Не внесено \d+ плат[іе]ж/);
  expect(errors).toEqual([]);
});

test('830 місяць оформлення з першим платежем наступного — «Внесків ще немає»', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    installmentAccounts.push(__acc('Тест новий', 'c3', { startDate: '2026-12-05', firstMonth: '2026-12', firstPayment: 'next_month' }));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('analytics');
  });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toBe('Внесків ще немає');
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); });
  await expect(page.locator('#installment-summary-pay')).toHaveText('Внесків ще немає');
  expect(errors).toEqual([]);
});

async function editSetup(page){
  await page.evaluate(() => {
    const a = __acc('Тест ноутбук', 'c1', { initialAmount: 12000, termMonths: 12 });
    const b = __acc('Тест телефон', 'c2', { initialAmount: 12000, termMonths: 12 });
    installmentAccounts.push(a, b);
    expenses.push(__exp('lx1', '2026-12-05', 1000, b));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('journal');
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => startEditRecord('expense', 'lx1'));
  await page.waitForTimeout(400);
}
const link = page => page.evaluate(() => { const e = expenses.find(x => x.id === 'lx1'); return [e.linkedInstallment, e.linkedInstallmentId, e.amount]; });
const setAmount = (page, v) => page.evaluate(v => { const f = document.getElementById('edit-amount-lx1'); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); }, v);

test('831 поле вибору ОЧ тримає id: перейменування під час правки не знімає прив\'язку', async ({ page }) => {
  const errors = await boot(page);
  await editSetup(page);
  const sel = page.locator('#edit-installment-lx1');
  await expect(sel).toHaveValue('c2');
  await setAmount(page, '900');
  // інший телефон перейменував ОЧ; список перемальовано
  await page.evaluate(() => { installmentAccounts[1].name = 'Тест новий телефон'; renderRecords(); renderJournalView(); });
  await expect(sel).toHaveValue('c2');
  await page.evaluate(() => saveRecordEdit('lx1'));
  await expect.poll(() => link(page)).toEqual(['Тест новий телефон', 'c2', 900]);
  expect(errors).toEqual([]);
});

test('831 ОЧ видалено під час правки: сказано про це, прив\'язку мовчки не знято', async ({ page }) => {
  const errors = await boot(page);
  await editSetup(page);
  await setAmount(page, '900');
  await page.evaluate(() => { installmentAccounts.splice(1, 1); renderRecords(); renderJournalView(); });
  await expect(page.locator('#edit-installment-lx1')).toHaveValue('c2');
  await page.evaluate(() => saveRecordEdit('lx1'));
  await expect(page.getByText('ОЧ «Тест телефон» видалено')).toBeVisible();
  expect(await link(page)).toEqual(['Тест телефон', 'c2', 1000]);
  await page.evaluate(() => saveRecordEdit('lx1'));
  await expect.poll(() => link(page)).toEqual(['Тест телефон', 'c2', 900]);
  expect(errors).toEqual([]);
});

test('831 «Закриті ОЧ»: розгортання й підрахунок за id (однакові назви)', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const a = __acc('Тест двійник', 'c1', { startDate: '2026-08-01', firstMonth: '2026-08' });
    const b = __acc('Тест двійник', 'c2', { startDate: '2026-08-01', firstMonth: '2026-08', initialAmount: 2000, termMonths: 2 });
    installmentAccounts.push(a, b);
    ['2026-09', '2026-10', '2026-11'].forEach(m => expenses.push(__exp('a' + m, m + '-10', 1000, a)));
    ['2026-09', '2026-10'].forEach(m => expenses.push(__exp('b' + m, m + '-10', 1000, b)));
    expenses.push(__exp('old', '2026-09-11', 1, a, { linkedInstallmentId: undefined })); // старий чек без id — нічий із двох
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
  await page.locator('#och-closed-link').click();
  const screen = page.locator('#och-closed-screen');
  await screen.locator('.ochc-row').nth(0).click();
  await expect(screen.locator('.ochc-more')).toHaveCount(1);
  await expect(screen.locator('.ochc-more')).toContainText('Внесено платежів3');
  await screen.locator('.ochc-row').nth(1).click();
  await expect(screen.locator('.ochc-more')).toContainText('Внесено платежів2');
  expect(errors).toEqual([]);
});
