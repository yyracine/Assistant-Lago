'use strict';
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/out/pt-strings.json'), 'utf8'));
const args = process.argv.slice(2);
const cmd = args[0] || 'stats';
if (cmd === 'stats') {
  const byDir = {};
  for (const x of list) for (const f of x.files) { const d = f.split(path.sep).slice(0, 2).join('/'); byDir[d] = (byDir[d] || 0) + x.s.length; }
  console.log('caractères par dossier:'); console.log(Object.entries(byDir).sort((a, b) => b[1] - a[1]));
  console.log('total strings', list.length);
} else if (cmd === 'page') { // page <start> <count> : affiche des entrées numérotées
  const start = +(args[1] || 0), n = +(args[2] || 50);
  for (let i = start; i < Math.min(start + n, list.length); i++) console.log(i + '\t' + list[i].files[0] + '\t' + JSON.stringify(list[i].s));
} else if (cmd === 'file') { // file <substr> : toutes les strings d'un fichier
  const sub = args[1]; const seen = new Set();
  for (let i = 0; i < list.length; i++) { if (list[i].files.some((f) => f.includes(sub))) { console.log(i + '\t' + JSON.stringify(list[i].s)); } }
}
