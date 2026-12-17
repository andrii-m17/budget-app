// Rev 2.32.622 (BACKUP-FROM-STORE): копія — знімок записаного на пристрої. Лише мок.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture){
  await installClock(page);
  await page.goto('/index.html?fixture=' + (fixture || 'typical'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
}
// перехоплюємо файл: downloadBackupBlob викликається з даними
async function capture(page){
  await page.evaluate(() => { window.__cap = null; const o = downloadBackupBlob; window.downloadBackupBlob = function (name, data) { window.__cap = { name, data: data || null }; }; });
}
test('X1: невдале збереження ліміту картки → копія містить старий ліміт', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await capture(page);
  const r = await page.evaluate(async () => {
    const b = bankAccounts.find(x => !x.deletedAt); const old = b.creditLimit;
    window.__realSet = idbAdapterSet;
    b.creditLimit = 987654; // зміна лише в пам'яті
    idbAdapterSet = async function () { throw new Error('QuotaExceededError'); };
    const res = await saveBankAccountsLocal();
    idbAdapterSet = window.__realSet;
    await exportBackup();
    const list = JSON.parse(window.__cap.data[LS_KEY_BANKS]);
    return { saved: res.success, old, inFile: list.find(x => x.id === b.id || x.name === b.name).creditLimit };
  });
  expect(r.saved).toBe(false);
  expect(r.inFile).toBe(r.old);
  expect(r.inFile).not.toBe(987654);
});
test('X3: відмова читання сховища → файла немає, є пояснення', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await capture(page);
  const r = await page.evaluate(async () => {
    idbAdapterGet = async function () { throw new Error('сховище недоступне'); };
    await exportBackup();
    return { cap: window.__cap, st: document.getElementById('backup-status').textContent };
  });
  expect(r.cap).toBeNull();
  expect(r.st).toMatch(/Не вдалося створити копію: .*Файл не створено/);
});
test('X2: звичайні дані — копія зі сховища збігається з копією з пам\'яті (кругова перевірка)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const fromStore = await buildBackupPayloadDataFromStore(); const fromMem = buildBackupPayloadData();
    const out = {};
    for (const k of Object.keys(fromMem)) { out[k] = k in fromStore ? (JSON.stringify(JSON.parse(fromStore[k])) === JSON.stringify(JSON.parse(fromMem[k]))) : 'немає у сховищі'; }
    return out;
  });
  for (const [k, v] of Object.entries(r)) { if (k === 'budget_schema_version') continue; expect(v, k).toBe(true); }
});
test('X4: 3 000+ витрат — копія зі сховища не повільніша ніж удвічі (з запасом 50 мс)', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const base = activeExpenses()[0];
    for (let i = 0; i < 3200; i++) expenses.push(Object.assign({}, base, { id: crypto.randomUUID(), name: 'Масова ' + i }));
    await saveExpenses();
    let t0 = performance.now(); for (let i = 0; i < 3; i++) JSON.stringify(buildBackupPayloadData()); const mem = (performance.now() - t0) / 3;
    t0 = performance.now(); for (let i = 0; i < 3; i++) await buildBackupPayloadDataFromStore(); const store = (performance.now() - t0) / 3;
    return { mem, store };
  });
  expect(r.store).toBeLessThan(r.mem * 2 + 50);
});

test('Safari-жест: читання 800 мс → автозавантаження немає, кнопка «Файл готовий · Завантажити», торкання створює файл', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await capture(page);
  await page.evaluate(() => { const o = idbAdapterGet; idbAdapterGet = async function () { await new Promise(r => setTimeout(r, 80)); return o.apply(this, arguments); }; });
  await page.evaluate(() => exportBackup());
  expect(await page.evaluate(() => window.__cap)).toBeNull();
  await expect(page.locator('#backup-ready-dl')).toHaveCount(1);
  await page.evaluate(() => document.getElementById('backup-ready-dl').click());
  expect(await page.evaluate(() => window.__cap && window.__cap.name)).toMatch(/^MoneyTree-бекап-/);
  expect(await page.evaluate(() => document.getElementById('backup-status').textContent)).toContain('Файл копії підготовлено');
});
test('швидке читання (≤ 500 мс): завантаження одразу, без кнопки', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await capture(page);
  await page.evaluate(() => exportBackup());
  expect(await page.evaluate(() => window.__cap && window.__cap.name)).toMatch(/^MoneyTree-бекап-/);
  await expect(page.locator('#backup-ready-dl')).toHaveCount(0);
});
test('розділ у пам\'яті є, у сховищі немає → файла немає, пояснення з назвою розділу', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await capture(page);
  const r = await page.evaluate(async () => {
    const o = idbAdapterGet; idbAdapterGet = async function (k) { return k === LS_KEY_BANKS ? null : o.apply(this, arguments); };
    await exportBackup();
    return { cap: window.__cap, st: document.getElementById('backup-status').textContent, hasBanks: bankAccounts.length > 0 };
  });
  expect(r.hasBanks).toBe(true);
  expect(r.cap).toBeNull();
  expect(r.st).toMatch(/Не вдалося створити копію: розділ «картки» не записаний на пристрій\. Файл не створено, дані не змінено\./);
});
