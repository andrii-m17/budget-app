// DATA-EDGE-3: дані. Лише мок, нічого в живу базу.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture){
  await installClock(page);
  await page.goto('/index.html?fixture=' + (fixture || 'empty'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(800);
}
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
const HIST_ONLY = { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })] };

// П1
async function reconCase(page, days, noMarker){
  return page.evaluate(async ({ days, noMarker }) => {
    await syncCheck('manual', { force: true });
    const e = { id: generateUUID(), name: 'давній', amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-01-01T08:00:00.000Z', updatedAt: '2026-01-01T08:00:00.000Z', syncedUpdatedAt: '2026-01-01T08:00:00.000Z' };
    expenses.push(e); await saveExpenses();
    syncSeenState = loadSyncSeen(cloudFamilyId); syncSeenState.lastFullAt = Date.now() - days * 86400000; saveSyncSeen(syncSeenState);
    if(noMarker) clearSyncMarkers();
    await syncCheck('start', { force: true });
    await new Promise(r => setTimeout(r, 2000));
    const srv = await getSupabaseClient().from('expenses').select('id').eq('id', e.id);
    return { local: expenses.some(x => x.id === e.id), server: (srv.data || []).length };
  }, { days, noMarker });
}
for(const [days, noMarker, want] of [[30, false, { local: true, server: 1 }], [84, false, { local: true, server: 1 }], [84, true, { local: true, server: 1 }], [85, false, { local: true, server: 1 }], [86, false, { local: false, server: 0 }], [86, true, { local: false, server: 0 }]]){
  test('П1: звірка ' + days + ' днів тому' + (noMarker ? ', без маркера' : ''), async ({ page }) => {
    test.setTimeout(90000);
    await boot(page, 'typical');
    expect(await reconCase(page, days, noMarker)).toEqual(want);
  });
}
test('П1: серверна таблиця порожня, звірка ≤ 85 днів тому → чистий запис відправляється повторно', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  for(const days of [30, 85]){ expect(await reconCase(page, days, false), String(days)).toEqual({ local: true, server: 1 }); await page.evaluate(async () => { await getSupabaseClient().from('expenses').delete().eq('family_id', cloudFamilyId); expenses.length = 0; await saveExpenses(); }); }
});
for(const noMarker of [false, true]){
  test('П1: серверна таблиця порожня понад 85 днів' + (noMarker ? ', без маркера' : '') + ' → ні відправки, ні видалення, звірка не виконана', async ({ page }) => {
    test.setTimeout(90000);
    await boot(page);
    expect(await reconCase(page, 120, noMarker)).toEqual({ local: true, server: 0 });
    const st = await page.evaluate(() => ({ synced: !!expenses.find(e => e.name === 'давній').syncedUpdatedAt, need: syncSeenState.needFull, old: Date.now() - syncSeenState.lastFullAt > 100 * 86400000 }));
    expect(st).toEqual({ synced: true, need: 'error', old: true });
  });
}
// П2
test('П2: повний файл, потім «Історія» → 4100', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await importBook(page, { 'Фінанси': FIN_OK });
  const t = await importBook(page, HIST_ONLY);
  expect(t).toMatch(/Підсумки за .* пропущено: є детальні записи\./);
  expect(await liveSum(page)).toBe(4100);
});
test('П2: змішані місяці — детальний листопад + «Історія» з жовтнем і листопадом → листопад 4100, жовтень узято з «Історії»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await importBook(page, { 'Фінанси': FIN_OK });
  await importBook(page, { 'Історія': [...HIST_HEAD, histRow('жовтень 2026', { 25: 3000 }), histRow('листопад 2026', { 25: 4100 })] });
  expect(await liveSum(page)).toBe(4100);
  expect(await page.evaluate(() => debts.filter(d => d.kind === 'installment' && d.month === '2026-10' && !d.deletedAt).map(d => d.balance))).toEqual([3000]);
});
test('П2: ОЧ, внесена вручну, теж не дає додати сумарний запис', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(async () => { const t = new Date().toISOString(); debts.push({ id: generateUUID(), name: 'ручна', kind: 'installment', month: '2026-11', balance: 4100, createdAt: t, updatedAt: t }); await saveDebts(); });
  await importBook(page, HIST_ONLY);
  expect(await liveSum(page)).toBe(4100);
});
// П3
test('П3: видалення «Дім» не чіпає правило «Їжа → Інше»', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    const t = new Date().toISOString();
    ['Їжа', 'Дім'].forEach(c => { CATEGORIES.push({ name: c, active: true, createdAt: t, updatedAt: t, clientId: generateUUID() }); SUBCATEGORIES.push({ name: 'Інше', category: c, active: true, createdAt: t, updatedAt: t, clientId: generateUUID() }); DICTIONARY.push({ id: generateUUID(), kw: 'слово ' + c, cat: c, sub: 'Інше', createdAt: t, updatedAt: t, clientId: generateUUID() }); });
    deleteCategory(CATEGORIES.findIndex(x => x.name === 'Дім'));
  });
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => DICTIONARY.filter(d => !d.deletedAt && d.kw.indexOf('слово ') === 0).map(d => d.cat))).toEqual(['Їжа']);
});
// П4
test('П4: відновлення одразу після попередньої дії Кошика виконується, а не чекає в черзі', async ({ page }) => {
  await boot(page);
  const state = await page.evaluate(async () => {
    const t = new Date().toISOString(), ids = [generateUUID(), generateUUID()];
    ids.forEach((id, i) => expenses.push({ id, name: 'кошик ' + i, amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: t, updatedAt: t, deletedAt: t }));
    await saveExpenses();
    await restoreTrashItem('expense:none');
    await restoreTrashItem('expense:' + ids[1]);
    await new Promise(r => setTimeout(r, 1000));
    return { restored: !expenses.find(e => e.id === ids[1]).deletedAt, queued: TRASH_RESTORE_QUEUE.length };
  });
  expect(state).toEqual({ restored: true, queued: 0 });
  // після вдалої дії: інша — одразу, повтор того самого — ігнорується без тоста
  const s2 = await page.evaluate(async () => { const t = new Date().toISOString(), id = generateUUID(); expenses.push({ id, name: 'третій', amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: t, updatedAt: t, deletedAt: t }); await saveExpenses(); const a = await restoreTrashItem('expense:' + id), again = await restoreTrashItem('expense:' + id); return { a, again, queued: TRASH_RESTORE_QUEUE.length }; });
  expect(s2).toEqual({ a: true, again: false, queued: 0 });
});
test('П4: виняток під час відновлення не лишає чергу застряглою', async ({ page }) => {
  await boot(page);
  const s = await page.evaluate(async () => {
    const t = new Date().toISOString(), id = generateUUID(); expenses.push({ id, name: 'кошик', amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: t, updatedAt: t, deletedAt: t }); await saveExpenses();
    const orig = restoreTrashItemCore; let first = true; restoreTrashItemCore = async function(k){ if(first){ first = false; await new Promise(r => setTimeout(r, 200)); throw new Error('збій'); } return orig(k); };
    const p = restoreTrashItem('expense:none').catch(() => 'err'); restoreTrashItem('expense:' + id); await p; await new Promise(r => setTimeout(r, 1500));
    return { restored: !expenses.find(e => e.id === id).deletedAt, queued: TRASH_RESTORE_QUEUE.length };
  });
  expect(s).toEqual({ restored: true, queued: 0 });
});
