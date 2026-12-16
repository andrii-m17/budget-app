// Rev 2.32.585 (PUSH-SERIAL): черга відправок за ключем — порядок, помилка не блокує, пакет займає всі свої ключі, без черги старт синхронний.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({}, ['pushSerial', 'pushSerialMany', 'PUSH_CHAINS']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test('два кроки одного ключа йдуть строго по черзі', async () => {
  const log = [];
  const a = c.pushSerial('k', async () => { log.push('a0'); await wait(40); log.push('a1'); });
  const b = c.pushSerial('k', async () => { log.push('b0'); log.push('b1'); });
  await Promise.all([a, b]);
  assert.deepEqual(log, ['a0', 'a1', 'b0', 'b1']);
});
test('помилка першого кроку не блокує другий, а ланцюг очищується', async () => {
  const a = c.pushSerial('k2', async () => { throw new Error('boom'); });
  const b = c.pushSerial('k2', async () => 7);
  await assert.rejects(a, /boom/);
  assert.equal(await b, 7);
  await wait(5);
  let started = false; await c.pushSerial('k2', async () => { started = true; });
  assert.equal(started, true); // ланцюг очищено: нове завдання не чекає
});
test('різні ключі не чекають одне одного; без черги старт синхронний', async () => {
  let started = false;
  const p = c.pushSerial('x', async () => { started = true; await wait(30); });
  assert.equal(started, true, 'без попередника fn стартує синхронно');
  const t0 = Date.now(); await c.pushSerial('y', async () => {}); assert.ok(Date.now() - t0 < 25);
  await p;
});
test('пакет займає чергу для кожного свого id: окрема правка чекає завершення пакета', async () => {
  const log = [];
  const batch = c.pushSerialMany(['i1', 'i2'], async () => { log.push('batch0'); await wait(40); log.push('batch1'); });
  const single = c.pushSerial('i2', async () => { log.push('single'); });
  await Promise.all([batch, single]);
  assert.deepEqual(log, ['batch0', 'batch1', 'single']);
});

test('охорона: кожен fallback пакета по одному (витрати, доходи, борги) викликається з inChain (інакше взаємоблокування)', () => {
  const SRC = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  ['Expense', 'Income', 'Debt'].forEach((k) => {
    const re = new RegExp('await push' + k + 'RecordPilot\\((?:r\\.rec|rec), \\{ suppressPull: true([^}]*)\\}\\)', 'g');
    const m = SRC.match(re) || [];
    assert.ok(m.length >= 1, k + ': fallback не знайдено');
    m.forEach((x) => assert.ok(/inChain: true/.test(x), k + ': без inChain: ' + x));
  });
});
