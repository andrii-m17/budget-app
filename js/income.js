// Rev 2.32.457 (OBLIK-INC): чисті функції «Облік → Доходи» — список, підсумок і графік «Пів року» шторки доходу. Без стану й DOM; відображення — index.html (populateIncomeTable, openIncomeEditor). Звичайний скрипт, глобальні функції (як js/util-*.js).
const INC_MONTHS_LOC = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні', 'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];
const INC_MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const INC_MONTHS_SHORT = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
const INC_BAR_MAX_H = 77; // висота найвищого стовпчика графіка, pt (макет: поле 100 pt з місцем під підпис суми)
function incMonthLoc(ym){ return INC_MONTHS_LOC[+String(ym).slice(5, 7) - 1] || ''; }   // «у листопаді»
function incMonthGen(ym){ return INC_MONTHS_GEN[+String(ym).slice(5, 7) - 1] || ''; }   // «до листопада»
function incMonthShort(ym){ return INC_MONTHS_SHORT[+String(ym).slice(5, 7) - 1] || ''; }
function incShiftMonth(ym, n){ const y = +String(ym).slice(0, 4), m = +String(ym).slice(5, 7) - 1 + n; const d = new Date(Date.UTC(y, m, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); }
function incFmt(n){ return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
// Ряд за 6 місяців (5 попередніх + поточний, від найстарішого): getAmount(ym) → число (> 0) або null, якщо за місяць нічого не внесено.
function incomeSeries(getAmount, ym, count){
  const n = count || 6, out = [];
  for(let i = n - 1; i >= 0; i--){ const m = incShiftMonth(ym, -i); const a = getAmount(m); out.push({ month: m, amount: (a != null && a > 0) ? a : null }); }
  return out;
}
// Різниця із попереднім: null, якщо чогось із двох нема. pct — ціле, до найближчого.
function incomeDelta(cur, prev){
  if(!(cur > 0) || !(prev > 0)) return null;
  const diff = cur - prev;
  return { diff: diff, pct: Math.round(diff / prev * 100), dir: diff > 0 ? 'up' : (diff < 0 ? 'down' : 'same') };
}
// Підпис рядка джерела: внесено → порівняння з попереднім місяцем; порожньо → «У <місяці> X ₴» (або порожній рядок, якщо й там нічого).
function incomeRowSub(cur, prev, prevMonth){
  const loc = incMonthLoc(prevMonth), gen = incMonthGen(prevMonth);
  if(cur > 0){
    if(!(prev > 0)) return { text: 'У ' + loc + ' не було', tone: 'none' };
    const d = cur - prev;
    if(d === 0) return { text: 'Як у ' + loc, tone: 'same' };
    return { text: (d > 0 ? '▲ ' : '▼ ') + incFmt(Math.abs(d)) + ' ₴ до ' + gen, tone: d > 0 ? 'up' : 'down' };
  }
  return { text: prev > 0 ? 'У ' + loc + ' ' + incFmt(prev) + ' ₴' : '', tone: 'none' };
}
// Середнє лише за місяці з даними (значення > 0), округлене до сотень; null, якщо даних нема.
function incomeAvg(values){
  const v = (values || []).filter(function(x){ return x != null && x > 0; });
  if(!v.length) return null;
  return Math.round(v.reduce(function(a, b){ return a + b; }, 0) / v.length / 100) * 100;
}
// Частки джерел у відсотках (цілі, сума 100 — метод найбільшого залишку); джерела без суми дають 0.
function incomeShares(amounts){
  const a = (amounts || []).map(function(x){ return x > 0 ? x : 0; }), tot = a.reduce(function(s, x){ return s + x; }, 0);
  if(!tot) return a.map(function(){ return 0; });
  const raw = a.map(function(x){ return x / tot * 100; }), fl = raw.map(Math.floor);
  let left = 100 - fl.reduce(function(s, x){ return s + x; }, 0);
  raw.map(function(x, i){ return [x - Math.floor(x), i]; }).sort(function(p, q){ return q[0] - p[0] || p[1] - q[1]; }).forEach(function(p){ if(left > 0 && a[p[1]] > 0){ fl[p[1]]++; left--; } });
  return fl;
}
// «Разом» у режимі «Додати частину»: уже внесене + нове надходження (цілі невід'ємні гривні).
function incomeTotalWith(existing, added){ return Math.max(0, Math.round(Number(existing) || 0)) + Math.max(0, Math.round(Number(added) || 0)); }
// Підсумок вкладки: sources [{ cur, prev }], cur/prev — сума або null. pct — лише якщо попередній місяць має дані.
function incomeSummaryModel(sources){
  const cur = sources.map(function(s){ return s.cur > 0 ? s.cur : 0; }), prev = sources.map(function(s){ return s.prev > 0 ? s.prev : 0; });
  const total = cur.reduce(function(a, b){ return a + b; }, 0), prevTotal = prev.reduce(function(a, b){ return a + b; }, 0);
  const filled = cur.filter(function(x){ return x > 0; }).length;
  return { total: total, prevTotal: prevTotal, filled: filled, count: sources.length, delta: incomeDelta(total, prevTotal), shares: incomeShares(cur) };
}
// Модель графіка «Пів року»: series — incomeSeries (останній елемент — поточний місяць; його amount ігнорується), curValue — введене/збережене значення (null — порожньо).
// hasHistory: ≥ 2 попередніх місяців з даними; інакше замість графіка рядок «Історія з'явиться з наступного місяця».
function incomeChartModel(series, curValue){
  const prevS = series.slice(0, -1), curMonth = series[series.length - 1].month;
  const hist = prevS.filter(function(x){ return x.amount > 0; });
  const cur = curValue > 0 ? curValue : null;
  const lastPrev = prevS.length ? prevS[prevS.length - 1] : null;
  const prevAmount = lastPrev && lastPrev.amount > 0 ? lastPrev.amount : null;
  const vals = prevS.map(function(x){ return x.amount; }).concat([cur]);
  const max = Math.max.apply(null, vals.map(function(x){ return x > 0 ? x : 0; }).concat([1]));
  const h = function(x){ return x > 0 ? Math.max(4, Math.round(INC_BAR_MAX_H * x / max)) : 0; };
  const bars = series.map(function(x, i){
    const isCur = i === series.length - 1, a = isCur ? cur : x.amount;
    return { month: x.month, amount: a, h: isCur && !(a > 0) ? h(prevAmount) : h(a), current: isCur, empty: !(a > 0) };
  });
  const avg = incomeAvg(vals);
  const d = incomeDelta(cur, prevAmount);
  let head = { text: '', tone: 'none' };
  if(d) head = { text: (d.dir === 'up' ? '▲ ' : (d.dir === 'down' ? '▼ ' : '')) + (d.dir === 'same' ? 'Як у ' + incMonthLoc(lastPrev.month) : incFmt(Math.abs(d.diff)) + ' ₴ до ' + incMonthGen(lastPrev.month)), tone: d.dir };
  else if(!cur && prevAmount) head = { text: 'у ' + incMonthLoc(lastPrev.month) + ' ' + incFmt(prevAmount) + ' ₴', tone: 'none' };
  return { hasHistory: hist.length >= 2, bars: bars, avg: avg, avgH: avg ? Math.round(INC_BAR_MAX_H * avg / max) : 0, head: head, curMonth: curMonth };
}
(window.__MT_FILES = window.__MT_FILES || []).push('income.js');
