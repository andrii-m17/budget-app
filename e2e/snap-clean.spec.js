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
