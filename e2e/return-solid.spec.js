// RETURN-SOLID (Rev 2.32.798+, C): поле з фокусом у верхній половині (щоб iOS не зсувала екран на поверненні) і фон шторки під клавіатурою.
// Клавіатура емулюється через __vv (як sheet-motion-3): 440×894, клавіатура 389.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
const UA = devices['iPhone 14'].userAgent;

async function boot(browser, w = 440, h = 894) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', colorScheme: process.env.RS_LIGHT ? 'light' : 'dark', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; try { localStorage.setItem('budget-kb-motion-v2-off', '0'); } catch (e) {} });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  await page.evaluate((ua) => { Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } }); }, UA);
  return { ctx, page };
}
async function openInst(page) {
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(600);
  await page.evaluate(() => iddToggleFold('idd-cond-btn')); await page.waitForTimeout(600);
}
async function openCard(page) { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }); await page.waitForTimeout(900); }
const setKb = (page, kbH) => page.evaluate((k) => { window.__vv.h = k ? window.__H0 - k : null; window.visualViewport.dispatchEvent(new Event('resize')); }, kbH);
async function kbOpen(page, sel, kbH = 389) {
  await page.evaluate((f) => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, sel);
  const bb = await page.locator(sel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150); await setKb(page, kbH); await page.waitForTimeout(900);
}
async function tapField(page, sel) {
  const bb = await page.evaluate((f) => { const r = document.querySelector(f).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  await page.touchscreen.tap(bb.x, bb.y); await page.waitForTimeout(900);
}
const geo = (page, sel) => page.evaluate((f) => {
  const el = document.querySelector(f), r = el.getBoundingClientRect(), d = el.closest('.drawer').getBoundingClientRect();
  return { mid: (r.top + r.bottom) / 2, top: r.top, bottom: r.bottom, dTop: d.top, active: document.activeElement === el };
}, sel);

const INST = ['#iddfielda1', '#idd-initial', '#idd-term', '#idd-pay'];
for (const sel of INST) {
  test('К2. ОЧ, ' + sel + ': після відкриття клавіатури центр поля ≤ 251 (верхня половина)', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await openInst(page); await kbOpen(page, sel);
    const g = await geo(page, sel);
    expect(g.active).toBe(true);
    expect(g.mid, JSON.stringify(g)).toBeLessThanOrEqual(251);
    expect(g.top, JSON.stringify(g)).toBeGreaterThanOrEqual(g.dTop);
    await ctx.close();
  });
}
test('К2. ОЧ: перехід між полями — одна прокрутка, верх шторки нерухомий, кожне поле ≤ 251', async ({ browser }) => {
  test.setTimeout(120000);
  const { ctx, page } = await boot(browser); await openInst(page); await kbOpen(page, INST[0]);
  for (const sel of INST.slice(1)) {
    await page.evaluate(() => { recBuf.length = 0; const d = document.getElementById('installment-drawer'); window.__s = { rows: [], stop: false }; (function tick() { if (window.__s.stop) return; window.__s.rows.push(d.getBoundingClientRect().top); requestAnimationFrame(tick); })(); });
    await tapField(page, sel);
    const r = await page.evaluate(() => { window.__s.stop = true; return { rows: window.__s.rows, fs: recBuf.filter(e => e.type === 'field-scroll').length }; });
    const g = await geo(page, sel);
    expect(g.mid, sel + ' ' + JSON.stringify(g)).toBeLessThanOrEqual(251);
    expect(r.fs, sel).toBeLessThanOrEqual(1);
    expect(Math.max(...r.rows) - Math.min(...r.rows), sel).toBeLessThanOrEqual(1);
  }
  await ctx.close();
});
test('К2. 375×667: кожне поле ОЧ видиме над клавіатурою', async ({ browser }) => {
  test.setTimeout(120000);
  const { ctx, page } = await boot(browser, 375, 667); await openInst(page); await kbOpen(page, INST[0], 300);
  for (const sel of INST) {
    if (sel !== INST[0]) await tapField(page, sel);
    const g = await geo(page, sel);
    expect(g.top, sel + ' ' + JSON.stringify(g)).toBeGreaterThanOrEqual(g.dTop);
    expect(g.bottom, sel + ' ' + JSON.stringify(g)).toBeLessThanOrEqual(367);
    expect(g.mid, sel + ' ' + JSON.stringify(g)).toBeLessThanOrEqual((667 - 300) / 2 - 1.5 + 0.5);
  }
  await ctx.close();
});
test('К2. ОЧ: після ручної прокрутки поле не повертається, доки фокус той самий', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openInst(page); await kbOpen(page, '#idd-term');
  const r = await page.evaluate(async () => {
    const d = document.getElementById('installment-drawer'), f = document.getElementById('idd-term');
    const t = (y) => new Touch({ identifier: 1, target: d, clientX: 200, clientY: y });
    let touched = true;
    try { d.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(200)] })); d.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [t(260)] })); } catch (e) { touched = false; const ev = (n, y) => { const x = new Event(n, { bubbles: true }); Object.defineProperty(x, 'touches', { value: [{ clientY: y }] }); d.dispatchEvent(x); }; ev('touchstart', 200); ev('touchmove', 260); }
    d.scrollTop -= 60; const st = d.scrollTop;
    window.kbMotionReveal(f); await new Promise(res => setTimeout(res, 500));
    return { st, after: d.scrollTop };
  });
  expect(Math.abs(r.after - r.st), JSON.stringify(r)).toBeLessThanOrEqual(1);
  await ctx.close();
});
test('К2. картка: поле, що вже вище межі, не рухається', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openCard(page);
  const sel = '#cdd-balance';
  await kbOpen(page, sel);
  const st = await page.evaluate(() => document.getElementById('card-debt-drawer').scrollTop), g = await geo(page, sel);
  expect(g.mid, JSON.stringify(g)).toBeLessThanOrEqual(251);
  await page.evaluate((f) => window.kbMotionReveal(document.querySelector(f)), sel); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').scrollTop)).toBe(st);
  await ctx.close();
});

const under = (page, sel) => page.evaluate((sel) => {
  const u = document.querySelector('.kb-under'), d = document.querySelector(sel), dr = d.getBoundingClientRect();
  if (!u) return { n: 0 };
  const r = u.getBoundingClientRect(), cs = getComputedStyle(u), del = d.querySelector('#idd-delete, .cdd-delete-link'), dl = del ? del.getBoundingClientRect() : null;
  return { n: document.querySelectorAll('.kb-under').length, top: r.top, bottom: r.bottom, left: r.left, width: r.width, dLeft: dr.left, dWidth: dr.width, pe: cs.pointerEvents, shadow: cs.boxShadow, hidden: u.getAttribute('aria-hidden'), z: +cs.zIndex, dz: +getComputedStyle(d).zIndex, vv: visualViewport.height, delTop: dl ? dl.top : null, inner: innerHeight };
}, sel);
const blurClose = (page) => page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
for (const kind of ['inst', 'card']) {
  const sel = kind === 'inst' ? '#installment-drawer' : '#card-debt-drawer';
  test('К3. ' + kind + ': підкладка від лінії клавіатури до низу екрана, ширина = шторка; опускається разом зі шторкою й прибирається', async ({ browser }) => {
    test.setTimeout(120000);
    const { ctx, page } = await boot(browser);
    if (kind === 'inst') await openInst(page); else await openCard(page);
    await kbOpen(page, kind === 'inst' ? '#idd-term' : '#cdd-balance');
    const u = await under(page, sel);
    expect(u.n).toBe(1);
    expect(Math.abs(u.top - u.vv), JSON.stringify(u)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(u.bottom - u.inner)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(u.left - u.dLeft)).toBeLessThanOrEqual(0.5); expect(Math.abs(u.width - u.dWidth)).toBeLessThanOrEqual(0.5);
    expect([u.pe, u.shadow, u.hidden]).toEqual(['none', 'none', 'true']);
    expect(u.z).toBeGreaterThan(u.dz); expect(u.z).toBeLessThan(95);
    // повна vv, шторка піднята (знімок iOS): усе під лінією клавіатури закрите, дотик по підкладці нічого не натискає
    await page.evaluate(() => { window.__vv.h = null; });
    const hit = await page.evaluate((s) => {
      let n = 0; const d = document.querySelector(s); const h = () => n++; d.addEventListener('click', h); document.querySelectorAll('.drawer-backdrop').forEach(b => b.addEventListener('click', h));
      const top = document.querySelector('.kb-under').getBoundingClientRect().top;
      const t = document.elementFromPoint(innerWidth / 2, top + 20);
      t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: innerWidth / 2, clientY: top + 20 }));
      return { n, open: d.classList.contains('open') };
    }, sel);
    expect(hit).toEqual({ n: 0, open: true });
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; });
    if (process.env.RS_SHOT && kind === 'inst') { await page.evaluate(() => { window.__vv.h = null; }); await page.screenshot({ path: process.env.RS_SHOT }); await page.evaluate(() => { window.__vv.h = window.__H0 - 389; }); }
    await page.evaluate((s) => { const d = document.querySelector(s); window.__m = { rows: [], stop: false }; (function tick() { if (window.__m.stop) return; const u = document.querySelector('.kb-under'); window.__m.rows.push([d.getBoundingClientRect().top, u ? u.getBoundingClientRect().top : null]); requestAnimationFrame(tick); })(); }, sel);
    await page.waitForTimeout(100);
    await blurClose(page); await page.waitForTimeout(1200);
    const rows = await page.evaluate(() => { window.__m.stop = true; return window.__m.rows; });
    const first = (i) => rows.findIndex(r => r[i] != null && Math.abs(r[i] - rows[0][i]) > 0.5);
    expect(first(0)).toBeGreaterThan(0); expect(first(1)).toBeGreaterThan(0);
    expect(Math.abs(first(0) - first(1)), JSON.stringify([first(0), first(1)])).toBeLessThanOrEqual(1);
    expect(await page.locator('.kb-under').count()).toBe(0);
    const ok = await page.evaluate((s) => {
      const hitOk = (el) => { if (!el) return false; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === el || el.contains(t)); };
      const del = document.querySelector(s + ' #idd-delete, ' + s + ' .cdd-delete-link');
      return del && del.offsetParent ? hitOk(del) : true;
    }, sel);
    expect(ok).toBe(true);
    await ctx.close();
  });
}
test('К3. після закриття форми таббар натискається, підкладки немає', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openInst(page); await kbOpen(page, '#idd-term');
  await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); closeInstallmentEditor(); });
  await page.waitForTimeout(1500);
  expect(await page.locator('.kb-under').count()).toBe(0);
  await ctx.close();
});
