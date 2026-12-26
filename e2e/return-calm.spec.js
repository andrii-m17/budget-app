// RETURN-CALM (Rev 2.32.801+, C): кнопки не відриваються від клавіатури. Клавіатура емулюється через __vv: 440×894, клавіатура 389 (лінія 505).
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
const LINE = 505;

async function boot(browser) {
  const ctx = await browser.newContext({ viewport: { width: 440, height: 894 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', colorScheme: 'dark', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null }; try { localStorage.setItem('budget-kb-motion-v2-off', '0'); } catch (e) {} });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate((ua) => {
    const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } });
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } });
  }, devices['iPhone 14'].userAgent);
  return { ctx, page };
}
async function open(page, kind) {
  if (kind === 'card') await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); });
  else await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(900);
  if (kind === 'card') await page.evaluate(() => cddToggleCard()); else await page.evaluate(() => iddToggleFold('idd-contract-btn'));
  await page.waitForTimeout(700);
}
const setKb = (page, on) => page.evaluate((k) => { window.__vv.h = k ? window.__H0 - 389 : null; window.visualViewport.dispatchEvent(new Event('resize')); }, on);
async function kbOpen(page, sel) {
  await page.evaluate((f) => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, sel);
  const bb = await page.locator(sel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150); await setKb(page, true); await page.waitForTimeout(900);
}
const geo = (page, sel) => page.evaluate((f) => {
  const el = document.querySelector(f), d = el.closest('.drawer'), r = el.getBoundingClientRect();
  const bar = d.querySelector('.och-actions, .cdd-actions').getBoundingClientRect(), del = d.querySelector('.cdd-delete-link').getBoundingClientRect();
  return { mid: (r.top + r.bottom) / 2, top: r.top, dTop: d.getBoundingClientRect().top, barTop: bar.top, barBottom: bar.bottom, delTop: del.top, active: document.activeElement === el, st: d.scrollTop, max: d.scrollHeight - d.clientHeight };
}, sel);

for (const sel of ['#cdd-balance', '#cddfielda1', '#cdd-limit', '#cdd-payday']) {
  test('картка, ' + sel + ': низ ряду кнопок на лінії клавіатури, «Видалити» під кнопками', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await open(page, 'card'); await kbOpen(page, sel);
    const g = await geo(page, sel);
    expect(g.active, JSON.stringify(g)).toBe(true);
    expect(LINE - g.barBottom, JSON.stringify(g)).toBeGreaterThanOrEqual(-1); // картка: ряд стоїть на 16 pt (відступ шторки) над лінією, як і в спокої
    expect(LINE - g.barBottom, JSON.stringify(g)).toBeLessThanOrEqual(17);
    expect(g.delTop, JSON.stringify(g)).toBeGreaterThanOrEqual(g.barBottom - 1);
    expect(g.top, 'поле видиме ' + JSON.stringify(g)).toBeGreaterThanOrEqual(g.dTop);
    expect(g.mid, 'поле над кнопками ' + JSON.stringify(g)).toBeLessThan(g.barTop);
    await ctx.close();
  });
}
for (const sel of ['#iddfielda1', '#idd-initial']) {
  test('ОЧ, ' + sel + ': центр ≤ 251, кнопки на лінії', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await open(page, 'inst'); await kbOpen(page, sel);
    const g = await geo(page, sel);
    expect(g.mid, JSON.stringify(g)).toBeLessThanOrEqual(251);
    expect(Math.abs(g.barBottom - LINE), JSON.stringify(g)).toBeLessThanOrEqual(10);
    await ctx.close();
  });
}
test('картка: після ручної прокрутки до «Видалити» форма не відскакує, доки поле те саме', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await open(page, 'card'); await kbOpen(page, '#cdd-limit');
  const r = await page.evaluate(async () => {
    const d = document.getElementById('card-debt-drawer'), f = document.getElementById('cdd-limit'), ev = (n, y) => { const x = new Event(n, { bubbles: true }); Object.defineProperty(x, 'touches', { value: [{ clientY: y }] }); d.dispatchEvent(x); };
    ev('touchstart', 260); ev('touchmove', 200);
    d.scrollTop = d.scrollHeight - d.clientHeight; const st = d.scrollTop;
    window.kbMotionReveal(f); await new Promise((res) => setTimeout(res, 500));
    return { st, after: d.scrollTop };
  });
  expect(Math.abs(r.after - r.st), JSON.stringify(r)).toBeLessThanOrEqual(1);
  await ctx.close();
});
// «поля → кнопки → Видалити» в кожному кадрі: відкриття клавіатури, перехід між полями, закриття
for (const [kind, a, b] of [['card', '#cdd-limit', '#cdd-balance'], ['inst', '#idd-initial', '#idd-pay']]) {
  test(kind + ': «Видалити» ніколи не над кнопками, і в русі теж', async ({ browser }) => {
    test.setTimeout(120000);
    const { ctx, page } = await boot(browser); await open(page, kind);
    await page.evaluate((s) => { const d = document.querySelector(s).closest('.drawer'), bar = d.querySelector('.och-actions, .cdd-actions'), del = d.querySelector('.cdd-delete-link'); window.__o = []; (function tick() { const x = del.getBoundingClientRect(), y = bar.getBoundingClientRect(); if (x.height && x.top < y.bottom - 1) window.__o.push([window.__ph || 'open', Math.round(performance.now()), Math.round(x.top), Math.round(y.bottom), document.activeElement.id, Math.round(d.scrollTop), Math.round(y.top)]); requestAnimationFrame(tick); })(); }, a);
    await kbOpen(page, a);
    await page.evaluate(() => { window.__ph = 'switch'; });
    await page.evaluate((s) => document.querySelector(s).focus({ preventScroll: true }), b); await page.waitForTimeout(900);
    await page.evaluate(() => { window.__ph = 'close'; document.activeElement.blur(); }); await setKb(page, false); await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__o.slice(0, 5)), 'кадри, де «Видалити» над кнопками: [фаза, мс, delTop, barBottom, поле, scrollTop, barTop]').toEqual([]);
    await ctx.close();
  });
}
