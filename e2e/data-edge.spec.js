// Rev 2.32.675+ (DATA-EDGE-1): цілісність даних. Лише мок, нічого в живу базу.
const { test, expect } = require('@playwright/test');
const { installClock } = require('./clock');
async function boot(page){
  await installClock(page);
  await page.goto('/index.html?fixture=empty');
  await page.waitForFunction(() => window.MockCloud && typeof cloudSession !== 'undefined' && cloudSession && cloudSession.user && document.querySelector('.tabbar-glass'), null, { timeout: 30000 });
  await page.waitForTimeout(800);
}
test('П3: A повільний, B швидкий → діалог відновлення лише для B (назва й дата копії B)', async ({ page }) => {
  test.setTimeout(120000);
  await boot(page);
  const r = await page.evaluate(async () => {
    const delays = []; const RealFR = window.FileReader;
    window.FileReader = function(){ const fr = new RealFR(); const orig = fr.readAsText.bind(fr);
      fr.readAsText = function(f){ const d = f.name.indexOf('A') === 0 ? 300 : 10; setTimeout(() => orig(f), d); }; return fr; };
    const shown = []; window.rsConfirm = function(t, b){ shown.push(b); };
    const mk = (name, createdAt) => { const dt = new DataTransfer(); dt.items.add(new File([JSON.stringify({ __budgetBackup: true, schemaVersion: SCHEMA_VERSION, createdAt: createdAt, data: { budget_expenses_v1: '[]' } })], name, { type: 'application/json' })); return dt.files; };
    const input = document.getElementById('restore-backup-file');
    input.files = mk('A-стара.json', '2026-01-05T10:00:00.000Z'); handleRestoreBackupFile({ target: input });
    input.files = mk('B-нова.json', '2026-03-07T10:00:00.000Z'); handleRestoreBackupFile({ target: input });
    await new Promise(r => setTimeout(r, 900));
    return shown;
  });
  expect(r.length).toBe(1);
  expect(r[0]).toContain('B-нова.json'); expect(r[0]).toContain('копія від'); expect(r[0]).not.toContain('A-стара');
});
