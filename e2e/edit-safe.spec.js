// EDIT-SAFE (Rev 2.32.585–586, C): правки одного запису йдуть по черзі; форма записує лише змінені поля. Мок хмари, синтетичні дані.
// Затримка відповіді/запиту — обгортка клієнта Supabase всередині тесту (мок і застосунок не змінюються).
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true });

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  // Обгортка клієнта: window.__net = { upd: [{ mode: 'resp'|'req'|'fail', ms }], ups: [...], calls: { update: n, upsert: n } }
  await page.evaluate(() => {
    window.__net = { upd: [], ups: [], calls: { update: 0, upsert: 0, select: 0 } };
    const real = getSupabaseClient;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const delayed = (q, rule) => new Proxy(q, {
      get(t, p) {
        const v = t[p];
        if (p === 'then') return (res, rej) => {
          let pr;
          if (rule.mode === 'fail') pr = sleep(rule.ms || 0).then(() => ({ data: null, error: { message: 'сервер недосяжний', code: 'X' } }));
          else if (rule.mode === 'req') pr = sleep(rule.ms).then(() => Promise.resolve(t.then((x) => x)));
          else pr = Promise.resolve(t.then((x) => x)).then((x) => sleep(rule.ms).then(() => x));
          return pr.then(res, rej);
        };
        if (typeof v === 'function') return function () { const r = v.apply(t, arguments); return r && typeof r.then === 'function' ? delayed(r, rule) : r; };
        return v;
      },
    });
    window.getSupabaseClient = function () {
      const c = real();
      return new Proxy(c, {
        get(t, p) {
          if (p !== 'from') return typeof t[p] === 'function' ? t[p].bind(t) : t[p];
          return function (table) {
            const b = t.from(table);
            if (table !== 'expenses') return b;
            return new Proxy(b, {
              get(bt, bp) {
                const bv = bt[bp];
                if (bp === 'update' || bp === 'upsert') return function () { window.__net.calls[bp === 'update' ? 'update' : 'upsert']++; const r = bv.apply(bt, arguments); const rule = (bp === 'update' ? window.__net.upd : window.__net.ups).shift(); return rule ? delayed(r, rule) : r; };
                return typeof bv === 'function' ? bv.bind(bt) : bv;
              },
            });
          };
        },
      });
    };
  });
}
const mkSynced = (page, amount) => page.evaluate(async (amount) => {
  const now = new Date().toISOString();
  const rec = { id: generateUUID(), name: 'ES Магазин', amount, date: selectedMonth + '-05', category: 'Інше', subcategory: '', manual: true, createdAt: now, updatedAt: now };
  expenses.unshift(rec); await saveExpenses(); await pushExpenseRecordPilot(rec);
  window.__es = rec.id;
  return !!(rec.serverBase && rec.serverUpdatedAt);
}, amount);
const edit = (page, amount) => page.evaluate((amount) => { const r = expenses.find(e => e.id === window.__es); r.amount = amount; r.updatedAt = new Date().toISOString(); return pushExpenseRecordPilot(r); }, amount);
const serverAmount = (page) => page.evaluate(async () => { const { data } = await getSupabaseClient().from('expenses').select('amount').eq('id', window.__es); return data && data[0] && data[0].amount; });
const conflicts = (page) => page.evaluate(() => conflictLog.length);

test.describe('PUSH-SERIAL', () => {
  test('X1: 1 153 → 753 → 885 із затримкою першої відповіді: на сервері 885, конфлікту немає', async ({ page }) => {
    await boot(page);
    expect(await mkSynced(page, 1153)).toBe(true);
    await page.evaluate(() => { window.__net.upd.push({ mode: 'resp', ms: 900 }); });
    await page.evaluate(() => { window.__p1 = (() => { const r = expenses.find(e => e.id === window.__es); r.amount = 753; r.updatedAt = new Date().toISOString(); return pushExpenseRecordPilot(r); })(); });
    await page.waitForTimeout(200);
    await page.evaluate(() => { const r = expenses.find(e => e.id === window.__es); r.amount = 885; r.updatedAt = new Date().toISOString(); window.__p2 = pushExpenseRecordPilot(r); });
    await page.evaluate(() => Promise.all([window.__p1, window.__p2]));
    expect(await serverAmount(page)).toBe(885);
    expect(await conflicts(page)).toBe(0);
    expect(await page.evaluate(() => expenses.find(e => e.id === window.__es).amount)).toBe(885);
  });
  test('X2: 1 153 → 753 → 1 153 із затримкою: на сервері 1 153 (не тиха втрата)', async ({ page }) => {
    await boot(page);
    await mkSynced(page, 1153);
    await page.evaluate(() => { window.__net.upd.push({ mode: 'resp', ms: 900 }); });
    await page.evaluate(() => { const r = expenses.find(e => e.id === window.__es); r.amount = 753; r.updatedAt = new Date().toISOString(); window.__p1 = pushExpenseRecordPilot(r); });
    await page.waitForTimeout(200);
    await page.evaluate(() => { const r = expenses.find(e => e.id === window.__es); r.amount = 1153; r.updatedAt = new Date().toISOString(); window.__p2 = pushExpenseRecordPilot(r); });
    await page.evaluate(() => Promise.all([window.__p1, window.__p2]));
    expect(await serverAmount(page)).toBe(1153);
    expect(await conflicts(page)).toBe(0);
  });
  test('X3 (контроль): справжня чужа зміна тієї ж суми → звичайний конфлікт', async ({ page }) => {
    await boot(page);
    await mkSynced(page, 1153);
    await page.evaluate(async () => { await getSupabaseClient().from('expenses').update({ amount: 999 }).eq('id', window.__es); }); // «інший пристрій»
    await edit(page, 753);
    expect(await conflicts(page)).toBeGreaterThan(0);
  });
  test('X6: перша відправка впала — друга йде після неї, черга не зависла, на сервері остання сума', async ({ page }) => {
    await boot(page);
    await mkSynced(page, 1153);
    await page.evaluate(() => { window.__net.upd.push({ mode: 'fail', ms: 500 }); });
    await page.evaluate(() => { const r = expenses.find(e => e.id === window.__es); r.amount = 753; r.updatedAt = new Date().toISOString(); window.__p1 = pushExpenseRecordPilot(r); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { const r = expenses.find(e => e.id === window.__es); r.amount = 885; r.updatedAt = new Date().toISOString(); window.__p2 = pushExpenseRecordPilot(r); });
    const res = await page.evaluate(() => Promise.all([window.__p1, window.__p2]).then(a => a.map(x => !!(x && x.success))));
    expect(res[0]).toBe(false);
    expect(await serverAmount(page)).toBe(885);
    expect(await conflicts(page)).toBe(0);
    await edit(page, 700); // третя правка проходить: черга не зависла
    expect(await serverAmount(page)).toBe(700);
  });
  test('пакет: 3 нові витрати (офлайн) → пакет затримано, під час пакета змінено суму однієї → на сервері нова сума', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { window.__net.ups.push({ mode: 'req', ms: 900 }); });
    const ids = await page.evaluate(() => {
      const now = new Date().toISOString(); const out = [];
      ['a', 'b', 'c'].forEach((n, i) => { const rec = { id: generateUUID(), name: 'ES ' + n, amount: 100 + i, date: selectedMonth + '-05', category: 'Інше', subcategory: '', manual: true, createdAt: now, updatedAt: now }; expenses.unshift(rec); out.push(rec.id); });
      window.__b = pushExpensesBatch(out.map(id => expenses.find(e => e.id === id)));
      return out;
    });
    await page.waitForTimeout(250);
    await page.evaluate((id) => { const r = expenses.find(e => e.id === id); r.amount = 555; r.updatedAt = new Date().toISOString(); window.__s = pushExpenseRecordPilot(r); }, ids[0]);
    await page.evaluate(() => Promise.all([window.__b, window.__s]));
    const amt = await page.evaluate(async (id) => { const { data } = await getSupabaseClient().from('expenses').select('amount').eq('id', id); return data && data[0] && data[0].amount; }, ids[0]);
    expect(amt).toBe(555);
    expect(await conflicts(page)).toBe(0);
  });
  test('X7: кількість запитів на одну правку не зросла (1 update)', async ({ page }) => {
    await boot(page);
    await mkSynced(page, 1153);
    await page.evaluate(() => { window.__net.calls.update = 0; window.__net.calls.upsert = 0; });
    await edit(page, 700);
    expect(await page.evaluate(() => window.__net.calls)).toMatchObject({ update: 1, upsert: 0 });
  });
});

// ---------- FORM-DIRTY (2.32.586) ----------
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
test.describe('FORM-DIRTY', () => {
  const seedCard = (page) => page.evaluate(() => {
    const now = new Date().toISOString();
    bankAccounts.push({ name: 'ES Картка', creditLimit: 50000, paymentDay: 10, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'es-card' });
    debts.push({ id: 'es-d0', name: 'ES Картка', kind: 'card', month: selectedMonth, balance: 8000, minPayment: 400, minPaymentDone: false, createdAt: now, updatedAt: now });
    populateBankDebtTable();
    return bankAccounts.findIndex(a => a.name === 'ES Картка');
  });
  const openCard = async (page, i) => { await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(i); }, i); await page.waitForTimeout(600); };
  test('X4: інший пристрій поставив «внесено», тут змінено лише залишок → позначка лишається', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page); await openCard(page, i);
    await page.evaluate(() => { const d = debts.find(x => x.id === 'es-d0'); d.minPaymentDone = true; d.updatedAt = new Date().toISOString(); }); // прийшло з синхронізації
    await setVal(page, 'cdd-balance', '7500');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await page.evaluate(() => { const d = debts.find(x => x.id === 'es-d0'); return [d.balance, d.minPayment, d.minPaymentDone]; })).toEqual([7500, 400, true]);
  });
  test('X5: інший пристрій змінив ліміт і день платежу картки, тут лише залишок → нові ліміт і день', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page); await openCard(page, i);
    await page.evaluate(() => { const a = bankAccounts.find(x => x.name === 'ES Картка'); a.creditLimit = 77000; a.paymentDay = 22; a.updatedAt = new Date().toISOString(); });
    await setVal(page, 'cdd-balance', '7500');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await page.evaluate(() => { const a = bankAccounts.find(x => x.name === 'ES Картка'); return [a.creditLimit, a.paymentDay]; })).toEqual([77000, 22]);
  });
  test('картка: поле змінено й повернуто до початкового — не пишеться (чужа сума лишається)', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page); await openCard(page, i);
    await page.evaluate(() => { const d = debts.find(x => x.id === 'es-d0'); d.balance = 8500; d.updatedAt = new Date().toISOString(); });
    await setVal(page, 'cdd-balance', '9000'); await setVal(page, 'cdd-balance', '8000'); // повернули початкове
    await setVal(page, 'cdd-minpay', '450');
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await page.evaluate(() => { const d = debts.find(x => x.id === 'es-d0'); return [d.balance, d.minPayment]; })).toEqual([8500, 450]);
  });
  test('контроль: змінене користувачем поле пишеться (залишок, мінімум, «внесено»)', async ({ page }) => {
    await boot(page);
    const i = await seedCard(page); await openCard(page, i);
    await setVal(page, 'cdd-balance', '7000'); await setVal(page, 'cdd-minpay', '350');
    await page.evaluate(() => { cddSetPaid(true); });
    await page.evaluate(() => saveCardDebtDrawer());
    expect(await page.evaluate(() => { const d = debts.find(x => x.id === 'es-d0'); return [d.balance, d.minPayment, d.minPaymentDone]; })).toEqual([7000, 350, true]);
  });
  test('X5 (ОЧ): інший пристрій змінив термін і платіж, тут лише залишок → нові термін і платіж', async ({ page }) => {
    await boot(page);
    const i = await page.evaluate(() => {
      const now = new Date().toISOString();
      installmentAccounts.push({ name: 'ES Розстрочка', initialAmount: 12000, firstMonth: shiftMonth(selectedMonth, -2), termMonths: 12, createdAt: monthStartISO('2025-01'), updatedAt: now, clientId: 'es-inst' });
      debts.push({ id: 'es-i0', name: 'ES Розстрочка', kind: 'installment', month: selectedMonth, balance: 9000, monthlyPayment: 1000, createdAt: now, updatedAt: now });
      return installmentAccounts.findIndex(a => a.name === 'ES Розстрочка');
    });
    await page.evaluate((i) => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(i); }, i); await page.waitForTimeout(700);
    await page.evaluate(() => { const a = installmentAccounts.find(x => x.name === 'ES Розстрочка'); a.termMonths = 24; a.initialAmount = 15000; a.updatedAt = new Date().toISOString(); });
    await setVal(page, 'idd-balance', '8800');
    await page.evaluate(() => saveInstallmentDrawer());
    expect(await page.evaluate(() => { const a = installmentAccounts.find(x => x.name === 'ES Розстрочка'); return [a.termMonths, a.initialAmount]; })).toEqual([24, 15000]);
    expect(await page.evaluate(() => debts.find(d => d.id === 'es-i0').balance)).toBe(8800);
  });
});
