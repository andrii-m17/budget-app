// OCH-LIVE (Rev 2.32.810–811, клас C): внесок перевіряється в мить збереження; «Аналітика» не порожня, коли є лише ОЧ. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page, over) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((over) => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; incomes.length = 0;
    installmentAccounts.push(Object.assign({ name: 'Тест ОЧ Липень', cloudId: 'c-1', initialAmount: 2000, termMonths: 2, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now }, over || {}));
    populateMonths(); renderAll(); switchTab('vytraty');
  }, over);
}
// «Оплатити» з «Платежів»: суму підставляє застосунок
const prefill = async (page) => { await page.evaluate(() => { const acc = installmentAccounts[0], m0 = monthKey(localDateISO()); payApplyPrefill({ kind: 'installment', name: acc.name, accountId: acc.cloudId, month: m0, date: m0 + '-28', amount: 1000 }, 0); }); await page.waitForTimeout(300); };
// чек, що прийшов з іншого телефона, поки форма відкрита
const other = (page, id, amount) => page.evaluate(([id, amount]) => { const acc = installmentAccounts[0], d = localDateISO(); expenses.push({ id, name: acc.name, amount, date: d, category: '', subcategory: '', createdAt: d + 'T01:00:00Z', updatedAt: d + 'T01:00:00Z', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId }); renderAll(); }, [id, amount]);
const save = async (page) => { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.waitForTimeout(400); await page.locator('.submit-btn.expense').click(); await page.waitForTimeout(700); };
const count = (page) => page.evaluate(() => expenses.filter(e => !e.deletedAt).length);
const amountField = (page) => page.evaluate(() => document.getElementById('f-amount').value.replace(/\D/g, ''));
const text = (page) => page.locator('#app-modal-text');
const dialogOpen = (page) => page.evaluate(() => !document.getElementById('app-modal').hasAttribute('inert'));

test('810 повне погашення з іншого телефона → «Усі внески вже сплачено»; «Скасувати» нічого не губить', async ({ page }) => {
  await boot(page);
  await prefill(page);
  await other(page, 'o1', 1000); await other(page, 'o2', 1000);
  await save(page);
  await expect(text(page)).toContainText('Усі внески цієї ОЧ уже сплачено');
  await page.locator('#app-modal-cancel-btn').click(); await page.waitForTimeout(500);
  expect(await count(page)).toBe(2);
  expect(await amountField(page)).toBe('1000');
  expect(await page.locator('#expfielda7').inputValue()).toBe('Тест ОЧ Липень');
  await save(page);
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(800);
  expect(await count(page)).toBe(3);
});
test('810 остання сума з графіка сплачена тут же → ручний чек теж питає', async ({ page }) => {
  await boot(page);
  await other(page, 'o1', 1000); await other(page, 'o2', 1000);
  await prefill(page);
  await save(page);
  await expect(text(page)).toContainText('Усі внески цієї ОЧ уже сплачено');
  expect(await count(page)).toBe(2);
});
test('810 часткове погашення з іншого телефона → «Залишок внеску змінився»; «Виправити суму» лишає форму, далі зберігається без питань', async ({ page, context }) => {
  await boot(page);
  await prefill(page);
  await other(page, 'o1', 600);
  await context.setOffline(true); // офлайн: перевірка за локальними даними
  await save(page);
  await expect(text(page)).toHaveText(/^Залишок внеску змінився: тепер 400\s?₴$/);
  await expect(page.locator('#app-modal-confirm-btn')).toHaveText('Виправити суму');
  await expect(page.locator('#app-modal-cancel-btn')).toHaveText('Додати як є');
  await page.locator('#app-modal-confirm-btn').click(); await page.waitForTimeout(500);
  expect(await count(page)).toBe(1);
  expect(await amountField(page)).toBe('400');
  await save(page);
  expect(await dialogOpen(page)).toBe(false);
  expect(await count(page)).toBe(2);
});
test('810 «Додати як є» → одне питання, чек на підставлену суму', async ({ page }) => {
  await boot(page);
  await prefill(page);
  await other(page, 'o1', 600);
  await save(page);
  await page.locator('#app-modal-cancel-btn').click(); await page.waitForTimeout(800);
  expect(await dialogOpen(page)).toBe(false);
  expect(await page.evaluate(() => expenses.filter(e => !e.deletedAt).map(e => e.amount).sort((a, b) => a - b))).toEqual([600, 1000]);
});
test('810 закриття діалогу без вибору (Escape) нічого не додає й не губить', async ({ page }) => {
  await boot(page);
  await prefill(page);
  await other(page, 'o1', 600);
  await save(page);
  await expect(text(page)).toContainText('Залишок внеску змінився');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  expect(await count(page)).toBe(1);
  expect(await amountField(page)).toBe('1000');
});
test('810 суму ввів користувач → питання про залишок немає', async ({ page }) => {
  await boot(page);
  await prefill(page);
  await page.locator('#f-amount').fill('900');
  await other(page, 'o1', 600);
  await save(page);
  expect(await dialogOpen(page)).toBe(false);
  expect(await count(page)).toBe(2);
});
test('810 «Оплатити» з шторки ОЧ і чернетка після відновлення: підставлена сума лишається «підставленою»', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => payQuickApply(installmentAccounts[0], 1000, null));
  await page.waitForTimeout(300);
  await page.evaluate(() => { const d = JSON.parse(JSON.stringify(collectExpenseDraft())); d.savedAt = Date.now(); resetExpenseForm(); applyExpenseDraft(d, 'x', d.savedAt); }); // те саме, що перезапуск
  await other(page, 'o1', 600);
  await save(page);
  await expect(text(page)).toContainText('Залишок внеску змінився');
});
test('810 внесок наперед і сума не більша за залишок — чинні правила', async ({ page }) => {
  await boot(page);
  await prefill(page);
  await other(page, 'o1', 1000); // поточний закрито повністю: чек іде на наступний місяць
  await save(page);
  await expect(text(page)).toContainText('наперед. Продовжити?');
});
test('810 ОЧ без терміну: питання про залишок немає, «уже внесено» як раніше', async ({ page }) => {
  await boot(page, { termMonths: null });
  await prefill(page);
  await other(page, 'o1', 600);
  await save(page);
  await expect(text(page)).toContainText('уже внесено');
});

test('812 «Залишок за банком» = 0 з іншого телефона (чеків немає) → «Усі внески вже сплачено»', async ({ page }) => {
  await boot(page);
  await prefill(page);
  await page.evaluate(() => { const acc = installmentAccounts[0], now = new Date().toISOString(); debts.push({ id: 'b0', name: acc.name, kind: 'installment', month: monthKey(localDateISO()), balance: 0, accountId: acc.cloudId, createdAt: now, updatedAt: now }); renderAll(); });
  await save(page);
  await expect(text(page)).toContainText('Усі внески цієї ОЧ уже сплачено');
  expect(await count(page)).toBe(0);
});
test('812 повтор власного чека після перезапуску (той самий id наміру) не питає «уже сплачено»', async ({ page }) => {
  await boot(page);
  await other(page, 'o1', 1000);
  await prefill(page);
  await other(page, 'own', 1000); // чек записано, а форму очистити не встигли
  await page.evaluate(() => { ADD_ATTEMPT.id = 'own'; });
  await save(page);
  await expect(text(page)).toContainText('наперед'); // чинне питання: чек піде на наступний внесок
  await expect(text(page)).not.toContainText('уже сплачено');
});
test('813 дострокове погашення одним чеком з іншого телефона (є прострочені внески) → «Усі внески вже сплачено»', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const acc = installmentAccounts[0]; const d = new Date(localDateISO()); d.setDate(1); d.setMonth(d.getMonth() - 2); const m2 = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); Object.assign(acc, { initialAmount: 400, termMonths: 4, payment: 100, firstMonth: m2, startDate: m2 + '-01' }); expenses.push({ id: 'p1', name: acc.name, amount: 100, date: m2 + '-05', category: '', subcategory: '', createdAt: m2 + '-05T01:00:00Z', updatedAt: m2 + '-05T01:00:00Z', linkedInstallment: acc.name, linkedInstallmentId: acc.cloudId }); renderAll(); });
  await prefill(page);
  await other(page, 'big', 300);
  await save(page);
  await expect(text(page)).toContainText('Усі внески цієї ОЧ уже сплачено');
  expect(await count(page)).toBe(2);
});

const dash = (page) => page.evaluate(() => { switchTab('analytics'); renderDashboard(); return { empty: !document.getElementById('analytics-empty').classList.contains('hidden'), body: !document.getElementById('analytics-body').classList.contains('hidden'), bal: !document.getElementById('analytics-bal-wrap').classList.contains('hidden') }; });
test('811 лише ОЧ без витрат і доходів → «Аналітика» не порожня, без помилок', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await boot(page);
  expect(await dash(page)).toEqual({ empty: false, body: true, bal: true });
  await expect(page.locator('#bal-inst-cap')).not.toHaveText('');
  expect(errors).toEqual([]);
});
test('811 порожні дані та ОЧ, невидима у вибраному місяці → порожній екран', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { installmentAccounts.length = 0; populateMonths(); renderAll(); });
  expect(await dash(page)).toEqual({ empty: true, body: false, bal: false });
  const r = await page.evaluate(() => { const m0 = monthKey(localDateISO()), now = new Date().toISOString(); installmentAccounts.push({ name: 'Тест ОЧ Пізня', cloudId: 'c-2', initialAmount: 2000, termMonths: 2, firstMonth: ppNextMonth(m0), startDate: ppNextMonth(m0) + '-01', createdAt: now, updatedAt: now }); selectedMonth = m0; return isInstallmentVisibleForMonth(installmentAccounts[0], m0); });
  expect(r).toBe(false);
  expect(await dash(page)).toEqual({ empty: true, body: false, bal: false });
});
