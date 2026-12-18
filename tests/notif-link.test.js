// Rev 2.32.631 (NOTIF-LINK, клас C): банер нової витрати має «Переглянути», якщо запис не видно; посилання на видалений запис каже «Запис видалено» (синтетичні дані).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const j = v => JSON.parse(JSON.stringify(v));
const c = buildSandbox({}, ['PUSH_TOAST_MS', 'PUSH_TOAST_SETTING', 'PUSH_TOAST_STATE', 'pushToastQuietNow', 'pushToastPlan', 'routeForPushType', 'pushToastRecordsVisible', 'monoNotifTarget', 'notifGoneText']);
const msg = { title: 'Money Tree', body: 'Нові зміни', data: { type: 'other-actor-summary', push_id: 'p1', ids: { expenses: ['x1'] } } };
const base = { visible: true, settings: null, now: new Date('2026-11-19T10:00:00Z') };
test('той самий екран, запис видно → без «Переглянути»', () => {
  const p = j(c.pushToastPlan(msg, Object.assign({ screen: 'journal', recordsVisible: true }, base)));
  assert.equal(p.actionLabel, null);
});
test('той самий екран, запис НЕ видно (інший місяць чи фільтр) → «Переглянути»', () => {
  const p = j(c.pushToastPlan(msg, Object.assign({ screen: 'journal', recordsVisible: false }, base)));
  assert.equal(p.actionLabel, 'Переглянути');
});
test('той самий екран, видимість невідома → як раніше (без кнопки)', () => {
  const p = j(c.pushToastPlan(msg, Object.assign({ screen: 'journal' }, base)));
  assert.equal(p.actionLabel, null);
});
test('pushToastRecordsVisible: усі id витрат у DOM → true; бракує → false; id немає → undefined', () => {
  const ids = new Set(['x1']);
  const doc = { querySelectorAll: function(){ return Array.from(ids).map(function(i){ return { getAttribute: function(){ return i; } }; }); } };
  const cc = buildSandbox({ document: doc }, ['pushToastRecordsVisible', 'safeId']);
  assert.equal(cc.pushToastRecordsVisible({ ids: { expenses: ['x1'] } }), true);
  assert.equal(cc.pushToastRecordsVisible({ ids: { expenses: ['x1', 'x2'] } }), false);
  assert.equal(cc.pushToastRecordsVisible({}), undefined);
});
test('monoNotifTarget: видалена додана витрата → gone з ознакою deleted; немає пачки → gone без неї', () => {
  const b = [{ id: 'm1', status: 'added', expense_id: 'e1' }];
  const t = j(c.monoNotifTarget(b, [{ id: 'e1', deletedAt: '2026-01-01' }]));
  assert.equal(t.kind, 'gone'); assert.equal(t.deleted, true);
  const t2 = j(c.monoNotifTarget([], []));
  assert.equal(t2.kind, 'gone'); assert.ok(!t2.deleted);
});
test('notifGoneText: «Запис видалено» для видаленого, «Запис уже недоступний» інакше', () => {
  assert.equal(c.notifGoneText({ kind: 'gone', deleted: true }), 'Запис видалено');
  assert.equal(c.notifGoneText({ kind: 'gone' }), 'Запис уже недоступний');
});
