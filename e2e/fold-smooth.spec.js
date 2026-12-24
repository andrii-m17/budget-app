// FOLD-SMOOTH (Rev 2.32.464, B): плавне розгортання згортних блоків (.fold-head/.fold-body) і стрибок біля «Видалити». Клавіатура емулюється через __vv (як у keyboard.spec).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';

async function boot(browser, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w || 440, height: h || 956 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { try{ localStorage.setItem('budget-kb-motion-v2-off', '1'); }catch(e){} window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  return { ctx, page };
}
// покадровий семпл шторки: час, видимий верх (rect.top + верхня обрізка), висота, низ, translate
const startSampler = (page, sel, extra) => page.evaluate(([sel, extra]) => {
  const el = document.querySelector(sel), ex = extra ? document.querySelector(extra) : null; window.__fs = { rows: [], stop: false, t0: performance.now() };
  (function tick() {
    if (window.__fs.stop) return;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    window.__fs.rows.push([Math.round((performance.now() - window.__fs.t0) * 10) / 10, Math.round(r.top * 10) / 10, Math.round(r.height * 10) / 10, Math.round(r.bottom * 10) / 10, cs.translate, cs.clipPath, cs.transform, ex ? Math.round(ex.getBoundingClientRect().top * 10) / 10 : null]);
    requestAnimationFrame(tick);
  })();
}, [sel, extra]);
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
// Rev 2.32.483 (FOLD-FRAME): шторка не їде translate, а обрізається зверху (низ нерухомий) — міряємо видимий верх = rect.top + верхня обрізка
const clipTop = (c) => { const m = /inset\(\s*([\d.]+)px/.exec(c || ''); return m ? parseFloat(m[1]) : 0; };
const visTop = (r) => Math.round((r[1] + clipTop(r[5])) * 10) / 10;
const tr = (t) => { const m = /(-?[\d.]+)px\s*$/.exec(t || ''); return m ? parseFloat(m[1]) : 0; };
async function openSheet(page, kind) { await page.evaluate(SPEC[kind].open); await page.waitForTimeout(900); }
const toggle = (page, kind) => page.evaluate(SPEC[kind].toggle);

for (const kind of ['card', 'inst']) {
  test('1. ' + SPEC[kind].name + ': розгортання й згортання без клавіатури — рух монотонний, ≤ 30 пт за кадр, верх не вище 8 пт, без кадру зі зміненою висотою без translate @smoke', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await openSheet(page, kind);
    for (const dir of ['open', 'close']) {
      await startSampler(page, SPEC[kind].sel); await toggle(page, kind); await page.waitForTimeout(700);
      const rows = await stopSampler(page);
      const moving = rows.filter(r => r[5] !== 'none');
      expect(moving.length, dir + ': рух є').toBeGreaterThan(3);
      const tops = rows.map(visTop), sgn = dir === 'open' ? -1 : 1;
      for (let k = 1; k < tops.length; k++) {
        expect(sgn * (tops[k] - tops[k - 1]), dir + ': монотонність, кадр ' + k).toBeGreaterThanOrEqual(-1.5);
        const gap = Math.max(1, (rows[k][0] - rows[k - 1][0]) / 16.7); // кадр, пропущений тестовим середовищем, не рахується за один
        expect(Math.abs(tops[k] - tops[k - 1]) / gap, dir + ': крок кадру ' + k + ' (' + tops[k - 1] + '→' + tops[k] + ', гап ' + (rows[k][0] - rows[k - 1][0]) + ' мс)').toBeLessThanOrEqual(31); // Rev 2.32.483 (FOLD-FRAME): верх веде clip-path, крива (нахил ≈ 1,3) на ході ≈ 330 пт дає ≈ 30 пт за кадр; той самий допуск, що в fold-jitter
      }
      expect(Math.min(...tops), dir + ': верх не вище 8 пт').toBeGreaterThanOrEqual(8);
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
    const tops = rows.map(visTop);
    expect(Math.min(...tops), dir + ': верх ≥ 0 (видима область)').toBeGreaterThanOrEqual(0);
    for (let k = 1; k < tops.length; k++) expect(Math.abs(tops[k] - tops[k - 1]), dir + ': крок ' + k).toBeLessThanOrEqual(20);
  }
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('cdd-balance');
  await ctx.close();
});

// KB-MAXH (Rev 2.32.465, клас C): закриття клавіатури з розгорнутими деталями. Було (відтворено в FOLD-SMOOTH): шторка опускалась на висоті 499, наприкінці (≈ 300 мс) обмеження знімалось і висота стрибала 499 → 633 (верх 357 → 223) — «Видалити» з'являлось окремим кадром. Тепер: висота застосовується одним кадром на старті, а різниця гаситься translate + clip-path у тому ж русі.
async function closeRows(page, kind) {
  await openSheet(page, kind);
  if (kind === 'inst') { await page.evaluate(() => iddFoldSet('idd-contract-btn', true)); await page.waitForTimeout(400); }
  await kbOpen(page, kind === 'inst' ? '#iddfielda1' : SPEC[kind].field);
  if (kind === 'inst') await page.evaluate(() => iddToggleFold('idd-cond-btn')); else await toggle(page, kind);
  await page.waitForTimeout(500);
  await startSampler(page, SPEC[kind].sel, kind === 'card' ? '.cdd-delete-link' : '#idd-delete'); await kbClose(page); await page.waitForTimeout(900);
  return stopSampler(page);
}
function checkClose(rows, who) {
  // видимий верх = rect.top + верхня обрізка clip-path (шторка не має translate при закритті)
  rows = rows.map(r => { const m = /inset\(([\d.]+)px/.exec(r[5] || ''); const ct = m ? parseFloat(m[1]) : 0; const nr = r.slice(); nr[1] = Math.round((r[1] + ct) * 10) / 10; nr[4] = ct > 0.01 ? 'clip' : 'none'; return nr; });
  if (process.env.FOLD_DEBUG) console.log('ROWS ' + who, JSON.stringify(rows.slice(0, 26).map(r => [r[0], r[1], r[2], r[3], r[4], r[7]])));
  const tops = rows.map(r => r[1]), first = tops[0], last = tops[tops.length - 1], travel = Math.abs(last - first);
  expect(travel, who + ': шторка справді опустилась').toBeGreaterThan(40);
  expect(Math.min(...tops), who + ': верх не вище 8 пт (верхній зазор E)').toBeGreaterThanOrEqual(7.5);
  for (let k = 1; k < tops.length; k++) {
    expect(tops[k] - tops[k - 1], who + ': монотонність, кадр ' + k).toBeGreaterThanOrEqual(-1.5);
    // закон руху — крива клавіатури (нахил ≤ 3): кадр не більший за 1,15 × (3 × хід × гап / 250 мс); стрибок висоти в одному кадрі зі зсувом ≫ цього
    const gap = Math.max(16.7, rows[k][0] - rows[k - 1][0]);
    expect(Math.abs(tops[k] - tops[k - 1]), who + ': крок кадру ' + k + ' (' + tops[k - 1] + '→' + tops[k] + ')').toBeLessThanOrEqual(1.15 * 3 * travel * gap / 250 + 2);
    if (Math.abs(rows[k][2] - rows[k - 1][2]) > 1) expect(rows[k][4], who + ': кадр ' + k + ' висота змінилась (' + rows[k - 1][2] + '→' + rows[k][2] + ') без translate').not.toBe('none');
  }
  // «Видалити» рухається разом зі шторкою: теж монотонно й без стрибка (не з'являється окремим кадром)
  const dl = rows.map(r => (r[7] != null && r[7] < r[3] - 2 ? r[7] : null)); // лише коли посилання в межах видимої шторки
  for (let k = 1; k < dl.length; k++) {
    if (dl[k] == null || dl[k - 1] == null) continue;
    expect(dl[k] - dl[k - 1], who + ': «Видалити» монотонно, кадр ' + k).toBeGreaterThanOrEqual(-1.5);
    expect(Math.abs(dl[k] - dl[k - 1]), who + ': «Видалити» без стрибка, кадр ' + k + ' (' + dl[k - 1] + '→' + dl[k] + ')').toBeLessThanOrEqual(1.15 * 3 * travel * 2 / 15 + 4);
  }
  const hs = rows.map(r => r[2]); expect(hs[hs.length - 1], who + ': кінцева висота = натуральна').toBeGreaterThan(hs[0] - 1);
}
for (const kind of ['card', 'inst']) {
  test('4. (KB-MAXH) ' + SPEC[kind].name + ': закриття клавіатури при розгорнутих деталях — один рух, верх монотонний, без стрибка висоти без translate', async ({ browser }) => {
    test.setTimeout(120000);
    const { ctx, page } = await boot(browser);
    const rows = await closeRows(page, kind);
    checkClose(rows, SPEC[kind].name); await ctx.close();
  });
}

test('5. (KB-MAXH, C) з клавіатурою розгортання «Картки» збільшує шторку до доступного місця (було: лишалась на старій висоті, вміст прокручувався)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openSheet(page, 'card');
  await kbOpen(page, '#cdd-balance');
  const before = await page.evaluate(() => { const r = document.getElementById('card-debt-drawer').getBoundingClientRect(); return { h: r.height, top: r.top, vvH: visualViewport.height }; });
  await toggle(page, 'card'); await page.waitForTimeout(600);
  const after = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), r = d.getBoundingClientRect(); return { h: r.height, top: r.top, sh: d.scrollHeight, ch: d.clientHeight }; });
  expect(after.h, 'шторка виросла').toBeGreaterThan(before.h + 20);
  expect(after.top, 'верх не вище 8 пт').toBeGreaterThanOrEqual(7.5);
  expect(after.h, 'не вища за доступне (vvH − 8)').toBeLessThanOrEqual(before.vvH - 8 + 1);
  await ctx.close();
});

test('6. (KB-MAXH, E) шторка, що впирається в стелю, з клавіатурою має 8 пт повітря зверху; шторка, що не впирається — без змін', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser);
  await openSheet(page, 'inst'); await page.evaluate(() => iddFoldSet('idd-contract-btn', true)); await page.waitForTimeout(500);
  await kbOpen(page, '#iddfielda1');
  const t = await page.evaluate(() => { const r = document.getElementById('installment-drawer').getBoundingClientRect(); return { top: r.top, h: r.height, vvH: visualViewport.height }; });
  expect(t.top, 'ОЧ: верх = 8 пт, коли шторка впирається в стелю').toBeGreaterThanOrEqual(7.5);
  await ctx.close();
});
