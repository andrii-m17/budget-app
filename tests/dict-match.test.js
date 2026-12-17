// Rev 2.32.588 (DICT-MATCH): слово словника збігається лише з початком слова (1–2 символи — лише ціле слово); довше виграє; порядок завантаження не впливає.
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const c = buildSandbox({ DICTIONARY: [], getCategoryType: function(n){ return n ? 'flex' : null; } }, ['dictMatch', 'keywordSuggestion', 'autocategorize']);
const W = (kw, cat, extra) => Object.assign({ kw: kw, cat: cat || 'C-' + kw, sub: null, createdAt: '2026-01-01T00:00:00Z', id: 'i-' + kw }, extra || {});
const L = [W('оч', 'ОЧ'), W('кава', 'Кава'), W('кафе', 'Кафе'), W('продукти', 'Продукти'), W('здоровʼя', 'Здоровʼя')];
const m = (t, list) => { const r = c.dictMatch(t, list || L); return r ? r.cat : null; };
test('X1: «Овочі» й «Булочка» не стають ОЧ; «ОЧ Телефон» і «оч.» — ОЧ', () => {
  assert.equal(m('Овочі'), null); assert.equal(m('Булочка'), null); assert.equal(m('Врочиста'), null);
  assert.equal(m('ОЧ Телефон'), 'ОЧ'); assert.equal(m('Телефон оч'), 'ОЧ'); assert.equal(m('Платіж (оч.)'), 'ОЧ'); assert.equal(m('оч'), 'ОЧ');
});
test('коротке слово: апостроф/буква після слова — не ціле слово', () => {
  assert.equal(m('оч’ю'), null); assert.equal(m('очі'), null);
});
test('слова від 3 символів — з початку слова; усередині слова не збігаються («Мінікафе» ≠ «кафе»)', () => {
  assert.equal(m('Мінікафе'), null); assert.equal(m('Кафе біля дому'), 'Кафе'); assert.equal(m('Кава з молоком'), 'Кава'); assert.equal(m('Продуктовий'), null); assert.equal(m('Продукти АТБ'), 'Продукти');
  assert.equal(m('Здоровʼя дитини'), 'Здоровʼя'); assert.equal(m('Підбір кав'), null);
});
test('«Каву» не збігається зі словом «кава» (так було й до 588: підрядка «кава» в «каву» немає) — без регресу', () => {
  assert.equal(m('Каву'), null);
});
test('X2: довше слово виграє незалежно від порядку; рівні за довжиною — за createdAt, далі id', () => {
  const a = W('кава', 'Коротка'), b = W('кава з молоком', 'Довга');
  assert.equal(m('Кава з молоком вранці', [a, b]), 'Довга'); assert.equal(m('Кава з молоком вранці', [b, a]), 'Довга');
  const x = W('обід', 'Старе', { createdAt: '2026-01-01T00:00:00Z', id: 'b' }), y = W('кава', 'Нове', { createdAt: '2026-02-01T00:00:00Z', id: 'a' });
  assert.equal(m('обід кава', [y, x]), 'Старе'); assert.equal(m('обід кава', [x, y]), 'Старе');
  const p = W('обід', 'P', { createdAt: '2026-01-01T00:00:00Z', id: 'a' }), q = W('кава', 'Q', { createdAt: '2026-01-01T00:00:00Z', id: 'b' });
  assert.equal(m('кава обід', [q, p]), 'P');
});
test('видалені слова пропускаються; фільтр активної категорії', () => {
  assert.equal(m('оч Телефон', [W('оч', 'ОЧ', { deletedAt: '2026-01-02T00:00:00Z' })]), null);
  assert.equal(c.dictMatch('Кафе', L, { isActive: (cat) => cat !== 'Кафе' }), null);
});
test('keywordSuggestion (Monobank) за тим самим правилом', () => {
  assert.equal(c.keywordSuggestion('Овочі', L, null), null);
  const r = c.keywordSuggestion('ОЧ Телефон', L, null); assert.equal(r.cat, 'ОЧ'); assert.equal(r.kw, 'оч');
  assert.equal(c.keywordSuggestion('Кава з молоком', L, (cat) => cat === 'Кава').cat, 'Кава');
});

test('апострофи (три види) — один знак у тексті й слові (правка перед пушем)', () => {
  const l1 = [{ kw: "п'ятірочка", cat: 'Їжа' }], l2 = [{ kw: 'п’ятірочка', cat: 'Їжа' }];
  assert.equal(m('П’ятірочка', l1), 'Їжа'); assert.equal(m("П'ятірочка", l2), 'Їжа'); assert.equal(m('Пʼятірочка', l1), 'Їжа');
});
test('autocategorize не підставляє видалену категорію, активну — підставляє', () => {
  const cc = buildSandbox({ DICTIONARY: [{ kw: 'кафе', cat: 'Видалена' }, { kw: 'піца', cat: 'Жива' }], CATEGORIES: [{ name: 'Видалена', active: false }, { name: 'Жива', active: true }] }, ['dictMatch', 'autocategorize', 'catIsActiveByName']);
  assert.equal(cc.autocategorize('Кафе'), null); assert.equal(cc.autocategorize('Піца').cat, 'Жива');
});
