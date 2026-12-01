// Rev 2.32.456 (POP-1, клас B): placeAnchoredPopover — чиста функція розміщення підказки біля якоря.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['placeAnchoredPopover']);
const J = v => JSON.parse(JSON.stringify(v));
const VP = { w: 390, h: 844 };
const INS = { top: 59 + 8, bottom: (844 - 748) + 8 }; // безпечна зона 59 + 8; верх таббара 748 → нижній запас 96 + 8
const dot = (cx, cy) => ({ left: cx - 3.5, right: cx + 3.5, top: cy - 3.5, bottom: cy + 3.5 });
test('багато місця знизу → below: під крапкою на 8 pt, по центру крапки', () => {
  const r = J(c.placeAnchoredPopover(dot(195, 200), 300, 120, VP, INS));
  assert.equal(r.side, 'below'); assert.equal(r.top, 203.5 + 8 - 0); assert.equal(r.left, 45); assert.equal(r.arrowX, 150); assert.equal(r.maxHeight, null);
});
test('крапка над таббаром (знизу не влазить, зверху влазить) → above: над крапкою на 8 pt', () => {
  const r = J(c.placeAnchoredPopover(dot(195, 700), 300, 120, VP, INS));
  assert.equal(r.side, 'above'); assert.equal(r.top, 696.5 - 8 - 120); assert.equal(r.maxHeight, null);
  assert.ok(r.top + 120 <= 748 - 8 + 0.01 || r.top + 120 <= 844 - INS.bottom);
});
test('крапка біля правого краю → підказка затиснута до 16 pt від краю, стрілка лишається на крапці', () => {
  const r = J(c.placeAnchoredPopover(dot(300, 200), 300, 100, VP, INS)); // крапка правіше центру: 300 − 150 = 150 + 300 = 450 > 374 → затиснуто
  assert.equal(r.left, 390 - 16 - 300); assert.equal(r.left + r.width, 374);
  assert.equal(r.arrowX, 300 - r.left); // 300 − 74 = 226: стрілка рівно на крапці
  assert.ok(r.arrowX <= r.width - 16 && r.arrowX >= 16);
});
test('біля лівого краю: left = 16; стрілка не ближче 16 pt до кута', () => {
  const r = J(c.placeAnchoredPopover(dot(20, 200), 300, 100, VP, INS));
  assert.equal(r.left, 16); assert.equal(r.arrowX, 16); // 20 − 16 = 4 < 16 → затиснуто
});
test('низьке вікно: обидва боки не влазять → бік із більшим місцем + maxHeight; підказка не виходить за межі', () => {
  const vp = { w: 390, h: 400 }, ins = { top: 59 + 8, bottom: 100 + 8 }; // використовна зона 67…292
  const below = J(c.placeAnchoredPopover(dot(195, 120), 300, 300, vp, ins)); // знизу 292 − 131.5 = 160,5; зверху 116,5 − 8 − 67 = 41,5
  assert.equal(below.side, 'below'); assert.ok(below.maxHeight > 150 && below.maxHeight < 161); assert.ok(below.top + below.maxHeight <= 292.01);
  const above = J(c.placeAnchoredPopover(dot(195, 250), 300, 300, vp, ins)); // знизу 292 − 261,5 = 30,5; зверху 246,5 − 8 − 67 = 171,5
  assert.equal(above.side, 'above'); assert.ok(above.maxHeight > 170 && above.top >= 67 - 0.01); assert.equal(Math.round(above.top + above.maxHeight), Math.round(246.5 - 8));
});
test('ширина не більша за vw − 32', () => {
  const r = J(c.placeAnchoredPopover(dot(160, 200), 300, 80, { w: 320, h: 700 }, INS));
  assert.equal(r.width, 288); assert.equal(r.left, 16);
});
