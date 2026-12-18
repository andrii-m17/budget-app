// Rev 2.32.632 (SETTINGS-TRUE, клас C): налаштування сповіщень і тема — остання дія виграє, відкат лише свого поля, правдива позначка, невідомий стан не видається за збережений (синтетичні дані).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const j = v => JSON.parse(JSON.stringify(v));
test('відкат лише поля, що впало: інше поле, збережене за цей час, лишається', () => {
  const c = buildSandbox({}, ['notifSettingsRevertKeys']);
  const cur = { hide_details: true, notifications_enabled: false, weekly: true };
  const out = j(c.notifSettingsRevertKeys(cur, { hide_details: true }, { hide_details: false, notifications_enabled: true, weekly: true }));
  assert.deepEqual(out, { hide_details: false, notifications_enabled: false, weekly: true });
});
test('остання підтверджена дія виграє: застарілий номер запиту поле не чіпає', () => {
  const c = buildSandbox({}, ['NOTIF_SET_SEQ', 'notifSettingBegin', 'notifSettingIsLatest']);
  const a = c.notifSettingBegin({ weekly: true }), b = c.notifSettingBegin({ weekly: false });
  assert.equal(c.notifSettingIsLatest({ weekly: true }, a), false);
  assert.equal(c.notifSettingIsLatest({ weekly: false }, b), true);
  const d = c.notifSettingBegin({ other: 1 });
  assert.equal(c.notifSettingIsLatest({ other: 1 }, d), true);
  assert.equal(c.notifSettingIsLatest({ weekly: false }, b), true); // чуже поле не скидає
});
test('позначка «Сповіщення»: дозвіл + головний перемикач', () => {
  const c = buildSandbox({}, ['notifStateLabel']);
  assert.equal(c.notifStateLabel({ supported: true, permission: 'granted' }, { notifications_enabled: true }), 'Увімкнено');
  assert.equal(c.notifStateLabel({ supported: true, permission: 'granted' }, { notifications_enabled: false }), 'Вимкнено в застосунку');
  assert.equal(c.notifStateLabel({ supported: true, permission: 'denied' }, { notifications_enabled: true }), 'Вимкнено в налаштуваннях iOS');
  assert.equal(c.notifStateLabel({ supported: true, permission: 'default' }, null), 'Вимкнено в налаштуваннях iOS');
  assert.equal(c.notifStateLabel({ supported: false, permission: 'default' }, null), 'Вимкнено в налаштуваннях iOS');
  assert.equal(c.notifStateLabel({ supported: true, permission: 'granted' }, null), 'Увімкнено'); // стан невідомий — лише за дозволом
});
test('невдале первинне читання: без попереднього стану — не значення за замовчуванням, а ознака помилки', () => {
  const c = buildSandbox({}, ['notifSettingsAfterLoadFail']);
  assert.deepEqual(j(c.notifSettingsAfterLoadFail(null)), { settings: null, failed: true });
  assert.deepEqual(j(c.notifSettingsAfterLoadFail({ weekly: true })), { settings: { weekly: true }, failed: false });
});
test('тема між вкладками: подія storage з ключем теми застосовує тему; інший ключ — ні', () => {
  let applied = 0;
  const c = buildSandbox({ applyTheme: function(){ applied++; } }, ['LS_KEY_THEME', 'themeOnStorage']);
  c.themeOnStorage({ key: 'budget_theme_v1' }); assert.equal(applied, 1);
  c.themeOnStorage({ key: null }); assert.equal(applied, 2); // clear() в іншій вкладці
  c.themeOnStorage({ key: 'other' }); assert.equal(applied, 2);
});
