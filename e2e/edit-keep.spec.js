// EDIT-KEEP (Rev 2.32.568, C): спільний Журнал, мок хмари з двома пристроями (fixture two-devices).
// K1: оновлення Журналу із синхронізації (інша людина змінила ІНШИЙ запис) не стирає незбережені поля відкритої форми редагування.
// K2: те саме, поки курсор ще в полі назви (перемальовування під час фокуса).
// K3: інша людина змінила САМЕ редагований запис: форма не змінюється, а після «Скасувати» нова сума з'являється одразу, без «Сервіс → Оновити».
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');

async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=two-devices');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && typeof cloudFamilyId !== 'undefined' && !!cloudFamilyId && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(2500);
  await page.evaluate(() => switchTab('vytraty'));
}
const amountOf = (page, id) => page.evaluate((i) => { const e = expenses.find(x => x.id === i); return e ? e.amount : null; }, id);
// Два різні видимі записи короткого Журналу: перший редагуємо, другий змінює «інший пристрій».
async function twoIds(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('#records-list .expense-row[data-rec-id]')).map(r => r.getAttribute('data-rec-id')).slice(0, 2));
}
async function openEdit(page, id) {
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
}

test('K1: зміна іншого запису з другого пристрою не стирає нову назву у відкритій формі', async ({ page }) => {
  await boot(page);
  const [mine, other] = await twoIds(page);
  expect(other).toBeTruthy();
  await openEdit(page, mine);
  const field = page.locator('#edtfielda1-' + mine);
  await field.fill('Нова назва K1');
  await field.blur();
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7101 } }), other);
  await expect.poll(() => amountOf(page, other), { timeout: 8000 }).toBe(7101); // синхронізація справді відбулась
  await page.waitForTimeout(500);
  await expect(page.locator('#edtfielda1-' + mine)).toHaveValue('Нова назва K1');
  expect(await page.evaluate(() => activeEditDirty())).toBe(true); // «Зберегти» лишається активною
});

test('K2: те саме, поки курсор у полі назви', async ({ page }) => {
  await boot(page);
  const [mine, other] = await twoIds(page);
  await openEdit(page, mine);
  const field = page.locator('#edtfielda1-' + mine);
  await field.fill('Нова назва K2');
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7102 } }), other);
  await expect.poll(() => amountOf(page, other), { timeout: 8000 }).toBe(7102);
  await page.waitForTimeout(500);
  await page.locator('#edtfielda1-' + mine).blur();
  await page.waitForTimeout(500); // відкладене перемальовування після виходу з поля
  await expect(page.locator('#edtfielda1-' + mine)).toHaveValue('Нова назва K2');
});

test('K3: після «Скасувати» відкладена зміна того самого запису з’являється одразу', async ({ page }) => {
  await boot(page);
  const [mine] = await twoIds(page);
  await openEdit(page, mine);
  const before = await amountOf(page, mine);
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7103 } }), mine);
  await page.waitForTimeout(4000); // перевірка пройшла, запис утримано, бо форма відкрита
  expect(await amountOf(page, mine)).toBe(before);
  await page.locator('.record-edit-panel .rce-cancel').click();
  await expect.poll(() => amountOf(page, mine), { timeout: 6000 }).toBe(7103);
  await expect(page.locator('#records-list .expense-row[data-rec-id="' + mine + '"] .exp-amount')).toContainText(/7\s?103/);
});

test('K4: повний Журнал — змінені сума й категорія (з підкатегорією) лишаються після оновлення іншого запису', async ({ page }) => {
  await boot(page);
  const [mine, other] = await twoIds(page);
  await page.evaluate(() => openJournal());
  await openEdit(page, mine);
  const pick = await page.evaluate((i) => {
    const cat = document.getElementById('edit-cat-' + i);
    const opt = Array.from(cat.options).find(o => o.value && o.value !== cat.value && !o.disabled);
    cat.value = opt.value; onRecordCategoryChange(i);
    const sub = document.getElementById('edit-sub-' + i);
    const so = Array.from(sub.options).find(o => o.value);
    if(so) sub.value = so.value;
    return { cat: cat.value, sub: sub.value };
  }, mine);
  await page.locator('#edit-amount-' + mine).fill('4321');
  await page.locator('#edit-amount-' + mine).blur();
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7104 } }), other);
  await expect.poll(() => amountOf(page, other), { timeout: 8000 }).toBe(7104);
  await page.waitForTimeout(500);
  await expect(page.locator('#edit-amount-' + mine)).toHaveValue(/4\s?321/);
  await expect(page.locator('#edit-cat-' + mine)).toHaveValue(pick.cat);
  await expect(page.locator('#edit-sub-' + mine)).toHaveValue(pick.sub);
});

test('K5: без змін у формі оновлення іншого запису нічого не підставляє («Зберегти» неактивна)', async ({ page }) => {
  await boot(page);
  const [mine, other] = await twoIds(page);
  await openEdit(page, mine);
  const name0 = await page.locator('#edtfielda1-' + mine).inputValue();
  await page.evaluate((i) => MockCloud.otherDevice({ table: 'expenses', op: 'update', id: i, patch: { amount: 7105 } }), other);
  await expect.poll(() => amountOf(page, other), { timeout: 8000 }).toBe(7105);
  await page.waitForTimeout(500);
  await expect(page.locator('#edtfielda1-' + mine)).toHaveValue(name0);
  expect(await page.evaluate(() => activeEditDirty())).toBe(false);
});
