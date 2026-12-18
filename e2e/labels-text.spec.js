// Rev 2.32.648 (LABELS-TEXT): тексти конфлікту, імпорту й Кошика (синтетичні дані, мок).
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await page.setViewportSize({ width: 390, height: 844 }); await installClock(page);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return errors;
}
test('LABELS-TEXT 2б: два поля однієї витрати — «1 запис» і перелік полів', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const t = await page.evaluate(async () => {
    const mk = (id, field) => ({ id: id, rid: 'r1', dom: 'expenses', kind: 'field', name: 'Кава', actor: 'Учасниця-2', gender: 'f', field: field, status: 'open', mine: 'a', theirs: 'b' });
    const a = mk('cfa', 'name'), b = mk('cfb', 'amount');
    conflictLog.push(a, b); conflictAnnounce = [a.id, b.id];
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    conflictFlushCards();
    return Array.from(document.querySelectorAll('[class*="toast"]')).map(x => x.textContent).join('|');
  });
  expect(t).toContain('1 запис');
  expect(t).not.toContain('2 записи');
  expect(t).toContain('назву й суму');
  expect(errors).toEqual([]);
});
test('LABELS-TEXT 2д: імпорт — рік поза 2000–2100 має окрему причину', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    excelLastReject = null; const a = mapExcelExpenseRow({ 'Витрата': 'х', 'Сума': 10, 'Дата': '2101-01-05' }); const ra = excelLastReject;
    excelLastReject = null; const b = mapExcelExpenseRow({ 'Витрата': 'х', 'Сума': 10, 'Дата': '2026-01-05' });
    return { a, ra, bOk: !!b };
  });
  expect(r.a).toBe(null); expect(r.ra).toBe('bad-year'); expect(r.bOk).toBe(true);
  expect(errors).toEqual([]);
});
