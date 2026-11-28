// RT-GAP, Крок 0 (без змін застосунку): чи губиться зміна з іншого пристрою (мок хмари, fixture two-devices). Тести ЧЕРВОНІ на поточному коді, якщо вада є.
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
    scheduleRealtimeSyncCheck(); // подія Realtime про цей коміт
    return row.id;
  });
  await page.waitForTimeout(6000);
  expect(await amountOf(page, newId)).toBe(8003);
});
