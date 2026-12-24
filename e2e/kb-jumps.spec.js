// KB-JUMPS (Rev 2.32.720+, C): стрибки шторок з клавіатурою й плашка. Клавіатура емулюється через __vv (як sheet-motion-3).
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
const UA = devices['iPhone 14'].userAgent;

async function boot(browser, flag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript((f) => { window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; try { localStorage.setItem('budget-kb-motion-v2-off', f ? '0' : '1'); } catch (e) {} }, flag);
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
async function openCard(page) { await page.evaluate(() => { debts.forEach(d => { if (d.month === selectedMonth) d.deletedAt = new Date().toISOString(); }); debts = debts.filter(d => d.month !== selectedMonth); renderAll(); switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }); await page.waitForTimeout(900); }
const rec = (page, sel) => page.evaluate((sel) => { const el = document.querySelector(sel); window.__r = { rows: [], stop: false }; (function tick() { if (window.__r.stop) return; window.__r.rows.push({ top: el.getBoundingClientRect().top, sheet: document.documentElement.classList.contains('kb-sheet') }); requestAnimationFrame(tick); })(); }, sel);
const rec2 = (page) => page.evaluate(() => { const el = document.getElementById('card-debt-drawer'); window.__r2 = { rows: [], stop: false }; (function tick() { if (window.__r2.stop) return; const r = el.getBoundingClientRect(); window.__r2.rows.push({ t: r.top, b: r.bottom }); requestAnimationFrame(tick); })(); });
const recStop = (page) => page.evaluate(() => { window.__r.stop = true; return window.__r.rows; });

test('П4: «Боргу немає» з клавіатурою — закриття без стрибка в кінці', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await expect(page.locator('#cdd-nodebt')).toBeVisible();
  const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  await rec2(page);
  // порядок iOS: focusout → click у тому самому завданні, закриття шторки — пізніше
  await page.evaluate(() => { document.activeElement.blur(); cddNoDebt(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1200);
  const rows = await page.evaluate(() => { window.__r2.stop = true; return window.__r2.rows; });
  const h1 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  expect(Math.abs(h0 - h1), 'Rev 2.32.727: кнопка лишається, висота та сама').toBeLessThanOrEqual(0.5);
  const end = rows[rows.length - 1];
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i].t, 'верх лише вниз, кадр ' + i).toBeGreaterThanOrEqual(rows[i - 1].t - 0.5);
    expect(rows[i].b, 'низ не нижче спокою, кадр ' + i).toBeLessThanOrEqual(end.b + 0.5);
  }
  const lift = await page.evaluate(() => [document.documentElement.style.getPropertyValue('--sheet-lift'), getComputedStyle(document.getElementById('card-debt-drawer')).transform]);
  expect(parseFloat(lift[0]) || 0).toBe(0);
  await ctx.close();
});

test('П4: вміст виріс під час набору (з’явився рядок) — закриття так само без стрибків', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await page.locator('#cdd-balance').fill('5000'); await page.waitForTimeout(400);
  await rec(page, '#card-debt-drawer');
  await kbClose(page); await page.waitForTimeout(1200);
  const rows = await recStop(page);
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i].top, 'лише вниз, кадр ' + i).toBeGreaterThanOrEqual(rows[i - 1].top - 0.5);
    if (!rows[i].sheet && rows[i - 1].sheet) expect(Math.abs(rows[i].top - rows[i - 1].top), 'зняття kb-sheet без стрибка').toBeLessThanOrEqual(1);
  }
  await ctx.close();
});

for (const dir of ['open', 'close']) {
  test('П1: ' + (dir === 'open' ? 'розгортання' : 'згортання') + ' блоку «Картка» з клавіатурою — один рух: верх і кнопки без стрибка', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
    const toggle = () => page.evaluate(() => document.getElementById('cdd-cardrow').click());
    if (dir === 'close') { await toggle(); await page.waitForTimeout(900); }
    const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
    await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), b = d.querySelector('.cdd-actions'); window.__r = { rows: [], stop: false };
      const push = () => window.__r.rows.push([d.getBoundingClientRect().top, b.getBoundingClientRect().top]); push();
      (function tick() { if (window.__r.stop) return; push(); requestAnimationFrame(tick); })(); });
    await toggle(); await page.waitForTimeout(900);
    const rows = await recStop(page);
    const h1 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
    expect(Math.abs(h1 - h0), 'блок справді змінив висоту').toBeGreaterThan(20);
    [['верх', 0], ['кнопки', 1]].forEach(([name, k]) => {
      const a = rows[0][k], z = rows[rows.length - 1][k], sign = Math.sign(z - a);
      rows.forEach((r, i) => { expect(r[k], name + ' у межах [старт, кінець], кадр ' + i).toBeGreaterThanOrEqual(Math.min(a, z) - 1); expect(r[k], name + ', кадр ' + i).toBeLessThanOrEqual(Math.max(a, z) + 1); if (i) expect((r[k] - rows[i - 1][k]) * sign, name + ' в один бік, кадр ' + i).toBeGreaterThanOrEqual(-1); });
    });
    await ctx.close();
  });
}

// П3: плашка «Збережено» накриває перемикач місяця повністю (ширина +8 pt з кожного боку, по висоті — центр у центр, якщо інакше не накриває).
const rects = (page) => page.evaluate(() => { const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; }; const p = Array.from(document.querySelectorAll('.month-pill')).find(e => e.getBoundingClientRect().height > 0); return { pill: p ? R(p) : null, toast: R(document.querySelector('.success-toast')), vw: window.innerWidth }; });
const toast = async (page, o) => { await page.evaluate((o) => { document.querySelectorAll('.success-toast').forEach(e => e.remove()); successToastActive = null; showToast(o); }, o); await page.waitForTimeout(700); };
const covers = (g) => { expect(g.toast.l).toBeLessThanOrEqual(g.pill.l - 7.5); expect(g.toast.r).toBeGreaterThanOrEqual(g.pill.r + 7.5); expect(g.toast.t).toBeLessThanOrEqual(g.pill.t + 0.5); expect(g.toast.b).toBeGreaterThanOrEqual(g.pill.b - 0.5); expect(g.toast.r).toBeLessThanOrEqual(g.vw); expect(g.toast.l).toBeGreaterThanOrEqual(0); };
for (const width of [390, 320]) {
  test('П3: плашка накриває перемикач місяця, ' + width + ' pt', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser, false); await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => { switchTab('accounting'); }); await page.waitForTimeout(600);
    await toast(page, { title: 'Збережено', subtitle: 'Банк' }); covers(await rects(page));
    await toast(page, { title: 'Ок' }); covers(await rects(page));
    // перемикач нижче звичного (як із safe-area на iPhone) — капсула стає по його центру
    await page.evaluate(() => { document.querySelectorAll('.month-pill').forEach(p => { p.style.position = 'relative'; p.style.top = '40px'; }); });
    await toast(page, { title: 'Ок' }); const g = await rects(page); covers(g);
    expect(Math.abs((g.toast.t + g.toast.b) / 2 - (g.pill.t + g.pill.b) / 2)).toBeLessThanOrEqual(1);
    // без перемикача на екрані — ширина за вмістом, як раніше
    await page.evaluate(() => { document.querySelectorAll('.month-pill').forEach(p => p.classList.add('hidden')); });
    await toast(page, { title: 'Ок' }); expect((await rects(page)).toast.w).toBeLessThan(120);
    await ctx.close();
  });
}
test('П3: знімки (KJ_SHOTS)', async ({ browser }) => {
  test.skip(!process.env.KJ_SHOTS, 'лише для знімків');
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await boot(browser, false);
    await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); switchTab('accounting'); }, theme); await page.waitForTimeout(700);
    await toast(page, { title: 'Збережено', subtitle: 'Банк' });
    await page.screenshot({ path: process.env.KJ_SHOTS + '/' + theme + '-toast-390.png' });
    await ctx.close();
  }
});

test('П1: ОЧ із двома блоками — з’являється лише перемкнутий, «Договір» не блимає; подвійний дотик не лишає зайвої висоти', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openInst(page); await kbOpen(page, '#idd-pay');
  const r = await page.evaluate(() => { iddFoldSet('idd-cond-btn', false); document.getElementById('idd-cond-btn').click();
    const n = (id) => document.getElementById(id).nextElementSibling.getAnimations().length; return [n('idd-contract-btn'), n('idd-cond-btn')]; });
  expect(r[0], '«Договір» без анімацій').toBe(0);
  expect(r[1], '«Умови» проявляються').toBeGreaterThan(0);
  await page.waitForTimeout(900);
  // згорнути й одразу (до кінця руху) розгорнути: висота шторки = висота вмісту
  await page.evaluate(() => { document.getElementById('idd-cond-btn').click(); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { document.getElementById('idd-cond-btn').click(); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { document.getElementById('idd-cond-btn').click(); });
  await page.waitForTimeout(900);
  const h = await page.evaluate(() => { const d = document.getElementById('installment-drawer'), root = document.documentElement, fixed = d.offsetHeight, prev = d.style.height, pad = root.style.getPropertyValue('--kb-v2-pad'); d.style.height = ''; root.style.setProperty('--kb-v2-pad', '0px'); const natural = d.offsetHeight; d.style.height = prev; root.style.setProperty('--kb-v2-pad', pad); return [fixed, natural]; });
  expect(Math.abs(h[0] - h[1]), 'висота = вміст: ' + h).toBeLessThanOrEqual(1);
  await ctx.close();
});

test('П4: «Боргу немає» й одразу дотик до іншого поля — шторка не лишається зі старою висотою', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await page.evaluate(() => { document.activeElement.blur(); cddNoDebt(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(100);
  await kbOpen(page, '#cdd-limit').catch(async () => { await page.evaluate(() => document.getElementById('cdd-cardrow').click()); await page.waitForTimeout(400); await kbOpen(page, '#cdd-limit'); });
  const h = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), root = document.documentElement, fixed = d.offsetHeight, prev = d.style.height, pad = root.style.getPropertyValue('--kb-v2-pad'); d.style.height = ''; root.style.setProperty('--kb-v2-pad', '0px'); const natural = d.offsetHeight; d.style.height = prev; root.style.setProperty('--kb-v2-pad', pad); return [fixed, natural]; });
  expect(Math.abs(h[0] - h[1]), 'висота = вміст: ' + h).toBeLessThanOrEqual(1);
  await ctx.close();
});

// Rev 2.32.726 (KB-JUMPS-2): звіт MT-1223-3850 — підтвердження в діалозі повертало фокус у поле шторки, яка тут же закривалась.
for (const flow of ['discard', 'delete']) {
  test('726: підтвердження (' + flow + ') не фокусує поле шторки й не відкриває її знову', async ({ browser }) => {
    test.setTimeout(90000);
    const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
    await page.locator('#cdd-balance').fill('5000');
    if (flow === 'discard') { // клавіатура закривається, далі діалог
      await page.evaluate(() => requestCloseSheet('card-debt-drawer', 'cancel'));
      await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    } else await page.evaluate(() => deleteCardDebtFromDrawer()); // фокус ще в полі
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__f = []; document.addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('#card-debt-drawer')) window.__f.push(e.target.id); }, true); });
    await page.locator('#app-modal-confirm-btn').click();
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.__f), 'фокус у шторку не повертається').toEqual([]);
    expect(await page.evaluate(() => document.documentElement.classList.contains('kb-sheet'))).toBe(false);
    await ctx.close();
  });
}
test('726: «Продовжити редагування» як і раніше повертає фокус у поле', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await page.locator('#cdd-balance').fill('5000');
  await page.evaluate(() => requestCloseSheet('card-debt-drawer', 'cancel'));
  await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1500);
  await page.locator('#app-modal-cancel-btn').click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.activeElement.id)).toBe('cdd-balance');
  await ctx.close();
});

// Rev 2.32.727 (KB-JUMPS-2): кнопка «Боргу немає» не ховається, а вибирається — висота шторки не змінюється, рух закриття без стрибка.
test('727: «Боргу немає» — вибирається, скасовується, шторка не змінює висоту, низ і верх без стрибка', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  const chip = page.locator('#cdd-nodebt');
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  await rec2(page);
  await page.evaluate(() => { document.activeElement.blur(); cddNoDebt(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1800);
  const rows = await page.evaluate(() => { window.__r2.stop = true; return window.__r2.rows; });
  const last = rows[rows.length - 1];
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i].t, 'верх лише вниз, кадр ' + i).toBeGreaterThanOrEqual(rows[i - 1].t - 0.5);
    expect(rows[i].b, 'низ не нижче спокою, кадр ' + i).toBeLessThanOrEqual(last.b + 0.5);
  }
  expect(await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight)).toBe(h0);
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  expect(await page.inputValue('#cdd-balance')).toBe('0');
  await page.evaluate(() => cddNoDebt());
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  expect([await page.inputValue('#cdd-balance'), await page.inputValue('#cdd-minpay')]).toEqual(['', '']);
  await ctx.close();
});
test('727: набрана сума → «Боргу немає»: рядок «внесено» лишає своє місце, без стрибка', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  await page.locator('#cdd-balance').fill('5000'); await page.waitForTimeout(300);
  await kbClose(page); await page.waitForTimeout(1200);
  await kbOpen(page, '#cdd-balance'); // нова клавіатурна сесія вже з видимим рядком
  const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  await rec2(page);
  await page.evaluate(() => { document.activeElement.blur(); cddNoDebt(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1800);
  const rows = await page.evaluate(() => { window.__r2.stop = true; return window.__r2.rows; });
  const end = rows[rows.length - 1];
  for (let i = 1; i < rows.length; i++) expect(rows[i].b, 'низ не нижче спокою, кадр ' + i).toBeLessThanOrEqual(end.b + 0.5);
  expect(Math.abs(await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight) - h0)).toBeLessThanOrEqual(0.5);
  await expect(page.locator('#cdd-paid')).toBeDisabled();
  await page.evaluate(() => cddNoDebt()); // повернення: 5000 і активний перемикач
  expect((await page.inputValue('#cdd-balance')).replace(/\D/g, '')).toBe('5000');
  await expect(page.locator('#cdd-paid')).toBeEnabled();
  await ctx.close();
});

test('728: вибрана «Боргу немає» → ввели 500: вибір знято, висота та сама, перехід лише кольору', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page); await kbOpen(page, '#cdd-balance');
  const chip = page.locator('#cdd-nodebt'), h = () => page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  await page.evaluate(() => cddNoDebt()); await expect(chip).toHaveAttribute('aria-pressed', 'true');
  const h0 = await h();
  await page.locator('#cdd-balance').fill('500');
  await expect(chip).toHaveAttribute('aria-pressed', 'false'); await expect(chip).toBeVisible();
  expect(Math.abs(await h() - h0)).toBeLessThanOrEqual(0.5);
  expect(await chip.evaluate((e) => getComputedStyle(e).transitionDuration)).toContain('0.12s');
  await ctx.close();
});

test('729: у внесеному місяці стерли борг — рядок «внесено» лишається неактивним, висота та сама, низ без стрибка', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await boot(browser, true); await openCard(page);
  await page.locator('#cdd-balance').fill('5000'); await page.evaluate(() => saveCardDebtDrawer()); await page.waitForTimeout(900);
  await page.evaluate(() => openCardDebtEditor(0)); await page.waitForTimeout(900);
  await expect(page.locator('#cdd-paid')).toBeEnabled();
  await kbOpen(page, '#cdd-balance');
  const h0 = await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight);
  await rec2(page);
  await page.locator('#cdd-balance').fill(''); await kbClose(page); await page.waitForTimeout(1800);
  const rows = await page.evaluate(() => { window.__r2.stop = true; return window.__r2.rows; });
  const end = rows[rows.length - 1];
  for (let i = 1; i < rows.length; i++) expect(rows[i].b, 'низ не нижче спокою, кадр ' + i).toBeLessThanOrEqual(end.b + 0.5);
  expect(Math.abs(await page.evaluate(() => document.getElementById('card-debt-drawer').offsetHeight) - h0)).toBeLessThanOrEqual(0.5);
  await expect(page.locator('#cdd-paid-row')).toBeVisible(); await expect(page.locator('#cdd-paid')).toBeDisabled();
  await ctx.close();
});
