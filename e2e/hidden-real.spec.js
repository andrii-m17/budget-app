// HIDDEN-REAL (Rev 2.32.805): приховане справді приховане; закрита ОЧ без «залишок не внесено». Мок і синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');

async function boot(page) {
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(900);
}
// list: [{ balance: число | null, closed: true }]
async function seed(page, list) {
  await page.evaluate((items) => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO()), d = localDateISO();
    installmentAccounts.length = 0; expenses.length = 0; debts.length = 0;
    items.forEach((x, i) => {
      const name = 'Тест ОЧ ' + ['Груша', 'Слива'][i], id = 'hr-' + i;
      installmentAccounts.push({ name, cloudId: id, initialAmount: x.closed ? 1000 : 10000, termMonths: x.closed ? 1 : 10, payment: 1000, dueDay: 28, firstMonth: m0, startDate: m0 + '-01', createdAt: now, updatedAt: now });
      if (x.balance != null) debts.push({ id: 'd' + i, name, kind: 'installment', month: m0, balance: x.balance, monthlyPayment: 1000, createdAt: now, updatedAt: now });
      if (x.closed) expenses.push({ id: 'e' + i, name, amount: 1000, date: d, category: '', subcategory: '', createdAt: now, updatedAt: now, linkedInstallment: name, linkedInstallmentId: id });
    });
    selectedMonth = m0; populateMonths(); renderAll(); switchTab('analytics');
  }, list);
  await page.waitForTimeout(700);
}
const seen = (page, id) => page.evaluate((i) => { const el = document.getElementById(i); return !!el.offsetParent; }, id);

for (const [name, list, visible] of [
  ['0 + 0 відомі', [{ balance: 0 }, { balance: 0 }], false],
  ['9000 + 3000 відомі', [{ balance: 9000 }, { balance: 3000 }], false],
  ['один залишок невідомий', [{ balance: 9000 }, { balance: null }], true],
  ['усі без залишку, але закриті', [{ balance: null, closed: true }], false],
]) {
  test('плитка «ОЧ», ' + name + ': «Внести» ' + (visible ? 'видно' : 'не видно'), async ({ page }) => {
    await boot(page); await seed(page, list);
    expect(await seen(page, 'bal-inst-nobal')).toBe(visible);
  });
}
test('шторка «ОЧ»: закрита ОЧ без залишку має статус «Закрито», без «залишок не внесено»; відкрита — з ним', async ({ page }) => {
  await boot(page); await seed(page, [{ balance: null, closed: true }, { balance: null }]);
  const rows = await page.evaluate(() => { const h = document.createElement('div'); h.innerHTML = instSheetHtml(balTilesLast); return Array.from(h.querySelectorAll('.bal-dr')).map((r) => r.textContent); });
  expect(rows.length).toBe(2);
  expect(rows[0]).toContain('Закрито'); expect(rows[0]).not.toContain('залишок не внесено');
  expect(rows[1]).toContain('залишок не внесено'); expect(rows[1]).not.toContain('Закрито');
});
test('інші приховані елементи справді не видно', async ({ page }) => {
  await boot(page);
  const shown = await page.evaluate(() => ['checks-expired-btn', 'checks-expired-list', 'rec-report-code', 'rec-report-copy', 'mono-side-dot', 'sync-card', 'cloud-env-btn', 'bal-inst-nobal'].filter((id) => {
    const el = document.getElementById(id); el.style.display = ''; el.classList.add('hidden'); return getComputedStyle(el).display !== 'none';
  }));
  expect(shown).toEqual([]);
});
test('«Для розробника»: над першим видимим рядком картки немає зайвої лінії', async ({ page }) => {
  await boot(page);
  const top = await page.evaluate(() => {
    const rowsOf = (c) => Array.from(c.children).filter((e) => e.classList.contains('chk-row'));
    const rows = rowsOf(Array.from(document.querySelectorAll('#testing-drawer .chk-card')).find((c) => rowsOf(c).length >= 3));
    rows.slice(0, 2).forEach((e) => e.classList.add('hidden'));
    return getComputedStyle(rows[2]).borderTopWidth;
  });
  expect(top).toBe('0px');
});
