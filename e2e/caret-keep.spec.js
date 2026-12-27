// CARET-KEEP (Rev 2.32.804, C): ввід користувача важливіший за таймери повернення. Мок і синтетичні дані.
const { test, expect, devices } = require('@playwright/test');
const PORT = process.env.E2E_PORT || 8935;

async function boot(browser, patch){
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', colorScheme: 'light', baseURL: 'http://127.0.0.1:' + PORT });
  if (patch) await ctx.route('**/index.html*', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: patch(await r.text()) }); });
  const page = await ctx.newPage();
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(800);
  return { ctx, page };
}
const setVisibility = (page, v) => page.evaluate((vis) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); document.dispatchEvent(new Event('visibilitychange')); }, v);

async function sheetPage(browser, rest, patch){
  const { ctx, page } = await boot(browser, patch);
  await page.evaluate(() => localStorage.setItem('budget-kb-return-keep', '0')); // тести старих режимів: типовий з 791 режим вимкнено, keepBoot вмикає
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
const snap = (page, id) => page.evaluate((did) => {
  const d = document.getElementById(did), root = document.documentElement;
  const r = (el) => { const x = el.getBoundingClientRect(); return [x.left, x.top, x.width, x.height]; };
  return { rects: [r(d)].concat(Array.from(d.querySelectorAll('input:not([type=hidden]), button')).filter((e) => e.getClientRects().length).map(r)), scrollTop: d.scrollTop,
    value: (d.querySelector('#cdd-balance, #idd-pay') || {}).value, kb: Array.from(root.classList).filter((c) => /^kb-/.test(c)), open: document.body.classList.contains('kb-open'),
    tabbar: getComputedStyle(document.querySelector('nav.tabbar')).opacity, anims: document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && (d.contains(a.effect.target) || a.effect.target.closest('.drawer-backdrop, nav.tabbar'))).length };
}, id || 'card-debt-drawer');

async function stuck(browser, patch){
  const h = await sheetPage(browser, true, patch);
  await h.page.evaluate(() => { localStorage.setItem('budget-kb-return-soft', '1'); });
  await h.page.keyboard.type('123'); await h.page.waitForTimeout(300);
  h.before = await snap(h.page);
  await h.page.evaluate(() => { recBuf.length = 0; });
  return h;
}
const winEvent = (page, type) => page.evaluate((t) => window.dispatchEvent(new Event(t)), type);
const vvSet = (page, short) => page.evaluate((k) => { window.__vv.h = k ? window.__H0 - 388 : null; window.visualViewport.dispatchEvent(new Event('resize')); }, short);
const stuckLog = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && (e.branch === 'stuck-lower' || e.branch === 'kb-real')).map((e) => e.branch + (e.by ? ':' + e.by : '')));

const keepBoot = async (browser, patch) => { const h = await stuck(browser, patch); await h.page.evaluate(() => localStorage.setItem('budget-kb-return-keep', '1')); return h; };
const run780 = (page, steps) => page.evaluate((list) => {
  window.__tr = []; const d = document.getElementById('card-debt-drawer'), t0 = performance.now();
  (function tick(){ const t = performance.now() - t0; window.__tr.push([t, d.getBoundingClientRect().top]); if (t < 1800) requestAnimationFrame(tick); })();
  const vis = (x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); };
  const vv = (short) => { window.__vv.h = short ? window.__H0 - 388 : null; window.visualViewport.dispatchEvent(new Event('resize')); };
  list.forEach(([ms, what]) => setTimeout(() => {
    if (what === 'blur' || what === 'focus') window.dispatchEvent(new Event(what));
    else if (what === 'short' || what === 'full') vv(what === 'short');
    else if (what === 'touch') d.querySelector('.ff').dispatchEvent(new Event('touchstart', { bubbles: true }));
    else if (what === 'ios-blur') document.activeElement.blur();
    else if (what === 'late') { const o = performance.now.bind(performance); performance.now = () => o() + 61000; }
    else vis(what);
  }, ms));
}, steps);
const keepLog = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.variant === 'return-keep').map((e) => e.branch));
const allLow = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && /^(stuck-lower|soft-lower)$/.test(e.branch)).map((e) => e.by || e.branch));
const home = [[0, 'blur'], [5, 'hidden'], [100, 'visible'], [100, 'focus'], [110, 'full']];
const refocusLog = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.branch === 'refocus').map((e) => e.by));
const digits = (page, id) => page.evaluate((i) => document.getElementById(i).value.replace(/\s/g, ''), id);
// пауза > 1,5 с, дотик по полю у фокусі: iOS ставить курсор на touchstart, обмін фокуса — у click
const tapAt = (page, id, a, b, dir) => page.evaluate(([i, a, b, dir]) => {
  const f = document.getElementById(i);
  f.dispatchEvent(new Event('touchstart', { bubbles: true }));
  f.setSelectionRange(a, b, dir);
  f.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return [f.selectionStart, f.selectionEnd, f.selectionDirection];
}, [id, a, b, dir || 'none']);
const retype = async (page, id, text) => { await page.evaluate((i) => { const f = document.getElementById(i); f.setSelectionRange(0, f.value.length); }, id); await page.keyboard.type(text); await page.waitForTimeout(2000); };

test('курсор: 847, пауза, дотик після 8, «3» → 8347', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await retype(page, 'cdd-balance', '847');
    expect((await tapAt(page, 'cdd-balance', 1, 1)).slice(0, 2)).toEqual([1, 1]);
    expect(await refocusLog(page), 'обмін був').toEqual(['tap']);
    await page.keyboard.type('3');
    expect(await digits(page, 'cdd-balance')).toBe('8347');
  } finally { await ctx.close(); }
});
test('курсор: ОЧ 677, дотик після 6 → 6377', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser);
  try {
    await page.evaluate(() => { localStorage.setItem('budget-kb-return-soft', '1'); window.__kbNoAuto = true;
      window.__vv = { h: null }; const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
      Object.defineProperty(vv, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } });
      switchTab('accounting'); switchAccountingTab('installments'); openAddInstallmentModal(); });
    await page.waitForTimeout(900);
    await page.evaluate(() => document.getElementById('idd-initial').focus({ preventScroll: true })); await page.waitForTimeout(250);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(900);
    await retype(page, 'idd-initial', '677');
    await page.evaluate(() => { recBuf.length = 0; });
    await tapAt(page, 'idd-initial', 1, 1);
    expect(await refocusLog(page)).toEqual(['tap']);
    await page.keyboard.type('3');
    expect(await digits(page, 'idd-initial')).toBe('6377');
  } finally { await ctx.close(); }
});
test('курсор: виділення справа наліво зберігає напрямок', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await retype(page, 'cdd-balance', '847');
    const after = await tapAt(page, 'cdd-balance', 0, 2, 'backward');
    expect(await refocusLog(page)).toEqual(['tap']);
    expect(after).toEqual([0, 2, 'backward']);
  } finally { await ctx.close(); }
});
// вставка й диктування не мають keydown: лише beforeinput / input
test('вставка без клавіші під час очікування після повернення: шторка не опускається, обидві цифри в полі', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser);
  try {
    await retype(page, 'cdd-balance', '847');
    await run780(page, home); await page.waitForTimeout(300);
    await page.keyboard.insertText('1'); await page.waitForTimeout(1600);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('cdd-balance');
    await page.keyboard.type('2');
    expect(await digits(page, 'cdd-balance')).toBe('84712');
    expect(await allLow(page)).toEqual([]);
    expect(await refocusLog(page)).toEqual([]);
  } finally { await ctx.close(); }
});
test('композиція: між compositionstart і compositionend дотик обміну не робить; після — робить', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await retype(page, 'cdd-balance', '847');
    await page.evaluate(() => document.getElementById('cdd-balance').dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })));
    await page.keyboard.insertText('3'); await page.waitForTimeout(1700);
    const end = await page.evaluate(() => document.getElementById('cdd-balance').value.length);
    await tapAt(page, 'cdd-balance', end, end);
    expect(await refocusLog(page)).toEqual([]);
    await page.keyboard.insertText('4');
    await page.evaluate(() => document.getElementById('cdd-balance').dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
    expect(await digits(page, 'cdd-balance')).toBe('84734');
    await page.waitForTimeout(2000);
    await tapAt(page, 'cdd-balance', 1, 1);
    expect(await refocusLog(page)).toEqual(['tap']);
    expect(await digits(page, 'cdd-balance')).toBe('84734');
  } finally { await ctx.close(); }
});
