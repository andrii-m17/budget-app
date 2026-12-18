// Rev 2.32.633+ (UI-CORE): X3–X6 у WebKit: швидкість Журналу, жести таббара й «Динаміки», прокрутка «Платежів», зменшений рух шторок (синтетичні дані).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
async function boot(page, fx){
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=' + (fx || 'typical'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
}
const touch = (page, type, x, y) => page.evaluate(([type, x, y]) => { const bar = document.querySelector('nav.tabbar'); const ev = new Event(type, { bubbles: true, cancelable: true }); const t = { identifier: 1, clientX: x, clientY: y, target: bar }; ev.touches = type === 'touchend' ? [] : [t]; ev.changedTouches = [t]; (document.elementFromPoint(x, y) || bar).dispatchEvent(ev); return ev.defaultPrevented; }, [type, x, y]);
const center = (page, tab) => page.evaluate((t) => { const r = document.querySelector('nav.tabbar button[data-tab="' + t + '"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, tab);
const activeTab = (page) => page.evaluate(() => document.querySelector('nav.tabbar button.active').dataset.tab);

test('X4а. таббар: вертикальний рух від «Сервіс» не перемикає вкладку й не блокує прокрутку', async ({ page }) => {
  await boot(page);
  const before = await activeTab(page);
  const c = await center(page, 'service');
  await touch(page, 'touchstart', c.x, c.y);
  let prevented = false;
  for (let i = 1; i <= 6; i++) prevented = (await touch(page, 'touchmove', c.x, c.y - i * 12)) || prevented;
  await touch(page, 'touchend', c.x, c.y - 72);
  await page.waitForTimeout(900);
  expect(prevented, 'вертикальний рух не блокує прокрутку').toBe(false);
  expect(await activeTab(page), 'вкладку не перемкнуто').toBe(before);
  expect(await page.evaluate(() => document.querySelector('nav.tabbar').classList.contains('pressed')), 'скло не лишилось збільшеним').toBe(false);
});
test('X4б. таббар: горизонтальний свайп, як і раніше, перемикає', async ({ page }) => {
  await boot(page);
  const a = await center(page, 'accounting'), b = await center(page, 'service');
  await touch(page, 'touchstart', a.x, a.y);
  for (let i = 1; i <= 6; i++) await touch(page, 'touchmove', a.x + (b.x - a.x) * i / 6, a.y + 2);
  await touch(page, 'touchend', b.x, b.y);
  await page.waitForTimeout(1200);
  expect(await activeTab(page)).toBe('service');
});
test('X4в. «Динаміка»: вертикальний рух не вибирає місяць; тап вибирає; повторний тап знімає', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('analytics', { noFocus: true })); await page.waitForTimeout(1200);
  const info = await page.evaluate(() => { const h = document.getElementById('bal-dyn-chart'); h.scrollIntoView({ block: 'center' }); const r = h.getBoundingClientRect(); return { x: r.x + r.width * 0.6, y: r.y + r.height / 2 }; });
  expect(info.x).toBeGreaterThan(0);
  const ev = (type, x, y) => page.evaluate(([type, x, y]) => { const h = document.getElementById('bal-dyn-chart'); h.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true })); return typeof dynSel === 'number' ? dynSel : null; }, [type, x, y]);
  await ev('pointerdown', info.x, info.y);
  let sel = await ev('pointermove', info.x + 1, info.y - 30);
  sel = await ev('pointermove', info.x + 1, info.y - 60);
  await ev('pointerup', info.x + 1, info.y - 60);
  expect(await page.evaluate(() => dynSel), 'вертикальний рух не вибрав місяць').toBe(-1);
  await ev('pointerdown', info.x, info.y); await ev('pointerup', info.x, info.y);
  const picked = await page.evaluate(() => dynSel);
  expect(picked, 'тап вибрав місяць').toBeGreaterThanOrEqual(0);
  await ev('pointerdown', info.x, info.y); await ev('pointerup', info.x, info.y);
  expect(await page.evaluate(() => dynSel), 'повторний тап знімає вибір').toBe(-1);
});

async function seedJournal(page, N){
  return page.evaluate((N) => {
    const m = monthKey(new Date().toISOString().slice(0, 10));
    const names = ['Кава Лате', 'Кава Мока', 'Хліб', 'Молоко', 'Таксі', 'Аптека'];
    expenses.length = 0;
    for (let i = 0; i < N; i++) expenses.push({ id: 'm' + i, date: m + '-' + String(1 + (i % 27)).padStart(2, '0'), name: names[i % 6] + ' ' + i, amount: 10 + (i % 90), category: 'Їжа', subcategory: '', manual: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
    const pm = shiftMonth(m, -1);
    expenses.push({ id: 'other1', date: pm + '-10', name: 'Інший місяць', amount: 5, category: 'Їжа', subcategory: '', manual: false, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' });
    openJournal(m);
    return m;
  }, N);
}
test('X3а. Журнал, 3 201 запис: очищення пошуку дає перший екран швидко (≤ 50 мс без throttling ≈ 300 мс при ×6), решта дописується', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await seedJournal(page, 3201);
  await page.waitForFunction(() => document.querySelectorAll('#journal-list [data-rec-id], #journal-list .expense-row').length >= 3201, null, { timeout: 30000 });
  await page.evaluate(() => { const i = document.getElementById('journal-search-input'); i.value = 'кава'; onJournalSearchChange(); });
  await page.waitForFunction(() => !journalChunkRest, null, { timeout: 30000 });
  const r = await page.evaluate(async () => {
    const t0 = performance.now(); clearJournalSearchText();
    const sync = performance.now() - t0;
    const first = document.querySelectorAll('#journal-list .expense-row').length;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { sync, first, frames: performance.now() - t0 };
  });
  console.log('X3 first-frame ms', JSON.stringify(r));
  expect(r.sync, 'перший екран синхронно: ≤ 50 мс').toBeLessThan(50);
  expect(r.first, 'на першому екрані не весь місяць').toBeLessThan(400);
  await page.waitForFunction(() => document.querySelectorAll('#journal-list .expense-row').length >= 3201, null, { timeout: 30000 });
});
test('X3б. правка в іншому місяці не перебудовує поточний (вузли рядків ті самі)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await seedJournal(page, 400);
  await page.waitForFunction(() => document.querySelectorAll('#journal-list .expense-row').length >= 400 && !journalChunkRest, null, { timeout: 30000 });
  const kept = await page.evaluate(() => {
    const row = document.querySelector('#journal-list .expense-row'); row.__mark = 1;
    const i = expenses.findIndex(e => e.id === 'other1'); expenses[i] = { ...expenses[i], amount: 6, updatedAt: '2026-02-02T00:00:00Z' };
    renderRecords();
    return document.querySelector('#journal-list .expense-row') === row && row.__mark === 1;
  });
  expect(kept, 'рядки поточного місяця не перебудовано').toBe(true);
  const rebuilt = await page.evaluate(() => {
    const row = document.querySelector('#journal-list .expense-row'); row.__mark = 1;
    const i = expenses.findIndex(e => e.id === 'm5'); expenses[i] = { ...expenses[i], amount: 99, updatedAt: '2026-02-03T00:00:00Z' };
    renderRecords();
    return document.querySelector('#journal-list .expense-row') !== row;
  });
  expect(rebuilt, 'правка в поточному місяці перебудовує').toBe(true);
});

test('X5. «Платежі»: після повернення з шторки ОЧ прокрутка й розгорнуті місяці «Пізніше» на місці', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(async () => {
    openPaymentsScreen();
    const screen = document.getElementById('payments-screen'), body = document.getElementById('payments-body');
    body.style.minHeight = '3000px';
    payLaterOpen = { '2099-01': true, '2099-02': true }; renderPaymentsScreen();
    screen.scrollTop = 420;
    const before = screen.scrollTop;
    closePaymentsScreen(); // як при переході до шторки ОЧ
    openPaymentsScreen(undefined, { restore: true }); // як при поверненні після закриття шторки
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const kept = Object.keys(payLaterOpen).sort().join(',');
    const top = screen.scrollTop;
    closePaymentsScreen(); openPaymentsScreen(); // звичайне відкриття скидає
    return { before, top, kept, fresh: Object.keys(payLaterOpen).length, freshTop: screen.scrollTop };
  });
  expect(r.before).toBeGreaterThan(300);
  expect(r.top, 'прокрутка збережена').toBe(r.before);
  expect(r.kept, 'розгорнуті місяці збережені').toBe('2099-01,2099-02');
  expect(r.fresh, 'звичайне відкриття скидає стан').toBe(0);
  expect(r.freshTop).toBe(0);
});

test('X6. «Зменшити рух»: шторка «Налаштування» без зсуву (лише opacity); без цього режиму зсув лишається', async ({ page }) => {
  await boot(page);
  const probe = () => page.evaluate(() => { const d = document.getElementById('settings-drawer'); const cs = getComputedStyle(d); return { tf: cs.transform, tp: cs.transitionProperty, op: cs.opacity }; });
  const normal = await probe();
  expect(normal.tf, 'без режиму закрита шторка зсунута').not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(400);
  const closed = await probe();
  expect(closed.tf, 'закрита: без зсуву').toBe('none');
  expect(closed.op, 'закрита: прозора').toBe('0');
  expect(closed.tp, 'перехід лише opacity').not.toMatch(/transform/);
  await page.evaluate(() => openSettings && openSettings());
  await page.waitForTimeout(400);
  const open = await probe();
  expect(open.op, 'відкрита: непрозора').toBe('1');
  expect(open.tp).not.toMatch(/transform/);
  expect(await page.evaluate(() => document.getElementById('settings-drawer').classList.contains('open'))).toBe(true);
});

test('X4г. свайп рядка Журналу: скасований жест (touchcancel) і повернення пальця не лишають «Редагувати/Видалити»; завершений свайп відкриває', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('vytraty', { noFocus: true })); await page.waitForTimeout(1200);
  await seedJournal(page, 30);
  await page.waitForSelector('#journal-list .expense-row-swipe', { state: 'attached' }); await page.waitForTimeout(600);
  const pt = await page.evaluate(() => { const r = document.querySelector('#journal-list .expense-row-swipe .expense-row').getBoundingClientRect(); return { x: r.x + r.width * 0.8, y: r.y + r.height / 2 }; });
  const fire = (type, x, y) => page.evaluate(([type, x, y]) => { const el = document.querySelector('#journal-list .expense-row-swipe .expense-row'); const ev = new Event(type, { bubbles: true, cancelable: true }); const t = { identifier: 3, clientX: x, clientY: y, target: el }; ev.touches = (type === 'touchend' || type === 'touchcancel') ? [] : [t]; ev.changedTouches = [t]; el.dispatchEvent(ev); }, [type, x, y]);
  const state = () => page.evaluate(() => { const w = document.querySelector('#journal-list .expense-row-swipe'); return { open: w.classList.contains('swipe-open'), dragging: w.classList.contains('dragging'), tf: w.querySelector('.expense-row').style.transform }; });
  // 1) тягнемо далеко вліво, ОС скасовує жест
  await fire('touchstart', pt.x, pt.y); await fire('touchmove', pt.x - 40, pt.y); await fire('touchmove', pt.x - 120, pt.y);
  await fire('touchcancel', pt.x - 120, pt.y);
  let s = await state(); expect(s.open, 'touchcancel не відкриває дії').toBe(false); expect(s.dragging).toBe(false); expect(s.tf).toBe('');
  // 2) тягнемо й повертаємо палець на місце
  await fire('touchstart', pt.x, pt.y); await fire('touchmove', pt.x - 100, pt.y); await fire('touchmove', pt.x - 3, pt.y); await fire('touchend', pt.x - 3, pt.y);
  s = await state(); expect(s.open, 'повернення пальця не відкриває').toBe(false); expect(s.tf).toBe('');
  // 3) завершений свайп відкриває
  await fire('touchstart', pt.x, pt.y); await fire('touchmove', pt.x - 40, pt.y); await fire('touchmove', pt.x - 140, pt.y); await fire('touchend', pt.x - 140, pt.y);
  s = await state(); expect(s.open, 'завершений свайп відкриває').toBe(true);
});
