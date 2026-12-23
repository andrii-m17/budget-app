// FORM-1 (Rev 2.32.458): чисті функції стану шторки картки — «внесено/не внесено», підпис шапки, смуга «Використано», перемикач, «Боргу немає», кнопка створення.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
const c = buildSandbox({ monthLabel: function(k){ return 'грудень 2026'; }, formatThousands: function(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); } }, ['cardSheetSub', 'cardSheetUsage', 'cardSheetPaidVisible', 'cardSheetNoDebtVisible', 'cardSheetSummary', 'cardSheetMonthLabel', 'cardSheetSaveEnabled', 'foldToggleDecision']);
const j = function(v){ return JSON.parse(JSON.stringify(v)); };

test('підпис шапки: борг внесено — «Кредитна картка · платіж до N числа»; не внесено — «Ліміт X ₴ · платіж до N числа»; без ліміту й дня — «Кредитна картка»', function(){
  assert.equal(c.cardSheetSub(true, 50000, 25), 'Кредитна картка · платіж до 25 числа');
  assert.equal(c.cardSheetSub(false, 50000, 25), 'Ліміт 50 000 ₴ · платіж до 25 числа');
  assert.equal(c.cardSheetSub(false, 50000, null), 'Ліміт 50 000 ₴');
  assert.equal(c.cardSheetSub(false, null, 25), 'Кредитна картка · платіж до 25 числа');
  assert.equal(c.cardSheetSub(false, null, null), 'Кредитна картка');
  assert.equal(c.cardSheetSub(true, 50000, null), 'Кредитна картка');
});
test('смуга «Використано»: лише коли борг внесено, є ліміт і борг > 0', function(){
  assert.deepEqual(j(c.cardSheetUsage(true, 12400, 50000)), { show: true, pct: 25, fill: 0.248, over: false, text: '12 400 з 50 000 ₴' });
  assert.equal(c.cardSheetUsage(false, 12400, 50000).show, false, 'місяць не внесено');
  assert.equal(c.cardSheetUsage(true, 12400, null).show, false, 'ліміту нема');
  assert.equal(c.cardSheetUsage(true, 12400, 0).show, false);
  assert.equal(c.cardSheetUsage(true, 0, 50000).show, false, 'борг 0 — смуги нема');
  const o = c.cardSheetUsage(true, 60000, 50000); assert.equal(o.over, true); assert.equal(o.fill, 1); assert.equal(o.pct, 120);
});
test('перемикач «Мін. платіж внесено» видно лише коли борг > 0 (0 і порожнє — ні)', function(){
  assert.equal(c.cardSheetPaidVisible(1), true); assert.equal(c.cardSheetPaidVisible(12400), true);
  assert.equal(c.cardSheetPaidVisible(0), false); assert.equal(c.cardSheetPaidVisible(null), false); assert.equal(c.cardSheetPaidVisible(NaN), false);
});
test('«Боргу немає»: лише коли місяць не внесено і обидва поля порожні', function(){
  assert.equal(c.cardSheetNoDebtVisible(false, '', ''), true);
  assert.equal(c.cardSheetNoDebtVisible(false, ' ', ''), true);
  assert.equal(c.cardSheetNoDebtVisible(false, '0', '0'), true, 'Rev 2.32.727: кнопка лишається (вибрана)');
  assert.equal(c.cardSheetNoDebtVisible(false, '100', ''), true, 'Rev 2.32.727: висота форми не змінюється під час набору');
  assert.equal(c.cardSheetNoDebtVisible(true, '', ''), false, 'внесений місяць');
});
test('рядок «Картка: …» і підпис місяця', function(){
  assert.equal(c.cardSheetSummary(50000, 25), '50 000 ₴ · 25 число');
  assert.equal(c.cardSheetSummary(50000, null), '50 000 ₴');
  assert.equal(c.cardSheetSummary(null, null), 'Без ліміту');
  assert.equal(c.cardSheetMonthLabel(true, '2026-12'), 'Грудень 2026');
  assert.equal(c.cardSheetMonthLabel(false, '2026-12'), 'Грудень 2026 · не внесено');
});
test('«Додати картку» активна, коли є назва; редагування не залежить від назви', function(){
  assert.equal(c.cardSheetSaveEnabled('new', ''), false); assert.equal(c.cardSheetSaveEnabled('new', '   '), false);
  assert.equal(c.cardSheetSaveEnabled('new', 'Моно'), true); assert.equal(c.cardSheetSaveEnabled('edit', ''), true);
});
test('розмітка: без «×», підпис усередині поля (<label for>, без placeholder), мін. платіж — перемикач, ліміт необов\'язковий, «Скасувати» через requestCloseSheet', function(){
  const a = SRC.indexOf('id="card-debt-drawer"'), d = SRC.slice(a, SRC.indexOf('Редагування ОЧ (Drawer', a));
  assert.ok(d.indexOf('drawer-close') === -1, 'хрестика нема');
  ['cddfielda1', 'cdd-limit', 'cdd-payday', 'cdd-balance', 'cdd-minpay'].forEach(function(id){
    assert.ok(new RegExp('<label for="' + id + '">').test(d), id + ': label for'); assert.ok(!new RegExp('id="' + id + '"[^>]*placeholder').test(d), id + ': без placeholder');
  });
  assert.match(d, /id="cdd-paid" role="switch" aria-checked="false"/);
  assert.match(d, /requestCloseSheet\('card-debt-drawer','cancel'\)">Скасувати</);
  assert.match(d, /Борг і мінімальний платіж вносяться щомісяця у списку «Борги»\./);
  assert.match(d, /Видалити картку/);
  assert.match(SRC, /const limitRaw = document\.getElementById\('cdd-limit'\)\.value\.trim\(\);\n  const parsedLimit = limitRaw \? parseAmount\(limitRaw\) : null;/);
});
test('автофокус для «місяць не внесено» — наявний kbAutofocusOpen (клавіатурний модуль не чіпаємо); внесений місяць — без фокуса в полі', function(){
  const f = SRC.slice(SRC.indexOf('function cddFocus('), SRC.indexOf('function cddShow('));
  assert.match(f, /window\.kbAutofocusOpen\(drawer, el\)/);
  const o = SRC.slice(SRC.indexOf('function openCardDebtEditor('), SRC.indexOf('function closeCardDebtEditor('));
  assert.match(o, /if\(!existing\) cddFocus\('cdd-balance'\);/);
});

// FORM-COLLAPSE (Rev 2.32.461): згортний блок «Картка»
test('foldToggleDecision: згорнуто → open; розгорнуто без помилки → close; розгорнуто з помилкою → stay + flash поля', () => {
  assert.equal(JSON.stringify(c.foldToggleDecision(false, null)), JSON.stringify({ action: 'open' }));
  assert.equal(JSON.stringify(c.foldToggleDecision(false, 'cdd-limit')), JSON.stringify({ action: 'open' }));
  assert.equal(JSON.stringify(c.foldToggleDecision(true, null)), JSON.stringify({ action: 'close' }));
  assert.equal(JSON.stringify(c.foldToggleDecision(true, 'cdd-payday')), JSON.stringify({ action: 'stay', flash: 'cdd-payday' }));
});
test('FORM-COLLAPSE: у згорнутому рядку значення беруться з поточних (незбережених) полів; тап по заголовку не забирає фокус; нове відкриття згорнуте, створення розгорнуте', () => {
  const SRC = require('./extract').readIndexWithCss();
  assert.match(SRC, /cddEl\('cdd-cardrow-v'\)\.textContent = cardSheetSummary\(lim, dd\);/); // lim/dd читаються з полів (cddNum), не зі збереженого
  assert.match(SRC, /closest\('\.fold-head'\)[\s\S]{0,80}e\.preventDefault\(\)/);
  assert.match(SRC, /cddSetFold\(mode === 'new'\)/);
  assert.match(SRC, /id="cdd-cardrow" aria-expanded="false" aria-controls="cdd-cf"/);
});
