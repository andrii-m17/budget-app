// OCH-LINK-TOKEN, X6: знімки форми «Нова витрата» зі станом прив'язки ОЧ «до/після» (темна/світла, 320 і 390 pt, зокрема з довгою назвою ОЧ). Лише знімки; не входить до обов'язкових наборів.
// Запуск: OLT_BASE=http://127.0.0.1:8941 OLT_TAG=before OLT_TS=... (старий код) і без OLT_BASE (поточний, tag after). Тека: docs/ui/och-link-token/<OLT_TS>/.
const { test, devices } = require('@playwright/test');
const fs = require('fs');
const { installClock } = require('./clock');
const TS = process.env.OLT_TS || 'manual', TAG = process.env.OLT_TAG || 'after';
const BASE = process.env.OLT_BASE || ('http://127.0.0.1:' + (process.env.E2E_PORT || 8935));
const LONG = 'Банк Альфа Ноутбук для дому і роботи розстрочка 24';
for (const theme of ['dark', 'light']) for (const w of [320, 390]) {
  test('знімки ' + TAG + ' ' + theme + ' ' + w, async ({ browser }) => {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: w, height: 760 }, serviceWorkers: 'block', baseURL: BASE, colorScheme: theme });
    const page = await ctx.newPage(); await installClock(page);
    await page.addInitScript((th) => { try { localStorage.setItem('budget_theme_v1', th); } catch (e) {} }, theme);
    await page.goto('/index.html?fixture=empty');
    await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
    await page.waitForTimeout(1500);
    await page.evaluate((LONGN) => {
      const now = new Date().toISOString(), m0 = monthKey(localDateISO());
      const prev = n => { const d = new Date(+m0.slice(0, 4), +m0.slice(5, 7) - 1 - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
      const mk = (name, id) => ({ name, cloudId: id, initialAmount: 10000, termMonths: 10, payment: 1000, dueDay: 20, firstMonth: prev(5), startDate: prev(5) + '-20', createdAt: now, updatedAt: now });
      installmentAccounts.length = 0; installmentAccounts.push(mk('Телефон', 'c-1'), mk(LONGN, 'c-2'));
      expenses.length = 0; debts.length = 0;
      for (let i = 5; i >= 1; i--) { ['Телефон', LONGN].forEach(n => expenses.push({ id: n + i, name: 'платіж', amount: 1000, date: prev(i) + '-20', category: '', subcategory: '', linkedInstallment: n, createdAt: now, updatedAt: now })); }
      renderAll(); switchTab('vytraty');
    }, LONG);
    await page.waitForTimeout(500);
    fs.mkdirSync('docs/ui/och-link-token/' + TS, { recursive: true });
    const shot = async (state, fn) => { await page.evaluate(fn); await page.waitForTimeout(500); await page.locator('.expense-entry').first().screenshot({ path: 'docs/ui/och-link-token/' + TS + '/' + TAG + '-' + state + '-' + theme + '-' + w + '.png' }); };
    // A: з «Платежів», назва ОЧ збігається, місяць той самий (типовий рядок)
    await shot('payments', () => { const it = computeUpcomingNow(40, null); const item = [].concat(it.items, it.later, it.unconfirmed).find(x => x.name === 'Телефон'); payApplyPrefill(item, 0); });
    // B: довга назва ОЧ, інша назва витрати
    await shot('long', (() => { return function () {}; })());
    await page.evaluate((LONGN) => { confirmedInstallmentLinkIdx = -1; document.getElementById('expfielda7').value = 'Кава'; document.getElementById('f-amount').value = '1000'; confirmInstallmentLink(1); }, LONG);
    await page.waitForTimeout(500);
    await page.locator('.expense-entry').first().screenshot({ path: 'docs/ui/och-link-token/' + TS + '/' + TAG + '-long-' + theme + '-' + w + '.png' });
    await ctx.close();
  });
}
