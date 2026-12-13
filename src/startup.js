'use strict';
// Programas que iniciam com o Windows: lista, liga/desliga (do mesmo jeito do Gerenciador de Tarefas) e abre a pasta.
const { ps, isWin } = require('./powershell');

// Cada entrada: { id, name, command, where, scope (user|machine), enabled, kind (run|folder) }
const PS_LIST = String.raw`
function Appr($path,$name){ try { $v=(Get-ItemProperty -Path $path -Name $name -ErrorAction Stop).$name; if ($v -is [byte[]] -and $v.Length -gt 0) { return (($v[0] % 2) -eq 0) } } catch {}; return $true }
$o=@()
$runs=@(@{k='HKCU:\Software\Microsoft\Windows\CurrentVersion\Run';a='HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run';s='user'},@{k='HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run';a='HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run';s='machine'},@{k='HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run';a='HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run32';s='machine'})
foreach ($r in $runs) { $p=Get-ItemProperty $r.k -ErrorAction SilentlyContinue; if ($p) { foreach ($pp in $p.PSObject.Properties) { if ($pp.Name -notmatch '^PS') { $o += [pscustomobject]@{ kind='run'; name=$pp.Name; command=[string]$pp.Value; key=$r.k; approved=$r.a; scope=$r.s; enabled=(Appr $r.a $pp.Name) } } } } }
$folders=@(@{d=[Environment]::GetFolderPath('Startup');a='HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder';s='user'},@{d=[Environment]::GetFolderPath('CommonStartup');a='HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder';s='machine'})
foreach ($f in $folders) { if ($f.d -and (Test-Path $f.d)) { foreach ($i in (Get-ChildItem $f.d -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne 'desktop.ini' })) { $o += [pscustomobject]@{ kind='folder'; name=$i.Name; command=$i.FullName; key=$f.d; approved=$f.a; scope=$f.s; enabled=(Appr $f.a $i.Name) } } } }
@($o) | ConvertTo-Json -Compress`;
const idOf = (e) => `${e.kind}|${e.scope}|${e.name}`;
async function list({ psImpl = ps } = {}) {
  if (!isWin) return []; const r = await psImpl(PS_LIST, { timeout: 25000 }); let a = []; try { const j = JSON.parse((r.stdout || '').trim() || '[]'); a = Array.isArray(j) ? j : [j]; } catch {}
  return a.filter((e) => e && e.name).map((e) => ({ id: idOf(e), name: e.name, command: e.command || '', scope: e.scope, kind: e.kind, enabled: !!e.enabled, key: e.key, approved: e.approved, label: label(e) }));
}
function label(e) { const c = String(e.command || ''); const m = c.match(/([^\\\/"]+?)(\.exe)?["\s]*(?:\s|$)/i); const exe = c.replace(/^"([^"]+)".*$/, '$1'); void m; const base = exe.split(/[\\/]/).pop().replace(/\s+-.*$/, '').replace(/\.exe.*$/i, '.exe'); return base || e.name; }
// liga/desliga: o Windows guarda 12 bytes em StartupApproved; começando em 02 = ativo, 03 = desativado
async function setEnabled(entry, enabled, { psImpl = ps } = {}) {
  if (!isWin) return { ok: false, message: 'Só funciona no Windows.' };
  const a = String(entry.approved || ''); if (!/^HK(CU|LM):\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\/i.test(a) && !/^HK(CU|LM):\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\/i.test(a)) return { ok: false, message: 'Entrada inválida.' };
  const name = String(entry.name).replace(/'/g, "''"); const first = enabled ? 2 : 3;
  const r = await psImpl(`$p='${a}'; if (-not (Test-Path $p)) { New-Item -Path $p -Force | Out-Null }; $b=New-Object byte[] 12; $b[0]=${first}; Set-ItemProperty -Path $p -Name '${name}' -Value $b -Type Binary -ErrorAction Stop; 'OK'`, { timeout: 15000 });
  if (/OK/.test(r.stdout)) return { ok: true, message: `${entry.name} ${enabled ? 'volta a iniciar' : 'não inicia mais'} com o Windows.` };
  return { ok: false, message: entry.scope === 'machine' ? 'Este item é de todo o computador e precisa de administrador. Abra o Assistant Lago como administrador para mudar.' : 'Não consegui mudar este item.', needsAdmin: entry.scope === 'machine' };
}
module.exports = { list, setEnabled, idOf, PS_LIST };
