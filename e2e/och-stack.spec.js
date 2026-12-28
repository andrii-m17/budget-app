// OCH-STACK (Rev 2.32.816): стос пропущених платежів у шторці ОЧ. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
const acc = (id, name, months, payMode) => { const now = '2026-01-01T00:00:00Z'; const first = 13 - months; const mm = String(first).padStart(2, '0');
  return { name, cloudId: id, initialAmount: 12000, termMonths: 12, payment: 1000, dueDay: 10, payMode, firstMonth: '2026-' + mm, startDate: '2026-' + mm + '-01', createdAt: now, updatedAt: now }; };
test('816 стос: 0 / 1 / 2 / 8 пропущених, розгортання, згортання, два внески поспіль', async ({ page }) => {
  test.setTimeout(90000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  // пропущені = місяці графіка до грудня включно (платіж 10-го, сьогодні 15.12)
  await page.evaluate(([list]) => {
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    list.forEach(a => installmentAccounts.push(a));
    populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  }, [[acc('a0', 'Тест А', 0, 'auto'), acc('a1', 'Тест Б', 1, 'auto'), acc('a2', 'Тест В', 2, 'manual'), acc('a8', 'Тест Г', 8, 'auto')].map((a, i) => i === 0 ? Object.assign(a, { firstMonth: '2027-01', startDate: '2027-01-01' }) : a)]);
  await page.waitForTimeout(300);
  const open = async (i) => { await page.evaluate((i) => openInstallmentEditor(i), i); await page.waitForTimeout(450); };
  const close = async () => { await page.evaluate(() => closeInstallmentEditor()); await page.waitForTimeout(450); };
  const stack = page.locator('#idd-stack');
  await open(0); await expect(stack).toBeHidden(); await expect(page.locator('#idd-month')).toBeVisible(); await close();
  await open(1); await expect(stack.locator('.ids-lbl')).toHaveText('Не внесено'); await expect(stack.locator('.ids-edge')).toHaveCount(0); await expect(page.locator('#idd-month')).toBeHidden();
  await stack.locator('.ids-txt').click(); await expect(stack).not.toHaveClass(/open/); await close();
  await open(2); await expect(stack.locator('.ids-edge')).toHaveCount(1);
  await stack.locator('.ids-txt').click(); await expect(stack).toHaveClass(/open/);
  await page.waitForTimeout(400); // Rev 2.32.833: доки триває розгортання, рядки на дотик не реагують
  await stack.locator('.ids-row').nth(1).click(); // «Вношу вручну»: не найстаріший
  await expect(page.getByText('Спершу 10 листопада')).toBeVisible(); await expect(stack).toHaveClass(/open/); await close();
  await expect(page.getByText('Спершу 10 листопада')).toBeHidden({ timeout: 10000 }); // тост не має потрапити в знімки
  await open(3); await expect(stack.locator('.ids-lbl')).toHaveText('Не внесено · 8'); await expect(stack.locator('.ids-sum')).toHaveText(/8\s000 ₴/); await expect(stack.locator('.ids-edge')).toHaveCount(2);
  const h8 = (await stack.boundingBox()).height;
  await page.screenshot({ path: 'docs/ui/och-stack/stack-390.png' });
  await stack.locator('.ids-txt').click(); await expect(stack.locator('.ids-row')).toHaveCount(8);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'docs/ui/och-stack/list-390.png' });
  await page.locator('#idd-sub').click(); await expect(stack).not.toHaveClass(/open/); // дотик поза списком згортає
  expect(h8).toBeLessThan(140);
  // два внески поспіль: «Внести» → форма → «Додати витрату» → та сама ОЧ
  for(const [date, left, iso] of [['10 травня', 7, '2026-05-10'], ['10 червня', 6, '2026-06-10']]){
    await stack.locator('.ids-pay').click(); await page.waitForTimeout(500);
    await expect(page.locator('#f-date')).toHaveValue(iso);
    await expect(page.locator('#f-amount')).toHaveValue(/1\s000/);
    await expect(page.locator('#expfielda7')).toHaveValue(left === 7 ? 'ОЧ Тест Г' : 'ОЧ Тест Г');
    await page.evaluate(() => addExpense()); await page.waitForTimeout(900);
    await expect(page.locator('#installment-drawer')).toHaveClass(/open/);
    await expect(page.getByText(date + ' внесено')).toBeVisible();
    await expect(stack.locator('.ids-lbl')).toHaveText('Не внесено · ' + left);
    await page.waitForTimeout(500);
  }
  expect(errors).toEqual([]);
});
// Rev 2.32.817: рух стосу — як у «Договорі»: верх шторки (з урахуванням clip-path) не стрибає
test('817 8 пропущених, 440×956: перший видимий крок ≤ 18 % шляху, рух в один бік; розгортання й згортання', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 440, height: 956 });
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate((a) => { installmentAccounts.length = 0; expenses.length = 0; debts.length = 0; installmentAccounts.push(a); populateMonths(); selectedMonth = '2026-12'; renderAll(); switchTab('accounting'); switchAccountingTab('installments'); }, acc('a8', 'Тест Г', 8, 'auto'));
  await page.waitForTimeout(300);
  await page.evaluate(() => openInstallmentEditor(0)); await page.waitForTimeout(900);
  const run = async (selector, dir) => {
    await page.evaluate(() => { const d = document.getElementById('installment-drawer'); window.__tops = []; const t0 = performance.now();
      const tick = () => { const m = /inset\(([\d.]+)px/.exec(getComputedStyle(d).clipPath || ''); window.__tops.push(Math.round((d.getBoundingClientRect().top + (m ? +m[1] : 0)) * 10) / 10); if(performance.now() - t0 < 900) requestAnimationFrame(tick); }; tick(); });
    await page.waitForTimeout(60);
    await page.locator(selector).click(); await page.waitForTimeout(1000);
    const tops = await page.evaluate(() => window.__tops);
    const steps = tops.slice(1).map((v, i) => v - tops[i]).filter((s) => Math.abs(s) > 0.5);
    const path = Math.abs(tops[tops.length - 1] - tops[0]);
    expect(path, 'шлях: ' + tops.join(' ')).toBeGreaterThan(60);
    expect(Math.abs(steps[0]) / path, 'перший крок: ' + tops.join(' ')).toBeLessThanOrEqual(0.18);
    expect(steps.every((s) => s * dir > 0), 'в один бік: ' + tops.join(' ')).toBe(true);
  };
  await run('#idd-stack .ids-txt', -1);
  await run('#idd-sub', 1);
});
