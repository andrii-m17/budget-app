// Rev 2.32.524 (PAY-PREV, клас C): невнесені платежі ПОПЕРЕДНЬОГО місяця завжди в «Чекає внесення» (раніше зникали 1-го числа); пільговий день діє й через межу місяця; підпис «за <місяць>» і рядок про вибраний минулий місяць. Лише синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const j = v => JSON.parse(JSON.stringify(v));
const names = ['ochPaymentNumber', 'ppPad', 'ppDaysInMonth', 'ppAddDays', 'ppDayDiff', 'ppNextMonth', 'ppPrevMonth', 'ppClampDate', 'installmentExpectedPayment', 'installmentPaidFull', 'installmentDuePassed', 'installmentPaymentState', 'OCH_OVALS_MAX', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'installmentTypicalPay', 'ochMonthIndex', 'ochPlannedPaymentsBefore', 'ochOpeningBalance', 'installmentChainCalc', 'installmentStartMonth', 'installmentStartMonthFor', 'cardCreatedMonth', 'upcomingPayments', 'findAccountMonthDebt', 'pluralUa', 'PAY_MONTHS_SHORT', 'PAY_DOW', 'PAY_MONTHS_GEN', 'PAY_MONTHS_NOM', 'payDow', 'payDateShort', 'payFmt', 'payAmountText', 'payPlural', 'payWeekEnd', 'payMonthLast', 'paySum', 'paySumText', 'payRowModel', 'payDayLabel', 'payDayGroups', 'payTilesModel', 'ochOvalsModel', 'paymentsScreenModel'];
const c = buildSandbox({}, names);
const I = (name, dueDay, extra) => Object.assign({ name, dueDay }, extra || {});
const D = (name, month, extra) => Object.assign({ kind: 'installment', name, month, monthlyPayment: 1000, balance: 9000 }, extra || {});
const E = (name, date, amount) => ({ linkedInstallment: name, date, amount });
const U = (today, o) => j(c.upcomingPayments(Object.assign({ today, horizonDays: 14, installments: [], cards: [], debtsByMonth: [], expenses: [], hidden: {} }, o)));
const M = (today, o) => { const r = c.upcomingPayments(Object.assign({ today, horizonDays: 14, installments: [], cards: [], debtsByMonth: [], expenses: [], hidden: {} }, o)); return j(c.paymentsScreenModel(r, today)); };
const wait = r => r.unconfirmed.map(x => x.name + '@' + x.month);

test('PAY-PREV P1: невнесений платіж попереднього місяця в «Чекає внесення» без вибору місяця; сплачений — ні', function(){
  const o = { installments: [I('А', 4), I('Б', 10)], debtsByMonth: [D('А', '2026-11'), D('Б', '2026-11'), D('А', '2026-12'), D('Б', '2026-12')], expenses: [E('Б', '2026-11-10', 1000)] };
  assert.deepEqual(wait(U('2026-12-06', o)), ['А@2026-11', 'А@2026-12']);
  const m = M('2026-12-06', o);
  assert.equal(m.tiles[0].count, 2, 'плитка рахує і листопадовий');
});
test('PAY-PREV P3: позаминулий не показується; закрита, прихована, ще не почата ОЧ — ні; картка з невнесеним мінімальним — так', function(){
  assert.deepEqual(wait(U('2026-12-06', { installments: [I('А', 4)], debtsByMonth: [D('А', '2026-10'), D('А', '2026-11', { balance: 0, monthlyPayment: 0 })] })), [], 'позаминулий жовтень і закрита до листопада');
  assert.deepEqual(wait(U('2026-12-06', { installments: [I('В', 4)], debtsByMonth: [D('В', '2026-11'), D('В', '2026-12')], hidden: { 'installment:В': '2026-11' } })), []);
  assert.deepEqual(wait(U('2026-12-06', { installments: [I('Г', 4, { firstMonth: '2026-12' })], debtsByMonth: [D('Г', '2026-12')] })), ['Г@2026-12']);
  const cards = [{ name: 'К', paymentDay: 25 }];
  assert.deepEqual(wait(U('2026-12-06', { cards, debtsByMonth: [{ kind: 'card', name: 'К', month: '2026-11', minPayment: 500 }] })), ['К@2026-11']);
  assert.deepEqual(wait(U('2026-12-06', { cards, debtsByMonth: [{ kind: 'card', name: 'К', month: '2026-11', minPayment: 500, minPaymentDone: true }] })), []);
});
test('PAY-PREV межа місяця: пільговий день діє й через межу (30/31 число) — 1-го «Вчора» в групах, 2-го «Чекає внесення»; платіж не зникає', function(){
  const o = { installments: [I('Р', 31)], debtsByMonth: [D('Р', '2026-12'), D('Р', '2027-01')] };
  const d1 = U('2027-01-01', o);
  assert.deepEqual(wait(d1), [], '1 січня: пільговий день');
  assert.ok(d1.items.some(x => x.name === 'Р' && x.date === '2026-12-31' && x.overdue), '1 січня: у «Найближчі» з датою 31 гру');
  assert.equal(M('2027-01-01', o).window.days[0].title, 'Сьогодні · останній день');
  assert.deepEqual(wait(U('2027-01-02', o)), ['Р@2026-12'], '2 січня: «Чекає внесення»');
  const feb = { installments: [I('Л', 31)], debtsByMonth: [D('Л', '2027-02'), D('Л', '2027-03')] };
  assert.deepEqual(wait(U('2027-03-01', feb)), [], 'лютий: 28-ме → 1 березня пільговий');
  assert.deepEqual(wait(U('2027-03-02', feb)), ['Л@2027-02']);
  assert.equal(c.installmentDuePassed('2026-11', '2026-11-30', '2026-12-01'), false);
  assert.equal(c.installmentDuePassed('2026-11', '2026-11-30', '2026-12-02'), true);
});
test('PAY-PREV: «Облік» (installmentPaymentState) — той самий пільговий день через межу місяця', function(){
  const st = today => c.installmentPaymentState({ linked: 0, expected: 1000, dueDay: 31, month: '2026-12', today, days: 2 }).kind;
  assert.equal(st('2027-01-01'), 'soon'); assert.equal(st('2027-01-02'), 'overdue');
});
test('PAY-PREV: вибраний позаминулий місяць — і він, і попередній, без дублів; noDay лише за поточним', function(){
  const o = { installments: [I('Q', 4), I('N', null)], debtsByMonth: [D('Q', '2026-10'), D('Q', '2026-11'), D('Q', '2026-12'), D('N', '2026-11'), D('N', '2026-12')] };
  const r = U('2026-12-06', Object.assign({ month: '2026-10' }, o));
  assert.deepEqual(wait(r), ['Q@2026-10', 'Q@2026-11', 'Q@2026-12']);
  assert.deepEqual(wait(U('2026-12-06', Object.assign({ month: '2026-11' }, o))), ['Q@2026-11', 'Q@2026-12'], 'вибрано попередній: без дубля');
  assert.deepEqual(r.noDay, ['N']); assert.deepEqual(U('2026-12-06', o).noDay, ['N']);
});
// Rev 2.32.670 (OCH-POLISH П6): підпис рядка завжди «Платіж дата · сума»; місяць — у заголовку групи (waitGroups).
test('PAY-PREV P6: рядок «Платіж дата · сума» для будь-якого місяця; групи за місяцем дати; грудень → січень', function(){
  const m = M('2026-12-06', { installments: [I('А', 4)], debtsByMonth: [D('А', '2026-11'), D('А', '2026-12')] });
  assert.match(m.wait[0].text, /^Платіж 4 лис · 1\s000\s₴$/); assert.deepEqual(m.waitGroups.map(function(g){ return g.title + ':' + g.rows.length; }), ['Листопад:1', 'Грудень:1']); assert.match(m.wait[1].text, /^Платіж 4 гру · 1\s000\s₴$/);
  const jan = M('2027-01-06', { installments: [I('А', 4)], debtsByMonth: [D('А', '2026-12'), D('А', '2027-01')] });
  assert.match(jan.wait[0].text, /^Платіж 4 гру · /);
});
test('PAY-PREV P7: підпис вибраного минулого місяця — «немає» / «N · сума»; без вибору — немає підпису', function(){
  const base = { installments: [I('А', 4)], debtsByMonth: [D('А', '2026-06'), D('А', '2026-12')] };
  assert.equal(M('2026-12-06', base).selCaption, null);
  const paid = M('2026-12-06', Object.assign({ month: '2026-06', expenses: [E('А', '2026-06-04', 1000), E('А', '2026-11-04', 1000)] }, base));
  assert.equal(paid.selCaption, 'Невнесені за червень: немає');
  assert.match(paid.wait[0].text, /^Платіж 4 гру · /, 'грудневий рядок як і раніше');
  const unpaid = M('2026-12-06', Object.assign({ month: '2026-06' }, base));
  assert.match(unpaid.selCaption, /^Невнесені за червень: 1 · 1\s000\s₴$/);
  assert.equal(M('2026-12-06', Object.assign({ month: '2026-11', expenses: [E('А', '2026-11-04', 1000)] }, base)).selCaption, 'Невнесені за листопад: немає', 'попередній місяць: та сама логіка');
});
test('PAY-PREV: картка «Найближчі платежі» на «Аналітиці» — невнесений платіж попереднього місяця в повідомленні «без позначки»', function(){
  const cc = buildSandbox({}, names.concat(['pickCardVariant', 'payCompactAmount', 'payAmountShortText', 'payNextLadder', 'payNamesParts', 'payPartsText', 'payUnconfirmedParts', 'payNoDayParts', 'paySameDaySum', 'paymentsCardModel']));
  const r = cc.upcomingPayments({ today: '2026-12-06', horizonDays: 7, installments: [I('Попередня', 4), I('Сплачена', 4)], cards: [], debtsByMonth: [D('Попередня', '2026-11'), D('Сплачена', '2026-11'), D('Сплачена', '2026-12')], expenses: [E('Сплачена', '2026-11-04', 1000), E('Сплачена', '2026-12-04', 1000), E('Попередня', '2026-12-04', 1000)], hidden: {} });
  const m = j(cc.paymentsCardModel(r, '2026-12-06', true));
  const msg = m.messages.find(x => x.kind === 'unconfirmed');
  assert.ok(msg && msg.text.includes('Попередня'), 'листопадовий невнесений — у повідомленні');
  assert.ok(!JSON.stringify(m.messages).includes('Сплачена'));
});
test('PAY-PREV P4: ≥ 10 ОЧ і карток за попередній і поточний місяць — набори плиток не перетинаються, «Чекає внесення» = список, порядок за датою', function(){
  const ins = [], debts = [], cards = [];
  for(let d = 1; d <= 12; d++){ ins.push(I('ОЧ' + d, d * 2)); debts.push(D('ОЧ' + d, '2026-11', { monthlyPayment: 100 + d }), D('ОЧ' + d, '2026-12', { monthlyPayment: 100 + d })); }
  cards.push({ name: 'К1', paymentDay: 20 }); debts.push({ kind: 'card', name: 'К1', month: '2026-11', minPayment: 300 }, { kind: 'card', name: 'К1', month: '2026-12', minPayment: 300 });
  const r = c.upcomingPayments({ today: '2026-12-10', horizonDays: 14, installments: ins, cards, debtsByMonth: debts, expenses: [], hidden: {} });
  const m = j(c.paymentsScreenModel(r, '2026-12-10'));
  const rr = j(r);
  assert.equal(rr.unconfirmed.filter(x => x.month === '2026-11').length, 13);
  assert.equal(m.tiles[0].count, m.wait.length); assert.equal(m.tiles[0].sum.num, m.wait.reduce((a, x) => a + x.amount, 0));
  const keys = x => x.name + '@' + x.date; const w = new Set(rr.unconfirmed.map(keys));
  assert.ok(rr.items.concat(rr.later).every(x => !w.has(keys(x))), 'набори не перетинаються');
  const dates = rr.unconfirmed.map(x => x.date); assert.deepEqual(dates, dates.slice().sort());
});
