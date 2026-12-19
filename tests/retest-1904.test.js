'use strict';
// Rev 2.32.653 (RETEST-A п.1): справжня книга з календарем 1904, прочитана справжнім SheetJS із cellDates:true.
// Попередній тест 617 годував функцію числами через заглушку SSF; а SheetJS 0.18.5 у режимі cellDates ігнорує date1904 і віддає Date зі зсувом на 1462 дні.
const test = require('node:test'); const assert = require('node:assert/strict');
const path = require('path');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx-0.18.5.full.min.js'));
const { buildSandbox, evalInSandbox } = require('./extract');
const ctx = buildSandbox({ XLSX: XLSX }, ['excelDateToISO', 'excelDateToISORaw', 'dateYearOk', 'mapExcelExpenseRow', 'AMOUNT_MAX', 'AMOUNT_ERRORS', 'normalizeAmount', 'noteAmountRejected']);
// Date зі справжнього SheetJS живе в іншому реалмі, ніж пісочниця: переносимо як мітку часу й створюємо Date всередині.
function map(b){ const v = b.rows[0]['Дата']; const d = v instanceof Date ? 'new Date(' + v.getTime() + ')' : JSON.stringify(v); return evalInSandbox(ctx, "mapExcelExpenseRow({ 'Витрата': 'Т', 'Сума': 750, 'Дата': " + d + ' }, ' + b.d1904 + ')'); }
function book(serial, d1904){
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([['Витрата', 'Сума', 'Дата'], ['Т', 750, serial]]);
  ws['C2'].t = 'n'; ws['C2'].z = 'dd.mm.yyyy';
  XLSX.utils.book_append_sheet(wb, ws, 'Витрати'); wb.Workbook = { WBProps: { date1904: !!d1904 } };
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const r = XLSX.read(buf, { type: 'array', cellDates: true });
  return { rows: XLSX.utils.sheet_to_json(r.Sheets['Витрати'], { defval: null }), d1904: !!(r.Workbook && r.Workbook.WBProps && r.Workbook.WBProps.date1904) };
}
test('книга 1904 (серіал 44903) → 2026-12-09', () => {
  const b = book(44903, true); assert.equal(b.d1904, true);
  assert.equal(map(b).date, '2026-12-09');
});
test('контроль: книга 1900 (серіал 46365) → 2026-12-09; текстова дата 09.12.2026 → 2026-12-09', () => {
  const b = book(46365, false);
  assert.equal(map(b).date, '2026-12-09');
  assert.equal(ctx.mapExcelExpenseRow({ 'Витрата': 'Т', 'Сума': 750, 'Дата': '09.12.2026' }, false).date, '2026-12-09');
});
