// CLASSIFY-KEEP (Rev 2.32.589, C): ручний вибір категорії/підкатегорії (зокрема «Без категорії») не переписується підказкою, синхронізацією, перейменуванням; вибір іде за id.
// Мок хмари, синтетичні дані; у живу базу нічого не пишеться.
const { test, expect } = require('@playwright/test');
test.use({ hasTouch: true });

async function boot(page, fixture) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html?fixture=' + (fixture || 'empty'));
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { switchTab('vytraty'); });
}
const seedCats = (page) => page.evaluate(() => {
  const now = new Date().toISOString();
  CATEGORIES.push({ name: 'CK Транспорт', type: 'Гнучка', active: true, createdAt: now, updatedAt: now, clientId: 'ck-c1' });
  CATEGORIES.push({ name: 'CK Дім', type: 'Гнучка', active: true, createdAt: now, updatedAt: now, clientId: 'ck-c2' });
  SUBCATEGORIES.push({ name: 'CK Пальне', category: 'CK Транспорт', active: true, createdAt: now, updatedAt: now, clientId: 'ck-s1' });
  SUBCATEGORIES.push({ name: 'CK Кава', category: 'CK Дім', active: true, createdAt: now, updatedAt: now, clientId: 'ck-s2' });
  populateCategorySelect();
});
const pick = (page, cat, sub) => page.evaluate(([cat, sub]) => {
  document.getElementById('f-category').value = cat; onCategoryChange(true);
  if (sub) { document.getElementById('f-subcategory').value = sub; onSubcategoryChange(true); }
}, [cat, sub]);
const form = (page) => page.evaluate(() => ({
  cat: document.getElementById('f-category').value, sub: document.getElementById('f-subcategory').value,
  mc: document.getElementById('f-category').classList.contains('manual-flag'), ms: document.getElementById('f-subcategory').classList.contains('manual-flag'),
}));
const typeName = (page, v) => page.evaluate((v) => { const e = document.getElementById('expfielda7'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);

test.describe('CLASSIFY-KEEP', () => {
  test('X3а: ручна пара переживає синхронізацію чужої категорії (перебудова списків)', async ({ page }) => {
    await boot(page); await seedCats(page);
    await pick(page, 'CK Транспорт', 'CK Пальне');
    await page.evaluate(() => { CATEGORIES.push({ name: 'CK Чужа', type: 'Гнучка', active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), cloudId: 'foreign-1' }); populateCategorySelect(); });
    expect(await form(page)).toMatchObject({ cat: 'CK Транспорт', sub: 'CK Пальне', mc: true, ms: true });
  });
  test('X3б: перейменування вибраної категорії з іншого пристрою — вибір іде за id (нова назва)', async ({ page }) => {
    await boot(page); await seedCats(page);
    await pick(page, 'CK Транспорт', 'CK Пальне');
    await page.evaluate(() => { CATEGORIES.find(c => c.clientId === 'ck-c1').name = 'CK Поїздки'; SUBCATEGORIES.forEach(s => { if (s.category === 'CK Транспорт') s.category = 'CK Поїздки'; }); populateCategorySelect(); });
    expect(await form(page)).toMatchObject({ cat: 'CK Поїздки', sub: 'CK Пальне', mc: true, ms: true });
  });
  test('X3в: чернетка переживає перезапуск і перейменування між ними (за id)', async ({ page }) => {
    await boot(page); await seedCats(page);
    await typeName(page, 'Тест чернетки'); await page.evaluate(() => { document.getElementById('f-amount').value = '100'; });
    await pick(page, 'CK Транспорт', 'CK Пальне');
    const draft = await page.evaluate(() => { saveExpenseDraft(); return localStorage.getItem(LS_KEY_DRAFT); });
    await page.evaluate(() => { resetExpenseForm(); });
    await page.evaluate((d) => { localStorage.setItem(LS_KEY_DRAFT, d); CATEGORIES.find(c => c.clientId === 'ck-c1').name = 'CK Поїздки'; SUBCATEGORIES.forEach(s => { if (s.category === 'CK Транспорт') s.category = 'CK Поїздки'; }); populateCategorySelect(); restoreExpenseDraft(); }, draft);
    expect(await form(page)).toMatchObject({ cat: 'CK Поїздки', sub: 'CK Пальне', mc: true, ms: true });
  });
  test('X4: ручне «Без категорії» не переписується підказкою, переживає перезапуск і «Очистити → Повернути»', async ({ page }) => {
    await boot(page); await seedCats(page);
    await pick(page, '', '');
    await typeName(page, 'Кава з молоком'); // слово словника «кава» підказало б категорію
    expect((await form(page)).cat).toBe('');
    await page.evaluate(() => { document.getElementById('f-amount').value = '50'; saveExpenseDraft(); });
    const draft = await page.evaluate(() => localStorage.getItem(LS_KEY_DRAFT));
    await page.evaluate(() => { resetExpenseForm(); });
    await page.evaluate((d) => { applyExpenseDraft(JSON.parse(d), 'Відновлено', Date.now()); }, draft);
    expect((await form(page)).cat).toBe('');
    // після відновлення подальший ввід теж не вмикає підказку
    await typeName(page, 'Кава з молоком вранці');
    expect((await form(page)).cat).toBe('');
  });
  test('X5: однойменна заміна категорії — вибір очищено з поясненням, чужий id не підхоплюється', async ({ page }) => {
    await boot(page); await seedCats(page);
    await pick(page, 'CK Дім', '');
    await page.evaluate(() => { const i = CATEGORIES.findIndex(c => c.clientId === 'ck-c2'); CATEGORIES.splice(i, 1); CATEGORIES.push({ name: 'CK Дім', type: 'Обов\'язкова', active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), clientId: 'ck-c2-new' }); populateCategorySelect(); });
    expect((await form(page)).cat).toBe('');
    await expect(page.getByText(/видалено, оберіть знову/)).toBeVisible();
  });
  test('X6: внесок ОЧ має категорію ОЧ і не успадковує підкатегорію та ручні прапорці попередньої витрати', async ({ page }) => {
    await boot(page); await seedCats(page);
    await pick(page, 'CK Транспорт', 'CK Пальне');
    await page.evaluate(() => {
      const now = new Date().toISOString();
      installmentAccounts.push({ name: 'CK ОЧ', initialAmount: 12000, firstMonth: selectedMonth, createdAt: now, updatedAt: now, clientId: 'ck-i1', cloudId: 'ck-i1' });
      payApplyPrefill({ kind: 'installment', name: 'CK ОЧ', accountId: 'ck-i1', month: selectedMonth, amount: 1000, date: selectedMonth + '-15' }, installmentAccounts.length - 1);
    });
    const f = await form(page);
    expect(f.cat).toBe('🏦 Оплати Частинами'); expect(f.sub).toBe(''); expect(f.ms).toBe(false);
  });
});

test('після збереження id попередньої витрати не потрапляє в чернетку наступної (reset)', async ({ page }) => {
  await boot(page); await seedCats(page);
  await pick(page, 'CK Транспорт', 'CK Пальне');
  await page.evaluate(() => { resetExpenseForm(); document.getElementById('f-amount').value = '77'; saveExpenseDraft(); });
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem(LS_KEY_DRAFT)));
  expect(d.categoryId).toBe(''); expect(d.subcategoryId).toBe('');
});

test.describe('CLASSIFY-KEEP · редактор Журналу', () => {
  const firstId = (page) => page.evaluate(() => (document.querySelector('#records-list .expense-row[data-rec-id]') || {}).getAttribute('data-rec-id'));
  test('X7: правка суми старого чека зберігає мітки, яких нема в довіднику', async ({ page }) => {
    await boot(page, 'typical');
    const id = await firstId(page);
    expect(id).toBeTruthy();
    await page.evaluate((id) => { const r = expenses.find(e => e.id === id); r.category = 'Позаспискова категорія'; r.subcategory = 'Позаспискова підкатегорія'; renderAll(); }, id);
    await page.evaluate((i) => startEditRecord('expense', i), id);
    await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
    await page.evaluate((id) => { const a = document.getElementById('edit-amount-' + id); a.value = '777'; a.dispatchEvent(new Event('input', { bubbles: true })); return saveRecordEdit(id); }, id);
    await page.waitForTimeout(600);
    expect(await page.evaluate((id) => { const r = expenses.find(e => e.id === id); return [r.amount, r.category, r.subcategory]; }, id)).toEqual([777, 'Позаспискова категорія', 'Позаспискова підкатегорія']);
  });
  test('проміжний збіг у редакторі відкочується, коли зникає', async ({ page }) => {
    await boot(page, 'typical');
    const id = await firstId(page);
    const orig = await page.evaluate((id) => { const r = expenses.find(e => e.id === id); r.category = 'Позаспискова категорія'; r.subcategory = ''; renderAll(); return r.category; }, id);
    await page.evaluate((i) => startEditRecord('expense', i), id);
    await expect(page.locator('#edtfielda1-' + id)).toBeVisible();
    const catOf = () => page.evaluate((id) => document.getElementById('edit-cat-' + id).value, id);
    await page.evaluate((id) => { const n = document.getElementById('edtfielda1-' + id); n.value = 'Кава'; onRecordNameInput(id); }, id);
    expect(await catOf()).not.toBe(orig); // збіг застосовано
    await page.evaluate((id) => { const n = document.getElementById('edtfielda1-' + id); n.value = 'Кавоварка'; onRecordNameInput(id); }, id);
    expect(await catOf()).toBe(orig); // збіг зник — повернуто початкову
  });
});

test.describe('CATPAIR-MERGE · «Повернути моє» відновлює пару атомарно', () => {
  test('X8е: конфлікт пари → один запис журналу; «Повернути моє» повертає обидва поля одним записом', async ({ page }) => {
    await boot(page); await seedCats(page);
    const out = await page.evaluate(async () => {
      const now = new Date().toISOString();
      const rec = { id: generateUUID(), name: 'CP тест', amount: 100, date: selectedMonth + '-05', category: 'CK Транспорт', subcategory: 'CK Пальне', createdAt: now, updatedAt: now };
      expenses.push(rec);
      const dom = MERGE_DOMAINS.expenses, base = mdSnap(dom, rec);
      const loc = Object.assign({}, base, { category: 'CK Дім', subcategory: 'CK Кава' });
      const srv = Object.assign({}, base, { category: 'CK Транспорт', subcategory: 'CK Пальне', name: 'CP тест' });
      const srvSub = Object.assign({}, base, { subcategory: 'CK Кава' }); // сервер змінив лише підкатегорію
      const merged = mdMerge(dom, base, Object.assign({}, base, { category: 'CK Дім', subcategory: '' }), srvSub);
      // застосувати серверну пару до запису, як це робить злиття
      mdSetFromSnap(dom, rec, merged.values);
      mdRecordConflicts(dom, rec, { updated_by: null }, merged);
      const open = conflictLog.filter(function(x){ return x.status === 'open' && x.rid === rec.id; });
      const before = [rec.category, rec.subcategory];
      await conflictResolve(open[0].id, 'mine');
      return { n: open.length, before, after: [rec.category, rec.subcategory], statuses: conflictLog.filter(function(x){ return x.rid === rec.id; }).map(function(x){ return x.status; }) };
    });
    expect(out.n).toBe(1);
    expect(out.after).toEqual(['CK Дім', '']);
    expect(out.statuses.every((s) => s !== 'open')).toBe(true);
  });
  test('форма «Додати»: неможлива пара очищує підкатегорію, запис зберігається', async ({ page }) => {
    await boot(page); await seedCats(page);
    const r = await page.evaluate(() => ({ fix: catPairFix('CK Дім', 'CK Пальне') }));
    expect(r.fix).toEqual({ category: 'CK Дім', subcategory: '', fixed: true });
  });
});
