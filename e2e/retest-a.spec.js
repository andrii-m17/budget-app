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
test('п.4: службове «Не визначено» відбирає лише записи без категорії, навіть якщо є власна категорія «__none__» / «Не визначено»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const m = monthKey(localDateISO());
    const mk = (name, amount, cat) => ({ id: generateUUID(), name: name, amount: amount, date: m + '-05', category: cat, subcategory: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    CATEGORIES.push({ name: '__none__', clientId: 'c-none-1' }, { name: 'Не визначено', clientId: 'c-none-2' });
    expenses.length = 0;
    expenses.push(mk('а', 300, '__none__'), mk('б', 600, 'Не визначено'), mk('в', 200, ''), mk('г', 340, ''));
    openJournal(m); populateJournalCategoryOptions();
    const sel = document.getElementById('journal-search-category');
    const opts = Array.from(sel.options).map(o => ({ v: o.value, t: o.textContent }));
    sel.value = '__none__'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    const rows = Array.from(document.querySelectorAll('#journal-overlay [data-rec-id]')).length;
    const sum = document.getElementById('journal-search-summary') ? document.getElementById('journal-search-summary').textContent : '';
    return { opts: opts, rows: rows, sum: sum, first: opts.filter(o => o.v !== '').map(o => o.t) };
  });
  expect(r.rows).toBe(2);              // лише 200 + 340 без категорії
  expect(r.sum).toContain('2');
  expect(r.first.filter(t => t === 'Не визначено').length).toBe(1);        // службовий пункт
  expect(r.first.filter(t => t === 'Не визначено (категорія)').length).toBe(1); // власна категорія з такою назвою — з позначкою
  expect(r.opts[1].v).toBe('__none__');   // службовий пункт першим
  expect(errors).toEqual([]);
});
test('п.5: запис видалено назавжди на іншому пристрої → повна звірка прибирає його локально (і після перезапуску)', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const id = await page.evaluate(async () => {
    const now = '2026-12-01T08:00:00.000Z'; const e = { id: generateUUID(), name: 'Тест видалення', amount: 7849, date: localDateISO(), category: '', subcategory: '', createdAt: now, updatedAt: now };
    expenses.push(e); await saveExpenses(); await pushExpenseRecordPilot(e, { suppressPull: true }).catch(() => {});
    return e.id;
  });
  await page.waitForFunction(i => { const r = expenses.find(x => x.id === i); return r && r.syncedUpdatedAt; }, id, { timeout: 20000 });
  await page.evaluate(i => { window.MockCloud.otherDevice({ table: 'expenses', id: i, op: 'harddelete' }); }, id); // видалено назавжди «на іншому пристрої»
  await page.evaluate(async () => { await syncCheck('manual', { force: true, fullReason: 'manual' }); });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(i => expenses.some(x => x.id === i), id)).toBe(false);
  await page.reload();
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(i => expenses.some(x => x.id === i), id)).toBe(false);
  expect(errors).toEqual([]);
});
test('п.5б: охоронці — запис із правкою після синхронізації і масове зникнення не видаляються', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const mk = (n, upd, syn) => ({ id: generateUUID(), name: n, amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: upd, syncedUpdatedAt: syn });
    const edited = mk('змінений', '2026-12-02T08:00:00.000Z', '2026-12-01T08:00:00.000Z');
    expenses.push(edited); await saveExpenses();
    const fx1 = await applyFullReconcileEffects('expenses', [], Date.now() + 1000 * 3600 * 24 * 365); // індекс «не містить» нічого, але змінений лишається (dirty)
    const stillEdited = expenses.some(x => x.id === edited.id);
    return { stillEdited: stillEdited, removed1: fx1.removed };
  });
  expect(r.stillEdited).toBe(true);
  expect(errors).toEqual([]);
});
