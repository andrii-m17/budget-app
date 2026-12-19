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
async function prepSettings(page){
  await page.evaluate(() => { const d = notificationSettingsDefaults(); notificationSettings = Object.assign({}, d, { notifications_enabled: false }); notificationSettingsReadOnly = false; });
}
const storeVal = page => page.evaluate(() => { const r = window.MockCloud.state.tables.notification_settings.find(x => x.user_id === cloudSession.user.id); return r ? r.notifications_enabled : 'нема'; });
test('п.3: швидко «Увімкнути → Вимкнути» (запит дозволу затримується): у сховищі й на екрані «Вимкнено»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await prepSettings(page);
  await page.evaluate(() => { window.MockCloud.state.tables.notification_settings = window.MockCloud.state.tables.notification_settings || []; if (!('PushManager' in window)) window.PushManager = function(){}; window.Notification = { permission: 'default', requestPermission: () => new Promise(r => setTimeout(() => { window.Notification.permission = 'granted'; r('granted'); }, 400)) }; window.requestPushSubscription = async () => {}; });
  await page.evaluate(() => { onMasterToggle(true); setTimeout(() => onMasterToggle(false), 60); });
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => notificationSettings.notifications_enabled)).toBe(false);
  expect(await storeVal(page)).toBe(false);
  expect(errors).toEqual([]);
});
test('п.3б: два записи поспіль не перекриваються: другий стартує після завершення першого', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await prepSettings(page);
  const log = await page.evaluate(async () => {
    const c = getSupabaseClient(); const orig = c.from.bind(c); const ev = [];
    c.from = function(t){ const q = orig(t); if(t !== 'notification_settings') return q; const up = q.upsert.bind(q); q.upsert = function(row, o){ ev.push('start:' + row.notifications_enabled); return Promise.resolve(up(row, o)).then(function(r){ return new Promise(res => setTimeout(() => { ev.push('end:' + row.notifications_enabled); res(r); }, 150)); }); }; return q; };
    const a = saveNotificationSetting({ notifications_enabled: true }); const b = saveNotificationSetting({ notifications_enabled: false });
    await Promise.all([a, b]); return ev;
  });
  expect(log).toEqual(['start:true', 'end:true', 'start:false', 'end:false']);
  expect(errors).toEqual([]);
});
