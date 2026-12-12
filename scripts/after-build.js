'use strict';
// Depois de gerar a versão nova, apaga as versões anteriores (instalador e portátil) da pasta dist.
const fs = require('fs'); const path = require('path');
module.exports = async function (ctx) {
  const dir = ctx.outDir; const keep = new Set((ctx.artifactPaths || []).map((p) => path.resolve(p)));
  const removed = [];
  for (const f of fs.readdirSync(dir)) {
    const full = path.resolve(dir, f);
    if (!fs.statSync(full).isFile() || keep.has(full)) continue;
    if (/^Zeus.*\.(exe|blockmap|yml|yaml)$/i.test(f) || /^latest.*\.yml$/i.test(f)) { try { fs.unlinkSync(full); removed.push(f); } catch (e) { console.log('  (não consegui apagar ' + f + ': ' + e.message + ')'); } }
  }
  if (removed.length) console.log('  • versões antigas apagadas da pasta dist: ' + removed.join(', '));
  return [];
};
