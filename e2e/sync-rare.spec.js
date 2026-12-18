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

async function failFirstAttempt(page, name, amount){
  return page.evaluate(async ([name, amount]) => {
    document.getElementById('expfielda7').value = name; document.getElementById('f-amount').value = String(amount);
    window.__realSave = saveExpenses; window.__realPush = pushExpenseRecordPilot;
    saveExpenses = async () => ({ success: false, error: 'QuotaExceededError' });
    pushExpenseRecordPilot = async function (rec) { await window.__realPush(JSON.parse(JSON.stringify(rec))); return { success: false, error: 'відповідь втрачено' }; }; // сервер прийняв, відповідь втрачено
    await addExpense();
    saveExpenses = window.__realSave; pushExpenseRecordPilot = window.__realPush;
    return { cloud: MockCloud.state.tables.expenses.filter(e => e.note === name).map(e => e.id) };
  }, [name, amount]);
}
test('624 X2: втрачена відповідь, потім правка суми й повтор → один запис у хмарі (той самий id)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const first = await failFirstAttempt(page, 'Втрата відповіді', 111);
  expect(first.cloud.length).toBe(1);
  const after = await page.evaluate(async () => {
    document.getElementById('f-amount').value = '112'; // правка перед повтором
    await addExpense();
    await new Promise(r => setTimeout(r, 800));
    return { cloud: MockCloud.state.tables.expenses.filter(e => e.note === 'Втрата відповіді').map(e => e.id), local: expenses.filter(e => e.name === 'Втрата відповіді').length };
  });
  expect(after.cloud.length).toBe(1);
  expect(after.local).toBe(1);
});
test('624 X2: після перезапуску повтор лишається тим самим id (id спроби в чернетці)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await failFirstAttempt(page, 'Перезапуск', 222);
  const id1 = await page.evaluate(() => ADD_ATTEMPT.id);
  expect(id1).toBeTruthy();
  await page.reload();
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => ADD_ATTEMPT.id)).toBe(id1);
});
test('624 X2: дві навмисно однакові витрати поспіль → два різні записи', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) { document.getElementById('expfielda7').value = 'Однакова'; document.getElementById('f-amount').value = '50'; await addExpense(); await new Promise(r => setTimeout(r, 400)); }
    return { ids: expenses.filter(e => e.name === 'Однакова').map(e => e.id) };
  });
  expect(r.ids.length).toBe(2);
  expect(new Set(r.ids).size).toBe(2);
});

test('625 X3: остаточно видалене на іншому пристрої не повертається офлайн-правкою; запис прибрано з поясненням', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page, 'typical');
  const r = await page.evaluate(async () => {
    const rec = activeExpenses().find(e => e.syncedUpdatedAt || true);
    const id = rec.id; const name = rec.name;
    MockCloud.otherDevice({ table: 'expenses', op: 'harddelete', id }); // інший пристрій видалив назавжди
    rec.amount = rec.amount + 1; rec.updatedAt = new Date().toISOString(); // правка офлайн
    delete rec.serverUpdatedAt; delete rec.serverBase;
    await pushExpenseRecordPilot(rec);
    await new Promise(r => setTimeout(r, 800));
    return { id, inCloud: MockCloud.state.tables.expenses.some(e => e.id === id), local: expenses.some(e => e.id === id), toast: window.__lastPurgedToast || (document.body.textContent.includes('видалено назавжди на іншому пристрої')) };
  });
  expect(r.inCloud).toBe(false);
  expect(r.local).toBe(false);
  expect(r.toast).toBeTruthy();
});
test('625: старий JSON з остаточно видаленим записом на чистому пристрої — запис не повертається, підсумок його називає', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page, 'typical');
  const r = await page.evaluate(async () => {
    const rec = JSON.parse(JSON.stringify(activeExpenses()[0])); const id = rec.id;
    MockCloud.otherDevice({ table: 'expenses', op: 'harddelete', id });
    expenses.splice(expenses.findIndex(e => e.id === id), 1); await saveExpenses(); // чистий пристрій: запису нема, локального журналу видалень нема
    localStorage.removeItem(LS_KEY_PURGED_RECORDS);
    const out = await restoreExpensesFromBackup(JSON.stringify([rec]));
    return { local: expenses.some(e => e.id === id), cloud: MockCloud.state.tables.expenses.some(e => e.id === id), purged: typeof purgedRejectCount === 'function' ? purgedRejectCount() : -1 };
  });
  expect(r.cloud).toBe(false);
  expect(r.local).toBe(false);
  expect(r.purged).toBe(1);
});

test('626 X4: офлайн-запуск без сімейного профілю → після online запис іде в хмару без перевідкриття', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page, 'empty');
  await page.evaluate(async () => {
    clearCloudFamilyId(); // профіль не завантажився при запуску з кешу
    const rec = { id: crypto.randomUUID(), date: '2026-12-15', name: 'Офлайн 123', amount: 123, category: '', subcategory: '', manual: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    expenses.unshift(rec); await saveExpenses();
    window.dispatchEvent(new Event('online')); // мережа повернулась
  });
  await page.waitForFunction(() => MockCloud.state.tables.expenses.some(e => e.note === 'Офлайн 123'), null, { timeout: 15000 });
  expect(await page.evaluate(() => !!cloudFamilyId)).toBe(true);
});
test('626 X4: після 401 на запис черга йде сама, без повернення фокуса', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page, 'empty');
  await page.evaluate(async () => {
    const o = MockCloud.fetch; let n = 0;
    MockCloud.fetch = function (input, init) { const u = typeof input === 'string' ? input : input.url; if (/\/rest\/v1\/expenses/.test(u) && /POST/i.test((init && init.method) || '') && n++ < 1) return Promise.resolve(new Response(JSON.stringify({ message: 'JWT expired' }), { status: 401, headers: { 'Content-Type': 'application/json' } })); return o.apply(this, arguments); };
    document.getElementById('expfielda7').value = 'Після 401'; document.getElementById('f-amount').value = '321';
    await addExpense();
  });
  await page.waitForFunction(() => MockCloud.state.tables.expenses.some(e => e.note === 'Після 401'), null, { timeout: 15000 });
});

test('624 X2: після втраченої відповіді очищення форми й інша витрата → окремий запис (не перезаписує першу)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const first = await failFirstAttempt(page, 'Перша', 111);
  expect(first.cloud.length).toBe(1);
  const r = await page.evaluate(async () => {
    resetExpenseForm(); // користувач очистив форму (або «Видалити чернетку»)
    document.getElementById('expfielda7').value = 'Інша'; document.getElementById('f-amount').value = '77';
    await addExpense(); await new Promise(r => setTimeout(r, 800));
    return { first: MockCloud.state.tables.expenses.filter(e => e.note === 'Перша').length, other: MockCloud.state.tables.expenses.filter(e => e.note === 'Інша').length };
  });
  expect(r.first).toBe(1);
  expect(r.other).toBe(1);
});
