// KB-CARET (Rev 2.32.501): курсор ховається ще до фокуса, коли прокрутка до поля відома заздалегідь; і на час руху після нього (мок не відтворює перехоплення дотику iOS — структурні перевірки).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
test('дотик: kbSwitchTapFocus передбачає рух (kbFieldScrollWillMove) і ховає курсор до focus()', () => {
  const m = HTML.match(/function kbSwitchTapFocus[\s\S]*?focusWithoutScrollIfSupported\(target, drawerEl\.id\);/)[0];
  assert.match(m, /else if\(kbFieldScrollWillMove\(drawerEl, target\)\) kbPreHideCaret\(\)/);
  assert.ok(m.indexOf('kbPreHideCaret') < m.indexOf('focusWithoutScrollIfSupported'));
});
test('Return «Далі»: kbPreHideCaret перед перенесенням фокуса і за прокрутки', () => {
  assert.match(HTML, /kbFieldScrollWillMove\(host, next\)\)\)\s*kbPreHideCaret\(\);/);
});
test('focusin tap/flow: рух → beginSheetMoving; передбачили, а руху нема → курсор не тримаємо', () => {
  // Rev 2.32.525 (KB-TAP-FRAME): прокрутка створюється в першому кадрі після фокуса; рішення про курсор — у зворотному виклику за її результатом
  assert.match(HTML, /kbStartFieldScrollAtFrame\(drawerEl, target, function\(moved\)\{\s*if\(moved\) beginSheetMoving\(drawerEl, 'switch', fromField, target\);\s*\/\/ Rev 2\.32\.501/);
  assert.match(HTML, /передбачили рух, а його нема/);
});
test('запасна перевірка 340 мс: рух → beginSheetMoving', () => {
  assert.match(HTML, /if\(kbStartFieldScroll\(drawerEl, field\)\) beginSheetMoving\(drawerEl, 'switch', null, field\);/);
});
