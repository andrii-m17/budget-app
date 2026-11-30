// BUG-OCH-PAID (клас C): «За <місяць> уже внесено» лише за витратою, прив'язаною до цієї ОЧ; нечіткий збіг — лише за назвою, без суми.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const g = ex.buildSandbox({}, ['payPrefillAmount', 'payFindPaid', 'payFindSimilar', 'payDateShort', 'PAY_MONTHS_SHORT', 'ochLinkPaidText', 'ochLinkSimilarLadder']);
const J = v => JSON.parse(JSON.stringify(v));
const ACC = { cloudId: 'acc1', name: '🏦 ПУМБ Ноутбук' };
const list = [
  { id: 'a', name: 'Покупка', amount: 500, date: '2026-11-10', category: 'Інше' },                                   // чужа з тією самою сумою
  { id: 'b', name: 'Платіж', amount: 3103, date: '2026-11-28', linkedInstallmentId: 'acc1', linkedInstallment: ACC.name },
  { id: 'c', name: 'Платіж', amount: 4000, date: '2026-10-28', linkedInstallmentId: 'acc1', linkedInstallment: ACC.name },
  { id: 'd', name: 'Платіж', amount: 900, date: '2026-11-05', linkedInstallmentId: 'other', linkedInstallment: 'Інша ОЧ' },
  { id: 'e', name: 'Пумб ноутбук частина', amount: 777, date: '2026-11-15' },
];
test('X3: чужа витрата з тією самою сумою нічого не показує; платежу за місяць немає — null', () => {
  const l = list.filter(x => x.id === 'a' || x.id === 'c' || x.id === 'd');
  assert.equal(g.payFindPaid(l, { month: '2026-11', accountId: 'acc1', accountName: ACC.name }), null);
  assert.equal(g.payFindSimilar(l, { month: '2026-11', amount: 500, label: 'ПУМБ Ноутбук' }), null, 'сума не впливає');
});
test('прив\'язаний платіж місяця: сума й дата; інший місяць, інша ОЧ — не рахуються; редагований виключається', () => {
  assert.deepEqual(J(g.payFindPaid(list, { month: '2026-11', accountId: 'acc1', accountName: ACC.name })), { date: '2026-11-28', amount: 3103 });
  assert.equal(g.payFindPaid(list, { month: '2026-11', accountId: 'acc1', accountName: ACC.name, excludeId: 'b' }), null);
  assert.deepEqual(J(g.payFindPaid(list, { month: '2026-10', accountId: 'acc1', accountName: ACC.name })), { date: '2026-10-28', amount: 4000 });
  assert.equal(g.payFindPaid(list.map(x => Object.assign({}, x, { deletedAt: x.id === 'b' ? 'x' : undefined })), { month: '2026-11', accountId: 'acc1', accountName: ACC.name }), null, 'видалена не рахується');
});
test('схожа — лише за назвою (містить назву ОЧ), неприв\'язана, свого місяця', () => {
  assert.deepEqual(J(g.payFindSimilar(list, { month: '2026-11', amount: 5, label: 'Пумб Ноутбук' })), { date: '2026-11-15', amount: 777 });
  assert.equal(g.payFindSimilar(list, { month: '2026-10', amount: 500, label: 'Пумб Ноутбук' }), null);
  assert.equal(g.payFindSimilar(list, { month: '2026-11', amount: 500, label: 'аб' }), null);
});
test('текст: «За листопад уже внесено 3 103 ₴ (28 лис)»', () => {
  assert.equal(g.ochLinkPaidText('листопад', '3 103 ₴', '2026-11-28'), 'За листопад уже внесено 3 103 ₴ (28 лис)');
  assert.deepEqual(J(g.ochLinkSimilarLadder('листопад', '3 103 ₴', '2026-11-28')).singles, ['За листопад уже внесено 3 103 ₴ (28 лис)', 'За листопад уже внесено 3 103 ₴', 'За листопад уже внесено']);
});
