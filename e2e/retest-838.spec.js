// RETEST-838 (клас C): №10 сума відправленого платежу ОЧ не переписується, №17 платіж місяця в підсумку не більший за борг. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
async function boot(page, over) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((over) => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; incomes.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Тест ОЧ Липень', cloudId: 'c-1', initialAmount: 2000, termMonths: 2, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now }, over || {}));
    populateMonths(); renderAll(); switchTab('vytraty');
  }, over);
}
// «Оплатити» з «Платежів»: суму підставляє застосунок
const prefill = async (page) => { await page.evaluate(() => { const acc = installmentAccounts[0], m0 = monthKey(localDateISO()); payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: m0, date: m0 + '-28', amount: 1000 }, 0); }); await page.waitForTimeout(300); };
// чек, що прийшов з іншого телефона, поки форма відкрита
const other = (page, id, amount) => page.evaluate(([id, amount]) => { const acc = installmentAccounts[0], d = localDateISO(); expenses.push({ id, name: acc.name, amount, date: d, category: '', subcategory: '', createdAt: d + 'T01:00:00Z', updatedAt: d + 'T01:00:00Z', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId }); renderAll(); }, [id, amount]);
const save = async (page) => { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(400); await page.locator('.submit-btn.expense').click(); await page.waitForTimeout(700); };
const count = (page) => page.evaluate(() => expenses.filter(e => !e.deletedAt).length);
const amountField = (page) => page.evaluate(() => document.getElementById('f-amount').value.replace(/\D/g, ''));
const text = (page) => page.locator('#app-modal-text');
const dialogOpen = (page) => page.evaluate(() => !document.getElementById('app-modal').hasAttribute('inert'));
const ADV = { initialAmount: 1400, payment: 1000 };
const date = (page, d) => page.evaluate((d) => { const f = document.getElementById('f-date'); f.value = d; f.dispatchEvent(new Event('input', { bubbles: true })); }, d);
const live = (page) => page.evaluate(() => expenses.filter(e => !e.deletedAt).map(e => [e.amount, e.date]));
// тайм-аут збереження: намір форми лишився, а чек уже приїхав синхронізацією
const timedOut = async (page) => { await other(page, 'mine', 1000); await page.evaluate(() => { ADD_ATTEMPT.id = 'mine'; renderInstallmentLinkHint(); }); };

// чек A (1 000) дійшов після тайм-ауту, B додав 600, дату A змінено 15 → 14 грудня
const retry = async (page) => { await boot(page); await prefill(page); await timedOut(page); await other(page, 'o1', 600); await date(page, '2026-12-14'); };
const mine = (page) => page.evaluate(() => expenses.filter(e => !e.deletedAt && e.id === 'mine').map(e => [e.amount, e.date]));
const ask = async (page) => { expect(await amountField(page)).toBe('1000'); await save(page); await expect(text(page)).toContainText('лишилось сплатити 400'); };
test('RETRY-KEEP: B додав 600 — сума лишається 1 000; «Виправити суму» → A на 400', async ({ page }) => {
  await retry(page); await ask(page);
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(700);
  expect(await amountField(page)).toBe('400');
  await save(page);
  expect(await dialogOpen(page)).toBe(false);
  expect(await mine(page)).toEqual([[400, '2026-12-14']]);
  expect(await count(page)).toBe(2);
});
test('RETRY-KEEP: «Додати як є» → A на 1 000', async ({ page }) => {
  await retry(page); await ask(page);
  await page.locator('#app-modal-cancel-btn').click(); await page.waitForTimeout(900);
  expect(await mine(page)).toEqual([[1000, '2026-12-14']]);
  expect(await count(page)).toBe(2);
});
test('RETRY-KEEP: без B — 1 000, без питання, один запис', async ({ page }) => {
  await boot(page); await prefill(page); await timedOut(page); await date(page, '2026-12-14');
  expect(await amountField(page)).toBe('1000');
  await save(page);
  expect(await dialogOpen(page)).toBe(false);
  expect(await live(page)).toEqual([[1000, '2026-12-14']]);
});
test('RETRY-KEEP: нова витрата без спроби — зміна дати підставляє суму іншого внеску', async ({ page }) => {
  await boot(page); await prefill(page); await other(page, 'o1', 600);
  await date(page, '2026-12-14');
  expect(await amountField(page)).toBe('400');
});

// ---------- №17: платіж місяця не більший за справжній борг ----------
const FIVE = { initialAmount: 5000, termMonths: 5, payment: 1000, firstMonth: '2026-09', startDate: '2026-09-01' };
const paid = (page, id, amount, d) => page.evaluate(([id, amount, d]) => { const a = installmentAccounts[0]; expenses.push({ id, name: a.name, amount, date: d, category: '', subcategory: '', createdAt: d + 'T01:00:00Z', updatedAt: d + 'T01:00:00Z', linkedInstallment: a.name, linkedInstallmentId: a.cloudId }); renderAll(); }, [id, amount, d]);
const view = (page) => page.evaluate(() => {
  switchTab('accounting'); switchAccountingTab('installments'); renderAll();
  const sp = (s) => s.replace(/\s+/g, ' ');
  return { count: document.getElementById('installment-summary-count').textContent, pay: sp(document.getElementById('installment-summary-pay').textContent), state: ochMonthPayState(selectedMonth), row: instRowModel(installmentAccounts[0], selectedMonth) };
});
const three = async (page) => { await boot(page, FIVE); for (const m of ['09', '10', '11']) await paid(page, 'p' + m, 1500, '2026-' + m + '-28'); };
test('OCH-PART-CAP: три внески по 1 500 — «0 з 500», 0 з 1, «Аналітика» так само', async ({ page }) => {
  await three(page);
  const v = await view(page);
  expect(v.pay).toContain('0 з 500'); expect(v.count).toBe('сплачено 0 з 1');
  expect([v.state.paid, v.state.count]).toEqual([0, 1]);
  expect([v.row.pay, v.row.due]).toEqual([500, 500]); // те саме, що в рядку ОЧ
});
test('OCH-PART-CAP: у грудні внесено 300 — «300 з 500»', async ({ page }) => {
  await three(page); await paid(page, 'd', 300, '2026-12-10');
  const v = await view(page);
  expect(v.pay).toContain('300 з 500'); expect(v.count).toBe('сплачено 0 з 1');
  expect([v.state.paid, v.state.count]).toEqual([0, 1]);
});
test('OCH-PART-CAP: 600 із 1 000 за більшого боргу — «600 з 1 000»', async ({ page }) => {
  await boot(page); await other(page, 'o1', 600);
  expect((await view(page)).pay).toContain('600 з 1 000');
});
