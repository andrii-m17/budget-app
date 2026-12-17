'use strict';
// Rev 2.32.613 (FRESH-DAY): «Останні» — сума дня за всім днем; майбутні не витісняють сьогоднішні.
const test = require('node:test'); const assert = require('node:assert/strict');
const ex = require('./extract');
const ctx = ex.buildSandbox({}, ['recentRecordsPlan']);
const mk = (date, amount, kind) => ({ date, amount, kind: kind || 'expense' });
test('X3: сума дня 1 500 (не 600), коли день має 8 записів по 100–300 при ліміті 6', () => {
  const all = [mk('2026-12-15', 300), mk('2026-12-15', 300), mk('2026-12-15', 300), mk('2026-12-15', 200), mk('2026-12-15', 200), mk('2026-12-15', 100), mk('2026-12-15', 50), mk('2026-12-15', 50)];
  const p = ctx.recentRecordsPlan(all, '2026-12-15', 6);
  assert.equal(p.shown.length, 6); assert.equal(p.dayNets['2026-12-15'], -1500);
});
test('X3: шість майбутніх витрат не витісняють сьогоднішню; майбутні лічаться окремо', () => {
  const all = [];
  for (let i = 0; i < 6; i++) all.push(mk('2026-12-2' + i, 100));
  all.push(mk('2026-12-15', 250));
  all.sort((a, b) => b.date.localeCompare(a.date));
  const p = ctx.recentRecordsPlan(all, '2026-12-15', 6);
  assert.equal(p.planned, 6); assert.equal(p.shown.length, 1); assert.equal(p.shown[0].date, '2026-12-15');
});
