// SVC-SET (Rev 2.32.468): «Що нового» (WHATS_NEW), інструменти розробника, розмітка «Сервісу» й «Налаштувань» (джерело).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const SRC = require('./extract').readIndexWithCss();
const vm = require('node:vm');
function constFrom(name){
  const i = SRC.indexOf('const ' + name + ' =');
  const j = SRC.indexOf('\n];', i) + 3;
  return vm.runInNewContext('(' + SRC.slice(i, j).replace('const ' + name + ' =', '').replace(/;\s*$/, '') + ')');
}
const APP = /const APP_VERSION = '([\d.]+)'/.exec(SRC)[1];
const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let k = 0; k < 3; k++) if (x[k] !== y[k]) return x[k] - y[k]; return 0; };

test('WHATS_NEW: до 10 змін, найновіші зверху, версії не новіші за поточну, людською мовою без технічних назв', () => {
  const W = constFrom('WHATS_NEW');
  assert.ok(W.length >= 1 && W.length <= 10, 'до 10 записів');
  W.forEach((it, i) => {
    assert.match(it.rev, /^\d+\.\d+\.\d+$/);
    assert.ok(it.text.length > 10 && it.text.length <= 200, 'довжина ' + it.rev);
    assert.ok(!/Rev |WebKit|FORM-|FOLD-|KB-|SVC-|LIST-|DS-|API|sync_heads|localStorage|IndexedDB|\d{4,}\s?₴/.test(it.text), 'без технічних назв і сум: ' + it.text);
    if (i) assert.ok(cmp(W[i - 1].rev, it.rev) > 0, 'порядок: ' + it.rev);
  });
  assert.ok(cmp(W[0].rev, APP) <= 0, 'найновіший запис не новіший за APP_VERSION');
});
test('«Сервіс»: картка стану з «Оновити», групи «Джерела», «Копії та файли», «Кошик», «Видалити всі дані»; «Повідомити про проблему», «Перевірки», «Для розробника» тут немає', () => {
  const a = SRC.indexOf('id="view-service"'), svc = SRC.slice(a, SRC.indexOf('Money Tree · Rev', a)).replace(/<!--[\s\S]*?-->/g, '');
  assert.match(svc, /id="sync-all-btn" onclick="syncAllPilotManual\(\)">Оновити</);
  ['Джерела', 'Копії та файли', 'Кошик'].forEach(t => assert.ok(svc.includes('>' + t + '<'), t));
  ['openMonoScreen()', 'exportBackup()', 'openRestoreSheet()', 'exportToExcel()', 'triggerImportFileInput()', 'openTrashScreen()', 'clearAllData()'].forEach(f => assert.ok(svc.includes('onclick="' + f + '"'), f));
  ['Повідомити про проблему', 'openChecksDrawer', 'openTestingDrawer', 'Синхронізувати зараз'].forEach(t => assert.ok(!svc.includes(t), 'прибрано з Сервісу: ' + t));
  assert.ok(svc.lastIndexOf('clearAllData()') > svc.lastIndexOf('openTrashScreen()'), '«Видалити всі дані» — в самому низу');
});
test('«Налаштування»: Загальні, Допомога, Про застосунок, Для розробника; перемикач розробника вимкнений за замовчуванням, стан у localStorage; абзацу про мову й валюту немає', () => {
  const a = SRC.indexOf('id="settings-drawer"'), st = SRC.slice(a, SRC.indexOf('id="whatsnew-backdrop"', a));
  ['Загальні', 'Допомога', 'Про застосунок', 'Для розробника'].forEach(t => assert.ok(st.includes('>' + t + '<'), t));
  assert.ok(!st.includes('Мова та валюта'));
  assert.match(st, /id="dev-tools-switch"[^>]*onchange="setDevTools\(this\.checked\)"/);
  assert.ok(!/id="dev-tools-switch"[^>]*checked(?!=)/.test(st.replace(/onchange="[^"]*"/, '')), 'за замовчуванням вимкнено');
  assert.match(st, /id="checks-btn" onclick="settingsGo\(openChecksDrawer\)"/);
  assert.match(st, /id="diagnostics-btn" onclick="settingsGo\(openTestingDrawer\)"/);
  assert.ok(st.includes('Показує «Перевірки» і діагностику'));
  assert.match(SRC, /const DEV_TOOLS_KEY = 'budget-dev-tools-v1'/);
  assert.match(SRC, /function devToolsOn\(\)\{ try\{ return localStorage\.getItem\(DEV_TOOLS_KEY\) === '1'; \}catch\(e\)\{ return false; \} \}/);
});
