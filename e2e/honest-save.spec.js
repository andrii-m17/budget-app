// HONEST-SAVE (C, 2.32.605–611): повідомлення про успіх лише за справжнім результатом.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
}
const status = (page) => page.evaluate(() => document.getElementById('backup-status').innerText);

test('605 X2: перерване відновлення → «Відновлення не завершено · Продовжити»; продовження добирає відсутнє без дублів', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const id = await page.evaluate(() => {
    const d = buildBackupPayloadData(); const e = Object.assign({}, expenses.find(x => !x.deletedAt));
    e.id = crypto.randomUUID(); e.name = 'Тест Копія'; d[LS_KEY_EXP] = JSON.stringify([e]); window.__bk = d; window.__origApply = applyBackupData;
    applyBackupData = async function () { throw new Error('перервано'); };
    return e.id;
  });
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня' }));
  await page.evaluate(() => renderBackupStatus());
  expect(await page.evaluate(() => !!localStorage.getItem('budget_restore_pending_v1')), 'ознака лишилась').toBe(true);
  const s1 = await status(page);
  expect(s1).toContain('Відновлення не завершено'); expect(s1).toContain('Продовжити'); expect(s1).not.toContain('Дані повернуто');
  await page.evaluate(() => { applyBackupData = window.__origApply; });
  await page.evaluate(() => restoreContinue());
  expect(await page.evaluate(() => localStorage.getItem('budget_restore_pending_v1')), 'ознаку знято після кінця').toBeNull();
  expect(await page.evaluate((i) => expenses.filter(e => e.id === i).length, id), 'витрата є й одна').toBe(1);
  await page.evaluate(() => restoreContinue());
  expect(await page.evaluate((i) => expenses.filter(e => e.id === i).length, id), 'без дублів').toBe(1);
});

test('605 X4: підсумок — «На пристрої» і «У хмарі» окремо; офлайн у хмарі 0, після синхронізації рядок оновлюється', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(() => {
    const orig = window.MockCloud.fetch; window.__offline = false;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
    const d = buildBackupPayloadData(); const e = Object.assign({}, expenses.find(x => !x.deletedAt));
    e.id = crypto.randomUUID(); e.name = 'Тест Копія'; d[LS_KEY_EXP] = JSON.stringify([e]); window.__bk = d; window.__offline = true;
  });
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня' }));
  await page.evaluate(() => renderBackupStatus());
  const s1 = await status(page);
  expect(s1).toMatch(/На пристрої: 1 запис/); expect(s1).toMatch(/У хмарі: 0 із 1/);
  await page.evaluate(async () => { window.__offline = false; await pushExpensesBatched(expenses.filter(e => e.syncedUpdatedAt !== e.updatedAt)); await renderBackupStatus(); });
  expect(await status(page)).toMatch(/У хмарі: 1 із 1/);
});

test('606 X3: невдалий відкат не затирає справну копію; після успіху лишається остання', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const st = abStore(); for (const m of await st.list()) await st.del(m.id);
    const good = await abBeforeRestore(st, new Date(Date.now() - 86400000), 'file', 'до 1 січня');
    window.__orig = applyBackupData; applyBackupData = async function () { throw new Error('обірвано'); };
    await performRestore(JSON.parse(await st.get(good.id)), { source: 'undo' });
    const afterFail = (await st.list()).map(m => m.id);
    applyBackupData = window.__orig;
    return { good: good.id, afterFail };
  });
  expect(r.afterFail, 'справна копія на місці, нова проміжна прибрана').toEqual([r.good]);
});

test('606 X3b: завелика копія — попередження ДО старту; «Не треба» нічого не змінює і не видаляє стару копію', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const st = abStore(); for (const m of await st.list()) await st.del(m.id);
    const good = await abBeforeRestore(st, new Date(Date.now() - 86400000), 'file', 'до 1 січня');
    window.__tb = abTooBig; abTooBig = () => true; window.__applied = false; const oa = applyBackupData; applyBackupData = async function () { window.__applied = true; return oa.apply(this, arguments); };
    const p = performRestore(buildBackupPayloadData(), { source: 'file', label: 'x' });
    await new Promise(r => setTimeout(r, 400));
    const dlg = document.getElementById('rs-pane').innerText;
    document.querySelector('#rs-pane [data-rs="no"]').click();
    await p;
    return { dlg, applied: window.__applied, left: (await st.list()).map(m => m.id), good: good.id, pend: localStorage.getItem('budget_restore_pending_v1') };
  });
  expect(r.dlg).toContain('Відкат буде лише з файла'); expect(r.applied).toBe(false); expect(r.left).toEqual([r.good]); expect(r.pend).toBeNull();
});

test('607 X8: «Очистити дані» прибирає чергу «Повторити», підпис повтору й чернетку; після повернення мережі в хмару нічого не йде', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(() => {
    ADD_EXPENSE_PENDING.push({ id: crypto.randomUUID(), name: 'Черга', amount: 737, date: kyivTodayISO(), category: '', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    ADD_EXPENSE_RETRY.sig = 'x'; ADD_EXPENSE_RETRY.id = 'y'; ADD_EXPENSE_RETRY.at = Date.now();
    localStorage.setItem(LS_KEY_DRAFT, JSON.stringify({ name: 'Чернетка', amount: '838', savedAt: Date.now() }));
    clearAllData();
  });
  await page.click('#app-modal-confirm-btn');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ q: ADD_EXPENSE_PENDING.length, sig: ADD_EXPENSE_RETRY.sig, draft: localStorage.getItem(LS_KEY_DRAFT) }));
  expect(r.q).toBe(0); expect(r.sig).toBe(''); expect(r.draft).toBeNull();
  const calls = await page.evaluate(async () => { const before = expenses.length; await retryPendingExpenses(); return { before, after: expenses.length }; });
  expect(calls.after, 'повтор нічого не повертає').toBe(calls.before);
});

async function breakTables(page, re) {
  await page.evaluate((src) => {
    const orig = window.MockCloud.fetch; window.__brk = new RegExp(src);
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (window.__brk && !/\/auth\/v1\//.test(url) && window.__brk.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
  }, re);
}
const syncTexts = (page) => page.evaluate(() => ({ title: document.getElementById('sync-card-title').textContent, sub: document.getElementById('sync-all-status').textContent, btn: document.getElementById('sync-all-btn').textContent }));

test('608 X1: повна невдача → без «Дані синхронізовано», кнопка «Повторити»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await breakTables(page, '/rest/v1/');
  await page.evaluate(() => syncAllPilotManual());
  await page.waitForTimeout(1500);
  const t = await syncTexts(page);
  expect(t.title).not.toContain('Дані синхронізовано'); expect(t.title).toMatch(/Не вдалося/); expect(t.sub).toMatch(/Не вдалося синхронізувати/); expect(t.btn).toBe('Повторити');
});

test('608 X1b: часткова невдача (лише витрати) → «Не все отримано», без «змін немає»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await breakTables(page, '/rest/v1/expenses');
  await page.evaluate(() => syncAllPilotManual());
  await page.waitForTimeout(1500);
  const t = await syncTexts(page);
  expect(t.title).toBe('Не все отримано'); expect(t.sub).toContain('Не все отримано'); expect(t.sub).toContain('витрати'); expect(t.sub).not.toMatch(/змін немає/); expect(t.btn).toBe('Повторити');
  await page.evaluate(() => { window.__brk = null; });
  await page.evaluate(() => syncAllPilotManual());
  await page.waitForFunction(() => document.getElementById('sync-card-title').textContent === 'Дані синхронізовано', null, { timeout: 15000 });
  const t2 = await syncTexts(page);
  expect(t2.title).toBe('Дані синхронізовано'); expect(t2.btn).toBe('Оновити');
});
