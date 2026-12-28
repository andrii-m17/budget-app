// AMOUNT-EDIT (Rev 2.32.552, MT-03): заміна суми не склеює стару й нову; вставка зважає на курсор; пробіли тисяч під час набору. Мок хмари, синтетичні суми.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test.use({ hasTouch: true });
const sp = (s) => String(s).replace(/[  ]/g, ' ');
async function boot(page){
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
}
// Відкриває редагування першої витрати Журналу й ставить їй суму 1 477 (без збереження)
async function openEdit(page){
  await page.evaluate(() => { switchTab('vytraty'); openJournal(); });
  await page.waitForTimeout(700);
  const id = await page.evaluate(() => document.querySelector('.expense-row[data-rec-id]').getAttribute('data-rec-id'));
  await page.evaluate(i => startEditRecord('expense', i), id); await page.waitForTimeout(600);
  const sel = '#edit-amount-' + id;
  await page.$eval(sel, el => { el.value = formatThousands(1477); });
  return { id, sel };
}
const val = (page, sel) => page.$eval(sel, el => el.value).then(sp);
async function paste(page, sel, text){
  await page.evaluate(([s, t]) => { const el = document.querySelector(s); const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [sel, text]);
}

test('A1 автозаповнення (fill: виділити все → фокус → вставити) замінює суму, а не дописує', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.fill(sel, '1484');
  expect(await val(page, sel)).toBe('1 484');
});

test('A2 дотик до поля з сумою виділяє її всю; перша цифра замінює', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.tap(sel); await page.waitForTimeout(150);
  const s = await page.$eval(sel, el => [el.selectionStart, el.selectionEnd, el.value.length]);
  expect(s[0]).toBe(0); expect(s[1]).toBe(s[2]);
  await page.keyboard.insertText('1484'); // так вставляє підказка клавіатури
  expect(await val(page, sel)).toBe('1 484');
});

test('A3 другий дотик ставить курсор для точкового виправлення', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.tap(sel); await page.waitForTimeout(450);
  await page.$eval(sel, el => el.setSelectionRange(1, 1)); // другий дотик після «1»
  await page.keyboard.insertText('0');
  expect(await val(page, sel)).toBe('10 477');
});

test('A4 десктоп: Tab у поле суми й набір замінюють суму', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  const prev = await page.evaluate(s => { const all = Array.from(document.querySelectorAll('input,select,textarea')).filter(e => e.offsetParent); return all[all.indexOf(document.querySelector(s)) - 1].id; }, sel);
  await page.focus('#' + prev); await page.keyboard.press('Tab');
  await page.keyboard.type('500');
  expect(await val(page, sel)).toBe('500');
});

test('A5 вставка цифр у позицію курсора: «12» + «00» = 1 200', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.focus(sel); await page.$eval(sel, el => { el.value = '12'; el.setSelectionRange(2, 2); });
  await paste(page, sel, '00');
  expect(await val(page, sel)).toBe('1 200');
});

test('A6 вставка повної суми «1 484,50 ₴» замінює поле й округлює до 1 485', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.focus(sel); await page.$eval(sel, el => el.setSelectionRange(2, 2));
  await paste(page, sel, '1 484,50 ₴');
  expect(await val(page, sel)).toBe('1 485');
});

test('A7 нечислова вставка не змінює поле', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.focus(sel);
  await paste(page, sel, 'кава');
  expect(await val(page, sel)).toBe('1 477');
});

test('A8 набір: пробіли тисяч одразу, нуль на початку прибирається, літери ігноруються', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(400);
  await page.fill('#f-amount', '');
  await page.focus('#f-amount');
  await page.keyboard.type('0012a345');
  expect(await val(page, '#f-amount')).toBe('12 345');
});

test('A9 більше 10 цифр не друкується', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(400);
  await page.fill('#f-amount', '');
  await page.focus('#f-amount');
  await page.keyboard.type('12345678901');
  expect(await val(page, '#f-amount')).toBe('1 234 567 890');
});

test('A10 збереження після заміни: у записі 1 484', async ({ page }) => {
  await boot(page); const { id, sel } = await openEdit(page);
  await page.fill(sel, '1484');
  await page.locator('.expense-row[data-rec-id="' + id + '"]:visible .rce-save').click({ timeout: 5000 });
  await page.waitForFunction(i => expenses.find(e => String(e.id) === String(i)).amount === 1484, id, { timeout: 5000 });
});

test('A11 фізична клавіатура: «12,50» не стає 1 250 — на виході з поля 13', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(400);
  await page.fill('#f-amount', '');
  await page.focus('#f-amount'); await page.keyboard.type('12,50');
  expect(await val(page, '#f-amount')).toBe('12,50');
  await page.evaluate(() => document.activeElement.blur());
  expect(await val(page, '#f-amount')).toBe('13');
});

test('A12 понад 10 цифр посередині: попереднє значення й курсор лишаються', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(400);
  await page.fill('#f-amount', '1234567890');
  await page.$eval('#f-amount', el => el.setSelectionRange(2, 2));
  await page.keyboard.insertText('5');
  expect(await val(page, '#f-amount')).toBe('1 234 567 890');
  expect(await page.$eval('#f-amount', el => el.selectionEnd)).toBe(2);
});

test('A13 ОЧ: «Загальна сума» — вставка «00» після «12» = 1 200; «Місяців» без пробілів і як раніше', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => openAddInstallmentModal()); await page.waitForTimeout(700);
  await page.focus('#idd-initial'); await page.$eval('#idd-initial', el => { el.value = '12'; el.setSelectionRange(2, 2); });
  await paste(page, '#idd-initial', '00');
  expect(await val(page, '#idd-initial')).toBe('1 200');
  await page.fill('#idd-term', '');
  await page.focus('#idd-term'); await page.keyboard.type('12a');
  expect(await val(page, '#idd-term')).toBe('12');
});

test('A14 складання тексту (Android): під час складання не форматується, після — пробіли й чернетка', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => switchTab('vytraty')); await page.waitForTimeout(400);
  await page.fill('#f-amount', '');
  await page.evaluate(() => {
    const el = document.getElementById('f-amount'); el.focus();
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    el.value = '1484';
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: '1484' }));
    window.__duringComposition = el.value;
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '1484' }));
  });
  expect(await page.evaluate(() => window.__duringComposition)).toBe('1484');
  expect(await val(page, '#f-amount')).toBe('1 484');
  expect(sp(await page.evaluate(() => JSON.parse(localStorage.getItem('budget_expense_draft_v1') || '{}').amount || ''))).toBe('1 484');
});

// Rev 2.32.829 (OCH-ANCHOR 3, №12): другий дотик у кінець числа невдовзі після першого не має знову виділяти всю суму
async function tapTwice(page, gap){
  await boot(page); const { sel } = await openEdit(page);
  await page.$eval(sel, el => { el.value = '847'; });
  await page.tap(sel); await page.waitForTimeout(gap);
  const box = await page.locator(sel).boundingBox();
  await page.tap(sel, { position: { x: box.width - 4, y: box.height / 2 } });
  await page.waitForTimeout(60);
  await page.keyboard.insertText('3');
  return val(page, sel);
}
[130, 270].forEach(gap => test('A-829 швидкий другий дотик (' + gap + ' мс) ставить курсор: 847 → 8 473', async ({ page }) => {
  expect(await tapTwice(page, gap)).toBe('8 473');
}));
test('A-829 повільний другий дотик: 847 → 8 473', async ({ page }) => {
  expect(await tapTwice(page, 600)).toBe('8 473');
});
test('A-829 один дотик і цифра: уся сума замінюється', async ({ page }) => {
  await boot(page); const { sel } = await openEdit(page);
  await page.$eval(sel, el => { el.value = '847'; });
  await page.tap(sel); await page.waitForTimeout(150);
  await page.keyboard.insertText('3');
  expect(await val(page, sel)).toBe('3');
});
