// Rev 2.32.642–646 (FILTER-MONTH): фільтри Журналу за id, переходи, перемикач місяців, рік (синтетичні дані, мок).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return errors;
}
// знаходить категорію з id і витратами; відкриває Журнал на її місяці
async function openOnCategory(page){
  return await page.evaluate(() => {
    const e = activeExpenses().find(x => x.category && CATEGORIES.some(c => c.name === x.category && (c.cloudId || c.clientId)));
    if (!e) return null;
    const c = CATEGORIES.find(c => c.name === e.category);
    openJournal(monthKey(e.date));
    return { name: c.name, id: c.cloudId || c.clientId, month: monthKey(e.date) };
  });
}
test('FILTER-ID X1а: перейменування категорії не ламає фільтр (записи лишаються, підпис нової назви)', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const info = await openOnCategory(page); expect(info).toBeTruthy();
  const r = await page.evaluate(async (info) => {
    const sel = document.getElementById('journal-search-category'); sel.value = info.id; onJournalCategoryFilterChange();
    const before = document.querySelectorAll('#journal-list .expense-row, #journal-list [id^="journal-row-"]').length;
    const c = CATEGORIES.find(c => (c.cloudId || c.clientId) === info.id); const old = c.name; const neu = old + ' 2';
    c.name = neu; expenses.forEach(e => { if (e.category === old) e.category = neu; });
    renderJournalView();
    const after = document.querySelectorAll('#journal-list .expense-row, #journal-list [id^="journal-row-"]').length;
    return { before, after, val: document.getElementById('journal-search-category').value, label: document.getElementById('journal-search-category').selectedOptions[0].textContent, neu };
  }, info);
  expect(r.before).toBeGreaterThan(0);
  expect(r.after).toBe(r.before);
  expect(r.val).toBe(info.id); expect(r.label).toBe(r.neu);
  expect(errors).toEqual([]);
});
test('FILTER-ID X1б: видалена категорія знімає фільтр з поясненням; активний фільтр завжди видно', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const info = await openOnCategory(page); expect(info).toBeTruthy();
  const r = await page.evaluate(async (info) => {
    const sel = document.getElementById('journal-search-category'); sel.value = info.id; onJournalCategoryFilterChange();
    const i = CATEGORIES.findIndex(c => (c.cloudId || c.clientId) === info.id); CATEGORIES.splice(i, 1);
    renderJournalView();
    const toast = (document.querySelector('.toast, #toast, [class*="toast"]') || {}).textContent || '';
    return { val: document.getElementById('journal-search-category').value, toast };
  }, info);
  expect(r.val).toBe('');
  expect(r.toast).toContain('Фільтр «' + info.name + '» знято'); expect(r.toast).toContain('категорію видалено'); // тост ділить рядок на заголовок і пояснення
  expect(errors).toEqual([]);
});
test('FILTER-ID X1в: записи з Кошика не потрапляють у список фільтрів; службовий пункт не плутається зі справжньою категорією', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const m = activeExpenses()[0] ? monthKey(activeExpenses()[0].date) : monthKey(localDateISO());
    expenses.push({ id: 'trash-1', name: 'x', amount: 10, date: m + '-05', category: 'Лише в кошику', subcategory: '', deletedAt: new Date().toISOString(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    expenses.push({ id: 'none-1', name: 'y', amount: 10, date: m + '-06', category: '', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    openJournal(m);
    const opts = Array.from(document.getElementById('journal-search-category').options).map(o => o.textContent);
    return { opts };
  });
  expect(r.opts).not.toContain('Лише в кошику');
  expect(r.opts).toContain('Не визначено');
  expect(errors).toEqual([]);
});

test('JOURNAL-REACH X2а: «Показати весь журнал» видно за 1–6 записів; з «Останніх» відкривається місяць найновішого запису; порожні «Останні» кажуть «Ще немає витрат»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const prev = shiftMonth(monthKey(localDateISO()), -1);
    expenses.length = 0;
    ['03', '05'].forEach((d, i) => expenses.push({ id: 'r' + i, name: 'Тест ' + i, amount: 10, date: prev + '-' + d, category: 'Їжа', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }));
    renderRecords();
    const btnHidden = document.getElementById('show-journal-btn').classList.contains('hidden');
    document.getElementById('show-journal-btn').click();
    const opened = journalMonth; closeJournal();
    expenses.length = 0; renderRecords();
    return { btnHidden, opened, prev, empty: document.getElementById('records-list').textContent };
  });
  expect(r.btnHidden).toBe(false);
  expect(r.opened).toBe(r.prev);
  expect(r.empty).toContain('Ще немає витрат');
  expect(errors).toEqual([]);
});
test('JOURNAL-REACH X2б: перехід за датою — записи дати приховані фільтром → пояснення; видимий рядок підсвічується', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const m = monthKey(localDateISO());
    expenses.length = 0;
    expenses.push({ id: 'p1', name: 'А', amount: 10, date: m + '-04', category: 'Їжа', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    expenses.push({ id: 'p2', name: 'Б', amount: 10, date: m + '-04', category: 'Дім', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    openJournal(m);
    journalSearchCategory = 'n:Дім'; renderJournalView(); journalFlushChunks();
    const visibleIds = journalRowIdsForDate(m + '-04').filter(id => !!document.getElementById(id));
    journalSearchCategory = 'n:Інша'; renderJournalView(); journalFlushChunks();
    onJournalDatePicked(m + '-04');
    const toast = Array.from(document.querySelectorAll('[class*="toast"]')).map(x => x.textContent).join('|');
    return { n: visibleIds.length, toast };
  });
  expect(r.n).toBe(1);
  expect(r.toast).toContain('Запис приховано фільтром');
  expect(errors).toEqual([]);
});

test('MONTH-AUTO X3а: «До поточного місяця» повертає автоматичний режим; місяць вручну лишається «наступним» після півночі лише без перемальовування (має оновитись)', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO()), next = shiftMonth(today, 1);
    onMonthChange(next); // вручну: наступний місяць
    const row1 = document.getElementById('month-now').classList.contains('on');
    // «північ»: наступний місяць стає поточним
    const realFn = window.localDateISO; const first = next + '-01';
    window.localDateISO = function(d){ return d ? realFn(d) : first; };
    rolloverState.lastToday = today + '-28';
    checkDayRollover('test');
    const row2 = document.getElementById('month-now').classList.contains('on');
    window.localDateISO = realFn;
    // повертаємось до справжнього сьогодні: «До поточного місяця» має зняти ручний режим
    rolloverState.lastToday = localDateISO();
    onMonthChange(shiftMonth(today, -1)); goCurrentMonth();
    return { row1, row2, manualAfterCurrent: rolloverState.monthManual, sel: selectedMonth, today };
  });
  expect(r.row1).toBe(true);
  expect(r.row2, 'після півночі рядок «наступний місяць» зникає без ручного перемикання').toBe(false);
  expect(r.manualAfterCurrent).toBe(false);
  expect(r.sel).toBe(r.today);
  expect(errors).toEqual([]);
});
test('MONTH-AUTO X3б: порожній вручну вибраний місяць не скидається синхронізацією (populateMonths)', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO());
    // дані починаються 20 місяців тому: у списку «Облік» є порожні місяці поза вікном −12…+1
    const old = shiftMonth(today, -20);
    expenses.push({ id: 'old-1', name: 'Старе', amount: 10, date: old + '-10', category: 'Їжа', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    const empty = shiftMonth(today, -16);
    const inList = currentMonthList().includes(empty);
    onMonthChange(empty);
    populateMonths(); // те саме, що після синхронізації
    return { inList, sel: selectedMonth, empty };
  });
  expect(r.inList).toBe(true);
  expect(r.sel).toBe(r.empty);
  expect(errors).toEqual([]);
});

test('MONTH-OCH-HIDE X3в: місяць лише з платежем ОЧ доступний у перемикачі «Обліку»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO()); const m = shiftMonth(today, -9);
    const inst = installmentAccounts.find(a => !a.deletedAt);
    expenses.push({ id: 'och-pay-1', name: 'Платіж ОЧ', amount: 500, date: m + '-12', category: '', subcategory: '', linkedInstallment: inst ? inst.name : 'ОЧ', linkedInstallmentId: inst ? (inst.cloudId || inst.clientId) : undefined, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return { m, inPicker: currentMonthList().includes(m), inAll: allMonths().includes(m) };
  });
  expect(r.inPicker).toBe(true);
  expect(errors).toEqual([]);
});
test('MONTH-OCH-HIDE X3г: діалог приховування показує саме вибраний місяць, а не підставляє інший', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO());
    expenses.push({ id: 'old-2', name: 'Старе', amount: 10, date: shiftMonth(today, -20) + '-10', category: 'Їжа', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    const empty = shiftMonth(today, -16);
    onMonthChange(empty);
    const i = bankAccounts.findIndex(a => !a.deletedAt);
    removeBankAccount(i);
    const sel = document.getElementById('app-modal-select');
    return { picked: sel.value, empty, hasOpt: Array.from(sel.options).some(o => o.value === empty) };
  });
  expect(r.hasOpt).toBe(true);
  expect(r.picked).toBe(r.empty);
  expect(errors).toEqual([]);
});
test('MONTH-AUTO X3д (рев\'ю 644): повернення на поточний місяць стрілкою/зі списку знімає ручний режим', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO());
    onMonthChange(shiftMonth(today, -1)); const m1 = rolloverState.monthManual;
    onMonthChange(today);
    return { m1, m2: rolloverState.monthManual };
  });
  expect(r.m1).toBe(true); expect(r.m2).toBe(false);
  expect(errors).toEqual([]);
});

test('YEAR-4 X4: п\'ятизначний рік не зберігається у формі й редагуванні; не зливає місяці; імпорт відкидає; Діагностика показує існуючий запис', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const before = expenses.length;
    document.getElementById('f-name') && (document.getElementById('f-name').value = '');
    const nameEl = document.getElementById('expfielda7'); const amt = document.getElementById('f-amount');
    nameEl.value = 'Тест року'; amt.value = '100'; document.getElementById('f-date').value = '20270-01-05';
    const res = await addExpense();
    const imp = excelDateToISO('20270-01-05');
    const imp2 = excelDateToISO('2027-01-05');
    expenses.push({ id: 'bad-y', name: 'Старе', amount: 1, date: '20270-01-05', category: '', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    const mk = monthKey('20270-01-05');
    const diag = findBadDateIssues().length;
    return { added: expenses.length - before - 1, res, imp, imp2, mk, diag, hasUndefined: allMonths().some(m => /undefined|\d{5}/.test(m)) };
  });
  expect(r.added, 'запис із п\'ятизначним роком не додано').toBe(0);
  expect(r.imp).toBe(null); expect(r.imp2).toBe('2027-01-05');
  expect(r.mk).toBe('');
  expect(r.diag).toBe(1);
  expect(r.hasUndefined).toBe(false);
  expect(errors).toEqual([]);
});
test('MONTH-OCH-HIDE X3г-ОЧ (рев\'ю 645): шлях ОЧ теж показує вибраний порожній місяць', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO());
    expenses.push({ id: 'old-3', name: 'Старе', amount: 10, date: shiftMonth(today, -20) + '-10', category: 'Їжа', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    const empty = shiftMonth(today, -16); onMonthChange(empty);
    const i = installmentAccounts.findIndex(a => !a.deletedAt); if (i < 0) return null;
    removeInstallmentAccount(i);
    const sel = document.getElementById('app-modal-select');
    return { picked: sel.value, empty };
  });
  expect(r).toBeTruthy(); expect(r.picked).toBe(r.empty);
  expect(errors).toEqual([]);
});
