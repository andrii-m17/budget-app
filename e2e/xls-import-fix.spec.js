// Rev 2.32.576–578 (XLS-AMOUNT, XLS-SAVED, XLS-COLS): три баги Excel-імпорту з перевірки 2.32.563 — текстові суми боргів/ОЧ, підсумок і пам'ять за збою сховища, колонка ОЧ старого файлу переходила до наступного.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(800);
  await page.evaluate(async () => { await loadExcelLibrary(); window.askImportNewAccounts = async () => 'add'; });
}
// Книга з аркушів {назва: масив рядків}; імпорт через той самий handleImportFile, що й вибір файлу. Повертає текст підсумку.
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
function histRow(month, cells){ const r = [month]; for(const [i, v] of Object.entries(cells)) r[+i] = v; return r; }
const HIST_HEAD = [['Історія'], ['Місяць']];

test('XLS-AMOUNT: текстові «1 250,50» (картка) і «2 400,75» (ОЧ) → 1 251 і 2 401', async ({ page }) => {
  await boot(page);
  const t = await importBook(page, {
    'Історія': [...HIST_HEAD, histRow('листопад 2026', { 15: '1 250,50' })],
    'Фінанси': [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк'], [null, 'ОЧ-тест', null, null, null, '1 000', '24 000', null, '2 400,75']],
  });
  expect(t).toMatch(/^Готово/);
  const d = await page.evaluate(() => debts.map(x => ({ name: x.name, kind: x.kind, balance: x.balance, pay: x.monthlyPayment })));
  expect(d.find(x => x.kind === 'card').balance).toBe(1251);
  const och = d.find(x => x.name === 'ОЧ-тест');
  expect(och.balance).toBe(2401);
  expect(och.pay).toBe(1000);
  expect(await page.evaluate(() => installmentAccounts.find(a => a.name === 'ОЧ-тест').initialAmount)).toBe(24000);
});

test('XLS-SAVED: сховище відхиляє витрату → підсумок без «Готово», повтор не зве її дублікатом, після відновлення додається без дубля доходу', async ({ page }) => {
  await boot(page);
  const book = {
    'Витрати': [{ 'Дата': '05.11.2026', 'Витрата': 'Збій-тест', 'Категорія': '', 'Підкатегорія': '', 'Сума': 321, 'Статус автоматизації': 'Ручний' }],
    'Історія': [...HIST_HEAD, histRow('листопад 2026', { 1: 5000 })],
  };
  await page.evaluate(() => { window.__realSaveExp = saveExpenses; window.saveExpenses = async () => ({ success: false, error: 'QuotaExceededError' }); });
  const t1 = await importBook(page, book);
  expect(t1).not.toMatch(/Готово/);
  expect(t1).toMatch(/Збережено: 0 витрат, 1 доходів/);
  expect(t1).toMatch(/Не збережено на пристрої: 1 витрат/);
  expect(await page.evaluate(() => expenses.filter(e => e.name === 'Збій-тест').length)).toBe(0);
  await expect(page.locator('#storage-error-banner')).not.toHaveClass(/hidden/); // банер не ховають успішні записи рахунків того самого імпорту
  const t2 = await importBook(page, book);
  expect(t2).not.toMatch(/дублікатів[^\n]*: 1 витрат/);
  expect(t2).toMatch(/Не збережено на пристрої: 1 витрат/);
  expect(t2).toMatch(/0 витрат, 1 доходів, 0 боргів/); // дохід — справжній дубль (уже збережено)
  await page.evaluate(() => { window.saveExpenses = window.__realSaveExp; });
  const t3 = await importBook(page, book);
  expect(t3).toMatch(/^Готово\. Імпортовано: 1 витрат, 0 доходів/);
  expect(await page.evaluate(() => ({ e: expenses.filter(e => e.name === 'Збій-тест').length, i: incomes.length }))).toEqual({ e: 1, i: 1 });
});

test('XLS-COLS: старий файл без «Фінансів», потім повний у тому самому сеансі → один борг ОЧ, без загального запису', async ({ page }) => {
  await boot(page);
  const t1 = await importBook(page, { 'Історія': [...HIST_HEAD, histRow('жовтень 2026', { 15: 700 })] });
  expect(t1).toMatch(/^Готово/);
  const t2 = await importBook(page, {
    'Історія': [...HIST_HEAD, histRow('листопад 2026', { 15: 800, 25: 4100 })],
    'Фінанси': [[], [null, 'Сьогодні:', null, null, '2026-11-15'], [null, 'Банк'], [null, 'ОЧ-окрема', null, null, null, 500, 6000, null, 4100]],
  });
  expect(t2).toMatch(/^Готово/);
  const inst = await page.evaluate(() => debts.filter(d => d.kind === 'installment' && d.month === '2026-11').map(d => d.name));
  expect(inst).toEqual(['ОЧ-окрема']);
});
