// OCH-POLISH (Rev 2.32.665+, C): доробки ОЧ за ретестом. Синтетичні дані, мок.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture) {
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=' + (fixture || 'empty'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  return errors;
}
// ОЧ зі стартом у поточному місяці (день 20), 600 з 1000 уже внесено
const SEED_P1 = () => {
  const t = kyivTodayISO(); const now = t.slice(0, 4) + '-01-01T08:00:00.000Z';
  const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 20, firstMonth: t.slice(0, 7), startDate: t.slice(0, 7) + '-20', firstPayment: 'sameMonth', createdAt: now, updatedAt: now };
  installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
  expenses.push({ id: crypto.randomUUID(), name: 'Проба ОЧ', amount: 600, date: t, category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: 'Проба ОЧ', createdAt: now, updatedAt: now });
  populateMonths(); renderAll();
};
test('П1: «Облік → Оплатити» підставляє залишок внеску (400), а не повну суму (1000); так само, як «Платежі»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await page.evaluate(SEED_P1);
  const pay = await page.evaluate(() => {
    const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: kyivTodayISO(), horizonDays: 40, isHidden: () => false });
    const it = up.items.concat(up.unconfirmed, up.later).find(i => i.kind === 'installment'); return it && it.amount;
  });
  expect(pay).toBe(400);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  await page.waitForTimeout(400);
  expect((await page.locator('#f-amount').inputValue()).replace(/\s|\u00a0/g, '')).toBe('400');
  expect(errors).toEqual([]);
});
test('П2а: «Наступного місяця» — превю графіка оновлюється одразу, перший платіж 28.02', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    switchTab('accounting'); switchAccountingTab('installments'); openAddInstallmentModal();
    await new Promise(r => setTimeout(r, 700));
    const y = kyivTodayISO().slice(0, 4);
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('iddfielda1', 'Проба ОЧ'); set('idd-initial', '12000'); set('idd-term', '12'); { const st = document.getElementById('idd-start'); st.value = y + '-01-31'; st.dispatchEvent(new Event('change', { bubbles: true })); }
    await new Promise(r => setTimeout(r, 200));
    const before = document.getElementById('idd-sum').textContent;
    ochSegPick('idd-first', 'next_month'); // без жодного іншого поля
    await new Promise(r => setTimeout(r, 200));
    return { before: before, after: document.getElementById('idd-sum').textContent };
  });
  expect(r.before).toMatch(/перший 31 січ/);
  expect(r.after).toMatch(/перший 28 лют/);
  expect(errors).toEqual([]);
});
test('П2а: календар «Платежів» при «Наступного місяця» не показує внесок за місяць старту (31.01); «У день оформлення» — показує', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const t = kyivTodayISO(); const y = t.slice(0, 4); const now = y + '-01-01T08:00:00.000Z'; const out = {};
    for (const fp of ['same_day', 'next_month']) {
      const acc = { name: 'ОЧ ' + fp, cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 31, firstMonth: y + '-01', startDate: y + '-01-31', firstPayment: fp, payMode: 'manual', createdAt: now, updatedAt: now };
      installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
      const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: [], cards: [], today: y + '-02-05', horizonDays: 40, isHidden: () => false });
      out[fp] = up.items.concat(up.unconfirmed, up.later).map(i => i.date).sort();
    }
    return out;
  });
  const Y = String(new Date().getFullYear());
  expect(r.same_day).toContain(Y + '-01-31');
  expect(r.next_month).not.toContain(Y + '-01-31');
  expect(r.next_month).toContain(Y + '-02-28');
  expect(errors).toEqual([]);
});
test('П2а: розподіл ОЧ з «Наступного місяця» починається з 28.02 (рядка за січень нема); «У день оформлення» — з січня', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const y = String(new Date().getFullYear()); const now = y + '-01-01T08:00:00.000Z'; const out = {};
    ['same_day', 'next_month'].forEach(fp => {
      const acc = { name: 'ОЧ ' + fp, cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 31, firstMonth: y + '-01', startDate: y + '-01-31', firstPayment: fp, payMode: 'manual', createdAt: now, updatedAt: now };
      const al = ochAllocate(acc, [], []); out[fp] = al && al.rows.map(x => x.month);
    });
    return out;
  });
  const Y = String(new Date().getFullYear());
  expect(r.same_day[0]).toBe(Y + '-01'); expect(r.same_day.length).toBe(12);
  expect(r.next_month[0]).toBe(Y + '-02'); expect(r.next_month.length).toBe(12);
  expect(errors).toEqual([]);
});
test('П2б: рядок «Обліку» для внеску, закритого наперед, — «Внесено наперед · 31.01», а не «Сплачено в лютому»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const Y = String(new Date().getFullYear()); const now = Y + '-01-01T08:00:00.000Z';
    const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 31, firstMonth: Y + '-01', startDate: Y + '-01-10', firstPayment: 'same_day', createdAt: now, updatedAt: now };
    installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
    ['01-10', '01-31'].forEach(d => expenses.push({ id: crypto.randomUUID(), name: acc.name, amount: 1000, date: Y + '-' + d, category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: acc.name, createdAt: now, updatedAt: now }));
    const m = Y + '-02'; const rm = instRowModel(acc, m);
    return installmentRowSub({ paid: rm.paid, advanceAt: rm.pst && rm.pst.advanceAt || null, month: m, dueDay: acc.dueDay, k: 2, n: 12 }).text;
  });
  expect(r).toBe('✓ Внесено наперед · 31.01');
  expect(errors).toEqual([]);
});
test('П3: превю графіка «23 × 417 + 428 ₴» збігається з останнім внеском розподілу; без залишку — «N × P»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const Y = String(new Date().getFullYear()); const now = Y + '-01-01T08:00:00.000Z';
    const acc = { name: 'ОЧ З', cloudId: crypto.randomUUID(), initialAmount: 10019, termMonths: 24, dueDay: 10, firstMonth: Y + '-03', startDate: Y + '-03-10', firstPayment: 'same_day', createdAt: now, updatedAt: now };
    const al = ochAllocate(acc, [], []);
    return { a: ochScheduleSummary(10019, 24, null, Y + '-03-10', 'same_day', Y), b: ochScheduleSummary(12000, 12, null, Y + '-03-10', 'same_day', Y), last: al.rows[al.rows.length - 1].due, calc: ochLastDue(10019, 24, 417) };
  });
  expect(r.a).toMatch(/^23 × 417 \+ 428 ₴/);
  expect(r.b).toMatch(/^12 × 1\s000 ₴/);
  expect(r.last).toBe(428); expect(r.calc).toBe(428);
  expect(errors).toEqual([]);
});
