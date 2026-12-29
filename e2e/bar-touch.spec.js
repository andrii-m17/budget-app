// RETURN-RULES (Rev 2.32.806+, C): після повернення шторка завжди опускається. Клавіатура емулюється через __vv: 440×894, клавіатура 389.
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
  const setKb = (on) => page.evaluate((k) => { window.__vv.h = k ? window.__H0 - 389 : null; window.visualViewport.dispatchEvent(new Event('resize')); }, on);
  await tap(); await page.waitForTimeout(150); await setKb(true); await page.waitForTimeout(900);
  expect(await top(), 'шторка піднята').toBeLessThan(restTop - 20);
  return { ctx, page, d, sel, restTop, top, tap, setKb };
}
const fire = (page, what) => page.evaluate((w) => {
  if (w === 'blur' || w === 'focus') { window.__hf = w === 'focus'; window.dispatchEvent(new Event(w)); }
  else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => w }); document.dispatchEvent(new Event('visibilitychange')); }
}, what);
// мс від події до першого руху вниз
const startDelay = (page, d, what, extra) => page.evaluate(([q, w, ex]) => new Promise((done) => {
  const el = document.querySelector(q), y0 = el.getBoundingClientRect().top;
  if (w === 'focus') { window.__hf = true; window.dispatchEvent(new Event('focus')); }
  else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => w }); document.dispatchEvent(new Event('visibilitychange')); }
  const t0 = performance.now();
  if (ex) setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 30);
  (function tick() { const t = performance.now() - t0; if (el.getBoundingClientRect().top > y0 + 1) return done(t); if (t > 1500) return done(null); requestAnimationFrame(tick); })();
}), [d, what, !!extra]);
const lowered = async (s) => { await s.page.waitForTimeout(900); expect(Math.abs((await s.top()) - s.restTop), 'шторка внизу').toBeLessThanOrEqual(1); expect(await s.page.evaluate((q) => document.activeElement === document.querySelector(q), s.sel), 'фокус знято').toBe(false); };


const spy = (page) => page.evaluate(() => { window.__b = []; const S = () => document.activeElement && document.activeElement.id === 'fldsvc1'; let was = false; window.__iv = setInterval(() => { const n = S(); if (n !== was) { window.__b.push([Math.round(performance.now()), n ? 'on:' + document.activeElement.getAttribute('inputmode') : 'off:' + (document.activeElement.id || document.activeElement.tagName)]); was = n; } }, 4); });
const away = async (s) => { await fire(s.page, 'blur'); await s.page.waitForTimeout(400); await fire(s.page, 'hidden'); await s.page.waitForTimeout(100); await fire(s.page, 'visible'); await s.setKb(false); await s.page.waitForTimeout(700); };
for (const kind of ['card', 'inst']) {
  test(kind + ': дотик по заголовку після повернення — приховане поле 60 мс, форма стоїть', async ({ browser }) => {
    const s = await boot(browser, kind); await away(s); await spy(s.page); const t0 = await s.top();
    const h = await s.page.evaluate((d) => { const r = document.querySelector(d).getBoundingClientRect(); return [r.left + r.width / 2, r.top + 30]; }, s.d);
    await s.page.touchscreen.tap(...h); await s.page.waitForTimeout(500);
    const b = await s.page.evaluate(() => window.__b); expect(b.length).toBe(2); expect(b[0][1]).toBe('on:none');
    expect(Math.abs(await s.top() - t0)).toBeLessThanOrEqual(1);
    await s.page.touchscreen.tap(...h); await s.page.waitForTimeout(300); expect((await s.page.evaluate(() => window.__b)).length).toBe(2);
    await s.tap(); await s.page.waitForTimeout(150); await s.setKb(true); await s.page.waitForTimeout(700); expect(await s.top()).toBeLessThan(s.restTop - 20); await s.ctx.close();
  });
  test(kind + ': перший дотик по полю — приховане поле не чіпаємо', async ({ browser }) => {
    const s = await boot(browser, kind); await away(s); await spy(s.page); await s.tap(); await s.page.waitForTimeout(400);
    const b = await s.page.evaluate(() => window.__b); expect(b.filter(x => /none/.test(x[1])).length).toBe(0); await s.ctx.close();
  });
  test(kind + ': «Скасувати» після повернення закриває форму', async ({ browser }) => {
    const s = await boot(browser, kind); await away(s); await spy(s.page); await s.page.locator(s.d + ' button:has-text("Скасувати")').first().tap(); await s.page.waitForTimeout(600);
    const b = await s.page.evaluate(() => window.__b); expect(b.length).toBe(2);
    expect(await s.page.evaluate((d) => document.querySelector(d).classList.contains('open'), s.d)).toBe(false); await s.ctx.close();
  });
  test(kind + ': без виходу дотик нічого не робить', async ({ browser }) => {
    const s = await boot(browser, kind); await s.page.evaluate(() => document.activeElement.blur()); await s.setKb(false); await s.page.waitForTimeout(600); await spy(s.page);
    const h = await s.page.evaluate((d) => { const r = document.querySelector(d).getBoundingClientRect(); return [r.left + r.width / 2, r.top + 30]; }, s.d); await s.page.touchscreen.tap(...h); await s.page.waitForTimeout(300);
    expect((await s.page.evaluate(() => window.__b)).length).toBe(0); await s.ctx.close();
  });
}
