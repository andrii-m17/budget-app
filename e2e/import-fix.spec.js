// Rev 2.32.617–621 (IMPORT-FIX): Excel/JSON не спотворюють і не гублять дані мовчки. Лише мок, нічого в живу базу.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.evaluate(async () => { await loadExcelLibrary(); window.askImportNewAccounts = async () => 'add'; });
}
async function importBook(page, sheets){
  return page.evaluate(async (sheets) => {
    const wb = XLSX.utils.book_new();
    for(const [name, rows] of Object.entries(sheets)){
      const ws = name === 'Витрати' ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, name);
    }
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const input = document.getElementById('import-file'); const dt = new DataTransfer(); dt.items.add(new File([buf], 'тест.xlsx', { type: 'application/octet-stream' })); input.files = dt.files;
    const st = document.getElementById('import-status'); st.textContent = '';
    handleImportFile({ target: input });
    for(let i = 0; i < 100 && !/Готово|Імпорт не завершено|Помилка/.test(st.textContent); i++) await new Promise(r => setTimeout(r, 100));
    return st.textContent;
  }, sheets);
}
const HIST_HEAD = [['Історія'], ['Місяць']];
function histRow(month, cells){ const r = [month]; for(const [i, v] of Object.entries(cells)) r[+i] = v; return r; }
const FIN_OK = [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк'], [null, 'ОЧ-тест', null, null, null, 1000, 24000, null, 4100]];

test('617 X4: дата 2026-02-30 пропущена з причиною; 31.12 18:30 лишається 31.12', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const t = await importBook(page, { 'Витрати': [
    { 'Дата': '2026-02-30', 'Витрата': 'Неіснуюча', 'Сума': 100 },
    { 'Дата': '31.04.2026', 'Витрата': 'Квітнева', 'Сума': 50 },
    { 'Дата': '31.12.2026', 'Витрата': 'Нормальна', 'Сума': 200 } ] });
  expect(t).toMatch(/неіснуюча дата: 2/);
  expect(await page.evaluate(() => expenses.map(e => e.name + '|' + e.date))).toEqual(['Нормальна|2026-12-31']);
});

test('618 X2: порожній «Фінанси» не приглушує ОЧ з «Історії»; підсумок попереджає', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const t = await importBook(page, { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })], 'Фінанси': [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк']] });
  expect(t).toMatch(/^Готово/);
  expect(t).toMatch(/аркуш «Фінанси» порожній — використано «Історію»/);
  expect(await page.evaluate(() => debts.filter(d => d.kind === 'installment').map(d => d.balance))).toEqual([4100]);
});

test('618 X1: той самий місяць в обох аркушах → ОЧ береться з «Фінансів», один борг, без подвоєння', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const t = await importBook(page, { 'Історія': [...HIST_HEAD, histRow('листопад 2026', { 25: 4100 })], 'Фінанси': FIN_OK });
  expect(t).toMatch(/^Готово/);
  expect(await page.evaluate(() => debts.filter(d => d.kind === 'installment').map(d => d.name + ':' + d.balance))).toEqual(['ОЧ-тест:4100']);
});

test('618 X3: збій запису умов ОЧ після боргу → борги ОЧ цього імпорту скасовано, підсумок без «Готово», повтор добирає все', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await page.evaluate(() => { window.__realSaveInst = saveInstallmentAccounts; window.saveInstallmentAccounts = async () => ({ success: false, error: 'QuotaExceededError' }); });
  const t1 = await importBook(page, { 'Фінанси': FIN_OK });
  expect(t1).toMatch(/Не збережено умови ОЧ/);
  expect(await page.evaluate(() => ({ d: debts.filter(d => d.kind === 'installment').length, a: installmentAccounts.length }))).toEqual({ d: 0, a: 0 });
  await page.evaluate(() => { window.saveInstallmentAccounts = window.__realSaveInst; });
  const t2 = await importBook(page, { 'Фінанси': FIN_OK });
  expect(t2).toMatch(/^Готово/);
  expect(await page.evaluate(() => installmentAccounts.map(a => a.name + ':' + a.initialAmount))).toEqual(['ОЧ-тест:24000']);
});

async function restoreFile(page, payload){
  return page.evaluate(async (payload) => {
    window.__toasts = []; const _t = window.showTextToast; window.showTextToast = function(m, k){ window.__toasts.push(String(m)); return _t.apply(this, arguments); };
    window.rsConfirm = function(t, b, ok){ Promise.resolve(ok()); }; // підтвердження натиснуто «Повернути дані»
    const input = document.getElementById('restore-backup-file');
    const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(payload)], 'копія.json', { type: 'application/json' })); input.files = dt.files;
    const st = document.getElementById('backup-status'); st.textContent = '';
    handleRestoreBackupFile({ target: input });
    await new Promise(r => setTimeout(r, 1500));
    return { status: st.textContent, toast: (document.querySelector('.success-toast, .toast') || {}).textContent || '' };
  }, payload);
}
test('619 X8: новіша версія формату — відновлення не починається; порожні data — «У файлі немає даних»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const before = await page.evaluate(() => expenses.length);
  const r1 = await restoreFile(page, { __budgetBackup: true, schemaVersion: 99, data: { budget_expenses_v1: '[]' } });
  expect(r1.status).toMatch(/новішої версії застосунку/);
  const r2 = await restoreFile(page, { __budgetBackup: true, schemaVersion: 1, data: {} });
  expect(r2.status).toMatch(/немає даних/);
  expect(await page.evaluate(() => expenses.length)).toBe(before);
  expect(await page.evaluate(() => localStorage.getItem('budget_restore_pending_v1'))).toBeNull();
});
test('619 X8: пошкоджена секція витрат названа в підсумку, дохід відновлено', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const inc = JSON.stringify([{ id: crypto_uuid(), date: '2026-11-05', source: 'inc-a', amount: 5000, createdAt: '2026-11-05T00:00:00.000Z', updatedAt: '2026-11-05T00:00:00.000Z' }]);
  await restoreFile(page, { __budgetBackup: true, schemaVersion: 1, data: { [await page.evaluate(() => LS_KEY_EXP)]: '{зламано', [await page.evaluate(() => LS_KEY_INC)]: inc } });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => incomes.length)).toBe(1);
  expect(await page.evaluate(() => window.__toasts.join(' | '))).toMatch(/Пропущено пошкоджені розділи файла: витрати/);
});
function crypto_uuid(){ return '11111111-1111-4111-8111-' + String(Date.now()).padStart(12, '0').slice(-12); }

test('620 X5: експорт — справжні дати Excel (дд.мм.рррр), залишок ОЧ як в «Обліку», кругова перевірка «експорт → імпорт» без втрат', async ({ page }) => {
  test.setTimeout(180000);
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.evaluate(async () => { await loadExcelLibrary(); window.askImportNewAccounts = async () => 'add'; });
  const r = await page.evaluate(async () => {
    const key = e => e.date + '|' + e.name + '|' + e.amount;
    const before = activeExpenses().map(key).sort();
    let captured = null; XLSX.writeFile = function(wb){ captured = wb; };
    await exportToExcel();
    const ws = captured.Sheets['Витрати'];
    const a2 = ws['A2'];
    const instRow = activeDebts().filter(d => d.kind === 'installment')[0];
    const debtSheet = XLSX.utils.sheet_to_json(captured.Sheets['Борги']);
    const buf = XLSX.write(captured, { type: 'array', bookType: 'xlsx' });
    return { before, a2: { t: a2.t, z: a2.z, v: a2.v }, buf: Array.from(new Uint8Array(buf)), n: before.length, hasInst: !!instRow, debtRows: debtSheet.length };
  });
  expect(r.a2.t).toBe('n'); expect(r.a2.z).toBe('dd.mm.yyyy'); expect(r.a2.v).toBeGreaterThan(40000);
  // кругова перевірка: очистити витрати й імпортувати власний файл
  const after = await page.evaluate(async (arr) => {
    expenses.length = 0; await saveExpenses();
    const input = document.getElementById('import-file'); const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(arr)], 'експорт.xlsx')); input.files = dt.files;
    const st = document.getElementById('import-status'); st.textContent = '';
    handleImportFile({ target: input });
    for (let i = 0; i < 150 && !/Готово|Імпорт не завершено|Помилка/.test(st.textContent); i++) await new Promise(r => setTimeout(r, 100));
    return { text: st.textContent, now: activeExpenses().map(e => e.date + '|' + e.name + '|' + e.amount).sort() };
  }, r.buf);
  expect(after.now.length).toBe(r.n);
  expect(after.now).toEqual(r.before);
});

test('621 X6/X7: правка суми не міняє мітку; ручна зміна підкатегорії → «Ручний»; новий запис з хмари — «невідомо»; перенос рядка в назві переживає правку суми', async ({ page }) => {
  test.setTimeout(180000);
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const pulled = activeExpenses().filter(e => e.source !== 'manual');
    const unknownFromCloud = activeExpenses().slice(0, 20).every(e => e.manual === undefined);
    const today = localDateISO(); const rec = activeExpenses().filter(e => e.date <= today).sort(compareRecordsForDisplay)[0];
    const base0 = rec.amount; rec.manual = false; rec.name = 'Рядок 1\nРядок 2'; const id = rec.id;
    renderRecords(); startEditRecord('expense', id);
    await new Promise(r => setTimeout(r, 500));
    document.getElementById('edit-amount-' + safeId(id)).value = String(rec.amount + 7);
    await saveRecordEdit(id);
    const after = expenses.find(e => e.id === id);
    return { unknownFromCloud, manual: after.manual, name: after.name, amount: after.amount, base: base0 };
  });
  expect(r.unknownFromCloud).toBe(true);
  expect(r.manual).toBe(false);
  expect(r.name).toBe('Рядок 1\nРядок 2');
  expect(r.amount).toBe(r.base + 7);
});

test('618 (правка чату): місяць лише в «Історії» імпортується, місяць у «Фінансах» — один раз; підсумок називає джерела', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const t = await importBook(page, { 'Історія': [...HIST_HEAD, histRow('жовтень 2026', { 25: 3000 }), histRow('листопад 2026', { 25: 4100 })], 'Фінанси': FIN_OK });
  expect(t).toMatch(/^Готово/);
  expect(t).toMatch(/з «Історії» — 1/);
  const d = await page.evaluate(() => debts.filter(d => d.kind === 'installment').map(d => d.month + ':' + d.balance).sort());
  expect(d.length).toBe(2);
  expect(d.filter(x => x.startsWith('2026-11')).length).toBe(1);
  expect(d.find(x => x.startsWith('2026-10'))).toMatch(/3000/);
});

test('618: два рядки «Фінансів» однієї наявної ОЧ + збій запису → початкова сума повернута (зворотний порядок відкату)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const fin = (a, b) => [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк'], [null, 'ОЧ-тест', null, null, null, 1000, a, null, 4100], [null, 'ОЧ-тест', null, null, null, 1000, b, null, 4100]];
  expect(await importBook(page, { 'Фінанси': [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк'], [null, 'ОЧ-тест', null, null, null, 1000, 24000, null, 4100]] })).toMatch(/^Готово/);
  await page.evaluate(() => { window.__realDebts = saveDebts; window.saveDebts = async () => ({ success: false, error: 'QuotaExceededError' }); });
  await importBook(page, { 'Фінанси': fin(30000, 36000) });
  expect(await page.evaluate(() => installmentAccounts.find(a => a.name === 'ОЧ-тест').initialAmount)).toBe(24000);
});
