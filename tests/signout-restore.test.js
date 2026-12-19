// Rev 2.32.22 (W, A1-1 / A1-4) — вихід з акаунта чистить пристрій; бекап не воскрешає видалене назавжди. Імітований Cloud/сховище.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();

function fakeStorage(init){
  const m = new Map(Object.entries(init || {}));
  return { getItem: function(k){ return m.has(k) ? m.get(k) : null; }, setItem: function(k, v){ m.set(k, String(v)); }, removeItem: function(k){ m.delete(k); }, _m: m };
}

// ---------- чисті рішення ----------
test('SIGNOUT-2: діалог виходу без збереження копії; перед виходом досилання незбережених змін і попередження', async function(){
  const c = buildSandbox({}, ['signOutConfirmText']);
  assert.match(c.signOutConfirmText(), /у хмарі вони лишаються/);
  assert.ok(!/копі/.test(c.signOutConfirmText()));
  assert.match(SRC, /Деякі зміни ще не відправлено на сервер\. Якщо вийти зараз, вони зникнуть з цього телефона\./);
  assert.ok(!/downloadBackupBlob|shouldOfferBackupBeforeSignOut/.test(SRC.match(/async function signOutCloudAccount\(\)\{[\s\S]*?\n\}/)[0]));
  const mk = function(o){
    const calls = [];
    const g = { calls, expenses: o.stale ? [{ updatedAt: 'b', syncedUpdatedAt: 'a' }] : [], incomes: [], debts: [], navigator: { onLine: o.online !== false },
      isCloudWriteReady: function(){ return true; },
      autoSyncStale: async function(){ calls.push('flush'); if(o.flushOk){ g.expenses.splice(0); } },
      getSupabaseClient: function(){ return { auth: { getSession: async function(){ return o.sessErr ? { data: { session: null }, error: { name: 'AuthRetryableFetchError' } } : { data: { session: {} } }; } } }; } };
    return { g, c: buildSandbox(g, ['isStaleRecord', 'autoSyncPlan', 'signOutPreflight']), calls };
  };
  let t = mk({ stale: false });  assert.deepEqual((function(r){ return { pending: r.pending, offline: r.offline }; })(await t.c.signOutPreflight()), { pending: 0, offline: false }); assert.deepEqual(JSON.parse(JSON.stringify(t.calls)), []);
  t = mk({ stale: true, flushOk: true }); assert.deepEqual((function(r){ return { pending: r.pending, offline: r.offline }; })(await t.c.signOutPreflight()), { pending: 0, offline: false }); assert.deepEqual(JSON.parse(JSON.stringify(t.calls)), ['flush']);
  t = mk({ stale: true, flushOk: false }); assert.deepEqual((function(r){ return { pending: r.pending, offline: r.offline }; })(await t.c.signOutPreflight()), { pending: 1, offline: false });
  t = mk({ stale: true, online: false }); assert.deepEqual((function(r){ return { pending: r.pending, offline: r.offline }; })(await t.c.signOutPreflight()), { pending: 1, offline: true }); assert.deepEqual(JSON.parse(JSON.stringify(t.calls)), []);
  t = mk({ stale: false, sessErr: true }); assert.deepEqual((function(r){ return { pending: r.pending, offline: r.offline }; })(await t.c.signOutPreflight()), { pending: 0, offline: true });
});

// ---------- W1/W2: вихід A -> вхід B ----------
const LS = {
  LS_KEY_EXP: 'budget_expenses_v1', LS_KEY_INC: 'budget_incomes_v1', LS_KEY_DEBT: 'budget_debts_v1', LS_KEY_BANKS: 'budget_bankaccounts_v1',
  LS_KEY_INSTALLMENTS: 'budget_installmentaccounts_v1', LS_KEY_HIDDEN: 'budget_debthidden_v1', LS_KEY_CATEGORIES: 'budget_categories_v1',
  LS_KEY_SUBCATEGORIES: 'budget_subcategories_v1', LS_KEY_SUBCATEGORY_PRIORITY: 'budget_subcategory_priority_v1', LS_KEY_DICTIONARY: 'budget_dictionary_v1',
  LS_KEY_SCHEMA_VERSION: 'budget_schema_version_v1', LS_KEY_IGNORED_DIVERGENCES: 'budget_ignored_divergences_v1',
  LS_KEY_DRAFT: 'budget_expense_draft_v1', LS_KEY_RESTORE_PENDING: 'budget_restore_pending_v1', LS_KEY_PURGED_TAXONOMY: 'budget_purged_taxonomy_v1', LS_KEY_PURGED_ACCOUNTS: 'budget_purged_accounts_v1',
  LS_KEY_PURGED_RECORDS: 'budget_purged_records_v1', LS_KEY_PURGED_CKPT: 'budget_purged_ckpt_v1', LS_KEY_SYNC_MARKERS: 'budget_sync_markers_v1', LS_KEY_SYNC_HEADS: 'budget_sync_heads_v1', LS_KEY_CLOUD_FAMILY_ID: 'budget_cloud_family_id_v1', LS_KEY_NOTIF_READ_QUEUE: 'budget_notif_read_queue_v1', LS_KEY_AUTHOR_BACKFILL: 'budget_author_backfill_v1',
};
function signOutSandbox(opts){
  const o = opts || {};
  const calls = [];
  const globals_inserts = [];
  const storage = fakeStorage(Object.fromEntries(Object.values(LS).map(function(k){ return [k, '"данi A"']; })));
  storage.setItem('budget_theme_v1', 'dark'); storage.setItem('budget_migration_status_v1', '{"categories":true}');
  const idbRemoved = [];
  const DOMAIN_MIGRATION_KEYS = { categories: [LS.LS_KEY_CATEGORIES], expenses: [LS.LS_KEY_EXP] };
  const globals = Object.assign({
    localStorage: storage, DOMAIN_MIGRATION_KEYS, calls, idbRemoved,
    isDomainMigrated: function(d){ return d === 'categories'; },
    idbAdapterRemove: async function(k){ idbRemoved.push(k); },
    BACKUP_LS_KEYS: [LS.LS_KEY_EXP, LS.LS_KEY_INC, LS.LS_KEY_DEBT, LS.LS_KEY_BANKS, LS.LS_KEY_INSTALLMENTS, LS.LS_KEY_HIDDEN, LS.LS_KEY_CATEGORIES, LS.LS_KEY_SUBCATEGORIES, LS.LS_KEY_SUBCATEGORY_PRIORITY, LS.LS_KEY_DICTIONARY, LS.LS_KEY_SCHEMA_VERSION, LS.LS_KEY_IGNORED_DIVERGENCES],
    navigator: { onLine: true, serviceWorker: undefined },
    cloudSession: { user: { id: 'A' } },
    debugRecordingActive: false, performance: { now: function(){ return 0; } },
    showTextToast: function(t){ calls.push('toast'); },
    location: { reload: function(){ calls.push('reload'); } },
    isCloudWriteReady: function(){ return true; }, buildDebugLogDevice: function(){ return { ua: 'x' }; }, APP_VERSION: '9.9.9', SUPABASE_SDK_URL: './vendor/x.js', cloudFamilyId: 'F', inserts: [],
    getSupabaseClient: function(){
      return {
        from: function(t){ return { insert: async function(row){ calls.push('insert:' + t); globals_inserts.push(row); return { error: null }; } }; },
        auth: {
          signOut: async function(){ calls.push('signOut'); },
          getSession: async function(){ return { data: { session: o.stillSignedIn ? { user: { id: 'A' } } : null } }; },
        },
      };
    },
  }, Object.fromEntries(Object.entries(LS)));
  const c = buildSandbox(globals, ['accountLocalStorageKeys', 'clearLocalAccountData', 'STORAGE_CANARY_LS', 'STORAGE_CANARY_KEY', 'revokeDevicePushSubscription', 'reportSignOutFallback', 'performSignOut']);
  return { c, storage, calls, idbRemoved, inserts: globals_inserts };
}
test('W1: clearLocalAccountData прибирає всі ключі акаунта, лишає тему й статус міграції, чистить IndexedDB мігрованих доменів', async function(){
  const { c, storage, idbRemoved } = signOutSandbox();
  await c.clearLocalAccountData();
  Object.values(LS).forEach(function(k){ assert.equal(storage.getItem(k), null, k); });
  assert.equal(storage.getItem('budget_theme_v1'), 'dark');
  assert.equal(storage.getItem('budget_migration_status_v1'), '{"categories":true}');
  assert.deepEqual(idbRemoved, ['mt-canary', LS.LS_KEY_CATEGORIES]); // Rev 2.32.454 (OFF-2): канарка сховища знімається при виході
});
test('W1: performSignOut — порядок: підписка → signOut → очищення → перезапуск; сесія лишилась — нічого не чиститься', async function(){
  const ok = signOutSandbox();
  await ok.c.performSignOut();
  assert.deepEqual(ok.calls, ['signOut', 'reload']);
  assert.equal(ok.storage.getItem(LS.LS_KEY_EXP), null);
  const fail = signOutSandbox({ stillSignedIn: true });
  await fail.c.performSignOut();
  assert.deepEqual(fail.calls, ['signOut', 'insert:client_debug_logs', 'signOut', 'toast']);
  assert.equal(fail.inserts.length, 1); // один запис на збій, без запису діагностики
  assert.equal(fail.inserts[0].scenario, 'signout-fallback');
  assert.equal(fail.inserts[0].events[0].type, 'signout-fallback');
  assert.equal(fail.inserts[0].events[0].app, '9.9.9');
  assert.ok(!JSON.stringify(fail.inserts[0]).match(/token/i)); // Rev 2.32.251: після збою — повторний локальний вихід, помилка лише якщо й він не допоміг
  assert.notEqual(fail.storage.getItem(LS.LS_KEY_EXP), null); // нічого не очищено, якщо вийти не вдалось
});
test('W2: усі LS_KEY_* (крім теми й статусу міграції) входять у список очищення', function(){
  const keys = [...SRC.matchAll(/const (LS_KEY_[A-Z_]+) = '/g)].map(function(m){ return m[1]; }).filter(function(k){ return k !== 'LS_KEY_THEME' && k !== 'LS_KEY_MIGRATION_STATUS'; });
  const fn = SRC.match(/function accountLocalStorageKeys\(\)\{([\s\S]*?)\n\}/)[1];
  const bk = SRC.match(/const BACKUP_LS_KEYS = \[([\s\S]*?)\];/)[1];
  keys.forEach(function(k){ assert.ok(fn.indexOf(k) !== -1 || bk.indexOf(k) !== -1, 'ключ не очищається при виході: ' + k); });
});
test('W2: вхід B — підписка через claim_push_subscription (не прямий upsert), чужі дані A не лишаються', function(){
  const m = SRC.match(/async function requestPushSubscription\(\)\{([\s\S]*?)\n\}/)[1];
  assert.match(m, /rpc\('claim_push_subscription', \{ p_endpoint: sub\.endpoint, p_p256dh: keys\.p256dh, p_auth: keys\.auth \}\)/);
  assert.ok(!/from\('push_subscriptions'\)\.upsert/.test(m));
});

// ---------- W3: бекап не воскрешає видалене назавжди ----------
function restoreSandbox(purged, localExpenses){
  const storage = fakeStorage(purged ? { budget_purged_records_v1: JSON.stringify(purged) } : {});
  const pushed = [];
  const g = {
    localStorage: storage, expenses: localExpenses || [], incomes: [], pushed,
    restoreFilteredCount: 0, LS_KEY_PURGED_RECORDS: 'budget_purged_records_v1', PURGED_RECORDS_LIMIT: 3000,
    isCloudSessionReady: function(){ return false; },
    UUID_FORMAT_RE: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    saveExpenses: async function(){ return { success: true }; }, saveIncomes: async function(){ return { success: true }; },
    ensureExpenseIdentity: async function(){}, ensureIncomeIdentity: async function(){},
    pushExpensesBatched: async function(l){ l.forEach(function(r){ pushed.push(r.id); }); return { pushed: l.length, failed: 0 }; },
    pushIncomesBatched: async function(l){ l.forEach(function(r){ pushed.push(r.id); }); return { pushed: l.length, failed: 0 }; },
    pullExpensesCore: async function(){}, pullIncomesCore: async function(){},
  };
  const c = buildSandbox(g, ['filterPurgedRecords', 'readPurgedRecords', 'rememberPurgedRecord', 'dropPurgedFromBackup', 'restoreExpensesFromBackup', 'restoreIncomesFromBackup']);
  return c;
}
const ID1 = '11111111-1111-4111-8111-111111111111', ID2 = '22222222-2222-4222-8222-222222222222';
const rec = function(id, extra){ return Object.assign({ id: id, date: '2026-09-01', name: 'X', amount: 100, createdAt: '2026-09-01T10:00:00Z', updatedAt: '2026-09-01T10:00:00Z' }, extra || {}); };
test('W3: витрата з журналу видалених назавжди не повертається з бекапу і не пушиться; інші додаються', async function(){
  const c = restoreSandbox([{ kind: 'expense', id: ID1 }]);
  const res = await c.restoreExpensesFromBackup(JSON.stringify([rec(ID1), rec(ID2)]));
  assert.equal(res.added, 1);
  assert.deepEqual(c.pushed, [ID2]);
  assert.equal(c.restoreFilteredCount, 1);
});
test('W3: те саме для доходів; журнал іншого виду (word) витрату не чіпає', async function(){
  const c = restoreSandbox([{ kind: 'income', id: ID1 }, { kind: 'word', id: ID2 }]);
  const r1 = await c.restoreIncomesFromBackup(JSON.stringify([rec(ID1)]));
  assert.equal(r1.added, 0);
  const r2 = await c.restoreExpensesFromBackup(JSON.stringify([rec(ID2)]));
  assert.equal(r2.added, 1);
});
test('W3: запис у Корзині (tombstone) не повертається в живі навіть новішим бекапом', async function(){
  const local = [rec(ID1, { deletedAt: '2026-09-02T10:00:00Z', updatedAt: '2026-09-02T10:00:00Z' })];
  const c = restoreSandbox(null, local);
  const res = await c.restoreExpensesFromBackup(JSON.stringify([rec(ID1, { updatedAt: '2026-09-05T10:00:00Z' })]));
  assert.equal(res.updated, 0);
  assert.ok(c.expenses[0].deletedAt);
});
test('W3: слово видаляється за id або cloudId; бекап з тим самим cloudId відсікається', function(){
  const c = restoreSandbox([{ kind: 'word', id: 'w-local', cloudId: 'cw-1' }]);
  const kept = c.filterPurgedRecords([{ id: 'x1', cloudId: 'cw-1' }, { id: 'w-local' }, { id: 'ok' }], c.readPurgedRecords(), 'word');
  assert.deepEqual(kept.map(function(r){ return r.id; }), ['ok']);
});
test('W3: removeTrashLocally запам\'ятовує expense/income/word (і чуже видалення при reconcile)', function(){
  assert.match(SRC, /rememberPurgedRecord\(type, arr\[at\]\.id, arr\[at\]\.cloudId\)/);
});

test('SIGNOUT-2 / OFF-1: SDK Supabase — власна копія точної версії у vendor/ (не плаваюче @2, не CDN)', function(){
  const m = SRC.match(/const SUPABASE_SDK_URL = '([^']+)'/);
  assert.ok(m, 'адреса SDK знайдена');
  assert.match(m[1], /^\.\/vendor\/supabase-js-\d+\.\d+\.\d+\.umd\.min\.js$/);
  assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '..', m[1].slice(2))), 'файл існує');
});

// Rev 2.32.569 (SIGNOUT-PENDING): перед виходом рахуються й досилаються картки/ОЧ/довідники (nameDomainsHaveDirty) і черга «Повторити»; текст називає, що загубиться.
test('SIGNOUT-PENDING: невідправлені картки й черга «Повторити» дають попередження; спершу спроба дослати', async function(){
  const mk = function(o){
    const calls = [];
    const g = { calls, SIGNOUT_UNSENT_TEXT: 'Деякі зміни ще не відправлено.', expenses: [], incomes: [], debts: [], navigator: { onLine: o.online !== false }, ADD_EXPENSE_PENDING: o.retry ? [{ id: 'x' }] : [],
      isCloudWriteReady: function(){ return true; }, showTextToast: function(){},
      nameDomainsHaveDirty: function(){ return !!g.dirty; }, dirty: !!o.dirty,
      syncCheck: async function(){ calls.push('sync'); if(o.syncOk) g.dirty = false; },
      retryPendingExpenses: async function(){ calls.push('retry'); if(o.retryOk) g.ADD_EXPENSE_PENDING.splice(0); },
      autoSyncStale: async function(){ calls.push('flush'); },
      getSupabaseClient: function(){ return { auth: { getSession: async function(){ return { data: { session: {} } }; } } }; } };
    return { g, c: buildSandbox(g, ['isStaleRecord', 'autoSyncPlan', 'signOutPreflight', 'signOutUnsentText']), calls };
  };
  let t = mk({ dirty: true, syncOk: false });
  let r = await t.c.signOutPreflight();
  assert.equal(r.pending, 1); assert.equal(r.accounts, true); assert.deepEqual(JSON.parse(JSON.stringify(t.calls)), ['sync']);
  assert.match(t.c.signOutUnsentText(r), /карток, розстрочок/);
  t = mk({ dirty: true, syncOk: true }); r = await t.c.signOutPreflight(); assert.equal(r.pending, 0);
  t = mk({ retry: true, retryOk: false }); r = await t.c.signOutPreflight();
  assert.equal(r.pending, 1); assert.equal(r.retry, 1); assert.match(t.c.signOutUnsentText(r), /«Повторити»/);
  t = mk({ retry: true, retryOk: true }); r = await t.c.signOutPreflight(); assert.equal(r.pending, 0);
  t = mk({ dirty: true, online: false }); r = await t.c.signOutPreflight();
  assert.equal(r.pending, 1); assert.equal(r.offline, true); assert.deepEqual(JSON.parse(JSON.stringify(t.calls)), []);
});
