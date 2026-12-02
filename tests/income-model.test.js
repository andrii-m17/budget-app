// Rev 2.32.457 (OBLIK-INC, клас B): чиста модель «Доходів» — дельта, середнє за місяцями з даними, частки, «Разом» при додаванні частини, підписи рядків, графік «Пів року».
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['INC_MONTHS_LOC', 'INC_MONTHS_GEN', 'INC_MONTHS_SHORT', 'INC_BAR_MAX_H', 'incMonthLoc', 'incMonthGen', 'incMonthShort', 'incShiftMonth', 'incFmt', 'incomeSeries', 'incomeDelta', 'incomeRowSub', 'incomeAvg', 'incomeShares', 'incomeTotalWith', 'incomeSummaryModel', 'incomeChartModel']);
const J = v => JSON.parse(JSON.stringify(v));
const HIST = { '2026-07': 44000, '2026-08': 44000, '2026-09': 45000, '2026-10': 45000, '2026-11': 46000 };
const series = (h) => c.incomeSeries(m => (h || HIST)[m] || null, '2026-12');
test('місяці: родовий для «до», місцевий для «у», зсув через межу року', () => {
  assert.equal(c.incMonthGen('2026-11'), 'листопада'); assert.equal(c.incMonthLoc('2026-11'), 'листопаді'); assert.equal(c.incMonthShort('2026-12'), 'гру');
  assert.equal(c.incShiftMonth('2026-01', -1), '2025-12'); assert.equal(c.incShiftMonth('2026-12', 1), '2027-01'); assert.equal(c.incShiftMonth('2026-12', -5), '2026-07');
});
test('дельта: лише коли є обидва значення; відсоток цілий; напрям', () => {
  assert.deepEqual(J(c.incomeDelta(94600, 92102)), { diff: 2498, pct: 3, dir: 'up' });
  assert.equal(c.incomeDelta(90000, 100000).dir, 'down'); assert.equal(c.incomeDelta(90000, 100000).pct, -10);
  assert.equal(c.incomeDelta(5, 5).dir, 'same');
  assert.equal(c.incomeDelta(5000, null), null); assert.equal(c.incomeDelta(null, 5000), null); assert.equal(c.incomeDelta(0, 5000), null);
});
test('середнє — лише за місяці з даними, округлене до сотень; порожньо → null', () => {
  assert.equal(c.incomeAvg([44000, 44000, 45000, 45000, 46000, 48000]), 45300);
  assert.equal(c.incomeAvg([null, 46000, null, 48000]), 47000, 'місяці без даних не рахуються');
  assert.equal(c.incomeAvg([null, 0, null]), null);
});
test('частки джерел: цілі, сума 100, джерело без суми — 0', () => {
  assert.deepEqual(J(c.incomeShares([48000, 41600, 5000])), [51, 44, 5]);
  assert.deepEqual(J(c.incomeShares([100, 100, 100])), [34, 33, 33]);
  assert.deepEqual(J(c.incomeShares([0, 5000, null])), [0, 100, 0]);
  assert.deepEqual(J(c.incomeShares([null, null])), [0, 0]);
});
test('«Разом» при додаванні частини: уже внесено + нове; некоректне нове = 0; цілі гривні', () => {
  assert.equal(c.incomeTotalWith(30000, 18000), 48000); assert.equal(c.incomeTotalWith(30000, null), 30000); assert.equal(c.incomeTotalWith(30000, -5), 30000); assert.equal(c.incomeTotalWith(30000, NaN), 30000); assert.equal(c.incomeTotalWith(30000.4, 18000.6), 48001);
});
test('підсумок: сума, ▲ % до попереднього лише з даними, «внесено N з M», частки', () => {
  const m = J(c.incomeSummaryModel([{ cur: 48000, prev: 46000 }, { cur: 41600, prev: 41600 }, { cur: 5000, prev: null }]));
  assert.equal(m.total, 94600); assert.equal(m.prevTotal, 87600); assert.equal(m.filled, 3); assert.equal(m.count, 3); assert.equal(m.delta.dir, 'up'); assert.deepEqual(m.shares, [51, 44, 5]);
  const e = J(c.incomeSummaryModel([{ cur: null, prev: 46000 }, { cur: null, prev: null }]));
  assert.equal(e.total, 0); assert.equal(e.filled, 0); assert.equal(e.delta, null); assert.equal(e.prevTotal, 46000);
  assert.equal(J(c.incomeSummaryModel([{ cur: 5000, prev: null }])).delta, null, 'нема даних попереднього місяця — нема й позначки');
});
test('підписи рядків: ▲/▼ N ₴ до <місяця>, «Як у», «не було», порожній рядок з попереднім', () => {
  assert.deepEqual(J(c.incomeRowSub(48000, 46000, '2026-11')), { text: '▲ 2 000 ₴ до листопада', tone: 'up' });
  assert.deepEqual(J(c.incomeRowSub(40000, 46000, '2026-11')), { text: '▼ 6 000 ₴ до листопада', tone: 'down' });
  assert.deepEqual(J(c.incomeRowSub(41600, 41600, '2026-11')), { text: 'Як у листопаді', tone: 'same' });
  assert.deepEqual(J(c.incomeRowSub(5000, null, '2026-11')), { text: 'У листопаді не було', tone: 'none' });
  assert.deepEqual(J(c.incomeRowSub(null, 46000, '2026-11')), { text: 'У листопаді 46 000 ₴', tone: 'none' });
  assert.equal(c.incomeRowSub(null, null, '2026-11').text, '');
});
test('графік «Пів року»: 6 стовпчиків, висота від максимуму, середнє, різниця в заголовку; приклад з макета', () => {
  const m = J(c.incomeChartModel(series(), 48000));
  assert.equal(m.hasHistory, true); assert.equal(m.bars.length, 6);
  assert.deepEqual(m.bars.map(b => b.h), [71, 71, 72, 72, 74, 77]); assert.equal(m.bars[5].current, true);
  assert.equal(m.avg, 45300); assert.equal(m.avgH, 73);
  assert.deepEqual(m.head, { text: '▲ 2 000 ₴ до листопада', tone: 'up' });
});
test('графік: поле порожнє — стовпчик-заглушка на рівні попереднього і «у листопаді X ₴»; росте під час введення', () => {
  const m = J(c.incomeChartModel(series(), null));
  assert.equal(m.bars[5].empty, true); assert.equal(m.bars[5].h, m.bars[4].h); assert.deepEqual(m.head, { text: 'у листопаді 46 000 ₴', tone: 'none' });
  const a = J(c.incomeChartModel(series(), 30000)), b = J(c.incomeChartModel(series(), 60000));
  assert.ok(b.bars[5].h > a.bars[5].h, 'вищий ввід — вищий стовпчик'); assert.equal(b.bars[5].h, 77);
  assert.equal(a.head.tone, 'down');
});
test('графік: історія менша за 2 місяці → hasHistory=false; місяці з пропусками не ламають середнє', () => {
  assert.equal(J(c.incomeChartModel(series({}), 48000)).hasHistory, false);
  assert.equal(J(c.incomeChartModel(series({ '2026-11': 46000 }), 48000)).hasHistory, false);
  const gap = J(c.incomeChartModel(series({ '2026-08': 40000, '2026-11': 46000 }), 49000));
  assert.equal(gap.hasHistory, true); assert.equal(gap.avg, 45000); assert.equal(gap.bars[0].empty, true);
});
test('довге значення 9 999 999 не ламає модель', () => {
  const m = J(c.incomeChartModel(series(), 9999999));
  assert.equal(m.bars[5].h, 77); assert.ok(m.bars[0].h >= 4); assert.equal(c.incFmt(9999999), '9 999 999');
});
