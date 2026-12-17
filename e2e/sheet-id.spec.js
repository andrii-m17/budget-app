// SHEET-ID (Rev 2.32.587, C): шторка картки й «Відкрити в Обліку» працюють з тим рахунком, який відкрито, а не з позицією/назвою.
// Мок хмари, синтетичні дані; у живу базу нічого не пишеться.
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true });

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    [['SID Альфа', 'sid-c1'], ['SID Бета', 'sid-c2'], ['SID Гамма', 'sid-c3']].forEach(([name, cid]) => {
      bankAccounts.push({ name, creditLimit: 30000, paymentDay: 10, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: cid, cloudId: cid });
      debts.push({ id: 'd-' + cid, name, kind: 'card', month: selectedMonth, balance: 5000, minPayment: 300, minPaymentDone: false, accountId: cid, createdAt: now, updatedAt: now });
    });
    populateBankDebtTable();
  });
}
const idxOf = (page, cid) => page.evaluate((cid) => bankAccounts.findIndex(a => a.cloudId === cid), cid);
const open = async (page, i) => { await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(i); }, i); await page.waitForTimeout(600); };
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
const debtOf = (page, cid) => page.evaluate((cid) => { const d = debts.find(x => x.accountId === cid && x.month === selectedMonth && !x.deletedAt); return d ? [d.balance, d.minPayment] : null; }, cid);

test.describe('SHEET-ID', () => {
  test('X1: сусідню картку вилучено під відкритою шторкою → борг записано своїй картці', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c2')); // «Бета» (індекс 1)
    await page.evaluate(() => { bankAccounts.splice(0, 1); }); // «Альфа» зникла (синхронізація): позиції зсунулись
    await setVal(page, 'cdd-balance', '4200');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await debtOf(page, 'sid-c2')).toEqual([4200, 300]);
    expect(await debtOf(page, 'sid-c3')).toEqual([5000, 300]);
    expect(await page.evaluate(() => bankAccounts.map(a => a.name))).toEqual(['SID Бета', 'SID Гамма']);
  });
  test('X2: «Видалити» після зсуву списку діє на відкриту картку', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c2'));
    await page.evaluate(() => { bankAccounts.splice(0, 1); window.__rm = null; window.removeBankAccount = function (i) { window.__rm = bankAccounts[i] && bankAccounts[i].cloudId; }; });
    await page.evaluate(() => deleteCardDebtFromDrawer());
    expect(await page.evaluate(() => window.__rm)).toBe('sid-c2');
  });
  test('X3: «Відкрити в Обліку» після перейменування й нової картки з тією самою назвою → правильна картка', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { // стара картка перейменована, нова має стару назву
      const a = bankAccounts.find(x => x.cloudId === 'sid-c1'); a.name = 'SID Нова назва'; debts.filter(d => d.accountId === 'sid-c1').forEach(d => { d.name = 'SID Нова назва'; d.balance = 400; });
      const g = bankAccounts.find(x => x.cloudId === 'sid-c3'); g.name = 'SID Альфа'; debts.filter(d => d.accountId === 'sid-c3').forEach(d => { d.name = 'SID Альфа'; d.balance = 999; });
    });
    await page.evaluate((m) => openPaymentInAccounts({ kind: 'card', name: 'SID Альфа', accountId: 'sid-c1', month: m }), await page.evaluate(() => selectedMonth));
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => document.getElementById('cdd-balance').value.replace(/\s/g, ''))).toBe('400');
    expect(await page.evaluate(() => editingBankRef && editingBankRef.cloudId)).toBe('sid-c1');
  });
  test('X3б: без accountId і зі спільною назвою — шторку не відкрито (без вгадування)', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { bankAccounts.find(x => x.cloudId === 'sid-c3').name = 'SID Альфа'; bankAccounts.find(x => x.cloudId === 'sid-c3').clientId = 'x3'; });
    await page.evaluate((m) => openPaymentInAccounts({ kind: 'card', name: 'SID Альфа', month: m }), await page.evaluate(() => selectedMonth));
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  });
  test('X4: картку видалено іншим пристроєм під відкритою шторкою → нічого не змінено, шторка закрита', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c2'));
    await page.evaluate(() => { bankAccounts.splice(1, 1); });
    await setVal(page, 'cdd-balance', '1111');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await debtOf(page, 'sid-c2')).toEqual([5000, 300]);
    expect(await debtOf(page, 'sid-c3')).toEqual([5000, 300]);
    expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  });
  test('X4б: картку приховано з місяця форми → дія не виконується', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c2'));
    await page.evaluate(() => { hideEntityFromMonth(hideKey('SID Бета', 'card'), selectedMonth, hideKeyLegacy('SID Бета', 'card'), 'SID Бета'); });
    await setVal(page, 'cdd-balance', '1111');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await debtOf(page, 'sid-c2')).toEqual([5000, 300]);
    expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  });
  test('X5а: запис місяця видалено іншим пристроєм, правок нема → закрито без запису', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c2'));
    await page.evaluate(() => { const d = debts.find(x => x.accountId === 'sid-c2'); d.deletedAt = new Date().toISOString(); d.updatedAt = d.deletedAt; });
    const n = await page.evaluate(() => debts.length);
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await page.evaluate(() => debts.length)).toBe(n);
    expect(await page.evaluate(() => !!debts.find(x => x.accountId === 'sid-c2').deletedAt)).toBe(true);
    expect(await page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'))).toBe(false);
  });
  test('X5б: запис місяця видалено, є правки → підтвердження; після «так» створено новий запис', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c2'));
    await page.evaluate(() => { const d = debts.find(x => x.accountId === 'sid-c2'); d.deletedAt = new Date().toISOString(); d.updatedAt = d.deletedAt; });
    await setVal(page, 'cdd-balance', '1234');
    await page.evaluate(() => { window.__sv = saveCardDebtDrawer(); });
    await page.waitForTimeout(500);
    await expect(page.getByText(/видалено на іншому пристрої/)).toBeVisible();
    expect(await debtOf(page, 'sid-c2')).toBeNull(); // до підтвердження нічого не створено
    await page.getByRole('button', { name: /Зберегти/ }).last().click();
    await page.waitForTimeout(800);
    expect((await debtOf(page, 'sid-c2'))[0]).toBe(1234);
  });
  test('контроль: звичайне збереження без зсуву пише картці', async ({ page }) => {
    await boot(page);
    await open(page, await idxOf(page, 'sid-c3'));
    await setVal(page, 'cdd-balance', '4000');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await debtOf(page, 'sid-c3')).toEqual([4000, 300]);
  });
  test('«Внести» з рядка ОЧ: форма прив\'язується до тієї ОЧ за id, навіть якщо нова ОЧ має стару назву', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => {
      const now = new Date().toISOString();
      installmentAccounts.push({ name: 'SID Телефон', initialAmount: 12000, firstMonth: selectedMonth, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'sid-i1', cloudId: 'sid-i1' });
      installmentAccounts.push({ name: 'SID Ноутбук', initialAmount: 20000, firstMonth: selectedMonth, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'sid-i2', cloudId: 'sid-i2' });
      // перша ОЧ перейменована, друга отримала стару назву
      installmentAccounts[0].name = 'SID Новий телефон'; installmentAccounts[1].name = 'SID Телефон';
    });
    await page.evaluate((m) => payInstallmentPrefill({ kind: 'installment', name: 'SID Телефон', accountId: 'sid-i1', month: m, amount: 1000, date: m + '-15' }), await page.evaluate(() => selectedMonth));
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => confirmedInstallmentLinkRef && confirmedInstallmentLinkRef.cloudId)).toBe('sid-i1');
  });
});
