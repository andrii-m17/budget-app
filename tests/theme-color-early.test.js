// Rev 2.32.650 (VIEW-FIT): ранній скрипт ставить theme-color темної теми до першого кадру; колір збігається з THEME_COLOR_MAP.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const H = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const SH = fs.readFileSync(path.join(__dirname, '..', 'js', 'shell.js'), 'utf8');
test('ранній скрипт theme-color є після meta і до кінця head; колір = THEME_COLOR_MAP.dark', () => {
  const iMeta = H.indexOf('id="meta-theme-color"'), iEnd = H.indexOf('</head>');
  const early = H.slice(iMeta, iEnd);
  assert.match(early, /t === 'dark'\) m\.setAttribute\('content', '#0B0F16'\)/);
  assert.match(SH, /dark: '#0B0F16'/);
});
