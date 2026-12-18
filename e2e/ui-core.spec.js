// Rev 2.32.633+ (UI-CORE): X3–X6 у WebKit: швидкість Журналу, жести таббара й «Динаміки», прокрутка «Платежів», зменшений рух шторок (синтетичні дані).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
async function boot(page, fx){
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=' + (fx || 'typical'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
}
const touch = (page, type, x, y) => page.evaluate(([type, x, y]) => { const bar = document.querySelector('nav.tabbar'); const ev = new Event(type, { bubbles: true, cancelable: true }); const t = { identifier: 1, clientX: x, clientY: y, target: bar }; ev.touches = type === 'touchend' ? [] : [t]; ev.changedTouches = [t]; (document.elementFromPoint(x, y) || bar).dispatchEvent(ev); return ev.defaultPrevented; }, [type, x, y]);
const center = (page, tab) => page.evaluate((t) => { const r = document.querySelector('nav.tabbar button[data-tab="' + t + '"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, tab);
const activeTab = (page) => page.evaluate(() => document.querySelector('nav.tabbar button.active').dataset.tab);

test('X4а. таббар: вертикальний рух від «Сервіс» не перемикає вкладку й не блокує прокрутку', async ({ page }) => {
  await boot(page);
  const before = await activeTab(page);
  const c = await center(page, 'service');
  await touch(page, 'touchstart', c.x, c.y);
  let prevented = false;
  for (let i = 1; i <= 6; i++) prevented = (await touch(page, 'touchmove', c.x, c.y - i * 12)) || prevented;
  await touch(page, 'touchend', c.x, c.y - 72);
  await page.waitForTimeout(900);
  expect(prevented, 'вертикальний рух не блокує прокрутку').toBe(false);
  expect(await activeTab(page), 'вкладку не перемкнуто').toBe(before);
  expect(await page.evaluate(() => document.querySelector('nav.tabbar').classList.contains('pressed')), 'скло не лишилось збільшеним').toBe(false);
});
test('X4б. таббар: горизонтальний свайп, як і раніше, перемикає', async ({ page }) => {
  await boot(page);
  const a = await center(page, 'accounting'), b = await center(page, 'service');
  await touch(page, 'touchstart', a.x, a.y);
  for (let i = 1; i <= 6; i++) await touch(page, 'touchmove', a.x + (b.x - a.x) * i / 6, a.y + 2);
  await touch(page, 'touchend', b.x, b.y);
  await page.waitForTimeout(1200);
  expect(await activeTab(page)).toBe('service');
});
test('X4в. «Динаміка»: вертикальний рух не вибирає місяць; тап вибирає; повторний тап знімає', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('analytics', { noFocus: true })); await page.waitForTimeout(1200);
  const info = await page.evaluate(() => { const h = document.getElementById('bal-dyn-chart'); h.scrollIntoView({ block: 'center' }); const r = h.getBoundingClientRect(); return { x: r.x + r.width * 0.6, y: r.y + r.height / 2 }; });
  expect(info.x).toBeGreaterThan(0);
  const ev = (type, x, y) => page.evaluate(([type, x, y]) => { const h = document.getElementById('bal-dyn-chart'); h.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })); return typeof dynSel === 'number' ? dynSel : null; }, [type, x, y]);
  await ev('pointerdown', info.x, info.y);
  let sel = await ev('pointermove', info.x + 1, info.y - 30);
  sel = await ev('pointermove', info.x + 1, info.y - 60);
  await ev('pointerup', info.x + 1, info.y - 60);
  expect(await page.evaluate(() => dynSel), 'вертикальний рух не вибрав місяць').toBe(-1);
  await ev('pointerdown', info.x, info.y); await ev('pointerup', info.x, info.y);
  const picked = await page.evaluate(() => dynSel);
  expect(picked, 'тап вибрав місяць').toBeGreaterThanOrEqual(0);
  await ev('pointerdown', info.x, info.y); await ev('pointerup', info.x, info.y);
  expect(await page.evaluate(() => dynSel), 'повторний тап знімає вибір').toBe(-1);
});
