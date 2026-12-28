// OCH-POLISH (Rev 2.32.665+, C): доробки ОЧ за ретестом. Синтетичні дані, мок.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, fixture) {
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=' + (fixture || 'empty'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  return errors;
}
// ОЧ зі стартом у поточному місяці (день 20), 600 з 1000 уже внесено
const SEED_P1 = () => {
  const t = kyivTodayISO(); const now = t.slice(0, 4) + '-01-01T08:00:00.000Z';
  const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 20, firstMonth: t.slice(0, 7), startDate: t.slice(0, 7) + '-20', firstPayment: 'sameMonth', createdAt: now, updatedAt: now };
  installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
  expenses.push({ id: crypto.randomUUID(), name: 'Проба ОЧ', amount: 600, date: t, category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: 'Проба ОЧ', createdAt: now, updatedAt: now });
  populateMonths(); renderAll();
};
test('П1: «Облік → Оплатити» підставляє залишок внеску (400), а не повну суму (1000); так само, як «Платежі»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await page.evaluate(SEED_P1);
  const pay = await page.evaluate(() => {
    const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: kyivTodayISO(), horizonDays: 40, isHidden: () => false });
    const it = up.items.concat(up.unconfirmed, up.later).find(i => i.kind === 'installment'); return it && it.amount;
  });
  expect(pay).toBe(400);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick());
  await page.waitForTimeout(400);
  expect((await page.locator('#f-amount').inputValue()).replace(/\s|\u00a0/g, '')).toBe('400');
  expect(errors).toEqual([]);
});
test('П2а: «Наступного місяця» — превю графіка оновлюється одразу, перший платіж 28.02', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    switchTab('accounting'); switchAccountingTab('installments'); openAddInstallmentModal();
    await new Promise(r => setTimeout(r, 700));
    const y = kyivTodayISO().slice(0, 4);
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('iddfielda1', 'Проба ОЧ'); set('idd-initial', '12000'); set('idd-term', '12'); { const st = document.getElementById('idd-start'); st.value = y + '-01-31'; st.dispatchEvent(new Event('change', { bubbles: true })); }
    await new Promise(r => setTimeout(r, 200));
    const before = document.getElementById('idd-sum').textContent;
    ochSegPick('idd-first', 'next_month'); // без жодного іншого поля
    await new Promise(r => setTimeout(r, 200));
    return { before: before, after: document.getElementById('idd-sum').textContent };
  });
  expect(r.before).toMatch(/перший 31 січ/);
  expect(r.after).toMatch(/перший 28 лют/);
  expect(errors).toEqual([]);
});
test('П2а: календар «Платежів» при «Наступного місяця» не показує внесок за місяць старту (31.01); «У день оформлення» — показує', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const t = kyivTodayISO(); const y = t.slice(0, 4); const now = y + '-01-01T08:00:00.000Z'; const out = {};
    for (const fp of ['same_day', 'next_month']) {
      const acc = { name: 'ОЧ ' + fp, cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 31, firstMonth: y + '-01', startDate: y + '-01-31', firstPayment: fp, payMode: 'manual', createdAt: now, updatedAt: now };
      installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
      const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: [], cards: [], today: y + '-02-05', horizonDays: 40, isHidden: () => false });
      out[fp] = up.items.concat(up.unconfirmed, up.later).map(i => i.date).sort();
    }
    return out;
  });
  const Y = String(new Date().getFullYear());
  expect(r.same_day).toContain(Y + '-01-31');
  expect(r.next_month).not.toContain(Y + '-01-31');
  expect(r.next_month).toContain(Y + '-02-28');
  expect(errors).toEqual([]);
});
test('П2а: розподіл ОЧ з «Наступного місяця» починається з 28.02 (рядка за січень нема); «У день оформлення» — з січня', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const y = String(new Date().getFullYear()); const now = y + '-01-01T08:00:00.000Z'; const out = {};
    ['same_day', 'next_month'].forEach(fp => {
      const acc = { name: 'ОЧ ' + fp, cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 31, firstMonth: y + '-01', startDate: y + '-01-31', firstPayment: fp, payMode: 'manual', createdAt: now, updatedAt: now };
      const al = ochAllocate(acc, [], []); out[fp] = al && al.rows.map(x => x.month);
    });
    return out;
  });
  const Y = String(new Date().getFullYear());
  expect(r.same_day[0]).toBe(Y + '-01'); expect(r.same_day.length).toBe(12);
  expect(r.next_month[0]).toBe(Y + '-02'); expect(r.next_month.length).toBe(12);
  expect(errors).toEqual([]);
});
test('П2б: рядок «Обліку» для внеску, закритого наперед, — «Внесено наперед · 31.01», а не «Сплачено в лютому»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const Y = String(new Date().getFullYear()); const now = Y + '-01-01T08:00:00.000Z';
    const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 31, firstMonth: Y + '-01', startDate: Y + '-01-10', firstPayment: 'same_day', createdAt: now, updatedAt: now };
    installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0;
    ['01-10', '01-31'].forEach(d => expenses.push({ id: crypto.randomUUID(), name: acc.name, amount: 1000, date: Y + '-' + d, category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: acc.name, createdAt: now, updatedAt: now }));
    const m = Y + '-02'; const rm = instRowModel(acc, m);
    return installmentRowSub({ paid: rm.paid, advanceAt: rm.pst && rm.pst.advanceAt || null, month: m, dueDay: acc.dueDay, k: 2, n: 12 }).text;
  });
  expect(r).toBe('✓ Внесено наперед · 31.01');
  expect(errors).toEqual([]);
});
test('П3: превю графіка «23 × 417 + 428 ₴» збігається з останнім внеском розподілу; без залишку — «N × P»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const Y = String(new Date().getFullYear()); const now = Y + '-01-01T08:00:00.000Z';
    const acc = { name: 'ОЧ З', cloudId: crypto.randomUUID(), initialAmount: 10019, termMonths: 24, dueDay: 10, firstMonth: Y + '-03', startDate: Y + '-03-10', firstPayment: 'same_day', createdAt: now, updatedAt: now };
    const al = ochAllocate(acc, [], []);
    return { a: ochScheduleSummary(10019, 24, null, Y + '-03-10', 'same_day', Y), b: ochScheduleSummary(12000, 12, null, Y + '-03-10', 'same_day', Y), last: al.rows[al.rows.length - 1].due, calc: ochLastDue(10019, 24, 417) };
  });
  expect(r.a).toMatch(/^23 × 417 \+ 428 ₴/);
  expect(r.b).toMatch(/^12 × 1\s000 ₴/);
  expect(r.last).toBe(428); expect(r.calc).toBe(428);
  expect(errors).toEqual([]);
});
// П4: дата чека раніше за місяць старту ОЧ — підтвердження; той самий місяць — без нього
const SEED_P4 = () => {
  const Y = String(new Date().getFullYear()); const now = Y + '-01-01T08:00:00.000Z';
  const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 12, firstMonth: Y + '-12', startDate: Y + '-12-12', firstPayment: 'same_day', createdAt: now, updatedAt: now };
  installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; debts.length = 0; renderAll();
  return Y;
};
async function tryAdd(page, date) {
  return page.evaluate(async (d) => {
    rememberInstallmentLink(0);
    setCategorySelect(CATEGORIES.find(c => c.active).name, true); // Rev 2.32.707: платіж ОЧ — лише з категорією
    document.getElementById('expfielda7').value = 'Проба ОЧ'; document.getElementById('f-amount').value = '1000'; document.getElementById('f-date').value = d;
    const before = expenses.length; await addExpense();
    const m = document.getElementById('app-modal');
    return { open: m.classList.contains('open'), text: document.getElementById('app-modal-text').textContent, cancel: document.getElementById('app-modal-cancel-btn').textContent, added: expenses.length - before };
  }, date);
}
test('П4: 30.11 при старті 12.12 — вікно, «Змінити дату» нічого не зберігає й фокусує дату; «Зберегти так» зберігає', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const Y = await page.evaluate(SEED_P4);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(500);
  const r = await tryAdd(page, Y + '-11-30');
  expect(r.open).toBe(true);
  expect(r.text).toBe('Дата раніше за початок ОЧ (12.12.' + Y + '). Цей платіж не зарахується в графік.');
  expect(r.cancel).toBe('Змінити дату'); expect(r.added).toBe(0);
  await page.locator('#app-modal-cancel-btn').click(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => ({ n: expenses.length, f: document.activeElement && document.activeElement.id }))).toEqual({ n: 0, f: 'f-date' });
  await page.evaluate(() => addExpense()); await page.waitForTimeout(300);
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(800);
  expect(await page.evaluate(() => expenses.length)).toBe(1);
  expect(errors).toEqual([]);
});
test('П4: 10.12 при старті 12.12 — без вікна (той самий місяць); ОЧ без startDate — без вікна', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const Y = await page.evaluate(SEED_P4);
  const r = await tryAdd(page, Y + '-12-10');
  expect(r.open).toBe(false); expect(r.added).toBe(1);
  const r2 = await page.evaluate(() => ({ a: ochBeforeStartText({ name: 'X' }, '2020-01-01'), b: ochBeforeStartText({ startDate: '2026-12-12' }, '2026-11-30') }));
  expect(r2.a).toBeNull(); expect(r2.b).toMatch(/^Дата раніше за початок ОЧ \(12\.12\.2026\)/);
  expect(errors).toEqual([]);
});
test('П4: правка запису в Журналі — дата раніше за старт ОЧ → вікно; «Зберегти так» зберігає нову дату', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const Y = await page.evaluate(SEED_P4);
  const id = await page.evaluate((Y) => {
    const now = Y + '-12-01T08:00:00.000Z'; const acc = installmentAccounts[0];
    const rec = { id: crypto.randomUUID(), name: 'Проба ОЧ', amount: 1000, date: Y + '-12-14', category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: acc.name, createdAt: now, updatedAt: now };
    expenses.push(rec); selectedMonth = Y + '-12'; renderAll(); return rec.id;
  }, Y);
  await page.waitForTimeout(500);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(600);
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
  const r = await page.evaluate(async ({ id, Y }) => { document.getElementById('edit-date-' + id).value = Y + '-11-30'; const ok = await saveRecordEdit(id); const m = document.getElementById('app-modal'); return { open: m.classList.contains('open'), text: document.getElementById('app-modal-text').textContent, date: expenses.find(e => e.id === id).date }; }, { id, Y });
  expect(r.open).toBe(true); expect(r.text).toMatch(/^Дата раніше за початок ОЧ \(12\.12\./); expect(r.date).toBe(Y + '-12-14');
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(800);
  expect(await page.evaluate((id) => expenses.find(e => e.id === id).date, id)).toBe(Y + '-11-30');
  expect(errors).toEqual([]);
});
// П5: дата чернетки біля опівночі
test('П5: автоматична вчорашня дата → сьогодні (Київ); ручна не змінюється; стара чернетка без позначки; привязка ОЧ і правка на місці', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const today = kyivTodayISO(); const yest = ppAddDays(today, -1); const old = ppAddDays(today, -5);
    const at = (d) => new Date(d + 'T21:50:00Z').getTime(); // ≈ 23:50 за Києвом
    const out = {};
    out.auto = draftDateRestore({ date: yest, dateManual: false, savedAt: at(yest) });
    out.manual = draftDateRestore({ date: old, dateManual: true, savedAt: at(yest) });
    out.manualToday = draftDateRestore({ date: yest, dateManual: true, savedAt: at(yest) });
    out.legacyAuto = draftDateRestore({ date: yest, savedAt: at(yest) });
    out.legacyManual = draftDateRestore({ date: old, savedAt: at(yest) });
    out.today = today; out.yest = yest; out.old = old;
    // правка + прив'язка до ОЧ: збереження чернетки й відновлення
    const Y = today.slice(0, 4); const now = Y + '-01-01T08:00:00.000Z';
    const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 20, firstMonth: today.slice(0, 7), startDate: today.slice(0, 7) + '-01', firstPayment: 'same_day', createdAt: now, updatedAt: now };
    installmentAccounts.length = 0; installmentAccounts.push(acc); expenses.length = 0; renderAll();
    rememberInstallmentLink(0);
    setCategorySelect(CATEGORIES.find(c => c.active).name, true); // Rev 2.32.707: платіж ОЧ — лише з категорією
    document.getElementById('expfielda7').value = 'Проба ОЧ'; document.getElementById('f-amount').value = '777';
    saveExpenseDraft();
    const raw = JSON.parse(readExpenseDraftRaw());
    // «перезапуск»: форму очищено, чернетку відновлено
    document.getElementById('expfielda7').value = ''; document.getElementById('f-amount').value = ''; confirmedInstallmentLinkIdx = -1;
    restoreExpenseDraft();
    out.restored = { amount: document.getElementById('f-amount').value, link: confirmedInstallmentLinkIdx, date: document.getElementById('f-date').value, hasManualKey: typeof raw.dateManual === 'boolean' };
    return out;
  });
  expect(r.auto).toEqual({ date: r.today, manual: false });
  expect(r.manual).toEqual({ date: r.old, manual: true });
  expect(r.manualToday).toEqual({ date: r.yest, manual: true });
  expect(r.legacyAuto).toEqual({ date: r.today, manual: false });
  expect(r.legacyManual).toEqual({ date: r.old, manual: true });
  expect(r.restored.amount).toBe('777'); expect(r.restored.link).toBe(0); expect(r.restored.hasManualKey).toBe(true);
  expect(errors).toEqual([]);
});
test('П5: відновлення чернетки з автоматичною вчорашньою датою ставить сьогоднішню (applyExpenseDraft)', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const today = kyivTodayISO(); const yest = ppAddDays(today, -1);
    applyExpenseDraft({ name: 'Кава', amount: '50', date: yest, dateManual: false, savedAt: Date.now() - 600000 }, 'Відновлено', Date.now());
    return { v: document.getElementById('f-date').value, today, manual: rolloverState.dateManual };
  });
  expect(r.v).toBe(r.today); expect(r.manual).toBe(false);
  expect(errors).toEqual([]);
});
// П6: «Чекає внесення» за місяцями (Rev 2.32.819: один рядок на ОЧ, тому друга група — ОЧ, чий перший платіж у листопаді)
test('П6: прострочені ОЧ у двох місяцях — дві групи «Листопад · N · сума» / «Грудень · …», рядок «Платіж 17 лис · сума» не обрізається (390)', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const Y = await page.evaluate(() => {
    const Y = kyivTodayISO().slice(0, 4); const now = Y + '-01-01T08:00:00.000Z';
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    ['Альфа', 'Бета', 'Гамма'].forEach((n, i) => installmentAccounts.push({ name: n + ' ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000 + i * 500, dueDay: 17 - i, firstMonth: Y + '-10', startDate: Y + '-10-' + String(17 - i), firstPayment: 'same_day', createdAt: now, updatedAt: now }));
    // ОЧ з днем 3-го числа: прострочені і за листопад, і за грудень
    installmentAccounts.push({ name: 'Дельта ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 2000, dueDay: 3, firstMonth: Y + '-11', startDate: Y + '-11-03', firstPayment: 'same_day', createdAt: now, updatedAt: now });
    selectedMonth = Y + '-12'; renderAll(); switchTab('analytics'); openPaymentsScreen(null); return Y;
  });
  await page.waitForTimeout(800);
  const m = await page.evaluate(() => { const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: kyivTodayISO(), horizonDays: 14, isHidden: () => false }); const mod = paymentsScreenModel(up, kyivTodayISO()); return { groups: mod.waitGroups.map(g => ({ t: g.title, n: g.count, s: g.sumText, texts: g.rows.map(r => r.text) })), total: up.unconfirmed.length /* Rev 2.32.819: рахуються платежі */ }; });
  expect(m.groups.length).toBeGreaterThanOrEqual(2);
  expect(m.groups[0].t).not.toBe(m.groups[m.groups.length - 1].t);
  m.groups.forEach(g => g.texts.forEach(t => expect(t).toMatch(/^Платіж \d{1,2} [а-яі]{3} · /)));
  expect(m.groups.reduce((s, g) => s + g.n, 0)).toBe(m.total);
  const heads = await page.locator('.pl-wait-grp .pl-dayhead').allTextContents();
  expect(heads.length).toBe(m.groups.length);
  expect(heads[0]).toMatch(/^Жовтень|^Листопад/);
  // жоден підпис рядка не обрізано (scrollWidth ≤ clientWidth)
  const clipped = await page.evaluate(() => Array.from(document.querySelectorAll('.pl-wait-sub')).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
  expect(clipped).toEqual([]);
  await page.locator('.pl-wait-title').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e-results/och-polish-wait-390.png' });
  expect(errors).toEqual([]);
});
// П7: підказка «За графіком» у формі «Внести»
const SEED_P7 = () => {
  const Y = kyivTodayISO().slice(0, 4); const now = Y + '-01-01T08:00:00.000Z';
  installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
  installmentAccounts.push({ name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 3, firstMonth: Y + '-11', startDate: Y + '-11-03', firstPayment: 'same_day', createdAt: now, updatedAt: now });
  selectedMonth = Y + '-12'; renderAll(); return Y;
};
const lum = (rgb) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
test('П7 @both: «Платежі → Внести» — підказка «За графіком: 3 лис»; натискання ставить дату й ховає; ручна зміна ховає; контраст ≥ 4,5 і зона ≥ 44', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  await page.evaluate(SEED_P7);
  const item = () => page.evaluate(() => { const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: kyivTodayISO(), horizonDays: 14, isHidden: () => false }); const it = up.unconfirmed.concat(up.items).find(i => i.kind === 'installment'); return it; });
  const it = await item(); expect(it.date.slice(5)).toBe('11-03');
  await page.evaluate((it) => { switchTab('analytics'); openPaymentsScreen(null); payApplyPrefill(it, 0); }, it);
  await page.waitForTimeout(400);
  const hint = page.locator('#pay-date-hint');
  await expect(hint).toBeVisible();
  expect(await hint.textContent()).toBe('За графіком: 3 лис');
  const m = await page.evaluate(() => { const b = document.getElementById('pay-date-hint'); const cs = getComputedStyle(b); const rect = b.getBoundingClientRect(); const p = s => (s.match(/[\d.]+/g) || []).map(Number); return { color: p(cs.color), bg: p(cs.backgroundColor), h: rect.height, base: p(getComputedStyle(document.body).backgroundColor) }; });
  expect(m.h).toBeGreaterThanOrEqual(44);
  // контраст тексту до фону кнопки (над фоном сторінки, якщо фон напівпрозорий)
  const a = m.bg.length > 3 ? m.bg[3] : 1; const bgc = [0, 1, 2].map(i => Math.round(m.bg[i] * a + m.base[i] * (1 - a)));
  const L1 = lum(m.color), L2 = lum(bgc); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  expect(cr).toBeGreaterThanOrEqual(4.5);
  await page.screenshot({ path: 'e2e-results/och-polish-hint-390.png' });
  await hint.click(); await page.waitForTimeout(200);
  expect(await page.locator('#f-date').inputValue()).toBe(it.date);
  await expect(hint).toBeHidden();
  // ручна зміна дати ховає
  await page.evaluate((it) => { document.getElementById('f-date').value = kyivTodayISO(); resetExpenseForm(); payApplyPrefill(it, 0); }, it);
  await expect(hint).toBeVisible();
  await page.evaluate(() => { const f = document.getElementById('f-date'); f.value = ppAddDays(kyivTodayISO(), -2); f.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(hint).toBeHidden();
  expect(errors).toEqual([]);
});
test('П7: для внеску наперед і поточного дня підказки немає; «Облік → Оплатити» теж її показує', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  await page.evaluate(SEED_P7);
  const r = await page.evaluate(() => {
    const today = kyivTodayISO(); const out = {};
    document.getElementById('f-date').value = today; paySetDateHint(ppAddDays(today, 5)); out.future = !document.getElementById('pay-date-hint').hidden;
    paySetDateHint(today); out.today = !document.getElementById('pay-date-hint').hidden;
    paySetDateHint(null); out.none = !document.getElementById('pay-date-hint').hidden;
    return out;
  });
  expect(r).toEqual({ future: false, today: false, none: false });
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); openInstallmentEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick()); await page.waitForTimeout(400);
  await expect(page.locator('#pay-date-hint')).toBeVisible();
  expect(await page.locator('#pay-date-hint').textContent()).toBe('За графіком: 3 лис');
  expect(errors).toEqual([]);
});
test('рев\'ю П7: кнопки ± дати ховають підказку «За графіком»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  await page.evaluate(SEED_P7);
  const it = await page.evaluate(() => { const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: kyivTodayISO(), horizonDays: 14, isHidden: () => false }); return up.unconfirmed.concat(up.items).find(i => i.kind === 'installment'); });
  await page.evaluate((it) => { switchTab('analytics'); openPaymentsScreen(null); payApplyPrefill(it, 0); }, it);
  await expect(page.locator('#pay-date-hint')).toBeVisible();
  await page.evaluate(() => shiftExpenseDate(-1));
  await expect(page.locator('#pay-date-hint')).toBeHidden();
  expect(errors).toEqual([]);
});
test('рев\'ю П2а: next_month із чеком у місяці оформлення — календар не ховає цей місяць', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    const Y = String(new Date().getFullYear()); const now = Y + '-01-01T08:00:00.000Z';
    const acc = { name: 'Проба ОЧ', cloudId: crypto.randomUUID(), initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 20, firstMonth: Y + '-12', startDate: Y + '-12-12', firstPayment: 'next_month', createdAt: now, updatedAt: now };
    installmentAccounts.length = 0; installmentAccounts.push(acc); debts.length = 0; expenses.length = 0;
    expenses.push({ id: crypto.randomUUID(), name: acc.name, amount: 400, date: Y + '-12-14', category: '', subcategory: '', linkedInstallmentId: acc.cloudId, linkedInstallment: acc.name, createdAt: now, updatedAt: now });
    const up = upcomingPayments({ installments: installmentAccounts, debtsByMonth: debts, expenses: activeExpenses(), cards: [], today: Y + '-12-15', horizonDays: 40, isHidden: () => false });
    return up.items.concat(up.unconfirmed, up.later).map(i => i.date);
  });
  expect(r.some(d => d.slice(5, 7) === '12')).toBe(true);
  expect(errors).toEqual([]);
});
