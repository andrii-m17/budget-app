// SVC-SET (Rev 2.32.468, B): «Сервіс» — групи рядків про дані; «Налаштування» — про застосунок («Загальні», «Допомога», «Про застосунок», «Для розробника»). Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });

async function boot(page, w, h) {
  await page.setViewportSize({ width: w || 390, height: h || 844 }); await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
}
const goService = (page) => page.evaluate(() => switchTab('service'));
const openSettingsSheet = async (page) => { await page.evaluate(() => openSettings()); await page.waitForTimeout(600); };
const visibleEl = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; }, sel);
const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();

test('1. «Сервіс»: картка стану з малою «Оновити», групи «Джерела», «Копії та файли», «Кошик», «Видалити всі дані» внизу; прибрані «Повідомити про проблему», «Перевірки», «Для розробника» @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await goService(page); await page.waitForTimeout(400);
  expect(norm(await page.locator('#sync-all-btn').textContent())).toBe('Оновити');
  const labels = await page.locator('#view-service .section-label').allTextContents();
  expect(labels.map(norm)).toEqual(['Джерела', 'Копії та файли', 'Кошик']);
  const rows = (await page.locator('#view-service .svc-row .svc-t').allTextContents()).map(norm);
  expect(rows).toEqual(['Monobank', 'Створити резервну копію', 'Відновити з копії', 'Експорт в Excel', 'Імпорт з Excel', 'Видалені дані', 'Видалити всі дані']);
  const geo = await page.evaluate(() => [...document.querySelectorAll('#view-service .svc-row')].map(r => ({ h: Math.round(r.getBoundingClientRect().height), ic: (r.querySelector('.svc-ic') || {}).offsetWidth || 0 })));
  geo.slice(0, 6).forEach(g => { expect(g.h).toBeGreaterThanOrEqual(56); expect(g.ic).toBe(32); });
  const text = norm(await page.locator('#view-service').textContent());
  ['Повідомити про проблему', 'Перевірки', 'Для розробника', 'Синхронізувати зараз'].forEach(t => expect(text.includes(t), 'в «Сервісі» немає: ' + t).toBe(false));
  const last = await page.evaluate(() => { const r = [...document.querySelectorAll('#view-service .svc-row')].pop(); return { red: getComputedStyle(r.querySelector('.svc-t')).color, below: [...document.querySelectorAll('#view-service .svc-row')].every(x => x === r || x.getBoundingClientRect().top < r.getBoundingClientRect().top) }; });
  expect(last.below).toBe(true);
});

test('2. кожен рядок «Сервісу» викликає ту саму дію, що й раніше @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await goService(page);
  const acts = [['#mono-btn', 'openMonoScreen'], ['#backup-export-tile', 'exportBackup'], ['#view-service .svc-row:has(.svc-t:text-is("Відновити з копії"))', 'openRestoreSheet'], ['#export-btn', 'exportToExcel'], ['#import-tile', 'triggerImportFileInput'], ['#trash-btn', 'openTrashScreen'], ['#view-service .svc-danger', 'clearAllData'], ['#sync-all-btn', 'syncAllPilotManual']];
  await page.evaluate((names) => { window.__calls = []; names.forEach(n => { window[n] = function () { window.__calls.push(n); }; }); }, acts.map(a => a[1]));
  for (const [sel, name] of acts) {
    await page.evaluate(() => { window.__calls = []; });
    await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.locator(sel).first().click();
    expect(await page.evaluate(() => window.__calls), sel).toEqual([name]);
  }
});

test('3. Налаштування: групи «Загальні», «Допомога», «Про застосунок», «Для розробника»; абзацу про мову й валюту нема; «Версія 2.32.x» і «● актуальна» @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await openSettingsSheet(page);
  const labels = (await page.locator('#settings-drawer .n-section-label').allTextContents()).map(norm);
  expect(labels).toEqual(['Загальні', 'Тема', 'Допомога', 'Про застосунок', 'Для розробника']);
  const txt = norm(await page.locator('#settings-drawer').textContent());
  expect(txt.includes('Мова та валюта')).toBe(false);
  expect(norm(await page.locator('#settings-notif-state').textContent())).toMatch(/^(Увімкнено|Вимкнено в застосунку|Вимкнено в налаштуваннях iOS)$/);
  expect(await page.locator('#theme-toggle .theme-toggle-btn').count()).toBe(3);
  const help = (await page.locator('#settings-drawer .n-group').nth(1).locator('.n-row-title').allTextContents()).map(norm);
  expect(help).toEqual(['Що нового', 'Повідомити про проблему', 'Надіслані звіти']);
  expect(norm(await page.locator('#about-version').textContent())).toMatch(/^Версія \d+\.\d+\.\d+$/);
  expect(norm(await page.locator('#about-state').textContent())).toBe('● актуальна');
  expect(await visibleEl(page, '#about-update-btn')).toBe(false);
});

test('4. перемикач розробника: за замовчуванням вимкнений, «Перевірки» й «Для розробника» лише з ним; стан переживає перезавантаження @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await openSettingsSheet(page);
  expect(await page.locator('#dev-tools-switch').isChecked()).toBe(false);
  expect(await visibleEl(page, '#checks-btn')).toBe(false); expect(await visibleEl(page, '#diagnostics-btn')).toBe(false);
  expect(norm(await page.locator('#dev-group .n-row-sub').textContent())).toBe('Показує «Перевірки» і діагностику');
  await page.locator('#dev-tools-switch').scrollIntoViewIfNeeded(); await page.locator('#dev-tools-switch').click();
  expect(await visibleEl(page, '#checks-btn')).toBe(true); expect(await visibleEl(page, '#diagnostics-btn')).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('budget-dev-tools-v1'))).toBe('1');
  await page.reload();
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200); await openSettingsSheet(page);
  expect(await page.locator('#dev-tools-switch').isChecked()).toBe(true);
  expect(await visibleEl(page, '#checks-btn')).toBe(true);
  // «Перевірки» відкриваються з Налаштувань
  await page.locator('#checks-btn').scrollIntoViewIfNeeded(); await page.locator('#checks-btn').click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.getElementById('checks-drawer').classList.contains('open'))).toBe(true);
  expect(await page.evaluate(() => document.getElementById('settings-drawer').classList.contains('open'))).toBe(false);
  // вимкнення ховає рядки знову
  await page.evaluate(() => { closeChecksDrawer(); openSettings(); }); await page.waitForTimeout(500);
  await page.locator('#dev-tools-switch').scrollIntoViewIfNeeded(); await page.locator('#dev-tools-switch').click();
  expect(await visibleEl(page, '#checks-btn')).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('budget-dev-tools-v1'))).toBeNull();
});

test('5. «Що нового» відкривається (до 10 змін людською мовою), «Повідомити про проблему» і «Надіслані звіти» ведуть на наявні екрани @smoke', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await openSettingsSheet(page);
  await page.locator('#settings-whatsnew-row').click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.getElementById('whatsnew-drawer').classList.contains('open'))).toBe(true);
  expect(await page.evaluate(() => document.getElementById('settings-drawer').classList.contains('open'))).toBe(false);
  const items = await page.locator('#whatsnew-list .n-row').count();
  expect(items).toBeGreaterThanOrEqual(1); expect(items).toBeLessThanOrEqual(10);
  const all = norm(await page.locator('#whatsnew-list').textContent());
  ['Rev ', 'WebKit', 'KB-', 'FORM-', 'FOLD-', 'SVC-'].forEach(t => expect(all.includes(t), 'без технічних назв: ' + t).toBe(false));
  await page.evaluate(() => { closeWhatsNew(); openSettings(); }); await page.waitForTimeout(500);
  await page.locator('#settings-report-row').click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.getElementById('rec-report-drawer').classList.contains('open'))).toBe(true);
  await page.evaluate(() => { closeRecReport(); openSettings(); }); await page.waitForTimeout(500);
  await page.locator('#settings-sent-row').click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.getElementById('testing-drawer').classList.contains('open'))).toBe(true);
  expect(await visibleEl(page, '#rec-sent-list')).toBe(true);
});

test('6. оновлення є → у «Про застосунок» кнопка «Оновити», «● актуальна» зникає', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  await page.evaluate(() => { swRegistration = { waiting: {} }; Object.defineProperty(navigator.serviceWorker, 'controller', { configurable: true, get() { return {}; } }); });
  await openSettingsSheet(page);
  expect(await visibleEl(page, '#about-update-btn')).toBe(true);
  expect(await visibleEl(page, '#about-state')).toBe(false);
});

test('7. вихід за межі: iPhone 440, iPad 820, десктоп 1280 — «Сервіс» і «Налаштування» без горизонтальної прокрутки', async ({ page }) => {
  test.setTimeout(120000);
  for (const w of [440, 820, 1280]) {
    await boot(page, w, w > 800 ? 1000 : 956); await goService(page); await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Сервіс ' + w).toBe(true);
    await openSettingsSheet(page);
    expect(await page.evaluate(() => { const d = document.getElementById('settings-drawer'); return d.scrollWidth <= d.clientWidth + 1; }), 'Налаштування ' + w).toBe(true);
    await page.evaluate(() => closeSettings());
  }
});

// Rev 2.32.471 (SVC-SCROLL, B): «Сервіс» на 390×844 не прокручується (раніше scrollHeight 880 проти 844), «Видалити всі дані» стоїть над таббаром на тому ж місці (≈ 28 пт).
// Rev 2.32.550 (MT-04, B): у кінці прокрутки футер з версією стоїть над «+» зі значком (вони виступають над капсулою на 8 пт), а не лише над капсулою; ціна — прокрутка до 16 пт на 390×844 (рішення власника 09.12). Ширини 360 і 390, висоти 740 і 844.
for (const [w, h] of [[390, 844], [360, 740]]){
  test('8. «Сервіс» ' + w + '×' + h + ': «Видалити всі дані» над таббаром, футер у кінці прокрутки не закритий «+» @smoke', async ({ page }) => {
    await boot(page, w, h); await goService(page); await page.waitForTimeout(500);
    await page.evaluate(() => { const mc = document.getElementById('main-col'); mc.scrollTop = mc.scrollHeight; });
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => {
      const mc = document.getElementById('main-col'), tb = document.querySelector('nav.tabbar .tabbar-glass').getBoundingClientRect();
      let navTop = 1e9; document.querySelectorAll('nav.tabbar *').forEach((e) => { const r = e.getBoundingClientRect(); if(r.height > 0) navTop = Math.min(navTop, r.top); });
      const del = document.querySelector('.svc-danger').getBoundingClientRect(), ft = document.querySelector('#view-service .version-footer').getBoundingClientRect();
      return { max: mc.scrollHeight - mc.clientHeight, tabbarTop: Math.round(tb.top), navTop: Math.round(navTop), delBottom: Math.round(del.bottom), footBottom: Math.round(ft.bottom) };
    });
    if (w === 390) expect(m.max, 'прокрутка 390×844 не більша за 16 пт').toBeLessThanOrEqual(16);
    expect(m.tabbarTop - m.delBottom, 'відступ «Видалити всі дані» до таббару').toBeGreaterThanOrEqual(26);
    expect(m.footBottom, 'футер над «+» і значком: ' + JSON.stringify(m)).toBeLessThanOrEqual(m.navTop + 1);
  });
}
