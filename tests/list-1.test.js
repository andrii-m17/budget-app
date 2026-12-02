// LIST-1 (Rev 2.32.463): підсумки й підписи рядків «Борги» і «ОЧ» — чисті функції (модель даних і формули не змінено).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const raw = buildSandbox({ monthLabel: function(m){ return ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'][+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); } }, ['listDaysWord', 'cardRowState', 'cardListTotals', 'installmentListTotals', 'installmentRowSub', 'listMonthWord', 'ppClampDate', 'ppDayDiff', 'ppDaysInMonth', 'ppPad', 'INC_MONTHS_LOC', 'incMonthLoc']);
const c = new Proxy(raw, { get: function(t, k){ const f = t[k]; return typeof f === 'function' ? function(){ return JSON.parse(JSON.stringify(f.apply(t, arguments) ?? null)); } : f; } });
const base = { entered: true, balance: 12000, minPayment: 600, done: false, day: 25, month: '2026-10', today: '2026-10-20' };
const S = (o) => c.cardRowState(Object.assign({}, base, o));

test('слово «день»: 1 день, 2–4 дні, 5+ днів, 11–14 днів, 21 день', function(){
  [[1, 'день'], [2, 'дні'], [4, 'дні'], [5, 'днів'], [11, 'днів'], [12, 'днів'], [14, 'днів'], [21, 'день'], [22, 'дні'], [25, 'днів']].forEach(([k, w]) => assert.equal(c.listDaysWord(k), w, String(k)));
});
test('рядок картки: не внесено → «Не внесено» + «Внести»; борг 0 → «Боргу немає»; мін. платіж внесено → «✓ Мін. платіж внесено»', function(){
  assert.deepEqual(S({ entered: false }), { kind: 'notentered', text: 'Не внесено', tone: '', enter: true });
  assert.equal(S({ balance: 0 }).text, 'Боргу немає');
  assert.deepEqual(S({ done: true }), { kind: 'paid', text: '✓ Мін. платіж внесено', tone: 'ok', enter: false });
  assert.equal(S({ entered: true, balance: 0, done: true }).text, 'Боргу немає', 'борг 0 важливіший за позначку');
});
test('«через K днів» на межах: сьогодні, завтра, 2/5 днів, минув; 31 число в місяці з 30 днями', function(){
  assert.equal(S({ today: '2026-10-25' }).text, 'До 25 числа · Сьогодні');
  assert.equal(S({ today: '2026-10-24' }).text, 'До 25 числа · Завтра');
  assert.equal(S({ today: '2026-10-23' }).text, 'До 25 числа · через 2 дні');
  assert.equal(S({ today: '2026-10-20' }).text, 'До 25 числа · через 5 днів');
  const o = S({ today: '2026-10-26' }); assert.equal(o.text, 'Термін минув 25 числа'); assert.equal(o.tone, 'warn'); assert.equal(o.kind, 'overdue');
  assert.equal(S({ day: 31, month: '2026-11', today: '2026-11-29' }).text, 'До 30 числа · через 1 день'.replace('через 1 день', 'Завтра'), 'листопад має 30 днів: день 31 → 30');
  assert.equal(S({ day: 31, month: '2026-11', today: '2026-11-30' }).text, 'До 30 числа · Сьогодні');
  assert.equal(S({ day: 31, month: '2026-11', today: '2026-11-01' }).text, 'До 30 числа · через 29 днів');
  assert.equal(S({ day: 1, today: '2026-10-01' }).text, 'До 1 числа · Сьогодні');
});
test('день платежу не вказано → «Мін. платіж не позначено» без «через K днів»', function(){
  assert.equal(S({ day: null }).text, 'Мін. платіж не позначено'); assert.equal(S({ day: 0 }).text, 'Мін. платіж не позначено');
});
test('не поточний місяць: без «через K днів», «Сьогодні», «Термін минув» — лише «Внесено» / «Не внесено» / «✓ …»', function(){
  assert.equal(S({ month: '2026-09' }).text, 'Внесено');      // минулий
  assert.equal(S({ month: '2026-11' }).text, 'Внесено');      // майбутній
  assert.equal(S({ month: '2026-09', day: null }).text, 'Внесено');
  assert.equal(S({ month: '2026-09', done: true }).text, '✓ Мін. платіж внесено');
  assert.equal(S({ month: '2026-09', entered: false }).text, 'Не внесено');
  assert.equal(S({ month: '2026-09', balance: 0 }).text, 'Боргу немає');
});
test('підсумок «Борги»: борг, внесено N з M, мін. платежі X з Y, частка', function(){
  assert.deepEqual(c.cardListTotals([]), { balance: 0, entered: 0, count: 0, minDone: 0, minAll: 0, frac: 0 });
  const t = c.cardListTotals([{ entered: true, balance: 10000, minPayment: 500, done: true }, { entered: true, balance: 5000, minPayment: 300, done: false }, { entered: false, balance: 0, minPayment: 0, done: false }]);
  assert.deepEqual(t, { balance: 15000, entered: 2, count: 3, minDone: 500, minAll: 800, frac: 0.625 });
  assert.equal(c.cardListTotals([{ entered: true, balance: 1, minPayment: 100, done: true }]).frac, 1);
  assert.equal(c.cardListTotals([{ entered: true, balance: 1, minPayment: 0, done: true }]).frac, 0, 'Y = 0 → смуга порожня, без ділення на 0');
});
test('підсумок «ОЧ»: залишок, сплачено N з M активних, платежі X з Y; закриті не в M; невідомий залишок не 0', function(){
  const t = c.installmentListTotals([{ active: true, paid: true, pay: 1000, balance: 8000 }, { active: true, paid: false, pay: 2000, balance: 4000 }, { active: false, paid: false, pay: 500, balance: 0 }, { active: true, paid: false, pay: 700, balance: null }]);
  assert.deepEqual(t, { balance: 12000, known: 3, rows: 4, paidN: 1, count: 3, payDone: 1000, payAll: 3700, frac: 1000 / 3700 });
  assert.equal(c.installmentListTotals([]).frac, 0);
  assert.equal(c.installmentListTotals([{ active: true, paid: false, pay: 100, balance: null }]).known, 0);
});
test('підпис рядка ОЧ: «N з M · до K числа», «Остання оплата», «✓ Сплачено в <місяці>», без терміну', function(){
  const R = (o) => c.installmentRowSub(Object.assign({ paid: false, month: '2026-10', dueDay: 5, k: 3, n: 12 }, o));
  assert.deepEqual(R({}), { text: '3 з 12 · до 5 числа', tone: '' });
  assert.equal(R({ k: 12 }).text, 'Остання оплата · до 5 числа');
  assert.deepEqual(R({ paid: true }), { text: '✓ Сплачено в жовтні', tone: 'ok' });
  assert.equal(R({ paid: true, month: '2026-12' }).text, '✓ Сплачено в грудні');
  assert.equal(R({ k: 0, n: 0 }).text, 'Оплата частинами · до 5 числа');
  assert.equal(R({ dueDay: null }).text, '3 з 12');
  assert.equal(R({ dueDay: 31, month: '2026-11' }).text, '3 з 12 · до 30 числа');
});
test('розмітка: старі «Разом мін. платіж», «Разом ОЧ», «Разом на місяць» прибрано; підсумки однакової будови; «Внести» — наявна пігулка', function(){
  assert.ok(!/<span class="card-summary-label">(Разом мін\. платіж|Разом на місяць|Разом ОЧ)</.test(SRC));
  ['Загальний борг', 'Загальний залишок ОЧ'].forEach(t => assert.ok(SRC.includes('>' + t + '<'), t));
  assert.match(SRC, /id="card-debt-summary-count"/); assert.match(SRC, /id="installment-summary-count"/);
  assert.match(SRC, /id="card-debt-summary-bar"/); assert.match(SRC, /id="installment-summary-bar"/);
  assert.match(SRC, /<span class="inc-pill">Внести<\/span>/);
  assert.match(SRC, /'Платежі за ' \+ listMonthWord\(selectedMonth\)/);
});
