// BAR-PROBE (Rev 2.32.808): типово вимкнено — жодної різниці; увімкнено — по одному способу за повернення на першому дотику не по полю.
const { test, expect, devices } = require('@playwright/test');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';

async function boot(browser, on) {
  const ctx = await browser.newContext({ viewport: { width: 440, height: 894 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', colorScheme: 'dark', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await page.addInitScript((flag) => { window.__kbNoAuto = true; window.__vv = { h: null }; if (flag) localStorage.setItem('budget-kb-bar-probe', '1'); }, on);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((ua) => {
    const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } });
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } });
    switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0);
  }, devices['iPhone 14'].userAgent);
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.__svc = 0; document.addEventListener('focusin', (e) => { if (e.target.id === 'fldsvc1') window.__svc++; }, true); recBuf.length = 0; });
  return { ctx, page };
}
const leaveAndBack = async (page) => {
  const vis = (v) => page.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await page.evaluate(() => { document.querySelector('#cdd-balance').focus({ preventScroll: true }); window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(900);
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await vis('hidden'); await page.waitForTimeout(100);
  await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }); await vis('visible'); await page.waitForTimeout(900);
};
const tapAt = async (page, sel) => { const bb = await page.locator(sel).first().boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(450); };
const events = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'bar-probe'));
const HEAD = '#card-debt-drawer .drawer-head h2';

test('вимкнено (типово): службове поле не фокусується, подій немає, шторка відкрита', async ({ browser }) => {
  const { ctx, page } = await boot(browser, false);
  await leaveAndBack(page); await tapAt(page, HEAD);
  expect(await page.evaluate(() => [window.__svc, document.getElementById('card-debt-drawer').classList.contains('open')])).toEqual([0, true]);
  expect(await events(page)).toEqual([]);
  await ctx.close();
});
test('увімкнено: способи чергуються за поверненнями, один раз за повернення, шторка не реагує', async ({ browser }) => {
  const { ctx, page } = await boot(browser, true);
  for (let i = 0; i < 3; i++) {
    await leaveAndBack(page);
    const top = () => page.evaluate(() => Math.round(document.getElementById('card-debt-drawer').getBoundingClientRect().top));
    const y = await top();
    await tapAt(page, HEAD); await tapAt(page, HEAD);
    expect(Math.abs((await top()) - y)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.activeElement.id)).not.toBe('fldsvc1');
  }
  const ev = await events(page);
  expect(ev.map((e) => e.method)).toEqual(['sync', 'none', 'late60']);
  expect(ev.every((e) => e.ms >= 0 && typeof e.hasFocus === 'boolean' && e.vvBefore > 0 && e.vvAfter > 0)).toBe(true);
  expect(await page.evaluate(() => [window.__svc, document.getElementById('card-debt-drawer').classList.contains('open'), document.getElementById('fldsvc1').hasAttribute('inputmode')])).toEqual([3, true, false]);
  await ctx.close();
});
test('увімкнено: перший дотик по полю — нічого; наступний дотик не по полю теж нічого', async ({ browser }) => {
  const { ctx, page } = await boot(browser, true);
  await leaveAndBack(page); await tapAt(page, '#cdd-balance'); await tapAt(page, HEAD);
  expect(await page.evaluate(() => window.__svc)).toBe(0);
  expect(await events(page)).toEqual([]);
  await ctx.close();
});
test('перемикач «Для розробника»: на iPhone видно й вмикає, поза iPhone прихований', async ({ browser }) => {
  const { ctx, page } = await boot(browser, false);
  const state = () => page.evaluate(() => { renderTestingDrawer(); return [document.getElementById('barprobe-card').classList.contains('hidden'), document.getElementById('barprobe-btn').getAttribute('aria-checked')]; });
  expect(await state()).toEqual([false, 'false']);
  await page.evaluate(() => document.getElementById('barprobe-btn').click());
  expect(await state()).toEqual([false, 'true']);
  await page.evaluate(() => { Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (Macintosh)' }); Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => 0 }); });
  expect((await state())[0]).toBe(true);
  await ctx.close();
});
