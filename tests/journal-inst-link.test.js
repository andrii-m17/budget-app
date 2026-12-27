// Rev 2.32.814 (JOURNAL-LINK; замінює 2.32.140): нижній рядок картки — назва ОЧ і номер платежу з розподілу чеків.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const acc = over => Object.assign({ name: '🖥 Тест ОЧ', cloudId: 'c1', initialAmount: 700, termMonths: 7, payment: 100, firstMonth: '2026-01', startDate: '2026-01-01' }, over || {});
const chk = (id, amount, month) => ({ id: id, amount: amount, date: month + '-05', createdAt: month + '-05T00:00:00Z', linkedInstallment: '🖥 Тест ОЧ', linkedInstallmentId: 'c1' });
function mk(accs, expenses, calls){
  const c = buildSandbox({ escapeHtml: esc, escapeAttr: esc, installmentAccounts: accs, activeExpenses: () => expenses || [], activeDebts: () => { if(calls) calls.n++; return []; }, monthKey2: m => m }, ['INST_LINK_ICON_SVG', 'installmentLinkBadgeHtml', 'ochAllocFor', 'stripLeadingEmoji']);
  return { row: (e, cache) => c.installmentLinkBadgeHtml(e, cache) };
}
const num = h => (h.match(/class="eil-n">([^<]*)</) || [])[1];
test('платіж: назва без емодзі, номер, aria-label', function(){
  const all = [chk('a', 100, '2026-01'), chk('b', 100, '2026-02')];
  const h = mk([acc()], all).row(all[1]);
  assert.match(h, /<svg/); assert.match(h, /class="eil-t">Тест ОЧ</); assert.equal(num(h), 'платіж 2 з 7');
  assert.match(h, /aria-label="Прив'язано до ОЧ Тест ОЧ, платіж 2 з 7"/);
});
test('кілька витрат на один внесок і неповний внесок — «частина»', function(){
  const all = [chk('a', 40, '2026-01'), chk('b', 60, '2026-01'), chk('c', 30, '2026-02')];
  const m = mk([acc()], all);
  assert.equal(num(m.row(all[0])), 'частина 1 з 7'); assert.equal(num(m.row(all[1])), 'частина 1 з 7'); assert.equal(num(m.row(all[2])), 'частина 2 з 7');
});
test('внесок уже був закритий — «понад графік»; сам закривальний чек лишається платежем', function(){
  const all = [chk('a', 100, '2026-01'), chk('b', 100, '2026-02'), chk('c', 100, '2026-03')];
  const m = mk([acc({ initialAmount: 200, termMonths: 2 })], all);
  assert.equal(num(m.row(all[1])), 'платіж 2 з 2'); assert.equal(num(m.row(all[2])), 'понад графік');
});
test('без терміну — лише назва; ОЧ не знайдена, дохід і без прив\'язки — рядка немає', function(){
  const e = chk('a', 100, '2026-01');
  const h = mk([acc({ termMonths: null })], [e]).row(e);
  assert.match(h, /Тест ОЧ/); assert.equal(num(h), undefined); assert.match(h, /aria-label="Прив'язано до ОЧ Тест ОЧ"/);
  const m = mk([], [e]);
  assert.equal(m.row(e), ''); assert.equal(m.row({ kind: 'expense' }), ''); assert.equal(mk([acc()], [e]).row(Object.assign({ kind: 'income' }, e)), '');
});
test('назва екранується; розподіл рахується раз на ОЧ за малювання', function(){
  const e = Object.assign(chk('a', 100, '2026-01'), { linkedInstallment: '<b>x</b>' }), calls = { n: 0 };
  const m = mk([acc({ name: '<b>x</b>' })], [e], calls), cache = new Map();
  assert.ok(!/<b>/.test(m.row(e, cache))); m.row(e, cache); m.row(e, cache);
  assert.equal(calls.n, 1);
});
test('рядок на всю ширину: назва з «…», номер не стискається', function(){
  assert.match(SRC, /\.exp-inst-link\{[^}]*border-top:1px solid var\(--line\)[^}]*font-size:var\(--fs-caption1\)/);
  assert.match(SRC, /\.exp-inst-link \.eil-t\{[^}]*text-overflow:ellipsis/);
  assert.match(SRC, /\.exp-inst-link \.eil-n\{ flex:0 0 auto;/);
  assert.match(SRC, /\$\{instLinkHtml\}\n\s*\$\{editPanelHtml\}/);
});
