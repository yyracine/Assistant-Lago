'use strict';
const fs = require('fs'); const { EventEmitter } = require('events');
const { formatDuration } = require('./text');

function clockToTs(h, m, now) { const d = new Date(now); d.setHours(h, m, 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1); return d.getTime(); }
// próxima ocorrência de "HH:MM" em dias da semana (0=dom). days vazio = todo dia.
function nextRepeat(time, days, now) {
  const [h, m] = time.split(':').map(Number);
  for (let i = 0; i < 8; i++) { const d = new Date(now); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0); if (d.getTime() > now && (!days || !days.length || days.includes(d.getDay()))) return d.getTime(); }
  return now + 86400000;
}
class Reminders extends EventEmitter {
  constructor({ file, now = () => Date.now() }) {
    super(); this.file = file; this.now = now; this.items = []; this.notes = []; this.timer = null; this._load();
  }
  _load() { try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.items = j.items || []; this.notes = j.notes || []; } catch {} }
  _save() { try { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ items: this.items, notes: this.notes })); fs.renameSync(this.file + '.tmp', this.file); } catch {} }
  _id() { return Math.random().toString(36).slice(2, 9); }
  add({ type = 'reminder', at, text = '', repeat = null, tool = null, args = null, sound = true, overlay = true }) {
    const it = { id: this._id(), type, at, text, repeat, tool, args, sound: sound !== false, overlay: overlay !== false }; this.items.push(it); this._save(); this.emit('change'); return it;
  }
  // lembrete completo da tela: data/hora exatas, repetição (dias da semana) e aviso com ou sem som
  create({ text, at, time, date, days, sound = true, overlay = true, type = 'reminder' }) {
    const label = String(text || '').trim().slice(0, 200); if (!label) return { ok: false, message: 'Escreva o que devo lembrar.' };
    const now = this.now(); let when = Number(at) || 0;
    if (!when && date && time) { const [y, mo, d] = String(date).split('-').map(Number); const [h, mi] = String(time).split(':').map(Number); when = new Date(y, (mo || 1) - 1, d || 1, h || 0, mi || 0, 0, 0).getTime(); }
    const rep = Array.isArray(days) && time ? { time, days: days.map(Number).filter((n) => n >= 0 && n <= 6) } : null;
    if (!when && rep) when = nextRepeat(rep.time, rep.days, now); if (!when) return { ok: false, message: 'Escolha a data e a hora.' };
    if (when <= now - 60000 && !rep) return { ok: false, message: 'Essa data e hora já passaram.' };
    return { ok: true, item: this.add({ type, at: when, text: label, repeat: rep, sound, overlay }) };
  }
  snooze(it, minutes = 5) { const m = Math.max(1, Math.min(240, Number(minutes) || 5)); return this.add({ type: it.type === 'schedule' ? 'reminder' : it.type, at: this.now() + m * 60000, text: it.text, sound: it.sound, overlay: it.overlay }); }
  takeLegacyNotes() { const n = this.notes; this.notes = []; if (n.length) this._save(); return n; }
  timerIn(seconds, label = '') { return this.add({ type: 'timer', at: this.now() + seconds * 1000, text: label }); }
  reminderIn(seconds, text) { return this.add({ type: 'reminder', at: this.now() + seconds * 1000, text }); }
  reminderAt(h, m, text, type = 'reminder') { return this.add({ type, at: clockToTs(h, m, this.now()), text }); }
  schedule({ label, tool, args, time, days }) { return this.add({ type: 'schedule', at: nextRepeat(time, days, this.now()), text: label, repeat: { time, days: days || [] }, tool, args }); }
  list(types) { return this.items.filter((i) => !types || types.includes(i.type)).sort((a, b) => a.at - b.at); }
  cancel(idOrAll, types) {
    const before = this.items.length;
    this.items = this.items.filter((i) => !(idOrAll === 'all' ? (!types || types.includes(i.type)) : i.id === idOrAll));
    this._save(); this.emit('change'); return before - this.items.length;
  }
  addNote(text) { const n = { id: this._id(), t: this.now(), text }; this.notes.push(n); this._save(); this.emit('change'); return n; }
  deleteNote(id) { this.notes = this.notes.filter((n) => n.id !== id); this._save(); this.emit('change'); }
  tick() {
    const now = this.now(); const due = this.items.filter((i) => i.at <= now);
    for (const it of due) {
      const late = now - it.at > 10 * 60 * 1000;
      if (it.repeat) it.at = nextRepeat(it.repeat.time, it.repeat.days, now + 1000); else this.items = this.items.filter((x) => x.id !== it.id);
      if (late && it.type === 'schedule') continue; // não roda limpeza agendada "atrasada" ao abrir o app
      this.emit('fire', { ...it, late });
    }
    if (due.length) { this._save(); this.emit('change'); }
  }
  start() { if (this.timer) return; this.tick(); this.timer = setInterval(() => this.tick(), 1000); }
  stop() { clearInterval(this.timer); this.timer = null; }
  describe(it) {
    const now = this.now(); const left = Math.max(0, Math.round((it.at - now) / 1000));
    const hhmm = new Date(it.at).toTimeString().slice(0, 5);
    const nome = { timer: 'Timer', alarm: 'Alarme', reminder: 'Lembrete', schedule: 'Agendado' }[it.type] || 'Item';
    const sameDay = new Date(it.at).toDateString() === new Date(now).toDateString();
    const quando = left < 3600 * 3 ? `em ${formatDuration(left)}` : sameDay ? `às ${hhmm}` : `em ${new Date(it.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${hhmm}`;
    return `${nome}${it.text ? ' "' + it.text + '"' : ''} ${quando}`;
  }
}
module.exports = { Reminders, clockToTs, nextRepeat };
