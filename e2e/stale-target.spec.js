// STALE-TARGET (Rev 2.32.583–584, C): дія лише над тим записом і тією версією, яку бачив користувач. Мок хмари, синтетичні дані.
// «Інший пристрій змінив запис» моделюється прямою зміною локальних даних між відкриттям діалогу й «Так» (так само, як її застосовує синхронізація).
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true });

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
}
const confirmBtn = (page) => page.evaluate(() => document.getElementById('app-modal-confirm-btn').click());
const modalText = (page) => page.evaluate(() => document.getElementById('app-modal-text').textContent);
const modalOpen = (page) => page.evaluate(() => document.getElementById('app-modal') && document.getElementById('app-modal').classList.contains('open'));

test.describe('CONFIRM-FRESH', () => {
  test('X1: видалення в Журналі — запис змінено іншим пристроєм: не видалено, нове підтвердження; вдруге видаляє нову версію', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { const now = new Date().toISOString(); expenses.unshift({ id: 'st-e1', name: 'Магазин', amount: 300, date: selectedMonth + '-05', category: 'Продукти', subcategory: '', createdAt: now, updatedAt: now }); });
    await page.evaluate(() => confirmDeleteRecord('expense', 'st-e1'));
    expect(await modalText(page)).toContain('Магазин');
    await page.evaluate(() => { const r = expenses.find(e => e.id === 'st-e1'); r.name = 'Ліки'; r.amount = 950; r.updatedAt = new Date().toISOString(); });
    await confirmBtn(page); await page.waitForTimeout(400);
    expect(await page.evaluate(() => !!expenses.find(e => e.id === 'st-e1').deletedAt)).toBe(false);
    expect(await modalOpen(page)).toBe(true);
    const t = await modalText(page);
    expect(t).toContain('Запис змінився'); expect(t).toContain('Ліки'); expect(t.replace(/\s/g, '')).toContain('950');
    await confirmBtn(page); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const e = expenses.find(x => x.id === 'st-e1'); return [!!e.deletedAt, e.amount, e.name]; });
    expect(r).toEqual([true, 950, 'Ліки']);
  });
  test('X1б: запис уже видалено іншим пристроєм — нічого не пишемо, пояснення', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { const now = new Date().toISOString(); expenses.unshift({ id: 'st-e2', name: 'Кава', amount: 80, date: selectedMonth + '-05', category: 'Продукти', subcategory: '', createdAt: now, updatedAt: now }); });
    await page.evaluate(() => confirmDeleteRecord('expense', 'st-e2'));
    const stamp = await page.evaluate(() => { const r = expenses.find(e => e.id === 'st-e2'); r.deletedAt = '2020-01-01T00:00:00.000Z'; r.updatedAt = r.deletedAt; return r.updatedAt; });
    await confirmBtn(page); await page.waitForTimeout(400);
    expect(await page.evaluate(() => expenses.find(e => e.id === 'st-e2').updatedAt)).toBe(stamp); // не перезаписано власною позначкою
    expect(await page.evaluate(() => document.body.innerText)).toContain('уже видалено');
  });
  test('контроль: незмінений запис видаляється одним підтвердженням', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { const now = new Date().toISOString(); expenses.unshift({ id: 'st-e3', name: 'Хліб', amount: 40, date: selectedMonth + '-05', category: 'Продукти', subcategory: '', createdAt: now, updatedAt: now }); });
    await page.evaluate(() => confirmDeleteRecord('expense', 'st-e3'));
    await confirmBtn(page); await page.waitForTimeout(500);
    expect(await page.evaluate(() => !!expenses.find(e => e.id === 'st-e3').deletedAt)).toBe(true);
  });

  test('X2: «Очистити дохід» 1 200 після доплати до 1 500 — не видалено, показано 1 500; вдруге очищає', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { const now = new Date().toISOString(); incomes.push({ id: 'st-n1', date: selectedMonth + '-01', source: INCOME_SOURCES[0].id, amount: 1200, createdAt: now, updatedAt: now }); });
    await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('data'); openIncomeEditor(0); }); await page.waitForTimeout(700);
    await page.evaluate(() => incClearStart());
    await page.evaluate(() => { const r = incomes.find(i => i.id === 'st-n1'); r.amount = 1500; r.updatedAt = new Date().toISOString(); });
    await confirmBtn(page); await page.waitForTimeout(500);
    expect(await page.evaluate(() => incomes.filter(i => !i.deletedAt).map(i => i.amount))).toEqual([1500]);
    expect((await modalText(page)).replace(/\s/g, '')).toContain('1500');
    await confirmBtn(page); await page.waitForTimeout(800);
    expect(await page.evaluate(() => incomes.filter(i => !i.deletedAt).length)).toBe(0);
  });

  test('X3: мінімальний платіж — показ 400, на сервері 777: не позначено, шторка показує 777; дата з роком у шторці', async ({ page }) => {
    await boot(page);
    const m = await page.evaluate(() => {
      const now = new Date().toISOString();
      bankAccounts.push({ name: 'ST Картка', creditLimit: 50000, paymentDay: 20, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'st-card' });
      debts.push({ id: 'st-d0', name: 'ST Картка', kind: 'card', month: selectedMonth, balance: 8000, minPayment: 400, minPaymentDone: false, createdAt: now, updatedAt: now });
      return selectedMonth;
    });
    const item = { kind: 'card', name: 'ST Картка', month: m, date: m + '-20', amount: 400, recId: 'st-d0' };
    await page.evaluate((item) => openPayAction(item), item); await page.waitForTimeout(300);
    const sub0 = await page.evaluate(() => document.getElementById('pay-action-sub').textContent);
    expect(sub0).toContain(' ' + m.slice(0, 4)); // рік у підписі
    await page.evaluate(() => { const d = debts.find(x => x.id === 'st-d0'); d.minPayment = 777; d.updatedAt = new Date().toISOString(); });
    await page.evaluate(() => document.getElementById('pay-action-primary').click()); await page.waitForTimeout(500);
    expect(await page.evaluate(() => debts.find(x => x.id === 'st-d0').minPaymentDone)).toBe(false);
    expect((await page.evaluate(() => document.getElementById('pay-action-sub').textContent)).replace(/\s/g, '')).toContain('777');
    await page.evaluate(() => document.getElementById('pay-action-primary').click()); await page.waitForTimeout(500);
    expect(await page.evaluate(() => debts.find(x => x.id === 'st-d0').minPaymentDone)).toBe(true);
  });
  test('X3в: інший пристрій стер мінімум (показ 400 → порожньо) — не позначено, шторка показує «не вказано»', async ({ page }) => {
  await boot(page);
  const m = await page.evaluate(() => {
    const now = new Date().toISOString();
    bankAccounts.push({ name: 'ST Картка', creditLimit: 50000, paymentDay: 20, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'st-card' });
    debts.push({ id: 'st-d9', name: 'ST Картка', kind: 'card', month: selectedMonth, balance: 8000, minPayment: 400, minPaymentDone: false, createdAt: now, updatedAt: now });
    return selectedMonth;
  });
  await page.evaluate((m) => openPayAction({ kind: 'card', name: 'ST Картка', month: m, date: m + '-20', amount: 400, recId: 'st-d9' }), m); await page.waitForTimeout(300);
  await page.evaluate(() => { const d = debts.find(x => x.id === 'st-d9'); d.minPayment = null; d.updatedAt = new Date().toISOString(); });
  await page.evaluate(() => document.getElementById('pay-action-primary').click()); await page.waitForTimeout(500);
  expect(await page.evaluate(() => debts.find(x => x.id === 'st-d9').minPaymentDone)).toBe(false);
  expect(await page.evaluate(() => document.getElementById('pay-action-sub').textContent)).toContain('не вказано');
});
test('X1в: текст «Запис уже видалено» без «на іншому пристрої»', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const now = new Date().toISOString(); expenses.unshift({ id: 'st-e9', name: 'Кава', amount: 80, date: selectedMonth + '-05', category: 'Продукти', subcategory: '', createdAt: now, updatedAt: now }); });
  await page.evaluate(() => confirmDeleteRecord('expense', 'st-e9'));
  await page.evaluate(() => { const r = expenses.find(e => e.id === 'st-e9'); r.deletedAt = new Date().toISOString(); });
  await confirmBtn(page); await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.body.innerText);
  expect(t).toContain('Запис уже видалено'); expect(t).not.toContain('на іншому пристрої');
});
test('X3б: підпис без дня — «місяць рік»', async ({ page }) => {
    await boot(page);
    const sub = await page.evaluate(() => payActionModel({ kind: 'card', name: 'A', month: '2026-12', date: null, amount: 400 }).sub);
    expect(sub).toContain('грудень 2026');
    const sub2 = await page.evaluate(() => payActionModel({ kind: 'card', name: 'A', month: '2027-01', date: '2027-01-20', amount: 400 }).sub);
    expect(sub2).toContain('20 січня 2027');
  });

  test('X4: «Лишити видаленим» після чужого відновлення — статус «змінено», запис не чіпаємо', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(async () => {
      const now = new Date().toISOString();
      expenses.unshift({ id: 'st-e4', name: 'Кава', amount: 80, date: selectedMonth + '-05', category: 'Продукти', subcategory: '', createdAt: now, updatedAt: now }); // відновлено іншим: deletedAt немає
      conflictLog.push({ id: 'st-c1', dom: 'expenses', rid: 'st-e4', kind: 'deleted', status: 'open', at: Date.now(), mine: {}, theirs: null });
      await conflictResolve('st-c1', 'kept');
      return [conflictLog.find(c => c.id === 'st-c1').status, !!expenses.find(e => e.id === 'st-e4').deletedAt];
    });
    expect(r).toEqual(['changed', false]);
  });
  test('контроль: запис справді лишається видаленим — статус «kept»', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(async () => {
      const now = new Date().toISOString();
      expenses.unshift({ id: 'st-e5', name: 'Кава', amount: 80, date: selectedMonth + '-05', category: 'Продукти', subcategory: '', createdAt: now, updatedAt: now, deletedAt: now });
      conflictLog.push({ id: 'st-c2', dom: 'expenses', rid: 'st-e5', kind: 'deleted', status: 'open', at: Date.now(), mine: {}, theirs: null });
      await conflictResolve('st-c2', 'kept');
      return conflictLog.find(c => c.id === 'st-c2').status;
    });
    expect(r).toBe('kept');
  });
});

// ---------- LINK-ID (2.32.584) ----------
test.describe('LINK-ID', () => {
  const seed = (page) => page.evaluate(() => {
    const now = new Date().toISOString(), m = selectedMonth;
    installmentAccounts.push({ name: 'ST Ноутбук', initialAmount: 12000, firstMonth: shiftMonth(m, -2), termMonths: 12, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'st-nb', cloudId: 'cl-nb' });
    installmentAccounts.push({ name: 'ST Телефон', initialAmount: 9000, firstMonth: shiftMonth(m, -2), termMonths: 12, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'st-ph', cloudId: 'cl-ph' });
    expenses.unshift({ id: 'st-x1', name: 'Платіж ОЧ', amount: 1000, date: m + '-05', category: 'Інше', subcategory: '', linkedInstallment: 'ST Ноутбук', linkedInstallmentId: 'cl-nb', createdAt: now, updatedAt: now });
  });
  test('X5: перенесення чека з «Ноутбук» на «Телефон» у Журналі міняє назву й ID разом — push відправляє нову ОЧ', async ({ page }) => {
    await boot(page); await seed(page);
    await page.evaluate(() => { switchTab('journal'); }); await page.waitForTimeout(500);
    await page.evaluate(() => startEditRecord('expense', 'st-x1')); await page.waitForTimeout(500);
    await page.evaluate(() => { const s = document.getElementById('edit-installment-st-x1'); s.value = 'ST Телефон'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.evaluate(() => saveRecordEdit('st-x1')); await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const e = expenses.find(x => x.id === 'st-x1'); return { name: e.linkedInstallment, id: e.linkedInstallmentId, push: MERGE_DOMAINS.expenses.pushCtx(e).linkedInstallmentId, owner: linkedOwnerAccount(e).name }; });
    expect(r).toEqual({ name: 'ST Телефон', id: 'cl-ph', push: 'cl-ph', owner: 'ST Телефон' });
  });
  test('X5б: чужа зміна прив\'язки (pull чистого запису / «Моє» в конфлікті) теж міняє назву й ID разом', async ({ page }) => {
    await boot(page); await seed(page);
    const r = await page.evaluate(() => {
      const e = expenses.find(x => x.id === 'st-x1');
      mdSetFromSnap(MERGE_DOMAINS.expenses, e, { linkedInstallment: 'ST Телефон' });
      const a = [e.linkedInstallment, e.linkedInstallmentId];
      mdSetFromSnap(MERGE_DOMAINS.expenses, e, { linkedInstallment: '' });
      return { a, cleared: [e.linkedInstallment, e.linkedInstallmentId] };
    });
    expect(r.a).toEqual(['ST Телефон', 'cl-ph']); expect(r.cleared).toEqual([undefined, undefined]);
  });
  test('X6: перейменування ОЧ не рве прив\'язку; backfill дописує ID чеку без нього, не чіпаючи updatedAt', async ({ page }) => {
    await boot(page); await seed(page);
    const r = await page.evaluate(() => {
      const e = expenses.find(x => x.id === 'st-x1'); const before = e.updatedAt;
      delete e.linkedInstallmentId; // «старий» чек без ID
      const n = expBackfillLinkId();
      const afterId = e.linkedInstallmentId;
      const upd = e.updatedAt === before;
      installmentAccounts.find(a => a.name === 'ST Ноутбук').name = 'ST Ноутбук 2';
      return { n, afterId, upd, owner: linkedOwnerAccount(e).name };
    });
    expect(r).toEqual({ n: 1, afterId: 'cl-nb', upd: true, owner: 'ST Ноутбук 2' });
  });
  test('X6б: чек з назвою неіснуючої ОЧ лишається як є', async ({ page }) => {
    await boot(page); await seed(page);
    const r = await page.evaluate(() => { const e = expenses.find(x => x.id === 'st-x1'); e.linkedInstallment = 'Немає такої'; delete e.linkedInstallmentId; const n = expBackfillLinkId(); return [n, e.linkedInstallment, e.linkedInstallmentId]; });
    expect(r).toEqual([0, 'Немає такої', undefined]);
  });
});

test('X5в: після перенесення push+pull не повертають стару ОЧ (мок хмари)', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(async () => {
    const now = new Date().toISOString(), m = selectedMonth;
    const mk = async (name) => { installmentAccounts.push({ name, initialAmount: 9000, firstMonth: shiftMonth(m, -2), termMonths: 12, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'c-' + name }); await saveInstallmentAccounts(); await pushInstallmentAccountsPilot(); };
    await mk('ST Ноутбук'); await mk('ST Телефон');
    const nb = installmentAccounts.find(a => a.name === 'ST Ноутбук'), ph = installmentAccounts.find(a => a.name === 'ST Телефон');
    if (!nb.cloudId || !ph.cloudId) return { skip: true };
    const e = { id: generateUUID(), name: 'Платіж ОЧ', amount: 1000, date: m + '-05', category: 'Інше', subcategory: '', createdAt: now, updatedAt: now };
    expSetInstallmentLink(e, nb); expenses.unshift(e); await saveExpenses(); await pushExpenseRecordPilot(e);
    expSetInstallmentLink(e, ph); e.updatedAt = new Date().toISOString(); await saveExpenses(); await pushExpenseRecordPilot(e);
    await pullExpensesCore();
    const f = expenses.find(x => x.id === e.id);
    return { name: f.linkedInstallment, ok: f.linkedInstallmentId === ph.cloudId };
  });
  if (r.skip) test.skip(true, 'мок не видав cloudId ОЧ'); else expect(r).toEqual({ name: 'ST Телефон', ok: true });
});
