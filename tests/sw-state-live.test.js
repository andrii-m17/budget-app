// Rev 2.32.628 (UPDATE-STATE, клас C): готове оновлення одразу видно в «Налаштуваннях» (без повторного відкриття).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, readIndexWithCss } = require('./extract');
test('swNotifyChange перемальовує «Про застосунок» і банер', function(){
  const log = [];
  const c = buildSandbox({ renderSettingsAbout: function(){ log.push('about'); }, refreshUpdateBanner: function(){ log.push('banner'); }, showUpdateAvailable: function(){ log.push('top'); }, swUiState: function(){ return { waiting: true }; } }, ['swNotifyChange']);
  c.swNotifyChange();
  assert.deepEqual(log.sort(), ['about', 'banner', 'top']);
});
test('swNotifyChange без waiting не показує верхню кнопку, але перемальовує', function(){
  const log = [];
  const c = buildSandbox({ renderSettingsAbout: function(){ log.push('about'); }, refreshUpdateBanner: function(){ log.push('banner'); }, showUpdateAvailable: function(){ log.push('top'); }, swUiState: function(){ return { waiting: false }; } }, ['swNotifyChange']);
  c.swNotifyChange();
  assert.deepEqual(log.sort(), ['about', 'banner']);
});
test('реєстрація SW викликає swNotifyChange на updatefound, statechange і controllerchange', function(){
  const src = readIndexWithCss();
  const i = src.indexOf("navigator.serviceWorker.register('./sw.js')");
  const block = src.slice(i - 1800, i + 4200);
  assert.ok((block.match(/swNotifyChange\(\)/g) || []).length >= 3);
});
