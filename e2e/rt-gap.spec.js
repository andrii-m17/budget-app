// RT-GAP: Крок 0 — відтворення (червоні), Крок 1 (Rev 2.32.445, A+B+C) — вони зелені. Чи губиться зміна з іншого пристрою (мок хмари, fixture two-devices). Тести ЧЕРВОНІ на поточному коді, якщо вада є.
// H1: зміна між «підтягнули» і «Realtime підписаний» (події нема) — чи наздоганяє застосунок після SUBSCRIBED/повторного підключення.
// H2: пізній коміт: рядок із updated_at РАНІШЕ за «голову» таблиці (серверний now() = початок транзакції) + подія Realtime — чи планувальник його підтягує.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');

async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=two-devices');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && typeof cloudFamilyId !== 'undefined' && !!cloudFamilyId && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(2500);
}
const amountOf = (page, id) => page.evaluate((i) => { const e = expenses.find(x => x.id === i); return e ? e.amount : null; }, id);

test('контроль: зміна з Realtime-подією (updated_at новіший за голову) доходить без дій користувача', async ({ page }) => {
  await boot(page);
  const id = await page.evaluate(() => expenses.find(e => e.id && !e.deletedAt).id);
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7001 } }), id);
  await expect.poll(() => amountOf(page, id), { timeout: 8000 }).toBe(7001);
});

test('H1: зміна, зроблена коли Realtime не підписаний (події нема), після повторної підписки (SUBSCRIBED) має підтягнутись без інших тригерів', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(5200); // перша перевірка після SUBSCRIBED пройшла; наступна повторна підписка — поза вікном 5 с (RT_SUBSCRIBED_MIN_MS)
  const id = await page.evaluate(() => expenses.find(e => e.id && !e.deletedAt).id);
  await page.evaluate(() => teardownRealtimeSync()); // розрив з'єднання / вікно старту: канал не слухає
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7002 } }), id); // подію нікому доставити
  await page.evaluate(() => setupRealtimeSync()); // повторна підписка (у реальності — автоповторне підключення)
  await page.waitForTimeout(6000); // > SYNC_REALTIME_DELAY_MS (1,5 с); інших тригерів (фон, online, push) нема
  expect(await amountOf(page, id)).toBe(7002);
});

test('H2: пізній коміт — рядок з updated_at раніше за голову таблиці (+ подія Realtime) має підтягнутись', async ({ page }) => {
  await boot(page);
  const newId = await page.evaluate(() => {
    const st = MockCloud.state, rows = st.tables.expenses;
    // «голова» = max(updated_at); рядок іншого пристрою з транзакцією, що почалась раніше (now() = початок транзакції), комітиться пізніше
    let head = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    const older = new Date(Date.parse(head) - 500).toISOString();
    const row = Object.assign({}, rows[0], { id: 'late-0000-0000-0000-000000000001', amount: 8003, note: 'пізній коміт', updated_at: older, created_at: older, deleted_at: null });
    rows.push(row);
    scheduleRealtimeSyncCheck('expenses'); // подія Realtime про цей коміт (завжди несе назву своєї таблиці)
    return row.id;
  });
  await page.waitForTimeout(6000);
  expect(await amountOf(page, newId)).toBe(8003);
});

const count = (page, pred) => page.evaluate((src) => MockCloud.state.log.filter(new Function('e', 'return ' + src)).length, pred);

test('X2: холодний старт — не більше двох sync_heads (старт + одна перевірка після SUBSCRIBED); без зайвих при тихому стані', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(3000);
  expect(await count(page, "e.kind === 'rpc' && e.name === 'sync_heads'")).toBeLessThanOrEqual(2);
  expect(await count(page, "e.kind === 'rpc' && e.name === 'sync_heads'")).toBeGreaterThanOrEqual(1);
});

test('X3: подія Realtime при незміненій голові — рівно один GET своєї таблиці (expenses) і один sync_heads, інших таблиць нема', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(5200);
  const before = await page.evaluate(() => MockCloud.state.log.length);
  await page.evaluate(() => {
    const rows = MockCloud.state.tables.expenses;
    const head = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    const older = new Date(Date.parse(head) - 500).toISOString();
    rows.push(Object.assign({}, rows[0], { id: 'late-0000-0000-0000-000000000002', amount: 8004, updated_at: older, created_at: older, deleted_at: null }));
    scheduleRealtimeSyncCheck('expenses');
  });
  await page.waitForTimeout(5000);
  const since = await page.evaluate((b) => MockCloud.state.log.slice(b).map(e => e.kind + ':' + (e.table || e.name || '') + ':' + (e.method || '')), before);
  expect(since.filter(x => x.startsWith('rpc:sync_heads')).length).toBe(1);
  expect(since.filter(x => x.startsWith('rest:expenses:GET')).length).toBe(1);
  expect(since.filter(x => x.startsWith('rest:') && !x.startsWith('rest:expenses:')).length).toBe(0);
  expect(await amountOf(page, 'late-0000-0000-0000-000000000002')).toBe(8004);
});

test('C: рядок, що закомітився пізніше з updated_at на 8 с раніше за мітку, підхоплюється повною дельтою (перекриття 10 с)', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(5200);
  await page.evaluate(() => {
    const rows = MockCloud.state.tables.expenses;
    const head = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    const older = new Date(Date.parse(head) - 8000).toISOString();
    rows.push(Object.assign({}, rows[0], { id: 'late-0000-0000-0000-000000000003', amount: 8005, updated_at: older, created_at: older, deleted_at: null }));
    scheduleRealtimeSyncCheck('expenses');
  });
  await page.waitForTimeout(5000);
  expect(await amountOf(page, 'late-0000-0000-0000-000000000003')).toBe(8005);
});

test('повторний SUBSCRIBED у межах 5 с не дає другої перевірки; надгробок з іншого пристрою доходить', async ({ page }) => {
  await boot(page);
  const id = await page.evaluate(() => expenses.find(e => e.id && !e.deletedAt).id);
  await page.waitForTimeout(5200);
  await page.evaluate(() => teardownRealtimeSync());
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'softdelete', id: i }), id);
  await page.evaluate(() => setupRealtimeSync());
  await page.waitForTimeout(500);
  const heads1 = await count(page, "e.kind === 'rpc' && e.name === 'sync_heads'");
  await page.evaluate(() => { teardownRealtimeSync(); setupRealtimeSync(); }); // повторне підключення одразу: у межах 5 с
  await page.waitForTimeout(2500);
  expect(await count(page, "e.kind === 'rpc' && e.name === 'sync_heads'")).toBe(heads1);
  await expect.poll(() => page.evaluate((i) => { const e = expenses.find(x => x.id === i); return !e || !!e.deletedAt; }, id), { timeout: 8000 }).toBe(true);
});


test('невдале завантаження rt-таблиці (голова незмінна) повторюється наступною перевіркою, а не губиться', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(5200);
  await page.evaluate(() => {
    window.__origPull = pullTableForSync; window.__failOnce = true;
    pullTableForSync = async function(t, o){ if (window.__failOnce && t === 'expenses') { window.__failOnce = false; return { ok: false, changed: 0 }; } return window.__origPull(t, o); };
    const rows = MockCloud.state.tables.expenses;
    const head = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '');
    const older = new Date(Date.parse(head) - 500).toISOString();
    rows.push(Object.assign({}, rows[0], { id: 'late-0000-0000-0000-000000000004', amount: 8006, updated_at: older, created_at: older, deleted_at: null }));
    scheduleRealtimeSyncCheck('expenses');
  });
  await page.waitForTimeout(3500);
  expect(await amountOf(page, 'late-0000-0000-0000-000000000004')).toBe(null); // перше завантаження «впало»
  await page.evaluate(() => syncCheck('push', { force: true })); // будь-яка наступна перевірка
  await expect.poll(() => amountOf(page, 'late-0000-0000-0000-000000000004'), { timeout: 8000 }).toBe(8006);
});
