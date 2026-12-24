// SHEET-5553 (Крок 0, без змін коду): звіт MT-1202-5553. S1 — порожня прокрутка картки з клавіатурою (test.fail: падає на поточному коді, знімається разом із виправленням); S2 — захисник: видимий верх шторки при закритті клавіатури з ростом висоти (clip-path) не від'ємний і монотонний, хоча drawerTop у записі від'ємний.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const PORT = process.env.E2E_PORT || '8935';
async function boot(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage(); await installClock(page);
  await page.addInitScript(() => { try{ localStorage.setItem('budget-kb-motion-v2-off', '1'); }catch(e){} window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get() { return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get() { return window.__vv.top; } }); });
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); openCardDebtEditor(0); }); await page.waitForTimeout(900);
  return { ctx, page };
}
const kbOpen = async (page) => {
  const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(900);
};

test('S1. картка з клавіатурою, блок згорнутий: область прокрутки не довша за вміст (зараз +1 пт → шторка «гойдається» на iOS)', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  const m = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); return { cls: document.documentElement.className, max: d.scrollHeight - d.clientHeight, oy: getComputedStyle(d).overflowY }; });
  expect(m.cls).toContain('kb-sheet');
  expect(m.max <= 0 || m.oy === 'hidden', 'не прокручується: вміст ≤ висоти або overflow-y:hidden (надлишок ' + m.max + ' пт)').toBe(true);
  await ctx.close();
});

test('S2. закриття клавіатури з розгорнутим блоком: видимий верх (розмітка + clip-path) ≥ 8 і лише вниз, хоча верх розмітки від’ємний', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(900);
  await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); window.__r = { rows: [], stop: false };
    (function loop() { if (window.__r.stop) return; requestAnimationFrame(() => { const r = d.getBoundingClientRect(), m = /inset\(\s*([\d.]+)px/.exec(getComputedStyle(d).clipPath || ''); window.__r.rows.push([r.top, r.top + (m ? parseFloat(m[1]) : 0)]); loop(); }); })(); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(700);
  const rows = await page.evaluate(() => { window.__r.stop = true; return window.__r.rows; });
  expect(Math.min(...rows.map(r => r[0])), 'верх розмітки (те, що пише sheet-close як drawerTop) виходить за екран').toBeLessThan(0);
  const vis = rows.map(r => r[1]);
  expect(Math.min(...vis), 'видимий верх не вище 8 пт').toBeGreaterThanOrEqual(7);
  for (let i = 1; i < vis.length; i++) expect(vis[i] - vis[i - 1], 'видимий верх лише вниз, кадр ' + i).toBeGreaterThanOrEqual(-1);
  await ctx.close();
});

// Rev 2.32.474 (SHEET-FIT, C): розгорнута «Картка» (надлишок > відступу) лишається прокручуваною, але без пружного відскоку; шторка входу не зачеплена.
test('S3. картка з розгорнутою «Карткою» і клавіатурою: прокрутка лишається, overscroll-behavior-y:none; шторка входу без змін', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(900);
  await page.evaluate(() => document.getElementById('card-debt-drawer').dispatchEvent(new Event('touchstart', { bubbles: true }))); await page.waitForTimeout(100);
  const m = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), p = document.getElementById('profile-drawer'); return { max: d.scrollHeight - d.clientHeight, oy: getComputedStyle(d).overflowY, ob: getComputedStyle(d).overscrollBehaviorY, nos: d.classList.contains('sheet-noscroll'), pob: getComputedStyle(p).overscrollBehaviorY }; });
  expect(m.max, 'розгорнутий блок: є що прокручувати').toBeGreaterThan(16);
  expect(m.nos).toBe(false); expect(m.oy).toBe('auto'); expect(m.ob).toBe('none');
  expect(m.pob, 'вхід: лишається contain').toBe('contain');
  await ctx.close();
});

// Rev 2.32.475 (SHEET-FIT рев. 2, C): поле з фокусом повністю видно над закріпленими кнопками з запасом 8 пт. ОЧ, фокус у «Платіж/міс» (звіт MT-1202-9767).
async function bootOch(browser, vvFrac) {
  const { ctx, page } = await boot(browser);
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); requestCloseSheet('card-debt-drawer', 'close'); }); await page.waitForTimeout(700);
  await page.evaluate(() => { switchAccountingTab('installments'); openInstallmentEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => { iddFoldSet('idd-contract-btn', true); iddFoldSet('idd-cond-btn', true); }); await page.waitForTimeout(800);
  return { ctx, page };
}
const geo = (page, id) => page.evaluate((id) => {
  const el = document.getElementById(id), f = (el.closest('.ff') || el).getBoundingClientRect(), bar = document.querySelector('#installment-drawer .och-actions').getBoundingClientRect(), d = document.getElementById('installment-drawer').getBoundingClientRect();
  return { fieldTop: f.top, fieldBottom: f.bottom, barTop: bar.top, drawerTop: d.top, vvH: window.visualViewport.height, off: window.visualViewport.offsetTop, cls: document.documentElement.className };
}, id);
test('S4. ОЧ, тап у «Платіж/міс»: низ поля ≤ верх закріплених кнопок − 8', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1000);
  const g = await geo(page, 'idd-pay'); console.log('S4', JSON.stringify(g));
  expect(g.cls).toContain('kb-sheet');
  expect(g.fieldBottom, 'низ поля ' + g.fieldBottom + ' vs верх кнопок ' + g.barTop).toBeLessThanOrEqual(g.barTop - 8); // Rev 2.32.478 (E): рамка ще й з запасом 48 пт, коли дозволяє верх шторки
  expect(g.fieldBottom, 'правило E: 48 пт під полем до кнопок').toBeLessThanOrEqual(g.barTop - 48 + 0.5);
  expect(g.fieldTop, 'поле не вилізло зверху').toBeGreaterThanOrEqual(g.drawerTop);
  await ctx.close();
});

// S5: ОЧ, послідовні тапи по всіх видимих полях з відкритою клавіатурою: рамка кожного видна повністю (над кнопками з запасом 8 пт, не вище шторки).
test('S5. ОЧ: тап по кожному полю з клавіатурою — рамка поля повністю видна над кнопками', async ({ browser }) => {
  test.setTimeout(90000);
  const { ctx, page } = await bootOch(browser);
  const ids = await page.evaluate(() => [...document.querySelectorAll('#installment-drawer .ff input')].filter(i => { const f = i.closest('.ff'); return f && f.getBoundingClientRect().height > 20 && f.getBoundingClientRect().top < window.innerHeight && !i.readOnly && i.id !== 'idd-start' && i.id !== 'iddfielda1'; }) /* текстове поле назви: клавіатура інша, у моку висота vv не змінюється — перемикання тип клавіатури перевіряє keyboard.spec */.map(i => i.id));
  expect(ids.length).toBeGreaterThan(2);
  const bb0 = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb0.x + bb0.width / 2, bb0.y + bb0.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1000);
  for (const id of ids.concat(ids.slice().reverse())) {
    await page.evaluate((id) => { const e = document.getElementById(id); e.focus({ preventScroll: true }); }, id); await page.waitForTimeout(1000);
    const g = await geo(page, id); g.sc = await page.evaluate(() => { const d = document.getElementById('installment-drawer'); return [d.scrollTop, d.scrollHeight, d.clientHeight, document.activeElement.id]; });
    expect(g.fieldBottom, id + ': низ ' + g.fieldBottom + ' vs кнопки ' + g.barTop).toBeLessThanOrEqual(g.barTop - 8 + 0.5);
    expect(g.fieldTop, id + ': верх не вище шторки').toBeGreaterThanOrEqual(g.drawerTop - 0.5);
  }
  await ctx.close();
});

// S6: картка, курсор у «Борзі», розгортаємо «Картку»: поле з фокусом лишається повністю видно, а вже видиме поле не прокручується.
test('S6. картка: розгортання блоку з клавіатурою — поле з фокусом лишається видно, без зайвої прокрутки', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await boot(browser); await kbOpen(page);
  const s0 = await page.evaluate(() => document.getElementById('card-debt-drawer').scrollTop);
  await page.evaluate(() => cddToggleCard()); await page.waitForTimeout(1200);
  const m = await page.evaluate(() => { const d = document.getElementById('card-debt-drawer'), f = document.activeElement.closest('.ff').getBoundingClientRect(), r = d.getBoundingClientRect(), vv = window.visualViewport; return { id: document.activeElement.id, top: f.top, bottom: f.bottom, dTop: r.top, kbTop: vv.height + vv.offsetTop, sc: d.scrollTop }; });
  expect(m.id).toBe('cdd-balance');
  expect(m.bottom).toBeLessThanOrEqual(m.kbTop - 8); expect(m.top).toBeGreaterThanOrEqual(m.dTop);
  expect(m.sc, 'поле було видно — прокрутка не змінилась').toBe(s0);
  await ctx.close();
});

// Rev 2.32.476 (OCH-BTN, C): закриття клавіатури в ОЧ з розгорнутим «Договором»: кнопки й «Видалити ОЧ» їдуть із закріпленого місця у звичайне разом зі шторкою (FLIP), без стрибка в перший кадр і без «клацання» при знятті kb-sheet.
test('S7. ОЧ, закриття клавіатури: стрибок кнопок і «Видалити» за перший кадр не більший за крок низу шторки; коли низ шторки стоїть — вони теж стоять', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  await page.evaluate(() => iddFoldSet('idd-cond-btn', false)); await page.waitForTimeout(600);
  const bb = await page.locator('#idd-initial').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1000);
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'), bar = d.querySelector('.och-actions'), del = document.getElementById('idd-delete'); window.__r = { rows: [[d.getBoundingClientRect().bottom, bar.getBoundingClientRect().top, del.getBoundingClientRect().top, 0]], stop: false };
    (function loop() { if (window.__r.stop) return; requestAnimationFrame(() => { window.__r.rows.push([d.getBoundingClientRect().bottom, bar.getBoundingClientRect().top, del.getBoundingClientRect().top, performance.now()]); loop(); }); })(); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(900);
  const rows = await page.evaluate(() => { window.__r.stop = true; return window.__r.rows; });
  const stB = [], stD = [];
  for (let i = 1; i < rows.length; i++) {
    const dB = rows[i][0] - rows[i - 1][0], dBar = rows[i][1] - rows[i - 1][1], dDel = rows[i][2] - rows[i - 1][2];
    if (Math.abs(dB) < 0.5) { stB.push(Math.abs(dBar)); stD.push(Math.abs(dDel)); }
  }
  const f0 = [rows[1][0] - rows[0][0], rows[1][1] - rows[0][1], rows[1][2] - rows[0][2]];
  expect(Math.abs(f0[1]), 'перший кадр: кнопки ' + f0[1] + ' vs низ шторки ' + f0[0]).toBeLessThanOrEqual(Math.abs(f0[0]) + 2);
  expect(Math.abs(f0[2]), 'перший кадр: «Видалити» ' + f0[2] + ' vs низ шторки ' + f0[0]).toBeLessThanOrEqual(Math.abs(f0[0]) + 2);
  expect(stB.length, 'кадри після зупинки шторки є').toBeGreaterThan(0); expect(stD.length).toBeGreaterThan(0);
  const soft = (a) => Math.max(0, ...a) <= Math.max(1.5, 0.7 * a.reduce((x, y) => x + y, 0)); // одним кроком (6/10 пт) — не м'яко; доїзд 160 мс розкладається на кілька кадрів
  expect(soft(stB), 'кнопки: доїзд після зупинки шторки не одним кроком: ' + stB.map(Math.round)).toBe(true);
  expect(soft(stD), '«Видалити»: доїзд після зупинки шторки не одним кроком: ' + stD.map(Math.round)).toBe(true);
  await ctx.close();
});

// Rev 2.32.479 (SHEET-MOTION-2 D, C): згортання блоку («Договір») і закриття клавіатури майже одночасно (запис MT-1202-5219, ≈ 46 с): висота «до» бралась із розкладкою, що ще тримає згортання (fold-hold), тож шторка росла до 625, а наприкінці згортання стрибала на висоту блоку (видимий верх 119 → 242 за кадр).
test('S8. ОЧ: згортання «Договору» + закриття клавіатури через 100 мс: видимий верх без стрибка за кадр і лише вниз', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  await page.evaluate(() => iddFoldSet('idd-cond-btn', false)); await page.waitForTimeout(600);
  const bb = await page.locator('#idd-initial').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1000);
  await page.evaluate(() => { const d = document.getElementById('installment-drawer'); window.__r = { rows: [], stop: false };
    (function loop() { if (window.__r.stop) return; requestAnimationFrame(() => { const r = d.getBoundingClientRect(), m = /inset\(\s*([\d.]+)px/.exec(getComputedStyle(d).clipPath || ''); window.__r.rows.push(r.top + (m ? +m[1] : 0)); loop(); }); })(); });
  await page.evaluate(() => { iddToggleFold('idd-contract-btn'); setTimeout(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 100); });
  await page.waitForTimeout(1000);
  const vis = await page.evaluate(() => { window.__r.stop = true; return window.__r.rows; });
  let maxStep = 0, maxUp = 0;
  for (let i = 1; i < vis.length; i++) { if (i > 1) maxStep = Math.max(maxStep, Math.abs(vis[i] - vis[i - 1])); maxUp = Math.max(maxUp, vis[i - 1] - vis[i]); } // Rev 2.32.489: перший крок (кадр 0→1) — свідома фаза з клавіатурою (рух стартує з моменту focusout), у крок не входить
  expect(maxStep, 'найбільший крок видимого верху за кадр, крім першого (до виправлення +123 наприкінці; крок кривої до ≈ 47, у моку з фазою й одночасним згортанням до ≈ 70 через затримки кадрів)').toBeLessThanOrEqual(75);
  expect(maxUp, 'видимий верх не їде вгору (перший кадр дає ≤ 4 пт — зростання висоти шторки до кінцевої)').toBeLessThanOrEqual(5);
  await ctx.close();
});

// S9 (F): тап по заголовку блоку не знімає фокус із поля й не ховає клавіатуру.
test('S9. тап по заголовку сусіднього блоку («Умови») з курсором у полі «Договору»: фокус лишається в полі', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('iddfielda1');
  await page.evaluate(() => document.getElementById('idd-cond-btn').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
  const hb = await page.locator('#idd-cond-btn').boundingBox();
  expect(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest('#idd-cond-btn')); }, [hb.x + hb.width / 2, hb.y + hb.height / 2]), 'тап потрапляє в заголовок «Умови»').toBe(true); await page.touchscreen.tap(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id), 'фокус лишився в полі «Назва»').toBe('iddfielda1');
  await ctx.close();
});

// Rev 2.32.483 (FOLD-FRAME, B): низ шторки нерухомий під час розгортання й згортання блоку. Раніше шторку вели translate (композитор) і clip-path (головний потік), вони розходились на 1–2 кадри, і видимий низ гойдався (726…744 при 744), а на iPhone перший кадр обрізав шторку під кнопками. Тепер верх веде лише clip-path зверху, вміст — FLIP.
for (const [name, headId, openFirst] of [['«Договір» розгортання', 'idd-contract-btn', false], ['«Умови» розгортання', 'idd-cond-btn', false], ['«Договір» згортання', 'idd-contract-btn', true], ['«Умови» згортання', 'idd-cond-btn', true]]) {
  test('S12. ОЧ без клавіатури: ' + name + ' — видимий низ шторки в кожному кадрі = низ до тапу (±1 пт)', async ({ browser }) => {
    test.setTimeout(60000);
    const { ctx, page } = await bootOch(browser);
    await page.evaluate(([id, openFirst]) => { iddFoldSet('idd-contract-btn', false); iddFoldSet('idd-cond-btn', false); if (openFirst) iddFoldSet(id, true); }, [headId, openFirst]); await page.waitForTimeout(900);
    const res = await page.evaluate(([id]) => new Promise(resolve => {
      const d = document.getElementById('installment-drawer'), vis = () => { const r = d.getBoundingClientRect(), m = /inset\(\s*[\d.]+px\s+[\d.]+px\s+([\d.]+)px/.exec(getComputedStyle(d).clipPath || ''); return r.bottom - (m ? +m[1] : 0); };
      const b0 = vis(), rows = [];
      iddToggleFold(id); rows.push(vis());
      const t0 = performance.now(); (function loop() { rows.push(vis()); if (performance.now() - t0 < 700) requestAnimationFrame(loop); else resolve({ b0, rows }); })();
    }), [headId]);
    const dev = Math.max(...res.rows.map(v => Math.abs(v - res.b0)));
    expect(res.rows.length, 'кадрів достатньо').toBeGreaterThan(15);
    expect(dev, 'найбільше відхилення видимого низу від низу до тапу (було до 18 пт)').toBeLessThanOrEqual(1);
    await ctx.close();
  });
}

// Rev 2.32.484 (KB-CLOSE-FRAME, C): закриття клавіатури веде одна система анімації. Раніше шторку опускав CSS-перехід (час останнього кадру → перший кадр з ≈ 43 мс кривої, +83 пт), а clip-path і кнопки — WAAPI (kbFlipScroll) з іншим годинником. Тест детермінований, без таймінгів: у першому кадрі закриття жодної CSSTransition у шторці й дітях, усі анімації мають спільний startTime (або ще не стартували), а низ шторки дорівнює положенню до закриття.
test('S13. закриття клавіатури в ОЧ: усі анімації шторки та дітей — WAAPI (без CSSTransition), спільний startTime, перший кадр = стартова позиція', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const d = document.getElementById('installment-drawer'); window.__c = { before: d.getBoundingClientRect().bottom, info: null, started: false, fo: null };
    document.addEventListener('focusout', (e) => { window.__c.fo = e.timeStamp; }, true);
    (function loop() { requestAnimationFrame(() => { if (window.__c.started) return; const an = d.getAnimations({ subtree: true }); if (window.__c.fo != null && an.length > 1) { window.__c.started = true; /* перший кадр після виходу: анімації закриття створені */ window.__c.info = { n: an.length, css: an.filter(a => typeof CSSTransition !== 'undefined' && a instanceof CSSTransition).length, starts: Array.from(new Set(an.map(a => a.startTime == null ? 'pending' : Math.round(a.startTime * 10) / 10))), startsRaw: an.map(a => a.startTime) }; } else loop(); }); })(); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 40); });
  await page.waitForTimeout(900);
  const c = await page.evaluate(() => window.__c);
  expect(c.info && c.info.n, 'у першому кадрі закриття є анімації').toBeGreaterThan(1);
  expect(c.info.css, 'жодної CSSTransition у шторці й дітях (було: перехід transform зі старим часом)').toBe(0);
  expect(c.info.starts.filter(x => x !== 'pending').length, 'усі стартовані анімації мають один startTime: ' + JSON.stringify(c.info.starts)).toBeLessThanOrEqual(1);
  // Rev 2.32.489 (KB-CLOSE-PHASE): startTime усіх анімацій закриття = час focusout (±1 мс), а не момент створення
  // Rev 2.32.490 (KB-CLOSE-MONO): прив'язки до focusout нема — startTime звичайний, спільний для всіх анімацій
  expect(new Set(c.info.startsRaw.filter(t => t != null).map(t => Math.round(t * 10))).size, 'один спільний startTime: ' + JSON.stringify(c.info.startsRaw)).toBeLessThanOrEqual(1);
  await ctx.close();
});

// Rev 2.32.485 (KB-CLOSE-END, C): MT-1203-1500: ціль анімації закриття (653) була на 10 пт вищою за справжню висоту в спокої (643): ривок униз наприкінці кожного закриття. У моку: стеля в спокої нижча на 10 пт, ніж бачить зонд kbRestMaxHeight (`.drawer` без id): стара ціль (з зонда й kb-розкладки) розходиться зі спокоєм.
test('S14. закриття клавіатури: кінець анімації = положення спокою (ціль міряється зі справжнього кінцевого стану)', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  await page.addStyleTag({ content: 'html:not(.kb-sheet) #installment-drawer.open{ max-height:614px !important; }' });
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const d = document.getElementById('installment-drawer'), h = document.documentElement; window.__e = { rows: [], stop: false };
    (function loop() { if (window.__e.stop) return; requestAnimationFrame(() => { const r = d.getBoundingClientRect(); window.__e.rows.push({ top: r.top, bottom: r.bottom, kb: h.classList.contains('kb-sheet') }); loop(); }); })(); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1200);
  const rows = await page.evaluate(() => { window.__e.stop = true; return window.__e.rows; });
  const last = rows[rows.length - 1], lastKb = [...rows].reverse().find(r => r.kb);
  expect(last.top - lastKb.top, 'останній кадр руху (kb-sheet ще є) = положення спокою: ' + JSON.stringify({ lastKb, last })).toBeGreaterThanOrEqual(-1);
  expect(Math.abs(last.top - lastKb.top), 'без ривка наприкінці').toBeLessThanOrEqual(1);
  await ctx.close();
});

// Rev 2.32.487 (KB-CLOSE-LITE, C): шпигун: від focusout до першого rAF закриття (тобто в самому exitKbSheet) немає викликів getAnimations і captureDebugGeometry (примусові перерахунки на старті: MT-1203-6914 tLift 32–39, tEnd 57–65); знімки йдуть після кадру, поле t зі старту. Власний rAF-прапорець реєструється на focusout у capture-фазі, тож вимикається раніше за rAF закриття.
test('S18. закриття клавіатури: у exitKbSheet немає getAnimations і captureDebugGeometry, знімки sheet-close/tabbar-restore приходять після кадру', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const S = window.__sp = { on: false, ga: 0, cap: [], capAfter: [] };
    const og = Element.prototype.getAnimations; Element.prototype.getAnimations = function () { if (S.on) S.ga++; return og.apply(this, arguments); };
    const oc = window.captureDebugGeometry; window.captureDebugGeometry = function (type) { (S.on ? S.cap : S.capAfter).push(type); return oc.apply(this, arguments); };
    document.addEventListener('focusout', () => { S.on = true; requestAnimationFrame(() => { S.on = false; }); }, true); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 30); });
  await page.waitForTimeout(900);
  const s = await page.evaluate(() => window.__sp);
  expect(s.ga, 'getAnimations у exitKbSheet не викликається (немає переходу transform): ' + JSON.stringify(s)).toBe(0);
  expect(s.cap.filter(t => t === 'sheet-close' || t === 'tabbar-restore'), 'знімки sheet-close/tabbar-restore не на старті: ' + JSON.stringify(s)).toEqual([]);
  expect(s.capAfter.includes('sheet-close'), 'sheet-close усе ж записано (після кадру): ' + JSON.stringify(s)).toBe(true);
  await ctx.close();
});

// Rev 2.32.488 (KB-CLOSE-ZERO, C): MT-1203-5198: на закритті вимір спокою й FLIP займали ≈ 35 мс, перший кадр на 51–53 мс після focusout. Тепер усе рахується заздалегідь (план), на закритті з планом (cacheHit) розкладка не читається. Шпигун: від focusout до першого rAF жодного getBoundingClientRect / offsetHeight / scrollHeight / clientHeight / getComputedStyle / getAnimations.
async function openCloseSpy(page) {
  await page.evaluate(() => { const S = window.__z = { on: false, reads: [], sc: null }; const log = (n) => () => { if (S.on) S.reads.push(n); };
    const wrap = (obj, name, tag) => { const o = obj[name]; obj[name] = function () { if (S.on) S.reads.push(tag || name); return o.apply(this, arguments); }; };
    wrap(Element.prototype, 'getBoundingClientRect'); wrap(Element.prototype, 'getAnimations'); wrap(window, 'getComputedStyle');
    ['offsetHeight', 'scrollHeight', 'clientHeight'].forEach((n) => { const host = Element.prototype.hasOwnProperty(n) ? Element.prototype : HTMLElement.prototype; const dsc = Object.getOwnPropertyDescriptor(host, n); Object.defineProperty(host, n, { configurable: true, get() { if (S.on) S.reads.push(n); return dsc.get.call(this); } }); });
    const oc = window.captureDebugGeometry; window.captureDebugGeometry = function (type, extra) { if (type === 'sheet-close') S.sc = extra; return oc.apply(this, arguments); };
    document.addEventListener('focusout', () => { S.on = true; S.t0 = performance.now(); requestAnimationFrame(() => { S.on = false; }); }, true);
    S.muts = []; const mo = new MutationObserver((recs) => { if (!S.tRaf1) recs.forEach(r => S.muts.push(r.target.tagName + ':' + r.attributeName)); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] }); mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    document.addEventListener('focusout', () => { S.tRaf1 = 0; requestAnimationFrame(() => { S.tRaf1 = performance.now(); }); }, true); });
}
test('S19. закриття з готовим планом: cacheHit, у exitKbSheet жодного читання розкладки, робота ≤ 8 мс', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  await page.addStyleTag({ content: 'html:not(.kb-sheet) #installment-drawer.open{ max-height:614px !important; }' });
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1800);
  await openCloseSpy(page);
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 40); });
  await page.waitForTimeout(900);
  const z = await page.evaluate(() => window.__z);
  expect(z.sc && z.sc.cacheHit, 'cacheHit у sheet-close: ' + JSON.stringify(z)).toBe(true);
  expect(z.reads, 'у exitKbSheet немає читань розкладки: ' + JSON.stringify(z.reads)).toEqual([]);
  // tEnd містить затримку таймера focusout→exit (tTimer, у моку WebKit 3–5 мс і дрижить): міряємо власну роботу exitKbSheet
  expect(z.sc.tEnd - z.sc.tTimer, 'робота закриття до початку руху ≤ 8 мс: ' + JSON.stringify(z)).toBeLessThanOrEqual(8);
  // Rev 2.32.489 (KB-CLOSE-PHASE): від focusout до першого кадру жодних змін class/style на html і body (усе — пакетом після першого кадру)
  expect(z.muts, 'на старті закриття корінь і body не чіпаємо: ' + JSON.stringify(z)).toEqual([]);
  await ctx.close();
});
test('S20. fold, потім закриття: план оновлено (cacheHit true), ціль = стан спокою', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  await page.addStyleTag({ content: 'html:not(.kb-sheet) #installment-drawer.open{ max-height:614px !important; }' });
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1800);
  await page.evaluate(() => iddToggleFold('idd-cond-btn')); await page.waitForTimeout(1600);
  await openCloseSpy(page);
  await page.evaluate(() => { const d = document.getElementById('installment-drawer'); window.__e = { rows: [], stop: false }; (function loop() { if (window.__e.stop) return; requestAnimationFrame(() => { const r = d.getBoundingClientRect(); window.__e.rows.push({ top: r.top, kb: document.documentElement.classList.contains('kb-sheet') }); loop(); }); })(); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 40); });
  await page.waitForTimeout(1200);
  const z = await page.evaluate(() => { window.__e.stop = true; return { z: window.__z, rows: window.__e.rows }; });
  expect(z.z.sc && z.z.sc.cacheHit, 'після fold cacheHit true: ' + JSON.stringify(z.z)).toBe(true);
  const last = z.rows[z.rows.length - 1], lastKb = [...z.rows].reverse().find(r => r.kb);
  expect(Math.abs(last.top - lastKb.top), 'кінець руху = спокій (без ривка)').toBeLessThanOrEqual(1.5);
  await ctx.close();
});

// Rev 2.32.490 (KB-CLOSE-MONO, C): MT-1203-7227: видимий верх у перших кадрах закриття їхав вниз, потім угору (27 → 76 → 59): анімації стартували «в минулому» (startTime = focusout), transform на композиторі перестрибував уперед, clip-path на головному потоці наздоганяв. Покадровий верх у моку шумить і без фази (≈ 1 з 3 прогонів на 488), тому перевіряємо причину детерміновано: у першому кадрі закриття жодна анімація шторки й дітей не в середині кривої (currentTime ≤ 40 мс, тобто старт не з минулого), і всі мають один startTime.
test('S21. ОЧ, закриття клавіатури: анімації стартують з початку кривої (не з минулого), один спільний старт', async ({ browser }) => {
  test.setTimeout(60000);
  const { ctx, page } = await bootOch(browser);
  const bb = await page.locator('#iddfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const d = document.getElementById('installment-drawer'); window.__m = { got: null, armed: false };
    document.addEventListener('focusout', () => { window.__m.armed = true; }, true);
    (function loop() { requestAnimationFrame(() => { if (window.__m.got) return; const an = d.getAnimations({ subtree: true }); if (window.__m.armed && an.length > 1) window.__m.got = { n: an.length, cur: an.map(a => a.currentTime == null ? null : Math.round(a.currentTime)), st: Array.from(new Set(an.map(a => a.startTime == null ? null : Math.round(a.startTime * 10)))) }; else loop(); }); })(); });
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 40); });
  await page.waitForTimeout(900);
  const g = await page.evaluate(() => window.__m.got);
  expect(g && g.n, 'анімації закриття є: ' + JSON.stringify(g)).toBeGreaterThan(1);
  for (const c of g.cur) if (c != null) expect(c, 'анімація не з минулого (currentTime ≤ 40 мс): ' + JSON.stringify(g)).toBeLessThanOrEqual(40);
  expect(g.st.filter(x => x != null).length, 'один спільний startTime: ' + JSON.stringify(g)).toBeLessThanOrEqual(1);
  await ctx.close();
});
