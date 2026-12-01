// Rev 2.32.456 (POP-1, клас B): підказка «Стан даних» біля крапки — у межах екрана й не під таббаром; закривається тапом поза, повторним тапом, Escape, прокруткою, перемиканням вкладки.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
async function boot(page, w, h){
  await page.setViewportSize({ width: w || 390, height: h || 844 }); await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { switchTab('analytics'); });
  await page.waitForTimeout(800);
  await page.evaluate(() => { renderDataStatusDot('bal-debt-asof', { status: 'last-known', asOfMonth: '2026-10' }, '2026-12'); renderDataStatusDot('bal-inst-asof', { status: 'incomplete' }, '2026-12'); });
}
const scrollTileTo = (page, id, top) => page.evaluate(([id, top]) => { const m = document.getElementById('main-col'); const r = document.getElementById(id).getBoundingClientRect(); m.scrollTop += r.top - top; }, [id, top]);
const geom = (page, wrapId) => page.evaluate((id) => { const p = document.querySelector('#' + id + ' .data-status-popover').getBoundingClientRect(), d = document.querySelector('#' + id + ' .data-status-dot').getBoundingClientRect(), t = document.querySelector('nav.tabbar .tabbar-glass').getBoundingClientRect(); return { top: p.top, bottom: p.bottom, left: p.left, right: p.right, dotY: (d.top + d.bottom) / 2, dotX: (d.left + d.right) / 2, tabTop: t.top, vw: innerWidth, vh: innerHeight, above: document.querySelector('#' + id + ' .data-status-popover').classList.contains('pop-above'), shown: getComputedStyle(document.querySelector('#' + id + ' .data-status-popover')).display !== 'none' }; }, wrapId);
for (const [tile, wrap] of [['bal-debt-tile', 'bal-debt-asof'], ['bal-inst-tile', 'bal-inst-asof']]) {
  for (const top of [200, 430, 650]) {
    test('плитка ' + tile + ' на y=' + top + ': тап по крапці → підказка в межах екрана, не перетинає таббар @both', async ({ page }) => {
      await boot(page);
      await scrollTileTo(page, tile, top); await page.waitForTimeout(400);
      await page.locator('#' + wrap + ' .data-status-dot').tap(); await page.waitForTimeout(300);
      const g = await geom(page, wrap);
      expect(g.shown).toBe(true);
      expect(g.top, 'не вище за верх екрана').toBeGreaterThanOrEqual(8); expect(g.left).toBeGreaterThanOrEqual(15.5); expect(g.right).toBeLessThanOrEqual(g.vw - 15.5);
      expect(g.bottom, 'нижній край не перетинає таббар').toBeLessThanOrEqual(g.tabTop);
      if (top >= 600) expect(g.above, 'крапка біля таббара → підказка над нею').toBe(true);
      if (top <= 200) expect(g.above).toBe(false);
    });
  }
}
test('закриття: тап поза підказкою, повторний тап по крапці, Escape, прокрутка, перемикання вкладки', async ({ page }) => {
  await boot(page);
  await scrollTileTo(page, 'bal-debt-tile', 430); await page.waitForTimeout(300);
  const open = async () => { await page.locator('#bal-debt-asof .data-status-dot').tap(); await page.waitForTimeout(250); expect((await geom(page, 'bal-debt-asof')).shown).toBe(true); };
  const isOpen = async () => (await geom(page, 'bal-debt-asof')).shown;
  await open(); await page.mouse.click(195, 60); await page.waitForTimeout(250); expect(await isOpen(), 'тап поза').toBe(false);
  await open(); await page.locator('#bal-debt-asof .data-status-dot').tap(); await page.waitForTimeout(250); expect(await isOpen(), 'повторний тап').toBe(false);
  await open(); await page.keyboard.press('Escape'); await page.waitForTimeout(250); expect(await isOpen(), 'Escape').toBe(false);
  await open(); await page.evaluate(() => { const m = document.getElementById('main-col'); m.scrollTop += 40; m.dispatchEvent(new Event('scroll')); }); await page.waitForTimeout(250); expect(await isOpen(), 'прокрутка').toBe(false);
  await scrollTileTo(page, 'bal-debt-tile', 430); await open(); await page.evaluate(() => performSwitchTab('vytraty')); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelectorAll('.data-status.open').length), 'перемикання вкладки').toBe(0);
});
test('зміна розміру вікна перераховує позицію (підказка лишається в межах екрана)', async ({ page }) => {
  await boot(page);
  await scrollTileTo(page, 'bal-debt-tile', 300); await page.waitForTimeout(300);
  await page.locator('#bal-debt-asof .data-status-dot').tap(); await page.waitForTimeout(250);
  await page.setViewportSize({ width: 340, height: 700 }); await page.waitForTimeout(500);
  const g = await geom(page, 'bal-debt-asof');
  if (g.shown) { expect(g.left).toBeGreaterThanOrEqual(15.5); expect(g.right).toBeLessThanOrEqual(g.vw - 15.5); expect(g.bottom).toBeLessThanOrEqual(g.tabTop); }
});
