// OCH-DRAFT: чернетка «Нової витрати» і платежі ОЧ. Синтетичні дані, мок.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    const t = kyivTodayISO(), at = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 1000, termMonths: 1, payment: 1000, dueDay: 28, firstMonth: t.slice(0, 7), startDate: t.slice(0, 7) + '-01', firstPayment: 'this_month', createdAt: at, updatedAt: at });
    populateMonths(); renderAll(); switchTab('vytraty');
  });
}
const typeForm = (page, name, amount) => page.evaluate(([n, a]) => {
  const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  set('expfielda7', n); set('f-amount', a);
}, [name, amount]);
// «перезапуск»: стан форми в пам'яті скинуто, лишається тільки сховище чернетки
const restart = page => page.evaluate(() => {
  document.getElementById('expfielda7').value = ''; document.getElementById('f-amount').value = '';
  rememberInstallmentLink(-1); pendingInstallmentMatchIndices = []; restoreExpenseDraft();
});
const linked = page => page.evaluate(() => confirmedInstallmentLinkIdx !== -1);

test('П1: прив\'язати → перезапуск → прив\'язка та сама', async ({ page }) => {
  await boot(page); await typeForm(page, 'Проба ОЧ', '440');
  await page.evaluate(() => confirmInstallmentLink(0));
  await restart(page);
  expect(await linked(page)).toBe(true);
});
test('П1: відв\'язати → перезапуск → не прив\'язано', async ({ page }) => {
  await boot(page); await typeForm(page, 'Проба ОЧ', '440');
  await page.evaluate(() => { confirmInstallmentLink(0); saveExpenseDraft(); cancelInstallmentLink(); });
  await restart(page);
  expect(await linked(page)).toBe(false);
  await expect(page.locator('#installment-link-hint button', { hasText: 'Прив\'язати' })).toHaveCount(0);
  expect(await page.evaluate(() => activeExpenses().filter(e => e.linkedInstallment).length)).toBe(0);
});
test('П2: чернетка з даними → «Оплатити» з картки ОЧ → вікно; «Скасувати» лишає чернетку', async ({ page }) => {
  await boot(page); await typeForm(page, 'чернетка', '75');
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  await page.waitForTimeout(400);
  await expect(page.locator('#app-modal-text')).toHaveText('Замінити незбережену витрату?');
  await page.locator('#app-modal-cancel-btn').click();
  expect(await page.locator('#expfielda7').inputValue()).toBe('чернетка');
});
test('П2: «Оплатити» ставить сьогодні, а не дату чернетки', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const el = document.getElementById('f-date'); el.value = shiftDate(kyivTodayISO(), -3); el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  expect(await page.evaluate(() => document.getElementById('f-date').value === kyivTodayISO())).toBe(true);
});
test('П2: «Замінити» з картки ОЧ → дані ОЧ, прив\'язка, без залишків чернетки', async ({ page }) => {
  await boot(page); await typeForm(page, 'чернетка', '75');
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(600);
  expect(await page.locator('#expfielda7').inputValue()).toBe('Проба ОЧ');
  expect((await page.locator('#f-amount').inputValue()).replace(/\s/g, '')).toBe('1000');
  expect(await linked(page)).toBe(true);
});
test('П3: звичайна витрата без категорії зберігається', async ({ page }) => {
  await boot(page); await typeForm(page, 'щось незнайоме', '40');
  await page.evaluate(() => addExpense());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => activeExpenses().map(e => [e.amount, e.category]))).toEqual([[40, '']]);
});
test('П3: категорію визначити не вдалося → поле видно, без категорії не зберігається', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { CATEGORIES.forEach(c => { if (c.name === '🏦 Оплати Частинами') c.active = false; }); populateCategorySelect(); switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  await page.waitForTimeout(500);
  await expect(page.locator('#f-category')).toBeVisible();
  await page.evaluate(() => addExpense());
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => activeExpenses().length)).toBe(0);
});
// Rev 2.32.742 (REG-740 П2, реєстр №10): поки відкрите вікно «Замінити?», внесок частково оплачують з іншого телефона — підставляється залишок, а не сума на момент відкриття.
for (const via of ['картка ОЧ', 'Платежі']) {
  test('742: «Замінити» бере суму внеску на момент підтвердження (' + via + ')', async ({ page }) => {
    await boot(page); await typeForm(page, 'чернетка', '75');
    if (via === 'картка ОЧ') { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(700); await page.evaluate(() => payInstallmentQuick()); }
    else await page.evaluate(() => payInstallmentPrefill({ kind: 'installment', name: 'Проба ОЧ', accountId: installmentAccounts[0].cloudId, month: kyivTodayISO().slice(0, 7), date: kyivTodayISO().slice(0, 7) + '-28', amount: 1000 }));
    await page.waitForTimeout(400);
    await page.evaluate(() => { const t = kyivTodayISO(), at = new Date().toISOString(); expenses.push({ id: crypto.randomUUID(), date: t, amount: 600, name: 'Проба ОЧ', category: '', linkedInstallment: 'Проба ОЧ', linkedInstallmentId: installmentAccounts[0].cloudId, createdAt: at, updatedAt: at }); renderAll(); });
    await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(600);
    expect((await page.locator('#f-amount').inputValue()).replace(/\s/g, '')).toBe('400');
  });
}
// Rev 2.32.743 (REG-740 П3, реєстр №03/07): чернетка з видаленою ОЧ пояснює втрату зв'язку при КОЖНОМУ відкритті, доки її не збережуть.
test('743: попередження про видалену ОЧ не зникає після другого відкриття чернетки', async ({ page }) => {
  await boot(page); await typeForm(page, 'Проба ОЧ', '440');
  await page.evaluate(() => { confirmInstallmentLink(0); saveExpenseDraft(); installmentAccounts.length = 0; });
  for (let n = 1; n <= 3; n++) {
    await page.evaluate(() => document.querySelectorAll('.toast, .t-toast').forEach(t => t.remove()));
    await restart(page); await page.waitForTimeout(300);
    await expect(page.locator('body'), 'відкриття ' + n).toContainText('ОЧ «Проба ОЧ» видалено');
  }
  await page.evaluate(() => addExpense()); await page.waitForTimeout(500);
  expect(await page.evaluate(() => activeExpenses().length), 'перший «Зберегти» лише пояснює').toBe(0);
  await page.evaluate(() => addExpense()); await page.waitForTimeout(800);
  expect(await page.evaluate(() => activeExpenses().map(e => e.linkedInstallment || null))).toEqual([null]);
});
