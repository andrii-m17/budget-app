// LIST-1 (Rev 2.32.463, B): підсумки й рядки списків «Борги» і «ОЧ». Мок хмари, синтетичні дані; працює на E2E_DAY=1|15|31.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });

async function boot(page, w, tab) {
  await page.setViewportSize({ width: w || 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.evaluate((t) => { switchTab('accounting'); switchAccountingTab(t || 'debts'); }, tab);
}
const T = async (page, sel) => ((await page.textContent(sel)) || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
// картки: {name, day, balance, min, done}; balance === undefined → не внесено
const seedCards = (page, list, month) => page.evaluate(({ list, month }) => {
  const m = month || selectedMonth, now = new Date().toISOString();
  list.forEach((c, i) => {
    bankAccounts.push({ name: c.name, creditLimit: 50000, paymentDay: c.day || null, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'l1-c' + i + c.name });
    if (c.balance !== undefined) debts.push({ id: 'l1-d' + i + c.name, name: c.name, kind: 'card', month: m, balance: c.balance, minPayment: c.min == null ? null : c.min, minPaymentDone: !!c.done, deletedAt: null, createdAt: now, updatedAt: now });
  });
  populateBankDebtTable();
}, { list, month });
const rowOf = (page, name) => page.evaluate((n) => { const r = [...document.querySelectorAll('#bank-debt-table .card-debt-compact-row, .card-debt-compact-row')].find(e => e.textContent.includes(n)); return r ? r.textContent.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim() : null; }, name);
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const dayInfo = (page) => page.evaluate(() => { const d = new Date(); return { day: d.getDate(), dim: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() }; });

test('1. «Борги»: порожній стан і підсумок 0 з 0 @smoke', async ({ page }) => {
  await boot(page);
  expect(await T(page, '#card-debt-summary')).toContain('Загальний борг');
  expect(await T(page, '#card-debt-summary-count')).toMatch(/0 з 0/);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('card-debt-summary-bar')).width)).toBeTruthy();
});

test('2. «Борги»: стани рядків і підсумок @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  const { day, dim } = await dayInfo(page);
  const cards = [
    { name: 'Л Сьогодні', day, balance: 10000, min: 500 },
    { name: 'Л Мінус', day, balance: 8000, min: 400, done: true },
    { name: 'Л НеВнесено', day: 28 },
    { name: 'Л Нуль', day: 10, balance: 0, min: 0 },
    { name: 'Л БезДня', balance: 3000, min: 150 },
  ];
  if (day < dim) cards.push({ name: 'Л Завтра', day: day + 1, balance: 2000, min: 100 });
  if (day > 1) cards.push({ name: 'Л Учора', day: day - 1, balance: 2000, min: 100 });
  await seedCards(page, cards);
  const r = n => rowOf(page, n);
  expect(await r('Л Сьогодні')).toContain('Сьогодні');
  expect(await r('Л Сьогодні')).toContain('мін. 500');
  expect(await r('Л Мінус')).toContain('✓ Мін. платіж внесено');
  expect(await r('Л НеВнесено')).toContain('Не внесено');
  expect(await r('Л НеВнесено')).toContain('Внести');
  expect(await r('Л Нуль')).toContain('Боргу немає');
  expect(await r('Л БезДня')).toContain('Мін. платіж не позначено');
  expect(await r('Л БезДня')).not.toMatch(/через \d+/);
  if (day < dim) expect(await r('Л Завтра')).toContain('Завтра');
  if (day > 1) expect(await r('Л Учора')).toContain('Термін минув ' + (day - 1) + ' числа');
  const cnt = await T(page, '#card-debt-summary-count');
  const n = cards.filter(c => c.balance !== undefined && c.balance > 0).length;
  expect(cnt).toBe('внесено ' + (cards.filter(c => c.balance !== undefined).length) + ' з ' + cards.length);
  expect(await T(page, '#card-debt-summary-minpay')).toMatch(/Мін\. платежі .* з .* ₴ внесено/);
  const p = await page.evaluate(() => getComputedStyle(document.getElementById('card-debt-summary-bar')).getPropertyValue('--p') || document.getElementById('card-debt-summary-bar').style.getPropertyValue('--p'));
  expect(Number(p)).toBeGreaterThan(0); expect(n).toBeGreaterThan(0);
});

test('3. «Внести» відкриває шторку картки з курсором у «Борг» @smoke', async ({ page }) => {
  await boot(page);
  await seedCards(page, [{ name: 'Л Внести', day: 20 }]);
  await page.locator('.card-debt-compact-row', { hasText: 'Л Внести' }).locator('.inc-pill').tap();
  await page.waitForFunction(() => document.getElementById('card-debt-drawer').classList.contains('open') && document.activeElement && document.activeElement.id === 'cdd-balance', null, { timeout: 8000 });
});

test('4. не поточний місяць: без «через K днів», «Сьогодні», «Термін минув»', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { selectedMonth = ppPrevMonth(selectedMonth); });
  const { day } = await dayInfo(page);
  await seedCards(page, [{ name: 'Л Мин1', day, balance: 1000, min: 100 }, { name: 'Л Мин2', day: 3, balance: 1000, min: 100 }, { name: 'Л Мин3', day: 3, balance: 1000, min: 100, done: true }]);
  for (const n of ['Л Мин1', 'Л Мин2']) { const t = await rowOf(page, n); expect(t).not.toMatch(/через \d|Сьогодні|Завтра|Термін минув/); }
  expect(await rowOf(page, 'Л Мин3')).toContain('✓ Мін. платіж внесено');
});

test('5. багато карток (8): без горизонтальної прокрутки на 390/440/820/1280', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await seedCards(page, Array.from({ length: 8 }, (_, i) => ({ name: 'Л Багато ' + i, day: 5 + i, balance: 1000 * (i + 1), min: 100 })));
  for (const w of [390, 440, 820, 1280]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(200); expect(await noHScroll(page), 'w=' + w).toBe(true); }
});

const seedInst = (page, o) => page.evaluate((o) => {
  const now = new Date().toISOString();
  installmentAccounts.push({ name: o.name, initialAmount: o.total, firstMonth: o.firstMonth || selectedMonth, termMonths: o.term, startDate: null, payment: null, firstPayment: 'same_day', payMode: 'manual', dueDay: o.dueDay || 5, createdAt: now, updatedAt: now, clientId: 'l1-' + o.name });
  if (o.balance != null) debts.push({ id: 'l1d-' + o.name, name: o.name, kind: 'installment', month: selectedMonth, balance: o.balance, createdAt: now, updatedAt: now });
  if (o.linked) expenses.push({ id: 'l1e-' + o.name, name: 'Платіж', amount: o.linked, date: selectedMonth + '-' + String(Math.min(new Date().getDate(), 28)).padStart(2, '0'), category: '', subcategory: '', linkedInstallment: o.name, createdAt: now, updatedAt: now });
  populateInstallmentTable();
}, o);

test('6. «ОЧ»: порожній стан і підсумок', async ({ page }) => {
  await boot(page, 390, 'installments');
  expect(await T(page, '#installment-summary')).toContain('Загальний залишок ОЧ');
  expect(await T(page, '#installment-summary-count')).toMatch(/0 з 0/);
});

test('7. «ОЧ»: рядки, «✓ Сплачено в», підсумок «Платежі за» @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page, 390, 'installments');
  await seedInst(page, { name: 'Л Очка', total: 12000, term: 12, balance: 12000, dueDay: 20 });
  await seedInst(page, { name: 'Л Сплач', total: 12000, term: 12, balance: 11000, dueDay: 20, linked: 1000 });
  const a = await rowOf(page, 'Л Очка'), b = await rowOf(page, 'Л Сплач');
  expect(a).toMatch(/\d+ з 12/); expect(a).toContain('ще');
  expect(b).toContain('✓ Сплачено');
  expect(await T(page, '#installment-summary-count')).toMatch(/сплачено \d+ з 2/);
  expect(await T(page, '#installment-summary-pay')).toMatch(/Платежі за .* з .* ₴ сплачено/);
  expect(await T(page, '#installment-summary')).not.toContain('Разом на місяць');
  expect(await noHScroll(page)).toBe(true);
});

test('8. «ОЧ»: остання оплата', async ({ page }) => {
  await boot(page, 390, 'installments');
  await seedInst(page, { name: 'Л Остання', total: 12000, term: 12, balance: 1000, dueDay: 20 });
  expect(await rowOf(page, 'Л Остання')).toContain('Остання оплата');
});

test('9. світла й темна теми: рядки й підсумок видимі', async ({ page }) => {
  await boot(page);
  await seedCards(page, [{ name: 'Л Тема', day: 9, balance: 1000, min: 100 }]);
  for (const th of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: th }); await page.waitForTimeout(300);
    expect(await page.locator('#card-debt-summary').isVisible()).toBe(true);
    expect(await noHScroll(page)).toBe(true);
  }
});
