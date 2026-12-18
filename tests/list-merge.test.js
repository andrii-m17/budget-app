// Rev 2.32.623 (TAB-MERGE): юніт-тести чистого злиття списків зі сховища (синтетичні дані).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const ctx = buildSandbox({}, ['listMergeStored', 'listTime']);
const merge = ctx.listMergeStored;
test('чужий новий запис зі сховища додається, відомий і відсутній у пам\'яті — ні', function(){
  const list = [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }];
  const known = new Set(['a', 'gone']);
  const n = merge(list, [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }, { id: 'b', updatedAt: '2026-01-02T00:00:00Z' }, { id: 'gone', updatedAt: '2026-01-01T00:00:00Z' }], known);
  assert.equal(n, 1);
  assert.deepEqual(list.map(function(x){ return x.id; }), ['a', 'b']);
});
test('новіший updatedAt зі сховища перемагає; старіший ні', function(){
  const list = [{ id: 'a', v: 1, updatedAt: '2026-01-02T00:00:00Z' }, { id: 'c', v: 1, updatedAt: '2026-01-02T00:00:00Z' }];
  merge(list, [{ id: 'a', v: 2, updatedAt: '2026-01-03T00:00:00Z' }, { id: 'c', v: 2, updatedAt: '2026-01-01T00:00:00Z' }], new Set(['a', 'c']));
  assert.equal(list[0].v, 2);
  assert.equal(list[1].v, 1);
});
test('м\'яке видалення в іншій вкладці (deletedAt, новіший updatedAt) доходить', function(){
  const list = [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }];
  merge(list, [{ id: 'a', deletedAt: '2026-01-05T00:00:00Z', updatedAt: '2026-01-05T00:00:00Z' }], new Set(['a']));
  assert.equal(list[0].deletedAt, '2026-01-05T00:00:00Z');
});
test('остаточне видалення: id з журналу не повертається зі сховища і прибирається зі застарілої пам\'яті', function(){
  const list = [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }, { id: 'p', updatedAt: '2026-01-01T00:00:00Z' }];
  const n = merge(list, [{ id: 'a', updatedAt: '2026-01-01T00:00:00Z' }, { id: 'p', updatedAt: '2026-01-09T00:00:00Z' }, { id: 'q', updatedAt: '2026-01-01T00:00:00Z' }], new Set(['a', 'p']), new Set(['p', 'q']));
  assert.deepEqual(list.map(function(x){ return x.id; }), ['a']);
  assert.ok(n >= 1);
});
test('без known (немає відомих id) нічого не зливаємо', function(){
  const list = [{ id: 'a' }];
  assert.equal(merge(list, [{ id: 'b' }], null), 0);
  assert.equal(list.length, 1);
});

// Rev 2.32.640 (MERGE-SERVER-WINS): серверна версія, прийнята цією вкладкою пізніше, не програє збереженому запису лише через «майбутній» updatedAt.
test('MERGE-SERVER-WINS: брудна без зліпка зі старшим pulledAt не перекриває прийняту серверну версію', () => {
  const c = require('./extract').buildSandbox({}, ['listMergeStored', 'listTime', 'listNum']);
  const mine = { id: 'a', amount: 4242, updatedAt: '2026-01-02T00:00:00Z', pulledAt: 2000, localRev: 1, syncedRev: 1 };
  const stored = { id: 'a', amount: 553, updatedAt: '2026-01-09T00:00:00Z', localRev: 2, syncedRev: 1 };
  const list = [mine];
  c.listMergeStored(list, [stored], new Set(['a']), new Set());
  assert.equal(list[0].amount, 4242);
});
test('MERGE-SERVER-WINS: збережена з новішою серверною версією (інша вкладка) перемагає мою без зліпка', () => {
  const c = require('./extract').buildSandbox({}, ['listMergeStored', 'listTime', 'listNum']);
  const mine = { id: 'a', amount: 1, updatedAt: '2026-01-09T00:00:00Z', pulledAt: 1000, localRev: 2, syncedRev: 1 };
  const stored = { id: 'a', amount: 7, updatedAt: '2026-01-02T00:00:00Z', pulledAt: 3000, localRev: 1, syncedRev: 1 };
  const list = [mine];
  c.listMergeStored(list, [stored], new Set(['a']), new Set());
  assert.equal(list[0].amount, 7);
});
test('MERGE-SERVER-WINS: жива правка зі зліпком вирішується за updatedAt, як і раніше (EDIT-SAFE)', () => {
  const c = require('./extract').buildSandbox({}, ['listMergeStored', 'listTime', 'listNum']);
  const mine = { id: 'a', amount: 4242, updatedAt: '2026-01-02T00:00:00Z', pulledAt: 2000, localRev: 1, syncedRev: 1 };
  const stored = { id: 'a', amount: 600, updatedAt: '2026-01-09T00:00:00Z', serverBase: { amount: 100 }, localRev: 2, syncedRev: 1 };
  const list = [mine];
  c.listMergeStored(list, [stored], new Set(['a']), new Set());
  assert.equal(list[0].amount, 600);
});
