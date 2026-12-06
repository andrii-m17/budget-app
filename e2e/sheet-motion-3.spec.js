// SHEET-MOTION-3 (Rev 2.32.491, C): рух шторки з клавіатурою лише зсувами (kbMotionV2). Клавіатура емулюється через __vv (як fold-smooth.spec).
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
const UA = devices['iPhone 14'].userAgent;

async function boot(browser, flag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript((f) => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; if (f) { try { localStorage.setItem('budget-kb-motion-v2', '1'); } catch (e) {} } }, flag);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  // UA підміняється ПІСЛЯ завантаження: IS_IOS_RUNTIME лишається не-iOS (конвеєр без проксі-передачі фокуса, як у fold-smooth), а kbV2Eligible читає navigator у момент входу й бачить iPhone
  await page.evaluate((ua) => { Object.defineProperty(navigator, 'userAgent', { configurable: true, get() { return ua; } }); Object.defineProperty(navigator, 'platform', { configurable: true, get() { return 'iPhone'; } }); }, UA);
  return { ctx, page };
}
const sampler = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel); window.__sm = { rows: [], stop: false, t0: performance.now() };
  (function tick() { if (window.__sm.stop) return; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); window.__sm.rows.push([performance.now() - window.__sm.t0, r.top, r.height, cs.clipPath, cs.maxHeight]); requestAnimationFrame(tick); })();
}, sel);
const stop = (page) => page.evaluate(() => { window.__sm.stop = true; return window.__sm.rows; });
const stall = (page) => page.evaluate(() => { window.__stall = setInterval(() => { const t = performance.now(); while (performance.now() - t < 30); }, 70); });
const unstall = (page) => page.evaluate(() => clearInterval(window.__stall));
async function openInst(page) { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900); await page.evaluate(() => iddToggleFold('idd-contract-btn')); await page.waitForTimeout(700); } // поля — у блоці «Договір»
async function kbOpen(page, fieldSel) {
  await page.evaluate((f) => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, fieldSel);
  const bb = await page.locator(fieldSel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  const K = await page.evaluate(() => Math.round(window.__H0 * 0.4));
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900); return K;
}
const kbClose = (page) => page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('resize')); });

test('1. v2 вимкнено (за замовчуванням): клас kb-v2 не ставиться', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser, false); await openInst(page); await kbOpen(page, '#idd-pay');
  expect(await page.evaluate(() => document.documentElement.classList.contains('kb-v2'))).toBe(false);
  await ctx.close();
});
test('2. v2 увімкнено: відкриття — висота не змінюється, без clip-path, низ шторки не вище клавіатури, ряд кнопок над нею', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  const h0 = await page.evaluate(() => document.getElementById('installment-drawer').getBoundingClientRect().height);
  await sampler(page, '#installment-drawer'); const K = await kbOpen(page, '#idd-pay'); const rows = await stop(page);
  expect(await page.evaluate(() => document.documentElement.classList.contains('kb-v2'))).toBe(true);
  rows.forEach(r => { expect(Math.abs(r[2] - h0)).toBeLessThan(1); expect(r[3]).toBe('none'); });
  const kbTop = await page.evaluate(() => visualViewport.height);
  if (process.env.SM3_DBG) console.log('DBG', JSON.stringify(await page.evaluate(() => { const d = document.getElementById('installment-drawer'), b = d.querySelector('.och-actions'), rs = document.documentElement.style, br = b.getBoundingClientRect(), dr = d.getBoundingClientRect(); return { bar: rs.getPropertyValue('--kb-v2-bar'), end: rs.getPropertyValue('--kb-v2-end'), lift: rs.getPropertyValue('--sheet-lift'), mh: rs.getPropertyValue('--kb-v2-mh'), barTop: br.top, barBottom: br.bottom, dTop: dr.top, dBottom: dr.bottom, sT: d.scrollTop, sH: d.scrollHeight, cH: d.clientHeight, vv: visualViewport.height, barPos: getComputedStyle(b).position, barTr: getComputedStyle(b).transform }; }))); 
  if (process.env.SM3_SHOT) await page.screenshot({ path: process.env.SM3_SHOT });
  const g = await page.evaluate(() => { const d = document.getElementById('installment-drawer'), b = d.querySelector('.och-actions').getBoundingClientRect(), r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, barBottom: b.bottom }; });
  expect(g.top).toBeGreaterThanOrEqual(7);
  expect(g.barBottom).toBeLessThanOrEqual(kbTop + 1);
  await ctx.close();
});
test('3. v2: закриття з навантаженням головного потоку 30 мс — верх монотонний, висота стала, обрізання немає', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); await kbOpen(page, '#idd-pay');
  const h0 = await page.evaluate(() => document.getElementById('installment-drawer').getBoundingClientRect().height);
  await sampler(page, '#installment-drawer'); await stall(page); await kbClose(page); await page.waitForTimeout(900); await unstall(page);
  const rows = await stop(page);
  const mov = rows.filter(r => Math.abs(r[2] - h0) < 1);
  expect(mov.length).toBeGreaterThan(3);
  rows.forEach(r => expect(r[3]).toBe('none'));
  for (let i = 1; i < mov.length; i++) expect(mov[i][1]).toBeGreaterThanOrEqual(mov[i - 1][1] - 0.5);
  expect(await page.evaluate(() => document.documentElement.classList.contains('kb-v2'))).toBe(false);
  await ctx.close();
});

// KB-V2-REST (Rev 2.32.496) + KB-V2-BAR (Rev 2.32.497): кінець закриття = справжній спокій: прямокутники (left, top, width, height) полів, ряду кнопок, обох кнопок і «Видалити» не змінюються після зупинки шторки
const KINDS = {
  inst: { name: 'ОЧ', open: openInst, field: '#idd-pay', sels: ['#idd-initial', '#idd-term', '#installment-drawer .och-actions', '#installment-drawer .och-actions > button:nth-of-type(1)', '#installment-drawer .och-actions > button:nth-of-type(2)', '#idd-delete'] },
  card: { name: 'картка', open: async (page) => { await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }); await page.waitForTimeout(900); }, field: '#cdd-balance', sels: ['#cdd-balance', '#card-debt-drawer .cdd-actions', '#card-debt-drawer .cdd-actions > button:nth-of-type(1)', '#card-debt-drawer .cdd-actions > button:nth-of-type(2)'] },
};
for (const kind of ['inst', 'card']) {
  test('4. v2 (' + KINDS[kind].name + '): після зупинки закриття прямокутники полів, ряду кнопок і «Видалити» не змінюються (≤ 0,5 px)', async ({ browser }) => {
    test.setTimeout(90000);
    const K = KINDS[kind];
    const { ctx, page } = await boot(browser, true); await K.open(page); await kbOpen(page, K.field);
    await page.evaluate((sels) => {
      window.__rest = { rows: [], stop: false };
      (function tick() { if (window.__rest.stop) return; window.__rest.rows.push({ ks: document.documentElement.classList.contains('kb-sheet'), r: sels.map(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return b.height > 0 ? [b.left, b.top, b.width, b.height] : null; }) }); requestAnimationFrame(tick); })();
    }, K.sels);
    await kbClose(page); await page.waitForTimeout(1200);
    const rows = await page.evaluate(() => { window.__rest.stop = true; return window.__rest.rows; });
    let last = -1; rows.forEach((r, i) => { if (r.ks) last = i; });
    expect(last).toBeGreaterThan(2);
    const base = rows[last].r;
    for (let f = last + 1; f < rows.length; f++) rows[f].r.forEach((v, i) => { if (base[i] && v) v.forEach((n, k) => expect(Math.abs(n - base[i][k]), K.sels[i] + ' кадр +' + (f - last) + ' [left,top,width,height][' + k + ']: ' + base[i][k] + ' → ' + n).toBeLessThanOrEqual(0.5)); });
    await ctx.close();
  });
}

// KB-V2-BARBG (Rev 2.32.498): підкладка ряду кнопок на ширину шторки; після finishExit її нема; розмір і положення ряду не залежать від неї
for (const kind of ['inst', 'card']) {
  test('5. v2 (' + KINDS[kind].name + '): підкладка ряду кнопок = ширина шторки з клавіатурою, після закриття її нема', async ({ browser }) => {
    test.setTimeout(90000);
    const K = KINDS[kind], drawerSel = kind === 'inst' ? '#installment-drawer' : '#card-debt-drawer', barSel = drawerSel + (kind === 'inst' ? ' .och-actions' : ' .cdd-actions');
    const { ctx, page } = await boot(browser, true); await K.open(page); await kbOpen(page, K.field);
    const open = await page.evaluate(([d, b]) => { const dr = document.querySelector(d), bar = document.querySelector(b), cs = getComputedStyle(bar, '::before'), pos = getComputedStyle(bar).position; return { content: cs.content, pos: cs.position, w: parseFloat(cs.width), dw: dr.getBoundingClientRect().width, barPos: pos, barW: bar.getBoundingClientRect().width }; }, [drawerSel, barSel]);
    expect(open.pos).toBe('absolute');
    expect(Math.abs(open.w - open.dw)).toBeLessThanOrEqual(1.5);
    expect(open.w).toBeGreaterThan(open.barW);
    await kbClose(page); await page.waitForTimeout(1000);
    const after = await page.evaluate((b) => getComputedStyle(document.querySelector(b), '::before').content, barSel);
    expect(['none', 'normal']).toContain(after);
    await ctx.close();
  });
}

// KB-KEEP-FIELD (Rev 2.32.499): після закриття клавіатури останнє поле лишається повністю видимим над рядом кнопок із проміжком 16 pt (мінімальна прокрутка спокою), а коротка форма — ціль 0
test('6. v2 (ОЧ): закриття з фокусом у «Залишок за банком» — поле повністю над рядом кнопок із проміжком ≥ 16 pt', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await page.evaluate(() => { iddToggleFold('idd-cond-btn'); }); await page.waitForTimeout(600);
  await kbOpen(page, '#idd-balance');
  const info = await page.evaluate(() => ({ st: document.getElementById('installment-drawer').scrollTop, kb: document.documentElement.classList.contains('kb-v2') }));
  expect(info.kb).toBe(true);
  await kbClose(page); await page.waitForTimeout(1200);
  const r = await page.evaluate(() => { const f = document.getElementById('idd-balance').getBoundingClientRect(), bar = document.querySelector('#installment-drawer .och-actions').getBoundingClientRect(), dr = document.getElementById('installment-drawer'); return { fb: f.bottom, ft: f.top, barTop: bar.top, drTop: dr.getBoundingClientRect().top, st: dr.scrollTop, sh: dr.scrollHeight, ch: dr.clientHeight }; });
  console.log('KEEP', JSON.stringify(r));
  expect(r.fb, 'низ поля ' + r.fb + ' має бути ≤ верх ряду ' + r.barTop + ' − 16').toBeLessThanOrEqual(r.barTop - 16 + 0.5);
  expect(r.ft).toBeGreaterThanOrEqual(r.drTop);
  await ctx.close();
});
test('7. v2 (картка): коротка форма — після закриття прокрутка 0, поле на місці', async ({ browser }) => {
  test.setTimeout(90000);
  const K = KINDS.card; const { ctx, page } = await boot(browser, true); await K.open(page); await kbOpen(page, K.field);
  await kbClose(page); await page.waitForTimeout(1200);
  const st = await page.evaluate(() => document.getElementById('card-debt-drawer').scrollTop);
  expect(st).toBe(0);
  await ctx.close();
});

// KB-TAP-FIELD (Rev 2.32.500): дотик до поля при відкритій клавіатурі = правило 48 пт до верху підкладки, плавно (не одним кадром)
for (const frac of [0.6, 0.3]) {
  test('8. v2 (ОЧ): дотик до «Платіж/міс» (поле посеред форми) при видимості ≈ ' + Math.round(frac * 100) + ' % — низ поля ≤ верх підкладки − 48 pt, рух плавний', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser, true); await openInst(page);
    await page.evaluate(() => { iddToggleFold('idd-cond-btn'); }); await page.waitForTimeout(600);
    await kbOpen(page, '#idd-term');
    // ставимо прокрутку так, щоб видима частина поля над підкладкою = frac
    await page.evaluate((fr) => {
      const dr = document.getElementById('installment-drawer'), f = document.getElementById('idd-pay').closest('.ff') || document.getElementById('idd-pay'), bar = dr.querySelector('.och-actions');
      const bk = bar.getBoundingClientRect().top - 8, r = f.getBoundingClientRect();
      dr.scrollTop += (r.top + r.height * fr) - bk; // верх поля + fr·h = верх підкладки
    }, frac);
    await page.waitForTimeout(300);
    const pos = await page.evaluate(() => { const r = document.getElementById('idd-pay').closest('.ff').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 6, top: r.top, bottom: r.bottom }; });
    await page.evaluate(() => { window.__tap = { rows: [], stop: false }; (function tick() { if (window.__tap.stop) return; const r = document.getElementById('idd-pay').getBoundingClientRect(); window.__tap.rows.push(r.bottom); requestAnimationFrame(tick); })(); });
    await page.touchscreen.tap(pos.x, pos.y);
    await page.waitForTimeout(900);
    const res = await page.evaluate(() => { window.__tap.stop = true; const dr = document.getElementById('installment-drawer'), f = document.getElementById('idd-pay').closest('.ff').getBoundingClientRect(), bar = dr.querySelector('.och-actions').getBoundingClientRect(); return { rows: window.__tap.rows, fb: f.bottom, bk: bar.top - 8, atEnd: dr.scrollTop >= dr.scrollHeight - dr.clientHeight - 1, active: document.activeElement.id }; });
    console.log('TAP', frac, JSON.stringify({ fb: res.fb, bk: res.bk, atEnd: res.atEnd, active: res.active }));
    expect(res.active).toBe('idd-pay');
    expect(res.fb <= res.bk - 48 + 0.5 || (res.atEnd && res.fb <= res.bk)).toBe(true);
    const total = Math.abs(res.rows[0] - res.rows[res.rows.length - 1]);
    let maxStep = 0; for (let i = 1; i < res.rows.length; i++) maxStep = Math.max(maxStep, Math.abs(res.rows[i] - res.rows[i - 1]));
    console.log('STEP', frac, total, maxStep);
    if (total > 20) expect(maxStep).toBeLessThanOrEqual(total * 0.4);
    await ctx.close();
  });
}

// KB-CARET (Rev 2.32.501): під час прокрутки до поля курсор прозорий від фокуса до кінця руху; після руху — видимий і setSelectionRange; без руху курсор не ховається
async function caretRun(page, fieldId, frac) {
  await page.evaluate(([id, fr]) => {
    if (fr == null) { const dr = document.getElementById('installment-drawer'), r = document.getElementById(id).closest('.ff').getBoundingClientRect(); dr.scrollTop += r.top - (dr.getBoundingClientRect().top + 150); }
    if (fr != null) { const dr = document.getElementById('installment-drawer'), f = document.getElementById(id).closest('.ff'), bar = dr.querySelector('.och-actions'); const bk = bar.getBoundingClientRect().top - 8, r = f.getBoundingClientRect(); dr.scrollTop += (r.top + r.height * fr) - bk; }
  }, [fieldId, frac]);
  await page.waitForTimeout(300);
  const pos = await page.evaluate((id) => { const r = document.getElementById(id).closest('.ff').getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(r.bottom - 6, r.top + 6) }; }, fieldId);
  await page.evaluate((id) => {
    const el = document.getElementById(id); window.__c = { ssr: 0, atFocus: null, rows: [], stop: false, t0: performance.now(), focusT: null };
    const orig = HTMLInputElement.prototype.setSelectionRange; HTMLInputElement.prototype.setSelectionRange = function () { if (this === el) window.__c.ssr++; return orig.apply(this, arguments); };
    el.addEventListener('focus', () => { window.__c.focusT = performance.now(); window.__c.atFocus = getComputedStyle(el).caretColor; }, true);
    (function tick() { if (window.__c.stop) return; window.__c.rows.push([performance.now() - window.__c.t0, getComputedStyle(el).caretColor, document.activeElement === el]); requestAnimationFrame(tick); })();
  }, fieldId);
  await page.touchscreen.tap(pos.x, pos.y); await page.waitForTimeout(1000);
  return page.evaluate(() => { window.__c.stop = true; return window.__c; });
}
const isTransp = (c) => /^rgba\(0, 0, 0, 0\)$|^transparent$/.test(c);
test('9. v2 (ОЧ): дотик до поля з прокруткою — курсор прозорий від фокуса до кінця руху, потім видимий + setSelectionRange', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await page.evaluate(() => { iddToggleFold('idd-cond-btn'); }); await page.waitForTimeout(600);
  await kbOpen(page, '#idd-term');
  const c = await caretRun(page, 'idd-pay', 0.5);
  expect(c.focusT).not.toBeNull();
  const fr = c.rows.filter(r => r[2]); expect(fr.length).toBeGreaterThan(3);
  expect(isTransp(fr[0][1]), 'перший кадр з фокусом: ' + fr[0][1]).toBe(true);
  expect(isTransp(fr[fr.length - 1][1]), 'наприкінці курсор видимий: ' + fr[fr.length - 1][1]).toBe(false);
  expect(c.ssr).toBeGreaterThan(0);
  await ctx.close();
});
test('10. v2 (ОЧ): дотик до видимого поля без прокрутки — курсор не ховається', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await page.evaluate(() => { iddToggleFold('idd-cond-btn'); }); await page.waitForTimeout(600);
  await kbOpen(page, '#idd-term');
  const c = await caretRun(page, 'idd-pay', null);
  expect(c.focusT).not.toBeNull();
  expect(c.rows.filter(r => r[2]).every(r => !isTransp(r[1]))).toBe(true);
  await ctx.close();
});

// Rev 2.32.508 (KB-RESUME-V2, C): v2 — шторка на виході й поверненні не рухається; дотик по полю → клавіатура без зсуву сторінки.
const rects508 = (page) => page.evaluate(() => { const r = (el) => { const b = el.getBoundingClientRect(); return [b.top, b.height, b.left, b.width].map(v => Math.round(v * 10) / 10); }; const d = document.getElementById('installment-drawer'), f = document.getElementById('idd-pay'), bar = d.querySelector('.och-actions'); return { d: r(d), f: r(f), bar: r(bar), lift: parseFloat(document.documentElement.style.getPropertyValue('--sheet-lift')) || 0, keep: document.documentElement.classList.contains('kb-keep') }; });
const vis508 = (page, v) => page.evaluate((vis) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); document.dispatchEvent(new Event('visibilitychange')); }, v);
test('14. KB-RESUME-V2/а: ОЧ v2, вихід (blur, vv повна, hidden) і повернення — прямокутники шторки, поля й ряду кнопок до = після (≤ 0,5 px), підйом без анімації (kb-resume-lift немає), керування лишається піднятим', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); await kbOpen(page, '#idd-pay');
  await page.evaluate(() => { recBuf.length = 0; });
  const before = await rects508(page);
  expect(before.lift).toBeGreaterThan(50);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await vis508(page, 'hidden'); await page.waitForTimeout(900);
  const away = await rects508(page);
  await vis508(page, 'visible');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const rows = []; for (let i = 0; i < 12; i++) { rows.push(await rects508(page)); await page.waitForTimeout(50); }
  const lastRow = rows[rows.length - 1];
  [away, ...rows].forEach((s, i) => { ['d', 'f', 'bar'].forEach(k => s[k].forEach((v, j) => expect(Math.abs(v - before[k][j]), 'крок ' + i + ' ' + k + '[' + j + ']').toBeLessThanOrEqual(0.5))); });
  expect(lastRow.keep).toBe(true);
  const ev = await page.evaluate(() => recBuf.filter(e => e.type === 'kb-resume-lift').length);
  expect(ev).toBe(0);
  await ctx.close();
});
test('15. KB-RESUME-V2/б: після повернення дотик по тому самому полю → клавіатура (коротка vv): поле над підкладкою з відступом ≥ 48 пт, сторінка не зсунулась (vvOffsetTop 0, scrollY 0), шторка не рухалась більше 1 px', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); const K = await kbOpen(page, '#idd-pay');
  const before = await rects508(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await vis508(page, 'hidden'); await page.waitForTimeout(500);
  await vis508(page, 'visible'); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(600);
  const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900);
  const after = await rects508(page);
  const m = await page.evaluate(() => { const f = document.getElementById('idd-pay').getBoundingClientRect(), d = document.getElementById('installment-drawer'), bar = d.querySelector('.och-actions').getBoundingClientRect(); return { gap: Math.round(bar.top - f.bottom), off: window.visualViewport.offsetTop, sy: window.scrollY, active: document.activeElement.id }; });
  expect(m.active).toBe('idd-pay'); expect(m.off).toBe(0); expect(m.sy).toBe(0);
  expect(m.gap, JSON.stringify(m)).toBeGreaterThanOrEqual(16);
  expect(Math.abs(after.d[0] - before.d[0]), JSON.stringify({ before: before.d, after: after.d })).toBeLessThanOrEqual(1);
  await ctx.close();
});
test('16. KB-RESUME-V2-2: ОЧ v2, після повернення дотик по полю, клавіатура приходить через 1100 мс — шторка не закривається, поле у фокусі, шторка на місці (≤ 1 px)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); const K = await kbOpen(page, '#idd-pay');
  const before = await rects508(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await vis508(page, 'hidden'); await page.waitForTimeout(400);
  await vis508(page, 'visible'); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(600);
  const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(1100);
  expect(await page.evaluate(() => document.getElementById('installment-drawer').classList.contains('open') && document.documentElement.classList.contains('kb-sheet')), 'шторка ще піднята до приходу клавіатури').toBe(true);
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900);
  const after = await rects508(page);
  const m = await page.evaluate(() => ({ open: document.getElementById('installment-drawer').classList.contains('open'), kbSheet: document.documentElement.classList.contains('kb-sheet'), active: document.activeElement.id }));
  expect(m.open && m.kbSheet && m.active === 'idd-pay', JSON.stringify(m)).toBe(true);
  expect(Math.abs(after.d[0] - before.d[0]), JSON.stringify({ b: before.d, a: after.d })).toBeLessThanOrEqual(1);
  await ctx.close();
});
// Rev 2.32.518 (REVERT-513): допоміжне для тестів нижче (раніше жило серед тестів 513): швидкий вихід — blur, vv повна, hidden, через 50 мс visible.
const leave513 = async (page, fullVv) => {
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate((f) => { window.__vv.h = f ? null : window.__vv.h; window.visualViewport.dispatchEvent(new Event('resize')); }, fullVv);
  await vis508(page, 'hidden'); await page.waitForTimeout(50);
  await vis508(page, 'visible');
};
// Rev 2.32.515 (KB-OCH-FIRST-TAP, C): після повернення в ОЧ (v2) вікно ще неактивне (hasFocus false): перший дотик по полю не перехоплюється — жодного програмного focus() до нативного, фокус ставить iOS.
const focusSpy515 = (page, id) => page.evaluate((fid) => { window.__fc = 0; const o = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(){ if (this.id === fid) { window.__fc++; } return o.apply(this, arguments); }; }, id);
test('17. KB-OCH-FIRST-TAP/а: ОЧ v2, шторка відкрита без клавіатури, document.hasFocus() false — перший дотик по полю без програмного focus() (фокус нативний, один раз)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); // Rev 2.32.518 (REVERT-513): шторка відкрита без клавіатури, перший дотик — шлях перехоплення (після повернення з keep-lift дотик нативний за іншим правилом)
  await page.evaluate(() => { document.hasFocus = () => false; });
  await focusSpy515(page, 'idd-pay');
  const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ fc: window.__fc, active: document.activeElement && document.activeElement.id }));
  expect(r.fc, JSON.stringify(r)).toBe(0);
  expect(r.active, JSON.stringify(r)).toBe('idd-pay');
  await ctx.close();
});
test('18. KB-OCH-FIRST-TAP (контроль): вікно активне (hasFocus true) — перший дотик по полю ОЧ іде звичним перехопленням (програмний focus() є)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await page.evaluate(() => { document.hasFocus = () => true; });
  await focusSpy515(page, 'idd-pay');
  const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ fc: window.__fc, active: document.activeElement && document.activeElement.id }));
  expect(r.fc, JSON.stringify(r)).toBeGreaterThan(0);
  expect(r.active, JSON.stringify(r)).toBe('idd-pay');
  await ctx.close();
});
// Rev 2.32.516 (TABBAR-STAY, C): таббар не ховається й під піднятою шторкою v2 (його накриває підкладка шторки й клавіатура).
test('19. TABBAR-STAY/б: ОЧ v2, клавіатура відкрита (kb-sheet, kb-open) — таббар не прихований (display, visibility, opacity), прямокутник не змінився', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  const box = () => page.evaluate(() => { const n = document.querySelector('nav.tabbar'), cs = getComputedStyle(n), r = document.querySelector('.tabbar-glass').getBoundingClientRect(); return { display: cs.display, vis: cs.visibility, op: cs.opacity, r: [r.top, r.left, r.width, r.height].map(v => Math.round(v * 10) / 10) }; });
  const before = await box();
  await kbOpen(page, '#idd-pay'); await page.waitForTimeout(500);
  const after = await box();
  expect(await page.evaluate(() => document.documentElement.classList.contains('kb-sheet') && document.body.classList.contains('kb-open'))).toBe(true);
  expect(after.display + after.vis + after.op, JSON.stringify(after)).toBe('blockvisible0'); // Rev 2.32.517 (TABBAR-FOCUS-CSS): на місці, але прозорий при полі у фокусі
  expect(JSON.stringify(after.r), JSON.stringify({ before, after })).toBe(JSON.stringify(before.r));
  await ctx.close();
});
test('20. TABBAR-FOCUS-CSS (ОЧ): фокус у полі ОЧ → opacity таббара 0, blur → 1', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  const op = () => page.evaluate(() => getComputedStyle(document.querySelector('nav.tabbar')).opacity);
  expect(await op()).toBe('1');
  await page.evaluate(() => document.getElementById('idd-pay').focus()); await page.waitForTimeout(400);
  expect(await op(), 'фокус').toBe('0');
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(400);
  expect(await op(), 'blur').toBe('1');
  await ctx.close();
});
// Rev 2.32.518 (REVERT-513): шторка ОЧ знову лишається піднятою на виході (keep-lift 508): 513 робилася лише заради таббара, а його тепер не ховає kb-open (516) і CSS (517); без keep-lift iOS на першому відкритті після повернення зсував екран на 139 пт (jumpMax/panMax 139 у 4 з 7 повернень, звіт MT-1205-9961).
test('21. REVERT-513/а: ОЧ v2, hidden і за 50 мс visible з повною vv — шторка лишається піднятою (прямокутник ±1), таббар видимий (opacity 1, поле без фокусу)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); await kbOpen(page, '#idd-pay');
  const before = await rects508(page);
  await leave513(page, true); await page.waitForTimeout(600);
  const after = await rects508(page);
  const m = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, op: getComputedStyle(document.querySelector('nav.tabbar')).opacity }));
  expect(Math.abs(after.d[0] - before.d[0]), JSON.stringify({ b: before.d, a: after.d })).toBeLessThanOrEqual(1);
  expect(after.keep, JSON.stringify(after)).toBe(true);
  expect(m.active).not.toBe('idd-pay'); expect(m.op, 'фокусу в полі немає — таббар видимий').toBe('1');
  await ctx.close();
});
test('22. REVERT-513/б: після цього перший дотик по полю (hasFocus false) — нативний фокус, клавіатура, pan 0', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); const K = await kbOpen(page, '#idd-pay');
  await leave513(page, true); await page.waitForTimeout(600);
  await page.evaluate(() => { document.hasFocus = () => false; });
  const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(900);
  const m = await page.evaluate(() => ({ active: document.activeElement.id, sheet: document.documentElement.classList.contains('kb-sheet'), sy: Math.round(window.scrollY), off: Math.round(window.visualViewport.offsetTop) }));
  expect(m.active + ' ' + m.sheet, JSON.stringify(m)).toBe('idd-pay true'); expect(m.sy).toBe(0); expect(m.off).toBe(0);
  await ctx.close();
});
// Rev 2.32.520 (KB-SCROLL-ONE, C): дотик по нижньому полю зі спокою — підйом шторки і прокрутка до поля одним рухом (прокрутка стартує разом із підйомом, а не через ≈ 340 мс запасною перевіркою). Форма «вміщується» (scrollHeight = clientHeight у спокої), як на пристрої: на моку ховаємо зайві блоки.
const fitDrawer520 = (page, drawerSel, fieldSel) => page.evaluate(({ dsel, fsel }) => { const d = document.querySelector(dsel), f = document.querySelector(fsel); const c = Array.from(d.querySelectorAll(':scope > *, :scope > * > *')).reverse(); for (const k of c) { if (d.scrollHeight <= d.clientHeight + 0.5) break; if (k.contains(f) || k.querySelector('.och-actions, .cdd-actions') || k.matches('.och-actions, .cdd-actions, .drawer-head, .drawer-handle, .drawer-grab')) continue; k.style.display = 'none'; } return { sh: d.scrollHeight, ch: d.clientHeight }; }, { dsel: drawerSel, fsel: fieldSel });
const tapScroll520 = async (page, drawerSel, fieldSel, kbFrac = 0.46) => {
  await page.evaluate(() => { recBuf.length = 0; });
  const bb = await page.locator(fieldSel).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(100);
  const K = await page.evaluate((fr) => Math.round(window.__H0 * fr), kbFrac);
  await page.evaluate((k) => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
  await page.waitForTimeout(1200);
  return page.evaluate((dsel) => ({ vv: recBuf.filter(e => e.type === 'kb-vv-resize').map(e => e.t), fs: recBuf.filter(e => e.type === 'field-scroll').map(e => [e.t, e.delta]), st: Math.round(document.querySelector(dsel).scrollTop) }), drawerSel);
};
for (const [name, openF, dsel, fsel] of [['ОЧ idd-pay', async (page) => { await openInst(page); }, '#installment-drawer', '#idd-pay'], ['картка cdd-limit', async (page) => { await KINDS.card.open(page); }, '#card-debt-drawer', '#cdd-limit']]) {
  test('23. KB-SCROLL-ONE: ' + name + ' зі спокою — field-scroll стартує разом з підйомом (≤ 60 мс від kb-vv-resize), одна прокрутка, кінцевий scrollTop = її дельта', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser, true); await openF(page);
    const fit = await fitDrawer520(page, dsel, fsel);
    expect(fit.sh, JSON.stringify(fit)).toBeLessThanOrEqual(fit.ch + 1);
    const bb0 = await page.locator(fsel).boundingBox(); expect(bb0.y).toBeLessThan(800);
    const r = await tapScroll520(page, dsel, fsel, dsel === '#card-debt-drawer' ? 0.6 : 0.46);
    // ОЧ: прокрутка обов'язкова й одна; картка на моку (форма коротка) може не потребувати прокрутки зовсім — тоді перевіряємо лише, що пізньої другої прокрутки немає
    if (dsel === '#installment-drawer') { expect(r.fs.length, JSON.stringify(r)).toBe(1); }
    else { expect(r.fs.length, JSON.stringify(r)).toBeLessThanOrEqual(1); }
    r.fs.forEach(f => expect(f[0] - r.vv[r.vv.length - 1], JSON.stringify(r)).toBeLessThanOrEqual(60));
    if (r.fs.length) expect(Math.abs(r.st - r.fs[0][1]), JSON.stringify(r)).toBeLessThanOrEqual(2);
    await ctx.close();
  });
}
test('24. KB-SCROLL-ONE (контроль): поле над клавіатурою без потреби в прокрутці — лише підйом, field-scroll немає', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await fitDrawer520(page, '#installment-drawer', '#idd-initial');
  await page.evaluate(() => { const d = document.getElementById('installment-drawer'); Array.from(d.querySelectorAll('.ff')).forEach(f => { if (!f.contains(document.getElementById('idd-initial'))) f.style.display = 'none'; }); });
  const r = await tapScroll520(page, '#installment-drawer', '#idd-initial');
  expect(r.fs.length, JSON.stringify(r)).toBe(0);
  await ctx.close();
});

// Rev 2.32.523 (KB-KIND-SCROLL, C): відео власника 06.12 (ОЧ, v2): клавіатура відкрита в текстовому полі «Назва», дотик до числового «Платіж/міс» (тип клавіатури змінюється) — прокрутка до поля стартувала лише через ≈ 340 мс запасною перевіркою kbEnsureFieldVisible (перший видимий крок 32 % шляху = ривок). Тепер прокрутка стартує одразу на фокусі, як для поля того самого типу.
test('25. KB-KIND-SCROLL: ОЧ v2, клавіатура в текстовому полі, дотик до числового «Платіж/міс» під підкладкою — рух поля стартує ≤ 60 мс від фокуса, одна прокрутка, плавно, низ поля ≤ верх підкладки − 48 (або кінець прокрутки)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await page.evaluate(() => { iddToggleFold('idd-cond-btn'); }); await page.waitForTimeout(600);
  await kbOpen(page, '#iddfielda1');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('iddfielda1');
  await page.evaluate(() => { const dr = document.getElementById('installment-drawer'), f = document.getElementById('idd-pay').closest('.ff'), bar = dr.querySelector('.och-actions'); const bk = bar.getBoundingClientRect().top - 8, r = f.getBoundingClientRect(); dr.scrollTop += (r.top + r.height * 0.3) - bk; });
  await page.waitForTimeout(400);
  const pos = await page.evaluate(() => { const r = document.getElementById('idd-pay').closest('.ff').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 6 }; });
  await page.evaluate(() => { recBuf.length = 0; const el = document.getElementById('idd-pay'); window.__k = { rows: [], stop: false, focusT: null }; el.addEventListener('focus', () => { window.__k.focusT = performance.now(); }, true); (function tick() { if (window.__k.stop) return; window.__k.rows.push([performance.now(), el.getBoundingClientRect().bottom]); requestAnimationFrame(tick); })(); });
  await page.touchscreen.tap(pos.x, pos.y);
  await page.waitForTimeout(1000);
  const res = await page.evaluate(() => { window.__k.stop = true; const dr = document.getElementById('installment-drawer'), f = document.getElementById('idd-pay').closest('.ff').getBoundingClientRect(), bar = dr.querySelector('.och-actions').getBoundingClientRect(); return { k: window.__k, fs: recBuf.filter(e => e.type === 'field-scroll').length, fb: f.bottom, bk: bar.top - 8, atEnd: dr.scrollTop >= dr.scrollHeight - dr.clientHeight - 1, active: document.activeElement.id }; });
  expect(res.active).toBe('idd-pay');
  expect(res.k.focusT).not.toBeNull();
  const rows = res.k.rows, b0 = rows[0][1];
  const firstMove = rows.find(r => Math.abs(r[1] - b0) > 0.5);
  const info = JSON.stringify({ fs: res.fs, fb: res.fb, bk: res.bk, firstMoveAfterFocus: firstMove ? Math.round(firstMove[0] - res.k.focusT) : null });
  expect(firstMove, info).toBeTruthy();
  expect(firstMove[0] - res.k.focusT, info).toBeLessThanOrEqual(60);
  expect(res.fs, info).toBe(1);
  expect(res.fb <= res.bk - 48 + 0.5 || (res.atEnd && res.fb <= res.bk), info).toBe(true);
  const total = Math.abs(rows[0][1] - rows[rows.length - 1][1]); let maxStep = 0; for (let i = 1; i < rows.length; i++) maxStep = Math.max(maxStep, Math.abs(rows[i][1] - rows[i - 1][1]));
  if (total > 20) expect(maxStep, info).toBeLessThanOrEqual(total * 0.4);
  await ctx.close();
});
// Rev 2.32.525 (KB-TAP-FRAME, C): відео власника 06.12 (ОЧ, v2, 2.32.523): дотик «Платіж/міс» → «Залишок за банком» (тип той самий) — перший видимий кадр прокрутки вже на 71 % шляху (34 з 48 пт), далі хвіст 6, 3, 2, 1 пт: годинник анімації пішов від створення у focusin, а перший кадр після фокуса iOS показала на ≈ 70 мс пізніше. Тепер прокрутка до поля при дотику створюється в першому кадрі після фокуса (rAF), а не синхронно в обробнику фокуса. Chromium затримки показу не відтворює, тому тест перевіряє саме момент створення.
test('26. KB-TAP-FRAME: ОЧ v2, дотик із «Платіж/міс» на «Залишок за банком» — прокрутка до поля не створюється синхронно у фокусі, а стартує в наступному кадрі; одна прокрутка, плавно, низ поля ≤ верх підкладки − 48 (або кінець прокрутки)', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page);
  await page.evaluate(() => { iddToggleFold('idd-cond-btn'); }); await page.waitForTimeout(600);
  await kbOpen(page, '#idd-pay');
  await page.evaluate(() => { const dr = document.getElementById('installment-drawer'), f = document.getElementById('idd-balance').closest('.ff'), bar = dr.querySelector('.och-actions'); const bk = bar.getBoundingClientRect().top - 8, r = f.getBoundingClientRect(); dr.scrollTop += r.bottom - (bk - 10); });
  await page.waitForTimeout(400);
  const pos = await page.evaluate(() => { const r = document.getElementById('idd-balance').closest('.ff').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; });
  await page.evaluate(() => { recBuf.length = 0; const el = document.getElementById('idd-balance'); window.__k = { rows: [], stop: false, syncFs: null }; window.addEventListener('focusin', (e) => { if (e.target === el) window.__k.syncFs = recBuf.filter(x => x.type === 'field-scroll').length; }); (function tick() { if (window.__k.stop) return; window.__k.rows.push(el.getBoundingClientRect().bottom); requestAnimationFrame(tick); })(); });
  await page.touchscreen.tap(pos.x, pos.y);
  await page.waitForTimeout(1000);
  const res = await page.evaluate(() => { window.__k.stop = true; const dr = document.getElementById('installment-drawer'), f = document.getElementById('idd-balance').closest('.ff').getBoundingClientRect(), bar = dr.querySelector('.och-actions').getBoundingClientRect(); return { k: window.__k, fs: recBuf.filter(e => e.type === 'field-scroll').length, fb: f.bottom, bk: bar.top - 8, atEnd: dr.scrollTop >= dr.scrollHeight - dr.clientHeight - 1, active: document.activeElement.id }; });
  const info = JSON.stringify({ syncFs: res.k.syncFs, fs: res.fs, fb: res.fb, bk: res.bk, atEnd: res.atEnd });
  expect(res.active).toBe('idd-balance');
  expect(res.k.syncFs, info).toBe(0);
  expect(res.fs, info).toBe(1);
  expect(res.fb <= res.bk - 48 + 0.5 || (res.atEnd && res.fb <= res.bk), info).toBe(true);
  const rows = res.k.rows, total = Math.abs(rows[0] - rows[rows.length - 1]); let maxStep = 0; for (let i = 1; i < rows.length; i++) maxStep = Math.max(maxStep, Math.abs(rows[i] - rows[i - 1]));
  if (total > 20) expect(maxStep, info).toBeLessThanOrEqual(total * 0.4);
  await ctx.close();
});
