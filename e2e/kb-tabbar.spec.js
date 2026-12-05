// KB-TABBAR (запис MT-1129-1782): після повернення з іншого застосунку body.kb-open лишається, таббару нема. Порядок подій з запису: window blur → vv до повної висоти → visibilitychange hidden (kb-bg-reset, звідти й focusout) → visible.
// Поле «Витрат» (без шторки): focusin ставить kb-open, vv-resize не знімає його, поки фокус у полі (KB-5b), а після фону зміни висоти вже нема.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
const PORT = process.env.E2E_PORT || 8935;

async function open(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await installClock(page);
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; try{ localStorage.setItem('budget-kb-new-formula-iphone', '1'); }catch(e){} });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } });
    Object.defineProperty(vv, 'offsetTop', { configurable: true, get(){ return window.__vv.top; } });
    switchTab('vytraty');
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); }); // switchTab('vytraty') сам фокусує назву (запобіжник 700 мс уже зняв kb-open): починаємо без фокусу
  await page.waitForTimeout(300);
  return { ctx, page };
}
const showKeyboard = (page) => page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
const fullHeight = (page) => page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
const setVisibility = (page, v) => page.evaluate((vis) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); document.dispatchEvent(new Event('visibilitychange')); }, v);
const state = (page) => page.evaluate(() => ({ kbOpen: document.body.classList.contains('kb-open'), active: document.activeElement && document.activeElement.id || document.activeElement.tagName, tabbar: Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height) }));
const focusField = async (page, sel) => { const bb = await page.locator(sel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150); await showKeyboard(page); await page.waitForTimeout(1000); }; // > 700 мс: запобіжник «поле без клавіатури» (6D.199) після focusin уже відпрацював, як у реальному введенні
// порядок з запису: blur вікна → висота повна → hidden (поле поза шторкою лишається у фокусі, 2.32.504) → visible → window focus → KB-SHOT 300 мс
const leaveAndReturn = async (page) => {
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await fullHeight(page); await page.waitForTimeout(60);
  await setVisibility(page, 'hidden'); await page.waitForTimeout(300);
  await setVisibility(page, 'visible');
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(600); // Rev 2.32.504 (KB-LEAVE-2): поле лишається у фокусі на виході; без клавіатури після повернення його закриває KB-SHOT через 300 мс
};

for (const [name, sel] of [['назва', '#expfielda7'], ['сума', '#f-amount']]) {
  test('KB-TABBAR: поле «' + name + '» у «Витратах» — після повернення з фону kb-open знято, таббар видно після KB-SHOT', async ({ browser }) => {
    const { ctx, page } = await open(browser);
    try {
      await focusField(page, sel);
      expect((await state(page)).kbOpen).toBe(true);
      await leaveAndReturn(page);
      const s = await page.evaluate(() => ({ kbOpen: document.body.classList.contains('kb-open'), tabbar: Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height) }));
      expect(s.kbOpen, 'kb-open лишився після повернення').toBe(false);
      expect(s.tabbar).toBeGreaterThan(40);
    } finally { await ctx.close(); }
  });
}

test('контроль: звичайне закриття клавіатури (focusout → висота повна) знімає kb-open, таббар повертається', async ({ browser }) => {
  const { ctx, page } = await open(browser);
  try {
    await focusField(page, '#expfielda7');
    await page.evaluate(() => document.activeElement.blur());
    await fullHeight(page); await page.waitForTimeout(500);
    expect((await state(page)).kbOpen).toBe(false);
  } finally { await ctx.close(); }
});

// Rev 2.32.516 (TABBAR-STAY): раніше тест фіксував схований таббар при відкритій клавіатурі; тепер таббар на місці (його лише накриває клавіатура).
test('контроль: фокус лишається в полі й клавіатура відкрита (без виходу) — kb-open лишається, таббар на місці', async ({ browser }) => {
  const { ctx, page } = await open(browser);
  try {
    await focusField(page, '#expfielda7');
    const s = await state(page);
    expect(s.kbOpen).toBe(true); expect(s.active).toBe('expfielda7');
    expect(await page.evaluate(() => Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height))).toBeGreaterThan(40);
  } finally { await ctx.close(); }
});
