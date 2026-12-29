// Найближчі платежі: чиста логіка, картка на «Аналітиці», екран «Платежі» і дії, модель ОЧ
// Перенесено з index.html (Rev 2.32.350, STRUCT-3). Звичайний скрипт: функції й const/let глобальні; підключається перед основним <script>.

// Rev 2.32.151 (OCH-STATE, рішення чату): стан платежу ОЧ у місяці — ✓, ½, «скоро», «!». Єдина чиста логіка для рядка ОЧ в «Обліку» і для «Найближчі платежі» (внесено/не внесено). Порівнюється сума прив'язаних витрат за місяць (linkedExpensesSum) з ОЧІКУВАНИМ платежем: «Платіж на місяць» цього місяця; якщо його немає, останній відомий платіж ОЧ; для останнього платежу очікуване = залишок, якщо він менший. НЕ typicalMonthlyPayment; формули оцінки залишку не змінено. Допуск max(2 ₴, 1%). «!» = лише прострочений платіж (дата минула, платіж неповний), не незвична сума. N днів для «скоро» = налаштування сповіщень installment_days (за замовчуванням 2). Ризик: поки екран «Сповіщення» не відкривали в цій сесії, notificationSettings порожні й N = 2 (як у значенні за замовчуванням), додатковий запит заради N не робимо.
const INSTALLMENT_BANG_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="4" x2="12" y2="14"/><line x1="12" y1="19" x2="12.01" y2="19"/></svg>'; // знак оклику лише для простроченого платежу
function installmentExpectedPayment(x){
  const base = x && x.monthPay > 0 ? x.monthPay : (x && x.lastPay > 0 ? x.lastPay : null);
  if(base == null) return null;
  const res = x && x.residual > 0 ? x.residual : 0; // Rev 2.32.597 (OCH-LAST): останній внесок вміщує різницю округлення договору
  return (x.prevBalance != null && x.prevBalance > 0 && x.prevBalance <= base + res) ? x.prevBalance : base;
}
// Чисте: чи платіж повний. Очікуване невідоме → будь-яка внесена сума = повний (як раніше без історії). Повертає { paid, more }.
function installmentPaidFull(linked, expected){
  const l = Number(linked) > 0 ? Number(linked) : 0;
  if(!(l > 0)) return { paid: false, more: false };
  if(!(expected > 0)) return { paid: true, more: false };
  const tol = Math.max(2, expected * 0.01);
  return { paid: l >= expected - tol, more: l > expected + tol };
}
// Rev 2.32.152 / 2.32.524: ЄДИНЕ визначення «дата платежу минула» для рядка ОЧ («!») і для «Найближчих платежів»: минула, коли сьогодні пізніше за дату платежу + 1 день (пільговий день, діє й через межу місяця; рішення власника 06.12). Ризик: 1-го числа платіж 30/31 числа ще «скоро».
function installmentDuePassed(month, dueDate, today){
  if(!month || !dueDate || !today) return false;
  if(month > today.slice(0, 7)) return false;
  return today > ppAddDays(dueDate, 1);
}
// p: { linked, expected, dueDay, month, firstMonth?, today, days }. kind: 'paid' | 'partial' | 'soon' | 'overdue' | 'none'. Майбутній місяць і місяць до firstMonth → 'none'; старіший за попередній — лише 'paid'/'partial' (Rev 2.32.154).
function installmentPaymentState(p){
  const al = p.alloc || null; // Rev 2.32.598 (OCH-ALLOC): стан місяця з розподілу чеків (paid / partial / none); без нього — за сумою чеків місяця, як раніше
  const linked = al ? (al.state === 'none' ? 0 : Number(al.paid) || 0) : (Number(p.linked) > 0 ? Number(p.linked) : 0);
  const exp = p.expected > 0 ? p.expected : null;
  const dueDate = p.dueDay ? ppClampDate(p.month, p.dueDay) : null;
  const days = (p.days == null || isNaN(p.days)) ? 2 : Number(p.days);
  const mk = function(kind, more){ const o = { kind: kind, linked: linked, expected: exp, dueDate: dueDate, more: !!more }; if(al && kind === 'paid'){ o.advanceAt = al.advance ? al.paidAt : null; o.late = !!al.late; } return o; };
  const cur = p.today.slice(0, 7);
  // Rev 2.32.154 (OCH-STATE-ALL, рішення чату): ✓ і ½ — для будь-якого місяця від firstMonth ОЧ до поточного (за сумою прив'язаних витрат і очікуваним платежем ТОГО місяця); «скоро» і «!» лише для поточного й попереднього; майбутні місяці й місяці до початку ОЧ без значків.
  if(p.firstMonth && p.month < p.firstMonth) return mk('none');
  const full = al ? { paid: al.state === 'paid', more: false } : installmentPaidFull(linked, exp);
  if(p.month > cur) return linked > 0 ? (full.paid ? mk('paid', full.more) : mk('partial')) : mk('none'); // Rev 2.32.596 (OCH-PAIDSTATUS): внесок за наступний місяць видно як сплачений (раніше майбутній місяць завжди «немає»: «Облік» показував 0 з 1 і пропонував «Оплатити»)
  if(full.paid) return mk('paid', full.more);
  if(p.month !== cur && p.month !== ppPrevMonth(cur)) return mk(linked > 0 ? 'partial' : 'none'); // старіший місяць: без «скоро»/«!»
  if(!dueDate) return mk(linked > 0 ? 'partial' : 'none'); // без dueDay «скоро»/«!» немає (це ловить крапка неповних даних)
  if(installmentDuePassed(p.month, dueDate, p.today)) return mk('overdue');
  if(ppDayDiff(p.today, dueDate) <= days) return mk('soon');
  return mk(linked > 0 ? 'partial' : 'none');
}
// Тексти й значок за станом (без HTML): { badge: 'check'|'half'|'bang'|null, text: string|null, accent: boolean }.
function installmentStateView(st){
  const part = st.linked > 0 && st.expected > 0 ? 'Частково: ' + payFmt(st.linked) + ' з ' + payFmt(st.expected) : null;
  const due = st.dueDate ? 'до ' + payDateShort(st.dueDate) : null;
  if(st.kind === 'paid') return { badge: 'check', text: st.advanceAt ? 'Внесено наперед · ' + st.advanceAt.slice(8, 10) + '.' + st.advanceAt.slice(5, 7) : (st.late ? 'сплачено із запізненням' : (st.more ? 'внесено більше' : null)), accent: false };
  if(st.kind === 'partial') return { badge: 'half', text: part, accent: false, frac: installmentProgressFraction(st.linked, st.expected) };
  if(st.kind === 'soon') return { badge: null, text: part ? part + ' · ' + due : 'Платіж ' + due, accent: true };
  if(st.kind === 'overdue') return { badge: 'bang', text: part ? part + ' · ' + due : 'Платіж ' + due, accent: true };
  return { badge: null, text: null, accent: false };
}
// Rev 2.32.155 (OCH-RING, затверджений варіант A): частка внесеного від очікуваного для кільця прогресу на аватарі ОЧ: 0..1 (обрізається), null — очікуване невідоме. Кільце лише відображення «½» (стани й підпис «Частково: X з Y ₴» без змін).
function installmentProgressFraction(linked, expected){
  const e = Number(expected), l = Number(linked);
  if(!(e > 0)) return null;
  if(!(l > 0)) return 0;
  return Math.min(1, l / e);
}
// Кільце 18 px: доріжка (нейтральний токен) + дуга заповнення (warning) від 12 години за годинниковою; лише числові значення в SVG, текст aria-label екранується.
function installmentProgressRingHtml(frac, label){
  const r = 7, circ = 2 * Math.PI * r, f = frac == null ? 0 : Math.max(0, Math.min(1, frac));
  const dash = (Math.round(circ * f * 100) / 100) + ' ' + (Math.round(circ * 100) / 100);
  return '<span class="cdr-paid-badge ring" role="img" aria-label="' + escapeAttr(label) + '"><svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><circle class="ring-track" cx="9" cy="9" r="' + r + '" fill="none" stroke-width="2.5"/><circle cx="9" cy="9" r="' + r + '" fill="none" stroke="var(--color-warning)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="' + dash + '" transform="rotate(-90 9 9)"/></svg></span>';
}
function installmentRemindDays(){
  const n = typeof notificationSettings !== 'undefined' && notificationSettings ? Number(notificationSettings.installment_days) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 30 ? n : 2;
}
// Rev 2.32.164 (OCH-CHAIN, правило власника, підтверджене збігом з банком): залишок ОЧ за місяць — ЛАНЦЮЖОК від першого місяця ОЧ, а не «останній збережений запис».
// Пріоритет у кожному місяці: (1) є прив'язана витрата: залишок = попередній обчислений залишок − сума прив'язаних (перший місяць: initialAmount − сума), не нижче 0, і вона ПЕРЕМАГАЄ внесений факт (6D.148); (2) прив'язаних немає, але є внесений факт місяця: факт; (3) нічого немає: залишок попереднього місяця БЕЗ віднімання типового платежу (Rev 2.32.168: прогнозів немає, ОЧ без платежів у місяці лишає залишок; було «− типовий платіж»). Попереднього залишку нема (перший місяць без initialAmount, далі нічого не відомо): (1) → факт місяця, (3) → null.
// Пропущений місяць посередині просто проходить правилом (3) і передає залишок далі. Чисті функції без глобального стану (тести й upcomingPayments): spec = { initial, firstMonth, recs:[{month,balance,monthlyPayment}], linked:{ 'YYYY-MM': сума } }.
// Ризик: місяць без прив'язаного платежу й без факту не зменшує залишок — доки платіж не внесено (прив'язана витрата чи факт), залишок лишається попереднім.
// ===== Rev 2.32.171 (OCH-MODEL, клас C): модель ОЧ — загальна сума, місяці, дата створення, стандартний платіж, сегменти =====
// Серверні поля installment_accounts: term_months, start_date, first_payment ('same_day' | 'next_month'), pay_mode ('auto' | 'manual'), payment (цілий), усі nullable. Стандартний платіж = payment, інакше round(initialAmount ÷ term_months); однаковий для всіх банків, переплати його не зменшують. first_payment і pay_mode поки лише зберігаються й синхронізуються (резерв для графіка), у розрахунках не беруть участі.
const OCH_FIRST_PAYMENTS = ['same_day', 'next_month'];
const OCH_PAY_MODES = ['auto', 'manual'];
function ochModelDiffers(acc, row){
  return (acc.termMonths ?? null) !== (row.term_months ?? null) || (acc.startDate ?? null) !== (row.start_date ?? null) || (acc.firstPayment ?? null) !== (row.first_payment ?? null) || (acc.payMode ?? null) !== (row.pay_mode ?? null) || (acc.payment ?? null) !== (row.payment ?? null);
}
function applyOchModelFromRow(acc, row){
  acc.termMonths = row.term_months ?? null; acc.startDate = row.start_date ?? null; acc.firstPayment = row.first_payment ?? null; acc.payMode = row.pay_mode ?? null; acc.payment = row.payment ?? null;
}
// Типові сегменти за назвою банку: перший платіж «У день оформлення» для всіх, крім ПУМБ («Наступного місяця»); списання «Автоматично» для Моно й Приват, «Вношу вручну» для ПУМБ і решти.
// Rev 2.32.599 (OCH-BANKDEF): ключ назви банку — без регістру, пробілів, розділювачів і діакритики, щоб «П У М Б», «П.У.М.Б.», «Mono Bank», «ПриватБанк» не розходились із підрядками
function ochBankKey(name){ return String(name || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ''); }
function ochDefaultSegments(name){
  const n = ochBankKey(name);
  const pumb = n.indexOf('пумб') !== -1 || n.indexOf('pumb') !== -1;
  const auto = n.indexOf('моно') !== -1 || n.indexOf('mono') !== -1 || n.indexOf('приват') !== -1 || n.indexOf('privat') !== -1;
  return { firstPayment: pumb ? 'next_month' : 'same_day', payMode: auto && !pumb ? 'auto' : 'manual' };
}
// Rev 2.32.599: що виставити типовим при введенні назви: лише нова ОЧ і лише сегменти, яких користувач не торкався (touched.first/mode); повертає { first?, mode? }
function ochNameDefaultsPlan(mode, touched, name){
  if(mode !== 'new') return {};
  const d = ochDefaultSegments(name), out = {};
  if(!(touched && touched.first)) out.first = d.firstPayment;
  if(!(touched && touched.mode)) out.mode = d.payMode;
  return out;
}
function installmentStandardPayment(acc){
  if(!acc) return null;
  const p = Number(acc.payment);
  if(acc.payment != null && acc.payment !== '' && p > 0) return Math.round(p);
  const init = Number(acc.initialAmount), term = Number(acc.termMonths);
  if(init > 0 && term > 0) return Math.round(init / term);
  return null;
}
// Rev 2.32.597 (OCH-LAST, рішення власника 17.12): різниця округлення договору residual = сума − внесок × термін (може бути від'ємною); без суми чи терміну — 0.
function ochResidual(acc){
  if(!acc) return 0;
  const total = Number(acc.initialAmount), term = Math.round(Number(acc.termMonths)), std = installmentStandardPayment(acc);
  if(!(total > 0) || !(term >= 1) || !(std > 0)) return 0;
  return total - std * term;
}
// Скільки платежів лишилось: залишок ≤ 0 → 0; платежу нема → null. Rev 2.32.597 (OCH-LAST): max(1, ceil((залишок − max(residual,0)) ÷ платіж)) — різниця округлення сидить в останньому внеску, а не додає зайвий (10 019 / 24 було 25). Без residual — як раніше (ceil).
function installmentPaymentsLeft(balance, payment, residual){
  const b = Number(balance), p = Number(payment);
  if(balance == null || isNaN(b) || !(p > 0)) return null;
  if(b <= 0) return 0;
  const res = residual > 0 ? Number(residual) : 0;
  return Math.max(1, Math.ceil((b - res) / p));
}
// Платіж місяця за ланцюжком: стандартний, але останній платіж = залишок (не більше за залишок).
function installmentPayAmount(standard, balanceBefore, residual){
  if(!(standard > 0)) return null;
  const b = Number(balanceBefore), res = residual > 0 ? Number(residual) : 0; // Rev 2.32.597 (OCH-LAST): останній внесок = залишок, якщо він ≤ внесок + різниця округлення
  return balanceBefore != null && !isNaN(b) && b > 0 && (b < standard || b <= standard + res) ? b : standard;
}
// Овали таблиці «Оплати частинами»: { mode: 'none' | 'ovals' | 'solid', total, done }; none — немає term_months (або платежу, щоб порахувати); solid — term_months > 24 (суцільна смуга); done = term − лишилось платежів у межах 0..term.
const OCH_OVALS_MAX = 24; // Rev 2.32.174: понад 24 місяці овалів усе одно 24 (кожен = кілька місяців), без суцільної смуги
function ochOvalsModel(termMonths, balance, payment, residual){
  const term = Math.round(Number(termMonths));
  if(!(term >= 1)) return { mode: 'none', total: 0, done: 0 };
  const left = installmentPaymentsLeft(balance, payment, residual); // Rev 2.32.597 (OCH-LAST)
  if(left === null) return { mode: 'none', total: term, done: 0 };
  const done = Math.max(0, Math.min(term, term - left));
  if(term <= OCH_OVALS_MAX) return { mode: 'ovals', total: term, done: done };
  // Rev 2.32.174: term > 24 — масштабування до 24 овалів (кожен = term/24 місяців); зафарбований, коли сплачено не менше половини його діапазону; перший платіж фарбує перший овал, останній — усі
  const shown = OCH_OVALS_MAX;
  const fill = done >= term ? shown : (done > 0 ? Math.min(shown - 1, Math.max(1, Math.round(done / term * shown))) : 0); // Rev 2.32.604 (PAY-LABELS): остання поділка порожня до повного погашення (59 із 60 — не всі 24)
  return { mode: 'ovals', total: shown, done: fill, term: term, paid: done };
}
function ochOvalsHtml(model){
  if(!model || model.mode === 'none') return '';
  if(model.mode === 'solid'){ const pct = Math.round(model.done / model.total * 100); return '<span class="och-solid" aria-hidden="true"><i style="width:' + pct + '%"></i></span>'; }
  let h = '<span class="och-ovals" aria-hidden="true">';
  for(let i = 0; i < model.total; i++) h += '<i class="och-oval' + (i < model.done ? ' on' : '') + '"></i>';
  return h + '</span>';
}
function installmentTypicalPay(recs, beforeMonth){
  const rs = (recs || []).filter(function(d){ return d.monthlyPayment != null && String(d.month).slice(0, 7) < beforeMonth; }).sort(function(a, b){ return String(a.month).localeCompare(String(b.month)); });
  if(!rs.length) return null;
  const counts = {};
  rs.forEach(function(r){ counts[r.monthlyPayment] = (counts[r.monthlyPayment] || 0) + 1; });
  let best = rs[rs.length - 1].monthlyPayment, bestCount = 0;
  rs.forEach(function(r){ const c = counts[r.monthlyPayment]; if(c >= bestCount){ bestCount = c; best = r.monthlyPayment; } }); // >= і хронологічний порядок: при рівності виграє новіший
  return best;
}
// Повертає { start, before, balance, pay, linkedSum }: before — обчислений залишок НА ПОЧАТОК місяця (попередній місяць ланцюжка; для першого місяця initialAmount; null — невідомо), balance — залишок місяця за правилом (1)–(3), pay — платіж місяця (прив'язаний, інакше типовий). Місяць раніше за початок ланцюжка: усе null.
// Rev 2.32.177 (OCH-ANCHOR, правило власника): ОПОРНІ ТОЧКИ. Внесений «Залишок за банком» за місяць M (до платежу цього місяця) — опорна точка: залишок на початок M = цей факт, залишок M = max(0, опора − прив'язані за M), наступні місяці від нього (до наступної опорної точки); прив'язані платежі в межах місяця завжди зменшують (вони не «перемагають» факт, а віднімаються від нього). Без опорної точки в першому місяці: якщо pay_mode = 'auto' і є start_date, стандартний платіж і term_months — за графіком total − min(N, term) × платіж, N = кількість запланованих платежів до початку цього місяця; інакше total і причина неповних даних «Залишок за банком на початок обліку» (openingMissing: для ОЧ, у яких start_date раніше за перший місяць обліку). Без прогнозів: місяць без прив'язаної й без факту лишає залишок.
// Графік: same_day — перший платіж у день start_date, next_month — через місяць, далі щомісяця (день не більший за довжину місяця, на кількість не впливає); N = платежі, чий місяць раніше за місяць M.
function ochMonthIndex(ym){ return +String(ym).slice(0, 4) * 12 + (+String(ym).slice(5, 7) - 1); }
function ochPlannedPaymentsBefore(startDate, firstPayment, term, month){
  const sd = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(startDate || ''));
  const t = Math.round(Number(term));
  if(!sd || !(t >= 1) || !month) return null;
  const startIdx = +sd[1] * 12 + (+sd[2] - 1);
  const n = ochMonthIndex(month) - startIdx - (firstPayment === 'next_month' ? 1 : 0);
  return Math.max(0, Math.min(t, n));
}
// Вихідний залишок першого місяця без опорної точки: { balance, scheduled } (scheduled — за графіком); balance null — total невідомий.
function ochOpeningBalance(sp, firstMonth){
  const total = Number(sp.initial);
  if(!(total > 0)) return { balance: null, scheduled: false };
  const pay = Number(sp.std);
  if(sp.payMode === 'auto' && sp.startDate && pay > 0 && Number(sp.termMonths) > 0){
    const n = ochPlannedPaymentsBefore(sp.startDate, sp.firstPayment, sp.termMonths, firstMonth);
    if(n !== null) return { balance: Math.max(0, total - n * pay), scheduled: true };
  }
  return { balance: total, scheduled: false };
}
// Повертає { start, before, calcBefore, balance, pay, linkedSum, anchored, openingMissing }: before — залишок НА ПОЧАТОК місяця (опорна точка, якщо є; інакше розрахунковий), calcBefore — той самий без опорної точки цього місяця (для підказки «Відрізняється від розрахунку»), balance — залишок місяця = max(0, before − прив'язані). Місяць раніше за початок ланцюжка: усе null.
function installmentChainCalc(spec, month){
  const sp = spec || {};
  const recs = (sp.recs || []).filter(function(d){ return d && d.month; });
  const linked = sp.linked || {};
  const cands = [];
  if(sp.firstMonth) cands.push(String(sp.firstMonth).slice(0, 7));
  recs.forEach(function(d){ cands.push(String(d.month).slice(0, 7)); });
  Object.keys(linked).forEach(function(m){ if(linked[m] > 0) cands.push(m); });
  const start = cands.length ? cands.slice().sort()[0] : null;
  const empty = { start: start, before: null, calcBefore: null, balance: null, pay: null, linkedSum: Number(linked[month]) > 0 ? Number(linked[month]) : 0, anchored: false, openingMissing: false };
  if(!start || month < start) return empty;
  let prevEnd = null, m = start, guard = 0, out = empty;
  while(guard++ < 1200){
    const lk = Number(linked[m]) > 0 ? Number(linked[m]) : 0;
    const factRec = recs.filter(function(d){ return String(d.month).slice(0, 7) === m && d.balance != null; })[0];
    let calcBefore = prevEnd, scheduled = false;
    if(m === start){ const op = ochOpeningBalance(sp, start); calcBefore = op.balance; scheduled = op.scheduled; }
    const startBal = factRec ? Number(factRec.balance) : calcBefore;
    const bal = startBal == null || isNaN(startBal) ? null : Math.max(0, startBal - lk);
    const sd = /^(\d{4})-(\d{2})/.exec(String(sp.startDate || ''));
    const openingMissing = m === start && !factRec && !scheduled && !!sd && (sd[1] + '-' + sd[2]) < start;
    out = { start: start, before: startBal == null || isNaN(startBal) ? null : startBal, calcBefore: calcBefore, balance: bal, pay: lk > 0 ? lk : installmentTypicalPay(recs, m), linkedSum: lk, anchored: !!factRec, openingMissing: openingMissing };
    if(m === month) return out;
    prevEnd = bal; m = ppNextMonth(m);
  }
  return empty;
}
// Rev 2.32.449 (OCH-LINK-TOKEN): «k з n» платежу ОЧ за місяць — з тієї самої моделі овалів, що прогрес ОЧ (n = термін, k = min(n, сплачено + 1)); null — номер невідомий (нема терміну або режим не «овали»). Єдина функція для «Платежів», рядка прив'язки у формі витрат і картки.
function ochPaymentNumber(termMonths, chainBefore, stdPay, residual){
  if(typeof ochOvalsModel !== 'function') return null;
  const ov = ochOvalsModel(termMonths, chainBefore, stdPay, residual); // Rev 2.32.597 (OCH-LAST)
  if(!ov || ov.mode !== 'ovals') return null;
  const n = ov.term || ov.total; const paid = ov.paid !== undefined ? ov.paid : ov.done;
  if(!(n > 0)) return null;
  return { n: n, k: Math.min(n, paid + 1) };
}
function upcomingPayments(opts){
  const o = opts || {};
  const today = o.today, horizon = o.horizonDays || 7;
  const debts = (o.debtsByMonth || []).filter(function(d){ return d && !d.deletedAt; });
  const expenses = (o.expenses || []).filter(function(e){ return e && !e.deletedAt; });
  const hidden = o.hidden || {};
  // Rev 2.32.199 (PAY-CLOSED): спільний читач приховування (isHiddenForMonth: за id, назвою, accountName) передається через opts.isHidden; без нього (тести) — старий пошук за ключем-назвою. Чиста функція лишається чистою.
  const hiddenReader = typeof o.isHidden === 'function' ? o.isHidden : null;
  const hiddenFor = function(name, kind, month){ if(hiddenReader) return !!hiddenReader(name, kind, month); const e = hidden[kind + ':' + name]; if(!e) return false; if(typeof e === 'string') return month >= e; return !e.deletedAt && month >= e.month; };
  const m0 = today.slice(0, 7), m1 = ppNextMonth(m0);
  // Rev 2.32.419 (DS-PAYLIST Rev 2): opts.month — вибраний у застосунку місяць. За замовчуванням (немає або не раніший за поточний) місяці [поточний, наступний], як було. Якщо вибрано МИНУЛИЙ місяць, до них додається він (ліворуч): невнесені платежі того місяця потрапляють у «Чекає внесення» (unconfirmed); решта логіки списку без змін. Ризик: «ОЧ без дати» (noDay) рахується лише за поточним місяцем, тож вибраний минулий не впливає на нього.
  const selMonth = (o.month && /^\d{4}-\d{2}$/.test(o.month) && o.month < m0) ? o.month : null;
  // Rev 2.32.524 (PAY-PREV, рішення власника 06.12, змінює DS-PAYLIST п. 2): ПОПЕРЕДНІЙ місяць береться завжди — його невнесені платежі лишаються в «Чекає внесення» після 1-го числа, а не зникають, доки користувач не перейде на той місяць. Вибраний старший місяць (Rev 2.32.419) додається до нього, без дублів. Позаминулі без вибору не показуються (це «Облік»). Ризик: платіж за минулий місяць, внесений датою поточного, рахується поточному, тож минулий виглядатиме невнесеним; у даних власника червень–листопад таких випадків немає (Крок 0), «Внести» ставить дату платежу.
  const mPrev = ppPrevMonth(m0);
  const monthsList = [selMonth, mPrev, m0, m1].filter(function(m, i, a){ return m && a.indexOf(m) === i; }).sort();
  const windowEnd = ppAddDays(today, horizon - 1), laterEnd = ppClampDate(m1, 31);
  const result = { selMonth: selMonth, items: [], later: [], unconfirmed: [], undatedCards: { count: 0, total: 0 }, undatedList: [], noDay: [], noDayIds: {}, load: { total: 0, count: 0, estimated: false, unknown: 0 } };
  const place = function(item){
    const past = item.kind === 'installment' ? installmentDuePassed(item.month, item.date, today) : item.date < today; // Rev 2.32.152: для ОЧ спільне з рядком визначення (пільга +1 день); картки без змін
    if(past){ if(item.month >= mPrev || (selMonth && item.month === selMonth)) result.unconfirmed.push(item); return; } // Rev 2.32.419: + вибраний минулий місяць; Rev 2.32.524: + попередній завжди
    if(item.kind === 'installment' && item.date < today) item = Object.assign({}, item, { overdue: true }); // Rev 2.32.396 (FIX-PAY): пільговий день (dueDate+1) лишається зі СПРАВЖНЬОЮ датою й позначкою «прострочено» (раніше переносився на сьогодні: «18-те» замість «до 17 лис» в «Обліку»). Смуга днів його не малює (дата поза вікном), «Наступний» і екран «Платежі» показують «Прострочено».
    if(item.date <= windowEnd) result.items.push(item);
    else if(item.date <= laterEnd) result.later.push(item);
  };
  // ----- ОЧ -----
  (o.installments || []).forEach(function(inst){
    if(!inst || inst.deletedAt) return;
    let firstVisibleMonth = null;
    const paidState = ochCloseState(inst, o.installments, expenses, debts); // Rev 2.32.820: один раз на ОЧ
    const capMarks = { items: result.items.length, later: result.later.length, unconfirmed: result.unconfirmed.length };
    const alloc = ochAllocate(inst, debts.filter(function(d){ return d.kind === 'installment' && d.name === inst.name; }), expenses); // Rev 2.32.598 (OCH-ALLOC): розподіл чеків за ОЧ; null — старий шлях
    monthsList.forEach(function(month){
      if(hiddenFor(inst.name, 'installment', month)) return;
      if(ochIsClosed(paidState) && month >= paidState.hideFrom) return; // Rev 2.32.820 (OCH-CLOSED): закрита — без платежів
      const startM = installmentStartMonth(inst, debts, expenses); // Rev 2.32.179 (OCH-START)
      if(startM && month < startM) return;
      const dataM = (function(){ let m = null; debts.forEach(function(d){ if(d && !d.deletedAt && d.kind === 'installment' && d.name === inst.name && d.month && (m === null || d.month < m)) m = String(d.month).slice(0, 7); }); expenses.forEach(function(e){ if(e && !e.deletedAt && e.linkedInstallment === inst.name && e.date && (m === null || String(e.date).slice(0, 7) < m)) m = String(e.date).slice(0, 7); }); return m; })();
      let firstDueM = startM;
      if(inst.startDate){ // Rev 2.32.715: спільне правило першого місяця графіка; дані раніше за нього — як були (чек у місяці оформлення)
        const gs = ochGraphStart(inst, debts.filter(function(d){ return d && d.kind === 'installment' && d.name === inst.name; }), expenses.filter(function(e){ return e && !e.deletedAt && e.date && ochExpenseIsMine(e, { accountId: inst.cloudId || null, accountName: inst.name }); }).map(function(e){ return String(e.date).slice(0, 7); }));
        firstDueM = dataM && dataM < gs ? dataM : gs;
      }
      if(ochAfterEnd(alloc, month)) return; // Rev 2.32.815: після кінця графіка вигаданих внесків немає
      if(alloc && inst.dueDay && installmentDuePassed(month, ppClampDate(month, inst.dueDay), today)) return; // Rev 2.32.819: минулі внески беруться нижче з ochMissed за всі місяці
      if(firstDueM && month < firstDueM) return; // Rev 2.32.666 (OCH-POLISH П2а): «Наступного місяця» — у місяці оформлення внеску ще нема
      const hist = debts.filter(function(d){ return d.kind === 'installment' && d.name === inst.name && d.month <= month; }).sort(function(a, b){ return a.month.localeCompare(b.month); });
      // Завершеність — з обчисленого ланцюжка (залишок на початок місяця 0), а не з поля balance останнього запису (Rev 2.32.199).
      const chainSpec = { initial: inst.initialAmount, firstMonth: ochChainStart(inst, debts.filter(function(d){ return d && d.kind === 'installment' && d.name === inst.name; }), expenses.filter(function(e){ return e && !e.deletedAt && e.date && ochExpenseIsMine(e, { accountId: inst.cloudId || null, accountName: inst.name }); }).map(function(e){ return String(e.date).slice(0, 7); })), std: installmentStandardPayment(inst), termMonths: inst.termMonths, startDate: inst.startDate, firstPayment: inst.firstPayment, payMode: inst.payMode, recs: debts.filter(function(d){ return d.kind === 'installment' && d.name === inst.name; }), linked: expenses.reduce(function(a, e){ if(ochExpenseIsMine(e, { accountId: inst.cloudId || null, accountName: inst.name })){ const k = String(e.date).slice(0, 7); a[k] = (a[k] || 0) + (Number(e.amount) || 0); } return a; }, {}) };
      const chainBefore = installmentChainCalc(chainSpec, month).before;
      if(chainBefore === 0) return; // завершена: ні в «Потребує уваги», ні в «Найближчі», ні в «Пізніше»
      if(firstVisibleMonth === null && month >= m0) firstVisibleMonth = month; // Rev 2.32.419: вибраний минулий місяць не зсуває «перший видимий» (noDay лише за поточним); Rev 2.32.524: попередній теж
      if(!inst.dueDay) return;
      const rec = debts.filter(function(d){ return d.kind === 'installment' && d.name === inst.name && d.month === month && d.monthlyPayment != null; })[0];
      // Rev 2.32.151 (OCH-STATE): «сплачено» = сума прив'язаних витрат ≥ очікуваного (допуск max(2 ₴, 1%)), а не будь-яка витрата; часткові лишаються в списку (сума й оцінка без змін)
      const linkedSum = ochPaidForMonth(expenses, { month: month, accountId: inst.cloudId || null, accountName: inst.name }).sum; // Rev 2.32.596 (OCH-PAIDSTATUS): за id ОЧ, запасний варіант назва
      // Залишок на початок місяця потрібен і без прив'язаних витрат (Rev 2.32.183); попередній залишок — з обчисленого ланцюжка, як в «Обліку» (Rev 2.32.164).
      const allocRow = alloc ? alloc.byMonth[month] : null;
      if(allocRow){ if(allocRow.state === 'paid') return; } // Rev 2.32.598: внесок закритий розподілом (зокрема наперед) — платежу в списку нема
      else if(linkedSum > 0){
        const lastRec = debts.filter(function(d){ return d.kind === 'installment' && d.name === inst.name && d.month <= month && d.monthlyPayment > 0; }).sort(function(a, b){ return a.month.localeCompare(b.month); }).pop();
        const expected = installmentExpectedPayment({ monthPay: rec ? rec.monthlyPayment : null, lastPay: lastRec ? lastRec.monthlyPayment : null, prevBalance: chainBefore, residual: ochResidual(inst) });
        if(installmentPaidFull(linkedSum, expected).paid) return; // сплачено
      }
      let amount = null, estimated = false;
      const stdPay = installmentStandardPayment(inst); // Rev 2.32.171 (OCH-MODEL): стандартний платіж моделі ОЧ (payment ?? сума ÷ місяці); останній платіж = залишок
      let partOf = null;
      if(allocRow && allocRow.due > 0){ // Rev 2.32.600 (OCH-DUE): сума з того самого розподілу, що статуси; для частково сплаченого — залишок, а повна сума другорядна
        const rd = ochRowDue(allocRow); amount = rd.amount; partOf = rd.partOf; // Rev 2.32.665 (OCH-POLISH П1): спільна функція
      }
      else if(rec){ amount = rec.monthlyPayment; }
      else if(stdPay != null){ amount = installmentPayAmount(stdPay, chainBefore, ochResidual(inst)); }
      else{
        // Очікуваний платіж — тим самим правилом, що в «Обліку» (typicalMonthlyPayment), щоб суми збігались (Rev 2.32.396).
        const mode = installmentTypicalPay(debts.filter(function(d){ return d.kind === 'installment' && d.name === inst.name; }), month);
        if(mode != null && mode > 0){ amount = mode; estimated = true; }
      }
      // Rev 2.32.418 (DS-PAYLIST Rev 1): «k з n» — з тієї самої моделі овалів, що прогрес ОЧ на картці «ОЧ» (F5-джерело: ochOvalsModel(термін, залишок, стандартний платіж)); k = сплачено + 1 (номер цього платежу), n = термін; без terмін/залишку/платежу — k, n відсутні, тоді показується лише «ОЧ». Лише додаткові поля, склад і суми списку не змінені.
      let kOfN = null, nOfN = null;
      // Rev 2.32.833 (LIVE-DATA 4): номер — рядок розподілу за цей місяць, як у шторці ОЧ; без графіка — як раніше
      const num = alloc && alloc.rows.length ? (allocRow ? { k: allocRow.k, n: Math.round(Number(inst.termMonths)) } : null)
        : typeof ochPaymentNumber === 'function' ? ochPaymentNumber(inst.termMonths, chainBefore, stdPay, ochResidual(inst)) : null; // Rev 2.32.449 (OCH-LINK-TOKEN): одна функція для «Платежів» і рядка прив'язки у формі витрат
      if(num){ nOfN = num.n; kOfN = num.k; }
      place({ kind: 'installment', name: inst.name, date: ppClampDate(month, inst.dueDay), month: month, amount: amount, partOf: partOf, estimated: estimated, k: kOfN, n: nOfN, accountId: inst.cloudId || null }); // Rev 2.32.587 (SHEET-ID): id лише для пошуку «Відкрити в Обліку»
    });
    // Rev 2.32.819 (OCH-PAYLIST, B): «Чекає внесення» — пропущені внески за ВСІ місяці, той самий список, що стос у шторці ОЧ
    if(alloc) alloc.debt = paidState.balance;
    if(alloc && inst.dueDay && !paidState.paidOff){
      ochMissed(inst, alloc, today).forEach(function(x){
        if(hiddenFor(inst.name, 'installment', x.month)) return;
        if(x.month < mPrev && hiddenFor(inst.name, 'installment', m0)) return; // приховану зараз ОЧ старими місяцями не повертаємо
        result.unconfirmed.push({ kind: 'installment', name: inst.name, date: x.date, month: x.month, amount: x.amount, partOf: null, estimated: false, k: x.k, n: x.n, accountId: inst.cloudId || null, missed: true });
      });
    }
    if(alloc && paidState.balance !== null && paidState.balance !== undefined){ alloc.debt = paidState.balance; ochCapList(result, capMarks, paidState.balance); } // Rev 2.32.824: і пропущені, і майбутні — не більше за борг
    if(!inst.dueDay && firstVisibleMonth === m0) { result.noDay.push(inst.name); if(inst.cloudId) result.noDayIds[inst.name] = inst.cloudId; } // Rev 2.32.587 (SHEET-ID): id лише для переходу в шторку
  });
  // ----- Картки: мінімальний платіж місяця (лише > 0 і не внесений) -----
  (o.cards || []).forEach(function(card){
    if(!card || card.deletedAt) return;
    monthsList.forEach(function(month){
      if(hiddenFor(card.name, 'card', month)) return;
      const rec = findAccountMonthDebt(debts, card, month, 'card'); // Rev 2.32.237 (CARD-BY-ID): за id, запасний варіант — назва
      if(!rec || !(rec.minPayment > 0) || rec.minPaymentDone) return;
      if(!card.paymentDay){ if(month === m0){ result.undatedCards.count++; result.undatedCards.total += rec.minPayment; result.undatedList.push({ kind: 'card', name: card.name, month: month, amount: rec.minPayment, date: null, accountId: card.cloudId || null, recId: rec.id || null }); } return; }
      place({ kind: 'card', name: card.name, date: ppClampDate(month, card.paymentDay), month: month, amount: rec.minPayment, estimated: false, accountId: card.cloudId || null, recId: rec.id || null }); // Rev 2.32.573 (PAY-MARK-ID): id картки й запису місяця — «Позначити сплаченим» шукає саме їх, не назву
    });
  });
  const byDate = function(a, b){ return a.date.localeCompare(b.date) || a.name.localeCompare(b.name); };
  result.items.sort(byDate); result.later.sort(byDate); result.unconfirmed.sort(byDate);
  result.items.forEach(function(it){
    result.load.count++;
    if(it.amount != null){ result.load.total += it.amount; if(it.estimated) result.load.estimated = true; } else result.load.unknown++;
  });
  return result;
}
// Обгортка над реальними даними застосунку (для картки й екрана «Платежі»).
function computeUpcomingNow(horizonDays, month){
  return upcomingPayments({ today: kyivTodayISO(), horizonDays: horizonDays, month: month, installments: installmentAccounts, cards: bankAccounts, debtsByMonth: activeDebts().map(function(d){ return Object.assign({}, d, { month: monthKey2(d.month) }); }), expenses: activeExpenses(), hidden: hiddenFrom, isHidden: isHiddenForMonth });
}
/* ============ Картка «Найближчі платежі» на «Аналітиці» (Rev 2.32.67, P3) ============ */
const PAY_MONTHS_SHORT = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
const PAY_DOW = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const PAY_MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
function payDow(iso){ return PAY_DOW[new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay()]; }
function payDateShort(iso){ return +iso.slice(8, 10) + ' ' + PAY_MONTHS_SHORT[+iso.slice(5, 7) - 1]; }
function payFmt(n){ return new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(n) + ' ₴'; }
function payAmountText(it){ return it.amount == null ? 'сума невідома' : (it.estimated ? '≈ ' : '') + payFmt(it.amount) + (it.partOf ? ' із ' + payFmt(it.partOf) : ''); }
function payPlural(n){ return pluralUa(n, ['платіж', 'платежі', 'платежів']); }
// Rev 2.32.84 (CARD-1, нова специфікація): еталон = картка Rev 2.32.72 (з назвами). Адаптація лише там, де еталонний текст не влізає: кожен адаптивний рядок має ДРАБИНУ текстів від найбагатшого до найкоротшого,
// вибирається перша сходинка, що влізає поруч із сумою праворуч у ФАКТИЧНУ доступну ширину (вимірювання в DOM, fitPaymentsCard), без обрізання й «…». Суми праворуч не чіпаємо (лише останнім кроком «1,2М»).
// Ризик: вимірювання потребує видимої картки (у прихованій вкладці ширина 0 — перевибір робить ResizeObserver); альтернатива (лише container query за шириною екрана) не знає довжини назв.
// pickCardVariant(fits, count): індекс першої сходинки, що влізає (fits(i) → boolean); якщо жодна — остання.
function pickCardVariant(fits, count){
  for(let i = 0; i < count; i++){ if(fits(i)) return i; }
  return Math.max(0, count - 1);
}
// Скорочення суми (останній крок): до 999 повністю, до 9 999 з десятими («4,9к», «5к»), далі «12к», від мільйона «1,2М».
function payCompactAmount(n){
  const v = Math.round(n);
  const dec = function(x){ return (Math.round(x * 10) / 10).toString().replace('.', ','); };
  if(v < 1000) return String(v);
  if(v < 9950) return dec(v / 1000) + 'к';
  if(v < 999500) return Math.round(v / 1000) + 'к';
  return dec(v / 1000000) + 'М';
}
function payAmountShortText(it){ return it.amount == null ? 'сума невідома' : (it.estimated ? '≈ ' : '') + payCompactAmount(it.amount) + ' ₴'; }
// Драбина «Найближчого»: dp — день («Сб 17» чи «17 жов»), name — назва (випадає цілою, ніколи не обрізається).
function payNextLadder(dp, name, overdue){ if(overdue) return ['Чекає внесення · ' + dp + ' · ' + name, 'Чекає внесення · ' + dp, dp + ' · ' + name, dp]; return ['Наступний · ' + dp + ' · ' + name, 'Далі · ' + dp + ' · ' + name, dp + ' · ' + name, 'Далі · ' + dp]; } // Rev 2.32.396: пільговий день — з позначкою замість «Наступний»; Rev 2.32.418 (DS-PAYLIST): позначка «Чекає внесення» (слова «Прострочено» немає)
// Rev 2.32.160 (PAY-ICONS): драбина переліку назв без дат. Спершу прибирається хвіст переліку з «+K» («А, Б, В» → «А, Б +1» → «А +2»), потім лише заголовок; «…» немає. Повертає пари { h: заголовок, t: перелік } — заголовок і перелік фарбуються окремо.
function payNamesParts(head, names){
  const n = names.length, out = [];
  for(let k = n; k >= 1; k--) out.push({ h: head, t: names.slice(0, k).join(', ') + (k < n ? ' +' + (n - k) : '') });
  out.push({ h: head, t: '' });
  return out;
}
function payPartsText(p){ return p.h + (p.t ? ' · ' + p.t : ''); }
// Драбина «без позначки» (Rev 2.32.160: без дати): names — назви (за зростанням дати).
function payUnconfirmedParts(names, count){ return payNamesParts((count || names.length) + ' без позначки', names); }
// Rev 2.32.160: «ОЧ без дати · N · назви» (лише видимі ОЧ без dueDay; суми немає)
function payNoDayParts(names){ return payNamesParts('ОЧ без дати · ' + names.length, names); }
// Підсвічений день смуги (Rev 2.32.167: завжди синє скло, без варіанта «скоро»): найближчий платіж; у смузі він завжди не сплачений повністю (upcomingPayments відсіває сплачені через installmentPaidFull).
// Модель компактної картки (без DOM; Rev 2.32.71). r — результат upcomingPayments (horizon 7). Стани: week / empty / allpaid.
// Rev 2.32.410 (FIX-1119 п.4): підсумок кількох платежів одного дня як один «умовний» платіж: сума відомих; estimated, якщо хоч один очікуваний або без суми; усі без суми — amount:null
function paySameDaySum(items){
  const known = items.filter(function(x){ return x.amount != null; });
  if(!known.length) return { amount: null, estimated: false };
  return { amount: known.reduce(function(a, x){ return a + x.amount; }, 0), estimated: known.length < items.length || items.some(function(x){ return !!x.estimated; }) };
}
function paymentsCardModel(r, today, hasAccounts){
  if(!hasAccounts) return { hidden: true };
  const m = { hidden: false, window: '7 днів', total: null, totalShort: null, headLadder: [{ title: 'Найближчі платежі', window: '7 днів' }, { title: 'Найближчі платежі', window: '' }, { title: 'Платежі', window: '' }],
    state: '', days: [], showStrip: true, calm: null, next: null, done: null, messages: [] };
  for(let i = 0; i < 7; i++){
    const date = ppAddDays(today, i);
    const its = r.items.filter(function(x){ return x.date === date; });
    const known = its.filter(function(x){ return x.amount != null; });
    m.days.push({ date: date, dow: payDow(date), day: +date.slice(8, 10), today: i === 0, has: its.length > 0, sum: known.length ? known.reduce(function(a, x){ return a + x.amount; }, 0) : null, count: its.length, next: false, label: '' });
  }
  if(r.items.length){ // Rev 2.32.160: підсвічується лише день найближчого платежу
    const fd = r.items[0], di = m.days.filter(function(d){ return d.date === fd.date; })[0];
    if(di){
      di.next = true;
      const dayTxt = +fd.date.slice(8, 10) + ' ' + PAY_MONTHS_GEN[+fd.date.slice(5, 7) - 1];
      di.label = 'Наступний платіж: ' + dayTxt + ', ' + (di.count > 1 && di.sum != null ? payFmt(di.sum) : payAmountText(fd));
    }
  }
  const nextItem = r.items.length ? null : (r.later[0] || null);
  if(r.items.length){
    m.state = 'week';
    m.total = (r.load.total === 0 && r.load.unknown > 0) ? 'Сума невідома' : (r.load.estimated ? '≈ ' : '') + payFmt(r.load.total) + (r.load.unknown > 0 ? ' + ' + r.load.unknown + ' без суми' : '');
    m.totalShort = (r.load.total === 0 && r.load.unknown > 0) ? m.total : (r.load.estimated ? '≈ ' : '') + payCompactAmount(r.load.total) + ' ₴' + (r.load.unknown > 0 ? ' + ' + r.load.unknown + ' без суми' : '');
    const f = r.items[0];
    const dp = payDow(f.date) + ' ' + (+f.date.slice(8, 10));
    // Кілька платежів одного дня — один рядок «Наступний · Пт 20 · 2 платежі» із сумою всіх (≈, якщо хоч одна очікувана чи невідома); дотик відкриває «Платежі» на цій даті (Rev 2.32.410).
    const same = r.items.filter(function(x){ return x.date === f.date; });
    const nameTxt = same.length > 1 ? same.length + ' ' + payPlural(same.length) : f.name;
    const sumItem = same.length > 1 ? paySameDaySum(same) : f;
    m.next = { label: (f.overdue ? 'Чекає внесення' : 'Наступний') + ' · ' + dp + ' · ' + nameTxt, amount: payAmountText(sumItem), amountShort: payAmountShortText(sumItem), ladder: payNextLadder(dp, nameTxt, !!f.overdue), overdue: !!f.overdue, date: f.date, count: same.length };
  }else if(nextItem && nextItem.month === today.slice(0, 7)){
    m.state = 'empty'; m.calm = 'Тиждень без платежів';
    const dp = payDow(nextItem.date) + ' ' + payDateShort(nextItem.date);
    m.next = { label: 'Наступний · ' + dp + ' · ' + nextItem.name, amount: payAmountText(nextItem), amountShort: payAmountShortText(nextItem), ladder: payNextLadder(dp, nextItem.name) };
  }else if(r.unconfirmed.length){ // Rev 2.32.595 (PAY-ALLPAID): є платежі без позначки (прострочені ОЧ, мінімум картки) — «Усе сплачено» було б неправдою; спокійний стан, а непозначені показує повідомлення нижче. Ризик: рядок «Наступний» може бути відсутній, якщо найближчий платіж не в поточному місяці
    m.state = 'empty'; m.calm = 'Тиждень без платежів';
    if(nextItem && nextItem.month === today.slice(0, 7)){ const dp = payDow(nextItem.date) + ' ' + payDateShort(nextItem.date); m.next = { label: 'Наступний · ' + dp + ' · ' + nextItem.name, amount: payAmountText(nextItem), amountShort: payAmountShortText(nextItem), ladder: payNextLadder(dp, nextItem.name) }; }
  }else{
    m.state = 'allpaid'; m.showStrip = false;
    const dp = nextItem ? payDateShort(nextItem.date) : '';
    m.done = { title: 'Усе сплачено.', next: nextItem ? 'Наступний · ' + dp + ' · ' + nextItem.name : '', nextLadder: nextItem ? payNextLadder(dp, nextItem.name).concat([dp]) : null }; // + остання сходинка лише дата: в рядку «Усе сплачено.» (значок + заголовок) на 290 пт не влізає й «Далі · дата»
  }
  // повідомлення (Rev 2.32.160: до трьох), у порядку: без позначки, картки без дати, ОЧ без дати
  if(r.unconfirmed.length){
    const parts = payUnconfirmedParts(r.unconfirmed.map(function(u){ return u.name; }).filter(function(v, i, a){ return a.indexOf(v) === i; }), r.unconfirmed.length); // Rev 2.32.819: одна ОЧ — одна назва // список відсортовано за датою; Rev 2.32.160: без дати
    m.messages.push({ kind: 'unconfirmed', text: payPartsText(parts[0]), ladder: parts.map(payPartsText), parts: parts });
  }
  if(r.undatedCards.count){ const c = r.undatedCards.count; m.messages.push({ kind: 'cards', text: 'Картки без дати · ' + c, ladder: ['Картки без дати · ' + c, 'Без дати · ' + c], amount: payFmt(r.undatedCards.total), amountShort: payCompactAmount(r.undatedCards.total) + ' ₴' }); }
  if(r.noDay.length){ const parts = payNoDayParts(r.noDay); m.messages.push({ kind: 'noday', text: payPartsText(parts[0]), ladder: parts.map(payPartsText), parts: parts }); } // Rev 2.32.160: «ОЧ без дати · N · назви», сума не показується
  m.messages = m.messages.slice(0, 3); // Rev 2.32.160: було 2; третій рядок потрібен, щоб «ОЧ без дати» не пропадав, коли є й «без позначки», і картки без дати
  return m;
}
// Rev 2.32.160 (PAY-ICONS): іконки рядків картки. Форми й кола ті самі, що в bankIcon без логотипа (Rev 2.32.157: EMPTY_STATE_ICONS — картка й календар із ₴ у нейтральному колі); «!» — жовте коло зі знаком оклику як у рядку ОЧ; «Наступний» — звичайний календар без кола.
const PAY_CAL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18"/><path d="M8 2.5v4"/><path d="M16 2.5v4"/></svg>';
const PAY_BANG_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="4" x2="12" y2="14"/><line x1="12" y1="19" x2="12.01" y2="19"/></svg>';
function payIconFor(kind){
  const e = payEl('span', 'pay-ico ' + (kind === 'unconfirmed' ? 'warn' : kind === 'next' ? 'plain' : 'neutral'));
  e.setAttribute('aria-hidden', 'true');
  e.innerHTML = kind === 'unconfirmed' ? PAY_BANG_SVG : kind === 'next' ? PAY_CAL_SVG : kind === 'cards' ? EMPTY_STATE_ICONS.card : EMPTY_STATE_ICONS.calendar;
  return e;
}
// Ставить сходинку драбини: рядок або пара { h, t } (заголовок і перелік окремими span для різних кольорів)
function payRenderParts(el, p){
  el.textContent = '';
  el.appendChild(payEl('span', 'head', p.h));
  if(p.t){ el.appendChild(payEl('span', 'sep', ' · ')); el.appendChild(payEl('span', 'tail', p.t)); }
}
function payEl(tag, cls, text){ const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }
const PAY_CHEV_SVG = '<svg width="9" height="15" viewBox="0 0 9 15" fill="none" aria-hidden="true"><path d="M1.5 1.5l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PAY_CHECK_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function renderPaymentsCard(){
  const host = document.getElementById('payments-card');
  if(!host) return;
  const hasAccounts = installmentAccounts.length > 0 || bankAccounts.length > 0;
  let m;
  try{ m = paymentsCardModel(computeUpcomingNow(7), kyivTodayISO(), hasAccounts); }catch(e){ host.classList.add('hidden'); return; }
  host.classList.toggle('hidden', m.hidden);
  host.textContent = '';
  if(m.hidden) return;
  const openAll = function(date){ if(typeof openPaymentsScreen === 'function') openPaymentsScreen(date); };
  // уся картка — одна кнопка (прозорий шар); для VoiceOver — «Найближчі платежі, відкрити»
  const hit = payEl('button', 'pay-card-hit'); hit.type = 'button'; hit.setAttribute('aria-label', 'Найближчі платежі, відкрити');
  hit.addEventListener('click', function(){ openAll(null); });
  host.appendChild(hit);
  const head = payEl('div', 'pay-head');
  const left = payEl('div', 'pay-head-left'); const titleEl = payEl('span', 'pay-title', 'Найближчі платежі'); const windowEl = payEl('span', 'pay-window', m.window); left.appendChild(titleEl); left.appendChild(windowEl); head.appendChild(left);
  left._payHead = { title: titleEl, win: windowEl, ladder: m.headLadder };
  const right = payEl('div', 'pay-head-right'); if(m.total){ const totalEl = payEl('span', 'pay-total', m.total); totalEl._payAmt = { full: m.total, short: m.totalShort }; left._payHead.amt = totalEl; right.appendChild(totalEl); }
  const chev = payEl('span', 'pay-chev'); chev.innerHTML = PAY_CHEV_SVG; right.appendChild(chev); head.appendChild(right);
  host.appendChild(head);
  if(m.calm) host.appendChild(payEl('div', 'pay-calm', m.calm));
  if(m.showStrip){
    const strip = payEl('div', 'pay-strip');
    m.days.forEach(function(d){
      const b = payEl('button', 'pay-day' + (d.today ? ' today' : '') + (d.has ? ' has' : '') + (d.next ? ' next' : '')); b.type = 'button';
      // Rev 2.32.72: три окремі рядки по центру (за макетом): день тижня, число, сума (місце під суму зарезервоване — комірки однакової висоти)
      b.appendChild(payEl('span', 'pay-dow', d.dow)); b.appendChild(payEl('span', 'pay-num', String(d.day)));
      const sumEl = payEl('span', 'pay-sum', d.sum != null ? new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(d.sum) : ''); sumEl._paySum = d.sum; b.appendChild(sumEl);
      if(d.next && d.label){ b.setAttribute('aria-label', d.label); } else b.setAttribute('aria-hidden', 'true'); // Rev 2.32.160: підсвічений день доступний для VoiceOver з підписом «Наступний платіж: …»
      b.tabIndex = -1; // уся картка — одна доступна кнопка; комірка з платежем відкриває «Платежі» на цій даті
      if(d.has) b.addEventListener('click', function(ev){ ev.stopPropagation(); openAll(d.date); });
      strip.appendChild(b);
    });
    host.appendChild(strip);
  }
  if(m.next){
    const l = payEl('div', 'pay-line1' + (m.next.overdue ? ' amber' : '')); const lt = payEl('span', 'l', m.next.label); const rt = payEl('span', 'r', m.next.amount);
    lt._payLadder = m.next.ladder; lt._payAmt = { el: rt, full: m.next.amount, short: m.next.amountShort };
    const lw = payEl('span', 'lw'); lw.appendChild(payIconFor('next')); lw.appendChild(lt); // Rev 2.32.160: календар перед текстом
    l.appendChild(lw); l.appendChild(rt); host.appendChild(l);
    if(m.next.date){ l.classList.add('tap'); l.addEventListener('click', function(ev){ ev.stopPropagation(); openAll(m.next.date); }); } // Rev 2.32.410 (FIX-1119 п.4): дотик по рядку «Наступний» відкриває «Платежі» на дні цього платежу
  }
  if(m.done){
    const d = payEl('div', 'pay-done'); const ico = payEl('span', 'pay-done-ico'); ico.innerHTML = PAY_CHECK_SVG; d.appendChild(ico);
    d.appendChild(payEl('b', '', m.done.title));
    if(m.done.next){ const mt = payEl('span', 'm', m.done.next); mt._payLadder = m.done.nextLadder; d.appendChild(mt); }
    host.appendChild(d);
  }
  if(m.messages.length){
    const box = payEl('div', 'pay-msgs');
    m.messages.forEach(function(x){
      const row = payEl('div', 'pay-msg' + (x.kind === 'unconfirmed' ? ' amber' : '')); const lt = payEl('span', 'l', x.text); lt._payLadder = x.ladder; if(x.parts) lt._payParts = x.parts;
      row.appendChild(payIconFor(x.kind)); row.appendChild(lt); // Rev 2.32.160: значок за видом рядка
      if(x.amount){ const rt = payEl('span', 'r', x.amount); lt._payAmt = { el: rt, full: x.amount, short: x.amountShort }; row.appendChild(rt); }
      box.appendChild(row);
    });
    host.appendChild(box);
  }
  host.classList.toggle('is-flat', m.messages.length > 0 || !!m.next); // повідомлення й рядок «Наступний» без нижнього відступу — картка не росте
  fitPaymentsCard(host); // той самий синхронний виклик, до першого малювання: без мерехтіння
  payCardLastW = host.clientWidth;
  if(!payCardRO && typeof ResizeObserver === 'function'){
    payCardRO = new ResizeObserver(function(){ const h = document.getElementById('payments-card'); if(h && h.clientWidth && h.clientWidth !== payCardLastW){ payCardLastW = h.clientWidth; fitPaymentsCard(h); } });
    payCardRO.observe(host);
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ const h = document.getElementById('payments-card'); if(h) fitPaymentsCard(h); });
    // зміна розміру системного шрифту (Dynamic Type) не міняє ширину картки, тож ResizeObserver її не бачить: перевибір і при поверненні на вкладку/зміні вікна
    const refit = function(){ const h = document.getElementById('payments-card'); if(h) fitPaymentsCard(h); };
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') refit(); });
    window.addEventListener('resize', refit);
  }
}
let payCardRO = null, payCardLastW = 0;
// Вибір сходинок за ФАКТИЧНОЮ шириною: тимчасово ставимо текст сходинки й дивимось, чи він не виходить за свій бокс (scrollWidth > clientWidth). Нічого не обрізаємо.
function fitPaymentsCard(host){
  if(!host || !host.clientWidth) return; // прихована вкладка: ширина 0, перевибір зробить ResizeObserver
  const over = function(el){ return el.scrollWidth > el.clientWidth + 0.5; };
  const head = host.querySelector('.pay-head-left');
  if(head && head._payHead){
    const hh = head._payHead;
    if(hh.amt) hh.amt.textContent = hh.amt._payAmt.full;
    const idx = pickCardVariant(function(i){ hh.title.textContent = hh.ladder[i].title; hh.win.textContent = hh.ladder[i].window; hh.win.style.display = hh.ladder[i].window ? '' : 'none'; return !over(head); }, hh.ladder.length);
    hh.title.textContent = hh.ladder[idx].title; hh.win.textContent = hh.ladder[idx].window; hh.win.style.display = hh.ladder[idx].window ? '' : 'none';
    if(hh.amt && over(head) && hh.amt._payAmt.short) hh.amt.textContent = hh.amt._payAmt.short; // крайній випадок: семизначна сума
  }
  host.querySelectorAll('.pay-line1 .l, .pay-msg .l, .pay-done span.m').forEach(function(el){
    const ladder = el._payLadder; if(!ladder) return;
    const amt = el._payAmt; if(amt) amt.el.textContent = amt.full;
    const put = function(i){ if(el._payParts) payRenderParts(el, el._payParts[i]); else el.textContent = ladder[i]; };
    const idx = pickCardVariant(function(i){ put(i); return !over(el); }, ladder.length);
    put(idx);
    if(amt && amt.short && over(el)) amt.el.textContent = amt.short; // суми праворуч повні; скорочення лише останнім кроком
  });
  const sums = host.querySelectorAll('.pay-sum');
  if(sums.length){
    sums.forEach(function(el){ el.textContent = el._paySum != null ? new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(el._paySum) : ''; });
    const sumOver = function(el){ return el.getBoundingClientRect().width > el.parentElement.clientWidth + 0.5; }; // .pay-sum — inline: scrollWidth не працює, міряємо ширину тексту проти комірки
    if([].some.call(sums, sumOver)) sums.forEach(function(el){ el.textContent = el._paySum != null ? payCompactAmount(el._paySum) : ''; }); // сума дня на екрані «Платежі» завжди повна
  }
}
/* ============ Екран «Платежі» і дії (Rev 2.32.68, P4) ============ */
let isPaymentsOpen = false;
let payActionItem = null;
// ===== Rev 2.32.418 (DS-PAYLIST Rev 1): екран «Платежі» — підсумок, «Чекає внесення», групи за днями, «Пізніше» по місяцях. Лише вигляд: склад і суми списку дає upcomingPayments без змін; внесення (форма) — наявна підстановка payInstallmentPrefill (зміни — Rev 2). Ризики: тиждень — Пн–Нд за київським «сьогодні»; платіж пільгового дня (дата вчора, не «Чекає внесення» за installmentDuePassed) лишається в групах днів із заголовком «Вчора» і в плитці «Цей тиждень»; усі суми цілі гривні (Math.round на рядок), тож плитки сходяться зі списком; невнесені платежі минулого місяця на екрані не показуються (upcomingPayments бере поточний і наступний місяць; вибраний у застосунку місяць екран зараз не знає — див. DS-PAYLIST Rev 2). Rev 2.32.524 (PAY-PREV): попередній місяць тепер береться завжди, рядок не поточного місяця — «За <місяць> · сума». =====
// Rev 2.32.604 (PAY-LABELS): місяць у місцевому відмінку для плитки «Пізніше в грудні»
const PAY_MONTHS_LOC = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні', 'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];
const PAY_MONTHS_NOM = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
function payWeekEnd(today){ const wd = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))).getUTCDay(); return ppAddDays(today, wd === 0 ? 0 : 7 - wd); } // неділя поточного тижня (Пн = початок)
function payMonthLast(today){ return ppClampDate(today.slice(0, 7), 31); }
// Сума групи: відомі суми (цілі гривні); «≈», якщо хоч одна очікувана або без суми; усі без суми — null
function paySum(items){
  const known = items.filter(function(x){ return x.amount != null; });
  if(!known.length) return { num: null, approx: false, count: items.length, unknown: items.length };
  return { num: known.reduce(function(a, x){ return a + x.amount; }, 0), approx: items.some(function(x){ return !!x.estimated; }), count: items.length, unknown: items.length - known.length }; // Rev 2.32.604 (PAY-LABELS): платежі без суми — окремо («650 ₴ + 1 без суми»), а не «≈»
}
function paySumText(sm){ return sm.num == null ? (sm.count ? 'сума невідома' : '0 ₴') : (sm.approx ? '≈ ' : '') + payFmt(sm.num) + (sm.unknown > 0 ? ' + ' + sm.unknown + ' без суми' : ''); }
function payRowModel(it, today){
  const isInst = it.kind === 'installment';
  const amt = it.amount == null ? null : Math.round(it.amount);
  const kn = isInst && it.k > 0 && it.n > 0 ? ' · ' + it.k + ' з ' + it.n : '';
  return { kind: it.kind, name: it.name, month: it.month, date: it.date, amount: amt, estimated: !!it.estimated, k: it.k || null, n: it.n || null,
    accountId: it.accountId || null, recId: it.recId || null, // Rev 2.32.573 (PAY-MARK-ID): id картки й запису доходять до «Позначити сплаченим»
    amountPlain: amt == null ? 'сума невідома' : payFmt(amt), approx: amt != null && !!it.estimated, amountText: amt == null ? 'сума невідома' : (it.estimated ? '≈ ' : '') + payFmt(amt) + (it.partOf ? ' із ' + payFmt(Math.round(it.partOf)) : ''), partOf: it.partOf ? Math.round(it.partOf) : null,
    sub: isInst ? 'ОЧ' + kn : (it.date ? 'Кредитка · мінімальний платіж' : 'Мінімальний платіж'), day: it.date ? +it.date.slice(8, 10) : null, mon: it.date ? PAY_MONTHS_SHORT[+it.date.slice(5, 7) - 1] : null };
}
// Заголовок групи дня: «Сьогодні» / «Вчора» / «Завтра» (з датою поруч) або «<день тижня>, <дата>»
function payDayLabel(date, today){
  const n = ppDayDiff(today, date), dd = payDow(date) + ', ' + payDateShort(date);
  if(n === 0) return { title: 'Сьогодні', sub: dd };
  if(n === 1) return { title: 'Завтра', sub: dd };
  if(n === -1) return { title: 'Сьогодні · останній день', sub: dd }; // Rev 2.32.604 (PAY-LABELS): вчорашній платіж ще в пільговому строку (було «Вчора»)
  return { title: dd, sub: '' };
}
function payDayGroups(items, today){
  const out = [], byDate = {};
  items.forEach(function(it){
    const row = payRowModel(it, today);
    if(!byDate[it.date]){ const l = payDayLabel(it.date, today); byDate[it.date] = { date: it.date, title: l.title, sub: l.sub, rows: [], items: [] }; out.push(byDate[it.date]); }
    byDate[it.date].rows.push(row); byDate[it.date].items.push(row);
  });
  out.forEach(function(g){ const sm = paySum(g.items); g.sum = { num: sm.num, approx: sm.approx }; g.sumText = paySumText(sm); delete g.items; });
  return out;
}
// Плитки: «Чекає внесення» (r.unconfirmed = installmentDuePassed, без зміни формул), «Цей тиждень» (до неділі, разом із пільговим днем), «До кінця місяця» (з понеділка наступного тижня до останнього дня місяця); набори не перетинаються
function payTilesModel(r, today){
  const sun = payWeekEnd(today), eom = payMonthLast(today), all = r.items.concat(r.later);
  const sets = { wait: r.unconfirmed.slice(), week: all.filter(function(x){ return x.date <= sun; }), rest: all.filter(function(x){ return x.date > sun && x.date <= eom; }) };
  const mk = function(key, label, list){
    const rows = list.map(function(x){ return payRowModel(x, today); }), sm = paySum(rows);
    return { key: key, label: label, count: list.length, countText: list.length + ' ' + payPlural(list.length), sum: { num: sm.num, approx: sm.approx }, sumText: paySumText(sm), amber: key === 'wait' && list.length > 0 };
  };
  return [mk('wait', 'Чекає внесення', sets.wait), mk('week', 'Цей тиждень', sets.week), mk('rest', 'Пізніше ' + (+today.slice(5, 7) === 9 ? 'у' : 'в') + ' ' + PAY_MONTHS_LOC[+today.slice(5, 7) - 1], sets.rest)] /* Rev 2.32.604: було «До кінця місяця»; склад плитки той самий */;
}
// Модель екрана (без DOM). r — результат upcomingPayments (horizon 14).
function paymentsScreenModel(r, today){
  const curM = today.slice(0, 7), monLow = function(k){ return PAY_MONTHS_NOM[+k.slice(5, 7) - 1].toLowerCase(); };
  // Rev 2.32.524 (PAY-PREV): платіж НЕ поточного місяця — «За <місяць> · сума» (без дати: «Платіж 10 лис · за листопад · сума» на 390 пт обрізався до «за листоп…» і ховав суму; місяць важливіший за день), щоб «Платіж 4 гру» не читався як платіж вибраного місяця; поточний — як було.
  // Rev 2.32.670 (OCH-POLISH П6, C): «Чекає внесення» групується за місяцем ДАТИ за графіком (найстаріші зверху, рядки за датою); підпис рядка — завжди «Платіж 17 лис · сума» (місяць тепер у заголовку групи; «За листопад · сума» не показувало дня). ОЧ у двох місяцях — два рядки в різних групах. Заголовок групи, як у денних груп: «Листопад · 8 · 28 737 ₴», «≈» за приблизних сум. Загальний заголовок (waitTitle) лишається.
  const waitSorted = r.unconfirmed.slice().sort(function(a, b){ return String(a.date).localeCompare(String(b.date)) || String(a.name).localeCompare(String(b.name)); });
  // Rev 2.32.819 (OCH-PAYLIST): один рядок на ОЧ (найстаріший платіж + «і ще N») у групі його місяця; кількість і суми рахують усі платежі (row.all)
  const wait = [], waitByAcc = {};
  waitSorted.forEach(function(x){
    const key = x.missed ? (x.accountId || 'n:' + x.name) : null;
    if(key && waitByAcc[key]){ const r = waitByAcc[key]; r.all.push(payRowModel(x, today)); r.text = r.first + ' і\u00a0ще\u00a0' + (r.all.length - 1); return; }
    const row = payRowModel(x, today); row.text = 'Платіж ' + payDateShort(x.date) + ' · ' + row.amountText; row.first = row.text; row.all = [payRowModel(x, today)]; row.missed = !!x.missed; row.action = 'Внести'; row.waitMonth = String(x.date).slice(0, 7);
    if(key) waitByAcc[key] = row;
    wait.push(row);
  });
  const waitGroups = []; const waitBy = {};
  wait.forEach(function(row){ const k = row.waitMonth; if(!waitBy[k]){ waitBy[k] = { key: k, title: PAY_MONTHS_NOM[+k.slice(5, 7) - 1] + (k.slice(0, 4) !== curM.slice(0, 4) ? ' ' + k.slice(0, 4) : ''), rows: [] }; waitGroups.push(waitBy[k]); } waitBy[k].rows.push(row); });
  waitGroups.forEach(function(g){ const all = g.rows.reduce(function(a, r){ return a.concat(r.all); }, []), sm = paySum(all); g.count = all.length; g.sub = String(all.length); g.sum = { num: sm.num, approx: sm.approx }; g.sumText = paySumText(sm); });
  // Rev 2.32.524 (PAY-PREV): вибрано минулий місяць — підпис «Невнесені за <місяць>: немає | N · сума»; без вибору підпису немає.
  let selCaption = null;
  if(r.selMonth){ const sel = r.unconfirmed.filter(function(x){ return x.month === r.selMonth; }); selCaption = 'Невнесені за ' + monLow(r.selMonth) + ': ' + (sel.length ? sel.length + ' · ' + paySumText(paySum(sel.map(function(x){ return payRowModel(x, today); }))) : 'немає'); }
  const days = payDayGroups(r.items, today), winSum = paySum(r.items.map(function(x){ return payRowModel(x, today); }));
  const win = r.items.length ? { title: 'Найближчі 14 днів', count: r.items.length, countText: r.items.length + ' ' + payPlural(r.items.length), sumText: paySumText(winSum), days: days } : null;
  const months = [], byM = {};
  r.later.forEach(function(x){ const k = x.date.slice(0, 7); if(!byM[k]){ byM[k] = { key: k, title: PAY_MONTHS_NOM[+k.slice(5, 7) - 1], list: [] }; months.push(byM[k]); } byM[k].list.push(x); });
  const later = months.map(function(m){ const rows = m.list.map(function(x){ return payRowModel(x, today); }), sm = paySum(rows); return { key: m.key, title: m.title, count: m.list.length, countText: m.list.length + ' ' + payPlural(m.list.length), sumText: paySumText(sm), days: payDayGroups(m.list, today) }; });
  const undated = r.undatedList.map(function(x){ const row = payRowModel(x, today); row.amountText = payFmt(x.amount); row.amountPlain = payFmt(x.amount); row.approx = false; return row; });
  const empty = !wait.length && !win && !later.length && !undated.length;
  const noday = r.noDay.map(function(name){ return { kind: 'installment', name: name, month: today.slice(0, 7), date: null, amount: null, estimated: false, amountText: '', amountPlain: '', approx: false, sub: 'Без дня платежу', go: 'installments', day: null, mon: null, accountId: (r.noDayIds && r.noDayIds[name]) || null }; });
  return { selCaption: selCaption, tiles: payTilesModel(r, today), wait: wait, waitGroups: waitGroups, waitTitle: 'Чекає внесення · ' + r.unconfirmed.length + ' · ' + payTilesModel(r, today)[0].sumText, waitCaption: 'Ці платежі ще не внесено у витрати. «Внести» відкриває готову витрату з прив\'язкою до ОЧ.', window: win, later: later, undated: undated, undatedCaption: 'Це мінімальні платежі з «Обліку». Додайте день платежу в картці, і вона з\'явиться в календарі.', noday: noday, nodayCaption: 'Додайте день платежу в ОЧ («Облік» → ОЧ), і платіж з\'явиться в календарі.', empty: empty, caption: 'Суми з «≈» очікувані за попередніми місяцями.' };
}
// Дії для рядка: ОЧ — «Внести платіж»; картка — «Позначити сплаченим» (витрата не створюється).
// Rev 2.32.583 (CONFIRM-FRESH): у шторці мінімального платежу є дата з роком («20 грудня 2026», без дня — «грудень 2026»): без неї грудень і січень виглядали однаково. Немає ні дати, ні місяця (старі виклики) — без дати.
function payCardDateText(item){
  if(item.date && /^\d{4}-\d{2}-\d{2}/.test(item.date)) return ' · ' + (+item.date.slice(8, 10)) + ' ' + PAY_MONTHS_GEN[+item.date.slice(5, 7) - 1] + ' ' + item.date.slice(0, 4);
  if(item.month && /^\d{4}-\d{2}$/.test(item.month)) return ' · ' + UA_MONTHS[+item.month.slice(5, 7) - 1] + ' ' + item.month.slice(0, 4);
  return '';
}
function payActionModel(item){
  if(item.kind === 'installment') return { title: item.name, sub: (item.date ? +item.date.slice(8, 10) + ' ' + PAY_MONTHS_GEN[+item.date.slice(5, 7) - 1] + ' · ' : '') + payAmountText(item), primary: 'Внести платіж', note: 'Відкриється форма витрати з підставленими сумою, датою й ОЧ. Збереження лише вашим дотиком.' };
  return { title: item.name, sub: 'Мінімальний платіж · ' + (item.amount == null ? 'не вказано' : payFmt(item.amount)) + payCardDateText(item), primary: 'Позначити сплаченим', note: 'Це не витрата: змінюється лише позначка в «Обліку».' };
}
// Допоміжні для розмітки екрана (innerHTML лише для логотипа bankIcon, дані — textContent)
let payLaterOpen = {};
function payLogoEl(name, kind){ const e = payEl('span', 'pl-logo'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = bankIcon(stripLeadingEmoji(name), 40, true, kind === 'card' ? 'card' : 'installment'); return e; }
function payAmtEl(cls, r){ const e = payEl('span', cls); if(r.approx) e.appendChild(payEl('span', 'pl-approx', '≈ ')); e.appendChild(document.createTextNode(r.amountPlain)); return e; }
function paySumEl(cls, sum, text){ const e = payEl('span', cls); if(sum.num != null && sum.approx) e.appendChild(payEl('span', 'pl-approx', '≈ ')); e.appendChild(document.createTextNode(sum.num != null && sum.approx ? text.replace(/^≈\s*/, '') : text)); return e; }
function payRowBtn(r){
  const b = payEl('button', 'pay-line'); b.type = 'button';
  if(r.date) b.setAttribute('data-date', r.date);
  if(r.date !== null || r.kind === 'card') b.appendChild(payLogoEl(r.name, r.kind));
  const main = payEl('span', 'pay-line-main'); main.appendChild(payEl('span', 'pay-line-name', stripLeadingEmoji(r.name))); main.appendChild(payEl('span', 'pay-line-sub', r.sub)); b.appendChild(main);
  if(r.amountPlain) b.appendChild(payAmtEl('pay-line-amt', r));
  if(r.date === null){ const ch = payEl('span', 'pay-line-chev'); ch.innerHTML = PAY_CHEV_SVG; b.appendChild(ch); }
  b.addEventListener('click', function(){ if(r.go === 'installments') openInstallmentFromPayments(r.name, r.accountId); else if(r.kind === 'installment') payInstallmentPrefill(r); else openPayAction(r); /* Rev 2.32.419 (DS-PAYLIST Rev 2): ОЧ — одразу форма витрати без проміжної шторки; картка — шторка «Позначити сплаченим» (не витрата) */ /* Rev 2.32.170: «ОЧ без дати» → «Облік» → ОЧ; рядок платежу — наявна шторка дії (Rev 2.32.418: без змін логіки, внесення — Rev 2) */ });
  return b;
}
function payDayGroupEl(g){
  const wrap = payEl('div', 'struct-section pl-day');
  const hd = payEl('div', 'pl-dayhead'); const t = payEl('span', 'pl-daytitle', g.title); if(g.sub) t.appendChild(payEl('span', 'pl-daysub', ' · ' + g.sub)); hd.appendChild(t); hd.appendChild(paySumEl('pl-daysum', g.sum, g.sumText)); wrap.appendChild(hd);
  const box = payEl('div', 'struct-group'); g.rows.forEach(function(r){ box.appendChild(payRowBtn(r)); }); wrap.appendChild(box);
  return wrap;
}
function payTilesEl(tiles){
  const row = payEl('div', 'pl-tiles');
  tiles.forEach(function(t){ const c = payEl('div', 'pl-tile' + (t.amber ? ' amber' : '')); c.appendChild(payEl('span', 'pl-tile-lab', t.label)); c.appendChild(paySumEl('pl-tile-amt', t.sum, t.sumText)); c.appendChild(payEl('span', 'pl-tile-cnt', t.countText)); row.appendChild(c); });
  return row;
}
// Rev 2.32.420 (DS-PAYLIST Rev 3): «Чекає внесення» — ОДНА бурштинова картка з рядками (і для одного платежу): логотип, назва в один рядок, бурштинове «Платіж дата · сума», праворуч компактна кнопка «Внести» (44 пт, ширина за текстом). Дотик по рядку поза кнопкою робить те саме: ОЧ — наявна підстановка форми (payInstallmentPrefill), картка — наявна шторка «Позначити сплаченим». Логіка внесення не змінена.
function payWaitEl(rows, title, caption, groups){
  const sec = payEl('div', 'struct-section');
  sec.appendChild(payEl('div', 'pl-wait-title', title));
  const mk = function(list){
    const card = payEl('div', 'pl-wait');
    list.forEach(function(r){
      const act = function(){ if(r.missed) payWaitPay(r); else if(r.kind === 'installment') payInstallmentPrefill(r); else openPayAction(r); };
      const item = payEl('div', 'pl-wait-item'); item.addEventListener('click', r.missed ? function(){ openInstallmentFromPayments(r.name, r.accountId, { stack: true }); } : act); // Rev 2.32.819: рядок — шторка ОЧ зі стосом, кнопка — внести
      item.appendChild(payLogoEl(r.name, r.kind));
      const tx = payEl('span', 'pl-wait-text'); tx.appendChild(payEl('span', 'pay-line-name', stripLeadingEmoji(r.name))); tx.appendChild(payEl('span', r.all && r.all.length > 1 ? 'pl-wait-sub more' : 'pl-wait-sub', r.text)); item.appendChild(tx);
      const btn = payEl('button', 'submit-btn pill pl-wait-btn', r.action); btn.type = 'button';
      btn.addEventListener('click', function(ev){ ev.stopPropagation(); act(); });
      item.appendChild(btn); card.appendChild(item);
    });
    return card;
  };
  if(groups && groups.length > 1){ // Rev 2.32.670 (OCH-POLISH П6): кілька місяців — групи із заголовком «Листопад · 8 · 28 737 ₴»
    groups.forEach(function(g){
      const wrap = payEl('div', 'pl-wait-grp');
      const hd = payEl('div', 'pl-dayhead'); const t = payEl('span', 'pl-daytitle', g.title); t.appendChild(payEl('span', 'pl-daysub', ' · ' + g.sub)); hd.appendChild(t); hd.appendChild(paySumEl('pl-daysum', g.sum, g.sumText)); wrap.appendChild(hd);
      wrap.appendChild(mk(g.rows)); sec.appendChild(wrap);
    });
  }else sec.appendChild(mk(rows));
  sec.appendChild(payEl('div', 'struct-caption', caption));
  return sec;
}
function payLaterEl(months){
  const sec = payEl('div', 'struct-section'); sec.appendChild(payEl('div', 'struct-group-label', 'Пізніше'));
  const box = payEl('div', 'struct-group');
  months.forEach(function(m){
    const open = !!payLaterOpen[m.key];
    const b = payEl('button', 'pay-line pl-month'); b.type = 'button'; b.setAttribute('aria-expanded', open ? 'true' : 'false');
    const main = payEl('span', 'pay-line-main'); main.appendChild(payEl('span', 'pay-line-name', m.title)); main.appendChild(payEl('span', 'pay-line-sub', m.countText)); b.appendChild(main);
    b.appendChild(payMonthSumEl(m));
    const ch = payEl('span', 'pay-line-chev'); ch.innerHTML = PAY_CHEV_SVG; b.appendChild(ch);
    b.addEventListener('click', function(){ payLaterOpen[m.key] = !payLaterOpen[m.key]; renderPaymentsScreen(); });
    box.appendChild(b);
    if(open){ const body = payEl('div', 'pl-month-body'); m.days.forEach(function(g){ body.appendChild(payDayGroupEl(g)); }); box.appendChild(body); }
  });
  sec.appendChild(box);
  return sec;
}
function payMonthSumEl(m){ const approx = /^≈/.test(m.sumText); return paySumEl('pay-line-amt', { num: approx ? 1 : 0, approx: approx }, m.sumText); }
function payExtraEl(title, rows, caption){
  const wrap = payEl('div', 'struct-section'); wrap.appendChild(payEl('div', 'struct-group-label', title + ' · ' + rows.length));
  const g = payEl('div', 'struct-group'); rows.forEach(function(r){ g.appendChild(payRowBtn(r)); }); wrap.appendChild(g);
  wrap.appendChild(payEl('div', 'struct-caption', caption)); return wrap;
}
function renderPaymentsScreen(){
  const body = document.getElementById('payments-body');
  if(!body) return;
  const today = kyivTodayISO();
  const m = paymentsScreenModel(computeUpcomingNow(14, typeof selectedMonth === 'string' ? selectedMonth : null), today); // Rev 2.32.419: вибраний минулий місяць додає його невнесені платежі в «Чекає внесення»
  body.textContent = '';
  if(m.empty){ body.appendChild(payEl('div', 'mono-note', 'Найближчих платежів немає')); body.appendChild(payEl('div', 'struct-caption', m.caption)); }
  else body.appendChild(payTilesEl(m.tiles));
  if(m.selCaption) body.appendChild(payEl('div', 'struct-caption pl-selcap', m.selCaption)); // Rev 2.32.524 (PAY-PREV): над «Чекає внесення» (або на її місці)
  m.wait.forEach(function(row){ // Rev 2.32.819: банк уже списав найстаріший платіж — «Підтвердити»
    const i = row.missed ? payAccountIdx(installmentAccounts, row.name, row.accountId) : -1;
    if(i >= 0 && ochMonoMatch(ochMissed(installmentAccounts[i], ochAllocFor(installmentAccounts[i]), today), ochMonoOps, installmentAccounts[i])[row.month]) row.action = 'Підтвердити';
  });
  if(m.wait.length) body.appendChild(payWaitEl(m.wait, m.waitTitle, m.waitCaption, m.waitGroups));
  if(m.window){
    body.appendChild(payEl('div', 'struct-group-label pl-winlabel', m.window.title + ' · ' + m.window.countText + ' · ' + m.window.sumText));
    m.window.days.forEach(function(g){ body.appendChild(payDayGroupEl(g)); });
  }
  if(m.later.length) body.appendChild(payLaterEl(m.later));
  if(m.undated.length) body.appendChild(payExtraEl('Картки без дати', m.undated, m.undatedCaption));
  if(m.noday.length) body.appendChild(payExtraEl('ОЧ без дати', m.noday, m.nodayCaption)); // Rev 2.32.167 (PAY-STRIP): назви ОЧ без дня платежу; тап веде в «Облік» → ОЧ
  if(!m.empty) body.appendChild(payEl('div', 'struct-caption', m.caption));
}
// Rev 2.32.636 (PAY-KEEP): перехід «Платежі» → шторка ОЧ закриває екран (hidden скидає scrollTop), а повернення відкривало його заново: список ішов нагору, місяці «Пізніше» згортались. Тепер закриття запам'ятовує прокрутку й розгорнуті місяці, а повернення (opts.restore) їх відновлює; звичайне відкриття скидає як раніше. Ризик: стан живе до наступного закриття екрана, на інший день не переноситься (відновлення лише одразу після шторки).
let paySaved = null;
function openPaymentsScreen(date, opts){
  const screen = document.getElementById('payments-screen');
  if(!screen) return;
  const restore = !!(opts && opts.restore) && paySaved && !isPaymentsOpen ? paySaved : null;
  paySaved = null;
  if(!isPaymentsOpen){ lastFocusedBeforeDialog = document.activeElement; lockBackgroundScroll(); payLaterOpen = restore ? restore.later : {}; } // Rev 2.32.418: місяці «Пізніше» за замовчуванням згорнуті при кожному відкритті екрана
  isPaymentsOpen = true;
  renderPaymentsScreen();
  screen.classList.remove('hidden'); screen.removeAttribute('inert'); screen.scrollTop = restore ? restore.top : 0;
  if(screen.querySelector('.pl-wait')) ochMonoLoad(true); // Rev 2.32.819: операції банку для «Підтвердити»; екран не чекає
  if(date){
    const line = screen.querySelector('.pay-line[data-date="' + date + '"]');
    if(line){ try{ line.scrollIntoView({ block: 'center' }); }catch(e){} line.classList.add('flash'); setTimeout(function(){ line.classList.remove('flash'); }, 1600); }
  }
}
function closePaymentsScreen(){
  if(!isPaymentsOpen) return;
  closePayAction();
  isPaymentsOpen = false;
  const screen = document.getElementById('payments-screen');
  paySaved = { top: screen ? screen.scrollTop : 0, later: Object.assign({}, payLaterOpen) }; // Rev 2.32.636 (PAY-KEEP)
  if(screen){ screen.classList.add('hidden'); screen.setAttribute('inert', ''); }
  unlockBackgroundScroll();
  restoreFocus();
}
function openPayAction(item){
  payActionItem = item;
  const m = payActionModel(item);
  document.getElementById('pay-action-title').textContent = m.title;
  document.getElementById('pay-action-sub').textContent = m.sub;
  document.getElementById('pay-action-note').textContent = m.note;
  const primary = document.getElementById('pay-action-primary');
  primary.textContent = m.primary;
  primary.onclick = function(){ if(item.kind === 'installment') payInstallmentPrefill(item); else markCardMinPaid(item); };
  document.getElementById('pay-action-open').onclick = function(){ openPaymentInAccounts(item); };
  const wasOpen = document.getElementById('pay-action-drawer').classList.contains('open');
  document.getElementById('pay-action-backdrop').removeAttribute('inert'); document.getElementById('pay-action-backdrop').classList.add('open');
  document.getElementById('pay-action-drawer').removeAttribute('inert'); document.getElementById('pay-action-drawer').classList.add('open');
  if(!wasOpen){ const d = document.getElementById('pay-action-drawer'); if(!d.hasAttribute('tabindex')) d.setAttribute('tabindex', '-1'); try{ d.focus({ preventScroll: true }); }catch(e){} lockBackgroundScroll(); }
}
function closePayAction(){
  const d = document.getElementById('pay-action-drawer');
  if(!d || !d.classList.contains('open')) return;
  document.getElementById('pay-action-backdrop').classList.remove('open'); document.getElementById('pay-action-backdrop').setAttribute('inert', '');
  d.classList.remove('open'); d.setAttribute('inert', '');
  payActionItem = null;
  unlockBackgroundScroll();
}
// ===== Rev 2.32.419 (DS-PAYLIST Rev 2, клас C): «Внести платіж» ОЧ через витрату. Нічого не зберігається, доки користувач сам не натисне «Зберегти витрату». Номера платежу в моделі прив'язки немає: до якого платежу належить витрата, визначає МІСЯЦЬ її дати, тож дата форми: платіж ПОТОЧНОГО місяця — сьогодні (київська дата); наступного або вибраного минулого — ДАТА ПЛАТЕЖУ (інакше витрата прив'яжеться до поточного місяця й «закриє» не той платіж). Сума — цілі гривні (Math.round). Ризики: два пристрої до синхронізації можуть дати дві прив'язані витрати («внесено більше», як раніше); схожа витрата без прив'язки лише показується підказкою й не блокує збереження. =====
// Rev 2.32.449 (OCH-LINK-TOKEN): місяць платежу з «Платежів» (item.month); null — місяць береться з дати витрати. Скидається разом із прив'язкою.
let payLinkMonth = null;
// Rev 2.32.598 (OCH-ALLOC): попередження про місяць платежу (2.32.570) і окрему дату форми прибрано: розподіл сам зараховує оплату потрібному внеску, «Внести» ставить сьогоднішню дату.
function payPrefillAmount(a){ const n = Number(a); return (a == null || a === '' || isNaN(n)) ? null : Math.round(n); }
function payFormDirty(name, amount){ return String(name == null ? '' : name).trim() !== '' || String(amount == null ? '' : amount).trim() !== ''; }
// Rev 2.32.451 (BUG-OCH-PAID): «уже внесено» — лише витрата місяця, прив'язана САМЕ до цієї ОЧ (за id ОЧ; для старих записів без id — за назвою), не видалена й не та, що зараз редагується (excludeId). Сума з форми не впливає.
// Rev 2.32.596 (OCH-PAIDSTATUS, C): ЄДИНИЙ розрахунок «внесено» для ОЧ у місяці (місяць = місяць дати чека): за id ОЧ, для записів без id — за назвою. Ним користуються «Облік» (linkedExpensesSum), календар (upcomingPayments), ланцюжок залишку, «Внести»/«Оплатити». Раніше «Облік» і календар зіставляли по-різному (назва / id), а стан майбутнього місяця для ОЧ завжди «немає». Ризик: ОЧ із пізнішим id, перейменована до синхронізації, — запис без id шукається за поточною назвою.
// Rev 2.32.598 (OCH-ALLOC, C, рішення власника 17.12): розподіл прив'язаних оплат ОЧ ЗА ЧЕКАМИ на найстаріший незакритий внесок графіка (як у банку). Внесок закритий, коли сума його чеків ≥ очікуваного з допуском max(2, 1%); незакритий дотягується наступним чеком (400 + 600). Лишок понад внесок усередині одного чека НЕ переходить на наступний місяць (він лише зменшує залишок боргу, як і раніше), тому «наперед» буває лише коли окремий чек приходить, а попередній внесок уже закритий. Графік: від першого внеску, не закритого записом залишку (опорною точкою) перед першим чеком: k0 = term − лишилось(залишок на початок першого місяця) + 1; внесок місяця = «Платіж на місяць» запису → мода історичних → стандартний; останній — за OCH-LAST. Нічого не пишеться в дані: рахується щоразу з чеків. Повертає null, якщо термін чи внесок невідомі (старий шлях за місяцем). extra — гіпотетичний чек {amount, date} для підказки у формі. Ризик: чеки з нерегулярними сумами можуть закрити внески в іншому порядку, ніж «по даті» (це і є правило банку).
// Rev 2.32.666 (OCH-POLISH П2а, C): місяць ПЕРШОГО внеску за графіком. Для «Наступного місяця» це місяць після дати оформлення (раніше графік і календар створювали зайвий прострочений внесок у місяці оформлення: 31.01 при першому платежі 28.02). Лише перший місяць графіка; формули розподілу не змінено, збережені дані не чіпаємо. base — запасний місяць (початок за даними).
function ochFirstDueMonth(inst, base, dataMonth){
  if(dataMonth && inst && inst.startDate && dataMonth <= String(inst.startDate).slice(0, 7)) return dataMonth; // рев'ю: чек/запис залишку у місяці оформлення — початок там (як у ланцюжку)
  const sd = inst && inst.firstPayment === 'next_month' ? /^(\d{4}-\d{2})/.exec(String(inst.startDate || '')) : null;
  if(!sd) return base || null;
  if(!base || base <= sd[1]) return ppNextMonth(sd[1]);
  return base;
}
function ochAllocate(inst, debtRecs, expenses, extra){
  if(!inst) return null;
  const term = Math.round(Number(inst.termMonths)), std = installmentStandardPayment(inst);
  if(!(term >= 1) || !(std > 0)) return null;
  const res = ochResidual(inst);
  const q = { accountId: inst.cloudId || null, accountName: inst.name };
  const pays = (expenses || []).filter(function(e){ return e && e.date && ochExpenseIsMine(e, q); }).map(function(e){ return { id: e.id, key: String(e.cloudId || e.clientId || e.id || ''), date: String(e.date).slice(0, 10), amount: Number(e.amount) || 0, createdAt: String(e.createdAt || '') }; });
  if(extra && extra.amount > 0 && extra.date) pays.push({ id: '__new', key: '', date: String(extra.date).slice(0, 10), amount: Number(extra.amount), createdAt: '9999' });
  pays.sort(function(a, b){ return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key); }); // Rev 2.32.833: однакові дата й час — за id, щоб телефони рахували однаково
  const recs = (debtRecs || []).filter(function(d){ return d && d.month; });
  const linked = {};
  pays.forEach(function(x){ if(x.id === '__new') return; const m = x.date.slice(0, 7); linked[m] = (linked[m] || 0) + x.amount; });
  const spec = { initial: inst.initialAmount, firstMonth: ochGraphStart(inst, recs, pays.filter(function(x){ return x.id !== '__new'; }).map(function(x){ return x.date.slice(0, 7); })), std: std, termMonths: term, startDate: inst.startDate, firstPayment: inst.firstPayment, payMode: inst.payMode, recs: recs, linked: linked };
  const st = installmentChainCalc(spec, '0000-01').start;
  if(!st) return null;
  const opening = installmentChainCalc(spec, st).before;
  if(opening == null || isNaN(opening)) return null;
  const left = installmentPaymentsLeft(opening, std, res);
  if(left == null) return null;
  const k0 = Math.max(1, Math.min(term, term - left + 1));
  if(opening <= 0) return { rows: [], byMonth: {}, start: st, closed: true };
  const rows = []; let m = st;
  for(let k = k0; k <= term; k++){
    const rec = recs.filter(function(d){ return String(d.month).slice(0, 7) === m && d.monthlyPayment > 0; })[0];
    const typical = installmentTypicalPay(recs, m);
    const explicitPay = Number(inst.payment) > 0 ? Number(inst.payment) : null; // Rev 2.32.600 (OCH-DUE): явний платіж договору важливіший за моду старих записів (зміна 1 000 → 1 350)
    let due = rec ? Number(rec.monthlyPayment) : (explicitPay != null ? explicitPay : (typical > 0 ? typical : std));
    if(k === term && !rec){ const prevSum = rows.reduce(function(s, r){ return s + r.due; }, 0); due = Math.max(1, Math.min(std + Math.max(res, 0), opening - prevSum)); } // останній внесок = залишок після попередніх (не std+residual: у ОЧ, що почалися до застосунку, сума договору — це залишок на момент створення, residual хибний)
    rows.push({ k: k, month: m, due: due, paid: 0, state: 'none', paidAt: null, ids: [], advance: false, late: false });
    m = ppNextMonth(m);
  }
  // Rev 2.32.598 (правка за рев'ю власника): «Залишок за банком» — джерело правди. Кожен запис залишку ПІСЛЯ початку графіка задає межу: закрито term − лишилось(залишок) внесків (формула OCH-LAST); внески до межі закриті без чека, чеки розподіляються лише далі. Межа не зменшує вже закрите чеками. Один забутий чек тоді впливає лише до наступного запису залишку, а не назавжди.
  const events = pays.map(function(x){ return { at: x.date, ord: 1, pay: x }; });
  recs.forEach(function(d){
    const mo = String(d.month).slice(0, 7), b = Number(d.balance);
    if(d.balance == null || d.balance === '' || isNaN(b) || mo <= st) return;
    events.push({ at: mo + '-01', ord: 0, bal: b, m: mo });
  });
  events.sort(function(a, b){ return a.at.localeCompare(b.at) || a.ord - b.ord; });
  // Rev 2.32.815 (OCH-PLAN, C, погоджено власником): «Автоматично» — чек закриває СВІЙ місяць: перший незакритий рядок, чия дата платежу в межах ±5 днів від дати чека; інакше, як і «Вручну»/без режиму, найстаріший незакритий.
  // j — найстаріший незакритий (або останній рядок). Ризик: чек борг-за-минуле, зроблений біля дати платежу, піде в поточний місяць; минулий лишиться «Не внесено» (видно в «Обліку»), а залишок боргу не змінюється.
  const byDate = inst.payMode === 'auto' && !!inst.dueDay;
  let j = 0;
  const skipPaid = function(){ while(j < rows.length - 1 && rows[j].state === 'paid') j++; };
  events.forEach(function(ev){
    if(ev.bal !== undefined){
      const closedBy = term - installmentPaymentsLeft(ev.bal, std, res); // скільки внесків договору закрито за банком
      // Rev 2.32.827 (OCH-ANCHOR, C, гроші, рішення власника; змінює 2.32.598): залишок місяця M — борг ДО платежу місяця M, тож закриває лише внески раніше за M. Інакше після переплат
      // він закривав і сам місяць M: усі чеки зсувались на місяць уперед, а неоплачений місяць показував «Внесено наперед». Залишок у межах порога — ОЧ погашена, закриває все. Відкат: git revert.
      const settled = ev.bal <= (typeof PAIDOFF_THRESHOLD === 'number' ? PAIDOFF_THRESHOLD : 10);
      const target = settled ? rows.length : Math.max(0, Math.min(rows.length, closedBy - k0 + 1));
      let closed = rows.filter(function(r){ return r.state === 'paid'; }).length; // Rev 2.32.815: рахуємо КІЛЬКІСТЬ закритих (після пропуску вони не поспіль), а не позицію
      rows.forEach(function(r){ if(closed < target && r.state !== 'paid' && (settled || r.month < ev.m)){ r.state = 'paid'; r.bank = true; r.paid = Math.max(r.paid, r.due); closed++; } });
      skipPaid();
      return;
    }
    const x = ev.pay;
    if(!(x.amount > 0)) return;
    const own = byDate ? rows.find(function(q){ return q.state !== 'paid' && Math.abs(ppDayDiff(x.date, ppClampDate(q.month, inst.dueDay))) <= 5; }) : null;
    const r = own || rows[j]; // оплат більше, ніж внесків: ✓ останнього
    if(r.state === 'paid') (r.over || (r.over = [])).push(x.id); // Rev 2.32.814: лише позначка «чек на вже закритий внесок» для Журналу; розрахунок не змінює
    r.paid += x.amount; r.ids.push(x.id); r.paidAt = x.date;
    if(r.paid >= r.due - Math.max(2, r.due * 0.01)){ r.state = 'paid'; skipPaid(); } else r.state = 'partial';
  });
  rows.forEach(function(r){
    if(r.state !== 'paid' || r.bank || !r.paidAt) return;
    r.advance = r.paidAt.slice(0, 7) < r.month;
    r.late = !!inst.dueDay && r.paidAt > ppAddDays(ppClampDate(r.month, inst.dueDay), 1) && r.paidAt.slice(0, 7) > r.month;
  });
  const byMonth = {}; rows.forEach(function(r){ byMonth[r.month] = r; });
  return { rows: rows, byMonth: byMonth, start: st, closed: false };
}
// Rev 2.32.668 (OCH-POLISH П4, C, рішення чату): попередження, коли місяць дати платежу раніше за місяць початку ОЧ (startDate): такий платіж випадає з видимого графіка («Облік» і «Платежі» ховають місяці до старту). Чек 10.12 при старті 12.12 попередження не дає (той самий місяць). ОЧ без startDate — без попередження. Імпорт перевірки не має.
function ochBeforeStartText(inst, dateISO){
  const sd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(inst && inst.startDate || ''));
  if(!sd || !/^\d{4}-\d{2}/.test(String(dateISO || ''))) return null;
  if(String(dateISO).slice(0, 7) >= sd[1] + '-' + sd[2]) return null;
  return 'Дата раніше за початок ОЧ (' + sd[3] + '.' + sd[2] + '.' + sd[1] + ').'; // Rev 2.32.825: платіж зараховується (OCH-ALLOC), речення про «не зарахується» було хибним
}
// Rev 2.32.667 (OCH-POLISH П3, C): останній внесок типового графіка = сума − (термін − 1) × внесок (у банку різниця округлення лягає на останній платіж, OCH-LAST). Збігається з рядком k = term у ochAllocate без записів за місяць; прев'ю умов ОЧ бере його звідси: «23 × 417 + 428 ₴» замість «24 × 417 ₴».
function ochLastDue(total, term, std){
  const t = Math.round(Number(term)), s = Number(std), a = Number(total);
  if(!(t >= 1) || !(s > 0) || !(a > 0)) return null;
  return Math.max(1, Math.round(a) - (t - 1) * s);
}
// Rev 2.32.665 (OCH-POLISH П1, C): ЄДИНИЙ вибір суми внеску з розподілу: повний внесок або (для частково сплаченого) залишок. Формули розподілу не змінено. «Платежі» (upcomingPayments) і «Облік → Оплатити» (payInstallmentQuick) беруть суму звідси; раніше «Облік» брав поле «Платіж/міс» (1 000 замість залишку 400).
function ochRowDue(row){
  if(!row || !(row.due > 0)) return null;
  const partial = row.state === 'partial';
  return { amount: partial ? Math.max(1, Math.round(row.due - row.paid)) : row.due, partOf: partial ? row.due : null };
}
// Rev 2.32.815 (OCH-PLAN): пропущені внески — незакриті рядки графіка, чия дата минула (installmentDuePassed: пільговий день), за всі місяці, від найстарішого.
function ochMissed(inst, alloc, today){
  if(!inst || !inst.dueDay || !alloc || !alloc.rows) return [];
  const n = Math.round(Number(inst.termMonths));
  return alloc.rows.filter(function(r){ return r.state !== 'paid' && installmentDuePassed(r.month, ppClampDate(r.month, inst.dueDay), today); })
    .reduce(function(out, r){
      // Rev 2.32.824: разом не більше за залишок боргу; внесок, на який боргу вже не лишилось, не показується
      const d = ochRowDue(r); let amount = d ? d.amount : null;
      if(amount !== null && alloc.debt !== null && alloc.debt !== undefined){ amount = Math.min(amount, Math.max(0, Math.round(alloc.debt) - out.reduce(function(s, x){ return s + (x.amount || 0); }, 0))); if(!(amount > 0)) return out; }
      out.push({ k: r.k, n: n, month: r.month, date: ppClampDate(r.month, inst.dueDay), amount: amount });
      return out;
    }, []);
}
// Rev 2.32.815: графік закінчився — розподіл є, а місяць пізніший за останній рядок: внеску в цьому місяці немає.
function ochAfterEnd(alloc, month){ return !!(alloc && alloc.rows && alloc.rows.length && month > alloc.rows[alloc.rows.length - 1].month); }
// Rev 2.32.816 (OCH-STACK, B, вигляд погоджено власником): пропущені платежі у шторці ОЧ стосом, внесення по одному. Чиста модель — ochStackModel; «Вношу вручну»: активний лише найстаріший (чек іде саме в нього).
function ochStackDate(iso, todayISO){ return +iso.slice(8, 10) + ' ' + PAY_MONTHS_GEN[+iso.slice(5, 7) - 1] + (iso.slice(0, 4) !== todayISO.slice(0, 4) ? ' ' + iso.slice(0, 4) : ''); }
function ochStackModel(missed, payMode, todayISO){
  if(!missed || !missed.length) return null;
  return { count: missed.length, title: missed.length > 1 ? 'Не внесено · ' + missed.length : 'Не внесено',
    sum: missed.reduce(function(a, x){ return a + (x.amount || 0); }, 0), edges: Math.min(2, missed.length - 1),
    rows: missed.map(function(x, i){ return { month: x.month, date: ochStackDate(x.date, todayISO), amount: x.amount, k: x.k, n: x.n, active: payMode !== 'manual' || i === 0 }; }) };
}
let payStackReturn = null; // { cloudId, name, label } — платіж зі стосу: після «Додати витрату» повернути в ту саму ОЧ
function iddStackRender(acc, missed){
  const el = document.getElementById('idd-stack'); if(!el) return;
  const laterBank = !!(missed && missed.length) && activeDebts().some(function(d){ return d.kind === 'installment' && d.name === acc.name && d.balance != null && d.balance !== '' && monthKey2(d.month) > missed[0].month; });
  const mode = acc.payMode === 'auto' && !laterBank ? 'auto' : 'manual'; // Rev 2.32.824: не вказаний спосіб = «Вручну»
  const m = ochStackModel(missed, mode, kyivTodayISO());
  el.classList.toggle('hidden', !m);
  if(!m){ el.innerHTML = ''; el.classList.remove('open'); IDD.stackOpen = false; return; }
  if(m.count < 2) IDD.stackOpen = false;
  const found = ochMonoMatch(missed, ochMonoOps, acc); // Rev 2.32.818: банк уже списав
  const f = m.rows[0];
  const card = '<div class="ids-card"' + (m.count > 1 ? ' role="button" tabindex="0" aria-expanded="false" onkeydown="if(event.key===\'Enter\'&&event.target===this)this.click()"' : '') + '><span class="ids-txt"><span class="ids-date">' + escapeHtml(f.date) + '</span><span class="ids-meta">' + escapeHtml(found[f.month] ? payFmt(monoNetUah(found[f.month])) + ' · Monobank' : payFmt(f.amount) + ' · ' + f.k + ' з ' + f.n) + '</span></span><button type="button" class="ids-pay" data-month="' + escapeAttr(f.month) + '">' + (found[f.month] ? 'Підтвердити' : 'Внести') + '</button></div>';
  const edges = m.edges ? '<div class="ids-edge e1"></div>' + (m.edges > 1 ? '<div class="ids-edge e2"></div>' : '') : '';
  const list = m.rows.map(function(r){ return '<button type="button" class="ids-row' + (r.active ? '' : ' off') + '" data-month="' + escapeAttr(r.month) + '"><span class="ids-row-d">' + escapeHtml(r.date) + (found[r.month] ? '<span class="ids-mono"> · Monobank</span>' : '') + '</span><span class="ids-row-a mono">' + escapeHtml(payFmt(r.amount)) + '</span><span class="ids-row-c" aria-hidden="true">' + (r.active ? '›' : '') + '</span></button>'; }).join('');
  // Rev 2.32.817: список — .fold-body одразу після заголовка (так його бачить foldMotion); стос — після нього, у розгорнутому стані лежить поверх (absolute) і гасне
  el.innerHTML = '<div class="ids-head"><span class="ids-lbl">' + escapeHtml(m.title) + '</span><span class="ids-sum mono">' + escapeHtml(payFmt(m.sum)) + '</span></div>' + (m.count > 1 ? '<div class="fold-body ids-fold"><div class="fold-in"><div class="ids-list">' + list + '</div></div></div>' : '') + '<div class="ids-deck">' + card + edges + '</div>';
  iddStackSync(el);
}
// Стан стосу без руху: клас, місце накладеного стосу (верх списку) і недоступність схованої картки для клавіатури й VoiceOver
function iddStackSync(el){
  el.classList.toggle('open', !!IDD.stackOpen);
  const body = el.querySelector('.ids-fold'), deck = el.querySelector('.ids-deck');
  if(body) el.style.setProperty('--ids-top', body.offsetTop + 'px');
  if(deck){ if(IDD.stackOpen) deck.setAttribute('inert', ''); else deck.removeAttribute('inert'); }
}
// Rev 2.32.817: рух — чинний foldMotion, як у «Договорі» й «Умовах» (clip-path верху шторки + FLIP сусідів); саму foldMotion не змінено.
// Понад нього: список їде разом із заголовком (інакше, бо блок великий, рядки просвічували крізь шапку), а стос перехресно гасне, щоб не було порожнього кадру.
function iddStackToggle(open){
  const el = document.getElementById('idd-stack'); if(!el) return;
  const head = el.querySelector('.ids-head'), body = el.querySelector('.ids-fold'); if(!head || !body) return;
  const top0 = head.getBoundingClientRect().top; let top1 = top0;
  (el.__anims || []).forEach(function(a){ a.cancel(); }); el.__anims = [];
  foldMotion(head, open, function(on){ IDD.stackOpen = on; iddStackSync(el); top1 = head.getBoundingClientRect().top; });
  const deck = el.querySelector('.ids-deck');
  if(!deck || motionReduced() || typeof deck.animate !== 'function') return;
  const up = top0 - top1, from = open ? 1 : 0, opt = { duration: FOLD_MS, easing: 'cubic-bezier(0.35, 0.45, 0.5, 0.95)', fill: 'forwards' };
  const anims = el.__anims = [
    body.animate([{ translate: '0px ' + (open ? up : 0) + 'px' }, { translate: '0px ' + (open ? 0 : -up) + 'px' }], opt),
    deck.animate([{ opacity: from }, { opacity: from, offset: 0.4 }, { opacity: 1 - from }], { duration: FOLD_MS, fill: 'forwards' })
  ];
  setTimeout(function(){ if(el.__anims === anims){ anims.forEach(function(a){ a.cancel(); }); el.__anims = []; } }, FOLD_MS + 60);
}
// Один слухач на шторку: розгорнутий стос згортає дотик будь-де поза списком (дія натиснутої кнопки чи блоку теж виконується; прокрутка click не породжує).
function iddStackClick(e){
  const el = document.getElementById('idd-stack'); if(!el) return;
  const t = e.target.closest ? e.target : e.target.parentNode;
  const row = t.closest('.ids-row'), pay = t.closest('.ids-pay');
  if(row && el.__anims && el.__anims.some(function(a){ return a.playState === 'running'; })) return; // Rev 2.32.833: доки триває розгортання, рядок під пальцем ще їде
  if(row){
    if(row.classList.contains('off')){ const first = el.querySelector('.ids-row-d'); showTextToast('Спершу ' + (first ? first.firstChild.textContent : ''), 'warning'); }
    else payStackStart(row.getAttribute('data-month'));
    return;
  }
  if(pay){ payStackStart(pay.getAttribute('data-month')); return; }
  if(t.closest('.ids-list')) return;
  if(IDD.stackOpen){ iddStackToggle(false); return; }
  if(t.closest('.ids-card') && el.querySelector('.ids-list')) iddStackToggle(true);
}
function payStackStart(month){
  if(iddGoneClose()) return;
  const acc = installmentAccounts[iddCurrentIdx()]; if(!acc) return;
  payStackRun(acc, month, null);
}
// Rev 2.32.819: «Внести» з «Платежів» — найстаріший пропущений платіж тим самим шляхом, що зі стосу; після збереження назад у «Платежі»
function payWaitPay(r){
  const i = payAccountIdx(installmentAccounts, r.name, r.accountId);
  if(i < 0){ showTextToast('ОЧ не знайдено: відкрийте її в «Обліку» й оберіть вручну', 'warning'); return; }
  payStackRun(installmentAccounts[i], r.month, 'payments');
}
function payStackRun(acc, month, to){
  const op = ochMonoMatch(ochMissed(acc, ochAllocFor(acc), kyivTodayISO()), ochMonoOps, acc)[month];
  if(op){ ochMonoConfirm(acc, month, op, to); return; } // Rev 2.32.818
  const pre = ochPayBlock(acc, month); if(pre){ showTextToast(pre, 'warning'); return; } // Rev 2.32.824
  const ref = { acc: acc, cloudId: acc.cloudId || '', clientId: acc.clientId || '', name: acc.name };
  payConfirmReplace(function(){
    const i = ochLinkFindIdx(installmentAccounts, ref);
    if(i === -1){ showTextToast('ОЧ не знайдено: відкрийте її в «Обліку» й оберіть вручну', 'warning'); return; }
    const cur = installmentAccounts[i];
    const row = ochMissed(cur, ochAllocFor(cur), kyivTodayISO()).find(function(x){ return x.month === month; });
    if(!row){ showTextToast('Цей внесок уже сплачено', 'warning'); return; }
    if(to === 'payments') closePaymentsScreen();
    payStackApply(cur, row);
    if(to) payStackReturn.to = to;
  });
}
function payStackApply(acc, row){
  const fromPayments = installmentReturnToPayments; // Rev 2.32.833: шторку відкрито з «Платежів»
  payQuickApply(acc, row.amount, { date: row.date });
  const mine = activeExpenses().filter(function(e){ return ochExpenseIsMine(e, { accountId: acc.cloudId || null, accountName: acc.name }) && e.name; })
    .sort(function(a, b){ return String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
  document.getElementById('expfielda7').value = mine.length ? mine[0].name : 'ОЧ ' + stripLeadingEmoji(acc.name);
  payLinkMonth = row.month;
  // Пізніший «Залишок за банком» уже вважає цей внесок несплаченим: чек заднім числом він би «поглинув», тому лишаємо сьогодні
  const laterBank = activeDebts().some(function(d){ return d.kind === 'installment' && d.name === acc.name && d.balance != null && d.balance !== '' && monthKey2(d.month) > row.month; });
  if(laterBank) payDateHintDismiss();
  else if(acc.payMode === 'auto') payDateHintApply();
  renderInstallmentLinkHint();
  saveExpenseDraft();
  payStackReturn = { cloudId: acc.cloudId || '', name: acc.name, month: row.month, label: ochStackDate(row.date, kyivTodayISO()), fromPayments: fromPayments };
}
// Після успішного збереження: та сама ОЧ (за id), прив'язку не змінено, ОЧ не закрита цим платежем
function payStackGoBack(back, rec){
  const same = back.cloudId && rec.linkedInstallmentId ? rec.linkedInstallmentId === back.cloudId : rec.linkedInstallment === back.name;
  if(same) payStackReopen(back, rec);
}
// Rev 2.32.824: тост за фактом — куди чек справді ліг: повний внесок або частина
function payStackDoneText(back, rec){
  const acc = rec ? installmentAccounts.find(function(a){ return a && !a.deletedAt && (back.cloudId ? a.cloudId === back.cloudId : a.name === back.name); }) : null;
  const al = acc ? ochAllocFor(acc) : null;
  const r = al ? al.rows.find(function(x){ return x.ids.indexOf(rec.id) !== -1; }) : null;
  if(!r) return back.label + ' внесено';
  if(r.state === 'paid') return (acc.dueDay ? ochStackDate(ppClampDate(r.month, acc.dueDay), kyivTodayISO()) : back.label) + ' внесено';
  return 'Внесено ' + payFmt(rec.amount) + ' · лишилось ' + payFmt(Math.round(r.due - r.paid));
}
function payStackReopen(back, rec){
  if(back.to === 'payments'){ // Rev 2.32.819
    if(isPaymentsOpen) renderPaymentsScreen(); else openPaymentsScreen(undefined, { restore: true });
    showTextToast(payStackDoneText(back, rec), 'success'); return;
  }
  const i = installmentAccounts.findIndex(function(a){ return a && !a.deletedAt && (back.cloudId ? a.cloudId === back.cloudId : a.name === back.name); });
  if(i === -1 || installmentPaidOffState(installmentAccounts[i], activeExpenses(), activeDebts()).paidOff){ if(back.fromPayments){ openPaymentsScreen(undefined, { restore: true }); showTextToast(payStackDoneText(back, rec), 'success'); } return; }
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
  performSwitchTab('accounting'); switchAccountingTab('installments');
  openInstallmentEditor(i);
  if(back.fromPayments) installmentReturnToPayments = true; // Rev 2.32.833: закриття шторки поверне в «Платежі»
  const el = document.getElementById('idd-stack'); if(el && !motionReduced()) el.classList.add('rise');
  showTextToast(payStackDoneText(back, rec), 'success');
}
// Rev 2.32.818 (OCH-MONO, C, гроші): банк уже списав платіж — підтверджуємо операцію, а не вносимо вручну. Сервер не змінено: лише читання mono_inbox і чинні mono_accept / mono_ignore.
function ochMonoOpDate(op){ const d = op && op.tx_time ? kyivView(op.tx_time) : null; return d && !isNaN(d) ? d.getFullYear() + '-' + ppPad(d.getMonth() + 1) + '-' + ppPad(d.getDate()) : null; }
// Збіг: дата ±3 дні від внеску; запропонована ця ОЧ, або ОЧ не запропоновано, а сума ±1 ₴. Одна операція ↔ один платіж; неоднозначно → збігу немає. Повертає { місяць: операція }.
function ochMonoMatch(missed, ops, acc){
  const out = {}; if(!acc || !acc.cloudId) return out;
  const list = (missed || []).map(function(m){
    return { m: m, ops: (ops || []).filter(function(o){
      const date = o && o.status === 'new' ? ochMonoOpDate(o) : null, sum = o ? monoNetUah(o) : null;
      if(!date || !(sum > 0) || Math.abs(ppDayDiff(m.date, date)) > 3) return false;
      return o.suggested_installment_id ? o.suggested_installment_id === acc.cloudId : Math.abs(sum - m.amount) <= 1;
    }) };
  });
  list.forEach(function(x){
    if(x.ops.length !== 1) return;
    if(list.filter(function(y){ return y.ops.indexOf(x.ops[0]) !== -1; }).length === 1) out[x.m.month] = x.ops[0];
  });
  return out;
}
// Дубль: у межах ±15 днів від дати внеску (найближчої до дати операції) вже є прив'язана витрата цієї ОЧ. Повертає дату цієї витрати або null.
function monoDupFind(op, acc, expenseList){
  const hit = monoDupHit(op, acc, expenseList);
  return hit ? String(hit.date).slice(0, 10) : null;
}
function monoDupHit(op, acc, expenseList){
  const date = ochMonoOpDate(op); if(!acc || !date) return null;
  let due = date;
  if(acc.dueDay){
    const m = date.slice(0, 7);
    due = [ppPrevMonth(m), m, ppNextMonth(m)].map(function(x){ return ppClampDate(x, acc.dueDay); }).sort(function(a, b){ return Math.abs(ppDayDiff(a, date)) - Math.abs(ppDayDiff(b, date)); })[0];
  }
  const hit = (expenseList || []).filter(function(e){ return e && !e.deletedAt && e.date && ochExpenseIsMine(e, { accountId: acc.cloudId || null, accountName: acc.name }) && Math.abs(ppDayDiff(due, String(e.date).slice(0, 10))) <= 15; })
    .sort(function(a, b){ return Math.abs(ppDayDiff(due, a.date)) - Math.abs(ppDayDiff(due, b.date)); })[0];
  return hit || null;
}
let ochMonoOps = [], ochMonoBack = null; // ochMonoBack: { opId, cloudId, name, label } — після «Додати» повернути в ту саму ОЧ
function monoRowById(id){ return monoInbox.rows.concat(monoInbox.autoRows || [], typeof ochMonoOps !== 'undefined' ? ochMonoOps : []).filter(function(r){ return safeId(r.id) === id; })[0]; }
// Операції «Щомісячний платіж…» зі статусом new, окремо від «Вхідних» (там лише 200 найновіших). Шторка на запит не чекає; збій чи офлайн — звичайне «Внести».
async function ochMonoLoad(forPayments){
  if(!forPayments) ochMonoOps = [];
  if(!monoReady() || (!forPayments && document.getElementById('idd-stack').classList.contains('hidden'))) return;
  try{
    if(!monoState.connection && !monoState.connectionKnown) await monoLoadConnection();
    if(!monoState.connection) return;
    const r = await getSupabaseClient().from('mono_inbox').select(MONO_COLS).eq('status', 'new').ilike('description', 'Щомісячний платіж%').order('tx_time', { ascending: false }).limit(50);
    if(r.error || !r.data) return;
    ochMonoOps = r.data;
    if(forPayments){ if(isPaymentsOpen) renderPaymentsScreen(); return; }
    const acc = installmentAccounts[iddCurrentIdx()];
    if(acc && document.getElementById('installment-drawer').classList.contains('open')) iddMonthRender(acc);
  }catch(e){ recErr('och-mono', e); }
}
// Rev 2.32.832 (LIVE-DATA 3, C, гроші): «Підтвердити» бере найсвіжіший рядок операції; без зв'язку — той, що вже є. null — операції вже немає.
// Rev 2.32.835 (MONO-WAIT, C): чекаємо не довше 2,5 с, далі — наявний рядок; пізню відповідь ігноруємо. Подвоєння не буде: mono_accept відмовляє вже доданій операції (23505). Відкат: git revert.
const MONO_FRESH_WAIT_MS = 2500;
async function ochMonoFresh(op){
  let timer = null;
  try{
    const ask = getSupabaseClient().from('mono_inbox').select(MONO_COLS).eq('id', op.id).limit(1);
    const r = await Promise.race([ask, new Promise(function(done){ timer = setTimeout(function(){ done(null); }, MONO_FRESH_WAIT_MS); })]);
    return !r || r.error || !r.data ? op : (r.data[0] || null);
  }catch(e){ return op; }
  finally{ clearTimeout(timer); }
}
// Прийнята чи пропущена операція зникає зі стосу одразу, не чекаючи наступного завантаження
function ochMonoDrop(id){ ochMonoOps = ochMonoOps.filter(function(o){ return o.id !== id; }); }
let ochMonoAsking = false;
// «Підтвердити»: картка операції з уже вибраною ОЧ і категорією
async function ochMonoConfirm(acc, month, op, to){
  // Rev 2.32.832: незбережені правки шторки — чинне питання «Скасувати зміни?»; пізня відповідь після закриття екрана нічого не перемикає
  const drawerOpen = function(){ return document.getElementById('installment-drawer').classList.contains('open'); };
  if(to !== 'payments' && sheetIsDirty('installment-drawer')){ showSheetDiscardConfirm('installment-drawer', 'mono-confirm', function(){ ochMonoConfirm(acc, month, op, to); }); return; }
  if(ochMonoAsking) return;
  const fromDrawer = drawerOpen(), fromPayments = isPaymentsOpen, tab = lastActiveTab;
  ochMonoAsking = true;
  // Rev 2.32.835: доки чекаємо банк, «Підтвердити» неактивна
  const btns = Array.from(document.querySelectorAll('#idd-stack .ids-pay, .pl-wait-btn')).filter(function(b){ return !b.disabled && b.textContent === 'Підтвердити'; });
  btns.forEach(function(b){ b.disabled = true; });
  let fresh; try{ fresh = await ochMonoFresh(op); } finally{ ochMonoAsking = false; btns.forEach(function(b){ b.disabled = false; }); }
  if((fromDrawer && (!drawerOpen() || installmentAccounts[iddCurrentIdx()] !== acc)) || (fromPayments && !isPaymentsOpen) || tab !== lastActiveTab) return;
  if(!fromDrawer && to !== 'payments' && drawerOpen()) return; // відкрили іншу шторку, доки чекали
  if(to !== 'payments' && sheetIsDirty('installment-drawer')){ showSheetDiscardConfirm('installment-drawer', 'mono-confirm', function(){ ochMonoConfirm(acc, month, op, to); }); return; } // правка, зроблена під час очікування
  if(!fresh || fresh.status !== 'new'){
    ochMonoDrop(op.id); showTextToast('Цю операцію вже розглянуто', 'warning');
    if(fromDrawer) iddMonthRender(acc); else if(fromPayments) renderPaymentsScreen();
    return;
  }
  op = fresh;
  [ochMonoOps, monoInbox.rows].forEach(function(list){ const i = list.findIndex(function(o){ return o.id === op.id; }); if(i !== -1) list[i] = op; });
  if(!ochMonoOps.some(function(o){ return o.id === op.id; })) ochMonoOps.push(op);
  const cat = op.suggested_category ? null : ochPayCategoryFor(acc, expenses, CATEGORIES, SUBCATEGORIES);
  if(cat){ op.suggested_category = cat.cat; op.suggested_subcategory = cat.sub || ''; }
  monoInbox.instPick[op.id] = acc.cloudId;
  const backToPayments = to !== 'payments' && installmentReturnToPayments; // Rev 2.32.833
  if(to !== 'payments'){ installmentReturnToPayments = false; closeInstallmentEditor(); }
  openMonoDetail(safeId(op.id));
  const row = ochMissed(acc, ochAllocFor(acc), kyivTodayISO()).find(function(x){ return x.month === month; });
  ochMonoBack = { to: to || null, fromPayments: backToPayments, opId: op.id, cloudId: acc.cloudId, name: acc.name, label: ochStackDate(row ? row.date : ochMonoOpDate(op), kyivTodayISO()) };
}
// Питання перед mono_accept з ОЧ, коли цей платіж схожий на вже внесений. true — питання показано, приймати не треба.
let MONO_DUP_OK = null;
function monoDupAsk(row, instId, addAnyway, afterIgnore){
  if(typeof MONO_DUP_OK !== 'undefined' && MONO_DUP_OK === row.id){ MONO_DUP_OK = null; return false; }
  const hit = monoDupHit(row, monoInstById(installmentAccounts, instId), activeExpenses());
  if(!hit) return false;
  const date = String(hit.date).slice(0, 10), seen = { id: hit.id, date: hit.date, amount: hit.amount };
  showConfirmModal('Цей платіж уже внесено ' + ochStackDate(date, kyivTodayISO()) + '. Це він?', async function(){
    // Rev 2.32.832: поки вікно було відкрите, витрату могли змінити чи видалити — тоді операцію не пропускаємо
    const now = monoDupHit(monoRowById(safeId(row.id)) || row, monoInstById(installmentAccounts, instId), activeExpenses());
    if(!now || now.id !== seen.id || now.date !== seen.date || now.amount !== seen.amount){ showTextToast('Витрату змінено, перевірте ще раз', 'warning'); return; }
    if(await monoIgnoreRow(safeId(row.id)) && afterIgnore) afterIgnore(); }, 'Це він', 'primary');
  const other = document.getElementById('app-modal-cancel-btn'); if(other) other.textContent = 'Додати ще один';
  appModalCancelAction = function(){
    if(instId && !installmentAccounts.some(function(a){ return a && !a.deletedAt && a.cloudId === instId; })){ showTextToast('ОЧ видалено. Витрату не додано', 'warning'); return; } // Rev 2.32.832: без прив'язки не додаємо
    MONO_DUP_OK = row.id; addAnyway(); MONO_DUP_OK = null; }; // дозвіл діє лише на цей виклик: ранній вихід не лишає його «на потім»
  return true;
}
// Rev 2.32.820 (OCH-CLOSED, C): ОЧ без боргу (поріг PAIDOFF_THRESHOLD) не показується з місяця після останнього платежу. Лише обчислення: ні сервер, ні hiddenFrom не чіпаються,
// тож видалений чи змінений платіж повертає її сам. Стан рахується раз за малювання (кеш до кінця поточного завдання; список ОЧ і «Облік» скидають його перед собою).
let ochClosedCache = null;
function ochClosedReset(){ ochClosedCache = null; }
function ochStateOf(acc){
  if(!ochClosedCache){ ochClosedCache = new Map(); if(typeof queueMicrotask === 'function') queueMicrotask(ochClosedReset); }
  let st = ochClosedCache.get(acc);
  if(!st){ st = ochCloseState(acc, installmentAccounts, activeExpenses(), activeDebts()); ochClosedCache.set(acc, st); }
  return st;
}
// Сама ховається лише ОЧ, чий розрахований залишок не більший за поріг: запис боргу «погашено» при залишку за ланцюжком понад 10 ₴ лишає її в списку (рев'ю).
function ochIsClosed(st){ return !!st && !!st.paidOff && !(st.balance > PAIDOFF_THRESHOLD); }
// Дві ОЧ з однаковою назвою: платежі й записи без id не можна віднести до жодної, тож для закриття вони не рахуються (інакше нова ОЧ ховалась би чужими платежами)
function ochCloseState(acc, accounts, expensesList, debtList){
  const dup = (accounts || []).some(function(a){ return a && a !== acc && !a.deletedAt && a.name === acc.name; });
  return installmentPaidOffState(acc, dup ? (expensesList || []).filter(function(e){ return e && e.linkedInstallmentId; }) : expensesList, dup ? (debtList || []).filter(function(d){ return d && d.accountId; }) : debtList);
}
function ochClosedFrom(acc){
  if(!acc || typeof activeExpenses !== 'function' || typeof activeDebts !== 'function') return null;
  const st = ochStateOf(acc);
  return ochIsClosed(st) ? st.hideFrom : null;
}
// Склад «Закритих ОЧ»: без боргу й або вже настав місяць після останнього платежу (upTo), або приховані раніше вручну
function ochClosedModel(accounts, stateOf, hiddenNow, expensesList, upTo){
  return (accounts || []).reduce(function(out, acc){
    if(!acc || acc.deletedAt) return out;
    const st = stateOf(acc);
    if(!ochIsClosed(st) || !(st.hideFrom <= upTo || hiddenNow(acc))) return out;
    const dup = accounts.some(function(a){ return a && a !== acc && !a.deletedAt && a.name === acc.name; }); // Rev 2.32.831: серед однойменних рахуються лише платежі з id
    const paid = (expensesList || []).filter(function(e){ return e && !e.deletedAt && (!dup || e.linkedInstallmentId) && ochExpenseIsMine(e, { accountId: acc.cloudId || null, accountName: acc.name }); }).length;
    out.push({ name: acc.name, cloudId: acc.cloudId || null, key: acc.cloudId || acc.clientId || acc.name, amount: acc.initialAmount, term: acc.termMonths, paid: paid, closed: st.lastPayMonth });
    return out;
  }, []).sort(function(a, b){ return String(b.closed).localeCompare(String(a.closed)) || a.name.localeCompare(b.name); });
}
function ochClosedList(){
  const cur = kyivTodayISO().slice(0, 7), sel = typeof selectedMonth === 'string' && selectedMonth > cur ? selectedMonth : cur;
  return ochClosedModel(installmentAccounts, ochStateOf, function(a){ const e = hiddenEntryFor(a.name, 'installment'); return !!e && !e.deletedAt; }, activeExpenses(), sel);
}
let isClosedOchOpen = false, ochClosedOpenKey = null;
function ochClosedSync(){
  ochClosedReset();
  const link = document.getElementById('och-closed-link'); if(!link) return;
  const list = ochClosedList();
  link.classList.toggle('hidden', !list.length);
  if(isClosedOchOpen) renderClosedOchScreen(list);
}
function renderClosedOchScreen(list){
  const box = document.getElementById('och-closed-list'); if(!box) return;
  const items = list || ochClosedList();
  if(!items.length){ box.innerHTML = '<div class="mono-note">Закритих ОЧ немає</div>'; return; }
  box.innerHTML = '<div class="struct-group">' + items.map(function(x, i){
    const open = ochClosedOpenKey === x.key;
    const when = x.closed ? 'Закрито в ' + PAY_MONTHS_LOC[+x.closed.slice(5, 7) - 1] + ' ' + x.closed.slice(0, 4) : 'Закрито';
    return '<div class="ochc-item"><button type="button" class="ochc-row" aria-expanded="' + open + '" data-k="' + escapeAttr(x.key) + '" onclick="toggleClosedOch(this.dataset.k)"><span class="ochc-main"><span class="ochc-t">' + escapeHtml(stripLeadingEmoji(x.name)) + '</span><span class="ochc-sub">' + escapeHtml(when) + '</span></span><span class="ochc-sum mono">' + escapeHtml(x.amount > 0 ? payFmt(x.amount) : '—') + '</span></button>'
      + (open ? '<div class="ochc-more"><div class="ochc-line"><span>Термін</span><span>' + escapeHtml(x.term > 0 ? x.term + ' ' + pluralUa(x.term, ['місяць', 'місяці', 'місяців']) : '—') + '</span></div><div class="ochc-line"><span>Внесено платежів</span><span>' + x.paid + '</span></div><button type="button" class="ochc-purge" data-k="' + escapeAttr(x.key) + '" onclick="purgeClosedOch(this.dataset.k)">Видалити назавжди</button></div>' : '') + '</div>';
  }).join('') + '</div>';
}
function toggleClosedOch(key){
  const x = ochClosedList().find(function(c){ return c.key === key; }); if(!x) return;
  ochClosedOpenKey = ochClosedOpenKey === x.key ? null : x.key;
  renderClosedOchScreen();
}
function openClosedOchScreen(){
  const screen = document.getElementById('och-closed-screen'); if(!screen) return;
  isClosedOchOpen = true; ochClosedOpenKey = null;
  lastFocusedBeforeDialog = document.activeElement;
  renderClosedOchScreen();
  screen.classList.remove('hidden'); screen.removeAttribute('inert'); screen.scrollTop = 0;
  lockBackgroundScroll();
}
function closeClosedOchScreen(){
  if(!isClosedOchOpen) return;
  isClosedOchOpen = false;
  const screen = document.getElementById('och-closed-screen');
  if(screen){ screen.classList.add('hidden'); screen.setAttribute('inert', ''); }
  unlockBackgroundScroll();
  restoreFocus();
}
// Чинне підтвердження й чинне видалення рахунку (runTrashPurge → runAccountPurge): витрати лишаються, відв'язуються від ОЧ
function purgeClosedOch(key){
  const x = ochClosedList().find(function(c){ return c.key === key; }); if(!x) return;
  if(isTrashOffline()){ showTextToast('Не вдалося видалити назавжди: ' + purgeBlockedReason({ offline: true, type: 'installment' }), 'error'); return; }
  const item = { type: 'installment', key: 'installment:' + x.name, title: x.name, accountId: x.cloudId, fromClosed: true, purgeRef: purgeRefOf('installment', x.cloudId, x.name) };
  item.purgePlan = purgeAccountPlan({ kind: 'installment', name: x.name, cloudId: x.cloudId }, trashStateNow());
  showPurgeConfirm(item, function(){ runTrashPurge(item).then(function(){ ochClosedSync(); }); });
}
// Найстаріший незакритий внесок розподілу: { amount, partOf, month, date } або null (немає графіка / усе сплачено).
// Rev 2.32.824 (OCH-SAFE 2, C, гроші): ОДНА ціль оплати — внесок, куди ochAllocate покладе чек із ЦІЄЮ датою, і його залишок, не більший за справжній залишок боргу.
// Раніше форма брала перший незакритий рядок, а «Автоматично» зараховує за датою (±5 днів): обіцяли один місяць і суму, закривався інший. Розподіл не змінено. Відкат: git revert.
function ochCapAmount(amount, debt){ return debt === null || debt === undefined || isNaN(debt) ? amount : Math.min(amount, Math.max(0, Math.round(debt))); }
function ochTarget(acc, date, excludeId){
  if(typeof ochAllocFor !== 'function' || !acc) return null;
  const base = ochAllocFor(acc, null, excludeId); if(!base || base.closed) return null;
  const open = base.rows.find(function(r){ return r.state !== 'paid'; }); if(!open) return null;
  const w = ochAllocFor(acc, { amount: 1, date: date }, excludeId);
  const hit = w && w.rows.find(function(r){ return r.ids.indexOf('__new') !== -1; });
  const same = hit ? base.byMonth[hit.month] : null;
  const row = same && same.state !== 'paid' ? same : open;
  const d = ochRowDue(row); if(!d) return null;
  const amount = ochCapAmount(d.amount, base.debt);
  return amount > 0 ? { row: row, k: row.k, month: row.month, amount: amount, partOf: d.partOf, date: acc.dueDay ? ppClampDate(row.month, acc.dueDay) : null } : null;
}
// «Платежі»: відкриті внески однієї ОЧ разом не більші за залишок боргу (найстаріші — першими); порожні не показуються
function ochCapList(result, marks, debt){
  const lists = ['items', 'later', 'unconfirmed'], mine = [];
  lists.forEach(function(n){ result[n].slice(marks[n]).forEach(function(x){ mine.push(x); }); });
  let left = Math.max(0, Math.round(debt));
  const drop = [];
  mine.slice().sort(function(a, b){ return a.date.localeCompare(b.date); }).forEach(function(x){
    if(x.amount === null || x.amount === undefined) return;
    const a = Math.min(x.amount, left); left -= a;
    if(a > 0) x.amount = a; else drop.push(x);
  });
  lists.forEach(function(n){ result[n] = result[n].filter(function(x){ return drop.indexOf(x) === -1; }); });
}
// Дату змінили — незмінена підставлена сума переходить на внесок, який тепер закриє чек
function ochRetarget(){
  const a = ochAmountAutoGet(); if(!a || confirmedInstallmentLinkIdx === -1) return;
  const acc = installmentAccounts[confirmedInstallmentLinkIdx], date = document.getElementById('f-date').value;
  if(!acc || !date || a.key !== (acc.cloudId || acc.name)) return;
  // Rev 2.32.839 (RETRY-KEEP, №10): є незавершена спроба — суму вже відправленого платежу застосунок сам не міняє (інший телефон міг зменшити залишок); про залишок питає addExpense.
  // Позначку «підставлена» не скидаємо — за нею це питання й ставиться. Замінює 2.32.836 (там рахували без свого чека). Відкат: git revert.
  if(typeof ADD_ATTEMPT !== 'undefined' && ADD_ATTEMPT.id) return;
  const tg = ochTarget(acc, date); if(!tg || tg.amount === a.v) return;
  document.getElementById('f-amount').value = formatThousands(tg.amount);
  ochAmountAutoSet(tg.amount, acc);
}
function ochNextDueOf(alloc, inst){
  const row = alloc && alloc.rows ? alloc.rows.find(function(r){ return r.state !== 'paid'; }) : null;
  const d = ochRowDue(row);
  if(!d) return null;
  return { amount: d.amount, partOf: d.partOf, month: row.month, date: inst && inst.dueDay ? ppClampDate(row.month, inst.dueDay) : null };
}
// Rev 2.32.803 (OCH-PAID, C): сплачений внесок не пропонуємо вдруге. Раніше «усе сплачено» давало суму з поля шторки чи типовий платіж, а «Внести» за сплачений місяць — стару item.amount,
// і після оплати з іншого телефона виходив подвійний внесок. Повертає текст відмови або null. ОЧ без графіка (rows порожні) — чинний запасний варіант. Формули розподілу не змінено.
function ochPayBlock(acc, month){
  const al = typeof ochAllocFor === 'function' ? ochAllocFor(acc) : null;
  if(!al) return null;
  const st = typeof installmentPaidOffState === 'function' && typeof activeExpenses === 'function' ? installmentPaidOffState(acc, activeExpenses(), activeDebts()) : null; // Rev 2.32.824: і дострокове погашення одним чеком
  if(al.closed || (st && st.paidOff && !(st.balance > PAIDOFF_THRESHOLD)) || (al.rows.length && al.rows.every(function(r){ return r.state === 'paid'; }))) return 'Цю ОЧ уже сплачено';
  const row = month ? al.byMonth[month] : null;
  return row && row.state === 'paid' ? 'Цей внесок уже сплачено' : null;
}
// Rev 2.32.660 (RETEST-A п.8, C): місяці, у яких за графіком ОЧ є ще не сплачений (або частково сплачений) внесок, не пізніше сьогоднішнього місяця. Перемикач місяців «Обліку» (dataMonthKeys) раніше знав лише місяці з витратами, доходами й боргами; запланований, але не сплачений внесок за листопад був у «Платежах», а в «Обліку» листопада не було. Тест 645 брав сплачений платіж (його витрата вже давала місяць).
// Rev 2.32.715 (UI-SMALL П1+П6, C): ПЕРШИЙ МІСЯЦЬ ГРАФІКА ОЧ — однаковий на всіх пристроях, лише з синхронізованих даних (локальний firstMonth не синхронізується):
// 1) є запис «Залишок за банком» пізніше за місяць першого внеску, а платежів до нього немає → місяць цього залишку (якір);
// 2) інакше → місяць startDate, +1 для «Наступного місяця»; 3) без startDate → локальний firstMonth, як раніше. Формули розподілу не змінено.
function ochStartMonth(acc){ // місяць початку ОЧ (для ланцюжка залишків, без +1)
  if(!acc) return null;
  const m = /^(\d{4}-\d{2})/.exec(String(acc.startDate || ''));
  return m ? m[1] : (acc.firstMonth ? String(acc.firstMonth).slice(0, 7) : null);
}
function ochFirstMonth(acc){ // місяць першого внеску
  const m = ochStartMonth(acc);
  return m && acc.startDate && acc.firstPayment === 'next_month' ? ppNextMonth(m) : m;
}
function ochGraphStart(acc, recs, payMonths){ // recs — записи боргу цієї ОЧ, payMonths — місяці прив'язаних оплат
  const first = ochFirstMonth(acc);
  if(!acc || !acc.startDate || !first) return first;
  let anchor = null;
  (recs || []).forEach(function(d){ if(d && !d.deletedAt && d.month && d.balance != null && d.balance !== ''){ const m = String(d.month).slice(0, 7); if(anchor === null || m < anchor) anchor = m; } });
  if(anchor === null || anchor <= first) return first;
  return (payMonths || []).some(function(m){ return m < anchor; }) ? first : anchor;
}
// Перший місяць ланцюжка ЗАЛИШКІВ: як до 2.32.715 (локальний firstMonth), крім графіка з якоря — тоді місяці до «Залишку за банком» лишаються «немає даних» (залишки без запису не вигадуємо).
function ochChainStart(acc, recs, payMonths){
  if(!acc) return null;
  return ochGraphStart(acc, recs, payMonths) === ochFirstMonth(acc) ? (acc.firstMonth || null) : null;
}
function ochScheduleMonthKeys(){
  const out = new Set();
  try{
    const todayKey = monthKey(localDateISO());
    (installmentAccounts || []).forEach(function(inst){
      if(!inst || inst.deletedAt) return;
      const alloc = ochAllocate(inst, debts.filter(function(d){ return d && !d.deletedAt && d.kind === 'installment' && d.name === inst.name; }), activeExpenses());
      if(!alloc || !alloc.rows) return;
      alloc.rows.forEach(function(r){ if(r.month && r.month <= todayKey && r.state !== 'paid' && r.due > 0) out.add(r.month); });
    });
  }catch(e){}
  return Array.from(out);
}
// Rev 2.32.602 (OCH-START-WARN, C): що опиниться ПОЗА графіком, якщо початок ОЧ перенести на newStart (YYYY-MM-DD): прив'язані платежі й записи залишку раніше нового початкового місяця. Лише рахує; дані не змінює (вони лишаються в Журналі й базі, але до статусів ОЧ не входять).
function ochStartShiftImpact(acc, newStart, expenseList, debtList){
  const nm = String(newStart || '').slice(0, 7), out = { payments: 0, paymentsSum: 0, records: 0 };
  if(!acc || !/^\d{4}-\d{2}$/.test(nm)) return out;
  const q = { accountId: acc.cloudId || null, accountName: acc.name };
  (expenseList || []).forEach(function(x){ if(x && !x.deletedAt && x.date && String(x.date).slice(0, 7) < nm && ochExpenseIsMine(x, q)){ out.payments++; out.paymentsSum += Number(x.amount) || 0; } });
  (debtList || []).forEach(function(d){ if(d && !d.deletedAt && d.kind === 'installment' && d.month && String(d.month).slice(0, 7) < nm && (acc.cloudId && d.accountId ? d.accountId === acc.cloudId : d.name === acc.name)) out.records++; });
  return out;
}
function ochExpenseIsMine(e, q){
  if(!e || e.deletedAt) return false;
  if(e.linkedInstallmentId) return q.accountId != null && e.linkedInstallmentId === q.accountId;
  return !!e.linkedInstallment && e.linkedInstallment === q.accountName;
}
function ochPaidForMonth(list, q){
  let sum = 0, count = 0, last = null;
  (list || []).forEach(function(e){
    if(!e || !e.date || (q.month && String(e.date).slice(0, 7) !== q.month)) return;
    if(q.excludeId != null && e.id === q.excludeId) return;
    if(!ochExpenseIsMine(e, q)) return;
    sum += Number(e.amount) || 0; count++;
    if(!last || String(e.date) > String(last.date)) last = { date: e.date, amount: Math.round(Number(e.amount) || 0) };
  });
  return { sum: sum, count: count, last: last };
}
function payFindPaid(list, q){
  let best = null;
  (list || []).forEach(function(e){
    if(!e || e.deletedAt || !e.date || String(e.date).slice(0, 7) !== q.month) return;
    if(q.excludeId != null && e.id === q.excludeId) return;
    if(!ochExpenseIsMine(e, q)) return; // Rev 2.32.596: спільний предикат
    if(!best || String(e.date) > String(best.date)) best = { date: e.date, amount: Math.round(Number(e.amount) || 0) };
  });
  return best;
}
// Схожа витрата в місяці платежу: без прив'язки до ОЧ, не видалена; лише назва витрати містить назву ОЧ (без емодзі, ≥ 3 символи). Rev 2.32.451 (BUG-OCH-PAID): збіг за сумою прибрано — будь-яка покупка на ту саму суму не стосується ОЧ.
function payFindSimilar(list, q){
  const label = String(q.label || '').toLowerCase().trim();
  let best = null;
  (list || []).forEach(function(e){
    if(!e || e.deletedAt || e.linkedInstallment || e.linkedInstallmentId || !e.date || String(e.date).slice(0, 7) !== q.month) return;
    if(q.excludeId != null && e.id === q.excludeId) return;
    const nm = String(e.name || '').toLowerCase();
    if(!(label.length >= 3 && nm.indexOf(label) >= 0)) return;
    if(!best || String(e.date) > String(best.date)) best = { date: e.date, amount: Math.round(Number(e.amount) || 0) };
  });
  return best;
}
// ===== Rev 2.32.449 (OCH-LINK-TOKEN): рядок прив'язки ОЧ у формі витрат — чиста логіка тексту (рендер і вимірювання в index.html) =====
// Рішення власника (30.11): рядок однорядковий, без обрізань і скорочень слів; назва ОЧ не повторюється, якщо збігається з назвою витрати; місяць не повторюється, якщо збігається з місяцем дати витрати.
function ochNameNorm(n){ return String(n == null ? '' : n).replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase().replace(/\s+/g, ' '); }
// Що показувати: назву ОЧ (інша, ніж у витрати, або є ОЧ з тією самою назвою) і місяць (інший, ніж у дати витрати)
function ochLinkShow(accName, expenseName, payMonth, expenseMonth, duplicate){
  const same = ochNameNorm(accName) !== '' && ochNameNorm(accName) === ochNameNorm(expenseName);
  return { showName: !same || !!duplicate, showMonth: !!payMonth && !!expenseMonth && payMonth !== expenseMonth };
}
// Інша не прихована ОЧ з тією самою назвою (accountNameKey передається функцією); visible(acc) — чи ОЧ не прихована для місяця витрати
function ochLinkHasDuplicate(list, idx, keyFn, visible){
  const me = (list || [])[idx]; if(!me) return false;
  const k = keyFn(me.name); if(!k) return false;
  return list.some(function(a, i){ return i !== idx && a && !a.deletedAt && (!visible || visible(a)) && keyFn(a.name) === k; });
}
// Сходинки тексту (перша, що вміщується в один рядок; місяць повністю): m = { name, showName, startGen (місяць старту в родовому, лише для однакових назв), k, n, monthNom (місяць платежу «за …» в називному, або null) }
// Повертає { singles: [...], two: [рядок1, рядок2] | null } — two лише коли показується назва ОЧ
function ochLinkLadder(m){
  const nameParts = m.showName ? [m.name].concat(m.startGen ? ['з ' + m.startGen] : []) : [];
  const withName = nameParts.length > 0;
  let fullMain, shortMain;
  if(m.k > 0 && m.n > 0){
    if(m.k === m.n){ fullMain = 'Останній платіж · ' + m.n + ' з ' + m.n; shortMain = 'Останній платіж'; }
    else{ fullMain = 'Платіж ' + m.k + ' з ' + m.n; shortMain = m.k + ' з ' + m.n; }
  }else{ fullMain = shortMain = 'Прив\'язано до ОЧ'; }
  const low = function(x){ return withName ? x.charAt(0).toLowerCase() + x.slice(1) : x; };
  const tail = m.monthNom ? [(m.closes ? 'закриє внесок за ' : 'за ') + m.monthNom] : []; // Rev 2.32.598 (OCH-ALLOC): рядок показує, який внесок закриє оплата
  const mk = function(main){ return nameParts.concat([low(main)], tail).join(' · '); };
  const singles = [];
  [fullMain, shortMain].forEach(function(x){ const t = mk(x); if(singles.indexOf(t) === -1) singles.push(t); });
  if(m.closes && m.monthNom){ const mk2 = function(main){ return nameParts.concat([low(main)], ['за ' + m.monthNom]).join(' · '); }; [shortMain].forEach(function(x){ const t = mk2(x); if(singles.indexOf(t) === -1) singles.push(t); }); const t3 = mk(shortMain).replace(/закриє внесок за /, ''); if(singles.indexOf(t3) === -1) singles.push(t3); const t4 = nameParts.concat([low(shortMain)]).join(' · '); if(singles.indexOf(t4) === -1) singles.push(t4); } // Rev 2.32.598: вужчі запасні підписи для 320 pt
  const two = withName ? [nameParts.join(' · '), [fullMain].concat(tail).join(' · ')] : null;
  return { singles: singles, two: two };
}
// Бурштиновий рядок «уже внесено» (лише за прив'язаною до цієї ОЧ витратою): «За листопад уже внесено 3 103 ₴ (28 лис)». Rev 2.32.451 (BUG-OCH-PAID): дата платежу в дужках
function ochLinkPaidText(monthNom, amountText, dateISO){
  return 'За ' + monthNom + ' уже внесено' + (amountText ? ' ' + amountText : '') + (amountText && dateISO ? ' (' + payDateShort(dateISO) + ')' : '');
}
function ochLinkSimilarLadder(monthNom, amountText, dateISO){
  const base = 'За ' + monthNom + ' уже внесено';
  const singles = [];
  if(amountText){ if(dateISO) singles.push(ochLinkPaidText(monthNom, amountText, dateISO)); singles.push(base + ' ' + amountText); }
  singles.push(base);
  return { singles: singles, two: null };
}
// Нейтральний рядок: «Схожа витрата вже є: 15 лис · 777 ₴» (назва витрати містить назву ОЧ, до ОЧ не прив'язана)
function ochLinkNearText(dateISO, amountText){ return 'Схожа витрата вже є: ' + payDateShort(dateISO) + ' · ' + amountText; }
// Пропозиція прив'язати (нейтральна): сходинки з назвою (з розрізнювачем для однакових назв)
function ochLinkSuggestLadder(label){ return { singles: ['Схоже на ОЧ ' + label, 'Це ОЧ ' + label + '?'], two: ['Схоже на ОЧ ' + label] }; }
// Підстановка в наявну вкладку «Витрати» (після підтвердження чернетки, якщо вона є)
// Rev 2.32.671 (OCH-POLISH П7, C): підказка «За графіком: 17 лис» з іконкою під полем дати форми «Внести». Дата за замовчуванням — сьогодні (розподіл оплати від дати не залежить, лише місяць витрати в обліку); якщо внесок за графіком минув і ≠ сьогодні, кнопка ставить цю дату. Лише кнопка, нових полів вводу немає. Ховається після натискання, ручної зміни дати, збереження чи очищення форми.
let payDateHint = null; // { date: дата за графіком, base: значення поля дати на момент показу }
function paySetDateHint(scheduleISO){
  const input = document.getElementById('f-date'), today = kyivTodayISO();
  payDateHint = (scheduleISO && input && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduleISO)) && scheduleISO < today && input.value === today) ? { date: scheduleISO, base: input.value } : null;
  renderPayDateHint();
}
function renderPayDateHint(){
  const b = document.getElementById('pay-date-hint'), input = document.getElementById('f-date');
  if(!b) return;
  const show = !!(payDateHint && input && input.value === payDateHint.base && payDateHint.date !== payDateHint.base);
  b.hidden = !show;
  // Rev 2.32.686 (DATA-EDGE-2 П7): символ «↺» на iOS схожий на стрілку вгору; замість нього вбудована SVG «вигнута стрілка назад» (як SF Symbol arrow.uturn.backward), колір currentColor; текст у окремому span (textContent кнопки — «За графіком: 3 лис»).
  if(show){
    b.textContent = '';
    const ic = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ic.setAttribute('class', 'pay-hint-ic'); ic.setAttribute('viewBox', '0 0 24 24'); ic.setAttribute('fill', 'none'); ic.setAttribute('stroke', 'currentColor'); ic.setAttribute('stroke-width', '2'); ic.setAttribute('stroke-linecap', 'round'); ic.setAttribute('stroke-linejoin', 'round'); ic.setAttribute('aria-hidden', 'true');
    ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'].forEach(function(d){ const pa = document.createElementNS('http://www.w3.org/2000/svg', 'path'); pa.setAttribute('d', d); ic.appendChild(pa); });
    const tx = document.createElement('span'); tx.textContent = 'За графіком: ' + payDateShort(payDateHint.date);
    b.appendChild(ic); b.appendChild(tx);
  }
}
function payDateHintApply(){
  if(!payDateHint) return;
  const input = document.getElementById('f-date'); if(!input) return;
  input.value = payDateHint.date; rolloverState.dateManual = true; rolloverState.dateSource = 'schedule'; // Rev 2.32.823 (OCH-SAFE 1): дата за графіком належить лише цьому внеску
  payDateHint = null; renderPayDateHint(); updateDateCaption(); ochRetarget(); saveExpenseDraft(); renderInstallmentLinkHint();
}
function payDateHintDismiss(){ if(payDateHint){ payDateHint = null; renderPayDateHint(); } }
// Rev 2.32.680 (DATA-EDGE-2 П2, C): категорія платежу ОЧ: (1) категорія й підкатегорія останнього платежу цієї ОЧ (за linkedInstallmentId, запасний варіант — назва), (2) активна «🏦 Оплати Частинами», (3) null — поле порожнє. Раніше лише (2) за буквальною назвою: після перейменування категорії лишалась категорія з чернетки «Нова витрата».
function ochPayCategoryFor(acc, expensesList, categoriesList, subcategoriesList){
  const cats = categoriesList || [], activeCat = function(n){ return !!n && cats.some(function(c){ return c && c.active && c.name === n; }); };
  if(acc){
    const mine = (expensesList || []).filter(function(e){ return e && !e.deletedAt && activeCat(e.category) && (acc.cloudId && e.linkedInstallmentId ? e.linkedInstallmentId === acc.cloudId : (!!e.linkedInstallment && e.linkedInstallment === acc.name)); });
    mine.sort(function(a, b){ return String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    if(mine.length){
      const e = mine[0], subOk = !!e.subcategory && (subcategoriesList || []).some(function(s){ return s && !s.deletedAt && s.active !== false && s.name === e.subcategory && s.category === e.category; });
      return { cat: e.category, sub: subOk ? e.subcategory : '', source: 'history' };
    }
  }
  const def = cats.find(function(c){ return c && c.active && c.name === '🏦 Оплати Частинами'; });
  return def ? { cat: def.name, sub: '', source: 'default' } : null;
}
function ochPayApplyCategory(res){
  document.getElementById('cat-fields-wrap').classList.toggle('open', !res); // Rev 2.32.707 (OCH-DRAFT П3, C): категорію не визначено — поле видно
  if(res){ setCategorySelect(res.cat, true); markSubManual(false); setSubcategorySelect(res.sub || ''); }
  else{ setCategorySelect('', false); markSubManual(false); setSubcategorySelect(''); } // категорію з чернетки не лишаємо: порожнє поле, діє вимога заповнити
}
function payApplyPrefill(item, i){
  const today = kyivTodayISO();
  closePaymentsScreen();
  switchTab('vytraty');
  if(typeof ADD_EXPENSE_RETRY !== 'undefined'){ ADD_EXPENSE_RETRY.sig = ''; ADD_EXPENSE_RETRY.id = ''; } // Rev 2.32.825
  resetExpenseForm(); // Rev 2.32.706: від чернетки не лишається нічого (прив'язка, ID незавершеної спроби, категорія)
  document.getElementById('expfielda7').value = stripLeadingEmoji(item.name);
  // Rev 2.32.742 (REG-740 П2): сума — за розподілом на цю мить (внесок міг частково чи повністю оплатити інший телефон)
  const due = typeof ochTarget === 'function' ? ochTarget(installmentAccounts[i], today) : null; // Rev 2.32.824: чек із сьогоднішньою датою
  const amt = payPrefillAmount(due ? due.amount : item.amount);
  document.getElementById('f-amount').value = amt != null ? formatThousands(amt) : '';
  ochAmountAutoSet(amt, installmentAccounts[i]); // Rev 2.32.810 (OCH-LIVE)
  const date = today; // Rev 2.32.598 (OCH-ALLOC): «Внести» ставить сьогодні (дату можна змінити вручну); внесок, який закриє оплата, визначає розподіл
  document.getElementById('f-date').value = date; rolloverState.dateManual = false; rolloverState.dateSource = null; updateDateCaption(); // Rev 2.32.598 (OCH-ALLOC): сьогодні, не «з календаря»; раніше Rev 2.32.591 (DATE-KEEP): дата з «Платежів» — не ручна, після збереження повертається на сьогодні
  const ochCat = ochPayCategoryFor(installmentAccounts[i], expenses, CATEGORIES, SUBCATEGORIES); ochPayApplyCategory(ochCat); // Rev 2.32.589 (CLASSIFY-KEEP): внесок ОЧ не успадковує підкатегорію й ручні прапорці; Rev 2.32.680 (П2): категорія останнього платежу цієї ОЧ попередньої витрати
  rememberInstallmentLink(i); // Rev 2.32.564 (PAY-LINK-ID): прив'язка за самою ОЧ, не за позицією
  pendingInstallmentMatchIndices = [];
  payLinkMonth = item.month || String(item.date || date).slice(0, 7); // Rev 2.32.449 (OCH-LINK-TOKEN): місяць платежу береться з «Платежів»
  renderInstallmentLinkHint();
  document.getElementById('auto-hint').classList.toggle('show', !!ochCat);
  if(ochCat) document.getElementById('auto-hint-text').textContent = ochCat.cat;
  paySetDateHint(item.date); // Rev 2.32.671 (OCH-POLISH П7)
  saveExpenseDraft(); // Rev 2.32.706: підставлене програмно теж переживає перезапуск
  setTimeout(function(){ const el = document.getElementById('f-amount'); if(el){ el.focus(); el.select(); } }, 80);
}
function payInstallmentPrefill(item){
  const i = payAccountIdx(installmentAccounts, item.name, item.accountId); // Rev 2.32.587 (SHEET-ID): за id ОЧ, далі за єдиною назвою (раніше за назвою: після перейменування платіж міг прив'язатись до іншої ОЧ)
  if(i < 0){ showTextToast('ОЧ не знайдено: відкрийте її в «Обліку» й оберіть вручну', 'warning'); return; }
  const pre = ochPayBlock(installmentAccounts[i], item.month); if(pre){ showTextToast(pre, 'warning'); return; } // Rev 2.32.824: сказати до заміни чернетки (і ще раз після «Замінити»)
  payConfirmReplace(function(){ const j = payAccountIdx(installmentAccounts, item.name, item.accountId); if(j < 0){ showTextToast('ОЧ не знайдено: відкрийте її в «Обліку» й оберіть вручну', 'warning'); return; } const no = ochPayBlock(installmentAccounts[j], item.month); if(no){ showTextToast(no, 'warning'); return; } payApplyPrefill(item, j); }); // Rev 2.32.708: позиція — на момент «Замінити» (синхронізація могла зсунути список)
}
// Rev 2.32.706 (OCH-DRAFT П2, C): одне вікно для «Облік → Оплатити» і «Платежі → Внести»; «Скасувати» лишає чернетку й екран без змін
let payAfterSave = null; // Rev 2.32.713: остання дія «Оплатити», що чекає кінця збереження
function payConfirmReplace(apply){
  if(typeof ADD_EXPENSE_INFLIGHT !== 'undefined' && ADD_EXPENSE_INFLIGHT){
    const first = !payAfterSave; payAfterSave = apply;
    if(first) ADD_EXPENSE_INFLIGHT.then(function(){ const next = payAfterSave; payAfterSave = null; if(next) payConfirmReplace(next); });
    return;
  }
  const dirty = payFormDirty((document.getElementById('expfielda7') || {}).value, (document.getElementById('f-amount') || {}).value);
  if(!dirty){ apply(); return; }
  showConfirmModal('Замінити незбережену витрату?', apply, 'Замінити', 'primary');
  const cancelBtn = document.getElementById('app-modal-cancel-btn'); if(cancelBtn) cancelBtn.textContent = 'Скасувати';
}
// «Позначити сплаченим» для картки: min_payment_done = true у записі місяця (витрата не створюється).
// Rev 2.32.573 (PAY-MARK-ID, клас C): запис місяця шукаємо за його id (recId), далі за id картки (accountId); назва — лише для пунктів без жодного id. Баг: шторку платежу відкрито, на іншому пристрої картку перейменовано й додано нову зі старою назвою → пошук за назвою позначав сплаченою нову картку. Запис/картку з id не знайдено — нічого не позначаємо (іншу не підставляємо).
function payCardDebtIdx(list, cards, item){
  const live = function(d){ return d && !d.deletedAt && d.kind === 'card' && monthKey2(d.month) === item.month; };
  if(item.recId){ const i = list.findIndex(function(d){ return d && d.id === item.recId; }); if(i !== -1 && live(list[i])) return i; }
  if(item.accountId){
    const card = (cards || []).find(function(b){ return b && !b.deletedAt && b.cloudId === item.accountId; });
    if(!card) return -1;
    const rec = findAccountMonthDebt(list.filter(live), card, item.month, 'card');
    return rec ? list.indexOf(rec) : -1;
  }
  if(item.recId) return -1;
  return list.findIndex(function(d){ return live(d) && d.name === item.name; });
}
// Rev 2.32.574 (рев'ю): захист від другого натискання, поки перше чекає запису (до SAVE_KEEP_CLOUD_MS): інакше друга спроба знімала б знімок уже з minPaymentDone = true і відкочувала б до нього — «сплачено» без запису
async function markCardMinPaid(item){
  const key = 'markCardMinPaid:' + (item.recId || item.accountId || item.name) + ':' + item.month;
  if(!actionGateEnter(key)) return;
  try{ await markCardMinPaidCore(item); }finally{ actionGateLeave(key, false); }
}
async function markCardMinPaidCore(item){
  const idx = payCardDebtIdx(debts, bankAccounts, item);
  if(idx < 0){ showTextToast('Запис місяця не знайдено', 'error'); return; }
  // Rev 2.32.574 (PAY-MARK-SAVE, клас C): той самий захищений запис, що «Облік» → «Картки» (saveRecordSafely, SAVE-KEEP): позначка не збережена ні на пристрої, ні в хмарі → запис повертається до попереднього стану, шторка лишається відкритою, тост із поясненням, «Позначити сплаченим» можна натиснути знову. Раніше saveDebts() з помилкою лише показував банер, а шторка закривалась із «Позначено сплаченим» і платіж зникав зі списку до перечитування сховища.
  const rec = debts[idx];
  // Rev 2.32.583 (CONFIRM-FRESH): позначаємо ту суму, яку показала шторка. Інший пристрій змінив мінімум (показ 400, тепер 777) або вже позначив — нічого не пишемо, шторка показує актуальне.
  if(rec.minPaymentDone){ closePayAction(); renderAll(); showTextToast('Платіж уже позначено сплаченим', 'warning'); return; }
  if(item.amount !== undefined && (rec.minPayment == null ? null : rec.minPayment) !== (item.amount == null ? null : item.amount)){ // будь-який перехід «значення ↔ порожньо» теж зміна
    item.amount = rec.minPayment == null ? null : rec.minPayment; if(typeof payActionItem !== 'undefined' && payActionItem) openPayAction(item);
    showTextToast(rec.minPayment == null ? 'Мінімальний платіж прибрано. Перевірте й позначте ще раз' : 'Мінімальний платіж змінився: тепер ' + payFmt(rec.minPayment) + '. Перевірте й позначте ще раз', 'warning'); return;
  }
  const keepSnap = saveKeepSnapshot(rec);
  rec.minPaymentDone = true;
  rec.updatedAt = new Date().toISOString();
  if(await saveRecordSafely(saveDebts, pushDebtRecordPilot, rec, debts, keepSnap) === 'none'){
    renderAll();
    showToast({ kind: 'error', title: 'Позначку не збережено', subtitle: 'Не вдалося зберегти ні на цьому пристрої, ні в хмарі. Платіж лишився невнесеним: спробуйте ще раз.' });
    return;
  }
  closePayAction();
  renderAll();
  showToast({ kind: 'success', title: 'Позначено сплаченим' }); // Rev 2.32.449 (TOAST-PAID): без назви (однорядковий тост)
}
function openPaymentInAccounts(item){
  closePaymentsScreen();
  if(item.month && item.month !== selectedMonth && allMonths().includes(item.month)) performMonthChange(item.month);
  performSwitchTab('accounting');
  if(item.kind === 'installment'){
    switchAccountingTab('installments');
    const i = payAccountIdx(installmentAccounts, item.name, item.accountId); // Rev 2.32.587 (SHEET-ID): за id, далі за єдиною назвою
    if(i >= 0) setTimeout(function(){ openInstallmentEditor(i); }, 250);
  }else{
    switchAccountingTab('debts');
    const i = payAccountIdx(bankAccounts, item.name, item.accountId); // Rev 2.32.587 (SHEET-ID)
    if(i >= 0) setTimeout(function(){ openCardDebtEditor(i); }, 250);
  }
}

function typicalMonthlyPayment(name, kind, beforeMonth){
  // Rev #30 (6D.44) — activeDebts(), той самий принцип, що lastKnownBalance().
  const records = activeDebts()
    .filter(d=> d.name===name && d.kind===kind && d.month<beforeMonth && d.monthlyPayment!=null && !isHiddenForMonth(d.name, d.kind, beforeMonth))
    .sort((a,b)=> a.month.localeCompare(b.month)); // хронологічно, щоб тай-брейк природно брав новіший запис
  if(!records.length) return null;
  const counts = {};
  records.forEach(r=>{ counts[r.monthlyPayment] = (counts[r.monthlyPayment]||0) + 1; });
  let best = records[records.length-1].monthlyPayment, bestCount = 0;
  records.forEach(r=>{
    const c = counts[r.monthlyPayment];
    if(c >= bestCount){ bestCount = c; best = r.monthlyPayment; } // >= разом з хронологічним порядком масиву = новіший виграє тай-брейк
  });
  return best;
}
// Сума витрат, явно прив'язаних до ОЧ за місяць (FINANCIAL_RULES §4, модель C, Rev 2.2.2): точніша основа очікуваного залишку, ніж typicalMonthlyPayment. Видалені витрати не рахуються (activeExpenses, 6D.44).
function linkedExpensesSum(installmentName, month){
  const acc = (typeof installmentAccounts !== 'undefined' ? installmentAccounts : []).find(function(a){ return a && !a.deletedAt && a.name === installmentName; }); // Rev 2.32.596 (OCH-PAIDSTATUS): за id ОЧ, запасний варіант назва
  return ochPaidForMonth(activeExpenses(), { month: month, accountId: acc && acc.cloudId ? acc.cloudId : null, accountName: installmentName }).sum;
}

// Текст попередження прямо каже, що очищення локальне й Cloud-копію не чіпає (6D.39); сама clearAllData() без змін.
function clearAllData(){
  showConfirmModal('Очистити дані на цьому пристрої (витрати, доходи, борги, картки/ОЧ)? Це не зачіпає Cloud-копію — якщо синхронізація увімкнена, дані повернуться з Cloud при наступній синхронізації. Локальні незбережені зміни буде втрачено.', async function(){
    expenses = []; incomes = []; debts = [];
    // Повне очищення скидає й банки/ОЧ/приховування до стану першого запуску: інакше лишались «привиди» ОЧ і дублікати при повторному імпорті Excel (Rev 2.3.8).
    bankAccounts = []; // Rev 2.32.136: «як після першого запуску» = порожньо (стандартних карток нема)
    installmentAccounts = [];
    hiddenFrom = {};
    ignoredDivergences = {}; // Rev 2.16.2 — той самий принцип: без боргів ігноровані розбіжності теж втрачають сенс
    // Маркери синхронізації скидаються разом із даними: інакше інкрементальний pull після очищення тягнув лише найновіші рядки (6D.63).
    clearSyncMarkers();
    // Rev 2.32.607 (CLEAR-QUEUE, клас C): очищення локальних даних прибирає й чергу «Повторити», підпис повтору, чернетку форми та незавершене відновлення (хмарна копія лишається): інакше витрата з черги повернулась би після очищення, а чернетка — після запуску
    const hadPendingQueue = ADD_EXPENSE_PENDING.length > 0; // Rev 2.32.677 (DATA-EDGE-1 П5)
    try{ ADD_EXPENSE_PENDING.length = 0; RETRY_PENDING_AGAIN.flag = false; ADD_EXPENSE_RETRY.sig = ''; ADD_EXPENSE_RETRY.id = ''; ADD_EXPENSE_RETRY.at = 0; clearExpenseDraft(); hideDraftHint(); restorePendingClear(); }catch(e){ recErr('clear-queue', e); }
    // Rev 2.32.677 (DATA-EDGE-1 П5, клас C): пам'ять і сховище чистились, а видимі залишки жили до перезапуску: заповнені поля «Нова витрата», стан прив'язки/підказки дати, липкий червоний тост «Повторити» (кнопка вже нічого не повертала б, але вводила в оману). Тепер форма скидається тим самим resetExpenseForm, що після збереження, а тост закривається, якщо він був про чергу. Ризик: очищення стирає й те, що користувач саме набирав у формі, — це очікувано для «Очистити дані».
    try{ resetExpenseForm(); }catch(e){ try{ recErr('clear-form', e); }catch(x){} }
    try{ if(hadPendingQueue && typeof successToastActive !== 'undefined' && successToastActive && successToastActive.__toast && successToastActive.__toast.sticky) closeSuccessToast(successToastActive); }catch(e){ try{ recErr('clear-toast', e); }catch(x){} }
    // Rev #28.D2 — 3 нижче тепер теж routing-aware (той самий принцип, що 4 D1 нижче).
    reportSaveResult(await saveExpenses());
    reportSaveResult(await saveIncomes());
    reportSaveResult(await saveDebts());
    // saveX() самі вибирають сховище (IndexedDB чи localStorage), тож очищення покриває обидва (Rev #28.D1).
    reportSaveResult(await saveBankAccounts());
    reportSaveResult(await saveInstallmentAccounts());
    reportSaveResult(await saveHiddenFrom());
    reportSaveResult(await saveIgnoredDivergences());
    populateMonths(); renderAll();
    document.getElementById('import-status').textContent = 'Усі дані очищено.';
  });
}
(window.__MT_FILES = window.__MT_FILES || []).push('payments.js');
