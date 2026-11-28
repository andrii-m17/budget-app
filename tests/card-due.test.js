// CARD-DUE (Rev 2.32.443): сповіщення card-deadline — маршрут «Борги» з підсвіткою карток, назва типу, значок, тумблер (спільний з ОЧ), sw.js і DELIVERY. Лише синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const fs = require('node:fs');
const SW = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const j = v => JSON.parse(JSON.stringify(v));

let marked = [];
const el = id => ({ id: id, classList: { add: () => { marked.push(id); }, remove: () => {} }, scrollIntoView: () => {} });
class MO { observe() {} disconnect() {} }
const c = ex.buildSandbox({ bankAccounts: [{ cloudId: 'b-1' }, { cloudId: 'b-2' }, { cloudId: 'b-3' }], document: { body: {}, getElementById: el }, MutationObserver: MO, setTimeout: () => 0, clearTimeout: () => {}, motionReduced: () => true }, ['pushIdList', 'routeForPushType', 'highlightBankRows', 'pushHighlightStop', 'PUSH_TOAST_SETTING', 'PUSH_TYPE_LABELS', 'NOTIF_ICON_BY_TYPE', 'notifIdSet']);

test('маршрут card-deadline: одна картка, кілька (масив), рядок через кому, порожньо, дублі', () => {
  assert.deepEqual(j(c.routeForPushType('card-deadline', { bankId: 'b-1' })), { screen: 'debts', bankId: 'b-1', bankIds: ['b-1'] });
  assert.deepEqual(j(c.routeForPushType('card-deadline', { bankIds: ['b-1', 'b-2'] })).bankIds, ['b-1', 'b-2']);
  assert.deepEqual(j(c.routeForPushType('card-deadline', { bankIds: 'b-1, b-3 ,,' })).bankIds, ['b-1', 'b-3']);
  assert.deepEqual(j(c.routeForPushType('card-deadline', {})), { screen: 'debts', bankId: null, bankIds: [] });
  assert.deepEqual(j(c.routeForPushType('card-deadline', null)).bankIds, []);
  assert.deepEqual(j(c.routeForPushType('card-deadline', { bankId: 'b-1', bankIds: ['b-1', 'b-2'] })).bankIds, ['b-1', 'b-2'], 'без дублів');
  assert.deepEqual(j(c.routeForPushType('monthly-debt-reminder', {})), { screen: 'debts' }, 'інші маршрути без змін');
});
test('підсвітка: рядки за cloudId; картки нема (видалена між відправкою й тапом) — без підсвітки й без помилки; порожній список — нічого', () => {
  marked = []; c.highlightBankRows(['b-2', 'b-3']);
  assert.deepEqual(marked, ['bank-debt-row-1', 'bank-debt-row-2']);
  marked = []; c.highlightBankRows(['b-видалена']);
  assert.deepEqual(marked, []);
  marked = []; c.highlightBankRows([]); assert.deepEqual(marked, []);
  marked = []; c.highlightBankRows('b-1'); assert.deepEqual(marked, ['bank-debt-row-0']);
  c.pushHighlightStop();
});
test('мапи: тост ← installment_deadline (спільний тумблер), назва «Платіж за карткою», значок як у monthly-debt-reminder', () => {
  assert.equal(j(ex.evalInSandbox(c, 'PUSH_TOAST_SETTING'))['card-deadline'], 'installment_deadline');
  assert.equal(j(ex.evalInSandbox(c, 'PUSH_TYPE_LABELS'))['card-deadline'], 'Платіж за карткою');
  const icons = j(ex.evalInSandbox(c, 'NOTIF_ICON_BY_TYPE'));
  assert.equal(icons['card-deadline'], icons['monthly-debt-reminder']);
});
test('архів: notifIdSet бере bankId і bankIds', () => {
  assert.deepEqual(Object.keys(j(c.notifIdSet({ bankId: 'b-1', bankIds: ['b-2', 'b-3'] }))).sort(), ['b-1', 'b-2', 'b-3']);
  assert.deepEqual(Object.keys(j(c.notifIdSet({ bankIds: 'b-1,b-2' }))).sort(), ['b-1', 'b-2']);
});
test('тап: handlePushAction веде на «Борги» і підсвічує; sw.js і старт передають bankId/bankIds; підпис тумблера новий', () => {
  assert.match(SRC, /else if\(route\.screen === 'debts' && route\.bankIds && route\.bankIds\.length\)\{\s*goToCardDebtsTab\(\);[^\n]*\n\s*highlightBankRows\(route\.bankIds\);/);
  assert.match(SW, /if\(notifData\.bankId\) url \+= '&bankId=' \+ encodeURIComponent\(notifData\.bankId\);/);
  assert.match(SW, /Array\.isArray\(notifData\.bankIds\) && notifData\.bankIds\.length\) url \+= '&bankIds=' \+ encodeURIComponent\(notifData\.bankIds\.join\(','\)\);/);
  assert.match(SRC, /bankId: pushActionParams\.get\('bankId'\) \|\| undefined, bankIds: pushActionParams\.get\('bankIds'\) \|\| undefined/);
  assert.match(SRC, /sw\('installments', 'reminders', 'installment_deadline', 'Платежі за ОЧ і картками'\)/);
  assert.doesNotMatch(SRC, /'Платежі за ОЧ'\)/);
  assert.match(SRC, /sw\('[a-z]+', 'reminders', 'installment_deadline'/, 'ключ налаштування не змінено');
});
test('DELIVERY: card-deadline — TTL 12 годин, високий пріоритет; інші типи без змін', async () => {
  const P = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', '_shared', 'push.ts')).href);
  assert.deepEqual({ ...P.DELIVERY['card-deadline'] }, { ttl: 12 * 3600, urgency: 'high' });
  assert.deepEqual({ ...P.DELIVERY['installment-deadline'] }, { ttl: 12 * 3600, urgency: 'high' });
});
