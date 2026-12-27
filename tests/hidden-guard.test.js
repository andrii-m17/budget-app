// HIDDEN-REAL (Rev 2.32.805): елемент, якому HTML або classList дає клас hidden, повинен мати чинне правило приховування.
// Спільного .hidden{display:none} у проєкті свідомо немає: кожен компонент приховується своєю парою.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const SRC = [read('index.html')].concat(fs.readdirSync(path.join(root, 'js')).map((f) => read('js/' + f))).join('\n');
const CSS = (read('css/app.css') + (read('index.html').match(/<style[\s\S]*?<\/style>/g) || []).join('\n')).replace(/\/\*[\s\S]*?\*\//g, '');

// селектори, що приховують: остання складова містить .hidden, а правило гасить видимість
const HIDERS = [];
for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  if (!/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\b|max-height\s*:\s*0\b|grid-template-rows\s*:\s*0fr/.test(m[2])) continue;
  for (const sel of m[1].split(',')) {
    const chain = sel.trim().split(/\s*[>+~]\s*|\s+/), last = chain.pop() || '';
    const plain = last.replace(/:not\([^)]*\)|::?[a-z-]+(\([^)]*\))?/g, '');
    const classes = (plain.match(/\.[\w-]+/g) || []).map((x) => x.slice(1));
    if (classes.indexOf('hidden') === -1) continue;
    HIDERS.push({ classes: classes.filter((c) => c !== 'hidden'), ids: (plain.match(/#[\w-]+/g) || []).map((x) => x.slice(1)),
      up: (chain.join(' ').replace(/:not\([^)]*\)|:[a-z-]+(\([^)]*\))?/g, '').match(/[#.][\w-]+/g) || []) }); // предки: правило діє лише всередині них
  }
}
// предки елементів статичної розмітки (без скриптів і стилів): id → ['#…', '.…']
const ANCESTORS = new Map();
{
  const html = read('index.html').replace(/<!--[\s\S]*?-->|<(script|style|svg)\b[\s\S]*?<\/\1>/g, ''), stack = [];
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
  for (const m of html.matchAll(/<(\/?)([a-z][\w-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi)) {
    const tag = m[2].toLowerCase();
    if (m[1]) { const i = stack.map((x) => x.tag).lastIndexOf(tag); if (i !== -1) stack.length = i; continue; }
    const id = (/\sid="([\w-]+)"/.exec(m[3]) || [])[1], cls = ((/\sclass="([^"]*)"/.exec(m[3]) || [])[1] || '').split(/\s+/).filter(Boolean);
    if (id && !ANCESTORS.has(id)) ANCESTORS.set(id, stack.flatMap((x) => x.marks));
    if (!VOID.test(tag) && !m[4]) stack.push({ tag, marks: (id ? ['#' + id] : []).concat(cls.map((c) => '.' + c)) });
  }
}
const tags = new Map(); // id → класи з розмітки
for (const m of SRC.matchAll(/<[a-z][\w-]*\b[^<>]*?\bid="([\w-]+)"[^<>]*>/g)) {
  const cls = /\bclass="([^"]*)"/.exec(m[0]);
  if (!tags.has(m[1])) tags.set(m[1], cls ? cls[1].split(/\s+/).filter(Boolean) : []);
}
const hides = (el) => HIDERS.some((h) => h.classes.every((c) => el.classes.includes(c)) && h.ids.every((i) => i === el.id) && h.up.every((u) => (ANCESTORS.get(el.id) || []).includes(u)));

function targets() {
  const out = [];
  // 1) статична розмітка й шаблони: class="… hidden …"
  for (const m of SRC.matchAll(/<[a-z][\w-]*\b[^<>]*?\bclass="([^"'+]*\bhidden\b[^"'+]*)"[^<>]*>/g)) {
    const classes = m[1].split(/\s+/).filter(Boolean);
    if (!classes.includes('hidden')) continue;
    const id = /\bid="([\w-]+)"/.exec(m[0]);
    out.push({ id: id ? id[1] : '', classes, from: 'html' });
  }
  // 2) classList у рядку з getElementById('…') чи зі змінною, якій його щойно присвоєно
  const lines = SRC.split('\n');
  lines.forEach((line, n) => {
    for (const m of line.matchAll(/(getElementById\('([\w-]+)'\)|\b([A-Za-z_$][\w$]*))\??\.classList\.(?:add|toggle)\('hidden'/g)) {
      let id = m[2] || '';
      if (!id) {
        const scope = lines.slice(Math.max(0, n - 12), n + 1).join('\n');
        const found = [...scope.matchAll(new RegExp('\\b' + m[3].replace(/\$/g, '\\$') + "\\s*=\\s*(?:document\\.getElementById|iddEl|\\$)\\('([\\w-]+)'\\)", 'g'))].pop();
        id = found ? found[1] : '';
      }
      if (id && tags.has(id)) out.push({ id, classes: tags.get(id).concat('hidden'), from: 'js' });
    }
  });
  return out;
}

test('кожен елемент із класом hidden справді приховується стилями', () => {
  const all = targets();
  assert.ok(all.length > 40, 'сторож бачить елементи: ' + all.length);
  const bad = [...new Set(all.filter((el) => !hides(el)).map((el) => (el.id ? '#' + el.id : '') + '.' + el.classes.filter((c) => c !== 'hidden').join('.') + ' (' + el.from + ')'))];
  assert.deepEqual(bad, []);
});
