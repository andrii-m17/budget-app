// FORM-2 (Rev 2.32.462, B): шторка ОЧ — створення й редагування. Правило 7: сценарій «створити → відредагувати → оплатити → видалити» написано ДО змін інтерфейсу й лишається зеленим.
// Мок хмари, синтетичні дані. Селектори стабільні між версіями: #iddfielda1 (назва), #idd-initial, #idd-term, #idd-pay, #idd-start, #idd-balance; шторка #installment-drawer.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });

async function boot(page, w) {
  await page.setViewportSize({ width: w || 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1800);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); });
}
const inst = (page, name) => page.evaluate((n) => {
  const i = installmentAccounts.findIndex(a => a.name === n); if (i < 0) return null;
  const a = installmentAccounts[i];
  return { i, initial: a.initialAmount, term: a.termMonths || null, pay: a.payment || null, start: a.startDate || null, deleted: !!a.deletedAt };
}, name);
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); }, [id, v]);
const sheetOpen = (page) => page.evaluate(() => document.getElementById('installment-drawer').classList.contains('open'));

test('1. створити → відредагувати → оплатити → видалити @smoke', async ({ page }) => {
  test.setTimeout(150000);
  await boot(page);
  // створення (чиста функція: UI створення змінюється у FORM-2, модель — ні)
  await page.evaluate(async () => { await addInstallmentAccount('Тест Розстрочка', 12000); });
  let a = await inst(page, 'Тест Розстрочка');
  expect(a).toMatchObject({ initial: 12000, deleted: false });
  // редагування: місяці й дата
  await page.evaluate((i) => openInstallmentEditor(i), a.i); await page.waitForTimeout(700);
  expect(await sheetOpen(page)).toBe(true);
  await setVal(page, 'idd-term', '12'); await setVal(page, 'idd-start', '2026-12-05');
  await page.evaluate(() => saveInstallmentDrawer()); await page.waitForTimeout(900);
  expect(await sheetOpen(page)).toBe(false);
  a = await inst(page, 'Тест Розстрочка');
  expect(a).toMatchObject({ initial: 12000, term: 12, start: '2026-12-05' });
  // оплатити: «Оплатити» веде у форму витрати з підставленою назвою й сумою платежу (12000 / 12 = 1000)
  await page.evaluate((i) => openInstallmentEditor(i), a.i); await page.waitForTimeout(700);
  await page.evaluate(() => payInstallmentQuick()); await page.waitForTimeout(500);
  expect(await sheetOpen(page)).toBe(false);
  expect(await page.evaluate(() => document.getElementById('expfielda7').value)).toBe('Тест Розстрочка');
  expect((await page.inputValue('#f-amount')).replace(/\s/g, '')).toBe('1000');
  // видалити: підтвердження «Прибрати» → ОЧ зникає зі списку
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('installments'); }); await page.waitForTimeout(400);
  await page.evaluate((i) => openInstallmentEditor(i), a.i); await page.waitForTimeout(700);
  await page.evaluate(() => deleteInstallmentFromDrawer()); await page.waitForTimeout(700);
  expect(await page.evaluate(() => (document.getElementById('app-modal-text') || {}).textContent || '')).toMatch(/Прибрати/);
  await page.evaluate(() => document.getElementById('app-modal-confirm-btn').click()); await page.waitForTimeout(900);
  expect(await sheetOpen(page)).toBe(false);
  expect(await page.evaluate(() => { const acc = installmentAccounts.find(x => x.name === 'Тест Розстрочка'); return !acc || !isInstallmentVisibleForMonth(acc, selectedMonth); }), 'ОЧ прибрано з вибраного місяця').toBe(true);
});

// ---------- FORM-2: нова шторка (створення й редагування) ----------
const txt = (page, id) => page.evaluate((i) => (document.getElementById(i).textContent || '').replace(/[  ]/g, ' ').trim(), id);
const val = (page, id) => page.inputValue('#' + id);
const gated = (page, id) => page.evaluate((i) => document.getElementById(i).getAttribute('aria-disabled') === 'true', id);
const visible = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }, sel);
const openNew = async (page) => { await page.evaluate(() => openAddInstallmentModal()); await page.waitForTimeout(900); };
const fillNew = async (page, name, total, term) => { if (name != null) await setVal(page, 'iddfielda1', name); if (total != null) await setVal(page, 'idd-initial', total); if (term != null) await setVal(page, 'idd-term', term); await page.waitForTimeout(150); };
const addTap = async (page) => { await page.locator('#idd-save').tap(); await page.waitForTimeout(1000); };
// ОЧ у моделі напряму (стан сценаріїв): term місяців, платіж = сума/term, оформлена за n місяців тому; paid — скільки платежів уже внесено (залишок у боргу вибраного місяця)
const seed = (page, o) => page.evaluate((o) => {
  const now = new Date().toISOString();
  installmentAccounts.push({ name: o.name, initialAmount: o.total, firstMonth: o.firstMonth || selectedMonth, termMonths: o.term, startDate: o.start || null, payment: null, firstPayment: 'same_day', payMode: 'manual', dueDay: o.dueDay || 5, createdAt: now, updatedAt: now, clientId: 'c-' + o.name });
  if(o.balance != null) debts.push({ id: 'd-' + o.name, name: o.name, kind: 'installment', month: selectedMonth, balance: o.balance, createdAt: now, updatedAt: now });
  if(o.linked) expenses.push({ id: 'e-' + o.name, name: 'Платіж', amount: o.linked, date: selectedMonth + '-' + String(Math.min(new Date().getDate(), 28)).padStart(2, '0'), category: '', subcategory: '', linkedInstallment: o.name, createdAt: now, updatedAt: now });
  return installmentAccounts.length - 1;
}, o);
const openEdit = async (page, i) => { await page.evaluate((i) => openInstallmentEditor(i), i); await page.waitForTimeout(800); };

test('2. створення (мінімум): шторка з розгорнутим «Договором», «Додати ОЧ» неактивна до назви/суми/місяців, платіж авто, підсумок, збереження', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page); await openNew(page);
  expect(await sheetOpen(page)).toBe(true);
  expect(await visible(page, '#idd-contract-btn'), 'у створенні заголовка «Договір» нема').toBe(false);
  expect(await visible(page, '#iddfielda1')).toBe(true);
  expect(await visible(page, '#idd-delete')).toBe(false);
  expect(await txt(page, 'idd-save')).toBe('Додати ОЧ');
  expect(await gated(page, 'idd-save')).toBe(true);
  expect(await txt(page, 'idd-sum')).toBe('Вкажіть суму й кількість місяців — порахуємо платіж');
  expect(await val(page, 'idd-start'), 'дата за замовчуванням — сьогодні').toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await fillNew(page, 'Телефон', '69753', null);
  expect(await txt(page, 'idd-sum')).toBe('Вкажіть кількість місяців — порахуємо платіж');
  expect(await gated(page, 'idd-save')).toBe(true);
  await fillNew(page, null, null, '12');
  expect((await val(page, 'idd-pay')).replace(/\s/g, '')).toBe('5813');
  expect(await txt(page, 'idd-pay-lbl')).toBe('Платіж/міс · авто');
  expect(await txt(page, 'idd-sum')).toMatch(/^12 × 5 813 ₴ · перший \d+ \S+, останній \d+ \S+/);
  expect(await gated(page, 'idd-save')).toBe(false);
  await addTap(page);
  expect(await sheetOpen(page)).toBe(false);
  expect(await inst(page, 'Телефон')).toMatchObject({ initial: 69753, term: 12, pay: null, deleted: false });
});
test('3. створення зі зміненим платежем: «авто» зникає, платіж зберігається; порожнє поле повертає «авто»', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page); await openNew(page);
  await fillNew(page, 'Ноутбук', '60000', '10');
  expect((await val(page, 'idd-pay')).replace(/\s/g, '')).toBe('6000');
  await setVal(page, 'idd-pay', '6500');
  expect(await txt(page, 'idd-pay-lbl')).toBe('Платіж/міс');
  expect(await txt(page, 'idd-sum')).toMatch(/^10 × 6 500 ₴/);
  await setVal(page, 'idd-pay', '');
  expect(await txt(page, 'idd-pay-lbl')).toBe('Платіж/міс · авто');
  expect((await val(page, 'idd-pay')).replace(/\s/g, '')).toBe('6000');
  await setVal(page, 'idd-pay', '6500');
  await addTap(page);
  expect(await inst(page, 'Ноутбук')).toMatchObject({ initial: 60000, term: 10, pay: 6500 });
});
test('4. створення: дата в минулому — ОЧ видно, перші платежі за графіком; дубль назви — відмова, шторка лишається', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page); await openNew(page);
  await fillNew(page, 'Холодильник', '36000', '12');
  await setVal(page, 'idd-start', '2026-01-10');
  expect(await txt(page, 'idd-sum')).toMatch(/перший 10 січня, останній 10 грудня$/);
  await addTap(page);
  expect(await sheetOpen(page)).toBe(false);
  expect(await inst(page, 'Холодильник')).toMatchObject({ term: 12, start: '2026-01-10' });
  await openNew(page);
  await fillNew(page, 'холодильник', '5000', '5');
  await addTap(page);
  expect(await sheetOpen(page), 'дубль не зберігається, шторка відкрита').toBe(true);
  expect(await page.evaluate(() => installmentAccounts.filter(a => !a.deletedAt && a.name.toLowerCase() === 'холодильник').length)).toBe(1);
});
test('5. невірний ввід: 0 місяців, від\'ємна сума, літери — «Додати ОЧ» неактивна', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page); await openNew(page);
  await fillNew(page, 'Тест', '1000', '0'); expect(await gated(page, 'idd-save')).toBe(true);
  await fillNew(page, null, '-500', '5'); expect(await gated(page, 'idd-save')).toBe(true);
  await fillNew(page, null, 'абв', '5'); expect(await gated(page, 'idd-save')).toBe(true);
  await fillNew(page, null, '1000', 'аб'); expect(await gated(page, 'idd-save')).toBe(true);
  await fillNew(page, null, '1000', '5'); expect(await gated(page, 'idd-save')).toBe(false);
  // тап по неактивній кнопці нічого не зберігає й підсвічує поле
  await fillNew(page, null, '', null); await page.locator('#idd-save').tap({ force: true }); await page.waitForTimeout(300);
  expect(await sheetOpen(page)).toBe(true);
  expect(await page.evaluate(() => installmentAccounts.length)).toBe(0);
});
test('6. наявна ОЧ: 0 сплачено / середина / остання оплата; шапка, смуга, підписи', async ({ page }) => {
  test.setTimeout(150000);
  await boot(page);
  const a = await seed(page, { name: 'Нуль', total: 12000, term: 12, balance: 12000 });
  const b = await seed(page, { name: 'Середина', total: 12000, term: 12, balance: 6000 });
  const c = await seed(page, { name: 'Остання', total: 12000, term: 12, balance: 1000 });
  await openEdit(page, a);
  expect(await txt(page, 'idd-sub')).toBe('Оплата частинами · 0 з 12 платежів');
  expect(await txt(page, 'idd-prog-txt')).toBe('Сплачено 0 з 12 · залишок 12 000 ₴');
  expect(await page.locator('#idd-ovals .och-oval.on').count()).toBe(0);
  expect(await page.locator('#idd-ovals .och-oval').count()).toBe(12);
  expect(await visible(page, '#idd-delete')).toBe(true);
  await page.evaluate(() => requestCloseSheet('installment-drawer', 'cancel')); await page.waitForTimeout(600);
  await openEdit(page, b);
  expect(await txt(page, 'idd-prog-txt')).toBe('Сплачено 6 з 12 · залишок 6 000 ₴');
  expect(await page.locator('#idd-ovals .och-oval.on').count()).toBe(6);
  await page.evaluate(() => requestCloseSheet('installment-drawer', 'cancel')); await page.waitForTimeout(600);
  await openEdit(page, c);
  expect(await txt(page, 'idd-prog-txt')).toBe('Сплачено 11 з 12 · залишок 1 000 ₴');
  expect(await page.locator('#idd-ovals .och-oval.on').count()).toBe(11);
});
test('7. «Оплатити» / «✓ Сплачено»; «Договір» і «Умови» згорнуті при кожному відкритті', async ({ page }) => {
  test.setTimeout(150000);
  await boot(page);
  const a = await seed(page, { name: 'Не сплачено', total: 12000, term: 12, balance: 12000 });
  const b = await seed(page, { name: 'Сплачено', total: 12000, term: 12, balance: 11000, linked: 1000 });
  await openEdit(page, a);
  expect(await visible(page, '#idd-pay-now')).toBe(true); expect(await visible(page, '#idd-paid-ok')).toBe(false);
  expect(await txt(page, 'idd-month-txt')).toMatch(/^1 000 ₴ · до 5 \S+$/);
  expect(await page.getAttribute('#idd-contract-btn', 'aria-expanded')).toBe('false');
  expect(await page.getAttribute('#idd-cond-btn', 'aria-expanded')).toBe('false');
  expect(await txt(page, 'idd-contract-val')).toBe('12 000 ₴ · 12 міс · 1 000 ₴/міс');
  // відкрити обидва, закрити шторку, відкрити знову — згорнуті
  await page.locator('#idd-contract-btn').tap(); await page.locator('#idd-cond-btn').tap(); await page.waitForTimeout(500);
  expect(await page.getAttribute('#idd-contract-btn', 'aria-expanded')).toBe('true');
  expect(await page.getAttribute('#idd-cond-btn', 'aria-expanded')).toBe('true');
  await page.evaluate(() => requestCloseSheet('installment-drawer', 'cancel')); await page.waitForTimeout(600);
  await openEdit(page, a);
  expect(await page.getAttribute('#idd-contract-btn', 'aria-expanded')).toBe('false');
  expect(await page.getAttribute('#idd-cond-btn', 'aria-expanded')).toBe('false');
  await page.evaluate(() => requestCloseSheet('installment-drawer', 'cancel')); await page.waitForTimeout(600);
  await openEdit(page, b);
  expect(await visible(page, '#idd-paid-ok')).toBe(true); expect(await visible(page, '#idd-pay-now')).toBe(false);
});
test('8. «Договір» розгорнуто: зміна суми й місяців одразу оновлює рядок «Договір» і смугу; без змін «Зберегти» неактивна; «Скасувати зміни?» при виході зі змінами', async ({ page }) => {
  test.setTimeout(150000);
  await boot(page);
  const a = await seed(page, { name: 'Редаг', total: 12000, term: 12, balance: 6000 });
  await openEdit(page, a);
  expect(await gated(page, 'idd-save')).toBe(true);
  await page.locator('#idd-contract-btn').tap(); await page.waitForTimeout(500);
  await setVal(page, 'idd-term', '24');
  expect(await txt(page, 'idd-contract-val')).toBe('12 000 ₴ · 24 міс · 500 ₴/міс');
  expect(await txt(page, 'idd-prog-txt')).toBe('Сплачено 12 з 24 · залишок 6 000 ₴');
  expect(await page.locator('#idd-ovals .och-oval').count()).toBe(24);
  await setVal(page, 'idd-initial', '18000');
  expect(await txt(page, 'idd-contract-val')).toBe('18 000 ₴ · 24 міс · 750 ₴/міс');
  expect(await txt(page, 'idd-prog-txt')).toMatch(/залишок 12 000 ₴$/);
  expect(await gated(page, 'idd-save')).toBe(false);
  // вихід зі змінами → діалог «Скасувати зміни?»
  await page.evaluate(() => requestCloseSheet('installment-drawer', 'cancel'));
  await page.waitForFunction(() => document.getElementById('app-modal').classList.contains('open'), null, { timeout: 5000 });
  expect(await sheetOpen(page)).toBe(true);
  expect(await page.evaluate(() => (document.getElementById('app-modal-heading') || {}).textContent || '')).toBe('Скасувати зміни?');
});
test('9. «Видалити ОЧ» під кнопками, відступ 16 пт; шапка без «×»', async ({ page }) => {
  test.setTimeout(90000);
  await boot(page);
  const a = await seed(page, { name: 'Видал', total: 6000, term: 6, balance: 6000 });
  await openEdit(page, a);
  expect(await page.locator('#installment-drawer .drawer-close').count()).toBe(0);
  const m = await page.evaluate(() => { const act = document.getElementById('idd-save').getBoundingClientRect(), del = document.getElementById('idd-delete'); return { gap: Math.round(del.getBoundingClientRect().top - act.bottom), color: getComputedStyle(del).color, h: Math.round(del.getBoundingClientRect().height) }; });
  expect(m.gap, 'від кнопок до посилання 16 пт').toBe(16); expect(m.h).toBeGreaterThanOrEqual(44);
});
test('10. клавіатура: нова ОЧ на 390×844 — шторка вміщується над клавіатурою, без порожнечі під вмістом, «Додати ОЧ» досяжна', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page, 390); await openNew(page);
  const r = await page.evaluate(() => { const d = document.getElementById('installment-drawer').getBoundingClientRect(), s = document.getElementById('idd-save').getBoundingClientRect(), del = document.getElementById('idd-delete'); return { top: Math.round(d.top), bottom: Math.round(d.bottom), vh: innerHeight, saveBottom: Math.round(s.bottom), delShown: del.getBoundingClientRect().height > 0, overflow: document.querySelector('#installment-drawer').scrollHeight - document.querySelector('#installment-drawer').clientHeight }; });
  expect(r.top).toBeGreaterThanOrEqual(0); expect(r.bottom).toBeLessThanOrEqual(r.vh + 1);
  expect(r.saveBottom).toBeLessThanOrEqual(r.bottom); expect(r.delShown).toBe(false);
  expect(r.overflow, 'нова ОЧ вміщується без прокрутки на 390×844 (лишок ≤ 4 пт — округлення листа)').toBeLessThanOrEqual(4);
});
test('11. офлайн: створення ОЧ працює локально й лишається після повернення мережі', async ({ page, context }) => {
  test.setTimeout(120000);
  await boot(page);
  await context.setOffline(true);
  await openNew(page); await fillNew(page, 'Офлайн ОЧ', '3000', '3'); await addTap(page);
  expect(await inst(page, 'Офлайн ОЧ')).toMatchObject({ initial: 3000, term: 3, deleted: false });
  await context.setOffline(false); await page.waitForTimeout(800);
  expect(await inst(page, 'Офлайн ОЧ')).not.toBeNull();
});
test('12. десктоп 1280 і iPad 820: шторка ОЧ відкривається, поля й кнопки видимі', async ({ page }) => {
  test.setTimeout(120000);
  for (const w of [820, 1280]) {
    await boot(page, w); await openNew(page);
    expect(await visible(page, '#idd-save')).toBe(true); expect(await visible(page, '#iddfielda1')).toBe(true);
    await page.evaluate(() => requestCloseSheet('installment-drawer', 'cancel')); await page.waitForTimeout(500);
  }
});
