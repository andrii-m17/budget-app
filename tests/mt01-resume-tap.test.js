// Rev 2.32.546 (MT-01 RESUME-TAP і BOOT-GUARD): дотик до пуша зі згорнутого застосунку (iOS не викликає notificationclick і не виконує navigate —
// звіти MT-1209-7789, MT-1209-3795) і захист запуску від зависання IndexedDB (скриншот 09.12: «Аналітика» з заглушкою розмітки).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildSandbox, evalInSandbox } = require('./extract');
const SW = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const PID = '11111111-2222-4333-8444-555555555555';
const j = v => JSON.parse(JSON.stringify(v));
const NOW = 1800000000000;
const rec = (o) => Object.assign({ at: NOW - 5000, tag: 'other-actor-summary', data: { type: 'other-actor-summary', target: 'journal', push_id: PID, ids: { expenses: ['e1'] } } }, o || {});

test('pushTapGuess: свіже показане сповіщення зникло з центру сповіщень → дія того самого маршруту, мітка g:<push_id>', () => {
  const c = buildSandbox({}, ['PUSH_TAP_GUESS_MS', 'pushTapGuess']);
  const a = j(c.pushTapGuess(rec(), [], NOW, []));
  assert.equal(a.type, 'other-actor-summary'); assert.equal(a.target, 'journal'); assert.equal(a.push_id, PID); assert.deepEqual(a.ids, { expenses: ['e1'] });
  assert.equal(a._at, 'g:' + PID);
});
test('pushTapGuess: звичайне повернення — сповіщення ще в центрі, застаріле (> 2 хв), уже оброблене, немає даних або getNotifications недоступний → null', () => {
  const c = buildSandbox({}, ['PUSH_TAP_GUESS_MS', 'pushTapGuess']);
  assert.equal(c.pushTapGuess(rec(), [{ tag: 'other-actor-summary', data: { push_id: PID } }], NOW, []), null, 'ще в центрі');
  assert.equal(c.pushTapGuess(rec({ at: NOW - 121000 }), [], NOW, []), null, 'застаріле');
  assert.equal(c.pushTapGuess(rec({ at: NOW + 1000 }), [], NOW, []), null, 'з майбутнього');
  assert.equal(c.pushTapGuess(rec(), [], NOW, [PID]), null, 'справжній дотик уже оброблено');
  assert.equal(c.pushTapGuess(rec(), null, NOW, []), null, 'getNotifications недоступний');
  assert.equal(c.pushTapGuess(null, [], NOW, []), null);
  assert.equal(c.pushTapGuess({ at: NOW, data: {} }, [], NOW, []), null);
});
test('pushTapGuess: без push_id — звірка за типом і tag', () => {
  const c = buildSandbox({}, ['PUSH_TAP_GUESS_MS', 'pushTapGuess']);
  const r = { at: NOW - 1000, tag: 'daily', data: { type: 'daily-expense-reminder' } };
  assert.equal(c.pushTapGuess(r, [{ tag: 'daily', data: { type: 'daily-expense-reminder' } }], NOW, []), null);
  assert.equal(c.pushTapGuess(r, [{ tag: 'x', data: { type: 'mono-inbox' } }], NOW, [])._at, 'g:' + (NOW - 1000));
});

function fakeIdb(){
  const store = {};
  return { store, open(){ const req = {}; setTimeout(() => { req.result = { objectStoreNames: { contains: () => true }, createObjectStore(){}, close(){},
    transaction(){ const tx = { objectStore: () => ({ put(v, k){ store[k] = v; }, delete(k){ delete store[k]; } }) }; setTimeout(() => tx.oncomplete && tx.oncomplete(), 0); return tx; } };
    req.onsuccess && req.onsuccess(); }, 0); return req; } };
}
function runSw(idb){
  const handlers = {};
  const sandbox = { self: null, caches: { keys: async () => [], delete: async () => true }, console: { log(){}, warn(){}, error(){} }, Promise, setTimeout, clearTimeout, Date, indexedDB: idb };
  sandbox.self = { addEventListener(n, fn){ handlers[n] = fn; }, registration: { scope: 'https://x.test/', showNotification(){ return Promise.resolve(); } }, skipWaiting(){},
    clients: { matchAll: async () => [], claim: async () => {}, openWindow(){ return Promise.resolve({}); } } };
  vm.createContext(sandbox); vm.runInContext(SW, sandbox);
  return handlers;
}
test('воркер: показ пуша пише «shown» (маршрутні дані, без тексту), дотик (notificationclick) його стирає', async () => {
  const idb = fakeIdb(); const h = runSw(idb);
  let w = null;
  h.push({ data: { json: () => ({ title: 'СЕКРЕТ', body: 'ТІЛО', data: { type: 'other-actor-summary', target: 'journal', push_id: PID } }) }, waitUntil(p){ w = p; } });
  await w;
  const s = j(idb.store.shown);
  assert.equal(s.data.push_id, PID); assert.equal(s.tag, null); assert.equal(typeof s.at, 'number');
  assert.ok(!/СЕКРЕТ|ТІЛО/.test(JSON.stringify(s)), 'без тексту сповіщення');
  const waits = [];
  h.notificationclick({ notification: { close(){}, data: { type: 'other-actor-summary', push_id: PID }, tag: 'x' }, waitUntil(p){ waits.push(p); } });
  await Promise.all(waits.map(p => Promise.resolve(p).catch(() => {})));
  assert.equal(idb.store.shown, undefined); assert.ok(idb.store.pending);
});

test('idbWithTimeout: операція, що не відповідає, стає помилкою TimeoutError; вчасна — проходить', async () => {
  const c = buildSandbox({ setTimeout, clearTimeout, Date }, ['idbWithTimeout']);
  await assert.rejects(c.idbWithTimeout(new Promise(() => {}), 120, 'open'), e => e.name === 'TimeoutError' && /idb-timeout open/.test(e.message));
  assert.equal(await c.idbWithTimeout(Promise.resolve(7), 120, 'get'), 7);
});
test('idbWithTimeout: таймер-заглушка, що спрацьовує одразу, операцію не рве', async () => {
  const c = buildSandbox({ setTimeout: fn => fn(), clearTimeout(){}, Date }, ['idbWithTimeout']);
  assert.equal(await c.idbWithTimeout(new Promise(r => setImmediate(() => r(5))), 4000, 'get'), 5);
});
test('сторож запуску: попередній запуск, що не дійшов до малювання (≤ 10 хв), видно; перезавантаження — один раз за сесію', () => {
  const c = buildSandbox({}, ['BOOT_STUCK_MAX_AGE_MS', 'bootPrevStuck', 'bootShouldReload']);
  assert.equal(c.bootPrevStuck(JSON.stringify({ phase: 'gate', at: NOW - 60000 }), NOW), 'gate');
  assert.equal(c.bootPrevStuck(JSON.stringify({ phase: 'rendered', at: NOW - 60000 }), NOW), null);
  assert.equal(c.bootPrevStuck(JSON.stringify({ phase: 'gate', at: NOW - 11 * 60000 }), NOW), null);
  assert.equal(c.bootPrevStuck('{bad', NOW), null); assert.equal(c.bootPrevStuck(null, NOW), null);
  assert.equal(c.bootShouldReload('gate', false), true);
  assert.equal(c.bootShouldReload('gate', true), false);
  assert.equal(c.bootShouldReload('rendered', false), false);
});
test('джерело: кроки запуску позначено до й після кожного очікування, «rendered» — після заголовка Аналітики', () => {
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  ['migrated', 'gate', 'refs', 'load', 'loaded', 'rendered'].forEach(p => assert.ok(SRC.includes("bootMark('" + p + "')"), p));
  assert.ok(SRC.indexOf("updatePageHeader('analytics');\nbootMark('rendered')") > 0);
});
test("queuePushAction: той самий push_id іншим шляхом — дубль в обидва боки (здогад g:, потім справжній дотик; і навпаки)", () => {
  const mk = () => { const ran = [], diag = []; const c = buildSandbox({ syncCheck(){}, recOn: () => false, runPendingPushAction(src){ ran.push(src); }, pushApplyDiag(r, why){ diag.push(why); }, createPendingPush: (a) => ({ action: a }), handledPushStamps: [], handledPushIds: [], pendingPush: null },
    ['PUSH_PENDING_TTL_MS', 'isDuplicatePushStamp', 'queuePushAction']); return { c, ran, diag }; };
  const a = mk();
  assert.equal(a.c.queuePushAction({ type: 'other-actor-summary', push_id: PID, _at: 'g:' + PID }, 'resume-tap'), true);
  assert.equal(a.c.queuePushAction({ type: 'other-actor-summary', push_id: PID, _at: Date.now() }, 'idb-visible'), false);
  assert.deepEqual(a.ran, ['resume-tap']); assert.ok(a.diag.includes('duplicate-pid'));
  const b = mk();
  assert.equal(b.c.queuePushAction({ type: 'other-actor-summary', pushId: PID, _at: String(Date.now()) }, 'query'), true);
  assert.equal(b.c.queuePushAction({ type: 'other-actor-summary', push_id: PID, _at: 'g:' + PID }, 'resume-tap'), false);
  assert.deepEqual(b.ran, ['query']);
});
test('джерело: здогад не запускається на холодному старті за адресою з пуша (?pushAction) — дію ставить initApp', () => {
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const fn = SRC.slice(SRC.indexOf('function pushTapGuessCheck('), SRC.indexOf('function pushTapGuessCheck(') + 900);
  assert.ok(/pushAction=/.test(fn) && fn.indexOf('pushAction=') < fn.indexOf('readAndClearPushShown'));
});
