// MT-06 (Rev 2.32.545): файл «Сервіс → Експорт в Excel» має імпортуватися назад без втрат на аркуші «Витрати».
// Експорт пише «Дату» текстом ДД.ММ.РРРР (Rev 2.1.31), а імпорт розумів лише Date, число Excel і YYYY-MM-DD — 0 із N рядків.
// Справжня бібліотека SheetJS (vendor/xlsx-0.18.5) у контексті vm: запис як у exportToExcel, читання як у handleImportFile.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildSandbox } = require('./extract');

function sandbox(){
  const c = buildSandbox({ noteAmountRejected: function(){} }, ['UA_MONTHS', 'isoToUaDateText', 'monthLabel', 'excelExpenseExportMonth', 'excelExpenseExportRow',
    'excelDateToISO', 'AMOUNT_MAX', 'AMOUNT_ERRORS', 'normalizeAmount', 'mapExcelExpenseRow']);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'vendor', 'xlsx-0.18.5.full.min.js'), 'utf8'), c);
  return c;
}
function withTZ(tz, fn){
  const prev = process.env.TZ; process.env.TZ = tz;
  try{ return fn(); } finally{ if(prev === undefined) delete process.env.TZ; else process.env.TZ = prev; }
}
const EXPENSES = [
  { date: '2026-10-01', name: 'Кава', category: 'Їжа', subcategory: 'Кафе', amount: 65, manual: true },
  { date: '2026-10-31', name: 'Таксі', category: 'Транспорт', subcategory: '', amount: 240, manual: false },
  { date: '2026-12-01', name: 'Подарунок', category: 'Інше', subcategory: '', amount: 1500, manual: true },
  { date: '2027-02-28', name: 'Ліки', category: 'Здоровʼя', subcategory: 'Аптека', amount: 312, manual: false },
];
function roundTrip(c){
  c.__exp = EXPENSES;
  return vm.runInContext(`(function(){
    const ws = XLSX.utils.json_to_sheet(__exp.map(excelExpenseExportRow));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Витрати');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const back = XLSX.read(buf, { type: 'array', cellDates: true });
    return JSON.stringify(XLSX.utils.sheet_to_json(back.Sheets['Витрати'], { defval: null }).map(mapExcelExpenseRow));
  })()`, c);
}
['Europe/Kyiv', 'America/Los_Angeles', 'Pacific/Auckland'].forEach(function(tz){
  test('MT-06: експорт → імпорт витрат без втрат (' + tz + ')', function(){
    withTZ(tz, function(){
      const got = JSON.parse(roundTrip(sandbox()));
      assert.deepEqual(got, EXPENSES);
    });
  });
});
test('MT-06: excelDateToISO читає текст ДД.ММ.РРРР і відкидає неіснуючі дати', function(){
  const c = sandbox();
  assert.equal(c.excelDateToISO('01.10.2026'), '2026-10-01');
  assert.equal(c.excelDateToISO(' 31.12.2026 '), '2026-12-31');
  assert.equal(c.excelDateToISO('29.02.2028'), '2028-02-29');
  ['29.02.2027', '31.04.2026', '00.10.2026', '01.13.2026', '1.10.2026', '01/10/2026', '01.10.26', 'abc', ''].forEach(function(s){
    assert.equal(c.excelDateToISO(s), null, s);
  });
  assert.equal(c.excelDateToISO('2026-10-01'), '2026-10-01');
});
