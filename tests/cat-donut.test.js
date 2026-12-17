// Rev 2.32.388 (DS-5c-1): картка «Деталізація витрат» і кільця — чисті функції (розбивка, donutModel, колір, відсоток) та охоронні перевірки. Суми й назви вигадані. F9: відсотки від витрат місяця.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ctx = ex.buildSandbox({ escapeHtml: esc, balCatData: null }, ['largestRemainderPcts', 'catPctItem', 'CAT_NONE_KEY', 'CAT_NONE_LABEL', 'SUB_PAIR_SEP', 'restLabel', 'tileForName', 'splitLeadingEmoji', 'catBreakdown', 'donutModel', 'catPctText', 'catColorIndex', 'catColor', 'catRowHtml', 'stripLeadingEmoji', 'escapeAttr', 'fmt', 'DONUT_LABEL_MIN', 'DONUT_R', 'DONUT_SHADES']);
const j = code => JSON.parse(ex.evalInSandbox(ctx, 'JSON.stringify(' + code + ')'));
const exps = [
  { amount: 6900, category: '🛒 Продукти', subcategory: '' }, { amount: 4800, category: '🛒 Продукти', subcategory: '🏪 Супермаркет' }, { amount: 2100, category: '🛒 Продукти', subcategory: '🥬 Ринок' },
  { amount: 1900, category: '🍔 Харчування', subcategory: '☕️ Кафе' }, { amount: 1000, category: '🍔 Харчування', subcategory: '🍕 Доставка' }, { amount: 500, category: '🚌 Транспорт', subcategory: '' }
];

test('іконка позиції — за правилом «Структури» (tileForName): емодзі з початку назви, без емодзі — перша літера; крапки «•» немає', () => {
  const b = j('catBreakdown(' + JSON.stringify([{ amount: 100, category: '🛒 Продукти', subcategory: '☕️ Кафе' }, { amount: 90, category: 'Інше', subcategory: 'пальне' }, { amount: 80, category: '', subcategory: '' }]) + ')');
  assert.equal(b.cats.find(c => c.name === 'Продукти').icon, '🛒'); assert.equal(b.cats.find(c => c.name === 'Інше').icon, 'І', 'без емодзі — перша літера (велика)');
  assert.equal(b.subs.find(c => c.name === 'Кафе').icon, '☕️'); assert.equal(b.subs.find(c => c.name === 'пальне').icon, 'П');
  assert.equal(b.subs.find(c => c.key === 'n:'), undefined, 'Rev 2.32.398 (FIX-SUB): рядка «Без підкатегорії» немає'); assert.ok(b.cats.every(c => c.icon && c.icon !== '•') && b.subs.every(c => c.icon !== '•'));
  const SRC_JS = SRC.slice(SRC.indexOf('===== Rev 2.32.388 (DS-5c-1)'));
  assert.ok(!/'•'/.test(SRC_JS.slice(0, SRC_JS.indexOf("(window.__MT_FILES"))), 'символу «•» як іконки в коді картки немає');
});

test('catBreakdown: суми категорій і підкатегорій (разом із «Без підкатегорії») збігаються з сумою витрат; батько — категорія з більшою сумою', () => {
  const b = j('catBreakdown(' + JSON.stringify(exps) + ')');
  const total = exps.reduce((s, e) => s + e.amount, 0);
  assert.equal(b.total, total);
  assert.equal(b.cats.reduce((s, c) => s + c.sum, 0), total); assert.equal(b.subs.reduce((s, c) => s + c.sum, 0), total - 7400, 'Rev 2.32.398: підкатегорії = витрати з підкатегорією (без «Без підкатегорії»)'); assert.equal(b.subTotal, total - 7400);
  assert.deepEqual(b.cats.map(c => c.name), ['Продукти', 'Харчування', 'Транспорт']); assert.deepEqual(b.cats.map(c => c.sum), [13800, 2900, 500]);
  assert.ok(!b.subs.some(s => s.key === 'n:' || s.name === 'Без підкатегорії'));
  assert.equal(b.subs.find(s => s.name === 'Кафе').parent, '🍔 Харчування'); assert.equal(b.subs.find(s => s.name === 'Кафе').icon, '☕️');
  // підкатегорія під двома категоріями: батько — та, де більше
  const two = j('catBreakdown(' + JSON.stringify([{ amount: 100, category: 'A', subcategory: 'X' }, { amount: 900, category: 'B', subcategory: 'X' }]) + ')');
  assert.equal(two.subs[0].parent, 'B');
});
test('catBreakdown: порожньо, суми ≤ 0 і нечислові ігноруються, без категорії — «Без категорії»', () => {
  assert.deepEqual(j('catBreakdown([])'), { total: 0, subTotal: 0, cats: [], subs: [] }); assert.deepEqual(j('catBreakdown(undefined)'), { total: 0, subTotal: 0, cats: [], subs: [] });
  const b = j('catBreakdown(' + JSON.stringify([{ amount: 0, category: 'A' }, { amount: -5, category: 'A' }, { amount: 'x', category: 'A' }, { amount: 700, category: '', subcategory: '' }]) + ')');
  assert.equal(b.total, 700); assert.equal(b.cats.length, 1); assert.equal(b.cats[0].name, 'Не визначено'); assert.equal(b.subs.length, 0, 'без підкатегорій — порожній список підкатегорій'); assert.equal(b.subTotal, 0);
});

test('donutModel: частки в сумі 100 %, відсортовано, межа підпису 7 %, дуги без перекриття', () => {
  const items = [['a', 5000], ['b', 3000], ['c', 1000], ['d', 700], ['e', 300]].map(([k, s]) => ({ key: k, name: k, sum: s }));
  const m = j('donutModel(' + JSON.stringify(items) + ')');
  assert.equal(m.empty, false); assert.equal(m.total, 10000); assert.equal(m.count, 5); assert.equal(m.segs.length, 5);
  assert.ok(Math.abs(m.segs.reduce((s, x) => s + x.share, 0) - 100) < 1e-9);
  assert.deepEqual(m.segs.map(s => s.pct), [50, 30, 10, 7, 3]);
  assert.deepEqual(m.segs.map(s => s.label), [true, true, true, true, false], '7 % уже з підписом, 3 % — без');
  assert.ok(Math.abs(m.segs[0].offset + 0.4) < 1e-9, 'перший сектор: зсув −0,4 (півзазору)');
  for (let i = 1; i < m.segs.length; i++) assert.ok(m.segs[i].offset < m.segs[i - 1].offset, 'зсуви зростають за модулем');
  m.segs.forEach(s => assert.ok(Math.abs(Math.hypot(s.lx - 104, s.ly - 104) - 80.9) < 1e-6, 'підпис на радіусі 80,9'));
  const edge = j('donutModel([{key:"x",name:"x",sum:693},{key:"y",name:"y",sum:9307}])'); // 6,93 % і 93,07 %
  assert.equal(edge.segs.find(s => s.key === 'x').label, false, '6,93 % < 7 %');
  assert.equal(j('donutModel([{key:"x",name:"x",sum:70},{key:"y",name:"y",sum:930}])').segs.find(s => s.key === 'x').label, true, 'рівно 7 %');
});
test('donutModel: топ-5 + «Решта» (у «Решті» щонайменше дві позиції); шоста сама лишається під назвою; частки = 100', () => {
  const mk = n => Array.from({ length: n }, (_, i) => ({ key: 'k' + i, name: 'n' + i, sum: 1000 - i * 10 }));
  const six = j('donutModel(' + JSON.stringify(mk(6)) + ')'); assert.equal(six.segs.length, 6); assert.equal(six.segs.some(s => s.other), false, 'в «Решті» була б одна позиція — лишаємо назву');
  const seven = j('donutModel(' + JSON.stringify(mk(7)) + ')'); assert.equal(seven.segs.length, 6); const o = seven.segs[5];
  assert.equal(o.other, true); assert.equal(o.key, '__other'); assert.equal(o.name, 'Ще 2 категорії'); assert.deepEqual(o.restKeys, ['k5', 'k6']); assert.equal(o.sum, (1000 - 50) + (1000 - 60));
  assert.ok(Math.abs(seven.segs.reduce((s, x) => s + x.share, 0) - 100) < 1e-9); assert.equal(seven.count, 7);
  const many = j('donutModel(' + JSON.stringify(mk(40)) + ')'); assert.equal(many.segs.length, 6); assert.equal(many.segs[5].restKeys.length, 35);
  // багато дрібних: усі дрібні в «Решта»
  const tiny = j('donutModel(' + JSON.stringify([{ key: 'big', name: 'big', sum: 10000 }].concat(Array.from({ length: 8 }, (_, i) => ({ key: 't' + i, name: 't', sum: 10 })))) + ')');
  assert.equal(tiny.segs[0].key, 'big'); assert.ok(tiny.segs.some(s => s.other));
});
test('donutModel: порожньо, нульові й від\'ємні суми, одна категорія (суцільне кільце без зазору)', () => {
  assert.deepEqual(j('donutModel([])'), { total: 0, covered: 0, count: 0, empty: true, segs: [] }); assert.equal(j('donutModel(undefined).empty'), true);
  assert.equal(j('donutModel([{key:"a",name:"a",sum:0},{key:"b",name:"b",sum:-5}]).empty'), true);
  const one = j('donutModel([{key:"a",name:"a",sum:1234}])'); assert.equal(one.segs.length, 1); assert.equal(one.segs[0].pct, 100); assert.equal(one.segs[0].dash, 100, 'без зазору'); assert.equal(one.segs[0].offset, 0); assert.equal(one.segs[0].label, true);
  const tinyOne = j('donutModel([{key:"a",name:"a",sum:99999},{key:"b",name:"b",sum:1}])'); assert.ok(tinyOne.segs[1].dash >= 0.3, 'мінімальна дуга 0,3');
});

test('catPctText: ціле, «<1%» для дуже малих, порожньо без витрат; частка від суми витрат (F9), а не доходу', () => {
  assert.equal(j('catPctText(6900,23600)'), '29%'); assert.equal(j('catPctText(1,10000)'), '<1%'); assert.equal(j('catPctText(10,0)'), ''); assert.equal(j('catPctText(23600,23600)'), '100%');
  const m = SRC.slice(SRC.indexOf('function catRowHtml'), SRC.indexOf('function syncCatSegs'));
  assert.ok(/catPctItem\(item, balCatData\.total\)/.test(m) && !/totalIncome/.test(m));
});

test('колір: категорії --k1…--k5 за рангом, «Решта» й решта --k6; підкатегорія — відтінок кольору категорії 100/64/42 %; без батька --k6', () => {
  assert.equal(j('catColorIndex(0)'), 1); assert.equal(j('catColorIndex(4)'), 5); assert.equal(j('catColorIndex(5)'), 6); assert.equal(j('catColorIndex(30)'), 6);
  const cats = [{ key: 'c:A' }, { key: 'c:B' }], subs = [{ key: 's:1', parent: 'A' }, { key: 's:2', parent: 'A' }, { key: 's:3', parent: 'A' }, { key: 's:4', parent: 'A' }, { key: 's:5', parent: 'B' }, { key: 's:6', parent: '' }];
  const c = (it, mode) => j('catColor(' + JSON.stringify(it) + ',"' + mode + '",' + JSON.stringify(cats) + ',' + JSON.stringify(subs) + ')');
  assert.equal(c({ key: 'c:A' }, 'cat'), 'var(--k1)'); assert.equal(c({ key: 'c:B' }, 'cat'), 'var(--k2)'); assert.equal(c({ key: '__other', other: true }, 'cat'), 'var(--k6)');
  assert.equal(c({ key: 's:1', parent: 'A' }, 'sub'), 'color-mix(in srgb, var(--k1) 100%, var(--surface))');
  assert.equal(c({ key: 's:2', parent: 'A' }, 'sub'), 'color-mix(in srgb, var(--k1) 64%, var(--surface))');
  assert.equal(c({ key: 's:3', parent: 'A' }, 'sub'), 'color-mix(in srgb, var(--k1) 42%, var(--surface))'); assert.equal(c({ key: 's:4', parent: 'A' }, 'sub'), 'color-mix(in srgb, var(--k1) 42%, var(--surface))', 'четверта й далі — 42 %');
  assert.equal(c({ key: 's:5', parent: 'B' }, 'sub'), 'color-mix(in srgb, var(--k2) 100%, var(--surface))'); assert.equal(c({ key: 's:6', parent: '' }, 'sub'), 'var(--k6)');
});

test('рядок: назви й ключі екрановано (HTML-подібний текст не потрапляє розміткою)', () => {
  const out = ex.evalInSandbox(ctx, "balCatData = { total: 1000 }; catRowHtml({ key: 'c:<img src=x onerror=alert(1)>', name: '<script>x</script>', sum: 500, icon: '<b>', parent: '' }, 500, 'cat', '', false)");
  assert.ok(!/<script>|<img |<b>/.test(out), out); assert.ok(out.includes('&lt;script&gt;')); assert.ok(/data-k="c:&lt;img/.test(out));
});

test('розмітка: картка після плиток і перед «Звичкою», старі таблиці категорій і підкатегорій прибрано; шторка без полів; сегмент і лінії', () => {
  ['card-categories', 'card-subcategories', 'categories-body', 'subcategories-body', 'categories-trigger', 'subcategories-trigger'].forEach(id => assert.ok(!HTML.includes('id="' + id + '"'), id));
  assert.ok(!HTML.includes('id="card-reducible"') && HTML.includes('id="bal-pot-card"'), 'Rev 2.32.390 (DS-5c-2): таблицю «Потенціал економії» замінено карткою');
  const iPair = HTML.indexOf('id="bal-pair"'), iCat = HTML.indexOf('id="bal-cat-card"'), iHab = HTML.indexOf('id="bal-pot-card"');
  assert.ok(iPair > 0 && iPair < iCat && iCat < iHab, 'порядок: Борг|ОЧ → Деталізація → решта');
  const a = HTML.indexOf('id="bal-sheet-cats" role="dialog"'); const d = HTML.slice(a, HTML.indexOf('</div>\n<', a + 10));
  assert.ok(/aria-modal="true" inert>/.test(d.slice(0, 200)) && !/<(input|textarea|select)\b/.test(d));
  assert.ok(/'bal-sheet-cats': 'closeCatsSheet'/.test(fs.readFileSync(path.join(__dirname, '..', 'js', 'sheets.js'), 'utf8')));
  ['openCatsSheet', 'closeCatsSheet', 'setCatMode', 'renderCatCard', 'renderBalDonut', 'applyCatSel', 'selectCat'].forEach(f => assert.ok(SRC.includes('function ' + f + '('), f));
});
test('охоронне: анімація дуги вимикається при «зменшити рух» (JS і CSS); кільце — окреме для кожного режиму; клік через делегування, без inline-обробників з даними', () => {
  assert.ok(/if\(motionReduced\(\)\) finish\(\);/.test(SRC));
  const css = ex.readAppCss(); assert.ok(/@media \(prefers-reduced-motion: reduce\)\{[^]*\.bal-sg/.test(css.slice(css.indexOf('===== Rev 2.32.388'))) || /\.bal-sg, \.bal-seg2 \.ind\{ transition:none; \}/.test(css));
  const m = SRC.slice(SRC.indexOf('function catRowHtml'), SRC.indexOf('function syncCatSegs')); assert.ok(!/onclick=/.test(m), 'рядок без inline-обробника');
  assert.ok(/const items = balCatItems\(\), model = donutModel\(items, 5, balCatBase\(\)\)/.test(SRC), 'кільце будується з позицій поточного режиму');
});

test('FIX-1119 п.6: donutModel з базою — відсотки від усіх витрат, але сектори ділять ВСЕ коло між собою (без доріжки)', () => {
  const items = [{ key: 's:a', name: 'a', sum: 2000 }, { key: 's:b', name: 'b', sum: 1000 }];
  const m = j('donutModel(' + JSON.stringify(items) + ', 5, 10000)');
  assert.equal(m.total, 10000); assert.equal(m.covered, 3000);
  assert.deepEqual(m.segs.map(s => s.pct), [20, 10], 'відсотки — від усіх витрат (рішення 18.11)');
  assert.ok(Math.abs(m.segs.reduce((s, x) => s + x.arc, 0) - 100) < 1e-9, 'дуги займають 100 % кола');
  assert.ok(Math.abs(m.segs[0].arc - 66.6667) < 1e-3 && Math.abs(m.segs[1].arc - 33.3333) < 1e-3, 'дуга = частка серед підкатегорій');
  assert.ok(Math.abs(m.segs[0].dash - (m.segs[0].arc - 0.8)) < 1e-9, 'довжина дуги з arc, не з share');
  const one = j('donutModel([{ key: "s:a", name: "a", sum: 2500 }], 5, 10000)');
  assert.equal(one.segs[0].dash, 100, 'одна підкатегорія займає все коло'); assert.equal(one.segs[0].pct, 25, 'а відсоток усе одно від усіх витрат');
  const full = j('donutModel([{ key: "c:a", name: "a", sum: 2500 }], 5)');
  assert.equal(full.segs[0].dash, 100, 'без бази поведінка незмінна');
  const cat = j('donutModel([{ key: "c:a", name: "a", sum: 600 }, { key: "c:b", name: "b", sum: 400 }])');
  assert.deepEqual(cat.segs.map(s => [s.share, s.arc]), [[60, 60], [40, 40]], 'категорії: arc = share');
});
test('FIX-1119 п.6–7: сірої доріжки немає в рендері; підпис — емодзі й % з відступом; видно лише коли дуга ≥ межі', () => {
  const fn = SRC.slice(SRC.indexOf('function renderBalDonut'), SRC.indexOf('function catsSheetHtml'));
  assert.ok(!/bal-track/.test(fn), 'доріжка прибрана');
  assert.match(SRC, /\.bal-dl\{ gap:var\(--sp-1\); \}/);
  const m = j('donutModel([{ key: "s:a", name: "a", sum: 9400 }, { key: "s:b", name: "b", sum: 600 }], 5, 100000)');
  assert.deepEqual(m.segs.map(s => s.label), [true, false], 'дуга 6 % вужча за межу 7 % — підпису немає');
  assert.ok(m.segs[1].arc < 7 && m.segs[0].arc > 90);
});

// Rev 2.32.612 (CAT-PAIR-VIEW) X1: пара «категорія + підкатегорія», службові ключі, «Ще N категорій».
test('X1: однакові підкатегорії різних категорій — два рядки; службова «Не визначено» окремо від власної «Без категорії»', () => {
  const b = ctx.catBreakdown([
    { category: 'Продукти', subcategory: 'Щоденні', amount: 600 }, { category: 'Транспорт', subcategory: 'Щоденні', amount: 350 },
    { category: '', amount: 300 }, { category: '🧾 Без категорії', amount: 700 }]);
  const subs = JSON.parse(JSON.stringify(b.subs));
  assert.equal(subs.length, 2); assert.deepEqual(subs.map(s => [s.parent, s.sum]), [['Продукти', 600], ['Транспорт', 350]]);
  assert.equal(new Set(subs.map(s => s.key)).size, 2);
  const cats = JSON.parse(JSON.stringify(b.cats));
  assert.equal(cats.length, 4, 'Продукти, Транспорт, Не визначено, власна Без категорії');
  assert.equal(cats.find(c => c.name === 'Не визначено').sum, 300);
  assert.equal(cats.find(c => c.name === 'Без категорії').sum, 700);
});
test('X1: «Ще N категорій» — відмінювання', () => {
  assert.equal(ctx.restLabel(2), 'Ще 2 категорії'); assert.equal(ctx.restLabel(5), 'Ще 5 категорій'); assert.equal(ctx.restLabel(21), 'Ще 21 категорія'); assert.equal(ctx.restLabel(12), 'Ще 12 категорій');
});

// Rev 2.32.615 (ROUND-PACE) X6: частки найбільшого залишку, симетрична зміна, 1,5k, річна оцінка без проміжного округлення, «на день» вниз.
const ctx2 = ex.buildSandbox({}, ['largestRemainderPcts', 'percentChange', 'barLabel', 'typicalMonth', 'roundSym', 'freePerDay', 'daysLeftCount']);
test('X6: частки 49,5 + 50,5 дають 100 %, а не 101', () => {
  const p = JSON.parse(JSON.stringify(ctx2.largestRemainderPcts([495, 505], 1000)));
  assert.equal(p[0] + p[1], 100);
  const q = JSON.parse(JSON.stringify(ctx2.largestRemainderPcts([333, 333, 334], 1000)));
  assert.equal(q.reduce((s, x) => s + x, 0), 100);
});
test('X6: +0,5 % і −0,5 % симетрично', () => {
  assert.equal(ctx2.percentChange(1005, 1000), 1); assert.equal(ctx2.percentChange(995, 1000), -1);
  assert.equal(ctx2.percentChange(1000, 1000), 0);
});
test('X6: підписи стовпців 1 499 → 1,5k; 2 000 → 2k; 400 → 400', () => {
  assert.equal(ctx2.barLabel(1499), '1,5k'); assert.equal(ctx2.barLabel(2000), '2k'); assert.equal(ctx2.barLabel(400), '400');
});
test('X6: річна оцінка 49 ₴ × 3 місяці = ≈588 ₴ (без проміжного округлення до 100)', () => {
  assert.equal(JSON.parse(JSON.stringify(ctx2.typicalMonth([49, 49, 49]))).year, 588);
});
test('X7: «на день» 255 на 17 днів = 15 ₴ (вниз)', () => {
  assert.equal(ctx2.freePerDay(255, { N: 30, T: 14, phase: 'current' }), 15);
});

test('рев\'ю 612–616: частка < 1 % показується «<1%», навіть якщо розподіл залишків дав 1; відсотки кільця збігаються з рядками', () => {
  assert.equal(ctx.catPctItem({ sum: 4, pct: 1 }, 1000), '<1%');
  const b = ctx.catBreakdown([{ category: 'A', amount: 495 }, { category: 'B', amount: 505 }]);
  const d = JSON.parse(JSON.stringify(ctx.donutModel(b.cats, 5, b.total)));
  assert.deepEqual(d.segs.map(s => s.pct), JSON.parse(JSON.stringify(b.cats)).map(c => c.pct));
});
