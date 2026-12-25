// KB-RESUME-5 (Rev 2.32.436, C): експеримент kb-resume (control | proxy-tap | keep-lift; await-focus прибрано). Підміна document.hasFocus() імітує «вікно неактивне»; вихід у фон — підміна document.visibilityState + visibilitychange; клавіатура — підміна visualViewport (як у keyboard.spec); нативне фокусування імітується focus() (синтетичні дотики його не дають). Мок; дані вигадані.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
const PORT = process.env.E2E_PORT || 8935;
const FIELD = '#cdd-balance';

async function open(browser, variant, hasFocus){
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await installClock(page);
  await page.addInitScript(() => { try { localStorage.setItem('budget-kb-return-keep', '0'); } catch (e) {} }); // Rev 2.32.791: ці тести перевіряють старі режими повернення; типовий режим — у snap-clean.spec
  await page.addInitScript(() => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; try{ localStorage.setItem('budget-kb-new-formula-iphone', '1'); localStorage.setItem('budget-kb-motion-v2-off', '1'); localStorage.setItem('budget-kb-return-rest-off', '1'); }catch(e){} }); // Rev 2.32.747: тести старого шляху; v2-тести вмикають його явно
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(([v, hf]) => {
    const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0;
    Object.defineProperty(vv, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } });
    Object.defineProperty(vv, 'offsetTop', { configurable: true, get(){ return window.__vv.top; } });
    if (hf === false) document.hasFocus = () => false;
    recBuf.length = 0; switchTab('accounting'); openCardDebtEditor(0);
  }, [variant, hasFocus]);
  await page.waitForTimeout(900);
  return { ctx, page };
}
const touch = (page, type, sel, dy) => page.evaluate(({ type, sel, dy }) => {
  const el = document.querySelector(sel); const r = el.getBoundingClientRect();
  if (type === 'touchstart') window.__tt = { el, x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const { x, y } = window.__tt, yy = type === 'touchmove' ? y + (dy || 0) : y;
  const ev = new Event(type, { bubbles: true, cancelable: true }); const tt = [{ clientX: x, clientY: yy, identifier: 1, target: window.__tt.el }];
  Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : tt }); Object.defineProperty(ev, 'changedTouches', { value: tt });
  window.__tt.el.dispatchEvent(ev);
  return { prevented: ev.defaultPrevented, x, y };
}, { type, sel, dy });
const showKeyboard = (page) => page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
const hideKeyboard = (page) => page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
const setVisibility = (page, v) => page.evaluate((vis) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); document.dispatchEvent(new Event('visibilitychange')); }, v);
const proxyInfo = (page) => page.evaluate(() => { const p = document.getElementById('kb-focus-proxy'); if (!p) return null; const r = p.getBoundingClientRect(), cs = getComputedStyle(p); return { left: r.left, top: r.top, w: r.width, h: r.height, pe: cs.pointerEvents, pos: cs.position, display: cs.display, fs: cs.fontSize, parent: p.parentNode && p.parentNode.tagName }; });
const events = (page) => page.evaluate(() => recBuf.filter(e => e.type === 'kb-resume'));
const active = (page) => page.evaluate(() => document.activeElement && document.activeElement.id);
const sheet = (page) => page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), cs = document.documentElement; return { lift: parseFloat(cs.style.getPropertyValue('--sheet-lift')) || 0, top: Math.round(d.getBoundingClientRect().top * 10) / 10, kbSheet: cs.classList.contains('kb-sheet'), kbKeep: cs.classList.contains('kb-keep'), kbOpen: document.body.classList.contains('kb-open'), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }; });

// відкрити поле з клавіатурою (звичайний перехоплений шлях при активному вікні)
async function openWithKeyboard(page){
  await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
  await page.waitForTimeout(250); await showKeyboard(page); await page.waitForTimeout(1000);
}

// Rev 2.32.515 (KB-OCH-FIRST-TAP): раніше при hasFocus false перший дотик перехоплювався (програмний фокус, iOS не показував клавіатуру, потрібен другий дотик); тепер дотик нативний (preventDefault немає), перехоплення нема, подія branch none, intercept false.
test('hasFocus false (без варіантів): дотик нативний, перехоплення нема (KB-OCH-FIRST-TAP); подія branch none, intercept false, fieldTopAtTouch число', async ({ browser }) => {
  const { ctx, page } = await open(browser, null, false);
  try {
    const s = await touch(page, 'touchstart', FIELD); const e = await touch(page, 'touchend', FIELD);
    expect(s.prevented).toBe(false); expect(e.prevented).toBe(false);
    await page.waitForTimeout(1200);
    const ev = await events(page);
    expect(ev.length).toBe(1); expect(ev[0]).toMatchObject({ branch: 'none', hasFocusStart: false, intercept: false, keptLift: false });
    expect(typeof ev[0].fieldTopAtTouch).toBe('number');
  } finally { await ctx.close(); }
});

test('keep-lift: вихід у фон з відкритою клавіатурою — шторка не опускається (kb-keep, kb-sheet, підйом і положення ті самі), поле без фокусу', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    const before = await sheet(page);
    expect(before.kbSheet).toBe(true); expect(before.lift).toBeGreaterThan(50); expect(before.active).toBe('cdd-balance');
    await setVisibility(page, 'hidden'); await hideKeyboard(page);
    await page.waitForTimeout(900); // довше за 40/250 мс звичайних таймерів опускання
    const after = await sheet(page);
    expect(after.kbKeep).toBe(true); expect(after.kbSheet).toBe(true); expect(after.kbOpen).toBe(true);
    expect(after.lift, 'KB-RESUME-7: у фоні шторка в спокої (без переходу)').toBe(0); expect(after.top).toBeGreaterThan(before.top + 50);
    expect(after.active).not.toBe('cdd-balance'); // поле втратило фокус (наступний дотик дасть нативний фокус)
    await setVisibility(page, 'visible'); await page.waitForTimeout(900);
    const back = await sheet(page);
    expect(back.kbKeep).toBe(true); expect(back.lift).toBe(before.lift); expect(Math.abs(back.top - before.top)).toBeLessThanOrEqual(1);
    const ev = await events(page);
    expect(ev.some(e => e.branch === 'keep-enter' && e.keptLift === true && e.liftTarget > 50)).toBe(true);
  } finally { await ctx.close(); }
});

test('keep-lift: дотик по полю після повернення — нативний (без preventDefault), шторка нерухома, kb-keep знято (released tap-field), подія з keptLift і fieldTopAtTouch', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    const before = await sheet(page);
    await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(500); await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    const s = await touch(page, 'touchstart', FIELD); const e = await touch(page, 'touchend', FIELD);
    expect(s.prevented).toBe(false); expect(e.prevented).toBe(false);
    await page.evaluate(() => document.querySelector('#cdd-balance').focus()); // нативний фокус
    await page.waitForTimeout(150); await showKeyboard(page); await page.waitForTimeout(1000);
    const after = await sheet(page);
    expect(after.kbKeep).toBe(false); expect(after.kbSheet).toBe(true); expect(after.active).toBe('cdd-balance');
    expect(Math.abs(after.top - before.top), 'шторка нерухома: ' + JSON.stringify({ before, after })).toBeLessThanOrEqual(3);
    await page.waitForTimeout(600);
    const ev = await events(page);
    expect(ev.some(e => e.branch === 'keep-release' && e.released === 'tap-field')).toBe(true);
    const rec = ev.find(e => e.variant === 'keep-lift' && e.branch === 'none' && e.keptLift === true);
    expect(rec, JSON.stringify(ev)).toBeTruthy(); expect(typeof rec.fieldTopAtTouch).toBe('number'); expect(rec.liftTarget).toBeGreaterThan(50); expect(rec.released).toBe('tap-field');
  } finally { await ctx.close(); }
});

test('keep-lift: дотик поза шторкою — шторка опускається звичайною анімацією, released tap-other; нічого не лишається піднятим', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(400); await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    // Rev 2.32.739 (KEEP-LIFT-2): дотик усередині шторки (заголовок, кнопки, прокрутка) її не опускає
    await touch(page, 'touchstart', '#card-debt-drawer .drawer-head h2');
    await page.waitForTimeout(300);
    expect((await sheet(page)).kbKeep).toBe(true);
    await touch(page, 'touchstart', '#card-debt-backdrop');
    await page.waitForTimeout(900);
    const s = await sheet(page);
    expect(s.kbKeep).toBe(false); expect(s.kbSheet).toBe(false); expect(s.lift).toBe(0);
    expect((await events(page)).some(e => e.branch === 'keep-release' && e.released === 'tap-other')).toBe(true);
  } finally { await ctx.close(); }
});

test('keep-lift: тягнення з поля вниз на 40 pt опускає шторку при завершенні дотику (released drag, releaseAt touchend), не на touchmove; закриття шторки — released close', async ({ browser }) => {
  let h = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(h.page);
    await setVisibility(h.page, 'hidden'); await hideKeyboard(h.page); await h.page.waitForTimeout(400); await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(200);
    // Rev 2.32.740: зсув пальця 16 pt і рух угору шторку не опускають
    for (const dy of [16, -40]) { await touch(h.page, 'touchstart', FIELD); await touch(h.page, 'touchmove', FIELD, dy); await touch(h.page, 'touchend', FIELD); await h.page.waitForTimeout(600); expect((await sheet(h.page)).kbKeep, 'dy ' + dy).toBe(true); }
    await touch(h.page, 'touchstart', FIELD); await touch(h.page, 'touchmove', FIELD, 40);
    await h.page.waitForTimeout(300);
    expect((await sheet(h.page)).kbKeep, 'на touchmove шторку ще не опущено').toBe(true);
    await touch(h.page, 'touchend', FIELD);
    await h.page.waitForTimeout(900);
    expect((await sheet(h.page)).kbKeep).toBe(false);
    const ev = await events(h.page);
    expect(ev.some(e => e.branch === 'keep-release' && e.released === 'drag' && e.releaseAt === 'touchend')).toBe(true);
    expect(ev.find(e => e.keptLift === true && e.branch === 'none' && e.released === 'drag').moveMax).toBe(40);
  } finally { await h.ctx.close(); }
  h = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(h.page);
    await setVisibility(h.page, 'hidden'); await hideKeyboard(h.page); await h.page.waitForTimeout(400); await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(200);
    await h.page.evaluate(() => closeCardDebtEditor());
    await h.page.waitForTimeout(900);
    const s = await sheet(h.page);
    expect(s.kbKeep).toBe(false); expect(s.kbSheet).toBe(false);
    expect((await events(h.page)).some(e => e.branch === 'keep-release' && e.released === 'close')).toBe(true);
  } finally { await h.ctx.close(); }
});

test('keep-lift: дотик по полю з рухом 6 pt — це дотик, шторку не опущено; нативний focusin → tap-field, releaseAt touchend, moveMax 6, метрики документа записано', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    const before = await sheet(page);
    await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(400); await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    await touch(page, 'touchstart', FIELD); await touch(page, 'touchmove', FIELD, 6);
    expect((await sheet(page)).kbKeep).toBe(true);
    const e = await touch(page, 'touchend', FIELD); expect(e.prevented).toBe(false);
    await page.waitForTimeout(150);
    expect((await sheet(page)).kbKeep, 'до focusin шторку не опущено (чекаємо ≤ 300 мс)').toBe(true);
    await page.evaluate(() => document.querySelector('#cdd-balance').focus());
    await page.waitForTimeout(150); await showKeyboard(page); await page.waitForTimeout(1200);
    const after = await sheet(page);
    expect(after.kbKeep).toBe(false); expect(after.active).toBe('cdd-balance'); expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(3);
    const ev = await events(page);
    expect(ev.some(x => x.branch === 'keep-release' && x.released === 'tap-field')).toBe(true);
    const rec = ev.find(x => x.keptLift === true && x.branch === 'none');
    expect(rec).toMatchObject({ released: 'tap-field', releaseAt: 'touchend', moveMax: 6 });
    expect(typeof rec.docScrollH).toBe('number'); expect(typeof rec.innerH).toBe('number'); expect(rec.scrollY).toBe(0);
    expect(rec.docScrollH, 'документ не прокручується у стані keep-lift (причина зсуву не в ньому)').toBeLessThanOrEqual(rec.innerH + 1);
  } finally { await ctx.close(); }
});

test('keep-lift: дотик по полю без focusin за 300 мс після touchend — звичайне опускання (released tap-miss, releaseAt timeout)', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(400); await setVisibility(page, 'visible'); await page.waitForTimeout(200);
    await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
    await page.waitForTimeout(200);
    expect((await sheet(page)).kbKeep).toBe(true);
    await page.waitForTimeout(900);
    const s = await sheet(page);
    expect(s.kbKeep).toBe(false); expect(s.kbSheet).toBe(false);
    expect((await events(page)).some(e => e.branch === 'keep-release' && e.released === 'tap-miss' && e.releaseAt === 'timeout')).toBe(true);
  } finally { await ctx.close(); }
});

test('keep-lift: зсув iOS при нативному фокусі приймається — без scrollTo(0,0) і pan-comp одним кадром', async ({ browser }) => {
  const run = async (variant) => {
    const { ctx, page } = await open(browser, variant, true);
    try {
      await openWithKeyboard(page);
      if (variant === 'keep-lift') {
        await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(400); await setVisibility(page, 'visible'); await page.waitForTimeout(200);
        await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
        await page.evaluate(() => document.querySelector('#cdd-balance').focus());
        await page.waitForTimeout(100); await showKeyboard(page);
      }
      await page.evaluate(() => { window.__sc = 0; const f = window.scrollTo.bind(window); window.scrollTo = function(){ window.__sc++; return f.apply(window, arguments); }; });
      await page.evaluate(() => { window.__vv.top = 44; window.visualViewport.dispatchEvent(new Event('scroll')); window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(600);
      return { sc: await page.evaluate(() => window.__sc), comp: (await page.evaluate(() => recBuf.filter(e => e.type === 'pan-comp').length)) };
    } finally { await ctx.close(); }
  };
  const keep = await run('keep-lift');
  expect(keep.sc, 'keep-lift: scrollTo не викликано').toBe(0); expect(keep.comp, 'keep-lift: pan-comp немає').toBe(0);
});

const fieldCenter = (page) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return Math.round((r.top + r.height / 2) * 10) / 10; }, FIELD);
const sheetBox = (page) => page.evaluate(() => { const r = document.getElementById('card-debt-drawer').getBoundingClientRect(); return { top: Math.round(r.top * 10) / 10, bottom: Math.round(r.bottom * 10) / 10 }; });
const toKeep = async (page) => { await openWithKeyboard(page); await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(500); await setVisibility(page, 'visible'); await page.waitForTimeout(300); };

test('keep-lift (KB-RESUME-6): центр поля стоїть у (innerH - kbH)/2 - 2 ±2 (або шторку піднято наскільки можна, liftClamped); подія має centerTarget, liftMore, liftClamped, fieldCenterAtTouch', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    const before = await (async () => { await openWithKeyboard(page); return fieldCenter(page); })();
    await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(500); await setVisibility(page, 'visible'); await page.waitForTimeout(300);
    const inner = await page.evaluate(() => window.__H0);
    const c = await fieldCenter(page);
    const target = (inner - 388) / 2 - 2;
    const ev = (await events(page)).find(e => e.branch === 'keep-enter');
    expect(ev.centerTarget).toBe(Math.round(target));
    expect(typeof ev.liftMore).toBe('number'); expect(typeof ev.liftClamped).toBe('boolean');
    if (!ev.liftClamped) expect(Math.abs(c - target)).toBeLessThanOrEqual(2);
    else expect(c).toBeGreaterThan(target);
    expect(c <= before + 0.5, 'поле не опускається нижче, ніж було').toBe(true);
    await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
    await page.evaluate(() => document.querySelector('#cdd-balance').focus());
    await page.waitForTimeout(1300);
    const rec = (await events(page)).find(e => e.keptLift === true && e.branch === 'none');
    expect(rec.centerTarget).toBe(Math.round(target)); expect(rec.liftMore).toBe(ev.liftMore); expect(rec.liftClamped).toBe(ev.liftClamped);
    expect(typeof rec.fieldCenterAtTouch).toBe('number');
  } finally { await ctx.close(); }
});

test('keep-lift (KB-RESUME-6): після нативного фокусу й kb-vv-resize верх шторки не рухається, низ = верх клавіатури; закриття клавіатури повертає звичайну висоту', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await toKeep(page);
    const hKeep = await page.evaluate(() => document.getElementById('card-debt-drawer').style.minHeight);
    const b0 = await sheetBox(page);
    await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
    await page.evaluate(() => document.querySelector('#cdd-balance').focus());
    await page.waitForTimeout(100); await showKeyboard(page); await page.waitForTimeout(1300);
    const b1 = await sheetBox(page);
    const inner = await page.evaluate(() => window.__H0);
    expect(Math.abs(b1.top - b0.top), 'верх не рухається').toBeLessThanOrEqual(2);
    expect(Math.abs(b1.bottom - (inner - 388)), 'низ шторки — біля верху клавіатури (проміжок ≤ 12)').toBeLessThanOrEqual(12);
    expect(await page.evaluate(() => document.getElementById('card-debt-drawer').style.minHeight)).toBe(hKeep);
    await page.evaluate(() => document.activeElement.blur()); await hideKeyboard(page);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => document.getElementById('card-debt-drawer').style.minHeight), 'після закриття клавіатури висота звичайна').toBe('');
  } finally { await ctx.close(); }
});

test('keep-lift (KB-RESUME-6): перемикання на інше поле скидає збільшену висоту', async ({ browser }) => {
  let h = await open(browser, 'keep-lift', true);
  try {
    await toKeep(h.page);
    await touch(h.page, 'touchstart', FIELD); await touch(h.page, 'touchend', FIELD);
    await h.page.evaluate(() => document.querySelector('#cdd-balance').focus());
    await h.page.waitForTimeout(100); await showKeyboard(h.page); await h.page.waitForTimeout(900);
    const other = await h.page.evaluate(() => { const f = Array.from(document.querySelectorAll('#card-debt-drawer input')).find(i => i.id && i.id !== 'cdd-balance' && i.offsetParent); if (f) f.focus(); return !!f; });
    await h.page.waitForTimeout(500);
    if (other) expect(await h.page.evaluate(() => document.getElementById('card-debt-drawer').style.minHeight)).toBe('');
  } finally { await h.ctx.close(); }
});

const winBlur = (page) => page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
const winFocus = (page) => page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
const leaveBySwitcher = async (page, hiddenAfterMs) => { await winBlur(page); await hideKeyboard(page); await page.waitForTimeout(hiddenAfterMs); await setVisibility(page, 'hidden'); await page.waitForTimeout(300); };

test('keep-lift (KB-RESUME-7): перемикач застосунків — blur, vvH повна, hidden через 800 мс: keptLift за знімком (eligibleBy blur-snap), kbHSource і kbHUsed записано, шторка в спокої без sheet-close', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    const before = await sheet(page);
    await leaveBySwitcher(page, 800);
    const s = await sheet(page);
    expect(s.kbKeep).toBe(true); expect(s.kbSheet).toBe(true); expect(s.lift).toBe(0);
    const en = (await events(page)).find(e => e.branch === 'keep-enter');
    expect(en).toMatchObject({ eligibleBy: 'blur-snap', keptLift: true });
    expect(['store-kind', 'store-text', 'snapshot']).toContain(en.kbHSource); expect(en.kbHUsed).toBeGreaterThan(150);
    expect(en.blurToHiddenMs).toBeGreaterThanOrEqual(790); expect(['numeric', 'text', 'email', 'password']).toContain(en.kbKind);
    expect(await page.evaluate(() => document.documentElement.classList.contains('kb-sheet-closing'))).toBe(false);
    await setVisibility(page, 'visible'); await page.waitForTimeout(900);
    const back = await sheet(page);
    expect(back.lift).toBe(before.lift); expect(Math.abs(back.top - before.top)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.classList.contains('kb-sheet-closing'))).toBe(false);
  } finally { await ctx.close(); }
});

test('keep-lift (KB-RESUME-7): знімок старший за 3000 мс, window focus між blur і hidden, чужа шторка — звичайний шлях (kb-bg-reset), подія keep-skip з eligibleBy none', async ({ browser }) => {
  for (const mode of ['old', 'focus']) {
    const { ctx, page } = await open(browser, 'keep-lift', true);
    try {
      await openWithKeyboard(page);
      await winBlur(page); await hideKeyboard(page);
      if (mode === 'old') await page.waitForTimeout(3150); else { await page.waitForTimeout(300); await winFocus(page); await page.waitForTimeout(100); }
      await setVisibility(page, 'hidden'); await page.waitForTimeout(900);
      const s = await sheet(page);
      expect(s.kbKeep, mode).toBe(false);
      const ev = await events(page);
      expect(ev.some(e => e.branch === 'keep-skip' && e.eligibleBy === 'none'), mode).toBe(true);
      expect(ev.some(e => e.branch === 'keep-enter'), mode).toBe(false);
    } finally { await ctx.close(); }
  }
});

test('keep-lift (KB-RESUME-7): після visible шторка плавно піднімається 0 -> ціль: kb-resume-lift ms 200–350, frames ≥ 10, jumpMax ≤ 100 (headless), без sheet-close; щит прозорий і знятий ≤ 500 мс', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    const before = await sheet(page);
    await leaveBySwitcher(page, 400);
    await setVisibility(page, 'visible');
    await page.waitForTimeout(40);
    const sh = await page.evaluate(() => { const e = document.querySelector('[data-kb-keep-shield]'); if (!e) return null; const cs = getComputedStyle(e); return { bg: cs.backgroundColor, pos: cs.position, pe: cs.pointerEvents }; });
    expect(sh, 'щит є одразу після visible').not.toBeNull(); expect(sh.pos).toBe('fixed'); expect(sh.bg === 'rgba(0, 0, 0, 0)' || sh.bg === 'transparent').toBe(true);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => !!document.querySelector('[data-kb-keep-shield]')), 'щит знято до 500 мс після старту').toBe(false);
    const lf = (await page.evaluate(() => recBuf.filter(e => e.type === 'kb-resume-lift')));
    expect(lf.length).toBe(1);
    expect(lf[0].from).toBe(0); expect(lf[0].to).toBe(Math.round(before.lift));
    expect(lf[0].ms).toBeGreaterThanOrEqual(200); expect(lf[0].ms).toBeLessThanOrEqual(350); expect(lf[0].frames).toBeGreaterThanOrEqual(10); expect(lf[0].jumpMax, 'крива стандартного підйому: пік ≈ 48 пт/кадр при 275 пт за 250 мс; у headless кадри інколи пропускаються, тому межа тут 100 (критерій X2 ≤ 60 — на телефоні)').toBeLessThanOrEqual(100);
    expect(await page.evaluate(() => document.documentElement.classList.contains('kb-sheet-closing'))).toBe(false);
    expect((await sheet(page)).lift).toBe(before.lift);
  } finally { await ctx.close(); }
});

test('keep-lift (KB-RESUME-7): дотик під час підйому потрапляє на щит (touchDuringLift 1, click під щитом не виконується), поле не фокусується; наступний дотик — нативний', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    await leaveBySwitcher(page, 400);
    await page.evaluate(() => { window.__clicks = 0; document.addEventListener('click', (e) => { if (!e.target.hasAttribute || !e.target.hasAttribute('data-kb-keep-shield')) window.__clicks++; }, true); });
    await setVisibility(page, 'visible'); await page.waitForTimeout(40);
    const r = await page.evaluate(() => { const sh = document.querySelector('[data-kb-keep-shield]'); const x = innerWidth / 2, y = innerHeight / 2; const hit = document.elementFromPoint(x, y) === sh;
      const mk = (type, tl) => { const ev = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'touches', { value: tl }); Object.defineProperty(ev, 'changedTouches', { value: [{ clientX: x, clientY: y, identifier: 7, target: sh }] }); sh.dispatchEvent(ev); return ev; };
      const tt = [{ clientX: x, clientY: y, identifier: 7, target: sh }]; const s = mk('touchstart', tt); const e = mk('touchend', []); return { hit, startPrevented: s.defaultPrevented, endPrevented: e.defaultPrevented }; });
    expect(r.hit).toBe(true); expect(r.startPrevented, 'touchstart не гасимо').toBe(false); expect(r.endPrevented, 'touchend гасить синтетичний click').toBe(true);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => window.__clicks)).toBe(0);
    expect((await sheet(page)).active).not.toBe('cdd-balance');
    await touch(page, 'touchstart', FIELD); await touch(page, 'touchmove', FIELD, 0); const e2 = await touch(page, 'touchend', FIELD); expect(e2.prevented).toBe(false);
    await page.evaluate(() => document.querySelector('#cdd-balance').focus()); await page.waitForTimeout(100); await showKeyboard(page); await page.waitForTimeout(900);
    const rec = (await events(page)).find(e => e.keptLift === true && e.branch === 'none');
    expect(rec.touchDuringLift).toBe(1); expect(typeof rec.visibleToTouchMs).toBe('number'); expect(rec.eligibleBy).toBe('blur-snap'); expect(typeof rec.liftAnimMs).toBe('number');
  } finally { await ctx.close(); }
});

test('keep-lift (KB-RESUME-7): orientationchange і pagehide під час підйому знімають щит; повторний hidden до дотику — знову спокій без переходу; закриття шторки знімає щит', async ({ browser }) => {
  let h = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(h.page); await leaveBySwitcher(h.page, 300);
    await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(40);
    await h.page.evaluate(() => window.dispatchEvent(new Event('orientationchange'))); await h.page.waitForTimeout(100);
    expect(await h.page.evaluate(() => !!document.querySelector('[data-kb-keep-shield]'))).toBe(false);
    expect((await sheet(h.page)).kbKeep).toBe(false);
  } finally { await h.ctx.close(); }
  h = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(h.page); const before = await sheet(h.page); await leaveBySwitcher(h.page, 300);
    await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(40);
    await h.page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await h.page.waitForTimeout(50);
    expect(await h.page.evaluate(() => !!document.querySelector('[data-kb-keep-shield]'))).toBe(false);
    await setVisibility(h.page, 'hidden'); await h.page.waitForTimeout(200);
    expect((await sheet(h.page)).lift, 'повторний hidden: знову спокій').toBe(0);
    await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(900);
    const back = await sheet(h.page); expect(back.lift).toBe(before.lift); expect(back.kbKeep).toBe(true);
  } finally { await h.ctx.close(); }
  h = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(h.page); await leaveBySwitcher(h.page, 300);
    await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(40);
    await h.page.evaluate(() => closeCardDebtEditor()); await h.page.waitForTimeout(900);
    expect(await h.page.evaluate(() => !!document.querySelector('[data-kb-keep-shield]'))).toBe(false);
    expect((await sheet(h.page)).kbKeep).toBe(false);
  } finally { await h.ctx.close(); }
});

test('keep-lift (KB-RESUME-7): повернення з синхронізацією (pullAllOnResume, renderAll, app-visible) під час підйому не скидає стан keep-lift і не перемальовує шторку', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  try {
    await openWithKeyboard(page);
    const before = await sheet(page);
    await page.evaluate(() => { window.__d0 = document.getElementById('card-debt-drawer'); window.__f0 = document.querySelector('#cdd-balance'); });
    await leaveBySwitcher(page, 300);
    await setVisibility(page, 'visible'); await page.waitForTimeout(60);
    await page.evaluate(async () => { try { if (typeof pullAllOnResume === 'function') await pullAllOnResume(); } catch (e) {} try { renderAll(); } catch (e) {} try { if (typeof syncAppVisible === 'function') await syncAppVisible(true); } catch (e) {} try { checkDayRollover('resume'); } catch (e) {} });
    await page.waitForTimeout(900);
    const same = await page.evaluate(() => ({ d: window.__d0 === document.getElementById('card-debt-drawer'), f: window.__f0 === document.querySelector('#cdd-balance'), open: document.getElementById('card-debt-drawer').classList.contains('open') }));
    expect(same).toEqual({ d: true, f: true, open: true });
    const s = await sheet(page); expect(s.kbKeep).toBe(true); expect(s.lift).toBe(before.lift); expect(Math.abs(s.top - before.top)).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

test('keep-lift (KB-RESUME-8, Rev 2.32.439): повторний вихід без закриття клавіатури — центр поля після keep-enter = centerTarget ±2 (3 цикли поспіль), growBefore у keep-enter', async ({ browser }) => {
  const { ctx, page } = await open(browser, 'keep-lift', true);
  const KB = 388;
  const kb = () => page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, KB);
  try {
    await page.setViewportSize({ width: 390, height: 1100 }); await page.evaluate(() => { window.__H0 = window.innerHeight; }); await page.waitForTimeout(500); // вища сторінка: шторка нижча за максимум, є запас зверху
    await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
    await page.waitForTimeout(250); await kb(); await page.waitForTimeout(1000);
    const inner = await page.evaluate(() => window.__H0), target = (inner - KB) / 2 - 2;
    const centers = [];
    for (let i = 0; i < 3; i++) {
      await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(500); await setVisibility(page, 'visible'); await page.waitForTimeout(400);
      const c = await fieldCenter(page); centers.push(Math.round(c));
      const ev = (await events(page)).filter(e => e.branch === 'keep-enter')[i];
      expect(ev, 'keep-enter №' + (i + 1)).toBeTruthy();
      if (i > 0) expect(ev.growBefore, 'growBefore цикл ' + (i + 1)).toBeGreaterThan(0); else expect(ev.growBefore).toBe(0);
      expect(Math.abs(c - target), 'цикл ' + (i + 1) + ', центри ' + centers.join(',') + ', ціль ' + target).toBeLessThanOrEqual(2);
      await touch(page, 'touchstart', FIELD); await touch(page, 'touchend', FIELD);
      await page.evaluate(() => document.querySelector('#cdd-balance').focus());
      await kb(); await page.waitForTimeout(900);
    }
  } finally { await ctx.close(); }
});

for (const v of ['звичайний']) {
  test('hasFocus true (Rev 2.32.440, без варіантів): перший дотик перехоплено, замінника нема, фокус одразу, branch none', async ({ browser }) => {
    const { ctx, page } = await open(browser, null, true);
    try {
      const s = await touch(page, 'touchstart', FIELD);
      expect(s.prevented).toBe(true);
      expect(await page.evaluate(() => { const p = document.getElementById('kb-focus-proxy'); return !p || p.parentNode.tagName !== 'BODY' || getComputedStyle(p).pointerEvents === 'none'; })).toBe(true);
      const e = await touch(page, 'touchend', FIELD); expect(e.prevented).toBe(true);
      await page.waitForTimeout(250);
      expect(await active(page)).toBe('cdd-balance');
      await page.waitForTimeout(1500);
      expect((await events(page))[0]).toMatchObject({ branch: 'none', hasFocusStart: true, intercept: true });
    } finally { await ctx.close(); }
  });
}

// Rev 2.32.738 (KB-RESUME-FINAL 2): піднята шторка після повернення — плаваюча картка: під нею затемнений список, а не заливка; дотик до поля нативний.
for (const theme of ['dark', 'light']) {
  test('738: keep-lift — кути 28, під шторкою backdrop, дотик нативний (' + theme + ')', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await open(browser, null, true);
    try {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await openWithKeyboard(page);
      await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(900);
      await setVisibility(page, 'visible'); await page.waitForTimeout(900);
      const r = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), cs = getComputedStyle(d), b = d.getBoundingClientRect(), under = document.elementFromPoint(innerWidth / 2, (b.bottom + innerHeight) / 2);
        return { keep: document.documentElement.classList.contains('kb-keep'), radius: [cs.borderBottomLeftRadius, cs.borderTopLeftRadius], layers: cs.boxShadow.split(/\),?\s*(?=rgb|$)/).filter(Boolean).length, gap: Math.round(innerHeight - b.bottom), under: under && under.className }; });
      expect(r.keep).toBe(true); expect(r.radius).toEqual(['28px', '28px']); expect(r.layers).toBeLessThanOrEqual(1);
      expect(r.gap).toBeGreaterThan(100); expect(String(r.under)).toContain('drawer-backdrop');
      await page.screenshot({ path: 'docs/ui/keep-lift/' + theme + '-390.png' });
      const s = await touch(page, 'touchstart', FIELD); const e = await touch(page, 'touchend', FIELD);
      expect([s.prevented, e.prevented]).toEqual([false, false]);
    } finally { await ctx.close(); }
  });
}

// Rev 2.32.739 (KEEP-LIFT-2): у keep-lift ряд «Скасувати / Зберегти» видимий і клікабельний там само, де з клавіатурою; під ним нічого від шторки.
for (const v2 of [false, true]) {
  test('739: keep-lift — кнопки видимі, на місці й натискаються' + (v2 ? ' (v2)' : ''), async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await open(browser, null, true);
    try {
      await page.evaluate((on) => localStorage.setItem('budget-kb-motion-v2-off', on ? '0' : '1'), v2);
      const m = () => page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), row = d.querySelector('.cdd-actions'), bs = [...row.querySelectorAll('button')].filter(b => b.offsetParent);
        return { tops: bs.map(b => b.getBoundingClientRect().top), hit: bs.map(b => { const r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b === h || b.contains(h); }), bottom: row.getBoundingClientRect().bottom }; });
      await openWithKeyboard(page);
      const kb = await m(), kbTop = await page.evaluate(() => window.__vv.h);
      await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(900);
      await setVisibility(page, 'visible'); await page.waitForTimeout(900);
      const keep = await m();
      expect(keep.hit.length).toBe(2); expect(keep.hit).toEqual([true, true]);
      keep.tops.forEach((t, i) => expect(Math.abs(t - kb.tops[i])).toBeLessThanOrEqual(1));
      expect(await page.evaluate((y) => String((document.elementFromPoint(innerWidth / 2, y) || {}).className), kbTop + 20)).toContain('drawer-backdrop');
      if (v2) await page.screenshot({ path: 'docs/ui/keep-lift/dark-390.png' });
      if (v2) { await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await page.waitForTimeout(300); await page.screenshot({ path: 'docs/ui/keep-lift/light-390.png' }); }
      // дотик по «Скасувати» шторку не опускає, а спрацьовує
      const stay = await page.evaluate(() => { const b = document.querySelector('#card-debt-drawer .cdd-actions button'), r = b.getBoundingClientRect(), ev = new Event('touchstart', { bubbles: true, cancelable: true }), tt = [{ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, identifier: 3, target: b }];
        Object.defineProperty(ev, 'touches', { value: tt }); Object.defineProperty(ev, 'changedTouches', { value: tt }); b.dispatchEvent(ev); const k = document.documentElement.classList.contains('kb-keep'); b.click(); return k; });
      expect(stay).toBe(true);
      await page.waitForTimeout(900);
      expect(await page.evaluate(() => [document.getElementById('card-debt-drawer').classList.contains('open'), document.documentElement.classList.contains('kb-keep-clip')])).toEqual([false, false]);
    } finally { await ctx.close(); }
  });
}
test('739: keep-lift ОЧ (v2) — кнопки видимі, на місці, під ними край шторки', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await open(browser, null, true);
  try {
    await page.evaluate(() => { localStorage.removeItem('budget-kb-motion-v2-off'); document.querySelector('#card-debt-drawer .cdd-actions button').click(); });
    await page.waitForTimeout(700);
    await page.evaluate(() => { switchAccountingTab('installments'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700);
    const f = '#idd-pay';
    await touch(page, 'touchstart', f); await touch(page, 'touchend', f); await page.waitForTimeout(250); await showKeyboard(page); await page.waitForTimeout(1000);
    const m = () => page.evaluate(() => { const row = document.querySelector('#installment-drawer .och-actions'), bs = [...row.querySelectorAll('button')].filter(b => b.offsetParent);
      return { tops: bs.map(b => b.getBoundingClientRect().top), hit: bs.map(b => { const r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return b === h || b.contains(h); }) }; });
    const kb = await m();
    await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(900);
    await setVisibility(page, 'visible'); await page.waitForTimeout(900);
    const keep = await m();
    await page.screenshot({ path: 'docs/ui/keep-lift/och-dark-390.png' });
    expect(await page.evaluate(() => document.documentElement.classList.contains('kb-keep-clip'))).toBe(true);
    expect(keep.hit.every(Boolean) && keep.hit.length > 0).toBe(true);
    keep.tops.forEach((t, i) => expect(Math.abs(t - kb.tops[i])).toBeLessThanOrEqual(1));
  } finally { await ctx.close(); }
});

// Rev 2.32.740 (KEEP-LIFT-3): «Видалити» в keep-lift стоїть і видно так само, як із клавіатурою: у кінці прокрутки, край шторки — лінія клавіатури.
for (const kind of ['картка', 'ОЧ']) {
  test('740: «Видалити» однаково з клавіатурою й у keep-lift (' + kind + ', v2)', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await open(browser, null, true);
    try {
      await page.evaluate(() => localStorage.removeItem('budget-kb-motion-v2-off'));
      let f = FIELD, id = 'card-debt-drawer';
      if (kind === 'ОЧ') { await page.evaluate(() => document.querySelector('#card-debt-drawer .cdd-actions button').click()); await page.waitForTimeout(700); await page.evaluate(() => { switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900); await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700); f = '#idd-pay'; id = 'installment-drawer'; }
      await touch(page, 'touchstart', f); await touch(page, 'touchend', f); await page.waitForTimeout(250); await showKeyboard(page); await page.waitForTimeout(1000);
      const kbTop = await page.evaluate(() => window.__vv.h);
      const m = () => page.evaluate(async ([id, y]) => { const d = document.getElementById(id), x = d.querySelector('.cdd-delete-link, #idd-delete'), sc = d.scrollTop;
        const inContent = x.getBoundingClientRect().top + sc; d.scrollTop = 9999; await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))); const r = x.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), end = { top: r.top, hit: h === x }; d.scrollTop = sc;
        const under = document.elementFromPoint(innerWidth / 2, y + 2); return { inContent, end, shown: x.offsetParent !== null, underIn: d.contains(under) }; }, [id, kbTop]);
      const kb = await m();
      await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(900);
      await setVisibility(page, 'visible'); await page.waitForTimeout(900);
      const keep = await m();
      console.log('V740', kb.shown, keep.shown, kb.end.hit, keep.end.hit); expect([kb.shown, keep.shown, kb.end.hit, keep.end.hit]).toEqual([true, true, true, true]);
      expect(Math.abs(keep.inContent - kb.inContent)).toBeLessThanOrEqual(1);
      expect(Math.abs(keep.end.top - kb.end.top)).toBeLessThanOrEqual(1);
      expect(keep.underIn, 'нижче лінії клавіатури шторки нема').toBe(false);
    } finally { await ctx.close(); }
  });
}

// Rev 2.32.741 (REG-740 П1): те, чого не видно, не натискається; дотик по затемненню в keep-lift лише опускає шторку (реєстр №22/23: 4/4 зберігало без підтвердження).
async function keepOch(page){
  await page.evaluate(() => document.querySelector('#card-debt-drawer .cdd-actions button').click());
  await page.waitForTimeout(700);
  await page.evaluate(() => { switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700);
  await touch(page, 'touchstart', '#idd-pay'); await touch(page, 'touchend', '#idd-pay'); await page.waitForTimeout(250); await showKeyboard(page); await page.waitForTimeout(1000);
  await page.evaluate(() => { const i = document.getElementById('idd-pay'); i.value = '681'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(900);
  await setVisibility(page, 'visible'); await page.waitForTimeout(900);
}
const ochRow = (page) => page.evaluate(() => [...document.querySelectorAll('#installment-drawer .och-actions button')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return { x, y, visible: b === h || b.contains(h) }; }));
// справжній дотик: touchstart по тому, що під пальцем, далі touchend і click по тому, що під пальцем УЖЕ після обробників (як робить браузер, якщо touchstart не скасовано)
const tapAt = (page, x, y) => page.evaluate(async ({ x, y }) => {
  const fire = (el, type, live) => { const ev = new Event(type, { bubbles: true, cancelable: true }), tt = [{ clientX: x, clientY: y, identifier: 9, target: el }]; Object.defineProperty(ev, 'touches', { value: live ? tt : [] }); Object.defineProperty(ev, 'changedTouches', { value: tt }); el.dispatchEvent(ev); return ev.defaultPrevented; };
  const first = document.elementFromPoint(x, y), a = fire(first, 'touchstart', true); await new Promise(r => setTimeout(r, 60));
  const b = fire(first, 'touchend', false), now = document.elementFromPoint(x, y);
  if (!a && !b && now) (now.closest('button') || now).click();
  return { prevented: a || b, first: first.id || first.className };
}, { x, y });
test('741: дотик по затемненню на місці прихованої «Зберегти» лише опускає шторку', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await open(browser, null, true);
  try {
    await page.evaluate(() => localStorage.removeItem('budget-kb-motion-v2-off')); await keepOch(page);
    await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(900);
    const row = await ochRow(page);
    expect(row.map(b => b.visible), 'кнопки видимі після згортання «Умов»').toEqual(row.map(() => true));
    await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(900);
    expect((await ochRow(page)).map(b => b.visible), 'і після розгортання').toEqual(row.map(() => true));
    // затемнення там, де після зняття обрізання була б «Зберегти»
    const save = row[row.length - 1], below = await page.evaluate(() => document.getElementById('installment-drawer').getBoundingClientRect().bottom - 30);
    const before = await page.evaluate(() => JSON.stringify(debts));
    await page.evaluate(() => { document.documentElement.style.setProperty('--kb-v2-bar', '420px'); }); // край вище за ряд: кнопка прихована, як у звіті
    const hidden = (await ochRow(page)).pop(); expect(hidden.visible).toBe(false);
    const t = await tapAt(page, hidden.x, hidden.y); await page.waitForTimeout(900);
    expect(t.prevented, 'дотик поза шторкою скасовує click').toBe(true);
    expect(await page.evaluate(() => JSON.stringify(debts))).toBe(before);
    const s = await page.evaluate(() => [document.documentElement.classList.contains('kb-keep'), document.documentElement.classList.contains('kb-keep-clip'), document.getElementById('installment-drawer').classList.contains('open')]);
    expect(s).toEqual([false, false, true]);
    // другий дотик поза вже опущеною шторкою — звичайне закриття: є незбережені зміни → «Скасувати зміни?», нічого не збережено
    await tapAt(page, 20, 40); await page.waitForTimeout(1200);
    expect(await page.evaluate(() => [document.getElementById('app-modal').classList.contains('open'), document.getElementById('app-modal-text').textContent.includes('Скасувати зміни?')])).toEqual([true, true]);
    expect(await page.evaluate(() => JSON.stringify(debts))).toBe(before);
  } finally { await ctx.close(); }
});
test('741: обрізання keep-lift не переходить у наступну шторку', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await open(browser, null, true);
  try {
    await page.evaluate(() => localStorage.removeItem('budget-kb-motion-v2-off')); await keepOch(page);
    // дотик по полю без клавіатури: обрізання чекає resize, якого не буде; шторку закривають
    await touch(page, 'touchstart', '#idd-pay'); await touch(page, 'touchend', '#idd-pay');
    await page.evaluate(() => document.getElementById('idd-pay').focus()); await page.waitForTimeout(100);
    await page.evaluate(() => closeInstallmentEditor()); await page.waitForTimeout(1200);
    expect(await page.evaluate(() => document.documentElement.classList.contains('kb-keep-clip'))).toBe(false);
  } finally { await ctx.close(); }
});

// Rev 2.32.747 (V2-DEFAULT): під піднятою шторкою «Видалити …» не визирає половиною — або повністю видима, або схована; в кінці прокрутки доступна.
for (const v2 of [true, false]) test('747: keep-lift без частково видимих елементів за краєм (v2=' + v2 + ')', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await open(browser, null, true);
  try {
    await page.evaluate((on) => localStorage.setItem('budget-kb-motion-v2-off', on ? '0' : '1'), v2);
    await keepOch(page);
    const look = () => page.evaluate(() => {
      const d = document.getElementById('installment-drawer'), del = document.getElementById('idd-delete'), r = del.getBoundingClientRect(), row = d.querySelector('.och-actions').getBoundingClientRect();
      const bar = document.documentElement.classList.contains('kb-v2') ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kb-v2-bar')) || 0 : 0;
      const edge = d.getBoundingClientRect().bottom - bar, shown = getComputedStyle(del).visibility !== 'hidden';
      return { keep: document.documentElement.classList.contains('kb-keep'), v2: document.documentElement.classList.contains('kb-v2'), shown, inView: r.top < edge, full: r.bottom <= edge + 0.5 && r.top >= row.bottom - 0.5 };
    });
    const rest = await look();
    expect(rest.keep).toBe(true); expect(rest.v2).toBe(v2);
    expect(rest.shown && rest.inView && !rest.full, 'половини «Видалити ОЧ» не видно').toBe(false);
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); d.scrollTop = d.scrollHeight; }); await page.waitForTimeout(500);
    const end = await look();
    expect(end.shown && end.inView && !end.full).toBe(false);
    if (end.full) expect(end.shown, 'у кінці прокрутки кнопка видима').toBe(true);
  } finally { await ctx.close(); }
});

// Rev 2.32.748 (KB-RETURN-REST): після повернення шторка в спокої, фокус ставить click по рамці .ff
const BOX = '.ff:has(#cdd-balance)';
async function returnRest(browser, hasFocus, on){
  const h = await open(browser, null, hasFocus === false ? null : true);
  await h.page.evaluate((flag) => { localStorage.removeItem('budget-kb-motion-v2-off'); if (flag) localStorage.removeItem('budget-kb-return-rest-off'); }, on !== false);
  await openWithKeyboard(h.page);
  if (hasFocus === false) await h.page.evaluate(() => { document.hasFocus = () => false; });
  await setVisibility(h.page, 'hidden'); await hideKeyboard(h.page); await h.page.waitForTimeout(400);
  await setVisibility(h.page, 'visible'); await h.page.waitForTimeout(800);
  await h.page.evaluate((sel) => {
    window.__focus = []; const i = document.querySelector('#cdd-balance'), f = i.focus.bind(i);
    i.focus = function(o){ window.__focus.push({ ev: window.event && window.event.type, ps: !!(o && o.preventScroll) }); if (!window.__noFocusin) return f(o); window.addEventListener('focusin', stop, true); f(o); window.removeEventListener('focusin', stop, true); function stop(e){ e.stopImmediatePropagation(); } };
    window.__lifts = 0; let was = document.documentElement.classList.contains('kb-sheet'); new MutationObserver(() => { const is = document.documentElement.classList.contains('kb-sheet'); if (is && !was) window.__lifts++; was = is; }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }, BOX);
  return h;
}
const waiting = (page) => page.evaluate(() => document.documentElement.classList.contains('kb-return-wait'));

test('748: увімкнено — шторка в спокої, дотик по цифрах влучає в .ff, focus один раз у click з preventScroll, touchend не скасовано', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await returnRest(browser, false);
  try {
    const s0 = await sheet(page);
    expect(s0.kbKeep).toBe(false); expect(s0.kbSheet).toBe(false); expect(s0.lift).toBe(0); expect(await waiting(page)).toBe(true);
    const hit = await page.evaluate(() => { const i = document.querySelector('#cdd-balance'), r = i.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { isInput: t === i, inBox: t.closest('.ff') === i.closest('.ff'), cursor: getComputedStyle(i.closest('.ff')).cursor }; });
    expect(hit).toEqual({ isInput: false, inBox: true, cursor: 'pointer' });
    const s = await touch(page, 'touchstart', BOX); const e = await touch(page, 'touchend', BOX);
    expect(s.prevented).toBe(false); expect(e.prevented).toBe(false);
    expect(await page.evaluate(() => window.__focus.length), 'до click фокуса нема').toBe(0);
    await page.evaluate((sel) => document.querySelector(sel).click(), BOX);
    expect(await page.evaluate(() => window.__focus)).toEqual([{ ev: 'click', ps: true }]);
    await showKeyboard(page); await page.waitForTimeout(1200);
    expect(await waiting(page)).toBe(false); expect(await active(page)).toBe('cdd-balance'); expect((await sheet(page)).lift).toBeGreaterThan(50);
    expect(await page.evaluate(() => window.__lifts)).toBe(1);
    expect((await events(page)).some(x => x.variant === 'return-rest' && x.branch === 'rest-click')).toBe(true);
  } finally { await ctx.close(); }
});

test('748: 4а — focus() без focusin дає один підйом; focusin із запізненням не дає другого', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await returnRest(browser, false);
  try {
    await touch(page, 'touchstart', BOX); await touch(page, 'touchend', BOX);
    await page.evaluate((sel) => { window.__noFocusin = true; document.querySelector(sel).click(); }, BOX);
    expect(await page.evaluate(() => window.__lifts)).toBe(1);
    await page.evaluate(() => document.querySelector('#cdd-balance').dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    await showKeyboard(page); await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__lifts)).toBe(1); expect(await waiting(page)).toBe(false); expect((await sheet(page)).lift).toBeGreaterThan(50);
    expect((await events(page)).some(x => x.variant === 'return-rest' && x.by === 'no-focusin')).toBe(true);
  } finally { await ctx.close(); }
});

test('748: без клавіатури за 700 мс стан знято; «Зберегти», дата й прокрутка не ставлять фокус; підпис — один фокус', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await returnRest(browser, false);
  try {
    await page.evaluate(() => { document.querySelector('#card-debt-drawer').scrollTop = 40; document.querySelector('#card-debt-drawer .drawer-head h2').click(); });
    expect(await waiting(page)).toBe(true); expect(await page.evaluate(() => window.__focus.length)).toBe(0);
    const res = await page.evaluate((sel) => { const l = document.querySelector(sel + ' label') || document.querySelector(sel); const ev = new MouseEvent('click', { bubbles: true, cancelable: true }); l.dispatchEvent(ev); return { prevented: ev.defaultPrevented, n: window.__focus.length }; }, BOX);
    expect(res).toEqual({ prevented: true, n: 1 });
    await page.waitForTimeout(1000); expect(await waiting(page)).toBe(false);
  } finally { await ctx.close(); }
});

test('748: вимкнено перемикачем, v2 — keep-lift без змін: шторка лишається піднятою, класу очікування нема, дотик нативний', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await returnRest(browser, true, false);
  try {
    const s0 = await sheet(page); expect(s0.kbKeep).toBe(true); expect(await waiting(page)).toBe(false);
    const s = await touch(page, 'touchstart', FIELD); const e = await touch(page, 'touchend', FIELD);
    expect(s.prevented).toBe(false); expect(e.prevented).toBe(false);
  } finally { await ctx.close(); }
});

// Rev 2.32.749 (KB-RETURN-FOCUS): на iPhone дотик спершу фокусує саму шторку; очікування знімає лише focusin поля
async function returnTap(browser, kind, noFocusin){
  const { ctx, page } = await open(browser, null, true);
  await page.evaluate((k) => { localStorage.removeItem('budget-kb-motion-v2-off'); localStorage.removeItem('budget-kb-return-rest-off'); if (k === 'och') { document.querySelector('#card-debt-drawer .cdd-actions button').click(); } }, kind);
  if (kind === 'och') {
    await page.waitForTimeout(700); await page.evaluate(() => { switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900);
    await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700);
  }
  const field = kind === 'och' ? '#idd-pay' : FIELD, drawer = kind === 'och' ? '#installment-drawer' : '#card-debt-drawer';
  await touch(page, 'touchstart', field); await touch(page, 'touchend', field); await page.waitForTimeout(250); await showKeyboard(page); await page.waitForTimeout(1000);
  await page.evaluate(() => { document.hasFocus = () => false; });
  await setVisibility(page, 'hidden'); await hideKeyboard(page); await page.waitForTimeout(500);
  await setVisibility(page, 'visible'); await page.waitForTimeout(900);
  await page.evaluate(([f, d, stopIt]) => {
    const i = document.querySelector(f), dr = document.querySelector(d);
    window.__log = []; window.__lifts = 0;
    if (stopIt) window.addEventListener('focusin', (e) => { if (e.target === i) e.stopImmediatePropagation(); }, true);
    window.addEventListener('focusin', (e) => { if (e.target === dr) window.__log.push('sheet'); }, true);
    window.addEventListener('click', () => window.__log.push('click:' + document.documentElement.classList.contains('kb-return-wait')), true);
    let was = document.documentElement.classList.contains('kb-sheet');
    new MutationObserver(() => { const is = document.documentElement.classList.contains('kb-sheet'); if (is && !was) window.__lifts++; was = is; }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }, [field, drawer, !!noFocusin]);
  const p = await page.evaluate((f) => { const r = document.querySelector(f).closest('.ff').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, field);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(100); await showKeyboard(page); await page.waitForTimeout(1500);
  const state = await page.evaluate(([f, d]) => { const i = document.querySelector(f), r = i.getBoundingClientRect();
    return { log: window.__log, lifts: window.__lifts, active: document.activeElement === i, sheet: document.documentElement.classList.contains('kb-sheet'), visible: r.bottom <= window.__H0 - 388 }; }, [field, drawer]);
  return { ctx, page, state, field };
}
for (const kind of ['card', 'och']) {
  for (const noFocusin of [false, true]) {
    test('749: справжній дотик після повернення (' + kind + (noFocusin ? ', 4а без focusin поля' : '') + ') — шторка фокусується раніше, поле піднято один раз', async ({ browser }) => {
      test.setTimeout(60000);
      const { ctx, page, state, field } = await returnTap(browser, kind, noFocusin);
      try {
        expect(state.log.slice(0, 2), 'фокус шторки перед click, очікування ще активне: ' + state.log.join(',')).toEqual(['sheet', 'click:true']);
        expect(state.active).toBe(true); expect(state.sheet).toBe(true); expect(state.visible).toBe(true); expect(state.lifts).toBe(1);
        if (noFocusin) { await page.evaluate((f) => document.querySelector(f).dispatchEvent(new FocusEvent('focusin', { bubbles: true })), field); await page.waitForTimeout(600); expect(await page.evaluate(() => window.__lifts)).toBe(1); }
        const ev = await events(page);
        expect(ev.some(e => e.variant === 'return-rest' && e.branch === 'rest-click' && (!noFocusin || e.by === 'no-focusin')), JSON.stringify(ev)).toBe(true);
      } finally { await ctx.close(); }
    });
  }
}
