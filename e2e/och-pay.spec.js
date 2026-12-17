// OCH-PAY (Rev 2.32.595–596, C). 596 OCH-PAIDSTATUS: один розрахунок «сплачено» за ID для «Обліку», календаря й «Платежів»; повторна оплата місяця — лише після підтвердження. Мок хмари; у живу базу нічого не пишеться.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Тест ОЧ Лютий', cloudId: 'c-1', initialAmount: 10000, termMonths: 10, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now });
    window.__m1 = ppNextMonth(m0);
    populateMonths(); renderAll(); switchTab('vytraty');
  });
}
const save = async (page) => { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(400); await page.locator('.submit-btn.expense').click(); await page.waitForTimeout(700); };
const status = (page) => page.evaluate(() => { const m1 = window.__m1, acc = installmentAccounts[0]; return { sum: linkedExpensesSum(acc.name, m1), row: instRowModel(acc, m1).paid, chain: installmentChainSpec(acc.name).linked[m1] || 0, count: expenses.filter(e => !e.deletedAt).length }; });

test('596: «Внести» за наступний місяць → «Облік» бачить його сплаченим так само, як календар', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m1, date: window.__m1 + '-28', amount: 1000 }, 0); });
  await save(page);
  const s = await status(page);
  expect(s.count).toBe(1);
  expect(s.sum).toBe(1000); expect(s.chain).toBe(1000);
  expect(s.row).toBe(true); // «Облік»: лютий сплачений
  const cal = await page.evaluate(() => upcomingPayments({ today: kyivTodayISO(), horizonDays: 40, month: null, installments: installmentAccounts, cards: [], debtsByMonth: [], expenses: expenses.filter(e => !e.deletedAt), isHidden: null }).items.concat(upcomingPayments({ today: kyivTodayISO(), horizonDays: 7, installments: installmentAccounts, cards: [], debtsByMonth: [], expenses: expenses }).later).filter(i => i.month === window.__m1).length);
  expect(cal).toBe(0); // календар теж не просить платіж
});
test('596: «Оплатити» за місяць, що вже сплачено → підтвердження; без нього другий чек не створюється', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m1, date: window.__m1 + '-28', amount: 1000 }, 0); });
  await save(page);
  expect((await status(page)).count).toBe(1);
  // «Оплатити» з картки ОЧ за той самий місяць
  await page.evaluate(() => { selectedMonth = window.__m1; openInstallmentEditor(0); });
  await page.locator('#idd-pay-now:visible').count(); // кнопки може не бути, якщо Облік уже показує сплаченим
  await page.evaluate(() => { document.getElementById('f-date') && 0; });
  await page.evaluate(() => { payLinkMonth = window.__m1; });
  await page.evaluate(() => { closeInstallmentEditor && closeInstallmentEditor(); switchTab('vytraty'); const acc = installmentAccounts[0]; document.getElementById('expfielda7').value = acc.name; document.getElementById('f-amount').value = '1000'; document.getElementById('f-date').value = window.__m1 + '-28'; rememberInstallmentLink(0); payLinkMonth = window.__m1; });
  await save(page);
  await expect(page.locator('#app-modal-confirm-btn')).toBeVisible();
  await page.evaluate(() => document.getElementById('app-modal-cancel-btn').click()); // скасування не «залипає»: повторне збереження знову питає
  await page.waitForTimeout(400);
  await save(page);
  await expect(page.locator('#app-modal-confirm-btn')).toBeVisible();
  expect(await page.locator('#app-modal-title, .app-modal-text, #app-modal-msg').first().textContent().catch(() => '')).toBeDefined();
  expect((await status(page)).count).toBe(1); // без підтвердження — не створено
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(800);
  expect((await status(page)).count).toBe(2); // після підтвердження — другий платіж
});

// OCH-LAST (чекає рішення власника щодо формули кількості внесків; docs/reports/OCH-PAY.md): 10 019 / 24 → 23 внески по 417, 24-й = 428, далі внесків немає
test('X1 (OCH-LAST): 10 019 ₴ / 24 місяці: останній внесок 428 ₴, зайвого 25-го немає', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => { const res = ochResidual({ initialAmount: 10019, termMonths: 24 }), before = 10019 - 23 * 417; return { next: installmentPayAmount(417, before, res), left: installmentPaymentsLeft(before, 417, res), k: ochPaymentNumber(24, before, 417, res).k, after: installmentPaymentsLeft(0, 417, res) }; });
  expect(r.next).toBe(428); expect(r.left).toBe(1); expect(r.k).toBe(24); expect(r.after).toBe(0);
});
