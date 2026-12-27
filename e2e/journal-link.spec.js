// JOURNAL-LINK (Rev 2.32.814): рядок прив'язки до ОЧ у картці — «Останні» й повний Журнал, 375 і 440. Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
for (const w of [375, 440, 390]) {
  test(`814 рядок прив'язки, ширина ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 844 });
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await installClock(page);
    await page.goto('/index.html?fixture=empty');
    await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const d = localDateISO(), m = monthKey(d), now = new Date().toISOString();
      installmentAccounts.length = 0; expenses.length = 0;
      installmentAccounts.push({ name: '🖥 Тестова розстрочка з дуже довгою назвою для перевірки обрізання', cloudId: 'c1', initialAmount: 700, termMonths: 7, payment: 100, firstMonth: m, startDate: m + '-01', createdAt: now, updatedAt: now });
      const add = (id, name, amount, linked) => expenses.push(Object.assign({ id, name, amount, date: d, category: CATEGORIES.find(c => c.active).name, subcategory: '', createdAt: d + 'T0' + id.slice(1) + ':00:00Z', updatedAt: now }, linked ? { linkedInstallment: installmentAccounts[0].name, linkedInstallmentId: 'c1' } : {}));
      add('e1', 'Внесок перший', 100, true); add('e2', 'Внесок частинами', 40, true); add('e3', 'Без прив’язки', 50, false);
      populateMonths(); renderAll(); switchTab('vytraty');
    });
    await page.waitForTimeout(900);
    const read = sel => page.evaluate(sel => [...document.querySelectorAll(sel + ' .exp-inst-link')].map(r => { const n = r.querySelector('.eil-n'), t = r.querySelector('.eil-t'), card = r.closest('.expense-row'), rr = r.getBoundingClientRect(), cr = card.getBoundingClientRect(); return { num: n.textContent, numFits: n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().right <= rr.right, cut: t.scrollWidth > t.clientWidth, full: Math.abs(rr.left - cr.left - card.clientLeft) < 1.5 && Math.abs(cr.right - rr.right - 1) < 1.5, bottom: Math.abs(cr.bottom - rr.bottom - 1) < 1.5 }; }), sel);
    const want = [{ num: 'частина 2 з 7', numFits: true, cut: true, full: true, bottom: true }, { num: 'платіж 1 з 7', numFits: true, cut: true, full: true, bottom: true }];
    expect(await read('#records-list')).toEqual(want);
    if (w === 390 && process.env.JL_SHOT) { await page.emulateMedia({ colorScheme: 'dark' }); await page.locator('#records-list').screenshot({ path: process.env.JL_SHOT }); }
    await page.evaluate(() => openJournal()); await page.waitForTimeout(900);
    expect(await read('#journal-list')).toEqual(want);
    expect(errors).toEqual([]);
  });
}
