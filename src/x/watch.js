'use strict';
// Processos de vigia (opcionais, só quando você liga): tempo de uso por programa e "mostrar cliques e atalhos" durante gravações.
const { spawn } = require('child_process'); const { JStore } = require('./store'); const P = require('../powershell');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const FG = String.raw`Add-Type @'
using System;using System.Runtime.InteropServices;
public class ZF{
[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
[StructLayout(LayoutKind.Sequential)]public struct LII{public uint cb;public uint t;}
[DllImport("user32.dll")]public static extern bool GetLastInputInfo(ref LII i);
public static uint Idle(){LII i=new LII();i.cb=8;GetLastInputInfo(ref i);return ((uint)Environment.TickCount-i.t)/1000;}
}
'@
while($true){$h=[ZF]::GetForegroundWindow();$p=0;[void][ZF]::GetWindowThreadProcessId($h,[ref]$p);$n='';try{$n=(Get-Process -Id $p -ErrorAction Stop).ProcessName}catch{};[Console]::Out.WriteLine($n+'|'+[ZF]::Idle());[Console]::Out.Flush();Start-Sleep -Milliseconds 2000}`;

// teclas e cliques: só botões do mouse, modificadores e letras SEGURADAS COM Ctrl/Alt/Win (atalhos). Digitação normal nunca é lida.
const KEYS = String.raw`Add-Type @'
using System;using System.Runtime.InteropServices;
public class ZK{[DllImport("user32.dll")]public static extern short GetAsyncKeyState(int k);
[DllImport("user32.dll")]public static extern bool GetCursorPos(out POINT p);[StructLayout(LayoutKind.Sequential)]public struct POINT{public int X;public int Y;}
public static bool D(int k){return (GetAsyncKeyState(k)&0x8000)!=0;}}
'@
$prev=@{};$names=@{8='Backspace';9='Tab';13='Enter';27='Esc';32='Espaço';37='←';38='↑';39='→';40='↓';46='Del';44='PrtSc'}
for($f=112;$f -le 123;$f++){$names[$f]='F'+($f-111)}
while($true){
 $ev=@();
 foreach($b in 1,2,4){$d=[ZK]::D($b);if($d -and -not $prev["m$b"]){$pt=New-Object ZK+POINT;[void][ZK]::GetCursorPos([ref]$pt);$ev+="C|$b|$($pt.X)|$($pt.Y)"};$prev["m$b"]=$d}
 $c=[ZK]::D(17);$a=[ZK]::D(18);$s=[ZK]::D(16);$w=([ZK]::D(91) -or [ZK]::D(92))
 if($c -or $a -or $w){
  $mods=@();if($c){$mods+='Ctrl'};if($a){$mods+='Alt'};if($w){$mods+='Win'};if($s){$mods+='Shift'}
  $cand=@(65..90)+@(48..57)+@(8,9,13,27,32,37,38,39,40,44,46)+@(112..123)
  foreach($k in $cand){$d=[ZK]::D($k);if($d -and -not $prev["k$k"]){$nm=$names[$k];if(-not $nm){$nm=[string][char]$k};$ev+="K|"+(($mods+$nm) -join '+')};$prev["k$k"]=$d}
 }
 foreach($e in $ev){[Console]::Out.WriteLine($e)};[Console]::Out.Flush();Start-Sleep -Milliseconds 35
}`;

function spawnLoop(script, onLine, onExit) {
  if (process.platform !== 'win32') return null; const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', P.psEncode(script)], { windowsHide: true }); let buf = '';
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); if (l) onLine(l); } }); p.on('close', () => onExit && onExit()); p.on('error', () => onExit && onExit()); return p;
}

// ---------- tempo de uso
class UsageTracker {
  constructor({ file, now = () => new Date(), idleSec = 120 }) { this.s = new JStore(file, { days: {} }); this.now = now; this.idleSec = idleSec; this.proc = null; this.last = null; this.lastT = 0; }
  feed(name, idle, t = this.now().getTime()) { // chamado a cada ~2 s com o programa em primeiro plano
    const dt = this.lastT ? Math.min(10, (t - this.lastT) / 1000) : 0; this.lastT = t;
    if (this.last && idle < this.idleSec && dt > 0) { const k = ymd(new Date(t)); const day = (this.s.data.days[k] = this.s.data.days[k] || {}); day[this.last] = (day[this.last] || 0) + dt; this.s.save(); }
    this.last = name ? String(name).toLowerCase() : null; if (idle >= this.idleSec) this.last = null;
  }
  start() { if (this.proc) return; this.proc = spawnLoop(FG, (l) => { const [n, i] = l.split('|'); this.feed(n, +i || 0); }, () => { this.proc = null; }); }
  stop() { if (this.proc) { try { this.proc.kill(); } catch {} this.proc = null; } this.last = null; this.lastT = 0; this.s.flush(); }
  running() { return !!this.proc; }
  report(days = 7) { const out = []; const now = this.now(); for (let i = 0; i < days; i++) { const d = new Date(now); d.setDate(d.getDate() - i); const k = ymd(d); const v = this.s.data.days[k] || {}; out.push({ date: k, total: Math.round(Object.values(v).reduce((a, b) => a + b, 0)), apps: Object.entries(v).map(([name, s]) => ({ name, s: Math.round(s) })).sort((a, b) => b.s - a.s).slice(0, 15) }); } const sum = {}; for (const d of out) for (const a of d.apps) sum[a.name] = (sum[a.name] || 0) + a.s; return { days: out, top: Object.entries(sum).map(([name, s]) => ({ name, s })).sort((a, b) => b.s - a.s).slice(0, 12) }; }
  prune(keepDays = 90) { const ks = Object.keys(this.s.data.days).sort(); while (ks.length > keepDays) delete this.s.data.days[ks.shift()]; this.s.save(); }
}
const prettyApp = (n) => { const m = { chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', code: 'VS Code', explorer: 'Explorador de Arquivos', discord: 'Discord', spotify: 'Spotify', wps: 'WPS', filmora: 'Filmora', 'wondershare filmora': 'Filmora', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', cod: 'Call of Duty', steam: 'Steam', electron: 'Assistant Lago' }; return m[n] || (n ? n[0].toUpperCase() + n.slice(1) : '—'); };

// ---------- teclas e cliques
function parseKeyLine(l) { const p = l.split('|'); if (p[0] === 'C') return { type: 'click', button: +p[1] === 1 ? 'esquerdo' : +p[1] === 2 ? 'direito' : 'meio', x: +p[2], y: +p[3] }; if (p[0] === 'K') return { type: 'key', text: p[1] }; return null; }
function startKeyViz(onEvent) { return spawnLoop(KEYS, (l) => { const e = parseKeyLine(l); if (e) onEvent(e); }); }
module.exports = { UsageTracker, prettyApp, parseKeyLine, startKeyViz, FG, KEYS, spawnLoop };
