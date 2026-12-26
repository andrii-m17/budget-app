// SNAP-CLEAN (Rev 2.32.750–752): знімок iOS = екран після повернення; тема не блимає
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

test('750: коротка світла тема не застосовується, стійка — один раз, у фоні тема не змінюється', async ({ browser }) => {
  const { ctx, page } = await boot(browser);
  try {
    await page.evaluate(() => { setThemeChoice('auto'); window.__sets = []; new MutationObserver(() => window.__sets.push(document.documentElement.getAttribute('data-theme'))).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); });
    const theme = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(await theme()).toBe('light');
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(100); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__sets)).toEqual([]);
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__sets)).toEqual(['dark']);
    await setVisibility(page, 'hidden'); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(800);
    expect(await theme()).toBe('dark');
    await setVisibility(page, 'visible'); await page.waitForTimeout(500);
    expect(await theme(), 'ще не минуло 800 мс').toBe('dark'); await page.waitForTimeout(600);
    expect(await theme()).toBe('light'); expect(await page.evaluate(() => window.__sets)).toEqual(['dark', 'light']);
    await page.evaluate(() => setThemeChoice('dark')); expect(await theme(), 'ручний вибір — миттєво').toBe('dark');
  } finally { await ctx.close(); }
});

// ---------- 751: знімок = екран після повернення ----------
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

// ---------- 754: м'яке опускання (RETURN-SOFT) ----------
async function softReturn(browser){
  const h = await sheetPage(browser, true);
  await h.page.evaluate(() => localStorage.setItem('budget-kb-return-soft', '1'));
  await h.page.keyboard.type('123');
  await h.page.waitForTimeout(300);
  h.before = await snap(h.page);
  await setVisibility(h.page, 'hidden');
  h.away = await snap(h.page);
  await h.page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); recBuf.length = 0; window.__focus = 0; document.getElementById('cdd-balance').addEventListener('focus', () => window.__focus++); });
  return h;
}
const same = (a, b) => { expect(b.rects.length).toBe(a.rects.length); b.rects.forEach((q, i) => q.forEach((v, j) => expect(Math.abs(v - a.rects[i][j]), 'прямокутник ' + i).toBeLessThanOrEqual(0.5))); expect(b.scrollTop).toBe(a.scrollTop); };
const centre = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
const BOX2 = '.ff:has(#cdd-balance)';

test('754: вигляд не змінюється у hidden і 300 мс після visible; далі шторка опускається', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before, away } = await softReturn(browser);
  try {
    same(before, away);
    await setVisibility(page, 'visible'); await page.waitForTimeout(130);
    const mid = await snap(page); same(before, { rects: mid.rects, scrollTop: before.scrollTop }); // Rev 2.32.758: справжній scrollTop ставиться на старті закриття, вигляд тримає анімація
    await page.waitForTimeout(1200);
    const down = await snap(page);
    expect(down.kb).toEqual(['kb-return-wait']); expect(down.open).toBe(false); expect(down.value).toBe(before.value);
    expect(down.rects[0][1]).toBeGreaterThan(before.rects[0][1] + 50);
    expect(await page.evaluate(() => recBuf.some((e) => e.type === 'kb-resume' && e.branch === 'soft-lower'))).toBe(true);
  } finally { await ctx.close(); }
});

test('754: дотик по полю на 200-й мс — один фокус, шторка не рухається', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await softReturn(browser);
  try {
    await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    const p = await centre(page, BOX2); await page.touchscreen.tap(p.x, p.y);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1400);
    const s = await snap(page);
    expect(await page.evaluate(() => [window.__focus, document.activeElement.id])).toEqual([1, 'cdd-balance']);
    expect(s.kb).toContain('kb-sheet'); expect(Math.abs(s.rects[0][1] - before.rects[0][1])).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

test('754: дотик поза шторкою лише опускає; «Зберегти» на 200-й мс спрацьовує з першого дотику', async ({ browser }) => {
  test.setTimeout(90000);
  let h = await softReturn(browser);
  try {
    await h.page.evaluate(() => { window.__saves = 0; const o = window.saveCardDebtEditor; document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#card-debt-drawer button')) window.__saves++; }, true); });
    await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(200);
    await h.page.touchscreen.tap(20, 20); await h.page.waitForTimeout(900);
    expect(await h.page.evaluate(() => [window.__saves, document.getElementById('card-debt-drawer').classList.contains('open'), document.documentElement.classList.contains('kb-sheet')])).toEqual([0, true, false]);
  } finally { await h.ctx.close(); }
  h = await softReturn(browser);
  try {
    await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(200);
    const btn = await h.page.evaluate(() => { const b = Array.from(document.querySelectorAll('#card-debt-drawer button')).find((x) => x.textContent.trim() === 'Зберегти'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await h.page.touchscreen.tap(btn.x, btn.y); await h.page.waitForTimeout(1200);
    expect(await h.page.evaluate(() => [document.getElementById('card-debt-drawer').classList.contains('open'), Array.from(document.documentElement.classList).filter((c) => /^kb-/.test(c))])).toEqual([false, []]);
  } finally { await h.ctx.close(); }
});

test('754: два виходи поспіль — вигляд і введена сума на місці', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await softReturn(browser);
  try {
    await setVisibility(page, 'visible'); await page.waitForTimeout(40); // Rev 2.32.776: пауза 30 мс — вихід до опускання
    await setVisibility(page, 'hidden'); await page.waitForTimeout(900);
    const s = await snap(page); same(before, s); expect(s.value).toBe(before.value);
    await setVisibility(page, 'visible'); await page.waitForTimeout(1300);
    expect((await snap(page)).kb).toEqual(['kb-return-wait']);
  } finally { await ctx.close(); }
});

for (const ms of [380, 500, 700]) {
  test('755: світлий імпульс ' + ms + ' мс через visible не застосовується', async ({ browser }) => {
    const { ctx, page } = await boot(browser);
    try {
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.evaluate(() => setThemeChoice('auto')); await page.waitForTimeout(1200);
      await page.evaluate(() => { window.__sets = []; new MutationObserver(() => window.__sets.push(document.documentElement.getAttribute('data-theme'))).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); });
      await setVisibility(page, 'hidden'); await page.waitForTimeout(100);
      await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(100);
      await setVisibility(page, 'visible'); await page.waitForTimeout(ms - 100);
      await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(1300);
      expect(await page.evaluate(() => window.__sets)).toEqual([]);
    } finally { await ctx.close(); }
  });
}

// ---------- 756: вихід під час опускання шторки ----------
async function ochPage(browser){
  const { ctx, page } = await sheetPage(browser, true);
  await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(700);
  await page.evaluate(() => { document.querySelector('#card-debt-drawer .cdd-actions button').click(); }); await page.waitForTimeout(700);
  await page.evaluate(() => { switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('#idd-pay').focus({ preventScroll: true })); await page.waitForTimeout(250);
  await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(900);
  return { ctx, page };
}
for (const kind of ['card', 'och']) {
  for (const ms of [30, 100, 200]) {
    test('756: hidden на ' + ms + ' мс закриття (' + kind + ') — уже спокій, після повернення те саме', async ({ browser }) => {
      test.setTimeout(90000);
      const { ctx, page } = kind === 'och' ? await ochPage(browser) : await sheetPage(browser, true);
      const id = kind === 'och' ? 'installment-drawer' : 'card-debt-drawer';
      try {
        await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
        await page.waitForTimeout(ms);
        await setVisibility(page, 'hidden');
        const away = await snap(page, id);
        expect(away.anims).toBe(0); expect(away.kb.filter((c) => c !== 'kb-return-wait')).toEqual([]); expect(away.open).toBe(false);
        await setVisibility(page, 'visible'); await page.waitForTimeout(600);
        const back = await snap(page, id);
        same(away, back);
      } finally { await ctx.close(); }
    });
  }
}

// ---------- 757: вихід зі шторкою без клавіатури ----------
test('757: шторка без клавіатури → вихід і повернення → дотик по цифрах: фокус у click з preventScroll, один раз', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser);
  try {
    await page.evaluate(() => { window.__kbNoAuto = true; window.__vv = { h: null }; const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
      Object.defineProperty(vv, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } }); switchTab('accounting'); openCardDebtEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.hasFocus = () => false; if (document.activeElement) document.activeElement.blur(); });
    const before = await snap(page);
    await setVisibility(page, 'hidden'); await page.waitForTimeout(300); await setVisibility(page, 'visible'); await page.waitForTimeout(500);
    same(before, await snap(page));
    await page.evaluate(() => { recBuf.length = 0; window.__focus = []; const i = document.querySelector('#cdd-balance'), f = i.focus.bind(i); i.focus = (o) => { window.__focus.push({ ev: window.event && window.event.type, ps: !!(o && o.preventScroll) }); f(o); }; });
    const p = await centre(page, '#cdd-balance'); await page.touchscreen.tap(p.x, p.y);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1400);
    expect(await page.evaluate(() => window.__focus)).toEqual([{ ev: 'click', ps: true }]);
    expect(await page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume').map((e) => e.branch))).toContain('rest-click');
  } finally { await ctx.close(); }
});

// ---------- 758: м'яке опускання 2 ----------
const softAnims = (page) => page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); return document.getAnimations().filter((a) => { const t = a.effect && a.effect.target; return t && !a.transitionProperty && !a.animationName && !a.effect.getKeyframes().some((k) => 'boxShadow' in k) && (d === t || d.contains(t) || t.closest('.drawer-backdrop')); }).map((a) => { const x = a.effect.getTiming(); return [x.delay, x.duration, x.easing, x.fill].join('|'); }); });
const top = (page) => page.evaluate(() => document.getElementById('card-debt-drawer').getBoundingClientRect().top);

test('758: у паузі й затримці нерухома; усі анімації з однаковими delay, тривалістю й кривою; кінець = спокій; перший крок ≤ 12 %', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page, before } = await softReturn(browser);
  try {
    await page.evaluate(() => { window.__tr = []; const d = document.getElementById('card-debt-drawer'); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); const t0 = performance.now(); document.dispatchEvent(new Event('visibilitychange'));
      (function tick(){ const t = performance.now() - t0; window.__tr.push([t, d.getBoundingClientRect().top]); if (t < 1200) requestAnimationFrame(tick); })(); });
    await page.waitForTimeout(200);
    const a = await softAnims(page);
    expect(a.length).toBeGreaterThan(0); expect(new Set(a)).toEqual(new Set(['130|280|cubic-bezier(0.4, 0, 0.2, 1)|both']));
    await page.waitForTimeout(1300);
    const tr = await page.evaluate(() => window.__tr);
    const start = tr[0][1], end = tr[tr.length - 1][1];
    expect(Math.abs(start - before.rects[0][1])).toBeLessThanOrEqual(0.5);
    tr.filter((p) => p[0] <= 150).forEach((p) => expect(Math.abs(p[1] - start), 'мс ' + Math.round(p[0])).toBeLessThanOrEqual(0.5));
    const first = tr.find((p) => Math.abs(p[1] - start) > 0.5);
    expect((first[1] - start) / (end - start), JSON.stringify(first)).toBeLessThanOrEqual(0.12);
    const down = await snap(page);
    expect(down.kb).toEqual(['kb-return-wait']); expect(down.anims).toBe(0);
  } finally { await ctx.close(); }
});

for (const ms of [200, 400]) {
  test('758: дотик по полю на ' + ms + '-й мс — шторка вгорі, один фокус', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await softReturn(browser);
    try {
      await setVisibility(page, 'visible'); await page.waitForTimeout(ms);
      const p = await centre(page, BOX2); await page.touchscreen.tap(p.x, p.y);
      await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(1600);
      expect(await page.evaluate(() => [window.__focus, document.activeElement.id])).toEqual([1, 'cdd-balance']);
      expect((await snap(page)).kb).toContain('kb-sheet'); expect(Math.abs((await top(page)) - before.rects[0][1])).toBeLessThanOrEqual(1);
    } finally { await ctx.close(); }
  });
}

test('758: «Зберегти» на 200-й мс — спрацьовує, шторка закрита, класів kb-* немає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await softReturn(browser);
  try {
    await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    const btn = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#card-debt-drawer button')).find((x) => x.textContent.trim() === 'Зберегти'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.touchscreen.tap(btn.x, btn.y); await page.waitForTimeout(1500);
    expect(await page.evaluate(() => [document.getElementById('card-debt-drawer').classList.contains('open'), Array.from(document.documentElement.classList).filter((c) => /^kb-/.test(c))])).toEqual([false, []]);
  } finally { await ctx.close(); }
});

test('758: дотик по заголовку в затримці — рух відкладено на 250 мс після дотику, потім спокій', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await softReturn(browser);
  try {
    await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    const p = await centre(page, '#card-debt-drawer .drawer-head h2'); await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(180);
    expect(Math.abs((await top(page)) - before.rects[0][1]), 'ще стоїть').toBeLessThanOrEqual(0.5);
    await page.waitForTimeout(1200);
    const down = await snap(page);
    expect(down.kb).toEqual(['kb-return-wait']); expect(down.anims).toBe(0); expect(down.rects[0][1]).toBeGreaterThan(before.rects[0][1] + 50);
  } finally { await ctx.close(); }
});

// ---------- 760: таббар і рамка на знімку ----------
const chrome = (page) => page.evaluate(() => [Number(getComputedStyle(document.querySelector('nav.tabbar')).opacity), document.getElementById('cdd-balance').closest('.ff').classList.contains('kb-snap-ff'), document.documentElement.classList.contains('kb-snap-focus')]);
async function blurredReturn(browser, gap){
  const h = await sheetPage(browser, true);
  await h.page.evaluate(() => localStorage.setItem('budget-kb-return-soft', '1'));
  await h.page.waitForTimeout(300);
  await h.page.evaluate((ms) => new Promise((res) => { window.dispatchEvent(new Event('blur')); const go = () => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); res(); }; if (ms) setTimeout(go, ms); else go(); }), gap);
  return h;
}

test('760: blur і hidden в одному завданні — таббар прозорий і рамка зелена до руху, після руху таббар видно', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await blurredReturn(browser, 0);
  try {
    expect(await chrome(page)).toEqual([0, true, true]);
    await setVisibility(page, 'visible'); await page.waitForTimeout(300);
    expect(await chrome(page), 'Rev 2.32.769: таббар не чекає шторку').toEqual([1, false, false]);
    await page.waitForTimeout(1200);
    expect(await chrome(page)).toEqual([1, false, false]);
  } finally { await ctx.close(); }
});

test('760: blur, 100 мс, hidden — таббар видно весь час', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await blurredReturn(browser, 100);
  try {
    await page.waitForTimeout(200);
    expect(await chrome(page)).toEqual([1, false, false]);
    await setVisibility(page, 'visible'); await page.waitForTimeout(1500);
    expect(await chrome(page)).toEqual([1, false, false]);
  } finally { await ctx.close(); }
});

test('760: дотик у затримці — клас не лишається, через 1200 мс таббар видно', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await blurredReturn(browser, 0);
  try {
    await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    const p = await centre(page, '#card-debt-drawer .drawer-head h2'); await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(1500);
    expect(await chrome(page)).toEqual([1, false, false]);
  } finally { await ctx.close(); }
});

// ---------- 761: підпис порожнього поля після повернення ----------
async function ochOnly(browser){
  const { ctx, page } = await boot(browser);
  await page.evaluate(() => {
    window.__kbNoAuto = true; window.__vv = { h: null }; const H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } });
    switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0);
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('#idd-term').focus({ preventScroll: true })); await page.waitForTimeout(250);
  await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(900);
  return { ctx, page };
}
for (const kind of ['card', 'och']) {
  for (const [when, ms] of [['у паузі', 0], ['у затримці', 200]]) {
    test('761: ' + kind + ', дотик по сусідньому полю ' + when + ' — підпис попереднього порожнього по центру; той самий — угорі', async ({ browser }) => {
      test.setTimeout(90000);
      const h = kind === 'card' ? await sheetPage(browser, true) : await ochOnly(browser);
      const { ctx, page } = h;
      try {
        const ids = await page.evaluate(() => {
          localStorage.setItem('budget-kb-return-soft', '1');
          const a = document.activeElement; a.value = ''; a.dispatchEvent(new Event('input', { bubbles: true }));
          const d = a.closest('.drawer');
          const b = Array.from(d.querySelectorAll('.ff input[id]')).find((x) => { const r = x.getBoundingClientRect(); return x !== a && x.type === 'text' && !x.readOnly && x.id !== 'idd-balance' && r.height > 0 && r.top > 60 && r.bottom < 500; });
          return [a.id, b && b.id];
        });
        expect(ids[1], 'сусіднє поле').toBeTruthy();
        const small = (id) => page.evaluate((i) => !document.getElementById(i).closest('.ff').classList.contains('e'), id);
        await setVisibility(page, 'hidden');
        await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
        await setVisibility(page, 'visible'); await page.waitForTimeout(ms || 40);
        let p = await centre(page, '#' + ids[1]); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(700);
        expect(await page.evaluate(() => document.activeElement.id)).toBe(ids[1]);
        expect(await small(ids[0]), 'попереднє порожнє — по центру').toBe(false);
        expect(await small(ids[1])).toBe(true);
      } finally { await ctx.close(); }
    });
  }
}

// ---------- 764: застрягла шторка ----------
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

for (const by of ['stale', 'full']) {
  test('764: ' + by + ' vv після focus — через 600 мс blur і м\'яке опускання, сума на місці, дотик відкриває поле', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await stuck(browser);
    try {
      await winEvent(page, 'blur'); await page.waitForTimeout(500);
      if (by === 'full') await page.evaluate(() => { window.__vv.h = null; });
      await winEvent(page, 'focus'); await page.waitForTimeout(400);
      if (by === 'stale') expect(Math.abs((await top(page)) - before.rects[0][1]), 'до терміну стоїть').toBeLessThanOrEqual(1); // на повну vv реагує й наявна геометрія
      await page.waitForTimeout(1100);
      expect(await stuckLog(page)).toEqual(['stuck-lower:' + by]);
      const down = await snap(page);
      expect(down.kb).toEqual(['kb-return-wait']); expect(down.value).toBe(before.value); expect(down.open).toBe(false);
      expect(await page.evaluate(() => document.activeElement.tagName)).toBe('BODY');
      await page.evaluate(() => { window.__vv.h = null; window.__focus = 0; document.getElementById('cdd-balance').addEventListener('focus', () => window.__focus++); });
      const p = await centre(page, BOX2); await page.touchscreen.tap(p.x, p.y); await vvSet(page, true);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => [window.__focus, document.activeElement.id])).toEqual([1, 'cdd-balance']);
    } finally { await ctx.close(); }
  });
}

test('764: vv коротшає після focus (клавіатура справжня) і blur 3 с (Центр сповіщень) — нічого не рухається', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await winEvent(page, 'blur'); await page.waitForTimeout(3000);
    expect(Math.abs((await top(page)) - before.rects[0][1])).toBeLessThanOrEqual(1);
    await winEvent(page, 'focus'); await page.waitForTimeout(100); await vvSet(page, true); await page.waitForTimeout(1200);
    expect(await stuckLog(page)).toEqual(['kb-real']);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('cdd-balance');
    expect(Math.abs((await top(page)) - before.rects[0][1])).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

test('764: дотик на 300-й мс скасовує; blur коротший за 300 мс — не стежимо', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await winEvent(page, 'blur'); await page.waitForTimeout(400); await winEvent(page, 'focus'); await page.waitForTimeout(300);
    const p = await centre(page, '#card-debt-drawer .drawer-head h2'); await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(900);
    expect(await stuckLog(page)).toEqual([]);
    await page.evaluate(() => document.getElementById('cdd-balance').focus({ preventScroll: true }));
    await winEvent(page, 'blur'); await page.waitForTimeout(100); await winEvent(page, 'focus'); await page.waitForTimeout(900);
    expect(await stuckLog(page)).toEqual([]);
  } finally { await ctx.close(); }
});

test('764: три виходи поспіль — введена незбережена сума на місці', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page, before } = await stuck(browser);
  try {
    for (let i = 0; i < 3; i++) {
      await setVisibility(page, 'hidden'); await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
      await setVisibility(page, 'visible'); await page.waitForTimeout(1300);
      expect((await snap(page)).value).toBe(before.value);
      const p = await centre(page, BOX2); await page.touchscreen.tap(p.x, p.y); await vvSet(page, true); await page.waitForTimeout(900);
      expect((await snap(page)).value).toBe(before.value);
    }
  } finally { await ctx.close(); }
});

// ---------- 765: таббар змінює прозорість не більше одного разу ----------
const track = (page, ms) => page.evaluate((dur) => { window.__op = []; const b = document.querySelector('nav.tabbar'), t0 = performance.now(); (function tick(){ window.__op.push(Number(getComputedStyle(b).opacity)); if (performance.now() - t0 < dur) requestAnimationFrame(tick); })(); }, ms);
const ops = (page) => page.evaluate(() => window.__op);
const monotonic = (a, dir) => a.every((v, i) => !i || (dir > 0 ? v >= a[i - 1] - 0.001 : v <= a[i - 1] + 0.001));
const barClean = (page) => page.evaluate(() => { const b = document.querySelector('nav.tabbar'); return [b.getAttribute('style'), b.getAnimations().length]; });

for (const [name, gap] of [['із :focus', 0], ['без :focus', 100]]) {
  test('765: знімок ' + name + ' — opacity таббара 1,2 с після visible монотонна', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await blurredReturn(browser, gap);
    try {
      await setVisibility(page, 'visible'); await track(page, 1200); await page.waitForTimeout(1600);
      const a = await ops(page);
      expect(monotonic(a, 1), JSON.stringify(a)).toBe(true);
      expect(a[0]).toBe(gap ? 1 : 0); expect(a[a.length - 1]).toBe(1);
      if (gap) expect(Math.min(...a)).toBe(1);
      expect((await barClean(page))[1]).toBe(0); expect((await barClean(page))[0] || '').not.toContain('transition');
    } finally { await ctx.close(); }
  });
}

test('765: дотик по полю під час руху — згасання з поточної прозорості без стрибка', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await blurredReturn(browser, 0);
  try {
    await setVisibility(page, 'visible'); await page.waitForTimeout(90);
    const mid = await page.evaluate(() => Number(getComputedStyle(document.querySelector('nav.tabbar')).opacity));
    expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(1);
    await track(page, 900);
    await page.evaluate(() => document.getElementById('cdd-balance').focus({ preventScroll: true }));
    await page.waitForTimeout(1200);
    const a = await ops(page), peak = a.indexOf(Math.max(...a));
    expect(monotonic(a.slice(peak), -1), JSON.stringify(a)).toBe(true);
    for (let i = 1; i < a.length; i++) expect(Math.abs(a[i] - a[i - 1]), JSON.stringify(a)).toBeLessThan(0.3);
    expect(a[a.length - 1]).toBe(0);
  } finally { await ctx.close(); }
});

// ---------- 766: сторож А (blur без hidden і focus, повна vv) — числа з MT-1224-0782 ----------
const lowers = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.branch === 'stuck-lower').map((e) => e.by));
const blurFull = (page, gap) => page.evaluate((g) => new Promise((res) => { window.dispatchEvent(new Event('blur')); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); res(); }, g); }), gap);

// ---------- 767: сторож Б (сплеск vv) — числа з MT-1224-0782: 505 → 573 → 505 за 13–46 мс ----------
const spike = (page, ms) => page.evaluate((w) => new Promise((res) => { const set = (d) => { window.__vv.h = window.__H0 - 388 + d; window.visualViewport.dispatchEvent(new Event('resize')); }; set(68); if (w == null) return res(); setTimeout(() => { set(0); res(); }, w); }), ms);

test('773: 505 → 573 → 505 за 27 мс — фокус на місці, шторка нерухома', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await page.waitForTimeout(600); await spike(page, 27); await page.waitForTimeout(1400);
    expect(await lowers(page)).toEqual([]);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('cdd-balance');
    expect(Math.abs((await top(page)) - before.rects[0][1])).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

// ---------- 768: числове поле, висота 573 лишилась ----------
const liftState = (page) => page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), r = document.documentElement.style; return { vars: ['--sheet-lift', '--sheet-max-h', '--kb-v2-pad', '--kb-v2-bar', '--kb-inset'].map((v) => v + '=' + (r.getPropertyValue(v) || d.style.getPropertyValue(v))).join(' '), acts: Math.round(d.querySelector('.cdd-actions').getBoundingClientRect().top), top: Math.round(d.getBoundingClientRect().top) }; });
test('768: vv 505 → 573 без повернення й без дотику — шторка, кнопки й підйом на місці', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await page.waitForTimeout(600); const a = await liftState(page);
    await spike(page, null); await page.waitForTimeout(1500);
    expect(await lowers(page)).toEqual([]);
    expect(await liftState(page)).toEqual(a);
  } finally { await ctx.close(); }
});

// ---------- 769: таббар швидше ----------
test('769: знімок із :focus — opacity 1 не пізніше 250 мс після visible, без повернення', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await blurredReturn(browser, 0);
  try {
    await page.evaluate(() => { window.__op = []; const b = document.querySelector('nav.tabbar'); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); const t0 = performance.now(); document.dispatchEvent(new Event('visibilitychange'));
      (function tick(){ const t = performance.now() - t0; window.__op.push([t, Number(getComputedStyle(b).opacity)]); if (t < 1200) requestAnimationFrame(tick); })(); });
    await page.waitForTimeout(1600);
    const a = await page.evaluate(() => window.__op);
    expect(monotonic(a.map((p) => p[1]), 1), JSON.stringify(a)).toBe(true);
    expect(a.find((p) => p[1] >= 0.999)[0]).toBeLessThanOrEqual(260);
  } finally { await ctx.close(); }
});

// ---------- 770: раннє зняття фокуса ----------
const focused = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
const tapOpens = async (page, before) => {
  await page.evaluate(() => { window.__vv.h = null; window.__focus = 0; document.getElementById('cdd-balance').addEventListener('focus', () => window.__focus++); });
  const p = await centre(page, BOX2); await page.touchscreen.tap(p.x, p.y); await vvSet(page, true); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => [window.__focus, document.activeElement.id])).toEqual([1, 'cdd-balance']);
  expect(Math.abs((await top(page)) - before.rects[0][1])).toBeLessThanOrEqual(1);
  expect((await snap(page)).value).toBe(before.value);
};

test('770: blur + повна vv без hidden — фокус знято одразу, вигляд той самий; потім дотик', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await blurFull(page, 0);
    expect(await focused(page)).toBe('BODY');
    expect(Math.abs((await top(page)) - before.rects[0][1])).toBeLessThanOrEqual(1);
    expect((await snap(page)).kb).toContain('kb-return-wait');
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});

test('770: blur з короткою vv — фокус не знято', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await winEvent(page, 'blur'); await page.waitForTimeout(500);
    expect(await focused(page)).toBe('cdd-balance');
  } finally { await ctx.close(); }
});

// ---------- 771: раннє опускання ----------
const allLow = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && /^(stuck-lower|soft-lower)$/.test(e.branch)).map((e) => e.by || e.branch));
// blur + повна vv, далі за таймерами hidden / visible; верх шторки кадрами
const run771 = (page, hiddenAt, visibleAt) => page.evaluate(([h, v]) => {
  window.__tr = []; const d = document.getElementById('card-debt-drawer'), t0 = performance.now();
  (function tick(){ const t = performance.now() - t0; window.__tr.push([t, d.getBoundingClientRect().top]); if (t < 1800) requestAnimationFrame(tick); })();
  const vis = (x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); };
  // Rev 2.32.779: таймери — від blur (підготовка шарів триває в самому blur, як на пристрої)
  if (h != null) setTimeout(() => vis('hidden'), h);
  if (v != null) setTimeout(() => vis('visible'), v);
  window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize'));
}, [hiddenAt, visibleAt]);
const trace = (page) => page.evaluate(() => window.__tr);
const at = (tr, ms) => tr.reduce((p, c) => (c[0] <= ms ? c : p), tr[0])[1];
const down = (tr) => tr.every((p, i) => !i || p[1] >= tr[i - 1][1] - 0.6);

test('771: без hidden — перший крок ≤ 18 %, на 520-й у спокої й далі не рухається; дотик відкриває', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await run771(page, null, null); await page.waitForTimeout(2100);
    const tr = await trace(page);
    expect(at(tr, 200) - before.rects[0][1], 'Rev 2.32.779: уже рухається ' + JSON.stringify(tr.slice(0, 20))).toBeGreaterThan(1);
    expect(Math.abs(at(tr, 520) - tr[tr.length - 1][1])).toBeLessThanOrEqual(1);
    const first = tr.find((p) => p[1] - before.rects[0][1] > 0.5);
    expect((first[1] - before.rects[0][1]) / (tr[tr.length - 1][1] - before.rects[0][1]), 'перший видимий крок').toBeLessThanOrEqual(0.18);
    expect(tr[tr.length - 1][1]).toBeGreaterThan(before.rects[0][1] + 50);
    expect(down(tr)).toBe(true);
    expect(await allLow(page)).toEqual(['early']);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});

for (const h of [3, 30]) { // Rev 2.32.775: чинний шлях — лише якщо hidden до 50 мс
  test('771: hidden на ' + h + '-й мс, visible через 60 — одне опускання чинним рухом, без раннього', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await stuck(browser);
    try {
      await run771(page, h, h + 60); await page.waitForTimeout(2100);
      expect(await allLow(page)).toEqual(['soft-lower']);
      expect(down(await trace(page))).toBe(true);
      await tapOpens(page, before);
    } finally { await ctx.close(); }
  });
}

test('771: hidden на 150-й мс, visible на 210-й — рух один, без стрибка назад і без другого опускання', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await run771(page, 150, 210); await page.waitForTimeout(2100);
    const tr = await trace(page);
    expect(await allLow(page)).toEqual(['early']);
    expect(down(tr), JSON.stringify(tr)).toBe(true);
    expect(tr[tr.length - 1][1] - at(tr, 160), 'не стрибнула в кінець у hidden').toBeGreaterThan(-1);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});

test('771: hidden на 600-й мс — у hidden шторка вже в спокої; після visible руху немає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await run771(page, 600, 700); await page.waitForTimeout(2100);
    const tr = await trace(page);
    expect(Math.abs(at(tr, 590) - tr[tr.length - 1][1])).toBeLessThanOrEqual(1);
    expect(await allLow(page)).toEqual(['early']);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});

// ---------- 772: window focus не запускає ранній рух ----------
const run772 = (page, steps) => page.evaluate((list) => {
  window.__tr = [];
  const vis = (x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); };
  list.forEach(([ms, what]) => setTimeout(() => { if (what === 'focus') window.dispatchEvent(new Event('focus')); else vis(what); }, ms));
  setTimeout(() => { window.__probe = recBuf.filter((e) => e.type === 'kb-resume' && e.variant === 'return-soft' && /lower/.test(String(e.branch))).length; }, 25);
  window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize'));
}, steps);
const durs = (page) => page.evaluate(() => Array.from(new Set(document.getAnimations().filter((a) => a.effect.target && a.effect.target.id === 'card-debt-drawer' && !a.transitionProperty).map((a) => a.effect.getTiming().duration))));

for (const [name, steps, probe] of [['focus на 10-й, hidden на 30-й, visible на 50-й', [[10, 'focus'], [30, 'hidden'], [50, 'visible']], 320], ['hidden на 30-й, visible на 60-й, focus через 60 мс після visible', [[30, 'hidden'], [60, 'visible'], [120, 'focus']], 320]]) {
  test('772: ' + name + ' — один рух 280 мс, раннього немає', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await stuck(browser);
    try {
      await run772(page, steps); await page.waitForTimeout(probe);
      expect(await durs(page)).toEqual([280]);
      await page.waitForTimeout(1600);
      expect(await allLow(page)).toEqual(['soft-lower']);
      await tapOpens(page, before);
    } finally { await ctx.close(); }
  });
}

test('772: focus на 10-й, hidden немає — опускання за таймером, не раніше', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await run772(page, [[10, 'focus']]); await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.__probe), 'на 25-й мс опускання ще немає').toBe(0);
    await page.waitForTimeout(900);
    expect(await allLow(page)).toEqual(['early']);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});

// ---------- 774: ріст від найменшої висоти ----------
const heights = (page, list) => page.evaluate((l) => new Promise((res) => { let i = 0; const next = () => { const [ms, h] = l[i++]; setTimeout(() => { window.__vv.h = h === 894 ? null : window.__H0 - 388 + (h - 505); window.visualViewport.dispatchEvent(new Event('resize')); if (i < l.length) next(); else res(); }, ms); }; next(); }), list);
// паузи — як у звіті (без очікувань між стрибками: на 2.32.772 захист вимагав 300 мс стабільної висоти)
for (const [name, lead, rest] of [['505→573→505→573 (24 і 30 мс)', [], [[10, 573], [24, 505], [30, 573]]], ['493→505→573 (381 і 51 мс)', [[10, 493], [381, 505]], [[11, 573]]]]) {
  test('774: ' + name + ' — шторка нерухома; далі повна vv — звичайне закриття', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await stuck(browser);
    try {
      await page.waitForTimeout(600);
      if (lead.length) { await heights(page, lead); await page.waitForTimeout(40); }
      const a = await liftState(page);
      await heights(page, rest); await page.waitForTimeout(900);
      expect(await liftState(page)).toEqual(a);
      await page.evaluate(() => document.activeElement.blur()); await heights(page, [[10, 894]]); await page.waitForTimeout(1200);
      expect((await snap(page)).kb.filter((c) => c === 'kb-sheet')).toEqual([]);
    } finally { await ctx.close(); }
  });
}

// ---------- 776: швидше повернення ----------
// visible і (за потреби) повна vv через fullAt мс; верх кадрами від visible
const back = (page, fullAt) => page.evaluate((f) => { window.__tr = []; const d = document.getElementById('card-debt-drawer'); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); const t0 = performance.now(); document.dispatchEvent(new Event('visibilitychange'));
  (function tick(){ const t = performance.now() - t0; window.__tr.push([t, d.getBoundingClientRect().top]); if (t < 1300) requestAnimationFrame(tick); })();
  if (f != null) setTimeout(() => { window.__full = performance.now() - t0; window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, f); }, fullAt);
async function hiddenShort(browser, full){
  const h = await stuck(browser);
  await setVisibility(h.page, 'hidden');
  if (full) await h.page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  return h;
}
const started = (tr) => tr.find((p) => Math.abs(p[1] - tr[0][1]) > 1)[0];
const rested = (tr) => tr.find((p) => Math.abs(p[1] - tr[tr.length - 1][1]) <= 1)[0];

for (const [name, full, fullAt] of [['повна vv', true, null], ['vv 505, 894 через 110 мс', false, 110], ['vv 505 без змін', false, null]]) {
  test('776: visible, ' + name + ' — один рух вчасно', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await hiddenShort(browser, full);
    try {
      await back(page, fullAt); await page.waitForTimeout(1600);
      const tr = await trace(page), start = started(tr), info = JSON.stringify([start, rested(tr)]);
      expect(down(tr), JSON.stringify(tr)).toBe(true);
      expect(await allLow(page)).toEqual(['soft-lower']);
      if (full) { expect(start, info).toBeGreaterThanOrEqual(150); expect(start, info).toBeLessThanOrEqual(280); expect(rested(tr), info).toBeLessThanOrEqual(540); }
      else if (fullAt) { const f = await page.evaluate(() => window.__full); expect(start, info).toBeGreaterThanOrEqual(f); expect(start - f, info).toBeLessThanOrEqual(100); }
      else expect(start, info).toBeGreaterThanOrEqual(300);
      await tapOpens(page, before);
    } finally { await ctx.close(); }
  });
}

// ---------- 777: дотик по полю у фокусі повертає клавіатуру ----------
test('777: click по полю у фокусі через 2 с — обмін фокуса, шторка, таббар і сума на місці; дотик одразу після — без обміну', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await page.evaluate(() => { const i = document.getElementById('cdd-balance'), f = i.focus.bind(i); window.__re = 0; i.focus = (o) => { window.__re++; f(o); }; });
    const tap = async () => { const p = await centre(page, BOX2); await page.touchscreen.tap(p.x, p.y); };
    const refocus = () => page.evaluate(() => recBuf.filter((e) => e.branch === 'refocus').length);
    await page.waitForTimeout(2000);
    await page.evaluate(() => { window.__op = []; const b = document.querySelector('nav.tabbar'), t0 = performance.now(); (function tick(){ window.__op.push(Number(getComputedStyle(b).opacity)); if (performance.now() - t0 < 900) requestAnimationFrame(tick); })(); });
    await tap(); await page.waitForTimeout(950);
    expect(await refocus()).toBe(1);
    expect(await page.evaluate(() => [window.__re >= 1, document.activeElement.id, document.activeElement.selectionStart === document.activeElement.value.length])).toEqual([true, 'cdd-balance', true]);
    expect(Math.max(...(await ops(page)))).toBe(0);
    const now = await snap(page);
    expect(Math.abs(now.rects[0][1] - before.rects[0][1])).toBeLessThanOrEqual(1); expect(now.value).toBe(before.value);
    await tap(); await page.waitForTimeout(500);
    expect(await refocus()).toBe(1);
  } finally { await ctx.close(); }
});

// ---------- 778: смужка зі сплеском лікується обміном фокуса ----------
const refocusLog = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.branch === 'refocus').map((e) => e.by));
test('778: 505 → 573 → 505 — один обмін, шторка, курсор і сума на місці', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await stuck(browser);
  try {
    await page.evaluate(() => document.getElementById('cdd-balance').setSelectionRange(1, 1));
    await page.waitForTimeout(600); await spike(page, 27); await page.waitForTimeout(100); await spike(page, 27); await page.waitForTimeout(900);
    expect(await refocusLog(page)).toEqual(['auto']);
    expect(await page.evaluate(() => [document.activeElement.id, document.activeElement.selectionStart])).toEqual(['cdd-balance', 1]);
    const now = await snap(page);
    expect(Math.abs(now.rects[0][1] - before.rects[0][1])).toBeLessThanOrEqual(1); expect(now.value).toBe(before.value);
  } finally { await ctx.close(); }
});
test('778: дотик перед сплеском або повернення за 400 мс — обміну немає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await stuck(browser);
  try {
    await page.waitForTimeout(600);
    await page.evaluate(() => document.getElementById('card-debt-drawer').dispatchEvent(new Event('touchstart', { bubbles: true })));
    await page.waitForTimeout(200); await spike(page, 27); await page.waitForTimeout(700);
    await spike(page, 400); await page.waitForTimeout(700);
    expect(await refocusLog(page)).toEqual([]);
  } finally { await ctx.close(); }
});

// ---------- 780: режим «клавіатура лишається» (фокус на виході не знімається) ----------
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
const flat = (tr, y) => tr.every((p) => Math.abs(p[1] - y) <= 1);
const home = [[0, 'blur'], [5, 'hidden'], [10, 'full'], [100, 'visible'], [100, 'focus']];

for (const [name, steps, keep, ref] of [
  ['iOS сама повернула клавіатуру за 150 мс — обміну немає', home.concat([[250, 'short']]), ['keep-native'], []],
  ['повна vv 600 мс, клавіатура після обміну — один обмін', home.concat([[850, 'short']]), ['keep-ok'], ['keep']],
  ['blur → focus за 77 мс, далі hidden → visible — одна послідовність', [[0, 'blur'], [77, 'focus'], [150, 'hidden'], [160, 'full'], [300, 'visible'], [300, 'focus'], [400, 'short']], ['keep-native'], []],
]) {
  test('780: ' + name + '; шторка нерухома, сума на місці', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await keepBoot(browser);
    try {
      await run780(page, steps); await page.waitForTimeout(1900);
      expect(await keepLog(page)).toEqual(keep);
      expect(await refocusLog(page)).toEqual(ref);
      expect(await allLow(page)).toEqual([]);
      const tr = await trace(page);
      expect(flat(tr, before.rects[0][1]), JSON.stringify(tr)).toBe(true);
      expect(await page.evaluate(() => [document.activeElement.id, document.getElementById('cdd-balance').value])).toEqual(['cdd-balance', before.value]);
    } finally { await ctx.close(); }
  });
}
for (const [name, steps] of [
  ['клавіатура не повернулась — один обмін і одне м\'яке опускання', home],
  ['vv 505 на visible, 894 через 100 мс — їй не вірять: обмін, потім опускання', [[0, 'blur'], [5, 'hidden'], [100, 'visible'], [100, 'focus'], [200, 'full']]],
]) {
  test('780: ' + name + '; дотик відкриває поле', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await keepBoot(browser);
    try {
      await run780(page, steps); await page.waitForTimeout(2100);
      expect(await keepLog(page)).toEqual(['keep-miss']);
      expect(await refocusLog(page)).toEqual(['keep']);
      expect(await allLow(page)).toEqual(['keep-miss']);
      await tapOpens(page, before);
    } finally { await ctx.close(); }
  });
}
test('780: blur і повна vv без hidden та focus — одне раннє опускання', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await keepBoot(browser);
  try {
    await run780(page, [[0, 'blur'], [10, 'full']]); await page.waitForTimeout(1500);
    expect(await keepLog(page)).toEqual(['exit-y-lost']); // Rev 2.32.796: стан Y чекає hidden чи focus 200 мс (було keep-lost за 50)
    expect(await allLow(page)).toEqual(['exit-y-lost']);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});
test('780: понад 60 с поза застосунком — м\'яке опускання без обміну', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser);
  try {
    await run780(page, [[0, 'blur'], [5, 'hidden'], [10, 'full'], [50, 'late'], [100, 'visible'], [100, 'focus']]); await page.waitForTimeout(1500);
    expect(await keepLog(page)).toEqual(['keep-long']);
    expect(await refocusLog(page)).toEqual([]);
    expect(await allLow(page)).toEqual(['keep-long']);
  } finally { await ctx.close(); }
});
test('780: дотик по шторці через 100 мс після visible — автоматика скасована', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser);
  try {
    await run780(page, home.concat([[200, 'touch']])); await page.waitForTimeout(1500);
    expect(await keepLog(page)).toEqual(['keep-touch']);
    expect(await refocusLog(page)).toEqual([]);
    expect(await allLow(page)).toEqual([]);
  } finally { await ctx.close(); }
});
test('784: iOS сама зняла фокус у фоні — опускання без обміну одразу, дотик відкриває', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await keepBoot(browser);
  try {
    await run780(page, [[0, 'blur'], [5, 'hidden'], [20, 'ios-blur'], [30, 'full'], [200, 'visible'], [200, 'focus']]); await page.waitForTimeout(2100);
    const tr = await trace(page), at = tr.find((q) => Math.abs(q[1] - before.rects[0][1]) > 1)[0] - 200;
    expect(at, 'перший видимий піксель (старт анімації ≈ 316: 250 + 66)').toBeLessThanOrEqual(400);
    expect(await refocusLog(page), 'без обміну').toEqual([]);
    expect(await keepLog(page)).toEqual(['keep-miss']);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});

// ---------- 781–785: RETURN-KEEP-3 ----------
// клавіатурний модуль усередині initApp: «зіпсовану» базу висоти підставляє копія сторінки, яку віддає тест
const k3Patch = (html) => html.replace('return kbSessionBase || kbMeasureBase();', 'return window.__base || kbSessionBase || kbMeasureBase();');
const k3Boot = async (browser) => { const h = await keepBoot(browser, k3Patch); await h.page.evaluate(() => { window.visualViewport.dispatchEvent(new Event('resize')); document.getElementById('cdd-balance').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true })); }); await h.page.waitForTimeout(900); h.before = await snap(h.page); await h.page.evaluate(() => { recBuf.length = 0; }); return h; };
const k3Run = (page, steps) => page.evaluate((list) => {
  window.__tr = []; window.__modes = []; const d = document.getElementById('card-debt-drawer'), f = document.getElementById('cdd-balance'), t0 = performance.now();
  window.__f0 = f.getAttribute('inputmode'); window.__waitAt = null;
  new MutationObserver(() => { if (window.__waitAt === null && document.documentElement.classList.contains('kb-return-wait')) window.__waitAt = performance.now() - t0; }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => window.__modes.push([performance.now() - t0, f.getAttribute('inputmode')])).observe(f, { attributes: true, attributeFilter: ['inputmode'] });
  (function tick(){ const t = performance.now() - t0; window.__tr.push([t, d.getBoundingClientRect().top]); if (t < 1800) requestAnimationFrame(tick); })();
  const vis = (x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); };
  list.forEach(([ms, what]) => setTimeout(() => {
    if (what === 'blur' || what === 'focus') window.dispatchEvent(new Event(what));
    else if (what === 'full' || typeof what === 'number') { window.__vv.h = what === 'full' ? null : window.__H0 - 388 + what; window.visualViewport.dispatchEvent(new Event('resize')); } // число — відступ від висоти з клавіатурою (на iPhone 505, +1 = 506)
    else if (what === 'baseK') window.__base = window.__H0 - 388;
    else if (what === 'ios-blur') document.activeElement.blur();
    else vis(what);
  }, ms));
}, steps);
const k3Refocus = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.branch === 'refocus').map((e) => e.by));
const k3Keep = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && e.variant === 'return-keep').map((e) => e.branch + (e.by ? ':' + e.by : '')));
const k3Value = (page) => page.evaluate(() => [document.activeElement.id, document.getElementById('cdd-balance').value]);
const k3Still = async (page, before) => { const tr = await trace(page); expect(flat(tr, before.rects[0][1]), JSON.stringify(tr.filter((_, i) => i % 6 === 0))).toBe(true); expect(await k3Value(page)).toEqual(['cdd-balance', before.value]); };
const k3Moved = (tr, y) => { const p = tr.find((q) => Math.abs(q[1] - y) > 1); return p ? Math.round(p[0]) : null; };

test('781: vv 505 при повній «базі» 505 — клавіатура є (keep-native), обміну немає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, [[0, 'blur'], [5, 'hidden'], [10, 'full'], [20, 'baseK'], [100, 'visible'], [100, 'focus'], [150, 0]]); await page.waitForTimeout(1500);
    expect(await k3Keep(page)).toEqual(['keep-native']);
    expect(await k3Refocus(page)).toEqual([]);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
const k3Home = [[0, 'blur'], [5, 'hidden'], [10, 'full'], [100, 'visible'], [100, 'focus']];
test('788: vv стоїть на 506 — без обміну: рух до 230 мс після появи, один; далі дотик відкриває', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, k3Home.concat([[200, 1]])); await page.waitForTimeout(1600);
    expect(await k3Refocus(page)).toEqual([]);
    expect(await k3Keep(page)).toEqual(['keep-miss:stripe']);
    const tr = await trace(page), y = before.rects[0][1];
    const wait = await page.evaluate(() => window.__waitAt);
    expect(wait + 100 - 200, 'старт анімації після появи 506 (80 + робота ≈ 60 + затримка 100)').toBeLessThanOrEqual(260);
    expect(k3Moved(tr, y) - wait, 'затримка після важкої роботи').toBeGreaterThanOrEqual(100);
    for (let i = 1; i < tr.length; i++) expect(tr[i][1], 'один рух').toBeGreaterThanOrEqual(tr[i - 1][1] - 1);
    expect(await page.evaluate(() => document.activeElement.id === 'cdd-balance')).toBe(false);
    await page.evaluate(() => { window.__vv.h = null; });
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});
for (const [name, boot_, steps] of [
  ['506 → 505 за 48 мс', k3Boot, k3Home.concat([[200, 1], [248, 0]])],
  ['висоту 505 ще не бачили', (b) => keepBoot(b, k3Patch), k3Home.concat([[200, -1]])],
]) {
  test('782: ' + name + ' — обміну немає', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await boot_(browser);
    try {
      await k3Run(page, steps); await page.waitForTimeout(1500);
      expect(await k3Refocus(page)).toEqual([]);
      expect(await k3Keep(page)).toEqual(['keep-native']);
    } finally { await ctx.close(); }
  });
}
const k3Blink = k3Home.concat([[155, 'blur'], [174, 'focus']]);
const k3Mode = (page) => page.evaluate(() => ({ seen: window.__modes.length, now: document.getElementById('cdd-balance').getAttribute('inputmode'), f0: window.__f0 }));
for (const [name, steps] of [
  ['blur 55 мс і focus 74 мс після visible — рух починається між 160 і 230 мс', k3Blink],
  ['blur без focus — те саме опускання, один раз', k3Home.concat([[155, 'blur']])],
]) {
  test('786: ' + name + '; обміну немає, далі дотик відкриває', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page, before } = await k3Boot(browser);
    try {
      await k3Run(page, steps); await page.waitForTimeout(1600);
      expect(await k3Refocus(page)).toEqual([]);
      expect(await k3Keep(page)).toEqual(['keep-miss:blink']);
      expect((await k3Mode(page)).seen, 'inputmode не чіпаємо').toBe(0);
      const tr = await trace(page), y = before.rects[0][1], at = k3Moved(tr, y) - 100;
      for (let i = 1; i < tr.length; i++) expect(tr[i][1], 'один рух').toBeGreaterThanOrEqual(tr[i - 1][1] - 1);
      if (steps === k3Blink) {
        const end2 = tr[tr.length - 1][1], p = tr.find((q) => q[1] > y + 1);
        expect((p[1] - y) / (end2 - y), 'перший видимий крок').toBeLessThanOrEqual(0.18);
        const wait = await page.evaluate(() => window.__waitAt);
        expect(k3Moved(tr, y) - wait, 'затримка після важкої роботи — не менше 100').toBeGreaterThanOrEqual(100);
        expect(at).toBeGreaterThanOrEqual(160); expect(at).toBeLessThanOrEqual(260);
        const end = tr[tr.length - 1][1], rest = tr.find((q) => Math.abs(q[1] - end) <= 1 && q[1] > y + 1)[0] - 100;
        expect(rest, 'спокій').toBeLessThanOrEqual(520);
      }
      await page.evaluate(() => { window.__vv.h = null; });
      await tapOpens(page, before);
    } finally { await ctx.close(); }
  });
}
test('789: мигання, потім hidden до старту — анімацію скасовано, наступне повернення звичайне', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, k3Blink.concat([[215, 'hidden']])); await page.waitForTimeout(320);
    const away = await snap(page);
    expect(away.anims, 'анімацій немає').toBe(0); expect(away.value).toBe(before.value);
    await page.evaluate(() => { recBuf.length = 0; });
    await k3Run(page, [[50, 'visible'], [50, 'focus']]); await page.waitForTimeout(900);
    const back = await snap(page);
    expect(back.kb).toEqual(['kb-return-wait']); expect(back.rects[0][1]).toBeGreaterThan(before.rects[0][1] + 50);
    expect(await k3Keep(page)).toEqual([]); expect(await k3Refocus(page)).toEqual([]);
    await page.evaluate(() => { window.__vv.h = null; });
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});
const k3Point = (page, sel) => centre(page, sel);
test('785: «Зберегти» під час очікування — зберігає один раз', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await k3Boot(browser);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  try {
    const p = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('#card-debt-drawer button')).find((x) => x.textContent.trim() === 'Зберегти'); window.__saves = 0; b.addEventListener('click', () => window.__saves++); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await k3Run(page, k3Home); await page.waitForTimeout(250);
    await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(1500);
    expect(await page.evaluate(() => [window.__saves, document.getElementById('card-debt-drawer').classList.contains('open')])).toEqual([1, false]);
    expect(await k3Keep(page)).toEqual(['keep-touch']);
    expect(errors).toEqual([]);
  } finally { await ctx.close(); }
});
test('785: дотик у шторці не по полю під час очікування — шторка опускається після дотику, сума на місці', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    const p = await page.evaluate(() => { const r = document.getElementById('card-debt-drawer').getBoundingClientRect(); return { x: r.left + 40, y: r.top + 50 }; });
    expect(await page.evaluate((q) => { const e = document.elementFromPoint(q.x, q.y); return !!e && !!e.closest('#card-debt-drawer') && !e.closest('.ff, button'); }, p), 'точка в шапці шторки').toBe(true);
    await k3Run(page, k3Home); await page.waitForTimeout(250);
    await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(1500);
    expect(await k3Keep(page)).toEqual(['keep-touch']);
    expect(await top(page)).toBeGreaterThan(before.rects[0][1] + 50);
    expect(await page.evaluate(() => [document.activeElement.id === 'cdd-balance', document.documentElement.classList.contains('kb-return-wait')]), 'шторка внизу, поле без фокуса').toEqual([false, true]);
    expect(await page.evaluate(() => [document.getElementById('cdd-balance').value, document.getElementById('card-debt-drawer').classList.contains('open')])).toEqual([before.value, true]);
  } finally { await ctx.close(); }
});
test('785: дотик по полю у фокусі без клавіатури під час очікування — обмін у тому самому click', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await k3Boot(browser);
  try {
    const p = await centre(page, BOX2);
    await page.evaluate(() => { window.__vv.h = null; });
    await k3Run(page, k3Home); await page.waitForTimeout(250);
    await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(600);
    expect(await k3Refocus(page)).toEqual(['tap']);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('cdd-balance');
  } finally { await ctx.close(); }
});
test('790: клавіатура повернулась на 450-й мс — шторка нерухома, обміну немає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, k3Home.concat([[550, 0]])); await page.waitForTimeout(1500);
    expect(await k3Refocus(page)).toEqual([]);
    expect(await k3Keep(page)).toEqual(['keep-native']);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
test('791: чисте сховище — режим діє; «0» — ні; повторне увімкнення працює; старі перемикачі приховано', async ({ browser }) => {
  const { ctx, page } = await boot(browser);
  try {
    const state = () => page.evaluate(() => { renderKbSoftSwitch(); const hid = (id) => document.getElementById(id).closest('.chk-row').classList.contains('hidden'); return [kbStayOn(), document.getElementById('kbstay-btn').getAttribute('aria-checked'), hid('kbsoft-btn'), hid('kbret-btn'), localStorage.getItem('budget-kb-return-keep')]; });
    expect(await state()).toEqual([true, 'true', true, true, null]);
    await page.evaluate(() => toggleKbStay());
    expect(await state()).toEqual([false, 'false', false, false, '0']);
    await page.evaluate(() => toggleKbStay());
    expect(await state()).toEqual([true, 'true', true, true, '1']);
  } finally { await ctx.close(); }
});
for (const [name, opts] of [['iPad', devices['iPad (gen 7)']], ['iPhone в альбомній орієнтації', devices['iPhone 14 landscape']]]) {
  test('791: ' + name + ' — режим не діє', async ({ browser }) => {
    const ctx = await browser.newContext({ ...opts, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
    try {
      const page = await ctx.newPage(); await page.goto('/index.html?fixture=typical');
      await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && document.querySelector('.tabbar-glass'));
      expect(await page.evaluate(() => [localStorage.getItem('budget-kb-return-keep'), kbStayOn()])).toEqual([null, false]);
    } finally { await ctx.close(); }
  });
}
// RETURN-HOTFIX: висота клавіатури залежить від поля («Назва» 506, числові 505) — кожне поле порівнюється лише зі своєю; поза поверненням за висотою не опускаємо.
const hfFocus = (page, id, off) => page.evaluate(([i, o]) => { const f = document.getElementById(i); f.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true })); f.focus({ preventScroll: true }); window.__vv.h = window.__H0 - 388 + o; window.visualViewport.dispatchEvent(new Event('resize')); } /* спершу дотик, потім клавіатура */, [id, off]);
const hfLows = (page) => page.evaluate(() => recBuf.filter((e) => (e.type === 'kb-resume' && /^(stuck-lower|soft-lower|keep-miss|keep-lost)$/.test(e.branch))).map((e) => e.branch + ':' + e.by));
const hfOpen = async (page, kind) => {
  if (kind === 'och') await page.evaluate(() => { document.querySelector('#card-debt-drawer .cdd-actions button').click(); });
  await page.waitForTimeout(700);
  await page.evaluate((k) => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); if (k === 'och') { switchAccountingTab('installments'); openInstallmentEditor(0); } else openCardDebtEditor(0); }, kind);
  await page.waitForTimeout(900);
  await page.evaluate((k) => { if (k === 'och') iddToggleFold('idd-contract-btn'); else cddToggleCard(); }, kind);
  await page.waitForTimeout(600);
  await page.evaluate(() => { recBuf.length = 0; });
};
const HF = { och: ['iddfielda1', ['idd-initial', 'idd-term', 'idd-pay']], card: ['cddfielda1', ['cdd-balance', 'cdd-minpay', 'cdd-limit', 'cdd-payday']] };
const hfStep = async (page, id, off) => { await hfFocus(page, id, off); await page.waitForTimeout(1000); expect([await page.evaluate(() => document.activeElement.id), await hfLows(page)], 'поле ' + id).toEqual([id, []]); };
for (const [kind, label] of [['och', 'ОЧ'], ['card', 'картка']]) {
  for (const [name, order] of [['«Назва» → кожне числове', (n, nums) => [n, ...nums]], ['число → «Назва» → число', (n, nums) => [nums[0], n, ...nums]]]) {
    test('792: ' + label + ', ' + name + ' — фокус і підйом лишаються, опускань 0', async ({ browser }) => {
      test.setTimeout(60000);
      const { ctx, page } = await keepBoot(browser);
      try {
        await hfOpen(page, kind);
        const [n, nums] = HF[kind];
        for (const id of order(n, nums)) await hfStep(page, id, id === n ? 1 : 0);
      } finally { await ctx.close(); }
    });
  }
  test('792: ' + label + ', клавіатуру закривали між полями, шторку відкрито повторно — опускань 0', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await keepBoot(browser);
    try {
      await hfOpen(page, kind);
      const [n, nums] = HF[kind];
      await hfStep(page, n, 1);
      await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(700);
      await hfStep(page, nums[0], 0);
      await page.evaluate((k) => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); requestCloseSheet(k === 'och' ? 'installment-drawer' : 'card-debt-drawer', 'cancel'); }, kind);
      await page.waitForTimeout(900);
      await page.evaluate((k) => { if (k === 'och') openInstallmentEditor(0); else openCardDebtEditor(0); }, kind); await page.waitForTimeout(900);
      await page.evaluate((k) => { const b = document.getElementById(k === 'och' ? 'idd-contract-btn' : 'cdd-cardrow'); if (b.getAttribute('aria-expanded') !== 'true') b.click(); }, kind); await page.waitForTimeout(600);
      await page.evaluate(() => { recBuf.length = 0; });
      for (const id of [n, ...nums]) await hfStep(page, id, id === n ? 1 : 0);
    } finally { await ctx.close(); }
  });
}
// Заборона перевіряється окремо: копія сторінки зі старим правилом «смужки» поза поверненням — без виходу й сплеску опускання все одно не відбувається.
const oldStripe = (h) => h.replace('!kbStay || kbStay.phase !== \'wait\') return null;\n  const f = kbStay.field;', '(kbStay && kbStay.phase !== \'wait\')) return null;\n  const f = kbStay ? kbStay.field : kbSignField();').replace('    kbStay.by = \'stripe\'; kbStayLower(\'keep-miss\', true);\n', '    if(kbStay){ kbStay.by = \'stripe\'; kbStayLower(\'keep-miss\', true); return; }\n    kbSignLower(\'stripe\');\n');
test('793: правило «смужки» поза поверненням після дотику без виходу — заборонено, записано auto-lower-denied', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser, oldStripe);
  try {
    await hfOpen(page, 'card');
    await hfStep(page, 'cdd-balance', 1);
    await hfFocus(page, 'cdd-balance', 0); await page.waitForTimeout(600);
    expect(await page.evaluate(() => recBuf.filter((e) => e.type === 'auto-lower-denied').map((e) => e.by))).toEqual(['stripe']);
    expect([await page.evaluate(() => document.activeElement.id), await hfLows(page)]).toEqual(['cdd-balance', []]);
  } finally { await ctx.close(); }
});
// RETURN-HOTFIX 3: швидке повернення не дає подій — єдиний слід сплеск vv. Висоти відносні: 0 — з клавіатурою (iPhone 505), +68 — 573, −10 — 495.
const spikeAt = (t) => [[t, 68], [t + 30, 0]];
const answer = (t) => [[t + 150, 68], [t + 1000, 0]]; // клавіатура відповіла на обмін (на iPhone 77–153 мс), згодом знову 505
test('794: три сплески з паузою 3 с без blur і hidden — три обміни, шторка нерухома, сума на місці', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, [1000, 4000, 7000].flatMap((t) => spikeAt(t).concat(answer(t)))); await page.waitForTimeout(8600);
    expect(await k3Refocus(page)).toEqual(['auto', 'auto', 'auto']);
    expect(await k3Keep(page)).toEqual([]);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
test('794: «Назва» 506 → 574 → 506 — один обмін; vv 574 шторку не рухає', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser);
  try {
    await hfOpen(page, 'card');
    await hfStep(page, 'cddfielda1', 1);
    await page.evaluate(() => { document.getElementById('cddfielda1').value = 'Тест'; });
    const top0 = await page.evaluate(() => document.getElementById('card-debt-drawer').getBoundingClientRect().top);
    await heights(page, [[0, 574], [30, 506], [120, 574]]); await page.waitForTimeout(1200);
    expect(await k3Refocus(page)).toEqual(['auto']);
    expect(await page.evaluate(() => [document.activeElement.id, document.activeElement.value])).toEqual(['cddfielda1', 'Тест']);
    expect(Math.abs(await page.evaluate(() => document.getElementById('card-debt-drawer').getBoundingClientRect().top) - top0)).toBeLessThanOrEqual(1);
    expect(await hfLows(page)).toEqual([]);
  } finally { await ctx.close(); }
});
const swapLog = (page) => page.evaluate(() => recBuf.filter((e) => e.type === 'kb-resume' && /^swap-/.test(e.branch)).map((e) => e.branch));
test('795: сплеск → обмін → vv не змінилась — фокус на місці, шторка нерухома, опускань 0', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, spikeAt(600)); await page.waitForTimeout(2000);
    expect(await k3Refocus(page)).toEqual(['auto']);
    expect(await k3Keep(page)).toEqual([]);
    expect(await hfLows(page)).toEqual([]);
    expect(await swapLog(page)).toEqual(['swap-quiet']);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
test('795: ОЧ «Назва», сплеск → обмін → vv не змінилась — фокус на місці, шторка нерухома, опускань 0', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser);
  try {
    await hfOpen(page, 'och');
    await hfStep(page, 'iddfielda1', 1);
    await page.evaluate(() => { document.getElementById('iddfielda1').value = 'Тест'; });
    const top = () => page.evaluate(() => document.getElementById('installment-drawer').getBoundingClientRect().top);
    const top0 = await top();
    await heights(page, [[0, 574], [30, 506]]); await page.waitForTimeout(1500);
    expect(await k3Refocus(page)).toEqual(['auto']);
    expect(await page.evaluate(() => [document.activeElement.id, document.activeElement.value])).toEqual(['iddfielda1', 'Тест']);
    expect(Math.abs((await top()) - top0)).toBeLessThanOrEqual(1);
    expect(await hfLows(page)).toEqual([]);
    expect(await swapLog(page)).toEqual(['swap-quiet']);
  } finally { await ctx.close(); }
});
test('794: дотик під час очікування скасовує обмін і опускання', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, spikeAt(600)); await page.waitForTimeout(800); // обмін уже був, чекаємо відповіді
    await page.evaluate(() => document.getElementById('cdd-balance').dispatchEvent(new Event('touchstart', { bubbles: true })));
    await page.waitForTimeout(1200);
    expect(await k3Keep(page)).toEqual([]);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
test('794: провал 505 → 495 → 505 без дотику (Центр сповіщень) — обмін', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, [[600, -10], [700, 0], [850, 68]]); await page.waitForTimeout(1800);
    expect(await k3Refocus(page)).toEqual(['auto']);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});

// ---------- 796–797: RETURN-EXIT, стан виходу Y (iOS ховає клавіатуру ще під час виходу) ----------
const look = (page) => page.evaluate(() => [document.activeElement.id, Math.round(document.getElementById('card-debt-drawer').getBoundingClientRect().top), Number(getComputedStyle(document.querySelector('nav.tabbar')).opacity), getComputedStyle(document.activeElement.closest('.ff') || document.body).boxShadow]);
test('796: Y — blur, повна vv за 30 мс, hidden 100 мс: фокус, шторка, таббар і рамка незмінні', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await k3Boot(browser);
  try {
    const l0 = await look(page);
    await k3Run(page, [[0, 'blur'], [30, 'full'], [100, 'hidden']]); await page.waitForTimeout(900);
    expect(await look(page)).toEqual(l0);
    expect(await k3Keep(page)).toEqual([]);
    expect(await allLow(page)).toEqual([]);
  } finally { await ctx.close(); }
});
test('796: Y — blur, повна vv і 200 мс тиші: одне раннє опускання, дотик відкриває', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, [[0, 'blur'], [30, 'full']]); await page.waitForTimeout(1500);
    expect(await k3Keep(page)).toEqual(['exit-y-lost']);
    const tr = await trace(page);
    expect(k3Moved(tr, before.rects[0][1]), 'не раніше 200 + 100 мс').toBeGreaterThanOrEqual(280);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});
const yBack = [[0, 'blur'], [30, 'full'], [100, 'hidden'], [1100, 'visible'], [1150, 'focus']];
const firstMove = async (page, y) => k3Moved(await trace(page), y);
test('797: Y — повернення: один обмін, vv 505 за 130 мс, шторка весь час нерухома', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, yBack.concat([[1230, 0]])); await page.waitForTimeout(2000);
    expect(await k3Refocus(page)).toEqual(['keep']);
    expect(await k3Keep(page)).toEqual(['exit-y-ok']);
    expect(await allLow(page)).toEqual([]);
    await k3Still(page, before);
    const ms = await page.evaluate(() => recBuf.find((e) => e.branch === 'exit-y-ok').kbShownMs);
    expect(ms).toBeGreaterThan(60); expect(ms).toBeLessThan(250);
  } finally { await ctx.close(); }
});
test('797: Y — vv не змінилась: шторка внизу до 750 мс після visible', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, yBack); await page.waitForTimeout(2200);
    expect(await k3Refocus(page)).toEqual(['keep']);
    expect(await k3Keep(page)).toEqual(['exit-y-miss']);
    const tr = await trace(page), end = tr[tr.length - 1][1], rested = tr.find((q) => Math.abs(q[1] - end) <= 1)[0];
    expect(end, 'висока шторка опускається приблизно на 65').toBeGreaterThan(before.rects[0][1] + 40);
    expect(rested, 'у спокої після visible').toBeLessThanOrEqual(1100 + 750);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});
test('797: Y — пачка focus, blur, hidden, focus, focus, visible за 15 мс: рівно один обмін', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, [[0, 'blur'], [30, 'full'], [100, 'hidden'], [1000, 'focus'], [1002, 'blur'], [1004, 'hidden'], [1008, 'focus'], [1012, 'focus'], [1015, 'visible'], [1150, 0]]); await page.waitForTimeout(2000);
    expect(await k3Refocus(page)).toEqual(['keep']);
    expect(await k3Keep(page)).toEqual(['exit-y-ok']);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
test('797: Y — focus без hidden: це повернення, один обмін', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await k3Run(page, [[0, 'blur'], [30, 'full'], [120, 'focus'], [250, 0]]); await page.waitForTimeout(1200);
    expect(await k3Refocus(page)).toEqual(['keep']);
    expect(await k3Keep(page)).toEqual(['exit-y-ok']);
    await k3Still(page, before);
  } finally { await ctx.close(); }
});
test('797: Y — вікно без focus 150 мс: опускання без обміну; дотик відкриває з першого разу', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page, before } = await k3Boot(browser);
  try {
    await page.evaluate(() => { window.__hf = document.hasFocus.bind(document); document.hasFocus = () => false; setTimeout(() => { document.hasFocus = window.__hf; }, 1500); });
    await k3Run(page, [[0, 'blur'], [30, 'full'], [100, 'hidden'], [1100, 'visible']]); await page.waitForTimeout(2200);
    expect(await k3Refocus(page)).toEqual([]);
    expect(await k3Keep(page)).toEqual(['exit-y-lost']);
    await tapOpens(page, before);
  } finally { await ctx.close(); }
});
test('797: Y — ОЧ «Назва» з прокрученою формою: прокрутка, текст і шторка на місці', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await keepBoot(browser);
  try {
    await hfOpen(page, 'och');
    await hfStep(page, 'iddfielda1', 1);
    const state = () => page.evaluate(() => { const d = document.getElementById('installment-drawer'), a = document.activeElement; const sc = [d, ...d.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.scrollTop); return { id: a.id, value: a.value, top: Math.round(d.getBoundingClientRect().top), sc }; });
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); document.getElementById('iddfielda1').value = 'Тест'; [d, ...d.querySelectorAll('*')].forEach((e) => { if (e.scrollHeight > e.clientHeight + 1) e.scrollTop = 24; }); recBuf.length = 0; });
    await page.waitForTimeout(300);
    const s0 = await state();
    await page.evaluate(() => { const vis = (x) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }; const vv = (h) => { window.__vv.h = h; window.visualViewport.dispatchEvent(new Event('resize')); };
      window.dispatchEvent(new Event('blur')); setTimeout(() => vv(null), 30); setTimeout(() => vis('hidden'), 100); setTimeout(() => { vis('visible'); window.dispatchEvent(new Event('focus')); }, 900); setTimeout(() => vv(window.__H0 - 388), 1030); });
    await page.waitForTimeout(1900);
    expect(await state()).toEqual(s0);
    expect(await k3Keep(page)).toEqual(['exit-y-ok']);
    expect(await hfLows(page)).toEqual([]);
  } finally { await ctx.close(); }
});
