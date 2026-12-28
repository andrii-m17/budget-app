// OCH-PLAN (Rev 2.32.815): рядок ОЧ в «Обліку» — пропущені місяці, номер з графіка, після кінця графіка внеску немає. Мок хмари, синтетичні дані; годинник тесту — 15.12.2026.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
test('815 ОЧ на 3 місяці: листопад «3 з 3»; грудень і січень — лише «Не внесено», без вигаданого внеску', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    installmentAccounts.push({ name: 'Тест ОЧ', cloudId: 'c1', initialAmount: 3000, termMonths: 3, payment: 1000, dueDay: 10, payMode: 'auto', firstMonth: '2026-09', startDate: '2026-09-01', createdAt: now, updatedAt: now });
    expenses.push({ id: 'e1', name: 'Внесок', amount: 1000, date: '2026-09-10', category: '', subcategory: '', linkedInstallment: 'Тест ОЧ', linkedInstallmentId: 'c1', createdAt: now, updatedAt: now });
    populateMonths(); renderAll(); switchTab('accounting'); switchAccountingTab('installments');
  });
  const row = async (m) => { await page.evaluate((m) => { selectedMonth = m; renderAll(); switchAccountingTab('installments'); }, m); await page.waitForTimeout(500);
    return page.evaluate(() => { const r = document.getElementById('installment-row-0'); return { subs: [...r.querySelectorAll('.cdr-sub')].map(x => x.textContent.trim()), pay: r.querySelector('.cdr-balance').textContent.replace(/\s+/g, ' ').trim(), sum: document.getElementById('installment-summary-count').textContent, pays: document.getElementById('installment-summary-pay').textContent.replace(/\s+/g, ' ') }; }); };
  const nov = await row('2026-11');
  expect(nov.subs).toEqual(['Остання оплата · до 10 числа']); // 3 з 3; минулий місяць — без «Не внесено»
  const dec = await row('2026-12');
  expect(dec.subs).toEqual(['Не внесено: жовтень, листопад']);
  expect(dec.pay).toBe('—'); expect(dec.sum).toBe('сплачено 0 з 0'); expect(dec.pays).toContain('0 з 0 ₴');
  const jan = await row('2027-01');
  expect(jan.subs).toEqual(['Не внесено: жовтень, листопад']); expect(jan.pay).toBe('—');
  // дострокове погашення одним чеком: «Не внесено» немає
  await page.evaluate(() => { const now = new Date().toISOString(); expenses.push({ id: 'e2', name: 'Погашення', amount: 2000, date: '2026-10-20', category: '', subcategory: '', linkedInstallment: 'Тест ОЧ', linkedInstallmentId: 'c1', createdAt: now, updatedAt: now }); });
  await page.evaluate(() => { selectedMonth = '2026-12'; renderAll(); });
  await expect(page.locator('#installment-row-0')).toHaveCount(0); // Rev 2.32.820 (OCH-CLOSED): погашена зникає з наступного місяця
  await expect(page.locator('#och-closed-link')).toBeVisible();
  expect(errors).toEqual([]);
});
