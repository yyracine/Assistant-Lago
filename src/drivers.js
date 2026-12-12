'use strict';
// Drivers: lista o que está instalado (com data e versão), procura atualizações pelo Windows Update (fonte oficial)
// e avisa quando um dispositivo novo é conectado. A placa de vídeo ganha um atalho para a página oficial do fabricante.
const { ps, runAdmin, run, isWin } = require('./powershell');

const CLASSES = ['DISPLAY', 'NET', 'MEDIA', 'BLUETOOTH', 'USB', 'HIDCLASS', 'PRINTER', 'CAMERA', 'IMAGE', 'SYSTEM', 'DISKDRIVE', 'XBOXCOMPOSITE'];
const PS_DRIVERS = String.raw`Get-CimInstance Win32_PnPSignedDriver -ErrorAction SilentlyContinue | Where-Object { $_.DeviceName -and $_.DriverVersion -and $_.DeviceClass -in 'DISPLAY','NET','MEDIA','BLUETOOTH','USB','HIDCLASS','PRINTER','CAMERA','IMAGE','DISKDRIVE','XBOXCOMPOSITE' } | ForEach-Object { [pscustomobject]@{ name=[string]$_.DeviceName; cls=[string]$_.DeviceClass; vendor=[string]$_.Manufacturer; version=[string]$_.DriverVersion; date=$(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { '' }); inf=[string]$_.InfName } } | ConvertTo-Json -Compress`;
const PS_PENDING = String.raw`try { $s=New-Object -ComObject Microsoft.Update.Session; $q=$s.CreateUpdateSearcher(); $r=$q.Search("IsInstalled=0 and Type='Driver' and IsHidden=0"); @($r.Updates | ForEach-Object { [pscustomobject]@{ title=[string]$_.Title; size=[int64]$_.MaxDownloadSize; driverClass=[string]$_.DriverClass; model=[string]$_.DriverModel; ver=[string]$_.DriverVerDate } }) | ConvertTo-Json -Compress } catch { '[]' }`;
const PS_PRESENT = String.raw`Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'OK' -or $_.Status -eq 'Unknown' } | ForEach-Object { [pscustomobject]@{ id=[string]$_.InstanceId; name=[string]$_.FriendlyName; cls=[string]$_.Class } } | ConvertTo-Json -Compress`;
const arr = (txt) => { try { const j = JSON.parse(String(txt || '').trim() || '[]'); return Array.isArray(j) ? j : j ? [j] : []; } catch { return []; } };
const ageDays = (iso, now = Date.now()) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.round((now - t) / 86400000) : null; };

const VENDOR_PAGES = { nvidia: 'https://www.nvidia.com/pt-br/geforce/drivers/', amd: 'https://www.amd.com/pt/support/download/drivers.html', intel: 'https://www.intel.com.br/content/www/br/pt/download-center/home.html' };
function vendorOf(name = '', vendor = '') { const s = (name + ' ' + vendor).toLowerCase(); return /nvidia|geforce|rtx|gtx/.test(s) ? 'nvidia' : /amd|radeon|advanced micro/.test(s) ? 'amd' : /intel|uhd|iris|arc/.test(s) ? 'intel' : ''; }

async function scan({ psImpl = ps, now = Date.now() } = {}) {
  if (!isWin) return { drivers: [], pending: [], gpu: null };
  const [a, b] = await Promise.all([psImpl(PS_DRIVERS, { timeout: 45000 }), psImpl(PS_PENDING, { timeout: 120000 })]);
  const drivers = arr(a.stdout).map((d) => ({ ...d, ageDays: ageDays(d.date, now), old: (ageDays(d.date, now) || 0) > 730 })).sort((x, y) => (y.ageDays || 0) - (x.ageDays || 0));
  const pending = arr(b.stdout).map((u) => ({ title: u.title, sizeMb: Math.round((u.size || 0) / 1048576), cls: u.driverClass, model: u.model }));
  const g = drivers.find((d) => d.cls === 'DISPLAY' && /nvidia|amd|radeon|intel/i.test(d.name + d.vendor));
  const gpu = g ? { name: g.name, version: g.version, date: g.date, ageDays: g.ageDays, vendor: vendorOf(g.name, g.vendor), page: VENDOR_PAGES[vendorOf(g.name, g.vendor)] || '' } : null;
  if (gpu && gpu.vendor === 'nvidia') { const r = await run('nvidia-smi', ['--query-gpu=driver_version', '--format=csv,noheader'], { timeout: 4000 }); if (r.code === 0 && r.stdout.trim()) gpu.nvidiaVersion = r.stdout.trim().split('\n')[0].trim(); }
  return { drivers, pending, gpu };
}
// instala as atualizações de driver encontradas pelo Windows Update (precisa de administrador)
async function installPending({ adminImpl = runAdmin } = {}) {
  if (!isWin) return { ok: false, message: 'Só funciona no Windows.' };
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const script = [`$s=New-Object -ComObject Microsoft.Update.Session`, `$q=$s.CreateUpdateSearcher()`, `$r=$q.Search("IsInstalled=0 and Type='Driver' and IsHidden=0")`, `if ($r.Updates.Count -eq 0) { 'NADA'; exit }`,
    `$c=New-Object -ComObject Microsoft.Update.UpdateColl`, `foreach ($u in $r.Updates) { if (-not $u.EulaAccepted) { $u.AcceptEula() }; [void]$c.Add($u) }`,
    `$d=$s.CreateUpdateDownloader(); $d.Updates=$c; [void]$d.Download()`, `$i=$s.CreateUpdateInstaller(); $i.Updates=$c; $res=$i.Install()`, `'RESULTADO ' + $res.ResultCode + ' reboot=' + $res.RebootRequired`].join('\r\n');
  const f = path.join(os.tmpdir(), `zeus_drv_${Date.now()}.ps1`); fs.writeFileSync(f, script);
  const r = await adminImpl([`powershell -NoProfile -ExecutionPolicy Bypass -File "${f}"`], { timeout: 30 * 60 * 1000 }); try { fs.unlinkSync(f); } catch {}
  if (r.cancelled) return { ok: false, message: 'Você cancelou o pedido de permissão do Windows.' };
  if (/NADA/.test(r.log)) return { ok: true, message: 'O Windows Update não tem drivers novos para este computador.' };
  const m = r.log.match(/RESULTADO (\d) reboot=(\w+)/); if (m) return { ok: m[1] === '2' || m[1] === '3', message: m[1] === '2' ? 'Drivers instalados.' + (/true/i.test(m[2]) ? ' Reinicie o computador para concluir.' : '') : 'O Windows Update terminou com resultado ' + m[1] + '.' };
  return { ok: false, message: 'Não consegui confirmar a instalação. Abra o Windows Update para ver.' };
}
// observa dispositivos novos conectados (docks, impressoras, celulares, controles…)
class DeviceWatch {
  constructor({ psImpl = ps, onNew = () => {} } = {}) { this.psImpl = psImpl; this.onNew = onNew; this.known = null; this.timer = null; }
  async poll() {
    if (!isWin) return []; const r = await this.psImpl(PS_PRESENT, { timeout: 20000 }); const now = arr(r.stdout).filter((d) => d.id && d.name && !/^(ROOT|SWD|HTREE|ACPI|PCI\\VEN_.*&SUBSYS_.*&REV_.*&.*&.*&.*&)/i.test(d.id) && !/^(Volume|Disk drive|Generic|USB Root Hub|USB Composite|Microsoft)/i.test(d.name));
    const ids = new Set(now.map((d) => d.id)); if (this.known === null) { this.known = ids; return []; }
    const fresh = now.filter((d) => !this.known.has(d.id)); this.known = ids; if (fresh.length) this.onNew(fresh); return fresh;
  }
  start(ms = 20000) { if (this.timer) return; this.poll().catch(() => {}); this.timer = setInterval(() => this.poll().catch(() => {}), ms); }
  stop() { clearInterval(this.timer); this.timer = null; }
}
module.exports = { scan, installPending, DeviceWatch, VENDOR_PAGES, vendorOf, ageDays, CLASSES };
