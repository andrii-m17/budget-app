// Rev 2.32.532 (MT-01, крок 2): на iPhone дотик до пуша «нові записи іншого учасника» не викликає notificationclick (журнал воркера:
// push-received і show-ok є, click немає; вікон 0) — команда до сторінки не доходить. Тому для other-actor-summary сервер шле декларативний
// Web Push (iOS 18.4+) з notification.navigate = <адреса застосунку>#actor/<target>/<push_id>; iOS сама відкриває адресу, сторінка розбирає хеш.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { buildSandbox } = require('./extract');
const PID = '11111111-2222-4333-8444-555555555555';

test('клієнт: parseActorDeepLink — #actor/<target>/<push_id>; невідома ціль, не uuid, зайве — null', () => {
  const c = buildSandbox({}, ['parseActorDeepLink']);
  assert.deepEqual(JSON.parse(JSON.stringify(c.parseActorDeepLink('#actor/journal/' + PID))), { target: 'journal', pushId: PID });
  assert.equal(c.parseActorDeepLink('#actor/debts/' + PID.toUpperCase()).pushId, PID, 'id у нижньому регістрі');
  assert.equal(c.parseActorDeepLink('#actor/accounting/' + PID).target, 'accounting');
  ['#actor/trash/' + PID, '#actor/journal/123', '#actor/journal/' + PID + '/x', '#mono/abc', '', null].forEach(h => assert.equal(c.parseActorDeepLink(h), null, String(h)));
});
test('клієнт: хеш #actor/... ставить у чергу other-actor-summary з ціллю й push_id, адресу прибирає; той самий push_id — один раз', () => {
  const queued = [], replaced = [];
  const loc = { hash: '#actor/journal/' + PID, pathname: '/index.html', search: '' };
  const c = buildSandbox({ location: loc, history: { state: null, replaceState: (s, t, u) => { replaced.push(u); loc.hash = ''; } },
    queuePushAction: (a, src) => { queued.push([a, src]); return true; }, pushReceiptFromTapPid(){} }, ['parseMonoDeepLink', 'parseActorDeepLink', 'handleMonoHash']);
  assert.equal(c.handleMonoHash(), true);
  assert.deepEqual(replaced, ['/index.html']);
  const a = JSON.parse(JSON.stringify(queued[0][0]));
  assert.equal(a.type, 'other-actor-summary'); assert.equal(a.target, 'journal'); assert.equal(a.push_id, PID); assert.equal(a.pushId, PID);
  assert.equal(a._at, 'p:' + PID, 'мітка з push_id: повторна навігація з того самого пуша гаситься як дубль');
  assert.equal(queued[0][1], 'hash');
  assert.equal(c.handleMonoHash(), false, 'хеш уже прибрано');
});

let P;
test.before(async () => { P = await import(pathToFileURL(path.join(__dirname, '..', 'supabase', 'functions', '_shared', 'push.ts')).href); });
test('сервер: other-actor-summary — декларативний лише для DECLARATIVE_ACTOR_USERS і лише коли застосунок не видно; mono-inbox без змін', () => {
  const u = new Set(['u1']), a = new Set(['u1']);
  assert.equal(P.pickFormat('other-actor-summary', 'u1', false, u, a), 'declarative');
  assert.equal(P.pickFormat('other-actor-summary', 'u1', null, u, a), 'declarative');
  assert.equal(P.pickFormat('other-actor-summary', 'u1', true, u, a), 'legacy', 'застосунок видно: лишається внутрішній показ');
  assert.equal(P.pickFormat('other-actor-summary', 'u2', false, u, a), 'legacy');
  assert.equal(P.pickFormat('other-actor-summary', 'u1', false, u), 'legacy', 'без окремого секрету робоча база не змінюється');
  assert.equal(P.pickFormat('mono-inbox', 'u1', false, u, a), 'legacy');
  assert.equal(P.pickFormat('mono-inbox', 'u1', true, u, a), 'declarative');
});
test('сервер: normalizeAppUrl — корінь сайту → index.html; не https або зайве — null', () => {
  assert.equal(P.normalizeAppUrl('https://x.test/'), 'https://x.test/index.html');
  assert.equal(P.normalizeAppUrl('https://x.test/app/'), 'https://x.test/app/index.html');
  assert.equal(P.normalizeAppUrl('https://x.test/app/index.html'), 'https://x.test/app/index.html');
  ['http://x.test/', 'https://x.test/?a=1', 'https://x.test/#h', 'javascript:alert(1)', '', null].forEach(v => assert.equal(P.normalizeAppUrl(v), null, String(v)));
});
test('сервер (v22): адреса переходу — ?pushAction=other-actor-summary&target&pushId&at (інша адреса, не лише хеш: iOS для відкритого застосунку хеш ігнорує, MT-1209-7789); невідома ціль → journal; без push_id — null (тоді звичайний формат)', () => {
  const app = 'https://app.test/index.html';
  assert.equal(P.declarativeNavigate('other-actor-summary', { target: 'accounting', push_id: PID }, app), app + '?pushAction=other-actor-summary&target=accounting&pushId=' + PID + '&at=p%3A' + PID);
  assert.equal(P.declarativeNavigate('other-actor-summary', { target: '<x>', push_id: PID }, app), app + '?pushAction=other-actor-summary&target=journal&pushId=' + PID + '&at=p%3A' + PID);
  assert.equal(P.declarativeNavigate('other-actor-summary', { target: 'journal' }, app), null);
  assert.equal(P.declarativeNavigate('mono-inbox', { inbox_id: 'a1' }, app), app + '#mono/a1');
  assert.equal(P.declarativeNavigate('installment-deadline', {}, app), null);
});
test('сервер: відправка other-actor-summary пілоту — web_push 8030, navigate на #actor, tag за типом; верхні title/body/data для старих iOS', async () => {
  const sends = [];
  const deps = { verifySecret: async () => ({ data: true, error: null }), getSubs: async () => ({ data: [{ id: 's1', endpoint: 'e', p256dh: 'k', auth: 'a', app_visible: false }], error: null }),
    deleteSub: async () => {}, send: async (s, m) => { sends.push(JSON.parse(m)); return { statusCode: 201 }; }, insertLog: async () => ({ error: null }),
    declarativeUsers: new Set(['u1']), declarativeActorUsers: new Set(['u1']), appUrl: 'https://app.test/index.html' };
  const body = { user_id: 'u1', title: 'Нові записи', body: 'b', data: { type: 'other-actor-summary', target: 'journal', push_id: PID, ids: { expenses: ['e1'] } } };
  await P.handlePush(new Request('https://x.test/f', { method: 'POST', headers: { 'x-push-secret': 's' }, body: JSON.stringify(body) }), deps);
  const m = sends[0];
  assert.equal(m.web_push, 8030);
  assert.equal(m.notification.navigate, 'https://app.test/index.html' + '?pushAction=other-actor-summary&target=journal&pushId=' + PID + '&at=p%3A' + PID);
  assert.equal(m.notification.tag, 'other-actor-summary');
  assert.equal(m.data.type, 'other-actor-summary'); assert.equal(m.title, 'Нові записи');
  // без push_id — звичайний формат
  sends.length = 0; const b2 = JSON.parse(JSON.stringify(body)); delete b2.data.push_id;
  await P.handlePush(new Request('https://x.test/f', { method: 'POST', headers: { 'x-push-secret': 's' }, body: JSON.stringify(b2) }), deps);
  assert.equal(sends[0].web_push, undefined);
  // застосунок видно — звичайний формат (внутрішній показ)
  sends.length = 0; deps.getSubs = async () => ({ data: [{ id: 's1', endpoint: 'e', p256dh: 'k', auth: 'a', app_visible: true }], error: null });
  await P.handlePush(new Request('https://x.test/f', { method: 'POST', headers: { 'x-push-secret': 's' }, body: JSON.stringify(body) }), deps);
  assert.equal(sends[0].web_push, undefined);
});
test('сервер: appUrlInvalid — позначка app_url_invalid у statuses журналу доставки', async () => {
  const rows = [];
  const deps = { verifySecret: async () => ({ data: true, error: null }), getSubs: async () => ({ data: [{ id: 's1', endpoint: 'e', p256dh: 'k', auth: 'a', app_visible: false }], error: null }),
    deleteSub: async () => {}, send: async () => ({ statusCode: 201 }), insertLog: async (r) => { rows.push(r); return { error: null }; },
    declarativeUsers: new Set(), declarativeActorUsers: new Set(), appUrlInvalid: true, appUrl: 'https://app.test/index.html' };
  const body = { user_id: 'u1', title: 't', body: 'b', data: { type: 'other-actor-summary', target: 'journal', push_id: PID } };
  await P.handlePush(new Request('https://x.test/f', { method: 'POST', headers: { 'x-push-secret': 's' }, body: JSON.stringify(body) }), deps);
  assert.ok(JSON.stringify(rows).includes('"app_url_invalid":true'), JSON.stringify(rows));
});
test('клієнт (2.32.543): адресу з пуша розбирає наявний стартовий шлях query — ті самі ключі, що шле сервер', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  ['pushAction', 'target', 'pushId', 'at'].forEach(k => assert.ok(src.includes("pushActionParams.get('" + k + "')"), k));
  assert.ok(/pushActionType === 'other-actor-summary'[^\n]*pushReceiptFromTapPid\(pushActionParams\.get\('pushId'\)\)/.test(src), 'квитанція дотику');
  const u = new URL(P.declarativeNavigate('other-actor-summary', { target: 'debts', push_id: PID }, 'https://app.test/index.html'));
  assert.equal(u.hash, ''); assert.equal(u.searchParams.get('pushAction'), 'other-actor-summary'); assert.equal(u.searchParams.get('target'), 'debts');
  assert.equal(u.searchParams.get('pushId'), PID); assert.equal(u.searchParams.get('at'), 'p:' + PID);
});
