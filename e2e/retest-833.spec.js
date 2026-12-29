// RETEST-833 (клас C): №10 повтор збереження платежу ОЧ, №17 часткова оплата в «Обліку», №12 другий дотик по сумі. Мок хмари, синтетичні дані.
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

test('RETRY-SUM: після тайм-ауту зміна дати не переписує суму; повтор — один запис', async ({ page }) => {
  await boot(page, ADV); await prefill(page); await timedOut(page);
  await expect(page.locator('#installment-link-hint')).toContainText('1 з 2');
  await date(page, '2026-12-14');
  expect(await amountField(page)).toBe('1000');
  await save(page);
  expect(await dialogOpen(page)).toBe(false);
  expect(await live(page)).toEqual([[1000, '2026-12-14']]);
});
test('RETRY-SUM: суму вписано руками — зберігається вона', async ({ page }) => {
  await boot(page, ADV); await prefill(page); await timedOut(page);
  await page.locator('#f-amount').fill('400');
  await date(page, '2026-12-14'); await save(page);
  expect(await live(page)).toEqual([[400, '2026-12-14']]);
});
const paidAndEarly = async (page) => {
  await boot(page); await prefill(page); await other(page, 'o1', 1000); await other(page, 'o2', 1000);
  await date(page, '2026-11-20'); await save(page);
};
const confirm = async (page) => { await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(800); };
test('RETRY-SUM: дата до початку й ОЧ уже погашена — два питання по черзі, один запис', async ({ page }) => {
  await boot(page); await prefill(page); await other(page, 'o1', 1000); await other(page, 'o2', 1000);
  await date(page, '2026-11-20'); await save(page);
  await expect(text(page)).toContainText('Дата раніше за початок ОЧ');
  await confirm(page);
  await expect(text(page)).toContainText('Усі внески цієї ОЧ уже сплачено');
  await confirm(page);
  expect(await dialogOpen(page)).toBe(false);
  expect(await count(page)).toBe(3);
});
test('RETRY-SUM: після згоди змінилась дата — питання про дату знову', async ({ page }) => {
  await paidAndEarly(page);
  await confirm(page);
  await expect(text(page)).toContainText('Усі внески');
  await date(page, '2026-11-19');
  await confirm(page);
  await expect(text(page)).toContainText('Дата раніше за початок ОЧ');
  expect(await count(page)).toBe(2);
});

const lines = (page) => page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); renderAll(); return [document.getElementById('installment-summary-count').textContent, document.getElementById('installment-summary-pay').textContent.replace(/\s+/g, ' ')]; });
test('OCH-PART: 600 з 1 000 — у план платіж за графіком, лічильник 0 з 1', async ({ page }) => {
  await boot(page);
  expect((await lines(page))[1]).toContain('0 з 1 000');
  await other(page, 'o1', 600);
  const r = await lines(page);
  expect(r[0]).toBe('сплачено 0 з 1'); expect(r[1]).toContain('600 з 1 000');
});
test('OCH-PART: разом зі сплаченою 500 — «1 100 з 1 500», 1 з 2', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    const a = installmentAccounts[0], b = Object.assign({}, a, { name: 'Тест ОЧ Друга', cloudId: 'c-2', initialAmount: 1000, payment: 500 }), d = localDateISO();
    installmentAccounts.push(b);
    expenses.push({ id: 'b1', name: b.name, amount: 500, date: d, category: '', subcategory: '', createdAt: d + 'T01:00:00Z', updatedAt: d + 'T01:00:00Z', linkedInstallment: b.name, linkedInstallmentId: 'c-2' });
  });
  await other(page, 'o1', 600);
  const r = await lines(page);
  expect(r[0]).toBe('сплачено 1 з 2'); expect(r[1]).toContain('1 100 з 1 500');
});
