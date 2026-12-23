// DATA-EDGE-2 (Rev 2.32.680–685): П1 рівень підкатегорії, П2 категорія платежу ОЧ, П3 порядок потенціалу, П4 «Дохід ще не внесено», П5 кеш графіків і тренд, П6 Delete перед пробілом. Синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();
const J = v => JSON.parse(JSON.stringify(v));

test('П1: сервер змінив і назву, і категорію підкатегорії — рівень переноситься з пари старої категорії', () => {
  const A = '🅰 Кат', B = '🅱 Кат', OLD = '🍎 Стара', NEW = '🍏 Нова';
  const P = {}; P[A + '|' + OLD] = { label: 'Низький', score: 0.25 };
  const st = { expenses: [], SUBCATEGORIES: [{ name: NEW, category: B, active: true }], DICTIONARY: [], SUBCATEGORY_PRIORITY: P };
  const g = ex.buildSandbox(st, ['cascadeTaxonomyRename', 'subPrioKey']);
  const info = g.cascadeTaxonomyRename('subcategory', OLD, NEW, B, A);
  assert.equal(info.priority, true);
  assert.deepEqual(J(st.SUBCATEGORY_PRIORITY), { [B + '|' + NEW]: { label: 'Низький', score: 0.25 } });
});
test('П1: лише зміна категорії (назва та сама) теж переносить рівень; без prevCat поведінка як раніше', () => {
  const A = '🅰 Кат', B = '🅱 Кат', N = '🍎 Назва';
  const P = {}; P[A + '|' + N] = { label: 'Високий', score: 1 };
  const st = { expenses: [], SUBCATEGORIES: [{ name: N, category: B, active: true }], DICTIONARY: [], SUBCATEGORY_PRIORITY: P };
  const g = ex.buildSandbox(st, ['cascadeTaxonomyRename', 'subPrioKey']);
  g.cascadeTaxonomyRename('subcategory', N, N, B, A);
  assert.ok(st.SUBCATEGORY_PRIORITY[B + '|' + N] && !st.SUBCATEGORY_PRIORITY[A + '|' + N]);
  const st2 = { expenses: [], SUBCATEGORIES: [], DICTIONARY: [], SUBCATEGORY_PRIORITY: { [A + '|' + N]: { label: 'Низький', score: 0.25 } } };
  const g2 = ex.buildSandbox(st2, ['cascadeTaxonomyRename', 'subPrioKey']);
  assert.equal(g2.cascadeTaxonomyRename('subcategory', N, N, A).priority, false);
});
test('П1: збереження не записує рівень, якого не було й який користувач не змінював; pull передає стару категорію', () => {
  assert.match(SRC, /if\(curPrio \|\| priorityTouched \|\| priorityLabel !== currentPriority\) SUBCATEGORY_PRIORITY\[subPrioKey\(newCategory, newName\)\]/);
  assert.match(SRC, /cascadeTaxonomyRename\('subcategory', oldNameS, row\.name, parentCat\.name, oldCatS\)/);
});

test('П2: категорія платежу ОЧ — (1) останній платіж цієї ОЧ, (2) за назвою, (3) порожньо; категорія чернетки не підставляється', () => {
  const g = ex.buildSandbox({}, ['ochPayCategoryFor']);
  const acc = { name: 'ОЧ-1', cloudId: 'i1' };
  const cats = [{ name: '🏦 Оплати Частинами', active: true }, { name: '🛒 Своя', active: true }, { name: '🗑 Стара', active: false }];
  const subs = [{ name: '🧾 Під', category: '🛒 Своя', active: true }];
  const exps = [
    { date: '2026-10-05', category: '🏦 Оплати Частинами', subcategory: '', linkedInstallmentId: 'i1' },
    { date: '2026-11-05', category: '🛒 Своя', subcategory: '🧾 Під', linkedInstallmentId: 'i1', createdAt: 'x' },
    { date: '2026-12-01', category: '🛒 Своя', subcategory: '🧾 Під', linkedInstallmentId: 'i2' },
    { date: '2026-12-02', category: '🗑 Стара', linkedInstallmentId: 'i1' },
    { date: '2026-12-03', category: '🛒 Своя', linkedInstallmentId: 'i1', deletedAt: 'z' },
  ];
  assert.deepEqual(J(g.ochPayCategoryFor(acc, exps, cats, subs)), { cat: '🛒 Своя', sub: '🧾 Під', source: 'history' });
  assert.deepEqual(J(g.ochPayCategoryFor(acc, [], cats, subs)), { cat: '🏦 Оплати Частинами', sub: '', source: 'default' });
  assert.equal(g.ochPayCategoryFor(acc, [], [{ name: '🛒 Своя', active: true }], subs), null);
  // після перейменування категорії каскад уже перейменував витрати: (1) знаходить нову назву
  const renamed = exps.map(e => Object.assign({}, e, e.category === '🛒 Своя' ? { category: '🛍 Нова назва' } : {}));
  const cats2 = [{ name: '🛍 Нова назва', active: true }];
  assert.equal(g.ochPayCategoryFor(acc, renamed, cats2, []).cat, '🛍 Нова назва');
});
test('П2: обидва входи («Внести» з «Платежів» і «Оплатити» з картки ОЧ) користуються одним вибором і очищують чернетку', () => {
  assert.ok((SRC.match(/ochPayCategoryFor\(/g) || []).length >= 3);
  assert.ok(!/c\.name\s*===?\s*'🏦 Оплати Частинами'/.test(SRC.replace(/function ochPayCategoryFor[\s\S]*?\n}\n/, '')), 'буквальної назви поза helper немає');
});

test('П3: потенціал не залежить від порядку введення (рівні зважені суми)', () => {
  const prio = { 'К|Високий': { label: 'Високий', score: 1 }, 'К|Середній': { label: 'Середній', score: 0.65 }, 'К|Низький': { label: 'Низький', score: 0.25 } };
  const mk = (sub, amount) => ({ category: 'К', subcategory: sub, amount });
  // 5-те місце ділять дві підкатегорії з однаковою зваженою сумою 650 (650×1 і 1000×0,65): раніше обирала перша введена
  const base = [mk('Високий', 650), mk('Середній', 1000), mk('Низький', 4000), mk('Е', 900), mk('Є', 700), mk('Ж', 800)];
  prio['К|Е'] = prio['К|Є'] = prio['К|Ж'] = { label: 'Високий', score: 1 };
  const g = ex.buildSandbox({}, ['savingsPotential', 'subPrioKey', 'subPriorityOf']);
  const a = J(g.savingsPotential(base, prio));
  const b = J(g.savingsPotential(base.slice().reverse(), prio));
  assert.equal(a.total, b.total);
  assert.deepEqual(a.items.map(i => i.name), b.items.map(i => i.name));
  // порядок за рівних зважених: сума спадно (Середній 1000 перед Високим 650)
  assert.ok(a.items.some(i => i.name === 'Середній') && !a.items.some(i => i.name === 'Високий'), 'за рівних — більша сума');
});
test('П3: формула F7 не змінена — топ-5 за сума × коефіцієнт, total = сума сум', () => {
  const prio = { 'К|А': { label: 'Високий', score: 1 }, 'К|Б': { label: 'Низький', score: 0.25 } };
  const g = ex.buildSandbox({}, ['savingsPotential', 'subPrioKey', 'subPriorityOf']);
  const r = J(g.savingsPotential([{ category: 'К', subcategory: 'А', amount: 200 }, { category: 'К', subcategory: 'Б', amount: 800 }, { category: 'К', subcategory: 'Без рівня', amount: 999 }], prio));
  assert.equal(r.total, 1000); assert.equal(r.items.length, 2);
});

test('П4: дохід не внесено (0) при витратах — «Дохід ще не внесено» замість суми; частковий і явний дохід — як раніше', () => {
  assert.match(SRC, /const noIncome = income === 0 && spent > 0;/);
  assert.match(SRC, /noIncome \? 'Дохід ще не внесено'/);
  assert.match(SRC, /lastDashSavings = \(totalIncome === 0 && totalExpense > 0\) \? null : savings;/);
  assert.match(SRC, /\.bal-big\.noinc\{/);
});

test('П5: підпис кешу мініграфіків містить місяці точок; тренд у «Додати частину» оновлюється з даними', () => {
  assert.match(SRC, /chartSignature\(\[vals, pts\.map\(function\(t\)\{ return t\.m; \}\), def, host\.clientWidth\]\)/);
  assert.match(SRC, /incSheet\.mode === 'add'\)\{[\s\S]*?incSheet\.series = incomeSeries\([\s\S]*?incSheetChartRender\(false\);[\s\S]*?return;/);
});

test('П6: Delete перед пробілом групування перескакує його й видаляє наступну цифру', () => {
  const g = ex.buildSandbox({}, ['amountDeleteForward']);
  assert.deepEqual(J(g.amountDeleteForward('1\u00A0484', 1)), { value: '184', caret: 1 });
  assert.deepEqual(J(g.amountDeleteForward('12 345 678', 6)), { value: '12 34578', caret: 6 });
  assert.equal(g.amountDeleteForward('1\u00A0484', 0), null);
  assert.equal(g.amountDeleteForward('1\u00A0484', 5), null);
  assert.equal(g.amountDeleteForward('1\u00A0', 1), null);
  assert.match(SRC, /e\.inputType === 'deleteContentForward'/);
});

test('П7: у кнопці «За графіком» — SVG-іконка (currentColor, aria-hidden), а не символ «↺»', () => {
  const body = SRC.slice(SRC.indexOf('function renderPayDateHint'), SRC.indexOf('function renderPayDateHint') + 1500);
  assert.ok(!/b\.textContent = '↺/.test(body));
  assert.match(body, /setAttribute\('stroke', 'currentColor'\)/); assert.match(body, /setAttribute\('aria-hidden', 'true'\)/);
  assert.match(SRC, /\.pay-date-hint \.pay-hint-ic\{ width:1\.1em; height:1\.1em;/);
});

test('П1 (доробка): явний вибір «Середній» у підкатегорії без рівня записується; без дотику — ні', () => {
  assert.match(SRC, /if\(curPrio \|\| priorityTouched \|\| priorityLabel !== currentPriority\) SUBCATEGORY_PRIORITY/);
  assert.match(SRC, /onSave\(v\.name, v\.category, v\.priority, v\.priorityTouched\)/);
  assert.match(SRC, /\['change', 'input', 'click'\]\.forEach\(function\(t\)\{ sel\.addEventListener\(t, function\(\)\{ api\.touched = true; \}\); \}\)/);
  assert.equal((SRC.match(/\[k \+ 'Touched'\] = !!picks\[k\]\.touched/g) || []).length, 2);
});
test('П4 (доробка): без доходу — «Витрачено X ₴», без «з 0 ₴»', () => {
  assert.match(SRC, /Витрачено <b>' \+ fmtPlain\(spent\) \+ '<\/b>' \+ \(noIncome \? ' ₴' : ' з ' \+ fmt\(income\)\)/);
});
test('П8: manual-flag не малює помаранчеву рамку й фон; клас і захист від автокласифікатора лишаються', () => {
  const css = ex.readAppCss();
  assert.ok(!/manual-flag\s*\{[^}]*(color-warning|border-color)/.test(css), 'правила manual-flag без warning');
  assert.ok(!/select:not\(\.manual-flag\)/.test(css));
  assert.match(SRC, /function catLocked\(sel\)\{ return sel\.classList\.contains\('manual-flag'\) \|\| sel\.classList\.contains\('manual-none'\); \}/);
  assert.match(SRC, /function markManual\(isManual\)\{[\s\S]*?classList\.add\('manual-flag'\)/);
});
