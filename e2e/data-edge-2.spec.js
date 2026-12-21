// DATA-EDGE-2 (2.32.685–686): П4 «Дохід ще не внесено» у верхній картці; П7 SVG-іконка в «За графіком». Мок, синтетичні дані.
const { test, expect } = require('@playwright/test');
async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1500);
}
test('П4: без доходу при витратах — «Дохід ще не внесено», без мінуса; з доходом — сума', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await page.evaluate(() => {
    const out = {};
    const mk = selectedMonth;
    out.withIncome = document.getElementById('kpi-savings').textContent.trim();
    const saved = incomes.slice(); incomes.forEach(i => { i.deletedAt = 'x'; });
    renderAll();
    out.noIncome = document.getElementById('kpi-savings').textContent.replace(/\s+/g, ' ').trim();
    out.cls = document.getElementById('kpi-savings').className;
    return out;
  });
  expect(r.noIncome).toBe('Дохід ще не внесено');
  expect(r.cls).toContain('noinc'); expect(r.cls).not.toContain('neg');
  expect(r.withIncome).not.toContain('Дохід ще не внесено');
  const sum = await page.locator('.bal-dsum').first().textContent();
  expect(sum.replace(/\s+/g, ' ').trim()).toMatch(/^Витрачено [\d ]+ ₴/); expect(sum).not.toContain('з 0');
  await page.screenshot({ path: 'e2e-results/data-edge-2-p4-dark-390.png' });
});
test('П7: кнопка «За графіком» — SVG-іконка, текст без «↺»', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await page.evaluate(() => {
    switchTab('vytraty');
    const today = kyivTodayISO(); document.getElementById('f-date').value = today;
    payDateHint = { date: today.slice(0, 8) + '01' === today ? '2026-01-01' : today.slice(0, 8) + '01', base: today };
    renderPayDateHint();
    const b = document.getElementById('pay-date-hint');
    return { hidden: b.hidden, txt: b.textContent, svg: !!b.querySelector('svg.pay-hint-ic[aria-hidden="true"]'), stroke: b.querySelector('svg') && getComputedStyle(b.querySelector('svg')).stroke, color: getComputedStyle(b).color, w: b.querySelector('svg') && b.querySelector('svg').getBoundingClientRect().width };
  });
  expect(r.hidden).toBe(false); expect(r.txt).toMatch(/^За графіком: /); expect(r.txt).not.toContain('↺'); expect(r.svg).toBe(true);
  expect(r.stroke).toBe(r.color); expect(r.w).toBeGreaterThan(10);
  await page.locator('#pay-date-hint').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e-results/data-edge-2-p7-dark-390.png' });
});

test('П8: після ручного вибору категорії помаранчевої рамки немає; клас manual-flag лишається', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const r = await page.evaluate(() => {
    switchTab('vytraty');
    const cat = CATEGORIES.find(c => c.active).name;
    setCategorySelect(cat, true);
    const s = document.getElementById('f-category'); const cs = getComputedStyle(s);
    return { flag: s.classList.contains('manual-flag'), locked: catLocked(s), border: cs.borderTopColor, bg: cs.backgroundColor, shadow: cs.boxShadow };
  });
  expect(r.flag).toBe(true); expect(r.locked).toBe(true);
  for (const v of [r.border, r.bg, r.shadow]) expect(v).not.toMatch(/245, 158, 11/);
  await page.screenshot({ path: 'e2e-results/data-edge-2-p8-dark-390.png' });
});
