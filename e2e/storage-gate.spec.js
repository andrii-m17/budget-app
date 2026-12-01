// Rev 2.32.454 (OFF-2, клас C): «брама сховища» у WebKit — збій IndexedDB, самовідновлення, порожня база (хмара / копія).
const { test, expect } = require('@playwright/test');
async function ready(page){
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
}
const idbRaw = (page, key) => page.evaluate(async k => { try{ return await idbAdapterGet(k); }catch(e){ return 'ERR'; } }, key);
const IDB_RX = /\/vendor\/idb-/;
const gateOverlay = (page) => page.locator('#mt-load-fail');
async function firstRun(page){
  await page.goto('/index.html?fixture=typical'); await ready(page);
  await page.waitForFunction(async () => !!(await idbAdapterGet('mt-canary')), null, { timeout: 10000 }); // канарка записана після успішного читання
  return { exp: await idbRaw(page, 'budget_expenses_v1'), cats: await idbRaw(page, 'budget_categories_v1') };
}
test('X1/X2: IndexedDB недоступна → екран «Не вдалося відкрити дані», нічого не пишеться; IndexedDB повернулась → екран зникає сам, дані на місці, збережене не змінене', async ({ page }) => {
  test.setTimeout(120000);
  const before = await firstRun(page);
  expect(before.exp.length).toBeGreaterThan(1000);
  await page.route(IDB_RX, r => r.abort());
  await page.goto('/index.html?fixture=typical');
  await expect(gateOverlay(page)).toBeVisible({ timeout: 15000 });
  await expect(gateOverlay(page).locator('h1')).toHaveText('Не вдалося відкрити дані');
  await expect(gateOverlay(page)).toContainText('Ваші дані на місці. Спробуйте ще раз — зазвичай це минає за кілька секунд.');
  await expect(gateOverlay(page).locator('button')).toHaveText(['Спробувати знову']);
  // у пам'яті порожньо, але записати не можна (брама)
  const mem = await page.evaluate(async () => { const r = await saveExpenses(); return { exp: expenses.length, ok: r.success }; });
  expect(mem.exp).toBe(0); expect(mem.ok).toBe(false);
  // IndexedDB повертається посеред сесії
  await page.unroute(IDB_RX);
  await expect(gateOverlay(page)).toHaveCount(0, { timeout: 20000 }); // автоповтор раз на 5 с
  const after = await page.evaluate(() => ({ exp: expenses.length, cats: CATEGORIES.length, seed: CATEGORIES.filter(c => c.seed).length }));
  expect(after.exp).toBeGreaterThan(50); expect(after.seed).toBe(0);
  expect(await idbRaw(page, 'budget_expenses_v1')).toBe(before.exp);
  expect(await idbRaw(page, 'budget_categories_v1')).toBe(before.cats);
});
test('кнопка «Спробувати знову» відкриває дані одразу, коли IndexedDB повернулась', async ({ page }) => {
  test.setTimeout(120000);
  const before = await firstRun(page);
  await page.route(IDB_RX, r => r.abort());
  await page.goto('/index.html?fixture=typical');
  await expect(gateOverlay(page)).toBeVisible({ timeout: 15000 });
  await page.unroute(IDB_RX);
  await gateOverlay(page).getByRole('button', { name: 'Спробувати знову' }).click();
  await expect(gateOverlay(page)).toHaveCount(0, { timeout: 8000 });
  expect(await page.evaluate(() => expenses.length)).toBeGreaterThan(50);
  expect(await idbRaw(page, 'budget_expenses_v1')).toBe(before.exp);
});
async function wipeIdb(page){
  await page.evaluate(async () => { for(const k of Object.keys(storageProtectedKeys())) await idbAdapterRemove(k); await idbAdapterRemove('mt-canary'); });
}
test('X3: порожня база + «мігровано» + сесія Cloud → «Дані на цьому пристрої не знайдено», «Завантажити з хмари» повертає всі домени', async ({ page }) => {
  test.setTimeout(120000);
  const before = await firstRun(page);
  await wipeIdb(page);
  await page.goto('/index.html?fixture=typical');
  await expect(gateOverlay(page).locator('h1')).toHaveText('Дані на цьому пристрої не знайдено', { timeout: 15000 });
  // типові значення не записані: IndexedDB лишається порожньою
    await expect(gateOverlay(page).getByRole('button', { name: 'Завантажити з хмари' })).toBeVisible({ timeout: 12000 }); // з'являється, щойно є сесія Cloud
  await expect(gateOverlay(page).getByRole('button', { name: 'Відновити з копії' })).toBeVisible();
  expect(await idbRaw(page, 'budget_categories_v1') == null).toBe(true);
  await gateOverlay(page).getByRole('button', { name: 'Завантажити з хмари' }).click();
  await expect(gateOverlay(page)).toHaveCount(0, { timeout: 30000 });
  const st = await page.evaluate(() => { const T = window.MockCloud.state.tables, live = t => T[t].filter(r => !r.deleted_at).length; return { exp: expenses.length, cats: CATEGORIES.length, seed: CATEGORIES.filter(c => c.seed).length, srv: { exp: live('expenses'), cats: live('categories'), subs: live('subcategories') }, subs: SUBCATEGORIES.length }; }); // мок після перезавантаження має лише власну фікстуру: порівнюємо з нею
  expect(st.exp).toBe(st.srv.exp); expect(st.exp).toBe(120); expect(st.cats).toBe(st.srv.cats); expect(st.subs).toBe(st.srv.subs); expect(st.seed).toBe(0);
  for(const k of ['budget_expenses_v1', 'budget_categories_v1', 'budget_subcategories_v1', 'mt-canary']) expect(await idbRaw(page, k), k).toBeTruthy();
  expect(JSON.parse(await idbRaw(page, 'budget_expenses_v1')).length).toBe(120);
});
test('порожня база без сесії/з сесією: «Відновити з копії» (файл) повертає дані; брама відкривається, канарка записана', async ({ page }) => {
  test.setTimeout(120000);
  await firstRun(page);
  const backup = await page.evaluate(() => JSON.stringify({ __budgetBackup: true, appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, createdAt: new Date().toISOString(), data: buildBackupPayloadData() }));
  await wipeIdb(page);
  await page.goto('/index.html?fixture=empty');
  await expect(gateOverlay(page).locator('h1')).toHaveText('Дані на цьому пристрої не знайдено', { timeout: 15000 });
  const chooser = page.waitForEvent('filechooser');
  await gateOverlay(page).getByRole('button', { name: 'Відновити з копії' }).click();
  await (await chooser).setFiles({ name: 'копія.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(gateOverlay(page)).toHaveCount(0); // на час підтвердження екран ховається
  await page.locator('[data-rs="yes"]').click();
  await expect(page.locator('.success-toast')).toContainText('Повернуто', { timeout: 15000 });
  expect(await page.evaluate(() => expenses.length)).toBeGreaterThan(50);
  expect(await idbRaw(page, 'mt-canary')).toBeTruthy();
  expect(await page.evaluate(() => storageGateClosed())).toBe(false);
});
test('чистий перший запуск без даних і без хмари — екрана нема (порожньо законно)', async ({ page }) => {
  await page.goto('/index.html?fixture=empty'); await ready(page);
  await expect(gateOverlay(page)).toHaveCount(0);
  expect(await page.evaluate(() => storageGateClosed())).toBe(false);
});
test('квота: переповнене сховище не закриває браму — сталий червоний тост, дані видно, нова витрата йде в хмару', async ({ page }) => {
  test.setTimeout(90000);
  await firstRun(page);
  await page.evaluate(() => { IDBObjectStore.prototype.put = function(){ throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); }; });
  await page.evaluate(() => switchTab('vytraty'));
  await page.fill('#expfielda7', 'Квота-тест');
  await page.fill('#f-amount', '77');
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
  await page.waitForTimeout(400);
  await page.click('.submit-btn.expense');
  await expect(page.locator('.success-toast')).toContainText('На пристрої закінчилось місце для даних — нові зміни зберігаються лише в хмарі', { timeout: 10000 });
  await expect(gateOverlay(page)).toHaveCount(0);
  expect(await page.evaluate(() => storageGateClosed())).toBe(false);
  expect(await page.evaluate(() => expenses.length)).toBeGreaterThan(50); // дані видно
  await expect.poll(() => page.evaluate(() => window.MockCloud.state.tables.expenses.some(r => r.note === 'Квота-тест' || r.name === 'Квота-тест')), { timeout: 20000 }).toBe(true); // синхронізація працює
});
