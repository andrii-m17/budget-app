// OCH-SAFE (Rev 2.32.823+, C, гроші й видалення). Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Тест ОЧ', cloudId: 'c1', initialAmount: 5000, termMonths: 5, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-10', startDate: '2026-10-01', createdAt: now, updatedAt: now });
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
}
const date = (page) => page.locator('#f-date');

test('823 «Платежі → Внести»: після запису й повернення звичайна витрата — сьогодні', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { switchTab('analytics'); openPaymentsScreen(); payWaitPay({ name: 'Тест ОЧ', accountId: 'c1', month: '2026-10' }); });
  await expect(date(page)).toHaveValue('2026-10-10');
  await page.evaluate(() => addExpense()); await page.waitForTimeout(900);
  await page.evaluate(() => { closePaymentsScreen(); switchTab('vytraty'); });
  await expect(date(page)).toHaveValue('2026-12-15');
});
test('823 стос із затримкою запису 1200 мс: наступна витрата, яку вже вводять, — сьогодні', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { openInstallmentEditor(0); }); await page.waitForTimeout(600);
  await page.locator('#idd-stack .ids-pay').click(); await page.waitForTimeout(500);
  await expect(date(page)).toHaveValue('2026-10-10');
  await page.evaluate(async () => {
    const save = window.saveRecordSafely;
    window.saveRecordSafely = async (...a) => { await new Promise((r) => setTimeout(r, 1200)); return save(...a); };
    const p = addExpense();
    await new Promise((r) => setTimeout(r, 300));
    const f = document.getElementById('expfielda7'); f.value = 'Хліб'; f.dispatchEvent(new Event('input', { bubbles: true }));
    await p;
  });
  await expect(page.locator('#expfielda7')).toHaveValue('Хліб');
  await expect(date(page)).toHaveValue('2026-12-15');
  expect(await page.evaluate(() => expenses.map((e) => e.date))).toEqual(['2026-10-10']);
});
test('823 дату, змінену вручну, не чіпаємо; спорожнена форма внеску — знову сьогодні', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { switchTab('vytraty'); document.getElementById('f-date').value = '2026-12-01'; rolloverState.dateManual = true; rolloverState.dateSource = 'manual';
    document.getElementById('expfielda7').value = 'Хліб'; document.getElementById('f-amount').value = '50'; });
  await page.evaluate(() => addExpense()); await page.waitForTimeout(700);
  await expect(date(page)).toHaveValue('2026-12-01');
  await page.evaluate(() => { document.getElementById('expfielda7').value = 'ОЧ'; rolloverState.dateSource = 'schedule'; document.getElementById('f-date').value = '2026-10-10'; document.getElementById('expfielda7').value = ''; saveExpenseDraft(); });
  await expect(date(page)).toHaveValue('2026-12-15');
});

// OCH-TARGET: внесок 1000, 3 місяці (листопад–січень), платіж 15-го = «сьогодні»
async function three(page, checks, extra) {
  await page.evaluate(([checks, extra]) => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Тест ОЧ', cloudId: 'c1', initialAmount: 3000, termMonths: 3, payment: 1000, dueDay: 15, payMode: 'auto', firstMonth: '2026-11', startDate: '2026-11-01', createdAt: now, updatedAt: now }, extra || {}));
    checks.forEach(([d, a], i) => expenses.push({ id: 'k' + i, name: 'платіж', amount: a, date: d, category: CATEGORIES.find((c) => c.active).name, subcategory: '', linkedInstallment: 'Тест ОЧ', linkedInstallmentId: 'c1', createdAt: now, updatedAt: now }));
    renderAll();
  }, [checks, extra]);
}
const quick = async (page) => { await page.evaluate(() => { openInstallmentEditor(0); payInstallmentQuick(); }); await page.waitForTimeout(500); };
const amount = (page) => page.evaluate(() => document.getElementById('f-amount').value.replace(/\D/g, ''));
const hint = (page) => page.locator('#installment-link-hint .ilh-text');
for (const [title, checks, sum] of [
  ['листопад 200, грудень 0 → 1000 за грудень', [['2026-11-15', 200]], '1000'],
  ['листопад 0, грудень 600 → 400', [['2026-12-12', 600]], '400'],
  ['чек 2500 із 3000 → 500', [['2026-11-15', 2500]], '500'],
]) test('824 ' + title, async ({ page }) => {
  await boot(page); await three(page, checks); await quick(page);
  expect(await amount(page)).toBe(sum);
  await expect(hint(page)).toContainText('2 з 3'); // чек ляже в грудень
  await page.evaluate(() => addExpense()); await page.waitForTimeout(700);
  expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open'))).toBe(false);
});
test('824 зміна дати оновлює підпис і підставлену суму; набрану самим — ні', async ({ page }) => {
  await boot(page); await three(page, [['2026-12-12', 600]]); await quick(page);
  const set = (d) => page.evaluate((d) => { const f = document.getElementById('f-date'); f.value = d; f.dispatchEvent(new Event('input', { bubbles: true })); }, d);
  await set('2026-11-15'); await expect(hint(page)).toContainText('1 з 3'); expect(await amount(page)).toBe('1000');
  await set('2026-12-15'); expect(await amount(page)).toBe('400');
  await page.locator('#f-amount').fill('77'); await set('2026-11-15'); expect(await amount(page)).toBe('77');
});
test('824 «Платежі» й «Не внесено»: відкриті внески разом не більші за борг', async ({ page }) => {
  await boot(page); await three(page, [['2026-11-15', 2500]], { startDate: '2026-09-01', firstMonth: '2026-09' });
  const r = await page.evaluate(() => { const u = computeUpcomingNow(60, '2026-12'); const all = [].concat(u.items, u.later, u.unconfirmed).filter((x) => x.kind === 'installment');
    return { sum: all.reduce((s, x) => s + x.amount, 0), zero: all.filter((x) => !(x.amount > 0)).length, missed: ochMissed(installmentAccounts[0], ochAllocFor(installmentAccounts[0]), kyivTodayISO()).reduce((s, x) => s + x.amount, 0) }; });
  expect(r.zero).toBe(0); expect(r.sum).toBeLessThanOrEqual(500); expect(r.missed).toBeLessThanOrEqual(500);
});
test('824 тост за фактом: частковий внесок зі стосу; «Вручну» (null) не бере дату за графіком', async ({ page }) => {
  await boot(page); await three(page, [], { payMode: null, startDate: '2026-10-01', firstMonth: '2026-10' });
  await page.evaluate(() => openInstallmentEditor(0)); await page.waitForTimeout(600);
  await page.locator('#idd-stack .ids-txt').click(); await page.waitForTimeout(400);
  await expect(page.locator('#idd-stack .ids-row.off')).toHaveCount(1);
  await page.locator('#idd-stack .ids-row').first().click(); await page.waitForTimeout(500);
  await expect(date(page)).toHaveValue('2026-12-15');
  await page.locator('#f-amount').fill('600');
  await page.evaluate(() => addExpense()); await page.waitForTimeout(900);
  await expect(page.getByText(/Внесено 600\s?₴/)).toBeVisible();
  await expect(page.getByText(/лишилось 400\s?₴/)).toBeVisible();
});
test('824 ОЧ уже погашено: сказано до заміни чернетки, чернетка лишається', async ({ page }) => {
  await boot(page); await three(page, [['2026-11-15', 3000]]);
  await page.evaluate(() => { switchTab('vytraty'); document.getElementById('expfielda7').value = 'Моя чернетка'; document.getElementById('f-amount').value = '55'; saveExpenseDraft();
    payInstallmentPrefill({ name: 'Тест ОЧ', accountId: 'c1', month: '2026-12', amount: 1000 }); });
  await expect(page.getByText('Цю ОЧ уже сплачено')).toBeVisible();
  expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open'))).toBe(false);
  await expect(page.locator('#expfielda7')).toHaveValue('Моя чернетка');
});

// OCH-ASK: згода — лише на прочитане
const modal = (page) => page.evaluate(() => { const m = document.getElementById('app-modal'); return m.classList.contains('open') ? m.textContent : null; });
const noTerm = (page) => three(page, [['2026-12-01', 500]], { termMonths: null, initialAmount: null, payment: null, startDate: '2026-10-01', firstMonth: '2026-10' });
const fill = (page) => page.evaluate(() => { switchTab('vytraty'); resetExpenseForm(); document.getElementById('expfielda7').value = 'Внесок'; document.getElementById('f-amount').value = '1000'; rememberInstallmentLink(0); setCategorySelect(CATEGORIES.find((c) => c.active).name, true); });
test('825 поки вікно відкрите, дані змінились — нове питання', async ({ page }) => {
  await boot(page); await noTerm(page); await fill(page);
  await page.evaluate(() => addExpense()); await page.waitForTimeout(300);
  expect(await modal(page)).toMatch(/уже внесено 500/);
  await page.evaluate(() => { const e = Object.assign({}, expenses[0], { id: 'other', amount: 100 }); expenses.push(e); });
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(700);
  expect(await modal(page)).toMatch(/уже внесено 600/);
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(700);
  expect(await page.evaluate(() => expenses.filter((e) => e.amount === 1000).length)).toBe(1);
});
test('825 ОЧ без терміну: власний чек повтору не рахується «уже внесено»', async ({ page }) => {
  await boot(page); await noTerm(page); await fill(page);
  await page.evaluate(() => { ADD_ATTEMPT.id = 'k0'; addExpense(); }); await page.waitForTimeout(700);
  expect(await modal(page)).toBe(null);
});
test('825 заміна чернетки скидає старий id повтору', async ({ page }) => {
  await boot(page); await three(page, []);
  await page.evaluate(() => { ADD_EXPENSE_RETRY.sig = 'старий'; ADD_EXPENSE_RETRY.id = 'x'; ADD_EXPENSE_RETRY.at = Date.now(); openInstallmentEditor(0); payInstallmentQuick(); }); await page.waitForTimeout(500);
  expect(await page.evaluate(() => [ADD_EXPENSE_RETRY.sig, ADD_EXPENSE_RETRY.id])).toEqual(['', '']);
});
test('825 дата раніше за початок: у тексті немає «не зарахується»', async ({ page }) => {
  await boot(page);
  expect(await page.evaluate(() => ochBeforeStartText({ startDate: '2026-10-05' }, '2026-09-01'))).toBe('Дата раніше за початок ОЧ (05.10.2026).');
});

// PURGE-GUARD: видаляється лише та ОЧ, яку підтвердили
const closedDialog = async (page) => {
  await boot(page); await three(page, [['2026-09-15', 1000], ['2026-10-15', 1000], ['2026-11-15', 1000]], { startDate: '2026-09-01', firstMonth: '2026-09' });
  await page.evaluate(() => { openClosedOchScreen(); purgeClosedOch(ochClosedList()[0].key); }); await page.waitForTimeout(300);
  await expect(page.locator('#app-modal-confirm-btn')).toHaveText('Видалити назавжди');
};
const confirmPurge = async (page) => { await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(900); };
const names = (page) => page.evaluate(() => installmentAccounts.map((a) => a.cloudId));
test('826 борг повернувся під відкритим вікном — не видаляємо', async ({ page }) => {
  await closedDialog(page);
  await page.evaluate(() => { expenses.splice(0, 1); });
  await confirmPurge(page);
  await expect(page.getByText('ОЧ знову активна')).toBeVisible(); // тост ділить текст на «:»
  await expect(page.getByText(/борг 1\s000/)).toBeVisible();
  expect(await names(page)).toEqual(['c1']);
});
test('826 під вікном ОЧ видалили й створили нову з тією самою назвою — нову не чіпаємо', async ({ page }) => {
  await closedDialog(page);
  await page.evaluate(() => { const a = installmentAccounts[0]; installmentAccounts.splice(0, 1, Object.assign({}, a, { cloudId: 'c2' })); });
  await confirmPurge(page);
  await expect(page.getByText('ОЧ уже видалено')).toBeVisible();
  expect(await names(page)).toEqual(['c2']);
});
test('826 нічого не змінилось — видаляється саме вона', async ({ page }) => {
  await closedDialog(page); await confirmPurge(page);
  expect(await names(page)).toEqual([]);
});
