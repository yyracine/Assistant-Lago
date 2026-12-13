'use strict';
// Extrait les chaînes de caractères visibles (à traduire) du code de Zeus.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const files = [];
function walk(p) {
  const st = fs.statSync(p);
  if (st.isDirectory()) { for (const e of fs.readdirSync(p)) walk(path.join(p, e)); }
  else if (/[.](js|html)$/.test(p) && !/vendor|node_modules|fr-dict|fr-core|tools/.test(p) && !/[\\/]fr[.]js$/.test(p)) files.push(p);
}
['main.js', 'preload.js', 'renderer', 'src'].forEach((r) => { const p = path.join(ROOT, r); if (fs.existsSync(p)) walk(p); });

// chaînes qui ne servent à rien de traduire
const SKIP = [/^[#.][\w-]+$/i, /^https?:\/\//i, /^[\d\s.,:%+\-/]+$/, /^[a-z0-9:_-]{1,40}$/i, /^[A-Z0-9_]{2,}$/, /^[a-z]+([A-Z][a-z]+)+$/,
  /^(rgba?|hsla?)\(/, /^[#][0-9a-f]{3,8}$/i, /(^|[^a-z])(px|em|rem|vh|vw|ms)$/i, /^\s*[@{};:,.]+\s*$/, /^[\p{Emoji}\p{S}\s]+$/u];
const PTWORDS = new Set('a o as os um uma uns umas de do da dos das em no na nos nas por para pra com sem que se como mais menos muito pouca pouco todo toda todos todas este esta esse essa isso isto aquele aquela eu voce voce tu ele ela nos eles elas meu minha seu sua nosso nossa nao sim ja ainda agora depois antes quando onde qual quais quem caiu feito feita abrir abra fechar feche limpar limpe sair salvar cancelar ok pronto aqui ali tudo nada sobre entre ate cada outro outra novo nova primeiro ultima hoje ontem amanha hora horas minuto minutos segundo segundos arquivo arquivos pasta pastas programa programas computador janela tela botao voz falar fala diga dizer fazer faz ajuda ajustes configuracao configurar instalar desinstalar backup limpeza memoria internet site sitios video musica noticia noticias clima tempo lembrete lembretes familia remedio senha seguranca aviso erro sucesso pronto carregando aguarde copiar colar mover renomear excluir apagar criar editar nome tamanho data hora valor total buscar procurar resultado resultados lista linha campo escolha selecione modo simples facil completo rapido lento ativo inativo ligado desligado'.split(' '));
function looksTranslatable(s) {
  const t = String(s).trim(); if (t.length < 2 || t.length > 400) return false;
  if (!/[A-Za-zÀ-ÿ]/.test(t)) return false;
  if (SKIP.some((re) => re.test(t))) return false;
  if (/\$\{/.test(t)) return false; // template dynamique : traité à part
  const words = t.toLowerCase().replace(/[^a-zà-ÿ0-9\s]/gi, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  if (words.some((w) => PTWORDS.has(w))) return true;
  if (/[à-ÿ]/i.test(t)) return true; // accent -> portugais (les identifiants JS n'en ont pas)
  return words.length >= 2 && /[a-z]/i.test(t) && /^[A-ZÀ-Ý"“']/.test(t) && !/[=<>(){};]/.test(t);
}
const count = new Map(); // string -> fichiers
function add(s, f, kind) {
  const t = s.replace(/\s+/g, ' ').trim(); if (!looksTranslatable(t)) return;
  if (!count.has(t)) count.set(t, { n: 0, files: new Set(), kind });
  const e = count.get(t); e.n++; e.files.add(path.relative(ROOT, f));
}
// -- JS
function jsStrings(src) {
  const out = [];
  const re = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g; let m;
  while ((m = re.exec(src))) out.push({ raw: m[0], quote: m[0][0] });
  return out;
}
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  if (f.endsWith('.html')) {
    const body = src.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, (x) => ' '.repeat(x.length));
    // noeuds texte
    for (const m of body.matchAll(/>([^<>]+)</g)) add(m[1], f, 'html-text');
    // attributs visibles
    for (const m of body.matchAll(/(?:placeholder|title|aria-label|alt|value)="([^"]*)"/g)) add(m[1], f, 'html-attr');
    continue;
  }
  for (const { raw } of jsStrings(src)) {
    const inner = raw.slice(1, -1);
    if (raw[0] === '`') { for (const part of inner.split(/\$\{[^}]*\}/)) add(part, f, 'template'); continue; }
    if (/\\u|\\x/.test(inner)) continue;
    add(inner, f, 'js');
  }
}
const list = [...count.entries()].map(([s, e]) => ({ s, n: e.n, kind: e.kind, files: [...e.files] }))
  .sort((a, b) => b.s.length - a.s.length);
fs.mkdirSync(path.join(ROOT, 'tools/out'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'tools/out/pt-strings.json'), JSON.stringify(list, null, 1), 'utf8');
fs.writeFileSync(path.join(ROOT, 'tools/out/pt-strings.txt'), list.map((x) => x.s).join('\n'), 'utf8');
const chars = list.reduce((a, x) => a + x.s.length, 0);
console.log('fichiers:', files.length, '| chaînes uniques:', list.length, '| caractères:', chars);
const byFile = {};
for (const x of list) for (const f of x.files) byFile[f] = (byFile[f] || 0) + 1;
console.log(Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([f, n]) => `${n}\t${f}`).join('\n'));
