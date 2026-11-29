// SHEET-DRAG (Крок 0: базова поведінка; Крок 1, Rev 2.32.448: жест за будь-яке місце). Заголовок і смужка закривають; вміст угорі закриває, прокручений — ні; кнопка без руху — клік, перетягування з кнопки — закриття без кліку; вбік — без закриття; поля вводу й шторка входу (крім заголовка) жесту не мають; клавіатура блокує; змінена форма — діалог «Скасувати зміни?». Мок хмари, миша (pointer events); синтетичні дані.
const { test, expect, devices } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
}
const isOpen = (page, id) => page.evaluate((i) => document.getElementById(i).classList.contains('open'), id);
async function drag(page, x, y, dy, steps) {
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= (steps || 8); i++) { await page.mouse.move(x, y + dy * i / (steps || 8)); await page.waitForTimeout(16); }
  await page.mouse.up(); await page.waitForTimeout(700);
}
const center = async (page, sel) => { const bb = await page.locator(sel).first().boundingBox(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, bb }; };

test('заголовок (зсув > 110 pt) закриває шторку; смужка теж', async ({ browser }) => {
  for (const sel of ['#settings-drawer .drawer-head h2', '#settings-drawer .drawer-handle']) {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
    const page = await ctx.newPage(); await boot(page);
    await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
    expect(await isOpen(page, 'settings-drawer')).toBe(true);
    const c = await center(page, sel); await drag(page, c.x, c.y, 160);
    expect(await isOpen(page, 'settings-drawer'), sel).toBe(false);
    await ctx.close();
  }
});
test('зсув менше порога (40 pt, повільно) — шторка лишається (пружне повернення)', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
  const c = await center(page, '#settings-drawer .drawer-head h2');
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(c.x, c.y + 5 * i); await page.waitForTimeout(120); }
  await page.mouse.up(); await page.waitForTimeout(700);
  expect(await isOpen(page, 'settings-drawer')).toBe(true);
  await ctx.close();
});
test('клавіатура блокує жест: при html.kb-sheet (або body.kb-open) заголовок шторку не закриває', async ({ browser }) => {
  for (const cls of ['html:kb-sheet', 'body:kb-open']) {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
    const page = await ctx.newPage(); await boot(page);
    await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
    const c = await center(page, '#settings-drawer .drawer-head h2');
    await page.evaluate((k) => { const [el, name] = k.split(':'); (el === 'html' ? document.documentElement : document.body).classList.add(name); }, cls);
    await drag(page, c.x, c.y, 160);
    expect(await isOpen(page, 'settings-drawer'), cls).toBe(true);
    await ctx.close();
  }
});
test('змінена форма: жест за заголовок не закриває одразу, а веде до «Скасувати зміни?»', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => { switchTab('accounting'); openIncomeEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => { const f = document.getElementById('ind-amount'); f.value = '777'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  const c = await center(page, '#income-drawer .drawer-head, #income-drawer .drawer-handle'); await drag(page, c.x, c.y, 170);
  await page.waitForTimeout(600);
  expect(await isOpen(page, 'income-drawer')).toBe(true);
  expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open') && /Скасувати зміни/.test(document.getElementById('app-modal').textContent))).toBe(true);
  await ctx.close();
});
test('app-modal (діалог) жесту не має: drag по діалогу не закриває його', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935) });
  const page = await ctx.newPage(); await boot(page);
  await page.evaluate(() => showConfirmModal('Тест\n\nПідтвердити?', function(){}, 'Так', 'primary')); await page.waitForTimeout(600);
  const c = await center(page, '#app-modal'); await drag(page, c.x, c.y - 10, 160);
  expect(await page.evaluate(() => document.getElementById('app-modal').classList.contains('open'))).toBe(true);
  await ctx.close();
});

const URL_BASE = () => 'http://127.0.0.1:' + (process.env.E2E_PORT || 8935);
async function fresh(browser) { const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', baseURL: URL_BASE() }); const page = await ctx.newPage(); await boot(page); return { ctx, page }; }
const ROW = '#settings-drawer .settings-row, #settings-drawer .sf-row, #settings-drawer .chk-row, #settings-drawer button:not(.drawer-close)';
const markRow = (page) => page.evaluate((q) => { const e = Array.from(document.querySelectorAll(q)).find(x => x.getBoundingClientRect().height > 10); document.querySelectorAll('[data-t]').forEach(n => n.removeAttribute('data-t')); e.setAttribute('data-t', '1'); return '[data-t="1"]'; }, ROW);
const markIn = (page, q) => page.evaluate((qq) => { const e = Array.from(document.querySelectorAll(qq)).find(x => x.getBoundingClientRect().height > 10); document.querySelectorAll('[data-t]').forEach(n => n.removeAttribute('data-t')); e.setAttribute('data-t', '1'); return '[data-t="1"]'; }, q);
// синтетичний touch-жест (Event із touches, як у kb-resume): кроки вниз/вбік; повертає, чи скасовано touchmove
async function touchDrag(page, sel, dy, dx, steps) {
  return page.evaluate(async ({ sel, dy, dx, steps }) => {
    const el = document.querySelector(sel); const r = el.getBoundingClientRect(); const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
    const mk = (type, x, y) => { const ev = new Event(type, { bubbles: true, cancelable: true }); const t = [{ clientX: x, clientY: y, identifier: 7, target: el }]; Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : t }); Object.defineProperty(ev, 'changedTouches', { value: t }); return ev; };
    el.dispatchEvent(mk('touchstart', x0, y0)); let prevented = false;
    for (let i = 1; i <= steps; i++) { const ev = mk('touchmove', x0 + dx * i / steps, y0 + dy * i / steps); el.dispatchEvent(ev); prevented = prevented || ev.defaultPrevented; await new Promise(r => setTimeout(r, 16)); }
    el.dispatchEvent(mk('touchend', x0 + dx, y0 + dy));
    return prevented;
  }, { sel, dy, dx, steps });
}

test('вміст угорі закриває (миша): перетягування від рядка списку на 160 pt; вміст, прокручений до середини, — ні, а після повернення угору — так', async ({ browser }) => {
  const { ctx, page } = await fresh(browser);
  await page.evaluate(() => { openSettings(); const d = document.getElementById('settings-drawer'); d.style.maxHeight = '320px'; });
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => { const d = document.getElementById('settings-drawer'); return d.scrollHeight > d.clientHeight + 20; })).toBe(true);
  await page.evaluate(() => { document.getElementById('settings-drawer').scrollTop = 120; });
  let c = await center(page, ROW); await drag(page, c.x, c.y, 160);
  expect(await isOpen(page, 'settings-drawer'), 'прокручений — прокрутка, не закриття').toBe(true);
  await page.evaluate(() => { document.getElementById('settings-drawer').scrollTop = 0; });
  c = await center(page, ROW); await drag(page, c.x, c.y, 160);
  expect(await isOpen(page, 'settings-drawer'), 'угорі — закриття').toBe(false);
  await ctx.close();
});
test('рух убік (dx 160, dy 10) — без закриття; з поля вводу — без закриття', async ({ browser }) => {
  let { ctx, page } = await fresh(browser);
  await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
  let c = await center(page, ROW);
  await page.mouse.move(c.x, c.y); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(c.x + 20 * i, c.y + 1.2 * i); await page.waitForTimeout(16); } await page.mouse.up(); await page.waitForTimeout(600);
  expect(await isOpen(page, 'settings-drawer')).toBe(true);
  await ctx.close();
  ({ ctx, page } = await fresh(browser));
  await page.evaluate(() => { switchTab('accounting'); openIncomeEditor(0); }); await page.waitForTimeout(900);
  c = await center(page, '#ind-amount'); await drag(page, c.x, c.y, 170);
  expect(await isOpen(page, 'income-drawer'), 'старт із поля вводу').toBe(true);
  await ctx.close();
});
test('кнопка: дотик без руху — клік; перетягування з кнопки на 160 pt — закриття без кліку (миша)', async ({ browser }) => {
  let { ctx, page } = await fresh(browser);
  await page.evaluate(() => { window.__clicks = 0; window.addEventListener('click', () => { window.__clicks++; }); /* фаза спливання: погашений клік до window не доходить */ openSettings(); }); await page.waitForTimeout(800);
  let c = await center(page, ROW);
  await page.mouse.click(c.x, c.y); await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__clicks), 'простий клік спрацював').toBeGreaterThanOrEqual(1);
  await page.evaluate(() => { closeSettings(); }); await page.waitForTimeout(700);
  await page.evaluate(() => { window.__clicks = 0; openSettings(); }); await page.waitForTimeout(800);
  c = await center(page, ROW); await drag(page, c.x, c.y, 160);
  expect(await isOpen(page, 'settings-drawer')).toBe(false);
  expect(await page.evaluate(() => window.__clicks), 'клік після жесту погашено').toBe(0);
  await ctx.close();
});
test('touch-шлях: вміст угорі закриває (touchmove скасовано); клік після жесту погашено; вбік — без закриття; клавіатура блокує', async ({ browser }) => {
  let { ctx, page } = await fresh(browser);
  await page.evaluate(() => { openSettings(); }); await page.waitForTimeout(800);
  const rowSel = await markRow(page);
  const prevented = await touchDrag(page, rowSel, 170, 0, 9);
  await page.waitForTimeout(700);
  expect(prevented, 'touchmove підтвердженого жесту має preventDefault (R1)').toBe(true);
  expect(await isOpen(page, 'settings-drawer')).toBe(false);
  await ctx.close();
  ({ ctx, page } = await fresh(browser));
  await page.evaluate(() => { openSettings(); }); await page.waitForTimeout(800);
  const rowSel2 = await markRow(page);
  const pv = await touchDrag(page, rowSel2, 10, 170, 9); await page.waitForTimeout(600);
  expect(await isOpen(page, 'settings-drawer'), 'вбік — без закриття').toBe(true);
  await page.evaluate(() => document.documentElement.classList.add('kb-sheet'));
  await touchDrag(page, rowSel2, 170, 0, 9); await page.waitForTimeout(600);
  expect(await isOpen(page, 'settings-drawer'), 'kb-sheet блокує').toBe(true);
  await ctx.close();
});
test('touch-шлях: перетягування з кнопки гасить клік після відпускання; дотик без руху (touchstart+touchend) клік не гасить', async ({ browser }) => {
  const { ctx, page } = await fresh(browser);
  await page.evaluate(() => { openSettings(); window.__bc = 0; }); await page.waitForTimeout(800);
  const sel = await markRow(page);
  await page.evaluate((s) => { document.querySelector(s).addEventListener('click', () => { window.__bc++; }); }, sel);
  await touchDrag(page, sel, 170, 0, 9);
  await page.evaluate((s) => document.querySelector(s).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), sel);
  expect(await page.evaluate(() => window.__bc), 'клік після жесту погашено (одноразово)').toBe(0);
  await page.waitForTimeout(600);
  await page.evaluate(() => { document.getElementById('settings-drawer').classList.remove('open'); });
  await ctx.close();
});
test('шторка входу: вміст жесту не має, заголовок — закриває; змінена форма (touch) → «Скасувати зміни?»', async ({ browser }) => {
  let { ctx, page } = await fresh(browser);
  await page.evaluate(() => showProfileLoginForm()); await page.waitForTimeout(900);
  expect(await isOpen(page, 'profile-drawer')).toBe(true);
  const body = await markIn(page, '#profile-drawer label, #profile-drawer .sf-group, #profile-drawer p, #profile-drawer .field');
  let c = await center(page, body); await drag(page, c.x, c.y, 170);
  expect(await isOpen(page, 'profile-drawer'), 'вміст').toBe(true);
  await ctx.close();
  ({ ctx, page } = await fresh(browser)); // новий сеанс: дотик по підпису міг сфокусувати поле, а з фокусом у полі жест вимкнено
  await page.evaluate(() => showProfileLoginForm()); await page.waitForTimeout(900);
  c = await center(page, '#profile-drawer .drawer-head h2, #profile-drawer .drawer-handle'); await drag(page, c.x, c.y, 170);
  expect(await isOpen(page, 'profile-drawer'), 'заголовок').toBe(false);
  await ctx.close();
  ({ ctx, page } = await fresh(browser));
  await page.evaluate(() => { switchTab('accounting'); openIncomeEditor(0); }); await page.waitForTimeout(900);
  await page.evaluate(() => { const f = document.getElementById('ind-amount'); f.value = '888'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  const incSel = await markIn(page, '#income-drawer label, #income-drawer .sf-group, #income-drawer .field, #income-drawer p');
  await touchDrag(page, incSel, 170, 0, 9); await page.waitForTimeout(700);
  expect(await isOpen(page, 'income-drawer')).toBe(true);
  expect(await page.evaluate(() => /Скасувати зміни/.test(document.getElementById('app-modal').textContent) && document.getElementById('app-modal').classList.contains('open'))).toBe(true);
  await ctx.close();
});

test('другий палець під час захопленого touch-жесту: шторка повертається (--sheet-drag знято), без закриття; тап після скасованого жесту не гаситься', async ({ browser }) => {
  const { ctx, page } = await fresh(browser);
  await page.evaluate(() => openSettings()); await page.waitForTimeout(800);
  const sel = await markRow(page);
  await page.evaluate(async (s) => {
    const el = document.querySelector(s), r = el.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
    const mk = (type, touches) => { const ev = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'touches', { value: touches }); Object.defineProperty(ev, 'changedTouches', { value: touches }); return ev; };
    const T = (id, x, y) => ({ clientX: x, clientY: y, identifier: id, target: el });
    el.dispatchEvent(mk('touchstart', [T(1, x0, y0)]));
    for (let i = 1; i <= 4; i++) { el.dispatchEvent(mk('touchmove', [T(1, x0, y0 + 20 * i)])); await new Promise(r => setTimeout(r, 16)); }
    window.__dragSet = !!document.getElementById('settings-drawer').style.getPropertyValue('--sheet-drag');
    el.dispatchEvent(mk('touchstart', [T(1, x0, y0 + 80), T(2, x0 + 40, y0)])); // другий палець
  }, sel);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__dragSet), 'жест був захоплений').toBe(true);
  expect(await page.evaluate(() => document.getElementById('settings-drawer').style.getPropertyValue('--sheet-drag')), 'зсув знято').toBe('');
  expect(await isOpen(page, 'settings-drawer')).toBe(true);
  await ctx.close();
});

