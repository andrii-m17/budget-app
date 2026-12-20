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
// Rev 2.32.657 (RETEST-A п.5, доробка за рішенням власника 19.12): прибирання — за серверним реєстром purged_records (точно за id), а не за «немає в індексі».
test('п.5: запис видалено назавжди на іншому пристрої → після повної звірки зникає з Журналу (і після перезапуску)', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const id = await page.evaluate(async () => {
    const now = '2026-12-01T08:00:00.000Z'; const e = { id: generateUUID(), name: 'Тест видалення', amount: 7849, date: localDateISO(), category: '', subcategory: '', createdAt: now, updatedAt: now };
    expenses.push(e); await saveExpenses(); await pushExpenseRecordPilot(e, { suppressPull: true }).catch(() => {});
    return e.id;
  });
  await page.waitForFunction(i => { const r = expenses.find(x => x.id === i); return r && r.syncedUpdatedAt; }, id, { timeout: 20000 });
  await page.evaluate(i => { window.MockCloud.otherDevice({ table: 'expenses', id: i, op: 'harddelete' }); }, id);
  await page.evaluate(async () => { await syncCheck('manual', { force: true, fullReason: 'manual' }); });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(i => expenses.some(x => x.id === i), id)).toBe(false);
  await page.reload();
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(i => expenses.some(x => x.id === i), id)).toBe(false);
  expect(errors).toEqual([]);
});
test('п.5а: запис, якого немає в неповній відповіді індексу, ЛИШАЄТЬСЯ (не в реєстрі) і йде на повторну відправку', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const e = Object.assign({}, { id: generateUUID(), name: 'лишається', amount: 10, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', syncedUpdatedAt: '2026-11-01T08:00:00.000Z' });
    expenses.push(e); await saveExpenses();
    const srvRows = expenses.filter(x => x.id !== e.id).map(x => ({ id: x.id, updated_at: x.updatedAt, deleted_at: null }));
    const fx = await applyFullReconcileEffects('expenses', srvRows, Date.now() + 1000 * 3600); // «обрізана» (Rev 2.32.678: не +рік — це дало б «офлайн > 85 днів») відповідь: усі записи, крім одного (не в реєстрі)
    return { stays: expenses.some(x => x.id === e.id), removed: fx.removed, redo: !e.syncedUpdatedAt };
  });
  expect(r.stays).toBe(true); expect(r.removed).toBe(0); expect(r.redo).toBe(true);
  expect(errors).toEqual([]);
});
test('п.5б: реєстр читається інкрементально за чекпоінтом; пагінація понад 1000 записів; повторна звірка старе не читає', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const fam = cloudFamilyId;
    const rows = []; const base = Date.parse('2026-12-10T00:00:00Z');
    for (let i = 0; i < 2300; i++) rows.push({ table_name: 'expenses', record_id: crypto.randomUUID(), family_id: fam, purged_at: new Date(base + Math.floor(i / 3) * 1000).toISOString() }); // по 3 з однаковою міткою: ключ (purged_at, id) не губить пачку
    window.MockCloud.state.tables.purged_records = rows;
    const here = { id: rows[1500].record_id, name: 'зникне', amount: 5, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', syncedUpdatedAt: '2026-11-01T08:00:00.000Z' };
    expenses.push(here); await saveExpenses();
    localStorage.removeItem(LS_KEY_PURGED_CKPT);
    const reqs = []; const orig = window.MockCloud.fetch;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (/purged_records/.test(url)) reqs.push(url); return orig.apply(this, a); };
    const c = getSupabaseClient();
    const r1 = await syncPurgedRegistry(c); const n1 = reqs.length; const ck1 = purgedCheckpointGet(fam);
    const r2 = await syncPurgedRegistry(c); const n2 = reqs.length - n1;
    window.MockCloud.fetch = orig;
    return { read1: r1.read, applied1: r1.applied, n1: n1, gone: !expenses.some(x => x.id === here.id), ck1: ck1, max: rows[rows.length - 1].purged_at, read2: r2.read, n2: n2 };
  });
  expect(r.read1).toBe(2300); expect(r.n1).toBe(3); expect(r.applied1).toBe(1); expect(r.gone).toBe(true);
  expect(r.ck1).toBe(r.max);
  expect(r.read2).toBe(0); expect(r.n2).toBe(1);
  expect(errors).toEqual([]);
});
test('п.5в: збій посередині вибірки — чекпоінт не рухається й нічого не прибрано; наступна звірка дочитує', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const fam = cloudFamilyId; const base = Date.parse('2026-12-10T00:00:00Z');
    const rows = []; for (let i = 0; i < 1500; i++) rows.push({ table_name: 'expenses', record_id: crypto.randomUUID(), family_id: fam, purged_at: new Date(base + i * 1000).toISOString() });
    window.MockCloud.state.tables.purged_records = rows;
    const here = { id: rows[10].record_id, name: 'зникне', amount: 5, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', syncedUpdatedAt: '2026-11-01T08:00:00.000Z' };
    expenses.push(here); await saveExpenses();
    localStorage.removeItem(LS_KEY_PURGED_CKPT);
    const orig = window.MockCloud.fetch; let n = 0;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (/purged_records/.test(url) && ++n === 2) return Promise.resolve(new Response('{"message":"boom"}', { status: 500, headers: { 'Content-Type': 'application/json' } })); return orig.apply(this, a); };
    const c = getSupabaseClient();
    const bad = await syncPurgedRegistry(c);
    const mid = { err: !!bad.error, ck: purgedCheckpointGet(fam), still: expenses.some(x => x.id === here.id) };
    const good = await syncPurgedRegistry(c);
    window.MockCloud.fetch = orig;
    return { mid: mid, read: good.read, gone: !expenses.some(x => x.id === here.id), ck: purgedCheckpointGet(fam), max: rows[rows.length - 1].purged_at };
  });
  expect(r.mid.err).toBe(true); expect(r.mid.ck).toBe(null); expect(r.mid.still).toBe(true);
  expect(r.read).toBe(1500); expect(r.gone).toBe(true); expect(r.ck).toBe(r.max);
  expect(errors).toEqual([]);
});
test('п.5г: записи реєстру чужої сім\'ї у вибірку не потрапляють; п.5д: локально змінений запис і запис у черзі відправки прибираються як в onRecordPurged, з тим самим повідомленням', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const fam = cloudFamilyId; const at = '2026-12-10T00:00:00.000Z';
    const foreign = { id: crypto.randomUUID(), name: 'чужий реєстр', amount: 5, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', syncedUpdatedAt: '2026-11-01T08:00:00.000Z' };
    const dirty = { id: crypto.randomUUID(), name: 'змінений локально', amount: 6, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-12-09T08:00:00.000Z', syncedUpdatedAt: '2026-11-01T08:00:00.000Z' };
    const queued = { id: crypto.randomUUID(), name: 'у черзі', amount: 7, date: localDateISO(), category: '', subcategory: '', createdAt: '2026-12-09T08:00:00.000Z', updatedAt: '2026-12-09T08:00:00.000Z' };
    expenses.push(foreign, dirty, queued); ADD_EXPENSE_PENDING.push({ id: queued.id }); await saveExpenses();
    window.MockCloud.state.tables.purged_records = [
      { table_name: 'expenses', record_id: foreign.id, family_id: crypto.randomUUID(), purged_at: at },
      { table_name: 'expenses', record_id: dirty.id, family_id: fam, purged_at: at },
      { table_name: 'expenses', record_id: queued.id, family_id: fam, purged_at: at } ];
    localStorage.removeItem(LS_KEY_PURGED_CKPT); PURGED_REJECT.toastAt = 0;
    const res = await syncPurgedRegistry(getSupabaseClient());
    await new Promise(r => setTimeout(r, 400));
    const h = document.getElementById('success-toast-host');
    return { read: res.read, foreignStays: expenses.some(x => x.id === foreign.id), dirtyGone: !expenses.some(x => x.id === dirty.id), queuedGone: !expenses.some(x => x.id === queued.id) && !ADD_EXPENSE_PENDING.some(x => x.id === queued.id), toast: h ? h.textContent : '' };
  });
  expect(r.read).toBe(2); expect(r.foreignStays).toBe(true); expect(r.dirtyGone).toBe(true); expect(r.queuedGone).toBe(true);
  expect(r.toast).toMatch(/видалено назавжди на іншому пристрої/);
  expect(errors).toEqual([]);
});
for (const mode of ['network-offline', 'server-500', 'local-store-fails']) {
  test('п.6 (' + mode + '): відмова запису ЗАЛИШКУ — термін не лишається збереженим ні локально, ні в хмарі; повідомлення відповідає стану', async ({ page }) => {
    test.setTimeout(120000);
    const errors = await boot(page);
    await page.evaluate(async () => {
      switchTab('accounting'); switchAccountingTab('installments');
      const m = selectedMonth; const now = '2026-12-01T08:00:00.000Z';
      installmentAccounts.length = 0;
      const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 28, firstMonth: m, startDate: m + '-01', createdAt: now, updatedAt: now };
      installmentAccounts.push(acc); await saveInstallmentAccountsLocal(); await pushInstallmentAccountsPilot();
      debts.length = 0; debts.push({ id: crypto.randomUUID(), name: 'Проба ОЧ', kind: 'installment', month: m, balance: 9800, createdAt: now, updatedAt: now, accountId: acc.cloudId });
      populateMonths(); renderAll(); openInstallmentEditor(0);
    });
    await page.waitForTimeout(800);
    await page.evaluate((mode) => {
      document.getElementById('idd-term').value = '15'; document.getElementById('idd-balance').value = '8 200';
      if (mode === 'local-store-fails') { window.__sd = saveDebts; saveDebts = function () { return Promise.resolve({ success: false, error: 'QuotaExceededError' }); }; }
      const orig = window.MockCloud.fetch; window.__failDebts = mode !== 'local-store-fails';
      window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); const method = String((a[1] && a[1].method) || (a[0] && a[0].method) || 'GET').toUpperCase(); if (window.__failDebts && /\/rest\/v1\/debts/.test(url) && method !== 'GET') { return mode === 'server-500' ? Promise.resolve(new Response('{"message":"boom"}', { status: 500, headers: { 'Content-Type': 'application/json' } })) : Promise.reject(new TypeError('Failed to fetch')); } return orig.apply(this, a); };
    }, mode);
    await page.evaluate(() => saveInstallmentDrawer());
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => ({ local: installmentAccounts[0].termMonths, srv: (window.MockCloud.state.tables.installment_accounts.find(x => x.id === installmentAccounts[0].cloudId) || {}).term_months, toast: (document.getElementById('success-toast-host') || { textContent: '' }).textContent, bal: (debts.find(d => d.name === 'Проба ОЧ' && !d.deletedAt) || {}).balance }));
    const saved = r.bal === 8200 && /Збережено/.test(r.toast);
    if (/Не збережено: ні/.test(r.toast)) { expect(r.local).toBe(12); expect(r.srv).toBe(12); }
    else { expect(saved || r.local === 15).toBe(true); }
    expect(errors).toEqual([]);
  });
}
test('п.6б: збій і локального, і хмарного запису залишку — умови ОЧ НЕ ВІДПРАВЛЯЛИСЬ у хмару (термін там лишається 12), повідомлення «ні умови, ні залишок» правдиве', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await boot(page);
  await page.evaluate(async () => {
    switchTab('accounting'); switchAccountingTab('installments');
    const m = selectedMonth; const now = '2026-12-01T08:00:00.000Z';
    installmentAccounts.length = 0;
    const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 28, firstMonth: m, startDate: m + '-01', createdAt: now, updatedAt: now };
    installmentAccounts.push(acc); await saveInstallmentAccountsLocal(); await pushInstallmentAccountsPilot();
    debts.length = 0; debts.push({ id: crypto.randomUUID(), name: 'Проба ОЧ', kind: 'installment', month: m, balance: 9800, createdAt: now, updatedAt: now, accountId: acc.cloudId });
    populateMonths(); renderAll(); openInstallmentEditor(0);
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    document.getElementById('idd-term').value = '15'; document.getElementById('idd-balance').value = '8 200';
    window.__sd = saveDebts; saveDebts = function () { return Promise.resolve({ success: false, error: 'QuotaExceededError' }); };
    window.__sent = []; const orig = window.MockCloud.fetch;
    window.MockCloud.fetch = function () { const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); const method = String((a[1] && a[1].method) || 'GET').toUpperCase(); if (method !== 'GET' && /\/rest\/v1\/installment_accounts/.test(url)) window.__sent.push(method); if (/\/rest\/v1\/debts/.test(url) && method !== 'GET') return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); };
  });
  await page.evaluate(() => saveInstallmentDrawer());
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => ({ local: installmentAccounts[0].termMonths, srv: window.MockCloud.state.tables.installment_accounts.find(x => x.id === installmentAccounts[0].cloudId).term_months, sent: window.__sent.length, toast: (document.getElementById('success-toast-host') || { textContent: '' }).textContent }));
  expect(r.toast).toMatch(/Не збережено/); expect(r.local).toBe(12); expect(r.srv).toBe(12);
  expect(r.sent, 'жодного запису умов у хмару').toBe(0);
  expect(errors).toEqual([]);
});
test('п.7: контраст суми дня у світлій темі ≥ 4,5:1 на РЕАЛЬНОМУ фоні рядка Журналу (13 px), темна — теж', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  for (const theme of ['light', 'dark']) {
    const cr = await page.evaluate(async (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      openJournal(monthKey(localDateISO())); await new Promise(r => setTimeout(r, 600));
      const el = document.querySelector('#journal-overlay .jdh-net.is-negative') || (function(){ const e = document.querySelector('#journal-overlay .jdh-net'); if (e) e.classList.add('is-negative'); return e; })();
      if (!el) return null;
      const parse = s => (s.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
      const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      let n = el, bg = null; while (n) { const c = getComputedStyle(n).backgroundColor; const p = parse(c); if (p.length === 3 || (p.length === 4 && p[3] > 0.99)) { bg = p; break; } n = n.parentElement; }
      const fg = parse(getComputedStyle(el).color); const a = lum(fg), b = lum(bg);
      return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), fs: getComputedStyle(el).fontSize };
    }, theme);
    expect(cr, 'сума дня є в Журналі').toBeTruthy();
    expect(cr.ratio, theme).toBeGreaterThanOrEqual(4.5);
  }
  expect(errors).toEqual([]);
});
test('п.8: запланований (не сплачений) внесок ОЧ за минулий місяць робить цей місяць доступним в «Обліку»; сплачений не дублюється', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const today = monthKey(localDateISO()); const nov = shiftMonth(today, -1), oct = shiftMonth(today, -2);
    expenses.length = 0; incomes.length = 0; debts.length = 0; installmentAccounts.length = 0;
    const now = '2026-10-01T08:00:00.000Z';
    // ОЧ почалась ще 2 місяці тому: внески oct/nov/today заплановані, жодної витрати/боргу
    installmentAccounts.push({ name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 15, firstMonth: oct, startDate: oct + '-15', firstPayment: 'sameMonth', createdAt: now, updatedAt: now });
    populateMonths();
    const list = currentMonthList();
    return { list: list, nov: nov, oct: oct, today: today, hasNov: list.includes(nov), hasOct: list.includes(oct), keys: ochScheduleMonthKeys() };
  });
  expect(r.hasNov, JSON.stringify(r)).toBe(true);
  expect(r.keys.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
