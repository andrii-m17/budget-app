// RETURN-SOLID (комміт 1): справжні повернення з iPhone (fixtures/return-traces.json, 132 записи) відтворюються подіями.
// Правило повернення одне (2.32.806): зміна лише з новим записом у наборі й зеленим прогоном. Без TRACES=all — лише записи sample:true (27).
const { test, expect, devices } = require('@playwright/test');
const PORT = process.env.E2E_PORT || 8935;
// Rev 2.32.802 (RETURN-CALM 3): ще 27 записів «клавіатуру сховано на виході» (MT-1226-8728) — номери з 132
const TRACES = require('./fixtures/return-traces.json').concat(require('./fixtures/return-traces-2.json'));
const H = 894, AWAY_MAX = 300, TAIL = 1900;
const FIELD = { num: '#idd-initial', text: '#iddfielda1' };

async function open(browser, rec) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 440, height: H }, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.__kbNoAuto = true;
    window.__vv = { h: null }; window.__hf = true; document.hasFocus = () => window.__hf;
    const vv = window.visualViewport, H0 = window.innerHeight;
    Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } });
    switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0);
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(600);
  const sel = FIELD[rec.field];
  const restTop = await page.evaluate(() => document.getElementById('installment-drawer').getBoundingClientRect().top);
  await page.evaluate((s) => document.querySelector(s).focus({ preventScroll: true }), sel);
  await page.waitForTimeout(250);
  // застосунок запам'ятовує висоти клавіатури поля, що трималися ≥ 300 мс після друку: звичайна цифрова 505, далі висота з запису
  const known = rec.field === 'num' && rec.h0 !== 505 && rec.h0 !== 506 ? [505, rec.h0] : [rec.h0];
  for (const h of known) {
    await page.evaluate(([s, v]) => { document.querySelector(s).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true })); window.__vv.h = v; window.visualViewport.dispatchEvent(new Event('resize')); }, [sel, h]);
    await page.waitForTimeout(700);
  }
  await page.evaluate(() => { recBuf.length = 0; });
  return { ctx, page, sel, restTop };
}

// час поза застосунком (пауза після hidden) стискається до 300 мс
function compress(events) {
  let shift = 0, away = false, prev = 0;
  return events.map(([t, what, h]) => {
    if (away && t - prev > AWAY_MAX) { shift += t - prev - AWAY_MAX; away = false; }
    if (what === 'hidden') away = true; else if (what === 'focus' || what === 'visible') away = false;
    prev = t;
    return [t - shift, what, h];
  });
}

const replay = (page, events, total) => page.evaluate(([list, dur]) => new Promise((done) => {
  const d = document.getElementById('installment-drawer'), t0 = performance.now(); window.__tr = [];
  (function tick() { const t = performance.now() - t0; window.__tr.push([t, d.getBoundingClientRect().top]); if (t < dur) requestAnimationFrame(tick); else done(window.__tr); })();
  window.__atVis = null;
  const look = () => ({ top: d.getBoundingClientRect().top, frame: !!document.querySelector('.kb-snap-ff'), bar: Number(getComputedStyle(document.querySelector('nav.tabbar')).opacity) });
  list.forEach(([ms, what, h]) => setTimeout(() => {
    if (what === 'blur' || what === 'focus') { window.__hf = what === 'focus'; window.dispatchEvent(new Event(what)); }
    else if (what === 'vv') { window.__vv.h = h >= window.innerHeight ? null : h; window.visualViewport.dispatchEvent(new Event('resize')); }
    else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => what }); document.dispatchEvent(new Event('visibilitychange')); if (what === 'visible' && !window.__atVis) window.__atVis = look(); }
  }, ms));
}), [events, total]);

// Rev 2.32.845 (RETURN-SPLIT): клавіатура повернулась (native, число) — форма нерухома; решта записів — шторка внизу, один рух униз, введене не втрачено.
TRACES.forEach((rec, i) => {
  if (process.env.TRACES !== 'all' && !rec.sample) return;
  test('#' + i + ' ' + rec.kind + ' (' + rec.field + ', h0 ' + rec.h0 + ')', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, sel, restTop } = await open(browser, rec);
    try {
      const events = compress(rec.events);
      const before = await page.evaluate(() => document.getElementById('installment-drawer').getBoundingClientRect().top);
      expect(before, 'клавіатура відкрита, шторка піднята').toBeLessThan(restTop - 20);
      const value = await page.evaluate((s) => { const f = document.querySelector(s); f.value = f.inputMode === 'numeric' || f.inputMode === 'decimal' ? '8347' : 'Тест'; f.dispatchEvent(new Event('input', { bubbles: true })); return f.value; }, sel);
      const tr = await replay(page, events, events[events.length - 1][0] + TAIL);
      const end = await page.evaluate((s) => ({ top: document.getElementById('installment-drawer').getBoundingClientRect().top, value: document.querySelector(s).value, open: document.getElementById('installment-drawer').classList.contains('open'), log: recBuf.filter((e) => e.type === 'kb-resume').map((e) => e.branch + (e.by ? ':' + e.by : '')) }), sel);
      const info = JSON.stringify({ i, kind: rec.kind, before, restTop, end });
      expect(end.open, 'шторка відкрита ' + info).toBe(true);
      expect(end.value, 'введене не втрачено ' + info).toBe(value);
      // Rev 2.32.845 (RETURN-SPLIT): iOS сама повернула числову клавіатуру (kind native) — форма не рухається взагалі
      if (rec.field === 'num' && (rec.kind === 'native' || i === 87)) { // 87: клавіатура теж повернулась (vv 505)
        expect(Math.max(...tr.map((p) => Math.abs(p[1] - before))), 'клавіатура повернулась — форма нерухома ' + info).toBeLessThanOrEqual(1);
        expect(await page.evaluate((s) => document.activeElement === document.querySelector(s), sel), 'фокус у полі ' + info).toBe(true);
        return;
      }
      expect(Math.abs(end.top - restTop), 'наприкінці внизу ' + info).toBeLessThanOrEqual(1);
      let up = 0, runs = 0, last = -1e9;
      for (let k = 1; k < tr.length; k++) {
        const d = tr[k][1] - tr[k - 1][1];
        up = Math.max(up, -d);
        if (d > 1) { if (tr[k][0] - last > 150) runs++; last = tr[k][0]; }
      }
      expect(up, 'шторка не повертається вгору ' + info).toBeLessThanOrEqual(1);
      expect(runs, 'один рух ' + info).toBe(1);
    } finally { await ctx.close(); }
  });
});
