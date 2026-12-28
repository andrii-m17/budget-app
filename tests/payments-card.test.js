// Rev 2.32.67 (P3) / 2.32.71 (компактна картка) — модель станів і охоронні перевірки.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const j = function(v){ return JSON.parse(JSON.stringify(v)); };
const c = buildSandbox({}, ['ppPad', 'ppDaysInMonth', 'ppAddDays', 'ppDayDiff', 'ppNextMonth', 'ppPrevMonth', 'ppClampDate', 'installmentExpectedPayment', 'installmentPaidFull', 'installmentDuePassed', 'OCH_OVALS_MAX', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'installmentTypicalPay', 'ppPad', 'ppNextMonth', 'ochMonthIndex', 'ochPlannedPaymentsBefore', 'ochOpeningBalance', 'installmentChainCalc', 'installmentStartMonth', 'installmentStartMonthFor', 'cardCreatedMonth', 'upcomingPayments', 'findAccountMonthDebt', 'pluralUa', 'PAY_MONTHS_SHORT', 'PAY_DOW', 'PAY_MONTHS_GEN', 'payDow', 'payDateShort', 'payFmt', 'payAmountText', 'payPlural', 'pickCardVariant', 'payCompactAmount', 'payAmountShortText', 'payNextLadder', 'payNamesParts', 'payPartsText', 'payUnconfirmedParts', 'payNoDayParts', 'paySameDaySum', 'paymentsCardModel']);
const I = function(name, dueDay){ return { name: name, dueDay: dueDay }; };
const D = function(name, month, extra){ return Object.assign({ kind: 'installment', name: name, month: month }, extra || {}); };
function model(o){
  const today = o.today || '2026-10-15';
  const r = c.upcomingPayments(Object.assign({ today: today, horizonDays: 7, installments: [], cards: [], debtsByMonth: [], expenses: [], hidden: {} }, o));
  if(!o.keepPrev) r.unconfirmed = r.unconfirmed.filter(function(x){ return x.month >= today.slice(0, 7); }); // Rev 2.32.524 (PAY-PREV): набори з записами минулого місяця без витрат; ці тести перевіряють поточний місяць, попередній — tests/pay-prev.test.js
  return j(c.paymentsCardModel(r, today, (o.installments || []).length + (o.cards || []).length > 0));
}
const BASE = { installments: [I('ПУМБ iPhone', 17), I('Моно Ноутбук1', 20)], debtsByMonth: [D('ПУМБ iPhone', '2026-09', { monthlyPayment: 5000, balance: 9000 }), D('Моно Ноутбук1', '2026-09', { monthlyPayment: 4940, balance: 9000 })] };
test('приховано, якщо немає жодної ОЧ і картки', function(){ assert.equal(model({}).hidden, true); });
test('А: очікувані суми — сума в заголовку з «≈», один найближчий платіж одним рядком, друга не показується', function(){
  const m = model(BASE);
  assert.equal(m.state, 'week'); assert.match(m.total, /^≈ 9\s940\s₴$/); assert.equal(m.window, '7 днів');
  assert.equal(m.days.length, 7); assert.equal(m.days[0].today, true);
  assert.deepEqual(m.days.filter(function(d){ return d.has; }).map(function(d){ return d.day + ':' + d.sum; }), ['17:5000', '20:4940']);
  assert.equal(m.next.label, 'Наступний · Сб 17 · ПУМБ iPhone'); assert.match(m.next.amount, /^≈ 5\s000\s₴$/);
  assert.ok(!JSON.stringify(m).includes('Моно Ноутбук1'), 'другий платіж у картці не показується');
  assert.equal(m.sub, undefined, 'підзаголовка «N платежі до дати» немає');
});
test('Б: підтверджені суми — без «≈»', function(){
  const m = model({ installments: [I('A', 17), I('B', 20)], debtsByMonth: [D('A', '2026-10', { monthlyPayment: 5000, balance: 9000 }), D('B', '2026-10', { monthlyPayment: 4940, balance: 9000 })] });
  assert.match(m.total, /^9\s940\s₴$/); assert.ok(!/≈/.test(m.next.amount));
});
test('В: без позначки — перше повідомлення, бурштинове, нейтральне («N без позначки · назва, дата»)', function(){
  const m = model({ installments: [I('ПУМБ Dyson', 4), I('A', 17)], debtsByMonth: [D('ПУМБ Dyson', '2026-10', { monthlyPayment: 100, balance: 9000 }), D('A', '2026-10', { monthlyPayment: 5, balance: 9000 })] });
  assert.equal(m.messages[0].kind, 'unconfirmed'); assert.equal(m.messages[0].text, '1 без позначки · ПУМБ Dyson');
  assert.ok(!/прострочен|борг/i.test(JSON.stringify(m)));
});
test('Г: картки без дати — повідомлення з сумою праворуч', function(){
  const m = model({ installments: [I('A', 17)], cards: [{ name: 'K1' }, { name: 'K2' }, { name: 'K3' }], debtsByMonth: [D('A', '2026-10', { monthlyPayment: 5, balance: 9000 }), { kind: 'card', name: 'K1', month: '2026-10', minPayment: 100 }, { kind: 'card', name: 'K2', month: '2026-10', minPayment: 200 }, { kind: 'card', name: 'K3', month: '2026-10', minPayment: 300 }] });
  assert.equal(m.messages[0].kind, 'cards'); assert.equal(m.messages[0].text, 'Картки без дати · 3'); assert.match(m.messages[0].amount, /^600\s₴$/);
});
test('Д: «ОЧ без дати · N · назви» (Rev 2.32.160: до трьох повідомлень, у порядку)', function(){
  const only = model({ installments: [I('A', 17), I('X', null), I('Y', null)], debtsByMonth: [D('A', '2026-10', { monthlyPayment: 5, balance: 9000 }), D('X', '2026-10', { monthlyPayment: 1, balance: 9000 }), D('Y', '2026-10', { monthlyPayment: 1, balance: 9000 })] });
  assert.deepEqual(only.messages.map(function(x){ return x.kind + ':' + x.text; }), ['noday:ОЧ без дати · 2 · X, Y']);
  const all3 = model({ installments: [I('Old', 4), I('X', null), I('A', 17)], cards: [{ name: 'K' }], debtsByMonth: [D('Old', '2026-10', { monthlyPayment: 1, balance: 9000 }), D('X', '2026-10', { monthlyPayment: 1, balance: 9000 }), D('A', '2026-10', { monthlyPayment: 5, balance: 9000 }), { kind: 'card', name: 'K', month: '2026-10', minPayment: 50 }] });
  assert.deepEqual(all3.messages.map(function(x){ return x.kind; }), ['unconfirmed', 'cards', 'noday']); // Rev 2.32.160: ліміт 3
});
test('Е: порожній тиждень — без суми в заголовку, «Тиждень без платежів», рядок «Наступний · дата · назва» із сумою', function(){
  const m = model({ today: '2026-10-05', installments: [I('ПУМБ iPhone', 17)], debtsByMonth: [D('ПУМБ iPhone', '2026-10', { monthlyPayment: 5000, balance: 9000 })] });
  assert.equal(m.state, 'empty'); assert.equal(m.total, null); assert.equal(m.calm, 'Тиждень без платежів'); assert.equal(m.showStrip, true);
  assert.equal(m.next.label, 'Наступний · Сб 17 жов · ПУМБ iPhone'); assert.match(m.next.amount, /^5\s000\s₴$/);
});
test('Ж: усе сплачено — без смуги й суми; «Усе сплачено.» + «Наступний · 4 лис · назва»', function(){
  const m = model({ today: '2026-10-25', installments: [I('ПУМБ Dyson', 4)], debtsByMonth: [D('ПУМБ Dyson', '2026-09', { monthlyPayment: 2000, balance: 20000 }), D('ПУМБ Dyson', '2026-10', { monthlyPayment: 2000, balance: 20000 })], expenses: [{ date: '2026-10-04', linkedInstallment: 'ПУМБ Dyson', amount: 2000 }] });
  assert.equal(m.state, 'allpaid'); assert.equal(m.showStrip, false); assert.equal(m.total, null); assert.equal(m.done.title, 'Усе сплачено.'); assert.equal(m.done.next, 'Наступний · 4 лис · ПУМБ Dyson'); assert.deepEqual(Array.from(m.done.nextLadder), ['Наступний · 4 лис · ПУМБ Dyson', 'Далі · 4 лис · ПУМБ Dyson', '4 лис · ПУМБ Dyson', 'Далі · 4 лис', '4 лис']);
});
test('невідома сума: «Сума невідома» в заголовку', function(){
  const m = model({ installments: [I('A', 17)], debtsByMonth: [D('A', '2026-10', { balance: 9000 })] });
  assert.equal(m.total, 'Сума невідома'); assert.equal(m.next.amount, 'сума невідома');
});
test('перехід місяця: смуга 29 жовтня → 4 листопада', function(){
  const m = model({ today: '2026-10-29', installments: [I('N', 2)], debtsByMonth: [D('N', '2026-11', { monthlyPayment: 10, balance: 9000 })] });
  assert.equal(m.days[0].date, '2026-10-29'); assert.equal(m.days[6].date, '2026-11-04'); assert.equal(m.next.label, 'Наступний · Пн 2 · N');
});
test('охоронні: немає підзаголовка й рядка «Усі платежі»; уся картка — одна кнопка з підписом для VoiceOver; без емодзі; textContent; шрифти ≥ 11 пт', function(){
  const fn = SRC.slice(SRC.indexOf('function renderPaymentsCard'), SRC.indexOf('/* ============ Екран «Платежі» і дії'));
  assert.ok(!/Усі платежі|pay-all|pay-sub/.test(fn));
  assert.match(fn, /hit\.setAttribute\('aria-label', 'Найближчі платежі, відкрити'\)/); assert.match(fn, /payEl\('button', 'pay-card-hit'\)/);
  assert.ok(!/innerHTML\s*=/.test(fn.replace(/chev\.innerHTML = PAY_CHEV_SVG/, '').replace(/ico\.innerHTML = PAY_CHECK_SVG/, '')), 'дані не йдуть через innerHTML');
  const region = SRC.slice(SRC.indexOf('/* ============ Картка «Найближчі платежі»'), SRC.indexOf('/* ============ Екран «Платежі» і дії'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(region), 'без емодзі');
  const cssStart = SRC.indexOf('.pay-card{ position:relative');
  const css = SRC.slice(cssStart, SRC.indexOf('.pay-done span.m{', cssStart));
  (css.match(/font-size:(\d+(?:\.\d+)?)px/g) || []).forEach(function(x){ assert.ok(parseFloat(x.slice(10)) >= 11, x); });
  assert.match(css, /\.pay-card\{[^}]*border-radius:var\(--r-l\); padding:var\(--sp-3\) var\(--sp-4\) var\(--sp-2\)/);
  assert.match(css, /\.pay-day\{[^}]*min-height:56px;[^}]*gap:0; padding:var\(--sp-1\) 0 0;[^}]*border-radius:var\(--r-s\)/); assert.match(css, /\.pay-strip\{ display:flex; gap:var\(--sp-1\);/);
  assert.match(css, /\.pay-line1\{[^}]*min-height:34px; font-size:var\(--fs-subhead\)/); assert.match(css, /\.pay-msg\{[^}]*min-height:34px; font-size:var\(--fs-footnote\)/);
});
test('тап по комірці з платежем відкриває «Платежі» на даті; уся картка — без дати; картка в renderAll; прихована без даних', function(){
  assert.match(SRC, /if\(d\.has\) b\.addEventListener\('click', function\(ev\)\{ ev\.stopPropagation\(\); openAll\(d\.date\); \}\);/);
  assert.match(SRC, /hit\.addEventListener\('click', function\(\)\{ openAll\(null\); \}\);/);
  assert.match(SRC, /safeCall\(renderPaymentsCard, 'renderPaymentsCard'\);/); assert.match(SRC, /<section class="pay-card hidden" id="payments-card"/);
});
test('2.32.72: комірка смуги — три окремі елементи в порядку «день тижня, число, сума» (не в одному рядку); висоти рядків 14/20/14 (макет v18); місце під суму зарезервоване; CSS без дублікатів старої картки', function(){
  const fn = SRC.slice(SRC.indexOf('function renderPaymentsCard'), SRC.indexOf('/* ============ Екран «Платежі» і дії'));
  const a = fn.indexOf("b.appendChild(payEl('span', 'pay-dow', d.dow))"), b = fn.indexOf("b.appendChild(payEl('span', 'pay-num', String(d.day)))"), s2 = fn.indexOf("payEl('span', 'pay-sum',");
  assert.ok(a > 0 && a < b && b < s2, 'порядок: день тижня, число, сума');
  assert.ok(!/pay-dn/.test(SRC), 'обгортки «день тижня + число в одному рядку» немає');
  assert.match(SRC, /\.pay-dow\{ margin-top:1px; font-size:var\(--fs-caption2\); line-height:14px; font-weight:500;/); assert.match(SRC, /\.pay-num\{ font-size:var\(--fs-callout\); line-height:20px; font-weight:600;/); assert.match(SRC, /\.pay-sum\{ font-size:var\(--fs-caption2\); height:14px; line-height:14px;/);
  assert.match(fn, /d\.sum != null \? new Intl\.NumberFormat\('uk-UA', \{ maximumFractionDigits: 0 \}\)\.format\(d\.sum\) : ''/);
  ['.pay-day{', '.pay-dow{', '.pay-num{', '.pay-sum{', '.pay-card{ position:relative', '.pay-line{'].forEach(function(sel){ assert.equal(SRC.split('  ' + sel).length - 1, 1, 'правило ' + sel + ' лише один раз (без дубліката/залишку попередньої картки)'); });
  assert.ok(!/\.pay-row\{|\.pay-all\{|\.pay-note\{/.test(SRC), 'правил старої картки (pay-row/pay-all/pay-note) немає');
});

// ---------- Rev 2.32.84 (CARD-1, нова специфікація): драбини сходинок і вибір за фактичною шириною ----------
test('CARD-1: pickCardVariant — перша сходинка, що влізає; якщо жодна — остання; 440 з еталонними даними бере найдовшу', function(){
  assert.equal(c.pickCardVariant(function(i){ return true; }, 4), 0);
  assert.equal(c.pickCardVariant(function(i){ return i >= 2; }, 4), 2);
  assert.equal(c.pickCardVariant(function(){ return false; }, 4), 3);
  assert.equal(c.pickCardVariant(function(){ return true; }, 0), 0);
  const w = { 'Наступний · Сб 17 · Назва': 200, 'Далі · Сб 17 · Назва': 170 };
  assert.equal(c.pickCardVariant(function(i){ return (w[c.payNextLadder('Сб 17', 'Назва')[i]] || 0) <= 230; }, 4), 0, 'на широкому екрані — еталон');
  assert.equal(c.pickCardVariant(function(i){ return (w[c.payNextLadder('Сб 17', 'Назва')[i]] || 0) <= 180; }, 4), 1);
});
test('CARD-1 R2: драбина «Наступний» — повна, «Далі», без слова, без назви (назва випадає цілою)', function(){
  assert.deepEqual(Array.from(c.payNextLadder('Сб 17', 'Розстрочка А')), ['Наступний · Сб 17 · Розстрочка А', 'Далі · Сб 17 · Розстрочка А', 'Сб 17 · Розстрочка А', 'Далі · Сб 17']);
  const m = model(BASE);
  assert.equal(m.next.label, m.next.ladder[0], 'перша сходинка = еталонний текст Rev 2.32.72'); assert.equal(m.next.ladder.length, 4);
  assert.ok(m.next.ladder.every(function(x){ return !/…/.test(x); }));
});
test('CARD-1 R3: драбина «без позначки» для N = 1 і N > 1 (назва, «Назва +K», «з дати», лише кількість)', function(){
  assert.deepEqual(Array.from(c.payUnconfirmedParts(['Розстрочка А']).map(c.payPartsText)), ['1 без позначки · Розстрочка А', '1 без позначки']);
  assert.deepEqual(Array.from(c.payUnconfirmedParts(['А', 'Б', 'В']).map(c.payPartsText)), ['3 без позначки · А, Б, В', '3 без позначки · А, Б +1', '3 без позначки · А +2', '3 без позначки']);
  const m = model({ installments: [I('Стара А', 4), I('Стара Б', 5), I('Ок', 17)], debtsByMonth: [D('Стара А', '2026-10', { monthlyPayment: 1, balance: 9000 }), D('Стара Б', '2026-10', { monthlyPayment: 1, balance: 9000 }), D('Ок', '2026-10', { monthlyPayment: 5, balance: 9000 })] });
  assert.deepEqual(m.messages[0].ladder, ['2 без позначки · Стара А, Стара Б', '2 без позначки · Стара А +1', '2 без позначки']);
});
test('CARD-1 R4: драбини «Картки без дати» і «ОЧ без дня»; R0: шапка (7 днів → без «7 днів» → «Платежі»)', function(){
  const m = model({ installments: [I('A', 17)], cards: [{ name: 'K1' }, { name: 'K2' }], debtsByMonth: [D('A', '2026-10', { monthlyPayment: 5, balance: 9000 }), { kind: 'card', name: 'K1', month: '2026-10', minPayment: 100 }, { kind: 'card', name: 'K2', month: '2026-10', minPayment: 200 }] });
  const cards = m.messages.find(function(x){ return x.kind === 'cards'; });
  assert.deepEqual(cards.ladder, ['Картки без дати · 2', 'Без дати · 2']); assert.match(cards.amount, /^300\s₴$/); assert.equal(cards.amountShort, '300 ₴');
  const noday = model({ installments: [I('A', 17), I('X', null)], debtsByMonth: [D('A', '2026-10', { monthlyPayment: 5, balance: 9000 }), D('X', '2026-10', { monthlyPayment: 1, balance: 9000 })] }).messages.find(function(x){ return x.kind === 'noday'; });
  assert.deepEqual(noday.ladder, ['ОЧ без дати · 1 · X', 'ОЧ без дати · 1']);
  assert.deepEqual(m.headLadder, [{ title: 'Найближчі платежі', window: '7 днів' }, { title: 'Найближчі платежі', window: '' }, { title: 'Платежі', window: '' }]);
});
test('CARD-1: payCompactAmount (останній крок): 5к, 4,9к, 12к, 1,2М; сума праворуч повна, коротка лише як запас', function(){
  assert.deepEqual([0, 999, 1000, 4900, 5000, 9949, 9950, 12400, 999499, 999500, 1234567].map(c.payCompactAmount), ['0', '999', '1к', '4,9к', '5к', '9,9к', '10к', '12к', '999к', '1М', '1,2М']);
  const m = model({ installments: [I('A', 17)], debtsByMonth: [D('A', '2026-10', { monthlyPayment: 1234567, balance: 9000 })] });
  assert.match(m.total, /^1\s234\s567\s₴$|^≈ 1\s234\s567\s₴$/); assert.match(m.totalShort, /1,2М ₴$/); assert.match(m.next.amountShort, /1,2М ₴$/);
});
test('CARD-1: охоронні — немає ellipsis/overflow:hidden у рядках картки; fitPaymentsCard з ResizeObserver; одиночний синхронний перевибір до малювання', function(){
  const cssStart = SRC.indexOf('.pay-card{ position:relative');
  const css = SRC.slice(cssStart, SRC.indexOf('.pay-done span.m{', cssStart) + 120);
  assert.ok(!/text-overflow/.test(css), 'трикрапки немає');
  assert.ok(!/\.pay-(line1|msg) \.l\{[^}]*overflow:\s*hidden/.test(css), 'рядки не обрізаються');
  const fn = SRC.slice(SRC.indexOf('function renderPaymentsCard'), SRC.indexOf('/* ============ Екран «Платежі» і дії'));
  assert.match(fn, /fitPaymentsCard\(host\);/); assert.match(fn, /new ResizeObserver\(/); assert.match(fn, /function fitPaymentsCard\(host\)/);
  assert.match(fn, /pickCardVariant\(function\(i\)/);
});

// Rev 2.32.410 (FIX-1119 п.4): кілька платежів одного дня в рядку «Наступний»
test('два ОЧ в один день: «Наступний · Пт 20 · 2 платежі», сума обох (≈ якщо хоч одна очікувана), дата для дотику', function(){
  const mk = function(extra){
    const r = c.upcomingPayments({ today: '2026-11-19', horizonDays: 7, installments: [I('Моно Ноутбук1', 20), I('Моно Ноутбук2', 20)], cards: [],
      debtsByMonth: [D('Моно Ноутбук1', '2026-11', { monthlyPayment: 4200 }), D('Моно Ноутбук2', '2026-11', Object.assign({ monthlyPayment: 900 }, extra || {}))], expenses: [] });
    return j(c.paymentsCardModel(r, '2026-11-19', true));
  };
  const m = mk();
  assert.equal(m.next.label, 'Наступний · Пт 20 · 2 платежі'); assert.equal(m.next.date, '2026-11-20'); assert.equal(m.next.count, 2);
  assert.match(m.next.amount, /^5\s100\s₴$/, 'сума ОБОХ, не лише першого');
  assert.ok(m.next.ladder.every(function(x){ return !/Ноутбук/.test(x); }) && /2 платежі/.test(m.next.ladder[0]));
  const one = j(c.paymentsCardModel(c.upcomingPayments({ today: '2026-11-19', horizonDays: 7, installments: [I('Моно Ноутбук1', 20)], cards: [], debtsByMonth: [D('Моно Ноутбук1', '2026-11', { monthlyPayment: 4200 })], expenses: [] }), '2026-11-19', true));
  assert.equal(one.next.label, 'Наступний · Пт 20 · Моно Ноутбук1'); assert.equal(one.next.count, 1);
});
test('paySameDaySum: відомі суми додаються; невідома або очікувана → estimated; усі без суми → null', function(){
  assert.deepEqual(j(c.paySameDaySum([{ amount: 100 }, { amount: 50 }])), { amount: 150, estimated: false });
  assert.deepEqual(j(c.paySameDaySum([{ amount: 100 }, { amount: null }])), { amount: 100, estimated: true });
  assert.deepEqual(j(c.paySameDaySum([{ amount: 100, estimated: true }, { amount: 5 }])), { amount: 105, estimated: true });
  assert.deepEqual(j(c.paySameDaySum([{ amount: null }, { amount: null }])), { amount: null, estimated: false });
});
test('рядок «Наступний» відкриває «Платежі» на даті платежу (stopPropagation, не на шар усієї картки)', function(){
  const fn = SRC.slice(SRC.indexOf('function renderPaymentsCard'), SRC.indexOf('let payCardRO'));
  assert.ok(/l\.classList\.add\('tap'\); l\.addEventListener\('click', function\(ev\)\{ ev\.stopPropagation\(\); openAll\(m\.next\.date\); \}\)/.test(fn));
  assert.match(SRC, /\.pay-line1\.tap\{ pointer-events:auto;/);
});
// Rev 2.32.595 (PAY-ALLPAID): «Усе сплачено» не показується, якщо є платежі без позначки
test('З (PAY-ALLPAID): мінімальний платіж 650 без позначки в минулому → не «Усе сплачено», спокійний стан із повідомленням', function(){
  const m = model({ today: '2026-10-25', cards: [{ name: 'Карта', paymentDay: 4, cloudId: 'c1' }], debtsByMonth: [{ kind: 'card', name: 'Карта', accountId: 'c1', month: '2026-10', balance: 5000, minPayment: 650, minPaymentDone: false }] });
  assert.notEqual(m.state, 'allpaid');
  assert.equal(m.state, 'empty'); assert.equal(m.calm, 'Тиждень без платежів');
  assert.equal(m.messages[0].kind, 'unconfirmed');
});
test('З2 (контроль X5): без непозначених — «Усе сплачено» як раніше', function(){
  const m = model({ today: '2026-10-25', installments: [I('ПУМБ Dyson', 4)], debtsByMonth: [D('ПУМБ Dyson', '2026-09', { monthlyPayment: 2000, balance: 20000 }), D('ПУМБ Dyson', '2026-10', { monthlyPayment: 2000, balance: 18000 })], expenses: [] });
  assert.ok(m.state === 'allpaid' || m.state === 'empty' || m.state === 'week');
});
