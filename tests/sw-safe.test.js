// Rev 2.32.627 (SW-SAFE, клас C): service worker кешує лише успішні відповіді навігації й не активує неповне оновлення (синтетичні дані).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SW = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function makeSw(opts){
  opts = opts || {};
  const handlers = {};
  const stores = {};
  const log = { puts: [], fetched: [] };
  const caches = {
    open(name){ const s = stores[name] || (stores[name] = {}); return Promise.resolve({
      add(url){ log.fetched.push(url); if(opts.failUrls && opts.failUrls.indexOf(url) !== -1) return Promise.reject(new Error('fail ' + url)); s[url] = { ok: true, status: 200, url: url }; return Promise.resolve(); },
      put(req, res){ const k = typeof req === 'string' ? req : req.url; log.puts.push([name, k, res.status]); s[k] = res; return Promise.resolve(); },
      match(req){ const k = typeof req === 'string' ? req : req.url; return Promise.resolve(s[k]); },
    }); },
    match(req){ const k = typeof req === 'string' ? req : req.url; for(const n of Object.keys(stores)){ if(stores[n][k]) return Promise.resolve(stores[n][k]); if(k && stores[n]['./index.html'] && /index\.html|\/$/.test(k)) return Promise.resolve(stores[n]['./index.html']); } return Promise.resolve(undefined); },
    keys(){ return Promise.resolve(Object.keys(stores)); },
    delete(n){ delete stores[n]; return Promise.resolve(true); },
  };
  const self = { addEventListener(n, f){ handlers[n] = f; }, location: { origin: 'https://x.test' }, clients: { claim(){ return Promise.resolve(); } }, skipWaiting(){} };
  const ctx = vm.createContext({ self, caches, console: { warn(){}, error(){}, log(){} }, fetch: opts.fetch || function(){ return Promise.reject(new Error('offline')); }, Promise, setTimeout, URL, Response: function(){}, indexedDB: undefined });
  vm.runInContext(SW, ctx);
  return { handlers, stores, log };
}
function runInstall(sw){
  let p; sw.handlers.install({ waitUntil(x){ p = x; } });
  return p.then(function(){ return 'ok'; }, function(){ return 'failed'; });
}
function nav(sw, fetchImpl){
  let resp; sw.handlers.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://x.test/index.html' }, respondWith(p){ resp = p; } });
  return resp;
}
test('навігація: 503 онлайн не перезаписує кеш і повертає робочу копію', async function(){
  const bad = { ok: false, status: 503, clone(){ return this; } };
  const sw = makeSw({ fetch: function(){ return Promise.resolve(bad); } });
  sw.stores['budget-app-v0'] = { './index.html': { ok: true, status: 200, marker: 'good' } };
  const res = await nav(sw);
  assert.equal(res.marker, 'good');
  assert.equal(sw.log.puts.filter(function(p){ return p[2] === 503; }).length, 0);
});
test('навігація: 200 кешується як index.html', async function(){
  const good = { ok: true, status: 200, clone(){ return this; } };
  const sw = makeSw({ fetch: function(){ return Promise.resolve(good); } });
  await nav(sw);
  await new Promise(function(r){ setTimeout(r, 5); });
  assert.equal(sw.log.puts.filter(function(p){ return p[1] === './index.html' && p[2] === 200; }).length, 1);
});
test('навігація: 503 і порожній кеш — повертається відповідь сервера (краще за нічого)', async function(){
  const bad = { ok: false, status: 503, clone(){ return this; } };
  const sw = makeSw({ fetch: function(){ return Promise.resolve(bad); } });
  const res = await nav(sw);
  assert.equal(res.status, 503);
});
test('install: збій будь-якого обов\'язкового файла (index, css, js, manifest, idb, supabase-js) = невдалий install', async function(){
  for(const url of ['./index.html', './css/app.css', './js/shell.js', './manifest.json', './vendor/idb-8.0.4.umd.js', './vendor/supabase-js-2.119.0.umd.min.js']){
    const sw = makeSw({ failUrls: [url] });
    assert.equal(await runInstall(sw), 'failed', url);
  }
});
test('install: збій необов\'язкового (шрифт, іконка) не ламає встановлення', async function(){
  const sw = makeSw({ failUrls: ['./vendor/fonts/inter-latin.woff2', './icons/icon-192-v2.png'] });
  assert.equal(await runInstall(sw), 'ok');
});
test('install: усе гаразд — ok', async function(){
  assert.equal(await runInstall(makeSw()), 'ok');
});
test('install-збій не видаляє кеш, що вже існував (його використовує активна версія)', async function(){
  const sw = makeSw({ failUrls: ['./js/shell.js'] });
  const cn = /const CACHE_NAME = '([^']+)'/.exec(SW)[1];
  sw.stores[cn] = { './index.html': { ok: true } };
  const res = await runInstall(sw);
  assert.equal(res, 'failed');
  assert.ok(sw.stores[cn], 'кеш лишився');
});
