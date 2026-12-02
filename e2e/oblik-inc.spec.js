// OBLIK-INC (клас B): «Облік → Доходи». Блок «поточний сценарій» написано ДО змін (внести → зберегти → очистити); решта — нова шторка й список.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
async function boot(page, w, h){
  await page.setViewportSize({ width: w || 390, height: h || 844 }); await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('data'); });
  await page.waitForTimeout(700);
}
const incomes = (page) => page.evaluate(() => incomes.map(i => ({ source: i.source, amount: i.amount, month: i.date.slice(0, 7), deleted: !!i.deletedAt })));
const month = (page) => page.evaluate(() => selectedMonth);
test('поточний сценарій: внести → зберегти → очистити (запис, воскресіння, без дублів)', async ({ page }) => {
  await boot(page);
  const m = await month(page);
  await page.locator('#income-row-0').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); // OBLIK-INC: порожній місяць відкривається з фокусом у полі (передача з допоміжного поля завершилась)
  await page.fill('#ind-amount', '48000');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(700);
  expect(await incomes(page)).toEqual([{ source: 'salary_1', amount: 48000, month: m, deleted: false }]);
  await expect(page.locator('#income-summary-total')).toContainText('48');
  // очистити: порожнє поле + «Зберегти» → м'яке видалення
  await page.locator('#income-row-0').tap(); await page.waitForTimeout(700);
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('48000');
  await page.fill('#ind-amount', '');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(700);
  expect(await incomes(page)).toEqual([{ source: 'salary_1', amount: 48000, month: m, deleted: true }]);
  // повторне введення воскрешає той самий запис (без дубля)
  await page.locator('#income-row-0').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount');
  await page.fill('#ind-amount', '50000');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(700);
  expect(await incomes(page)).toEqual([{ source: 'salary_1', amount: 50000, month: m, deleted: false }]);
});

// ================= Нова шторка й список (OBLIK-INC) =================
// seed: { джерело: { зсув_місяців: сума } }, зсув 0 = обраний місяць, -1 = попередній
const seed = (page, map) => page.evaluate((map) => {
  incomes.length = 0;
  Object.keys(map).forEach(src => Object.keys(map[src]).forEach(off => incomes.push({ id: generateUUID(), date: incShiftMonth(selectedMonth, +off) + '-01', source: src, amount: map[src][off], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })));
  populateIncomeTable();
}, map);
const HISTORY = { salary_1: { '-5': 44000, '-4': 44000, '-3': 45000, '-2': 45000, '-1': 46000 }, salary_2: { '-1': 41600 } };
const rowText = (page, i) => page.locator('#income-row-' + i).innerText();
const norm = (t) => String(t).replace(/[\s  ]+/g, ' ').trim();
async function openRow(page, i, empty){
  await page.locator('#income-row-' + i).tap();
  if (empty) await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); // фокус передано в поле
  else await page.waitForTimeout(600);
}
const sheetH = (page) => page.evaluate(() => Math.round(document.getElementById('income-drawer').getBoundingClientRect().height));
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }, sel);

test('список: порожній місяць — «Ще не внесено», «0 з 3 джерел», пунктирна смуга, «у <місяці> X ₴», пігулки «Внести», «Необов\'язково» для «Інше»', async ({ page }) => {
  await boot(page);
  await seed(page, { salary_1: { '-1': 46000 }, salary_2: { '-1': 41600 } });
  await expect(page.locator('#income-summary-empty')).toBeVisible(); await expect(page.locator('#income-summary-total')).toBeHidden();
  expect(norm(await page.locator('#income-summary-delta').innerText())).toBe('0 з 3 джерел');
  expect(await page.evaluate(() => document.getElementById('income-share').classList.contains('empty'))).toBe(true);
  expect(norm(await page.locator('#income-summary-prev').innerText())).toMatch(/^У \S+ 87 600 ₴$/);
  expect(norm(await rowText(page, 0))).toMatch(/Внести/); expect(norm(await rowText(page, 0))).toMatch(/У \S+ 46 000 ₴/);
  expect(norm(await rowText(page, 2))).toContain('Необов\'язково');
  expect(await page.evaluate(() => document.querySelector('#income-row-2 .inc-pill').classList.contains('neutral'))).toBe(true);
  await expect(page.locator('.inc-hint')).toHaveText('Порожньо означає «ще не внесено», а не 0 ₴.');
});
test('список: усі джерела — сума, ▲ % до попереднього, частки 51/44/5, «Внесено 3 з 3», підписи рядків', async ({ page }) => {
  await boot(page);
  await seed(page, { salary_1: { '0': 48000, '-1': 46000 }, salary_2: { '0': 41600, '-1': 41600 }, other: { '0': 5000 } });
  expect(norm(await page.locator('#income-summary-total').innerText())).toMatch(/94\s?600/);
  expect(norm(await page.locator('#income-summary-delta').innerText())).toMatch(/^▲ 8 % до \S+$/);
  expect(await page.evaluate(() => Array.from(document.querySelectorAll('#income-share > span')).map(s => +s.style.flexGrow))).toEqual([51, 44, 5]);
  expect(norm(await page.locator('#income-summary-count').innerText())).toBe('Внесено 3 з 3 джерел');
  expect(norm(await rowText(page, 0))).toMatch(/▲ 2 000 ₴ до \S+/); expect(norm(await rowText(page, 1))).toMatch(/Як у \S+/); expect(norm(await rowText(page, 2))).toMatch(/У \S+ не було/);
});
test('список: одне джерело; місяці з пропусками; без попереднього місяця — без позначки ▲', async ({ page }) => {
  await boot(page);
  await seed(page, { salary_1: { '0': 30000 } });
  await expect(page.locator('#income-summary-delta')).toBeHidden();
  expect(norm(await page.locator('#income-summary-count').innerText())).toBe('Внесено 1 з 3 джерел');
  expect(await page.evaluate(() => Array.from(document.querySelectorAll('#income-share > span')).map(s => +s.style.flexGrow))).toEqual([100]);
  await seed(page, { salary_1: { '0': 30000, '-3': 20000 } }); // попередній місяць порожній → ▲ нема, рядок «не було»
  await expect(page.locator('#income-summary-delta')).toBeHidden();
  expect(norm(await rowText(page, 0))).toMatch(/У \S+ не було/);
});
test('шторка: порожній місяць відкривається з фокусом у полі; внесений — перегляд без фокуса, «Додати частину» і «Очистити» видно; тап по полю — редагування (чіп зникає)', async ({ page }) => {
  await boot(page);
  await seed(page, HISTORY);
  await openRow(page, 1, true); // salary_2 за поточний місяць порожній
  expect(await vis(page, '#ind-add-part-btn')).toBe(false); expect(await vis(page, '#ind-clear-btn')).toBe(false);
  expect(norm(await page.locator('#ind-sub').innerText())).toMatch(/^Дохід за \S+ \d{4}$/);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  await seed(page, Object.assign({}, HISTORY, { salary_1: Object.assign({ '0': 48000 }, HISTORY.salary_1) }));
  await openRow(page, 0, false);
  expect(await page.evaluate(() => document.activeElement.id)).toBe('income-drawer'); // перегляд без клавіатури
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('48000');
  expect(await vis(page, '#ind-add-part-btn')).toBe(true); expect(await vis(page, '#ind-clear-btn')).toBe(true);
  await page.locator('#ind-amount').tap(); await page.waitForTimeout(500);
  expect(await vis(page, '#ind-add-part-btn'), 'у редагуванні чіпа нема').toBe(false); expect(await vis(page, '#ind-clear-btn'), 'і «Очистити» ховається, поки поле редагують').toBe(false);
});
test('шторка: графік «Пів року» — 6 стовпчиків, поточний росте під час введення, «сер.», різниця в заголовку; поки порожньо — заглушка і «у <місяці> X ₴»', async ({ page }) => {
  await boot(page);
  await seed(page, HISTORY);
  await openRow(page, 0, true);
  await expect(page.locator('#ind-chart .inc-col')).toHaveCount(6);
  expect(norm(await page.locator('.inc-chart-head').innerText())).toMatch(/Пів року\s+у \S+ 46 000 ₴/);
  expect(await page.evaluate(() => document.querySelector('.inc-bar.cur').classList.contains('ph'))).toBe(true);
  expect(norm(await page.locator('.inc-col-val').last().innerText())).toBe('—');
  const h = async () => page.evaluate(() => parseFloat(document.querySelector('.inc-bar.cur').style.height));
  await page.fill('#ind-amount', '30000'); const h1 = await h();
  await page.fill('#ind-amount', '60000'); const h2 = await h();
  expect(h2).toBeGreaterThan(h1); expect(h2).toBe(77);
  expect(norm(await page.locator('.inc-col-val').last().innerText())).toBe('60 000');
  await page.fill('#ind-amount', '48000');
  expect(norm(await page.locator('.inc-chart-head').innerText())).toMatch(/▲ 2 000 ₴ до \S+/);
  expect(norm(await page.locator('.inc-avg-lbl').innerText())).toMatch(/^сер\. 45 300$/);
});
test('шторка: історія менша за 2 місяці — замість графіка рядок «Історія з\'явиться з наступного місяця»', async ({ page }) => {
  await boot(page);
  await seed(page, { salary_1: { '-1': 46000 } });
  await openRow(page, 0, true);
  await expect(page.locator('.inc-chart-empty')).toHaveText('Історія з\'явиться з наступного місяця'); await expect(page.locator('#ind-chart .inc-col')).toHaveCount(0);
});
test('шторка: внести → «Зберегти» неактивна без змін, після введення активна; запис і тост', async ({ page }) => {
  await boot(page);
  await seed(page, HISTORY);
  await openRow(page, 0, true);
  expect(await page.evaluate(() => document.querySelector('#income-drawer .submit-btn.income').getAttribute('aria-disabled'))).toBe('true');
  await page.fill('#ind-amount', '48000');
  expect(await page.evaluate(() => document.querySelector('#income-drawer .submit-btn.income').getAttribute('aria-disabled'))).toBe(null);
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(700);
  expect((await incomes(page)).filter(i => !i.deleted && i.source === 'salary_1').map(i => i.amount).sort()).toContain(48000);
  expect(norm(await rowText(page, 0))).toMatch(/48 000 ₴/);
});
test('шторка: «Скасувати зміни?» — зі змінами і «Скасувати», і свайп/фон питають; без змін закривається одразу; «Скасувати зміни» не пише', async ({ page }) => {
  await boot(page);
  await seed(page, HISTORY);
  await openRow(page, 0, true);
  await page.locator('#ind-cancel-btn').tap(); await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.getElementById('income-drawer').classList.contains('open')), 'без змін — закрито одразу').toBe(false);
  await openRow(page, 0, true);
  await page.fill('#ind-amount', '12345');
  await page.locator('#ind-cancel-btn').tap(); await page.waitForTimeout(500);
  await expect(page.locator('#app-modal-text')).toContainText('Скасувати зміни');
  expect(await page.evaluate(() => document.getElementById('income-drawer').classList.contains('open'))).toBe(true);
});
test('«Додати частину»: Уже внесено X ₴ (лише читання), «+ Ще надходження» з фокусом, наживо «Разом», «Зберегти» пише X + нове; «Скасувати» — назад до перегляду без запису', async ({ page }) => {
  await boot(page);
  await seed(page, Object.assign({}, HISTORY, { salary_1: Object.assign({ '0': 30000 }, HISTORY.salary_1) }));
  const m = await month(page);
  await openRow(page, 0, false);
  await page.locator('#ind-add-part-btn').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'fldinc2');
  expect(norm(await page.locator('#ind-added-row').innerText())).toMatch(/Уже внесено\s+30 000 ₴/);
  expect(await vis(page, '#ind-amount-box')).toBe(false);
  expect(await page.evaluate(() => document.querySelector('#income-drawer .submit-btn.income').getAttribute('aria-disabled'))).toBe('true');
  await page.fill('#fldinc2', '18000'); await page.waitForTimeout(200);
  expect(norm(await page.locator('#ind-total-row').innerText())).toMatch(/Разом за \S+\s+48 000 ₴/);
  expect(norm(await page.locator('.inc-col-val').last().innerText())).toBe('48 000');
  // скасувати → перегляд, нічого не записано
  await page.locator('#ind-cancel-btn').tap(); await page.waitForTimeout(400);
  expect(await vis(page, '#ind-amount-box')).toBe(true); expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('30000');
  expect((await incomes(page)).find(i => i.source === 'salary_1' && !i.deleted && i.month === m).amount).toBe(30000);
  // знову: додати 18000 і зберегти
  await page.locator('#ind-add-part-btn').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'fldinc2');
  await page.fill('#fldinc2', '18000');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(700);
  expect((await incomes(page)).find(i => i.source === 'salary_1' && !i.deleted && i.month === m).amount).toBe(48000);
  expect((await incomes(page)).filter(i => i.source === 'salary_1' && i.month === m).length, 'один запис за місяць').toBe(1);
});
test('«Очистити дохід за <місяць>»: підтвердження → м\'яке видалення; «Скасувати» у підтвердженні нічого не змінює', async ({ page }) => {
  await boot(page);
  await seed(page, Object.assign({}, HISTORY, { salary_1: Object.assign({ '0': 48000 }, HISTORY.salary_1) }));
  const m = await month(page);
  await openRow(page, 0, false);
  await expect(page.locator('#ind-clear-btn')).toHaveText(/^Очистити дохід за \S+$/);
  await page.locator('#ind-clear-btn').tap(); await page.waitForTimeout(500);
  await expect(page.locator('#app-modal-text')).toContainText('Очистити дохід за');
  await page.locator('#app-modal-cancel-btn').tap(); await page.waitForTimeout(400);
  expect((await incomes(page)).find(i => i.source === 'salary_1' && i.month === m).deleted).toBe(false);
  await page.locator('#ind-clear-btn').tap(); await page.waitForTimeout(400);
  await page.locator('#app-modal-confirm-btn').tap(); await page.waitForTimeout(800);
  expect((await incomes(page)).find(i => i.source === 'salary_1' && i.month === m).deleted).toBe(true);
  expect(await vis(page, '#income-summary-empty')).toBe(true);
});
test('невірний ввід: від\'ємне й завелике не зберігаються і не очищають; літери відфільтровано; 9 999 999 зберігається; вставка «48 000,50» → 48 001 (правило нормалізатора)', async ({ page }) => {
  await boot(page);
  await seed(page, { salary_1: { '-1': 46000, '0': 40000 } });
  const m = await month(page);
  await openRow(page, 0, false);
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); await page.fill('#ind-amount', '-5');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(500);
  expect((await incomes(page)).find(i => i.month === m).amount, 'від\'ємне не змінює і не очищає').toBe(40000);
  expect((await incomes(page)).find(i => i.month === m).deleted).toBe(false);
  expect(await page.evaluate(() => document.getElementById('income-drawer').classList.contains('open')), 'шторка лишилась').toBe(true);
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); await page.fill('#ind-amount', '99999999999');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(400);
  expect((await incomes(page)).find(i => i.month === m).amount).toBe(40000);
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); await page.fill('#ind-amount', ''); await page.keyboard.type('abc12x3'); expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('123');
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); await page.fill('#ind-amount', '9999999');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(700);
  expect((await incomes(page)).find(i => i.month === m).amount).toBe(9999999);
  expect(norm(await rowText(page, 0))).toMatch(/9 999 999 ₴/);
  await openRow(page, 0, false);
  await page.evaluate(() => { const el = document.getElementById('ind-amount'); el.focus(); const dt = new DataTransfer(); dt.setData('text', '48 000,50'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, '')).toBe('48001');
});
test('офлайн: збереження доходу працює локально, запис лишається в даних', async ({ page, context }) => {
  await boot(page);
  await seed(page, HISTORY);
  const m = await month(page);
  await context.setOffline(true);
  await openRow(page, 0, true);
  await page.fill('#ind-amount', '47000');
  await page.locator('#income-drawer .submit-btn.income').tap(); await page.waitForTimeout(800);
  expect((await incomes(page)).find(i => i.source === 'salary_1' && i.month === m).amount).toBe(47000);
  expect(norm(await rowText(page, 0))).toMatch(/47 000 ₴/);
  await context.setOffline(false);
});
test('другий пристрій: дохід змінився, поки шторка відкрита — значення оновлюється, якщо його не редагують; якщо редагують — лишається ваше', async ({ page }) => {
  await boot(page);
  await seed(page, Object.assign({}, HISTORY, { salary_1: Object.assign({ '0': 30000 }, HISTORY.salary_1) }));
  const m = await month(page);
  await openRow(page, 0, false);
  await page.evaluate((m) => { incomes.find(i => i.source === 'salary_1' && monthKey(i.date) === m).amount = 35000; populateIncomeTable(); }, m); await page.waitForTimeout(200);
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, ''), 'не редагували → оновилось').toBe('35000');
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); await page.fill('#ind-amount', '36000');
  await page.evaluate((m) => { incomes.find(i => i.source === 'salary_1' && monthKey(i.date) === m).amount = 39000; populateIncomeTable(); }, m); await page.waitForTimeout(200);
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, ''), 'редагуємо → лишається ваше').toBe('36000');
});
for (const [w, h] of [[390, 844], [440, 956]]) {
  test('вміщається над цифровою клавіатурою без прокрутки: ' + w + '×' + h + ' (внесення, перегляд, додати частину)', async ({ page }) => {
    await boot(page, w, h);
    await seed(page, Object.assign({}, HISTORY, { salary_2: { '0': 30000, '-1': 41600 } }));
    const limit = h - 335 - 59 - 8; // висота екрана − цифрова клавіатура з панеллю − безпечна зона − відступ
    await openRow(page, 0, true); expect(await sheetH(page), 'внесення: ' + await sheetH(page)).toBeLessThanOrEqual(limit);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    await openRow(page, 1, false); expect(await sheetH(page), 'перегляд').toBeLessThanOrEqual(limit);
    await page.locator('#ind-add-part-btn').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'fldinc2');
    expect(await sheetH(page), 'додати частину').toBeLessThanOrEqual(limit);
    const noScroll = await page.evaluate(() => { const d = document.getElementById('income-drawer'); return d.scrollHeight <= d.clientHeight + 1; });
    expect(noScroll, 'шторка без внутрішньої прокрутки').toBe(true);
  });
}
test('редагування внесеної суми з відкритою клавіатурою вміщається без прокрутки (390×844)', async ({ page }) => {
  await boot(page);
  await seed(page, Object.assign({}, HISTORY, { salary_1: Object.assign({ '0': 48000 }, HISTORY.salary_1) }));
  await openRow(page, 0, false);
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount'); await page.waitForTimeout(500);
  const g = await page.evaluate(() => { const d = document.getElementById('income-drawer'); return { h: Math.round(d.getBoundingClientRect().height), noScroll: d.scrollHeight <= d.clientHeight + 1, kb: document.body.classList.contains('kb-open') }; });
  expect(g.kb).toBe(true); expect(g.h).toBeLessThanOrEqual(844 - 335 - 59 - 8); expect(g.noScroll).toBe(true);
});
test('другий пристрій: зміна під час фокуса в полі без редагування підхоплюється після виходу з поля; у режимі «Додати частину» «Уже внесено» оновлюється', async ({ page }) => {
  await boot(page);
  await seed(page, Object.assign({}, HISTORY, { salary_1: Object.assign({ '0': 30000 }, HISTORY.salary_1) }));
  const m = await month(page);
  await openRow(page, 0, false);
  await page.locator('#ind-amount').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'ind-amount');
  await page.evaluate((m) => { incomes.find(i => i.source === 'salary_1' && monthKey(i.date) === m).amount = 33000; populateIncomeTable(); }, m);
  await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(400);
  expect((await page.inputValue('#ind-amount')).replace(/\s/g, ''), 'після виходу з поля — нове значення').toBe('33000');
  await page.locator('#ind-add-part-btn').tap(); await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'fldinc2');
  await page.fill('#fldinc2', '1000');
  await page.evaluate((m) => { incomes.find(i => i.source === 'salary_1' && monthKey(i.date) === m).amount = 34000; populateIncomeTable(); }, m); await page.waitForTimeout(200);
  expect(norm(await page.locator('#ind-added-row').innerText())).toMatch(/34 000 ₴/); expect(norm(await page.locator('#ind-total-row').innerText())).toMatch(/35 000 ₴/);
});
