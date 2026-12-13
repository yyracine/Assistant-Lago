'use strict';
// Ajoute le dictionnaire words2 aux pages HTML et au chargeur du processus principal.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const pages = ['panel.html', 'alert.html', 'orb.html', 'engine.html', 'draw.html', 'keys.html', 'widget.html'];
const TAG = '<script src="fr-dict-words.js"></script>';
let n = 0;
for (const f of pages) {
  const p = path.join(ROOT, 'renderer', f); let s = fs.readFileSync(p, 'utf8');
  if (s.includes('fr-dict-words2')) continue;
  s = s.split(TAG).join(TAG + '<script src="fr-dict-words2.js"></script>');
  fs.writeFileSync(p, s, 'utf8'); n++;
}
const mp = path.join(ROOT, 'src/i18n/fr.js'); let m = fs.readFileSync(mp, 'utf8');
m = m.split("'fr2', 'words'").join("'fr2', 'words', 'words2'");
fs.writeFileSync(mp, m, 'utf8');
console.log('pages modifiées :', n, '| chargeur words2 :', m.includes("'words2'"));
