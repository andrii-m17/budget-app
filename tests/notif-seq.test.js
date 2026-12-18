// Rev 2.32.630 (NOTIF-SEQ, клас C): локальні дії над архівом сповіщень (прочитано, очищено, видалено) переживають запізнілу відповідь завантаження; «Назад» скасовує запізнілий перехід (синтетичні дані).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['NOTIF_LOCAL', 'notifOverlayRows', 'notifNavStale', 'notifMaxCreated']);
function rows(){ return [{ id: 'a', created_at: '2026-01-01T10:00:00Z', read_at: null }, { id: 'b', created_at: '2026-01-02T10:00:00Z', read_at: null }, { id: 'c', created_at: '2026-01-03T10:00:00Z', read_at: '2026-01-03T11:00:00Z' }]; }
test('прочитане локально лишається прочитаним після старої відповіді', function(){
  const out = c.notifOverlayRows(rows(), { readIds: new Set(['a']), readAllAt: '', clearedAt: '' }, new Set());
  assert.ok(out.find(function(r){ return r.id === 'a'; }).read_at);
  assert.equal(out.find(function(r){ return r.id === 'b'; }).read_at, null);
});
test('«Прочитати всі» (cutoff) позначає старші за межу, новіші лишає непрочитаними', function(){
  const r = rows(); r.push({ id: 'd', created_at: '2026-01-05T10:00:00Z', read_at: null });
  const out = c.notifOverlayRows(r, { readIds: new Set(), readAllAt: '2026-01-03T10:00:00Z', clearedAt: '' }, new Set());
  assert.ok(out.find(function(x){ return x.id === 'b'; }).read_at);
  assert.equal(out.find(function(x){ return x.id === 'd'; }).read_at, null);
});
test('очищення: старіші за межу не повертаються стару відповіддю, новіші лишаються', function(){
  const r = rows(); r.push({ id: 'd', created_at: '2026-01-05T10:00:00Z', read_at: null });
  const out = c.notifOverlayRows(r, { readIds: new Set(), readAllAt: '', clearedAt: '2026-01-03T10:00:00Z' }, new Set());
  assert.deepEqual(out.map(function(x){ return x.id; }), ['d']);
});
test('видалені id не повертаються', function(){
  const out = c.notifOverlayRows(rows(), { readIds: new Set(), readAllAt: '', clearedAt: '' }, new Set(['b']));
  assert.deepEqual(out.map(function(x){ return x.id; }), ['a', 'c']);
});
test('notifMaxCreated: найновіший created_at', function(){
  assert.equal(c.notifMaxCreated(rows()), '2026-01-03T10:00:00Z');
  assert.equal(c.notifMaxCreated([]), '');
});
test('«Назад» скасовує запізнілий перехід: токен дії не збігається з поточним', function(){
  assert.equal(c.notifNavStale({ _nav: 3 }, 3), false);
  assert.equal(c.notifNavStale({ _nav: 3 }, 4), true);
  assert.equal(c.notifNavStale({}, 4), false); // push без архіву — не скасовується
});
test('офлайн-«Прочитати всі»: після мережі дочитуються ВСІ непрочитані до межі, не лише завантажені; межу знято', async function(){
  const store = {}; const calls = [];
  const client = { from: function(){ const q = { select: function(){ return q; }, is: function(){ return q; }, lte: function(col, at){ calls.push(['lte', at]); return q; }, limit: function(){ return Promise.resolve({ data: [{ id: 'x1' }, { id: 'x2' }, { id: 'x3' }], error: null }); } }; return q; }, rpc: function(n, a){ calls.push([n, a]); return Promise.resolve({ error: null }); } };
  const c = buildSandbox({ localStorage: { getItem: function(k){ return store[k] || null; }, setItem: function(k, v){ store[k] = v; }, removeItem: function(k){ delete store[k]; } }, notifQueueUid: function(){ return 'u1'; }, getSupabaseClient: function(){ return client; }, refreshNotifUnread: function(){ return Promise.resolve(); } }, ['LS_KEY_NOTIF_READALL', 'notifReadAllMark', 'notifReadAllResume']);
  c.notifReadAllMark('2026-01-03T10:00:00Z');
  await c.notifReadAllResume();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['lte', '2026-01-03T10:00:00Z'], ['mark_notifications_read', { p_ids: ['x1', 'x2', 'x3'] }]]);
  assert.equal(store.budget_notif_readall_v1, undefined);
});
test('невдалий онлайн «Прочитати всі»: межа не ховає непрочитане при наступному завантаженні', async function(){
  const src = require('./extract').readIndexWithCss();
  const i = src.indexOf('async function markAllNotificationsRead(){');
  const body = src.slice(i, src.indexOf('\n}\n', i));
  // межа ставиться лише після успіху: до виклику rpc присвоєння readAllAt немає
  assert.ok(body.lastIndexOf('NOTIF_LOCAL.readAllAt = cutoff') > body.indexOf("rpc('mark_notifications_read')"));
  assert.match(body, /notifArchive\.rows\.some\(function\(x\)\{ return !x\.read_at; \}\)\)\) return;/); // та сама умова, що й у кнопки
});
