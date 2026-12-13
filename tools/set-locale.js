'use strict';
// Remplace les réglages régionaux portugais par les français dans le code.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const files = [];
function walk(p) { const st = fs.statSync(p); if (st.isDirectory()) for (const e of fs.readdirSync(p)) walk(path.join(p, e)); else if (/[.](js|html)$/.test(p) && !/vendor|node_modules|fr-dict|fr-core|fr[.]js|fr-cmds/.test(p)) files.push(p); }
['main.js', 'preload.js', 'renderer', 'src'].forEach((r) => walk(path.join(ROOT, r)));
const RULES = [
  [/'pt-BR'/g, "'fr-FR'"], [/"pt-BR"/g, '"fr-FR"'], [/hl=pt-BR&gl=BR/g, 'hl=fr&gl=FR'], [/'pt-BR,pt;q=0.9'/g, "'fr-FR,fr;q=0.9'"],
  [/language=pt&/g, 'language=fr&'], [/'pt-BR,pt;q=0.9,en;q=0.8'/g, "'fr-FR,fr;q=0.9,en;q=0.8'"],
  [/Windows.Globalization.Language 'pt-BR'/g, "Windows.Globalization.Language 'fr-FR'"],
];
let changed = 0;
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8'); const before = s;
  for (const [re, to] of RULES) s = s.replace(re, to);
  if (s !== before) { fs.writeFileSync(f, s, 'utf8'); changed++; console.log('modifié:', path.relative(ROOT, f)); }
}
console.log('fichiers modifiés:', changed);
