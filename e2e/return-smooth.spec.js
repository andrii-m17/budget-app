// RETURN-SMOOTH (Rev 2.32.821+, C): кнопки під час опускання їдуть одразу на своє місце, хоч би як росла клавіатура перед виходом.
// Клавіатура емулюється через __vv: 440×894, спершу 479, потім 506.
const { test, expect, devices } = require('@playwright/test');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';

async function boot(browser, kind) {
  const ctx = await browser.newContext({ viewport: { width: 440, height: 894 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', colorScheme: 'dark', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null }; window.__hf = true; document.hasFocus = () => window.__hf; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((ua) => {
    const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } });
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } });
  }, devices['iPhone 14'].userAgent);
  const card = kind === 'card';
  await page.evaluate((c) => { switchTab('accounting'); if (c) { switchAccountingTab('debts'); openCardDebtEditor(0); } else { switchAccountingTab('installments'); openInstallmentEditor(0); } }, card);
  await page.waitForTimeout(900);
  const d = card ? '#card-debt-drawer' : '#installment-drawer', sel = card ? '#cdd-balance' : '#iddfielda1';
  if (!card) { await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(600); }
  const top = () => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, d);
  const restTop = await top();
  const tap = async () => { const bb = await page.locator(sel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const kb = async (h) => { await page.evaluate((k) => { window.__vv.h = k ? window.__H0 - k : null; window.visualViewport.dispatchEvent(new Event('resize')); }, h); await page.waitForTimeout(900); };
  if (card) { await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(700); }
  const field = card ? '#cddfielda1' : sel;
  const bb = await page.locator(field).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150); await kb(479); await kb(506);
  return { ctx, page, field, bar: d + (card ? ' .cdd-actions' : ' .och-actions') };
}
const fire = (page, w) => page.evaluate((w) => {
  if (w === 'blur' || w === 'focus') { window.__hf = w === 'focus'; window.dispatchEvent(new Event(w)); }
  else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => w }); document.dispatchEvent(new Event('visibilitychange')); }
}, w);
// верх ряду кнопок в останньому кадрі руху (анімації доведені) і в спокої
async function endVsRest(s) {
  const y = () => s.page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, s.bar);
  const end = await s.page.evaluate((q) => { document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) {} }); return document.querySelector(q).getBoundingClientRect().top; }, s.bar);
  await s.page.waitForTimeout(900);
  return Math.abs(end - (await y()));
}
for (const kind of ['card', 'inst']) {
  test(kind + ': клавіатура 479 → 506, повернення — ряд кнопок в останньому кадрі там же, де в спокої', async ({ browser }) => {
    const s = await boot(browser, kind);
    expect(await s.page.evaluate((q) => document.querySelector(q).getBoundingClientRect().bottom - window.__vv.h, s.bar), 'кнопки над клавіатурою').toBeLessThanOrEqual(1);
    await fire(s.page, 'blur'); await fire(s.page, 'hidden'); await s.page.waitForTimeout(300);
    await fire(s.page, 'visible'); await s.page.waitForTimeout(30);
    expect(await endVsRest(s)).toBeLessThanOrEqual(1);
    await s.ctx.close();
  });
  test(kind + ': клавіатура 479 → 506, закриття через ✓ — те саме', async ({ browser }) => {
    const s = await boot(browser, kind);
    await s.page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await s.page.waitForTimeout(30);
    expect(await endVsRest(s)).toBeLessThanOrEqual(1);
    await s.ctx.close();
  });
}
