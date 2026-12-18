// Rev 2.32.623–626 (SYNC-RARE): рідкісні збої синхронізації. Лише мок, нічого в живу базу.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture){
  await installClock(page);
  await page.goto('/index.html?fixture=' + (fixture || 'empty'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(800);
}
function rec(name, amount){ return { id: crypto.randomUUID(), date: '2026-12-15', name, amount, category: '', subcategory: '', manual: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; }

test('623 X1: дві вкладки — 111 з першої лишаються після збереження 222 у другій', async ({ browser }) => {
  test.setTimeout(120000);
  const ctx = await browser.newContext();
  const a = await ctx.newPage(), b = await ctx.newPage();
  await boot(a); await boot(b); // обидві відкриті ДО першого збереження
  await a.evaluate(async () => { expenses.push({ id: crypto.randomUUID(), date: '2026-12-15', name: 'Перша', amount: 111, category: '', subcategory: '', manual: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); await saveExpenses(); });
  await b.evaluate(async () => { expenses.push({ id: crypto.randomUUID(), date: '2026-12-15', name: 'Друга', amount: 222, category: '', subcategory: '', manual: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); await saveExpenses(); });
  const stored = await b.evaluate(async () => (JSON.parse(await idbAdapterGet(LS_KEY_EXP) || localStorage.getItem(LS_KEY_EXP) || '[]')).map(e => e.amount).sort());
  expect(stored).toEqual([111, 222]);
  expect((await b.evaluate(() => expenses.map(e => e.amount).sort()))).toEqual([111, 222]);
  await ctx.close();
});

test('623: перша вкладка підхоплює збереження другої без перезавантаження (BroadcastChannel)', async ({ browser }) => {
  test.setTimeout(120000);
  const ctx = await browser.newContext();
  const a = await ctx.newPage(), b = await ctx.newPage();
  await boot(a); await boot(b);
  await b.evaluate(async () => { expenses.push({ id: crypto.randomUUID(), date: '2026-12-15', name: 'З другої', amount: 333, category: '', subcategory: '', manual: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); await saveExpenses(); });
  await a.waitForFunction(() => expenses.some(e => e.amount === 333), null, { timeout: 10000 });
  await ctx.close();
});

test('623: чернетки вкладок окремі — збереження в одній не стирає чернетку другої', async ({ browser }) => {
  test.setTimeout(120000);
  const ctx = await browser.newContext();
  const a = await ctx.newPage(), b = await ctx.newPage();
  await boot(a); await boot(b);
  await a.evaluate(() => { document.getElementById('expfielda7').value = 'Чернетка А'; document.getElementById('f-amount').value = '10'; saveExpenseDraft(); });
  await b.evaluate(() => { document.getElementById('expfielda7').value = 'Чернетка Б'; document.getElementById('f-amount').value = '20'; saveExpenseDraft(); });
  await a.evaluate(() => clearExpenseDraft()); // «збереження» у вкладці А
  expect(await b.evaluate(() => hasExpenseDraft())).toBe(true);
  expect(await b.evaluate(() => JSON.parse(readExpenseDraftRaw()).name)).toBe('Чернетка Б');
  await ctx.close();
});

test('623 замір: запис списку з 3 200 витрат (з перечитуванням і злиттям) — прийнятний час', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page, 'typical');
  const r = await page.evaluate(async () => {
    const base = activeExpenses()[0];
    for (let i = 0; i < 3200; i++) expenses.push(Object.assign({}, base, { id: crypto.randomUUID(), name: 'Масова ' + i }));
    const t0 = performance.now(); for (let i = 0; i < 5; i++) await saveExpenses(); const merged = (performance.now() - t0) / 5;
    const t1 = performance.now(); for (let i = 0; i < 5; i++) await idbAdapterSet(LS_KEY_EXP, JSON.stringify(expenses)); const plain = (performance.now() - t1) / 5;
    return { merged, plain };
  });
  console.log('ЗАМІР запису 3 200+ витрат: зі злиттям ' + r.merged.toFixed(1) + ' мс, раніше ' + r.plain.toFixed(1) + ' мс');
  expect(r.merged).toBeLessThan(r.plain * 3 + 150);
});
