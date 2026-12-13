'use strict';
// Renomme l'application « Zeus » en « Assistant Lago » dans le code et les textes.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const files = [];
function walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) { if (/node_modules|[.]git|vendor|^dist$|out$/.test(path.basename(p))) return; for (const e of fs.readdirSync(p)) walk(path.join(p, e)); }
  else if (/[.](js|html|json|md|bat)$/.test(p) && !/package-lock/.test(p)) files.push(p);
}
['main.js', 'preload.js', 'package.json', 'renderer', 'src', 'README.md', 'NOTES-VERSION-FR.md'].forEach((r) => { const p = path.join(ROOT, r); if (fs.existsSync(p)) walk(p); });

const RENAME = /(?<![A-Za-z0-9_])Zeus(?![A-Za-z0-9_])/g;
let n = 0; const touched = [];
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8'); const before = s;
  s = s.replace(RENAME, 'Assistant Lago');
  if (s !== before) { fs.writeFileSync(f, s, 'utf8'); n++; touched.push(path.relative(ROOT, f)); }
}
console.log('fichiers modifiés :', n);
console.log(touched.join('\n'));
