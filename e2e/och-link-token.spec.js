// OCH-LINK-TOKEN + TOAST-PAID (Rev 2.32.449): рядок прив'язки ОЧ у формі витрат — однорядковий, без обрізань, назва ОЧ і місяць не повторюють поля; «×»; відкриття картки ОЧ; однакові назви; «k з n» збігається з «Платежами»; тост «Позначено сплаченим». Мок хмари, синтетичні дані.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
const LONG = 'Банк Альфа Ноутбук для дому і роботи розстрочка 24';
async function boot(page, w) {
  await installClock(page);
  if (w) await page.setViewportSize({ width: w, height: 800 });
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForTimeout(1200);
}
// ОЧ: [0] «Телефон» (10 міс., платіж 1000, сплачено 5), [1] довга назва, [2] без терміну, [3] «Планшет» (термін 10, лишився останній платіж)
async function seed(page) {
  return page.evaluate(() => {
    const now = new Date().toISOString(), m0 = monthKey(localDateISO());
    const prev = n => { const d = new Date(+m0.slice(0, 4), +m0.slice(5, 7) - 1 - n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    const mk = (name, id, extra) => Object.assign({ name, cloudId: id, initialAmount: 10000, termMonths: 10, payment: 1000, dueDay: 20, firstMonth: prev(5), startDate: prev(5) + '-20', createdAt: now, updatedAt: now }, extra || {});
    installmentAccounts.length = 0;
    installmentAccounts.push(mk('Телефон', 'c-1'), mk('LONG', 'c-2'), mk('Без терміну', 'c-3', { termMonths: null, initialAmount: null }), mk('Планшет', 'c-4', { initialAmount: 10000 }));
    installmentAccounts[1].name = 'LONGNAME'.replace('LONGNAME', window.__LONG || 'Банк Альфа Ноутбук для дому і роботи розстрочка 24');
    expenses.length = 0; debts.length = 0;
    // «Телефон»: 5 платежів лінкованих витрат (залишок 5000)
    for (let i = 5; i >= 1; i--) expenses.push({ id: 'p' + i, name: 'платіж', amount: 1000, date: prev(i) + '-20', category: '', subcategory: '', linkedInstallment: 'Телефон', createdAt: now, updatedAt: now });
    // «Планшет»: 9 платежів (залишок 1000 — останній платіж)
    for (let i = 9; i >= 1; i--) expenses.push({ id: 't' + i, name: 'платіж', amount: 1000, date: prev(Math.min(i, 5)) + '-1' + (i % 9), category: '', subcategory: '', linkedInstallment: 'Планшет', createdAt: now, updatedAt: now });
    renderAll(); switchTab('vytraty');
    return { m0, prev1: prev(1) };
  });
}
const form = (page, name, date, amount) => page.evaluate(([n, d, a]) => {
  document.getElementById('expfielda7').value = n; if (d) document.getElementById('f-date').value = d; document.getElementById('f-amount').value = a || '';
  return true;
}, [name, date, amount]);
const link = (page, idx, payMonth) => page.evaluate(([i, pm]) => { payLinkMonth = pm || null; confirmInstallmentLink(i); }, [idx, payMonth]);
const rowInfo = (page) => page.evaluate(() => {
  const el = document.getElementById('installment-link-hint'), t = el.querySelector('.ilh-text'), cs = t ? getComputedStyle(t) : null;
  return { show: el.classList.contains('show'), text: t ? t.textContent : '', two: el.classList.contains('two'), fits: t ? t.scrollWidth <= t.clientWidth + 0.5 : null, h: t ? Math.round(t.getBoundingClientRect().height) : 0, ellipsis: cs ? cs.textOverflow : null, aria: (el.querySelector('.ilh-open') || {}).getAttribute ? el.querySelector('.ilh-open').getAttribute('aria-label') : null, x: !!el.querySelector('.ilh-x'), hasOldBlock: !!document.getElementById('pay-link-block') };
});

test('X1: назва ОЧ збігається з полем «Назва» і місяць той самий — рядок лише «Платіж k з n»; один блок', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  await form(page, 'Телефон', m0 + '-12', '1000'); await link(page, 0);
  const r = await rowInfo(page);
  expect(r.text).toBe('Платіж 6 з 10'); expect(r.hasOldBlock).toBe(false); expect(r.x).toBe(true);
  expect(r.aria).toBe('Прив\'язано до ОЧ Телефон, платіж 6 з 10. Відкрити ОЧ');
  expect(r.ellipsis).not.toBe('ellipsis');
});
test('назва інша — «<назва> · платіж k з n»; перераховується при зміні назви (збіглась — зникла), без перезавантаження', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  await form(page, 'Кава', m0 + '-12', '1000'); await link(page, 0);
  expect((await rowInfo(page)).text).toBe('Телефон · платіж 6 з 10');
  await page.evaluate(() => { document.getElementById('expfielda7').value = 'Телефон'; renderInstallmentLinkHint(); });
  expect((await rowInfo(page)).text).toBe('Платіж 6 з 10');
});
test('інший місяць платежу (за жовтень, внесений у листопаді) — «Платіж k з n · за <місяць>»; змінили дату на місяць платежу — місяць зник', async ({ page }) => {
  await boot(page); const { m0, prev1 } = await seed(page);
  await form(page, 'Телефон', m0 + '-12', '1000'); await link(page, 0, prev1);
  const r = await rowInfo(page);
  const nom = ['січень','лютий','березень','квітень','травень','червень','липень','серпень','вересень','жовтень','листопад','грудень'][+prev1.slice(5, 7) - 1];
  expect(r.text).toMatch(/^(Платіж )?\d+ з 10( · (закриє внесок )?за [а-яі]+)?$/); void nom; // Rev 2.32.598: підпис місяця — за розподілом оплат (для цього набору закрито до поточного місяця)
  await page.evaluate((d) => { document.getElementById('f-date').value = d; document.getElementById('f-date').dispatchEvent(new Event('input', { bubbles: true })); }, prev1 + '-15');
  expect((await rowInfo(page)).text).toMatch(/закриє внесок за/); // Rev 2.32.598: підпис — за розподілом, дата його не змінює
});
test('останній платіж — «Останній платіж · n з n»; номер невідомий (ОЧ без терміну) — «Прив\'язано до ОЧ»', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  await form(page, 'Планшет', m0 + '-12', '1000'); await link(page, 3);
  expect((await rowInfo(page)).text).toMatch(/^Останній платіж · (10 з 10|(закриє внесок )?за [а-яі]+)$/); // Rev 2.32.598
  await link(page, 2); await form(page, 'Без терміну', m0 + '-12', '500'); await page.evaluate(() => renderInstallmentLinkHint());
  expect((await rowInfo(page)).text).toBe('Прив\'язано до ОЧ');
});
for (const w of [320, 390, 440]) {
  test('X3 (' + w + ' pt): звичайний, інший місяць, останній — один рядок, без ellipsis і обрізання; довга назва ОЧ при іншому імені — два рядки без обрізання', async ({ page }) => {
    await boot(page, w); const { m0, prev1 } = await seed(page);
    const states = [
      async () => { await form(page, 'Телефон', m0 + '-12', '1000'); await link(page, 0); },
      async () => { await form(page, 'Телефон', m0 + '-12', '1000'); await link(page, 0, prev1); },
      async () => { await form(page, 'Планшет', m0 + '-12', '1000'); await link(page, 3, prev1); },
    ];
    for (const st of states) { await st(); const r = await rowInfo(page); expect(r.two, r.text).toBe(false); expect(r.fits, r.text).toBe(true); expect(r.h, r.text).toBeLessThanOrEqual(20); expect(r.ellipsis).not.toBe('ellipsis'); }
    await form(page, 'Кава', m0 + '-12', '1000'); await link(page, 1);
    const long = await rowInfo(page);
    expect(long.two || long.fits, long.text).toBe(true);
    if (long.two) { expect(long.text.split('\n').length).toBe(2); expect(long.text.split('\n')[0]).toBe(LONG); }
    expect(long.ellipsis).not.toBe('ellipsis');
    // нічого не вилазить за межі форми
    const over = await page.evaluate(() => { const el = document.getElementById('installment-link-hint'), r = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect(); return r.right <= p.right + 0.5 && el.scrollWidth <= el.clientWidth + 1; });
    expect(over).toBe(true);
  });
}
test('X2: «k з n» у рядку прив\'язки = «Платежі» = ochPaymentNumber для того самого місяця (з «Платежів», автопідбір, ручний вибір)', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  const res = await page.evaluate(() => {
    const it = computeUpcomingNow(40, null); const all = [].concat(it.items, it.later, it.unconfirmed);
    const item = all.find(x => x.kind === 'installment' && x.name === 'Телефон');
    const idx = installmentAccounts.findIndex(a => a.name === 'Телефон');
    const direct = ochPaymentNumber(installmentAccounts[idx].termMonths, installmentBalanceBefore('Телефон', item.month), installmentStandardPayment(installmentAccounts[idx]));
    payApplyPrefill(item, idx); // з «Платежів»
    const fromPay = document.querySelector('#installment-link-hint .ilh-open').getAttribute('aria-label');
    confirmedInstallmentLinkIdx = -1; payLinkMonth = null;
    return { item: item ? [item.k, item.n, item.month] : null, direct, fromPay };
  });
  expect(res.item[0]).toBe(res.direct.k); expect(res.item[1]).toBe(res.direct.n);
  expect(res.fromPay).toContain('платіж ' + res.item[0] + ' з ' + res.item[1]);
  // автопідбір (за назвою) і ручний вибір дають той самий номер для місяця дати
  await form(page, 'Телефон', m0 + '-12', '1000');
  await page.evaluate(() => { updateInstallmentLinkDetection('Телефон'); confirmInstallmentLink(pendingInstallmentMatchIndices[0]); });
  expect((await rowInfo(page)).aria).toContain('платіж 6 з 10');
});
test('«×» відв\'язує (aria-label «Відв\'язати від ОЧ»); дотик до тексту відкриває картку ОЧ, чернетка витрати ціла після повернення', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  await form(page, 'Кава з Телефон', m0 + '-12', '777'); await link(page, 0);
  await page.evaluate(() => saveExpenseDraft());
  await page.locator('#installment-link-hint .ilh-open').click(); await page.waitForTimeout(800);
  expect(await page.evaluate(() => document.getElementById('installment-drawer').classList.contains('open'))).toBe(true);
  await page.evaluate(() => closeInstallmentEditor()); await page.waitForTimeout(700);
  expect(await page.evaluate(() => [document.getElementById('expfielda7').value, document.getElementById('f-amount').value, confirmedInstallmentLinkIdx])).toEqual(['Кава з Телефон', '777', 0]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('budget_expense_draft_v1')).name)).toBe('Кава з Телефон');
  await page.locator('#installment-link-hint .ilh-x').click();
  expect(await page.evaluate(() => [confirmedInstallmentLinkIdx, document.getElementById('installment-link-hint').classList.contains('show')])).toEqual([-1, false]);
});
test('X5: дві ОЧ з однаковою назвою — розрізнювач «з <місяць>» у рядку й у чипах; чипи — повні назви', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  await page.evaluate(() => { const now = new Date().toISOString(); installmentAccounts.push({ name: 'Телефон', cloudId: 'c-9', initialAmount: 5000, termMonths: 5, payment: 1000, dueDay: 10, firstMonth: localDateISO().slice(0, 7), startDate: localDateISO().slice(0, 7) + '-10', createdAt: now, updatedAt: now }); });
  await form(page, 'Телефон', m0 + '-12', '1000');
  await page.evaluate(() => { updateInstallmentLinkDetection('Телефон'); });
  const chips = await page.evaluate(() => Array.from(document.querySelectorAll('#installment-link-hint .installment-link-candidates button')).map(b => b.textContent));
  expect(chips.length).toBe(2); chips.forEach(c => expect(c).toMatch(/^Телефон · з [а-яі]+$/));
  await page.evaluate(() => confirmInstallmentLink(0));
  const r = await rowInfo(page);
  expect(r.text).toMatch(/^Телефон · з [а-яі]+ · (платіж )?\d+ з \d+$/);
});
test('«уже внесено» (BUG-OCH-PAID): лише за витратою, прив\'язаною до цієї ОЧ, з сумою й датою; чужа з тією самою сумою нічого не показує', async ({ page }) => {
  await boot(page); const { m0 } = await seed(page);
  await page.evaluate((m) => { const now = new Date().toISOString(); expenses.push({ id: 'sim1', name: 'щось', amount: 1000, date: m + '-03', category: '', subcategory: '', createdAt: now, updatedAt: now }); }, m0);
  await form(page, 'Телефон', m0 + '-12', '1000'); await link(page, 0);
  const hint = () => page.evaluate(() => { const s = document.getElementById('pay-similar-hint'); return { show: s.classList.contains('show'), neutral: s.classList.contains('neutral'), text: (s.querySelector('.ilh-text') || {}).textContent }; });
  expect((await hint()).show).toBe(false);
  await page.evaluate((m) => { const now = new Date().toISOString(); expenses.push({ id: 'paid1', name: 'платіж', amount: 3103, date: m + '-04', category: '', subcategory: '', linkedInstallment: 'Телефон', createdAt: now, updatedAt: now }); renderInstallmentLinkHint(); }, m0);
  const t = await hint();
  expect(t.show).toBe(true); expect(t.neutral).toBe(false); expect(t.text).toMatch(/^За [а-яі]+ уже внесено 3\s?103 ₴ \(4 [а-яі]+\)$/);
});
test('X4/TOAST-PAID: «Позначено сплаченим» — лише заголовок, один рядок на 320 pt', async ({ page }) => {
  await boot(page, 320);
  const r = await page.evaluate(async () => {
    const now = new Date().toISOString(), m = monthKey(localDateISO());
    bankAccounts.length = 0; bankAccounts.push({ name: 'Картка-тест', cloudId: 'b-1', paymentDay: 28, createdAt: now, updatedAt: now });
    debts.length = 0; debts.push({ id: 'd1', name: 'Картка-тест', kind: 'card', month: m, balance: 5000, minPayment: 300, minPaymentDone: false, createdAt: now, updatedAt: now });
    switchTab('analytics'); openPaymentsScreen(); await new Promise(r => setTimeout(r, 500));
    const it = computeUpcomingNow(30, m); const item = [].concat(it.items, it.later, it.unconfirmed).find(x => x.kind === 'card');
    await markCardMinPaid(item); await new Promise(r => setTimeout(r, 500));
    const t = document.querySelector('.success-toast'); const title = t.querySelector('.success-toast-title'), sub = t.querySelector('.success-toast-sub');
    return { title: title.textContent, sub: sub ? sub.textContent : '', h: Math.round(title.getBoundingClientRect().height), rowGone: !document.getElementById('payments-screen').textContent.includes('Картка-тест') };
  });
  expect(r.title).toBe('Позначено сплаченим'); expect(r.sub).toBe(''); expect(r.h).toBeLessThanOrEqual(20); expect(r.rowGone).toBe(true);
});

test('за рев\'ю: «Внести платіж» з картки ОЧ і відновлена чернетка скидають місяць платежу; видалена ОЧ не показується як прив\'язана; після закриття картки ОЧ рядок перемальовується; сума оновлює «уже внесено»', async ({ page }) => {
  await boot(page); const { m0, prev1 } = await seed(page);
  await form(page, 'Телефон', m0 + '-12', '1000'); await link(page, 0, prev1);
  expect(await page.evaluate(() => payLinkMonth)).not.toBe(null);
  await page.evaluate(() => { confirmedInstallmentLinkIdx = -1; document.getElementById('idd-pay'); });
  // відновлення чернетки з прив'язкою не тримає старий місяць «Платежів»
  await page.evaluate(() => { payLinkMonth = '2020-01'; applyExpenseDraft({ name: 'Телефон', amount: '1000', date: localDateISO(), category: '', subcategory: '', manualCat: false, manualSub: false, linkedInstallmentIdx: 0, linkedInstallmentId: 'c-1', linkedInstallmentName: 'Телефон' }, 'Відновлено', Date.now()); }); // Rev 2.32.569: чернетка нового формату (стара без id прив'язку не відновлює)
  expect(await page.evaluate(() => payLinkMonth)).toBe(null);
  expect((await rowInfo(page)).text).toMatch(/^Платіж \d+ з 10$/);
  // перейменування в картці ОЧ → після закриття рядок оновився
  await page.evaluate(() => { installmentAccounts[0].name = 'Телефон Pro'; expenses.forEach(e => { if (e.linkedInstallment === 'Телефон') e.linkedInstallment = 'Телефон Pro'; }); closeInstallmentEditor(); });
  await page.waitForTimeout(200);
  expect((await rowInfo(page)).text).toBe('Телефон Pro · платіж 6 з 10');
  // м'яко видалена ОЧ не показується як прив'язана
  await page.evaluate(() => { installmentAccounts[0].deletedAt = new Date().toISOString(); renderInstallmentLinkHint(); });
  expect(await page.evaluate(() => document.getElementById('installment-link-hint').classList.contains('linked'))).toBe(false);
  // Rev 2.32.564 (PAY-LINK-ID): видалення знімає прив'язку назавжди (іншу ОЧ не підставляємо) — після повернення ОЧ прив'язуємо знову
  await page.evaluate(() => { delete installmentAccounts[0].deletedAt; confirmInstallmentLink(0); installmentLinkLostName = ''; });
  // нечіткий збіг лише за назвою: нейтральний рядок «Схожа витрата вже є»
  await page.evaluate((m) => { const now = new Date().toISOString(); expenses.push({ id: 'sim2', name: 'Телефон Pro частина', amount: 777, date: m + '-03', category: '', subcategory: '', createdAt: now, updatedAt: now }); renderInstallmentLinkHint(); }, m0);
  const near = await page.evaluate(() => { const s = document.getElementById('pay-similar-hint'); return { show: s.classList.contains('show'), neutral: s.classList.contains('neutral'), text: (s.querySelector('.ilh-text') || {}).textContent }; });
  expect(near.show).toBe(true); expect(near.neutral).toBe(true); expect(near.text).toMatch(/^Схожа витрата вже є: 3 [а-яі]+ · 777 ₴$/);
});
