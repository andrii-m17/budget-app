// OCH-DATA (Rev 2.32.599–603, C).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, over) {
  if (over && over._now) await page.clock.install({ time: over._now }); else await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((over) => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Проба ОЧ', cloudId: 'c-1', initialAmount: 10000, termMonths: 10, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now }, over || {}));
    window.__m0 = m0;
    window.__E = (id, date, amount) => ({ id, name: 'платіж', amount, date, category: '', subcategory: '', createdAt: date + 'T10:00:00Z', updatedAt: date + 'T10:00:00Z', linkedInstallment: 'Проба ОЧ', linkedInstallmentId: 'c-1' });
    populateMonths(); renderAll(); switchTab('vytraty');
  }, over);
}
const seg = (page, id) => page.evaluate((id) => document.getElementById(id).getAttribute('data-value'), id);
const typeName = async (page, v) => { await page.evaluate((v) => { const el = document.getElementById('iddfielda1'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); };
test('599 X6: нова ОЧ — типові умови за назвою при введенні; ручний вибір не перезаписується', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => openAddInstallmentModal()).catch(() => {});
  await expect(page.locator('#installment-drawer.open')).toHaveCount(1);
  await typeName(page, 'PUMB Dyson');
  expect([await seg(page, 'idd-first'), await seg(page, 'idd-mode')]).toEqual(['next_month', 'manual']);
  await typeName(page, 'monobank Ноутбук');
  expect([await seg(page, 'idd-first'), await seg(page, 'idd-mode')]).toEqual(['same_day', 'auto']);
  await page.evaluate(() => ochSegPick('idd-mode', 'manual')); // користувач обрав сам
  await typeName(page, 'ПриватБанк Телефон');
  expect(await seg(page, 'idd-mode')).toBe('manual');
  await typeName(page, 'ПУМБ Диван');
  expect(await seg(page, 'idd-first')).toBe('next_month');
});

const calItems = (page) => page.evaluate(() => { const up = upcomingPayments({ today: kyivTodayISO(), horizonDays: 40, installments: installmentAccounts, cards: [], debtsByMonth: activeDebts(), expenses: activeExpenses() }); return [].concat(up.items, up.later || [], up.unconfirmed || []).filter(i => i.kind === 'installment').map(i => ({ month: i.month, amount: i.amount, partOf: i.partOf || null })); });
test('600 X1: 400 + 600, видалено 600 → «½» в «Обліку», календар «600 із 1000»', async ({ page }) => {
  await boot(page, { payment: null });
  await page.evaluate(() => { const m0 = window.__m0; expenses.push(window.__E('a', m0 + '-05', 400), window.__E('b', m0 + '-10', 600)); renderAll(); });
  expect(await page.evaluate(() => instRowModel(installmentAccounts[0], window.__m0).paid)).toBe(true);
  await page.evaluate(() => { expenses[1].deletedAt = 'x'; renderAll(); });
  const r = await page.evaluate(() => { const m = instRowModel(installmentAccounts[0], window.__m0); return { paid: m.paid, kind: m.pst.kind }; });
  expect(r.paid).toBe(false); expect(r.kind).toBe('partial');
  const m0 = await page.evaluate(() => window.__m0); const cur = (await calItems(page)).find(i => i.month === m0);
  expect(cur).toMatchObject({ amount: 600, partOf: 1000 });
});
test('600 X2: договір 1000 → 1350: шторка місяця, календар і «Облік» показують 1350', async ({ page }) => {
  await boot(page, { payment: 1000 });
  await page.evaluate(() => { const acc = installmentAccounts[0], pm = ppPrevMonth(window.__m0); debts.push({ id: 'd1', kind: 'installment', name: acc.name, month: pm, balance: 10000, monthlyPayment: 1000, createdAt: 'x', updatedAt: 'x' }); acc.payment = 1350; renderAll(); });
  const m0 = await page.evaluate(() => window.__m0); const cur = (await calItems(page)).find(i => i.month === m0);
  const r = await page.evaluate(() => { const acc = installmentAccounts[0]; const a = ochAllocFor(acc); return { due: a.byMonth[window.__m0].due, row: instRowModel(acc, window.__m0).pst.expected, cal: null }; });
  expect(r.due).toBe(1350); expect(r.row).toBe(1350); expect(cur.amount).toBe(1350);
});

test('601 X5: перейменування прив\'язаного платежу не знімає прив\'язку; «Відв\'язати» знімає', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const acc = installmentAccounts[0]; payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: window.__m0, date: window.__m0 + '-28', amount: 1000 }, 0); });
  expect(await page.evaluate(() => confirmedInstallmentLinkIdx)).toBe(0);
  await page.evaluate(() => { const el = document.getElementById('expfielda7'); el.value = 'Щомісячний внесок'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => confirmedInstallmentLinkIdx), 'назва не знімає явну прив\'язку').toBe(0);
  await expect(page.locator('#installment-link-hint.show')).toHaveCount(1);
  await page.evaluate(() => cancelInstallmentLink());
  expect(await page.evaluate(() => confirmedInstallmentLinkIdx)).toBe(-1);
});

test('602 X4: зсув початку вперед з платежем поза графіком → підтвердження з переліком; без підтвердження нічого не змінено', async ({ page }) => {
  await boot(page);
  const before = await page.evaluate(() => { const m0 = window.__m0, pm = ppPrevMonth(m0); expenses.push(window.__E('a', pm + '-10', 1000)); debts.push({ id: 'd1', kind: 'installment', name: 'Проба ОЧ', month: pm, balance: 10000, monthlyPayment: 1000, createdAt: 'x', updatedAt: 'x' }); renderAll(); selectedMonth = m0; openInstallmentEditor(0); return installmentAccounts[0].startDate; });
  await page.waitForTimeout(500);
  const later = await page.evaluate(() => ppNextMonth(window.__m0) + '-01');
  await page.evaluate((d) => { const el = document.getElementById('idd-start'); el.value = d; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, later);
  await page.evaluate(() => saveInstallmentDrawer());
  await expect(page.locator('#app-modal-text')).toContainText('Поза новим графіком опиняться: 1 платіж');
  await expect(page.locator('#app-modal-text')).toContainText('1 запис залишку');
  expect(await page.evaluate(() => installmentAccounts[0].startDate), 'без підтвердження нічого не змінено').toBe(before);
  await page.evaluate(() => document.getElementById('app-modal-cancel-btn').click());
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => installmentAccounts[0].startDate)).toBe(before);
  await page.evaluate(() => saveInstallmentDrawer());
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => installmentAccounts[0].startDate)).toBe(later);
});

test('603 X3: прихована після погашення ОЧ, останній платіж видалено → рядок «знову має борг · Показати»; кнопка повертає ОЧ', async ({ page }) => {
  await boot(page, { termMonths: 2, initialAmount: 2000, payment: 1000, firstMonth: '2026-10', startDate: '2026-10-01' });
  await page.evaluate(() => {
    expenses.push(window.__E('a', '2026-10-05', 1000), window.__E('b', '2026-11-05', 1000));
    hiddenFrom['installment:Проба ОЧ'] = { month: '2026-12', updatedAt: new Date().toISOString() };
    selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
  await page.waitForTimeout(400);
  expect(await page.locator('.och-reactive').count(), 'погашена прихована — рядка нема').toBe(0);
  await page.evaluate(() => { expenses[1].deletedAt = 'x'; renderAll(); });
  await expect(page.locator('.och-reactive')).toHaveCount(1);
  await expect(page.locator('.och-reactive-t')).toContainText('знову має борг');
  await page.locator('.och-reactive-b').click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => { const e = hiddenEntryFor('Проба ОЧ', 'installment'); return !e || !!e.deletedAt; })).toBe(true);
  await expect(page.locator('.och-reactive')).toHaveCount(0);
});

test('602 X4b: початок разом з іншими полями + «Скасувати» → нічого не змінено (ні назва, ні сума)', async ({ page }) => {
  await boot(page);
  const snap = await page.evaluate(() => { const m0 = window.__m0, pm = ppPrevMonth(m0); expenses.push(window.__E('a', pm + '-10', 1000)); renderAll(); selectedMonth = m0; openInstallmentEditor(0); const a = installmentAccounts[0]; return { name: a.name, initial: a.initialAmount, term: a.termMonths, start: a.startDate }; });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }; set('iddfielda1', 'Нова назва ОЧ'); set('idd-term', '12'); set('idd-start', ppNextMonth(window.__m0) + '-01'); });
  await page.evaluate(() => saveInstallmentDrawer());
  await expect(page.locator('#app-modal-text')).toContainText('Поза новим графіком опиняться');
  await page.evaluate(() => document.getElementById('app-modal-cancel-btn').click());
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => { const a = installmentAccounts[0]; return { name: a.name, initial: a.initialAmount, term: a.termMonths, start: a.startDate }; })).toEqual(snap);
});

for (const w of [320, 390]) {
  test('600 (' + w + ' pt): частково оплачений внесок у «Платежах» — сума вміщується без «…» і накладання', async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await boot(page, { payment: 1000, dueDay: 28 });
    await page.evaluate(() => { const m0 = window.__m0; expenses.push(window.__E('a', m0 + '-05', 400)); renderAll(); switchTab('analytics'); openPaymentsScreen(null); });
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => {
      const body = document.getElementById('payments-body'); if (!body) return { err: 'no body' };
      const bad = [], texts = [];
      body.querySelectorAll('*').forEach(el => { if (el.children.length === 0 && el.textContent.trim()) { const cs = getComputedStyle(el); if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible') bad.push(el.className + ':' + el.textContent.trim()); if (/ ₴/.test(el.textContent) && el.textContent.length < 40) texts.push(el.textContent.trim()); } });
      const over = body.scrollWidth > body.clientWidth + 1;
      return { bad, texts, over };
    });
    expect(r.err).toBeUndefined(); expect(r.over).toBe(false); expect(r.bad).toEqual([]);
    expect(r.texts.join(' | ')).toMatch(/600/);
    const dir = 'e2e-results/och-data-shots'; require('fs').mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: dir + '/payments-partial-' + w + '.png' });
  });
}

test('604 PAY-LABELS (390 pt): знімок «Платежів» з новою плиткою', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await boot(page, { payment: 1000, dueDay: 28 });
  await page.evaluate(() => { switchTab('analytics'); openPaymentsScreen(null); });
  await page.waitForTimeout(800);
  await expect(page.locator('#payments-body .pl-tile-lab').nth(2)).toHaveText(/^Пізніше в /);
  const bad = await page.evaluate(() => Array.from(document.querySelectorAll('#payments-body .pl-tile-lab')).filter(e => e.scrollWidth > e.clientWidth + 1).length);
  expect(bad).toBe(0);
  require('fs').mkdirSync('e2e-results/och-data-shots', { recursive: true });
  await page.screenshot({ path: 'e2e-results/och-data-shots/pay-labels-390.png' });
});

test('604 PAY-LABELS (320 pt): найдовший підпис «Пізніше в листопаді» — три плитки однакової висоти, без «…»', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await boot(page, { payment: 1000, dueDay: 28, _now: new Date(new Date().getFullYear(), 10, 9, 12, 0, 0) });
  await page.evaluate(() => { switchTab('analytics'); openPaymentsScreen(null); });
  await page.waitForTimeout(800);
  await expect(page.locator('#payments-body .pl-tile-lab').nth(2)).toHaveText('Пізніше в листопаді');
  const r = await page.evaluate(() => ({ h: Array.from(document.querySelectorAll('#payments-body .pl-tile')).map(e => Math.round(e.getBoundingClientRect().height)), cut: Array.from(document.querySelectorAll('#payments-body .pl-tile-lab')).filter(e => e.scrollWidth > e.clientWidth + 1).length }));
  expect(new Set(r.h).size).toBe(1); expect(r.cut).toBe(0);
  require('fs').mkdirSync('e2e-results/och-data-shots', { recursive: true });
  await page.screenshot({ path: 'e2e-results/och-data-shots/pay-labels-320-nov.png' });
});
