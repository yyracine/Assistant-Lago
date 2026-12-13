'use strict';
// Sessão de voz: segmento de fala -> transcrição (Gemini) -> gatilho "Oi Assistant Lago" -> Brain -> resposta falada.
const { createWake } = require('./wake');
const { norm } = require('./text');

class VoiceSession {
  constructor({ settings, gemini, cloud, brain, emit, speak, setMode, now = () => Date.now(), logger, onSleep, onWake }) {
    Object.assign(this, { settings, gemini, cloud, brain, emit, speak, setMode, now, log: logger, onSleep, onWake });
    this.until = 0; this.force = false; this.stamps = []; this.warnedAt = 0; this.wakeKey = ''; this.wake = null; this.busy = false; this.queue = [];
  }
  getWake() {
    const s = this.settings.get(); const key = s.name + '|' + (s.aliases || []).join(',');
    if (key !== this.wakeKey) { this.wake = createWake(s.name, s.aliases || []); this.wakeKey = key; } return this.wake;
  }
  windowOpen() { return this.force || this.now() < this.until; }
  openWindow(sec) { this.until = this.now() + sec * 1000; this.setMode('listening'); clearTimeout(this._wt); this._wt = setTimeout(() => { if (!this.windowOpen()) this.setMode('idle'); }, sec * 1000 + 100); }
  forceNext() { this.force = true; this.openWindow(8); this.emit('chime', 'wake'); }
  rateOk() {
    const t = this.now(); this.stamps = this.stamps.filter((x) => t - x < 60000); const max = this.settings.get().voice.maxPerMinute || 12;
    if (this.stamps.length >= max) { if (t - this.warnedAt > 60000) { this.warnedAt = t; this.emit('toast', 'Muito áudio por perto: pausei as transcrições por um minuto para não gastar sua cota grátis.'); } return false; }
    this.stamps.push(t); return true;
  }
  async onUtterance({ wavB64, durationMs }) {
    if (this.busy) { if (this.queue.length < 2) this.queue.push({ wavB64, durationMs }); return { skipped: 'busy' }; }
    this.busy = true;
    try { return await this._process({ wavB64, durationMs }); }
    finally { this.busy = false; const n = this.queue.shift(); if (n) setImmediate(() => this.onUtterance(n)); }
  }
  // Transcrição pelo Gemini (rodízio de modelos grátis), com economia de cota.
  async _transcribe(wavB64, durationMs, v) {
    const name = this.settings.get().name; const { friendly } = require('./gemini');
    const groq = !!(this.cloud && this.cloud.key('groq')); // 1.14: a escuta usa o Whisper do Groq (grátis); o Gemini fica de reserva se for reativado
    if (!groq && !this.gemini.hasKey()) { const e = new Error('Para eu te ouvir, cole a chave grátis do Groq em Ajustes → IAs e chaves. (Enquanto isso, digite os comandos no painel.)'); e.soft = true; throw e; }
    const open = this.windowOpen(); const dict = !!this.dictate; // ditado: frases longas valem e não depende do gatilho
    if (!dict && v.standby && (durationMs || 0) > 2800) { this.emit('stt', { state: 'standby' }); return { skipped: 'standby' }; } // em repouso só vale a pena ouvir frases curtas ("Assistant Lago, começar")
    // economia de cota: fora da conversa, só vale a pena transcrever falas curtas (comandos); frases longas são TV/conversa
    if (!dict && !open && (durationMs || 0) > (v.maxIdleSec || 7) * 1000) { this.emit('stt', { state: 'long' }); return { skipped: 'long' }; }
    const left = groq ? this.cloud.coolLeft('groq-stt') : this.gemini.coolLeft ? this.gemini.coolLeft('transcribe') : 0;
    if (left > 0) { this.emit('stt', { state: 'limit', sec: Math.ceil(left / 1000) }); return { skipped: 'cooldown' }; }
    if (!this.rateOk()) return { skipped: 'rate' };
    if (groq) { try { return { text: await this.cloud.transcribe(wavB64, name), via: 'groq' }; } catch (e) { e.friendly = e.pt || e.message; throw e; } }
    try { return { text: await this.gemini.transcribe(wavB64, name), via: 'gemini' }; } catch (e) { e.friendly = friendly(e); throw e; }
  }
  async _process({ wavB64, durationMs }) {
    const v = this.settings.get().voice; if (!v.listening) return { skipped: 'muted' };
    let text; const wasWindow = this.windowOpen(); this.emit('stt', { state: 'transcribing' });
    try {
      const r = await this._transcribe(wavB64, durationMs, v);
      if (r.skipped) return { skipped: r.skipped }; text = r.text;
    } catch (e) {
      const msg = e.friendly || e.message; this.emit('stt', { state: 'error', message: msg });
      if (e.soft) { if (this.now() - this.warnedAt > 120000) { this.warnedAt = this.now(); this.emit('toast', msg); } return { skipped: 'nostt' }; }
      this.emit('toast', msg, 'erro'); if (this.log) this.log.add('erro', 'transcrição: ' + e.message); this.setMode(this.windowOpen() ? 'listening' : 'idle'); return { error: e.message };
    }
    text = (text || '').trim(); if (!text) { this.emit('stt', { state: 'empty' }); return { skipped: 'empty' }; }
    if (this.dictate) { // ditado: o texto vai para onde o cursor estiver
      if (/^(?:zeus,?\s+)?(?:para|parar|pare|fim|encerra\w*)\s+(?:o\s+|do\s+)?ditado[.!]?$/i.test(norm(text))) { if (this.dictate.onStop) this.dictate.onStop(); return { dictation: 'stop' }; }
      this.emit('stt', { state: 'heard', text }); await this.dictate.onText(text); this.setMode('listening'); return { dictated: true }; }
    let cmd = null; const { parseIntent: PI } = require('./intents'); let w = this.getWake().match(text); if (!w.matched) { const lw = this.getWake().loose(text, (c) => !!PI(c)); if (lw.matched) w = lw; } /* Assistant Lago ≈ Seus/Zeuz/Deus quando o resto é um comando conhecido */ const sameP = (a, p) => { const x = norm(a), y = norm(p); return !!y && (x === y || x.startsWith(y + ' ') || x.endsWith(' ' + y)); };
    if (v.standby) { // repouso: só reage a "Assistant Lago, <frase de começar>"
      if (w.matched && sameP(w.command, v.startPhrase || 'começar')) { this.emit('stt', { state: 'heard', text }); this.emit('chime', 'wake'); if (this.onWake) await this.onWake(); this.openWindow(v.followUpSec || 8); return { wake: true, resumed: true }; }
      this.emit('stt', { state: 'standby', text }); return { ignored: true, standby: true };
    }
    if ((w.matched || this.windowOpen()) && v.stopPhrase && sameP(w.matched ? w.command : text, v.stopPhrase)) { this.emit('stt', { state: 'heard', text }); this.emit('heard', { text, wake: w.matched }); if (this.onSleep) await this.onSleep(); return { sleep: true }; }
    if (w.matched) { cmd = w.command; if (!cmd) { this.force = false; this.emit('chime', 'wake'); this.openWindow(v.followUpSec || 8); this.emit('heard', { text, wake: true }); return { wake: true, command: '' }; } }
    else if (this.windowOpen()) { cmd = text; const { parseIntent } = require('./intents'); // conversa seguinte: uma palavra solta que não é comando não vale uma chamada ao Gemini
      if (norm(text).split(' ').filter(Boolean).length < 2 && !parseIntent(text) && !(this.brain && this.brain.pending)) { this.emit('stt', { state: 'ignored', text }); return { ignored: true }; } }
    else { this.emit('stt', { state: 'ignored', text }); return { ignored: true }; } // conversa alheia: só aparece na faixa "ouvi", nada é registrado
    this.force = false; this.emit('stt', { state: 'heard', text });
    this.emit('heard', { text: cmd, wake: w.matched });
    this.setMode('thinking');
    const r = await this.brain.handle(cmd, { source: 'voz' });
    this.emit('chat', { role: 'zeus', text: r.reply, ok: r.ok, confirm: r.confirm });
    if (r.reply) { this.setMode('speaking'); await this.speak(r.reply); }
    this.openWindow(r.confirm ? 20 : v.followUpSec || 8);
    return { command: cmd, reply: r.reply, tool: r.tool };
  }
}
module.exports = { VoiceSession };
