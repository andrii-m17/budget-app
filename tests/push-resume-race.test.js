// Rev 2.32.531 (MT-01): дотик до пуша зі згорнутого застосунку не відкривав Журнал (звіт MT-1209-9325: ні push-msg, ні запису з IndexedDB).
// Причина: сторінка перечитувала запасний запис IndexedDB лише раз, у момент visibilitychange, а iOS повертає застосунок на екран раніше, ніж
// notificationclick у service worker встигає записати дію; повідомлення postMessage до згорнутого вікна не дійшло. Тепер — кілька повторних
// перевірок протягом ≈ 3 с після повернення; service worker шукає вікна й серед неконтрольованих.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const SW = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function env(){
  const handled = [], rafQueue = [], timers = [];
  let idb = null;
  const g = {
    document: { visibilityState: 'visible', activeElement: null }, handled, pendingPush: null, handledPushStamps: [], debugRecordingActive: false,
    performance: { now: () => 0 }, requestAnimationFrame: fn => rafQueue.push(fn),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    handlePushAction: async a => { handled.push(a.type); return true; }, syncCheck(){}, markPushNotificationsRead(){},
    readAndClearPendingPushAction: () => { const a = idb; idb = null; return Promise.resolve(a); },
  };
  const c = buildSandbox(g, ['PUSH_PENDING_TTL_MS', 'PUSH_IDB_RECHECK_MS', 'pushApplyDiag', 'createPendingPush', 'pendingPushState', 'shouldRunPendingPush', 'isDuplicatePushStamp', 'queuePushAction', 'runPendingPushAction', 'checkPendingPushFromIdb', 'pushResumeCheck']);
  c.setIdb = a => { idb = a; };
  c.timers = timers;
  c.flush = async () => { for(let i = 0; i < 4; i++){ rafQueue.splice(0).forEach(f => f()); await new Promise(r => setImmediate(r)); } };
  return c;
}
test('MT-01: запис з’являється в IndexedDB уже ПІСЛЯ повернення на екран — повторна перевірка його підхоплює, дія виконується один раз', async () => {
  const c = env();
  c.pushResumeCheck('visible');
  await c.flush();
  assert.equal(c.handled.length, 0, 'перша перевірка: запису ще нема');
  c.setIdb({ type: 'other-actor-summary', target: 'journal', _at: String(Date.now()) }); // SW записав дію із запізненням
  const delays = c.timers.map(t => t.ms);
  assert.ok(delays.length >= 2 && Math.max.apply(null, delays) >= 2000 && Math.max.apply(null, delays) <= 4000, 'кілька повторів у межах ≈ 3 с: ' + delays.join(','));
  for(const t of c.timers.splice(0)){ t.fn(); await c.flush(); }
  assert.deepEqual(JSON.parse(JSON.stringify(c.handled)), ['other-actor-summary']);
});
test('MT-01: повернення на екран без дотику до пуша — повтори нічого не виконують', async () => {
  const c = env();
  c.pushResumeCheck('visible');
  for(const t of c.timers.splice(0)){ t.fn(); await c.flush(); }
  assert.equal(c.handled.length, 0);
});
test('MT-01: visibilitychange і pageshow запускають повторну перевірку (а не одноразову)', () => {
  assert.match(SRC, /if\(document\.visibilityState === 'visible'\)\{ runPendingPushAction\('visible'\); pushResumeCheck\('visible'\); pushTapGuessCheck\('visible'\); \}/);
  assert.match(SRC, /window\.addEventListener\('pageshow', function\(\)\{ runPendingPushAction\('pageshow'\); pushResumeCheck\('pageshow'\); pushTapGuessCheck\('pageshow'\);/);
});
test('MT-01: notificationclick шукає вікна разом із неконтрольованими (includeUncontrolled)', async () => {
  const handlers = {}; const calls = [];
  const sandbox = { self: null, caches: { keys: async () => [], delete: async () => true }, console: { log(){}, warn(){}, error(){} }, Promise, setTimeout, clearTimeout, Date,
    indexedDB: { open(){ const r = {}; setTimeout(() => { r.error = new Error('no idb'); r.onerror && r.onerror(); }, 0); return r; } } };
  sandbox.self = { addEventListener(n, fn){ handlers[n] = fn; }, registration: { showNotification(){ return Promise.resolve(); } }, skipWaiting(){},
    clients: { matchAll: async (o) => { calls.push(o); return []; }, claim: async () => {}, openWindow(){ return Promise.resolve({}); } } };
  vm.createContext(sandbox); vm.runInContext(SW, sandbox);
  const waits = [];
  handlers.notificationclick({ notification: { close(){}, data: { type: 'other-actor-summary', target: 'journal' }, tag: 'x' }, waitUntil(p){ waits.push(p); } });
  await Promise.allSettled(waits);
  assert.ok(calls.length >= 1 && calls.every(o => o && o.type === 'window' && o.includeUncontrolled === true), JSON.stringify(calls));
});
test('MT-01 (рев\'ю): фокус і push-action лише вікнам в області застосунку (інший сайт того ж домену — ні)', async () => {
  const handlers = {}; const opened = [];
  const mk = (url) => { const c = { url, visibilityState: 'visible', messages: [], focused: false }; c.focus = () => { c.focused = true; return Promise.resolve(c); }; c.postMessage = m => c.messages.push(m); return c; };
  const other = mk('https://example.github.io/other-site/'), app = mk('https://example.github.io/budget-app/index.html');
  const sandbox = { self: null, caches: { keys: async () => [], delete: async () => true }, console: { log(){}, warn(){}, error(){} }, Promise, setTimeout, clearTimeout, Date,
    indexedDB: { open(){ const r = {}; setTimeout(() => { r.error = new Error('no idb'); r.onerror && r.onerror(); }, 0); return r; } } };
  sandbox.self = { addEventListener(n, fn){ handlers[n] = fn; }, registration: { scope: 'https://example.github.io/budget-app/', showNotification(){ return Promise.resolve(); } }, skipWaiting(){},
    clients: { matchAll: async () => [other, app], claim: async () => {}, openWindow(u){ opened.push(u); return Promise.resolve({}); } } };
  vm.createContext(sandbox); vm.runInContext(SW, sandbox);
  const waits = [];
  handlers.notificationclick({ notification: { close(){}, data: { type: 'other-actor-summary', target: 'journal' }, tag: 'x' }, waitUntil(p){ waits.push(p); } });
  await Promise.allSettled(waits);
  assert.ok(app.focused && app.messages.some(m => m.type === 'push-action'));
  assert.ok(!other.focused && other.messages.length === 0);
});
