'use strict';
// Ferramentas puras (sem Electron): texto, legendas, calculadora, unidades, utilitários de desenvolvedor.
const crypto = require('crypto');
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- conversor de formatos de texto
const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'para', 'por', 'com', 'um', 'uma']);
const TEXT_OPS = {
  maiusculas: (t) => t.toUpperCase(), minusculas: (t) => t.toLowerCase(),
  titulo: (t) => t.toLowerCase().replace(/(^|[\s\-(])(\p{L})(\p{L}*)/gu, (m, a, b, c, off) => { const w = b + c; return a + (off > 0 && SMALL.has(w) ? w : b.toUpperCase() + c); }),
  frase: (t) => t.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
  sem_acentos: (t) => fold(t),
  limpar_formatacao: (t) => t.replace(/[\u200b\u200c\u200d\ufeff]/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
  tirar_linhas_vazias: (t) => t.split(/\r?\n/).filter((l) => l.trim()).join('\n'),
  tirar_duplicadas: (t) => { const s = new Set(); return t.split(/\r?\n/).filter((l) => { const k = l.trim().toLowerCase(); if (s.has(k)) return false; s.add(k); return true; }).join('\n'); },
  ordenar_linhas: (t) => t.split(/\r?\n/).sort((a, b) => a.localeCompare(b, 'fr-FR')).join('\n'),
  inverter_linhas: (t) => t.split(/\r?\n/).reverse().join('\n'),
  numerar_linhas: (t) => t.split(/\r?\n/).map((l, i) => `${i + 1}. ${l}`).join('\n'),
  slug: (t) => fold(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
  camel: (t) => fold(t).toLowerCase().replace(/[^a-z0-9]+(.)?/g, (m, c) => (c ? c.toUpperCase() : '')),
  snake: (t) => fold(t).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
  uma_linha: (t) => t.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim(),
};
function countText(t) { const s = String(t || ''); const words = (s.match(/\p{L}[\p{L}\p{N}'’-]*|\p{N}+/gu) || []).length; return { caracteres: s.length, sem_espacos: s.replace(/\s/g, '').length, palavras: words, linhas: s ? s.split(/\r?\n/).length : 0, paragrafos: s.split(/\n\s*\n/).filter((x) => x.trim()).length, leitura_min: Math.max(1, Math.round(words / 200)) }; }

// ---------- legendas: SRT, VTT, ASS, TXT
const pad = (n, l = 2) => String(Math.floor(n)).padStart(l, '0');
function parseTs(s) { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d{1,3})/.exec(s); if (!m) return null; return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +String(m[4]).padEnd(3, '0') / 1000; }
const fmtSrt = (t, sep = ',') => { t = Math.max(0, t); return `${pad(t / 3600)}:${pad((t % 3600) / 60)}:${pad(t % 60)}${sep}${pad(Math.round((t % 1) * 1000), 3).replace(/^1000$/, '999')}`; };
const fmtAss = (t) => { t = Math.max(0, t); return `${Math.floor(t / 3600)}:${pad((t % 3600) / 60)}:${pad(t % 60)}.${pad(Math.round((t % 1) * 100), 2).replace(/^100$/, '99')}`; };
function parseSubs(text) {
  const raw = String(text || '').replace(/^\ufeff/, '').replace(/\r/g, ''); const cues = [];
  if (/^\s*\[Script Info\]/im.test(raw) || /^Dialogue:/m.test(raw)) {
    let fmt = null; for (const l of raw.split('\n')) { if (/^Format:/i.test(l) && !fmt) { const f = l.slice(7).split(',').map((x) => x.trim().toLowerCase()); if (f.includes('start')) fmt = f; } const m = /^Dialogue:\s*(.*)$/i.exec(l); if (m && fmt) { const parts = m[1].split(','); const st = parts[fmt.indexOf('start')], en = parts[fmt.indexOf('end')]; const txt = parts.slice(fmt.indexOf('text')).join(',').replace(/\{[^}]*\}/g, '').replace(/\\N/g, '\n').replace(/\\h/g, ' ').trim(); const a = parseTs(st.replace(/^(\d+):/, '$1:').replace(/\.(\d+)$/, (x, d) => '.' + String(d).padEnd(3, '0'))), b = parseTs(en.replace(/\.(\d+)$/, (x, d) => '.' + String(d).padEnd(3, '0'))); if (a != null && b != null && txt) cues.push({ start: a, end: b, text: txt }); } }
    return cues;
  }
  for (const blk of raw.split(/\n\s*\n/)) {
    const lines = blk.split('\n').filter((l) => l.trim() !== ''); const i = lines.findIndex((l) => /-->/.test(l)); if (i < 0) continue;
    const [a, b] = lines[i].split('-->').map((x) => parseTs(x.trim().split(/\s+/)[0])); if (a == null || b == null) continue; const txt = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim(); if (txt) cues.push({ start: a, end: b, text: txt });
  }
  return cues;
}
function subsTo(cues, fmt, { shift = 0 } = {}) {
  const c = cues.map((x) => ({ ...x, start: Math.max(0, x.start + shift), end: Math.max(0, x.end + shift) }));
  if (fmt === 'srt') return c.map((x, i) => `${i + 1}\n${fmtSrt(x.start)} --> ${fmtSrt(x.end)}\n${x.text}\n`).join('\n');
  if (fmt === 'vtt') return 'WEBVTT\n\n' + c.map((x) => `${fmtSrt(x.start, '.')} --> ${fmtSrt(x.end, '.')}\n${x.text}\n`).join('\n');
  if (fmt === 'ass') return `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,64,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,3,1,2,40,40,60,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + c.map((x) => `Dialogue: 0,${fmtAss(x.start)},${fmtAss(x.end)},Default,,0,0,0,,${x.text.replace(/\n/g, '\\N')}`).join('\n') + '\n';
  if (fmt === 'txt') return c.map((x) => x.text).join('\n');
  throw new Error('Formato de legenda desconhecido: ' + fmt);
}

// ---------- calculadora segura (sem eval): + - * / ^ % ( ) , funções e constantes
function calc(expr) {
  const s = String(expr).toLowerCase().replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/\bx\b/g, '*').replace(/(\d+(?:\.\d+)?)\s*%\s*de\s*/g, '$1*0.01*').replace(/(\d)\s*%\s*(?=\d|\()/g, '$1*0.01*').replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');
  const tok = []; const re = /\s*(\d+(?:\.\d+)?(?:e[+-]?\d+)?|[a-z]+|\*\*|[-+*/^()])/gy; let m; let last = 0; while ((m = re.exec(s))) { tok.push(m[1]); last = re.lastIndex; } if (s.slice(last).trim()) throw new Error('Expressão inválida.');
  let i = 0; const F = { sqrt: Math.sqrt, sin: (x) => Math.sin(x * Math.PI / 180), cos: (x) => Math.cos(x * Math.PI / 180), tan: (x) => Math.tan(x * Math.PI / 180), log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp }; const C = { pi: Math.PI, e: Math.E };
  const peek = () => tok[i], eat = () => tok[i++];
  function prim() { const t = eat(); if (t === undefined) throw new Error('Expressão incompleta.'); if (t === '(') { const v = add(); if (eat() !== ')') throw new Error('Faltou fechar parêntese.'); return v; } if (t === '-') return -pow(); if (t === '+') return pow(); if (/^\d/.test(t)) return parseFloat(t); if (F[t]) { if (peek() !== '(') throw new Error('Use ' + t + '(…)'); eat(); const v = add(); if (eat() !== ')') throw new Error('Faltou fechar parêntese.'); return F[t](v); } if (t in C) return C[t]; throw new Error('Não entendi: ' + t); }
  function pow() { let b = prim(); if (peek() === '^' || peek() === '**') { eat(); b = Math.pow(b, pow()); } return b; }
  function mul() { let v = pow(); while (peek() === '*' || peek() === '/') { const o = eat(); const r = pow(); v = o === '*' ? v * r : v / r; } return v; }
  function add() { let v = mul(); while (peek() === '+' || peek() === '-') { const o = eat(); const r = mul(); v = o === '+' ? v + r : v - r; } return v; }
  const v = add(); if (i < tok.length) throw new Error('Sobrou algo na expressão.'); if (!isFinite(v)) throw new Error('Resultado inválido (divisão por zero?).'); return +v.toPrecision(14);
}

// ---------- unidades
const UNITS = {
  comprimento: { base: 'm', u: { mm: 0.001, cm: 0.01, m: 1, km: 1000, pol: 0.0254, pe: 0.3048, jarda: 0.9144, milha: 1609.344 } },
  massa: { base: 'kg', u: { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237 } },
  volume: { base: 'l', u: { ml: 0.001, l: 1, m3: 1000, 'xicara': 0.24, 'colher_sopa': 0.015, 'colher_cha': 0.005, galao_us: 3.785411784, 'fl_oz': 0.0295735295625 } },
  area: { base: 'm2', u: { cm2: 0.0001, m2: 1, ha: 10000, km2: 1e6, pe2: 0.09290304, acre: 4046.8564224 } },
  velocidade: { base: 'ms', u: { ms: 1, kmh: 1 / 3.6, mph: 0.44704, nos: 0.514444 } },
  tempo: { base: 's', u: { ms: 0.001, s: 1, min: 60, h: 3600, dia: 86400, semana: 604800 } },
  dados: { base: 'B', u: { bit: 0.125, B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 } },
};
function convertUnit(cat, v, from, to) {
  v = Number(v); if (!isFinite(v)) throw new Error('Número inválido.');
  if (cat === 'temperatura') { const toC = { C: (x) => x, F: (x) => (x - 32) * 5 / 9, K: (x) => x - 273.15 }; const fromC = { C: (x) => x, F: (x) => x * 9 / 5 + 32, K: (x) => x + 273.15 }; if (!toC[from] || !fromC[to]) throw new Error('Unidade desconhecida.'); return +fromC[to](toC[from](v)).toPrecision(10); }
  const c = UNITS[cat]; if (!c || !(from in c.u) || !(to in c.u)) throw new Error('Unidade desconhecida.'); return +(v * c.u[from] / c.u[to]).toPrecision(10);
}

// ---------- utilitários de desenvolvedor
const hashes = (text) => Object.fromEntries(['md5', 'sha1', 'sha256', 'sha512'].map((a) => [a, crypto.createHash(a).update(String(text), 'utf8').digest('hex')]));
const b64 = { enc: (t) => Buffer.from(String(t), 'utf8').toString('base64'), dec: (t) => Buffer.from(String(t).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8') };
function jsonTool(t, mode) { const o = JSON.parse(t); return mode === 'min' ? JSON.stringify(o) : JSON.stringify(o, null, 2); }
function jwtDecode(t) { const p = String(t).trim().split('.'); if (p.length < 2) throw new Error('Isso não parece um JWT.'); const j = (x) => JSON.parse(b64.dec(x)); const out = { cabecalho: j(p[0]), dados: j(p[1]) }; if (out.dados.exp) out.expira_em = new Date(out.dados.exp * 1000).toLocaleString('fr-FR'); return out; }
function regexTest(pattern, flags, text) { const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g'); const out = []; let m; let guard = 0; while ((m = re.exec(text)) && guard++ < 500) { out.push({ i: m.index, m: m[0], g: m.slice(1) }); if (m[0] === '') re.lastIndex++; } return out; }
function timestamp(v) { v = String(v).trim(); if (/^\d{9,13}$/.test(v)) { const n = v.length > 10 ? +v : +v * 1000; const d = new Date(n); return { iso: d.toISOString(), local: d.toLocaleString('fr-FR'), unix: Math.floor(n / 1000) }; } const d = new Date(v); if (isNaN(d)) throw new Error('Data não reconhecida.'); return { iso: d.toISOString(), local: d.toLocaleString('fr-FR'), unix: Math.floor(d.getTime() / 1000) }; }
function colorConv(v) {
  v = String(v).trim(); let r, g, b; let m;
  if ((m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v))) { let h = m[1]; if (h.length === 3) h = [...h].map((x) => x + x).join(''); [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  else if ((m = /^rgb\(?\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(v))) [r, g, b] = [+m[1], +m[2], +m[3]];
  else if ((m = /^hsl\(?\s*(\d+)[ ,]+(\d+)%?[ ,]+(\d+)%?/i.exec(v))) { const h = +m[1] / 360, s = +m[2] / 100, l = +m[3] / 100; const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; [r, g, b] = [f(0), f(8), f(4)].map((x) => Math.round(x * 255)); }
  else throw new Error('Use #RRGGBB, rgb(r,g,b) ou hsl(h,s,l).'); if ([r, g, b].some((x) => !(x >= 0 && x <= 255))) throw new Error('Cor fora do intervalo.');
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const R = r / 255, G = g / 255, B = b / 255; h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h *= 60; }
  return { hex: '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase(), rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)` };
}
const uuid = () => crypto.randomUUID();
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat'.split(' ');
const lorem = (n = 50) => { const w = []; for (let i = 0; i < n; i++) w.push(LOREM[(i * 7 + (i >> 2)) % LOREM.length]); const t = w.join(' '); return t.charAt(0).toUpperCase() + t.slice(1) + '.'; };
function passwordGen({ length = 18, upper = true, lower = true, digits = true, symbols = true, noAmbiguous = true } = {}) {
  let sets = []; const A = (x) => (noAmbiguous ? x.replace(/[Il1O0o]/g, '') : x); if (lower) sets.push(A('abcdefghijklmnopqrstuvwxyz')); if (upper) sets.push(A('ABCDEFGHIJKLMNOPQRSTUVWXYZ')); if (digits) sets.push(A('0123456789')); if (symbols) sets.push('!@#$%&*?-_+=');
  if (!sets.length) sets = [A('abcdefghijklmnopqrstuvwxyz')]; length = Math.max(4, Math.min(128, length | 0)); const all = sets.join(''); const pick = (s) => s[crypto.randomInt(s.length)];
  const out = sets.map(pick); while (out.length < length) out.push(pick(all)); for (let i = out.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out.join('').slice(0, length);
}
function passwordScore(p) { p = String(p); let pool = 0; if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^A-Za-z0-9]/.test(p)) pool += 32; const bits = p.length * Math.log2(Math.max(pool, 1)); const rep = /(.)\1{2,}|0123|1234|abcd|qwer|senha|password/i.test(p); const b = Math.max(0, bits - (rep ? 20 : 0)); return { bits: Math.round(b), nivel: b < 40 ? 'fraca' : b < 60 ? 'razoável' : b < 80 ? 'boa' : 'excelente' }; }

module.exports = { fold, TEXT_OPS, countText, parseSubs, subsTo, calc, UNITS, convertUnit, hashes, b64, jsonTool, jwtDecode, regexTest, timestamp, colorConv, uuid, lorem, passwordGen, passwordScore };
