'use strict';
// Detecção do gatilho: "Oi Assistant Lago", "Opa Assistant Lago", "Fala Assistant Lago", "Assistant Lago, faça isso"...
const { norm, lev } = require('./text');

const PREFIX = new Set(['oi', 'oie', 'opa', 'fala', 'e', 'ai', 'ae', 'eae', 'ei', 'hey', 'ola', 'salve', 'ow', 'ou', 'alo', 'bom', 'boa', 'dia', 'tarde', 'noite', 'olha', 'psiu',
  // français : « Salut Assistant Lago », « Hé Assistant Lago », « Coucou Assistant Lago », « Bonjour Assistant Lago », « Dis Assistant Lago »…
  'salut', 'salu', 'coucou', 'bonjour', 'bonsoir', 'allo', 'he', 'eh', 'oh', 'yo', 'dis', 'dit', 'ecoute', 'viens', 're', 'ok']);

function tokenize(text) {
  const out = []; const re = /[^\s,.;:!?¡¿"“”()\-…]+/g; let m;
  while ((m = re.exec(text))) out.push({ raw: m[0], n: norm(m[0]), end: m.index + m[0].length });
  return out;
}
const maxDist = (len) => (len <= 3 ? 0 : len <= 5 ? 1 : 2);
// palavras comuns parecidas com nomes curtos ("seus", "meus"...) que não podem ativar sozinhas
const COMMON = new Set(['seus', 'meus', 'teus', 'reus', 'ceus', 'deus', 'zeros', 'eu', 'que', 'com', 'como', 'tem', 'nao', 'sim',
  'ceux', 'ces', 'ses', 'ses', 'des', 'les', 'deux', 'veut', 'peut', 'seul', 'seule', 'ceux ci']);

function createWake(name, aliases = []) {
  const names = [name, ...aliases].map((n) => norm(n).split(' ').filter(Boolean)).filter((a) => a.length);
  return {
    names,
    loose(text, isCommand) { return looseMatch(text, names, isCommand); },
    match(text) {
      const toks = tokenize(String(text || '')).filter((t) => t.n);
      for (let i = 0; i < Math.min(toks.length, 5); i++) {
        for (let j = 0; j < i; j++) if (!PREFIX.has(toks[j].n)) return { matched: false };
        for (const nm of names) {
          const k = nm.length; if (i + k > toks.length) continue;
          const heard = toks.slice(i, i + k).map((t) => t.n).join('');
          const want = nm.join('');
          const exact = heard === want;
          const d = exact ? 0 : lev(heard, want);
          // aproximado: com "oi/opa/fala" antes aceita erro de transcrição; no começo da frase só erro de 1 letra em nomes de 4+ letras ("Zeuz", "Zeu")
          const fuzzy = !exact && (i >= 1 ? d <= maxDist(want.length) : want.length >= 4 && d <= 1 && !COMMON.has(heard) && heard[0] === want[0]);
          if (exact || fuzzy) {
            const cmd = String(text).slice(toks[i + k - 1].end).replace(/^[\s,.;:!?\-–—]+/, '').trim();
            return { matched: true, exact, command: cmd };
          }
        }
      }
      return { matched: false };
    },
  };
}
// chave fonética (pt-BR): Assistant Lago ≈ Seus ≈ Zéus ≈ Zeuz ≈ Zeos; usada só quando o resto da frase é um comando que a gente entende
const phon = (w) => String(w).replace(/h/g, '').replace(/ç|c(?=[ei])/g, 's').replace(/z/g, 's').replace(/ph/g, 'f').replace(/w/g, 'u').replace(/y/g, 'i').replace(/(.)\1+/g, '$1').replace(/([^aeiou])u$/, '$1u').replace(/eo/g, 'eu');
function looseMatch(text, names, isCommand) {
  const toks = tokenize(String(text || '')).filter((t) => t.n); if (!toks.length || !isCommand) return { matched: false };
  const start = toks.length > 1 && PREFIX.has(toks[0].n) ? 1 : 0; const t = toks[start]; if (!t) return { matched: false };
  for (const nm of names) { const want = nm.join(''); if (want.length < 4 || nm.length > 1) continue; if (phon(t.n) === phon(want) || (lev(t.n, want) <= 2 && t.n[0] !== 'm' && phon(t.n).slice(-3) === phon(want).slice(-3) && Math.abs(t.n.length - want.length) <= 1)) {
    const cmd = String(text).slice(t.end).replace(/^[\s,.;:!?\-–—]+/, '').trim(); if (cmd && isCommand(cmd)) return { matched: true, exact: false, command: cmd, loose: true }; } }
  return { matched: false };
}
module.exports = { createWake, tokenize, PREFIX, looseMatch, phon };
