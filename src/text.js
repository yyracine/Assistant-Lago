'use strict';
// Utilidades de texto pt-BR (puras, testáveis sem Electron).

function foldChar(ch) {
  const d = ch.normalize('NFD');
  const o = d.length > 1 && /^[^̀-ͯ][̀-ͯ]+$/.test(d) ? d[0] : ch;
  const l = o.toLowerCase();
  return l.length === o.length ? l : o;
}
// Remove acentos e põe em minúsculas mantendo o MESMO comprimento do original
// (assim índices de regex no texto "dobrado" servem para fatiar o original).
function fold(s) { let o = ''; for (const ch of String(s ?? '')) o += foldChar(ch); return o; }
function norm(s) { return fold(s).replace(/[^a-z0-9]+/g, ' ').trim(); }

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const U = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
const T = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };

// "vinte e cinco" -> "25"; "cento e dez" -> "110" (trabalha em texto já "dobrado").
function replaceNumberWords(f) {
  const tk = f.split(/\s+/); const out = [];
  for (let i = 0; i < tk.length; i++) {
    const w = tk[i]; let val = null;
    if (w === 'cem') val = 100;
    else if (w === 'cento') { val = 100; if (tk[i + 1] === 'e' && (tk[i + 2] in T || tk[i + 2] in U)) { val += (T[tk[i + 2]] ?? U[tk[i + 2]]); i += 2; if (val % 10 === 0 && tk[i + 1] === 'e' && tk[i + 2] in U && U[tk[i + 2]] < 10) { val += U[tk[i + 2]]; i += 2; } } }
    else if (w in T) { val = T[w]; if (tk[i + 1] === 'e' && tk[i + 2] in U && U[tk[i + 2]] < 10) { val += U[tk[i + 2]]; i += 2; } }
    else if (w in U) val = U[w];
    out.push(val === null ? w : String(val));
  }
  return out.join(' ');
}
function firstNumber(s) {
  const m = replaceNumberWords(fold(s)).match(/\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(',', '.')) : null;
}

// "5 minutos", "uma hora e meia", "meia hora", "1h30", "30 segundos" -> segundos (ou null)
function parseDuration(s) {
  let t = replaceNumberWords(fold(s)); let total = 0, found = false;
  t = t.replace(/(\d+)\s*h\s*(\d{1,2})\b(?!\s*(?:min|seg))/g, (m, h, mi) => { total += h * 3600 + mi * 60; found = true; return ' '; });
  t = t.replace(/(\d+(?:[.,]\d+)?)\s*(horas?|hrs?|h)\b/g, (m, n) => { total += parseFloat(n.replace(',', '.')) * 3600; found = true; return ' '; });
  t = t.replace(/(\d+(?:[.,]\d+)?)\s*(minutos?|mins?|min)\b/g, (m, n) => { total += parseFloat(n.replace(',', '.')) * 60; found = true; return ' '; });
  t = t.replace(/(\d+)\s*(segundos?|segs?|s)\b/g, (m, n) => { total += +n; found = true; return ' '; });
  if (/\bmeia hora\b/.test(t)) { total += 1800; found = true; }
  else if (found && /\be meia\b/.test(t)) total += 1800;
  return found ? Math.round(total) : null;
}

// "as 7", "7:30", "7 e meia", "19h45", "as 7 da noite" -> {h, m} ou null
function parseClock(s) {
  const t = replaceNumberWords(fold(s)); let h = null, m = 0;
  let x = t.match(/\b(\d{1,2})\s*[:h]\s*(\d{2})\b/);
  if (x) { h = +x[1]; m = +x[2]; }
  else if ((x = t.match(/\b(?:as|para as|pras|as)\s+(\d{1,2})\s*(?:horas?|h)?\s*(?:e\s+(meia|quinze|\d{1,2}))?/))) {
    h = +x[1]; if (x[2]) m = x[2] === 'meia' ? 30 : x[2] === 'quinze' ? 15 : +x[2];
  } else if ((x = t.match(/\b(\d{1,2})\s*horas?\b(?:\s+e\s+(meia|\d{1,2}))?/))) {
    h = +x[1]; if (x[2]) m = x[2] === 'meia' ? 30 : +x[2];
  }
  if (h === null || h > 24 || m > 59) return null;
  if (/\b(tarde|noite)\b/.test(t) && h < 12) h += 12;
  if (/\bmeia noite\b/.test(t)) h = 0;
  if (h === 24) h = 0;
  return { h, m };
}

function formatBytes(n) {
  if (!isFinite(n) || n <= 0) return '0 MB';
  const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return (n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)).toString().replace('.', ',') + ' ' + u[i];
}
function formatDuration(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; const p = [];
  if (h) p.push(h + (h === 1 ? ' hora' : ' horas'));
  if (m) p.push(m + (m === 1 ? ' minuto' : ' minutos'));
  if (s && !h) p.push(s + (s === 1 ? ' segundo' : ' segundos'));
  return p.join(' e ') || '0 segundos';
}
module.exports = { fold, norm, lev, replaceNumberWords, firstNumber, parseDuration, parseClock, formatBytes, formatDuration };
