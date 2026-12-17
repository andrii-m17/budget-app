// FORM-SAFE (Rev 2.32.591–593): чисті допоміжні функції; спершу червоні.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const J = (x) => JSON.parse(JSON.stringify(x));

// --- 591 DATE-KEEP
test('draftDateOnlyKeep: ручна дата без назви й суми живе лише до кінця того ж дня; без прапорця — ні', () => {
  const c = buildSandbox({ kyivTodayISO: (d) => (d || new Date()).toISOString().slice(0, 10) }, ['draftDateOnlyKeep']);
  const now = new Date('2026-12-17T10:00:00Z');
  assert.equal(c.draftDateOnlyKeep({ date: '2026-12-14', dateManual: true, savedAt: Date.parse('2026-12-17T08:00:00Z') }, now), true);
  assert.equal(c.draftDateOnlyKeep({ date: '2026-12-14', dateManual: true, savedAt: Date.parse('2026-12-16T22:00:00Z') }, now), false, 'вчорашня');
  assert.equal(c.draftDateOnlyKeep({ date: '2026-12-14', dateManual: false, savedAt: now.getTime() }, now), false);
  assert.equal(c.draftDateOnlyKeep({ date: '', dateManual: true, savedAt: now.getTime() }, now), false);
  assert.equal(c.draftDateOnlyKeep(null, now), false);
});

