// FOLD-SMOOTH (Rev 2.32.464, B): плавне розгортання згортних блоків (.fold-head/.fold-body) і стрибок біля «Видалити». Клавіатура емулюється через __vv (як у keyboard.spec).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8934';

async function boot(browser, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w || 440, height: h || 956 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  return { ctx, page };
}
// покадровий семпл шторки: час, видимий верх (rect.top + верхня обрізка), висота, низ, translate
const startSampler = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel); window.__fs = { rows: [], stop: false, t0: performance.now() };
  (function tick() {
    if (window.__fs.stop) return;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    window.__fs.rows.push([Math.round((performance.now() - window.__fs.t0) * 10) / 10, Math.round(r.top * 10) / 10, Math.round(r.height * 10) / 10, Math.round(r.bottom * 10) / 10, cs.translate, cs.clipPath, cs.transform]);
    requestAnimationFrame(tick);
  })();
}, sel);
const stopSampler = (page) => page.evaluate(() => { window.__fs.stop = true; return window.__fs.rows; });
const kbOpen = async (page, fieldSel) => {
  await page.evaluate((f) => { const e = document.querySelector(f); e.scrollIntoView({ block: 'nearest' }); }, fieldSel);
  const bb = await page.locator(fieldSel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  const K = await page.evaluate(() => Math.round(window.__H0 * 0.4));
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900);
  return K;
};
const kbClose = async (page) => { await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('resize')); }); };
module.exports = { boot, startSampler, stopSampler, kbOpen, kbClose };


const SPEC = {
  card: { open: () => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }, sel: '#card-debt-drawer', toggle: () => cddToggleCard(), field: '#cdd-balance', name: 'Картка' },
  inst: { open: () => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); }, sel: '#installment-drawer', toggle: () => iddToggleFold('idd-contract-btn'), field: '#idd-pay', name: 'ОЧ «Договір»' },
};
const clipBottom = (c) => { const m = /inset\(\s*[\d.]+(?:px)?\s+[\d.]+(?:px)?\s+([\d.]+)px/.exec(c || ''); return m ? parseFloat(m[1]) : 0; };
const tr = (t) => { const m = /(-?[\d.]+)px\s*$/.exec(t || ''); return m ? parseFloat(m[1]) : 0; };
async function openSheet(page, kind) { await page.evaluate(SPEC[kind].open); await page.waitForTimeout(900); }
const toggle = (page, kind) => page.evaluate(SPEC[kind].toggle);

for (const kind of ['card', 'inst']) {
  test('1. ' + SPEC[kind].name + ': розгортання й згортання без клавіатури — рух монотонний, ≤ 20 пт за кадр, верх не вище 8 пт, без кадру зі зміненою висотою без translate @smoke', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await openSheet(page, kind);
    for (const dir of ['open', 'close']) {
      await startSampler(page, SPEC[kind].sel); await toggle(page, kind); await page.waitForTimeout(700);
      const rows = await stopSampler(page);
      const moving = rows.filter(r => r[4] !== 'none');
      expect(moving.length, dir + ': рух є').toBeGreaterThan(3);
      const tops = rows.map(r => r[1]), sgn = dir === 'open' ? -1 : 1;
      for (let k = 1; k < tops.length; k++) {
        expect(sgn * (tops[k] - tops[k - 1]), dir + ': монотонність, кадр ' + k).toBeGreaterThanOrEqual(-1.5);
        const gap = Math.max(1, (rows[k][0] - rows[k - 1][0]) / 16.7); // кадр, пропущений тестовим середовищем, не рахується за один
        expect(Math.abs(tops[k] - tops[k - 1]) / gap, dir + ': крок кадру ' + k + ' (' + tops[k - 1] + '→' + tops[k] + ', гап ' + (rows[k][0] - rows[k - 1][0]) + ' мс)').toBeLessThanOrEqual(21); // 20 пт + 1 пт на округлення знімка
      }
      expect(Math.min(...tops), dir + ': верх не вище 8 пт').toBeGreaterThanOrEqual(8);
      const fin = tops[tops.length - 1];
      rows.forEach((r, k) => { if (k > 0 && Math.abs(r[1] - fin) > 1.5 && r[2] !== rows[0][2]) expect(r[4], dir + ': кадр ' + k + ' змінена висота без translate').not.toBe('none'); });
    }
    await ctx.close();
  });

  test('2. ' + SPEC[kind].name + ': низ шторки ±1 пт у кожному кадрі (детерміновано: анімації виставлені на кадри по 16,7 мс), верх монотонний', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await openSheet(page, kind);
    for (const dir of ['open', 'close']) {
      const res = await page.evaluate(async ([sel, tg, dir]) => {
        const el = document.querySelector(sel), rest0 = el.getBoundingClientRect().bottom;
        // eslint-disable-next-line no-new-func
        (new Function('return ' + tg))()();
        const anims = document.getAnimations().filter(a => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation) && a.playState === 'running');
        anims.forEach(a => a.pause());
        const out = [], dur = 280;
        for (let t = 0; t <= dur; t += 16.7) {
          anims.forEach(a => { a.currentTime = t; });
          const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
          const m = /inset\(\s*[\d.]+(?:px)?\s+[\d.]+(?:px)?\s+([\d.]+)px/.exec(cs.clipPath || ''), cb = m ? parseFloat(m[1]) : 0;
          out.push([Math.round(t), r.top, r.bottom - cb]);
        }
        anims.forEach(a => a.finish());
        await new Promise(r => setTimeout(r, 100));
        return { rest0, out, rest1: el.getBoundingClientRect().bottom, n: anims.length };
      }, [SPEC[kind].sel, SPEC[kind].toggle.toString(), dir]);
      expect(res.n, dir + ': анімації запущені').toBeGreaterThan(2);
      res.out.forEach(([t, top, bot]) => { expect(Math.abs(bot - res.rest0), dir + ' t=' + t + ' низ ' + bot + ' проти ' + res.rest0).toBeLessThanOrEqual(1); });
      expect(Math.abs(res.rest1 - res.rest0), dir + ': після руху низ той самий').toBeLessThanOrEqual(1);
      const sgn = dir === 'open' ? -1 : 1;
      for (let k = 1; k < res.out.length; k++) expect(sgn * (res.out[k][1] - res.out[k - 1][1]), dir + ' монотонність').toBeGreaterThanOrEqual(-1.5);
    }
    await ctx.close();
  });
}

test('3. з клавіатурою: розгортання/згортання не ламає положення (висота обмежена клавіатурою → без руху розмітки), верх у межах видимої області', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openSheet(page, 'card');
  await kbOpen(page, '#cdd-balance');
  for (const dir of ['open', 'close']) {
    await startSampler(page, '#card-debt-drawer'); await toggle(page, 'card'); await page.waitForTimeout(600);
    const rows = await stopSampler(page);
    const tops = rows.map(r => r[1]);
    expect(Math.min(...tops), dir + ': верх ≥ 0 (видима область)').toBeGreaterThanOrEqual(0);
    for (let k = 1; k < tops.length; k++) expect(Math.abs(tops[k] - tops[k - 1]), dir + ': крок ' + k).toBeLessThanOrEqual(20);
  }
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('cdd-balance');
  await ctx.close();
});

// Відомий дефект клавіатурного модуля (клас C, поза цією ревізією): розгорнуті деталі + закриття клавіатури: шторка опускається з max-height клавіатури (висота 499), а наприкінці (~300 мс) max-height знімається й висота стрибає на розгорнуту (633) одним кадром — верх 357→223. Крок 0 FOLD-SMOOTH: відтворено; тест очікувано падає (test.fail), щоб зафіксувати стан і помітити виправлення.
test.fail('4. (клас C, відомий) закриття клавіатури при розгорнутих деталях: верх шторки без стрибка > 20 пт за кадр', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openSheet(page, 'card');
  await kbOpen(page, '#cdd-balance'); await toggle(page, 'card'); await page.waitForTimeout(500);
  await startSampler(page, '#card-debt-drawer'); await kbClose(page); await page.waitForTimeout(900);
  const rows = await stopSampler(page);
  for (let k = 1; k < rows.length; k++) expect(Math.abs(rows[k][1] - rows[k - 1][1]), 'крок ' + k + ' (' + rows[k - 1][1] + '→' + rows[k][1] + ')').toBeLessThanOrEqual(20);
  await ctx.close();
});
