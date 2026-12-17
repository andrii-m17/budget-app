// Rev 2.32.171 (OCH-MODEL) — модель ОЧ: стандартний платіж, овали, сегменти за банком, форма, «Далі», синхронізація. Синтетичні назви й суми.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox, evalInSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const CSS = require('./extract').readAppCss(); // Rev 2.32.333 (STRUCT-1)
const j = v => JSON.parse(JSON.stringify(v));
const g = buildSandbox({ parseAmount: v => Number(String(v).replace(/[\s ]/g, '')), ppPad: undefined }, ['ppPad', 'ppDaysInMonth', 'ppClampDate', 'OCH_FIRST_PAYMENTS', 'OCH_PAY_MODES', 'ochModelDiffers', 'applyOchModelFromRow', 'ochDefaultSegments', 'ochBankKey', 'ochNameDefaultsPlan', 'installmentStandardPayment', 'installmentPaymentsLeft', 'installmentPayAmount', 'OCH_OVALS_MAX', 'ochOvalsModel', 'ochOvalsHtml', 'ochDueDayFor', 'ochCalcAutoPay', 'ochEnterNext', 'FIELD_HINT_MS', 'clearFieldHint', 'hintField', 'ochCondSummary', 'ochBalanceDiffers']);

test('стандартний платіж: payment, інакше round(сума ÷ місяці); без даних — null; однаковий для всіх банків', function(){
  assert.equal(g.installmentStandardPayment({ initialAmount: 3000, termMonths: 3 }), 1000);
  assert.equal(g.installmentStandardPayment({ initialAmount: 40000, termMonths: 36 }), 1111);
  assert.equal(g.installmentStandardPayment({ initialAmount: 40000, termMonths: 36, payment: 1200 }), 1200);
  assert.equal(g.installmentStandardPayment({ initialAmount: 40000, termMonths: null }), null);
  assert.equal(g.installmentStandardPayment({ initialAmount: null, termMonths: 12 }), null);
  assert.equal(g.installmentStandardPayment({ initialAmount: 3000, termMonths: 3, payment: 0 }), 1000, 'нульовий payment = порожній');
  assert.equal(g.installmentStandardPayment(null), null);
  assert.equal(g.ochCalcAutoPay('28 119', '15'), 1875); assert.equal(g.ochCalcAutoPay('', '15'), null); assert.equal(g.ochCalcAutoPay('1000', '0'), null);
});
test('лишилось платежів = ceil(залишок ÷ платіж); залишок 0 → 0; невідомо → null; останній платіж = залишок; переплата не зменшує стандартний платіж', function(){
  assert.equal(g.installmentPaymentsLeft(2000, 1000), 2); assert.equal(g.installmentPaymentsLeft(2001, 1000), 3);
  assert.equal(g.installmentPaymentsLeft(500, 1000), 1, 'платіж більший за залишок — один останній');
  assert.equal(g.installmentPaymentsLeft(0, 1000), 0); assert.equal(g.installmentPaymentsLeft(null, 1000), null); assert.equal(g.installmentPaymentsLeft(1000, 0), null);
  assert.equal(g.installmentPayAmount(1000, 2500), 1000); assert.equal(g.installmentPayAmount(1000, 400), 400, 'останній платіж = залишок');
  assert.equal(g.installmentPayAmount(1000, 0), 1000); assert.equal(g.installmentPayAmount(1000, null), 1000); assert.equal(g.installmentPayAmount(0, 400), null);
  assert.equal(g.installmentStandardPayment({ initialAmount: 12000, termMonths: 12 }), 1000, 'переплата 5000 не змінює стандартний платіж');
});
test('овали: 3, 10, 14, 24, 36 місяців; порожнє term_months; перший місяць; платіж більший за залишок', function(){
  const m = (term, bal, pay) => j(g.ochOvalsModel(term, bal, pay));
  assert.deepEqual(m(3, 2000, 1000), { mode: 'ovals', total: 3, done: 1 });
  assert.deepEqual(m(10, 7000, 1000), { mode: 'ovals', total: 10, done: 3 });
  assert.deepEqual(m(14, 14000, 1000), { mode: 'ovals', total: 14, done: 0 }, 'перший місяць: платежів не було');
  assert.deepEqual(m(24, 12000, 1000), { mode: 'ovals', total: 24, done: 12 });
  const big = m(36, 18000, 1000); assert.equal(big.mode, 'ovals'); assert.equal(big.total, 24); assert.equal(big.done, 12, '> 24 місяців — 24 овали, кожен = term/24 місяців (без суцільної смуги)');
  assert.equal(m(25, 5000, 1000).mode, 'ovals'); assert.equal(m(25, 5000, 1000).total, 24); assert.equal(m(24, 5000, 1000).total, 24);
  assert.equal(m(36, 36000, 1000).done, 0, 'жодного платежу — жоден овал'); assert.equal(m(36, 35000, 1000).done, 1, 'перший платіж фарбує перший овал'); assert.equal(m(36, 0, 1000).done, 24, 'усе сплачено — усі');
  assert.deepEqual(m(null, 5000, 1000), { mode: 'none', total: 0, done: 0 }); assert.equal(m('', 5000, 1000).mode, 'none'); assert.equal(m(0, 5000, 1000).mode, 'none');
  assert.deepEqual(m(5, 400, 1000), { mode: 'ovals', total: 5, done: 4 }, 'платіж більший за залишок: лишився один платіж');
  assert.deepEqual(m(5, 0, 1000), { mode: 'ovals', total: 5, done: 5 }, 'залишок 0 — усі зафарбовані');
  assert.equal(m(5, 100000, 1000).done, 0, 'залишок більший за початковий: не нижче 0');
  assert.equal(m(5, 5000, null).mode, 'none', 'платежу нема — без смуги'); assert.equal(m(5, null, 1000).mode, 'none');
});
test('овали: HTML — кількість = term_months, зафарбовані .on, без підпису; > 24 суцільна; порожнє — порожній рядок', function(){
  const h = g.ochOvalsHtml(g.ochOvalsModel(10, 7000, 1000));
  assert.equal((h.match(/class="och-oval(?: on)?"/g) || []).length, 10); assert.equal((h.match(/och-oval on/g) || []).length, 3);
  assert.ok(/aria-hidden="true"/.test(h) && !/<span[^>]*>[^<]+<\/span>/.test(h.replace(/<span class="och-ovals" aria-hidden="true">/, '').replace(/<\/span>$/, '')), 'без текстового підпису');
  const s = g.ochOvalsHtml(g.ochOvalsModel(36, 18000, 1000)); assert.equal((s.match(/class="och-oval(?: on)?"/g) || []).length, 24, '36 місяців — поділки, не суцільна смуга'); assert.equal((s.match(/och-oval on/g) || []).length, 12); assert.ok(!/och-solid/.test(s));
  assert.equal(g.ochOvalsHtml(g.ochOvalsModel(null, 1, 1)), ''); assert.equal(g.ochOvalsHtml(null), '');
});
test('овали: CSS — висота 5 px, проміжок 2 px, flex:1 1 0; min-width:0; overflow:hidden; смуга однакової ширини ≈ 76 px (24% рядка, 48–90 px); унікальні класи och-*', function(){
  assert.match(CSS, /\.och-ovals\{ display:flex; gap:2px; width:100%; overflow:hidden;/);
  assert.match(CSS, /\.och-oval\{ display:block; flex:1 1 0; min-width:0; height:5px;/);
  assert.match(CSS, /\.och-solid\{ display:block; width:100%; height:5px;/);
  // Rev 2.32.395 (DS-5e): колонку .t-bar-h.och-bar-h старої таблиці «Оплати частинами» прибрано разом із таблицею; овали лишились у шторці плитки «ОЧ» (.bal-sheet .och-oval)
  assert.ok(!/och-bar-h/.test(CSS) && /\.bal-sheet \.och-oval\{/.test(CSS));
  const names = [...CSS.matchAll(/\.(och-[a-z-]+)/g)].map(m => m[1]);
  names.forEach(n => assert.ok(!/^(field|row-2|drawer|t-|seg-)/.test(n)));
  // 3 овали розтягуються на всю смугу (flex:1 1 0 без фіксованої ширини)
  assert.ok(!/\.och-oval\{[^}]*(?<![-\w])width:/.test(CSS), 'ширина овала не фіксована');
  assert.equal((g.ochOvalsHtml(g.ochOvalsModel(3, 2000, 1000)).match(/<i /g) || []).length, 3);
});
test('сегменти за замовчуванням за назвою банку: Моно/Приват — «У день оформлення» + «Автоматично»; ПУМБ — «Наступного місяця» + «Вношу вручну»; решта — день оформлення + вручну', function(){
  const d = n => j(g.ochDefaultSegments(n));
  assert.deepEqual(d('Моно Ноутбук'), { firstPayment: 'same_day', payMode: 'auto' });
  assert.deepEqual(d('Приват iPhone'), { firstPayment: 'same_day', payMode: 'auto' });
  assert.deepEqual(d('ПУМБ Dyson'), { firstPayment: 'next_month', payMode: 'manual' });
  assert.deepEqual(d('Райффайзен Диван'), { firstPayment: 'same_day', payMode: 'manual' });
  assert.deepEqual(d('Sense Телефон'), { firstPayment: 'same_day', payMode: 'manual' });
  assert.deepEqual(d('Невідомий банк'), { firstPayment: 'same_day', payMode: 'manual' }); assert.deepEqual(d(''), { firstPayment: 'same_day', payMode: 'manual' });
  assert.deepEqual(d('mono Laptop'), { firstPayment: 'same_day', payMode: 'auto' }); assert.deepEqual(d('PUMB TV'), { firstPayment: 'next_month', payMode: 'manual' });
});
test('день платежу: число дати створення; 31 число в короткому місяці — останній день місяця (ppClampDate); без дати створення dueDay лишається', function(){
  assert.equal(g.ochDueDayFor('2026-08-31', 5), 31); assert.equal(g.ochDueDayFor('2026-05-04', null), 4);
  assert.equal(g.ochDueDayFor('', 15), 15); assert.equal(g.ochDueDayFor('сміття', 15), 15); assert.equal(g.ochDueDayFor('', null), null);
  assert.equal(g.ppClampDate('2026-02', 31), '2026-02-28'); assert.equal(g.ppClampDate('2028-02', 31), '2028-02-29'); assert.equal(g.ppClampDate('2026-04', 31), '2026-04-30'); assert.equal(g.ppClampDate('2026-10', 31), '2026-10-31');
});
test('«Далі» на клавіатурі: назва → сума → місяців → платіж/міс → кінець; Enter не відправляє форму', function(){
  const form = SRC.slice(SRC.indexOf('<div class="och-form">'), SRC.indexOf('</div>', SRC.indexOf('onclick="saveInstallmentDrawer()"')));
  const chain = {}; for(const m of form.matchAll(/id="([\w-]+)"[^>]*?onkeydown="ochEnterNext\(event, ('([\w-]+)'|null)\)"/g)) chain[m[1]] = m[3] || null;
  assert.deepEqual(chain, { iddfielda1: 'idd-initial', 'idd-initial': 'idd-term', 'idd-term': 'idd-pay', 'idd-pay': null });
  ['iddfielda1', 'idd-initial', 'idd-term'].forEach(id => assert.match(form, new RegExp('id="' + id + '"[^>]*enterkeyhint="next"')));
  assert.match(form, /id="idd-pay"[^>]*enterkeyhint="done"/);
  const focused = []; const doc = { getElementById: id => ({ focus: () => focused.push(id) }) };
  const c = buildSandbox({ document: doc }, ['ochEnterNext']); let prevented = 0, blurred = 0;
  c.ochEnterNext({ key: 'Enter', preventDefault: () => prevented++, target: { blur: () => blurred++ } }, 'idd-term'); assert.deepEqual(focused, ['idd-term']);
  c.ochEnterNext({ key: 'Enter', preventDefault: () => prevented++, target: { blur: () => blurred++ } }, null); assert.equal(blurred, 1); assert.equal(prevented, 2);
  c.ochEnterNext({ key: 'a', preventDefault: () => prevented++, target: {} }, 'x'); assert.equal(prevented, 2, 'інші клавіші не чіпає');
});
test('форма (FORM-2): розмітка — поля з підписом усередині, згортні «Договір» і «Умови», без «×»; «Скасувати»/«Зберегти» в одному ряду, закріплені; «Видалити ОЧ» під кнопками; захисні атрибути', function(){
  const form = SRC.slice(SRC.indexOf('<div class="och-form">'), SRC.indexOf('</div>', SRC.indexOf('id="idd-delete"')) + 30);
  ['Назва', 'Загальна сума', 'Місяців', 'Дата', 'Платіж/міс · авто', 'Перший платіж', 'Списання', "Залишок за банком до платежу"].forEach(l => assert.ok(form.includes(l), l));
  ['У день оформлення', 'Наступного місяця', 'Автоматично', 'Вношу вручну', 'Оплатити', 'Сплачено', 'Скасувати', 'Зберегти', 'Видалити ОЧ', 'Договір', 'Умови'].forEach(l => assert.ok(form.includes(l), l));
  assert.ok(!/idd-due-day|Дата платежу|t-bar|Разом/.test(form));
  const head = SRC.slice(SRC.indexOf('id="installment-drawer"'), SRC.indexOf('<div class="och-form">'));
  assert.ok(!/drawer-close/.test(head), 'шапка ОЧ без «×» (закриття — «Скасувати» або свайп)');
  assert.match(form, /<input type="date" id="idd-start"/);
  assert.match(form, /<div class="struct-tabs och-seg" id="idd-first"[^>]*>\s*<button type="button" class="struct-tab-btn active"/, 'сегменти — наявний компонент .struct-tabs');
  assert.match(form, /<div class="struct-tabs och-seg" id="idd-mode"[^>]*>\s*<button type="button" class="struct-tab-btn"[^>]*>Автоматично[\s\S]*?class="struct-tab-btn active"[^>]*>Вношу вручну/);
  assert.match(form, /<div class="och-actions">\s*<button type="button" class="idd-cancel" onclick="requestCloseSheet\('installment-drawer','cancel'\)">Скасувати<\/button>\s*<button type="button" class="submit-btn debt pill" id="idd-save" onclick="saveInstallmentDrawer\(\)">Зберегти<\/button>\s*<\/div>\s*<button type="button" class="cdd-delete-link" id="idd-delete" onclick="deleteInstallmentFromDrawer\(\)">Видалити ОЧ<\/button>/);
  assert.match(form, /<button type="button" class="fold-head idd-fold" id="idd-contract-btn" aria-expanded="false"/);
  for(const id of ['iddfielda1', 'idd-initial', 'idd-term', 'idd-pay', 'idd-balance']) assert.match(form, new RegExp('id="' + id + '"[^>]*autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"'));
  assert.match(CSS, /#installment-drawer \.och-actions\{ position:sticky; bottom:0;/);
  assert.match(CSS, /#installment-drawer\.drawer \.och-form \.cdd-delete-link\{ border-top:0; height:44px; margin-top:var\(--sp-4\);/, 'відступ над «Видалити ОЧ» 16 пт');
});
test('«Зберегти» неактивна без змін (SAVE-DIRTY): у перелік полів додано нову модель (місяці, дата, платіж, сегменти); явний запис значень за замовчуванням лише після «Зберегти»', function(){
  assert.match(SRC, /inst: \[\['name', 'iddfielda1', 'txt'\], \['initial', 'idd-initial', 'amt'\], \['term', 'idd-term', 'txt'\], \['start', 'idd-start', 'txt'\], \['pay', 'idd-pay', 'amt'\], \['first', 'idd-first', 'seg'\], \['mode', 'idd-mode', 'seg'\], \['balance', 'idd-balance', 'amt'\]\]/);
  assert.match(SRC, /f\[2\] === 'seg' \? el\.getAttribute\('data-value'\)/);
  assert.match(SRC, /beginSaveGate\('inst', false\)/);
  const save = SRC.slice(SRC.indexOf('async function saveInstallmentDrawerCore'), SRC.indexOf('function deleteInstallmentFromDrawer'));
  assert.match(save, /acc\.payment = ochPayManual && stdPayVal > 0 \? stdPayVal : null;/);
  assert.match(save, /if\(rawStart\) acc\.dueDay = ochDueDayFor\(rawStart, acc\.dueDay\);/);
  assert.match(save, /const monthlyPayment = existingIdx>=0 \? debts\[existingIdx\]\.monthlyPayment : undefined;/);
  const open = SRC.slice(SRC.indexOf('function openInstallmentEditor'), SRC.indexOf('function openInstallmentEditor') + 4500);
  assert.match(open, /idd-balance'\)\.value = existing && existing\.balance != null \? formatThousands\(existing\.balance\) : ''/, '«Залишок за банком» — лише внесений факт, розрахунковий не підставляється');
});
test('синхронізація: усі п\'ять полів у select pull, update/insert push і 3 місцях застосування pull; порівняння null ≡ undefined', function(){
  assert.match(SRC, /'id,name,initial_amount,due_day,term_months,start_date,first_payment,pay_mode,payment,created_at,updated_at,deleted_at'/);
  assert.equal((SRC.match(/term_months: acc\.termMonths \?\? null, start_date: acc\.startDate \|\| null, first_payment: acc\.firstPayment \|\| null, pay_mode: acc\.payMode \|\| null, payment: acc\.payment \?\? null/g) || []).length, 2, 'push: update, insert (Rev 2.32.242: reconcile-update прибрано)');
  assert.match(SRC, /applyOchModelFromRow\(byCloudId, row\);/); assert.match(SRC, /termMonths: row\.term_months \?\? null, startDate: row\.start_date \?\? null/);
  assert.equal(g.ochModelDiffers({}, { term_months: null, start_date: null, first_payment: null, pay_mode: null, payment: null }), false);
  assert.equal(g.ochModelDiffers({ termMonths: 12 }, { term_months: 12 }), false); assert.equal(g.ochModelDiffers({ termMonths: 12 }, { term_months: 10 }), true);
  assert.equal(g.ochModelDiffers({ payMode: 'auto' }, { pay_mode: 'manual' }), true);
  const acc = {}; g.applyOchModelFromRow(acc, { term_months: 15, start_date: '2026-05-04', first_payment: 'next_month', pay_mode: 'manual', payment: 1875 });
  assert.deepEqual(j(acc), { termMonths: 15, startDate: '2026-05-04', firstPayment: 'next_month', payMode: 'manual', payment: 1875 });
});
test('таблиця Аналітики: «Платіж/міс» = стандартний платіж (з ОЧ без моделі — платіж місяця); смуга лише з term_months; ланцюжок залишку не змінено', function(){
  // Rev 2.32.386 (DS-5b): картку «Оплати частинами» замінено шторкою плитки «ОЧ» (instSheetHtml): ті самі правила платежу й смуги
  const card = SRC.slice(SRC.indexOf('function instSheetHtml'), SRC.indexOf('function renderBalSheet'));
  assert.match(card, /pay = std != null \? std : d\.monthlyPayment;/);
  assert.match(card, /ochOvalsModel\(acc \? acc\.termMonths : null, d\.balance, std, ochResidual\(acc\)\)/);
  assert.match(card, /model\.mode === 'ovals' \? ochOvalsHtml\(model\) : ''/); assert.ok(!/t-bar-track/.test(card), 'старого прогрес-бару нема');
  assert.match(SRC, /Math\.max\(0, startBal - lk\)/, 'Rev 2.32.177: ланцюжок з опорними точками');
});

// ---- Rev 2.32.172: «Умови», єдина підказка поля, підказка про відхилення ----
test('«Умови» (FORM-2): згортний рядок із поточними значеннями (спільний .fold-head), згорнуті за замовчуванням, у розгорнутих — сегменти й «Залишок за банком»; стан не зберігається', function(){
  assert.equal(g.ochCondSummary('next_month', 'manual'), 'Наступного місяця · Вручну');
  assert.equal(g.ochCondSummary('same_day', 'auto'), 'У день оформлення · Автоматично'); assert.equal(g.ochCondSummary(undefined, undefined), 'У день оформлення · Вручну');
  const form = SRC.slice(SRC.indexOf('<div class="och-form">'), SRC.indexOf('</div>', SRC.indexOf('id="idd-delete"')));
  assert.match(form, /<button type="button" class="fold-head idd-fold" id="idd-cond-btn" aria-expanded="false" aria-controls="idd-cond" onclick="ochToggleCond\(\)">/);
  assert.match(form, /<div class="fold-body" id="idd-cond">/);
  const body = form.slice(form.indexOf('<div class="fold-body" id="idd-cond">'), form.indexOf('<div class="och-actions">'));
  ['id="idd-first"', 'id="idd-mode"', 'id="idd-balance"'].forEach(x => assert.ok(body.includes(x), x + ' у «Умовах»'));
  assert.ok(form.indexOf('id="idd-pay"') < form.indexOf('id="idd-cond"'), 'платіж/міс лишається над «Умовами»');
  const open = SRC.slice(SRC.indexOf('function openInstallmentEditor'), SRC.indexOf('function openInstallmentEditor') + 6500);
  assert.match(open, /iddSetMode\('edit'\)/, 'режим edit згортає «Договір» і «Умови» при кожному відкритті');
  assert.match(SRC, /else \{ iddFoldSet\('idd-contract-btn', false\); iddFoldSet\('idd-cond-btn', false\); \}/);
  assert.ok(!/localStorage[^;]*(cond|och)/i.test(SRC.slice(SRC.indexOf('function ochSetCond'), SRC.indexOf('function ochSetCond') + 400)), 'стан не зберігається');
  // розкриття з клавіатурою: лише kbMotionReveal для поля в фокусі, без чіпання клавіатурної логіки
  const tog = SRC.slice(SRC.indexOf('function iddToggleFold'), SRC.indexOf('function ochToggleCond'));
  assert.match(tog, /kbMotionReveal\(a\)/); assert.ok(!/kb-|focusCardField|visualViewport/.test(tog));
  assert.match(SRC, /if\(typeof ochSetCond === 'function' && el\.closest && el\.closest\('#idd-cond'\)\) ochSetCond\(true\);/, '«Заповнити» розгортає «Умови» для «Залишку»');
});
test('підсвітка «заповніть поле»: єдиний клас field-hint лише на самому полі; знімається першим введенням (input/change) або через 6 с', function(){
  const timers = []; const listeners = {};
  const el = { classList: new (class { constructor(){ this.s = new Set(); } add(c){ this.s.add(c); } remove(c){ this.s.delete(c); } contains(c){ return this.s.has(c); } })(), addEventListener(t, f){ (listeners[t] = listeners[t] || []).push(f); }, removeEventListener(t, f){ listeners[t] = (listeners[t] || []).filter(x => x !== f); } };
  const c = buildSandbox({ setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearTimeout: () => {} }, ['FIELD_HINT_MS', 'clearFieldHint', 'hintField']);
  assert.equal(evalInSandbox(c, 'FIELD_HINT_MS'), 6000);
  c.hintField(el); assert.ok(el.classList.contains('field-hint')); assert.equal(timers[0][1], 6000);
  (listeners.input || []).slice().forEach(f => f()); assert.ok(!el.classList.contains('field-hint'), 'знято першим введенням'); assert.equal((listeners.input || []).length, 0);
  c.hintField(el); (listeners.change || []).slice().forEach(f => f()); assert.ok(!el.classList.contains('field-hint'), 'знято change (дата)');
  c.hintField(el); timers[timers.length - 1][0](); assert.ok(!el.classList.contains('field-hint'), 'знято через 6 с');
  assert.equal(c.hintField(null), null);
  const rule = CSS.match(/html:root input\.field-hint[^{]*\{([^}]*)\}/)[1];
  assert.match(rule, /border-color:var\(--color-warning\); box-shadow:0 0 0 2px color-mix\(in srgb, var\(--color-warning\) 55%, transparent\);/);
  assert.ok(!/background/.test(rule), 'лише кільце: без заливки');
  // джерела: тап по «ОЧ без дати» і «Заповнити» — один компонент; синя .just-notified лише для рядків списків
  assert.match(SRC, /hintField\(fieldEl\); \/\/ Rev 2\.32\.172/); assert.match(SRC, /hintField\(el\); \/\/ Rev 2\.32\.172: той самий компонент/);
  assert.ok(!/\.field\.just-notified|\.field-hint\.just-notified/.test(CSS));
  assert.equal([...CSS.matchAll(/\.just-notified\{/g)].length, 3, 'expense-row, service-tile, card-debt-compact-row (списки/плитки)');
});
test('підказка про відхилення: лише коли введено «Залишок за банком» і він відрізняється від розрахунку більше ніж на допуск; текст «Відрізняється від розрахунку (X ₴) · Застосувати»', function(){
  const d = (v, calc) => g.ochBalanceDiffers(v, calc);
  assert.equal(d('', 9000), null); assert.equal(d('   ', 9000), null, 'порожнє — без підказки');
  assert.equal(d('9 000', 9000), null); assert.equal(d('9 050', 9000), null, 'в межах 1%'); assert.equal(d('9 100', 9000), 9000, 'понад допуск');
  assert.equal(d('1 010', 1000), null, 'допуск 1% (10 ₴)'); assert.equal(d('1 011', 1000), 1000); assert.equal(d('102', 100), null, 'допуск не менше 2 ₴'); assert.equal(d('103', 100), 100);
  assert.equal(d('8 000', ''), null); assert.equal(d('8 000', null), null); assert.equal(d('сміття', 9000), null);
  const fn = SRC.slice(SRC.indexOf('function checkInstallmentDivergence'), SRC.indexOf('// Rev 2.2.2 BugFix — підставляє очікуване'));
  assert.match(fn, /Відрізняється від розрахунку \(\$\{fmt\(diff\)\}\) · <button type="button" class="bdr-diff-apply"/);
  assert.ok(!/очікуван|на \$\{|більше|менше/.test(fn), 'слова «очікуване» й «на N% більше» прибрано');
  assert.match(SRC, /idd-balance'\)\.dataset\.expected = est\.calcBefore != null \? est\.calcBefore : ''/, 'порівняння з розрахунком без цієї опори');
  assert.match(CSS, /\.bdr-diff-warning\{ display:none; font-size:var\(--fs-caption2\); color:var\(--color-warning\);/, 'тепле оформлення');
});

// ---- Rev 2.32.173 (OCH-FORM-3): фінальний макет — розміри, скло, стани ----
const FINAL = (function(){ const i = CSS.indexOf('Rev 2.32.173/174 (OCH-FORM-3'); const k = CSS.indexOf('*/', i) + 2; return CSS.slice(k, k + 5200); })();
test('фінальний макет: шторка r 28 зверху з відступом 14, ручка 36×5 (Rev 2.32.371, DS-4a: було 36×4), заголовок (логотип 32 r 8, назва 15/500, підзаголовок 11, закриття коло 30)', function(){
  assert.match(FINAL, /@media \(max-width:1279px\)\{\s*#installment-drawer\{ border-radius:var\(--r-xl\) var\(--r-xl\) var\(--radius-xl\) var\(--radius-xl\); padding:14px 14px 12px; \}/);
  assert.match(CSS, /\.drawer-handle::before\{ content:''; width:36px; height:5px;/);
  assert.match(FINAL, /#installment-drawer \.drawer-head-icon\{ width:32px; height:32px; border-radius:var\(--r-xs\);/);
  assert.match(FINAL, /#installment-drawer \.drawer-head h2\{ font-size:var\(--fs-subhead\); font-weight:500; \}/); assert.match(FINAL, /\.drawer-head-sub\{ font-size:var\(--fs-caption2\); \}/);
  assert.match(FINAL, /#installment-drawer \.drawer-close\{ width:30px; height:30px; border-radius:50%; \}/);
  assert.match(SRC, /idd-icon'\)\.innerHTML = bankIcon\(name, 32, true, 'installment'\)/);
});
test('фінальний макет без скла: поле 34 / r 12 / текст 14 / підпис 10 px; «Умови» — звичайне поле (34 / r 12, токени поля); сегмент 32 / r 12, повзунок r 10 --color-success; кнопки 40 / r 14; футер із лінією; «Видалити ОЧ» 12 px', function(){
  assert.match(FINAL, /\.och-form \.field input\{ height:34px; padding:0 12px; border-radius:var\(--r-s\); font-size:14px; \}/);
  assert.match(FINAL, /\.och-form \.field label\{ font-size:var\(--fs-caption2\); letter-spacing:\.5px; margin-bottom:3px; \}/);
  assert.match(FINAL, /\.och-form \.field\{ margin-bottom:8px; \}/); // Rev 2.32.541 (ЧИСТ-2): перевірку `.och-form .row-2{ gap:8px; }` прибрано: класу .row-2 у розмітці форми ОЧ давно немає, правило видалено як мертве.
  assert.match(FINAL, /html:root \.och-cond-row\{ height:34px; border:1\.5px solid var\(--line-strong\); border-radius:var\(--r-s\); padding:0 12px; background-color:var\(--ui-glass, var\(--surface\)\); box-shadow:inset 0 1px 2px rgba\(16,24,40,\.05\);/);
  assert.match(FINAL, /\.och-seg\.struct-tabs\{ height:32px; box-sizing:border-box; padding:2px; gap:2px; margin:0; border-radius:var\(--r-s\); border:1\.5px solid var\(--line-strong\); \}/);
  assert.match(FINAL, /\.och-seg \.struct-tab-btn\{ height:100%; padding:0 4px; border-radius:var\(--r-s\);/);
  assert.match(FINAL, /\.och-seg \.struct-tab-btn\.active\{ color:var\(--color-success\);/);
  assert.match(FINAL, /\.och-seg \.seg-indicator\{ border-radius:var\(--r-s\); background:var\(--color-success-bg\); border:1px solid var\(--color-success\); box-shadow:none; \}/);
  // Rev 2.32.462 (FORM-2): ряд дій і «Видалити ОЧ» — за стандартом форм (кнопки 50 / r --r-m, відступи 12/16 пт, без лінії); попередні правила нижче перекриті
  assert.match(CSS, /#installment-drawer\.drawer \.och-actions\{ gap:var\(--sp-3\); padding:var\(--sp-4\) 0 var\(--sp-3\); margin-top:var\(--sp-4\); margin-bottom:calc\(-1 \* var\(--sp-3\)\); bottom:-12px; border-top:0; \}/);
  assert.match(CSS, /#installment-drawer\.drawer \.och-actions > button\{ height:50px; border-radius:var\(--r-m\);/);
  assert.match(CSS, /#installment-drawer \.och-actions \.submit-btn\.debt\{ background:var\(--accent\); border:0; color:#fff; box-shadow:none; \}/);
});
test('без скла: жодних --och-glass-*, градієнтів, блиску й backdrop-filter у блоці форми ОЧ; сегменти — наявний компонент (initSegments: .struct-tabs у SEGMENT_SELECTOR), без власного .och-seg button', function(){
  const block = FINAL.slice(0, FINAL.indexOf('#installment-drawer .och-form .cdd-delete-link{ font-size:12px') + 200);
  assert.ok(!/och-glass|gradient|backdrop-filter/.test(block), 'без скла');
  assert.ok(!/--och-glass/.test(SRC), 'токени --och-glass-* прибрано');
  assert.ok(!/\.och-seg button/.test(CSS), 'власного компонента сегментів нема');
  assert.match(SRC, /const SEGMENT_SELECTOR = '\.struct-tabs, \.theme-toggle, \.n-days';/);
  assert.match(SRC, /b\.classList\.toggle\('active', on\);/);
});
test('фінальний макет: шторка r 28 зверху з відступом 14, ручка 36×5 (Rev 2.32.371, DS-4a: було 36×4), заголовок (логотип 32 r 8, назва 15/500, підзаголовок 11, закриття коло 30)', function(){
  assert.match(FINAL, /@media \(max-width:1279px\)\{\s*#installment-drawer\{ border-radius:var\(--r-xl\) var\(--r-xl\) var\(--radius-xl\) var\(--radius-xl\); padding:14px 14px 12px; \}/);
  assert.match(CSS, /\.drawer-handle::before\{ content:''; width:36px; height:5px;/);
  assert.match(FINAL, /#installment-drawer \.drawer-head-icon\{ width:32px; height:32px; border-radius:var\(--r-xs\);/);
  assert.match(FINAL, /#installment-drawer \.drawer-head h2\{ font-size:var\(--fs-subhead\); font-weight:500; \}/); assert.match(FINAL, /\.drawer-head-sub\{ font-size:var\(--fs-caption2\); \}/);
  assert.match(FINAL, /#installment-drawer \.drawer-close\{ width:30px; height:30px; border-radius:50%; \}/);
  assert.match(SRC, /idd-icon'\)\.innerHTML = bankIcon\(name, 32, true, 'installment'\)/);
});
test('стани: рядок «Умови» завжди показує значення (напр. «Наступного місяця · Вручну»); за замовчуванням за банком (ПУМБ: Наступного місяця · Вручну)', function(){
  const mk = () => { const els = { 'idd-cond-val': { textContent: '' }, 'idd-first': { getAttribute: () => 'next_month' }, 'idd-mode': { getAttribute: () => 'manual' } }; const c = buildSandbox({ document: { getElementById: id => els[id] || null } }, ['ochCondSummary', 'ochUpdateCondSummary']); c.ochUpdateCondSummary(); return els['idd-cond-val'].textContent; };
  assert.equal(mk(), 'Наступного місяця · Вручну');
  const d = g.ochDefaultSegments('ПУМБ Dyson'); assert.equal(g.ochCondSummary(d.firstPayment, d.payMode), 'Наступного місяця · Вручну');
  const m = g.ochDefaultSegments('Моно Ноутбук'); assert.equal(g.ochCondSummary(m.firstPayment, m.payMode), 'У день оформлення · Автоматично');
});

// Rev 2.32.473 (OCH-LABEL): заповнювач «—» малювався під першою літерою підпису порожнього поля; підписи вміщаються; проміжок тисяч у .mono такий, як у підсумках.
test('OCH-LABEL: у полях .ff немає placeholder; підпис «Залишок за банком до платежу», «Дата» з aria-label; word-spacing у .ff input.mono; будь-який підпис ОЧ з «…»', () => {
  const rows = SRC.match(/<div class="ff[^"]*">[\s\S]*?<\/div>/g) || [];
  assert.ok(rows.length >= 9);
  rows.forEach(r => assert.ok(!/placeholder=/.test(r), 'без placeholder: ' + r.slice(0, 60)));
  assert.ok(/<label for="idd-balance">Залишок за банком до платежу<\/label>/.test(SRC));
  assert.ok(/<label for="idd-start">Дата<\/label>[\s\S]{0,200}id="idd-start" aria-label="Дата оформлення"/.test(SRC));
  assert.ok(/\.ff input\.mono\{ word-spacing:-\.32em; \}/.test(SRC));
  assert.ok(/#installment-drawer \.ff label\{ right:var\(--sp-4\); overflow:hidden; text-overflow:ellipsis; \}/.test(SRC));
});
// Rev 2.32.599 (OCH-BANKDEF): назва банку без урахування регістру, пробілів, розділювачів і написань; типові умови перераховуються при введенні назви нової ОЧ, ручний вибір не перезаписується
test('OCH-BANKDEF: написання monobank / Монобанк / mono / PUMB / ПриватБанк / PrivatBank / «П У М Б» і ручний вибір', () => {
  const d = n => j(g.ochDefaultSegments(n));
  ['monobank', 'Монобанк Ноутбук', 'MONO bank', 'ПриватБанк', 'PrivatBank iPhone', 'Приват-24'].forEach(n => assert.deepEqual(d(n), { firstPayment: 'same_day', payMode: 'auto' }, n));
  ['PUMB', 'пумб', 'П У М Б Телефон', 'П.У.М.Б.', 'ПУМБ-Dyson'].forEach(n => assert.deepEqual(d(n), { firstPayment: 'next_month', payMode: 'manual' }, n));
  assert.deepEqual(d('Райф'), { firstPayment: 'same_day', payMode: 'manual' });
  assert.equal(typeof g.ochNameDefaultsPlan, 'function');
  // план: ставимо типові лише для нової ОЧ і лише для сегментів, яких користувач не торкався
  assert.deepEqual(j(g.ochNameDefaultsPlan('new', { first: false, mode: false }, 'ПУМБ Диван')), { first: 'next_month', mode: 'manual' });
  assert.deepEqual(j(g.ochNameDefaultsPlan('new', { first: true, mode: false }, 'Моно Диван')), { mode: 'auto' });
  assert.deepEqual(j(g.ochNameDefaultsPlan('new', { first: true, mode: true }, 'Моно Диван')), {});
  assert.deepEqual(j(g.ochNameDefaultsPlan('edit', { first: false, mode: false }, 'Моно Диван')), {});
});
