// Rev 2.32.481 (GUARD-FOOTER, A): футер «Money Tree · Rev X» дорівнює APP_VERSION (гачок перед пушем перевіряє те саме)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const idx = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
test('футер версії збігається з APP_VERSION', () => {
  const v = /APP_VERSION\s*=\s*'([^']+)'/.exec(idx), f = /class="version-footer">Money Tree · Rev ([^<\s]+)</.exec(idx);
  assert.ok(v && f, 'APP_VERSION і футер є');
  assert.equal(f[1], v[1]);
});
test('pre-push-guard містить перевірку футера', () => {
  assert.ok(/version-footer/.test(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'hooks', 'pre-push-guard.js'), 'utf8')));
});
