// JOURNAL-GUARD (Rev 2.32.661–664, C): незбережена правка рядка Журналу не губиться мовчки.
// 661: повторне «Редагувати» того самого рядка нічого не скидає. 662: рядок, що редагується, лишається видимим під пошуком/фільтром.
// 663: зміна місяця Журналу і закриття Журналу питають (діалог E1), якщо є зміни. 664: оновлення PWA чекає, поки є незбережене.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=two-devices');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && typeof cloudFamilyId !== 'undefined' && !!cloudFamilyId && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => switchTab('vytraty'));
  return errors;
}
const firstId = (page) => page.evaluate(() => { const r = document.querySelector('#records-list .expense-row[data-rec-id]'); return r && r.getAttribute('data-rec-id'); });
async function openEdit(page, id) {
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
}
test('661: повторне «Редагувати» (кнопка у свайпі й програмний шлях) не скидає введене й повертає фокус у поле', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await firstId(page);
  await openEdit(page, id);
  const field = page.locator('#edtfielda1-' + id);
  await field.fill('Нова назва 661');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  // шлях 1: програмний виклик, як з кнопки «Редагувати»
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Нова назва 661');
  expect(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.record-edit-panel')))).toBe(true);
  expect(await page.evaluate(() => activeEditDirty())).toBe(true);
  // шлях 2: справжній клік по кнопці у свайпі
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.locator('#records-list .expense-row-swipe:has([data-rec-id="' + id + '"]) .swipe-edit-btn').dispatchEvent('click');
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Нова назва 661');
  expect(await page.evaluate(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.record-edit-panel')))).toBe(true);
  expect(errors).toEqual([]);
});
async function openJournalWithEdit(page) {
  await page.evaluate(() => openJournal());
  await expect(page.locator('#journal-list .expense-row[data-rec-id]').first()).toBeVisible();
  const id = await page.evaluate(() => document.querySelector('#journal-list .expense-row[data-rec-id]').getAttribute('data-rec-id'));
  await page.evaluate((i) => startEditRecord('expense', i), id);
  await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
  return id;
}
test('662: пошук, під який рядок не підпадає, не ховає рядок, що редагується; «Знайдено N» рахує лише збіги; після скасування фільтр діє як звичайно', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await openJournalWithEdit(page);
  await page.locator('#edtfielda1-' + id).fill('Правка 662');
  await page.evaluate(() => { const i = document.getElementById('journal-search-input'); i.value = 'qqqzzz-немає-такого'; onJournalSearchChange(); });
  await page.waitForTimeout(500);
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Правка 662'); // рядок на місці з правкою
  expect(await page.evaluate(() => document.getElementById('journal-search-summary').textContent)).toMatch(/Знайдено 0/);
  expect(await page.evaluate(() => !!document.querySelector('#journal-list .empty-state'))).toBe(false);
  await page.evaluate(() => cancelEditRecord());
  await page.waitForTimeout(500);
  expect(await page.evaluate((i) => !!document.getElementById('edtfielda1-' + i) || !!document.querySelector('#journal-list .expense-row[data-rec-id="' + i + '"]'), id)).toBe(false); // після скасування фільтр звичайний
  expect(await page.evaluate(() => !!document.querySelector('#journal-list .empty-state'))).toBe(true);
  expect(errors).toEqual([]);
});
const dialogOpen = (page) => page.evaluate(() => { const m = document.getElementById('app-modal'); return !!(m && m.classList.contains('open') && /Скасувати редагування запису/.test(document.getElementById('app-modal-text').textContent)); });
test('663: зміна місяця Журналу з незбереженою правкою питає (діалог E1); без змін або з поверненою до вихідного правкою — одразу', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const id = await openJournalWithEdit(page);
  const m0 = await page.evaluate(() => journalMonth);
  const orig = await page.locator('#edtfielda1-' + id).inputValue();
  // а) брудна правка → діалог, місяць не змінився
  await page.locator('#edtfielda1-' + id).fill(orig + ' зміна');
  await page.evaluate(() => shiftJournalMonth(-1));
  expect(await dialogOpen(page)).toBe(true);
  expect(await page.evaluate(() => journalMonth)).toBe(m0);
  // «Продовжити редагування» — правка на місці
  await page.locator('#app-modal-cancel-btn').click();
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue(orig + ' зміна');
  // вибір дати з іншого місяця — теж питає, а повторний вибір тієї самої дати після «Продовжити» не «залипає»
  await page.evaluate(() => { const d = new Date(); const t = (d.getFullYear() - 1) + '-03-05'; const el = document.getElementById('journal-date-input'); el.value = t; onJournalDatePicked(t); });
  expect(await dialogOpen(page)).toBe(true);
  expect(await page.evaluate(() => document.getElementById('journal-date-input').value)).toBe(m0 + '-01');
  await page.locator('#app-modal-cancel-btn').click();
  // «Скасувати зміни» — місяць змінюється
  await page.evaluate(() => shiftJournalMonth(-1));
  expect(await dialogOpen(page)).toBe(true);
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => journalMonth)).not.toBe(m0);
  expect(await page.evaluate(() => editingRecordKey)).toBe(null);
  // б) відкрили і нічого не змінили → місяць міняється одразу
  await page.evaluate(() => shiftJournalMonth(1));
  const id2 = await page.evaluate(() => { const r = document.querySelector('#journal-list .expense-row[data-rec-id]'); return r && r.getAttribute('data-rec-id'); });
  if (id2) {
    await page.evaluate((i) => startEditRecord('expense', i), id2);
    await expect(page.locator('#edtfielda1-' + id2)).toBeVisible();
    const m1 = await page.evaluate(() => journalMonth);
    // в) правку змінили й повернули до вихідного → змін немає
    const o2 = await page.locator('#edtfielda1-' + id2).inputValue();
    await page.locator('#edtfielda1-' + id2).fill(o2 + 'x'); await page.locator('#edtfielda1-' + id2).fill(o2);
    await page.evaluate(() => shiftJournalMonth(-1));
    expect(await dialogOpen(page)).toBe(false);
    expect(await page.evaluate(() => journalMonth)).not.toBe(m1);
  }
  expect(errors).toEqual([]);
});
test('663б: закриття Журналу з незбереженою правкою питає; «Продовжити» лишає Журнал відкритим', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await openJournalWithEdit(page);
  await page.locator('#edtfielda1-' + id).fill('Правка 663б');
  await page.evaluate(() => closeJournal());
  expect(await dialogOpen(page)).toBe(true);
  expect(await page.evaluate(() => isJournalOpen)).toBe(true);
  await page.locator('#app-modal-cancel-btn').click();
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Правка 663б');
  await page.evaluate(() => closeJournal());
  await page.locator('#app-modal-confirm-btn').click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => isJournalOpen)).toBe(false);
  expect(errors).toEqual([]);
});
test('663в: Escape з незбереженою правкою не гублять її мовчки', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await openJournalWithEdit(page);
  await page.locator('#edtfielda1-' + id).fill('Правка 663в');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const afterEsc = await page.evaluate((i) => ({ journal: isJournalOpen, val: (document.getElementById('edtfielda1-' + i) || {}).value, dlg: !!document.querySelector('#app-modal.open') }), id);
  expect(afterEsc.dlg || afterEsc.val === 'Правка 663в').toBe(true);
  if (afterEsc.dlg) await page.locator('#app-modal-cancel-btn').click();
  // «Назад» (history) Журнал не використовує (pushState/popstate прибрано) — окремого шляху немає
  expect(errors).toEqual([]);
});
// слухач controllerchange реєструється лише на https/localhost (e2e іде з 127.0.0.1), тому викликаємо обробник напряму
const fireControllerChange = (page) => page.evaluate(() => { window.__mark664 = 1; onSwControllerChange(); });
test('664: оновлення SW (controllerchange) чекає, поки правка рядка не збережена; після «Скасувати» перезавантаження відбувається; повторні події не накопичуються', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await boot(page);
  const id = await firstId(page);
  await openEdit(page, id);
  await page.locator('#edtfielda1-' + id).fill('Правка 664');
  await fireControllerChange(page); await fireControllerChange(page);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.__mark664)).toBe(1); // сторінку не перезавантажено
  expect(await page.evaluate(() => swReloadPending === true && swReloadTriggered === false)).toBe(true);
  expect(await page.locator('#edtfielda1-' + id).inputValue()).toBe('Правка 664');
  // кнопка оновлення не діє, поки брудно
  expect(await page.evaluate(() => isSafeToReload(swUiState()))).toBe(false);
  await page.evaluate(() => cancelEditRecord()); // скасування правки (без діалогу)
  await page.waitForFunction(() => window.__mark664 === undefined, null, { timeout: 10000 }); // перезавантаження відбулося
  expect(errors).toEqual([]);
});
test('664б: чистий (відкритий без змін) рядок і порожній стан — controllerchange перезавантажує одразу', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  const id = await firstId(page);
  await openEdit(page, id);
  await fireControllerChange(page);
  await page.waitForFunction(() => window.__mark664 === undefined, null, { timeout: 10000 });
});
test('664в: брудна шторка картки (знімок FORM-DIRTY) теж відкладає перезавантаження; закриття шторки його виконує', async ({ page }) => {
  test.setTimeout(60000);
  await boot(page);
  await page.evaluate(() => { switchTab('accounting'); switchAccountingTab('debts'); if(!bankAccounts.length){ bankAccounts.push({ name: 'Проба картка', cloudId: crypto.randomUUID(), limit: 10000, createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z' }); } openCardDebtEditor(0); });
  await page.waitForTimeout(700);
  await page.evaluate(() => { const el = document.getElementById('cddfielda1'); el.value = 'Нова картка 664'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(await page.evaluate(() => hasUnsavedWork())).toBe(true);
  await fireControllerChange(page);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__mark664)).toBe(1);
  await page.evaluate(() => closeCardDebtEditor());
  await page.waitForFunction(() => window.__mark664 === undefined, null, { timeout: 10000 });
});
test('663г: Escape під час правки в короткому списку (Журнал закритий) не викликає діалог і не закриває редагування', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const id = await firstId(page);
  await openEdit(page, id);
  await page.locator('#edtfielda1-' + id).fill('Правка 663г');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  expect(await dialogOpen(page)).toBe(false);
  await expect(page.locator('#edtfielda1-' + id)).toHaveValue('Правка 663г');
  expect(errors).toEqual([]);
});
