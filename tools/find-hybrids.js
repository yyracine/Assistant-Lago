'use strict';
// Pour chaque texte d'origine, vérifie si la traduction obtenue reste en portugais (traduction partielle)
// et affiche la chaîne d'origine à traduire en entier.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FR = require(path.join(ROOT, 'renderer/fr-core.js'));
for (const f of ['ui', 'ui2', 'x', 'msg', 'srcx', 'fr2', 'words', 'words2', 'words3']) require(path.join(ROOT, 'renderer/fr-dict-' + f + '.js'));
const { isPortuguese } = require('./pt-detect');
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'out/reste-pt.json'), 'utf8'));
const seen = new Set(); const out = [];
for (const { s, where } of rows) {
  if (seen.has(s)) continue; seen.add(s);
  const tr = FR.translate(s);
  if (isPortuguese(tr)) out.push({ orig: s, hybride: tr, where });
}
fs.writeFileSync(path.join(__dirname, 'out/reste-hybrides.json'), JSON.stringify(out, null, 1), 'utf8');
console.log('originaux à traduire en entier :', out.length);
for (const o of out.slice(0, 120)) console.log(JSON.stringify(o.orig));
