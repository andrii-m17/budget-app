// AMOUNT-GATE (Rev 2.32.582, C): єдина перевірка сум. Невалідне чи неоднозначне ніколи не стирає чинний запис і не означає «видалити».
// Мок хмари, синтетичні дані; живу базу не чіпаємо. X1–X7 із ТЗ.
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true });

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
}
// «abc» фільтр поля (amountTypedState) стер би на вході; такі значення можливі лише програмно (автозаповнення, вставка в обхід), тож для них подію input не шлемо.
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; if(!/[a-z]/i.test(v)) e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
const seedCard = (page, o) => page.evaluate((o) => {
  const now = new Date().toISOString();
  bankAccounts.push({ name: 'AG Картка', creditLimit: 50000, paymentDay: 10, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'ag-card' });
  debts.push({ id: 'ag-d0', name: 'AG Картка', kind: 'card', month: selectedMonth, balance: o[0], minPayment: o[1], minPaymentDone: !!o[2], createdAt: now, updatedAt: now });
  populateBankDebtTable();
  return bankAccounts.findIndex(a => a.name === 'AG Картка');
}, o);
const cardRows = (page) => page.evaluate(() => debts.filter(d => d.kind === 'card' && !d.deletedAt).map(d => [d.balance, d.minPayment, !!d.minPaymentDone]));
const openCard = async (page, i) => { await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(i); }, i); await page.waitForTimeout(600); };
const saveCard = (page) => page.evaluate(() => saveCardDebtDrawer());

test.describe('AMOUNT-GATE', () => {
  // X1: картка
  for (const bad of ['-1', 'abc', '99999999999', '1,250', '12.50,00']) {
    test(`картка: борг «${bad}» блокує збереження, чинний запис без змін`, async ({ page }) => {
      await boot(page);
      const i = await seedCard(page, [8000, 400, false]);
      await openCard(page, i);
      await setVal(page, 'cdd-balance', bad);
      await saveCard(page);
      expect(await cardRows(page)).toEqual([[8000, 400, false]]);
      expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(true);
    });
  }
  for (const bad of ['-1', 'abc', '0,49']) {
    test(`картка: мінімум «${bad}» блокує збереження, мінімум не знімається`, async ({ page }) => {
      await boot(page);
      const i = await seedCard(page, [8000, 400, false]);
      await openCard(page, i);
      await setVal(page, 'cdd-minpay', bad);
      await saveCard(page);
      expect(await cardRows(page)).toEqual([[8000, 400, false]]);
    });
  }
  // X4: порожній борг при заповненому мінімумі
  test('картка: порожній борг при мінімумі 400 — збереження заблоковано з поясненням, запис на місці', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page, [8000, 400, false]);
    await openCard(page, i);
    await setVal(page, 'cdd-balance', '');
    await saveCard(page);
    expect(await cardRows(page)).toEqual([[8000, 400, false]]);
    expect(await page.evaluate(() => document.body.innerText)).toContain('Вкажіть борг або очистіть мінімальний платіж');
  });
  test('картка: обидва поля порожні — явне очищення місяця, як раніше', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page, [8000, 400, false]);
    await openCard(page, i);
    await setVal(page, 'cdd-balance', ''); await setVal(page, 'cdd-minpay', '');
    await saveCard(page);
    expect(await cardRows(page)).toEqual([]);
  });
  // X5: стерти й знову ввести ті самі 8 000 — «внесено» лишається
  test('картка: стерти й знову ввести ті самі 8 000 — позначка «внесено» лишається', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page, [8000, 400, true]);
    await openCard(page, i);
    await setVal(page, 'cdd-balance', '');
    await setVal(page, 'cdd-balance', '8000');
    await saveCard(page);
    expect(await cardRows(page)).toEqual([[8000, 400, true]]);
  });
  // X6: звичайне введення
  test('картка: «1 250» і «12,5» працюють як раніше (1250 і 13)', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page, [8000, 400, false]);
    await openCard(page, i);
    await setVal(page, 'cdd-balance', '1 250'); await setVal(page, 'cdd-minpay', '12,5');
    await saveCard(page);
    expect(await cardRows(page)).toEqual([[1250, 13, false]]);
  });
  test('картка: борг 0 при заповненому мінімумі — дозволено (як раніше), «внесено» знімається', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page, [8000, 400, true]);
    await openCard(page, i);
    await setVal(page, 'cdd-balance', '0');
    await saveCard(page);
    expect(await cardRows(page)).toEqual([[0, 400, false]]);
  });

  // ОЧ
  for (const bad of ['-1', 'abc', '99999999999']) {
    test(`ОЧ: залишок «${bad}» блокує збереження, чинний залишок без змін`, async ({ page }) => {
      await boot(page);
      const i = await page.evaluate(() => {
        const now = new Date().toISOString();
        installmentAccounts.push({ name: 'AG Розстрочка', initialAmount: 12000, firstMonth: shiftMonth(selectedMonth, -2), termMonths: 12, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'ag-inst' });
        debts.push({ id: 'ag-i0', name: 'AG Розстрочка', kind: 'installment', month: selectedMonth, balance: 9000, monthlyPayment: 1000, createdAt: now, updatedAt: now });
        return installmentAccounts.findIndex(a => a.name === 'AG Розстрочка');
      });
      await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(i); }, i); await page.waitForTimeout(700);
      await setVal(page, 'idd-balance', bad);
      await page.evaluate(() => saveInstallmentDrawer());
      expect(await page.evaluate(() => debts.filter(d => d.kind === 'installment' && !d.deletedAt).map(d => d.balance))).toEqual([9000]);
    });
  }

  // Дохід
  const seedInc = (page, amount) => page.evaluate((amount) => { const now = new Date().toISOString(); incomes.push({ id: 'ag-n0', date: selectedMonth + '-01', source: INCOME_SOURCES[0].id, amount, createdAt: now, updatedAt: now }); }, amount);
  const incAlive = (page) => page.evaluate(() => incomes.filter(x => !x.deletedAt).map(x => x.amount));
  const openInc = async (page) => { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('data'); openIncomeEditor(0); }); await page.waitForTimeout(600); };
  // X2
  test('дохід: 12 000 → «0,49» — помилка, 12 000 на місці, у Кошику нічого', async ({ page }) => {
    await boot(page); await seedInc(page, 12000); await openInc(page);
    await setVal(page, 'ind-amount', '0,49');
    await page.evaluate(() => saveIncomeDrawer());
    expect(await incAlive(page)).toEqual([12000]);
    expect(await page.evaluate(() => incomes.filter(x => x.deletedAt).length)).toBe(0);
    expect(await page.evaluate(() => document.body.innerText)).toContain('Мінімум 1 ₴');
  });
  test('дохід: явний 0 лишається «очистити» (контроль, як раніше)', async ({ page }) => {
    await boot(page); await seedInc(page, 12000); await openInc(page);
    await setVal(page, 'ind-amount', '0');
    await page.evaluate(() => saveIncomeDrawer());
    expect(await incAlive(page)).toEqual([]);
  });
  test('дохід: «12 000,49» — це 12 000, а не «незбережена правка»; дії не ховаються', async ({ page }) => {
    await boot(page); await seedInc(page, 12000); await openInc(page);
    await setVal(page, 'ind-amount', '12 000,49');
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); incSheetUi(); });
    expect(await page.evaluate(() => incFieldValue())).toBe(12000);
    expect(await page.evaluate(() => document.getElementById('ind-clear-btn').classList.contains('hidden'))).toBe(false);
  });
  test('дохід: «Додати частину» «300,5» → 301 (не 3 005), підсумок 12 301', async ({ page }) => {
    await boot(page); await seedInc(page, 12000); await openInc(page);
    await page.evaluate(() => incAddPartStart());
    await setVal(page, 'fldinc2', '300,5');
    expect(await page.evaluate(() => incFieldValue())).toBe(12301);
    await page.evaluate(() => saveIncomeDrawer());
    expect(await incAlive(page)).toEqual([12301]);
  });
  test('дохід: «Додати частину» з невалідним «1,250» не зберігається як +0', async ({ page }) => {
    await boot(page); await seedInc(page, 12000); await openInc(page);
    await page.evaluate(() => incAddPartStart());
    await setVal(page, 'fldinc2', '1,250');
    await page.evaluate(() => saveIncomeDrawer());
    expect(await incAlive(page)).toEqual([12000]);
    expect(await page.evaluate(() => document.getElementById('income-drawer').classList.contains('open'))).toBe(true);
  });
  test('дохід: звичайне «12 345» зберігається', async ({ page }) => {
    await boot(page); await seedInc(page, 12000); await openInc(page);
    await setVal(page, 'ind-amount', '12 345');
    await page.evaluate(() => saveIncomeDrawer());
    expect(await incAlive(page)).toEqual([12345]);
  });

  // X3: витрата
  test('витрата: «125 ₴⏎40 ₴» і «1,250» відхилено, «1 250⏎» приймається', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const el = (v) => ({ value: v });
      return [readPositiveAmount(el('125 ₴\n40 ₴')), readPositiveAmount(el('1,250')), readPositiveAmount(el('1 250\n')), readPositiveAmount(el('12,5'))];
    });
    expect(Number.isNaN(r[0])).toBe(true); expect(Number.isNaN(r[1])).toBe(true); expect(r[2]).toBe(1250); expect(r[3]).toBe(13);
  });

  // X7: Excel і JSON
  test('Excel: 0,49 пропускається з причиною «сума менше 1 ₴», не «без суми/дати»', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const row = { 'Витрата': 'Тест', 'Сума': 0.49, 'Дата': '2025-03-05' };
      excelLastReject = null;
      const mapped = mapExcelExpenseRow(row);
      return { mapped, reason: excelLastReject, ok: mapExcelExpenseRow({ 'Витрата': 'Тест', 'Сума': 12.24, 'Дата': '2025-03-05' }) };
    });
    expect(r.mapped).toBeNull(); expect(r.reason).toBe('too-small'); expect(r.ok.amount).toBe(12);
  });
  test('JSON: дріб округлюється (12,24 → 12), «1,250» і від\'ємне пропускаються цілим записом із лічильником', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      RESTORE_AMOUNT_REJECTS.count = 0; RESTORE_AMOUNT_REJECTS.reasons = {};
      const out = sanitizeBackupAmounts([
        { id: 'a', amount: 12.24 }, { id: 'b', amount: '1,250' }, { id: 'c', amount: -5 }, { id: 'd', amount: '0,49' }, { id: 'e', amount: '1 250' },
      ], [['amount', true, false]]);
      return { ids: out.map(x => x.id), vals: out.map(x => x.amount), rej: RESTORE_AMOUNT_REJECTS.count, reasons: RESTORE_AMOUNT_REJECTS.reasons };
    });
    expect(r.ids).toEqual(['a', 'e']); expect(r.vals).toEqual([12, 1250]); expect(r.rej).toBe(3);
    expect(r.reasons).toEqual({ ambiguous: 1, negative: 1, 'too-small': 1 });
  });
});
