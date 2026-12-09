// Rev 2.32.243 (E2E-CLOUD) — режим «testcloud»: лише на http://127.0.0.1:8936 і лише з коректною адресою тестового проєкту з window.__TEST_CLOUD__; робочий проєкт ніколи. Синтетичні значення.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSandbox, evalInSandbox } = require('./extract');

const NAMES = ['WORK_ORIGINS', 'SS_KEY_PREVIEW_REALDB', 'SUPABASE_PROJECT_URL', 'TESTCLOUD_ORIGIN', 'TEST_SITE_ORIGIN_RE', 'TEST_SITE_CLOUD', 'isTestSiteOrigin', 'readTestCloudConfig', 'isTestCloudConfigValid', 'detectCloudEnv', 'VAPID_PUBLIC_KEY', 'currentVapidPublicKey', 'isProdProjectUrl'];
const TC = { url: 'https://abcdefghij0123456789.supabase.co', key: 'k'.repeat(40) };
const c = buildSandbox({ window: {} }, NAMES);
const PROD = require('./extract').evalInSandbox(c, 'WORK_ORIGINS[0]'); // PRIV-2a: робочий origin беремо з коду, не пишемо в тесті
const env = (origin, flag, cfg) => JSON.parse(JSON.stringify(c.detectCloudEnv(origin, flag, cfg)));

test('testcloud лише на 127.0.0.1:8936 з коректною конфігурацією', function(){
  assert.equal(env('http://127.0.0.1:8936', null, TC).env, 'testcloud');
  assert.equal(env('http://127.0.0.1:8935', null, TC).env, 'mock', 'порт звичайних E2E лишається на моку');
  assert.equal(env('http://localhost:8936', null, TC).env, 'mock');
  assert.equal(env('http://127.0.0.1:8936', null, null).env, 'mock', 'без конфігурації — мок');
});
test('адреса робочого проєкту або кривий формат не дають testcloud', function(){
  const prodUrl = evalInSandbox(c, 'SUPABASE_PROJECT_URL');
  assert.equal(env('http://127.0.0.1:8936', null, { url: prodUrl, key: TC.key }).env, 'mock', 'робочий проєкт заборонено');
  assert.equal(env('http://127.0.0.1:8936', null, { url: 'http://evil.example', key: TC.key }).env, 'mock');
  assert.equal(env('http://127.0.0.1:8936', null, { url: TC.url, key: 'x' }).env, 'mock');
});
test('робочий origin лишається робочим, навіть з конфігурацією', function(){
  assert.equal(env(PROD, null, TC).env, 'prod');
});
// Rev 2.32.530 (TEST-SITE): тестова адреса mt-family-test.<субдомен>.workers.dev — testcloud лише з тестовим проєктом; ref тестового проєкту в збірці лише в TEST_SITE_CLOUD.
const SITE = 'https://mt-family-test.acct-1.workers.dev'; // синтетичний субдомен
test('тестова адреса: testcloud лише з тестовим проєктом', function(){
  const cfg = JSON.parse(JSON.stringify(evalInSandbox(c, 'TEST_SITE_CLOUD')));
  assert.equal(env(SITE, null, cfg).env, 'testcloud');
  assert.equal(env(SITE, null, { url: evalInSandbox(c, 'SUPABASE_PROJECT_URL'), key: cfg.key }).env, 'mock', 'робочий проєкт на тестовій адресі заборонено');
  assert.equal(env(SITE, null, null).env, 'mock');
  assert.notEqual(cfg.url, evalInSandbox(c, 'SUPABASE_PROJECT_URL'));
  assert.match(cfg.vapid, /^[A-Za-z0-9_-]{80,}$/);
});
test('інші адреси не стають тестовою', function(){
  for(const o of ['http://mt-family-test.acct-1.workers.dev', 'https://mt-family-test2.acct-1.workers.dev', 'https://x.mt-family-test.acct-1.workers.dev', 'https://mt-family-test.acct-1.workers.dev.evil.example', 'https://mt-family-test.workers.dev', 'https://mt-family-test.acct-1.pages.dev']){
    assert.equal(c.isTestSiteOrigin(o), false, o);
  }
  assert.equal(c.isTestSiteOrigin(SITE), true);
  assert.equal(c.isTestSiteOrigin(PROD), false);
});
test('VAPID: testcloud з ключем — тестовий, інакше робочий', function(){
  const prodKey = evalInSandbox(c, 'VAPID_PUBLIC_KEY');
  const site = evalInSandbox(c, 'TEST_SITE_CLOUD');
  const keyFor = (envName, cfg) => { c.CLOUD_ENV = { env: envName }; c.readTestCloudConfig = () => cfg; return c.currentVapidPublicKey(); };
  assert.equal(keyFor('testcloud', site), site.vapid);
  assert.notEqual(site.vapid, prodKey);
  assert.equal(keyFor('testcloud', { url: TC.url, key: TC.key }), prodKey, 'без vapid (127.0.0.1:8936) — як раніше');
  assert.equal(keyFor('prod', site), prodKey);
  assert.equal(keyFor('mock', site), prodKey);
});
test('запобіжник: адреси робочого проєкту розпізнаються', function(){
  const prodUrl = evalInSandbox(c, 'SUPABASE_PROJECT_URL');
  assert.equal(c.isProdProjectUrl(prodUrl + '/rest/v1/expenses'), true);
  assert.equal(c.isProdProjectUrl(prodUrl), true);
  assert.equal(c.isProdProjectUrl(prodUrl + '.evil.example/x'), false);
  assert.equal(c.isProdProjectUrl(evalInSandbox(c, 'TEST_SITE_CLOUD').url + '/rest/v1/x'), false);
});
test('збірка: ref тестового проєкту лише в TEST_SITE_CLOUD; ключ з .env.test (якщо інший) не в збірці', function(){
  const root = path.join(__dirname, '..');
  const HTML = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const SRC = HTML + fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const lines = SRC.split('\n').filter(l => /tevelbrlyemgcrzgvcem/.test(l));
  assert.equal(lines.length, 1, 'ref тестового проєкту — в одному рядку');
  assert.match(lines[0], /^const TEST_SITE_CLOUD = /);
  assert.ok(!/tevelbrlyemgcrzgvcem/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')));
  const envFile = path.join(root, '.env.test');
  if(fs.existsSync(envFile)){
    const m = /TEST_SUPABASE_ANON_KEY=(\S+)/.exec(fs.readFileSync(envFile, 'utf8'));
    if(m && m[1]) SRC.split('\n').forEach(l => { if(l.indexOf(m[1]) !== -1) assert.match(l, /^const TEST_SITE_CLOUD = /, 'ключ з .env.test — лише в TEST_SITE_CLOUD'); });
  }
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^\.env\.test$/m);
});
