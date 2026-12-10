// Rev 2.32.578 (XLS-COLS, клас C): колонка ОЧ старого файлу (без «Фінансів») більше не дописується в спільну константу й не переходить до наступного файлу.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
function plain(x){ return JSON.parse(JSON.stringify(x)); }
function sandbox(){
  return buildSandbox({}, ['EXCEL_DEBT_COLUMNS', 'EXCEL_INSTALLMENT_LUMP_COLUMN', 'excelDebtColumnsFor']);
}

/* ---- 3. Колонки боргів не переходять до наступного файлу ---- */
test('старий файл без «Фінансів», потім повний: колонки ОЧ у другому немає, константа не змінена', () => {
  const ctx = sandbox();
  const before = evalInSandbox(ctx, 'EXCEL_DEBT_COLUMNS.length');
  const oldCols = plain(ctx.excelDebtColumnsFor(false));
  assert.ok(oldCols.some(c => c.kind === 'installment'));
  const fullCols = plain(ctx.excelDebtColumnsFor(true));
  assert.ok(!fullCols.some(c => c.kind === 'installment'));
  assert.equal(evalInSandbox(ctx, 'EXCEL_DEBT_COLUMNS.length'), before);
  assert.equal(plain(ctx.excelDebtColumnsFor(false)).filter(c => c.kind === 'installment').length, 1);
});
