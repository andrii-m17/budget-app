// Rev 2.32.229: детермінований «сьогодні» для всіх E2E: годинник сторінки фіксується на E2E_DAY-те число (за замовчуванням 15-те) поточного місяця, 12:00 за місцевим часом; далі час іде природно.
// Фікстури мока не містять записів новіших за «сьогодні» (див. generateFixture), тож результат не залежить від дня запуску. Перевірка: E2E_DAY=1 | 15 | 31 npm run e2e (31 обрізається до останнього дня місяця).
const day = Number(process.env.E2E_DAY || 15);
// E2E-TRIAGE: E2E_MONTH=1..12 (місяць поточного року) і E2E_HOUR (за замовчуванням 12) — для перевірки залежності тестів від місяця й доби.
const monthEnv = process.env.E2E_MONTH ? Number(process.env.E2E_MONTH) - 1 : null, hourEnv = process.env.E2E_HOUR ? Number(process.env.E2E_HOUR) : 12, minEnv = process.env.E2E_MIN ? Number(process.env.E2E_MIN) : 0;
function fixedNow(){
  const n = new Date(), mo = monthEnv === null ? n.getMonth() : monthEnv, last = new Date(n.getFullYear(), mo + 1, 0).getDate();
  return new Date(n.getFullYear(), mo, Math.min(day, last), hourEnv, minEnv, 0);
}
async function installClock(page){ await page.clock.install({ time: fixedNow() }); }
module.exports = { installClock, fixedNow };
