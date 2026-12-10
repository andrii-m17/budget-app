// SAVE-TYPING (Rev 2.32.558, C): поки зберігається попередня витрата, користувач уже вводить наступну — нове введення не стирається, попередня витрата збережена один раз. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => switchTab('vytraty'));
  await page.waitForTimeout(400);
  // Повільний запис на пристрій: saveExpenses чекає, доки тест його відпустить
  await page.evaluate(() => {
    const orig = saveExpenses;
    window.__slowSave = null;
    saveExpenses = function(){ return new Promise(function(r){ window.__slowSave = function(){ r(orig()); }; }); };
  });
}
// Як у scenarios.spec (EDIT-SAVE-TABBAR): спершу знімаємо фокус і чекаємо розкладку, інакше клік влучає в таббар
async function tapAdd(page){ await page.evaluate(() => { document.activeElement && document.activeElement.blur(); }); await page.waitForTimeout(400); await page.click('.submit-btn.expense'); }
const count = (page, name) => page.evaluate((n) => expenses.filter(e => e.name === n).length, name);
const val = (page, id) => page.evaluate((i) => document.getElementById(i).value, id);
const draft = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('budget_expense_draft_v1') || 'null'));

test('@smoke повільне збереження: нова назва й сума, введені під час запису, лишаються у формі й у чернетці', async ({ page }) => {
  await boot(page);
  await page.fill('#expfielda7', 'Тест Перша'); await page.fill('#f-amount', '150');
  await tapAdd(page);
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.fill('#expfielda7', 'Тест Друга'); await page.fill('#f-amount', '1 484');
  await page.evaluate(() => window.__slowSave());
  await page.waitForFunction(() => expenses.some(e => e.name === 'Тест Перша'));
  await page.waitForTimeout(300);
  expect(await count(page, 'Тест Перша')).toBe(1);
  expect(await val(page, 'expfielda7')).toBe('Тест Друга');
  expect((await val(page, 'f-amount')).replace(/\s/g, '')).toBe('1484');
  const d = await draft(page);
  expect(d && d.name).toBe('Тест Друга');
  // друга витрата зберігається звичайним шляхом
  await page.evaluate(() => { window.__slowSave = null; });
  await tapAdd(page);
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.evaluate(() => window.__slowSave());
  await page.waitForFunction(() => expenses.some(e => e.name === 'Тест Друга'));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => expenses.find(e => e.name === 'Тест Друга').amount)).toBe(1484);
  expect(await val(page, 'expfielda7')).toBe('');
  expect(await val(page, 'f-amount')).toBe('');
});
test('почав лише назву наступної: стара сума не лишається', async ({ page }) => {
  await boot(page);
  await page.fill('#expfielda7', 'Тест Перша'); await page.fill('#f-amount', '150');
  await tapAdd(page);
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.fill('#expfielda7', 'Тест');
  await page.evaluate(() => window.__slowSave());
  await page.waitForFunction(() => expenses.some(e => e.name === 'Тест Перша'));
  await page.waitForTimeout(300);
  expect(await val(page, 'expfielda7')).toBe('Тест');
  expect(await val(page, 'f-amount')).toBe('');
});
test('нічого не вводив: форма очищається повністю, як раніше', async ({ page }) => {
  await boot(page);
  await page.fill('#expfielda7', 'Тест Перша'); await page.fill('#f-amount', '150');
  await tapAdd(page);
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.evaluate(() => window.__slowSave());
  await page.waitForFunction(() => expenses.some(e => e.name === 'Тест Перша'));
  await page.waitForTimeout(300);
  expect(await val(page, 'expfielda7')).toBe('');
  expect(await val(page, 'f-amount')).toBe('');
  expect(await draft(page)).toBe(null);
});
test('ручна категорія попередньої витрати не переходить на нову назву, введену під час збереження (рев\'ю Р1)', async ({ page }) => {
  await boot(page);
  await page.fill('#expfielda7', 'Тест Перша'); await page.fill('#f-amount', '150');
  const cat = await page.evaluate(() => { const o = Array.from(document.getElementById('f-category').options).map(x => x.value).filter(Boolean); return o[o.length - 1]; });
  await page.evaluate(() => document.getElementById('cat-fields-wrap').classList.add('open'));
  await page.selectOption('#f-category', cat);
  expect(await page.evaluate(() => document.getElementById('f-category').classList.contains('manual-flag'))).toBe(true);
  await tapAdd(page);
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.fill('#expfielda7', 'Тест Друга');
  await page.evaluate(() => window.__slowSave());
  await page.waitForFunction(() => expenses.some(e => e.name === 'Тест Перша'));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => expenses.find(e => e.name === 'Тест Перша').category)).toBe(cat);
  expect(await val(page, 'expfielda7')).toBe('Тест Друга');
  expect(await page.evaluate(() => document.getElementById('f-category').classList.contains('manual-flag'))).toBe(false);
  expect(await val(page, 'f-category')).not.toBe(cat);
});
test('подвійний збій першої, друга вже у формі: друга не змінена, «Повторити» в тості зберігає першу без дубля (SAVE-RETRY, ретест 2.32.558)', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { // запис на пристрій не вдається, поки тест не дозволить
    window.__quota = true;
    const slow = saveExpenses;
    saveExpenses = function(){ return new Promise(function(r){ window.__slowSave = function(){ r(window.__quota ? { success: false, error: 'QuotaExceededError' } : slow()); }; }); };
  });
  await page.fill('#expfielda7', 'Тест Перша'); await page.fill('#f-amount', '150');
  await page.evaluate(() => { // офлайн моку, як у scenarios.spec (запити авторизації не рвемо)
    const orig = window.MockCloud.fetch; window.__offline = true;
    window.MockCloud.fetch = function(){ const a = arguments; const url = String(typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || ''); if(window.__offline && !/\/auth\/v1\//.test(url)) return Promise.reject(new TypeError('offline')); return orig.apply(window.MockCloud, a); };
  });
  await tapAdd(page);
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.fill('#expfielda7', 'Тест Друга'); await page.fill('#f-amount', '230');
  await page.evaluate(() => window.__slowSave());
  await page.waitForSelector('.success-toast-action, .success-toast button', { timeout: 20000 });
  expect(await count(page, 'Тест Перша')).toBe(0);
  expect(await val(page, 'expfielda7')).toBe('Тест Друга');
  expect((await val(page, 'f-amount')).replace(/\s/g, '')).toBe('230');
  const toast = await page.evaluate(() => document.getElementById('success-toast-host').textContent);
  expect(toast).toContain('Тест Перша');
  expect(toast).not.toContain('лишились у формі');
  // місце з'явилось: «Повторити»
  await page.evaluate(() => { window.__quota = false; window.__slowSave = null; });
  await page.getByRole('button', { name: 'Повторити' }).click();
  await page.waitForFunction(() => typeof window.__slowSave === 'function');
  await page.evaluate(() => window.__slowSave());
  await page.waitForFunction(() => expenses.some(e => e.name === 'Тест Перша'));
  await page.waitForTimeout(300);
  expect(await count(page, 'Тест Перша')).toBe(1);
  expect(await val(page, 'expfielda7')).toBe('Тест Друга');
  await page.evaluate(() => { window.__offline = false; });
});
