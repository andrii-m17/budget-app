// OCH-MONO (Rev 2.32.818): банк уже списав платіж ОЧ — підтвердження з Monobank і захист від дубля. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test('818 «Підтвердити» з Monobank; «Це він» і «Додати ще один»; «Додати всі» пропускає внесене', async ({ page }) => {
  test.setTimeout(90000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const st = MockCloud.state, uid = st.users[0].id, now = new Date().toISOString();
    st.tables.mono_connections = [{ id: 'mc1', user_id: uid, status: 'active', connected_at: '2026-01-01T00:00:00Z', backfill_done: true, auto_add: false }];
    st.tables.mono_accounts = [{ id: 'ma1', mono_account_id: 'a1', masked_pan: '537541******0000', account_type: 'black', currency_code: 980, is_jar: false, tracked: true }];
    const op = (id, date) => ({ id, user_id: uid, mono_account_id: 'a1', tx_time: date + 'T10:00:00Z', description: 'Щомісячний платіж тест', amount_minor: 100000, amount_uah: 1000, status: 'new', hold: false, suggested_installment_id: 'c1', suggested_category: null, expense_id: null, notified_at: now, refund_suggest: null });
    st.tables.mono_inbox = [op('op1', '2026-11-11')];
    st.rpcResults = { mono_accept: function(body){ const o = st.tables.mono_inbox.find(x => x.id === body.p_inbox_id); if(o) o.status = 'added';
      expenses.unshift({ id: 'm-' + body.p_inbox_id, name: 'Платіж Mono', amount: 1000, date: o.tx_time.slice(0, 10), category: body.p_category, subcategory: '', linkedInstallment: 'Тест ОЧ', linkedInstallmentId: body.p_installment_id, createdAt: now, updatedAt: now }); return null; } };
    window.__seedOp = (id, date) => { const o = op(id, date); o.suggested_category = CATEGORIES.find(c => c.active).name; st.tables.mono_inbox.push(o); monoInbox.rows = [o]; };
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Тест ОЧ', cloudId: 'c1', initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-11', startDate: '2026-11-01', createdAt: now, updatedAt: now });
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
    await monoLoadConnection(); // банк «підключений» (у справжньому застосунку читається на старті)
    openInstallmentEditor(0);
  });
  const calls = (n) => page.evaluate((n) => MockCloud.state.log.filter(l => l.kind === 'rpc' && l.name === n).length, n);
  const stack = page.locator('#idd-stack');
  await expect(stack.locator('.ids-meta')).toHaveText(/1\s000 ₴ · Monobank/);
  await expect(stack.locator('.ids-pay')).toHaveText('Підтвердити');
  await expect(stack.locator('.ids-row').first()).toContainText('Monobank');
  await stack.locator('.ids-pay').click();
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/);
  await expect(page.locator('#fldmono5')).toHaveValue('c1');
  await page.waitForTimeout(500);
  await page.evaluate(() => monoDetailAdd());
  await expect(page.locator('#installment-drawer')).toHaveClass(/open/);
  await expect(page.getByText('10 листопада внесено')).toBeVisible();
  await expect(stack.locator('.ids-lbl')).toHaveText('Не внесено');
  expect(await calls('mono_accept')).toBe(1);
  await page.evaluate(() => closeInstallmentEditor()); await page.waitForTimeout(500);
  // дубль: листопад уже внесено 11.11, приходить ще одна операція того ж внеску
  const dup = async () => { await page.evaluate(() => { openMonoDetail('op2'); }); await page.waitForTimeout(400); await page.evaluate(() => monoDetailAdd()); await expect(page.locator('#app-modal')).toContainText('Цей платіж уже внесено 11 листопада. Це він?'); };
  await page.evaluate(() => window.__seedOp('op2', '2026-11-10'));
  await dup();
  await page.locator('#app-modal').getByRole('button', { name: 'Це він' }).click();
  await expect.poll(() => calls('mono_ignore')).toBe(1); expect(await calls('mono_accept')).toBe(1);
  await page.waitForTimeout(600);
  await page.evaluate(() => { monoInbox.rows = [MockCloud.state.tables.mono_inbox.find(o => o.id === 'op2')]; });
  await dup();
  await page.locator('#app-modal').getByRole('button', { name: 'Додати ще один' }).click();
  await expect.poll(() => calls('mono_accept')).toBe(2);
  await page.waitForTimeout(600);
  // «Додати всі»
  await page.evaluate(async () => { window.__seedOp('op3', '2026-11-09'); await runMonoAddAll(); });
  await expect(page.getByText('Пропущено 1', { exact: true })).toBeVisible(); await expect(page.getByText('уже внесено', { exact: true })).toBeVisible(); // тост ділить текст по «: »
  expect(await calls('mono_accept')).toBe(2);
  // операція поза «Вхідними»: вибір «Без ОЧ» у картці враховується
  expect(await page.evaluate(() => { ochMonoOps = [{ id: 'x1', status: 'new', tx_time: '2026-08-10T10:00:00Z', description: 'Щомісячний платіж', amount_uah: 1000, suggested_installment_id: 'c1' }]; monoInbox.rows = [];
    openMonoDetail('x1'); document.getElementById('fldmono5').value = ''; onMonoDetailInstChange(); const v = monoEffectiveInstId(ochMonoOps[0], monoInbox.instPick, installmentAccounts); closeMonoDetail(); return v; })).toBe(null);
  expect(errors).toEqual([]);
});
