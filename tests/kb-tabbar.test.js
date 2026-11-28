// KB-TABBAR (Rev 2.32.446): kbOpenReleaseIfIdle знімає body.kb-open лише коли нема ні шторки, ні keep-lift, ні проксі, ні фокусу в полі й висота вже «клавіатура закрита»; місця виклику. Синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();

function mk(o) {
  o = o || {};
  const cls = new Set(o.kbOpen === false ? [] : ['kb-open']);
  const events = [];
  const body = { classList: { contains: x => cls.has(x), remove: x => cls.delete(x), add: x => cls.add(x) } };
  const active = o.field ? { matches: () => true } : body;
  const g = { document: { body, activeElement: active }, window: { visualViewport: { height: o.vvH == null ? 894 : o.vvH }, innerHeight: 894 }, kbKeep: o.kbKeep || null, kbProxyActive: !!o.proxy, kbSheetActive: !!o.sheet,
    getBaseViewportHeight: () => 894, isKeyboardLikelyClosed: (base, h) => h >= base - 100, captureDebugGeometry: (t, d) => events.push([t, d && d.kbReleaseWhy]) };
  const c = ex.buildSandbox(g, ['kbOpenReleaseIfIdle', 'kbFocusInTextField']);
  return { c, cls, events };
}
test('вихід через фон: нема фокусу, висота повна, ні шторки, ні keep-lift — kb-open знято', () => {
  const { c, cls, events } = mk();
  assert.equal(c.kbOpenReleaseIfIdle('visible'), true); assert.equal(cls.has('kb-open'), false); assert.deepEqual(events, [['kb-open-released', 'visible']]);
});
test('звичайне закриття ще не завершилось (висота мала) — не чіпаємо; фокус у полі — не чіпаємо; класу нема — нічого', () => {
  assert.equal(mk({ vvH: 500 }).c.kbOpenReleaseIfIdle('focusout'), false);
  const a = mk({ field: true }); assert.equal(a.c.kbOpenReleaseIfIdle('visible'), false); assert.equal(a.cls.has('kb-open'), true);
  assert.equal(mk({ kbOpen: false }).c.kbOpenReleaseIfIdle('visible'), false);
});
test('шторка, keep-lift (KB-RESUME-8) і проксі — kb-open не чіпаємо (свої шляхи)', () => {
  ['sheet', 'proxy'].forEach(k => { const m = mk({ [k]: true }); assert.equal(m.c.kbOpenReleaseIfIdle('visible'), false, k); assert.equal(m.cls.has('kb-open'), true, k); });
  const m = mk({ kbKeep: { lift: 100 } }); assert.equal(m.c.kbOpenReleaseIfIdle('visible'), false); assert.equal(m.cls.has('kb-open'), true);
});
test('місця виклику: settle без шторки (focusout), kb-bg-reset, visibilitychange visible; keep-lift у kbResetOnBackground повертається раніше', () => {
  assert.match(SRC, /exitKbSheet\(true\);\n\s*kbOpenReleaseIfIdle\('focusout'\);/);
  assert.match(SRC, /handleKeyboardFieldFocusSettle\(\);\n\s*kbOpenReleaseIfIdle\('bg-reset'\);/);
  assert.match(SRC, /else if\(document\.visibilityState === 'visible'\) kbOpenReleaseIfIdle\('visible'\);/);
  assert.match(SRC, /if\(kbKeep\)\{ if\(why === 'hidden'\) kbKeepBackAgain\(\); else kbKeepShieldOff\(\); return; \}/);
  assert.match(SRC, /if\(kbKeep \|\| kbProxyActive \|\| kbSheetActive\) return false;/);
});
