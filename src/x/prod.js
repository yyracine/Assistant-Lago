'use strict';
// Produtividade: tarefas, metas, hábitos, agenda/aniversários, Pomodoro, pausas, timers de cozinha, gastos, checklists, links de afiliado, atalhos de texto.
const { EventEmitter } = require('events'); const { JStore, uid } = require('./store');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYmd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const DEF = { tasks: [], goals: { date: '', items: [] }, habits: [], agenda: [], finance: [], links: [], checklists: [], snippets: [], macros: [], watches: [], priceAlerts: [], assets: { folders: [], tags: {} }, shop: [], recipes: [], cmds: [], pomo: { work: 25, short: 5, long: 15, every: 4, focus: true, auto: true }, wellness: { eyes: { on: false, min: 20 }, posture: { on: false, min: 45 }, water: { on: false, min: 60 } }, tab: {} };
const DEF_CHECK = { name: 'Vídeo do YouTube (Xerife Tech)', items: ['Roteiro pronto', 'Gravação / captura de tela', 'Edição + cortes', 'Narração e áudio limpos', 'Miniatura (A/B)', 'Título com palavra-chave', 'Descrição + capítulos + links de afiliado', 'Tags e legendas', 'Cartões e tela final', 'Agendar a publicação', 'Compartilhar nas redes'] };

class Prod extends EventEmitter {
  constructor({ file, now = () => new Date() }) { super(); this.s = new JStore(file, DEF); this.now = now; this.pomo = { phase: 'idle', left: 0, cycle: 0, running: false }; this.timer = null; this.wellLast = {}; this.fired = new Set(); this.timers = []; }
  get d() { return this.s.data; }
  save() { this.s.save(); }
  flush() { this.s.flush(); }
  today() { return ymd(this.now()); }

  // ---------- tarefas
  addTask({ title, prio = 2, due = null, time = null, notes = '', list = 'geral' }) {
    title = String(title || '').trim().slice(0, 200); if (!title) throw new Error('Escreva a tarefa.'); const t = { id: uid(), title, prio: Math.min(3, Math.max(1, prio | 0 || 2)), due: parseYmd(due) ? due : null, time: /^\d{2}:\d{2}$/.test(time || '') ? time : null, notes: String(notes).slice(0, 2000), list, done: false, created: Date.now() };
    this.d.tasks.unshift(t); this.save(); this.emit('tasks'); return t;
  }
  updateTask(id, patch) { const t = this.d.tasks.find((x) => x.id === id); if (!t) throw new Error('Tarefa não encontrada.'); for (const k of ['title', 'prio', 'due', 'time', 'notes', 'list']) if (patch[k] !== undefined) t[k] = patch[k]; this.save(); this.emit('tasks'); return t; }
  toggleTask(id) { const t = this.d.tasks.find((x) => x.id === id); if (!t) throw new Error('Tarefa não encontrada.'); t.done = !t.done; t.doneAt = t.done ? Date.now() : null; this.save(); this.emit('tasks'); return t; }
  removeTask(id) { this.d.tasks = this.d.tasks.filter((x) => x.id !== id); this.save(); this.emit('tasks'); }
  clearDone() { this.d.tasks = this.d.tasks.filter((x) => !x.done); this.save(); this.emit('tasks'); }
  listTasks({ filter = 'abertas' } = {}) {
    const td = this.today(); let l = this.d.tasks.slice();
    if (filter === 'abertas') l = l.filter((t) => !t.done); else if (filter === 'hoje') l = l.filter((t) => !t.done && t.due && t.due <= td); else if (filter === 'feitas') l = l.filter((t) => t.done);
    return l.sort((a, b) => (a.done - b.done) || ((a.due || '9') > (b.due || '9') ? 1 : -1) || a.prio - b.prio);
  }
  todaySummary() {
    const td = this.today(); const open = this.d.tasks.filter((t) => !t.done); const late = open.filter((t) => t.due && t.due < td); const hoje = open.filter((t) => t.due === td); const goals = this.goals().items.filter((g) => !g.done);
    const parts = []; if (hoje.length) parts.push(`${hoje.length} tarefa${hoje.length > 1 ? 's' : ''} para hoje: ${hoje.slice(0, 4).map((t) => t.title).join(', ')}`); if (late.length) parts.push(`${late.length} atrasada${late.length > 1 ? 's' : ''}: ${late.slice(0, 3).map((t) => t.title).join(', ')}`); if (goals.length) parts.push(`metas de hoje que faltam: ${goals.map((g) => g.text).join(', ')}`);
    return { hoje, late, goals, text: parts.length ? 'Falta ' + parts.join('; ') + '.' : open.length ? `Nada marcado para hoje, mas você tem ${open.length} tarefa${open.length > 1 ? 's' : ''} em aberto.` : 'Você está em dia: nenhuma tarefa em aberto.' };
  }
  // ---------- metas do dia (3 prioridades)
  goals() { const td = this.today(); if (this.d.goals.date !== td) { this.d.goals = { date: td, items: [] }; this.save(); } return this.d.goals; }
  setGoal(i, text) { const g = this.goals(); i = Math.min(2, Math.max(0, i | 0)); const txt = String(text || '').trim().slice(0, 120); if (!txt) { g.items.splice(i, 1); } else if (g.items[i]) g.items[i].text = txt; else g.items.push({ id: uid(), text: txt, done: false }); this.save(); this.emit('goals'); return g; }
  toggleGoal(id) { const g = this.goals(); const x = g.items.find((y) => y.id === id); if (x) { x.done = !x.done; this.save(); this.emit('goals'); } return g; }
  // ---------- hábitos
  addHabit(name, icon = '✅') { name = String(name || '').trim().slice(0, 60); if (!name) throw new Error('Dê um nome ao hábito.'); const h = { id: uid(), name, icon, log: {}, created: Date.now() }; this.d.habits.push(h); this.save(); return h; }
  removeHabit(id) { this.d.habits = this.d.habits.filter((h) => h.id !== id); this.save(); }
  toggleHabit(id, date = this.today()) { const h = this.d.habits.find((x) => x.id === id); if (!h) throw new Error('Hábito não encontrado.'); if (h.log[date]) delete h.log[date]; else h.log[date] = 1; this.save(); return this.habitView(h); }
  habitView(h) { let streak = 0; let d = this.now(); if (!h.log[ymd(d)]) d = addDays(d, -1); while (h.log[ymd(d)]) { streak++; d = addDays(d, -1); } const week = Array.from({ length: 7 }, (_, i) => { const k = ymd(addDays(this.now(), i - 6)); return { date: k, done: !!h.log[k] }; }); const total = Object.keys(h.log).length; return { id: h.id, name: h.name, icon: h.icon, streak, week, total, today: !!h.log[this.today()] }; }
  habits() { return this.d.habits.map((h) => this.habitView(h)); }

  // ---------- agenda e aniversários
  addEvent(e) { const title = String(e.title || '').trim().slice(0, 140); if (!title) throw new Error('Dê um título ao evento.'); if (!parseYmd(e.date)) throw new Error('Data inválida.'); const ev = { id: uid(), title, date: e.date, time: /^\d{2}:\d{2}$/.test(e.time || '') ? e.time : '', repeat: ['none', 'daily', 'weekly', 'monthly', 'yearly'].includes(e.repeat) ? e.repeat : 'none', kind: e.kind === 'aniversario' ? 'aniversario' : 'evento', notes: String(e.notes || '').slice(0, 500), remindMin: e.remindMin == null ? (e.time ? 10 : 0) : Math.max(0, e.remindMin | 0), remindDays: Math.max(0, e.remindDays | 0) }; if (ev.kind === 'aniversario') ev.repeat = 'yearly'; this.d.agenda.push(ev); this.save(); this.emit('agenda'); return ev; }
  removeEvent(id) { this.d.agenda = this.d.agenda.filter((e) => e.id !== id); this.save(); this.emit('agenda'); }
  occurs(ev, day) { // o evento cai neste dia (Date)?
    const s = parseYmd(ev.date); if (!s) return false; const k = ymd(day); if (k < ev.date) return false;
    switch (ev.repeat) { case 'daily': return true; case 'weekly': return s.getDay() === day.getDay(); case 'monthly': { const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate(); return day.getDate() === Math.min(s.getDate(), last); } case 'yearly': return s.getMonth() === day.getMonth() && (s.getDate() === day.getDate() || (s.getMonth() === 1 && s.getDate() === 29 && day.getDate() === 28 && new Date(day.getFullYear(), 1, 29).getMonth() !== 1)); default: return k === ev.date; }
  }
  agenda(from = this.now(), days = 30) {
    const out = []; for (let i = 0; i < days; i++) { const day = addDays(new Date(from.getFullYear(), from.getMonth(), from.getDate()), i); for (const ev of this.d.agenda) if (this.occurs(ev, day)) { const o = { ...ev, day: ymd(day) }; if (ev.kind === 'aniversario') { const y = parseYmd(ev.date).getFullYear(); if (y > 1900 && y < day.getFullYear()) o.age = day.getFullYear() - y; } out.push(o); } }
    return out.sort((a, b) => (a.day + (a.time || '00:00')).localeCompare(b.day + (b.time || '00:00')));
  }
  dueEvents() { // chamado a cada minuto: devolve avisos que vencem agora
    const now = this.now(); const out = []; const k = ymd(now); const nowMin = now.getHours() * 60 + now.getMinutes();
    for (const ev of this.d.agenda) {
      if (ev.time && this.occurs(ev, now)) { const [h, m] = ev.time.split(':').map(Number); const at = h * 60 + m; const key = `${ev.id}|${k}|t`; if (nowMin >= at - ev.remindMin && nowMin < at + 1 && !this.fired.has(key)) { this.fired.add(key); out.push({ ev, text: nowMin >= at ? `Agora: ${ev.title}` : `Daqui a ${at - nowMin} min: ${ev.title}` }); } }
      if (!ev.time || ev.remindDays) for (let n = ev.remindDays || 0; n >= 0; n -= Math.max(1, ev.remindDays || 1)) { const day = addDays(now, n); if (this.occurs(ev, day)) { const key = `${ev.id}|${k}|d${n}`; if (!this.fired.has(key) && nowMin >= 8 * 60) { this.fired.add(key); const o = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`; out.push({ ev, text: ev.kind === 'aniversario' ? `🎂 ${ev.title} faz aniversário ${o}!` : `${ev.title} é ${o}.` }); } if (!ev.remindDays) break; } if (!ev.remindDays) break; }
    }
    if (this.fired.size > 2000) this.fired.clear(); return out;
  }

  // próximos avisos (para o cartão com contagem regressiva): compromissos de hoje com hora e timers em andamento
  upcoming(withinMs = 600000) {
    const now = this.now(); const t0 = now.getTime(); const out = [];
    for (const ev of this.d.agenda) { if (!ev.time || !this.occurs(ev, now)) continue; const [h, m] = ev.time.split(':').map(Number); const d = new Date(now); d.setHours(h, m, 0, 0); const at = d.getTime(); if (at > t0 && at - t0 <= withinMs) out.push({ id: 'a' + ev.id, at, type: 'reminder', text: ev.title }); }
    for (const t of this.timers) if (t.end > t0 && t.end - t0 <= withinMs) out.push({ id: 't' + t.id, at: t.end, type: 'timer', text: t.label || 'Timer' });
    return out;
  }

  // ---------- Pomodoro
  pomoCfg() { return this.d.pomo; }
  setPomoCfg(p) { Object.assign(this.d.pomo, { work: Math.min(180, Math.max(1, p.work | 0 || this.d.pomo.work)), short: Math.min(60, Math.max(1, p.short | 0 || this.d.pomo.short)), long: Math.min(90, Math.max(1, p.long | 0 || this.d.pomo.long)), every: Math.min(10, Math.max(2, p.every | 0 || this.d.pomo.every)) }); if (p.focus !== undefined) this.d.pomo.focus = !!p.focus; if (p.auto !== undefined) this.d.pomo.auto = !!p.auto; this.save(); return this.d.pomo; }
  pomoStart(phase = 'work') { const c = this.d.pomo; const mins = phase === 'work' ? c.work : phase === 'long' ? c.long : c.short; this.pomo = { ...this.pomo, phase, left: mins * 60, total: mins * 60, running: true }; this._tick(); this.emit('pomo:phase', { phase, start: true }); this.emit('pomo', this.pomoState()); return this.pomoState(); }
  pomoPause() { this.pomo.running = !this.pomo.running; this._tick(); this.emit('pomo', this.pomoState()); return this.pomoState(); }
  pomoStop() { this.pomo = { phase: 'idle', left: 0, cycle: this.pomo.cycle, running: false }; this._tick(); this.emit('pomo:phase', { phase: 'idle' }); this.emit('pomo', this.pomoState()); return this.pomoState(); }
  pomoSkip() { return this._advance(false); }
  pomoState() { return { ...this.pomo, cfg: this.d.pomo }; }
  _tick() { clearInterval(this.timer); this.timer = null; if (this.pomo.running) { this.timer = setInterval(() => this._second(), 1000); if (this.timer.unref) this.timer.unref(); } }
  _second() { if (!this.pomo.running) return; this.pomo.left--; if (this.pomo.left <= 0) return this._advance(true); this.emit('pomo', this.pomoState()); }
  _advance(natural) {
    const c = this.d.pomo; const was = this.pomo.phase; let next = 'work'; let cycle = this.pomo.cycle;
    if (was === 'work') { cycle++; next = cycle % c.every === 0 ? 'long' : 'short'; this.d.stats = this.d.stats || {}; this.d.stats.pomos = (this.d.stats.pomos || 0) + 1; this.save(); }
    this.pomo.cycle = cycle; this.emit('pomo:end', { phase: was, next, natural, cycle });
    if (natural && !c.auto) { this.pomo = { phase: 'idle', left: 0, cycle, running: false }; this._tick(); this.emit('pomo:phase', { phase: 'idle' }); this.emit('pomo', this.pomoState()); return this.pomoState(); }
    return this.pomoStart(next);
  }

  // ---------- pausas (olhos, postura, água)
  wellness() { return this.d.wellness; }
  setWellness(w) { for (const k of ['eyes', 'posture', 'water']) if (w[k]) { this.d.wellness[k].on = !!w[k].on; if (w[k].min) this.d.wellness[k].min = Math.min(240, Math.max(5, w[k].min | 0)); } this.wellLast = {}; this.save(); return this.d.wellness; }
  wellDue(nowMs = Date.now()) {
    const out = []; const MSG = { eyes: '👀 Pausa para os olhos: olhe algo a 6 metros por 20 segundos.', posture: '🧍 Ajuste a postura: costas retas, ombros relaxados e levante um pouco.', water: '💧 Hora de beber água!' };
    for (const k of Object.keys(MSG)) { const c = this.d.wellness[k]; if (!c.on) continue; if (!this.wellLast[k]) { this.wellLast[k] = nowMs; continue; } if (nowMs - this.wellLast[k] >= c.min * 60000) { this.wellLast[k] = nowMs; out.push({ kind: k, text: MSG[k] }); } } return out;
  }

  // ---------- timers de cozinha
  addTimer(seconds, label = '') { seconds = Math.round(seconds); if (!(seconds >= 1 && seconds <= 86400)) throw new Error('Tempo inválido (1 segundo a 24 horas).'); const t = { id: uid(), label: String(label || '').slice(0, 60) || 'Timer', end: Date.now() + seconds * 1000, seconds }; this.timers.push(t); this.emit('timers'); return t; }
  cancelTimer(id) { this.timers = this.timers.filter((t) => t.id !== id); this.emit('timers'); }
  timersView(nowMs = Date.now()) { return this.timers.map((t) => ({ ...t, left: Math.max(0, Math.round((t.end - nowMs) / 1000)) })); }
  timersDue(nowMs = Date.now()) { const due = this.timers.filter((t) => t.end <= nowMs); if (due.length) { this.timers = this.timers.filter((t) => t.end > nowMs); this.emit('timers'); } return due; }

  // ---------- gastos
  addMoney({ type = 'saida', cat = 'Outros', desc = '', value, date }) { const v = Math.round(Number(String(value).replace(',', '.')) * 100) / 100; if (!(v > 0)) throw new Error('Valor inválido.'); const e = { id: uid(), type: type === 'entrada' ? 'entrada' : 'saida', cat: String(cat || 'Outros').slice(0, 30), desc: String(desc).slice(0, 100), value: v, date: parseYmd(date) ? date : this.today() }; this.d.finance.unshift(e); this.save(); return e; }
  removeMoney(id) { this.d.finance = this.d.finance.filter((e) => e.id !== id); this.save(); }
  moneySummary(month = this.today().slice(0, 7)) { const l = this.d.finance.filter((e) => e.date.startsWith(month)); const cats = {}; let ent = 0, sai = 0; for (const e of l) { if (e.type === 'entrada') ent += e.value; else { sai += e.value; cats[e.cat] = (cats[e.cat] || 0) + e.value; } } return { month, entradas: +ent.toFixed(2), saidas: +sai.toFixed(2), saldo: +(ent - sai).toFixed(2), categorias: Object.entries(cats).map(([cat, v]) => ({ cat, v: +v.toFixed(2) })).sort((a, b) => b.v - a.v), itens: l }; }

  // ---------- checklists
  checklists() { if (!this.d.checklists.length) { this.d.checklists.push({ id: uid(), name: DEF_CHECK.name, items: DEF_CHECK.items.map((t) => ({ t, done: false })), tpl: true }); this.save(); } return this.d.checklists; }
  newChecklist(name, fromId) { const src = this.checklists().find((c) => c.id === fromId) || this.checklists()[0]; const c = { id: uid(), name: String(name || src.name).slice(0, 80), items: src.items.map((i) => ({ t: i.t, done: false })), tpl: false, created: Date.now() }; this.d.checklists.push(c); this.save(); return c; }
  checkItem(id, i, done) { const c = this.d.checklists.find((x) => x.id === id); if (c && c.items[i]) { c.items[i].done = done === undefined ? !c.items[i].done : !!done; this.save(); } return c; }
  addCheckItem(id, t) { const c = this.d.checklists.find((x) => x.id === id); if (c && String(t).trim()) { c.items.push({ t: String(t).trim().slice(0, 120), done: false }); this.save(); } return c; }
  removeChecklist(id) { this.d.checklists = this.d.checklists.filter((c) => c.id !== id); this.save(); }

  // ---------- links de afiliado
  addLink({ name, url, tags = '' }) { url = String(url || '').trim(); if (!/^https?:\/\//i.test(url)) throw new Error('O link precisa começar com http:// ou https://'); const l = { id: uid(), name: String(name || url).slice(0, 80), url, short: '', tags: String(tags).slice(0, 80), uses: 0, created: Date.now() }; this.d.links.unshift(l); this.save(); return l; }
  useLink(id) { const l = this.d.links.find((x) => x.id === id); if (!l) throw new Error('Link não encontrado.'); l.uses++; this.save(); return l; }
  setShort(id, short) { const l = this.d.links.find((x) => x.id === id); if (l) { l.short = short; this.save(); } return l; }
  removeLink(id) { this.d.links = this.d.links.filter((x) => x.id !== id); this.save(); }

  // ---------- atalhos de texto (expansor)
  addSnippet(key, text) { key = String(key || '').trim().replace(/^;?/, ';').toLowerCase(); if (key.length < 3) throw new Error('A abreviação precisa ter pelo menos 2 letras (ex.: ;email).'); if (!String(text || '').trim()) throw new Error('Escreva o texto que vai substituir.'); const old = this.d.snippets.find((s) => s.key === key); if (old) { old.text = text; this.save(); return old; } const s = { id: uid(), key, text: String(text).slice(0, 5000), uses: 0 }; this.d.snippets.push(s); this.save(); return s; }
  removeSnippet(id) { this.d.snippets = this.d.snippets.filter((s) => s.id !== id); this.save(); }
  expand(sel, vars = {}) { const k = String(sel || '').trim().toLowerCase().replace(/^;?/, ';'); const s = this.d.snippets.find((x) => x.key === k); if (!s) return null; s.uses++; this.save(); return this.fill(s.text, vars); }
  fill(t, vars = {}) { const n = this.now(); const p2 = (x) => String(x).padStart(2, '0'); const M = { data: `${p2(n.getDate())}/${p2(n.getMonth() + 1)}/${n.getFullYear()}`, hora: `${p2(n.getHours())}:${p2(n.getMinutes())}`, dia: ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][n.getDay()], clip: vars.clip || '', ...vars }; return String(t).replace(/\{(\w+)\}/g, (m, k) => (k in M ? M[k] : m)); }
}
module.exports = { Prod, ymd, parseYmd, addDays, DEF_CHECK };
