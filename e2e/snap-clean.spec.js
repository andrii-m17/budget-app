// SNAP-CLEAN (Rev 2.32.750–752): знімок iOS = екран після повернення; тема не блимає
const { test, expect, devices } = require('@playwright/test');
const PORT = process.env.E2E_PORT || 8935;

async function boot(browser){
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', colorScheme: 'light', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(800);
  return { ctx, page };
}
const setVisibility = (page, v) => page.evaluate((vis) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); document.dispatchEvent(new Event('visibilitychange')); }, v);

test('750: коротка світла тема не застосовується, стійка — один раз, у фоні тема не змінюється', async ({ browser }) => {
  const { ctx, page } = await boot(browser);
  try {
    await page.evaluate(() => { setThemeChoice('auto'); window.__sets = []; new MutationObserver(() => window.__sets.push(document.documentElement.getAttribute('data-theme'))).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); });
    const theme = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(await theme()).toBe('light');
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(100); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.__sets)).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(900);
    expect(await page.evaluate(() => window.__sets)).toEqual(['dark']);
    await setVisibility(page, 'hidden'); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(800);
    expect(await theme()).toBe('dark');
    await setVisibility(page, 'visible'); await page.waitForTimeout(600);
    expect(await theme()).toBe('light');
    await page.evaluate(() => setThemeChoice('dark')); expect(await theme(), 'ручний вибір — миттєво').toBe('dark');
  } finally { await ctx.close(); }
});

// ---------- 751: знімок = екран після повернення ----------
async function sheetPage(browser, rest){
  const { ctx, page } = await boot(browser);
  await page.evaluate((flag) => {
    window.__kbNoAuto = true; if (!flag) localStorage.setItem('budget-kb-return-rest-off', '1');
    window.__vv = { h: null }; const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } });
    switchTab('accounting'); openCardDebtEditor(0);
  }, rest);
  await page.waitForTimeout(900);
  await page.evaluate(() => { document.querySelector('#cdd-balance').focus({ preventScroll: true }); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(900);
  return { ctx, page };
}
const snap = (page) => page.evaluate(() => {
  const d = document.getElementById('card-debt-drawer'), root = document.documentElement;
  const r = (el) => { const x = el.getBoundingClientRect(); return [x.left, x.top, x.width, x.height]; };
  return { rects: [r(d)].concat(Array.from(d.querySelectorAll('input:not([type=hidden]), button')).filter((e) => e.getClientRects().length).map(r)), scrollTop: d.scrollTop,
    value: document.querySelector('#cdd-balance').value, kb: Array.from(root.classList).filter((c) => /^kb-/.test(c)), open: document.body.classList.contains('kb-open'),
    tabbar: getComputedStyle(document.querySelector('nav.tabbar')).opacity, anims: document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && (d.contains(a.effect.target) || a.effect.target.closest('.drawer-backdrop, nav.tabbar'))).length };
});

test('751: одразу після hidden шторка в спокої і така сама, як після повернення', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await sheetPage(browser, true);
  try {
    await page.keyboard.type('123');
    const before = await snap(page);
    expect(before.kb).toContain('kb-sheet');
    const away = await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); return true; }).then(() => snap(page));
    expect(away.kb).toEqual([]); expect(away.open).toBe(false); expect(away.anims).toBe(0); expect(away.tabbar).toBe('1'); expect(away.value).toBe(before.value);
    expect(away.rects[0][1]).toBeGreaterThan(before.rects[0][1] + 50);
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await setVisibility(page, 'visible'); await page.waitForTimeout(600);
    const back = await snap(page);
    expect(back.kb).toEqual(['kb-return-wait']); expect(back.scrollTop).toBe(away.scrollTop); expect(back.value).toBe(before.value);
    expect(back.rects.length).toBe(away.rects.length);
    back.rects.forEach((q, i) => q.forEach((v, j) => expect(Math.abs(v - away.rects[i][j]), 'прямокутник ' + i).toBeLessThanOrEqual(0.5)));
    expect(await page.evaluate(() => document.documentElement.classList.contains('app-away'))).toBe(false);
    await setVisibility(page, 'hidden'); await setVisibility(page, 'visible'); await page.waitForTimeout(300);
    expect((await snap(page)).kb, 'повторний вихід без дотику').toEqual(['kb-return-wait']);
  } finally { await ctx.close(); }
});

test('752: типово увімкнено; focusin самої шторки не знімає очікування, focusin поля знімає; перемикач вимикає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await sheetPage(browser, true);
  try {
    expect(await page.evaluate(() => document.getElementById('kbret-btn').getAttribute('aria-checked'))).toBe('true');
    await setVisibility(page, 'hidden'); await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }); await setVisibility(page, 'visible'); await page.waitForTimeout(400);
    const waiting = () => page.evaluate(() => document.documentElement.classList.contains('kb-return-wait'));
    expect(await waiting()).toBe(true);
    await page.evaluate(() => document.getElementById('card-debt-drawer').dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    expect(await waiting()).toBe(true);
    await page.evaluate(() => document.getElementById('cdd-balance').dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    expect(await waiting()).toBe(false);
    await page.evaluate(() => document.getElementById('kbret-btn').click());
    expect(await page.evaluate(() => [localStorage.getItem('budget-kb-return-rest-off'), document.getElementById('kbret-btn').getAttribute('aria-checked')])).toEqual(['1', 'false']);
  } finally { await ctx.close(); }
});

test('753: click, а за 300 мс вихід — rest-miss не записано', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await sheetPage(browser, true);
  try {
    await setVisibility(page, 'hidden'); await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }); await setVisibility(page, 'visible'); await page.waitForTimeout(400);
    await page.evaluate(() => { recBuf.length = 0; });
    const p = await page.evaluate(() => { const r = document.querySelector('#cdd-balance').closest('.ff').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300);
    await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await page.waitForTimeout(1500);
    expect(await page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.branch === 'rest-miss').length)).toBe(0);
  } finally { await ctx.close(); }
});
