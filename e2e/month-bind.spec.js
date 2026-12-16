// MONTH-BIND (Rev 2.32.522, C): форма пише в той місяць, з яким її відкрито, а не в живий selectedMonth. Мок хмари, синтетичні дані, керований годинник; жива база не чіпається.
// Дві межі: 31.12 → 01.01 і 30.11 → 01.12. Перехід дня викликає той самий checkDayRollover, що опівночі в застосунку.
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true });

const BOUNDS = [
  { name: '31.12 → 01.01', before: [2026, 11, 31], m0: '2026-12', m1: '2027-01', label0: 'грудень' },
  { name: '30.11 → 01.12', before: [2026, 10, 30], m0: '2026-11', m1: '2026-12', label0: 'листопад' },
];
async function boot(page, b) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date(b.before[0], b.before[1], b.before[2], 23, 59, 30) });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => selectedMonth)).toBe(b.m0);
}
const passMidnight = async (page, b) => {
  await page.clock.fastForward(60000); await page.waitForTimeout(300);
  expect(await page.evaluate(() => selectedMonth)).toBe(b.m1); // перехід дня справді «поїхав» на новий місяць
};
const seedCard = (page, b, o) => page.evaluate(({ b, o }) => {
  const now = new Date().toISOString();
  bankAccounts.push({ name: 'МБ Картка', creditLimit: 50000, paymentDay: 10, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'mb-card' });
  if (o.dec) debts.push({ id: 'mb-d0', name: 'МБ Картка', kind: 'card', month: b.m0, balance: o.dec[0], minPayment: o.dec[1], minPaymentDone: !!o.dec[2], createdAt: now, updatedAt: now });
  if (o.jan) debts.push({ id: 'mb-d1', name: 'МБ Картка', kind: 'card', month: b.m1, balance: o.jan[0], minPayment: o.jan[1], minPaymentDone: !!o.jan[2], createdAt: now, updatedAt: now });
  populateBankDebtTable();
  return bankAccounts.findIndex(a => a.name === 'МБ Картка');
}, { b, o });
const cardDebts = (page) => page.evaluate(() => debts.filter(d => d.kind === 'card' && !d.deletedAt).map(d => [d.month, d.balance, d.minPayment, !!d.minPaymentDone]).sort());
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
const openCard = async (page, i) => { await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(i); }, i); await page.waitForTimeout(600); };

for (const b of BOUNDS) {
  test.describe(b.name, () => {
    test('картка: сума, січневий (новий) запис є — не зачеплено', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false], jan: [7000, 350, false] });
      await openCard(page, i);
      await setVal(page, 'cdd-balance', '9000'); await setVal(page, 'cdd-minpay', '450');
      await passMidnight(page, b);
      await page.evaluate(() => saveCardDebtDrawer());
      expect(await cardDebts(page)).toEqual([[b.m0, 9000, 450, false], [b.m1, 7000, 350, false]]);
    });
    test('картка: нового запису немає — зайвий не створюється', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false] });
      await openCard(page, i);
      await setVal(page, 'cdd-balance', '9000');
      await passMidnight(page, b);
      await page.evaluate(() => saveCardDebtDrawer());
      expect(await cardDebts(page)).toEqual([[b.m0, 9000, 400, false]]);
    });
    test('картка: лише прапорець «Мін. платіж внесено»', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false], jan: [7000, 350, false] });
      await openCard(page, i);
      await page.evaluate(() => cddSetPaid(true));
      await passMidnight(page, b);
      await page.evaluate(() => saveCardDebtDrawer());
      expect(await cardDebts(page)).toEqual([[b.m0, 8000, 400, true], [b.m1, 7000, 350, false]]);
    });
    test('картка: перше «Зберегти» впало до опівночі, повторне після — у місяць форми', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false], jan: [7000, 350, false] });
      await openCard(page, i);
      await setVal(page, 'cdd-balance', '9000');
      await page.evaluate(() => { window.__realSaveDebts = saveDebts; saveDebts = async function(){ throw new Error('offline'); }; });
      await page.evaluate(() => saveCardDebtDrawer().catch(() => {}));
      await page.evaluate(() => { saveDebts = window.__realSaveDebts; });
      expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(true);
      await passMidnight(page, b);
      await page.evaluate(() => saveCardDebtDrawer());
      expect(await cardDebts(page)).toEqual([[b.m0, 9000, 400, false], [b.m1, 7000, 350, false]]);
    });
    test('картка: зміна місяця через performMonthChange при відкритій шторці', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false] });
      await openCard(page, i);
      await setVal(page, 'cdd-balance', '9100');
      await page.evaluate(() => performMonthChange(shiftMonth(selectedMonth, -2)));
      await page.evaluate(() => saveCardDebtDrawer());
      expect(await cardDebts(page)).toEqual([[b.m0, 9100, 400, false]]);
    });
    test('картка: підпис місяця у шторці лишається місяцем форми', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false] });
      await openCard(page, i);
      await passMidnight(page, b);
      await page.evaluate(() => { renderAll(); });
      expect((await page.textContent('#cdd-month-lbl')).toLowerCase()).toContain(b.label0);
    });
    test('контроль: форма, відкрита після опівночі, пише в поточний місяць', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false], jan: [7000, 350, false] });
      await passMidnight(page, b);
      await openCard(page, i);
      await setVal(page, 'cdd-balance', '7500');
      await page.evaluate(() => saveCardDebtDrawer());
      expect(await cardDebts(page)).toEqual([[b.m0, 8000, 400, false], [b.m1, 7500, 350, false]]);
    });
    test('контроль: ручно вибраний місяць працює як раніше', async ({ page }) => {
      await boot(page, b);
      const i = await seedCard(page, b, { dec: [8000, 400, false], jan: [7000, 350, false] });
      await page.evaluate(() => onMonthChange(shiftMonth(selectedMonth, -1)));
      await openCard(page, i);
      await setVal(page, 'cdd-balance', '6000');
      await page.evaluate(() => saveCardDebtDrawer());
      const prev = await page.evaluate(() => selectedMonth);
      expect(prev < b.m0).toBe(true);
      expect((await cardDebts(page)).find(r => r[0] === prev)[1]).toBe(6000);
      expect((await cardDebts(page)).filter(r => r[0] !== prev)).toEqual([[b.m0, 8000, 400, false], [b.m1, 7000, 350, false]]);
    });

    // ---------- ОЧ ----------
    test('ОЧ: залишок за місяцем форми, інший місяць не зачеплено', async ({ page }) => {
      await boot(page, b);
      const i = await page.evaluate((b) => {
        const now = new Date().toISOString();
        installmentAccounts.push({ name: 'МБ Розстрочка', initialAmount: 12000, firstMonth: shiftMonth(b.m0, -2), termMonths: 12, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'mb-inst' });
        debts.push({ id: 'mb-i0', name: 'МБ Розстрочка', kind: 'installment', month: b.m0, balance: 9000, monthlyPayment: 1000, createdAt: now, updatedAt: now });
        debts.push({ id: 'mb-i1', name: 'МБ Розстрочка', kind: 'installment', month: b.m1, balance: 8000, monthlyPayment: 1000, createdAt: now, updatedAt: now });
        return installmentAccounts.findIndex(a => a.name === 'МБ Розстрочка');
      }, b);
      await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(i); }, i); await page.waitForTimeout(700);
      await setVal(page, 'idd-balance', '8800');
      await passMidnight(page, b);
      await page.evaluate(() => saveInstallmentDrawer());
      const r = await page.evaluate(() => debts.filter(d => d.kind === 'installment' && !d.deletedAt).map(d => [d.month, d.balance]).sort());
      expect(r).toEqual([[b.m0, 8800], [b.m1, 8000]]);
    });

    // ---------- Дохід ----------
    const seedInc = (page, b, dec, jan) => page.evaluate(({ b, dec, jan }) => {
      const now = new Date().toISOString(), s = INCOME_SOURCES[0].id;
      if (dec) incomes.push({ id: 'mb-n0', date: b.m0 + '-01', source: s, amount: dec, createdAt: now, updatedAt: now });
      if (jan) incomes.push({ id: 'mb-n1', date: b.m1 + '-01', source: s, amount: jan, createdAt: now, updatedAt: now });
    }, { b, dec, jan });
    const incs = (page) => page.evaluate(() => incomes.filter(x => !x.deletedAt).map(x => [monthKey(x.date), x.amount]).sort());
    const openInc = async (page) => { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('data'); openIncomeEditor(0); }); await page.waitForTimeout(600); };

    test('дохід: «Додати частину» після опівночі — у місяць форми', async ({ page }) => {
      await boot(page, b); await seedInc(page, b, 1000, 2000); await openInc(page);
      await page.evaluate(() => incAddPartStart());
      await passMidnight(page, b);
      await setVal(page, 'fldinc2', '300');
      await page.evaluate(() => saveIncomeDrawer());
      expect(await incs(page)).toEqual([[b.m0, 1300], [b.m1, 2000]]);
    });
    test('дохід: «Очистити» — текст називає місяць форми, діє лише на нього', async ({ page }) => {
      await boot(page, b); await seedInc(page, b, 1000, 2000); await openInc(page);
      await passMidnight(page, b);
      await page.evaluate(() => incClearStart()); await page.waitForTimeout(400);
      const t = (await page.evaluate(() => (document.getElementById('app-modal-text') || {}).textContent || '')).toLowerCase();
      expect(t).toContain(b.label0);
      await page.evaluate(() => document.getElementById('app-modal-confirm-btn').click()); await page.waitForTimeout(900);
      expect(await incs(page)).toEqual([[b.m1, 2000]]);
    });
    test('дохід: звичайне збереження за місяцем форми, нового місяця немає — не створюється', async ({ page }) => {
      await boot(page, b); await seedInc(page, b, 1000, 0); await openInc(page);
      await setVal(page, 'ind-amount', '1500');
      await passMidnight(page, b);
      await page.evaluate(() => saveIncomeDrawer());
      expect(await incs(page)).toEqual([[b.m0, 1500]]);
    });
    test('дохід: синхронізація при відкритій шторці після опівночі не показує суму нового місяця', async ({ page }) => {
      await boot(page, b); await seedInc(page, b, 1000, 2000); await openInc(page);
      await passMidnight(page, b);
      await page.evaluate(() => { incSheetDataChanged(); });
      expect(await page.evaluate(() => incSheet.saved)).toBe(1000);
      expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('1000');
    });
    test('контроль: дохід, відкритий після опівночі, пише в поточний місяць', async ({ page }) => {
      await boot(page, b); await seedInc(page, b, 1000, 2000);
      await passMidnight(page, b); await openInc(page);
      await setVal(page, 'ind-amount', '2500');
      await page.evaluate(() => saveIncomeDrawer());
      expect(await incs(page)).toEqual([[b.m0, 1000], [b.m1, 2500]]);
    });
  });
}
