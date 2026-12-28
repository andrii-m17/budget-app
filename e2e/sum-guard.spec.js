// SUM-GUARD (Rev 2.32.803, C): сплачений внесок ОЧ не пропонується вдруге. Лише мок і синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
const TOAST_ALL = 'Цю ОЧ уже сплачено', TOAST_ONE = 'Цей внесок уже сплачено';

async function boot(page, acc) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(900);
  await page.evaluate((extra) => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Тест ОЧ Груша', cloudId: 'sg-1', initialAmount: 2000, termMonths: 2, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now }, extra || {}));
    window.__m0 = m0; window.__m1 = ppNextMonth(m0); selectedMonth = m0;
    window.__toasts = []; const orig = window.showTextToast; window.showTextToast = (t, k) => { window.__toasts.push(t); return orig(t, k); };
    populateMonths(); renderAll(); switchTab('vytraty'); resetExpenseForm();
  }, acc || null);
}
const pay = (page, amount) => page.evaluate((a) => { const acc = installmentAccounts[0], d = localDateISO(), id = 'p' + expenses.length; expenses.unshift({ id, name: acc.name, amount: a, date: d, category: '', subcategory: '', createdAt: d + 'T10:00:0' + expenses.length + 'Z', updatedAt: d + 'T10:00:00Z', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId }); }, amount);
const draft = (page) => page.evaluate(() => { document.getElementById('expfielda7').value = 'Чернетка Кава'; document.getElementById('f-amount').value = '55'; saveExpenseDraft(); });
const state = (page) => page.evaluate(() => ({ name: document.getElementById('expfielda7').value, amount: document.getElementById('f-amount').value.replace(/\s/g, ''), count: expenses.length,
  sheet: document.getElementById('installment-drawer').classList.contains('open'), payments: !document.getElementById('payments-screen').classList.contains('hidden'),
  toast: window.__toasts.join('|') }));
// «Облік → Оплатити»: шторка відкрита на поточному місяці; before — те, що стається, поки шторка чи вікно відкриті
async function fromSheet(page, before, hasDraft) {
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(400);
  if (!hasDraft && before) await before();
  await page.evaluate(() => payInstallmentQuick());
  if (hasDraft) { await page.waitForTimeout(200); if (before) await before(); await page.locator('#app-modal-confirm-btn').click(); }
  await page.waitForTimeout(500);
}
// «Платежі → Внести»: item за вибраний місяць
async function fromPayments(page, month, before, hasDraft) {
  await page.evaluate(() => { switchTab('analytics'); openPaymentsScreen(null); });
  await page.waitForTimeout(400);
  if (!hasDraft && before) await before();
  await page.evaluate((mk) => { const acc = installmentAccounts[0] || { name: 'Тест ОЧ Груша', cloudId: 'sg-1' }, m = window[mk]; payInstallmentPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: m, date: m + '-28', amount: 1000 }); }, month);
  if (hasDraft) { await page.waitForTimeout(200); if (before) await before(); await page.locator('#app-modal-confirm-btn').click(); }
  await page.waitForTimeout(500);
}
const expectBlocked = async (page, toast, hasDraft, count) => {
  const s = await state(page);
  expect(s.toast).toContain(toast);
  expect(s.name).toBe(hasDraft ? 'Чернетка Кава' : ''); expect(s.amount).toBe(hasDraft ? '55' : ''); expect(s.count).toBe(count);
  return s;
};

for (const hasDraft of [true, false]) {
  const tag = hasDraft ? 'з чернеткою' : 'без чернетки';
  test('Облік → Оплатити, ОЧ повністю сплачена (' + tag + '): тост, форма й шторка не змінені', async ({ page }) => {
    await boot(page); if (hasDraft) await draft(page);
    await fromSheet(page, async () => { await pay(page, 1000); await pay(page, 1000); }, hasDraft);
    const s = await expectBlocked(page, TOAST_ALL, hasDraft, 2);
    expect(s.sheet, 'шторка ОЧ лишилась').toBe(true);
  });
  test('Платежі → Внести, ОЧ повністю сплачена (' + tag + '): тост, екран «Платежі» лишається', async ({ page }) => {
    await boot(page); if (hasDraft) await draft(page);
    await fromPayments(page, '__m1', async () => { await pay(page, 1000); await pay(page, 1000); }, hasDraft);
    const s = await expectBlocked(page, TOAST_ALL, hasDraft, 2);
    expect(s.payments, 'екран «Платежі» лишився').toBe(true);
  });
  test('Обраний внесок (не останній) тим часом сплачено, є наступний (' + tag + '): обидва входи — тост, нічого не підставлено', async ({ page }) => {
    await boot(page); if (hasDraft) await draft(page);
    await fromSheet(page, () => pay(page, 1000), hasDraft);
    expect((await expectBlocked(page, TOAST_ONE, hasDraft, 1)).sheet).toBe(true);
    await page.evaluate(() => closeInstallmentEditor()); await page.waitForTimeout(500);
    await fromPayments(page, '__m0', null, false); // Rev 2.32.824: «вже сплачено» — одразу, вікна заміни чернетки немає
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open'))).toBe(false);
    await expectBlocked(page, TOAST_ONE, hasDraft, 1);
  });
}
test('Частково сплачений внесок — залишок; не сплачений — повна сума (обидва входи)', async ({ page }) => {
  await boot(page);
  await pay(page, 400);
  await fromSheet(page, null, false);
  expect((await state(page)).amount).toBe('600');
  await page.evaluate(() => resetExpenseForm());
  await fromPayments(page, '__m1', null, false);
  expect((await state(page)).amount).toBe('600'); // Rev 2.32.824: сьогоднішній чек ляже в поточний місяць — пропонуємо його залишок
});
test('ОЧ без графіка — чинний запасний варіант (типовий внесок)', async ({ page }) => {
  await boot(page, { termMonths: null, payment: 700 });
  await fromSheet(page, async () => { await page.evaluate(() => { document.getElementById('idd-pay').value = '700'; }); }, false);
  const s = await state(page);
  expect(s.name).toBe('Тест ОЧ Груша'); expect(s.amount).toBe('700'); expect(s.toast).not.toContain('сплачено');
});
test('ОЧ видалено під вікном — «ОЧ не знайдено», чернетка ціла', async ({ page }) => {
  await boot(page); await draft(page);
  await fromPayments(page, '__m0', async () => { await page.evaluate(() => { installmentAccounts.length = 0; }); }, true);
  await expectBlocked(page, 'ОЧ не знайдено', true, 0);
});
test('«Платежі → Внести» для частково сплаченого внеску — залишок', async ({ page }) => {
  await boot(page);
  await pay(page, 400);
  await fromPayments(page, '__m0', null, false);
  expect((await state(page)).amount).toBe('600');
});
test('«Облік → Оплатити»: ОЧ видалено під вікном — «ОЧ не знайдено», чернетка ціла', async ({ page }) => {
  await boot(page); await draft(page);
  await fromSheet(page, async () => { await page.evaluate(() => { installmentAccounts.length = 0; }); }, true);
  await expectBlocked(page, 'ОЧ не знайдено', true, 0);
});
