// Rev 2.32.453 (OFF-1, клас C): застосунок без жодного стороннього сервера — холодний старт, Excel, офлайн після встановлення.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
const isLocal = (u) => /^(127\.0\.0\.1|localhost)$/.test(new URL(u).hostname);
async function ready(page){
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
}
test('X1/X3: усі зовнішні хости заблоковано — жодного запиту назовні, дані на місці, шрифти застосунку, Excel (експорт і імпорт) працює', async ({ page, context }) => {
  const external = [];
  page.on('request', r => { if(!/^(data|blob|about):/.test(r.url()) && !isLocal(r.url())) external.push(r.url()); });
  await context.route(u => !isLocal(u.toString()) && !/^(data|blob|about):/.test(u.toString()), r => r.abort());
  await installClock(page);
  await page.goto('/index.html?fixture=typical'); await ready(page);
  expect(external, 'X3: жодного запиту до fonts.*, cdnjs, jsdelivr чи будь-якого іншого стороннього хоста').toEqual([]);
  const st = await page.evaluate(async () => { await document.fonts.ready; return { exp: expenses.length, cats: CATEGORIES.length, seed: CATEGORIES.filter(c => c.seed).length, idb: typeof idb !== 'undefined', sdk: typeof supabase !== 'undefined', xlsxEager: typeof XLSX !== 'undefined', inter: document.fonts.check('16px Inter', 'Аб'), inter700: document.fonts.check('700 16px Inter', 'Аб'), mono: document.fonts.check('16px "JetBrains Mono"', '1₴'), loaded: Array.from(document.fonts).filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight) }; });
  expect(st.exp).toBeGreaterThan(50); expect(st.seed).toBe(0); expect(st.idb).toBe(true); expect(st.sdk).toBe(true);
  expect(st.xlsxEager, 'SheetJS не вантажиться при старті').toBe(false);
  expect(st.inter && st.inter700 && st.mono).toBe(true);
  // експорт Excel: бібліотека підтягується ліниво з власної копії, файл віддається
  const dl = page.waitForEvent('download', { timeout: 15000 });
  await page.evaluate(() => exportToExcel());
  expect((await dl).suggestedFilename()).toMatch(/^MoneyTree-експорт-\d{4}-\d{2}-\d{2}\.xlsx$/);
  // імпорт: книгу, зібрану тією ж бібліотекою, віддаємо в handleImportFile через input
  const status = await page.evaluate(async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ 'Дата': '01.12.2026', 'Місяць': 'грудень 2026', 'Витрата': 'Імпорт-тест', 'Категорія': '', 'Підкатегорія': '', 'Сума': 11, 'Статус автоматизації': 'Ручний' }]), 'Витрати');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const input = document.getElementById('import-file'); const dt = new DataTransfer(); dt.items.add(new File([buf], 'тест.xlsx', { type: 'application/octet-stream' })); input.files = dt.files;
    await handleImportFile({ target: input });
    await new Promise(r => setTimeout(r, 1500));
    return document.getElementById('import-status').textContent;
  });
  expect(status).not.toMatch(/недоступні/);
  expect(external, 'і після Excel нічого назовні').toEqual([]);
});
test.describe('офлайн після встановлення service worker', () => {
  test.use({ serviceWorkers: 'allow' });
  test('X2: SW встановлено, мережу вимкнено, перезапуск — дані на місці, бібліотеки й шрифти з кешу', async ({ page, context }) => {
    test.setTimeout(120000);
    // SW реєструється лише на https або hostname 'localhost' (не 127.0.0.1) — тому localhost
    const base = 'http://localhost:' + (process.env.E2E_PORT || 8935);
    // старі кеші до встановлення SW: activate має видалити і старий кеш застосунку, і старий кеш бібліотек (budget-vendor-*), а поточний лишити
    await page.goto(base + '/manifest.json');
    await page.evaluate(async () => { await (await caches.open('budget-vendor-xlsx-0.0.1')).put('/x', new Response('old')); await (await caches.open('budget-app-v0.0.0')).put('/x', new Response('old')); });
    await installClock(page);
    await page.goto(base + '/index.html?fixture=typical'); await ready(page);
    await page.evaluate(async () => { const reg = await navigator.serviceWorker.ready; return reg.active && reg.active.state; });
    await page.waitForFunction(async () => { const keys = await caches.keys(); const shell = keys.find(k => k.indexOf('budget-app-v') === 0); const vend = keys.find(k => k.indexOf('budget-vendor-') === 0); if(!shell || !vend) return false; const c = await caches.open(shell), v = await caches.open(vend); return !!(await c.match('./vendor/idb-8.0.4.umd.js')) && !!(await c.match('./vendor/supabase-js-2.119.0.umd.min.js')) && !!(await c.match('./vendor/fonts/inter-latin.woff2')) && !!(await v.match('./vendor/xlsx-0.18.5.full.min.js')); }, null, { timeout: 30000 });
    const keys = await page.evaluate(() => caches.keys());
    expect(keys.filter(k => k.indexOf('budget-vendor-') === 0)).toEqual(['budget-vendor-xlsx-0.18.5']);
    await page.waitForFunction(async () => !(await caches.keys()).some(k => k === 'budget-vendor-xlsx-0.0.1' || k === 'budget-app-v0.0.0'), null, { timeout: 15000 });
    await context.setOffline(true);
    await page.reload(); await ready(page);
    const st = await page.evaluate(async () => { await document.fonts.ready; return { exp: expenses.length, seed: CATEGORIES.filter(c => c.seed).length, idb: typeof idb !== 'undefined', sdk: typeof supabase !== 'undefined', inter: document.fonts.check('16px Inter', 'Аб') }; });
    expect(st.exp).toBeGreaterThan(50); expect(st.seed).toBe(0); expect(st.idb).toBe(true); expect(st.inter).toBe(true);
    // Excel офлайн: бібліотека з окремого кешу
    const dl = page.waitForEvent('download', { timeout: 15000 });
    await page.evaluate(() => exportToExcel());
    expect((await dl).suggestedFilename()).toMatch(/\.xlsx$/);
  });
});
