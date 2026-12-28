// RETURN-RULES (Rev 2.32.806+, C): після повернення шторка завжди опускається. Клавіатура емулюється через __vv: 440×894, клавіатура 389.
const { test, expect, devices } = require('@playwright/test');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';

async function boot(browser, kind) {
  const ctx = await browser.newContext({ viewport: { width: 440, height: 894 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', colorScheme: 'dark', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null }; window.__hf = true; document.hasFocus = () => window.__hf; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((ua) => {
    const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } });
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } });
  }, devices['iPhone 14'].userAgent);
  const card = kind === 'card';
  await page.evaluate((c) => { switchTab('accounting'); if (c) { switchAccountingTab('debts'); openCardDebtEditor(0); } else { switchAccountingTab('installments'); openInstallmentEditor(0); } }, card);
  await page.waitForTimeout(900);
  const d = card ? '#card-debt-drawer' : '#installment-drawer', sel = card ? '#cdd-balance' : '#iddfielda1';
  if (!card) { await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(600); }
  const top = () => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, d);
  const restTop = await top();
  const tap = async () => { const bb = await page.locator(sel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); };
  const setKb = (on) => page.evaluate((k) => { window.__vv.h = k ? window.__H0 - 389 : null; window.visualViewport.dispatchEvent(new Event('resize')); }, on);
  await tap(); await page.waitForTimeout(150); await setKb(true); await page.waitForTimeout(900);
  expect(await top(), 'шторка піднята').toBeLessThan(restTop - 20);
  return { ctx, page, d, sel, restTop, top, tap, setKb };
}
const fire = (page, what) => page.evaluate((w) => {
  if (w === 'blur' || w === 'focus') { window.__hf = w === 'focus'; window.dispatchEvent(new Event(w)); }
  else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => w }); document.dispatchEvent(new Event('visibilitychange')); }
}, what);
// мс від події до першого руху вниз
const startDelay = (page, d, what, extra) => page.evaluate(([q, w, ex]) => new Promise((done) => {
  const el = document.querySelector(q), y0 = el.getBoundingClientRect().top;
  if (w === 'focus') { window.__hf = true; window.dispatchEvent(new Event('focus')); }
  else { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => w }); document.dispatchEvent(new Event('visibilitychange')); }
  const t0 = performance.now();
  if (ex) setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 30);
  (function tick() { const t = performance.now() - t0; if (el.getBoundingClientRect().top > y0 + 1) return done(t); if (t > 1500) return done(null); requestAnimationFrame(tick); })();
}), [d, what, !!extra]);
const lowered = async (s) => { await s.page.waitForTimeout(900); expect(Math.abs((await s.top()) - s.restTop), 'шторка внизу').toBeLessThanOrEqual(1); expect(await s.page.evaluate((q) => document.activeElement === document.querySelector(q), s.sel), 'фокус знято').toBe(false); };

for (const kind of ['card', 'inst']) {
  test(kind + ': Центр сповіщень — форма опускається вже після blur, focus її не рухає', async ({ browser }) => {
    const s = await boot(browser, kind);
    await fire(s.page, 'blur'); await lowered(s); // Rev 2.32.834: опускається вже після blur
    await fire(s.page, 'focus'); await s.setKb(false); await lowered(s); await s.ctx.close();
  });
  test(kind + ': hidden → visible — старт 230–290 мс, без focus і vv; повторні події не перезапускають; введене лишається', async ({ browser }) => {
    const s = await boot(browser, kind);
    await s.page.evaluate((q) => { const f = document.querySelector(q); f.value = f.id === 'cdd-balance' ? '8347' : 'Тест'; }, s.sel);
    await fire(s.page, 'blur'); await fire(s.page, 'hidden'); await s.page.waitForTimeout(300);
    const ms = await startDelay(s.page, s.d, 'visible');
    expect(ms).not.toBeNull(); expect(ms, 'старт ' + ms).toBeGreaterThanOrEqual(230); expect(ms, 'старт ' + ms).toBeLessThanOrEqual(290); // Rev 2.32.821: після зміни знімка iOS
    await fire(s.page, 'focus'); await fire(s.page, 'blur'); await fire(s.page, 'focus'); await s.setKb(false);
    await lowered(s);
    expect(await s.page.evaluate((q) => document.querySelector(q).value.replace(/\s/g, ''), s.sel)).toBe(kind === 'card' ? '8347' : 'Тест');
    await s.ctx.close();
  });
}
test('картка: перший дотик після повернення відкриває клавіатуру з першого разу, зсуву немає', async ({ browser }) => {
  const s = await boot(browser, 'card');
  await fire(s.page, 'blur'); await fire(s.page, 'hidden'); await s.page.waitForTimeout(300); await fire(s.page, 'visible'); await s.setKb(false); await fire(s.page, 'focus');
  await lowered(s);
  await s.tap(); await s.page.waitForTimeout(150);
  expect(await s.page.evaluate((q) => document.activeElement === document.querySelector(q), s.sel)).toBe(true);
  await s.setKb(true); await s.page.waitForTimeout(900);
  expect(await s.top()).toBeLessThan(s.restTop - 20);
  expect(await s.page.evaluate(() => window.scrollY)).toBe(0);
  await s.ctx.close();
});
for (const sel of ['num', 'vv-full']) {
  test('картка: коливання vv без виходу — фокус лишається, шторка стоїть (' + sel + ')', async ({ browser }) => {
    const s = await boot(browser, 'card');
    const y = await s.top();
    const heights = sel === 'num' ? [573, 505, 573, 505] : [500, 512, 505];
    for (const h of heights) { await s.page.evaluate((v) => { window.__vv.h = v; window.visualViewport.dispatchEvent(new Event('resize')); }, h); await s.page.waitForTimeout(200); }
    await s.page.waitForTimeout(900);
    expect(await s.page.evaluate((q) => document.activeElement === document.querySelector(q), s.sel)).toBe(true);
    expect(Math.abs((await s.top()) - y)).toBeLessThanOrEqual(1);
    await s.ctx.close();
  });
}
test('картка: вихід під час руху — шторка одразу в спокої, після повернення без стрибка', async ({ browser }) => {
  const s = await boot(browser, 'card');
  await fire(s.page, 'blur'); await fire(s.page, 'hidden'); await s.page.waitForTimeout(300);
  await fire(s.page, 'visible'); await s.page.waitForTimeout(40); await fire(s.page, 'hidden');
  expect(Math.abs((await s.top()) - s.restTop), 'у фоні вже внизу').toBeLessThanOrEqual(1);
  await fire(s.page, 'visible'); await lowered(s); await s.ctx.close();
});
test('картка: дотик по затемненню під час паузи не закриває шторку', async ({ browser }) => {
  const s = await boot(browser, 'card');
  await fire(s.page, 'blur'); await fire(s.page, 'hidden'); await s.page.waitForTimeout(300); await fire(s.page, 'visible');
  await s.page.touchscreen.tap(220, 20);
  await lowered(s);
  expect(await s.page.evaluate((q) => document.querySelector(q).classList.contains('open'), s.d)).toBe(true);
  await s.ctx.close();
});
// доповнення чату: після справжнього підйому висоти 550/573 — не «дрижання»
for (const kind of ['card', 'inst']) for (const seq of [[700, 550], [894, 573]]) {
  test(kind + ': vv 505→' + seq.join('→') + ' — «Зберегти» повністю видно', async ({ browser }) => {
    const s = await boot(browser, kind);
    for (const h of seq) { await s.page.evaluate((v) => { window.__vv.h = v >= window.__H0 ? null : v; window.visualViewport.dispatchEvent(new Event('resize')); }, h); await s.page.waitForTimeout(h >= 894 ? 80 : 700); }
    await s.page.waitForTimeout(900);
    const g = await s.page.evaluate((q) => { const d = document.querySelector(q), b = d.querySelector('.och-actions, .cdd-actions').getBoundingClientRect(); return { bottom: b.bottom, vv: visualViewport.height, focus: d.contains(document.activeElement) && document.activeElement !== d }; }, s.d);
    expect(g.focus, JSON.stringify(g)).toBe(true);
    expect(g.bottom, JSON.stringify(g)).toBeLessThanOrEqual(g.vv + 1);
    await s.ctx.close();
  });
}
// варіація trace №82: focus (396–397 мс) приходить раніше за visible (404 мс)
test('картка: trace №82, visible пізніше за focus — форма опущена, 847 ціле, перший дотик відкриває клавіатуру', async ({ browser }) => {
  const s = await boot(browser, 'card');
  await s.page.evaluate((q) => { const f = document.querySelector(q); f.value = '847'; f.dispatchEvent(new Event('input', { bubbles: true })); }, s.sel);
  await fire(s.page, 'blur'); await fire(s.page, 'hidden'); await s.page.waitForTimeout(395);
  await fire(s.page, 'focus'); await fire(s.page, 'focus'); await s.page.waitForTimeout(8); await fire(s.page, 'visible');
  await s.page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await s.page.waitForTimeout(70); await s.setKb(true); await s.page.waitForTimeout(30); await s.setKb(false);
  await lowered(s);
  expect(await s.page.evaluate((q) => document.querySelector(q).value, s.sel)).toBe('847');
  await s.tap(); await s.page.waitForTimeout(150);
  expect(await s.page.evaluate((q) => document.activeElement === document.querySelector(q), s.sel)).toBe(true);
  await s.ctx.close();
});
// iPad і альбомна орієнтація: правило не діє, фокус на виході лишається за чинною поведінкою
for (const [name, opts] of [['iPad', devices['iPad (gen 7)']], ['iPhone в альбомній орієнтації', devices['iPhone 14 landscape']]]) {
  test(name + ' — правило повернення не діє', async ({ browser }) => {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
    const page = await ctx.newPage(); await page.goto('/index.html?fixture=typical');
    await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && document.querySelector('.tabbar-glass'));
    await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.querySelector('#cdd-balance').focus(); recBuf.length = 0; });
    for (const w of ['blur', 'hidden', 'visible', 'focus']) await fire(page, w);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && /^(soft-lower|exit-closed)$/.test(e.branch)).length)).toBe(0);
    await ctx.close();
  });
}
// клавіатуру сховано ще ДО втрати фокуса вікном: resize уже був, blur без hidden і без focus
for (const kind of ['card', 'inst']) {
  test(kind + ': vv повна до blur, без hidden і focus — шторка опускається', async ({ browser }) => {
    const s = await boot(browser, kind);
    await s.setKb(false); await s.page.waitForTimeout(20);
    await fire(s.page, 'blur');
    await lowered(s); await s.ctx.close();
  });
}

// ---------- RETURN-DONE: blur без hidden за 50 мс опускає форму ще на виході (vv лишається короткою) ----------
for (const kind of ['card', 'inst']) {
  test(kind + ': blur без hidden і focus — форма в спокої; пізній focus не рухає; дотик відкриває клавіатуру', async ({ browser }) => {
    const s = await boot(browser, kind);
    await fire(s.page, 'blur'); await lowered(s);
    await fire(s.page, 'focus'); await s.page.waitForTimeout(500);
    expect(Math.abs((await s.top()) - s.restTop), 'пізній focus не рухає').toBeLessThanOrEqual(1);
    await s.setKb(false); await s.tap(); await s.page.waitForTimeout(150); await s.setKb(true); await s.page.waitForTimeout(900);
    expect(await s.page.evaluate((q) => document.activeElement === document.querySelector(q), s.sel)).toBe(true);
    expect(await s.top()).toBeLessThan(s.restTop - 20);
    await s.ctx.close();
  });
  for (const gap of [110, 220, 560]) {
    test(kind + ': blur → ' + gap + ' мс → hidden → visible — після visible форма нерухома в спокої', async ({ browser }) => {
      const s = await boot(browser, kind);
      await fire(s.page, 'blur'); await s.page.waitForTimeout(gap); await fire(s.page, 'hidden'); await s.page.waitForTimeout(300);
      const tops = await s.page.evaluate((q) => new Promise((done) => {
        const el = document.querySelector(q), out = [];
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'));
        const t0 = performance.now(); (function tick(){ out.push(el.getBoundingClientRect().top); if (performance.now() - t0 < 900) return requestAnimationFrame(tick); done(out); })();
      }), s.d);
      expect(Math.max(...tops.map((t) => Math.abs(t - s.restTop))), JSON.stringify(tops.slice(0, 12))).toBeLessThanOrEqual(1);
      await s.ctx.close();
    });
  }
}
