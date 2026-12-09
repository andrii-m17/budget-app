// PUSH-2б: охорона джерела Edge Function send-push-notification v12 (Deno, у node не виконується): вибір формату, журнал, секрети не в репозиторії.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// PUSH-LOSS: логіка перенесена в _shared/push.ts; охорона читає обидва файли разом.
const FN = path.join(__dirname, '..', 'supabase', 'functions');
const SRC = fs.readFileSync(path.join(FN, 'send-push-notification', 'index.ts'), 'utf8') + '\n' + fs.readFileSync(path.join(FN, '_shared', 'push.ts'), 'utf8');
test('v12: декларативний формат лише для mono-inbox, користувача з секрету й пристрою з app_visible === true', () => {
  assert.match(SRC, /type === "mono-inbox" && users\.has\(userId\) && appVisible === true \? "declarative" : "legacy"/);
  assert.match(SRC, /Deno\.env\.get\("DECLARATIVE_PUSH_USERS"\)/);
  assert.match(SRC, /\.select\("id, endpoint, p256dh, auth, app_visible"\)/);
});
test('v12: формат повідомлення за ТЗ (web_push 8030, notification з navigate на #mono/<id>, верхні title/body/data)', () => {
  assert.match(SRC, /web_push: 8030/);
  assert.match(SRC, /if \(type === "mono-inbox"\) return `\$\{appUrl\}#mono\/\$\{inboxTarget\(notifData\)\}`;/); // v21 (MT-01): адреса за типом у declarativeNavigate
  assert.match(SRC, /const APP_URL = "https:\/\/[a-z0-9-]+\.github\.io\/budget-app\/index\.html";/); // PRIV-2a: форма адреси, без облікового запису в тесті
  assert.match(SRC, /lang: "uk",\s*\n\s*tag: type \|\| "mono-inbox"/); // v21: tag за типом (для mono-inbox той самий)
  assert.match(SRC, /\/\^\[A-Za-z0-9_-\]\{1,64\}\$\/\.test\(id\) \? id : "latest"/);
});
test('v12: журнал — format у statuses кожної підписки; TTL, urgency, видалення 410/404 без змін', () => {
  assert.equal((SRC.match(/format: formats\[i\]/g) || []).length, 2);
  assert.match(SRC, /err\.statusCode === 410 \|\| err\.statusCode === 404/);
  assert.match(SRC, /"mono-inbox": \{ ttl: 12 \* 3600, urgency: "high" \}/);
});
test('v12: у репозиторії немає значень секретів, id користувачів і email', () => {
  assert.doesNotMatch(SRC, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  assert.doesNotMatch(SRC, /@gmail\.com|@proton|mailto:/);
  assert.doesNotMatch(SRC, /noreply@example/, 'PUSH-GUARD (v17): запасної адреси VAPID у коді немає');
});
