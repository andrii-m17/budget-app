// SHEET-5553 (Крок 0, без змін коду): звіт MT-1202-5553. S1 — порожня прокрутка картки з клавіатурою (test.fail: падає на поточному коді, знімається разом із виправленням); S2 — захисник: видимий верх шторки при закритті клавіатури з ростом висоти (clip-path) не від'ємний і монотонний, хоча drawerTop у записі від'ємний.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
async function boot(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }); await page.waitForTimeout(900);
  return { ctx, page };
}
const kbOpen = async (page) => {
  const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(900);
};

test('S1. картка з клавіатурою, блок згорнутий: область прокрутки не довша за вміст (зараз +1 пт → шторка «гойдається» на iOS)', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  const m = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); return { cls: document.documentElement.className, max: d.scrollHeight - d.clientHeight, oy: getComputedStyle(d).overflowY }; });
  expect(m.cls).toContain('kb-sheet');
  expect(m.max <= 0 || m.oy === 'hidden', 'не прокручується: вміст ≤ висоти або overflow-y:hidden (надлишок ' + m.max + ' пт)').toBe(true);
  await ctx.close();
});

test('S2. закриття клавіатури з розгорнутим блоком: видимий верх (розмітка + clip-path) ≥ 8 і лише вниз, хоча верх розмітки від’ємний', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(900);
  await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); window.__r = { rows: [], stop: false };
    (function loop() { if (window.__r.stop) return; requestAnimationFrame(() => { const r = d.getBoundingClientRect(), m = /inset\(\s*([\d.]+)px/.exec(getComputedStyle(d).clipPath || ''); window.__r.rows.push([r.top, r.top + (m ? parseFloat(m[1]) : 0)]); loop(); }); })(); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(700);
  const rows = await page.evaluate(() => { window.__r.stop = true; return window.__r.rows; });
  expect(Math.min(...rows.map(r => r[0])), 'верх розмітки (те, що пише sheet-close як drawerTop) виходить за екран').toBeLessThan(0);
  const vis = rows.map(r => r[1]);
  expect(Math.min(...vis), 'видимий верх не вище 8 пт').toBeGreaterThanOrEqual(7);
  for (let i = 1; i < vis.length; i++) expect(vis[i] - vis[i - 1], 'видимий верх лише вниз, кадр ' + i).toBeGreaterThanOrEqual(-1);
  await ctx.close();
});

// Rev 2.32.474 (SHEET-FIT, C): розгорнута «Картка» (надлишок > відступу) лишається прокручуваною, але без пружного відскоку; шторка входу не зачеплена.
test('S3. картка з розгорнутою «Карткою» і клавіатурою: прокрутка лишається, overscroll-behavior-y:none; шторка входу без змін', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(900);
  await page.evaluate(() => document.getElementById('card-debt-drawer').dispatchEvent(new Event('touchstart', { bubbles: true }))); await page.waitForTimeout(100);
  const m = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), p = document.getElementById('profile-drawer'); return { max: d.scrollHeight - d.clientHeight, oy: getComputedStyle(d).overflowY, ob: getComputedStyle(d).overscrollBehaviorY, nos: d.classList.contains('sheet-noscroll'), pob: getComputedStyle(p).overscrollBehaviorY }; });
  expect(m.max, 'розгорнутий блок: є що прокручувати').toBeGreaterThan(16);
  expect(m.nos).toBe(false); expect(m.oy).toBe('auto'); expect(m.ob).toBe('none');
  expect(m.pob, 'вхід: лишається contain').toBe('contain');
  await ctx.close();
});
