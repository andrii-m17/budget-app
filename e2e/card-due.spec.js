// CARD-DUE (Rev 2.32.443): тап по сповіщенню card-deadline веде на «Борги» і підсвічує рядок(и) потрібної картки; картки нема — без помилок і без підсвітки. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page) {
  const errors = []; page.on('pageerror', e => errors.push(String(e && e.message || e)));
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1500);
  return errors;
}
const cards = (page) => page.evaluate(() => bankAccounts.map((a, i) => ({ i, id: a.cloudId || null, row: !!document.getElementById('bank-debt-row-' + i) })));
const marked = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.just-notified')).map(e => e.id));

test('одна картка: «Борги», підсвічений рядок цієї картки', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => { switchTab('analytics'); });
  const idx = await page.evaluate(() => { const i = bankAccounts.findIndex(a => a.cloudId); return i; });
  test.skip(idx < 0, 'у фікстурі нема картки з id');
  const id = await page.evaluate((i) => bankAccounts[i].cloudId, idx);
  await page.evaluate((b) => handlePushAction({ type: 'card-deadline', tag: 'card-deadline', bankId: b }), id);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => !document.getElementById('acct-tab-panel-debts').classList.contains('hidden'))).toBe(true);
  const m = await marked(page);
  expect(m).toEqual(['bank-debt-row-' + idx]);
  expect(errors).toEqual([]);
});
test('кілька карток (bankIds рядком через кому): підсвічені всі наявні рядки', async ({ page }) => {
  await boot(page);
  const list = (await cards(page)).filter(x => x.id && x.row);
  test.skip(list.length < 2, 'у фікстурі менше двох карток з видимим рядком');
  const ids = list.slice(0, 2).map(x => x.id).join(',');
  await page.evaluate((b) => handlePushAction({ type: 'card-deadline', bankIds: b }), ids);
  await page.waitForTimeout(600);
  expect((await marked(page)).sort()).toEqual(list.slice(0, 2).map(x => 'bank-debt-row-' + x.i).sort());
});
test('картку видалено між відправкою й тапом: «Борги» відкриті, підсвітки нема, помилок нема', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => handlePushAction({ type: 'card-deadline', bankId: 'нема-такої-картки' }));
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => !document.getElementById('acct-tab-panel-debts').classList.contains('hidden'))).toBe(true);
  expect(await marked(page)).toEqual([]);
  expect(errors).toEqual([]);
});
test('тост у застосунку: вимкнений тумблер installment_deadline — тост не показується (спільний з ОЧ)', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => pushToastPlan({ title: 'Платіж за карткою через 2 дні', body: 'Картка', data: { type: 'card-deadline', bankId: 'x' } }, { visible: true, settings: { notifications_enabled: true, installment_deadline: false }, now: new Date('2026-11-28T10:00:00Z'), screen: 'accounting' }));
  expect(r.show).toBe(false); expect(r.reason).toBe('disabled');
  const on = await page.evaluate(() => pushToastPlan({ title: 'Платіж за карткою через 2 дні', body: 'Картка', data: { type: 'card-deadline', bankId: 'x' } }, { visible: true, settings: { notifications_enabled: true, installment_deadline: true }, now: new Date('2026-11-28T10:00:00Z'), screen: 'accounting' }));
  expect(on.show).toBe(true); expect(on.actionLabel).toBe('Переглянути');
});
