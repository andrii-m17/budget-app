// KB-JUMPS (Rev 2.32.720+, C): стрибки шторок з клавіатурою й плашка. Клавіатура емулюється через __vv (як sheet-motion-3).
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
const UA = devices['iPhone 14'].userAgent;

async function boot(browser, flag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript((f) => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; if (f) { try { localStorage.setItem('budget-kb-motion-v2', '1'); } catch (e) {} } }, flag);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  // UA підміняється ПІСЛЯ завантаження: IS_IOS_RUNTIME лишається не-iOS (конвеєр без проксі-передачі фокуса, як у fold-smooth), а kbV2Eligible читає navigator у момент входу й бачить iPhone
  await page.evaluate((ua) => { Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } }); }, UA);
  return { ctx, page };
}
const sampler = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel); window.__sm = { rows: [], stop: false, t0: performance.now() };
  (function tick() { if (window.__sm.stop) return; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); window.__sm.rows.push([performance.now() - window.__sm.t0, r.top, r.height, cs.clipPath, cs.maxHeight]); requestAnimationFrame(tick); })();
}, sel);
const stop = (page) => page.evaluate(() => { window.__sm.stop = true; return window.__sm.rows; });
const stall = (page) => page.evaluate(() => { window.__stall = setInterval(() => { const t = performance.now(); while (performance.now() - t < 30); }, 70); });
const unstall = (page) => page.evaluate(() => clearInterval(window.__stall));
async function openInst(page) { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900); await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700); } // поля — у блоці «Договір»
async function kbOpen(page, fieldSel) {
  await page.evaluate((f) => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, fieldSel);
  const bb = await page.locator(fieldSel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  const K = await page.evaluate(() => Math.round(window.__H0 * 0.4));
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900); return K;
}
const kbClose = (page) => page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('resize')); });
async function openCard(page) { await page.evaluate(() => { debts.forEach(d => { if (d.month === selectedMonth) d.deletedAt = new Date().toISOString(); }); debts = debts.filter(d => d.month !== selectedMonth); renderAll(); switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }); await page.waitForTimeout(900); }
const rec = (page, sel) => page.evaluate((sel) => { const el = document.querySelector(sel); window.__r = { rows: [], stop: false }; (function tick() { if (window.__r.stop) return; window.__r.rows.push({ top: el.getBoundingClientRect().top, sheet: document.documentElement.classList.contains('kb-sheet') }); requestAnimationFrame(tick); })(); }, sel);
const recStop = (page) => page.evaluate(() => { window.__r.stop = true; return window.__r.rows; });

test('П4: «Боргу немає» з клавіатурою — закриття без стрибка в кінці', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await expect(page.locator('#cdd-nodebt')).toBeVisible();
  const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  await rec(page, '#card-debt-drawer');
  // порядок iOS: focusout → click у тому самому завданні, закриття шторки — пізніше
  await page.evaluate(() => { document.activeElement.blur(); cddNoDebt(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1200);
  const rows = await recStop(page);
  const h1 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  expect(h0 - h1, 'вміст справді коротшає').toBeGreaterThan(20);
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i].top, 'лише вниз, кадр ' + i).toBeGreaterThanOrEqual(rows[i - 1].top - 0.5);
    if (!rows[i].sheet && rows[i - 1].sheet) expect(Math.abs(rows[i].top - rows[i - 1].top), 'зняття kb-sheet без стрибка').toBeLessThanOrEqual(1);
  }
  const lift = await page.evaluate(() => [document.documentElement.style.getPropertyValue('--sheet-lift'), getComputedStyle(document.getElementById('card-debt-drawer')).transform]);
  expect(parseFloat(lift[0]) || 0).toBe(0);
  await ctx.close();
});

test('П4: вміст виріс під час набору (з’явився рядок) — закриття так само без стрибків', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await page.locator('#cdd-balance').fill('5000'); await page.waitForTimeout(400);
  await rec(page, '#card-debt-drawer');
  await kbClose(page); await page.waitForTimeout(1200);
  const rows = await recStop(page);
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i].top, 'лише вниз, кадр ' + i).toBeGreaterThanOrEqual(rows[i - 1].top - 0.5);
    if (!rows[i].sheet && rows[i - 1].sheet) expect(Math.abs(rows[i].top - rows[i - 1].top), 'зняття kb-sheet без стрибка').toBeLessThanOrEqual(1);
  }
  await ctx.close();
});

for (const dir of ['open', 'close']) {
  test('П1: ' + (dir === 'open' ? 'розгортання' : 'згортання') + ' блоку «Картка» з клавіатурою — один рух: верх і кнопки без стрибка', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
    const toggle = () => page.evaluate(() => document.getElementById('cdd-cardrow').click());
    if (dir === 'close') { await toggle(); await page.waitForTimeout(900); }
    const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
    await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), b = d.querySelector('.cdd-actions'); window.__r = { rows: [], stop: false };
      const push = () => window.__r.rows.push([d.getBoundingClientRect().top, b.getBoundingClientRect().top]); push();
      (function tick() { if (window.__r.stop) return; push(); requestAnimationFrame(tick); })(); });
    await toggle(); await page.waitForTimeout(900);
    const rows = await recStop(page);
    const h1 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
    expect(Math.abs(h1 - h0), 'блок справді змінив висоту').toBeGreaterThan(20);
    [['верх', 0], ['кнопки', 1]].forEach(([name, k]) => {
      const a = rows[0][k], z = rows[rows.length - 1][k], sign = Math.sign(z - a);
      rows.forEach((r, i) => { expect(r[k], name + ' у межах [старт, кінець], кадр ' + i).toBeGreaterThanOrEqual(Math.min(a, z) - 1); expect(r[k], name + ', кадр ' + i).toBeLessThanOrEqual(Math.max(a, z) + 1); if (i) expect((r[k] - rows[i - 1][k]) * sign, name + ' в один бік, кадр ' + i).toBeGreaterThanOrEqual(-1); });
    });
    await ctx.close();
  });
}
