'use strict';
// Utilidades locais (sem IA e sem internet, salvo onde dito): calculadora, conversão de unidades,
// listas, busca de arquivos, agenda (.ics) e casa inteligente (Home Assistant).
const fs = require('fs'); const path = require('path');
const { fold } = require('./text');

// ---------------- calculadora (sem eval)
const NUM_WORDS = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900, mil: 1000, meio: 0.5, metade: 0.5 };
function wordsToNumbers(f) { // "vinte e cinco" -> 25 ; "dois mil" -> 2000
  const toks = f.split(/\s+/); const out = []; let acc = null, cur = 0;
  const flush = () => { if (acc !== null || cur) { out.push(String((acc || 0) + cur)); acc = null; cur = 0; } };
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    if (w in NUM_WORDS) { const v = NUM_WORDS[w]; if (v === 1000) { acc = (acc || 0) + (cur || 1) * 1000; cur = 0; } else if (v === 0.5) { flush(); out.push('0.5'); } else cur += v; }
    else if (w === 'e' && (acc !== null || cur) && toks[i + 1] in NUM_WORDS) continue;
    else { flush(); out.push(w); }
  }
  flush(); return out.join(' ');
}
function toExpr(text) {
  let f = fold(String(text)).replace(/,/g, '.').replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2').replace(/\bpor cento\b/g, '%').replace(/\bpercent\w*/g, '%');
  f = f.replace(/(\d+(?:\.\d+)?)\s*(?:milhoes?|milhao)\b/g, '($1*1000000)').replace(/(\d+(?:\.\d+)?)\s+mil\b/g, '($1*1000)');
  f = wordsToNumbers(f);
  f = f.replace(/\braiz quadrada de\s+([\d.]+)/g, 'sqrt($1)').replace(/\bao quadrado\b/g, '^2').replace(/\bao cubo\b/g, '^3')
    .replace(/\belevado a(?:o)?\s*/g, '^').replace(/\bmais\b/g, '+').replace(/\bmenos\b/g, '-').replace(/\b(?:vezes|multiplicado por|x)\b/g, '*').replace(/\b(?:dividido por|dividido|sobre|dividir por)\b/g, '/')
    .replace(/([\d.]+)\s*%\s*de\s*([\d.]+)/g, '($1/100*$2)').replace(/\b(?:quanto e|quanto da|quanto fica|calcula|calcule|calcular|resultado de|e igual a|igual a|que e|conta|a conta de)\b/g, ' ');
  f = f.replace(/[^\d+\-*/^().%sqrt\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return f;
}
function evalExpr(expr) { // shunting-yard
  const tok = expr.match(/sqrt|\d+\.?\d*|\.\d+|[-+*/^()%]/g); if (!tok) throw new Error('Não entendi a conta.');
  const out = [], ops = []; const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 4, neg: 3, sqrt: 5 }; const right = { '^': true, neg: true, sqrt: true };
  let prev = null;
  const pop = () => { const o = ops.pop(); out.push(o); };
  for (const t of tok) {
    if (/^[\d.]/.test(t)) { out.push(parseFloat(t)); prev = 'n'; }
    else if (t === '(') { ops.push(t); prev = '('; }
    else if (t === ')') { while (ops.length && ops[ops.length - 1] !== '(') pop(); if (!ops.length) throw new Error('Parênteses sobrando.'); ops.pop(); prev = ')'; }
    else if (t === 'sqrt') { ops.push('sqrt'); prev = 'op'; }
    else { let o = t; if (o === '-' && (prev === null || prev === 'op' || prev === '(')) o = 'neg';
      if (o === '%' ) { out.push('%'); prev = 'n'; continue; }
      while (ops.length && ops[ops.length - 1] !== '(' && (prec[ops[ops.length - 1]] > prec[o] || (prec[ops[ops.length - 1]] === prec[o] && !right[o]))) pop();
      ops.push(o); prev = 'op'; }
  }
  while (ops.length) { if (ops[ops.length - 1] === '(') throw new Error('Parênteses sobrando.'); pop(); }
  const st = [];
  for (const x of out) {
    if (typeof x === 'number') st.push(x);
    else if (x === 'neg') st.push(-st.pop()); else if (x === 'sqrt') st.push(Math.sqrt(st.pop())); else if (x === '%') st.push(st.pop() / 100);
    else { const b = st.pop(), a = st.pop(); if (a === undefined || b === undefined) throw new Error('Conta incompleta.'); st.push(x === '+' ? a + b : x === '-' ? a - b : x === '*' ? a * b : x === '/' ? a / b : Math.pow(a, b)); }
  }
  if (st.length !== 1 || !isFinite(st[0])) throw new Error('Não consegui resolver essa conta.');
  return st[0];
}
function calc(text) { const e = toExpr(text); if (!/\d/.test(e)) throw new Error('Não entendi a conta.'); return evalExpr(e); }
const fmtNum = (n) => (Number.isInteger(n) ? n.toLocaleString('pt-BR') : n.toLocaleString('pt-BR', { maximumFractionDigits: 4 }));

// ---------------- conversão de unidades
const U = {}; const add = (cat, base, list) => { for (const [names, f] of list) for (const n of names.split('|')) U[n] = { cat, f, base }; };
add('comprimento', 'm', [['mm|milimetro|milimetros', 0.001], ['cm|centimetro|centimetros', 0.01], ['m|metro|metros', 1], ['km|quilometro|quilometros|kilometro|kilometros', 1000], ['polegada|polegadas|in', 0.0254], ['pe|pes|ft', 0.3048], ['jarda|jardas|yd', 0.9144], ['milha|milhas|mi', 1609.344]]);
add('massa', 'kg', [['mg|miligrama|miligramas', 1e-6], ['g|grama|gramas', 0.001], ['kg|quilo|quilos|quilograma|quilogramas|kilo|kilos', 1], ['tonelada|toneladas|t', 1000], ['libra|libras|lb', 0.45359237], ['onca|oncas|oz', 0.0283495]]);
add('volume', 'l', [['ml|mililitro|mililitros', 0.001], ['l|litro|litros', 1], ['galao|galoes|gal', 3.78541], ['xicara|xicaras', 0.24], ['copo|copos', 0.2], ['colher de sopa', 0.015], ['colher de cha', 0.005]]);
add('velocidade', 'm/s', [['km/h|kmh|quilometros por hora', 1 / 3.6], ['m/s|metros por segundo', 1], ['mph|milhas por hora', 0.44704], ['no|nos', 0.514444]]);
add('dados', 'b', [['b|byte|bytes', 1], ['kb|kilobyte|kilobytes', 1024], ['mb|megabyte|megabytes|mega|megas', 1048576], ['gb|gigabyte|gigabytes|giga|gigas', 1073741824], ['tb|terabyte|terabytes|tera|teras', 1099511627776]]);
add('area', 'm2', [['m2|metro quadrado|metros quadrados', 1], ['km2|quilometro quadrado|quilometros quadrados', 1e6], ['hectare|hectares|ha', 1e4], ['acre|acres', 4046.86], ['pe quadrado|pes quadrados', 0.092903]]);
add('tempo', 's', [['segundo|segundos|s', 1], ['minuto|minutos|min', 60], ['hora|horas|h', 3600], ['dia|dias', 86400], ['semana|semanas', 604800]]);
const TEMP = { c: 'c', celsius: 'c', 'graus celsius': 'c', f: 'f', fahrenheit: 'f', 'graus fahrenheit': 'f', k: 'k', kelvin: 'k' };
function convertUnits(v, from, to) {
  const a = fold(from).trim(), b = fold(to).trim();
  if (TEMP[a] && TEMP[b]) { const c = TEMP[a] === 'c' ? v : TEMP[a] === 'f' ? (v - 32) * 5 / 9 : v - 273.15; return TEMP[b] === 'c' ? c : TEMP[b] === 'f' ? c * 9 / 5 + 32 : c + 273.15; }
  const x = U[a], y = U[b]; if (!x || !y || x.cat !== y.cat) throw new Error('Não sei converter de ' + from + ' para ' + to + '.');
  return v * x.f / y.f;
}

// ---------------- listas (compras, tarefas...)
class Lists {
  constructor(file) { this.file = file; this.data = {}; try { this.data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {} }
  _save() { try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data)); fs.renameSync(this.file + '.tmp', this.file); } catch {} }
  get(name = 'compras') { return (this.data[name] || []).slice(); }
  all() { return Object.entries(this.data).map(([name, items]) => ({ name, items })); }
  add(name, items) { const l = (this.data[name] = this.data[name] || []); const added = []; for (const it of items) { const t = String(it).trim(); if (t && !l.some((x) => fold(x) === fold(t))) { l.push(t); added.push(t); } } this._save(); return added; }
  remove(name, items) { const l = this.data[name] || []; const gone = []; for (const it of items) { const k = fold(it); const i = l.findIndex((x) => fold(x) === k || fold(x).includes(k)); if (i >= 0) gone.push(l.splice(i, 1)[0]); } this._save(); return gone; }
  clear(name) { const n = (this.data[name] || []).length; this.data[name] = []; this._save(); return n; }
}
const splitItems = (s) => String(s || '').split(/,|\se\s|;|\n/).map((x) => x.replace(/^(?:um|uma|o|a)\s+/i, '').trim()).filter(Boolean);

// ---------------- busca de arquivos no PC
function findFiles(query, roots, { max = 8, depth = 5, maxScan = 60000 } = {}) {
  const words = fold(query).split(/\s+/).filter((w) => w.length > 1 && !['arquivo', 'documento', 'o', 'a', 'de', 'do', 'da', 'meu', 'minha'].includes(w)); if (!words.length) return [];
  const hits = []; let scanned = 0; const skip = /^(node_modules|appdata|\.git|\$recycle\.bin|windows|program files.*)$/i;
  const walk = (dir, d) => {
    if (d > depth || hits.length >= 200 || scanned > maxScan) return; let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      scanned++; if (e.name.startsWith('.') || skip.test(e.name)) continue; const full = path.join(dir, e.name); const f = fold(e.name);
      if (words.every((w) => f.includes(w))) { let st = null; try { st = fs.statSync(full); } catch {} hits.push({ name: e.name, path: full, dir: e.isDirectory(), mtime: st ? st.mtimeMs : 0 }); }
      if (e.isDirectory()) walk(full, d + 1);
    }
  };
  for (const r of roots) walk(r, 0);
  return hits.sort((a, b) => (a.dir - b.dir) || b.mtime - a.mtime).slice(0, max);
}

// ---------------- agenda (.ics: link secreto do Google Agenda ou arquivo)
function parseIcs(text, from, to) {
  const lines = String(text).replace(/\r/g, '').replace(/\n[ \t]/g, '').split('\n'); const evs = []; let cur = null;
  const pd = (v, tz) => { const m = String(v).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/); if (!m) return null; const allDay = !m[4]; const d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); return { d, allDay }; };
  for (const ln of lines) {
    if (ln === 'BEGIN:VEVENT') cur = {}; else if (ln === 'END:VEVENT') { if (cur && cur.start) evs.push(cur); cur = null; }
    else if (cur) { const i = ln.indexOf(':'); if (i < 0) continue; const key = ln.slice(0, i).split(';')[0].toUpperCase(); const val = ln.slice(i + 1);
      if (key === 'DTSTART') { const p = pd(val); if (p) { cur.start = p.d; cur.allDay = p.allDay; } } else if (key === 'DTEND') { const p = pd(val); if (p) cur.end = p.d; }
      else if (key === 'SUMMARY') cur.title = val.replace(/\\,/g, ',').replace(/\\n/g, ' ').replace(/\\;/g, ';'); else if (key === 'LOCATION') cur.where = val.replace(/\\,/g, ',');
      else if (key === 'RRULE') cur.rrule = Object.fromEntries(val.split(';').map((x) => x.split('='))); else if (key === 'EXDATE') (cur.ex = cur.ex || []).push(...val.split(',').map((x) => (pd(x) || {}).d).filter(Boolean)); }
  }
  const out = []; const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  for (const e of evs) {
    const dur = e.end ? e.end - e.start : 0;
    if (!e.rrule) { if (e.start >= from && e.start <= to || (e.end && e.start < from && e.end > from)) out.push({ title: e.title || '(sem título)', start: e.start, allDay: e.allDay, where: e.where }); continue; }
    const r = e.rrule; const iv = +r.INTERVAL || 1; const until = r.UNTIL ? (pd(r.UNTIL) || {}).d : null; let count = +r.COUNT || Infinity; let n = 0; const cur2 = new Date(e.start);
    for (let guard = 0; guard < 4000 && cur2 <= to && (!until || cur2 <= until) && n < count; guard++) {
      let ok = true; if (r.FREQ === 'WEEKLY' && r.BYDAY) ok = r.BYDAY.split(',').map((x) => x.slice(-2)).includes(DAYS[cur2.getDay()]);
      if (ok) { n++; if (cur2 >= from && !(e.ex || []).some((x) => x.getTime() === cur2.getTime())) out.push({ title: e.title || '(sem título)', start: new Date(cur2), allDay: e.allDay, where: e.where }); }
      if (r.FREQ === 'DAILY') cur2.setDate(cur2.getDate() + iv); else if (r.FREQ === 'WEEKLY') { if (r.BYDAY) cur2.setDate(cur2.getDate() + 1); else cur2.setDate(cur2.getDate() + 7 * iv); } else if (r.FREQ === 'MONTHLY') cur2.setMonth(cur2.getMonth() + iv); else if (r.FREQ === 'YEARLY') cur2.setFullYear(cur2.getFullYear() + iv); else break;
    }
    void dur;
  }
  return out.sort((a, b) => a.start - b.start);
}
function agendaSpeech(evs, label = 'hoje') {
  if (!evs.length) return `Você não tem compromissos ${label}.`;
  return `Você tem ${evs.length} compromisso${evs.length > 1 ? 's' : ''} ${label}: ` + evs.slice(0, 6).map((e) => (e.allDay ? 'o dia todo' : e.start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })) + ', ' + e.title).join('; ') + '.';
}

// ---------------- casa inteligente (Home Assistant)
class HomeAssistant {
  constructor({ settings, fetchImpl = fetch }) { this.settings = settings; this.fetch = fetchImpl; }
  cfg() { const h = this.settings.get().home || {}; return { url: String(h.url || '').replace(/\/$/, ''), token: this.settings.secret('ha_token') }; }
  ready() { const c = this.cfg(); return !!(c.url && c.token); }
  async _req(method, p, body) {
    const c = this.cfg(); if (!c.url || !c.token) throw new Error('Configure o Home Assistant em Ajustes → Casa inteligente (endereço e token).');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
    try { const r = await this.fetch(c.url + p, { method, headers: { authorization: 'Bearer ' + c.token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal }); if (!r.ok) throw new Error(r.status === 401 ? 'O Home Assistant recusou o token.' : 'Home Assistant respondeu ' + r.status); const tx = await r.text(); try { return JSON.parse(tx); } catch { return tx; } }
    finally { clearTimeout(t); }
  }
  async devices() { const st = await this._req('GET', '/api/states'); return st.filter((s) => /^(light|switch|fan|cover|input_boolean|scene|script|climate|media_player|lock)\./.test(s.entity_id)).map((s) => ({ id: s.entity_id, name: s.attributes.friendly_name || s.entity_id, state: s.state, domain: s.entity_id.split('.')[0] })); }
  async find(name) { const k = fold(name); const l = await this.devices(); const ws = k.split(/\s+/).filter((w) => w.length > 1 && !/^(a|o|as|os|da|do|de|luz|luzes|lampada)$/.test(w));
    return l.map((d) => ({ d, score: fold(d.name) === k ? 10 : fold(d.name).includes(k) ? 6 : ws.length && ws.every((w) => fold(d.name).includes(w)) ? 4 : ws.some((w) => fold(d.name).includes(w)) ? 1 : 0 })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.d); }
  async act(acao, name) {
    const m = await this.find(name); if (!m.length) return { ok: false, message: `Não achei "${name}" na sua casa.` }; const d = m[0];
    const svc = { ligar: d.domain === 'cover' ? 'open_cover' : d.domain === 'lock' ? 'unlock' : 'turn_on', desligar: d.domain === 'cover' ? 'close_cover' : d.domain === 'lock' ? 'lock' : 'turn_off', alternar: 'toggle' }[acao];
    if (acao === 'status') return { ok: true, message: `${d.name} está ${d.state}.` };
    if (!svc) return { ok: false, message: 'Ação desconhecida.' };
    const domain = d.domain === 'scene' || d.domain === 'script' ? d.domain : d.domain; await this._req('POST', `/api/services/${domain}/${d.domain === 'scene' || d.domain === 'script' ? 'turn_on' : svc}`, { entity_id: d.id });
    return { ok: true, message: `${d.name}: ${acao === 'alternar' ? 'alternei' : acao === 'ligar' ? 'ligado' : 'desligado'}.` };
  }
}

module.exports = { calc, toExpr, evalExpr, fmtNum, convertUnits, Lists, splitItems, findFiles, parseIcs, agendaSpeech, HomeAssistant, wordsToNumbers };
