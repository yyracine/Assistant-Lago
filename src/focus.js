'use strict';
// Modo Foco: sessão com tempo marcado que silencia as notificações do Windows, congela os programas escolhidos,
// fecha os que você mandou fechar e devolve tudo ao terminar (ou se o Assistant Lago for fechado).
const { EventEmitter } = require('events');
const { ps, isWin } = require('./powershell');

const REG = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings';
const REG2 = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications';
async function readToasts({ psImpl = ps } = {}) {
  const r = await psImpl(`$a=(Get-ItemProperty '${REG}' -Name NOC_GLOBAL_SETTING_TOASTS_ENABLED -ErrorAction SilentlyContinue).NOC_GLOBAL_SETTING_TOASTS_ENABLED; $b=(Get-ItemProperty '${REG2}' -Name ToastEnabled -ErrorAction SilentlyContinue).ToastEnabled; "$a|$b"`, { timeout: 8000 });
  const [a, b] = String(r.stdout || '').trim().split('|'); return { noc: a === '' || a === undefined ? null : Number(a), push: b === '' || b === undefined ? null : Number(b) };
}
async function writeToasts(v, { psImpl = ps } = {}) {
  const set = (path, name, val) => (val === null ? `Remove-ItemProperty -Path '${path}' -Name ${name} -ErrorAction SilentlyContinue;` : `if (-not (Test-Path '${path}')) { New-Item '${path}' -Force | Out-Null }; Set-ItemProperty -Path '${path}' -Name ${name} -Value ${Number(val)} -Type DWord -ErrorAction SilentlyContinue;`);
  const r = await psImpl(`${set(REG, 'NOC_GLOBAL_SETTING_TOASTS_ENABLED', v.noc)} ${set(REG2, 'ToastEnabled', v.push)} 'OK'`, { timeout: 8000 }); return /OK/.test(r.stdout);
}

class FocusMode extends EventEmitter {
  constructor({ settings, procs, psImpl = ps, now = () => Date.now() }) { super(); this.settings = settings; this.procs = procs; this.psImpl = psImpl; this.now = now; this.active = false; this.endsAt = 0; this.prev = null; this.frozen = []; this.timer = null; this.opts = null; this.startedAt = 0; }
  state() { return { active: this.active, endsAt: this.endsAt, startedAt: this.startedAt, left: this.active ? Math.max(0, Math.round((this.endsAt - this.now()) / 1000)) : 0, opts: this.opts }; }
  async start({ minutes = 25, silence = true, suspend = [], close = [], label = '' } = {}) {
    if (this.active) return { ok: true, message: 'O Modo Foco já está ligado.' };
    const mins = Math.max(1, Math.min(600, Math.round(Number(minutes) || 25))); const done = [];
    this.active = true; this.startedAt = this.now(); this.endsAt = this.startedAt + mins * 60000; this.opts = { minutes: mins, silence: !!silence, suspend, close, label }; this.frozen = []; this.prev = null;
    if (isWin && silence) { try { this.prev = await readToasts({ psImpl: this.psImpl }); if (await writeToasts({ noc: 0, push: 0 }, { psImpl: this.psImpl })) done.push('notificações do Windows silenciadas'); else this.prev = null; } catch { this.prev = null; } }
    if (close.length) { const c = await this.procs.closeNames(close); if (c.length) done.push(`${c.length} programa${c.length > 1 ? 's' : ''} fechado${c.length > 1 ? 's' : ''}`); }
    if (suspend.length) { const all = await this.procs.list({ psImpl: this.psImpl }); const want = new Set(suspend.map((x) => String(x).toLowerCase())); const pids = all.filter((p) => want.has(p.exe.toLowerCase()) && !p.protected).flatMap((p) => p.pids); if (pids.length) { const r = await this.procs.setSuspended(pids, true, { psImpl: this.psImpl }); if (r.ok) { this.frozen = pids; done.push(`${r.count} congelado${r.count > 1 ? 's' : ''}`); } } }
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 1000); this.emit('change', this.state());
    return { ok: true, message: `Modo Foco ligado por ${mins} minuto${mins > 1 ? 's' : ''}${done.length ? ': ' + done.join(', ') : ''}.` };
  }
  tick() { if (!this.active) return; if (this.now() >= this.endsAt) { this.stop('fim'); return; } this.emit('tick', this.state()); }
  async stop(why = 'manual') {
    if (!this.active) return { ok: true, message: 'O Modo Foco já estava desligado.' };
    this.active = false; clearInterval(this.timer); this.timer = null;
    if (this.frozen.length) { try { await this.procs.setSuspended(this.frozen, false, { psImpl: this.psImpl }); } catch {} this.frozen = []; }
    if (this.prev) { try { await writeToasts(this.prev, { psImpl: this.psImpl }); } catch {} this.prev = null; }
    const st = this.state(); this.emit('change', st); this.emit('end', { why, label: (this.opts && this.opts.label) || '', minutes: this.opts && this.opts.minutes });
    return { ok: true, message: why === 'fim' ? 'Modo Foco terminou. Voltei tudo ao normal.' : 'Modo Foco desligado, voltei tudo ao normal.' };
  }
}
module.exports = { FocusMode, readToasts, writeToasts };
