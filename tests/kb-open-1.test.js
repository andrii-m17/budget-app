// Rev 2.32.459 (KB-OPEN-1): рішення «стартувати підйом зараз чи чекати передачі фокуса».
const test = require('node:test');
const assert = require('node:assert');
const { buildSandbox } = require('./extract');

const ctx = buildSandbox({}, ['kbPipeStartDecision']);
const d = (a) => ctx.kbPipeStartDecision(a);

test('KB-OPEN-1: без допоміжного поля — завжди animate', () => {
  for (const autoOpen of [false, true]) for (const kbShown of [false, true]) {
    assert.strictEqual(d({ proxyActive: false, autoOpen, kbShown }), 'animate');
  }
});
test('KB-OPEN-1: автофокус з клавіатурою — animate (одним рухом)', () => {
  assert.strictEqual(d({ proxyActive: true, autoOpen: true, kbShown: true }), 'animate');
});
test('KB-OPEN-1: автофокус без клавіатури — defer', () => {
  assert.strictEqual(d({ proxyActive: true, autoOpen: true, kbShown: false }), 'defer');
});
test('KB-OPEN-1: звичайний проксі-потік — defer, як було', () => {
  for (const kbShown of [false, true]) assert.strictEqual(d({ proxyActive: true, autoOpen: false, kbShown }), 'defer');
});
test('KB-OPEN-1: порожні/відсутні аргументи не кидають і дають defer лише для проксі без автофокусу', () => {
  assert.strictEqual(d({}), 'animate');
  assert.strictEqual(d({ proxyActive: true }), 'defer');
});
