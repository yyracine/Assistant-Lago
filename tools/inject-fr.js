'use strict';
// Insère le bloc <script> de traduction française avant le premier script de chaque page.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..', 'renderer');
const FILES = ['panel.html', 'alert.html', 'orb.html', 'engine.html', 'draw.html', 'keys.html', 'widget.html'];
const BLOCK = '<script src="fr-core.js"></script><script src="fr-dict-ui.js"></script><script src="fr-dict-ui2.js"></script><script src="fr-dict-x.js"></script><script src="fr-dict-msg.js"></script><script src="fr-dict-srcx.js"></script><script src="fr.js"></script>';
for (const f of FILES) {
  const p = path.join(ROOT, f); let s = fs.readFileSync(p, 'utf8');
  if (s.includes('fr-core.js')) { console.log('déjà fait:', f); continue; }
  const i = s.search(/<script src=/);
  if (i < 0) { console.log('aucun script:', f); continue; }
  s = s.slice(0, i) + BLOCK + s.slice(i);
  s = s.replace(/<html lang="pt-BR"/, '<html lang="fr"');
  fs.writeFileSync(p, s, 'utf8');
  console.log('ok:', f);
}
