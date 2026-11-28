// DRAFT-HINT (Rev 2.32.444): плашка «Відновлено…» зникає при ручному стиранні; текст за віком (Київ); строк 7 діб; «Повернути» після «Очистити»; aria-live. Лише синтетичні дані.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ex = require('./extract');
const SRC = ex.readIndexWithCss();

const store = {};
const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
function makeDoc(fields) {
  const cls = new Set(['show']);
  const hint = { classList: { add: x => cls.add(x), remove: x => cls.delete(x), contains: x => cls.has(x) } };
  const el = id => id === 'draft-restored-hint' ? hint : { value: fields[id] || '', classList: { contains: () => false } };
  return { doc: { getElementById: el }, shown: () => cls.has('show') };
}
const NAMES = ['LS_KEY_DRAFT', 'DRAFT_MAX_AGE_MS', 'draftExpired', 'draftHintText', 'kyivTodayISO', 'shiftDate', 'formatTrashShortDate', 'TRASH_MONTHS_SHORT', 'collectExpenseDraft', 'hideDraftHint', 'saveExpenseDraft', 'clearExpenseDraft', 'hasExpenseDraft'];
const mk = (fields) => { const d = makeDoc(fields); return { d, c: ex.buildSandbox({ localStorage: ls, document: d.doc, confirmedInstallmentLinkIdx: -1 }, NAMES) }; };
const UTC = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h, mi);

test('текст плашки: сьогодні; без savedAt; учора з годиною за Києвом; старше — «Д міс.»', () => {
  const { c } = mk({});
  const now = UTC(2026, 11, 28, 10, 0); // 28.11 12:00 Київ
  assert.equal(c.draftHintText(UTC(2026, 11, 28, 6, 0), now), 'Відновлено незбережений запис');
  assert.equal(c.draftHintText(undefined, now), 'Відновлено незбережений запис');
  assert.equal(c.draftHintText(UTC(2026, 11, 27, 15, 5), now), 'Незбережений запис від учора, 17:05');
  assert.equal(c.draftHintText(UTC(2026, 11, 25, 8, 0), now), 'Незбережений запис від 25 лист.');
  assert.equal(c.draftHintText(UTC(2026, 11, 22, 8, 0), now), 'Незбережений запис від 22 лист.');
});
test('межа опівночі за Києвом: 23:59 «учора» → о 00:01 уже «учора», о 23:59 того ж дня — «сьогодні»; літній час теж за Києвом', () => {
  const { c } = mk({});
  const saved = UTC(2026, 11, 27, 21, 59); // 27.11 23:59 Київ (UTC+2)
  assert.equal(c.draftHintText(saved, UTC(2026, 11, 27, 22, 0)), 'Незбережений запис від учора, 23:59', 'о 00:00 28.11 за Києвом уже наступний день');
  assert.equal(c.draftHintText(saved, UTC(2026, 11, 27, 21, 59 + 1) - 2 * 60 * 1000), 'Відновлено незбережений запис', 'ще той самий київський день');
  const summer = UTC(2026, 7, 10, 20, 59); // 10.07 23:59 Київ (UTC+3)
  assert.equal(c.draftHintText(summer, UTC(2026, 7, 10, 21, 0)), 'Незбережений запис від учора, 23:59');
});
test('строк 7 діб: рівно 7 — лишається; 7 діб і 1 мс, 8 діб — відкидається; без savedAt — не застаріла', () => {
  const { c } = mk({});
  const now = UTC(2026, 11, 28, 10, 0), day = 24 * 3600 * 1000;
  assert.equal(c.draftExpired(now - 7 * day, now), false);
  assert.equal(c.draftExpired(now - 7 * day - 1, now), true);
  assert.equal(c.draftExpired(now - 8 * day, now), true);
  assert.equal(c.draftExpired(now - day, now), false);
  assert.equal(c.draftExpired(undefined, now), false); assert.equal(c.draftExpired(0, now), false); assert.equal(c.draftExpired('x', now), false);
});
test('saveExpenseDraft: порожні назва й сума — ключа нема й плашка зникає; лише назва стерта (сума лишилась) — плашка лишається, чернетка зберігається; savedAt зберігається при keepAt', () => {
  delete store.budget_expense_draft_v1;
  let { d, c } = mk({ expfielda7: '', 'f-amount': '', 'f-date': '2026-11-28', 'f-category': '', 'f-subcategory': '' });
  store.budget_expense_draft_v1 = '{"name":"x","amount":"5"}';
  c.saveExpenseDraft();
  assert.equal(store.budget_expense_draft_v1, undefined); assert.equal(d.shown(), false, 'плашки нема');
  ({ d, c } = mk({ expfielda7: '', 'f-amount': '250', 'f-date': '2026-11-28', 'f-category': '', 'f-subcategory': '' }));
  c.saveExpenseDraft();
  assert.equal(d.shown(), true, 'сума лишилась — плашка лишається');
  assert.ok(JSON.parse(store.budget_expense_draft_v1).savedAt > 0);
  c.saveExpenseDraft(1700000000000);
  assert.equal(JSON.parse(store.budget_expense_draft_v1).savedAt, 1700000000000, 'відновлення не омолоджує чернетку');
});
test('розмітка й обробники: aria-live polite на плашці; restore відкидає застарілу; «Очистити» → тост «Чернетку видалено» з «Повернути» 5 с; скасування при зміні вкладки/збереженні/новому вводі; поля вводу без змін', () => {
  assert.match(SRC, /<div class="field draft-hint" id="draft-restored-hint" aria-live="polite">/);
  assert.match(SRC, /if\(draftExpired\(draft\.savedAt\)\)\{ clearExpenseDraft\(\); return; \}/);
  assert.match(SRC, /showToast\(\{ kind: 'info', icon: 'info', title: 'Чернетку видалено', actionLabel: 'Повернути', durationMs: DRAFT_UNDO_MS,/);
  assert.match(SRC, /const DRAFT_UNDO_MS = 5000;/);
  assert.match(SRC, /draftUndoInvalidate\(\); \/\/ Rev 2\.32\.444 \(DRAFT-HINT\): збережено іншу витрату/);
  assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'js', 'shell.js'), 'utf8'), /tab !== lastActiveTab\) draftUndoInvalidate\(\);/);
  assert.match(SRC, /draftUndoSnapshot = null; \/\/ нове введення скасовує/);
  assert.match(SRC, /id="expfielda7"/); assert.match(SRC, /id="f-amount"/);
});
