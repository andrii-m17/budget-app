// PAY-LABELS (Rev 2.32.604, B): підписи «Платежів» і прогрес ОЧ. Суми й статуси не змінюються.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({ PAY_OVALS: 0 }, ['payTilesModel', 'paySum', 'paySumText', 'payRowModel', 'payFmt', 'payPlural', 'ochOvalsModel', 'installmentPaymentsLeft', 'installmentListTotals', 'payDayLabel', 'payWeekEnd', 'payMonthLast', 'PAY_MONTHS_LOC', 'OCH_OVALS_MAX', 'pluralUa', 'ppDayDiff', 'payDow', 'PAY_DOW', 'PAY_MONTHS_SHORT', 'payDateShort', 'ppAddDays', 'ppClampDate', 'ppDaysInMonth', 'ppPad']);
const J = (x) => JSON.parse(JSON.stringify(x));
test('плитка «Пізніше в <місяці>»: усі 12 місяців у місцевому відмінку', () => {
  const loc = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні', 'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];
  loc.forEach((m, i) => {
    const today = '2026-' + String(i + 1).padStart(2, '0') + '-10';
    const tiles = J(c.payTilesModel({ items: [], later: [], unconfirmed: [] }, today));
    assert.equal(tiles[2].label, 'Пізніше ' + (i === 8 ? 'у' : 'в') + ' ' + m); // «в в» недопустиме: перед «вересні» — «у»
  });
});
test('пільговий день: «Сьогодні · останній день»; інші заголовки без змін', () => {
  assert.equal(c.payDayLabel('2026-10-14', '2026-10-15').title, 'Сьогодні · останній день');
  assert.equal(c.payDayLabel('2026-10-15', '2026-10-15').title, 'Сьогодні');
  assert.equal(c.payDayLabel('2026-10-16', '2026-10-15').title, 'Завтра');
});
test('шкала довгої ОЧ: 59 із 60 — остання поділка порожня; 60 із 60 — всі; коротка без змін', () => {
  const m59 = J(c.ochOvalsModel(60, 1000, 1000, 0)); // лишився 1 внесок
  assert.equal(m59.total, 24); assert.equal(m59.done, 23);
  assert.equal(J(c.ochOvalsModel(60, 0, 1000, 0)).done, 24);
  assert.deepEqual(J(c.ochOvalsModel(10, 3000, 1000, 0)), { mode: 'ovals', total: 10, done: 7 });
});
test('підсумок «650 ₴ + 1 без суми»', () => {
  assert.equal(c.paySumText(c.paySum([{ amount: 650 }, { amount: null }])), '650 ₴ + 1 без суми');
  assert.equal(c.paySumText(c.paySum([{ amount: 650, estimated: true }, { amount: null }, { amount: null }])), '≈ 650 ₴ + 2 без суми');
  assert.equal(c.paySumText(c.paySum([{ amount: 650 }])), '650 ₴');
});
test('прогрес ОЧ: погашена, але не прихована, рахується повністю сплаченою (було 50 % → 10 %)', () => {
  const items = [{ active: false, paid: false, pay: 0, payRef: 1000, balance: 0 }, { active: true, paid: false, pay: 1000, balance: 9000 }];
  const t = J(c.installmentListTotals(items));
  assert.equal(t.paidN, 1); assert.equal(t.count, 2); assert.equal(Math.round(t.frac * 100), 50);
});
