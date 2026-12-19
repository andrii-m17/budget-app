// Rev 2.32.652 (VIEW-TEXT-HINT): колір суми дня у світлій/темній темі; «ще N →» веде в «Облік» → «Борги» (синтетичні дані, мок).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, w){
  await page.setViewportSize({ width: w || 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return errors;
}
async function dayColor(page, theme){
  return await page.evaluate(t => {
    document.documentElement.setAttribute('data-theme', t);
    const el = document.createElement('span'); el.className = 'jdh-net is-negative'; document.body.appendChild(el);
    const c = getComputedStyle(el).color; el.remove(); return c;
  }, theme);
}
test('VIEW-TEXT-HINT X1: сума дня — #B91C1C у світлій, як була (#F87171) у темній', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  expect(await dayColor(page, 'light')).toBe('rgb(185, 28, 28)'); // RETEST-A п.7: було #DC2626 (652)
  expect(await dayColor(page, 'dark')).toBe('rgb(248, 113, 113)');
  expect(errors).toEqual([]);
});
for (const w of [320, 390]) {
  test('VIEW-TEXT-HINT X2: 6 карток → «ще 2 →» веде в «Борги»; 5 → без «ще» (' + w + ')', async ({ page }) => {
    test.setTimeout(60000);
    const errors = await boot(page, w);
    const r = await page.evaluate(() => {
      const mk = n => Array.from({ length: n }, (_, i) => ({ i: i, name: 'Картка ' + (i + 1) }));
      const month = selectedMonth, out = {};
      window.missingCardDebtsForMonth = () => mk(6);
      renderDataStatusDot('bal-debt-asof', { status: 'incomplete' }, month);
      const t6 = document.querySelector('#bal-debt-asof .dsp-text');
      const b = Array.from(t6.querySelectorAll('button.dsp-link')).filter(x => /ще 2 →/.test(x.textContent));
      out.six = { has: b.length, names: t6.querySelectorAll('button.dsp-link').length };
      b[0] && b[0].click();
      out.debtsActive = !document.getElementById('acct-tab-panel-debts').classList.contains('hidden');
      window.missingCardDebtsForMonth = () => mk(5);
      renderDataStatusDot('bal-debt-asof', { status: 'incomplete' }, month);
      out.five = document.querySelector('#bal-debt-asof .dsp-text').textContent;
      return out;
    });
    expect(r.six.has).toBe(1); expect(r.six.names).toBe(5); // 4 назви + «ще 2 →»
    expect(r.five).not.toContain('ще');
    expect(r.debtsActive).toBe(true);
    expect(errors).toEqual([]);
  });
}
