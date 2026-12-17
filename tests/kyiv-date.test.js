'use strict';
// Rev 2.32.616 (KYIV-DATE): «сьогодні», межа дня й місяць запису — за Києвом незалежно від поясу пристрою.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const ex = require('./extract');
const ctx = ex.buildSandbox({}, ['kyivParts', 'kyivView', 'kyivTodayISO', 'localDateISO', 'groupInboxByDay', 'MONO_MONTHS_GEN']);
test('X8: 31.12 22:30 UTC = 1 січня 00:30 за Києвом; kyivView дає київські компоненти', () => {
  const v = ctx.kyivView('2026-12-31T22:30:00Z');
  assert.equal(v.getFullYear(), 2027); assert.equal(v.getMonth(), 0); assert.equal(v.getDate(), 1); assert.equal(v.getHours(), 0); assert.equal(v.getMinutes(), 30);
  assert.ok(!isNaN(v)); assert.ok(isNaN(ctx.kyivView('не дата')));
});
test('X8: Monobank «Вхідні» групує за київським днем: 31.12 22:30 UTC і 1.01 05:00 UTC — одна група «Сьогодні»', () => {
  const g = JSON.parse(JSON.stringify(ctx.groupInboxByDay([{ tx_time: '2027-01-01T05:00:00Z' }, { tx_time: '2026-12-31T22:30:00Z' }], '2027-01-01T06:00:00Z')));
  assert.equal(g.length, 1); assert.equal(g[0].label, 'Сьогодні'); assert.equal(g[0].rows.length, 2);
});
test('X8: localDateISO() без аргументу — київська дата, не залежить від TZ пристрою', () => {
  const prev = process.env.TZ;
  try {
    for (const tz of ['Europe/Warsaw', 'America/New_York', 'Pacific/Auckland']) {
      process.env.TZ = tz;
      assert.equal(ctx.localDateISO(), ctx.kyivTodayISO(), tz);
    }
  } finally { if (prev === undefined) delete process.env.TZ; else process.env.TZ = prev; }
});
test('охоронець: у коді немає «сьогодні» за поясом пристрою', () => {
  const files = ['index.html'].concat(fs.readdirSync(path.join(__dirname, '..', 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f));
  const bad = [];
  files.forEach(f => {
    fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n').forEach((line, i) => {
      const t = line.trim(); if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
      if (/new Date\(\)\.(getFullYear|getMonth|getDate|getDay)\(/.test(line) || /new Date\(\)\.toISOString\(\)\.(slice|substring)\(0, ?10\)/.test(line)) bad.push(f + ':' + (i + 1));
    });
  });
  assert.deepEqual(bad, [], 'сьогоднішня дата лише через localDateISO()/kyivTodayISO()');
});
