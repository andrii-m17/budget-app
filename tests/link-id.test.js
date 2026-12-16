// Rev 2.32.584 (LINK-ID, C): прив'язка витрати до ОЧ — назва й ID міняються лише разом (expSetInstallmentLink).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readIndexWithCss } = require('./extract');
const SRC = readIndexWithCss();
test('LINK-ID: жодного присвоєння linkedInstallment поза expSetInstallmentLink (крім позначених перейменувань того самого рахунку)', function(){
  const lines = SRC.split('\n').filter(function(l){ return /\.linkedInstallment\s*=[^=]/.test(l) && !/^\s*\/\//.test(l); });
  const bad = lines.filter(function(l){ return !/LINK-RENAME/.test(l) && !/rec\.linkedInstallment = acc \? acc\.name : nameFallback/.test(l); });
  assert.equal(bad.length, 0, bad.join('\n'));
});
test('LINK-ID: linkedInstallmentId присвоюється лише у хелпері, backfill і позначених дзеркалах (ID-MIRROR)', function(){
  const lines = SRC.split('\n').filter(function(l){ return /\.linkedInstallmentId\s*=[^=]/.test(l) && !/^\s*\/\//.test(l); });
  const bad = lines.filter(function(l){ return !/ID-MIRROR/.test(l) && !/rec\.linkedInstallmentId = acc\.cloudId; else delete/.test(l) && !/e\.linkedInstallmentId = acc\.cloudId; n\+\+/.test(l) && !/if\(acc && acc\.cloudId\) rec\.linkedInstallmentId = acc\.cloudId/.test(l) && !/d\.linkedInstallmentId = ref\.cloudId/.test(l); });
  assert.equal(bad.length, 0, bad.join('\n'));
});
const { buildSandbox } = require('./extract');
test('LINK-ID: expBackfillLinkId не дописує ID, коли ОЧ з такою назвою дві (і більше) чи жодної; єдина — дописує', function(){
  const c = buildSandbox({ expenses: [{ id: 'a', linkedInstallment: 'Той' }, { id: 'b', linkedInstallment: 'Один' }, { id: 'c', linkedInstallment: 'Нема' }], installmentAccounts: [{ name: 'Той', cloudId: 'x1' }, { name: 'Той', cloudId: 'x2' }, { name: 'Один', cloudId: 'y1' }] }, ['expBackfillLinkId']);
  const n = c.expBackfillLinkId();
  assert.equal(n, 1);
  assert.equal(c.expenses[0].linkedInstallmentId, undefined); assert.equal(c.expenses[1].linkedInstallmentId, 'y1'); assert.equal(c.expenses[2].linkedInstallmentId, undefined);
});
