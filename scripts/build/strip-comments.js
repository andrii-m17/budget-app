// Rev 2.32.5xx (МІН-1, номер — під час злиття): копія сайту без коментарів для публікації. Джерело в репозиторії не змінюється.
// Кожен коментар замінюється порожнечею з тією самою кількістю переносів рядка, тож номери рядків
// коду (у звітах про помилки «файл:рядок») збігаються з джерелом. Без перейменувань і стиснення коду.
// Запуск: node scripts/build/strip-comments.js <тека-виходу>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('./vendor/acorn.js'); // acorn 8 (MIT), власна копія: тести й публікація без npm

const ROOT = path.join(__dirname, '..', '..');

// Вирізає діапазони [start,end), лишаючи всередині лише переноси рядків; пробіли й табуляції
// безпосередньо перед коментарем у тому самому рядку теж прибираються (вони поза рядковими літералами).
function blankRanges(src, ranges){
  ranges.sort(function(a, b){ return a[0] - b[0]; });
  let out = ''; let pos = 0;
  for (const [s, e] of ranges) {
    let cut = s;
    if (s >= pos) {
      let head = src.slice(pos, s);
      const trimmed = head.replace(/[ \t]+$/, '');
      out += trimmed;
      const nl = (src.slice(s, e).match(/\n/g) || []).length;
      const after = src[e];
      // між двома лексемами лишаємо пробіл, щоб «a/**/b» не злиплось
      const needSpace = nl === 0 && trimmed.length && !/\s$/.test(trimmed) && after !== undefined && !/[\s;,)}\]]/.test(after);
      out += nl ? '\n'.repeat(nl) : (needSpace ? ' ' : '');
      pos = e;
    }
  }
  return out + src.slice(pos);
}

function jsCommentRanges(code, offset){
  const ranges = [];
  acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true, allowHashBang: true,
    onComment: function(block, text, start, end){ ranges.push([start + offset, end + offset]); } });
  return ranges;
}

function stripJs(src){ return blankRanges(src, jsCommentRanges(src, 0)); }

function stripCss(src){
  const ranges = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'") { const q = c; i++; while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; } i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) throw new Error('незакритий коментар CSS'); ranges.push([i, e + 2]); i = e + 2; continue; }
    i++;
  }
  return blankRanges(src, ranges);
}

function stripHtml(src){
  const ranges = [];
  // вбудовані скрипти без src: коментарі JS; решта документа: <!-- -->
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi; let m; const skip = [];
  while ((m = scriptRe.exec(src))) {
    const bodyStart = m.index + m[0].indexOf('>') + 1; const body = m[2];
    skip.push([m.index, m.index + m[0].length]);
    if (/\bsrc\s*=/.test(m[1]) || !body.trim()) continue;
    if (/type\s*=\s*["']?(?!text\/javascript|module)[^"'\s>]+/i.test(m[1])) continue;
    ranges.push(...jsCommentRanges(body, bodyStart));
  }
  const cRe = /<!--[\s\S]*?-->/g;
  while ((m = cRe.exec(src))) {
    const s = m.index;
    if (skip.some(function(r){ return s >= r[0] && s < r[1]; })) continue;
    ranges.push([s, s + m[0].length]);
  }
  return blankRanges(src, ranges);
}

function build(outDir){
  const files = { 'index.html': stripHtml, 'sw.js': stripJs };
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) if (f.endsWith('.js')) files['js/' + f] = stripJs;
  for (const f of fs.readdirSync(path.join(ROOT, 'css'))) if (f.endsWith('.css')) files['css/' + f] = stripCss;
  let before = 0, after = 0;
  for (const [rel, fn] of Object.entries(files)) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const out = fn(src);
    if (out.split('\n').length !== src.split('\n').length) throw new Error(rel + ': змінилась кількість рядків');
    if (/\.js$/.test(rel)) acorn.parse(out, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
    const dest = path.join(outDir, rel); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, out);
    before += Buffer.byteLength(src); after += Buffer.byteLength(out);
  }
  return { before: before, after: after, files: Object.keys(files).length };
}

module.exports = { stripJs, stripCss, stripHtml, blankRanges, build };
if (require.main === module) {
  const out = process.argv[2]; if (!out) { console.error('вкажіть теку виходу'); process.exit(2); }
  const r = build(path.resolve(out));
  console.log('Без коментарів: ' + r.files + ' файлів, ' + r.before + ' → ' + r.after + ' байт');
}
