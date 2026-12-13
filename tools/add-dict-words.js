'use strict';
// Ajoute le dictionnaire de mots isolés aux pages HTML et au chargeur du processus principal.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const pages = ['panel.html', 'alert.html', 'orb.html', 'engine.html', 'draw.html', 'keys.html', 'widget.html'];
let n = 0;
for (const f of pages) {
  const p = path.join(ROOT, 'renderer', f); let s = fs.readFileSync(p, 'utf8');
  if (s.includes('fr-dict-words')) continue;
  s = s.replace('<script src="fr-dict-fr2.js"></script>', '<script src="fr-dict-fr2.js"></script><script src="fr-dict-words.js"></script>');
  fs.writeFileSync(p, s, 'utf8'); n++;
}
const mp = path.join(ROOT, 'src/i18n/fr.js'); let m = fs.readFileSync(mp, 'utf8');
m = m.replace("'srcx', 'fr2'", "'srcx', 'fr2', 'words'");
fs.writeFileSync(mp, m, 'utf8');
console.log('pages modifiées :', n, '| chargeur words :', m.includes("'words'"));
