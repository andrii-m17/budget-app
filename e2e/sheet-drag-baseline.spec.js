// SHEET-DRAG, Крок 0: базова (поточна) поведінка жесту закриття шторки — фіксуємо до змін. Заголовок і смужка закривають, вміст не закриває, клавіатура блокує, змінена форма — діалог «Скасувати зміни?». Мок хмари, миша (pointer events); синтетичні дані.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
}
const isOpen = (page, id) => page.evaluate((i) => document.getElementById(i).classList.contains('open'), id);
async function drag(page, x, y, dy, steps) {
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= (steps || 8); i++) { await page.mouse.move(x, y + dy * i / (steps || 8)); await page.waitForTimeout(16); }
  await page.mouse.up(); await page.waitForTimeout(700);
}
const center = async (page, sel) => { const bb = await page.locator(sel).first().boundingBox(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, bb }; };

test('заголовок (зсув > 110 pt) закриває шторку; смужка теж', async ({ browser }) => {
  for (const sel of ['#settings-drawer .drawer-head h2', '#settings-drawer .drawer-handle']) {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
    const page = await ctx.newPage(); await boot(page);
    await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
    expect(await isOpen(page, 'settings-drawer')).toBe(true);
    const c = await center(page, sel); await drag(page, c.x, c.y, 160);
    expect(await isOpen(page, 'settings-drawer'), sel).toBe(false);
    await ctx.close();
  }
});
test('зсув менше порога (40 pt, повільно) — шторка лишається (пружне повернення)', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
  const c = await center(page, '#settings-drawer .drawer-head h2');
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(c.x, c.y + 5 * i); await page.waitForTimeout(120); }
  await page.mouse.up(); await page.waitForTimeout(700);
  expect(await isOpen(page, 'settings-drawer')).toBe(true);
  await ctx.close();
});
test('вміст шторки жест не вмикає: перетягування від рядка списку вниз на 160 pt шторку не закриває', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
  const sel = '#settings-drawer .settings-row, #settings-drawer .sf-row, #settings-drawer .chk-row, #settings-drawer button:not(.drawer-close)';
  const c = await center(page, sel); await drag(page, c.x, c.y, 160);
  expect(await isOpen(page, 'settings-drawer')).toBe(true);
  await ctx.close();
});
test('клавіатура блокує жест: при html.kb-sheet (або body.kb-open) заголовок шторку не закриває', async ({ browser }) => {
  for (const cls of ['html:kb-sheet', 'body:kb-open']) {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
    const page = await ctx.newPage(); await boot(page);
    await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
    const c = await center(page, '#settings-drawer .drawer-head h2');
    await page.evaluate((k) => { const [el, name] = k.split(':'); (el === 'html' ? document.documentElement : document.body).classList.add(name); }, cls);
    await drag(page, c.x, c.y, 160);
    expect(await isOpen(page, 'settings-drawer'), cls).toBe(true);
    await ctx.close();
  }
});
test('змінена форма: жест за заголовок не закриває одразу, а веде до «Скасувати зміни?»', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => { switchTab('accounting'); openIncomeEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => { const f = document.getElementById('ind-amount'); f.value = '777'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  const c = await center(page, '#income-drawer .drawer-head, #income-drawer .drawer-handle'); await drag(page, c.x, c.y, 170);
  await page.waitForTimeout(600);
  expect(await isOpen(page, 'income-drawer')).toBe(true);
  expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open') && /Скасувати зміни/.test(document.getElementById('app-modal').textContent))).toBe(true);
  await ctx.close();
});
test('app-modal (діалог) жесту не має: drag по діалогу не закриває його', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => showConfirmModal('Тест\n\nПідтвердити?', function(){}, 'Так', 'primary')); await page.waitForTimeout(600);
  const c = await center(page, '#app-modal'); await drag(page, c.x, c.y - 10, 160);
  expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open'))).toBe(true);
  await ctx.close();
});
