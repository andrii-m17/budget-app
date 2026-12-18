// Rev 2.32.651 (DIAG-TRUTH): звіт, «Перевірки» й «Надіслані» кажуть правду (синтетичні дані, мок).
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
test('DIAG-TRUTH 5а: при обмеженні частоти код ручного звіту, а не автоматичного', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    recSentSet('MT-0101-0001', 'manual', 'sent');
    recSentSet('MT-0101-0002', 'incident', 'queued'); // автоматичний — новіший
    recRateMem = [{ type: 'manual', at: Date.now() }];
    const out = await recReportNow(function(){});
    return out;
  });
  expect(r.code).toBe('MT-0101-0001');
  expect(errors).toEqual([]);
});
test('DIAG-TRUTH 5б: «Немає мережі» знімається після підтвердженої доставки з черги', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    openRecReport();
    recLastCode = 'MT-0101-0003';
    recRenderReport('offline', 'MT-0101-0003');
    const before = document.getElementById('rec-report-title').textContent;
    recSentSet('MT-0101-0003', 'manual', 'sent');
    return { before: before, after: document.getElementById('rec-report-title').textContent };
  });
  expect(r.before).toBe('Немає мережі');
  expect(r.after).toBe('Звіт надіслано');
  expect(errors).toEqual([]);
});
test('DIAG-TRUTH 5в: «Копіювати код» у «Надісланих»', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const n = await page.evaluate(() => {
    recSentSet('MT-0101-0004', 'manual', 'sent');
    const list = document.createElement('div'); recFillSent(list);
    return list.querySelectorAll('button.n-diag-copy').length;
  });
  expect(n).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
test('DIAG-TRUTH 5г: прострочений невиконаний крок не рахується пройденим', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await boot(page);
  const r = await page.evaluate(() => {
    checksRenderMeta();
    const cur = CHECKS.filter(c => !checksClosedBy(checksReadState(), c, undefined, checksSharedMap()))[0];
    const st = checksReadState(); const all = checksAnswered(st);
    const exp = all.filter(c => { const a = checksClosedBy(st, c, undefined, checksSharedMap()); return !a || a.r === 'expired'; }).length;
    return { done: +document.getElementById('checks-done-count').textContent, expired: +document.getElementById('checks-expired-count').textContent, all: all.length, exp: exp, hasCur: !!cur };
  });
  expect(r.done + r.expired).toBe(r.all);
  expect(r.expired).toBe(r.exp);
  expect(errors).toEqual([]);
});
