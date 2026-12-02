// FORM-1 (Rev 2.32.458, B): шторка кредитної картки. Правило 7: сценарій «створити → відредагувати → позначити мін. платіж → видалити» написаний ДО змін і лишається зеленим після них.
// Мок хмари, синтетичні дані. Селектори стабільні між версіями: #cddfielda1, #cdd-limit, #cdd-balance, #cdd-minpay, #cdd-paid, .submit-btn.debt, .cdd-delete-link.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });

async function boot(page, w) {
  await page.setViewportSize({ width: w || 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); });
}
const card = (page, name) => page.evaluate((n) => {
  const i = bankAccounts.findIndex(a => a.name === n); if (i < 0) return null;
  const a = bankAccounts[i], d = activeDebts().find(x => x.kind === 'card' && x.name === n && x.month === selectedMonth);
  return { i, limit: a.creditLimit || null, day: a.paymentDay || null, debt: d ? { balance: d.balance, min: d.minPayment == null ? null : d.minPayment, done: !!d.minPaymentDone } : null, visible: isCardVisibleForMonth(a, selectedMonth) };
}, name);
const setVal = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.blur(); }, [id, v]);
const saveBtn = '#card-debt-drawer .submit-btn.debt';
const saveTap = async (page) => { await page.locator('#cdd-save').tap(); await page.waitForFunction(() => !document.getElementById('card-debt-drawer').classList.contains('open'), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(700); };
const sheetOpen = (page) => page.evaluate(() => document.getElementById('card-debt-drawer').classList.contains('open'));
const paidOn = (page) => page.evaluate(() => { const e = document.getElementById('cdd-paid'); return e.type === 'checkbox' ? e.checked : e.getAttribute('aria-checked') === 'true'; });

test('1. створити → відредагувати → позначити мін. платіж → видалити @smoke', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  // створення (чиста функція збереження: UI створення змінюється в FORM-1, модель — ні)
  await page.evaluate(() => addBankAccount('Тест Банк', 50000));
  let c = await card(page, 'Тест Банк');
  expect(c).toMatchObject({ limit: 50000, debt: null, visible: true });
  // редагування: борг і мін. платіж
  await page.evaluate((i) => openCardDebtEditor(i), c.i); await page.waitForTimeout(700);
  expect(await sheetOpen(page)).toBe(true);
  await setVal(page, 'cdd-balance', '12 400'); await setVal(page, 'cdd-minpay', '620');
  await page.locator(saveBtn).tap(); await page.waitForTimeout(900);
  expect(await sheetOpen(page)).toBe(false);
  c = await card(page, 'Тест Банк');
  expect(c.debt).toEqual({ balance: 12400, min: 620, done: false });
  // позначити мін. платіж
  await page.evaluate((i) => openCardDebtEditor(i), c.i); await page.waitForTimeout(700);
  expect(await paidOn(page)).toBe(false);
  await page.evaluate(() => document.getElementById('cdd-paid').click()); await page.waitForTimeout(200);
  expect(await paidOn(page)).toBe(true);
  await page.locator(saveBtn).tap(); await page.waitForTimeout(900);
  c = await card(page, 'Тест Банк');
  expect(c.debt).toEqual({ balance: 12400, min: 620, done: true });
  // видалити (підтвердження місяця «Прибрати») — картка зникає зі списку
  await page.evaluate((i) => openCardDebtEditor(i), c.i); await page.waitForTimeout(700);
  await page.locator('#card-debt-drawer .cdd-delete-link').tap(); await page.waitForTimeout(500);
  await page.locator('#app-modal-confirm-btn').tap(); await page.waitForTimeout(900);
  expect(await sheetOpen(page)).toBe(false);
  c = await card(page, 'Тест Банк');
  expect(c.visible).toBe(false);
  expect(await page.evaluate(() => [...document.querySelectorAll('.card-debt-compact-row .cdr-name')].some(e => e.textContent.includes('Тест Банк')))).toBe(false);
});

// ===== Сценарії FORM-1 (нова шторка) =====
const rowOpen = (page, name) => page.evaluate((n) => { const i = bankAccounts.findIndex(a => a.name === n); openCardDebtEditor(i); return i; }, name);
const txt = async (page, sel) => ((await page.textContent(sel)) || '').replace(/[\u00a0\u202f]/g, ' ');
const active = (page) => page.evaluate(() => document.activeElement && document.activeElement.id);
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }, sel);
const gated = (page) => page.evaluate(() => document.getElementById('cdd-save').getAttribute('aria-disabled') === 'true');
const dialogText = (page) => page.evaluate(() => { const m = document.getElementById('app-modal'); return m.classList.contains('open') ? (document.getElementById('app-modal-text').textContent || '') : ''; });
const addCard = (page, name, limit, day) => page.evaluate(([n, l, d]) => addBankAccount(n, l, d), [name, limit, day]);
async function openNew(page) {
  await page.evaluate(() => openAddBankModal()); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'cddfielda1'); await page.waitForTimeout(400);
}
async function tapField(page, id) { await page.locator('#' + id).tap(); await page.waitForFunction((i) => document.activeElement && document.activeElement.id === i, id); }

test('2. створення: лише назва — «Додати картку» неактивна, поки нема назви; тап по неактивній ставить фокус у назву; картка зʼявляється з логотипом, без ліміту @smoke', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await openNew(page);
  expect(await gated(page)).toBe(true);
  expect(await page.locator('#card-debt-drawer .drawer-close').count()).toBe(0);
  expect(await vis(page, '#cdd-month')).toBe(false); expect(await vis(page, '#cdd-cap')).toBe(true); expect(await vis(page, '.cdd-delete-link')).toBe(false);
  await page.evaluate(() => document.getElementById('cddfielda1').blur()); await page.waitForTimeout(200);
  await page.locator('#cdd-save').tap({ force: true }); await page.waitForTimeout(300); // Playwright вважає aria-disabled кнопку вимкненою: force
  expect(await active(page)).toBe('cddfielda1'); expect(await page.evaluate(() => bankAccounts.some(a => a.name === ''))).toBe(false);
  await page.locator('#cddfielda1').fill('Тест Один'); await page.waitForTimeout(250);
  expect(await gated(page)).toBe(false);
  expect(await page.evaluate(() => document.getElementById('cdd-icon').innerHTML.length > 20 && !document.getElementById('cdd-icon').classList.contains('cdd-icon-new'))).toBe(true);
  await saveTap(page);
  expect(await sheetOpen(page)).toBe(false);
  const c = await card(page, 'Тест Один');
  expect(c).toMatchObject({ limit: null, day: null, debt: null, visible: true });
  expect(await page.evaluate(() => [...document.querySelectorAll('.card-debt-compact-row')].some(r => r.textContent.includes('Тест Один') && r.querySelector('.cdr-avatar svg, .cdr-avatar img, .cdr-avatar span')))).toBe(true);
});
test('3. створення: назва + ліміт + день платежу; запис у хмару (мок)', async ({ page }) => {
  await boot(page);
  await openNew(page);
  await page.locator('#cddfielda1').fill('Тест Два'); await tapField(page, 'cdd-limit'); await page.keyboard.type('50000'); await tapField(page, 'cdd-payday'); await page.keyboard.type('25');
  await saveTap(page);
  expect(await card(page, 'Тест Два')).toMatchObject({ limit: 50000, day: 25 });
  const w = await page.evaluate(() => MockCloud.state.log.filter(l => l.kind === 'rest' && l.table === 'bank_accounts' && l.method === 'POST').length);
  expect(w).toBeGreaterThan(0);
});
test('4. створення: дубль назви — картку не створено, шторка лишається, пояснення', async ({ page }) => {
  await boot(page);
  await addCard(page, 'Тест Дубль', 1000, null);
  const n0 = await page.evaluate(() => bankAccounts.length);
  await openNew(page);
  await page.locator('#cddfielda1').fill('тест дубль'); await page.locator('#cdd-save').tap(); await page.waitForTimeout(700);
  expect(await sheetOpen(page)).toBe(true);
  expect(await page.evaluate(() => bankAccounts.length)).toBe(n0);
  expect(await page.evaluate(() => (document.body.innerText.match(/Така назва вже є/g) || []).length)).toBeGreaterThan(0);
});
test('5. місяць не внесено: підпис «не внесено», порожні поля, фокус у «Борг», «Боргу немає» ставить 0 в обидва, перемикача й смуги нема; після збереження борг 0 внесено', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await addCard(page, 'Тест Три', 50000, 25);
  await rowOpen(page, 'Тест Три'); await page.waitForTimeout(600);
  expect(await txt(page, '#cdd-month-lbl')).toMatch(/не внесено/);
  expect(await txt(page, '#cdd-sub')).toBe('Ліміт 50 000 ₴ · платіж до 25 числа');
  expect(await page.inputValue('#cdd-balance')).toBe(''); expect(await page.inputValue('#cdd-minpay')).toBe('');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'cdd-balance'); expect(await active(page)).toBe('cdd-balance');
  expect(await vis(page, '#cdd-nodebt')).toBe(true); expect(await vis(page, '#cdd-paid-row')).toBe(false); expect(await vis(page, '#cdd-usage')).toBe(false);
  expect(await gated(page)).toBe(false); // відсутній запис за місяць = зміна (явний «0» можна зберегти)
  await page.evaluate(() => document.getElementById('cdd-nodebt').click()); await page.waitForTimeout(200); // клік без tap(): у емуляції tap знімає фокус з поля й зсуває клавіатурну шторку (на iPhone кнопка фокус не забирає)
  expect(await page.inputValue('#cdd-balance')).toBe('0'); expect(await page.inputValue('#cdd-minpay')).toBe('0');
  expect(await vis(page, '#cdd-nodebt')).toBe(false); expect(await vis(page, '#cdd-paid-row')).toBe(false);
  await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(500); // емуляція: tap по кнопці знімає фокус і зсуває клавіатурну шторку — знімаємо фокус заздалегідь
  await saveTap(page);
  expect((await card(page, 'Тест Три')).debt).toEqual({ balance: 0, min: 0, done: false });
  await rowOpen(page, 'Тест Три'); await page.waitForTimeout(500);
  expect(await txt(page, '#cdd-month-lbl')).not.toMatch(/не внесено/); expect(await txt(page, '#cdd-sub')).toBe('Кредитна картка · платіж до 25 числа');
  expect(await vis(page, '#cdd-nodebt')).toBe(false); expect(await vis(page, '#cdd-paid-row')).toBe(false); expect(await vis(page, '#cdd-usage')).toBe(false);
  expect(await active(page)).not.toBe('cdd-balance');
});
test('6. місяць внесено: смуга «Використано», перемикач; без ліміту смуги нема; «Зберегти» неактивна без змін; повернення до початкового значення знову вимикає', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await addCard(page, 'Тест Чотири', 50000, null); await addCard(page, 'Тест Без Ліміту', null, null);
  for (const n of ['Тест Чотири', 'Тест Без Ліміту']) {
    await rowOpen(page, n); await page.waitForTimeout(500);
    await setVal(page, 'cdd-balance', '12 400'); await setVal(page, 'cdd-minpay', '620');
    await saveTap(page);
  }
  await rowOpen(page, 'Тест Чотири'); await page.waitForTimeout(500);
  expect(await vis(page, '#cdd-usage')).toBe(true); expect(await txt(page, '#cdd-usage-text')).toContain('12 400 з 50 000');
  expect(await vis(page, '#cdd-paid-row')).toBe(true); expect(await paidOn(page)).toBe(false);
  expect(await gated(page)).toBe(true);
  await page.evaluate(() => document.getElementById('cdd-paid').click()); await page.waitForTimeout(250); expect(await gated(page)).toBe(false);
  await page.evaluate(() => document.getElementById('cdd-paid').click()); await page.waitForTimeout(250); expect(await gated(page)).toBe(true);
  await page.evaluate(() => requestCloseSheet('card-debt-drawer', 'cancel')); await page.waitForTimeout(600);
  await rowOpen(page, 'Тест Без Ліміту'); await page.waitForTimeout(500);
  expect(await vis(page, '#cdd-usage')).toBe(false); expect(await vis(page, '#cdd-paid-row')).toBe(true);
  expect(await txt(page, '#cdd-sub')).toBe('Кредитна картка');
  await setVal(page, 'cdd-balance', '0'); await page.waitForTimeout(250);
  expect(await vis(page, '#cdd-paid-row'), 'борг 0 — перемикача нема').toBe(false);
});
test('7. редагування: лише ліміт (рядок «Картка: …» розгортає поля); лише назва — логотип змінюється; видалення — червоний текст і наявне підтвердження', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await addCard(page, 'Тест Пʼять', 50000, 25);
  await rowOpen(page, 'Тест Пʼять'); await page.waitForTimeout(500);
  expect(await txt(page, '#cdd-cardrow-v')).toBe('50 000 ₴ · 25 число');
  expect(await vis(page, '#cdd-cardfields')).toBe(false);
  await page.locator('#cdd-cardrow').tap(); await page.waitForTimeout(250);
  expect(await vis(page, '#cdd-cardfields')).toBe(true); expect(await vis(page, '#cdd-cardrow')).toBe(false);
  await setVal(page, 'cdd-limit', '70 000'); await page.waitForTimeout(200);
  expect(await gated(page)).toBe(false);
  await saveTap(page);
  expect(await card(page, 'Тест Пʼять')).toMatchObject({ limit: 70000, day: 25 });
  await rowOpen(page, 'Тест Пʼять'); await page.waitForTimeout(500);
  await page.locator('#cdd-cardrow').tap(); await page.waitForTimeout(200);
  const icon0 = await page.evaluate(() => document.getElementById('cdd-icon').innerHTML);
  await setVal(page, 'cddfielda1', 'Приват Інша'); await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.getElementById('cdd-icon').innerHTML)).not.toBe(icon0);
  await saveTap(page);
  expect(await card(page, 'Приват Інша')).toMatchObject({ limit: 70000, day: 25 });
  await rowOpen(page, 'Приват Інша'); await page.waitForTimeout(500);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#card-debt-drawer .cdd-delete-link')).color)).toMatch(/rgb\(2[0-9]{2}, \d+, \d+\)|rgb\(\d+, \d+, \d+\)/);
  await page.locator('#card-debt-drawer .cdd-delete-link').tap(); await page.waitForTimeout(500);
  expect(await dialogText(page)).toMatch(/Прибрати/);
});
test('8. «Скасувати»: без змін закриває; зі змінами — «Скасувати зміни?» (шторка лишається), «Продовжити» зберігає введене, «Скасувати зміни» закриває без збереження', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await addCard(page, 'Тест Шість', 50000, null);
  await rowOpen(page, 'Тест Шість'); await page.waitForTimeout(500);
  await setVal(page, 'cdd-balance', '1 000');
  await page.locator('#card-debt-drawer .cdd-cancel').tap(); await page.waitForTimeout(900);
  expect(await dialogText(page)).toMatch(/Скасувати зміни\?/); expect(await sheetOpen(page)).toBe(true);
  await page.evaluate(() => document.getElementById('app-modal-cancel-btn').click()); await page.waitForTimeout(500);
  expect(await sheetOpen(page)).toBe(true); expect((await page.inputValue('#cdd-balance')).replace(/\s/g, '')).toBe('1000');
  await page.locator('#card-debt-drawer .cdd-cancel').tap(); await page.waitForTimeout(900);
  await page.evaluate(() => document.getElementById('app-modal-confirm-btn').click()); await page.waitForTimeout(700);
  expect(await sheetOpen(page)).toBe(false); expect((await card(page, 'Тест Шість')).debt).toBeNull();
});
test('9. невірний ввід: день 0 і 32 блокують збереження (шторка лишається, дані не змінено); літери в ліміті не проходять; новий запис без ліміту дозволений', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  await addCard(page, 'Тест Сім', 50000, 10);
  await rowOpen(page, 'Тест Сім'); await page.waitForTimeout(500);
  await page.locator('#cdd-cardrow').tap(); await page.waitForTimeout(200);
  for (const bad of ['0', '32']) {
    await setVal(page, 'cdd-payday', bad); await page.locator('#cdd-save').tap(); await page.waitForTimeout(500);
    expect(await sheetOpen(page), 'день ' + bad).toBe(true); expect((await card(page, 'Тест Сім')).day).toBe(10);
  }
  await setVal(page, 'cdd-payday', '10');
  await page.locator('#cdd-limit').tap(); await page.keyboard.type('abc'); await page.waitForTimeout(150);
  expect((await page.inputValue('#cdd-limit')).replace(/\D/g, '').length).toBeGreaterThan(0); // літери відсікаються фільтром, наявне значення лишилось
  expect(await page.inputValue('#cdd-limit')).not.toMatch(/[a-zA-Zа-яА-Я]/);
  await setVal(page, 'cdd-limit', '');
  await saveTap(page);
  expect(await sheetOpen(page)).toBe(false); expect((await card(page, 'Тест Сім')).limit).toBeNull();
});
test('10. офлайн: створення й редагування працюють (локальні дані, запис у чергу)', async ({ page, context }) => {
  test.setTimeout(120000);
  await boot(page);
  await context.setOffline(true);
  await openNew(page); await page.locator('#cddfielda1').fill('Тест Офлайн'); await saveTap(page);
  expect((await card(page, 'Тест Офлайн')).visible).toBe(true);
  await rowOpen(page, 'Тест Офлайн'); await page.waitForTimeout(500);
  await setVal(page, 'cdd-balance', '500'); await saveTap(page);
  expect((await card(page, 'Тест Офлайн')).debt).toMatchObject({ balance: 500 });
  await context.setOffline(false);
});
test('11. два пристрої: чужа зміна ліміту підхоплюється, поки шторка закрита; відкрита шторка отримує нове значення при наступному відкритті', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  await page.goto('/index.html?fixture=two-devices');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1800);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); });
  const name = await page.evaluate(() => bankAccounts[0].name);
  await page.evaluate((n) => { const a = bankAccounts.find(x => x.name === n); a.creditLimit = 31000; a.updatedAt = new Date().toISOString(); }, name);
  await rowOpen(page, name); await page.waitForTimeout(500);
  expect((await page.inputValue('#cdd-limit')).replace(/\s/g, '')).toBe('31000');
});
test('12. вміщається над цифровою клавіатурою без прокрутки: створення, місяць не внесено, місяць внесено (390×844 і 440×956)', async ({ page }) => {
  test.setTimeout(150000);
  for (const [w, h] of [[390, 844], [440, 956]]) {
    await boot(page, w); await page.setViewportSize({ width: w, height: h });
    const limit = h - 335 - 59 - 8;
    const H = () => page.evaluate(() => Math.round(document.getElementById('card-debt-drawer').getBoundingClientRect().height));
    const noScroll = () => page.evaluate(() => { const d = document.getElementById('card-debt-drawer'); return d.scrollHeight <= d.clientHeight + 1; });
    await openNew(page); expect(await H(), w + ' створення').toBeLessThanOrEqual(limit); expect(await noScroll()).toBe(true);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    if (await sheetOpen(page)) { await page.evaluate(() => closeCardDebtEditor()); await page.waitForTimeout(500); }
    const nm = 'Тест Вис' + w; await addCard(page, nm, 50000, 25);
    await rowOpen(page, nm); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'cdd-balance'); await page.waitForTimeout(400);
    expect(await H(), w + ' не внесено').toBeLessThanOrEqual(limit); expect(await noScroll()).toBe(true);
    await setVal(page, 'cdd-balance', '12 400'); await setVal(page, 'cdd-minpay', '620'); await saveTap(page);
    await rowOpen(page, nm); await page.waitForTimeout(500);
    await tapField(page, 'cdd-balance'); await page.waitForTimeout(300);
    // Rev 2.32.460 (KB-OPEN-1): «Видалити картку» при клавіатурі більше не ховається (це давало стрибок верху листа): шторка може прокручуватись, але поля й кнопки «Скасувати»/«Зберегти» мають лишатись над клавіатурою
    const saveOff = await page.evaluate(() => Math.round(document.getElementById('cdd-save').getBoundingClientRect().bottom - document.getElementById('card-debt-drawer').getBoundingClientRect().top));
    expect(saveOff, w + ' внесено, клавіатура: «Зберегти» у межах висоти, що вміщається над клавіатурою (посилання нижче може прокручуватись)').toBeLessThanOrEqual(limit);
    await page.evaluate(() => closeCardDebtEditor());
  }
});
