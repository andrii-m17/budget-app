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

// Rev 2.32.598 (OCH-ALLOC): сценарій тестувальника — січень сплачено, «Внести» за лютий ставить СЬОГОДНІ; чек закриває найстарший незакритий внесок (лютий) і показується «Внесено наперед».
const seedPaid = (page, amount, date) => page.evaluate(([amount, date]) => { const acc = installmentAccounts[0]; expenses.unshift({ id: 'seed-' + date, name: acc.name, amount, date, category: '', subcategory: '', createdAt: date + 'T10:00:00Z', updatedAt: date + 'T10:00:00Z', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId }); renderAll(); }, [amount, date]);
test('598 X2: січень сплачено, «Внести» за лютий → один чек із сьогоднішньою датою; лютий «Внесено наперед» в «Обліку» й календарі; PAY-MONTH-WARN немає', async ({ page }) => {
  await boot(page);
  await seedPaid(page, 1000, await page.evaluate(() => monthKey(localDateISO()) + '-10'));
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m1, date: window.__m1 + '-28', amount: 1000 }, 0); });
  expect(await page.locator('#f-date').inputValue()).toBe(await page.evaluate(() => localDateISO())); // сьогодні
  await save(page);
  await expect(page.locator('#app-modal-text')).toContainText('наперед. Продовжити?'); // правка за рев'ю: питаємо щоразу, коли чек закриває внесок пізнішого місяця
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).length)).toBe(1); // без підтвердження чек не створюється
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(800);
  const s = await page.evaluate(() => { const acc = installmentAccounts[0], m1 = window.__m1, a = ochAllocFor(acc), row = a.byMonth[m1], pv = instRowModel(acc, m1); return { count: expenses.filter(e => !e.deletedAt).length, state: row.state, advance: row.advance, paidAt: row.paidAt, today: localDateISO(), rowPaid: pv.paid, text: installmentStateView(pv.pst).text, cal: upcomingPayments({ today: kyivTodayISO(), horizonDays: 40, installments: installmentAccounts, cards: [], debtsByMonth: [], expenses: expenses.filter(e => !e.deletedAt) }).items.concat([]).filter(i => i.month === m1).length }; });
  expect(s.count).toBe(2); expect(s.state).toBe('paid'); expect(s.advance).toBe(true); expect(s.paidAt).toBe(s.today);
  expect(s.rowPaid).toBe(true); expect(s.text).toMatch(/^Внесено наперед · \d\d\.\d\d$/); expect(s.cal).toBe(0);
});
test('598: платіж понад місяць наперед → підтвердження; скасування не залипає; без підтвердження чек не створюється', async ({ page }) => {
  await boot(page);
  const m0 = await page.evaluate(() => monthKey(localDateISO()));
  await seedPaid(page, 1000, m0 + '-10'); await seedPaid(page, 1000, m0 + '-11'); // закрито поточний і наступний; третій чек піде на місяць +2
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m1, date: window.__m1 + '-28', amount: 1000 }, 0); });
  await save(page);
  await expect(page.locator('#app-modal-confirm-btn')).toBeVisible();
  await page.evaluate(() => document.getElementById('app-modal-cancel-btn').click());
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).length)).toBe(2);
  await save(page);
  await expect(page.locator('#app-modal-confirm-btn')).toBeVisible(); // «залипання» немає
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).length)).toBe(3);
});
test('598: підказка у формі — «закриє внесок за <місяць>»', async ({ page }) => {
  await boot(page);
  await seedPaid(page, 1000, await page.evaluate(() => monthKey(localDateISO()) + '-10'));
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m1, date: window.__m1 + '-28', amount: 1000 }, 0); });
  await page.waitForTimeout(300);
  await expect(page.locator('#installment-link-hint .ilh-text')).toContainText('закриє внесок за');
});

// OCH-LAST (чекає рішення власника щодо формули кількості внесків; docs/reports/OCH-PAY.md): 10 019 / 24 → 23 внески по 417, 24-й = 428, далі внесків немає
test('X1 (OCH-LAST): 10 019 ₴ / 24 місяці: останній внесок 428 ₴, зайвого 25-го немає', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => { const res = ochResidual({ initialAmount: 10019, termMonths: 24 }), before = 10019 - 23 * 417; return { next: installmentPayAmount(417, before, res), left: installmentPaymentsLeft(before, 417, res), k: ochPaymentNumber(24, before, 417, res).k, after: installmentPaymentsLeft(0, 417, res) }; });
  expect(r.next).toBe(428); expect(r.left).toBe(1); expect(r.k).toBe(24); expect(r.after).toBe(0);
});

test('598: два чеки в одному місяці з форми → на другому підтвердження «наперед»; без підтвердження другого чека немає', async ({ page }) => {
  await boot(page);
  const m0 = await page.evaluate(() => monthKey(localDateISO()));
  await seedPaid(page, 1000, m0 + '-10'); // поточний внесок закрито
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m1, date: window.__m1 + '-28', amount: 1000 }, 0); });
  await save(page);
  await expect(page.locator('#app-modal-text')).toContainText('наперед. Продовжити?');
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).length)).toBe(1);
  await page.evaluate(() => document.getElementById('app-modal-cancel-btn').click());
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).length)).toBe(1);
});
