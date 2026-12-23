// UI-SMALL: дрібні дефекти. Синтетичні дані, мок.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
}

test('П1: ОЧ з іншого пристрою, лише запланований внесок у минулому місяці → місяць є в перемикачі', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(async () => {
    const nov = shiftMonth(monthKey(localDateISO()), -1), at = new Date().toISOString();
    expenses.length = 0; incomes.length = 0; debts.length = 0; installmentAccounts.length = 0;
    const res = await getSupabaseClient().from('installment_accounts').insert({ id: crypto.randomUUID(), family_id: cloudFamilyId, name: 'Проба ОЧ', initial_amount: 12000, due_day: 15, term_months: 12, start_date: nov + '-15', first_payment: 'this_month', payment: 1000, created_at: at, updated_at: at });
    await pullInstallmentAccountsCore(); populateMonths();
    return { err: res.error && res.error.message, got: installmentAccounts.length, has: currentMonthList().includes(nov) };
  });
  expect(r).toEqual({ err: null, got: 1, has: true });
});
for (const [label, first, day, shift] of [['next_month', 'next_month', '15', 1], ['next_month, оформлення 31-го', 'next_month', '31', 1], ['same_day', 'this_month', '15', 0]]) {
  test('П1: перший місяць синхронізованої ОЧ — ' + label, async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(([first, day, shift]) => {
      const base = day === '31' ? monthKey(localDateISO()).slice(0, 4) + '-01' : shiftMonth(monthKey(localDateISO()), -3);
      const acc = { name: 'Проба ОЧ', initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 15, startDate: base + '-' + day, firstPayment: first };
      expenses.length = 0; debts.length = 0; installmentAccounts.length = 0; installmentAccounts.push(acc);
      return { first: ochFirstMonth(acc), want: shiftMonth(base, shift), keys0: ochScheduleMonthKeys().sort()[0], local: ochFirstMonth(Object.assign({}, acc, { firstMonth: '2020-05' })), bare: ochFirstMonth({ firstMonth: '2020-05' }) };
    }, [first, day, shift]);
    expect(r.first).toBe(r.want);
    expect(r.keys0).toBe(r.want);
    expect(r.local).toBe(r.want);
    expect(r.bare).toBe('2020-05');
  });
}
// П6: пристрій створення (локальний firstMonth) і пристрій, що отримав ОЧ синхронізацією, дають однаковий графік
for (const [label, startShift, first, recShift] of [['next_month, старт цього місяця', 0, 'next_month', null], ['same_day, старт наступного місяця', 1, 'same_day', null], ['залишок на шостому місяці', -8, 'same_day', -3], ['залишок на шостому місяці, next_month', -8, 'next_month', -3]]) {
  test('П6: однаковий графік на двох пристроях — ' + label, async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(([startShift, first, recShift]) => {
      const cur = monthKey(localDateISO()), start = shiftMonth(cur, startShift) + '-10';
      const run = fm => {
        installmentAccounts.length = 0; debts.length = 0; expenses.length = 0;
        const acc = { name: 'Проба ОЧ', initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 15, startDate: start, firstPayment: first, payMode: 'manual' }; if (fm) acc.firstMonth = fm;
        installmentAccounts.push(acc);
        if (recShift !== null) debts.push({ id: crypto.randomUUID(), kind: 'installment', name: acc.name, month: shiftMonth(cur, recShift), balance: 5000, monthlyPayment: 1000 });
        const al = ochAllocFor(acc);
        const months = [-6, -5, -4, -3, 0, 2].map(i => shiftMonth(cur, i));
        return { rows: al.rows.map(x => x.month + '#' + x.k + ':' + x.due), keys: ochScheduleMonthKeys().sort(), bal: recShift === null ? null : months.map(m => installmentBalanceBefore(acc.name, m)),
          an: recShift === null ? null : months.map(m => { const e = debtTotalsForMonth(m).list.find(x => x.name === acc.name); return e ? e.balance : null; }) };
      };
      const formMonth = shiftMonth(cur, startShift) < cur ? shiftMonth(cur, startShift) : cur;
      return { here: run(formMonth), other: run(null), rec: recShift === null ? null : shiftMonth(cur, recShift), graphFirst: ochFirstMonth({ startDate: start, firstPayment: first }) };
    }, [startShift, first, recShift]);
    expect(r.other).toEqual(r.here);
    if (r.rec) {
      expect(r.here.rows[0]).toBe(r.rec + '#8:1000'); expect(r.here.rows.length).toBe(5);
      // до якоря — «немає даних» в «Обліку» й «Аналітиці»
      expect(r.here.bal.slice(0, 3)).toEqual([null, null, null]); expect(r.here.an.slice(0, 3)).toEqual([null, null, null]);
      expect(r.here.bal[3]).toBe(5000); expect(r.here.an[3]).toBe(5000);
    }
    else expect(r.here.rows[0]).toBe(r.graphFirst + '#1:1000');
  });
}
test('П6: платіж до залишку → графік із дати оформлення; без startDate — локальний firstMonth', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const acc = { startDate: '2026-01-10', firstPayment: 'same_day' }, rec = [{ month: '2026-06', balance: 100 }];
    return [ochGraphStart(acc, rec, []), ochGraphStart(acc, rec, ['2026-03']), ochGraphStart(acc, [{ month: '2026-06', balance: null }], []), ochGraphStart({ firstMonth: '2026-04' }, rec, [])];
  });
  expect(r).toEqual(['2026-06', '2026-01', '2026-01', '2026-04']);
});
test('П2: відкритий Журнал після київської півночі — вчорашнє в «Вчора»', async ({ page }) => {
  await boot(page);
  await page.evaluate(async () => {
    const at = new Date().toISOString();
    expenses.push({ id: crypto.randomUUID(), name: 'вечірня', amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: at, updatedAt: at });
    await saveExpenses(); renderAll(); openJournal();
  });
  await expect(page.locator('#journal-list')).toContainText('Сьогодні');
  await page.clock.fastForward('13:00:00');
  await page.evaluate(() => checkDayRollover('resume'));
  await expect(page.locator('#journal-list')).toContainText('Вчора');
  await expect(page.locator('#journal-list')).not.toContainText('Сьогодні');
});
test('П4: сервер мовчить → через 20 с помилка, індикатор зупинено; пізня відповідь картку не змінює', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    switchTab('service');
    pullCategoriesCore = () => { syncOpBegin(); return new Promise(res => { window.__release = () => { syncOpEnd(); res({ skipped: true }); }; }); };
    syncAllPilotManual();
  });
  await page.clock.runFor(15000);
  await expect(page.locator('#sync-card-icon')).toHaveClass(/syncing/);
  await page.clock.runFor(6000);
  const card = async () => page.evaluate(() => ({ icon: document.getElementById('sync-card-icon').className, title: document.getElementById('sync-card-title').textContent, btn: document.getElementById('sync-all-btn').textContent }));
  const want = { icon: 'sync-card-icon error', title: 'Не вдалося синхронізувати', btn: 'Повторити' };
  expect(await card()).toEqual(want);
  await page.evaluate(() => window.__release());
  await page.clock.runFor(5000);
  expect((await card()).title).toBe(want.title);
});
test('П4: запит завис назавжди → «Повторити» вдалий → картка спокійна', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    switchTab('service');
    const orig = pullCategoriesCore; window.__orig = orig;
    pullCategoriesCore = withSyncIndicator(() => new Promise(() => {}));
    syncAllPilotManual();
  });
  await page.clock.runFor(21000);
  await expect(page.locator('#sync-card-title')).toHaveText('Не вдалося синхронізувати');
  await page.evaluate(() => { pullCategoriesCore = window.__orig; syncAllPilotManual(); });
  await page.clock.runFor(15000);
  await expect(page.locator('#sync-card-title')).toHaveText('Дані синхронізовано');
  await expect(page.locator('#sync-card-icon')).not.toHaveClass(/syncing|error/);
});
test('П5: «Оплатити» під час збереження попередньої витрати не губить прив\'язку й категорію', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(async () => {
    const t = localDateISO(), at = new Date().toISOString();
    expenses.length = 0; installmentAccounts.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 1000, termMonths: 1, payment: 1000, dueDay: 28, firstMonth: t.slice(0, 7), startDate: t.slice(0, 7) + '-01', firstPayment: 'this_month', createdAt: at, updatedAt: at });
    renderAll(); switchTab('vytraty');
    const orig = saveExpenses; saveExpenses = async function () { await new Promise(res => setTimeout(res, 1500)); return orig(); };
    document.getElementById('expfielda7').value = 'перша'; document.getElementById('f-amount').value = '50';
    const saving = addExpense();
    await new Promise(res => setTimeout(res, 100));
    payInstallmentPrefill({ name: 'Проба ОЧ', accountId: installmentAccounts[0].cloudId, amount: 1000, month: t.slice(0, 7), date: t });
    const m = document.getElementById('app-modal'); if (m.classList.contains('open')) document.getElementById('app-modal-confirm-btn').click();
    await saving; await new Promise(res => setTimeout(res, 600));
    return { name: document.getElementById('expfielda7').value, linked: confirmedInstallmentLinkIdx !== -1, cat: !!document.getElementById('f-category').value };
  });
  expect(r).toEqual({ name: 'Проба ОЧ', linked: true, cat: true });
});
