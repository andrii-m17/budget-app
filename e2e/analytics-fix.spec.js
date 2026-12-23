// Rev 2.32.613+ (ANALYTICS-FIX): перевірки аналітики на моку (нічого не пишеться в живу базу).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
}
test('613 X2: відкрита деталізація оновлюється, коли змінилась лише загальна сума (підкатегорії ті самі)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(() => {
    const e1 = [{ category: 'Продукти', subcategory: 'Щоденні', amount: 600 }, { category: 'Продукти', amount: 400 }];
    const e2 = [{ category: 'Продукти', subcategory: 'Щоденні', amount: 600 }, { category: 'Продукти', amount: 900 }];
    renderCatCard(e1, '2026-12'); setCatMode('sub');
    document.getElementById('bal-sheet-cats').classList.add('open');
    renderCatsSheet(true);
    const rowsOf = () => Array.from(document.querySelectorAll('#bal-sheet-cats-body .bal-cam')).map(x => x.parentElement.textContent).join('|');
    const before = rowsOf();
    renderCatCard(e2, '2026-12');
    const after = rowsOf();
    window.__rows = [before, after];
    return { before, after };
  });
  expect(r.after, 'відсотки в деталізації перераховані').not.toBe(r.before);
});

test('614 X4: місяць без доходу — без «перевищили дохід»; нова ОЧ видна з «залишок не внесено»; X5 прогрес карток', async ({ page }) => {
  test.setTimeout(120000);
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => {
    const month = monthKey(localDateISO());
    expenses.push({ id: 'x-1', name: 'Тест', amount: 1800, date: month + '-10', category: 'Продукти', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    selectedMonth = month;
    renderDashboard();
    const txt = document.getElementById('summary-container').textContent;
    // нова ОЧ без запису залишку
    installmentAccounts.push({ id: 'ia-1', name: 'Нова ОЧ', initialAmount: 4000, monthlyPayment: 400, startMonth: month, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    renderDashboard();
    const cap = (document.getElementById('bal-inst-nobal') || {}).textContent; // Rev 2.32.735 (OCH-TILE-2): залишки — окремим рядком
    // старіший запис ОЧ не ховає прогрес карток
    const earlier = shiftMonth(month, -5);
    debts.push({ id: 'd-i', name: 'Нова ОЧ', kind: 'installment', balance: 3000, month: earlier, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    debts.push({ id: 'd-c1', name: 'Картка А', kind: 'card', balance: 1000, month: shiftMonth(month, -2), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return { txt, cap, start: earliestDebtMonth('card') === shiftMonth(month, -2), startAny: earliestDebtMonth() === earlier };
  });
  expect(r.txt).not.toMatch(/перевищили дохід/); expect(r.txt).toMatch(/не внесено/);
  expect(r.cap).toBe('Залишки за банком не внесено · Внести');
  expect(r.start).toBe(true); expect(r.startAny).toBe(true);
});

// Rev 2.32.616 (KYIV-DATE) X8: пояс пристрою Нью-Йорк, 31.12 17:30 там = 1.01 00:30 за Києвом → «сьогодні» і поле дати — 1 січня.
for (const tz of ['America/New_York', 'Europe/Warsaw']) {
  test('616 X8: пояс ' + tz + ' — «сьогодні», поле дати й місяць за Києвом', async ({ browser }) => {
    test.setTimeout(120000);
    const context = await browser.newContext({ timezoneId: tz, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.clock.install({ time: new Date('2026-12-31T22:30:00Z') });
    await page.goto('/index.html?fixture=typical');
    await page.waitForFunction(() => window.MockCloud && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => ({ today: localDateISO(), field: document.getElementById('f-date').value, kyiv: kyivTodayISO() }));
    expect(r.today).toBe('2027-01-01'); expect(r.field).toBe('2027-01-01'); expect(r.kyiv).toBe('2027-01-01');
    await context.close();
  });
}
