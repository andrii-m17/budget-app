// Rev 2.32.562 (ONLINE-FLUSH, клас C): поява мережі з невідправленими правками рахунків/довідників — перевірка без обмеження інтервалу 30 с; без них — як раніше (з обмеженням).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
function sb(dirty){
  const log = { checks: [], autosync: 0 };
  const ctx = buildSandbox({
    cloudSession: { user: { id: 'u' } }, cloudFamilyId: 'f', cloudRecoverSession: function(){ return Promise.resolve(null); }, updateOnlineStatusUI: function(){}, nameDomainsHaveDirty: function(){ return dirty; },
    syncCheck: function(r, o){ log.checks.push({ r: r, force: !!(o && o.force) }); return Promise.resolve(null); },
    autoSyncStale: function(){ log.autosync++; return Promise.resolve(null); },
  }, ['onOnlineSync']);
  return { ctx, log };
}
test('офлайн-правка картки/ОЧ: перевірка з force (не чекає 30 с), далі записи', async function(){
  const s = sb(true); await s.ctx.onOnlineSync();
  assert.deepEqual(s.log.checks, [{ r: 'online', force: true }]); assert.equal(s.log.autosync, 1);
});
test('без правок рахунків: як раніше — з обмеженням інтервалу', async function(){
  const s = sb(false); await s.ctx.onOnlineSync();
  assert.deepEqual(s.log.checks, [{ r: 'online', force: false }]); assert.equal(s.log.autosync, 1);
});
