// Rev 2.32.675+ (DATA-EDGE-1): цілісність даних. Лише мок, нічого в живу базу.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(800);
}
test('П3: A повільний, B швидкий → діалог відновлення лише для B (назва й дата копії B)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const delays = []; const RealFR = window.FileReader;
    window.FileReader = function(){ const fr = new RealFR(); const orig = fr.readAsText.bind(fr);
      fr.readAsText = function(f){ const d = f.name.indexOf('A') === 0 ? 300 : 10; setTimeout(() => orig(f), d); }; return fr; };
    const shown = []; window.rsConfirm = function(t, b){ shown.push(b); };
    const mk = (name, createdAt) => { const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify({ __budgetBackup: true, schemaVersion: SCHEMA_VERSION, createdAt: createdAt, data: { budget_expenses_v1: '[]' } })], name, { type: 'application/json' })); return dt.files; };
    const input = document.getElementById('restore-backup-file');
    input.files = mk('A-стара.json', '2026-01-05T10:00:00.000Z'); handleRestoreBackupFile({ target: input });
    input.files = mk('B-нова.json', '2026-03-07T10:00:00.000Z'); handleRestoreBackupFile({ target: input });
    await new Promise(r => setTimeout(r, 900));
    return shown;
  });
  expect(r.length).toBe(1);
  expect(r[0]).toContain('B-нова.json'); expect(r[0]).toContain('копія від'); expect(r[0]).not.toContain('A-стара');
});

// ---- П4 (Rev 2.32.676): «Історія», потім повний файл того ж місяця ----
async function importBook(page, sheets){
  return page.evaluate(async (sheets) => {
    await loadExcelLibrary(); window.askImportNewAccounts = async () => 'add';
    const wb = XLSX.utils.book_new();
    for(const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const input = document.getElementById('import-file'); const dt = new DataTransfer(); dt.items.add(new File([buf], 'тест.xlsx', { type: 'application/octet-stream' })); input.files = dt.files;
    const st = document.getElementById('import-status'); st.textContent = '';
    handleImportFile({ target: input });
    for(let i = 0; i < 100 && !/Готово|Імпорт не завершено|Помилка/.test(st.textContent); i++) await new Promise(r => setTimeout(r, 100));
    return st.textContent;
  }, sheets);
}
const HIST_HEAD = [['Історія'], ['Місяць']];
const histRow = (month, cells) => { const r = [month]; for (const [i, v] of Object.entries(cells)) r[+i] = v; return r; };
const FIN_OK = [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк'], [null, 'ОЧ-тест', null, null, null, 1000, 24000, null, 4100]];
const liveSum = (page) => page.evaluate(() => debts.filter(d => d.kind === 'installment' && d.month === '2026-11' && !d.deletedAt).reduce((s, d) => s + d.balance, 0));
test('П4: «Історія», потім повний файл → сума місяця 4100, а не 8200; підсумок названо, сумарний запис у Кошику', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await importBook(page, { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })] });
  expect(await liveSum(page)).toBe(4100);
  const t = await importBook(page, { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })], 'Фінанси': FIN_OK });
  expect(t).toMatch(/Підсумки за .* замінено детальними записами/);
  expect(await liveSum(page)).toBe(4100);
  const lump = await page.evaluate(() => debts.filter(d => d.name === EXCEL_INSTALLMENT_LUMP_COLUMN.name && d.month === '2026-11').map(d => !!d.deletedAt));
  expect(lump).toEqual([true]);
});
test('П4: сумарний запис змінювали вручну → лишається, у підсумку «лишено: їх змінювали вручну»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await importBook(page, { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })] });
  await page.evaluate(() => { const d = debts.find(x => x.name === EXCEL_INSTALLMENT_LUMP_COLUMN.name && x.month === '2026-11'); d.updatedAt = new Date(Date.parse(d.createdAt) + 60000).toISOString(); });
  const t = await importBook(page, { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })], 'Фінанси': FIN_OK });
  expect(t).toMatch(/лишено: їх змінювали вручну/);
  expect(await page.evaluate(() => debts.some(d => d.name === EXCEL_INSTALLMENT_LUMP_COLUMN.name && d.month === '2026-11' && !d.deletedAt))).toBe(true);
});

// ---- П5 (Rev 2.32.677): «Очистити дані» скидає й форму, і тост «Повторити» ----
test('П5: чернетка + невдала дія → «Очистити дані» → форма порожня, тоста «Повторити» немає (без перезапуску)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(() => {
    switchTab('vytraty');
    document.getElementById('expfielda7').value = 'Чернетка'; document.getElementById('f-amount').value = '838';
    ADD_EXPENSE_PENDING.push({ id: crypto.randomUUID(), name: 'Черга', amount: 737, date: kyivTodayISO(), category: '', subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    expensePendingNotice();
  });
  await page.waitForFunction(() => /Повторити/.test(document.body.innerText), null, { timeout: 5000 });
  await page.evaluate(() => { clearAllData(); });
  await page.click('#app-modal-confirm-btn');
  await page.waitForTimeout(1800);
  const r = await page.evaluate(() => ({ name: document.getElementById('expfielda7').value, amount: document.getElementById('f-amount').value, retry: /Повторити/.test(document.body.innerText) && !!document.querySelector('.success-toast:not(.leaving)') && /Повторити/.test((document.querySelector('.success-toast:not(.leaving)') || {}).innerText || '') }));
  expect(r.name).toBe(''); expect(r.amount).toBe(''); expect(r.retry).toBe(false);
});

// ---- П6 (Rev 2.32.678): пристрій офлайн > 85 днів ----
async function staleCase(page, daysAgo, unsent){
  return page.evaluate(async ({ daysAgo, unsent }) => {
    const e = { id: generateUUID(), name: 'давній', amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', syncedUpdatedAt: '2026-11-01T08:00:00.000Z' };
    if (unsent) e.updatedAt = '2026-11-02T08:00:00.000Z';
    expenses.push(e); await saveExpenses();
    syncSeenState = loadSyncSeen(cloudFamilyId); syncSeenState.lastFullAt = Date.now() - daysAgo * 86400000;
    const srvRows = expenses.filter(x => x.id !== e.id).map(x => ({ id: x.id, updated_at: x.updatedAt, deleted_at: null }));
    srvRows.push({ id: generateUUID(), updated_at: e.updatedAt, deleted_at: null }); // 2.32.699: з порожньою серверною таблицею нічого не прибирається
    const fx = await applyFullReconcileEffects('expenses', srvRows, Date.now() + 1000);
    return { stays: expenses.some(x => x.id === e.id), removed: fx.removed, dirty: fx.dirty, redo: !e.syncedUpdatedAt };
  }, { daysAgo, unsent });
}
test('П6: остання звірка 86 днів тому → чистий запис без серверного рядка прибрано, на повторну відправку не йде', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await staleCase(page, 86, false);
  expect(r.stays).toBe(false); expect(r.removed).toBe(1); expect(r.dirty).toBe(0);
});
test('П6: остання звірка 30 днів тому → запис лишається й іде на повторну відправку (як раніше)', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await staleCase(page, 30, false);
  expect(r.stays).toBe(true); expect(r.removed).toBe(0); expect(r.dirty).toBe(1);
});
test('П6: 86 днів, але є невідправлена зміна → запис лишається й відправляється', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await staleCase(page, 86, true);
  expect(r.stays).toBe(true); expect(r.removed).toBe(0); expect(r.dirty).toBe(1);
});
test('П6: невідомо, коли була остання звірка (0) → правило не діє', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await staleCase(page, 0, false); // lastFullAt = зараз → не застаріло
  expect(r.stays).toBe(true);
  const z = await page.evaluate(() => syncOfflineTooLong(0, Date.now()));
  expect(z).toBe(false);
});
test('П6: вихід з акаунта стирає «голови» (lastFullAt) разом із локальними даними — окремо його не зберігаємо', async ({ page }) => {
  await boot(page);
  expect(await page.evaluate(() => accountLocalStorageKeys().indexOf(LS_KEY_SYNC_HEADS) !== -1 || BACKUP_LS_KEYS.indexOf(LS_KEY_SYNC_HEADS) !== -1)).toBe(true);
});
