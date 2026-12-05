// Rev 2.32.1 (T1) — таббар видно на екрані «Видалені дані» (охоронні тести CSS/JS).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SRC = require('./extract').readIndexWithCss();
const rule = sel => { const i = SRC.indexOf(sel + '{ position:fixed'); return SRC.slice(i, SRC.indexOf('}', i)); };

test('T1: .trash-screen лежить під таббаром (z-index менший за nav.tabbar) і має нижній відступ під нього', () => {
  const r = rule('.trash-screen');
  const z = Number((r.match(/z-index:(\d+)/) || [])[1]);
  const tb = SRC.slice(SRC.indexOf('nav.tabbar{'), SRC.indexOf('}', SRC.indexOf('nav.tabbar{')));
  const zt = Number((tb.match(/z-index:(\d+)/) || [])[1]);
  assert.ok(z < zt, `trash ${z} < tabbar ${zt}`);
  assert.match(r, /var\(--sp-4\) var\(--tabbar-h\);/, 'відступ як у .main-col (--tabbar-h = 112px)'); // Rev 2.32.344 (DS-N4b): 16px = --sp-4
  assert.match(SRC, /\.main-col\{[^}]*padding-bottom:var\(--tabbar-h\)/);
});
test('T1: шторки, модалки й тости лишаються над таббаром; клавіатура таббар не ховає (TABBAR-STAY, 2.32.516)', () => {
  const zOf = sel => { const m = new RegExp('\\n\\s*' + sel.replace(/\./g, '\\.') + '\\{').exec(SRC); return Number((SRC.slice(m ? m.index : SRC.indexOf(sel + '{')).match(/z-index:(\d+)/) || [])[1]); }; // Rev 2.32.334 (DS-1): селектор на початку рядка (у коментарях токенів теж трапляється «.drawer{»)
  const tb = 20;
  assert.ok(zOf('.drawer') > tb && zOf('.app-modal') > tb && zOf('.success-toast-host') > tb && zOf('.drawer-backdrop') > tb);
  assert.doesNotMatch(SRC, /body\.kb-open nav\.tabbar\{ display:none; \}/); // Rev 2.32.516 (TABBAR-STAY): раніше клавіатура ховала таббар; тепер лише накриває
});
test('T1: тап по вкладці закриває екран (performSwitchTab → closeTrashScreen), екран відкривається лише з «Сервісу»; на таббар не вішається transform', () => {
  assert.match(SRC, /if\(isTrashOpen\) closeTrashScreen\(\);/);
  assert.match(SRC, /performSwitchTab\('service'\);\s*openTrashScreen\(\);/);
  // Rev 2.32.364 (DS-3c): у спокої transform на nav.tabbar немає (значення задає лише .mini); transform-origin і transition:transform у базовому правилі дозволено
  assert.ok(!/nav\.tabbar\s*\{[^}]*(?:^|[;{\s])transform\s*:/.test(SRC));
});
test('T1: аудит повних екранів — єдиний position:fixed inset:0 екран під таббаром це .trash-screen; решта — бекдропи', () => {
  const fixedFull = (SRC.match(/^\s*\.[\w-]+\{ position:fixed; inset:0;[^}]*\}/gm) || []).map(l => l.trim().split('{')[0]);
  assert.deepEqual(fixedFull.filter(n => !/backdrop/.test(n)).sort(), ['.mono-screen', '.rs-layer', '.trash-screen']); // Rev 2.32.235: .rs-layer — лист вибору джерела відновлення (z-index 97, над таббаром, тимчасовий шар із підкладкою) // Rev 2.32.27 (MB-3): ще один підекран Сервісу — «Monobank»
});
