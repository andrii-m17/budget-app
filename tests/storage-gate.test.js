// Rev 2.32.454 (OFF-2, клас C): «брама сховища» — закрита брама нічого не пише, збій читання ≠ порожня база, один повтор зі свіжим з'єднанням, відновлення без затирання.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, evalInSandbox } = require('./extract');
const NAMES = ['LS_KEY_EXP', 'LS_KEY_INC', 'LS_KEY_DEBT', 'LS_KEY_BANKS', 'LS_KEY_INSTALLMENTS', 'LS_KEY_HIDDEN', 'LS_KEY_CATEGORIES', 'LS_KEY_SUBCATEGORIES', 'LS_KEY_SUBCATEGORY_PRIORITY', 'LS_KEY_DICTIONARY', 'LS_KEY_SCHEMA_VERSION', 'LS_KEY_IGNORED_DIVERGENCES', 'BACKUP_LS_KEYS',
  'IDB_LIB_URL', 'IDB_DB_NAME', 'IDB_STORE_NAME', 'IDB_DB_VERSION', 'isIdbLibraryReady', 'loadIdbLibrary', 'openIdbDatabase', 'idbWithTimeout', 'idbSafariWake', 'IDB_OPEN_TIMEOUT_MS', 'IDB_OP_TIMEOUT_MS', 'IDB_OPEN_FAIL_HOLD_MS', 'IDB_OPEN_STATE', 'idbAdapterGet', 'idbAdapterSet', 'idbAdapterRemove', 'DOMAIN_MIGRATION_KEYS', 'validateRawStorageValue', 'LS_KEY_MIGRATION_STATUS', 'getMigrationStatusMap', 'isDomainMigrated', 'markDomainMigrated',
  'STORAGE_CANARY_KEY', 'STORAGE_CANARY_LS', 'STORAGE_GATE', 'storageGateClosed', 'storageProtectedKeys', 'storageGateKind', 'storageGateRender', 'storageGateStartTimer', 'storageGateStopTimer', 'storageGateNotify', 'storageGet', 'storageGateMark', 'storageGateInit', 'storageWriteCanary', 'mtHideFailScreen', 'mtShowFailScreen', 'isCloudSessionReadyRaw', 'isCloudSessionReady',
  'loadExpenses', 'saveExpenses', 'shadowNormalizeList', 'storageRecover', 'storageIsQuotaError', 'storageQuotaNotice'];
function fakeLocalStorage(initial){ const map = new Map(Object.entries(initial || {})); return { getItem: k => map.has(k) ? map.get(k) : null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k), _map: map }; }
function fakeIdb(){
  const store = new Map(); const st = { failAll: false, failPutOnce: 0, puts: 0, opens: 0 };
  return { st, store, idb: { openDB: async function(){ st.opens++; if(st.failAll) throw new Error('IDB недоступна'); return { async get(s, k){ if(st.failAll) throw new Error('IDB недоступна'); return store.has(k) ? store.get(k) : undefined; }, async put(s, v, k){ if(st.failAll) throw new Error('IDB недоступна'); if(st.failPutOnce > 0){ st.failPutOnce--; throw new Error('з\'єднання втрачено'); } st.puts++; store.set(k, v); }, async delete(s, k){ store.delete(k); } }; } } };
}
function mk({ ls, migrated = ['expenses'], extra } = {}){
  const f = fakeIdb();
  const lsx = fakeLocalStorage(Object.assign({}, ls || {}));
  const status = {}; migrated.forEach(d => { status[d] = true; });
  lsx.setItem('budget_migration_status_v1', JSON.stringify(status));
  const ctx = buildSandbox({ localStorage: lsx, idb: f.idb, idbLoadPromise: null, idbDbPromise: null, expenses: [], recErr(){} , document: { getElementById: () => null }, setInterval: () => 1, clearInterval(){} }, NAMES);
  return { ctx, f, lsx };
}
const gate = (ctx) => JSON.parse(JSON.stringify(evalInSandbox(ctx, 'STORAGE_GATE')));
test('закрита брама: запис ключа даних відхиляється без жодного put; дрібні ключі (канарка) пишуться', async () => {
  const { ctx, f } = mk();
  ctx.storageGateMark('expenses', 'error');
  await assert.rejects(ctx.idbAdapterSet('budget_expenses_v1', '[1]'), /storage-gate/);
  assert.equal(f.st.puts, 0); assert.equal(f.store.size, 0);
  await ctx.idbAdapterSet('mt-canary', 'x'); assert.equal(f.store.get('mt-canary'), 'x');
});
test('збій читання (loadExpenses) закриває браму й НЕ пише; після повернення IndexedDB збережене не затерте порожніми даними', async () => {
  const { ctx, f } = mk();
  f.store.set('budget_expenses_v1', JSON.stringify([{ id: 'a', amount: 5 }]));
  f.st.failAll = true;
  await ctx.loadExpenses();
  assert.equal(ctx.expenses.length, 0, 'у пам\'яті порожньо');
  assert.equal(gate(ctx).domains.expenses, 'error');
  f.st.failAll = false; // X2: IndexedDB повернулась посеред сесії
  const r = await ctx.saveExpenses();
  assert.equal(r.success, false, 'запис відхилено бра­мою');
  assert.equal(f.store.get('budget_expenses_v1'), JSON.stringify([{ id: 'a', amount: 5 }]), 'збережене не затерто');
  assert.equal(f.st.puts, 0);
});
test('один повтор зі свіжим з\'єднанням: перший put впав → другий проходить, брама відкрита; два збої поспіль → writeFailed і відмова', async () => {
  const { ctx, f } = mk();
  f.st.failPutOnce = 1;
  await ctx.idbAdapterSet('budget_expenses_v1', '[]');
  assert.equal(f.store.get('budget_expenses_v1'), '[]'); assert.equal(gate(ctx).writeFailed, false);
  f.st.failPutOnce = 2;
  await assert.rejects(ctx.idbAdapterSet('budget_expenses_v1', '[2]'), /з'єднання втрачено/);
  assert.equal(gate(ctx).writeFailed, true); assert.equal(f.store.get('budget_expenses_v1'), '[]');
  await assert.rejects(ctx.idbAdapterSet('budget_expenses_v1', '[3]'), /storage-gate/);
});
test('брама не чіпає домени, що ще не мігровані (збій запису під час міграції лишає домен на localStorage)', async () => {
  const { ctx, f } = mk({ migrated: [] });
  f.st.failAll = true;
  await assert.rejects(ctx.idbAdapterSet('budget_expenses_v1', '[]'));
  assert.equal(gate(ctx).writeFailed, false);
});
test('storageGateInit: канарка є — брама відкрита; канарки нема, мітка в localStorage є — «порожньо» (не помилка); читання впало — «помилка»', async () => {
  let t = mk(); t.f.store.set('mt-canary', 'x'); t.f.store.set('budget_categories_v1', '[]'); await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, {});
  t = mk(); t.f.store.set('mt-canary', 'x'); await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, { storage: 'empty' }, 'канарка є, категорій нема — часткове очищення');
  t = mk({ ls: { 'mt-canary-v1': '1' } }); await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, { storage: 'empty' });
  t = mk(); t.f.st.failAll = true; await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, { storage: 'error' });
});
test('storageGateInit: пристрій до OFF-2 — порожній IndexedDB + стара копія в localStorage = «порожньо»; дані в IndexedDB — гаразд; чистий перший запуск — гаразд (порожньо законно)', async () => {
  let t = mk({ ls: { 'budget_expenses_v1': '[{"id":"a"}]' } }); await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, { storage: 'empty' });
  t = mk({ ls: { 'budget_expenses_v1': '[{"id":"a"}]' } }); t.f.store.set('budget_expenses_v1', '[{"id":"a"}]'); await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, {});
  t = mk(); await t.ctx.storageGateInit(); assert.deepEqual(gate(t.ctx).domains, {}, 'перший запуск без даних — без екрана');
});
test('isCloudSessionReady: закрита брама вимикає синхронізацію (виняток — завантаження з хмари); isCloudSessionReadyRaw не залежить від брами', () => {
  const { ctx } = mk();
  ctx.cloudSession = { user: { id: 'u' } }; ctx.cloudFamilyId = 'f'; ctx.isSupabaseSdkReady = () => true;
  assert.equal(ctx.isCloudSessionReady(), true);
  ctx.storageGateMark('expenses', 'error');
  assert.equal(ctx.isCloudSessionReady(), false); assert.equal(ctx.isCloudSessionReadyRaw(), true);
  evalInSandbox(ctx, 'STORAGE_GATE.cloudSeed = true'); assert.equal(ctx.isCloudSessionReady(), true);
});

// ---- storageRecover (рев'ю: брама лишається закритою на весь час відновлення) ----
function mkRecover({ ls, flushOk = true, reloadMarks = null } = {}){
  const t = mk({ ls }); const log = [];
  const ctx = buildSandbox({ localStorage: t.ctx && null, idbDbPromise: null }, []); // не використовується
  const f = fakeIdb(); const lsx = fakeLocalStorage(Object.assign({}, ls || {})); lsx.setItem('budget_migration_status_v1', JSON.stringify({ expenses: true }));
  const c = buildSandbox({ localStorage: lsx, idb: f.idb, idbLoadPromise: null, idbDbPromise: null, expenses: [], recErr(){}, document: { getElementById: () => null }, setInterval: () => 1, clearInterval(){},
    reloadFromStorage: async function(){ log.push('reload'); c.writeProbe = await c.idbAdapterSet('budget_expenses_v1', '[]').then(() => 'written', e => e.message); if(reloadMarks) c.storageGateMark(reloadMarks, 'error'); },
    storageFlushAll: async function(){ log.push('flush'); return flushOk; },
    storageGateOpened: function(why){ log.push('opened:' + why); evalInSandbox(c, 'STORAGE_GATE.domains = {}; STORAGE_GATE.writeFailed = false'); },
  }, NAMES.concat(['storageGateRetry']));
  return { c, f, log };
}
test('storageRecover: на час відновлення брама закрита (запис у вікні перечитування відхилено), успіх → записати все назад і відкрити', async () => {
  const { c, f, log } = mkRecover(); f.store.set('mt-canary', 'x'); f.store.set('budget_categories_v1', '[]');
  c.storageGateMark('expenses', 'error');
  await c.storageRecover();
  assert.deepEqual(log, ['reload', 'flush', 'opened:recovered']);
  assert.equal(c.writeProbe, 'storage-gate', 'під час перечитування запис відхилено');
  assert.equal(f.st.puts, 0, 'нічого не записано в обхід брами');
  assert.equal(gate(c).busy, false);
});
test('storageRecover: збій читання під час перечитування → брама лишається закритою, запису всього назад нема', async () => {
  const { c, f, log } = mkRecover({ reloadMarks: 'incomes' }); f.store.set('mt-canary', 'x'); f.store.set('budget_categories_v1', '[]');
  c.storageGateMark('expenses', 'error');
  await c.storageRecover();
  assert.deepEqual(log, ['reload']); assert.equal(gate(c).domains.incomes, 'error');
});
test('storageRecover: лише збій запису (пам\'ять справна) → без перечитування, записати все назад; невдача лишає writeFailed', async () => {
  let t = mkRecover(); evalInSandbox(t.c, 'STORAGE_GATE.writeFailed = true');
  await t.c.storageRecover(); assert.deepEqual(t.log, ['flush', 'opened:recovered']);
  t = mkRecover({ flushOk: false }); evalInSandbox(t.c, 'STORAGE_GATE.writeFailed = true');
  await t.c.storageRecover(); assert.deepEqual(t.log, ['flush']); assert.equal(gate(t.c).writeFailed, true);
});
test('storageRecover: «порожньо» (канарка в localStorage є, в IndexedDB нема) лишається закритою — без перечитування і без засівання', async () => {
  const { c, log } = mkRecover({ ls: { 'mt-canary-v1': '1' } });
  c.storageGateMark('storage', 'empty');
  await c.storageRecover(); await c.storageRecover();
  assert.deepEqual(log, []); assert.deepEqual(gate(c).domains, { storage: 'empty' });
});

// ---- квота (рішення чату 1.12) ----
test('QuotaExceededError: брама НЕ закривається, сталий червоний тост рівно раз, синхронізація не вимикається; інша помилка запису закриває браму як раніше', async () => {
  const f = fakeIdb(); const lsx = fakeLocalStorage({}); lsx.setItem('budget_migration_status_v1', JSON.stringify({ expenses: true }));
  const toasts = [];
  const ctx = buildSandbox({ localStorage: lsx, idb: f.idb, idbLoadPromise: null, idbDbPromise: null, expenses: [], recErr(){}, document: { getElementById: () => null }, setInterval: () => 1, clearInterval(){}, showToast: o => toasts.push(o) }, NAMES);
  const quota = () => { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; return e; };
  const origOpen = f.idb.openDB;
  f.idb.openDB = async function(){ const db = await origOpen(); return { get: db.get, delete: db.delete, put: async () => { throw quota(); } }; };
  await assert.rejects(ctx.idbAdapterSet('budget_expenses_v1', '[]'), /quota/);
  await assert.rejects(ctx.idbAdapterSet('budget_expenses_v1', '[1]'), /quota/);
  assert.equal(gate(ctx).writeFailed, false); assert.deepEqual(gate(ctx).domains, {}); assert.equal(ctx.storageGateClosed(), false);
  assert.equal(toasts.length, 1); assert.equal(toasts[0].kind, 'error'); assert.equal(toasts[0].sticky, true);
  assert.equal(toasts[0].title, 'На пристрої закінчилось місце для даних — нові зміни зберігаються лише в хмарі');
  ctx.cloudSession = { user: { id: 'u' } }; ctx.cloudFamilyId = 'f'; ctx.isSupabaseSdkReady = () => true;
  assert.equal(ctx.isCloudSessionReady(), true, 'синхронізація працює');
  assert.equal(ctx.storageIsQuotaError({ code: 22 }), true); assert.equal(ctx.storageIsQuotaError(new Error('boom')), false);
});
