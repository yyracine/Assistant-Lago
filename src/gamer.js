'use strict';
const { EventEmitter } = require('events');
const { run, isWin } = require('./powershell');
const HIGH_PERF = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

class GameMode extends EventEmitter {
  constructor({ settings, freeRam }) { super(); this.settings = settings; this.freeRam = freeRam; this.active = false; this.prevPlan = null; this.timer = null; this.manual = false; }
  async running() { const r = await run('tasklist', ['/fo', 'csv', '/nh'], { timeout: 8000 }); return new Set(r.stdout.split('\n').map((l) => (l.split('","')[0] || '').replace(/"/g, '').toLowerCase()).filter(Boolean)); }
  async activate(reason = 'manual') {
    if (this.active) return { ok: true, message: 'O modo gamer já está ativo.' };
    const g = this.settings.get().gamer; const done = [];
    this.active = true;
    if (g.freeRam) { await this.freeRam(); done.push('memória liberada'); }
    if (isWin) {
      for (const p of g.closeApps || []) { const r = await run('taskkill', ['/im', p, '/f'], { timeout: 8000 }); if (r.code === 0) done.push(`${p} fechado`); }
      if (g.powerPlan) {
        const cur = await run('powercfg', ['/getactivescheme']); const m = cur.stdout.match(/([0-9a-f]{8}-[0-9a-f-]{27})/i); this.prevPlan = m ? m[1] : null;
        const s = await run('powercfg', ['/setactive', HIGH_PERF]); if (s.code === 0) done.push('plano de energia em alto desempenho'); else this.prevPlan = null;
      }
    }
    this.emit('change', { active: true, reason });
    return { ok: true, message: 'Modo gamer ativado' + (done.length ? ': ' + done.join(', ') + '.' : '.') };
  }
  async deactivate() {
    if (!this.active) return { ok: true, message: 'O modo gamer já estava desligado.' };
    this.active = false;
    if (isWin && this.prevPlan) { await run('powercfg', ['/setactive', this.prevPlan]); this.prevPlan = null; }
    this.emit('change', { active: false });
    return { ok: true, message: 'Modo gamer desativado, voltei tudo ao normal.' };
  }
  start() {
    if (this.timer) return;
    this.timer = setInterval(async () => {
      const g = this.settings.get().gamer; if (!g.auto || !isWin) return;
      try {
        const run_ = await this.running(); const playing = (g.processes || []).some((p) => run_.has(p.toLowerCase()));
        if (playing && !this.active) { this.manual = false; const r = await this.activate('auto'); this.emit('auto', r.message); }
        else if (!playing && this.active && !this.manual) { const r = await this.deactivate(); this.emit('auto', r.message); }
      } catch {}
    }, 12000);
  }
  stop() { clearInterval(this.timer); this.timer = null; }
}
module.exports = { GameMode };
