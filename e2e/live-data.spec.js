// LIVE-DATA (Rev 2.32.830–833): живі дані на відкритих екранах. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; hiddenFrom = {};
    window.__acc = (name, cloudId, o) => Object.assign({ name, cloudId, initialAmount: 3000, termMonths: 3, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-10', startDate: '2026-10-01', createdAt: now, updatedAt: now }, o || {});
    window.__exp = (id, date, amount, acc, o) => Object.assign({ id, name: 'Платіж', amount, date, category: CATEGORIES.find(c => c.active).name, subcategory: '', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId, createdAt: now, updatedAt: now }, o || {});
    window.__rec = (acc, month, balance) => ({ id: 'd-' + acc.cloudId + month, kind: 'installment', name: acc.name, accountId: acc.cloudId, month, balance, monthlyPayment: 1000, createdAt: now, updatedAt: now });
  });
  return errors;
}
const txt = (page, id) => page.locator('#' + id).evaluate(e => e.textContent.replace(/\s/g, ' '));

test('830 закрита ОЧ (залишок 5 ₴) не в сумі, відсотку й кількості; пропущені — «Не внесено», а не «Усі сплачено»', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const a = __acc('Тест закрита', 'c1', { initialAmount: 3005, startDate: '2026-08-01', firstMonth: '2026-08' });
    const b = __acc('Тест чинна', 'c2', { initialAmount: 12000, termMonths: 12, startDate: '2026-10-01' });
    installmentAccounts.push(a, b);
    ['2026-09', '2026-10', '2026-11'].forEach(m => expenses.push(__exp('e' + m, m + '-10', 1000, a)));
    debts.push(__rec(a, '2026-11', 1005), __rec(b, '2026-11', 9000));
    populateMonths(); selectedMonth = '2026-11'; renderAll(); switchTab('analytics');
  });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toBe('залишок 9 000 ₴');
  await page.evaluate(() => openInstSheet());
  const sheet = page.locator('#bal-sheet-inst-body');
  await expect(sheet).toContainText('1 активна');
  await expect(sheet).not.toContainText('Тест закрита');
  // залишків немає взагалі, а платежі пропущені
  await page.evaluate(() => { closeInstSheet(); debts.length = 0; expenses.length = 0; installmentAccounts.splice(0, 1); selectedMonth = '2026-12'; renderAll(); });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toMatch(/^Не внесено \d+ плат[іе]ж/);
  expect(errors).toEqual([]);
});

test('830 місяць оформлення з першим платежем наступного — «Внесків ще немає»', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    installmentAccounts.push(__acc('Тест новий', 'c3', { startDate: '2026-12-05', firstMonth: '2026-12', firstPayment: 'next_month' }));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('analytics');
  });
  await expect.poll(() => txt(page, 'bal-inst-cap')).toBe('Внесків ще немає');
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); });
  await expect(page.locator('#installment-summary-pay')).toHaveText('Внесків ще немає');
  expect(errors).toEqual([]);
});

async function editSetup(page){
  await page.evaluate(() => {
    const a = __acc('Тест ноутбук', 'c1', { initialAmount: 12000, termMonths: 12 });
    const b = __acc('Тест телефон', 'c2', { initialAmount: 12000, termMonths: 12 });
    installmentAccounts.push(a, b);
    expenses.push(__exp('lx1', '2026-12-05', 1000, b));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('journal');
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => startEditRecord('expense', 'lx1'));
  await page.waitForTimeout(400);
}
const link = page => page.evaluate(() => { const e = expenses.find(x => x.id === 'lx1'); return [e.linkedInstallment, e.linkedInstallmentId, e.amount]; });
const setAmount = (page, v) => page.evaluate(v => { const f = document.getElementById('edit-amount-lx1'); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); }, v);

test('831 поле вибору ОЧ тримає id: перейменування під час правки не знімає прив\'язку', async ({ page }) => {
  const errors = await boot(page);
  await editSetup(page);
  const sel = page.locator('#edit-installment-lx1');
  await expect(sel).toHaveValue('c2');
  await setAmount(page, '900');
  // інший телефон перейменував ОЧ; список перемальовано
  await page.evaluate(() => { installmentAccounts[1].name = 'Тест новий телефон'; renderRecords(); renderJournalView(); });
  await expect(sel).toHaveValue('c2');
  await page.evaluate(() => saveRecordEdit('lx1'));
  await expect.poll(() => link(page)).toEqual(['Тест новий телефон', 'c2', 900]);
  expect(errors).toEqual([]);
});

test('831 ОЧ видалено під час правки: сказано про це, прив\'язку мовчки не знято', async ({ page }) => {
  const errors = await boot(page);
  await editSetup(page);
  await setAmount(page, '900');
  await page.evaluate(() => { installmentAccounts.splice(1, 1); renderRecords(); renderJournalView(); });
  await expect(page.locator('#edit-installment-lx1')).toHaveValue('c2');
  await page.evaluate(() => saveRecordEdit('lx1'));
  await expect(page.getByText('ОЧ «Тест телефон» видалено')).toBeVisible();
  expect(await link(page)).toEqual(['Тест телефон', 'c2', 1000]);
  await page.evaluate(() => saveRecordEdit('lx1'));
  await expect.poll(() => link(page)).toEqual(['Тест телефон', 'c2', 900]);
  expect(errors).toEqual([]);
});

test('831 «Закриті ОЧ»: розгортання й підрахунок за id (однакові назви)', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    const a = __acc('Тест двійник', 'c1', { startDate: '2026-08-01', firstMonth: '2026-08' });
    const b = __acc('Тест двійник', 'c2', { startDate: '2026-08-01', firstMonth: '2026-08', initialAmount: 2000, termMonths: 2 });
    installmentAccounts.push(a, b);
    ['2026-09', '2026-10', '2026-11'].forEach(m => expenses.push(__exp('a' + m, m + '-10', 1000, a)));
    ['2026-09', '2026-10'].forEach(m => expenses.push(__exp('b' + m, m + '-10', 1000, b)));
    expenses.push(__exp('old', '2026-09-11', 1, a, { linkedInstallmentId: undefined })); // старий чек без id — нічий із двох
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
  await page.locator('#och-closed-link').click();
  const screen = page.locator('#och-closed-screen');
  await screen.locator('.ochc-row').nth(0).click();
  await expect(screen.locator('.ochc-more')).toHaveCount(1);
  await expect(screen.locator('.ochc-more')).toContainText('Внесено платежів3');
  await screen.locator('.ochc-row').nth(1).click();
  await expect(screen.locator('.ochc-more')).toContainText('Внесено платежів2');
  expect(errors).toEqual([]);
});

async function monoSetup(page){
  await page.evaluate(async () => {
    const st = MockCloud.state, uid = st.users[0].id, now = new Date().toISOString();
    st.tables.mono_connections = [{ id: 'mc1', user_id: uid, status: 'active', connected_at: '2026-01-01T00:00:00Z', backfill_done: true, auto_add: false }];
    st.tables.mono_accounts = [{ id: 'ma1', mono_account_id: 'a1', masked_pan: '537541******0000', account_type: 'black', currency_code: 980, is_jar: false, tracked: true }];
    window.__op = (id, date, sum) => ({ id, user_id: uid, mono_account_id: 'a1', tx_time: date + 'T10:00:00Z', description: 'Щомісячний платіж тест', amount_minor: sum * 100, amount_uah: sum, status: 'new', hold: false, suggested_installment_id: 'c1', suggested_category: CATEGORIES.find(c => c.active).name, expense_id: null, notified_at: now, refund_suggest: null });
    window.__a = __acc('Тест ОЧ', 'c1', { initialAmount: 12000, termMonths: 12, startDate: '2026-11-01', firstMonth: '2026-11' });
    st.tables.mono_inbox = [__op('op1', '2026-11-11', 1000)];
    st.rpcResults = { mono_accept: function(body){ const o = st.tables.mono_inbox.find(x => x.id === body.p_inbox_id); if(o) o.status = 'added';
      expenses.unshift(__exp('m-' + body.p_inbox_id, o.tx_time.slice(0, 10), o.amount_uah, __a, { linkedInstallmentId: body.p_installment_id })); return null; } };
    installmentAccounts.push(__a);
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
    await monoLoadConnection();
  });
}
const rpcs = (page, n) => page.evaluate(n => MockCloud.state.log.filter(l => l.kind === 'rpc' && l.name === n).length, n);
async function openStack(page){
  await page.evaluate(() => openInstallmentEditor(0));
  await expect(page.locator('#idd-stack .ids-pay')).toHaveText('Підтвердити');
  await page.waitForTimeout(400);
}

test('832 «Це він»: витрату тим часом видалено — операцію не пропускаємо', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  await page.evaluate(() => { expenses.push(__exp('x1', '2026-11-10', 1000, __a)); monoInbox.rows = [MockCloud.state.tables.mono_inbox[0]]; openMonoDetail('op1'); });
  await page.waitForTimeout(400);
  await page.evaluate(() => monoDetailAdd());
  await expect(page.locator('#app-modal')).toContainText('Це він?');
  await page.evaluate(() => { expenses.find(e => e.id === 'x1').deletedAt = new Date().toISOString(); });
  await page.locator('#app-modal').getByRole('button', { name: 'Це він' }).click();
  await expect(page.getByText('Витрату змінено, перевірте ще раз')).toBeVisible();
  expect(await rpcs(page, 'mono_ignore')).toBe(0);
  expect(errors).toEqual([]);
});

test('832 «Додати всі»: перший запис не вдався — другу операцію тієї ж ОЧ не пропущено', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  const r = await page.evaluate(async () => {
    monoInbox.rows = [__op('op1', '2026-11-11', 1000), __op('op2', '2026-11-10', 1000)];
    const calls = []; let running = 0, parallel = 0;
    window.monoAcceptRow = async function(row){ calls.push(row.id); parallel = Math.max(parallel, ++running); await new Promise(f => setTimeout(f, 50)); running--; return calls.length === 1 ? { kind: 'network', toast: 'x' } : { kind: 'ok' }; };
    window.monoAfterChange = async function(){};
    await runMonoAddAll();
    return { calls, parallel };
  });
  expect(r).toEqual({ calls: ['op1', 'op2'], parallel: 1 });
  expect(errors).toEqual([]);
});

test('832 «Підтвердити»: незбережене в шторці — спершу питання; частковий внесок — тост за фактом; операція зникає зі стосу', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  await openStack(page);
  // свіжіший рядок операції на сервері: банк уточнив суму
  await page.evaluate(() => { Object.assign(MockCloud.state.tables.mono_inbox[0], { amount_uah: 600, amount_minor: 60000 }); const f = document.getElementById('idd-pay'); if(f){ f.value = '1100'; f.dispatchEvent(new Event('input', { bubbles: true })); } });
  await page.locator('#idd-stack .ids-pay').click();
  await expect(page.locator('#app-modal')).toContainText('Скасувати зміни?');
  await page.locator('#app-modal').getByRole('button', { name: 'Скасувати зміни' }).click();
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/);
  await expect(page.locator('#mono-detail-drawer')).toContainText('600');
  await page.waitForTimeout(500);
  await page.evaluate(() => monoDetailAdd());
  await expect(page.getByText('Внесено 600 ₴', { exact: true })).toBeVisible(); await expect(page.getByText('лишилось 400 ₴', { exact: true })).toBeVisible(); // тост ділить текст на заголовок і підпис
  expect(await page.evaluate(() => ochMonoOps.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('832 пізня відповідь і видалена ОЧ: екран не перемикається, витрата без прив\'язки не додається', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  await openStack(page);
  // відповідь банку приходить після закриття шторки
  await page.evaluate(() => { const real = window.ochMonoFresh; window.ochMonoFresh = async function(op){ await new Promise(f => setTimeout(f, 800)); return real(op); }; window.__real = real; });
  await page.locator('#idd-stack .ids-pay').click();
  await page.evaluate(() => closeInstallmentEditor());
  await page.waitForTimeout(1500);
  await expect(page.locator('#mono-detail-drawer')).not.toHaveClass(/open/);
  await page.evaluate(() => { window.ochMonoFresh = window.__real; });
  await openStack(page);
  await page.locator('#idd-stack .ids-pay').click();
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/);
  await page.waitForTimeout(500);
  await page.evaluate(() => { installmentAccounts.length = 0; return monoDetailAdd(); });
  await expect(page.getByText('ОЧ «Тест ОЧ» видалено')).toBeVisible();
  expect(await rpcs(page, 'mono_accept')).toBe(0);
  expect(errors).toEqual([]);
});

test('832 «Додати всі»: невідомий результат першої — витрати перечитуються, подвоєння немає', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  const r = await page.evaluate(async () => {
    window.monoAfterChange = async function(){};
    const run = async pull => {
      expenses.length = 0; monoInbox.rows = [__op('op1', '2026-11-11', 1000), __op('op2', '2026-11-10', 1000)];
      const calls = [];
      window.monoAcceptRow = async function(row){ calls.push(row.id); return { kind: 'already', toast: 'x' }; };
      window.pullExpensesCore = pull;
      await runMonoAddAll();
      return calls;
    };
    // першу вже прийнято з іншого телефона: її витрата приїжджає перечитуванням — другу пропущено
    const seen = await run(async () => { expenses.push(__exp('m-op1', '2026-11-11', 1000, __a)); return { skipped: false }; });
    // перечитати не вдалося — решта операцій цієї ОЧ лишається в «Нових»
    const offline = await run(async () => ({ skipped: true }));
    return { seen, offline };
  });
  expect(r).toEqual({ seen: ['op1'], offline: ['op1'] });
  expect(errors).toEqual([]);
});

test('832 «Підтвердити»: правку, зроблену під час очікування банку, не губимо', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  await openStack(page);
  await page.evaluate(() => { const real = window.ochMonoFresh; window.ochMonoFresh = async function(op){ await new Promise(f => setTimeout(f, 600)); return real(op); }; });
  await page.locator('#idd-stack .ids-pay').click();
  await page.evaluate(() => { const f = document.getElementById('idd-pay'); f.value = '1100'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(page.locator('#app-modal')).toContainText('Скасувати зміни?');
  await expect(page.locator('#mono-detail-drawer')).not.toHaveClass(/open/);
  await expect(page.locator('#idd-pay')).toHaveValue(/^1\s?100$/);
  expect(errors).toEqual([]);
});

async function stackSetup(page){
  await page.evaluate(() => {
    installmentAccounts.push(__acc('Тест стос', 'c1', { initialAmount: 12000, termMonths: 12 }));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
}
test('833 після синхронізації стос відкритої шторки оновлюється, незбережена правка лишається', async ({ page }) => {
  const errors = await boot(page); await stackSetup(page);
  await page.evaluate(() => openInstallmentEditor(0));
  const stack = page.locator('#idd-stack');
  await expect(stack.locator('.ids-lbl')).toHaveText('Не внесено · 3');
  await page.evaluate(() => { const f = document.getElementById('idd-pay'); f.value = '1100'; f.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => { const a = installmentAccounts[0]; expenses.push(__exp('y1', '2026-10-10', 1000, a)); renderAfterSync(false); });
  await expect(stack.locator('.ids-lbl')).toHaveText('Не внесено · 2');
  await expect(page.locator('#idd-pay')).toHaveValue(/^1\s?100$/);
  expect(errors).toEqual([]);
});

test('833 номер платежу в «Платежах» — з розподілу; однакові чеки — порядок за id', async ({ page }) => {
  const errors = await boot(page); await stackSetup(page);
  const r = await page.evaluate(() => {
    const u = computeUpcomingNow(14, '2026-12');
    const jan = [].concat(u.items, u.later).find(x => x.kind === 'installment' && x.month === '2027-01');
    const a = installmentAccounts[0], t = '2026-10-10T10:00:00Z';
    const two = ['b', 'a'].map(id => __exp(id, '2026-10-10', 1000, a, { createdAt: t }));
    const ids = list => ochAllocate(a, [], list).rows.slice(0, 2).map(x => x.ids.join());
    return { k: jan && jan.k, n: jan && jan.n, one: ids(two), two: ids(two.slice().reverse()) };
  });
  expect(r).toEqual({ k: 4, n: 12, one: ['a', 'b'], two: ['a', 'b'] });
  expect(errors).toEqual([]);
});

test('833 рядок стосу не реагує на дотик під час розгортання', async ({ page }) => {
  const errors = await boot(page); await stackSetup(page);
  await page.evaluate(() => openInstallmentEditor(0));
  await page.waitForTimeout(600);
  await page.evaluate(() => { document.querySelector('#idd-stack .ids-card').click(); document.querySelector('#idd-stack .ids-row').click(); });
  await page.waitForTimeout(100);
  await expect(page.locator('#installment-drawer')).toHaveClass(/open/);
  expect(await page.evaluate(() => lastActiveTab)).toBe('accounting');
  await page.waitForTimeout(700);
  await page.locator('#idd-stack .ids-row').first().click();
  await expect.poll(() => page.evaluate(() => lastActiveTab)).toBe('vytraty');
  expect(errors).toEqual([]);
});

test('833 «Платежі» → ОЧ → «Внести» → закрити: знову «Платежі»', async ({ page }) => {
  const errors = await boot(page); await stackSetup(page);
  await page.evaluate(() => { switchTab('analytics'); openPaymentsScreen(); openInstallmentFromPayments('Тест стос', 'c1', { stack: true }); });
  await expect(page.locator('#installment-drawer')).toHaveClass(/open/);
  await page.waitForTimeout(600);
  await page.locator('#idd-stack .ids-pay').click();
  await expect.poll(() => page.evaluate(() => lastActiveTab)).toBe('vytraty');
  await expect(page.locator('#payments-screen')).toBeHidden();
  await page.evaluate(() => { const c = document.getElementById('f-category'); if(c && !c.value){ c.selectedIndex = 1; c.dispatchEvent(new Event('change', { bubbles: true })); } return addExpense(); });
  await expect(page.locator('#installment-drawer')).toHaveClass(/open/);
  await page.waitForTimeout(600);
  await page.evaluate(() => closeInstallmentEditor());
  await expect(page.locator('#payments-screen')).toBeVisible();
  expect(errors).toEqual([]);
});

// MONO-WAIT: відповідь банку чекаємо не довше 2,5 с
async function slowBank(page){
  await page.evaluate(() => {
    const c = getSupabaseClient(), from = c.from.bind(c);
    window.__asked = 0; window.__opened = 0;
    c.from = t => {
      if(t !== 'mono_inbox') return from(t);
      const q = { select: () => q, eq: () => q, limit: () => { window.__asked++; return new Promise(res => { window.__answer = () => res({ data: [{ id: 'op1', status: 'added' }], error: null }); }); } };
      return q;
    };
    const open = window.openMonoDetail; window.openMonoDetail = id => { window.__opened++; return open(id); };
  });
}
test('834 «Підтвердити»: банк мовчить — картка ≤ 3 с з наявним рядком; пізня відповідь нічого не перемикає', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  await openStack(page); await slowBank(page);
  const btn = page.locator('#idd-stack .ids-pay');
  await btn.click();
  await expect(btn).toBeDisabled();
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/, { timeout: 3000 });
  await page.evaluate(() => window.__answer());
  await page.waitForTimeout(400);
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/);
  expect(await page.evaluate(() => [window.__opened, lastActiveTab, ochMonoOps.length])).toEqual([1, 'accounting', 1]);
  expect(errors).toEqual([]);
});

test('834 «Підтвердити»: два швидкі дотики — один запит і одна картка', async ({ page }) => {
  const errors = await boot(page); await monoSetup(page);
  await openStack(page); await slowBank(page);
  await page.evaluate(() => { const b = document.querySelector('#idd-stack .ids-pay'); b.click(); b.click(); payStackStart(b.getAttribute('data-month')); });
  await expect(page.locator('#mono-detail-drawer')).toHaveClass(/open/, { timeout: 3000 });
  expect(await page.evaluate(() => [window.__asked, window.__opened])).toEqual([1, 1]);
  expect(errors).toEqual([]);
});
