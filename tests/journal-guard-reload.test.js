// JOURNAL-GUARD п.4 (Rev 2.32.664): оновлення PWA не перезавантажує сторінку, поки є незбережене.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['isSafeToReload', 'shouldShowUpdateBanner', 'shouldDeferSwReload']);
test('shouldDeferSwReload: брудна форма/рядок відкладає перезавантаження; чисто — ні', function(){
  assert.equal(c.shouldDeferSwReload({ dirty: true }), true);
  assert.equal(c.shouldDeferSwReload({ dirty: false, drawerOpen: true }), false); // відкрита, але чиста шторка не блокує controllerchange
  assert.equal(c.shouldDeferSwReload({}), false);
  assert.equal(c.shouldDeferSwReload(null), false);
});
test('isSafeToReload / банер оновлення: брудний рядок Журналу теж блокує кнопку', function(){
  assert.equal(c.isSafeToReload({ dirty: true }), false);
  assert.equal(c.isSafeToReload({}), true);
  assert.equal(c.shouldShowUpdateBanner({ waiting: true, dirty: true }), false);
});
