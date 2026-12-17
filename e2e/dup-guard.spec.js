// DUP-GUARD Крок 1 (Rev 2.32.450, C): відмова сервера через зайняту назву (мок із state.nameUnique) не дає повторів; нащадки чекають і відправляються після перейменування.
// Лише мок (?fixture=two-devices); назви вигадані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');

async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=two-devices');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && typeof cloudFamilyId !== 'undefined' && !!cloudFamilyId && document.querySelector('.tabbar, #tabbar, nav'), null, { timeout: 30000 });
  await page.waitForTimeout(2500);
}
const writes = (page, table, method) => page.evaluate(([t, m]) => MockCloud.state.log.filter(l => l.kind === 'rest' && l.table === t && l.method === m).length, [table, method]);

test('X2: 23505 по унікальній назві → nameTaken, один запит без повторів; дитина чекає; після перейменування обоє відправляються', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    MockCloud.state.nameUnique = true;
    MockCloud.otherDevice({ table: 'categories', op: 'insert', row: { id: '11111111-1111-4111-8111-111111111111', name: 'Тест Зайнята', type: 'Гнучка', active: true } });
    const now = new Date().toISOString();
    CATEGORIES.push({ name: 'тест ЗАЙНЯТА', type: 'Гнучка', active: true, createdAt: now, updatedAt: now, clientId: generateUUID() });
    SUBCATEGORIES.push({ name: 'Дитина', category: 'тест ЗАЙНЯТА', active: true, createdAt: now, updatedAt: now, clientId: generateUUID() });
  });
  const p0 = await writes(page, 'categories', 'POST'), s0 = await writes(page, 'subcategories', 'POST');
  await page.evaluate(async () => { await pushCategoriesPilot(); await pushSubcategoriesPilot(); });
  const rec = () => page.evaluate(() => { const c = CATEGORIES.find(x => x.name === 'тест ЗАЙНЯТА'); return c ? { taken: !!c.nameTaken, id: c.cloudId || null } : null; });
  expect((await rec()).taken).toBe(true);
  expect(await writes(page, 'categories', 'POST')).toBe(p0 + 1);
  expect(await writes(page, 'subcategories', 'POST')).toBe(s0); // дитина чекає: батько без id
  // ще два цикли: жодних нових запитів
  for (let i = 0; i < 2; i++) await page.evaluate(async () => { await pushCategoriesPilot(); await pushSubcategoriesPilot(); });
  expect(await writes(page, 'categories', 'POST')).toBe(p0 + 1);
  expect(await writes(page, 'subcategories', 'POST')).toBe(s0);
  // позначка видна у списку «Структура»
  expect(await page.evaluate(() => nameTakenMarkHtml(CATEGORIES.find(x => x.name === 'тест ЗАЙНЯТА')))).toContain('Назва зайнята — перейменуйте');
  // перейменування (як editCategory): знімає позначку, нова назва, дитина слідує за батьком
  await page.evaluate(() => {
    const c = CATEGORIES.find(x => x.name === 'тест ЗАЙНЯТА'), now = new Date().toISOString();
    c.name = 'Тест Вільна'; c.nameDirty = true; delete c.nameTaken; c.updatedAt = now;
    SUBCATEGORIES.forEach(s => { if (s.category === 'тест ЗАЙНЯТА') { s.category = 'Тест Вільна'; s.updatedAt = now; } });
  });
  await page.evaluate(async () => { await pushCategoriesPilot(); await pushSubcategoriesPilot(); });
  const after = await rec();
  expect(after).toBeNull(); // перейменовану вже шукаємо за новою назвою
  const fin = await page.evaluate(() => { const c = CATEGORIES.find(x => x.name === 'Тест Вільна'); return { taken: !!c.nameTaken, id: c.cloudId || null }; });
  expect(fin.taken).toBe(false);
  expect(fin.id).toBeTruthy();
  expect(await writes(page, 'categories', 'POST')).toBe(p0 + 2);
  expect(await writes(page, 'subcategories', 'POST')).toBe(s0 + 1);
});

test('X3 (форма): нова категорія з назвою наявної іншим регістром і з емодзі — відмова з текстом; однакова підкатегорія в іншій категорії — дозволена', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    CATEGORIES.push({ name: 'Тест Побут', type: 'Гнучка', active: true, createdAt: 'x', updatedAt: 'x' });
    SUBCATEGORIES.push({ name: 'Тест Підкат', category: 'Тест Побут', active: true });
    return {
      caseEmoji: entityNameCheck('category', '🧺 тест побут'),
      empty: entityNameCheck('category', '🧺'),
      sameCat: entityNameCheck('subcategory', 'ТЕСТ підкат', { category: 'Тест Побут' }),
      otherCat: entityNameCheck('subcategory', 'Тест Підкат', { category: 'Інша' }),
    };
  });
  expect(r.caseEmoji).toMatchObject({ ok: false, message: 'Така назва вже є: «Тест Побут». Оберіть іншу.' } // Rev 2.32.593: повідомлення називає наявну назву);
  expect(r.empty.ok).toBe(false);
  expect(r.sameCat.ok).toBe(false);
  expect(r.otherCat.ok).toBe(true);
});
