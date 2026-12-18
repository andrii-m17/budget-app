// Rev 2.32.650 (VIEW-FIT): «Динаміка» стежить за шириною контейнера; підказки бічної панелі в межах вікна; theme-color (синтетичні дані, мок).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, w, h){
  await page.setViewportSize({ width: w, height: h }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass, .side'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return errors;
}
test('VIEW-FIT 4а: розгортання/згортання бічної панелі перераховує ширину графіка «Динаміки»', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page, 1280, 800);
  const r = await page.evaluate(async () => {
    const host = document.getElementById('bal-dyn-chart');
    if (!host || !host.clientWidth) return null;
    const sw = () => { const s = host.querySelector('svg'); return s ? Math.round(s.getBoundingClientRect().width) : 0; };
    const out = { w0: host.clientWidth, s0: sw() };
    toggleSideNav(); await new Promise(r => setTimeout(r, 1200));
    out.w1 = host.clientWidth; out.s1 = sw();
    toggleSideNav(); await new Promise(r => setTimeout(r, 1200));
    out.w2 = host.clientWidth; out.s2 = sw();
    return out;
  });
  expect(r, 'графік «Динаміки» на екрані').toBeTruthy();
  expect(r.w1).not.toBe(r.w0); // панель справді змінює ширину
  const gap0 = r.w0 - r.s0; // власний внутрішній відступ графіка (стале значення)
  expect(Math.abs((r.w1 - r.s1) - gap0), 'після згортання: графік стежить за шириною').toBeLessThanOrEqual(3);
  expect(Math.abs((r.w2 - r.s2) - gap0), 'після розгортання').toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});
test('VIEW-FIT 4б: підказки згорнутої панелі при 1280×500 не виходять за вікно', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page, 1280, 500);
  const r = await page.evaluate(() => {
    if (!document.documentElement.classList.contains('side-collapsed')) toggleSideNav();
    const H = window.innerHeight; const bad = [];
    document.querySelectorAll('.side button.side-tab[data-tip]').forEach(b => {
      const cs = getComputedStyle(b, '::after'); const rect = b.getBoundingClientRect();
      const hh = parseFloat(cs.height) || 0; const c = rect.top + rect.height / 2;
      const isBottom = !!b.closest('.side-bottom');
      const top = isBottom ? c - hh / 2 : c - hh / 2, bottom = c + hh / 2;
      if (top < 0 || bottom > H) bad.push({ tip: b.getAttribute('data-tip'), top: Math.round(top), bottom: Math.round(bottom) });
    });
    return { bad, n: document.querySelectorAll('.side button.side-tab[data-tip]').length };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.bad).toEqual([]);
  expect(errors).toEqual([]);
});
