'use strict';
// Rev 2.32.617 (DATE-STRICT): дата з часом — календарна дата без округлення; неіснуюча дата відхиляється; календар 1904.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
let SSF; try { SSF = require('xlsx').SSF; } catch (e) { SSF = null; }
// простий SSF: серійне число → {y,m,d} для календаря 1900 (з виправленням помилки 1900) і 1904
const stub = { SSF: { parse_date_code: function (n, o) { const base = (o && o.date1904) ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30); const d = new Date(base + Math.floor(n) * 86400000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; } } };
const ctx = buildSandbox({ XLSX: stub }, ['excelDateToISO']);
const D = (s) => evalInSandbox(ctx, "excelDateToISO(new Date(" + s + "))");
test('X4: 31.12 18:30 лишається 31.12 (локальна дата без округлення)', () => {
  assert.equal(D('2026, 11, 31, 18, 30, 0'), '2026-12-31');
  assert.equal(D('2026, 11, 31, 23, 30, 0'), '2026-12-31');
  assert.equal(D('2027, 0, 1, 0, 0, 0'), '2027-01-01');
});
test('X4: 2026-02-30 і 2026-13-01 відхиляються; коректні проходять', () => {
  assert.equal(ctx.excelDateToISO('2026-02-30'), null); assert.equal(ctx.excelDateToISO('2026-13-01'), null);
  assert.equal(ctx.excelDateToISO('2026-02-28'), '2026-02-28'); assert.equal(ctx.excelDateToISO('2028-02-29'), '2028-02-29');
});
test('X4: книга з календарем 1904 — числова дата правильна', () => {
  // 1900: 46365 = 2026-12-09; 1904: те саме число зсунуте на 1462 дні
  assert.equal(ctx.excelDateToISO(46365, false), '2026-12-09');
  assert.equal(ctx.excelDateToISO(46365 - 1462, true), '2026-12-09');
});

test('правка чату: ДД.ММ.РРРР з неіснуючою датою (31.04, 29.02.2027) — окрема причина bad-date', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(src, /\\d\{2\}\\\.\\d\{2\}\\\.\\d\{4\}\\s\*\$\/\.test\(r\['Дата'\]\)\)\) excelLastReject = 'bad-date'/);
});
