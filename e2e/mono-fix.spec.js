// MONO-FIX (Rev 2.32.690–697): повернення/Кошик, запізнілі відповіді, однакові покупки, «Додати всі», «Все вірно», невдала зміна категорії, «Сімейний баланс» без доходу. Лише мок; суми й назви вигадані.
const { test, expect } = require('@playwright/test');

async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && typeof openMonoInbox === 'function');
  await page.waitForTimeout(800);
}
const seed = (page, o) => page.evaluate((o) => {
  const st = MockCloud.state, uid = st.users[0].id, t = (d, h, m) => new Date(2026, 10, d, h, m).toISOString(), now = new Date().toISOString();
  st.tables.mono_connections = [{ id: 'mc1', user_id: uid, status: 'active', connected_at: t(1, 9, 0), backfill_done: true, auto_add: false }];
  st.tables.mono_accounts = [{ id: 'ma1', mono_account_id: 'a1', masked_pan: '537541******0000', account_type: 'black', currency_code: 980, is_jar: false, tracked: true }];
  const base = { user_id: uid, mono_account_id: 'a1', hold: false, skip_reason: null, expense_id: null, notified_at: now, refund_suggest: null, refund_of: null, refund_auto: false, refund_deleted: false, auto_added: false, reviewed_at: null, suggestions: null, decided_at: null, refunded_minor: 0, suggested_category: null };
  const row = (id, extra) => Object.assign({}, base, { id, tx_time: t(5, 14, 32), description: 'Тест ' + id, amount_minor: 85000, amount_uah: 850, status: 'new' }, extra);
  st.tables.mono_inbox = [];
  (o.rows || []).forEach((r) => st.tables.mono_inbox.push(row(r.id, r)));
  if (o.autos) for (let i = 0; i < o.autos; i++) st.tables.mono_inbox.push(row('au' + i, { status: 'added', auto_added: true, decided_at: now, suggested_category: 'Транспорт', tx_time: new Date(Date.now() - i * 1000).toISOString() }));
}, o || {});
const openInbox = async (page, tab) => { await page.evaluate((t) => openMonoInbox({ tab: t || 'new' }), tab); await page.waitForTimeout(900); };
const bodies = (page, name) => page.evaluate((n) => MockCloud.state.log.filter(l => l.kind === 'rpc-body' && l.name === n).map(l => l.body), name);
// затримує відповіді на запити, чий URL відповідає виразу (лише перший такий запит)
const delayFirst = (page, re, ms) => page.evaluate(([re, ms]) => { const orig = window.MockCloud.fetch, rx = new RegExp(re); let used = false; window.MockCloud.fetch = function () { const a = arguments, url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (!used && rx.test(url)) { used = true; return new Promise((r) => setTimeout(r, ms)).then(() => orig.apply(this, a)); } return orig.apply(this, a); }; }, [re, ms]);

const trashExpense = (page) => page.evaluate(() => {
  const now = new Date().toISOString(), del = new Date(Date.now() - 3600000).toISOString();
  const rec = { id: crypto.randomUUID(), name: 'Покупка', amount: 1200, date: selectedMonth + '-05', category: 'Транспорт', subcategory: '', source: 'mono', externalId: 'x1', createdAt: now, updatedAt: del, deletedAt: del };
  expenses.push(rec);
  MockCloud.state.tables.mono_inbox.push({ id: 'r9', user_id: MockCloud.state.users[0].id, expense_id: rec.id, status: 'refunded', refund_deleted: window.__full !== false, amount_minor: 120000 });
  return { id: rec.id, key: buildTrashItems(trashStateNow()).find((i) => i.id === rec.id).key };
});
test('П1: повністю повернену покупку не відновити; без повернення відновлюється; офлайн — блок', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await seed(page);
  const a = await trashExpense(page);
  await page.evaluate((k) => restoreTrashItem(k), a.key);
  await expect(page.getByText('Банк повернув повну суму. Цю покупку не відновити.')).toBeVisible();
  expect(await page.evaluate((id) => !!expenses.find((e) => e.id === id).deletedAt, a.id)).toBe(true);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { MockCloud.state.tables.mono_inbox = []; });
  await page.evaluate(() => { window.__full = false; });
  const b = await trashExpense(page);
  await page.evaluate((k) => restoreTrashItem(k), b.key);
  expect(await page.evaluate((id) => !!expenses.find((e) => e.id === id).deletedAt, b.id)).toBe(false);
  await page.waitForTimeout(1500);
  const c = await trashExpense(page);
  await page.evaluate(() => { const orig = window.MockCloud.fetch; window.MockCloud.fetch = function () { const a = arguments, url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if (/\/rest\/v1\/mono_inbox/.test(url)) return Promise.reject(new TypeError('Failed to fetch')); return orig.apply(this, a); }; });
  await page.evaluate((k) => restoreTrashItem(k), c.key);
  await expect(page.getByText('Немає зв\'язку. Спробуйте пізніше.')).toBeVisible();
  expect(await page.evaluate((id) => !!expenses.find((e) => e.id === id).deletedAt, c.id)).toBe(true);
});

test('П2а: запізніла відповідь пошуку покупок не підміняє список нової шторки', async ({ page }) => {
  await boot(page);
  const refund = (id) => ({ id, status: 'skipped', skip_reason: 'income_or_refund', refund_suggest: 'zz', amount_minor: 20000, amount_uah: 200 });
  await seed(page, { rows: [refund('rA'), refund('rB')] }); await openInbox(page, 'new');
  await page.evaluate(() => { MockCloud.state.rpcResults = { mono_refund_options: (b) => [{ charge_inbox_id: null, expense_id: 'e1', tx_date: '2026-11-05', amount: 850, note: 'Для ' + b.p_inbox_id, status: 'added', suggested: false }] }; });
  await delayFirst(page, 'rpc/mono_refund_options', 1200);
  await page.evaluate(() => { openMonoDetail('rA'); monoRefundStart(); openMonoDetail('rB'); monoRefundStart(); });
  await page.waitForTimeout(2200);
  await expect(page.locator('#mono-detail-refund')).toContainText('Для rB');
  await expect(page.locator('#mono-detail-refund')).not.toContainText('Для rA');
});
test('П2б: запізніла відповідь іншої вкладки не підміняє «Нові»', async ({ page }) => {
  await boot(page); await seed(page, { rows: [{ id: 'n1', status: 'new' }, { id: 'ad1', status: 'added' }] }); await openInbox(page, 'new');
  await delayFirst(page, 'mono_inbox\\?.*status=eq\\.added', 1200);
  await page.evaluate(async () => { monoInbox.tab = 'added'; loadMonoInbox().then(renderMonoInbox); await new Promise((r) => setTimeout(r, 300)); monoInbox.tab = 'new'; loadMonoInbox().then(renderMonoInbox); });
  await page.waitForTimeout(2200);
  expect(await page.evaluate(() => monoInbox.rows.map((r) => r.id))).toEqual(['n1']);
});

test('П3: дві однакові покупки розрізняються часом і карткою', async ({ page }) => {
  await boot(page);
  await seed(page, { rows: [{ id: 'rr', refund_suggest: 'zz', status: 'skipped', skip_reason: 'income_or_refund', amount_minor: 20000, amount_uah: 200 }, { id: 'c1', tx_time: new Date(2026, 10, 5, 14, 32).toISOString(), status: 'added', expense_id: 'e1', amount_minor: -85000 }, { id: 'c2', tx_time: new Date(2026, 10, 5, 19, 7).toISOString(), status: 'added', expense_id: 'e2', amount_minor: -85000 }] });
  await openInbox(page, 'new');
  await page.evaluate(() => { MockCloud.state.rpcResults = { mono_refund_options: () => ['c1', 'c2'].map((id, i) => ({ charge_inbox_id: id, expense_id: 'e' + (i + 1), tx_date: '2026-11-05', amount: 850, note: 'Тест Ринок', status: 'added', suggested: false })) }; openMonoDetail('rr'); return monoRefundStart(); });
  await expect(page.locator('#mono-detail-refund button.mono-row')).toHaveCount(2);
  const txt = await page.locator('#mono-detail-refund button.mono-row').allInnerTexts();
  expect(txt[0]).toContain('5 лис · 14:32 · ••0000'); expect(txt[1]).toContain('5 лис · 19:07 · ••0000'); expect(txt[0]).toContain('Тест Ринок');
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'e2e-results/mono-fix-p3.png' });
  await page.locator('#mono-detail-refund button.mono-row').first().click();
  await expect(page.locator('#app-modal-text')).toContainText('5 лис · 14:32 · ••0000');
});

test('П4: «Додати всі» додає лише зафіксовані при відкритті діалогу', async ({ page }) => {
  await boot(page);
  const one = (id) => ({ id, status: 'new', suggested_category: 'Транспорт', suggestions: [{ c: 'Транспорт', s: '' }] });
  await seed(page, { rows: [one('n1'), one('n2')] }); await openInbox(page, 'new');
  await page.evaluate(() => confirmMonoAddAll());
  await page.evaluate(() => { const r = Object.assign({}, monoInbox.rows[0], { id: 'n3', description: 'Тест n3' }); monoInbox.rows.push(r); MockCloud.state.tables.mono_inbox.push(r); });
  await page.locator('#app-modal-confirm-btn').click();
  await expect.poll(async () => (await bodies(page, 'mono_accept')).map((b) => b.p_inbox_id).sort()).toEqual(['n1', 'n2']);
});

test('П5: «Все вірно» позначає лише показані, решта лишається', async ({ page }) => {
  await boot(page); await seed(page, { autos: 101 }); await openInbox(page, 'new');
  await page.locator('.mono-auto-ok').click();
  await expect.poll(async () => { const b = await bodies(page, 'mono_auto_review'); return b.length ? (b[0].p_ids || []).length : -1; }).toBe(100);
  await expect(page.getByText('Перевірено 100. Ще 1 — у наступному огляді.')).toBeVisible();
});

test('П7: невдала зміна категорії лишає шторку відкритою', async ({ page }) => {
  await boot(page); await seed(page, { autos: 2 }); await openInbox(page, 'new');
  await page.evaluate(() => { MockCloud.state.rpcResults = { mono_recategorize: { error: { code: 'XX000', message: 'boom' }, status: 500 } }; openMonoDetail('au0'); });
  await page.evaluate(() => { const s = document.getElementById('fldmono2'); s.value = s.options[1].value; return monoDetailRecategorize(); });
  await page.waitForTimeout(700);
  await expect(page.locator('#mono-detail-drawer.open')).toHaveCount(1);
});

test('П8: без доходу — посилання й «—»; з доходом обидва зникають', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { incomes.forEach((i) => { if (String(i.date).slice(0, 7) === selectedMonth) i.deletedAt = new Date().toISOString(); }); renderAll(); switchTab('analytics'); });
  await page.waitForTimeout(900);
  await expect(page.locator('#bal-add-income')).toHaveText('Внесіть дохід, щоб бачити залишок →');
  await expect(page.locator('#bal-c-inc-v')).toHaveText('—');
  await expect(page.locator('#bal-c-exp-v')).toHaveText(/\d/);
  await page.screenshot({ path: 'e2e-results/mono-fix-p8.png' });
  await page.locator('#bal-add-income').click();
  await page.waitForTimeout(700);
  await expect(page.locator('#acct-tab-btn-data.active')).toBeVisible();
  await page.evaluate(() => { incomes.push({ id: crypto.randomUUID(), date: selectedMonth + '-02', amount: 5000, source: 'Тест', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); renderAll(); switchTab('analytics'); });
  await page.waitForTimeout(900);
  await expect(page.locator('#bal-add-income')).toHaveCount(0);
  await expect(page.locator('#bal-c-inc-v')).not.toHaveText('—');
});
