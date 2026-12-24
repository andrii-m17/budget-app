// Rev 2.32.717 (BAL-CARD): будова картки «Сімейний баланс», розгортання без перебудови, порожній стан, кнопка «Внести дохід». Синтетичні дані мока.
// Знімки й кадри — лише з BAL_SHOTS=<тека>.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { installClock } = require('./clock');
const SHOTS = process.env.BAL_SHOTS;
async function boot(page, noIncome){
  await page.setViewportSize({ width: 390, height: 844 });
  await installClock(page);
  await page.goto('/index.html?fixture=typical');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'));
  await page.waitForFunction(() => !document.querySelector('.avatar-status-dot.syncing'), null, { timeout: 15000 }).catch(() => {});
  if (noIncome) await page.evaluate(() => { incomes.forEach(i => { if (monthKey(i.date) === selectedMonth) i.deletedAt = new Date().toISOString(); }); renderAll(); });
  await page.evaluate(() => switchTab('analytics'));
  await page.waitForTimeout(1800);
}
const rows = page => page.evaluate(() => {
  const card = document.getElementById('bal-card').getBoundingClientRect().top;
  return [...document.querySelectorAll('#bal-card > .bal-cols .bal-lab, #bal-card > .bal-cols .bal-cv, #bal-card > .bal-cols .bal-cap')].map(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [c.fontFamily, c.fontSize, c.textTransform, e.textContent, Math.round((r.top - card) * 2) / 2, Math.round(r.left * 2) / 2]; });
});
const toggle = async page => { await page.click('#bal-toggle'); await page.waitForTimeout(600); };

test('П1–П3: «Доходи/Витрати» однакові в обох станах; чотири показники однакової будови без монопростору', async ({ page }) => {
  await boot(page);
  const before = await rows(page);
  await toggle(page);
  expect(await rows(page)).toEqual(before);
  const s = await page.evaluate(() => ({
    labels: [...document.querySelectorAll('#bal-card .bal-lab')].map(e => e.firstChild.nextSibling.textContent.trim()),
    icons: document.querySelectorAll('#bal-card .bal-lab > svg.bal-mic').length,
    mono: [...document.querySelectorAll('#bal-card *')].filter(e => /Mono/i.test(getComputedStyle(e).fontFamily)).length,
    sizes: new Set([...document.querySelectorAll('#bal-card .bal-cv')].map(e => getComputedStyle(e).fontSize)).size,
  }));
  expect(s.labels).toEqual(['Доходи', 'Витрати', "Обов'язкові платежі", 'Вільні гроші']);
  expect(s.icons).toBe(4); expect(s.mono).toBe(0); expect(s.sizes).toBe(1);
  await toggle(page);
  expect(await rows(page)).toEqual(before);
});

test('П4–П5: без доходу «—» в обох станах, вільні гроші «—», кнопка веде на «Облік → Доходи»', async ({ page }) => {
  await boot(page, true);
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('#bal-c-inc-v')).toHaveText('—');
    await expect(page.locator('#bal-c-inc-pill')).toBeHidden();
    if (!i) await toggle(page);
  }
  await expect(page.locator('#bal-v-free')).toHaveText('—');
  await expect(page.locator('#bal-f-pct')).toHaveText('після внесення доходу');
  await expect(page.locator('#bal-sel-inc')).toHaveText(/^\d+ місяц\S+ · \S+ не внесено$/);
  const n = parseInt(await page.locator('#bal-sel-inc').textContent(), 10);
  await expect(page.locator('#bal-ch-inc circle')).toHaveCount(n - 1);
  const box = await page.locator('#bal-add-income').boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.click('#bal-add-income'); await page.waitForTimeout(600);
  await expect(page.locator('#acct-tab-btn-data.active')).toBeVisible();
});

test('BAL-CARD-2: під «Вільними грошима» — «на день» у поточному місяці із залишком, інакше частка доходу', async ({ page }) => {
  await boot(page);
  await toggle(page);
  const hint = page.locator('#bal-f-pct');
  await expect(hint, 'перевищено').toHaveText(/^\d+% доходу$/);
  await page.evaluate(() => { incomes.push({ id: 'bal-inc', date: selectedMonth + '-02', amount: 500000, source: 'Тест', deletedAt: null }); renderAll(); });
  await expect(hint, 'залишок > 0').toHaveText(/^≈ [\d\s]+₴ на день до кінця місяця$/);
  await page.evaluate(() => { const p = shiftMonth(selectedMonth, -1); incomes.push({ id: 'bal-inc-p', date: p + '-02', amount: 500000, source: 'Тест', deletedAt: null }); onMonthChange(p); });
  await expect(hint, 'минулий місяць').toHaveText(/^\d+% доходу$/);
});

test('П3: рух лише рамкою й вмістом; «зменшити рух» — без анімацій', async ({ page }) => {
  await boot(page);
  const anim = () => page.evaluate(() => { toggleBalanceCard(); return document.getAnimations().filter(a => a.effect && a.effect.getKeyframes && a.effect.target && !a.animationName && !a.transitionProperty).map(a => [a.effect.target.className, a.effect.getTiming().duration, [...new Set(a.effect.getKeyframes().flatMap(Object.keys))].filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)).sort().join()]); });
  const a = await anim();
  expect(a.length).toBeGreaterThanOrEqual(3);
  a.forEach(x => expect(x[2]).toMatch(/^(clipPath|translate|opacity|opacity,transform)$/));
  await page.waitForTimeout(600);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await anim()).toEqual([]);
});

test('знімки й кадри (BAL_SHOTS)', async ({ page }) => {
  test.skip(!SHOTS, 'лише для звіту');
  test.setTimeout(180000);
  fs.mkdirSync(SHOTS, { recursive: true });
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });
  const show = () => page.evaluate(() => document.getElementById('bal-card').scrollIntoView({ block: 'start' }));
  for (const theme of ['dark', 'light']) for (const noIncome of [true, false]) {
    await boot(page, noIncome);
    await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
    await page.waitForTimeout(400);
    const n = theme + (noIncome ? '-bez-dohodu' : '-z-dohodom');
    await shot(n + '-zghornuto'); await toggle(page); await page.waitForTimeout(900); await shot(n + '-rozghornuto'); await toggle(page);
  }
  await boot(page, true);
  for (const [dir, ms] of [['open', 300], ['close', 220]]) {
    await page.evaluate(() => { toggleBalanceCard(); document.getAnimations().forEach(a => a.pause()); });
    for (let i = 0; i < 6; i++) { await page.evaluate(t => document.getAnimations().forEach(a => { a.currentTime = t; }), Math.min(ms - 1, i * ms / 5)); await shot('frame-' + dir + '-' + i); }
    await page.evaluate(() => document.getAnimations().forEach(a => a.play())); await page.waitForTimeout(600);
  }
});

// Rev 2.32.745 (REG-740 П5, реєстр №22): на 320 px бейджі порівняння не накладаються й не виходять за картку.
test('745: бейджі «Сімейного балансу» на 320 px', async ({ page }) => {
  await boot(page);
  await page.setViewportSize({ width: 320, height: 700 }); await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    ['bal-c-inc-pill', 'bal-c-exp-pill'].forEach(id => { const el = document.getElementById(id); el.textContent = '▲ 128%'; el.classList.remove('hidden'); });
    const box = id => document.getElementById(id).getBoundingClientRect(), card = document.getElementById('bal-c-inc-pill').closest('.bal-card').getBoundingClientRect();
    const a = box('bal-c-inc-pill'), b = box('bal-c-exp-pill'), cols = document.getElementById('bal-c-inc-pill').closest('.bal-cols').children;
    const c0 = cols[0].getBoundingClientRect(), c1 = cols[1].getBoundingClientRect();
    return { in0: a.left >= c0.left && a.right <= c0.right + 0.5, in1: b.left >= c1.left && b.right <= c1.right + 0.5, inCard: b.right <= card.right, row: Math.abs(box('bal-c-inc-v').top - box('bal-c-exp-v').top) };
  });
  expect(r.in0, 'бейдж доходів у своїй колонці').toBe(true);
  expect(r.in1, 'бейдж витрат у своїй колонці').toBe(true);
  expect(r.inCard).toBe(true);
  expect(r.row, 'числа лишаються на одній лінії').toBeLessThan(1);
});
// Rev 2.32.746 (REG-740 П6, реєстр №25): підрядок «Обов'язкових платежів» без доходу — лише місяць.
test('746: підрядок обов\'язкових платежів без доходу', async ({ page }) => {
  await boot(page, true);
  await expect(page.locator('#bal-m-pct')).toHaveText(/^за [а-яіїєґ]+$/);
});
