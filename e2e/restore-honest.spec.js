// RESTORE-HONEST (C, ретест 2.32.561): відновлення з копії рахує лише справді збережені записи й прямо називає незбережені; «Відновити» в Кошику не закриває шторку й не показує успіх, якщо запис не збережено ні на пристрої, ні в хмарі. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { // офлайн моку, як у save-terms.spec (запити авторизації не рвемо); сховище витрат відмовляє за прапорцем
    const orig = window.MockCloud.fetch; window.__offline = false; window.__quota = false;
    window.MockCloud.fetch = function(){ const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if(window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('offline')); return orig.apply(window.MockCloud, a); };
    const se = saveExpenses;
    saveExpenses = function(){ return window.__quota ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : se(); };
  });
}
const toasts = (page) => page.evaluate(() => { const h = document.getElementById('success-toast-host'); return h ? h.textContent : ''; });
const storedExp = (page, id) => page.evaluate(async (i) => { const raw = isDomainMigrated('expenses') ? await idbAdapterGet(LS_KEY_EXP) : localStorage.getItem(LS_KEY_EXP); const r = JSON.parse(raw || '[]').find(x => x.id === i); return r ? { deleted: !!r.deletedAt } : null; }, id);

test('копія з витратою, доходом і боргом: сховище витрат відмовляє офлайн — «Повернуто 2», витрата названа незбереженою; повтор із тим самим файлом додає її без дублів', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  // Копія: по одному новому запису кожного типу (нові id, яких немає ні тут, ні в хмарі)
  const ids = await page.evaluate(() => {
    const d = buildBackupPayloadData();
    const e = Object.assign({}, expenses.find(x => !x.deletedAt)), i = Object.assign({}, incomes.find(x => !x.deletedAt)), b = Object.assign({}, debts.find(x => !x.deletedAt));
    e.id = crypto.randomUUID(); e.name = 'Тест Копія'; i.id = crypto.randomUUID(); b.id = crypto.randomUUID(); b.month = '2031-01';
    d[LS_KEY_EXP] = JSON.stringify([e]); d[LS_KEY_INC] = JSON.stringify([i]); d[LS_KEY_DEBT] = JSON.stringify([b]);
    window.__bk = d;
    return { e: e.id, i: i.id, b: b.id };
  });
  await page.evaluate(() => { window.__quota = true; window.__offline = true; });
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня, 09:00' }));
  const t1 = await toasts(page);
  expect(t1, 'підсумок рахує лише збережені').toContain('Повернуто 2 з 3 записів');
  expect(t1).not.toContain('Повернуто 3');
  expect(t1, 'незбережене названо прямо').toMatch(/Не збережено 1 запис/);
  expect(t1).toContain('витрати — 1');
  expect(await storedExp(page, ids.e), 'витрати немає в сховищі').toBeNull();
  expect(await page.evaluate(() => document.getElementById('backup-status').textContent), 'статус у «Сервісі» теж каже про незбережене').toMatch(/Не збережено 1 запис/);
  // Сховище запрацювало, мережа є: той самий файл додає відсутню витрату, без дублів
  await page.evaluate(() => { window.__quota = false; window.__offline = false; });
  await page.waitForTimeout(1500);
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня, 09:00' }));
  expect(await page.evaluate((x) => [expenses.filter(r => r.id === x.e).length, incomes.filter(r => r.id === x.i).length, debts.filter(r => r.id === x.b).length], ids)).toEqual([1, 1, 1]);
  expect(await storedExp(page, ids.e)).toEqual({ deleted: false });
  expect(await page.evaluate(() => document.getElementById('backup-status').textContent)).not.toMatch(/Не збережено/);
});

test('Кошик: «Відновити» витрату, коли сховище відмовляє офлайн — шторка відкрита, без «Запис відновлено», запис лишається видаленим; повтор відновлює', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const id = await page.evaluate(async () => {
    const e = expenses.find(x => !x.deletedAt && x.serverBase && x.serverUpdatedAt);
    const n = new Date().toISOString(); e.deletedAt = n; e.updatedAt = n; await saveExpenses(); await pushExpenseRecordPilot(e, { suppressPull: true });
    return e.id;
  });
  await page.evaluate(() => openTrashScreen()); await page.waitForTimeout(600);
  const key = await page.evaluate((i) => buildTrashItems(trashStateNow()).find(x => x.id === i).key, id);
  await page.evaluate((k) => openTrashDetail(k), key); await page.waitForTimeout(600);
  await page.evaluate(() => { window.__quota = true; window.__offline = true; });
  await page.evaluate(() => Promise.all([restoreTrashFromDetail(), restoreTrashFromDetail()])); // подвійний натиск під час очікування хмари
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getElementById('trash-detail-drawer').classList.contains('open')), 'шторка лишається відкритою').toBe(true);
  const t = await toasts(page);
  expect(t).not.toContain('Запис відновлено');
  expect(t).toContain('Не вдалося відновити');
  expect(t, 'другий натиск не дає хибного «не знайдено»').not.toContain('не знайдено');
  expect(await page.evaluate((i) => !!expenses.find(x => x.id === i).deletedAt, id), 'у пам\'яті запис лишився видаленим').toBe(true);
  expect(await storedExp(page, id)).toEqual({ deleted: true });
  expect(await page.evaluate((i) => !!window.MockCloud.state.tables.expenses.find(x => x.id === i).deleted_at, id)).toBe(true);
  // Повтор, коли сховище запрацювало
  await page.evaluate(() => { window.__quota = false; window.__offline = false; });
  await page.evaluate(() => restoreTrashFromDetail());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.getElementById('trash-detail-drawer').classList.contains('open'))).toBe(false);
  expect(await toasts(page)).toContain('Запис відновлено');
  expect(await storedExp(page, id)).toEqual({ deleted: false });
});

test('Кошик: сховище відмовляє, але мережа є — запис дійшов у хмару, тож відновлення вдале', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const id = await page.evaluate(async () => {
    const e = expenses.find(x => !x.deletedAt && x.serverBase && x.serverUpdatedAt);
    const n = new Date().toISOString(); e.deletedAt = n; e.updatedAt = n; await saveExpenses(); await pushExpenseRecordPilot(e, { suppressPull: true });
    return e.id;
  });
  await page.evaluate(() => openTrashScreen()); await page.waitForTimeout(600);
  const key = await page.evaluate((i) => buildTrashItems(trashStateNow()).find(x => x.id === i).key, id);
  await page.evaluate((k) => openTrashDetail(k), key); await page.waitForTimeout(600);
  await page.evaluate(() => { window.__quota = true; });
  await page.evaluate(() => restoreTrashFromDetail());
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.getElementById('trash-detail-drawer').classList.contains('open'))).toBe(false);
  expect(await toasts(page)).toContain('Запис відновлено');
  expect(await page.evaluate((i) => window.MockCloud.state.tables.expenses.find(x => x.id === i).deleted_at, id)).toBeNull();
});
