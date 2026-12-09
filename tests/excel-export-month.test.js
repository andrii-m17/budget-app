// MT-02 (Rev 2.32.544): колонка «Місяць» аркуша «Витрати» в експорті Excel має братися з рядка YYYY-MM-DD, без перерахунку в локальний час.
// Раніше new Date('2026-12-01') (північ UTC) + getMonth() (локально) у поясах західніше за UTC давали попередній місяць.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');

function withTZ(tz, fn){
  const prev = process.env.TZ;
  process.env.TZ = tz;
  try{ return fn(); } finally{ if(prev === undefined) delete process.env.TZ; else process.env.TZ = prev; }
}
const ctx = () => buildSandbox({}, ['UA_MONTHS', 'isoToUaDateText', 'monthLabel', 'excelExpenseExportMonth', 'excelExpenseExportRow']);
const row = (date) => ctx().excelExpenseExportRow({ date, name: 'Тест', category: 'К', subcategory: '', amount: 100, manual: true });

const TZS = ['America/Los_Angeles', 'Pacific/Honolulu', 'Europe/Kyiv', 'UTC', 'Pacific/Auckland', 'Asia/Tokyo'];
const CASES = [
  ['2026-12-01', '01.12.2026', 'грудень 2026'],
  ['2026-12-31', '31.12.2026', 'грудень 2026'],
  ['2027-01-01', '01.01.2027', 'січень 2027'],
  ['2026-03-01', '01.03.2026', 'березень 2026'],
  ['2026-11-01', '01.11.2026', 'листопад 2026'],
];
TZS.forEach(function(tz){
  test('MT-02: «Дата» і «Місяць» в експорті не залежать від часового поясу (' + tz + ')', function(){
    withTZ(tz, function(){
      CASES.forEach(function(c){
        const r = row(c[0]);
        assert.equal(r['Дата'], c[1], tz + ' ' + c[0]);
        assert.equal(r['Місяць'], c[2], tz + ' ' + c[0]);
      });
    });
  });
});
test('MT-02: невалідна дата дає порожній «Місяць», а не «undefined»', function(){
  withTZ('America/Los_Angeles', function(){
    ['', 'abc', '2026-13-01', '2026-00-10', null].forEach(function(d){ assert.equal(row(d)['Місяць'], '', String(d)); });
  });
});
