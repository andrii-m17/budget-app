// FORM-2 (Rev 2.32.462): чисті функції шторки ОЧ — підсумок графіка, «Договір», прогрес, блок місяця, авто-платіж і ручна правка, кнопка створення. Формули графіка (стандартний платіж, овали) не змінено — тут лише їхнє використання.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const raw = buildSandbox({}, ['ochDateLong', 'ochDateShort', 'ochDateFull', 'PAY_MONTHS_SHORT', 'amountGroupLive', 'ochContractSummary', 'ochScheduleDates', 'ochScheduleSummary', 'ochProgressView', 'ochMonthBlock', 'ochNewSaveEnabled', 'ochCalcAutoPay', 'formatThousands', 'ppClampDate', 'ppDaysInMonth', 'ppPad', 'PAY_MONTHS_GEN', 'ochOvalsModel', 'ochOvalsHtml', 'installmentPaymentsLeft', 'OCH_OVALS_MAX', 'parseAmount', 'normalizeAmount', 'AMOUNT_MAX']);
// formatThousands ставить нерозривний пробіл: у порівняннях нормалізуємо до звичайного
const norm = function(v){ return v == null || typeof v !== 'object' ? (typeof v === 'string' ? v.replace(/[\u00a0\u202f]/g, ' ') : v) : JSON.parse(JSON.stringify(v, function(k, x){ return typeof x === 'string' ? x.replace(/[\u00a0\u202f]/g, ' ') : x; })); };
const c = new Proxy(raw, { get: function(t, k){ const f = t[k]; return typeof f === 'function' ? function(){ return norm(f.apply(t, arguments)); } : f; } });
const j = function(v){ return JSON.parse(JSON.stringify(v)); };

test('дата словами: «5 січня», «31 грудня»', function(){
  assert.equal(c.ochDateLong('2027-01-05'), '5 січня');
  assert.equal(c.ochDateLong('2026-12-31'), '31 грудня');
});
test('рядок «Договір»: сума · місяці · платіж; відсутнє пропускається', function(){
  assert.equal(c.ochContractSummary(69753, 12, 5813), '69 753 ₴ · 12 міс · 5 813 ₴/міс');
  assert.equal(c.ochContractSummary(69753, null, null), '69 753 ₴');
  assert.equal(c.ochContractSummary(null, 12, null), '12 міс');
  assert.equal(c.ochContractSummary(0, 0, 0), '');
});
test('дати графіка: «У день оформлення» — місяць дати; «Наступного місяця» — +1; останній = перший + (місяців − 1); 31 число в короткому місяці — останній день', function(){
  assert.deepEqual(j(c.ochScheduleDates('2026-01-05', 'same_day', 12)), { first: '2026-01-05', last: '2026-12-05' });
  assert.deepEqual(j(c.ochScheduleDates('2026-12-05', 'next_month', 3)), { first: '2027-01-05', last: '2027-03-05' });
  assert.deepEqual(j(c.ochScheduleDates('2026-01-31', 'same_day', 2)), { first: '2026-01-31', last: '2026-02-28' });
  assert.equal(c.ochScheduleDates('', 'same_day', 12), null);
  assert.equal(c.ochScheduleDates('2026-01-05', 'same_day', 0), null);
});
test('підсумок під полями: «12 × 5 813 ₴ · перший …, останній …»; бракує даних — підказка; ручний платіж переважає', function(){
  assert.equal(c.ochScheduleSummary(69753, 12, 5813, '2026-01-05', 'same_day', 2026), '12 × 5 813 ₴ · перший 5 січ, останній 5 гру');
  assert.equal(c.ochScheduleSummary(69753, 12, 5813, '2026-06-05', 'same_day', 2026), '12 × 5 813 ₴ · перший 5 чер, останній 5 тра 2027');
  assert.equal(c.ochScheduleSummary(69753, 12, 5813, '2026-12-15', 'same_day', 2026), '12 × 5 813 ₴ · перший 15 гру, останній 15 лис 2027', 'приклад із ТЗ FORM-2B');
  assert.equal(c.ochScheduleSummary(69753, 12, 5813, '2025-12-15', 'same_day', 2026), '12 × 5 813 ₴ · перший 15 гру 2025, останній 15 лис', 'рік дописується лише коли не поточний');
  assert.equal(c.ochScheduleSummary(69753, 12, 6000, '2026-01-05', 'same_day', 2026), '12 × 6 000 ₴ · перший 5 січ, останній 5 гру');
  assert.equal(c.ochScheduleSummary(69753, 12, null, '2026-01-05', 'same_day', 2026), '12 × 5 813 ₴ · перший 5 січ, останній 5 гру', 'платіж не вказано — авто');
  assert.equal(c.ochScheduleSummary(69753, 0, null, '2026-01-05', 'same_day'), 'Вкажіть кількість місяців — порахуємо платіж');
  assert.equal(c.ochScheduleSummary(69753, null, null, '', 'same_day'), 'Вкажіть кількість місяців — порахуємо платіж');
  assert.equal(c.ochScheduleSummary(0, 0, null, '', 'same_day'), 'Вкажіть суму й кількість місяців — порахуємо платіж');
  assert.equal(c.ochScheduleSummary(69753, 12, 5813, '', 'same_day'), '12 × 5 813 ₴', 'без дати — без дат');
});
test('авто-платіж із суми й місяців (ціла гривня); ручна правка — окреме поле ochPayManual у формі', function(){
  assert.equal(c.ochCalcAutoPay('69 753', '12'), 5813);
  assert.equal(c.ochCalcAutoPay('', '12'), null);
  assert.equal(c.ochCalcAutoPay('69753', ''), null);
  assert.match(SRC, /function ochPayTouched\(\)\{[^}]*ochPayManual = !!document\.getElementById\('idd-pay'\)\.value\.trim\(\);\s*if\(!ochPayManual\)\{ ochAutoPay\(\); return; \}/, 'порожнє поле повертає «авто»');
  assert.match(SRC, /textContent = ochPayManual \? 'Платіж\/міс' : 'Платіж\/міс · авто'/, 'підпис «авто» зникає після ручної правки');
});
test('прогрес: сплачено N з M за моделлю овалів; без терміну чи платежу — немає смуги', function(){
  const p = c.ochProgressView(12, 69753 - 5813 * 3, 5813);
  assert.equal(p.done, 3); assert.equal(p.n, 12);
  assert.equal(p.text, 'Сплачено 3 з 12 · залишок 52 314 ₴');
  assert.equal(p.sub, 'Оплата частинами · 3 з 12 платежів');
  assert.equal(c.ochProgressView(12, 69753, 5813).done, 0, '0 сплачено');
  assert.equal(c.ochProgressView(12, 0, 5813).done, 12, 'остання оплата: усе сплачено');
  assert.equal(c.ochProgressView(null, 1000, 100), null);
  assert.equal(c.ochProgressView(12, 1000, null), null);
  const long = c.ochProgressView(36, 36000 - 12000, 1000); assert.equal(long.n, 36); assert.equal(long.done, 12, 'довга ОЧ (>24): n і k за місяцями, а не за овалами');
});
test('блок місяця: «5 813 ₴ · до 1 січня» + «Оплатити» або «✓ Сплачено»', function(){
  assert.deepEqual(j(c.ochMonthBlock({ amount: 5813, dueDate: '2027-01-01', paid: false })), { text: '5 813 ₴ · до 1 січня', paid: false });
  assert.deepEqual(j(c.ochMonthBlock({ amount: 5813, dueDate: '2027-01-01', paid: true })), { text: '5 813 ₴ · до 1 січня', paid: true });
  assert.deepEqual(j(c.ochMonthBlock({ amount: 5813, dueDate: null, paid: false })), { text: '5 813 ₴', paid: false });
  assert.deepEqual(j(c.ochMonthBlock({ amount: null, dueDate: null, paid: false })), { text: '—', paid: false });
  assert.match(SRC, /pst\.kind === 'paid'/, 'ознака «сплачено» — з installmentPaymentState, та сама, що в рядку списку');
});
test('кнопка «Додати ОЧ»: обов\'язкові назва, сума > 0, місяців — ціле 1–360', function(){
  assert.equal(c.ochNewSaveEnabled('Телефон', 69753, '12'), true);
  assert.equal(c.ochNewSaveEnabled('', 69753, '12'), false);
  assert.equal(c.ochNewSaveEnabled('  ', 69753, '12'), false);
  assert.equal(c.ochNewSaveEnabled('Т', 0, '12'), false);
  assert.equal(c.ochNewSaveEnabled('Т', -5, '12'), false);
  assert.equal(c.ochNewSaveEnabled('Т', 100, '0'), false);
  assert.equal(c.ochNewSaveEnabled('Т', 100, ''), false);
  assert.equal(c.ochNewSaveEnabled('Т', 100, 'аб'), false);
  assert.equal(c.ochNewSaveEnabled('Т', 100, '361'), false);
  assert.equal(c.ochNewSaveEnabled('Т', 100, '1.5'), false);
});
test('створення: дата за замовчуванням — сьогодні; дубль назви — entityNameCheck; формулу графіка не змінено', function(){
  const create = SRC.slice(SRC.indexOf('function openAddInstallmentModal'), SRC.indexOf('function openInstallmentEditor'));
  assert.match(create, /iddEl\('idd-start'\)\.value = kyivTodayISO\(\)/);
  assert.match(create, /entityNameCheck\('installment', name\)/);
  assert.match(create, /payment: ochPayManual && payVal > 0 \? payVal : null/, 'авто-платіж не зберігається: лише ручний');
});

test('підпис дати оформлення: «15 гру 2026» завжди з роком, не залежить від мови пристрою; порожнє/хибне — порожньо', function(){
  assert.equal(c.ochDateFull('2026-12-15'), '15 гру 2026');
  assert.equal(c.ochDateFull('2027-01-05'), '5 січ 2027');
  assert.equal(c.ochDateFull(''), '');
  assert.equal(c.ochDateFull('15.12.2026'), '');
});

test('суми з пробілами під час набору: «69753» → «69 753», курсор лишається після тієї ж цифри; кома/мінус не чіпаються', function(){
  assert.deepEqual(j(c.amountGroupLive('69753', 5)), { value: '69 753', caret: 6 });
  assert.deepEqual(j(c.amountGroupLive('6 9753', 3)), { value: '69 753', caret: 2 }, 'курсор після «69»');
  assert.deepEqual(j(c.amountGroupLive('1234', 1)), { value: '1 234', caret: 1 }, 'курсор після першої цифри');
  assert.deepEqual(j(c.amountGroupLive('12 3456', 0)), { value: '123 456', caret: 0 });
  assert.deepEqual(j(c.amountGroupLive('', 0)), { value: '', caret: 0 });
  assert.equal(c.amountGroupLive('69 753,50', 9).value, '69 753,50', 'з комою — лишаємо normalizeAmount');
  assert.equal(c.amountGroupLive('-5', 2).value, '-5');
});
