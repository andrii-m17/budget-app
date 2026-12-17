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
    { 'Дата': '31.12.2026', 'Витрата': 'Нормальна', 'Сума': 200 } ] });
  expect(t).toMatch(/неіснуюча дата: 1/);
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
