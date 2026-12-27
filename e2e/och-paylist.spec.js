// OCH-PAYLIST (Rev 2.32.819): «Платежі → Чекає внесення» — усі пропущені, один рядок на ОЧ. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test('819 один рядок на ОЧ; «Внести» — найстаріший і назад у «Платежі»; дотик до рядка — шторка зі стосом; «Підтвердити» з Monobank', async ({ page }) => {
  test.setTimeout(90000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; bankAccounts.length = 0;
    const acc = (name, cloudId, first, pay) => ({ name, cloudId, initialAmount: pay * 12, termMonths: 12, payment: pay, dueDay: 10, payMode: 'auto', firstMonth: first, startDate: first + '-01', createdAt: now, updatedAt: now });
    installmentAccounts.push(acc('Тест ноутбук', 'c1', '2026-05', 1000), acc('Тест меблі', 'c2', '2026-11', 500));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); openPaymentsScreen();
  });
  const screen = page.locator('#payments-screen'), items = screen.locator('.pl-wait-item');
  await expect(items).toHaveCount(2);
  await expect(screen.locator('.pl-wait-title')).toHaveText(/Чекає внесення · 10 · 9\s000 ₴/);
  await expect(items.first().locator('.pl-wait-sub')).toHaveText(/Платіж 10 тра · 1\s000 ₴ і\sще\s7/);
  await screen.screenshot({ path: 'docs/ui/och-paylist/payments-dark-390.png' });
  await items.first().locator('.pl-wait-btn').click();
  await expect(page.locator('#f-amount')).toHaveValue(/1\s000/);
  await page.evaluate(() => { document.activeElement.blur(); return addExpense(); });
  await expect(screen).toBeVisible();
  await expect(items.first().locator('.pl-wait-sub')).toHaveText(/Платіж 10 чер · 1\s000 ₴ і\sще\s6/);
  await expect(page.locator('#installment-drawer')).not.toHaveClass(/open/);
  await items.first().locator('.pl-wait-text').click();
  await expect(page.locator('#installment-drawer')).toHaveClass(/open/);
  await expect(page.locator('#idd-stack .ids-lbl')).toHaveText('Не внесено · 7');
  await page.waitForTimeout(400);
  await page.evaluate(() => closeInstallmentEditor());
  await expect(screen).toBeVisible();
  // банк уже списав найстаріший — «Підтвердити» й назад у «Платежі»
  await page.evaluate(async () => {
    const st = MockCloud.state, uid = st.users[0].id, now = new Date().toISOString();
    st.tables.mono_connections = [{ id: 'mc1', user_id: uid, status: 'active', connected_at: '2026-01-01T00:00:00Z', backfill_done: true, auto_add: false }];
    st.tables.mono_accounts = [{ id: 'ma1', mono_account_id: 'a1', masked_pan: '537541******0000', account_type: 'black', currency_code: 980, is_jar: false, tracked: true }];
    st.tables.mono_inbox = [{ id: 'op1', user_id: uid, mono_account_id: 'a1', tx_time: '2026-06-10T10:00:00Z', description: 'Щомісячний платіж тест', amount_minor: 100000, amount_uah: 1000, status: 'new', hold: false, suggested_installment_id: 'c1', suggested_category: CATEGORIES.find(c => c.active).name, expense_id: null, notified_at: now, refund_suggest: null }];
    st.rpcResults = { mono_accept: function(body){ st.tables.mono_inbox[0].status = 'added'; expenses.unshift({ id: 'm1', name: 'Платіж Mono', amount: 1000, date: '2026-06-10', category: body.p_category, subcategory: '', linkedInstallment: 'Тест ноутбук', linkedInstallmentId: 'c1', createdAt: now, updatedAt: now }); return null; } };
    await monoLoadConnection(); closePaymentsScreen(); openPaymentsScreen();
  });
  await expect(items.first().locator('.pl-wait-btn')).toHaveText('Підтвердити');
  await items.first().locator('.pl-wait-btn').click();
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/);
  await page.waitForTimeout(500);
  await page.locator('#mono-detail-actions').getByRole('button', { name: 'Додати' }).click(); // справжній дотик: картка лежить поверх «Платежів»
  await expect(screen).toBeVisible();
  await expect(items.first().locator('.pl-wait-sub')).toHaveText(/Платіж 10 лип · 1\s000 ₴ і\sще\s5/);
  await expect(page.locator('#installment-drawer')).not.toHaveClass(/open/);
  expect(errors).toEqual([]);
});
