// Rev 2.32.688 (KB-CARET, C): автовідкриття шторки (дохід, ОЧ, картка) — курсор справжнього поля прихований від моменту перенесення фокусу до кінця руху. Звіт MT-1221-1840 (2.32.687): kb-sheet-moving з'являвся вже ПІСЛЯ перенесення фокусу (autofocus-transfer через 143–169 мс), і iOS малювала курсор справжнього поля вгорі, поки шторка їхала. Клавіатуру емулюємо підміною visualViewport (як keyboard.spec.js, тест 98); сам курсор iOS у WebKit не малюється, тому перевіряємо клас і обчислений caret-color.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
const PORT = process.env.E2E_PORT || 8935;
async function boot(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { try { localStorage.setItem('budget-kb-new-formula-iphone', '1'); } catch (e) {} window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  return { ctx, page };
}
const CASES = [
  ['дохід', 'income-drawer', () => { switchTab('accounting'); switchAccountingTab('income'); openIncomeEditor(0); }],
  ['ОЧ (нова)', 'installment-drawer', () => { switchTab('accounting'); switchAccountingTab('installments'); openAddInstallmentModal(); }],
  ['картка', 'card-debt-drawer', () => { switchTab('accounting'); openCardDebtEditor(1); }],
];
for (const [name, drawerId, open] of CASES) {
  test('KB-CARET. автовідкриття (' + name + '): від перенесення фокусу курсор справжнього поля прихований, після руху — повернений', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await boot(browser);
    try {
      await page.evaluate(() => { window.__kbNoAuto = false; window.__vv.h = null; window.__vv.top = 0; });
      const run = page.evaluate(([fn, id]) => new Promise(resolve => {
        const d = document.getElementById(id), rows = [], t0 = performance.now(); window.__first = null;
        (function tick() {
          const a = document.activeElement, real = !!(a && a !== document.body && a.id !== 'kb-focus-proxy' && d.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName));
          const t = Math.round(performance.now() - t0);
          const row = { t, real, moving: document.documentElement.classList.contains('kb-sheet-moving'), caret: real ? getComputedStyle(a).caretColor : null };
          rows.push(row); if (real && window.__first === null) window.__first = row;
          if (t < 1700) requestAnimationFrame(tick); else resolve(rows);
        })();
        // eslint-disable-next-line no-new-func
        new Function('return (' + fn + ')')()();
      }), [open.toString(), drawerId]);
      await page.waitForTimeout(120);
      await page.evaluate(() => { const k = Math.round(window.__H0 * 0.4); window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); });
      const rows = await run;
      const first = rows.find(r => r.real);
      const info = JSON.stringify({ first, n: rows.length, sample: rows.filter((r, i) => i % 6 === 0).map(r => [r.t, r.real ? 1 : 0, r.moving ? 1 : 0, r.caret]) });
      expect(first, 'поле отримало фокус: ' + info).toBeTruthy();
      expect(first.moving, 'у кадрі перенесення фокусу вже є kb-sheet-moving: ' + info).toBe(true);
      expect(/^rgba\(0, 0, 0, 0\)$|^transparent$/.test(first.caret), 'caret-color прозорий у кадрі перенесення: ' + info).toBe(true);
      const last = rows[rows.length - 1];
      expect(last.moving, 'після руху клас знято: ' + info).toBe(false);
      expect(/^rgba\(0, 0, 0, 0\)$|^transparent$/.test(last.caret), 'після руху caret-color повернено: ' + info).toBe(false);
    } finally { await ctx.close(); }
  });
}
