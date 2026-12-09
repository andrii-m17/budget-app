// Rev 2.32.547 (MT-06 крок 2): підсумок імпорту не лякає «не знайдено аркуш Історія» для файлу власного експорту.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['EXCEL_EXPORT_SHEETS', 'isMoneyTreeExcelExport', 'importSheetsNote']);

test('власний експорт (Витрати, Доходи, Борги): без «Увага», з поясненням про резервну копію', function(){
  const t = c.importSheetsNote(['Витрати', 'Доходи', 'Борги'], ['Історія']);
  assert.ok(!/Увага/.test(t), t);
  assert.ok(!/Історія/.test(t), t);
  assert.match(t, /лише витрати/);
  assert.match(t, /резервна копія/);
});
test('основний файл без «Історія»: попередження лишається', function(){
  const t = c.importSheetsNote(['Витрати', 'Фінанси'], ['Історія']);
  assert.match(t, /Увага: не знайдено аркуш\(і\): Історія\. Наявні аркуші у файлі: Витрати, Фінанси\./);
});
test('довільний файл без жодного потрібного аркуша: попередження з обома назвами', function(){
  assert.match(c.importSheetsNote(['Аркуш1'], ['Витрати', 'Історія']), /Витрати, Історія/);
});
test('повний основний файл: нічого', function(){
  assert.equal(c.importSheetsNote(['Витрати', 'Історія', 'Фінанси'], []), '');
});
test('файл з аркушами експорту, але й з «Історія» — не вважається експортом', function(){
  assert.equal(c.isMoneyTreeExcelExport(['Витрати', 'Доходи', 'Борги', 'Історія']), false);
  assert.equal(c.isMoneyTreeExcelExport(null), false);
});
