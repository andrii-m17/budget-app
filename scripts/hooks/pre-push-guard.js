#!/usr/bin/env node
// Гачок PreToolUse (Bash). Спрацьовує лише на `git push`:
//   1) node --test має проходити;
//   2) APP_VERSION (index.html) має входити в CACHE_NAME (sw.js), і мітка ?v= у посиланнях на css/*.css дорівнює APP_VERSION;
//   3) у docs/ROADMAP.md має бути запис про поточну версію.
// Блокує через exit 2 (stderr бачить Claude). Ручний запуск: node scripts/hooks/pre-push-guard.js --manual
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const MANUAL = process.argv.includes('--manual');

function readStdin() { try { return fs.readFileSync(0, 'utf8'); } catch (_) { return ''; } }
function fail(msg) { process.stderr.write(String(msg).trim() + '\n'); process.exit(2); }
function grab(file, re) {
  try { const s = fs.readFileSync(path.join(ROOT, file), 'utf8'); const m = s.match(re); return m ? m[1] : null; }
  catch (_) { return null; }
}

function isPush() {
  if (MANUAL) return true;
  const raw = readStdin();
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    const cmd = (data && data.tool_input && data.tool_input.command) || '';
    return /(^|[;&|(\s])git\s+push\b/.test(cmd);
  } catch (_) { return false; }
}

if (!isPush()) process.exit(0);

// 1) Тести
// Rev 2.32.672 (PAGES-STUCK): тести йдуть із TZ=UTC, як на раннері GitHub (pages.yml); раніше локально (пояс Києва) зелені тести на раннері падали й скасовували публікацію сайту 17–20.12.
const t = spawnSync(process.execPath, ['--test'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: Object.assign({}, process.env, { TZ: 'UTC' }) });
if (t.status !== 0) {
  const lines = ((t.stdout || '') + '\n' + (t.stderr || '')).split('\n');
  const focus = lines.filter((l) => /not ok|✖|Error|fail/i.test(l)).slice(-25);
  fail('Push заблоковано: node --test не проходить.\n' + (focus.length ? focus : lines.slice(-25)).join('\n') +
       '\nВиправ тести (або поясни у звіті, чому падіння очікуване) і повтори push.');
}

// 2) Версії
const appVersion = grab('index.html', /APP_VERSION\s*=\s*['"`]([^'"`]+)['"`]/);
const cacheName = grab('sw.js', /CACHE_NAME\s*=\s*['"`]([^'"`]+)['"`]/);
if (!appVersion) {
  process.stderr.write('Попередження: APP_VERSION не знайдено в index.html; перевірку версій пропущено.\n');
} else {
  if (cacheName && !cacheName.includes(appVersion)) {
    fail('Push заблоковано: APP_VERSION (' + appVersion + ') не збігається з CACHE_NAME (' + cacheName + '). Онови обидва (навичка rev-release).');
  }
  // 2б) Rev 2.32.334 (DS-1): мітка ?v= у посиланнях на стилі = APP_VERSION (інакше браузер/SW віддасть застарілий файл стилів)
  try {
    const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const links = (idx.match(/<link rel="stylesheet" href="\.\/css\/[a-z0-9-]+\.css[^"]*">/g) || []).concat(idx.match(/<script src="\.\/js\/[a-z0-9-]+\.js[^"]*"><\/script>/g) || []); // Rev 2.32.345 (STRUCT-2): і скрипти js/*.js
    links.forEach(function (l) {
      if (l.indexOf('?v=' + appVersion + '"') === -1) fail('Push заблоковано: у посиланні на стилі ' + l + ' мітка ?v= не дорівнює APP_VERSION (' + appVersion + '). Онови мітку в index.html (навичка rev-release).');
    });
  } catch (_) {}
  // 2б-2) Rev 2.32.481 (GUARD-FOOTER, A): футер «Money Tree · Rev X» = APP_VERSION (у 2.32.479 футер лишився на 478, бо гачок його не перевіряв)
  try {
    const idx2 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const fm = idx2.match(/class="version-footer">Money Tree · Rev ([^<\s]+)</);
    if (fm && fm[1] !== appVersion) fail('Push заблоковано: футер «Money Tree · Rev ' + fm[1] + '» не дорівнює APP_VERSION (' + appVersion + '). Онови футер в index.html (навичка rev-release).');
  } catch (_) {}
  // 2в) Rev 2.32.346 (STRUCT-3a): порядок завантаження скриптів, унікальність глобальних імен, APP_SHELL і мітки ?v= (scripts/struct3-check-load.js)
  try {
    const r = require('../struct3-check-load.js').checkRepo(ROOT);
    if (r.length) fail('Push заблоковано: struct3-check-load знайшов ' + r.length + ' порушень:\n  ' + r.slice(0, 8).join('\n  '));
  } catch (e) { if (e && /struct3-check-load/.test(String(e.message || ''))) throw e; fail('Push заблоковано: struct3-check-load не виконався: ' + (e && e.message)); }
  // 3) ROADMAP
  let roadmap = '';
  try { roadmap = fs.readFileSync(path.join(ROOT, 'docs/ROADMAP.md'), 'utf8'); } catch (_) {}
  if (roadmap && !roadmap.includes(appVersion)) {
    fail('Push заблоковано: у docs/ROADMAP.md немає запису для ' + appVersion + '. Додай запис ревізії (навичка rev-release).');
  }
}

if (MANUAL) process.stdout.write('OK: тести зелені, версії узгоджені' + (appVersion ? ' (' + appVersion + ')' : '') + '.\n');
process.exit(0);
