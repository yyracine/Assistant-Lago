'use strict';
// Sistema: saúde do PC, energia, atualizador de programas (winget), reparo, limpeza do Windows Update, ponto de restauração, rede, relatório.
const fs = require('fs'); const path = require('path'); const dns = require('dns').promises;
const P = require('../powershell'); const { JStore } = require('./store');

// ---------- saúde
async function health() {
  const sc = `$d=@(Get-PhysicalDisk -ErrorAction SilentlyContinue|ForEach-Object{$r=$_|Get-StorageReliabilityCounter -ErrorAction SilentlyContinue;[pscustomobject]@{name=$_.FriendlyName;type=[string]$_.MediaType;health=[string]$_.HealthStatus;size=[int64]$_.Size;temp=$r.Temperature;wear=$r.Wear;hours=$r.PowerOnHours;errors=$r.ReadErrorsTotal}});$v=@(Get-Volume -ErrorAction SilentlyContinue|Where-Object{$_.DriveLetter -and $_.DriveType -eq 'Fixed'}|ForEach-Object{[pscustomobject]@{letter=[string]$_.DriveLetter;size=[int64]$_.Size;free=[int64]$_.SizeRemaining;fs=$_.FileSystem}});$b=@(Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue|ForEach-Object{[pscustomobject]@{pct=$_.EstimatedChargeRemaining;status=$_.BatteryStatus;minutes=$_.EstimatedRunTime}});$full=$null;$des=$null;try{$full=(Get-CimInstance -Namespace root/wmi -ClassName BatteryFullChargedCapacity -ErrorAction Stop|Select-Object -First 1).FullChargedCapacity;$des=(Get-CimInstance -Namespace root/wmi -ClassName BatteryStaticData -ErrorAction Stop|Select-Object -First 1).DesignedCapacity}catch{};$os=Get-CimInstance Win32_OperatingSystem;$cpu=(Get-CimInstance Win32_Processor|Select-Object -First 1).Name;[pscustomobject]@{disks=$d;volumes=$v;battery=$b;batFull=$full;batDesign=$des;boot=$os.LastBootUpTime.ToString('o');os=$os.Caption;build=$os.BuildNumber;cpu=$cpu;ramGb=[math]::Round($os.TotalVisibleMemorySize/1MB,1)}|ConvertTo-Json -Compress -Depth 4`;
  const r = await P.ps(sc, { timeout: 40000 }); let j; try { j = JSON.parse(r.stdout.trim()); } catch { throw new Error('Não consegui ler a saúde do PC (precisa do Windows).'); }
  const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]); j.disks = arr(j.disks); j.volumes = arr(j.volumes); j.battery = arr(j.battery); return summarizeHealth(j);
}
function summarizeHealth(j, now = Date.now()) {
  const alerts = []; const gb = (n) => +(n / 1073741824).toFixed(1);
  for (const d of j.disks || []) { if (d.health && !/^(Healthy|0)$/i.test(String(d.health))) alerts.push({ level: 'alto', text: `O disco ${d.name} está com saúde "${d.health}". Faça backup agora.` }); if (d.temp >= 60) alerts.push({ level: 'medio', text: `O disco ${d.name} está a ${d.temp} °C.` }); if (d.wear != null && d.wear >= 80) alerts.push({ level: 'medio', text: `O SSD ${d.name} está com ${d.wear}% de desgaste.` }); if (d.errors > 0) alerts.push({ level: 'medio', text: `O disco ${d.name} registrou ${d.errors} erros de leitura.` }); }
  const vols = (j.volumes || []).map((v) => ({ ...v, sizeGb: gb(v.size), freeGb: gb(v.free), pct: v.size ? Math.round((1 - v.free / v.size) * 100) : 0 })); for (const v of vols) if (v.pct >= 92 || v.freeGb < 8) alerts.push({ level: v.freeGb < 4 ? 'alto' : 'medio', text: `O disco ${v.letter}: está quase cheio (${v.freeGb} GB livres).` });
  let bat = null; const b = (j.battery || [])[0]; if (b) { const wear = j.batFull && j.batDesign ? Math.max(0, Math.round((1 - j.batFull / j.batDesign) * 100)) : null; bat = { pct: b.pct, charging: [2, 6, 7, 8, 9].includes(b.status), wear }; if (wear != null && wear >= 40) alerts.push({ level: 'medio', text: `A bateria já perdeu ${wear}% da capacidade original.` }); }
  const bootMs = j.boot ? Date.parse(j.boot) : NaN; const upDays = isFinite(bootMs) ? +((now - bootMs) / 86400000).toFixed(1) : null; if (upDays != null && upDays > 14) alerts.push({ level: 'baixo', text: `O PC está ligado há ${Math.floor(upDays)} dias sem reiniciar.` });
  return { ...j, volumes: vols, bat, upDays, alerts, status: alerts.some((a) => a.level === 'alto') ? 'atencao' : alerts.length ? 'ok-com-avisos' : 'otimo' };
}

// ---------- energia
const PLANS = { equilibrado: '381b4222-f694-41f0-9685-ff5bb260df2e', desempenho: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', economia: 'a1841308-3541-4fab-bc81-f71556f20b4a', maximo: 'e9a42b02-d5df-448d-aa00-03f14749eb61' };
function parsePlans(txt) { const out = []; for (const l of String(txt).split(/\r?\n/)) { const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s+\((.+?)\)\s*(\*)?/i.exec(l); if (m) out.push({ guid: m[1].toLowerCase(), name: m[2], active: !!m[3] }); } return out; }
async function listPlans() { const r = await P.run('powercfg', ['/list'], { timeout: 8000 }); return parsePlans(r.stdout); }
async function setPlan(guid) { if (!/^[0-9a-f-]{36}$/i.test(guid)) throw new Error('Plano inválido.'); let r = await P.run('powercfg', ['/setactive', guid], { timeout: 8000 }); if (r.code !== 0 && guid === PLANS.maximo) { await P.run('powercfg', ['-duplicatescheme', guid], { timeout: 8000 }); r = await P.run('powercfg', ['/setactive', guid], { timeout: 8000 }); } return { ok: r.code === 0, message: r.code === 0 ? 'Plano de energia trocado.' : 'Esse plano não existe neste PC (alguns notebooks não têm).' }; }

// ---------- winget
function parseWinget(txt) {
  const lines = String(txt).replace(/\r/g, '').split('\n'); const di = lines.findIndex((l) => /^-{5,}\s*$/.test(l.trim())); if (di < 1) return [];
  const head = lines[di - 1]; const cols = []; const re = /\S+/g; let m; while ((m = re.exec(head))) cols.push(m.index); if (cols.length < 4) return [];
  const out = []; for (const l of lines.slice(di + 1)) { if (!l.trim() || /^\d+\s+\S+.*(atualiza|upgrade)/i.test(l.trim()) || /^(os seguintes|the following)/i.test(l.trim())) continue; const cell = (i) => l.slice(cols[i], cols[i + 1] === undefined ? undefined : cols[i + 1]).trim(); const id = cell(1), ver = cell(2), av = cell(3); if (!id || /\s/.test(id) || !av) continue; out.push({ name: cell(0), id, version: ver, available: av, source: cols[4] !== undefined ? cell(4) : '' }); }
  return out;
}
async function wingetList() { const r = await P.run('winget', ['upgrade', '--accept-source-agreements', '--include-unknown'], { timeout: 90000 }); if (r.spawnError) throw new Error('O winget não está instalado (ele vem com o Windows 11 e o 10 atualizado — instale o “Instalador de Aplicativo” na Microsoft Store).'); return parseWinget(r.stdout); }
async function wingetUpgrade(id) { const args = id ? ['upgrade', '--id', id, '--exact', '--silent', '--accept-package-agreements', '--accept-source-agreements'] : ['upgrade', '--all', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--include-unknown']; if (id && !/^[\w.\-+]+$/.test(id)) throw new Error('ID inválido.'); const r = await P.run('winget', args, { timeout: 30 * 60000 }); return { ok: r.code === 0, message: r.code === 0 ? 'Atualizado.' : 'O winget terminou com aviso: ' + String(r.stdout || r.stderr).trim().split('\n').slice(-2).join(' ').slice(0, 160) }; }

// ---------- reparo rápido (abre console elevado para o usuário ver o andamento)
const REPAIRS = [
  { id: 'sfc', label: 'Verificar arquivos do Windows (SFC)', cmd: 'sfc /scannow', admin: true, mins: 10 },
  { id: 'dism', label: 'Reparar a imagem do Windows (DISM)', cmd: 'DISM /Online /Cleanup-Image /RestoreHealth', admin: true, mins: 15 },
  { id: 'dns', label: 'Limpar o cache de DNS', cmd: 'ipconfig /flushdns', admin: false, mins: 0 },
  { id: 'net', label: 'Reiniciar a rede (Winsock + IP)', cmd: 'netsh winsock reset && netsh int ip reset && ipconfig /release && ipconfig /renew && ipconfig /flushdns', admin: true, mins: 1, reboot: true },
  { id: 'icons', label: 'Refazer o cache de ícones', cmd: 'ie4uinit.exe -show', admin: false, mins: 0 },
  { id: 'spool', label: 'Destravar a fila de impressão', cmd: 'net stop spooler && del /q /f %systemroot%\\System32\\spool\\PRINTERS\\* && net start spooler', admin: true, mins: 0 },
  { id: 'store', label: 'Reiniciar a Microsoft Store (wsreset)', cmd: 'wsreset.exe', admin: false, mins: 1 },
  { id: 'chkdsk', label: 'Agendar verificação do disco C: (no próximo boot)', cmd: 'echo y | chkdsk C: /f /r', admin: true, mins: 0, reboot: true },
];
async function runRepair(id) { const r = REPAIRS.find((x) => x.id === id); if (!r) throw new Error('Reparo desconhecido.'); if (r.admin) { const x = await P.runAdmin([r.cmd], { timeout: 40 * 60000 }); return { ok: x.ok, message: x.cancelled ? 'Você cancelou o pedido de permissão.' : x.ok ? 'Pronto.' + (r.reboot ? ' Reinicie o PC para valer.' : '') : 'Não deu certo.', log: String(x.log || '').slice(-1500) }; } const x = await P.run('cmd.exe', ['/c', r.cmd], { timeout: 120000 }); return { ok: x.code === 0, message: x.code === 0 ? 'Pronto.' : 'Falhou.', log: String(x.stdout || x.stderr).slice(-800) }; }

// ---------- limpeza do Windows Update / componentes
function dirSize(d, cap = 4e5) { let t = 0, n = 0; const rec = (x) => { let ents; try { ents = fs.readdirSync(x, { withFileTypes: true }); } catch { return; } for (const e of ents) { if (n++ > cap) return; const p = path.join(x, e.name); try { if (e.isDirectory()) rec(p); else t += fs.statSync(p).size; } catch {} } }; rec(d); return t; }
function updateCacheInfo(win = process.env.SystemRoot || 'C:\\Windows') { return { download: dirSize(path.join(win, 'SoftwareDistribution', 'Download')), windowsOld: fs.existsSync(path.join(path.parse(win).root, 'Windows.old')), logs: dirSize(path.join(win, 'Logs', 'CBS')) }; }
async function cleanUpdates({ componentCleanup = true } = {}) { const w = process.env.SystemRoot || 'C:\\Windows'; const lines = ['net stop wuauserv >nul 2>&1', 'net stop bits >nul 2>&1', `rd /s /q "${w}\\SoftwareDistribution\\Download"`, `md "${w}\\SoftwareDistribution\\Download"`, 'net start bits >nul 2>&1', 'net start wuauserv >nul 2>&1']; if (componentCleanup) lines.push('Dism.exe /Online /Cleanup-Image /StartComponentCleanup'); const x = await P.runAdmin(lines, { timeout: 30 * 60000 }); return { ok: x.ok, message: x.cancelled ? 'Você cancelou o pedido de permissão.' : x.ok ? 'Limpei os arquivos do Windows Update.' : 'Não deu certo.' }; }
async function restorePoint(desc = 'Assistant Lago - antes de limpeza') { const safe = String(desc).replace(/['"`$]/g, ''); const x = await P.runAdmin([`powershell -NoProfile -Command "try{Checkpoint-Computer -Description '${safe}' -RestorePointType MODIFY_SETTINGS -ErrorAction Stop; 'PONTO_OK'}catch{'PONTO_ERRO: '+$_.Exception.Message}"`], { timeout: 120000 }); const ok = /PONTO_OK/.test(x.log || ''); return { ok, message: x.cancelled ? 'Você cancelou o pedido de permissão.' : ok ? 'Ponto de restauração criado.' : 'Não consegui criar o ponto: ' + ((/PONTO_ERRO:\s*(.*)/.exec(x.log || '') || [])[1] || 'a Proteção do Sistema pode estar desligada (ou já criei um nas últimas 24 h).') }; }

// ---------- rede
async function pingMs(host) { const win = process.platform === 'win32'; const r = await P.run('ping', win ? ['-n', '4', '-w', '1500', host] : ['-c', '4', '-W', '2', host], { timeout: 12000 }); const t = [...String(r.stdout).matchAll(/(?:tempo|time)[=<]\s*([\d.,]+)\s*ms/gi)].map((m) => parseFloat(m[1].replace(',', '.'))); const lost = 4 - t.length; return { host, ok: t.length > 0, ms: t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : null, lost }; }
async function netDiag() {
  const out = { pings: [], dns: [] }; for (const h of ['1.1.1.1', '8.8.8.8']) out.pings.push(await pingMs(h));
  for (const [name, server] of [['do seu provedor', null], ['Cloudflare 1.1.1.1', '1.1.1.1'], ['Google 8.8.8.8', '8.8.8.8']]) { const t0 = Date.now(); try { if (server) { const r = new dns.Resolver(); r.setServers([server]); await Promise.race([r.resolve4('www.google.com'), new Promise((_, rej) => setTimeout(() => rej(new Error('t')), 3000))]); } else await Promise.race([dns.lookup('www.google.com'), new Promise((_, rej) => setTimeout(() => rej(new Error('t')), 3000))]); out.dns.push({ name, ok: true, ms: Date.now() - t0 }); } catch { out.dns.push({ name, ok: false }); } }
  const net = out.pings.some((p) => p.ok); const dnsOk = out.dns.some((d) => d.ok); const ownDns = out.dns[0]; const best = out.dns.filter((d) => d.ok).sort((a, b) => a.ms - b.ms)[0];
  out.verdict = !net ? 'Sem internet: nem o roteador/provedor responde. Reinicie o roteador e veja o cabo/Wi-Fi.' : !dnsOk ? 'Tem internet, mas o DNS não resolve nomes. Troque o DNS (1.1.1.1 ou 8.8.8.8).' : ownDns && !ownDns.ok ? 'O DNS do seu provedor falhou; os outros funcionam. Troque para 1.1.1.1.' : out.pings.some((p) => p.lost > 1) ? 'Há perda de pacotes — sinal Wi-Fi fraco ou rede congestionada.' : best && ownDns && ownDns.ok && ownDns.ms > best.ms + 60 ? `Tudo funciona, mas o DNS do provedor é lento (${ownDns.ms} ms). O ${best.name} responde em ${best.ms} ms.` : 'Rede saudável.'; return out;
}

// ---------- estatísticas do mês (relatório)
class Stats {
  constructor(file, now = () => new Date()) { this.s = new JStore(file, { months: {} }); this.now = now; }
  add(key, n = 1) { const m = this.now().toISOString().slice(0, 7); const o = (this.s.data.months[m] = this.s.data.months[m] || {}); o[key] = (o[key] || 0) + n; this.s.save(); }
  report(month = this.now().toISOString().slice(0, 7)) { const o = this.s.data.months[month] || {}; const g = (k) => o[k] || 0; const timeMin = Math.round(g('freedBytes') / 1e9 * 0.4 + g('cleans') * 3 + g('boosts') * 2 + g('conversions') * 4 + g('organized') * 0.3 + g('uninstalls') * 5);
    return { month, freedBytes: g('freedBytes'), cleans: g('cleans'), boosts: g('boosts'), uninstalls: g('uninstalls'), conversions: g('conversions'), organized: g('organized'), pomos: g('pomos'), focusMin: g('focusMin'), backups: g('backups'), duplicatesRemoved: g('dupRemoved'), timeSavedMin: timeMin }; }
  flush() { this.s.flush(); }
}
module.exports = { health, summarizeHealth, PLANS, parsePlans, listPlans, setPlan, parseWinget, wingetList, wingetUpgrade, REPAIRS, runRepair, updateCacheInfo, cleanUpdates, restorePoint, netDiag, pingMs, Stats };
