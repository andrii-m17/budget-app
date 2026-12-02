// SHEET-5553 (Крок 0): прогалина діагностики. sheet-close пише drawerTop з getBoundingClientRect() — розмітку БЕЗ clip-path, тож при закритті клавіатури з ростом висоти там від'ємне значення (−201), хоча користувач бачить верх 8. Виправлення (за рішенням чату): писати ще й видимий верх (drawerVisTop). Тест todo до виправлення (як audit-a1).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DIAG = fs.readFileSync(path.join(__dirname, '..', 'js', 'diag.js'), 'utf8');
test('SHEET-5553: події шторки пишуть видимий верх (drawerVisTop) поряд із drawerTop', { todo: true }, () => {
  assert.ok(/drawerVisTop/.test(DIAG));
});
