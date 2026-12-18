// Rev 2.32.647 (LABELS-NAME): буква аватара за графемним кластером; банки за нормалізованою назвою (синтетичні дані).
const test = require('node:test'); const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const ctx = buildSandbox({ __bankIconSeq: 0, stripLeadingEmoji: x => x }, ['avatarLetter', 'bankKeyText', 'bankIcon', 'EMPTY_STATE_ICONS']);
test('avatarLetter: емодзі пропускається, діакритика не ріжеться, порожнє → ?', () => {
  assert.equal(ctx.avatarLetter('🌿 Олена'), 'О');
  assert.equal(ctx.avatarLetter('олена'), 'О');
  assert.equal(ctx.avatarLetter('І\u0308ван'), '\u0407'); // І + діакритика складається в «Ї», а не обрізається до «І»
  assert.equal(ctx.avatarLetter('  anna@example.com'), 'A');
  assert.equal(ctx.avatarLetter('🌿🌿'), '?');
  assert.equal(ctx.avatarLetter(''), '?');
});
test('bankIcon: «monobank», «PrivatBank», «Сенс Банк» — логотип, як кирилиця; невідома назва — нейтрально', () => {
  const neutral = ctx.bankIcon('Картка 1', 38, true, 'card');
  ['monobank', 'Mono', 'моно', 'PrivatBank', 'Приватбанк', 'Сенс Банк', 'Sense Bank', 'PUMB', 'ПУМБ', 'Raiffeisen'].forEach(n => {
    assert.notEqual(ctx.bankIcon(n, 38, true, 'card'), neutral, n + ' має логотип');
  });
  assert.equal(ctx.bankIcon('Картка 1', 38, true, 'card'), neutral);
});
// Rev 2.32.648 (LABELS-TEXT): рік у даті підтвердження покривається tests/trash.test.js; конфлікт «1 запис» і причина «рік поза 2000–2100» — e2e/labels-text.spec.js
