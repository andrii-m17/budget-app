// Rev 2.32.557 (XLS-BROKEN): пошкоджений файл чи файл без аркушів бюджету дає зрозуміле повідомлення, а не технічний текст бібліотеки
// («Помилка при читанні файлу: Unsupported ZIP file») чи «Готово. Імпортовано: 0 …». Дані не змінюються, кнопка вибору файлу знову доступна.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const XLSX = require('../vendor/xlsx-0.18.5.full.min.js');

function run(bytes){
  const status = { textContent: '', innerHTML: '' };
  const input = { disabled: false, value: 'x', files: [{ name: 'f.xlsx' }] };
  let saves = 0; const errs = [];
  let done; const finished = new Promise(function(r){ done = r; });
  class FR { readAsArrayBuffer(){ const self = this; Promise.resolve().then(async function(){ await self.onload({ target: { result: bytes } }); done(); }); } }
  const ctx = buildSandbox({
    document: { getElementById(id){ return id === 'import-status' ? status : null; } },
    FileReader: FR, XLSX: XLSX, console: { error(){} },
    loadExcelLibrary: async function(){}, updateExcelAvailabilityUI(){},
    recErr(at){ errs.push(at); },
    saveExpenses: async function(){ saves++; return { ok: true }; }, saveIncomes: async function(){ saves++; }, saveDebts: async function(){ saves++; },
    reportSaveResult(){}, expenses: [], incomes: [], debts: [], bankAccounts: [], installmentAccounts: [],
    EXCEL_EXPORT_SHEETS: ['Витрати'],
    mapExcelExpenseRow(){ return null; }, parseUaMonth(){ return null; }, askImportNewAccounts: async function(){ return 'add'; },
    importEnsureAccounts(){ return { addedCards: 0 }; }, ensureInstallmentFirstMonth: async function(){}, saveBankAccounts: async function(){}, saveInstallmentAccounts: async function(){},
    populateMonths(){}, renderAll(){},
  }, ['isMoneyTreeExcelExport', 'importSheetsNote', 'EXCEL_IMPORT_UNREADABLE', 'EXCEL_IMPORT_NO_SHEETS', 'excelImportProblemText', 'importSaveDomain', 'importSummaryText', 'excelDebtColumnsFor', 'EXCEL_DEBT_COLUMNS', 'EXCEL_INSTALLMENT_LUMP_COLUMN', 'handleImportFile']);
  return ctx.handleImportFile({ target: input }).then(function(){ return finished; }).then(function(){ return { status, input, saves, errs }; });
}
function xlsx(sheets){
  const wb = XLSX.utils.book_new();
  sheets.forEach(function(n){ XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['a']]), n); });
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
}

test('обрізаний .xlsx: зрозуміле повідомлення без технічного тексту, нічого не зберігається', async () => {
  const full = xlsx(['Витрати']);
  const r = await run(full.slice(0, Math.floor(full.length / 2)));
  assert.match(r.status.textContent, /^Не вдалося відкрити файл/);
  assert.doesNotMatch(r.status.textContent, /ZIP|Unsupported|Error|undefined/);
  assert.equal(r.saves, 0);
  assert.equal(r.input.disabled, false, 'можна обрати інший файл');
  assert.equal(r.input.value, '', 'той самий файл можна обрати знову');
  assert.deepEqual(r.errs, ['import-read'], 'технічна причина йде в самописець');
});
test('не таблиця (текст чи порожній файл під іменем .xlsx): повідомлення про відсутні аркуші бюджету, без «Готово»', async () => {
  for(const bytes of [new TextEncoder().encode('це не таблиця'), new Uint8Array(0)]){
    const r = await run(bytes);
    assert.match(r.status.textContent, /немає аркушів бюджету/);
    assert.doesNotMatch(r.status.textContent, /Готово|Sheet1/);
    assert.equal(r.saves, 0);
    assert.equal(r.input.disabled, false);
  }
});
test('звичайний файл з аркушем «Витрати» імпортується як раніше', async () => {
  const r = await run(xlsx(['Витрати']));
  assert.match(r.status.textContent, /^Готово\. Імпортовано: 0 витрат/);
});
test('старі файли лише з «Історія» чи «Фінанси» не відсікаються', async () => {
  for(const n of ['Історія', 'Фінанси']){
    const r = await run(xlsx([n]));
    assert.doesNotMatch(r.status.textContent, /немає аркушів бюджету|Не вдалося відкрити файл/, n); // далі йде звичайний розбір аркуша (у пісочниці без усіх його залежностей)
  }
});
