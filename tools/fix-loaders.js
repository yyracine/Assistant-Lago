'use strict';
// Met à jour la liste des dictionnaires chargés dans les outils et les tests.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const LIST = "['ui', 'ui2', 'x', 'msg', 'srcx', 'fr2', 'words', 'words2', 'words3']";
const files = ['tools/find-hybrids.js', 'tools/filter-missing.js', 'tools/missing.js', 'tools/missing-words.js', 'tests/unit-fr.js'];
for (const f of files) {
  const p = path.join(ROOT, f); let s = fs.readFileSync(p, 'utf8'); const b = s;
  s = s.replace(/\[\s*'ui'[^\]]*\]/, LIST);
  if (s !== b) { fs.writeFileSync(p, s, 'utf8'); console.log('ok', f); }
}
