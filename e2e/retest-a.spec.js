// Rev 2.32.654+ (RETEST-A): сценарії незалежного ретесту 2.32.652 (синтетичні дані, мок). Кожен тест відтворює сценарій тестувальника.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture){
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=' + (fixture || 'typical'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return errors;
}
test('п.2: «Назад» в архіві під час повільного завантаження пачки скасовує перехід у Журнал', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    window.monoFetchBatch = () => new Promise(res => setTimeout(() => res({ ok: true, rows: [{ id: 'x' }] }), 600)); // затримка відповіді
    window.monoNotifTarget = () => ({ kind: 'journal', expenseId: 'zz', date: localDateISO() });
    openNotifArchive();
    const nav = ++NOTIF_LOCAL.nav;
    const p = routeMonoNotification({ batchTs: 'b1', nav: nav });
    await new Promise(r => setTimeout(r, 100));
    closeNotifArchive(); // користувач натиснув «Назад»
    await p; await new Promise(r => setTimeout(r, 300));
    return { journal: isJournalOpen === true };
  });
  expect(r.journal).toBe(false);
  expect(errors).toEqual([]);
});
