// OCH-LINK-TOKEN + TOAST-PAID (Rev 2.32.449): чиста логіка рядка прив'язки ОЧ (сходинки, що показувати, однакові назви, «k з n» єдиною функцією) і тост «Позначено сплаченим» без назви. Лише синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const j = v => JSON.parse(JSON.stringify(v));
const c = ex.buildSandbox({}, ['ochNameNorm', 'ochLinkShow', 'ochLinkHasDuplicate', 'ochLinkLadder', 'ochLinkSimilarLadder', 'ochLinkSuggestLadder', 'ochPaymentNumber', 'OCH_OVALS_MAX', 'ochOvalsModel', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'ppPad', 'ppNextMonth']);

test('що показувати: назва ОЧ — лише якщо інша (без емодзі, регістру й зайвих пробілів) або є однакова; місяць — лише якщо інший за дату витрати', () => {
  assert.deepEqual(j(c.ochLinkShow('🏦 Банк А Телефон', 'банк  а  телефон ', '2026-10', '2026-10', false)), { showName: false, showMonth: false });
  assert.deepEqual(j(c.ochLinkShow('Банк А Телефон', 'Кава', '2026-10', '2026-10', false)), { showName: true, showMonth: false });
  assert.deepEqual(j(c.ochLinkShow('Банк А Телефон', 'Банк А Телефон', '2026-10', '2026-11', false)), { showName: false, showMonth: true }, 'платіж за жовтень, внесений у листопаді');
  assert.deepEqual(j(c.ochLinkShow('Банк А Телефон', 'Банк А Телефон', '2026-10', '2026-10', true)), { showName: true, showMonth: false }, 'є ОЧ з тією самою назвою — назва завжди');
  assert.equal(c.ochLinkShow('', '', '2026-10', '2026-10', false).showName, true, 'порожня назва ОЧ не вважається збігом');
});
test('сходинки: звичайний, інший місяць, назва інша, останній, номер невідомий', () => {
  const L = o => j(c.ochLinkLadder(Object.assign({ name: 'Банк А Телефон', showName: false, startGen: null, k: 6, n: 10, monthNom: null }, o)));
  assert.deepEqual(L({}).singles, ['Платіж 6 з 10', '6 з 10']); assert.equal(L({}).two, null);
  assert.deepEqual(L({ monthNom: 'жовтень' }).singles, ['Платіж 6 з 10 · за жовтень', '6 з 10 · за жовтень']);
  assert.deepEqual(L({ showName: true }).singles, ['Банк А Телефон · платіж 6 з 10', 'Банк А Телефон · 6 з 10']);
  assert.deepEqual(L({ showName: true }).two, ['Банк А Телефон', 'Платіж 6 з 10']);
  assert.deepEqual(L({ showName: true, monthNom: 'листопад' }).singles, ['Банк А Телефон · платіж 6 з 10 · за листопад', 'Банк А Телефон · 6 з 10 · за листопад']);
  assert.deepEqual(L({ k: 10, n: 10 }).singles, ['Останній платіж · 10 з 10', 'Останній платіж']);
  assert.deepEqual(L({ k: null, n: null }).singles, ['Прив\'язано до ОЧ']);
  assert.deepEqual(L({ k: null, n: null, monthNom: 'жовтень' }).singles, ['Прив\'язано до ОЧ · за жовтень']);
  assert.deepEqual(L({ k: 0, n: 0, showName: true }).singles, ['Банк А Телефон · прив\'язано до ОЧ']);
  const all = [L({}), L({ showName: true }), L({ k: 10, n: 10, monthNom: 'вересень' })].flatMap(x => x.singles.concat(x.two || []));
  all.forEach(t => assert.doesNotMatch(t, /…|\.\.\./, 'трикрапок немає: ' + t));
});
test('однакові назви: розрізнювач «з <місяць старту>» у рядку й чипах; сходинки «<назва> · з <місяць> · платіж k з n» → «… · k з n» → два рядки', () => {
  const m = { name: 'Телефон', showName: true, startGen: 'березня', k: 3, n: 12, monthNom: null };
  const l = j(c.ochLinkLadder(m));
  assert.deepEqual(l.singles, ['Телефон · з березня · платіж 3 з 12', 'Телефон · з березня · 3 з 12']);
  assert.deepEqual(l.two, ['Телефон · з березня', 'Платіж 3 з 12']);
  const list = [{ name: '🏦 Телефон' }, { name: 'телефон ' }, { name: 'Ноутбук' }, { name: 'Телефон', deletedAt: 'x' }];
  const key = n => String(n == null ? '' : n).trim().toLowerCase();
  assert.equal(c.ochLinkHasDuplicate(list, 1, key, () => true), false, 'емодзі в назві робить ключ іншим (як accountNameKey)');
  assert.equal(c.ochLinkHasDuplicate([{ name: 'Телефон' }, { name: ' телефон ' }, { name: 'Ноутбук' }], 0, key, () => true), true);
  assert.equal(c.ochLinkHasDuplicate([{ name: 'Телефон' }, { name: 'телефон' }], 0, key, a => false), false, 'прихована для місяця — не дублікат');
  assert.equal(c.ochLinkHasDuplicate([{ name: 'Телефон' }, { name: 'Телефон', deletedAt: 'x' }], 0, key, () => true), false, 'видалена не рахується');
  assert.equal(c.ochLinkHasDuplicate([{ name: 'Телефон' }], 0, key, () => true), false);
});
test('«уже внесено» і пропозиція: сходинки; чипи з повними назвами', () => {
  assert.deepEqual(j(c.ochLinkSimilarLadder('жовтень', '2 500 ₴')).singles, ['За жовтень уже внесено 2 500 ₴', 'За жовтень уже внесено']);
  assert.deepEqual(j(c.ochLinkSimilarLadder('жовтень', '')).singles, ['За жовтень уже внесено']);
  assert.deepEqual(j(c.ochLinkSuggestLadder('Банк А Телефон')), { singles: ['Схоже на ОЧ Банк А Телефон', 'Це ОЧ Банк А Телефон?'], two: ['Схоже на ОЧ Банк А Телефон'] });
});
test('k з n: ochPaymentNumber — та сама функція для «Платежів» і рядка прив\'язки; k = min(n, сплачено + 1); без терміну — null (X2)', () => {
  assert.deepEqual(j(c.ochPaymentNumber(10, 5000, 1000)), { n: 10, k: 6 });
  assert.deepEqual(j(c.ochPaymentNumber(10, 1000, 1000)), { n: 10, k: 10 });
  assert.equal(c.ochPaymentNumber(null, 5000, 1000), null);
  assert.match(SRC, /const num = nextRow \? \{ k: nextRow\.k, n: Math\.round\(Number\(acc\.termMonths\)\) \} : \(before === null \|\| before === undefined \? null : ochPaymentNumber\(acc\.termMonths, before, installmentStandardPayment\(acc\), ochResidual\(acc\)\)\);/);
  const PAY = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'js', 'payments.js'), 'utf8');
  assert.match(PAY, /ochPaymentNumber\(inst\.termMonths, chainBefore, stdPay, ochResidual\(inst\)\)/, '«Платежі» використовують ту саму функцію');
});
test('рендер і розмітка: один блок (pay-link-block прибрано), «×» з aria-label, відкриття картки, aria-label з повною назвою й місяцем, вимірювання сходинок без ellipsis, оновлення на resize/orientationchange/fonts', () => {
  assert.ok(!/pay-link-block/.test(SRC.replace(/[^\n]*Rev 2\.32\.449[^\n]*/g, '')));
  assert.match(SRC, /aria-label="Відв\\'язати від ОЧ">' \+ OCH_LINK_X_SVG/);
  assert.match(SRC, /const aria = 'Прив\\'язано до ОЧ ' \+ cx\.label \+ \(cx\.num \? ', платіж ' \+ cx\.num\.k \+ ' з ' \+ cx\.num\.n : ''\) \+ \(cx\.showMonth \? ', за ' \+ cx\.monthNom : ''\) \+ '\. Відкрити ОЧ';/);
  assert.match(SRC, /function openLinkedInstallmentFromForm\(\)\{[\s\S]{0,260}saveExpenseDraft\(\);[\s\S]{0,120}openInstallmentEditor\(confirmedInstallmentLinkIdx\);/);
  assert.match(SRC, /t\.scrollWidth <= t\.clientWidth \+ 0\.5/);
  assert.match(SRC, /\['resize', 'orientationchange'\]\.forEach/); assert.match(SRC, /document\.fonts\.ready\.then\(fitInstallmentLinkHints\)/); assert.match(SRC, /new ResizeObserver\(function\(\)\{ fitLinkLadder\(el\); \}\)/);
  const css = ex.readIndexWithCss();
  assert.match(css, /\.field\.installment-link-hint \.ilh-text\{[^}]*white-space:nowrap;/);
  assert.doesNotMatch(css.slice(css.indexOf('.field.installment-link-hint{'), css.indexOf('.installment-link-candidates button{')), /text-overflow:\s*ellipsis/);
  assert.match(css, /\.field\.installment-link-hint \.ilh-x\{[^}]*width:44px; height:44px;/);
  assert.match(css, /\.field\.installment-link-hint\.linked\{ background:var\(--color-accent-purple-bg\); color:var\(--color-accent-purple\); \}/);
  assert.match(css, /\.field\.installment-link-hint\.show\{[^}]*background:var\(--surface-2\); color:var\(--text-2\);/);
  assert.match(SRC, /oninput="payDateHintDismiss\(\); updateDateCaption\(\); ochRetarget\(\); saveExpenseDraft\(\); renderInstallmentLinkHint\(\)"/);
});
test('TOAST-PAID: «Позначено сплаченим» без назви (лише title); інші тости картки не змінено', () => {
  const PAY = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'js', 'payments.js'), 'utf8');
  assert.match(PAY, /showToast\(\{ kind: 'success', title: 'Позначено сплаченим' \}\);/);
  assert.doesNotMatch(PAY, /title: 'Позначено сплаченим', subtitle/);
});
