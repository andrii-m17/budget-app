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
  // TEST-HEAL-2: кожен GET без мережі повторюється з паузами 1/2/4 с, а з 2.32.625 перед кожною таблицею є ще читання реєстру очищених (≈ 2 хв реального часу) — паузи проходимо тестовим годинником
  await page.evaluate(() => { window.__syncDone = false; syncAllPilotManual().finally(() => { window.__syncDone = true; }); });
  await expect.poll(async () => { await page.clock.runFor(5000); return page.evaluate(() => window.__syncDone); }, { timeout: 90000, intervals: [50] }).toBe(true);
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

test('609 X7: збій залишку відкочує термін (локально й у хмарі), «Збережено» немає; повторне «Зберегти» записує обидва', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page);
  const r0 = await page.evaluate(async () => {
    switchTab('accounting'); switchAccountingTab('installments');
    const m = selectedMonth; const now = new Date().toISOString();
    installmentAccounts.length = 0;
    const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 28, firstMonth: m, startDate: m + '-01', createdAt: now, updatedAt: now };
    installmentAccounts.push(acc);
    debts.length = 0; debts.push({ id: crypto.randomUUID(), name: 'Проба ОЧ', kind: 'installment', month: m, balance: 9800, createdAt: now, updatedAt: now, accountId: acc.cloudId });
    populateMonths(); renderAll(); openInstallmentEditor(0);
    return { m };
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    document.getElementById('idd-term').value = '15'; document.getElementById('idd-balance').value = '8 200';
    window.__sd = saveDebts; saveDebts = function () { return Promise.resolve({ success: false, error: 'QuotaExceededError' }); };
    const orig = window.MockCloud.fetch; window.__offlineDebts = true;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (window.__offlineDebts && /\/rest\/v1\/debts/.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
  });
  await page.evaluate(() => saveInstallmentDrawer());
  await page.waitForTimeout(1500);
  const r1 = await page.evaluate(() => ({ term: installmentAccounts[0].termMonths, toast: (document.getElementById('success-toast-host') || { textContent: '' }).textContent, open: !!document.querySelector('#installment-drawer.open, #installment-drawer.show') }));
  expect(r1.term, 'термін відкочено локально').toBe(12);
  expect(r1.toast).not.toMatch(/Збережено/); expect(r1.toast).toMatch(/Не збережено/);
  await page.evaluate(() => { saveDebts = window.__sd; window.__offlineDebts = false; });
  await page.evaluate(() => saveInstallmentDrawer());
  await page.waitForTimeout(1500);
  const r2 = await page.evaluate(() => ({ term: installmentAccounts[0].termMonths, bal: debts.find(d => d.name === 'Проба ОЧ' && !d.deletedAt).balance }));
  expect(r2.term).toBe(15); expect(r2.bal).toBe(8200);
});

async function trashSeed(page) {
  return page.evaluate(() => {
    const now = new Date().toISOString(), del = new Date(Date.now() - 3600000).toISOString();
    const mk = (n, amt) => ({ id: crypto.randomUUID(), name: n, amount: amt, date: kyivTodayISO(), category: '', subcategory: '', createdAt: now, updatedAt: del, deletedAt: del, syncedUpdatedAt: del });
    const a = mk('Кошик А', 101), b = mk('Кошик Б', 202);
    expenses.push(a, b);
    const keys = buildTrashItems(trashStateNow()).filter(i => i.id === a.id || i.id === b.id).map(i => i.key);
    return { a: a.id, b: b.id, keys };
  });
}

test('610 X6a: місячний запис — збій і сховища, і хмари → «не збережено», запис лишається в Кошику', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const now = new Date().toISOString(), del = new Date(Date.now() - 3600000).toISOString(), m = selectedMonth;
    const rec = { id: crypto.randomUUID(), name: 'Проба карта', kind: 'card', month: m, balance: 500, createdAt: now, updatedAt: del, deletedAt: del, syncedUpdatedAt: del };
    debts.push(rec);
    const orig = window.MockCloud.fetch; window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (/\/rest\/v1\/debts/.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
    saveDebts = function () { return Promise.resolve({ success: false, error: 'QuotaExceededError' }); };
    const res = await restoreTrashMonthRecord(rec.id);
    return { res, deleted: !!rec.deletedAt };
  });
  expect(r.res.success).toBe(false); expect(r.deleted).toBe(true);
});

test('610 X6b: категорія — збій запису → не «відновлено», категорія лишається видаленою', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const c = CATEGORIES.find(x => x.active && !x.deletedAt && !CATEGORIES.some(o => o !== x && nameUniqKey(o.name) === nameUniqKey(x.name))); const name = c.name;
    c.active = false; c.updatedAt = new Date().toISOString();
    saveCategoriesLocal = function () { return Promise.resolve({ success: false, error: 'QuotaExceededError' }); };
    const res = await restoreCategory(name);
    return { res, active: CATEGORIES.find(x => x.name === name).active };
  });
  expect(r.res.success).toBe(false); expect(r.active).toBe(false);
});

test('610 X6c: друга «Відновити» за повільного збереження стає в чергу й виконується', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const s = await trashSeed(page);
  const r = await page.evaluate(async (s) => {
    reconcileTrash = async () => ({ removed: [] });
    const se = saveExpenses; saveExpenses = function () { return new Promise(r => setTimeout(() => r(se()), 1200)); };
    const p1 = restoreTrashItem(s.keys[0]); await new Promise(r => setTimeout(r, 100)); const p2 = restoreTrashItem(s.keys[1]);
    await p1; await p2; await new Promise(r => setTimeout(r, 2500));
    saveExpenses = se;
    return { a: !expenses.find(e => e.id === s.a).deletedAt, b: !expenses.find(e => e.id === s.b).deletedAt };
  }, s);
  expect(r.a).toBe(true); expect(r.b, 'другий запис не пропущено мовчки').toBe(true);
});

test('610 X6d: після пізнього успіху Кошик не пропонує повторити (картка запису закривається)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(() => {
    const now = new Date().toISOString(), del = new Date(Date.now() - 3600000).toISOString();
    const rec = { id: crypto.randomUUID(), name: 'Кошик Д', amount: 55, date: kyivTodayISO(), category: '', subcategory: '', createdAt: now, updatedAt: del, deletedAt: del, syncedUpdatedAt: del };
    expenses.push(rec);
    const key = buildTrashItems(trashStateNow()).find(i => i.id === rec.id).key;
    openTrashDetail(key); const opened = trashDetailKey;
    delete rec.deletedAt; // запис «повернувся» пізнім push
    trashRefreshAfterLate();
    return { opened, key: trashDetailKey };
  });
  expect(r.opened).toBeTruthy();
  expect(r.key).toBeFalsy();
});

test('611 X5: експорт → «Файл копії підготовлено — перевірте «Завантаження»», без «збережено»; дата нагадування лише після «Файл є»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(() => { window.__rec = 0; const o = recordBackupDate; recordBackupDate = function () { window.__rec++; return o.apply(this, arguments); }; });
  await page.evaluate(() => exportBackup());
  const s1 = await status(page);
  expect(s1).toContain('Файл копії підготовлено — перевірте «Завантаження»'); expect(s1).not.toMatch(/збережено/i); expect(s1).toContain('Файл є');
  expect(await page.evaluate(() => window.__rec), 'дату не оновлено до підтвердження').toBe(0);
  await page.evaluate(() => { document.querySelector('#backup-status button').click(); });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__rec)).toBe(1);
  expect(await status(page)).not.toContain('Файл є');
});

test('611 X5b: «Не треба» на відновленні з файла прибирає «Читаю файл…»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const json = await page.evaluate(() => JSON.stringify({ __budgetBackup: true, createdAt: new Date().toISOString(), appVersion: 'x', data: buildBackupPayloadData() }));
  await page.setInputFiles('#restore-backup-file', { name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await page.waitForSelector('#rs-pane [data-rs="no"]', { timeout: 10000 });
  expect(await status(page)).toContain('Читаю файл');
  await page.click('#rs-pane [data-rs="no"]');
  await page.waitForTimeout(300);
  expect(await status(page)).not.toContain('Читаю файл');
});

test('605b: частковий підсумок тримає ознаку й файл; «Повторити» добирає відсутнє; перезапуск між ними — «Повторити» доступне', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page);
  const eid = await page.evaluate(() => {
    const d = buildBackupPayloadData(); const e = Object.assign({}, expenses.find(x => !x.deletedAt));
    e.id = crypto.randomUUID(); e.name = 'Тест Копія'; d[LS_KEY_EXP] = JSON.stringify([e]); window.__bk = d;
    const orig = window.MockCloud.fetch; window.__offline = true; window.__quota = true;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
    const se = saveExpenses; saveExpenses = function () { return window.__quota ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : se(); };
    return e.id;
  });
  await page.evaluate(() => performRestore(window.__bk, { source: 'file', label: 'до 1 січня' }));
  const pend = await page.evaluate(() => JSON.parse(localStorage.getItem('budget_restore_pending_v1') || 'null'));
  expect(pend, 'ознака лишилась').toBeTruthy(); expect(pend.notSaved).toBe(1);
  const s1 = await status(page);
  expect(s1).toMatch(/Не збережено 1/); expect(s1).toContain('Повторити'); expect(s1).toContain('Скасувати');
  await page.reload();
  await page.waitForFunction(() => window.MockCloud && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => renderBackupStatus());
  expect(await status(page), 'після перезапуску «Повторити» доступне').toContain('Повторити');
  await page.evaluate(() => restoreContinue());
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => localStorage.getItem('budget_restore_pending_v1')), 'ознаку знято після повного успіху').toBeNull();
  expect(await page.evaluate((i) => expenses.filter(e => e.id === i).length, eid), 'витрата є й одна').toBe(1);
});

test('610b: невдале відновлення категорії відкочується і в сховищі (після перезапуску підкатегорії не активні)', async ({ page }) => {
  test.setTimeout(180000);
  await boot(page);
  const name = await page.evaluate(async () => {
    const c = CATEGORIES.find(x => x.active && !x.deletedAt && SUBCATEGORIES.some(s => s.category === x.name && s.active) && !CATEGORIES.some(o => o !== x && nameUniqKey(o.name) === nameUniqKey(x.name)));
    const now = new Date().toISOString();
    c.active = false; c.updatedAt = now;
    SUBCATEGORIES.forEach(s => { if (s.category === c.name && s.active) { s.active = false; s.deactivatedVia = 'category'; s.updatedAt = now; } });
    await saveCategories(); await saveSubcategories();
    window.__sc = saveCategoriesLocal; let n = 0; // Rev 2.32.673: відновлення пише лише *Local, збій першого запису категорій
    saveCategoriesLocal = function () { return n++ === 0 ? Promise.resolve({ success: false, error: 'QuotaExceededError' }) : window.__sc(); };
    const res = await restoreCategory(c.name);
    const raw = isDomainMigrated('subcategories') ? await idbAdapterGet(LS_KEY_SUBCATEGORIES) : localStorage.getItem(LS_KEY_SUBCATEGORIES);
    return { ok: res.success, subs: JSON.parse(raw || '[]').filter(s => s.category === c.name && s.active).length };
  });
  expect(name.ok).toBe(false);
  const act = { subs: name.subs };
  expect(act.subs, 'підкатегорії не лишились активними в сховищі').toBe(0);
});
