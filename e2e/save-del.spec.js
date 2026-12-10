// SAVE-DEL і SAVE-NEWER (Rev 2.32.565, C; ретест 2.32.563). Мок хмари, синтетичні дані.
// 1) Видалення, не записане ні на пристрої, ні в хмарі: позначку відкочено одразу, запис у списку; наступне вдале збереження не дописує видалення.
// 2) Суму змінили, поки йде запис: попереднє значення збережено, форма лишається відкритою з новою сумою (витрата в Журналі й дохід).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.addInitScript(() => { window.__offline = false; Object.defineProperty(navigator, 'onLine', { get: () => !window.__offline, configurable: true }); });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.evaluate(() => { const orig = window.MockCloud.fetch; window.MockCloud.fetch = function(){ const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if(window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('offline')); return orig.apply(window.MockCloud, a); }; });
  await page.waitForTimeout(1500);
}
// сховище витрат/доходів відмовляє, поки __quota; повільний запис, поки __hold (тест відпускає __release())
async function wrapSaves(page) {
  await page.evaluate(() => {
    window.__quota = false; window.__hold = false;
    for (const n of ['saveExpenses', 'saveIncomes']) {
      const orig = window[n];
      window[n] = function(){
        if (window.__quota) return Promise.resolve({ success: false, error: 'QuotaExceededError' });
        if (window.__hold) return new Promise(r => { window.__release = function(){ r(orig()); }; });
        return orig();
      };
    }
  });
}
const toastText = (page) => page.evaluate(() => { const h = document.getElementById('success-toast-host'); return h ? h.textContent : ''; });

test('видалення витрати без запису: запис лишається, наступне збереження не дописує видалення', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page); await wrapSaves(page);
  const id = await page.evaluate(() => activeExpenses()[0].id);
  await page.evaluate(() => { window.__quota = true; window.__offline = true; });
  const ok = await page.evaluate((id) => deleteRecord('expense', id), id);
  expect(ok).toBe(false);
  expect(await page.evaluate((id) => !!expenses.find(e => e.id === id).deletedAt, id)).toBe(false);
  expect(await page.evaluate((id) => activeExpenses().some(e => e.id === id), id)).toBe(true);
  expect(await toastText(page)).toContain('не видалено');
  await page.evaluate(() => { window.__quota = false; });
  await page.evaluate(() => { switchTab('vytraty'); document.getElementById('expfielda7').value = 'Тест Інша'; document.getElementById('f-amount').value = '40'; return addExpense(); });
  const stored = await page.evaluate(async (id) => { const raw = isDomainMigrated('expenses') ? await idbAdapterGet(LS_KEY_EXP) : localStorage.getItem(LS_KEY_EXP); const arr = JSON.parse(raw); return { has: arr.some(e => e.name === 'Тест Інша'), del: !!(arr.find(e => e.id === id) || {}).deletedAt }; }, id);
  expect(stored.has).toBe(true);
  expect(stored.del).toBe(false);
});
test('видалення доходу без запису: запис лишається', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page); await wrapSaves(page);
  const id = await page.evaluate(() => activeIncomes()[0].id);
  await page.evaluate(() => { window.__quota = true; window.__offline = true; });
  expect(await page.evaluate((id) => deleteRecord('income', id), id)).toBe(false);
  expect(await page.evaluate((id) => activeIncomes().some(e => e.id === id), id)).toBe(true);
});
test('правка витрати: суму змінили під час запису — рядок лишається в редагуванні з новою сумою, збережено попередню', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page); await wrapSaves(page);
  await page.evaluate(() => { switchTab('vytraty'); openJournal(); }); await page.waitForTimeout(700);
  const id = await page.evaluate(() => document.querySelector('.expense-row[data-rec-id]').getAttribute('data-rec-id'));
  await page.evaluate(i => startEditRecord('expense', i), id); await page.waitForTimeout(600);
  await page.evaluate((id) => { const el = document.getElementById('edit-amount-' + id); el.value = '7 781'; el.dispatchEvent(new Event('input', { bubbles: true })); window.__hold = true; }, id);
  const p = page.evaluate((id) => saveRecordEdit(id), id);
  await page.waitForFunction(() => typeof window.__release === 'function');
  await page.evaluate((id) => { const el = document.getElementById('edit-amount-' + id); el.value = '9 912'; el.dispatchEvent(new Event('input', { bubbles: true })); window.__hold = false; window.__release(); }, id);
  await p; await page.waitForTimeout(400);
  expect(await page.evaluate((id) => expenses.find(e => e.id === id).amount, id)).toBe(7781);
  expect(await page.evaluate(() => editingRecordKey)).not.toBeNull();
  expect((await page.evaluate((id) => document.getElementById('edit-amount-' + id).value, id)).replace(/\s/g, '')).toBe('9912');
  expect(await toastText(page)).not.toMatch(/^Збережено$/);
  await page.evaluate((id) => saveRecordEdit(id), id); await page.waitForTimeout(600);
  expect(await page.evaluate((id) => expenses.find(e => e.id === id).amount, id)).toBe(9912);
  expect(await page.evaluate(() => editingRecordKey)).toBeNull();
});
test('дохід: суму змінили під час запису — шторка лишається з новою сумою, збережено попередню', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page); await wrapSaves(page);
  await page.evaluate(() => { switchTab('accounting'); openIncomeEditor(0); }); await page.waitForTimeout(700);
  await page.evaluate(() => { const el = document.getElementById('ind-amount'); el.value = '7 781'; el.dispatchEvent(new Event('input', { bubbles: true })); window.__hold = true; });
  const p = page.evaluate(() => saveIncomeDrawer());
  await page.waitForFunction(() => typeof window.__release === 'function');
  await page.evaluate(() => { const el = document.getElementById('ind-amount'); el.value = '9 912'; el.dispatchEvent(new Event('input', { bubbles: true })); window.__hold = false; window.__release(); });
  await p; await page.waitForTimeout(500);
  const amt = () => page.evaluate(() => { const s = INCOME_SOURCES[0]; const r = activeIncomes().find(i => sameIncomeSource(i.source, s.id) && monthKey(i.date) === selectedMonth); return r ? r.amount : null; });
  expect(await amt()).toBe(7781);
  expect(await page.evaluate(() => document.getElementById('income-drawer').classList.contains('open'))).toBe(true);
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('9912');
  await page.evaluate(() => saveIncomeDrawer()); await page.waitForTimeout(700);
  expect(await amt()).toBe(9912);
  expect(await page.evaluate(() => document.getElementById('income-drawer').classList.contains('open'))).toBe(false);
});

test('подвійне «Видалити», поки перше чекає хмару: друге відкидається, після відмови запис без позначки видалення', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page); await wrapSaves(page);
  const id = await page.evaluate(() => activeExpenses()[0].id);
  await page.evaluate(() => { window.__quota = true; window.__offline = true; });
  const res = await page.evaluate(async (id) => { const p1 = deleteRecord('expense', id); const r2 = await deleteRecord('expense', id); return { r1: await p1, r2 }; }, id);
  expect(res.r1).toBe(false);
  expect(res.r2).toBe(false);
  expect(await page.evaluate((id) => !!expenses.find(e => e.id === id).deletedAt, id)).toBe(false);
  expect(await page.evaluate((id) => activeExpenses().some(e => e.id === id), id)).toBe(true);
});
