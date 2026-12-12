'use strict';
const os = require('os'); const fs = require('fs'); const { EventEmitter } = require('events');
const { run, ps, isWin } = require('./powershell');

class Monitor extends EventEmitter {
  constructor({ settings }) { super(); this.settings = settings; this.last = this._cpuSnap(); this.cool = {}; this.timer = null; this.gpuOk = true; this.tick_n = 0; this.cur = null; }
  _cpuSnap() { return os.cpus().map((c) => ({ idle: c.times.idle, total: Object.values(c.times).reduce((a, b) => a + b, 0) })); }
  cpuUsage() {
    const now = this._cpuSnap(); let idle = 0, total = 0;
    now.forEach((c, i) => { const p = this.last[i] || c; idle += c.idle - p.idle; total += c.total - p.total; });
    this.last = now; return total > 0 ? Math.round((1 - idle / total) * 100) : 0;
  }
  disk() {
    try { const root = isWin ? (process.env.SystemDrive || 'C:') + '\\' : '/'; const s = fs.statfsSync(root); return { freeGb: +(s.bavail * s.bsize / 1073741824).toFixed(1), totalGb: +(s.blocks * s.bsize / 1073741824).toFixed(1) }; } catch { return { freeGb: null, totalGb: null }; }
  }
  async gpu() {
    if (!this.gpuOk) return null;
    const r = await run('nvidia-smi', ['--query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'], { timeout: 4000 });
    if (r.code !== 0 || r.spawnError) { this.gpuOk = false; return null; }
    const p = r.stdout.trim().split('\n')[0].split(',').map((s) => s.trim());
    return { name: p[0], temp: +p[1], util: +p[2], memUsed: +p[3], memTotal: +p[4] };
  }
  async stats({ withGpu = true } = {}) {
    const total = os.totalmem(), free = os.freemem();
    const s = { cpu: this.cpuUsage(), ramTotal: total, ramUsed: total - free, ramPct: Math.round((1 - free / total) * 100), disk: this.disk(), uptimeH: +(os.uptime() / 3600).toFixed(1), gpu: withGpu ? await this.gpu() : this.cur?.gpu || null, t: Date.now() };
    this.cur = s; return s;
  }

  // ---- painel flutuante: rede em tempo real (netstat -e, sem PowerShell) e temperatura do processador quando o Windows informa
  async netBytes() {
    if (!isWin) return null; const r = await run('netstat', ['-e'], { timeout: 4000 }); const m = String(r.stdout || '').match(/Bytes\s+(\d+)\s+(\d+)/i); return m ? { rx: Number(m[1]), tx: Number(m[2]) } : null;
  }
  async netRate() {
    const n = await this.netBytes(); const t = Date.now(); if (!n) return { down: 0, up: 0 };
    const p = this._net; this._net = { ...n, t }; if (!p || t <= p.t || n.rx < p.rx) return { down: 0, up: 0 };
    const sec = (t - p.t) / 1000; return { down: Math.round((n.rx - p.rx) / sec), up: Math.round((n.tx - p.tx) / sec) };
  }
  async cpuTemp() {
    if (!isWin || this.tempOk === false) return null;
    const r = await ps(`try { $t=Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop | Select-Object -First 1; [math]::Round(($t.CurrentTemperature/10)-273.15) } catch { 'x' }`, { timeout: 6000 });
    const v = parseInt(String(r.stdout || '').trim(), 10); if (!Number.isFinite(v) || v < 1 || v > 130) { this.tempFail = (this.tempFail || 0) + 1; if (this.tempFail >= 3) this.tempOk = false; return null; } this.tempOk = true; return v;
  }
  async widgetStats({ temp = false } = {}) {
    const total = os.totalmem(), free = os.freemem(); const [gpu, net] = await Promise.all([this.gpu(), this.netRate()]);
    if (temp) this._temp = await this.cpuTemp();
    return { cpu: this.cpuUsage(), ramPct: Math.round((1 - free / total) * 100), ramUsed: total - free, ramTotal: total, gpu, net, cpuTemp: this._temp ?? null, at: Date.now() };
  }
  alert(key, text) { const now = Date.now(); if (now - (this.cool[key] || 0) < 10 * 60 * 1000) return; this.cool[key] = now; this.emit('alert', { key, text }); }
  evaluate(s) {
    const a = this.settings.get().alerts; if (!a.enabled) return;
    if (s.cpu >= a.cpu) this.alert('cpu', `O processador está em ${s.cpu}% de uso.`);
    if (s.ramPct >= a.ram) this.alert('ram', `A memória está em ${s.ramPct}% de uso. Quer que eu libere?`);
    if (s.gpu && s.gpu.temp >= a.gpuTemp) this.alert('gpu', `A placa de vídeo está a ${s.gpu.temp} graus.`);
    if (s.disk.freeGb !== null && s.disk.freeGb <= a.diskGb) this.alert('disk', `Restam só ${s.disk.freeGb} gigas livres no disco.`);
  }
  // economia: com o painel e o widget escondidos, mede a cada 20 s e sem chamar o nvidia-smi
  retune(ms) { if (!this.timer || this.ms === ms) return; clearInterval(this.timer); this.ms = ms; this.slow = ms > 6000; this.timer = setInterval(this.go, ms); }
  start(ms = 5000) {
    if (this.timer) return;
    const go = async () => { try { this.tick_n++; const s = await this.stats({ withGpu: !this.slow && this.tick_n % 2 === 1 }); this.emit('stats', s); this.evaluate(s); } catch {} };
    this.go = go; this.ms = ms; go(); this.timer = setInterval(go, ms);
    this.btTimer = setInterval(() => this.checkBatteries().catch(() => {}), 120000);
  }
  stop() { clearInterval(this.timer); clearInterval(this.btTimer); this.timer = null; }

  // Baterias: controles Xbox/XInput + dispositivos Bluetooth (DualSense/DualShock/fones/mouses).
  async controllers() {
    if (!isWin) return [];
    const out = [];
    const x = await ps(String.raw`Add-Type @'
using System; using System.Runtime.InteropServices;
public class ZXI { [StructLayout(LayoutKind.Sequential)] public struct BAT { public byte Type; public byte Level; }
 [DllImport("xinput1_4.dll")] public static extern int XInputGetBatteryInformation(int u, byte d, out BAT i); }
'@
0..3 | ForEach-Object { $b = New-Object ZXI+BAT; $r = [ZXI]::XInputGetBatteryInformation($_, 0, [ref]$b); if ($r -eq 0 -and $b.Type -ne 0) { [pscustomobject]@{slot=$_; type=[int]$b.Type; level=[int]$b.Level} } } | ConvertTo-Json -Compress`, { timeout: 15000 });
    try {
      const j = JSON.parse(x.stdout || 'null'); const arr = j ? (Array.isArray(j) ? j : [j]) : [];
      for (const c of arr) {
        const pct = [5, 25, 60, 100][c.level] ?? null;
        out.push({ name: `Controle ${c.slot + 1}`, kind: 'controle', level: c.type === 1 ? null : pct, wired: c.type === 1, approx: true, label: c.type === 1 ? 'com fio' : ['crítica', 'baixa', 'média', 'cheia'][c.level] });
      }
    } catch {}
    const b = await ps(String.raw`Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^(BTHENUM|BTHLE|HID)' } | ForEach-Object { $p = Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBC5} 2' -ErrorAction SilentlyContinue; if ($p -and $p.Data -ne $null) { [pscustomobject]@{name=$_.FriendlyName; level=[int]$p.Data} } } | ConvertTo-Json -Compress`, { timeout: 25000 });
    try {
      const j = JSON.parse(b.stdout || 'null'); const arr = j ? (Array.isArray(j) ? j : [j]) : [];
      const seen = new Set();
      for (const d of arr) { if (!d.name || seen.has(d.name)) continue; seen.add(d.name); out.push({ name: d.name, kind: /controller|wireless|dualsense|dualshock|xbox|gamepad|joy|pro controller/i.test(d.name) ? 'controle' : 'outro', level: d.level, label: d.level + '%' }); }
    } catch {}
    return out;
  }
  async checkBatteries() {
    const a = this.settings.get().alerts; if (!a.enabled) return [];
    const list = await this.controllers();
    for (const d of list) if (d.level !== null && d.level <= a.battery) this.alert('bat:' + d.name, `A bateria de ${d.name} está em ${d.level}%.`);
    this.emit('batteries', list); return list;
  }
}
module.exports = { Monitor };
