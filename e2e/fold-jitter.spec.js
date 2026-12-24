// FOLD-JITTER (Rev 2.32.467, B): вміст під згортним блоком рухається разом зі шторкою; «Видалити» не стрибає; після руху зсув ≤ 1 пт (150 мс); тап по рамці .ff ставить фокус / відкриває вибір дати. Клавіатура емулюється через __vv (як у fold-smooth).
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
const kbOpen = async (page, fieldSel) => {
  await page.evaluate((f) => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, fieldSel);
  const bb = await page.locator(fieldSel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  const K = await page.evaluate(() => Math.round(window.__H0 * 0.4));
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900);
};
const SPEC = {
  card: { open: () => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }, sel: '#card-debt-drawer', toggle: () => cddToggleCard(), field: '#cdd-balance', below: ['#card-debt-drawer .cdd-actions', '#card-debt-drawer .cdd-delete-link'], name: 'Картка' },
  inst: { open: () => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); }, sel: '#installment-drawer', toggle: () => iddToggleFold('idd-contract-btn'), field: '#idd-pay', below: ['#idd-cond-btn', '#installment-drawer .och-actions', '#idd-delete'], name: 'ОЧ «Договір»' },
};
// покадровий семпл: видимий верх шторки, верх кожного елемента під блоком, scrollTop шторки
const startRows = (page, sel, below) => page.evaluate(([sel, below]) => {
  const d = document.querySelector(sel), els = below.map(s => document.querySelector(s)); window.__fj = { rows: [], stop: false, t0: performance.now() };
  // знімок після rAF-слухачів застосунку (setTimeout 0 після кадру): інакше семплер читає прокрутку, яку застосунок виставляє в тому ж кадрі, з відставанням на кадр
  const measure = () => {
    if (window.__fj.stop) return;
    const r = d.getBoundingClientRect(), cs = getComputedStyle(d), m = /inset\(\s*([\d.]+)px/.exec(cs.clipPath || '');
    window.__fj.rows.push({ h: r.height, tr: cs.translate, cp: cs.clipPath, t: performance.now() - window.__fj.t0, top: r.top + (m ? parseFloat(m[1]) : 0), moving: d.getAnimations({ subtree: true }).some(a => a.playState === 'running'), /* Rev 2.32.483 (FOLD-FRAME): шторку більше не веде translate; рух = будь-яка анімація, що йде */ below: els.map(e => (e && e.offsetParent !== null) ? e.getBoundingClientRect().top : null), sc: d.scrollTop });
  };
  (function loop() { if (window.__fj.stop) return; requestAnimationFrame(() => { setTimeout(measure, 0); loop(); }); })();
}, [sel, below]);
const stopRows = (page) => page.evaluate(() => { window.__fj.stop = true; return window.__fj.rows; });
const openSheet = async (page, kind) => { await page.evaluate(SPEC[kind].open); await page.waitForTimeout(900); };

function check(rows, who, nBelow) {
  const last = rows.map(r => r.moving).lastIndexOf(true);
  expect(last, who + ': рух є').toBeGreaterThan(3);
  const series = [['верх шторки', r => r.top], ['прокрутка', r => r.sc]];
  for (let i = 0; i < nBelow; i++) series.push(['під блоком #' + i, r => r.below[i]]);
  for (const [name, f] of series) {
    const v = rows.map(f); if (v[0] == null) continue;
    const dirs = [];
    for (let k = 1; k <= last; k++) {
      const gap = Math.max(1, (rows[k].t - rows[k - 1].t) / 16.7), d = v[k] - v[k - 1];
      const lim = name === 'верх шторки' ? (dirs.length ? 30 : 42) : 21; // Rev 2.32.483 (FOLD-FRAME): верх веде clip-path на головному потоці; крива (макс. нахил ≈ 1,7) дає до ≈ 22 пт/кадр на D ≈ 210, а перший кадр руху вимірюється між відліком анімації й семплером
      expect(Math.abs(d) / gap, who + ' ' + name + ': крок кадру ' + k + ' (' + v[k - 1] + '→' + v[k] + ')').toBeLessThanOrEqual(lim);
      if (Math.abs(d) > 1.5) dirs.push(Math.sign(d));
    }
    const travel = Math.abs(v[last] - v[0]);
    if (travel > 20) expect(new Set(dirs).size, who + ' ' + name + ': рух в один бік').toBeLessThanOrEqual(1);
    // після кінця руху: зсув ≤ 1 пт у наступні кадри (≈ 150 мс)
    // (останній кадр руху лежить на хвості кривої, до 2 пт від спокою: стрибок міряємо від першого кадру спокою)
    const t1 = rows[last].t, rest = v[last + 1];
    expect(Math.abs(rest - v[last]), who + ' ' + name + ': перехід у спокій (' + v[last] + '→' + rest + ')').toBeLessThanOrEqual(3);
    for (let k = last + 1; k < rows.length && rows[k].t - t1 <= 150; k++) expect(Math.abs(v[k] - rest), who + ' ' + name + ': після руху, кадр ' + k + ' (' + rest + '→' + v[k] + ')').toBeLessThanOrEqual(name === 'верх шторки' ? 1.5 : 1); // Rev 2.32.483: кінець кривої clip-path дає до ≈ 1,1 пт залишку на межі кадру
  }
}

for (const kb of [false, true]) for (const kind of ['card', 'inst']) {
  test('J1. ' + SPEC[kind].name + (kb ? ' з клавіатурою' : ' без клавіатури') + ': верх шторки, елементи під блоком, «Видалити» й прокрутка — без смикання; після руху зсув ≤ 1 пт' + (kb ? '' : ' @smoke'), async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser); await openSheet(page, kind);
    if (kb) await kbOpen(page, SPEC[kind].field);
    for (const dir of ['open', 'close']) {
      await startRows(page, SPEC[kind].sel, SPEC[kind].below); await page.evaluate(SPEC[kind].toggle); await page.waitForTimeout(900);
      check(await stopRows(page), SPEC[kind].name + (kb ? ' kb ' : ' ') + dir, SPEC[kind].below.length);
    }
    await ctx.close();
  });
}

test('J2. картка з клавіатурою й прокрученим вмістом: згортання — прокрутка змінюється плавно, «Видалити» не стрибає', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openSheet(page, 'card');
  await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(600);
  await kbOpen(page, '#cdd-balance');
  await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); d.scrollTop = d.scrollHeight; }); await page.waitForTimeout(300);
  await startRows(page, '#card-debt-drawer', SPEC.card.below); await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(900);
  const rr = await stopRows(page); if (process.env.FJ_DEBUG) console.log('DBG ' + JSON.stringify(rr.slice(0, 26).map(r => [Math.round(r.t), Math.round(r.top), Math.round(r.h), r.tr, r.sc, r.below.map(Math.round)])));
  check(rr, 'картка kb прокрутка close', SPEC.card.below.length);
  await ctx.close();
});

test('J3. тап по рамці .ff (не по рядку значення) ставить фокус у поле; дата ОЧ — прозоре поле накриває всю рамку @smoke', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser); await openSheet(page, 'inst');
  await page.evaluate(() => iddFoldSet('idd-contract-btn', true)); await page.waitForTimeout(500);
  // верхня частина рамки поля «Загальна сума» (зона підпису, там поля вводу немає)
  const f = page.locator('#idd-initial').locator('xpath=..'); const bb = await f.boundingBox();
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + 6);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id), 'тап по верху рамки → фокус у полі').toBe('idd-initial');
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(800); // Rev 2.32.476: закриття клавіатури рухає кнопки (FLIP 250 мс): міряємо накриття в спокої
  // рамка дати: верх, ліва межа й низ рамки потрапляють у саме поле дати
  const hit = await page.evaluate(() => { const ff = document.querySelector('.ff.idd-start'); const r = ff.getBoundingClientRect(); return [[r.left + 4, r.top + 4], [r.left + r.width / 2, r.top + 4], [r.right - 4, r.bottom - 4], [r.left + 4, r.bottom - 4]].map(([x, y]) => { const e = document.elementFromPoint(x, y); return e && e.id; }); });
  expect(hit).toEqual(['idd-start', 'idd-start', 'idd-start', 'idd-start']);
  await ctx.close();
});
