'use strict';
// Processos: lista, suspende/retoma (congela sem fechar), fecha e o "PC Boost".
const { ps, run, isWin } = require('./powershell');
const { formatBytes } = require('./text');

// Nunca suspender nem fechar: sistema, segurança, vídeo/áudio do Windows e o próprio Assistant Lago.
const PROTECTED = new Set(['system', 'idle', 'registry', 'smss', 'csrss', 'wininit', 'winlogon', 'services', 'lsass', 'svchost', 'dwm', 'explorer', 'fontdrvhost', 'sihost', 'taskhostw', 'ctfmon', 'runtimebroker', 'searchhost', 'searchindexer', 'startmenuexperiencehost', 'shellexperiencehost', 'textinputhost', 'securityhealthservice', 'securityhealthsystray', 'msmpeng', 'nissrv', 'audiodg', 'conhost', 'wmiprvse', 'spoolsv', 'dllhost', 'taskmgr', 'electron', 'zeus', 'powershell', 'cmd', 'nvcontainer', 'nvdisplay.container', 'nvidia web helper', 'nvidia share', 'amdrsserv', 'radeonsoftware', 'igfxem', 'igfxhk', 'rtkauduservice64', 'rtkngui64', 'lockapp', 'applicationframehost', 'wudfhost', 'dasHost'.toLowerCase(), 'memory compression', 'secure system', 'vmmem', 'msedgewebview2']);
const isProtected = (name) => PROTECTED.has(String(name || '').toLowerCase().replace(/\.exe$/, ''));

// Programas que quase sempre podem ser fechados para liberar memória (o usuário vê a lista antes e pode ajustar).
const SUGGESTED_CLOSE = ['OneDrive.exe', 'Teams.exe', 'ms-teams.exe', 'Skype.exe', 'Spotify.exe', 'Discord.exe', 'Steam.exe', 'EpicGamesLauncher.exe', 'GalaxyClient.exe', 'Origin.exe', 'EADesktop.exe', 'Battle.net.exe', 'Dropbox.exe', 'GoogleDriveFS.exe', 'AdobeUpdateService.exe', 'Creative Cloud.exe', 'CCXProcess.exe', 'AdobeIPCBroker.exe', 'jusched.exe', 'iTunesHelper.exe', 'Cortana.exe', 'YourPhone.exe', 'PhoneExperienceHost.exe', 'Widgets.exe', 'GameBar.exe', 'WhatsApp.exe', 'Telegram.exe'];

const PS_LIST = String.raw`Get-Process | Where-Object { $_.Id -gt 4 } | ForEach-Object { $p=$_; $path=''; try { $path=$p.Path } catch {}; [pscustomobject]@{ pid=$p.Id; name=$p.ProcessName; ws=[int64]$p.WorkingSet64; cpu=[double]($p.CPU + 0); title=[string]$p.MainWindowTitle; path=[string]$path } } | ConvertTo-Json -Compress`;
async function list({ psImpl = ps } = {}) {
  if (!isWin) return [];
  const r = await psImpl(PS_LIST, { timeout: 20000 }); let a = []; try { const j = JSON.parse((r.stdout || '').trim() || '[]'); a = Array.isArray(j) ? j : [j]; } catch {}
  const by = new Map();
  for (const p of a) { const k = String(p.name).toLowerCase(); const cur = by.get(k) || { name: p.name, pids: [], ws: 0, cpu: 0, title: '', path: '' }; cur.pids.push(p.pid); cur.ws += p.ws || 0; cur.cpu += p.cpu || 0; if (!cur.title && p.title) cur.title = p.title; if (!cur.path && p.path) cur.path = p.path; by.set(k, cur); }
  return [...by.values()].map((g) => ({ ...g, exe: g.name + '.exe', protected: isProtected(g.name), window: !!g.title, suspended: false })).sort((x, y) => y.ws - x.ws);
}

const NT = String.raw`Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public class ZNt { [DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h); [DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr h);
 [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(int a, bool i, int pid); [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h); }
'@
`;
async function setSuspended(pids, on, { psImpl = ps } = {}) {
  if (!isWin) return { ok: false, message: 'Só funciona no Windows.' };
  const ids = [...new Set((pids || []).map(Number).filter((n) => Number.isInteger(n) && n > 4))].slice(0, 200); if (!ids.length) return { ok: false, message: 'Nenhum programa escolhido.' };
  const r = await psImpl(NT + `$n=0; foreach ($id in @(${ids.join(',')})) { $h=[ZNt]::OpenProcess(0x800, $false, $id); if ($h -ne [IntPtr]::Zero) { if (${on ? '[ZNt]::NtSuspendProcess($h)' : '[ZNt]::NtResumeProcess($h)'} -eq 0) { $n++ }; [void][ZNt]::CloseHandle($h) } }; $n`, { timeout: 20000 });
  const n = parseInt((r.stdout || '').trim().split(/\s+/).pop(), 10) || 0;
  return { ok: n > 0, count: n, message: n ? `${n} processo${n > 1 ? 's' : ''} ${on ? 'congelado' : 'retomado'}${n > 1 ? 's' : ''}.` : 'Não consegui mexer nesses processos (podem ser de administrador).' };
}
async function closeNames(names, { runImpl = run } = {}) {
  const done = [];
  for (const raw of names || []) { const n = String(raw || '').trim(); if (!/^[\w .\-()+]{1,60}$/.test(n) || isProtected(n)) continue; const exe = /\.exe$/i.test(n) ? n : n + '.exe'; const r = await runImpl('taskkill', ['/im', exe, '/f'], { timeout: 8000 }); if (r.code === 0) done.push(exe); }
  return done;
}

// PC Boost: libera RAM de todos os processos, fecha os programas da sua lista e (opcional) congela o que você escolher.
async function boost({ settings, freeRam, psImpl = ps, runImpl = run, memNow = () => require('os').freemem(), emit = () => {} } = {}) {
  const cfg = (settings.get().boost) || {}; const before = memNow(); const parts = [];
  emit('Fechando programas da sua lista…'); const closed = await closeNames(cfg.closeApps || [], { runImpl }); if (closed.length) parts.push(`${closed.length} programa${closed.length > 1 ? 's' : ''} fechado${closed.length > 1 ? 's' : ''} (${closed.slice(0, 4).join(', ')}${closed.length > 4 ? '…' : ''})`);
  let frozen = 0; if ((cfg.suspend || []).length) { emit('Congelando programas pesados…'); const all = await list({ psImpl }); const want = new Set(cfg.suspend.map((x) => String(x).toLowerCase())); const pids = all.filter((p) => want.has(p.exe.toLowerCase()) && !p.protected).flatMap((p) => p.pids); if (pids.length) { const r = await setSuspended(pids, true, { psImpl }); frozen = r.count || 0; if (frozen) parts.push(`${frozen} congelado${frozen > 1 ? 's' : ''}`); } }
  emit('Liberando memória…'); if (freeRam) await freeRam();
  const gained = Math.max(0, memNow() - before); parts.unshift(gained > 1048576 ? `${formatBytes(gained)} de memória liberados` : 'memória já estava organizada');
  return { ok: true, message: 'Boost feito: ' + parts.join(', ') + '.', data: { gained, closed, frozen } };
}
module.exports = { list, setSuspended, closeNames, boost, isProtected, PROTECTED, SUGGESTED_CLOSE };
