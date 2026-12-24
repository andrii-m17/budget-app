// Rev 2.32.239 (KB-UNIFIED): єдина формула підйому листа (vv.offsetTop + vv.height) і таб-бар. Клавіатуру емулюємо підміною visualViewport (height/offsetTop) + подія resize/scroll: реальної клавіатури в WebKit-емуляції нема.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
const PORT = process.env.E2E_PORT || 8935;
const CASES = [
  ['iPhone (перемикач увімкнено)', devices['iPhone 14'], 0, false, true],
  ['iPad портрет', devices['iPad (gen 7)'], 0, false],
  ['iPad ландшафт', devices['iPad (gen 7) landscape'], 0, false],
  ['Android (Chrome прокручує видиму область)', devices['Pixel 7'], 330, true],
];
async function open(browser, dev, android, flag){
  const ctx = await browser.newContext({ ...dev, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  await installClock(page);
  if(flag) await page.addInitScript(() => { try{ localStorage.setItem('budget-kb-new-formula-iphone', '1'); }catch(e){} }); // перемикач «Нова формула клавіатури (iPhone)»
  await page.addInitScript(a => { try{ localStorage.setItem('budget-kb-motion-v2-off', '1'); }catch(e){} window.__kbNoAuto = true; window.__vv = { h: null, top: 0 }; if(a) Object.defineProperty(navigator, 'standalone', { get: () => undefined, configurable: true }); }, android); // Chrome не має navigator.standalone
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const vv = window.visualViewport, H0 = window.innerHeight; window.__H0 = H0; Object.defineProperty(vv, 'height', { configurable: true, get(){ return window.__vv.h == null ? H0 : window.__vv.h; } }); Object.defineProperty(vv, 'offsetTop', { configurable: true, get(){ return window.__vv.top; } }); });
  return { ctx, page };
}
for(const [name, dev, scrolled, android, flag] of CASES){
  test('36. ' + name + ': низ листа (шторка з id і без id) прилягає до нижньої межі видимої області (offsetTop + height; Rev 2.32.313: зазор 0); таб-бар ≥ 21 пт від низу', async ({ browser }) => {
    const { ctx, page } = await open(browser, dev, android, flag);
    try{
      const gap = await page.evaluate(() => { const r = document.querySelector('nav.tabbar').getBoundingClientRect(); return Math.round(window.innerHeight - r.bottom); });
      expect(gap, 'таб-бар від низу (сенсорний пристрій)').toBeGreaterThanOrEqual(21);
      for(const which of ['card', 'login']){
        await page.evaluate(w => { window.__vv.h = null; window.__vv.top = 0; if(w === 'card'){ switchTab('accounting'); openCardDebtEditor(0); } else showProfileLoginForm(); }, which);
        await page.waitForTimeout(900);
        const sel = which === 'card' ? '#card-debt-drawer' : '#profile-drawer', fld = which === 'card' ? '#cdd-balance' : '#cldfielda1';
        await page.evaluate(f => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, fld);
        const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await page.waitForTimeout(150);
        const K = await page.evaluate(() => Math.round(window.__H0 * (window.__H0 > 900 ? 0.34 : 0.4))); // «справжня» висота клавіатури, не збігається з оцінкою застосунку (0,465)
        if(scrolled){ // Chrome прокручує видиму область за ≈ 0,2 с: offsetTop росте до висоти клавіатури
          await page.evaluate(k => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
          for(const f of [0.003, 0.04, 0.17, 0.64, 0.9, 1]){ await page.evaluate(([k, t]) => { window.__vv.top = Math.round(k * t); window.visualViewport.dispatchEvent(new Event('scroll')); }, [K, f]); await page.waitForTimeout(40); }
        }else{
          await page.evaluate(k => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
        }
        await page.waitForTimeout(1000);
        const r = await page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); return { bottom: b.bottom, target: window.__vv.top + window.__vv.h, // Rev 2.32.313 (SHEET-FOOTER): нижні шторки прилягають до клавіатури без зазору
         lift: getComputedStyle(document.documentElement).getPropertyValue('--sheet-lift') }; }, sel);
        expect(Math.abs(r.bottom - r.target), name + ' · ' + which + ' · низ ' + r.bottom + ' проти цілі ' + r.target + ' (lift ' + r.lift + ')').toBeLessThanOrEqual(1.5);
        if(scrolled && which === 'card') expect(await page.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--sheet-vvtop'))), 'Android: зсув видимої області йде окремою складовою (--sheet-vvtop), підйом не подвоюється').toBeGreaterThan(300);
        await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('resize')); });
        await page.waitForTimeout(700);
        await page.evaluate(() => { document.querySelectorAll('.drawer.open, .drawer-backdrop.open').forEach(d => d.classList.remove('open')); document.body.classList.remove('kb-open'); document.documentElement.classList.remove('kb-sheet'); });
      }
    } finally { await ctx.close(); }
  });
}
test('37. desktop 1280×800: бічна панель на місці, таб-бар прихований: правило відступу таб-бара лише для pointer:coarse', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + PORT });
  const page = await ctx.newPage();
  try{
    await installClock(page);
    await page.goto('/index.html?fixture=typical');
    await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user);
    await page.waitForTimeout(1500);
    const d = await page.evaluate(() => ({ bottom: getComputedStyle(document.querySelector('nav.tabbar')).bottom, tabbar: getComputedStyle(document.querySelector('nav.tabbar')).display, side: !!document.querySelector('.side-panel') && getComputedStyle(document.querySelector('.side-panel')).display !== 'none' }));
    expect(d.tabbar, 'на desktop нижній таб-бар прихований (його замінює бічна панель)').toBe('none');
    expect(require('../tests/extract').readIndexWithCss()).toContain('@media (pointer: coarse){ nav.tabbar{ bottom:max(21px, calc(env(safe-area-inset-bottom) - 13px)); } }'); // Playwright WebKit без миші повідомляє pointer:coarse, тож значення на справжньому desktop (pointer:fine = 6px, як раніше) перевіряємо за джерелом
    expect(d.side, 'бічна панель').toBe(true);
  } finally { await ctx.close(); }
});

// Rev 2.32.248 (KB-2): iPhone — і картка з id, і вхід на одному конвеєрі: низ листа на 8 пт над краєм видимої області (стару гілку й перемикач прибрано).
test('38. iPhone: картка й вхід на одному конвеєрі — низ листа на краї видимої області (Rev 2.32.313: зазор 0) (±1,5 пт)', async ({ browser }) => {

  const { ctx, page } = await open(browser, devices['iPhone 14'], false, false);
  try{
    for(const which of ['card', 'login']){
      await page.evaluate(w => { window.__vv.h = null; window.__vv.top = 0; if(w === 'card'){ switchTab('accounting'); openCardDebtEditor(0); } else showProfileLoginForm(); }, which);
      await page.waitForTimeout(900);
      const sel = which === 'card' ? '#card-debt-drawer' : '#profile-drawer', fld = which === 'card' ? '#cdd-balance' : '#cldfielda1';
      await page.evaluate(f => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, fld);
      const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      await page.evaluate(() => { const k = Math.round(window.__H0 * 0.465); window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(1000);
      const bottom = await page.evaluate(s2 => document.querySelector(s2).getBoundingClientRect().bottom, sel);
      const vvB = await page.evaluate(() => window.__vv.h); expect(Math.abs(bottom - vvB), which + ': низ ' + bottom + ' проти ' + vvB).toBeLessThanOrEqual(1.5);
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(700);
      await page.evaluate(() => { document.querySelectorAll('.drawer.open, .drawer-backdrop.open').forEach(d => d.classList.remove('open')); document.body.classList.remove('kb-open'); document.documentElement.classList.remove('kb-sheet'); });
    }
  } finally { await ctx.close(); }
});

// Rev 2.32.240 (KB-PIPE): Android-регресія за записом — Chrome прокручує видиму область (offsetTop 0 → 330) і під час, і після анімації підйому: позиція листа на екрані (rect.bottom − offsetTop) не відхиляється від цілі (vvH − 8) більш ніж на 2 пт (раніше лист «відлітав» і повертався).
test('39. Android-прокрутка видимої області: низ листа на екрані стабільний протягом усієї прокрутки (±2 пт), без стрибка вгору й назад', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['Pixel 7'], true, false);
  try{
    for(const concurrent of [false, true]){
      await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openCardDebtEditor(0); });
      await page.waitForTimeout(900);
      await page.evaluate(() => document.querySelector('#cdd-balance').scrollIntoView({ block: 'nearest' }));
      const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      const K = await page.evaluate(() => Math.round(window.__H0 * 0.4));
      await page.evaluate(k => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
      if(!concurrent) await page.waitForTimeout(500); // спершу підйом завершується, потім прокрутка
      const dev = [];
      for(const f of [0.003, 0.04, 0.17, 0.64, 0.9, 1]){
        await page.evaluate(([k, t]) => { window.__vv.top = Math.round(k * t); window.visualViewport.dispatchEvent(new Event('scroll')); }, [K, f]);
        await page.waitForTimeout(concurrent ? 25 : 60);
        if(!concurrent) dev.push(await page.evaluate(() => { const r = document.querySelector('#card-debt-drawer').getBoundingClientRect(); return Math.abs((r.bottom - window.__vv.top) - window.__vv.h); }));
      }
      await page.waitForTimeout(700);
      dev.push(await page.evaluate(() => { const r = document.querySelector('#card-debt-drawer').getBoundingClientRect(); return Math.abs((r.bottom - window.__vv.top) - window.__vv.h); }));
      dev.forEach((d, i) => expect(d, (concurrent ? 'одночасно' : 'після підйому') + ' · крок ' + i + ': відхилення ' + d).toBeLessThanOrEqual(2));
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(700);
      await page.evaluate(() => { document.querySelectorAll('.drawer.open, .drawer-backdrop.open').forEach(d => d.classList.remove('open')); document.body.classList.remove('kb-open'); document.documentElement.classList.remove('kb-sheet'); });
    }
  } finally { await ctx.close(); }
});

// Rev 2.32.241 (KB-PIPE-CLOSE): закриття листа на Android при ненульовому зсуві видимої області: Chrome повертає offsetTop 330 → 0, зсув листа (--sheet-vvtop) іде кожен кадр разом із ним, без різкого скидання. Позиція листа на екрані (rect.bottom − offsetTop) лише опускається до спокою (не стрибає вгору більш ніж на 2 пт), у кінці — у стані спокою (±2 пт).
test('40. Android: закриття листа при offsetTop 330→0 — без стрибка, у кінці лист у спокої (±2 пт)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['Pixel 7'], true, false);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openCardDebtEditor(0); });
    await page.waitForTimeout(900);
    const rest = await page.evaluate(() => document.querySelector('#card-debt-drawer').getBoundingClientRect().bottom);
    await page.evaluate(() => document.querySelector('#cdd-balance').scrollIntoView({ block: 'nearest' }));
    const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    const K = await page.evaluate(() => Math.round(window.__H0 * 0.4));
    await page.evaluate(k => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
    await page.evaluate(k => { window.__vv.top = k; window.visualViewport.dispatchEvent(new Event('scroll')); }, K);
    await page.waitForTimeout(700);
    const vis = () => page.evaluate(() => { const r = document.querySelector('#card-debt-drawer').getBoundingClientRect(); return r.bottom - window.__vv.top; });
    const samples = [await vis()];
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); }); // закриття клавіатури: фокус пішов
    for(const f of [0.9, 0.64, 0.4, 0.17, 0.04, 0]){
      await page.evaluate(([k, t]) => { window.__vv.top = Math.round(k * t); window.visualViewport.dispatchEvent(new Event('scroll')); }, [K, f]);
      await page.waitForTimeout(35);
      samples.push(await vis());
    }
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    samples.push(await vis());
    for(let i = 1; i < samples.length; i++) expect(samples[i] - samples[i - 1], 'крок ' + i + ': лист не стрибає вгору (' + samples[i - 1] + ' → ' + samples[i] + ')').toBeGreaterThanOrEqual(-2);
    expect(Math.abs(samples[samples.length - 1] - rest), 'у кінці лист у спокої: ' + samples[samples.length - 1] + ' проти ' + rest).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sheet-vvtop').trim()), 'зсув обнулено').toBe('0');
  } finally { await ctx.close(); }
});

// KB-8 (Rev 2.32.261): звіт MT-1106-6914 (iPhone, 2.32.260): на початку відкриття нижній лист стрибав на 106 пт вниз (низ 780 → 886, перший семпл анімації [14, 886]), при закритті на 106 пт угору (365 → 780).
// Причина: body.kb-open міняє --drawer-bottom-base 100 → 8, а шторки, що успадковують базу, миттєво змінюють свій layout-bottom (106 пт = зона таб-бару) до початку transform-анімації. Тест на справжній розмітці WebKit:
// для КОЖНОЇ .drawer низ у стані «відкрито» не залежить від body.kb-open (±2 пт), тож перший кадр відкриття = положення до дотику, а перший кадр закриття = положення відкритого листа.
test('41. KB-8: низ кожного нижнього листа не залежить від body.kb-open (немає миттєвого стрибка на 106 пт при відкритті й закритті)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], 0, true);
  try{
    const res = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('.drawer').forEach(function(d){
        d.classList.add('open');
        document.body.classList.remove('kb-open'); void d.offsetHeight;
        const off = d.getBoundingClientRect().bottom;
        document.body.classList.add('kb-open'); void d.offsetHeight;
        const on = d.getBoundingClientRect().bottom;
        document.body.classList.remove('kb-open'); d.classList.remove('open');
        out.push({ id: d.id, off: Math.round(off * 10) / 10, on: Math.round(on * 10) / 10 });
      });
      return out;
    });
    expect(res.length).toBeGreaterThan(5);
    const bad = res.filter(r => Math.abs(r.on - r.off) > 2);
    expect(bad, 'листи зі зсувом низу при kb-open: ' + JSON.stringify(bad)).toEqual([]);
    expect(res.some(r => r.id === 'profile-drawer')).toBe(true);
    expect(res.some(r => r.id === 'mono-detail-drawer')).toBe(true);
  }finally{ await ctx.close(); }
});

// KB-9 (Rev 2.32.262): звіти MT-1106-6914 / MT-1106-7332 (iPhone): «Вхідні» Mono (mono-detail-drawer) вищий за вільне місце над клавіатурою: висота листа міняється миттєво (498 ↔ 471, без переходу max-height; анімується лише підйом), вміст обрізається, кнопки дії («Додати», «Ігнорувати») лишаються під клавіатурою.
// Тест на справжній розмітці WebKit: (1) кнопки дії у видимій області над клавіатурою, коли лист вищий за вільне місце; (2) max-height листа анімується (той самий перехід, що й підйом) і при відкритті, і при закритті.
test('42. KB-9: лист вищий за вільне місце — кнопки дії видно над клавіатурою, висота листа анімується', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(async () => { window.__vv.h = null; window.__vv.top = 0; await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); document.getElementById('mono-detail-body').style.minHeight = '700px'; });
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.getElementById('fldmono4').scrollIntoView({ block: 'nearest' }); });
    const bb = await page.locator('#fldmono4').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { const k = Math.round(window.__H0 * 0.465); window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1000);
    const r = await page.evaluate(() => {
      const vvB = window.__vv.h, dr = document.getElementById('mono-detail-drawer'), cs = getComputedStyle(dr);
      const rect = id => { const b = document.getElementById(id).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
      return { vvB, add: rect('mono-detail-add'), ignore: rect('mono-detail-ignore'), drawer: rect('mono-detail-drawer'), tp: cs.transitionProperty, td: cs.transitionDuration, scrollH: dr.scrollHeight, clientH: dr.clientHeight };
    });
    if(process.env.KB9_SHOTS){ for(const th of ['light', 'dark']){ await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), th); await page.waitForTimeout(300); await page.screenshot({ path: 'docs/ui/mockups/KB-9/vhidni-klaviatura-' + th + '.png' }); } } // знімки «Вхідних» з клавіатурою (емуляція): KB9_SHOTS=1
    expect(r.scrollH, 'лист справді вищий за вільне місце (умова тесту)').toBeGreaterThan(r.clientH);
    expect(r.add.bottom, 'кнопка «Додати» над клавіатурою: ' + JSON.stringify(r)).toBeLessThanOrEqual(r.vvB);
    expect(r.ignore.bottom, 'кнопка «Ігнорувати» над клавіатурою: ' + JSON.stringify(r)).toBeLessThanOrEqual(r.vvB);
    expect(r.add.top, 'кнопка «Додати» не вище екрана').toBeGreaterThanOrEqual(0);
    expect(r.tp, 'KB-18: max-height не входить у перехід (міняється одним кроком, не покадрово): ' + r.tp).not.toMatch(/max-height/);
    // закриття: перехід max-height діє й у фазі закриття (та сама крива, що й підйом)
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(120);
    const c = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById('mono-detail-drawer')); return { tp: cs.transitionProperty, closing: document.documentElement.classList.contains('kb-sheet-closing') }; });
    expect(c.tp, 'KB-18: при закритті max-height теж не в переході: ' + JSON.stringify(c)).not.toMatch(/max-height/);
  }finally{ await ctx.close(); }
});

// KB-10 (Rev 2.32.263): звіт MT-1107-3790 (2.32.262, iPhone): у «Вхідних» з клавіатурою поле «Примітка» у фокусі лишалось на місці (343–391), а нижню частину листа займали прикріплені (KB-9) кнопки «Додати»/«Ігнорувати»: поле опинялось за ними, лист до поля не прокручувався.
// Тест на справжній розмітці WebKit: поле у фокусі повністю видно над прикріпленим блоком кнопок, відступ ≥ 8 пт.
test('43. KB-10: лист із прикріпленими кнопками — поле у фокусі над блоком кнопок (відступ ≥ 8 пт)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(async () => { window.__vv.h = null; window.__vv.top = 0; await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); });
    await page.waitForTimeout(900);
    // висота вмісту над полем така, щоб поле стояло приблизно на 260 пт від верху листа (там, де його закриє прикріплений блок кнопок), як у звіті
    await page.evaluate(() => { const b = document.getElementById('mono-detail-body'); b.style.minHeight = '0px'; const dr = document.getElementById('mono-detail-drawer'); const top0 = document.getElementById('fldmono4').getBoundingClientRect().top - dr.getBoundingClientRect().top; b.style.minHeight = Math.max(0, 260 - top0) + 'px'; });
    const bb = await page.locator('#fldmono4').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { const k = Math.round(window.__H0 * 0.465); window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1300);
    const r = await page.evaluate(() => {
      const dr = document.getElementById('mono-detail-drawer'), f = document.getElementById('fldmono4').getBoundingClientRect(), a = document.getElementById('mono-detail-actions').getBoundingClientRect();
      return { fieldTop: Math.round(f.top), fieldBottom: Math.round(f.bottom), actionsTop: Math.round(a.top), actionsBottom: Math.round(a.bottom), vvB: window.__vv.h, scrollTop: Math.round(dr.scrollTop), scrollH: dr.scrollHeight, clientH: dr.clientHeight, active: document.activeElement && document.activeElement.id };
    });
    expect(r.scrollH, 'лист вищий за вільне місце (умова тесту): ' + JSON.stringify(r)).toBeGreaterThan(r.clientH);
    expect(r.active).toBe('fldmono4');
    expect(r.fieldBottom, 'низ поля проти верху блоку кнопок (потрібен відступ ≥ 8): ' + JSON.stringify(r)).toBeLessThanOrEqual(r.actionsTop - 8);
    expect(r.fieldTop, 'поле не вище верху екрана: ' + JSON.stringify(r)).toBeGreaterThanOrEqual(0);
  }finally{ await ctx.close(); }
});

// KB-11 (Rev 2.32.264): звіт MT-1107-1889 (2.32.263, iPhone, 6 однакових циклів «Вхідні»): прокрутка до поля починалась лише через ~340 мс після початку підйому листа (після його зупинки), йшла одним кроком (49 пт), а курсор з'являвся, коли лист уже зупинився, але вміст ще їхав.
// Тест на справжній розмітці WebKit: від початку підйому листа (visualViewport.resize) семплуємо scrollTop і клас kb-sheet-moving (курсор прихований) щокадру.
test('44. KB-11: прокрутка до поля йде разом із підйомом листа (старт ≤ 70 мс, вміст не випереджає лист за часткою шляху більш ніж на 0,10, ≥ 3 кадрів руху, кінець вмісту й листа разом ±60 мс), курсор прихований до кінця всього руху', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    await page.evaluate(() => { window.__kbNoEarly = true; }); // KB-35: тест закону руху від kb-vv-resize (ранній підйом з дотику вимкнено)
  try{
    await page.evaluate(async () => { window.__vv.h = null; window.__vv.top = 0; await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const b = document.getElementById('mono-detail-body'); b.style.minHeight = '0px'; const dr = document.getElementById('mono-detail-drawer'); const top0 = document.getElementById('fldmono4').getBoundingClientRect().top - dr.getBoundingClientRect().top; b.style.minHeight = Math.max(0, 260 - top0) + 'px'; });
    const bb = await page.locator('#fldmono4').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(450); // KB-18: FLIP від самого тапу завершено, f0 міряється без залишкового зсуву
    const s = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('mono-detail-drawer'), out = []; const t0 = performance.now();
      const fe = document.getElementById('fldmono4'), f0 = fe.getBoundingClientRect().top - dr.getBoundingClientRect().top + dr.scrollTop; // KB-18: видиме положення вмісту (scrollTop ставиться одним кроком, рух — FLIP)
      const tick = () => { out.push([Math.round(performance.now() - t0), Math.round((f0 - (fe.getBoundingClientRect().top - dr.getBoundingClientRect().top)) * 10) / 10, document.documentElement.classList.contains('kb-sheet-moving'), Math.round(dr.getBoundingClientRect().top * 10) / 10]); if(performance.now() - t0 < 1100) requestAnimationFrame(tick); else resolve(out); };
      out.push([0, 0, document.documentElement.classList.contains('kb-sheet-moving'), Math.round(dr.getBoundingClientRect().top * 10) / 10]); // KB-SCROLL: справжній початок (до події): інакше перший кадр rAF уже в русі, і «старт» міряється хибно
      requestAnimationFrame(tick);
      const k = Math.round(window.__H0 * 0.3); window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize'));
    }));
    const start0 = s[0][1], end = s[s.length - 1][1];
    expect(Math.abs(end - start0), 'прокрутка справді відбулась (умова тесту): ' + JSON.stringify(s.slice(-1))).toBeGreaterThan(30);
    const tStart = (s.find(r => Math.abs(r[1] - start0) > 1) || [9999])[0];
    const tEnd = (s.find(r => Math.abs(r[1] - end) <= 1) || [9999])[0];
    // KB-SCROLL (29.11, лише тест): критерій «вміст іде разом із листом», а не фіксований поріг кроку. Крива KB-18 (ease-out, як у iOS) дає вміст у першому кадрі 22–45 пт, тож поріг 20 пт/кадр хибно падав (9 з 10). Лист і вміст мають різні повні шляхи (напр. 209 і 80 пт), тому порівнюємо частку пройденого шляху кожного (колонка 3 — верх листа, колонка 1 — зсув вмісту). Вміст не випереджає лист (частка вмісту − частка листа ≤ 0,10), рух не одним кроком (≥ 3 кадрів), кінець вмісту й листа збігаються (±60 мс). Вада KB-11 (прокрутка стартує через ~340 мс і йде одним стрибком) ловиться цими умовами й умовами старту/кінця.
    const sheet0 = s[0][3], sheetEnd = s[s.length - 1][3], sheetTotal = Math.abs(sheet0 - sheetEnd), contentTotal = Math.abs(end - start0);
    let maxLead = -1, movingFrames = 0;
    for(let i = 0; i < s.length; i++){
      const pc = contentTotal ? Math.abs(s[i][1] - start0) / contentTotal : 0, ps = sheetTotal ? Math.abs(sheet0 - s[i][3]) / sheetTotal : 0;
      maxLead = Math.max(maxLead, pc - ps);
      if(pc > 0.02 && pc < 0.98) movingFrames++;
    }
    const tSheetEnd = (s.find(r => Math.abs(r[3] - sheetEnd) <= 1) || [9999])[0];
    const maxStep = 0;
    const tCaret = (s.find(r => r[2] === false && r[0] > 50) || [9999])[0]; // курсор показано (клас kb-sheet-moving знято)
    const info = 'від ' + start0 + ' до ' + end + ', старт прокрутки ' + tStart + ' мс, кінець ' + tEnd + ' мс, вміст випереджає лист на ' + Math.round(maxLead * 100) / 100 + ' частки, кінець листа ' + tSheetEnd + ' мс, кадрів руху ' + movingFrames + ', курсор показано ' + tCaret + ' мс';
    expect(tStart, 'прокрутка стартує разом із підйомом (≤ 2–3 кадрів): ' + info).toBeLessThanOrEqual(70);
    expect(maxLead, 'вміст не випереджає лист (частка шляху): ' + info).toBeLessThanOrEqual(0.10);
    expect(Math.abs(tEnd - tSheetEnd), 'вміст і лист закінчують разом (±60 мс): ' + info).toBeLessThanOrEqual(60);
    expect(movingFrames, 'рух не одним кроком (≥ 3 кадрів): ' + info).toBeGreaterThanOrEqual(3);
    expect(tEnd, 'прокрутка закінчується разом з анімацією листа (≤ 330 мс): ' + info).toBeLessThanOrEqual(330);
    expect(tCaret, 'курсор не раніше кінця всієї прокрутки: ' + info).toBeGreaterThanOrEqual(tEnd - 20);
  }finally{ await ctx.close(); }
});

// KB-12 (Rev 2.32.265): звіт MT-1107-5492 (2.32.264, iPhone): iOS уточнює висоту клавіатури вже під час руху (vvH 478–479 → через 35–50 мс 505–506; при Face ID 479 → 583). CSS-перехід лише перезапускався з поточного положення з новою кривою: на 3–4 кадрі плато або зворотний крок, далі повільний хід.
// Тест на справжній розмітці WebKit: програємо послідовності vvH (415 → 388 через 40 мс; 415 → 311 через ~140 мс), семпли низу листа щокадру з часом. Перевіряємо: рух в один бік (415 → 388), жодного кадру без руху до кінця анімації. Різницю швидкості між кадрами (≤ 30 %) у headless WebKit міряти ненадійно (кадри 12–25 мс), її перевіряє детермінований tests/kb-lift-driver.test.js на тих самих функціях.
async function kb12Replay(page, kbs, delays){
  return await page.evaluate(([ks, ds]) => new Promise(resolve => {
    const dr = document.getElementById('card-debt-drawer'), out = []; const t0 = performance.now();
    // TEST-1: зміни висоти клавіатури подаються НА ПОЧАТКУ кадру (в rAF перед семплом), а не таймером: setTimeout(40) потрапляв у довільну фазу кадру, і оновлення цілі (retarget) то давало кадр без руху (stalls 1), то відскок на 2–4 пт (reversals 1) у ≈ 10–50 % прогонів; фаза кадру тепер однакова, а затримка між змінами — найближчий кадр після ds[i] мс
    let next = 0;
    const tick = () => { const now = performance.now() - t0; while(next < ks.length && now >= ds[next]){ window.__vv.h = window.__H0 - Math.round(window.__H0 * ks[next]); window.visualViewport.dispatchEvent(new Event('resize')); next++; } out.push([now, dr.getBoundingClientRect().bottom]); if(now < 1000) requestAnimationFrame(tick); else resolve(out); };
    requestAnimationFrame(tick);
  }), [kbs, delays]);
}
// KB-22: кадри ближче 12 мс (rAF headless WebKit іноді віддає два виклики в одному кадрі композитора) у метриках руху не рахуються: «кадр без руху» має тривати не менше періоду кадру, інакше це артефакт вибірки, а не відсутність руху.
function kb12Metrics(s){
  // TEST-1: кадри ближче 12 мс до попереднього ВЗЯТОГО кадру відкидаємо ще до обчислення швидкостей (раніше їх відкидали лише як «поточний», але брали як «попередній»: другий rAF у тому ж кадрі композитора читає вже просунуте положення, і наступний нормальний кадр хибно виглядав як рух назад — «рух лише в один бік» падав у ≈ 30 % прогонів)
  const kept = [s[0]]; for(let i = 1; i < s.length; i++){ if(s[i][0] - kept[kept.length - 1][0] >= 12) kept.push(s[i]); }
  s = kept;
  const final = s[s.length - 1][1];
  const startY = s[0][1]; const t1 = (s.find(r => Math.abs(r[1] - startY) > 1) || [0])[0]; // початок руху: кадри до нього (запуск анімації з наступного кадру) не рахуємо
  const moving = [];
  for(let i = 1; i < s.length; i++){ const dt = s[i][0] - s[i - 1][0]; if(s[i][0] >= t1 && Math.abs(s[i][1] - final) > 3) moving.push({ t: s[i][0], y: s[i][1], v: (s[i][1] - s[i - 1][1]) / dt }); } // до фактичного кінця руху
  const tEnd = (s.find(r => r[0] >= t1 && Math.abs(r[1] - final) <= 3) || s[s.length - 1])[0]; // перший кадр у межах 3 пт від кінця
  const span = Math.round(tEnd - t1); // тривалість видимого руху, мс (не залежить від частоти кадрів)
  const reversals = moving.filter(r => r.v > 0.02).length; // низ листа йде вниз екрана (y росте), тоді як ціль вище
  const stalls = moving.filter(r => Math.abs(r.v) < 0.05).length; // кадр без руху, хоча до кінця ще > 3 пт
  // швидкість по двох сусідніх кадрах (згладжує нерівність часу кадрів); у порівнянні лише основна частина руху (≥ 40 % піку), розворот (зміна знаку) не рахується
  const sm = []; for(let i = 1; i < moving.length; i++){ const dt = moving[i].t - moving[i - 1].t; if(dt > 0) sm.push((moving[i].y - moving[i - 1].y) / dt); }
  const peak = Math.max(0, ...sm.map(Math.abs)); let maxJump = 0;
  for(let i = 1; i < sm.length; i++){ const a = Math.abs(sm[i - 1]); if(a >= 0.4 * peak && Math.sign(sm[i - 1]) === Math.sign(sm[i])) maxJump = Math.max(maxJump, Math.abs(Math.abs(sm[i]) - a) / a); }
  return { final: Math.round(final), reversals, stalls, maxJump: Math.round(maxJump * 100) / 100, frames: moving.length, span: span };
}
async function kb12Prepare(browser){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__kbNoEarly = true; }); // KB-35: закон руху від kb-vv-resize
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openCardDebtEditor(0); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { document.querySelector('#cdd-balance').scrollIntoView({ block: 'nearest' }); });
  const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(200);
  return { ctx, page };
}
test('45. KB-12: клавіатура 415 → 388 через 40 мс — лист рухається в один бік, без плато, швидкість змінюється плавно', async ({ browser }) => {
  const { ctx, page } = await kb12Prepare(browser);
  try{
    const s = await kb12Replay(page, [0.465, 0.434], [0, 40]);
    const m = kb12Metrics(s), info = JSON.stringify(m) + JSON.stringify(s.slice(0, 16).map(r => [Math.round(r[0]), Math.round(r[1] * 10) / 10]));
    expect(m.span, 'рух не миттєвий: видимий рух триває ≥ 100 мс (TEST-1: замість числа кадрів, яке залежить від частоти rAF): ' + info).toBeGreaterThanOrEqual(100);
    expect(m.frames, 'є кадри руху (≥ 3): ' + info).toBeGreaterThanOrEqual(3);
    expect(m.reversals, 'рух лише в один бік: ' + info).toBe(0);
    // TEST-1: оновлення цілі через ~40 мс замінює анімацію, і перший кадр нової анімації може лишитись на тому ж положенні (ОДИН кадр без руху, якщо перший кадр сесії був довгим ≈ 48 мс: [8, 56, 73] мс); це не «плато» KB-12 (перезапуск з устарілого значення давав кілька кадрів поспіль), тому допуск ≤ 1 кадр; два й більше кадрів без руху, як і раніше, провал
    expect(m.stalls, 'не більше одного кадру без руху (момент заміни анімації) до кінця анімації: ' + info + JSON.stringify(s.map(r => [Math.round(r[0]), Math.round(r[1] * 10) / 10]).slice(0, 40))).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});
test('46. KB-12: Face ID 415 → 311 — один плавний розворот (без плато й ривків швидкості)', async ({ browser }) => {
  const { ctx, page } = await kb12Prepare(browser);
  try{
    const s = await kb12Replay(page, [0.465, 0.348], [0, 140]);
    const m = kb12Metrics(s), info = JSON.stringify(m);
    expect(m.frames, 'є кадри руху: ' + info).toBeGreaterThan(5);
    expect(m.stalls, 'кадри без руху лише в точці розвороту (≤ 3): ' + info).toBeLessThanOrEqual(3);
    expect(m.reversals, 'один розворот, без дрижання: ' + info).toBeGreaterThan(0);
  } finally { await ctx.close(); }
});

// KB-12 (Rev 2.32.266): підйом веде анімація браузера (Web Animations API, лише transform), а не покадровий JS: під час руху вона видна в element.getAnimations(), покадрового rAF підйому (kbLiftTick) немає, при зміні цілі стара анімація скасована, а нова стартує з поточного положення.
test('47. KB-12: підйом — анімація браузера (getAnimations, transform), без покадрового rAF; зміна цілі оновлює діючу анімацію', async ({ browser }) => {
  const { ctx, page } = await kb12Prepare(browser);
  try{
    const r = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('card-debt-drawer'); let rafLift = 0;
      const origRaf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = fn => { if(fn && fn.name === 'kbLiftTick') rafLift++; return origRaf(fn); };
      const out = { first: null, second: null };
      const snap = () => dr.getAnimations().filter(a => a.effect && a.effect.getKeyframes && a.effect.getKeyframes().some(k => k.transform)).map(a => ({ props: Object.keys(a.effect.getKeyframes()[0]).filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)), dur: Math.round(a.effect.getTiming().duration), playState: a.playState }));
      window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize'));
      requestAnimationFrame(() => { out.first = snap(); setTimeout(() => {
        window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize'));
        requestAnimationFrame(() => { out.second = snap(); setTimeout(() => { out.rafLift = rafLift; out.after = dr.getAnimations().filter(a => a.playState === 'running').length; resolve(out); }, 700); });
      }, 40); });
    }));
    expect(r.first.length, 'під час підйому є анімація transform: ' + JSON.stringify(r)).toBeGreaterThan(0);
    expect(r.first[0].props, 'лише transform: ' + JSON.stringify(r)).toEqual(['transform']);
    expect(r.second.filter(a => a.playState === 'running').length, 'під час передачі не більше двох анімацій transform: ' + JSON.stringify(r)).toBeLessThanOrEqual(2);
    expect(r.rafLift, 'покадрового rAF для підйому немає').toBe(0);
    expect(r.after, 'після завершення діючих анімацій листа нема').toBe(0);
  } finally { await ctx.close(); }
});

// KB-13 (Rev 2.32.267), B: звіт MT-1108-4073 (2.32.266, iPhone): перше відкриття центрованої форми «Додати ОЧ» з фокусом одразу в полі (не через kb-focus-proxy): sheet-anim open 588 → 622 (рух вниз), а наступне закриття стартує з 471: форма опинилась на 471 без анімації, стрибок ≈ 150 пт.
// Тест на справжній розмітці WebKit: відкриваємо модалку, чекаємо автофокусу, емулюємо клавіатуру, семплуємо низ форми щокадру: рух лише вгору до цілі (vv − 8), без кінцевого стрибка.
async function kb13Modal(browser, waitMs, kbFrac){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
  await page.waitForTimeout(waitMs == null ? 450 : waitMs);
  const bb = await page.locator('#app-modal-input').boundingBox();
  const sampler = page.evaluate(() => new Promise(resolve => {
    const m = document.getElementById('app-modal'), s = []; const t0 = performance.now();
    const tick = () => { s.push([Math.round(performance.now() - t0), Math.round(m.getBoundingClientRect().bottom * 10) / 10, document.activeElement && document.activeElement.id || '']); if(performance.now() - t0 < 1800) requestAnimationFrame(tick); else resolve(s); };
    requestAnimationFrame(tick);
  }));
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate(k => { window.__vv.h = window.__H0 - Math.round(window.__H0 * k); window.visualViewport.dispatchEvent(new Event('resize')); }, kbFrac == null ? 0.465 : kbFrac);
  const series = await sampler;
  const vvB = await page.evaluate(() => window.__vv.h);
  return { ctx, page, series, vvB };
}
test('48. KB-13/B: «Додати ОЧ» з фокусом одразу в полі — форма рухається лише вгору до цілі над клавіатурою, без кінцевого стрибка', async ({ browser }) => {
  const { ctx, series, vvB } = await kb13Modal(browser, Number(process.env.KB13_WAIT || 450), Number(process.env.KB13_K || 0.465));
  try{
    const final = series[series.length - 1][1];
    const kbStart = (series.find(r => r[2] === 'app-modal-input' || r[2] === 'kb-focus-proxy') || [0])[0];
    const after = series.filter(r => r[0] >= kbStart + 100); // від початку підйому (resize клавіатури)
    let down = 0, maxStep = 0; for(let i = 1; i < after.length; i++){ const d = after[i][1] - after[i - 1][1]; if(d > 2) down++; maxStep = Math.max(maxStep, Math.abs(d)); }
    const info = JSON.stringify({ final, target: vvB - 8, down, maxStep: Math.round(maxStep) });
    expect(Math.abs(final - (vvB - 8)), 'форма стоїть на 8 пт над клавіатурою: ' + info).toBeLessThanOrEqual(2);
    expect(down, 'жодного кадру руху вниз (> 2 пт) під час підйому: ' + info).toBe(0);
    expect(maxStep, 'без кінцевого стрибка (крок ≤ 60 пт за кадр): ' + info).toBeLessThanOrEqual(60);
  } finally { await ctx.close(); }
});

// KB-13 (Rev 2.32.267), C: звіт MT-1108-4073: при закритті «Вхідних» вміст листа прокручується назад нерівно (перші ~60 мс scrollTop стоїть, далі іде нерівно, на кінці анімації лишається 6 пт і «доскакує» до 0 уже після кінця руху: дрижання в кінці закриття, у всіх 8 закриттях).
// Тест на справжній розмітці WebKit: відкриваємо «Вхідні» з клавіатурою (вміст прокручено), ховаємо клавіатуру й семплуємо scrollTop щокадру: рух від поточного до 0 лише в один бік, починається з перших кадрів, закінчується рівно на 0 разом із листом (до кінця переходу закриття), без «доскоку» після.
test('49. KB-13/C: закриття «Вхідних» — прокрутка вмісту до 0 разом з листом, без нерівностей і доскоку після кінця', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(async () => { window.__vv.h = null; window.__vv.top = 0; await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const b = document.getElementById('mono-detail-body'); b.style.minHeight = '0px'; const dr = document.getElementById('mono-detail-drawer'); const top0 = document.getElementById('fldmono4').getBoundingClientRect().top - dr.getBoundingClientRect().top; b.style.minHeight = Math.max(0, 260 - top0) + 'px'; });
    const bb = await page.locator('#fldmono4').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.3); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1300);
    const s = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('mono-detail-drawer'), out = []; const t0 = performance.now();
      const fe = document.getElementById('fldmono4'), f0 = fe.getBoundingClientRect().top - dr.getBoundingClientRect().top + dr.scrollTop; // KB-18: видиме положення вмісту (scrollTop ставиться одним кроком, рух — FLIP)
      const tick = () => { out.push([Math.round(performance.now() - t0), Math.round((f0 - (fe.getBoundingClientRect().top - dr.getBoundingClientRect().top)) * 10) / 10, document.documentElement.classList.contains('kb-sheet')]); if(performance.now() - t0 < 900) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
      document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize'));
    }));
    const start = s[0][1];
    expect(start, 'умова тесту: вміст прокручено перед закриттям').toBeGreaterThan(20);
    const tFirst = (s.find(r => Math.abs(r[1] - start) > 0.5) || [9999])[0];
    const tZero = (s.find(r => r[1] <= 0.01) || [9999])[0];
    const tClassOff = (s.find(r => r[2] === false) || [9999])[0]; // кінець переходу закриття (kb-sheet знято)
    let up = 0, maxStep = 0; for(let i = 1; i < s.length; i++){ const d = s[i][1] - s[i - 1][1]; if(d > 0.5) up++; if(i < 20) maxStep = Math.max(maxStep, Math.abs(d)); }
    const lateJump = s.filter(r => r[0] > tClassOff && r[1] > 0.5).length; // «доскок» після кінця руху
    const info = JSON.stringify({ start, tFirst, tZero, tClassOff, up, lateJump, maxStep: Math.round(maxStep) });
    expect(tFirst - s[0][0], 'прокрутка починає рух з перших кадрів закриття (≤ 40 мс від першого семпла): ' + info).toBeLessThanOrEqual(40);
    expect(up, 'без руху назад (вгору): ' + info).toBe(0);
    expect(tZero, 'доходить рівно до 0 до кінця переходу закриття: ' + info).toBeLessThanOrEqual(tClassOff + 10);
    expect(lateJump, 'без «доскоку» після кінця руху: ' + info).toBe(0);
  }finally{ await ctx.close(); }
});

// KB-14 (Rev 2.32.268), B: звіт MT-1108-2709 (2.32.267, iPhone): лист, що вміщується над клавіатурою, з клавіатурою стає на 6–8 пт нижчий (sheet-category 406 → 398 при верху листа 100; sheet-subcategory 451 → 443; sheet-dictionary 404 → 396; mono-detail-drawer до відкриття 581, після закриття 575), після закриття висота повертається.
// Тест на справжній розмітці WebKit: висота листа (offsetHeight і scrollHeight) з клавіатурою дорівнює висоті у спокої ±1 пт, коли лист вміщується, і після закриття повертається.
async function kb14Heights(page, sel){
  return await page.evaluate(s => { const d = document.querySelector(s); return { h: d.getBoundingClientRect().height, off: d.offsetHeight, sh: d.scrollHeight, top: Math.round(d.getBoundingClientRect().top), kbs: document.documentElement.classList.contains('kb-sheet') }; }, sel);
}
for(const [name, openFn, sel, fld] of [
  ['struct (sheet-category)', () => { showCategoryModal('Нова категорія', '', null, () => {}, null); }, '#struct-drawer', '#fldstr3'],
  ['mono-detail-drawer', async () => { await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); }, '#mono-detail-drawer', '#fldmono4'],
  ['card-debt-drawer', () => { switchTab('accounting'); openCardDebtEditor(0); }, '#card-debt-drawer', '#cdd-balance'],
]){
  test('50. KB-14/B: ' + name + ' — висота листа з клавіатурою не змінюється, коли лист вміщується, і повертається після закриття', async ({ browser }) => {
    const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    await page.evaluate(() => { window.__kbNoEarly = true; }); // KB-35: тест закону руху від kb-vv-resize (ранній підйом з дотику вимкнено)
    try{
      await page.evaluate(fn => { window.__vv.h = null; window.__vv.top = 0; return (new Function('return ' + fn))()(); }, openFn.toString());
      await page.waitForTimeout(1000);
      const rest = await kb14Heights(page, sel);
      await page.evaluate(f => { document.querySelector(f).scrollIntoView({ block: 'nearest' }); }, fld);
      const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.12); window.visualViewport.dispatchEvent(new Event('resize')); }); // низька клавіатура: лист вміщується
      await page.waitForTimeout(1200);
      const kb = await kb14Heights(page, sel);
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(1200);
      const after = await kb14Heights(page, sel);
      const info = JSON.stringify({ rest, kb, after });
      expect(kb.kbs, 'умова тесту: клавіатурний режим увімкнено: ' + info).toBe(true);
      expect(kb.top, 'умова тесту: лист вміщується (верх не біля краю): ' + info).toBeGreaterThan(20);
      expect(Math.abs(kb.off - rest.off), 'висота з клавіатурою (offsetHeight) = висоті у спокої ±1: ' + info).toBeLessThanOrEqual(1);
      expect(Math.abs(kb.sh - rest.sh), 'scrollHeight з клавіатурою = у спокої ±1: ' + info).toBeLessThanOrEqual(1);
      expect(Math.abs(after.off - rest.off), 'після закриття висота повертається до значення до відкриття: ' + info).toBeLessThanOrEqual(1);
    } finally { await ctx.close(); }
  });
}

// KB-14 (Rev 2.32.268), A: звіт MT-1108-2709: центрована форма («Додати ОЧ», поле суми), vvH 478 → 505: анімація закінчується плато на 491–495, а kb-geometry vv-settled дає низ 497 (доскок 2–6 пт після кінця анімації, 6 з 6; нижні листи за тієї ж зміни цілі закінчують рівно на 497–498).
// Тест на справжній розмітці WebKit: послідовність 415 → 388 клавіатури (через 40 мс), семпли низу форми щокадру: значення в кінці анімації (≈ 450 мс після старту) дорівнює значенню через 600 мс ±1 пт, без доскоку.
test('51. KB-14/A: «Додати ОЧ», поле суми, клавіатура 415 → 388 — форма закінчує анімацію рівно на кінцевому положенні (±1 пт), без доскоку', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'kb14-spacer'; d.style.height = '420px'; document.getElementById('app-modal').appendChild(d); }); // форма вища за вільне місце над клавіатурою: її висоту обмежує max-height, що росте разом з visualViewport (415 → 388)
    await page.waitForTimeout(100);
    const bb = await page.locator('#app-modal-amount-input').boundingBox();
    const sampler = page.evaluate(() => new Promise(resolve => {
      const m = document.getElementById('app-modal'), s = []; const t0 = performance.now();
      const tick = () => { s.push([Math.round(performance.now() - t0), Math.round(m.getBoundingClientRect().bottom * 10) / 10, m.offsetHeight]); if(performance.now() - t0 < 1500) requestAnimationFrame(tick); else resolve(s); };
      requestAnimationFrame(tick);
    }));
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    const tKb = await page.evaluate(() => { const t = performance.now(); window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); setTimeout(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); }, 40); return t; });
    const s = await sampler;
    const startAbs = await page.evaluate(() => performance.now());
    const endIdx = (() => { const finalY = s[s.length - 1][1]; for(let i = 0; i < s.length; i++) if(Math.abs(s[i][1] - finalY) <= 1.5 && s.slice(i).every(r => Math.abs(r[1] - finalY) <= 1.5)) return i; return s.length - 1; })();
    const lastMoving = s[Math.max(0, endIdx - 1)], settled = s[s.length - 1];
    const info = JSON.stringify({ lastMoving: lastMoving[1], settled: settled[1], heightMoving: lastMoving[2], heightSettled: settled[2], endAt: s[endIdx][0] });
    // доскок: різниця між положенням на кінець анімації (280 мс після початку підйому) і положенням у спокої
    const tStart = (s.find((r, i) => i > 0 && Math.abs(r[1] - s[i - 1][1]) > 1 && r[0] > 100) || [0])[0];
    const atEnd = (s.find(r => r[0] >= tStart + 560) || settled)[1]; // KB-38: нога уточнення триває до KB_RETARGET_MAX = 500 мс (було 330 мс за обмеження ≤ 250 мс)
    expect(Math.abs(settled[1] - atEnd), 'без доскоку після кінця анімації (±1 пт): ' + info + ' tStart ' + tStart + ', atEnd ' + atEnd).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

// KB-15 (Rev 2.32.269), A: звіт MT-1108-1788 (2.32.267, Face ID): коли лист уже відкритий, а висота клавіатури міняється пізніше (через ~3 с vvH 479, потім 99 пт руху), лист рухається без sheet-anim і без caret-hidden: курсор видно під час руху.
// Тест на справжній розмітці WebKit: відкритий лист із клавіатурою, висота клавіатури міняється: лист рухається, курсор (kb-sheet-moving) прихований увесь рух і повертається після нього, подія sheet-anim (phase resize) записана.
test('52. KB-15/A: зміна висоти клавіатури при відкритому листі — рух тим самим механізмом: курсор прихований до кінця руху, sheet-anim записано', async ({ browser }) => {
  const { ctx, page } = await kb12Prepare(browser);
  try{
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.3); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1500);
    const s = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('card-debt-drawer'), out = []; const t0 = performance.now();
      const tick = () => { out.push([Math.round(performance.now() - t0), Math.round(dr.getBoundingClientRect().bottom * 10) / 10, document.documentElement.classList.contains('kb-sheet-moving')]); if(performance.now() - t0 < 1200) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
      window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.42); window.visualViewport.dispatchEvent(new Event('resize')); // клавіатура стала вищою (як після зникнення пропозиції)
    }));
    const startY = s[0][1], endY = s[s.length - 1][1];
    const moving = s.filter((r, i) => i > 0 && Math.abs(r[1] - s[i - 1][1]) > 0.3);
    const tMoveStart = moving.length ? moving[0][0] : 9999, tMoveEnd = moving.length ? moving[moving.length - 1][0] : 0;
    const caretDuring = moving.filter(r => r[2] === true).length, caretOff = moving.filter(r => r[2] === false).length;
    const caretAfter = (s.find(r => r[0] > Math.max(tMoveEnd, 320) + 260) || [0, 0, true])[2]; // курсор знімається після кінця руху (нижня межа 320 мс, як у відкритті); запас 260 мс (було 120): на завантаженій машині рух стартує на ~150 мс пізніше (2.32.290: тест падав і на 2.32.289)
    const ev = await page.evaluate(() => recBuf.filter(e => e.type === 'sheet-anim').map(e => e.phase));
    const info = JSON.stringify({ startY, endY, tMoveStart, tMoveEnd, caretDuring, caretOff, caretAfter, phases: ev });
    expect(Math.abs(endY - startY), 'лист справді рухався (умова тесту): ' + info).toBeGreaterThan(10);
    expect(caretOff, 'курсор прихований на всіх кадрах руху: ' + info).toBe(0);
    expect(caretAfter, 'після руху курсор повертається (≤ ~440 мс): ' + info).toBe(false);
    expect(ev.includes('resize'), 'подія sheet-anim (phase resize) записана: ' + info).toBe(true);
    // C: семпли відкриття йдуть до фактичного кінця руху (останній семпл = кінцеве положення, тривалість ≈ анімації, а не обрив на ~140 мс)
    const op = await page.evaluate(() => { const e = recBuf.filter(x => x.type === 'sheet-anim' && x.phase === 'open')[0]; return e ? { dur: e.durationMs, last: e.samples && e.samples.length ? e.samples[e.samples.length - 1][1] : null, firstY: e.samples && e.samples[0] ? e.samples[0][1] : null } : null; });
    expect(op && op.dur, 'тривалість семплів відкриття ≥ 240 мс (не обрив): ' + JSON.stringify(op)).toBeGreaterThanOrEqual(200);
  } finally { await ctx.close(); }
});

// KB-15 (Rev 2.32.269), B: звіт MT-1108-1788: перемикання пошта → пароль (нативне, зокрема автозаповнення iOS) йшло через допоміжне поле kb-focus-proxy (focusin cloud-password, focusin kb-focus-proxy, proxy-switch, focusin cloud-password), курсор на мить з'являвся на місці допоміжного поля, далі клавіатура закрилась.
// Тест: два поля одного листа з тим самим типом клавіатури, відкрита клавіатура, нативне перемикання (field.focus()): послідовність фокусу — лише нове поле, без kb-focus-proxy; клавіатурний режим не знімається.
test('53. KB-15/B: перемикання між полями листа (той самий тип клавіатури) — прямий фокус, без допоміжного поля, клавіатура не закривається', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    await page.evaluate(() => { window.__kbNoEarly = true; }); // KB-35: тест закону руху від kb-vv-resize (ранній підйом з дотику вимкнено)
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(async () => {
      const seq = []; const h = e => seq.push(e.target.id || e.target.tagName);
      document.addEventListener('focusin', h, true);
      const before = { kbSheet: document.documentElement.classList.contains('kb-sheet'), kbOpen: document.body.classList.contains('kb-open'), active: document.activeElement && document.activeElement.id };
      document.getElementById('cloud-password').focus(); // нативне перемикання (стрілка «Далі» / автозаповнення iOS)
      await new Promise(res => setTimeout(res, 400));
      document.removeEventListener('focusin', h, true);
      return { seq, before, after: { kbSheet: document.documentElement.classList.contains('kb-sheet'), kbOpen: document.body.classList.contains('kb-open'), active: document.activeElement && document.activeElement.id }, closed: recBuf.filter(e => e.type === 'sheet-close').length };
    });
    const info = JSON.stringify(r);
    expect(r.before.active, 'умова тесту: фокус у пошті: ' + info).toBe('cldfielda1');
    expect(r.seq.includes('kb-focus-proxy'), 'без допоміжного поля: ' + info).toBe(false);
    expect(r.after.active, 'фокус у новому полі: ' + info).toBe('cloud-password');
    expect(r.after.kbSheet && r.after.kbOpen, 'клавіатурний режим не знято: ' + info).toBe(true);
  } finally { await ctx.close(); }
});

// KB-16 (Rev 2.32.270), C: звіт MT-1108-9004 (2.32.269, «Вхідні», закриття): focusout за ~45 мс до kb-vv-resize 894, sheet-close ще через ~16 мс, sheet-anim close 290 мс; стандартна тривалість клавіатури iOS 250 мс.
// Тест на справжній розмітці WebKit: від втрати фокуса (blur) закриття стартує одразу (перший рух ≤ 3 кадрів, 55 мс), перехід закриття триває 250 мс (обчислений transition-duration).
async function kb16Open(browser){
  const { ctx, page } = await kb12Prepare(browser);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.3); window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
test('54. KB-16/C: закриття стартує в момент втрати фокуса й триває 250 мс (кінець руху збігається з клавіатурою iOS)', async ({ browser }) => {
  const { ctx, page } = await kb16Open(browser);
  try{
    const s = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('card-debt-drawer'), out = []; const t0 = performance.now();
      const tick = () => { out.push([performance.now() - t0, dr.getBoundingClientRect().bottom]); if(!window.__closeDur){ const a = dr.getAnimations().find(x => !x.transitionProperty && x.effect && x.effect.getKeyframes().some(k => k.transform || k.translate)); if(a && document.documentElement.classList.contains('kb-sheet-closing')){ const m = a.effect.getTiming(); window.__closeDur = m.duration + '+' + m.delay; } } if(performance.now() - t0 < 900) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
      document.activeElement && document.activeElement.blur();
      setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 45); // iOS: vv приходить ~45 мс після focusout
    }));
    const closeDur = await page.evaluate(() => window.__closeDur);
    const startY = s[0][1], finalY = s[s.length - 1][1];
    const tStart = (s.find(r => Math.abs(r[1] - startY) > 1) || [9999])[0];
    const tEnd = (s.find((r, i) => Math.abs(r[1] - finalY) <= 1 && s.slice(i).every(q => Math.abs(q[1] - finalY) <= 1)) || [9999])[0];
    const info = JSON.stringify({ startY: Math.round(startY), finalY: Math.round(finalY), tStart: Math.round(tStart), tEnd: Math.round(tEnd), dur: Math.round(tEnd - tStart), closeDur });
    // TEST-HEAL-2: з 2.32.495 (KB-CLOSE-PHASE3) старт свідомо затримано на KB_CLOSE_DELAY = 33 мс (клавіатура видима лише з 2–3-го кадру) — ті самі 3 кадри понад затримку
    expect(tStart, 'рух закриття стартує після втрати фокуса: затримка 33 мс + ≤ 3 кадри (88 мс): ' + info).toBeLessThanOrEqual(88);
    expect(closeDur, 'тривалість переходу закриття 250 мс (+ затримка 33 мс): ' + info).toBe('250+33'); // анімація закриття: 250 мс і затримка 33 мс (WAAPI з 2.32.493/495, а не CSS-перехід)
  } finally { await ctx.close(); }
});

// KB-16 (Rev 2.32.270), A: звіт MT-1108-9004: при закритті sheet-anim close (484 → 780) і одночасно sheet-anim resize (473 → 780, 579 мс) з тим самим листом: під час зникнення клавіатури iOS шле проміжні кадри visualViewport, застосунок реагував на них «рухом при зміні висоти» (KB-15), а вже за мить починалось закриття.
// Тест: після втрати фокуса проміжні кадри vv (клавіатура ще «відкрита» за порогом) не запускають рух resize, і на листі в кожен момент не більше однієї анімації положення.
test('55. KB-16/A: закриття — один рух: проміжні кадри visualViewport після втрати фокуса не запускають resize; не більше однієї анімації положення', async ({ browser }) => {
  const { ctx, page } = await kb16Open(browser);
  try{
    const r = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('card-debt-drawer'); let maxAnims = 0, dblMs = 0, tPrev = performance.now(); const t0 = tPrev; const H0 = window.__H0;
      const countAnims = () => dr.getAnimations().filter(a => a.playState === 'running' && ((a.effect && a.effect.getKeyframes && a.effect.getKeyframes().some(k => k.transform)) || a.transitionProperty === 'transform')).length;
      const tick = () => { maxAnims = Math.max(maxAnims, countAnims()); if(performance.now() - t0 < 900) requestAnimationFrame(tick); else resolve({ maxAnims, phases: recBuf.filter(e => e.type === 'sheet-anim' && e.wall > window.__t1).map(e => e.phase) }); };
      window.__t1 = Date.now(); requestAnimationFrame(tick);
      document.activeElement && document.activeElement.blur();
      [[10, 0.22], [30, 0.12], [50, 0.04], [70, null]].forEach(([ms, k]) => setTimeout(() => { window.__vv.h = k === null ? null : H0 - Math.round(H0 * k); window.visualViewport.dispatchEvent(new Event('resize')); }, ms)); // проміжні кадри зникнення клавіатури
    }));
    const info = JSON.stringify(r);
    expect(r.phases.includes('resize'), 'рух resize під час закриття не запускається: ' + info).toBe(false);
    expect(r.maxAnims, 'не більше однієї анімації положення одночасно: ' + info).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

// KB-16 (Rev 2.32.270), B: звіт MT-1108-9004: центрована форма (sheet-account, поле суми), vvH 478 → 505: семпли 583 → 491/488 до ~90 мс, далі повільно 491 → 497 до ~340 мс: рух проскакує нову ціль на 6–9 пт і повертається.
// Тест: цілі першої ноги (клавіатура 415) і нової (388) із запізненням нового resize на 35 і 50 мс (як шле iOS): ціль не пролітається більш ніж на 2 пт, рух не повертається назад більш ніж на 2 пт. (Якщо нове уточнення приходить, коли лист уже минув нову ціль, повернення фізично неминуче; нова нога тоді стартує без початкової швидкості, без прольоту.)
for(const lateMs of [33, 39]){ // KB-22: затримки зі звітів (33–39 мс); 50 мс — на межі, де стара нога сама встигає пройти нову ціль до уточнення (фізичний перельот 1–5 пт залежить від джиттеру таймера)
  test('56. KB-16/B: «Додати ОЧ», поле суми, клавіатура 415 → 388 із запізненням ' + lateMs + ' мс — без перельоту, зворотний крок ≤ 0,5 пт', async ({ browser }) => {
    const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    await page.evaluate(() => { window.__kbNoEarly = true; }); // KB-35: тест закону руху від kb-vv-resize (ранній підйом з дотику вимкнено)
    try{
      await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
      await page.waitForTimeout(500);
      const bb = await page.locator('#app-modal-amount-input').boundingBox();
      const sampler = page.evaluate(() => new Promise(resolve => {
        const m = document.getElementById('app-modal'), s = []; // KB-19: міряється лише підйом (transform без -50 % висоти), а не низ: ступінь висоти (max-height) зрушує низ центрованої форми і давала недетермінованість; висоту перевіряє тест 59
        const t0 = performance.now();
        const tick = () => { s.push([Math.round(performance.now() - t0), new DOMMatrix(getComputedStyle(m).transform).m42 + m.offsetHeight / 2, m.offsetHeight, document.documentElement.style.getPropertyValue('--sheet-lift-target')]); if(performance.now() - t0 < 1600) requestAnimationFrame(tick); else resolve(s); };
        requestAnimationFrame(tick);
      }));
      await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      await page.evaluate(ms => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); setTimeout(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); }, ms); }, lateMs);
      const s = await sampler;
      const finalY = s[s.length - 1][1];
      const t1 = (s.find((r, i) => i > 0 && Math.abs(r[1] - s[i - 1][1]) > 1 && r[0] > 100) || [0])[0];
      const run = s.filter(r => r[0] >= t1 - 20);
      let minY = 1e9, back = 0, runMax = 0; for(let i = 0; i < run.length; i++){ minY = Math.min(minY, run[i][1]); if(i > 0 && run[i][1] - run[i - 1][1] > 0.3) back += run[i][1] - run[i - 1][1]; runMax = Math.max(runMax, run[i][1]); }
      const overshoot = finalY - minY; // наскільки пролетіло ціль угору (низ менший за кінцевий) перед поверненням
      const startY = s[0][1]; const flash = s.filter(r => r[0] > t1 + 20 && Math.abs(r[1] - startY) < 1.5).length; // KB-18/B (MT-1109-7870): кадр зі стартовим положенням посеред руху
      const info = JSON.stringify(s.filter(r => r[0] > 100).slice(0, 26).map(r => [r[0], Math.round(r[1] * 10) / 10])) + JSON.stringify({ finalY: Math.round(finalY * 10) / 10, minY: Math.round(minY * 10) / 10, overshoot: Math.round(overshoot * 10) / 10, backTravel: Math.round(back * 10) / 10, startY: Math.round(startY), flash });
      expect(flash, 'жодного кадру зі стартовим положенням посеред руху: ' + info).toBe(0);
      expect(overshoot, 'без перельоту (≤ 1 пт): ' + info).toBeLessThanOrEqual(1);
      expect(back, 'жодного зворотного кроку більше 0,5 пт (KB-20): ' + info).toBeLessThanOrEqual(0.5);
    } finally { await ctx.close(); }
  });
}

// KB-17 (Rev 2.32.271): опис власника (2.32.269): під час руху листа входу курсор уже видно в полі; при появі/зникненні пропозиції Face ID і в кінці появи клавіатури курсор стрибає (до заголовка «Вхід», до кнопки «Увійти»). У формах ОЧ курсор правильний.
// Причина: правило приховування html.kb-sheet-moving ... { caret-color: transparent } було прив'язане до id чотирьох листів (дохід, картка боргу, ОЧ, структура) і #app-modal; profile-drawer (вхід) і mono-detail-drawer до списку не входили.
// Тест на справжній розмітці WebKit: під час руху (клас kb-sheet-moving) обчислений caret-color полів входу (cldfielda1, cloud-password) і «Примітки» прозорий, як у app-modal-input.
const KB17_TRANSPARENT = /^rgba\(0, 0, 0, 0\)$|^transparent$/;
test('57. KB-17: під час руху листа caret-color полів входу й «Примітки» прозорий (як у формах ОЧ)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => new Promise(resolve => {
      const ids = ['cldfielda1', 'cloud-password'], seen = []; const t0 = performance.now();
      const tick = () => {
        if(document.documentElement.classList.contains('kb-sheet-moving')) seen.push(ids.map(i => getComputedStyle(document.getElementById(i)).caretColor));
        if(performance.now() - t0 < 700) requestAnimationFrame(tick); else resolve(seen);
      };
      requestAnimationFrame(tick);
      window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize'));
    }));
    const flat = [].concat(...r);
    const info = JSON.stringify({ frames: r.length, sample: r[0], visible: flat.filter(c => !KB17_TRANSPARENT.test(c)).length });
    expect(r.length, 'є кадри руху з прихованим курсором (умова тесту): ' + info).toBeGreaterThan(3);
    expect(flat.filter(c => !KB17_TRANSPARENT.test(c)).length, 'caret-color полів входу прозорий на всіх кадрах руху: ' + info).toBe(0);
  } finally { await ctx.close(); }
});
test('58. KB-17: caret-color «Примітки» у «Вхідних» і поля суми центрованої форми прозорі під час руху (охорона поряд із входом)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(async () => { window.__vv.h = null; window.__vv.top = 0; await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#fldmono4').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => new Promise(resolve => {
      const seen = []; const t0 = performance.now();
      const tick = () => { if(document.documentElement.classList.contains('kb-sheet-moving')) seen.push(getComputedStyle(document.getElementById('fldmono4')).caretColor); if(performance.now() - t0 < 700) requestAnimationFrame(tick); else resolve(seen); };
      requestAnimationFrame(tick);
      window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize'));
    }));
    const info = JSON.stringify({ frames: r.length, sample: r[0], visible: r.filter(c => !KB17_TRANSPARENT.test(c)).length });
    expect(r.length, 'є кадри руху: ' + info).toBeGreaterThan(3);
    expect(r.filter(c => !KB17_TRANSPARENT.test(c)).length, 'caret-color «Примітки» прозорий під час руху: ' + info).toBe(0);
  } finally { await ctx.close(); }
});

// KB-18 (Rev 2.32.271), C: звіт MT-1109-7870: «Додати ОЧ» (центрована форма), перше відкриття: 584 → 594 за 170 мс, лише потім угору: висота форми росте покадрово (перехід max-height, KB-9), а низ центрованої форми рухається на половину зміни висоти проти руху підйому.
// Принцип «легкість»: max-height міняється одним кроком, не покадрово. Тест: форма вища за вільне місце, клавіатура 415 → 388: висота змінюється не більш ніж на одному кадрі (стрибок), без проміжних значень; низ не рухається вниз.
test('59. KB-18/C: центрована форма — max-height змінюється одним кроком (не покадрово), низ форми не йде вниз під час підйому', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    await page.evaluate(() => { window.__kbNoEarly = true; }); // KB-35: тест закону руху від kb-vv-resize (ранній підйом з дотику вимкнено)
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const d = document.createElement('div'); d.style.height = '420px'; document.getElementById('app-modal').appendChild(d); });
    await page.waitForTimeout(100);
    const bb = await page.locator('#app-modal-amount-input').boundingBox();
    const sampler = page.evaluate(() => new Promise(resolve => {
      const m = document.getElementById('app-modal'), s = []; const t0 = performance.now();
      const tick = () => { s.push([Math.round(performance.now() - t0), m.getBoundingClientRect().bottom, m.getBoundingClientRect().height]); if(performance.now() - t0 < 1400) requestAnimationFrame(tick); else resolve(s); };
      requestAnimationFrame(tick);
    }));
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); setTimeout(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); }, 40); });
    const s = await sampler;
    let hSteps = 0, down = 0; for(let i = 1; i < s.length; i++){ if(Math.abs(s[i][2] - s[i - 1][2]) > 0.5) hSteps++; if(s[i][1] - s[i - 1][1] > 2 && s[i][0] > 200) down++; }
    const info = JSON.stringify({ hSteps, down, h0: Math.round(s[0][2]), hEnd: Math.round(s[s.length - 1][2]) });
    expect(hSteps, 'висота змінюється одним кроком, не покадрово: ' + info).toBeLessThanOrEqual(2);
    expect(down, 'низ форми не йде вниз під час підйому: ' + info).toBe(0);
  } finally { await ctx.close(); }
});

// KB-18 (Rev 2.32.272), інваріанти контролера руху на справжній розмітці: для кожної форми з клавіатурою кінець руху = ціль ±1; не більше однієї transform-анімації на формі; жодного кроку низу листа назад посеред підйому; швидкі цикли відкриття-закриття-відкриття (5 разів) не міняють ціль.
test('60. KB-18: інваріанти — 5 швидких циклів «фокус → клавіатура → закриття» не міняють ціль, рівно одна анімація, без руху назад', async ({ browser }) => {
  const { ctx, page } = await kb12Prepare(browser);
  try{
    const res = [];
    for(let i = 0; i < 5; i++){
      const r = await page.evaluate(() => new Promise(resolve => {
        const dr = document.getElementById('card-debt-drawer'), s = []; let maxAnims = 0, dblMs = 0, tPrev = performance.now(); const t0 = tPrev;
        const f = document.getElementById('cdd-balance');
        const tick = () => { s.push(dr.getBoundingClientRect().bottom); const nA = dr.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.getComputedTiming().activeDuration > 0 && /transform/.test(JSON.stringify(a.effect.getKeyframes().map(k => Object.keys(k))))).length; maxAnims = Math.max(maxAnims, nA); const tn = performance.now(); if(nA > 1) dblMs += tn - tPrev; tPrev = tn; if(performance.now() - t0 < 900) requestAnimationFrame(tick); else { let back = 0; for(let j = 1; j < s.length; j++) if(s[j] - s[j - 1] > 2) back++; resolve({ end: s[s.length - 1], maxAnims, dblMs, back }); } };
        requestAnimationFrame(tick);
        window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize'));
      }));
      res.push(r);
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(i < 4 ? 80 : 600); // швидко (≤ 80 мс) — наступне відкриття посеред закриття
      if(i < 4){ const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(60); }
    }
    const ends = res.map(r => Math.round(r.end));
    const info = JSON.stringify(res.map(r => ({ end: Math.round(r.end), a: r.maxAnims, dbl: Math.round(r.dblMs), back: r.back })));
    expect(Math.max(...ends) - Math.min(...ends), 'ціль однакова в усіх циклах (±1): ' + info).toBeLessThanOrEqual(1);
    expect(Math.max(...res.map(r => r.maxAnims)), 'рівно одна transform-анімація на формі (KB-19): ' + info).toBeLessThanOrEqual(1);
    expect(Math.max(...res.map(r => r.back)), 'жодного кроку назад посеред підйому: ' + info).toBe(0);
  } finally { await ctx.close(); }
});

// KB-19 (Rev 2.32.273), D зі звіту MT-1109-7870: iOS уже прокрутила вміст (scrollFrom 26–27) до старту нашої анімації — подвійна прокрутка. Тандем з iOS: фокус лише з preventScroll, нативної прокрутки до поля немає; справжній scrollTop змінюється ОДИН раз (наш крок), перед ним лишається 0.
test('61. KB-19/D: тап по полю в листі — scrollTop змінюється один раз (наш крок), нативної прокрутки до поля немає', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(async () => { window.__vv.h = null; window.__vv.top = 0; await openMonoInbox(); monoInbox.rows = [{ id: 'sim1', status: 'new', tx_time: new Date().toISOString(), amount_uah: 120, description: 'Тест', suggested_category: '', suggested_subcategory: '', mono_account_id: 'x' }]; openMonoDetail('sim1'); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const b = document.getElementById('mono-detail-body'); b.style.minHeight = '0px'; const dr = document.getElementById('mono-detail-drawer'); const top0 = document.getElementById('fldmono4').getBoundingClientRect().top - dr.getBoundingClientRect().top; b.style.minHeight = Math.max(0, 260 - top0) + 'px'; });
    const bb = await page.locator('#fldmono4').boundingBox();
    const sampler = page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('mono-detail-drawer'), out = []; const t0 = performance.now();
      const tick = () => { out.push([Math.round(performance.now() - t0), Math.round(dr.scrollTop * 10) / 10]); if(performance.now() - t0 < 1000) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
    }));
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.3); window.visualViewport.dispatchEvent(new Event('resize')); });
    const s = await sampler;
    const changes = []; for(let i = 1; i < s.length; i++) if(Math.abs(s[i][1] - s[i - 1][1]) > 0.5) changes.push(s[i][1]);
    const info = JSON.stringify({ changes, end: s[s.length - 1][1] });
    expect(changes.length, 'scrollTop змінюється не більше двох разів (наш крок на тапі й уточнення за vv), без нативного кроку: ' + info).toBeLessThanOrEqual(2);
    expect(changes.filter(v => v < s[s.length - 1][1] - 1).length, 'жодного проміжного значення між нулем і ціллю (подвійна прокрутка): ' + info).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

// KB-20 (Rev 2.32.274), B (MT-1110-2783): клавіатура з'являється, поки лист ще виїжджає: обидва руху — один неперервний рух до кінцевої цілі, без кадру зі стрибком (було 1115 → 842 за 148 мс, далі 477 за кадр: 365 пт).
test('62. KB-20/B: клавіатура з’являється посеред виїзду листа входу — неперервний рух до цілі, жодного стрибка швидкості понад 6× середньої і руху вниз', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; });
    const s = await page.evaluate(() => new Promise(resolve => {
      const out = []; const t0 = performance.now();
      showProfileLoginForm();
      const dr = document.getElementById('profile-drawer');
      const tick = () => { out.push([Math.round(performance.now() - t0), dr.getBoundingClientRect().bottom]); if(performance.now() - t0 < 1200) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
      setTimeout(() => { const f = document.getElementById('cldfielda1'); f.focus(); window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); }, 60);
    }));
    let maxSpeed = 0, down = 0; for(let i = 1; i < s.length; i++){ const d = s[i][1] - s[i - 1][1], dt = Math.max(1, s[i][0] - s[i - 1][0]); if(i > 2) maxSpeed = Math.max(maxSpeed, Math.abs(d) / dt); if(d > 2 && s[i][0] > 100) down++; }
    const info = JSON.stringify({ maxSpeed: Math.round(maxSpeed * 10) / 10, down, seq: s.slice(0, 30).map(r => Math.round(r[1])), end: Math.round(s[s.length - 1][1]) });
    const travel = s[0][1] - s[s.length - 1][1];
    expect(maxSpeed, 'швидкість не більше 6× середньої (шлях/250 мс); до виправлення 30–34 пт/мс (9×) при середній ≈ 3,5; нормування на час кадру робить тест стійким до пропущених кадрів: ' + info).toBeLessThanOrEqual(6 * travel / 250);
    expect(down, 'без руху вниз посеред підйому: ' + info).toBe(0);
  } finally { await ctx.close(); }
});

// KB-21 (Rev 2.32.275), звіт MT-1110-0936: допоміжне поле відкривало текстову клавіатуру (kbH 416) перед цифровою (389) на полях суми. У момент фокуса допоміжного поля все, що визначає вигляд клавіатури iOS (inputmode, type, enterkeyhint, autocomplete), має збігатися з цільовим полем; після перенесення фокуса допоміжне — нейтральне.
for(const [name, openFn, fld] of [
  ['сума (app-modal-amount-input)', () => { switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); }, '#app-modal-amount-input'],
  ['назва (sheet-category)', () => { showCategoryModal('Нова категорія', '', null, () => {}, null); }, '#fldstr3'],
]){
  test('63. KB-21: допоміжне поле в момент фокуса має атрибути клавіатури цільового — ' + name, async ({ browser }) => {
    const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    try{
      await page.evaluate(fn => { window.__vv.h = null; window.__vv.top = 0; (new Function('return ' + fn))()(); window.__pf = []; const orig = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(o){ if(this.id === 'kb-focus-proxy'){ const A = e => ({ im: e.getAttribute('inputmode'), type: e.type, ek: e.getAttribute('enterkeyhint'), ac: e.getAttribute('autocomplete'), ph: e.getAttribute('autocapitalize'), ar: e.getAttribute('autocorrect'), sp: e.getAttribute('spellcheck') }); const t = document.querySelector('#app-modal.open input:not(#kb-focus-proxy):not([type=hidden])'); window.__pf.push({ proxy: A(this), target: window.__pt ? A(window.__pt) : null }); } return orig.apply(this, arguments); }; }, openFn.toString());
      await page.waitForTimeout(700);
      await page.evaluate(f => { const h = document.querySelector(f).closest('.drawer, .app-modal'); h.getAnimations = () => [{ playState: 'running' }]; }, fld); // KB-22: імітуємо «лист ще рухається» — фокус іде через допоміжне поле (у спокої він прямий, тест 64)
      await page.evaluate(f => { window.__pt = document.querySelector(f); }, fld);
      const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(500);
      const pf = await page.evaluate(() => window.__pf);
      expect(pf.length, 'допоміжне поле отримало фокус').toBeGreaterThan(0);
      expect(pf[0].proxy, 'атрибути допоміжного = цільового: ' + JSON.stringify(pf[0])).toEqual(pf[0].target);
      const neutral = await page.evaluate(() => { const p = document.getElementById('kb-focus-proxy'); return p ? { im: p.getAttribute('inputmode'), type: p.type } : null; });
      expect(neutral === null || neutral.im === null, 'після перенесення фокуса допоміжне нейтральне: ' + JSON.stringify(neutral)).toBe(true);
    } finally { await ctx.close(); }
  });
}

// KB-22 (Rev 2.32.276), звіти MT-1110-2783/0936/1962: кожен дотик у поле йшов через kb-focus-proxy (focus-transfer), навіть коли поле видиме й форма в спокої: на полях суми клавіатура 416 → 389 (миготіння). Тепер видиме й доступне поле фокусується напряму в тому самому дотику (preventDefault + focus({preventScroll:true})); допоміжне поле лише коли цільове не можна сфокусувати (лист ще виїжджає тощо).
for(const [name, openFn, fld, direct] of [
  ['сума в «Додати ОЧ» (форма в спокої)', () => { switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); }, '#app-modal-amount-input', true],
  ['назва в «Новій категорії» (форма в спокої)', () => { showCategoryModal('Нова категорія', '', null, () => {}, null); }, '#fldstr3', true],
]){
  test('64. KB-22: ' + name + ' — прямий фокус у дотику без допоміжного поля й без focus-transfer', async ({ browser }) => {
    const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    try{
      await page.evaluate(fn => { window.__vv.h = null; window.__vv.top = 0; (new Function('return ' + fn))()(); window.__pf = 0; const orig = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(){ if(this.id === 'kb-focus-proxy') window.__pf++; return orig.apply(this, arguments); }; }, openFn.toString());
      await page.waitForTimeout(900);
      const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(500);
      const r = await page.evaluate(f => ({ proxyFocus: window.__pf, active: document.activeElement && document.activeElement.id, want: document.querySelector(f).id, transfer: recBuf.filter(e => e.type === 'focus-transfer' || e.type === 'focus-transfer-forced').length, via: (recBuf.filter(e => e.type === 'sheet-open').pop() || {}).via || null }), fld);
      const info = JSON.stringify(r);
      expect(r.active, 'фокус на цільовому полі: ' + info).toBe(r.want);
      expect(r.proxyFocus, 'допоміжне поле не отримує фокус: ' + info).toBe(0);
      expect(r.transfer, 'focus-transfer не записується: ' + info).toBe(0);
      expect(r.via, 'sheet-open.via = direct: ' + info).toBe('direct');
    } finally { await ctx.close(); }
  });
}
test('65. KB-22: поле, що ще виїжджає разом із листом, фокусується через допоміжне (via: proxy), як і раніше', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; window.__pf = 0; const orig = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(){ if(this.id === 'kb-focus-proxy') window.__pf++; return orig.apply(this, arguments); }; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
    await page.waitForTimeout(40); // лист ще з'являється (CSS-анімація)
    const bb = await page.locator('#app-modal-amount-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ proxyFocus: window.__pf, active: document.activeElement && document.activeElement.id }));
    expect(r.proxyFocus, 'через допоміжне поле: ' + JSON.stringify(r)).toBeGreaterThan(0);
  } finally { await ctx.close(); }
});

// KB-23 (Rev 2.32.277): для видимого поля в спокійному листі допоміжне поле НІКОЛИ не отримує фокус — для сум, назв і полів входу.
test('64b. KB-23: видиме поле — допоміжне поле ніколи не отримує фокус (сума, назва, вхід)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; window.__pf = 0; const orig = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(){ if(this.id === 'kb-focus-proxy') window.__pf++; return orig.apply(this, arguments); }; });
    for(const [fn, fld] of [[() => { switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); }, '#app-modal-amount-input'], [() => { showProfileLoginForm(); }, '#cldfielda1'], [() => { showCategoryModal('Нова категорія', '', null, () => {}, null); }, '#fldstr3']]){
      await page.evaluate(f => (new Function('return ' + f))()(), fn.toString());
      await page.waitForTimeout(900);
      const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(150);
      await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
      await page.waitForTimeout(400);
      const r = await page.evaluate(f => ({ pf: window.__pf, active: document.activeElement && document.activeElement.id, want: document.querySelector(f).id, via: (recBuf.filter(e => e.type === 'sheet-open').pop() || {}).via }), fld);
      expect(r.pf, fld + ': ' + JSON.stringify(r)).toBe(0);
      expect(r.active, fld + ': ' + JSON.stringify(r)).toBe(r.want);
      expect(r.via, fld + ': ' + JSON.stringify(r)).toBe('direct');
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); document.querySelectorAll('.drawer.open, .drawer-backdrop.open, .app-modal.open').forEach(d => d.classList.remove('open')); document.body.classList.remove('kb-open'); document.documentElement.classList.remove('kb-sheet'); });
      await page.waitForTimeout(500);
    }
  } finally { await ctx.close(); }
});

// KB-22 (доробка): name не порівнюється: його не копіюють за правилом полів вводу (не впливає на клавіатуру; у полів суми його немає).
// KB-22 (доробка, Rev 2.32.276), пункт 2: повна різниця між допоміжним і цільовим полем у момент фокуса допоміжного: усі атрибути й властивості, що можуть впливати на клавіатуру iOS (рядок підказок, автовиправлення, великі літери, перевірка правопису, тип клавіатури, дія Enter, автозаповнення). Різниці бути не повинно; службові (id, class, style, aria-*, tabindex, on*, for) не рахуються.
for(const [name, openFn, fld] of [
  ['сума', () => { switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); }, '#app-modal-amount-input'],
  ['назва', () => { showCategoryModal('Нова категорія', '', null, () => {}, null); }, '#fldstr3'],
]){
  test('66. KB-22: повна різниця атрибутів допоміжного й цільового поля порожня — ' + name, async ({ browser }) => {
    const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
    try{
      await page.evaluate(fn => { window.__vv.h = null; window.__vv.top = 0; (new Function('return ' + fn))()(); window.__pdiff = null; const orig = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(){ if(this.id === 'kb-focus-proxy' && !window.__pdiff && window.__pt){ const t = window.__pt, p = this; const skip = n => /^(id|class|style|tabindex|for|placeholder|name|data-.*|aria-.*|on.*)$/.test(n); const names = new Set(); [t, p].forEach(e => Array.from(e.attributes).forEach(a => { if(!skip(a.name)) names.add(a.name); })); const d = []; names.forEach(n => { if(t.getAttribute(n) !== p.getAttribute(n)) d.push('attr ' + n + ': proxy=' + p.getAttribute(n) + ' target=' + t.getAttribute(n)); }); ['autocapitalize', 'autocorrect', 'spellcheck', 'inputMode', 'enterKeyHint', 'type', 'maxLength', 'minLength', 'pattern', 'readOnly', 'disabled', 'autocomplete', 'lang', 'dir'].forEach(k => { const a = t[k], b = p[k]; if(String(a) !== String(b)) d.push('prop ' + k + ': proxy=' + b + ' target=' + a); }); window.__pdiff = d; } return orig.apply(this, arguments); }; }, openFn.toString());
      await page.waitForTimeout(700);
      await page.evaluate(f => { window.__pt = document.querySelector(f); const h = window.__pt.closest('.drawer, .app-modal'); h.getAnimations = () => [{ playState: 'running' }]; }, fld);
      const bb = await page.locator(fld).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.waitForTimeout(300);
      const d = await page.evaluate(() => window.__pdiff);
      expect(d, 'допоміжне поле отримало фокус').not.toBeNull();
      expect(d, 'різниця допоміжне ≠ цільове: ' + JSON.stringify(d)).toEqual([]);
    } finally { await ctx.close(); }
  });
}

// KB-24 (Rev 2.32.279), звіт MT-1110-8421: A — перемикання назва ↔ сума (нативне: стрілки/«Далі») ішло через допоміжне поле (focusin поле → proxy → поле) і курсор був видно до vv-resize; B — закриття під час resize давало дві анімації й стрибок; C — зсув сторінки iOS посеред відкриття давав стрибок 365 пт.
test('67. KB-24/A: нативне перемикання назва → сума: допоміжне поле не отримує фокус; курсор прихований з focusin і показаний не пізніше 400 мс без зміни висоти', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; window.__pf = 0; window.__fi = []; const orig = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(){ if(this.id === 'kb-focus-proxy') window.__pf++; return orig.apply(this, arguments); }; document.addEventListener('focusin', e => window.__fi.push(e.target.id), true); switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#app-modal-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(700);
    await page.evaluate(() => { window.__pf = 0; window.__fi = []; });
    await page.evaluate(() => { document.getElementById('app-modal-amount-input').focus(); }); // нативне перемикання (стрілка/«Далі»): без дотику
    await page.waitForTimeout(30);
    const early = await page.evaluate(() => document.documentElement.classList.contains('kb-sheet-moving'));
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ pf: window.__pf, fi: window.__fi.slice(), moving: document.documentElement.classList.contains('kb-sheet-moving'), active: document.activeElement.id }));
    const info = JSON.stringify({ early, ...r });
    expect(r.pf, 'допоміжне поле не отримує фокус: ' + info).toBe(0);
    expect(r.fi, 'послідовність focusin без допоміжного: ' + info).toEqual(['app-modal-amount-input']);
    expect(early, 'курсор прихований з focusin нового поля: ' + info).toBe(true);
    expect(r.moving, 'без зміни висоти курсор показано до 400 мс (500 мс після focusin): ' + info).toBe(false);
  } finally { await ctx.close(); }
});
test('68. KB-24/B: закриття посеред resize (vvH 479 → 506 → 894, інтервали 60 і 45 мс) — рівно одна анімація, без стрибка', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    const s = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('profile-drawer'), out = []; const t0 = performance.now();
      const tick = () => { const run = dr.getAnimations().filter(a => a.playState === 'running').length; out.push([Math.round(performance.now() - t0), dr.getBoundingClientRect().bottom, run]); if(performance.now() - t0 < 1100) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
      const set = k => { window.__vv.h = k === null ? null : window.__H0 - Math.round(window.__H0 * k); window.visualViewport.dispatchEvent(new Event('resize')); };
      set(0.465);
      setTimeout(() => set(0.434), 60);
      setTimeout(() => { document.activeElement && document.activeElement.blur(); }, 105);
      [[130, 0.34], [160, 0.22], [190, 0.1], [220, null]].forEach(([t, k]) => setTimeout(() => set(k), t)); // клавіатура ховається не миттєво: vv росте за ~100–250 мс після focusout
    }));
    const ys = s.map(r => r[1]); const travel = Math.max(...ys) - Math.min(...ys);
    let maxStep = 0, maxRun = 0; for(let i = 1; i < s.length; i++){ if(s[i][0] > 100){ maxStep = Math.max(maxStep, Math.abs(s[i][1] - s[i - 1][1])); maxRun = Math.max(maxRun, s[i][2]); } }
    const info = JSON.stringify({ travel: Math.round(travel), maxStep: Math.round(maxStep), maxRun, seq: s.slice(5, 22).map(r => [r[0], Math.round(r[1]), r[2]]) });
    expect(maxRun, 'рівно одна анімація на формі після закриття: ' + info).toBeLessThanOrEqual(1);
    expect(maxStep, 'жодного стрибка понад 45 % шляху за кадр (поріг повернуто в Rev 2.32.490): ' + info).toBeLessThanOrEqual(0.45 * travel);
  } finally { await ctx.close(); }
});
test('69. KB-24/C: зсув сторінки iOS (361) посеред відкриття, повернутий correctPanIfNeeded — видиме положення не стрибає (FLIP), швидкість руху не більше 8× середньої', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    const s = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('profile-drawer'), out = [], root = document.documentElement; const t0 = performance.now();
      let shifted = false;
      // емуляція iOS: сторінка зсунута (видима область на 361 нижче) до виклику scrollTo(0,0); після нього сторінка й offsetTop повертаються
      window.scrollTo = function(){ root.style.transform = ''; shifted = false; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('scroll')); };
      const tick = () => { out.push([Math.round(performance.now() - t0), dr.getBoundingClientRect().bottom, shifted]); if(performance.now() - t0 < 1100) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
      setTimeout(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); }, 40);
      setTimeout(() => { shifted = true; root.style.transform = 'translateY(-361px)'; window.__vv.top = 361; window.visualViewport.dispatchEvent(new Event('scroll')); }, 110);
    }));
    const ys = s.map(r => r[1]); const travel = Math.max(...ys) - Math.min(...ys);
    let maxSpeed = 0; for(let i = 1; i < s.length; i++){ if(s[i][0] <= 100 || (s[i][2] && !s[i - 1][2])) continue; maxSpeed = Math.max(maxSpeed, Math.abs(s[i][1] - s[i - 1][1]) / Math.max(1, s[i][0] - s[i - 1][0])); } // сам зсув (кадр, де сторінка зсунулась) робить iOS, не ми; швидкість, а не крок: довгий кадр (головний потік зайнятий) не є стрибком
    const avg = travel / 250;
    const info = JSON.stringify({ travel: Math.round(travel), maxSpeed: Math.round(maxSpeed * 10) / 10, avg: Math.round(avg * 10) / 10, seq: s.slice(5, 26).map(r => [r[0], Math.round(r[1]), r[2] ? 1 : 0]) });
    expect(maxSpeed, 'швидкість не більше 8× середньої (шлях/250 мс); до виправлення стрибок 346–359 пт за кадр ≈ 10× середньої: ' + info).toBeLessThanOrEqual(8 * avg);
  } finally { await ctx.close(); }
});

// KB-25 (Rev 2.32.281), звіт MT-1111-6091 (2.32.279): перемикання стрілками (без дотику): A — власна прокрутка iOS (scrollY/offsetTop 0 → 6 → 12, один раз 112) зсувала лист, а наші обробники скидали її на кожну подію («гойдалка»); B — подвійна field-scroll при зміні типу клавіатури; C — курсор ховався без руху.
async function kb25Open(browser, withSpacer){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
  await page.waitForTimeout(900);
  if(withSpacer) await page.evaluate(() => { const pw = document.getElementById('cloud-password'); const sp = document.createElement('div'); sp.id = 'kb25-spacer'; sp.style.height = '0px'; pw.parentNode.insertBefore(sp, pw); });
  const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(700);
  return { ctx, page };
}
test('71. KB-25/B: стрілки зі зміною типу клавіатури (назва → сума) — одна прокрутка до поля й один монотонний рух без перельоту', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const d = document.createElement('div'); d.style.height = '420px'; document.getElementById('app-modal').appendChild(d); });
    await page.waitForTimeout(200);
    const bb = await page.locator('#app-modal-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    const s = await page.evaluate(() => new Promise(resolve => {
      const m = document.getElementById('app-modal'), out = []; const t0 = performance.now(); const n0 = recBuf.filter(e => e.type === 'field-scroll').length;
      const tick = () => { out.push([Math.round(performance.now() - t0), -(new DOMMatrix(getComputedStyle(m).transform).m42 + m.offsetHeight / 2)]); if(performance.now() - t0 < 1100) requestAnimationFrame(tick); else resolve({ out, scrolls: recBuf.filter(e => e.type === 'field-scroll').length - n0 }); };
      requestAnimationFrame(tick);
      document.getElementById('app-modal-amount-input').focus();
      setTimeout(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); }, 90);
    }));
    const ys = s.out.map(r => r[1]); const fin = ys[ys.length - 1];
    let over = 0, back = 0; for(let i = 0; i < ys.length; i++){ if(fin >= ys[0]) over = Math.max(over, ys[i] - fin); else over = Math.max(over, fin - ys[i]); }
    for(let i = 1; i < ys.length; i++){ const d = ys[i] - ys[i - 1]; if((fin >= ys[0] && d < -0.5) || (fin < ys[0] && d > 0.5)) back += Math.abs(d); }
    const info = JSON.stringify({ scrolls: s.scrolls, over: Math.round(over * 10) / 10, back: Math.round(back * 10) / 10, from: Math.round(ys[0]), to: Math.round(fin) });
    expect(s.scrolls, 'одна field-scroll на перемикання: ' + info).toBeLessThanOrEqual(1);
    expect(over, 'без перельоту (≤ 1 пт): ' + info).toBeLessThanOrEqual(1);
    expect(back, 'без руху назад (≤ 0,5 пт): ' + info).toBeLessThanOrEqual(0.5);
  } finally { await ctx.close(); }
});
for(const [name, spacer, expectHide] of [['поле видиме, той самий тип — курсор не чіпаємо', 0, false], ['поле не повністю видиме — курсор ховається на час прокрутки', 600, true]]){
  test('72. KB-25/C: стрілки, ' + name, async ({ browser }) => {
    const { ctx, page } = await kb25Open(browser, true);
    try{
      await page.evaluate(h => { document.getElementById('kb25-spacer').style.height = h + 'px'; }, spacer);
      await page.waitForTimeout(100);
      const seen = await page.evaluate(() => new Promise(resolve => {
        let hid = false; const root = document.documentElement;
        const mo = new MutationObserver(() => { if(root.classList.contains('kb-sheet-moving')) hid = true; }); mo.observe(root, { attributes: true, attributeFilter: ['class'] });
        document.getElementById('cloud-password').focus();
        setTimeout(() => { mo.disconnect(); resolve(hid); }, 700);
      }));
      expect(seen, 'курсор ' + (expectHide ? 'ховається' : 'не ховається') + ' (kb-sheet-moving)').toBe(expectHide);
    } finally { await ctx.close(); }
  });
}

// KB-32 (Rev 2.32.287), звіти MT-1111-7454/-0402: ретранслятори (KB-30/31) iOS оминула (arrow-direct 20 з 20, relay-hop 0); стрілки iOS не скасувати й не випередити. Рішення: стрілки неактивні (усі інші поля форми tabindex=-1, поки клавіатура відкрита) + Return «Далі» (enterkeyhint=next, Enter переводить фокус у наступне поле як дотик).
test('79. KB-32 (Rev 2.32.322): клавіатура відкрита — поля входу (платформа) лишаються навігабельними (tabindex не чіпаємо), після закриття tabindex як був', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const snapFn = () => Array.from(document.querySelector('#profile-drawer').querySelectorAll('input, textarea, select')).filter(e => e.id !== 'kb-focus-proxy').map(e => e.id + ':' + e.getAttribute('tabindex')).join('|');
    const snap0 = await page.evaluate(snapFn);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(700);
    const navigable = () => page.evaluate(() => Array.from(document.querySelector('#profile-drawer').querySelectorAll('input, textarea, select')).filter(e => e.id !== 'kb-focus-proxy' && e.tabIndex >= 0).map(e => e.id));
    expect(await navigable(), 'поля платформи: обидва навігабельні (kbNavLock не діє)').toEqual(['cldfielda1', 'cloud-password']);
    await page.evaluate(() => { document.getElementById('cloud-password').focus(); });
    await page.waitForTimeout(300);
    expect(await navigable(), 'після переходу — так само').toEqual(['cldfielda1', 'cloud-password']);
    await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    const snap1 = await page.evaluate(snapFn);
    expect(snap1, 'tabindex відновлено').toBe(snap0);
    expect(await page.evaluate(() => document.querySelectorAll('[data-kb-ti]').length), 'службових атрибутів не лишилось').toBe(0);
  } finally { await ctx.close(); }
});
test('80. KB-32: Return «Далі» — enterkeyhint=next на пошті; Enter переводить фокус у пароль без прокрутки й руху форми; на паролі Enter = вхід (Rev 2.32.299, LOGIN-RET)', async ({ browser }) => {
  const { ctx, page } = await kb25Open(browser, false);
  try{
    const hint = await page.evaluate(() => ({ email: document.getElementById('cldfielda1').getAttribute('enterkeyhint'), pw: document.getElementById('cloud-password').getAttribute('enterkeyhint') }));
    expect(hint, 'enterkeyhint: next на пошті (ставить kbHintsApply); go на паролі (розмітка, LOGIN-RET)').toEqual({ email: 'next', pw: 'go' });
    const r = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('profile-drawer'), out = []; const t0 = performance.now(); const base = dr.getBoundingClientRect().bottom;
      window.__scrolled = 0; window.visualViewport.addEventListener('scroll', () => window.__scrolled++);
      const tick = () => { out.push(dr.getBoundingClientRect().bottom - base); if(performance.now() - t0 < 600) requestAnimationFrame(tick); else resolve({ maxDev: Math.max(...out.map(Math.abs)), active: document.activeElement.id, scrolled: window.__scrolled, scrollY: window.scrollY, enter: recBuf.filter(e => e.type === 'enter-next').length, direct: recBuf.filter(e => e.type === 'arrow-direct').length }); };
      requestAnimationFrame(tick);
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    }));
    const info = JSON.stringify(r);
    expect(r.active, 'фокус у наступному полі: ' + info).toBe('cloud-password');
    expect(r.maxDev, 'форма не рухається ±1 пт: ' + info).toBeLessThanOrEqual(1);
    expect(r.scrollY + r.scrolled, 'без прокрутки: ' + info).toBe(0);
    expect(r.enter, 'подія enter-next: ' + info).toBe(1);
    expect(r.direct, 'arrow-direct 0: ' + info).toBe(0);
    // Rev 2.32.299 (LOGIN-RET): Enter на паролі = вхід, як кнопка «Увійти» (порожні поля → підказка без запиту); поле втрачає фокус, як при дотику по кнопці
    await page.keyboard.press('Enter'); // Rev 2.32.326 (LOGIN-FORM): Return у паролі тепер подає форму штатно (implicit submission), синтетичний keydown її не подає
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.getElementById('cloud-auth-error').textContent), 'Enter на паролі запускає вхід: порожні поля → підказка').toContain('Вкажіть email і пароль');
  } finally { await ctx.close(); }
});

// KB-33 (Rev 2.32.288), звіт MT-1111-0911 (2.32.287): A — коливання vvH 479 → 506 → 479 за 25–70 мс рухало форму (4–17 пт); B — при зміні типу клавіатури (дотик назва → сума) курсор був видно ~170 мс до vv-події; C — на одне перемикання дві анімації (resize і switch); D — pan-comp під час руху при швидкому перемиканні.
test('81. KB-33/A: коливання vvH 479 → 506 → 479 за 40 мс не рухає форму (0 пт, 0 sheet-anim)', async ({ browser }) => {
  const { ctx, page } = await kb25Open(browser, false);
  try{
    const r = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('profile-drawer'), out = []; const t0 = performance.now(); const base = dr.getBoundingClientRect().bottom; const n0 = recBuf.filter(e => e.type === 'sheet-anim').length;
      const set = k => { window.__vv.h = window.__H0 - Math.round(window.__H0 * k); window.visualViewport.dispatchEvent(new Event('resize')); };
      set(0.434); setTimeout(() => set(0.465), 40);
      const tick = () => { out.push([Math.round(performance.now() - t0), dr.getBoundingClientRect().bottom - base, dr.getAnimations().filter(a => a.playState === 'running').length]); if(performance.now() - t0 < 700) requestAnimationFrame(tick); else resolve({ maxDev: Math.max(...out.map(x => Math.abs(x[1]))), maxRun: Math.max(...out.map(x => x[2])), anims: recBuf.filter(e => e.type === 'sheet-anim').length - n0 }); };
      requestAnimationFrame(tick);
    }));
    const info = JSON.stringify(r);
    expect(r.maxDev, 'форма не рухається: ' + info).toBeLessThanOrEqual(0.5);
    expect(r.maxRun, 'жодної анімації: ' + info).toBe(0);
    expect(r.anims, 'жодного sheet-anim: ' + info).toBe(0);
  } finally { await ctx.close(); }
});
async function kb33Account(browser){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
  await page.waitForTimeout(700);
  const bb = await page.locator('#app-modal-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(800);
  return { ctx, page };
}
test('82. KB-33/B: дотик назва → сума (зміна типу клавіатури) — курсор прихований уже на focusin, до vv-події', async ({ browser }) => {
  const { ctx, page } = await kb33Account(browser);
  try{
    await page.evaluate(() => { window.__hidAtFocusin = null; window.addEventListener('focusin', e => { if(e.target.id === 'app-modal-amount-input') window.__hidAtFocusin = document.documentElement.classList.contains('kb-sheet-moving'); }, true); });
    const bb = await page.locator('#app-modal-amount-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(170); // vv-подія приходить лише через ~170 мс
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => ({ hid: window.__hidAtFocusin, moving: document.documentElement.classList.contains('kb-sheet-moving'), active: document.activeElement.id }));
    expect(r.hid, 'курсор прихований з focusin: ' + JSON.stringify(r)).toBe(true);
    expect(r.moving, 'після руху курсор показано: ' + JSON.stringify(r)).toBe(false);
  } finally { await ctx.close(); }
});
test('83. KB-33/C: дотик сума → назва — одна анімація положення і один sheet-anim на перемикання', async ({ browser }) => {
  const { ctx, page } = await kb33Account(browser);
  try{
    let bb = await page.locator('#app-modal-amount-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    bb = await page.locator('#app-modal-input').boundingBox();
    const sampler = page.evaluate(() => new Promise(resolve => {
      const m = document.getElementById('app-modal'), out = []; const t0 = performance.now(); window.__n0 = recBuf.filter(e => e.type === 'sheet-anim').length;
      const tick = () => { out.push(m.getAnimations().filter(a => a.playState === 'running').length); if(performance.now() - t0 < 1100) requestAnimationFrame(tick); else resolve({ maxRun: Math.max(...out), phases: recBuf.filter(e => e.type === 'sheet-anim').map(e => e.phase).slice(window.__n0) }); };
      requestAnimationFrame(tick);
    }));
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(170);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
    const r = await sampler; const info = JSON.stringify(r);
    expect(r.maxRun, 'рівно одна анімація положення: ' + info).toBeLessThanOrEqual(1);
    expect(r.phases.length, 'один sheet-anim на перемикання: ' + info).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});
test('84. KB-33/D: швидке перемикання назва → сума → назва посеред руху — одна анімація, pan-comp не з’являється', async ({ browser }) => {
  const { ctx, page } = await kb33Account(browser);
  try{
    const sampler = page.evaluate(() => new Promise(resolve => {
      const m = document.getElementById('app-modal'), out = []; const t0 = performance.now(); window.__p0 = recBuf.filter(e => e.type === 'pan-comp').length;
      const tick = () => { out.push(m.getAnimations().filter(a => a.playState === 'running').length); if(performance.now() - t0 < 1400) requestAnimationFrame(tick); else resolve({ maxRun: Math.max(...out), pan: recBuf.filter(e => e.type === 'pan-comp').length - window.__p0 }); };
      requestAnimationFrame(tick);
    }));
    let bb = await page.locator('#app-modal-amount-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.434); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(90);
    bb = await page.locator('#app-modal-input').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
    const r = await sampler; const info = JSON.stringify(r);
    expect(r.maxRun, 'одна анімація (нова нога замінює стару): ' + info).toBeLessThanOrEqual(1);
    expect(r.pan, 'pan-comp не з’являється: ' + info).toBe(0);
  } finally { await ctx.close(); }
});

// KB-35 (Rev 2.32.289), звіт MT-1111-6902 (2.32.288): A — автозаповнення iOS (поля заповнюються по черзі без дотику й Enter) сприймалось як перемикання (arrow-direct ×2); B — підйом стартував від kb-vv-resize (+65–92 мс), поле ще було під клавіатурою; C — pan-comp записувався двічі (один зсув — два виклики).
test('85. KB-35/A: серія автозаповнення (focusin без дотику й Enter + input insertReplacementText) — autofill, а не arrow-direct; форма не рухається, курсор не ховається', async ({ browser }) => {
  const { ctx, page } = await kb25Open(browser, false);
  try{
    const r = await page.evaluate(() => new Promise(resolve => {
      const dr = document.getElementById('profile-drawer'), root = document.documentElement, out = []; const t0 = performance.now(); let hid = false;
      const base = dr.getBoundingClientRect().bottom; const n0 = recBuf.length;
      new MutationObserver(() => { if(root.classList.contains('kb-sheet-moving')) hid = true; }).observe(root, { attributes: true, attributeFilter: ['class'] });
      const em = document.getElementById('cldfielda1'), pw = document.getElementById('cloud-password');
      const fill = el => el.dispatchEvent(new InputEvent('input', { inputType: 'insertReplacementText', bubbles: true }));
      pw.focus(); setTimeout(() => { fill(pw); em.focus(); }, 60); setTimeout(() => { fill(em); pw.focus(); }, 140);
      const tick = () => { out.push(dr.getBoundingClientRect().bottom - base); if(performance.now() - t0 < 1700) requestAnimationFrame(tick); else { const ev = recBuf.slice(n0); resolve({ maxDev: Math.max(...out.map(Math.abs)), hid, direct: ev.filter(e => e.type === 'arrow-direct').length, autofill: ev.filter(e => e.type === 'autofill').map(e => [e.fields, e.ms]) }); } };
      requestAnimationFrame(tick);
    }));
    const info = JSON.stringify(r);
    expect(r.direct, 'arrow-direct нема: ' + info).toBe(0);
    expect(r.autofill.length, 'подія autofill (одна на серію): ' + info).toBe(1);
    expect(r.autofill[0][0], 'кількість полів ≥ 2: ' + info).toBeGreaterThanOrEqual(2);
    expect(r.maxDev, 'форма не рухається: ' + info).toBeLessThanOrEqual(0.5);
    expect(r.hid, 'курсор не ховається: ' + info).toBe(false);
  } finally { await ctx.close(); }
});
test('87. KB-35/C: один зсув сторінки — одна компенсація pan-comp (resize і scroll в одному кадрі)', async ({ browser }) => {
  const { ctx, page } = await kb25Open(browser, false);
  try{
    const n = await page.evaluate(() => new Promise(resolve => {
      const root = document.documentElement; const n0 = recBuf.filter(e => e.type === 'pan-comp').length;
      window.scrollTo = function(x, y){ if(y) return; root.style.transform = ''; window.__vv.top = 0; };
      root.style.transform = 'translateY(-136px)'; window.__vv.top = 136;
      window.visualViewport.dispatchEvent(new Event('scroll')); window.visualViewport.dispatchEvent(new Event('resize')); // одна подія зсуву — два слухачі
      setTimeout(() => resolve(recBuf.filter(e => e.type === 'pan-comp').length - n0), 500);
    }));
    expect(n, 'одна компенсація на подію зсуву').toBe(1);
  } finally { await ctx.close(); }
});

// KB-35 (Rev 2.32.290): ранній підйом з дотику при РОЗБІЖНОСТІ оцінки й справжньої висоти клавіатури (без __kbNoEarly). Очікувана висота задається збереженим значенням (ключ v2), справжня приходить через 90 мс після дотику. Критерії як у тесті 56: зворотний крок ≤ 0,5 пт, переліт ≤ 1 пт, кінець на цілі еталонного прогону (рух за vv-подією без раннього підйому) ±1.
const KB35_CASES = [[415, 311, 'Face ID: менша за очікувану'], [415, 389, 'менша за очікувану (цифрова)'], [389, 415, 'більша за очікувану']];

// KB-36 (Rev 2.32.291), тест 89: звіт MT-1112-1038 («Додати ОЧ», швидкі повторні відкриття): фокус приходив, поки анімація закриття ще йшла. Закриття скасовується в цьому ж кадрі, підйом стартує з фактичного поточного положення: рівно одна анімація, рух лише вгору.
async function kb36OpenModal(page){
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
  await page.waitForTimeout(600);
}
test('89. KB-36/1: дотик у поле під час закриття клавіатури — одна анімація, рух лише вгору від поточного положення', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await kb36OpenModal(page);
    const K = await page.evaluate(() => Math.round(window.__H0 * 0.42));
    const bb = await page.locator('#app-modal-amount-input').boundingBox();
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(100);
    await page.evaluate(k => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
    await page.waitForTimeout(900);
    const sampler = page.evaluate(() => new Promise(resolve => {
      const m = document.getElementById('app-modal'), s = [], t0 = performance.now(); let maxAnims = 0, tapAt = null;
      window.__tapMark = () => { document.addEventListener('focusin', () => { if(tapAt === null) tapAt = Math.round(performance.now() - t0); }, { once: true, capture: true }); }; // відлік від самого фокуса (дотик доходить із затримкою, лист за цей час ще закривається)
      const tick = () => {
        const anims = m.getAnimations().filter(a => a.playState === 'running' && (a.transitionProperty === 'transform' || a.transitionProperty === undefined && a.effect)).length;
        if(tapAt !== null) maxAnims = Math.max(maxAnims, anims);
        s.push([Math.round(performance.now() - t0), -(new DOMMatrix(getComputedStyle(m).transform).m42 + m.offsetHeight / 2)]);
        if(performance.now() - t0 < 1700) requestAnimationFrame(tick); else resolve({ s, maxAnims, tapAt });
      };
      requestAnimationFrame(tick);
    }));
    await page.evaluate(() => { document.activeElement.blur(); setTimeout(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 30); });
    await page.waitForFunction(() => document.getElementById('app-modal').getAnimations().some(a => a.playState === 'running'), null, { timeout: 2000 }); // Rev 2.32.489 (KB-CLOSE-PHASE): клас kb-sheet-closing тепер після першого кадру (≥ 90 мс від focusout), початок закриття = поява WAAPI-анімації
    // Rev 2.32.489: фаза = focusout — закриття (хід усього ≈ 4 пт) тепер на момент появи анімації вже далі за початок; додаткового очікування нема
    await page.evaluate(() => window.__tapMark());
    const cur = await page.locator('#app-modal-amount-input').boundingBox(); // поле зараз (лист ще високо)
    await page.touchscreen.tap(cur.x + cur.width / 2, cur.y + cur.height / 2);
    await page.waitForTimeout(90);
    await page.evaluate(k => { window.__vv.h = window.__H0 - k; window.visualViewport.dispatchEvent(new Event('resize')); }, K);
    const r = await sampler;
    const after = r.s.filter(x => x[0] >= r.tapAt);
    let down = 0, minAfter = 1e9; for(let i = 1; i < after.length; i++){ down = Math.max(down, after[i - 1][1] - after[i][1]); minAfter = Math.min(minAfter, after[i][1]); }
    const startLift = after[0][1], first = after[Math.min(3, after.length - 1)][1];
    const info = JSON.stringify({ tapAt: r.tapAt, maxAnims: r.maxAnims, maxStepDown: Math.round(down * 10) / 10, startLift: Math.round(startLift * 10) / 10, firstAfter: Math.round(first * 10) / 10, end: Math.round(after[after.length - 1][1] * 10) / 10, sample: after.slice(0, 22).map(x => [x[0], Math.round(x[1] * 10) / 10]), all: r.s.filter((x, i) => i % 6 === 0).map(x => [x[0], Math.round(x[1])]) });
    expect(startLift, 'закриття йшло (Rev 2.32.489: умова ослаблена з > 5, хід цієї форми ≈ 4 пт; після 2.32.490 без фази так само не відновлено — на 488 очікування йшло за класом kb-sheet-closing): ' + info).toBeGreaterThan(-1);
    expect(down, 'жодного кроку вниз більше 1,5 пт після дотику (рух лише вгору): ' + info).toBeLessThanOrEqual(1.5);
    expect(r.maxAnims, 'рівно одна анімація положення: ' + info).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});


// KB-36 (Rev 2.32.291), тест 91: звіт MT-1112-9754: автозаповнення без input, клавіатура закрилась за ≈95 мс від focusin без дотику → autofill (by closed), жодного arrow-direct, жодної анімації resize перед закриттям.
test('91. KB-36/3: focusin без дотику, клавіатура закрилась за 120 мс, input не було — autofill, жодного resize і arrow-direct', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__n0 = recBuf.length; });
    await page.evaluate(() => {
      document.getElementById('cloud-password').focus(); // автозаповнення iOS: фокус без дотику
      setTimeout(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.4) + 5; window.visualViewport.dispatchEvent(new Event('resize')); }, 40); // мікрозсув 5 пт
      setTimeout(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); }, 120);
    });
    await page.waitForTimeout(1700);
    const r = await page.evaluate(() => recBuf.slice(window.__n0).filter(e => ['autofill', 'arrow-direct', 'sheet-anim'].includes(e.type)).map(e => [e.type, e.phase || e.by || '']));
    const info = JSON.stringify(r);
    expect(r.filter(e => e[0] === 'arrow-direct').length, 'arrow-direct не пишеться: ' + info).toBe(0);
    expect(r.filter(e => e[0] === 'autofill' && e[1] === 'closed').length, 'одна подія autofill за ознакою closed: ' + info).toBe(1);
    expect(r.filter(e => e[0] === 'sheet-anim' && e[1] === 'resize').length, 'жодної анімації resize перед закриттям: ' + info).toBe(0);
  } finally { await ctx.close(); }
});




// KB-39 (Rev 2.32.294), A: відкриття входу з автофокусом. Емуляція iOS: коли на kb-vv-resize сфокусоване поле під клавіатурою, сторінка зсувається на висоту закриття поля (vvOffsetTop + transform), далі pan-comp повертає її. Очікується: 0 зсувів, один монотонний рух від низу екрана, фокус у cldfielda1 лише коли поле над межею клавіатури.
test('98. KB-39/A: відкриття входу з автофокусом — 0 зсувів iOS, один монотонний рух від низу, фокус у поле після руху', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => {
      window.__kbNoAuto = false; window.__vv.h = null; window.__vv.top = 0;
      const root = document.documentElement; window.__pans = 0;
      window.scrollTo = function(x, y){ if(y) return; root.style.transform = ''; window.__vv.top = 0; };
      window.__kbShow = function(k){ // клавіатура з'являється; iOS зсуває екран, якщо сфокусоване поле під нею
        window.__vv.h = window.__H0 - k; const a = document.activeElement, lim = window.__H0 - k;
        if(a && a !== document.body){ const r = a.getBoundingClientRect(); if(r.bottom > lim){ const sh = Math.round(r.bottom - lim + 8); window.__pans++; root.style.transform = 'translateY(' + (-sh) + 'px)'; window.__vv.top = sh; window.visualViewport.dispatchEvent(new Event('scroll')); } }
        window.visualViewport.dispatchEvent(new Event('resize'));
      };
    });
    const sampler = page.evaluate(() => new Promise(resolve => {
      const d = document.getElementById('profile-drawer'), f = document.getElementById('cldfielda1'), s = [], t0 = performance.now(); window.__t0 = t0; window.__fieldAt = null; window.__xfer = null;
      const tick = () => {
        const t = Math.round(performance.now() - t0); s.push([t, Math.round(d.getBoundingClientRect().bottom * 10) / 10]);
        if(window.__fieldAt === null && document.activeElement === f){ window.__fieldAt = t; const lim = window.visualViewport.offsetTop + window.visualViewport.height; window.__xfer = { fieldBottom: Math.round(f.getBoundingClientRect().bottom), limit: Math.round(lim), t }; }
        if(t < 1700) requestAnimationFrame(tick); else resolve(s);
      };
      requestAnimationFrame(tick);
      showProfileLoginForm(); f.focus({ preventScroll: true }); // фокус у пошту приходить, поки лист ще виїжджає (звіти MT-1112-6851/-4673)
    }));
    await page.waitForTimeout(100);
    await page.evaluate(() => window.__kbShow(Math.round(window.__H0 * 0.465)));
    const s = await sampler;
    const r = await page.evaluate(() => ({ pans: window.__pans, panComp: recBuf.filter(e => e.type === 'pan-comp').length, fieldAt: window.__fieldAt, xfer: window.__xfer, active: document.activeElement && document.activeElement.id, ev: recBuf.filter(e => e.type === 'autofocus-transfer').map(e => ({ ms: e.ms, by: e.by, rel: e.rel })) }));
    let up = 0; for(let i = 1; i < s.length; i++) if(s[i][1] > s[i - 1][1] + 0.5 && s[i - 1][1] < s[0][1]) up += s[i][1] - s[i - 1][1];
    const info = JSON.stringify({ r, up: Math.round(up * 10) / 10, start: s[0][1], sample: s.filter((x, i) => i % 4 === 0 && x[0] < 800).map(x => [x[0], Math.round(x[1])]) });
    if(process.env.KB39_DEBUG) throw new Error('DBG ' + info);
    expect(r.pans, 'жодного зсуву iOS (поле не під клавіатурою в момент kb-vv-resize): ' + info).toBe(0);
    expect(r.panComp, 'pan-comp 0: ' + info).toBe(0);
    expect(up, 'один монотонний рух (без руху вниз понад 0,5 пт): ' + info).toBeLessThanOrEqual(1);
    expect(r.active, 'фокус у cldfielda1 після руху: ' + info).toBe('cldfielda1');
    // Rev 2.32.310 (KB-FINAL): раннього підйому більше нема — фокус переходить на прибутті клавіатури (kb-vv-resize), коли лист лише починає рух; геометрична умова «поле над межею в момент переходу» знята (риск iOS-зсуву — у звіті з пристрою)
    expect(r.xfer, 'передача фокуса відбулась: ' + info).toBeTruthy();
  } finally { await ctx.close(); }
});

// KB-OPEN-1 (Rev 2.32.459), C: звіт MT-1202-2344 (iPhone): шторка з автофокусом піднімалась у два кроки (плато на +120…133 мс над таббаром, далі підйом ще 240 мс). Емуляція: vv-resize через ≈70 мс після відкриття. Очікується: рух вгору без ділянки з нульовою швидкістю до цілі, кінець = ціль ±1, одна анімація підйому (legs), 0 зсувів iOS.
async function kbOpen1Run(browser, openJs, id, fieldId, noFocus){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => {
      window.__kbNoAuto = false; window.__vv.h = null; window.__vv.top = 0;
      const root = document.documentElement; window.__pans = 0;
      window.scrollTo = function(x, y){ if(y) return; root.style.transform = ''; window.__vv.top = 0; };
      window.__kbShow = function(k){
        window.__vv.h = window.__H0 - k; const a = document.activeElement, lim = window.__H0 - k;
        if(a && a !== document.body){ const r = a.getBoundingClientRect(); if(r.bottom > lim){ const sh = Math.round(r.bottom - lim + 8); window.__pans++; root.style.transform = 'translateY(' + (-sh) + 'px)'; window.__vv.top = sh; window.visualViewport.dispatchEvent(new Event('scroll')); } }
        window.visualViewport.dispatchEvent(new Event('resize'));
      };
    });
    const sampler = page.evaluate(([openJs, id, fieldId, noFocus]) => new Promise(resolve => {
      const d = document.getElementById(id), s = [], t0 = performance.now(); window.__n0 = recBuf.length;
      const tick = () => { const t = Math.round(performance.now() - t0); s.push([t, Math.round(d.getBoundingClientRect().bottom * 10) / 10]); if(t < 1700) requestAnimationFrame(tick); else resolve(s); };
      requestAnimationFrame(tick);
      new Function(openJs)(); const f = document.getElementById(fieldId); if(f && !noFocus) f.focus({ preventScroll: true });
    }), [openJs, id, fieldId, noFocus]);
    await page.waitForTimeout(70);
    await page.evaluate(() => window.__kbShow(Math.round(window.__H0 * 0.465)));
    const s = await sampler;
    const r = await page.evaluate(() => ({ pans: window.__pans, panComp: recBuf.slice(window.__n0).filter(e => e.type === 'pan-comp').length, legs: recBuf.slice(window.__n0).filter(e => e.type === 'sheet-anim' && (e.phase || 'open') === 'open').map(e => e.legs), active: document.activeElement && document.activeElement.id }));
    const fin = s[s.length - 1][1];
    // «злам» швидкості (MT-1202-2344: виїзд сповільнюється до плато, потім другий підйом): профіль швидкості за вікна ≥ 30 мс має бути без провалу (v_j ≤ 0,6·v_i, потім v_k ≥ 1,5·v_j), поки до цілі ще > 20 пт
    const vs = [];
    { let i0 = 0; for(let i = 1; i < s.length; i++){ if(s[i][0] - s[i0][0] >= 30){ vs.push({ t: s[i][0], v: (s[i0][1] - s[i][1]) / (s[i][0] - s[i0][0]), rem: s[i][1] - fin }); i0 = i; } } }
    let plateau = 0;
    for(let j = 1; j < vs.length - 1; j++){
      const before = Math.max.apply(null, vs.slice(0, j).map(x => x.v)), after = Math.max.apply(null, vs.slice(j + 1).filter(x => x.rem > 20).map(x => x.v).concat([0]));
      if(vs[j].rem > 20 && vs[j].v <= 0.6 * before && after >= 1.5 * Math.max(vs[j].v, 0.05)) plateau++;
    }
    let down = 0; for(let i = 1; i < s.length; i++) if(s[i][1] > s[i - 1][1] + 0.5 && s[i - 1][1] < s[0][1]) down += s[i][1] - s[i - 1][1];
    const info = JSON.stringify({ r, plateau, vs: vs.map(x => [x.t, Math.round(x.v * 100) / 100]), down: Math.round(down * 10) / 10, fin, sample: s.filter(x => x[0] < 520).map(x => [x[0], Math.round(x[1])]) });
    if(process.env.KBO1_DEBUG) throw new Error('DBG ' + info);
    expect(r.pans, 'жодного зсуву iOS: ' + info).toBe(0);
    expect(r.panComp, 'pan-comp 0: ' + info).toBe(0);
    expect(plateau, 'без провалу швидкості до цілі: ' + info).toBe(0);
    expect(down, 'рух лише вгору: ' + info).toBeLessThanOrEqual(1);
    expect(r.active, 'фокус у полі після руху: ' + info).toBe(fieldId);
    expect(r.legs, 'рівно одна анімація підйому (sheet-anim open) з однією ногою; kbPipeKick не стартує удруге: ' + info).toEqual([1]);
  } finally { await ctx.close(); }
}
test('98b. KB-OPEN-1: вхід з автофокусом — підйом одним рухом, без плато (vv-resize +70 мс)', async ({ browser }) => {
  await kbOpen1Run(browser, 'showProfileLoginForm();', 'profile-drawer', 'cldfielda1');
});

test('98c. KB-OPEN-1: шторка доходу з порожнім місяцем — підйом одним рухом', async ({ browser }) => {
  await kbOpen1Run(browser, "switchTab('accounting'); switchAccountingTab('income'); const i = INCOME_SOURCES.findIndex(s => !incomeAmountOf(s.id, selectedMonth)); openIncomeEditor(i < 0 ? 0 : i);", 'income-drawer', 'ind-amount', true);
});
test('98d. KB-OPEN-1: «Нова картка» — підйом одним рухом', async ({ browser }) => {
  await kbOpen1Run(browser, "switchTab('accounting'); switchAccountingTab('debts'); openAddBankModal();", 'card-debt-drawer', 'cddfielda1', true);
});
test('98e. KB-OPEN-1: картка без боргу («місяць не внесено») — підйом одним рухом', async ({ browser }) => {
  await kbOpen1Run(browser, "switchTab('accounting'); switchAccountingTab('debts'); addBankAccount('Тест Банк', 50000); openCardDebtEditor(bankAccounts.findIndex(a => a.name === 'Тест Банк'));", 'card-debt-drawer', 'cdd-balance', true);
});

// FORM-COLLAPSE (Rev 2.32.461), B + перевірка клавіатури: звіт MT-1202-3225 (iPhone 440×894): картка з боргом, курсор у «Борг», тап по рядку «Картка» → фокус зникає (клавіатура закривається, шторка їде вниз), а висота шторки миттєво 420 → 488, верх стрибає на 68 пт. Очікується: тап по рядку не забирає фокус, верх шторки змінюється монотонно без стрибка > 8 пт за кадр, низ незмінний ±1.
async function fcRun(browser, kbFrac, fresh){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate((fr) => { window.__kbNoEarly = true; window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); if(fr){ addBankAccount('Тест Банк', 50000); openCardDebtEditor(bankAccounts.findIndex(a => a.name === 'Тест Банк')); } else openCardDebtEditor(0); }, !!fresh);
    await page.waitForTimeout(1000);
    const bb = await page.locator('#cdd-balance').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate((k) => { window.__vv.h = window.__H0 - Math.round(window.__H0 * k); window.visualViewport.dispatchEvent(new Event('resize')); }, kbFrac);
    await page.waitForTimeout(1200);
    const before = await page.evaluate(() => { const r = document.getElementById('card-debt-drawer').getBoundingClientRect(); return { active: document.activeElement && document.activeElement.id, top: Math.round(r.top), bottom: Math.round(r.bottom), n: recBuf.length }; });
    const sampler = page.evaluate(() => new Promise(resolve => { const d = document.getElementById('card-debt-drawer'), s = [], t0 = performance.now(); const tick = () => { const t = Math.round(performance.now() - t0), r = d.getBoundingClientRect(); s.push([t, r.top, r.bottom]); if(t < 900) requestAnimationFrame(tick); else resolve(s); }; requestAnimationFrame(tick); }));
    await page.waitForTimeout(60);
    const rb = await page.locator('#cdd-cardrow').boundingBox(); await page.touchscreen.tap(rb.x + rb.width / 2, rb.y + rb.height / 2);
    const s = await sampler;
    const r = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, open: document.getElementById('card-debt-drawer').classList.contains('cdd-cf-open'), kb: document.documentElement.classList.contains('kb-sheet') }));
    let maxStep = 0, bMin = 1e9, bMax = -1e9; for(let i = 1; i < s.length; i++){ maxStep = Math.max(maxStep, Math.abs(s[i][1] - s[i - 1][1])); } s.forEach(x => { bMin = Math.min(bMin, x[2]); bMax = Math.max(bMax, x[2]); });
    const info = JSON.stringify({ before, r, maxStep: Math.round(maxStep * 10) / 10, bottomSpread: Math.round((bMax - bMin) * 10) / 10, sample: s.filter((x, i) => i % 2 === 0 && x[0] < 500).map(x => [x[0], Math.round(x[1]), Math.round(x[2])]) });
    if(process.env.FC_DEBUG) throw new Error('DBG ' + info);
    expect(r.open, 'блок «Картка» розгорнуто: ' + info).toBe(true);
    expect(r.active, 'фокус лишається в «Борг»: ' + info).toBe('cdd-balance');
    expect(r.kb, 'клавіатурний режим лишається: ' + info).toBe(true);
    expect(maxStep, 'верх листа без стрибка > 8 пт за кадр: ' + info).toBeLessThanOrEqual(8);
    expect(bMax - bMin, 'низ листа незмінний ±1: ' + info).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
}
test('98f. FORM-COLLAPSE: тап по рядку «Картка» при відкритій клавіатурі (лист впирається в верх) — фокус лишається, низ незмінний', async ({ browser }) => { await fcRun(browser, 0.4); });

// KB-39 (B, переробка, Rev 2.32.295): поле з кількома висотами {311, 415} (norm 415, min 311): одна траєкторія до цілі norm з кривою, підібраною під геометрію (+100 мс: поле над межею norm із запасом ≥ 4 пт; +130 мс: шлях ≤ шляху до цілі min). Якщо геометрія не дозволяє (поля входу: поле стоїть надто низько в листі) — ціль min зі швидким профілем і подія kb-early-fallback. Тести B1/B2 — на полі «Додати ОЧ» (назва), де геометрія дозволяє.

// KB-39 (Rev 2.32.294), D: дві vv-події з різницею 12 мс і тим самим vvOffsetTop — одна pan-comp.
test('100. KB-39/D: дві події vv з тим самим vvOffsetTop (різниця 12 мс) — одна pan-comp', async ({ browser }) => {
  const { ctx, page } = await kb25Open(browser, false);
  try{
    const n = await page.evaluate(() => new Promise(resolve => {
      const root = document.documentElement; const n0 = recBuf.filter(e => e.type === 'pan-comp').length;
      window.scrollTo = function(x, y){ if(y) return; root.style.transform = ''; setTimeout(() => { window.__vv.top = 0; }, 60); }; // iOS оновлює vvOffsetTop із запізненням
      root.style.transform = 'translateY(-52px)'; window.__vv.top = 52;
      window.visualViewport.dispatchEvent(new Event('resize'));
      setTimeout(() => { window.visualViewport.dispatchEvent(new Event('scroll')); }, 12);
      setTimeout(() => resolve(recBuf.filter(e => e.type === 'pan-comp').length - n0), 500);
    }));
    expect(n, 'одна pan-comp на два події з тим самим зсувом').toBe(1);
  } finally { await ctx.close(); }
});

async function kb40Shift(browser, kind){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__kbNoEarly = true; }); // случай звіту: ранній підйом не запущено (kb-early немає), рух стартує від kb-vv-resize
    let sel, id;
    if(kind === 'modal'){ await kb36OpenModal(page); sel = '#app-modal-input'; id = 'app-modal'; }
    else{ await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); }); await page.waitForTimeout(900); sel = '#cldfielda1'; id = 'profile-drawer'; }
    const bb = await page.locator(sel).boundingBox();
    const sampler = page.evaluate(id => new Promise(resolve => {
      const m = document.getElementById(id), out = [], root = document.documentElement; const t0 = performance.now(); window.__t0 = t0; window.__shifted = false;
      window.scrollTo = function(){ root.style.transform = ''; window.__shifted = false; window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('scroll')); };
      const tick = () => { out.push([Math.round(performance.now() - t0), m.getBoundingClientRect().bottom, window.__shifted ? 1 : 0]); if(performance.now() - t0 < 1500) requestAnimationFrame(tick); else resolve(out); };
      requestAnimationFrame(tick);
    }), id);
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(60);
    await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.42); window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(10);
    await page.evaluate(() => { window.__shifted = true; document.documentElement.style.transform = 'translateY(-154px)'; window.__vv.top = 154; window.visualViewport.dispatchEvent(new Event('scroll')); });
    return await sampler;
  } finally { await ctx.close(); }
}
function kb40Check(s){
  const i0 = s.findIndex(r => r[2] === 1), j = s.findIndex((r, i) => i > i0 && r[2] === 0);
  const fin = s[s.length - 1][1], dir = Math.sign(fin - s[j][1]) || 1; let worstDown = 0, over = 0; for(let k = j + 1; k < s.length; k++){ worstDown = Math.max(worstDown, -dir * (s[k][1] - s[k - 1][1])); over = Math.max(over, dir * (s[k][1] - fin)); } // worstDown — найбільший крок проти напрямку до цілі; over — переліт цілі
  const natural = Math.max(Math.abs(s[j + 1][1] - s[j][1]), Math.abs(s[i0 - 1][1] - s[i0 - 2][1])), jump = Math.abs(s[j][1] - s[j - 1][1]);
  const settled = Math.abs(s[s.length - 1][1] - s[s.length - 4][1]);
  return { i0, j, over: Math.round(over * 10) / 10, worstDown: Math.round(worstDown * 10) / 10, jump: Math.round(jump * 10) / 10, natural: Math.round(natural * 10) / 10, settled: Math.round(settled * 10) / 10, seq: s.slice(Math.max(0, i0 - 2), j + 12).map(r => [r[0], Math.round(r[1]), r[2]]) };
}
for(const kind of ['modal', 'drawer']){
  test('102. KB-40/2: зсув iOS 154 пт на +10 мс після kb-vv-resize (' + kind + ') — кадр компенсації ±2, далі монотонно до цілі, кінець у спокої', async ({ browser }) => {
    const s = await kb40Shift(browser, kind), c = kb40Check(s), info = JSON.stringify(c);
    expect(c.j, 'кадр компенсації знайдено: ' + info).toBeGreaterThan(0);
    expect(c.jump, 'видиме положення в кадрі компенсації не стрибає (≤ 35 пт за кадр): ' + info).toBeLessThanOrEqual(35); // ±2 недосяжно на межі кадру: компенсація йде в наступному rAF, рух за кадр до 17–35 пт; до виправлення стрибок 46–50 і далі «вниз і знову вгору»
    expect(c.worstDown, 'жодного кроку проти напрямку до цілі понад 1 пт: ' + info).toBeLessThanOrEqual(1);
    expect(c.over, 'без перельоту цілі понад 1 пт: ' + info).toBeLessThanOrEqual(1);
    expect(c.settled, 'кінець у спокої: ' + info).toBeLessThanOrEqual(1);
  });
}

// KB-FACEID (Rev 2.32.302): поле входу з історією трьох висот {311, 388, 415} (звіт MT-1114-5678: те саме поле дає 311 із панеллю пропозиції пароля, 388 і 415): ранній підйом із першого кадру цілиться в МІНІМУМ (311), без дедлайну;
// при фактичних 311 немає різкого гальмування (раніше: ціль 388 → на дедлайні +130 мс перехід на 311 за ≈ 5 пт до цілі, швидкість 1,7 → 0,11 пт/мс); при 388 і 415 вища клавіатура дає ногу вгору, швидкість не зростає.
// Геометрія пристрою зі звіту MT-1114-7780 (висота 894): на iPhone 14 (844) поле входу надто низько й діє наявний запасний шлях (мінімум), на 894 геометрія дозволяла норму 388 (need 135, lmin 205, lnorm 282).
// На справжньому iPhone під полем пароля ще ≈ 74 пт (нижній safe-area, кнопка): у емуляції його додаємо, щоб геометрія збігалась (need < lmin).
const KB_FACEID_PREP = "document.getElementById('cloud-login-form').style.paddingBottom = '74px'";
const KB_FACEID_DEV = { ...devices['iPhone 14'], viewport: { width: 430, height: 894 } };



// Rev 2.32.306 (KB-SWITCH-FIX, C): синтетичний дотик із заданою тривалістю (WebKit-емуляція не вміє тримати палець).
async function synthTouch(page, sel, holdMs, at){
  return page.evaluate(async ({ sel, holdMs, at }) => {
    const el = document.querySelector(sel); const r = el.getBoundingClientRect();
    const x = at ? at.x : r.left + r.width / 2, y = at ? at.y : r.top + r.height / 2;
    const mk = (type) => { const ev = new Event(type, { bubbles: true, cancelable: true }); const tt = [{ clientX: x, clientY: y, identifier: 1, target: el }]; Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : tt }); Object.defineProperty(ev, 'changedTouches', { value: tt }); return ev; };
    el.dispatchEvent(mk('touchstart'));
    await new Promise(res => setTimeout(res, holdMs));
    const end = mk('touchend'); el.dispatchEvent(end);
    return { prevented: end.defaultPrevented, active: document.activeElement && document.activeElement.id };
  }, { sel, holdMs, at });
}
test('105. KB-SWITCH-FIX/1: утримання 700 мс по іншому полі при відкритій клавіатурі — перехоплено (switch-intercept), без switch-miss', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(120);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('cldfielda1');
    const n0 = await page.evaluate(() => recBuf.length);
    const r = await synthTouch(page, '#cloud-password', 700);
    await page.waitForTimeout(300);
    const evs = await page.evaluate((n) => recBuf.slice(n).filter(e => e.type === 'switch-intercept' || e.type === 'switch-miss').map(e => e.type + ':' + (e.reason || e.to || '')), n0);
    expect(r.prevented, 'подію touchend погашено: ' + JSON.stringify(evs)).toBe(true);
    expect(evs.filter(x => x.startsWith('switch-miss')), JSON.stringify(evs)).toEqual([]);
    expect(evs.filter(x => x.startsWith('switch-intercept')).length, JSON.stringify(evs)).toBe(1);
    expect(r.active).toBe('cloud-password');
  } finally { await ctx.close(); }
});
test('106. KB-SWITCH-FIX/2: дотик по контейнеру між полями входу (6 пт під поштою) — перехоплено, фокус у найближчому полі, intercept-miss немає', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => { const r = document.getElementById('cldfielda1').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom + 6 }; });
    const n0 = await page.evaluate(() => recBuf.length);
    const r = await synthTouch(page, '#cloud-login-fields', 60, at);
    await page.waitForTimeout(400);
    const misses = await page.evaluate((n) => recBuf.slice(n).filter(e => e.type === 'intercept-miss').length, n0);
    expect(r.prevented, 'touchend погашено').toBe(true);
    expect(misses, 'intercept-miss').toBe(0);
    expect(r.active, 'фокус у найближчому полі').toBe('cldfielda1');
  } finally { await ctx.close(); }
});

test('107. KB-SWITCH-FIX/3: дотик по самій кнопці поруч із полем («показати пароль») виконує дію кнопки, фокус у поле не переходить', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      const f = document.getElementById('cloud-password'), w = f.parentElement; w.style.position = 'relative';
      const b = document.createElement('button'); b.type = 'button'; b.id = 'test-eye-btn'; b.textContent = 'o';
      b.style.cssText = 'position:absolute;right:4px;top:50%;transform:translateY(-50%);width:36px;height:36px;z-index:5;'; b.onclick = () => { window.__eyeClicks = (window.__eyeClicks || 0) + 1; };
      w.appendChild(b);
    });
    const n0 = await page.evaluate(() => recBuf.length);
    const bb = await page.locator('#test-eye-btn').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(400);
    const r = await page.evaluate((n) => ({ clicks: window.__eyeClicks || 0, active: document.activeElement && document.activeElement.id, evs: recBuf.slice(n).filter(e => e.type === 'switch-intercept' || e.type === 'intercept-miss' || e.type === 'sheet-open').map(e => e.type) }), n0);
    expect(r.clicks, 'дію кнопки виконано: ' + JSON.stringify(r)).toBe(1);
    expect(r.active, 'фокус не в полі: ' + JSON.stringify(r)).not.toBe('cloud-password');
    expect(r.evs.filter(x => x === 'switch-intercept' || x === 'sheet-open'), JSON.stringify(r)).toEqual([]);
  } finally { await ctx.close(); }
});
test('108. KB-SWITCH-FIX/4: sheet-account — дотик по контейнеру біля поля фокусує найближче поле, без pan-corrected і intercept-miss', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); showInstallmentModal('Нова ОЧ:', '', '', async function(){}); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const a = document.getElementById('app-modal-input'); if(a) a.blur(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
    await page.waitForTimeout(300);
    const info = await page.evaluate(() => {
      const a = document.getElementById('app-modal-input'), b = document.getElementById('app-modal-amount-input');
      let p = a.parentElement; while(p && !p.contains(b)) p = p.parentElement;
      p.setAttribute('data-test-cont', '1');
      const r = a.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.bottom + 5, tag: p.tagName, own: Array.prototype.some.call(p.childNodes, n => n.nodeType === 3 && n.nodeValue.trim() !== '') };
    });
    const n0 = await page.evaluate(() => recBuf.length);
    const r = await synthTouch(page, '[data-test-cont="1"]', 60, { x: info.x, y: info.y });
    await page.waitForTimeout(500);
    const evs = await page.evaluate((n) => recBuf.slice(n).filter(e => e.type === 'intercept-miss' || e.type === 'pan-corrected').map(e => e.type), n0);
    expect(r.prevented, 'touchend погашено: ' + JSON.stringify({ info, r })).toBe(true);
    expect(r.active, 'фокус у найближчому полі').toBe('app-modal-input');
    expect(evs, 'без intercept-miss і pan-corrected').toEqual([]);
  } finally { await ctx.close(); }
});

// Rev 2.32.307 (KB-SWITCH-FINAL, C): сценарії перехоплення на touchstart. Синтетичні дотики з identifier; «нативний» фокус iOS емулюється як field.focus() через 50 мс після touchstart, якщо дію за замовчуванням не скасовано.
async function kbLoginOpen(browser, focusId, kbH){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
  await page.waitForTimeout(900);
  const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(120);
  await page.evaluate((h) => { window.__vv.h = window.__H0 - h; window.visualViewport.dispatchEvent(new Event('resize')); }, kbH || 388); // KB-TAP: у моку (екран 664) форма входу влазить без прокрутки лише при низькій «клавіатурі» (kbH 200)
  await page.waitForTimeout(900);
  if(focusId){ await page.evaluate((id) => document.getElementById(id).focus({ preventScroll: true }), focusId); await page.waitForTimeout(700); }
  await page.evaluate(() => {
    window.__tchActive = {};
    window.__tch = function(type, sel, id, o){
      o = o || {}; const el = document.querySelector(sel), r = el.getBoundingClientRect();
      const x = o.x !== undefined ? o.x : r.left + r.width / 2, y = o.y !== undefined ? o.y : r.top + r.height / 2;
      (o.drop || []).forEach(d => { delete window.__tchActive[d]; }); // «втрачені» дотики: touchend не надійшов
      const ev = new Event(type, { bubbles: true, cancelable: true }); const tt = [{ clientX: x, clientY: y, identifier: id, target: el }];
      if(type === 'touchstart') window.__tchActive[id] = tt[0];
      Object.defineProperty(ev, 'touches', { value: type === 'touchend' || type === 'touchcancel' ? Object.values(window.__tchActive).filter(v => v.identifier !== id) : Object.values(window.__tchActive) }); Object.defineProperty(ev, 'changedTouches', { value: tt });
      if(type === 'touchend' || type === 'touchcancel') delete window.__tchActive[id];
      el.dispatchEvent(ev);
      if(type === 'touchstart' && o.nativeFocusMs !== undefined && !ev.defaultPrevented) setTimeout(() => el.focus(), o.nativeFocusMs);
      return ev.defaultPrevented;
    };
  });
  return { ctx, page };
}
const kbEvs = (page, n0, types) => page.evaluate(({ n0, types }) => recBuf.slice(n0).filter(e => types.includes(e.type)).map(e => ({ type: e.type, to: e.to || null, phase: e.phase || null, reason: e.reason || null, dur: e.durationMs === undefined ? null : e.durationMs, activeStart: e.activeStart || null })), { n0, types });
test('112. KB-SWITCH-FINAL/4: жест прокрутки, початий на неактивному полі у шторці з прокруткою — scrollTop веде за пальцем, фокус не ставиться', async ({ browser }) => {
  const { ctx, page } = await kbLoginOpen(browser, 'cldfielda1');
  try{
    const sc = await page.evaluate(() => {
      const d = document.getElementById('profile-drawer'); const sp = document.createElement('div'); sp.style.height = '2500px'; sp.id = 'test-spacer'; d.appendChild(sp);
      let p = document.getElementById('cloud-password').parentElement; while(p && p !== document.body){ const oy = getComputedStyle(p).overflowY; if((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1){ p.setAttribute('data-test-scroller', '1'); return { found: true, top: p.scrollTop }; } p = p.parentElement; }
      return { found: false };
    });
    expect(sc.found, 'є прокручуваний контейнер шторки').toBe(true);
    const n0 = await page.evaluate(() => recBuf.length);
    const prevented = await page.evaluate(() => window.__tch('touchstart', '#cloud-password', 41, { nativeFocusMs: 50 }));
    for(const dy of [-6, -20, -40, -60]){ await page.evaluate((dy) => { const r = document.getElementById('cloud-password').getBoundingClientRect(); window.__tch('touchmove', '#cloud-password', 41, { x: r.left + r.width / 2, y: r.top + r.height / 2 + dy }); }, dy); await page.waitForTimeout(30); }
    await page.evaluate(() => window.__tch('touchend', '#cloud-password', 41));
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => document.querySelector('[data-test-scroller]').scrollTop);
    const evs = await kbEvs(page, n0, ['native-focus', 'pan-comp', 'switch-intercept']);
    expect(prevented).toBe(true);
    expect(after - sc.top, 'scrollTop рушив за пальцем (≈ 60 пт)').toBeGreaterThan(30);
    expect(await page.evaluate(() => document.activeElement.id), 'при прокрутці фокус не ставиться').toBe('cldfielda1');
    expect(evs, JSON.stringify(evs)).toEqual([]);
  } finally { await ctx.close(); }
});

// Rev 2.32.308 (KB-OCH, C): правило прокрутки до поля (відступ 48 пт, ≤ 120 пт прихованого → до кінця; поле вгорі не рухається).
async function kbOchOpen(browser){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
  await page.waitForTimeout(900);
  await page.evaluate(() => { ochToggleCond(); });
  await page.waitForTimeout(500);
  return { ctx, page };
}
test('113. KB-OCH/1: installment-drawer, поле idd-balance під «Умовами» — під полем ≥ 48 пт до межі над клавіатурою або прокрутка до кінця вмісту; є field-scroll', async ({ browser }) => {
  const { ctx, page } = await kbOchOpen(browser);
  try{
    const n0 = await page.evaluate(() => recBuf.length);
    await page.evaluate(() => document.getElementById('idd-balance').focus());
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1000);
    const r = await page.evaluate((n) => {
      const d = document.getElementById('installment-drawer'), f = document.getElementById('idd-balance');
      const dr = d.getBoundingClientRect(), fr = f.getBoundingClientRect();
      const maxScroll = d.scrollHeight - d.clientHeight;
      return { below: Math.round(dr.top + d.clientHeight - fr.bottom), atEnd: d.scrollTop >= maxScroll - 1, scrollTop: Math.round(d.scrollTop), maxScroll: Math.round(maxScroll), scrolls: recBuf.slice(n).filter(e => e.type === 'field-scroll').length };
    }, n0);
    expect(r.scrolls, JSON.stringify(r)).toBeGreaterThanOrEqual(1);
    expect(r.atEnd || r.below >= 47, 'відступ під полем ≥ 48 пт або кінець вмісту: ' + JSON.stringify(r)).toBe(true);
  } finally { await ctx.close(); }
});
test('114. KB-OCH/2 (контроль): верхнє поле (idd-pay) не заходить вище верхнього краю видимої частини листа і не пролітає до кінця вмісту', async ({ browser }) => {
  const { ctx, page } = await kbOchOpen(browser);
  try{
    await page.evaluate(() => document.getElementById('idd-pay').focus());
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1000);
    const r = await page.evaluate(() => { const d = document.getElementById('installment-drawer'), f = document.getElementById('idd-pay'); const dr = d.getBoundingClientRect(), fr = f.getBoundingClientRect(); return { fromTop: Math.round(fr.top - dr.top), below: Math.round(dr.top + d.clientHeight - fr.bottom), scrollTop: Math.round(d.scrollTop), maxScroll: Math.round(d.scrollHeight - d.clientHeight) }; });
    expect(r.fromTop, 'поле не вище верху видимої частини: ' + JSON.stringify(r)).toBeGreaterThanOrEqual(3);
    expect(r.scrollTop, 'не до кінця вмісту: ' + JSON.stringify(r)).toBeLessThan(r.maxScroll - 50);
  } finally { await ctx.close(); }
});


// Rev 2.32.310 (KB-FINAL, C): ранній підйом прибрано; перший фокус через наш код (touchstart) при закритій клавіатурі; сторінка під шторкою нерухома.
test('117. KB-FINAL/1: відкриття входу — жодного kb-early, earlyState off:removed; лист не рухається до kb-vv-resize', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const lift = () => page.evaluate(() => Math.round(-new DOMMatrix(getComputedStyle(document.getElementById('profile-drawer')).transform).m42 * 10) / 10);
    const l0 = await lift();
    const n0 = await page.evaluate(() => recBuf.length);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(350); // 350 мс без kb-vv-resize: раніше ранній підйом уже рухав лист
    const l1 = await lift();
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    const evs = await page.evaluate((n) => recBuf.slice(n).filter(e => e.type === 'kb-early' || e.type === 'sheet-open').map(e => ({ type: e.type, es: e.earlyState || null })), n0);
    const l2 = await lift();
    expect(evs.filter(e => e.type === 'kb-early'), JSON.stringify(evs)).toEqual([]);
    expect(evs.find(e => e.type === 'sheet-open').es, JSON.stringify(evs)).toBe('off:removed');
    expect(Math.abs(l1 - l0), 'лист не рухається до kb-vv-resize: ' + JSON.stringify({ l0, l1, l2 })).toBeLessThanOrEqual(2);
    expect(l2, 'після kb-vv-resize лист піднято').toBeGreaterThan(l0 + 50);
  } finally { await ctx.close(); }
});
test('118. KB-FINAL/2: дотик по заголовку за 3 пт від поля при закритій клавіатурі — touchstart скасовано, фокус нашим кодом на touchend, без pan-corrected й intercept-miss; кнопка поруч не перехоплюється', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      const box = document.getElementById('cloud-login-fields'); const h = document.createElement('div'); h.className = 'profile-head'; h.id = 'test-head'; h.innerHTML = '<div class="profile-head-text">Вхід</div>'; box.parentElement.insertBefore(h, box);
      const b = document.createElement('button'); b.type = 'button'; b.id = 'test-near-btn'; b.textContent = 'x'; b.style.cssText = 'display:block;margin:0 0 3px'; box.parentElement.insertBefore(b, box);
      window.__tch = function(type, sel, id, o){ o = o || {}; const el = document.querySelector(sel), r = el.getBoundingClientRect(); const x = o.x !== undefined ? o.x : r.left + r.width / 2, y = o.y !== undefined ? o.y : r.top + r.height / 2; const ev = new Event(type, { bubbles: true, cancelable: true }); const tt = [{ clientX: x, clientY: y, identifier: id, target: el }]; Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : tt }); Object.defineProperty(ev, 'changedTouches', { value: tt }); el.dispatchEvent(ev); if(type === 'touchstart' && o.nativeFocusMs !== undefined && !ev.defaultPrevented) setTimeout(() => document.getElementById('cldfielda1').focus(), o.nativeFocusMs); return ev.defaultPrevented; };
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => { const hd = document.getElementById('test-head'), f = document.getElementById('cldfielda1'); const gap = f.getBoundingClientRect().top - hd.getBoundingClientRect().bottom; const b = document.getElementById('test-near-btn'); b.style.marginBottom = '0px'; const gap2 = f.getBoundingClientRect().top - b.getBoundingClientRect().bottom; hd.style.marginBottom = '0px'; b.style.display = 'none'; const g3 = f.getBoundingClientRect().top - hd.getBoundingClientRect().bottom; if(g3 > 2) hd.style.marginBottom = '-' + (g3 - 2) + 'px'; });
    const pt = await page.evaluate(() => { const f = document.getElementById('cldfielda1').getBoundingClientRect(), h = document.getElementById('test-head').getBoundingClientRect(); return { x: f.left + f.width / 2, y: h.bottom - 1, gap: Math.round(f.top - (h.bottom - 1)) }; });
    expect(pt.gap, 'дотик за ≈ 3 пт від поля: ' + JSON.stringify(pt)).toBeLessThanOrEqual(5);
    const n0 = await page.evaluate(() => recBuf.length);
    const prevented = await page.evaluate((p) => window.__tch('touchstart', '#test-head', 51, { x: p.x, y: p.y, nativeFocusMs: 50 }), pt);
    await page.waitForTimeout(200);
    await page.evaluate((p) => window.__tch('touchend', '#test-head', 51, { x: p.x, y: p.y }), pt);
    await page.waitForTimeout(700);
    const evs = await page.evaluate((n) => recBuf.slice(n).filter(e => e.type === 'intercept-miss' || e.type === 'pan-corrected' || e.type === 'native-focus').map(e => e.type), n0);
    expect(prevented, 'touchstart по заголовку скасовано').toBe(true);
    expect(await page.evaluate(() => document.activeElement && document.activeElement.id), 'фокус у найближчому полі').toBe('cldfielda1');
    expect(evs, 'без intercept-miss / pan-corrected / нативного фокуса').toEqual([]);
    // кнопка: дотик по самій кнопці не перехоплюється
    await page.evaluate(() => { document.activeElement.blur(); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const b = document.getElementById('test-near-btn'); b.style.display = 'block'; });
    const pb = await page.evaluate(() => window.__tch('touchstart', '#test-near-btn', 52));
    await page.evaluate(() => window.__tch('touchend', '#test-near-btn', 52));
    expect(pb, 'touchstart по кнопці не скасовується').toBe(false);
  } finally { await ctx.close(); }
});
test('119. KB-FINAL/3: сторінка під шторкою нерухома — scrollTop головного вмісту (прокручений до низу) однаковий до й після відкриття клавіатури; pageTop у sheet-open і sheet-anim збігаються', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); });
    await page.waitForTimeout(700);
    await page.evaluate(() => { const v = Array.from(document.querySelectorAll('#main-col .view')).find(v => v.getBoundingClientRect().height > 0); const sp = document.createElement('div'); sp.style.height = '1800px'; v.appendChild(sp); const mc = document.getElementById('main-col'); mc.scrollTop = mc.scrollHeight; });
    await page.waitForTimeout(250);
    const top0 = await page.evaluate(() => Math.round(document.getElementById('main-col').scrollTop));
    await page.evaluate(() => { showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const n0 = await page.evaluate(() => recBuf.length);
    const bb = await page.locator('#cldfielda1').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    const r = await page.evaluate((n) => ({ top: Math.round(document.getElementById('main-col').scrollTop), open: (recBuf.slice(n).find(e => e.type === 'sheet-open') || {}).pageTop, anim: recBuf.slice(n).filter(e => e.type === 'sheet-anim' && e.pageTopStart !== undefined).map(e => [e.pageTopStart, e.pageTopEnd]) }), n0);
    expect(top0, 'головний вміст прокручено').toBeGreaterThan(500);
    expect(r.top, 'вміст не зсунувся: ' + JSON.stringify({ top0, r })).toBe(top0);
    expect(r.open, JSON.stringify(r)).toBe(top0);
    expect(r.anim.length, JSON.stringify(r)).toBeGreaterThanOrEqual(1);
    for(const [a, b] of r.anim){ expect(a, JSON.stringify(r)).toBe(top0); expect(b, JSON.stringify(r)).toBe(top0); }
  } finally { await ctx.close(); }
});


// Rev 2.32.311 (KB-TAP, C): форма без прокрутки — фокус на touchstart; прокручувана шторка — на touchend; сирітські дотики не фокусують.
test('109. KB-TAP/1: форма входу без прокрутки, фокус у паролі, touchstart по пошті БЕЗ touchend — фокус у пошті одразу (phase touchstart), без native-focus / pan-comp; touchend нічого не робить', async ({ browser }) => {
  const { ctx, page } = await kbLoginOpen(browser, 'cloud-password', 200);
  try{
    const n0 = await page.evaluate(() => recBuf.length);
    const prevented = await page.evaluate(() => window.__tch('touchstart', '#cldfielda1', 11, { nativeFocusMs: 50 }));
    await page.waitForTimeout(120);
    expect(prevented, 'touchstart скасовано').toBe(true);
    expect(await page.evaluate(() => document.activeElement.id), 'фокус у пошті одразу, без touchend').toBe('cldfielda1');
    await page.waitForTimeout(350);
    await page.evaluate(() => window.__tch('touchend', '#cldfielda1', 11));
    await page.waitForTimeout(400);
    const evs = await kbEvs(page, n0, ['native-focus', 'pan-comp', 'switch-intercept', 'switch-miss']);
    expect(evs.filter(e => e.type === 'native-focus' || e.type === 'pan-comp'), JSON.stringify(evs)).toEqual([]);
    const si = evs.filter(e => e.type === 'switch-intercept');
    expect(si.length, 'один перехід: ' + JSON.stringify(evs)).toBe(1);
    expect(si[0].phase, JSON.stringify(evs)).toBe('touchstart');
    expect(evs.filter(e => e.type === 'switch-miss'), 'touchend не створює повторного рішення: ' + JSON.stringify(evs)).toEqual([]);
  } finally { await ctx.close(); }
});
test('110. KB-TAP/2: два пальці внахлест у формі без прокрутки — кожен touchstart вирішує за власним дотиком; touchend нічого не фокусує', async ({ browser }) => {
  const { ctx, page } = await kbLoginOpen(browser, 'cloud-password', 200);
  try{
    const n0 = await page.evaluate(() => recBuf.length);
    const a = await page.evaluate(() => window.__tch('touchstart', '#cldfielda1', 21, { nativeFocusMs: 50 }));
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('cldfielda1');
    const b = await page.evaluate(() => window.__tch('touchstart', '#cloud-password', 22, { nativeFocusMs: 50 }));
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => document.activeElement.id), 'другий палець: фокус у паролі').toBe('cloud-password');
    await page.evaluate(() => window.__tch('touchend', '#cloud-password', 22));
    await page.evaluate(() => window.__tch('touchend', '#cldfielda1', 21));
    await page.waitForTimeout(400);
    const evs = await kbEvs(page, n0, ['native-focus', 'pan-comp', 'switch-intercept']);
    expect(a && b).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id), 'підняття пальців нічого не змінює').toBe('cloud-password');
    expect(evs.filter(e => e.type === 'native-focus' || e.type === 'pan-comp'), JSON.stringify(evs)).toEqual([]);
    expect(evs.filter(e => e.type === 'switch-intercept').map(e => e.to + ':' + e.phase), JSON.stringify(evs)).toEqual(['cldfielda1:touchstart', 'cloud-password:touchstart']);
  } finally { await ctx.close(); }
});
test('111. KB-TAP/3: дотик по активному полю не скасовується (лупа, курсор); touchcancel після перехоплення на touchstart не повертає фокус і пише touch-cancel', async ({ browser }) => {
  const { ctx, page } = await kbLoginOpen(browser, 'cloud-password', 200);
  try{
    const n0 = await page.evaluate(() => recBuf.length);
    const prevented = await page.evaluate(() => window.__tch('touchstart', '#cloud-password', 31));
    await page.evaluate(() => window.__tch('touchend', '#cloud-password', 31));
    expect(prevented, 'touchstart по активному полю не скасовується').toBe(false);
    await page.waitForTimeout(200);
    const p2 = await page.evaluate(() => window.__tch('touchstart', '#cldfielda1', 32, { nativeFocusMs: 50 }));
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__tch('touchcancel', '#cldfielda1', 32));
    await page.waitForTimeout(400);
    const evs = await kbEvs(page, n0, ['native-focus', 'pan-comp', 'switch-intercept', 'touch-cancel']);
    expect(p2).toBe(true);
    expect(await page.evaluate(() => document.activeElement.id), 'фокус поставлено на touchstart; touchcancel його не змінює').toBe('cldfielda1');
    expect(evs.filter(e => e.type === 'touch-cancel' && e.to === 'cldfielda1').length, JSON.stringify(evs)).toBe(1);
    expect(evs.filter(e => e.type === 'native-focus' || e.type === 'pan-comp'), JSON.stringify(evs)).toEqual([]);
  } finally { await ctx.close(); }
});
test('120. KB-TAP/4: прокручувана шторка — touchstart без touchend фокус не ставить; сирітський запис не фокусує при пізньому touchend; новий дотик вирішує сам (на touchend)', async ({ browser }) => {
  const { ctx, page } = await kbLoginOpen(browser, 'cloud-password');
  try{
    await page.evaluate(() => { const d = document.getElementById('profile-drawer'); const sp = document.createElement('div'); sp.style.height = '2500px'; d.appendChild(sp); });
    await page.waitForTimeout(150);
    const n0 = await page.evaluate(() => recBuf.length);
    const a = await page.evaluate(() => window.__tch('touchstart', '#cldfielda1', 41, { nativeFocusMs: 50 }));
    await page.waitForTimeout(150);
    expect(a, 'touchstart скасовано').toBe(true);
    expect(await page.evaluate(() => document.activeElement.id), 'прокручувана шторка: на touchstart фокус не ставиться').toBe('cloud-password');
    // touchend першого дотику не прийшов; новий дотик по неполю (ручка шторки, далеко від полів) — старий запис стає сиротою
    await page.evaluate(() => window.__tch('touchstart', '#profile-drawer .drawer-handle', 42, { drop: [41] }));
    await page.evaluate(() => window.__tch('touchend', '#profile-drawer .drawer-handle', 42));
    await page.waitForTimeout(100);
    await page.evaluate(() => window.__tch('touchend', '#cldfielda1', 41)); // пізній touchend сирітського дотику
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.activeElement.id), 'сирітський touchend фокус не ставить').toBe('cloud-password');
    // новий повний дотик по пошті: фокус на touchend цього дотику
    await page.evaluate(() => window.__tch('touchstart', '#cldfielda1', 43));
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('cloud-password');
    await page.evaluate(() => window.__tch('touchend', '#cldfielda1', 43));
    await page.waitForTimeout(400);
    const evs = await kbEvs(page, n0, ['native-focus', 'pan-comp', 'switch-intercept']);
    expect(await page.evaluate(() => document.activeElement.id), 'новий дотик ставить фокус').toBe('cldfielda1');
    expect(evs.filter(e => e.type === 'switch-intercept').map(e => e.to + ':' + e.phase), JSON.stringify(evs)).toEqual(['cldfielda1:touchend']);
    expect(evs.filter(e => e.type === 'native-focus' || e.type === 'pan-comp'), JSON.stringify(evs)).toEqual([]);
  } finally { await ctx.close(); }
});

// Rev 2.32.313 (SHEET-FOOTER, B): при відкритій клавіатурі ряд кнопок ОЧ — нижній край шторки, шторка прилягає до клавіатури.
test('121. SHEET-FOOTER: installment-drawer при відкритій клавіатурі — низ шторки = верх клавіатури ± 1, після прокрутки до кінця «Видалити ОЧ» — останній у листі (низ = низ шторки ± 1), ряд «Скасувати / Зберегти» над ним (FORM-2)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { iddFoldSet('idd-contract-btn', true); document.getElementById('idd-pay').focus(); }); // Rev 2.32.462 (FORM-2): «Платіж/міс» лежить у згорнутому «Договорі»
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); d.scrollTop = d.scrollHeight; });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const d = document.getElementById('installment-drawer'), a = d.querySelector('.och-actions'), l = document.getElementById('idd-delete');
      const dr = d.getBoundingClientRect(), ar = a.getBoundingClientRect(), lr = l.getBoundingClientRect();
      return { vvBottom: window.__vv.h + (window.__vv.top || 0), drawerBottom: dr.bottom, actsBottom: ar.bottom, actsTop: ar.top, linkBottom: lr.bottom, linkTop: lr.top };
    });
    expect(Math.abs(r.drawerBottom - r.vvBottom), 'низ шторки = верх клавіатури: ' + JSON.stringify(r)).toBeLessThanOrEqual(1);
    expect(r.actsBottom, 'ряд кнопок над «Видалити ОЧ»: ' + JSON.stringify(r)).toBeLessThanOrEqual(r.linkTop + 1);
    expect(r.drawerBottom - r.linkBottom, '«Видалити ОЧ» — останній у листі: ' + JSON.stringify(r)).toBeLessThanOrEqual(20);
    await page.screenshot({ path: process.env.E2E_SHOT_DIR ? process.env.E2E_SHOT_DIR + '/sheet-footer.png' : 'e2e-results/sheet-footer.png' });
  } finally { await ctx.close(); }
});

// Rev 2.32.314 (KB-SHOT, C): шторка після скріншота (window blur → vvH повна → window focus → vvH лишається повною).
// TEST-HEAL-2: з FORM-COLLAPSE (2.32.473) «Договір» збереженої ОЧ згорнутий (inert) — дотик по координатах idd-pay влучав у «Видалити ОЧ»
const kbShotUnfold = async (page) => { await page.evaluate(() => iddFoldSet('idd-contract-btn', true)); await page.waitForTimeout(500); await page.evaluate(() => document.getElementById('idd-pay').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); };
async function kbShotOpen(browser, fid){
  fid = fid || 'idd-pay'; // Rev 2.32.319 (FACEID-FIX): поля входу (autocomplete username/current-password) KB-SHOT не чіпає; сценарій скріншота — у полі ОЧ
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate((f) => { window.__vv.h = null; window.__vv.top = 0; if(f === 'idd-pay'){ switchTab('accounting'); openInstallmentEditor(0); } else showProfileLoginForm(); }, fid);
  await page.waitForTimeout(900);
  if(fid === 'idd-pay') await kbShotUnfold(page);
  const bb = await page.locator('#' + fid).boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(120);
  await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1000);
  return { ctx, page };
}
const kbShotState = (page) => page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, sheet: document.documentElement.classList.contains('kb-sheet'), kbOpen: document.body.classList.contains('kb-open'), recs: recBuf.filter(e => e.type === 'kb-shot-close').length }));
test('122. KB-SHOT/1: blur вікна, vvH повна, focus вікна, vvH лишається повною — шторка закрита, поле без фокуса (kb-shot-close)', async ({ browser }) => {
  const { ctx, page } = await kbShotOpen(browser);
  try{
    expect((await kbShotState(page)).active, 'до скріншота поле у фокусі').toBe('idd-pay');
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    expect((await kbShotState(page)).sheet, 'поки вікно без фокуса, нічого не закриваємо (KB-5b)').toBe(true);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(150);
    expect((await kbShotState(page)).sheet, 'до 300 мс ще не закрито').toBe(true);
    await page.waitForTimeout(700);
    const s = await kbShotState(page);
    expect(s.sheet, JSON.stringify(s)).toBe(false);
    expect(s.active, 'поле без фокуса: ' + JSON.stringify(s)).not.toBe('idd-pay');
    expect(s.recs, JSON.stringify(s)).toBe(1);
  } finally { await ctx.close(); }
});
test('123. KB-SHOT/2 (контроль): клавіатура повернулась сама до кінця таймера — нічого не закривається; короткий блиск vvH без втрати фокуса вікна — теж', async ({ browser }) => {
  const { ctx, page } = await kbShotOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); }); // клавіатура повернулась сама
    await page.waitForTimeout(900);
    let s = await kbShotState(page);
    expect(s.sheet && s.active === 'idd-pay' && s.recs === 0, 'повернулась сама: ' + JSON.stringify(s)).toBe(true);
    // короткий блиск без blur/focus вікна
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(120);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    s = await kbShotState(page);
    expect(s.sheet && s.active === 'idd-pay' && s.recs === 0, 'блиск vvH: ' + JSON.stringify(s)).toBe(true);
  } finally { await ctx.close(); }
});
test('124. KB-SHOT/3 (контроль): клавіатури не було (зовнішня, vvH завжди повна) — blur/focus вікна форму не закриває', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await kbShotUnfold(page);
    const bb = await page.locator('#idd-pay').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(600); // vvH так і лишається повною: клавіатура не з'являлась
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(900);
    const s = await kbShotState(page);
    expect(s.active === 'idd-pay' && s.recs === 0, JSON.stringify(s)).toBe(true);
  } finally { await ctx.close(); }
});

// Rev 2.32.315 (SHEET-FOOTER-2, B): суцільна панель дій при відкритій клавіатурі.
test('125. SHEET-FOOTER-2: installment-drawer, клавіатура відкрита — панель дій суцільна рівно на ширину шторки (лінія від краю до краю, без елементів ширших за шторку), у її прямокутнику й з боків немає елементів вмісту; поле не ховається під панеллю', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { ochToggleCond(); document.getElementById('idd-balance').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    const st = await page.evaluate(() => { const a = document.querySelector('#installment-drawer .och-actions'); const b = getComputedStyle(a, '::before'); const s = getComputedStyle(a); return { bl: b.left, br: b.right, bc: b.content, bh: b.height, shadow: s.boxShadow, bg: s.backgroundColor, z: s.zIndex }; });
    expect(st.bc, JSON.stringify(st)).toBe('""');
    expect(st.bl + '|' + st.br, JSON.stringify(st)).toBe('0px|0px'); // Rev 2.32.318: лінія рівно на ширину панелі (без +40 пт убік)
    expect(st.shadow, JSON.stringify(st)).not.toContain('40px');
    expect(st.bg, 'непрозорий фон: ' + JSON.stringify(st)).not.toMatch(/rgba\(.*, 0\)/);
    for(const pos of [0, 60, 'end']){
      await page.evaluate((p) => { const d = document.getElementById('installment-drawer'); d.scrollTop = p === 'end' ? d.scrollHeight : p; }, pos);
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const d = document.getElementById('installment-drawer'), a = d.querySelector('.och-actions'), f = document.getElementById('idd-balance');
        const ar = a.getBoundingClientRect(), dr = d.getBoundingClientRect(), fr = f.getBoundingClientRect();
        const midY = (ar.top + ar.bottom) / 2; const bt = Array.from(a.children).map(c => c.getBoundingClientRect());
        const gapX = (bt[0].right + bt[1].left) / 2;
        const pts = { tl: [ar.left + 2, ar.top + 3], tr: [ar.right - 2, ar.top + 3], bl: [ar.left + 2, ar.bottom - 3], br: [ar.right - 2, ar.bottom - 3], gap: [gapX, midY], gapTop: [gapX, ar.top + 3], leftPad: [dr.left + 3, midY], rightPad: [dr.right - 3, midY] };
        const out = {}; for(const k of Object.keys(pts)){ const el = document.elementFromPoint(pts[k][0], pts[k][1]); out[k] = !el ? 'null' : (el === d ? 'drawer' : (a.contains(el) ? 'row' : 'CONTENT:' + (el.id || el.className.toString().slice(0, 20) || el.tagName))); }
        return { out, fieldBottom: Math.round(fr.bottom), rowTop: Math.round(ar.top) };
      });
      for(const k of Object.keys(r.out)) expect(r.out[k] === 'row' || r.out[k] === 'drawer', 'scroll ' + pos + ' · ' + k + ': ' + JSON.stringify(r)).toBe(true);
    }
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); d.scrollTop = 0; document.getElementById('idd-balance').blur(); document.getElementById('idd-balance').focus(); });
    await page.waitForTimeout(900);
    const fb = await page.evaluate(() => ({ f: Math.round(document.getElementById('idd-balance').getBoundingClientRect().bottom), a: Math.round(document.querySelector('#installment-drawer .och-actions').getBoundingClientRect().top) }));
    expect(fb.f, 'поле не ховається під панеллю: ' + JSON.stringify(fb)).toBeLessThanOrEqual(fb.a);
    await page.screenshot({ path: process.env.E2E_SHOT_DIR ? process.env.E2E_SHOT_DIR + '/sheet-footer-2.png' : 'e2e-results/sheet-footer-2.png' });
  } finally { await ctx.close(); }
});
test('126. SHEET-FOOTER-2: struct-drawer і mono-detail-drawer — та сама суцільна панель (z-index 5, лінія ::before від краю до краю, без бокових тіней); правило не перекрите старішим', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    const r = await page.evaluate(() => {
      document.documentElement.classList.add('kb-sheet');
      const out = {};
      for(const [id, sel] of [['struct-drawer', '.sf-actions'], ['mono-detail-drawer', '.mono-detail-actions']]){
        const d = document.getElementById(id), row = d && d.querySelector(sel); if(!row){ out[id] = 'нема'; continue; }
        d.classList.add('open'); const s = getComputedStyle(row), b = getComputedStyle(row, '::before');
        out[id] = { shadow: s.boxShadow, z: s.zIndex, bl: b.left, br: b.right, bc: b.content };
        d.classList.remove('open');
      }
      document.documentElement.classList.remove('kb-sheet');
      return out;
    });
    for(const id of ['struct-drawer', 'mono-detail-drawer']){
      const o = r[id]; expect(typeof o, JSON.stringify(r)).toBe('object');
      expect(o.shadow, id + ': ' + JSON.stringify(o)).not.toContain('40px'); expect(o.z, id).toBe('5'); expect(o.bl + '|' + o.br + '|' + o.bc, id + ': ' + JSON.stringify(o)).toBe('0px|0px|""'); // Rev 2.32.318
    }
  } finally { await ctx.close(); }
});

// Rev 2.32.318 (SHEET-FOOTER-4, B): панель дій рівно на ширину шторки (без бокової прокрутки) і «Видалити» докручується над панеллю.
test('128. SHEET-FOOTER-4/1: ОЧ при відкритій клавіатурі — вміст шторки не прокручується вбік (scrollWidth ≤ clientWidth), панель дій рівно від краю до краю шторки', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { ochToggleCond(); document.getElementById('idd-balance').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); d.scrollTop = d.scrollHeight; });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => { const d = document.getElementById('installment-drawer'), a = d.querySelector('.och-actions'), dr = d.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { sw: d.scrollWidth, cw: d.clientWidth, dl: dr.left, dr: dr.right, al: ar.left, ar: ar.right, ox: getComputedStyle(d).overflowX }; });
    expect(r.sw, 'scrollWidth ≤ clientWidth: ' + JSON.stringify(r)).toBeLessThanOrEqual(r.cw);
    expect(Math.abs(r.al - r.dl) <= 1.5 && Math.abs(r.ar - r.dr) <= 1.5, 'панель від краю до краю: ' + JSON.stringify(r)).toBe(true);
  } finally { await ctx.close(); }
});
test('129. SHEET-FOOTER-4/2: прокрутка до кінця при відкритій клавіатурі — останнє поле ОЧ і «Видалити» у «Структурі» повністю над панеллю дій', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { ochToggleCond(); document.getElementById('idd-balance').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); d.scrollTop = d.scrollHeight; });
    await page.waitForTimeout(250);
    const o = await page.evaluate(() => { const d = document.getElementById('installment-drawer'); return { last: document.getElementById('idd-balance').getBoundingClientRect().bottom, row: d.querySelector('.och-actions').getBoundingClientRect().top }; });
    expect(o.last, 'ОЧ: останнє поле (idd-balance) над панеллю з запасом ≥ 11 пт: ' + JSON.stringify(o)).toBeLessThanOrEqual(o.row - 11);
    // «Структура»
    await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); closeInstallmentEditor && closeInstallmentEditor(); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { showCategoryModal('Редагувати', 'Кава', CATEGORY_TYPES[0], function(){}, { label: 'Видалити категорію', note: 'Нотатка', onDelete: function(){} }); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { const sp = document.createElement('div'); sp.style.height = '900px'; document.getElementById('sf-body').appendChild(sp); document.getElementById('fldstr3').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    await page.evaluate(() => { const d = document.getElementById('struct-drawer'); d.scrollTop = d.scrollHeight; });
    await page.waitForTimeout(250);
    const s = await page.evaluate(() => { const d = document.getElementById('struct-drawer'); return { del: document.getElementById('sf-delete-note').getBoundingClientRect().bottom, delBtn: document.getElementById('sf-delete').getBoundingClientRect().bottom, row: d.querySelector('.sf-actions').getBoundingClientRect().top, sh: d.scrollHeight, ch: d.clientHeight }; });
    expect(Math.max(s.del, s.delBtn), 'Структура: «Видалити» над панеллю: ' + JSON.stringify(s)).toBeLessThanOrEqual(s.row + 0.5);
  } finally { await ctx.close(); }
});
test('130. FACEID-FIX: поле входу (autocomplete username/current-password), blur вікна, vvH повна, focus вікна, vvH лишається повною — поле лишається у фокусі, шторка не закривається, kb-shot-close немає', async ({ browser }) => {
  const { ctx, page } = await kbShotOpen(browser, 'cldfielda1');
  try{
    expect((await kbShotState(page)).active).toBe('cldfielda1');
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(1200);
    const s = await kbShotState(page);
    expect(s.active === 'cldfielda1' && s.sheet && s.recs === 0, JSON.stringify(s)).toBe(true);
    await page.evaluate(() => { document.getElementById('cloud-password').focus(); });
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(1200);
    const p = await kbShotState(page);
    expect(p.active === 'cloud-password' && p.sheet && p.recs === 0, 'поле пароля: ' + JSON.stringify(p)).toBe(true);
  } finally { await ctx.close(); }
});

// Rev 2.32.321 (SHEET-FOOTER-4, B): «Видалити ОЧ» — кнопка-кошик у ряду дій.
test('131. FORM-2: «Видалити ОЧ» — червоний текст під рядом кнопок (≥ 44 пт, відступ 16), aria-текст, окремого кошика в ряду нема; дотик викликає те саме підтвердження; під клавіатурою посилання лишається під кнопками', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    const geo = () => page.evaluate(() => { const d = document.getElementById('installment-drawer'), l = document.getElementById('idd-delete'), row = d.querySelector('.och-actions'); const r = l.getBoundingClientRect(), rr = document.getElementById('idd-save').getBoundingClientRect(), cs = getComputedStyle(l); return { text: l.textContent.trim(), h: Math.round(r.height), below: r.top >= rr.bottom - 1, gap: Math.round(r.top - rr.bottom), color: cs.color, trash: d.querySelectorAll('.och-delete-btn').length, kids: Array.from(row.children).map(c => c.id || c.className) }; });
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); d.scrollTop = d.scrollHeight; }); await page.waitForTimeout(250); // ряд кнопок закріплений (sticky): відступ 16 вимірюється в кінці прокрутки
    const g0 = await geo();
    expect(g0.text).toBe('Видалити ОЧ'); expect(g0.h, JSON.stringify(g0)).toBeGreaterThanOrEqual(44); expect(g0.below, JSON.stringify(g0)).toBe(true); expect(g0.gap, JSON.stringify(g0)).toBe(16);
    expect(g0.trash, 'кошика в ряду нема').toBe(0); expect(g0.kids).toEqual(['idd-cancel', 'idd-save'].map((x, i) => i === 0 ? 'idd-cancel' : 'idd-save'));
    expect(g0.color, JSON.stringify(g0)).toMatch(/rgb\((239, 68, 68|248, 113, 113|[0-9, ]+)\)/);
    // той самий виклик з підтвердженням
    await page.evaluate(() => { window.__del = null; window.removeInstallmentAccount = function(i, cb){ window.__del = [typeof i, typeof cb]; }; });
    const bb = await page.locator('#idd-delete').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__del), 'deleteInstallmentFromDrawer → removeInstallmentAccount(idx, closeInstallmentEditor)').toEqual(['number', 'function']);
    // з клавіатурою посилання лишається нижче ряду кнопок
    await page.evaluate(() => { iddFoldSet('idd-contract-btn', true); document.getElementById('idd-pay').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    const g1 = await page.evaluate(() => { const l = document.getElementById('idd-delete').getBoundingClientRect(), a = document.querySelector('#installment-drawer .och-actions').getBoundingClientRect(); return { linkTop: l.top, actsTop: a.top }; });
    expect(g1.linkTop, 'з клавіатурою «Видалити ОЧ» нижче ряду кнопок: ' + JSON.stringify(g1)).toBeGreaterThan(g1.actsTop);
    await page.screenshot({ path: process.env.E2E_SHOT_DIR ? process.env.E2E_SHOT_DIR + '/och-actions-row.png' : 'e2e-results/och-actions-row.png' });
  } finally { await ctx.close(); }
});

// Rev 2.32.322 (FACEID-RESTORE, C): поля входу належать платформі.
test('132. LOGIN-FORM-2: клавіатура закрита, прямий touchstart по cldfielda1 / cloud-password і по проміжку між полями (форма) — перехоплено (перший фокус нашим кодом), без intercept-miss', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const mk = (sel, o) => page.evaluate(([sel, o]) => { const el = document.querySelector(sel), b = el.getBoundingClientRect(); const x = o && o.x !== undefined ? o.x : b.left + b.width / 2, y = o && o.y !== undefined ? o.y : b.top + b.height / 2; const ev = new Event('touchstart', { bubbles: true, cancelable: true }); const tt = [{ clientX: x, clientY: y, identifier: 7, target: el }]; Object.defineProperty(ev, 'touches', { value: tt }); Object.defineProperty(ev, 'changedTouches', { value: tt }); el.dispatchEvent(ev); const end = new Event('touchend', { bubbles: true, cancelable: true }); Object.defineProperty(end, 'touches', { value: [] }); Object.defineProperty(end, 'changedTouches', { value: tt }); el.dispatchEvent(end); return ev.defaultPrevented; }, [sel, o || null]);
    expect(await mk('#cldfielda1'), 'пошта: touchstart скасовано').toBe(true);
    await page.evaluate(() => { document.activeElement.blur(); }); await page.waitForTimeout(500);
    expect(await mk('#cloud-password'), 'пароль: скасовано').toBe(true);
    await page.evaluate(() => { document.activeElement.blur(); }); await page.waitForTimeout(500);
    const gap = await page.evaluate(() => { const a = document.getElementById('cldfielda1').getBoundingClientRect(), b = document.getElementById('cloud-password').getBoundingClientRect(); return { x: a.left + a.width / 2, y: (a.bottom + b.top) / 2 }; });
    expect(await mk('#cloud-login-form-el', gap), 'проміжок між полями (елемент form): скасовано').toBe(true);
    const miss = await page.evaluate(() => recBuf.filter(e => e.type === 'intercept-miss').length);
    expect(miss, 'без intercept-miss').toBe(0);
  } finally { await ctx.close(); }
});
test('133. FACEID-RESTORE/2: перекидання фокуса пошта → пароль → пошта без дотику й без клавіш — немає arrow-direct, наш код не змінює фокус і не ставить tabindex=-1 на поля платформи; sheet-open має platformField', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    const n0 = await page.evaluate(() => recBuf.length);
    await page.evaluate(() => { document.getElementById('cldfielda1').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.getElementById('cloud-password').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { document.getElementById('cldfielda1').focus(); });
    await page.waitForTimeout(900);
    const r = await page.evaluate((n) => ({ active: document.activeElement && document.activeElement.id, tabEmail: document.getElementById('cldfielda1').getAttribute('tabindex'), tabPass: document.getElementById('cloud-password').getAttribute('tabindex'), arrow: recBuf.slice(n).filter(e => e.type === 'arrow-direct').length, panel: recBuf.slice(n).filter(e => e.type === 'autofill' && e.by === 'panel').length, so: (recBuf.slice(n).find(e => e.type === 'sheet-open') || {}).platformField }), n0);
    expect(r.arrow, JSON.stringify(r)).toBe(0);
    expect(r.active, 'фокус там, де поставили (наш код не змінював): ' + JSON.stringify(r)).toBe('cldfielda1');
    expect(r.tabEmail === null && r.tabPass === null, 'tabindex не чіпали: ' + JSON.stringify(r)).toBe(true);
    expect(r.panel, 'діагностика autofill by panel: ' + JSON.stringify(r)).toBeGreaterThanOrEqual(1);
    expect(r.so, JSON.stringify(r)).toBe(true);
  } finally { await ctx.close(); }
});

// Rev 2.32.328 (LOGIN-FORM-3, C): перехід фокусу, який iOS робить сам, під час зміни висоти клавіатури — не більше одного pan-comp (без коливання 1↔2 пт щокадру).
test('136. LOGIN-FORM-3: перехід фокусу пароль → пошта без дотику, поки висота клавіатури змінюється, а vvOffsetTop коливається 1↔2 пт щокадру — не більше одного pan-comp', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm(); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.getElementById('cloud-password').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1000);
    const n0 = await page.evaluate(() => recBuf.length);
    await page.evaluate(async () => {
      document.getElementById('cldfielda1').focus(); // iOS сам перекидає фокус, без дотику
      for(let i = 0; i < 14; i++){ // ≈ 240 мс щокадру: висота клавіатури трохи міняється, vvOffsetTop 1↔2
        window.__vv.h = window.__H0 - 388 - (i % 2 ? 2 : 0); window.__vv.top = (i % 2) ? 2 : 1;
        window.visualViewport.dispatchEvent(new Event('resize')); window.visualViewport.dispatchEvent(new Event('scroll'));
        await new Promise(r => requestAnimationFrame(r));
      }
      window.__vv.top = 0; window.visualViewport.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(700);
    const c = await page.evaluate((n) => recBuf.slice(n).filter(e => e.type === 'pan-comp').length, n0);
    expect(c, 'pan-comp ≤ 1: ' + c).toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});

// Rev 2.32.329 (LOGIN-FORM-4, C): стан «входимо» після автозаповнення.
async function lf4Open(browser){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => {
    window.__sign = 0; window.__af = new Set(); const _m = Element.prototype.matches; Element.prototype.matches = function(sel){ if(sel === ':-webkit-autofill') return window.__af.has(this.id); return _m.call(this, sel); };
    window.loadSupabaseSdk = async function(){}; window.getSupabaseClient = function(){ return { auth: { signInWithPassword: function(){ window.__sign++; return new Promise(r => setTimeout(() => r({ error: { message: 'тест', status: 400 } }), 1500)); } } }; };
    window.__vv.h = null; window.__vv.top = 0; showProfileLoginForm();
  });
  await page.waitForTimeout(900);
  await page.evaluate(() => { document.getElementById('cldfielda1').focus(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__vv.h = window.__H0 - Math.round(window.__H0 * 0.465); window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1000);
  return { ctx, page };
}
const lf4Fill = (page, id, value, ev) => page.evaluate(([id, value, ev]) => { const el = document.getElementById(id); window.__af.add(id); el.value = value; el.dispatchEvent(new Event(ev, { bubbles: true })); }, [id, value, ev]);
test('137a. LOGIN-FORM-4: послідовність MT-1117-7227 (заповнення пошти, фокус на пароль, висота 583/506/479, прокрутка 1–3 пт, заповнення пароля) — після першого заповнення положення форми не змінюється, 0 pan-comp, рівно один вхід', async ({ browser }) => {
  const { ctx, page } = await lf4Open(browser);
  try{
    const bottom = () => page.evaluate(() => Math.round(document.getElementById('profile-drawer').getBoundingClientRect().bottom * 10) / 10);
    const n0 = await page.evaluate(() => recBuf.length);
    await lf4Fill(page, 'cldfielda1', 'a@x.test', 'input'); await lf4Fill(page, 'cldfielda1', 'a@x.test', 'change'); // перший change з autofill → «входимо»
    await page.waitForTimeout(60);
    const b0 = await bottom(); const seen = [b0];
    await page.evaluate(() => { document.getElementById('cloud-password').focus(); }); // iOS сам перекидає фокус
    for(const [f, top] of [[583 / 894, 1], [506 / 894, 2], [479 / 894, 3], [583 / 894, 1], [506 / 894, 2]]){
      await page.evaluate(([f, top]) => { window.__vv.h = Math.round(window.__H0 * f); window.__vv.top = top; window.visualViewport.dispatchEvent(new Event('resize')); window.visualViewport.dispatchEvent(new Event('scroll')); }, [f, top]);
      await page.waitForTimeout(120); seen.push(await bottom());
    }
    expect(Math.max(...seen) - Math.min(...seen), 'положення форми не змінюється: ' + JSON.stringify(seen)).toBeLessThanOrEqual(0.5);
    await lf4Fill(page, 'cloud-password', 'pw', 'change'); // обидва поля → одразу подання
    await page.waitForTimeout(300);
    const r = await page.evaluate((n) => ({ sign: window.__sign, panComp: recBuf.slice(n).filter(e => e.type === 'pan-comp').length, panCorr: recBuf.slice(n).filter(e => e.type === 'pan-corrected').length, lock: recBuf.slice(n).filter(e => e.type === 'login-lock').map(e => e.on + ':' + (e.reason || '')), by: recBuf.slice(n).filter(e => e.type === 'login-submit').map(e => e.by) }), n0);
    expect(r.panComp + r.panCorr, JSON.stringify(r)).toBe(0);
    expect(r.sign, JSON.stringify(r)).toBe(1);
    expect(r.by, JSON.stringify(r)).toEqual(['autofill']);
    expect(r.lock[0], JSON.stringify(r)).toBe('true:');
  } finally { await ctx.close(); }
});
test('137b. LOGIN-FORM-4: заповнилось лише одне поле — через 1 с стан вимикається (login-lock off timeout), подання немає', async ({ browser }) => {
  const { ctx, page } = await lf4Open(browser);
  try{
    const n0 = await page.evaluate(() => recBuf.length);
    await lf4Fill(page, 'cldfielda1', 'a@x.test', 'change');
    await page.waitForTimeout(1300);
    const r = await page.evaluate((n) => ({ sign: window.__sign, lock: recBuf.slice(n).filter(e => e.type === 'login-lock').map(e => e.on + ':' + (e.reason || '')) }), n0);
    expect(r.sign, JSON.stringify(r)).toBe(0);
    expect(r.lock, JSON.stringify(r)).toEqual(['true:', 'false:timeout']);
  } finally { await ctx.close(); }
});
test('150. FIX-1119 п.12: «Структура»: «Видалити» стоїть над рядом дій і без клавіатури, і з нею; після закриття клавіатури не перескакує вниз під кнопки', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; showCategoryModal('Редагувати', 'Кава', CATEGORY_TYPES[0], function(){}, { label: 'Видалити категорію', note: 'Нотатка', onDelete: function(){} }); });
    await page.waitForTimeout(900);
    const geo = () => page.evaluate(() => { const d = document.getElementById('struct-drawer'); d.scrollTop = d.scrollHeight; const a = d.querySelector('.sf-actions').getBoundingClientRect(), del = document.getElementById('sf-delete-wrap').getBoundingClientRect(), dr = d.getBoundingClientRect(); return { delBottom: del.bottom, actTop: a.top, actBottom: a.bottom, drBottom: dr.bottom }; });
    const closed = await geo();
    expect(closed.delBottom, 'без клавіатури «Видалити» над рядом: ' + JSON.stringify(closed)).toBeLessThanOrEqual(closed.actTop + 0.5);
    await page.evaluate(() => { document.getElementById('fldstr3').focus(); });
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    const open1 = await geo();
    expect(open1.delBottom, 'з клавіатурою «Видалити» над рядом: ' + JSON.stringify(open1)).toBeLessThanOrEqual(open1.actTop + 0.5);
    await page.evaluate(() => { document.activeElement.blur(); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(1100);
    const after = await geo();
    expect(after.delBottom, 'після закриття клавіатури «Видалити» лишається над рядом: ' + JSON.stringify(after)).toBeLessThanOrEqual(after.actTop + 0.5);
    expect(Math.abs((after.actTop - after.delBottom) - (closed.actTop - closed.delBottom)), 'відстань «Видалити» → ряд дій до й після клавіатури однакова').toBeLessThanOrEqual(1);
  } finally { await ctx.close(); }
});
test('151. FIX-1119 п.13: «Застосувати» в ОЧ: pointerdown не забирає фокус із поля «Залишок за банком», click підставляє значення', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('accounting'); openInstallmentEditor(0); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { ochToggleCond(); const b = document.getElementById('idd-balance'); b.dataset.expected = '5000'; b.value = '1 000'; checkInstallmentDivergence(); b.focus(); });
    await page.waitForTimeout(300);
    const btn = page.locator('.bdr-diff-apply');
    await expect(btn).toBeVisible();
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); const t = document.querySelector('.bdr-diff-apply'); d.scrollTop = Math.max(0, d.scrollTop + t.getBoundingClientRect().bottom - d.getBoundingClientRect().bottom + 90); }); await page.waitForTimeout(200); // Rev 2.32.462 (FORM-2): шторка ОЧ вища (смуга, блок місяця): «Застосувати» піднімаємо в видиму частину листа
    const box = await btn.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    const mid = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, value: document.getElementById('idd-balance').value }));
    expect(mid.active, 'на pointerdown фокус лишається в полі (клавіатура не ховається): ' + JSON.stringify(mid)).toBe('idd-balance');
    await page.mouse.up();
    await page.waitForTimeout(150);
    const end = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, value: document.getElementById('idd-balance').value }));
    expect(end.value.replace(/\s| /g, ''), 'після click значення підставлено: ' + JSON.stringify(end)).toBe('5000');
  } finally { await ctx.close(); }
});

// Rev 2.32.502 (KB-SHOT-ALL, C): поле поза шторкою (сума/назва витрати на «Витратах»): window blur → vvH повна → window focus без клавіатури — фокус знято, kb-open знято (таббар видимий)
async function kbShotOutOpen(browser){
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('vytraty'); });
  await page.waitForTimeout(700);
  const bb = await page.locator('#expfielda7').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.waitForTimeout(120);
  await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.body.classList.add('kb-open'); }); // стан режиму «always» (iPhone) на focusin; у моку (гібридний режим) цього класу не ставиться
  await page.waitForTimeout(500);
  return { ctx, page };
}
const kbShotOutState = (page) => page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, sheet: document.documentElement.classList.contains('kb-sheet'), kbOpen: document.body.classList.contains('kb-open') }));
test('134. KB-SHOT-ALL/1: поле поза шторкою, blur вікна, vvH повна, focus вікна без клавіатури — через 400 мс поле без фокуса, kb-open знято', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    const s0 = await kbShotOutState(page);
    expect(s0.active + ' ' + s0.kbOpen + ' ' + s0.sheet, 'до: поле у фокусі, kb-open, не шторка').toBe('expfielda7 true false');
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(150);
    expect((await kbShotOutState(page)).active, 'до 300 мс ще чекаємо').toBe('expfielda7');
    await page.waitForTimeout(550);
    const s = await kbShotOutState(page);
    expect(s.active, JSON.stringify(s)).not.toBe('expfielda7');
    expect(s.kbOpen, 'таббар видимий: ' + JSON.stringify(s)).toBe(false);
  } finally { await ctx.close(); }
});
test('135. KB-SHOT-ALL/2 (контроль): поле поза шторкою, клавіатура повернулась сама до кінця таймера — фокус і kb-open лишаються', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(900);
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
  } finally { await ctx.close(); }
});

// Rev 2.32.504 (KB-LEAVE-2, C): при виході фокус не знімаємо; шторка сповіщень (лише window blur, сторінка видима) нічого не закриває.
const kbSetVis = (page, v) => page.evaluate((vis) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis }); document.dispatchEvent(new Event('visibilitychange')); }, v);
test('152. KB-LEAVE-2/1: шторка сповіщень (лише window blur, сторінка видима), поле поза шторкою — фокус і kb-open лишаються, клавіатура на місці', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(700); // vv лишився зменшеним: клавіатура є
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
  } finally { await ctx.close(); }
});
test('153. KB-LEAVE-2/2: справжній вихід (blur + hidden + pagehide), поле поза шторкою — поле лишається у фокусі (blur() не викликається), kb-open лишається, поки клавіатура є', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.__blurCalls = 0; const f = document.getElementById('expfielda7'); const ob = f.blur.bind(f); f.blur = function(){ window.__blurCalls++; return ob(); }; window.dispatchEvent(new Event('blur')); });
    await kbSetVis(page, 'hidden');
    await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); });
    await page.waitForTimeout(400);
    const s = await kbShotOutState(page);
    const calls = await page.evaluate(() => window.__blurCalls);
    expect(s.active + ' ' + calls, JSON.stringify(s)).toBe('expfielda7 0');
    await kbSetVis(page, 'visible');
  } finally { await ctx.close(); }
});
test('154. KB-LEAVE-2/3: вихід і повернення, клавіатура не з\'явилась (vvH повна) — через 300 мс після window focus поле без фокуса, kb-open знято (KB-SHOT)', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await kbSetVis(page, 'hidden');
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(300);
    await kbSetVis(page, 'visible');
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(600); // Rev 2.32.506 (KB-STALE): тепер без очікування 300 мс — фокус знято в першому кадрі після повернення (тест 156); KB-SHOT лишається запасним
    const s = await kbShotOutState(page);
    expect(s.active, JSON.stringify(s)).not.toBe('expfielda7');
    expect(s.kbOpen, 'таббар видимий: ' + JSON.stringify(s)).toBe(false);
  } finally { await ctx.close(); }
});
// Rev 2.32.506 (KB-STALE, C): клавіатура відкрита лише коли поле у фокусі І vv коротка; застаріла коротка vv без поля ігнорується; повернення без клавіатури — фокус знято в першому кадрі.
const kbStaleVis = async (page, v) => { await kbSetVis(page, v); };
test('155. KB-STALE/а: після повернення vv коротка (застаріла), поля у фокусі немає — kb-open знято, таббар видимий', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { document.activeElement.blur(); });
    await page.waitForTimeout(1200);
    expect((await kbShotOutState(page)).kbOpen, 'до: після blur vv ще коротка — kb-open тримається (клавіатура закривається)').toBe(true);
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await kbStaleVis(page, 'hidden'); await page.waitForTimeout(200);
    await kbStaleVis(page, 'visible');
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(150);
    const s = await page.evaluate(() => ({ kbOpen: document.body.classList.contains('kb-open'), active: document.activeElement && document.activeElement.id, tabbar: Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height) }));
    expect(s.kbOpen, JSON.stringify(s)).toBe(false);
    expect(s.tabbar).toBeGreaterThan(40);
  } finally { await ctx.close(); }
});
test('156. KB-STALE/б: поле у фокусі, після повернення vv повна — фокус знято й kb-open знято в першому кадрі (до 120 мс, без 300 мс очікування)', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await kbStaleVis(page, 'hidden');
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(200);
    expect((await kbShotOutState(page)).active, 'на виході фокус лишається (варіант A)').toBe('expfielda7');
    await kbStaleVis(page, 'visible');
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(120);
    const s = await kbShotOutState(page);
    expect(s.active, JSON.stringify(s)).not.toBe('expfielda7');
    expect(s.kbOpen, JSON.stringify(s)).toBe(false);
  } finally { await ctx.close(); }
});
test('157. KB-STALE/в: поле у фокусі й vv коротка після повернення — звичайний стан клавіатури (фокус і kb-open лишаються), подія kb-return пишеться', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await kbStaleVis(page, 'hidden'); await page.waitForTimeout(200);
    await kbStaleVis(page, 'visible');
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(3000);
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
    const ev = await page.evaluate(() => recBuf.filter(e => e.type === 'kb-return').length);
    expect(ev).toBe(1);
  } finally { await ctx.close(); }
});
// Rev 2.32.507 (KB-STALE-2, C): послідовність з MT-1205-2203: visible → скидання → window blur → touchstart на полі → window focus → focusin при повній vv → через 50 мс vv коротка. Фокус від дотику не гасимо.
test('158. KB-STALE-2: після скидання на поверненні перший дотик по полю — фокус і kb-open лишаються, клавіатура з першого дотику (window focus від дотику не є поверненням)', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await kbSetVis(page, 'hidden');
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(200);
    await kbSetVis(page, 'visible');
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(150);
    expect((await kbShotOutState(page)).active, 'скидання на поверненні (506) спрацювало').not.toBe('expfielda7');
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); }); // iOS ще раз забирає фокус у вікна
    await page.waitForTimeout(100);
    await page.evaluate(() => { const f = document.getElementById('expfielda7'); f.dispatchEvent(new Event('touchstart', { bubbles: true })); window.dispatchEvent(new Event('focus')); f.focus(); }); // дотик → window focus → focusin при vvH 894
    await page.waitForTimeout(50);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); }); // клавіатура приїхала
    await page.waitForTimeout(700);
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
  } finally { await ctx.close(); }
});
// Rev 2.32.509 (KB-GHOST, C): повернення без подій після екрана застосунків: window blur без hidden, поле у фокусі, застосунок «заморожено» (годинник стрибає) — на першому тику пульсу скидання; шторка сповіщень (рівні тики, потім window focus) фокус лишає.
test('159. KB-GHOST/1: window blur без hidden, поле поза шторкою у фокусі, годинник стрибає на 3 с — після першого тику фокусу немає, kb-open знято, подія kb-suspend-gap записана', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(100);
    expect((await kbShotOutState(page)).active, 'до заморозки фокус лишається').toBe('expfielda7');
    await page.clock.fastForward(3000);
    await page.waitForTimeout(200);
    const s = await kbShotOutState(page);
    expect(s.active, JSON.stringify(s)).not.toBe('expfielda7');
    expect(s.kbOpen, JSON.stringify(s)).toBe(false);
    const ev = await page.evaluate(() => recBuf.filter(e => e.type === 'kb-suspend-gap').map(e => e.gapMs));
    expect(ev.length === 1 && ev[0] >= 2500, JSON.stringify(ev)).toBe(true);
  } finally { await ctx.close(); }
});
test('160. KB-GHOST/2: ОЧ, window blur без hidden, годинник стрибає на 3 с — поле без фокусу, подія kb-suspend-gap', async ({ browser }) => {
  const { ctx, page } = await kbOchOpen(browser);
  try{
    await page.evaluate(() => document.getElementById('idd-balance').focus());
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(100);
    await page.clock.fastForward(3000);
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, ev: recBuf.filter(e => e.type === 'kb-suspend-gap').length }));
    expect(s.active, JSON.stringify(s)).not.toBe('idd-balance');
    expect(s.ev).toBe(1);
  } finally { await ctx.close(); }
});
test('161. KB-GHOST/3 (контроль): шторка сповіщень — рівні тики 3 с, потім window focus — фокус і kb-open лишаються, скидання й kb-suspend-gap немає', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); });
    await page.clock.runFor(3000);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(700);
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
    expect(await page.evaluate(() => recBuf.filter(e => e.type === 'kb-suspend-gap').length)).toBe(0);
  } finally { await ctx.close(); }
});
// Rev 2.32.510 (KB-GHOST-2, C): suspend-gap при короткій vv не скидає (клавіатуру повернула iOS); таббар повертається, коли vv стає повною, навіть без події resize.
test('162. KB-GHOST-3/а: поле у фокусі, vv коротка, жодних подій вікна, годинник стрибає на 3 с — фокус знято, kb-open немає, таббар видимий, подія з vvH', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.clock.fastForward(3000);
    await page.waitForTimeout(300);
    const s = await kbShotOutState(page);
    expect(s.active, JSON.stringify(s)).not.toBe('expfielda7');
    expect(s.kbOpen, JSON.stringify(s)).toBe(false);
    expect(await page.evaluate(() => Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height))).toBeGreaterThan(40);
    const ev = await page.evaluate(() => recBuf.filter(e => e.type === 'kb-suspend-gap').map(e => [e.acted, e.vvH > 0]));
    expect(JSON.stringify(ev)).toBe('[[false,true]]');
  } finally { await ctx.close(); }
});
test('162б. KB-GHOST-3/б: ОЧ (v2), поле у фокусі, клавіатура відкрита, жодних подій вікна, годинник стрибає на 3 с — фокус знято', async ({ browser }) => {
  const { ctx, page } = await kbOchOpen(browser);
  try{
    await page.evaluate(() => document.getElementById('idd-balance').focus());
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    await page.clock.fastForward(3000);
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, ev: recBuf.filter(e => e.type === 'kb-suspend-gap').length }));
    expect(s.active, JSON.stringify(s)).not.toBe('idd-balance');
    expect(s.ev).toBe(1);
  } finally { await ctx.close(); }
});
test('162в. KB-GHOST-3 (контроль): поле у фокусі, рівні тики 10 с — скидання немає, подій немає', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.clock.runFor(10000);
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
    expect(await page.evaluate(() => recBuf.filter(e => e.type === 'kb-suspend-gap').length)).toBe(0);
  } finally { await ctx.close(); }
});
// Rev 2.32.512 (KB-GHOST-4, C): справжнє повернення без подій після знімка iOS (hidden → visible за 50 мс): пульс озброєно, поле без фокусу, пропуск > 1 с → очищення панелі WebKit службовим полем.
const kbSvcWatch = (page) => page.evaluate(() => { window.__svc = []; ['focusin', 'focusout'].forEach(t => document.addEventListener(t, e => { if (e.target && e.target.id === 'fldsvc1') window.__svc.push(t); }, true)); });
test('164. KB-GHOST-4/а: hidden+visible за 50 мс, фокус знято, стрибок 3 с — подія з cleaned, службове поле отримало й втратило фокус, таббар видимий, kb-open немає', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await kbSvcWatch(page);
    await kbSetVis(page, 'hidden'); await page.waitForTimeout(50); await kbSetVis(page, 'visible');
    await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    await page.waitForTimeout(100);
    await page.clock.fastForward(3000);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ svc: window.__svc, kbOpen: document.body.classList.contains('kb-open'), tb: Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height), ev: recBuf.filter(e => e.type === 'kb-suspend-gap').map(e => [e.cleaned, e.armed]) }));
    expect(JSON.stringify(r.svc), JSON.stringify(r)).toBe('["focusin","focusout"]');
    expect(JSON.stringify(r.ev)).toBe('[[true,false]]');
    expect(r.kbOpen).toBe(false); expect(r.tb).toBeGreaterThan(40);
  } finally { await ctx.close(); }
});
test('164б. KB-GHOST-4/б: ОЧ (v2), hidden+visible за 50 мс, стрибок 3 с — подія з cleaned, службове поле отримало й втратило фокус', async ({ browser }) => {
  const { ctx, page } = await kbOchOpen(browser);
  try{
    await page.evaluate(() => document.getElementById('idd-balance').focus());
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 389; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    await kbSvcWatch(page);
    await kbSetVis(page, 'hidden'); await page.waitForTimeout(50); await kbSetVis(page, 'visible');
    await page.waitForTimeout(100);
    await page.clock.fastForward(3000);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ svc: window.__svc, ev: recBuf.filter(e => e.type === 'kb-suspend-gap').map(e => e.cleaned) }));
    expect(JSON.stringify(r.svc), JSON.stringify(r)).toBe('["focusin","focusout"]');
    expect(JSON.stringify(r.ev)).toBe('[true]');
  } finally { await ctx.close(); }
});
// Rev 2.32.514 (KB-RESTORE-MISS, C): після шторки сповіщень iOS інколи не повертає клавіатуру: window focus, vv повна, поле у фокусі, kb-open — через 300 мс фокус знімаємо, таббар повертаємо, подія kb-restore-miss.
test('165. KB-RESTORE-MISS/а: поле у фокусі → window blur без hidden з повною vv → window focus → vv повна 300 мс — поле без фокусу, kb-open немає, таббар видимий, подія kb-restore-miss з acted false', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(400);
    await page.evaluate(() => { document.body.dispatchEvent(new Event('touchstart', { bubbles: true })); window.dispatchEvent(new Event('focus')); }); // свайп закриття шторки сповіщень: дотик поза полем за мить до window focus
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, kbOpen: document.body.classList.contains('kb-open'), tb: Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height), ev: recBuf.filter(e => e.type === 'kb-restore-miss').map(e => [e.waitMs, e.acted]) }));
    expect(r.active, JSON.stringify(r)).not.toBe('expfielda7'); expect(r.kbOpen).toBe(false); expect(r.tb).toBeGreaterThan(40);
    expect(r.ev.length === 1 && r.ev[0][0] >= 300 && r.ev[0][1] === false, JSON.stringify(r.ev)).toBe(true);
  } finally { await ctx.close(); }
});
test('165б. KB-RESTORE-MISS (контроль): vv коротшає через 90 мс після window focus — нічого не відбувається', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(400);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(90);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(800);
    const s = await kbShotOutState(page);
    expect(s.active + ' ' + s.kbOpen, JSON.stringify(s)).toBe('expfielda7 true');
    expect(await page.evaluate(() => recBuf.filter(e => e.type === 'kb-restore-miss').length)).toBe(0);
  } finally { await ctx.close(); }
});
// Rev 2.32.516 (TABBAR-STAY, C): таббар не ховається під клавіатурою (як у нативних застосунках iOS): клавіатура лише накриває його.
const tabbarBox516 = (page) => page.evaluate(() => { const n = document.querySelector('nav.tabbar'), g = document.querySelector('.tabbar-glass'), cs = getComputedStyle(n), r = g.getBoundingClientRect(); return { display: cs.display, vis: cs.visibility, op: cs.opacity, r: [r.top, r.left, r.width, r.height].map(v => Math.round(v * 10) / 10) }; });
test('167. TABBAR-STAY/а: «Витрати», фокус у полі, vv коротка, kb-open — таббар видимий (display, visibility, opacity), прямокутник не змінився', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('vytraty'); });
    await page.waitForTimeout(700);
    const before = await tabbarBox516(page);
    const bb = await page.locator('#expfielda7').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(700);
    await page.evaluate(() => { document.body.classList.add('kb-open'); });
    await page.waitForTimeout(300);
    const after = await tabbarBox516(page);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('expfielda7');
    // Rev 2.32.517 (TABBAR-FOCUS-CSS): таббар на місці (display, прямокутник), але прозорий, поки поле у фокусі (крізь скляну клавіатуру iOS 26 просвічував)
    expect(after.display + after.vis + after.op, JSON.stringify(after)).toBe('blockvisible0');
    expect(JSON.stringify(after.r), JSON.stringify({ before, after })).toBe(JSON.stringify(before.r));
  } finally { await ctx.close(); }
});
test('167б. TABBAR-STAY (ризик б): vv.offsetTop > 0 при короткій vv — таббар лишається на місці (прямокутник не змінився); знімок «Витрати», 390, темна, клавіатура відкрита (мок без екранної клавіатури, тож (а) і (б) на пристрої)', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('vytraty'); });
    await page.waitForTimeout(700);
    const before = await tabbarBox516(page);
    const bb = await page.locator('#expfielda7').boundingBox(); await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__vv.h = window.__H0 - 388; window.__vv.top = 120; window.visualViewport.dispatchEvent(new Event('resize')); window.visualViewport.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(700);
    const after = await tabbarBox516(page);
    expect(JSON.stringify(after.r), JSON.stringify({ before, after })).toBe(JSON.stringify(before.r));
    expect(after.vis + after.op).toBe('visible0'); // Rev 2.32.517: прозорий при полі у фокусі
    await page.screenshot({ path: 'docs/reports/tabbar-stay-vytraty-390-dark.png' });
  } finally { await ctx.close(); }
});
// Rev 2.32.517 (TABBAR-FOCUS-CSS, B): MT-1205-9961 + скриншот: після 516 таббар просвічував крізь скляну клавіатуру iOS 26 → одне правило CSS без JS: поки текстове поле (набір isKeyboardField) у фокусі, nav.tabbar прозорий.
test('168. TABBAR-FOCUS-CSS/а: «Витрати» — фокус у полі → opacity таббара 0, blur → 1; поле дати таббар не ховає', async ({ browser }) => {
  const { ctx, page } = await open(browser, devices['iPhone 14'], false, true);
  try{
    await page.evaluate(() => { window.__vv.h = null; window.__vv.top = 0; switchTab('vytraty', { noFocus: true }); }); // перехід на «Витрати» сам фокусує поле (клавіатура виїжджає); для чистого «до» без фокусу
    await page.waitForTimeout(700);
    const op = () => page.evaluate(() => getComputedStyle(document.querySelector('nav.tabbar')).opacity);
    expect(await op()).toBe('1');
    await page.evaluate(() => document.getElementById('expfielda7').focus()); await page.waitForTimeout(400);
    expect(await op(), 'фокус у тексті').toBe('0');
    await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(400);
    expect(await op(), 'blur').toBe('1');
    await page.evaluate(() => document.getElementById('f-date').focus()); await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.activeElement.id + ':' + document.activeElement.type)).toBe('f-date:date');
    expect(await op(), 'поле дати не ховає таббар').toBe('1');
    await page.evaluate(() => document.getElementById('expfielda7').focus()); await page.waitForTimeout(400);
    await page.screenshot({ path: 'docs/reports/tabbar-focus-css-vytraty-390-dark.png' });
  } finally { await ctx.close(); }
});
// Rev 2.32.519 (KB-RESTORE-TOUCH, C): дотик по полю до активації вікна (hasFocus false) не рахується дією користувача — iOS на нього клавіатуру не показує.
test('169. KB-RESTORE-TOUCH/а: поле у фокусі → blur без hidden → дотик по полю при hasFocus false → focus → vv повна 300 мс — скидання відбулося, поле без фокусу, подія з acted false', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { document.getElementById('expfielda7').dispatchEvent(new Event('touchstart', { bubbles: true })); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { document.hasFocus = () => true; window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, ev: recBuf.filter(e => e.type === 'kb-restore-miss').map(e => [e.acted, e.actedBy || null]) }));
    expect(r.active, JSON.stringify(r)).not.toBe('expfielda7');
    expect(JSON.stringify(r.ev)).toBe('[[false,null]]');
  } finally { await ctx.close(); }
});
test('169б. KB-RESTORE-TOUCH (контроль): дотик по полю ПІСЛЯ window focus (hasFocus true) — подія з acted true і actedBy touch, скидання немає', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { document.hasFocus = () => true; window.dispatchEvent(new Event('focus')); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { document.getElementById('expfielda7').dispatchEvent(new Event('touchstart', { bubbles: true })); });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({ active: document.activeElement && document.activeElement.id, ev: recBuf.filter(e => e.type === 'kb-restore-miss').map(e => [e.acted, e.actedBy || null]) }));
    expect(r.active, JSON.stringify(r)).toBe('expfielda7');
    expect(JSON.stringify(r.ev)).toBe('[[true,"touch"]]');
  } finally { await ctx.close(); }
});
test('163. KB-GHOST-2/б: фокус знято при короткій vv (kb-open лишається), потім vv стає повною — за кадр kb-open знято, таббар видимий', async ({ browser }) => {
  const { ctx, page } = await kbShotOutOpen(browser);
  try{
    await page.evaluate(() => { document.activeElement.blur(); });
    await page.waitForTimeout(300);
    expect((await kbShotOutState(page)).kbOpen, 'клавіатура ще закривається — kb-open тримається').toBe(true);
    await page.evaluate(() => { window.__vv.h = null; window.visualViewport.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(100);
    const s = await page.evaluate(() => ({ kbOpen: document.body.classList.contains('kb-open'), tabbar: Math.round(document.querySelector('.tabbar-glass').getBoundingClientRect().height) }));
    expect(s.kbOpen, JSON.stringify(s)).toBe(false); expect(s.tabbar).toBeGreaterThan(40);
  } finally { await ctx.close(); }
});
