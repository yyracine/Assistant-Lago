'use strict';
// Controles do Windows: RAM, energia, volume, brilho, janelas, apps.
const os = require('os');
const { ps, run, isWin } = require('./powershell');
const { fold, formatBytes } = require('./text');

const NO_WIN = { ok: false, message: 'Isso só funciona no Windows.' };

async function freeRam() {
  if (!isWin) return NO_WIN;
  const before = os.freemem();
  await ps(String.raw`Add-Type @'
using System; using System.Runtime.InteropServices;
public class ZW { [DllImport("psapi.dll")] public static extern int EmptyWorkingSet(IntPtr h); }
'@
Get-Process | ForEach-Object { try { [void][ZW]::EmptyWorkingSet($_.Handle) } catch {} }`, { timeout: 45000 });
  await new Promise((r) => setTimeout(r, 600));
  const after = os.freemem(); const gained = Math.max(0, after - before);
  const pct = Math.round((1 - after / os.totalmem()) * 100);
  return { ok: true, message: gained > 1048576 ? `Liberei ${formatBytes(gained)} de memória. Agora ${pct}% da RAM está em uso.` : `A memória já estava bem organizada (${pct}% em uso).`, data: { before, after } };
}

async function power(acao, minutos = 0) {
  if (!isWin) return NO_WIN;
  const sec = Math.max(0, Math.round(minutos * 60));
  switch (acao) {
    case 'desligar': await run('shutdown.exe', ['/s', '/t', String(sec), '/c', 'Assistant Lago: desligando o computador']); return { ok: true, message: sec ? `Ok, o computador desliga em ${minutos} minuto${minutos === 1 ? '' : 's'}. Diga "cancelar desligamento" se mudar de ideia.` : 'Desligando o computador em 5 segundos.' , data: {} };
    case 'reiniciar': await run('shutdown.exe', ['/r', '/t', String(sec), '/c', 'Assistant Lago: reiniciando']); return { ok: true, message: sec ? `Reiniciando em ${minutos} minuto${minutos === 1 ? '' : 's'}.` : 'Reiniciando o computador.' };
    case 'cancelar': { const r = await run('shutdown.exe', ['/a']); return r.code === 0 ? { ok: true, message: 'Desligamento cancelado.' } : { ok: true, message: 'Não havia nenhum desligamento agendado.' }; }
    case 'hibernar': await run('shutdown.exe', ['/h']); return { ok: true, message: 'Hibernando.' };
    case 'suspender': await run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']); return { ok: true, message: 'Suspendendo o computador.' };
    case 'bloquear': await run('rundll32.exe', ['user32.dll,LockWorkStation']); return { ok: true, message: 'Tela bloqueada.' };
    default: return { ok: false, message: 'Ação de energia desconhecida.' };
  }
}

const AUDIO_CS = String.raw`Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume { int f(); int g(); int h(); int i(); int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext); int j(); int GetMasterVolumeLevelScalar(out float pfLevel); int k(); int l(); int m(); int n(); int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid pguidEventContext); int GetMute(out bool pbMute); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
[ComImport, Guid("BCDE0395-E52F-46B7-8E99-03A9F5A33C4E")] class MMDeviceEnumeratorComObject { }
public class ZAudio {
  static IAudioEndpointVolume Vol() { var e = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator; IMMDevice d = null; Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out d)); IAudioEndpointVolume v = null; var g = typeof(IAudioEndpointVolume).GUID; Marshal.ThrowExceptionForHR(d.Activate(ref g, 23, 0, out v)); return v; }
  public static float Volume { get { float v = -1; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return v; } set { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(value, System.Guid.Empty)); } }
  public static bool Mute { get { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; } set { Marshal.ThrowExceptionForHR(Vol().SetMute(value, System.Guid.Empty)); } }
}
'@
`;
async function volume(acao, valor) {
  if (!isWin) return NO_WIN;
  let body;
  const v = Math.max(0, Math.min(100, Number(valor) || 0));
  if (acao === 'definir') body = `[ZAudio]::Mute=$false; [ZAudio]::Volume=${v / 100}; [int]([ZAudio]::Volume*100)`;
  else if (acao === 'subir') body = `$n=[Math]::Min(1,[ZAudio]::Volume+${(v || 10) / 100}); [ZAudio]::Mute=$false; [ZAudio]::Volume=$n; [int]($n*100)`;
  else if (acao === 'descer') body = `$n=[Math]::Max(0,[ZAudio]::Volume-${(v || 10) / 100}); [ZAudio]::Volume=$n; [int]($n*100)`;
  else if (acao === 'mudo') body = `[ZAudio]::Mute=$${valor === false ? 'false' : 'true'}; [int]([ZAudio]::Volume*100)`;
  else return { ok: false, message: 'Não entendi o que fazer com o volume.' };
  const r = await ps(AUDIO_CS + body);
  const n = parseInt(String(r.stdout).trim().split(/\s+/).pop(), 10);
  if (r.code !== 0 || isNaN(n)) return { ok: false, message: 'Não consegui mexer no volume do Windows.' };
  if (acao === 'mudo') return { ok: true, message: valor === false ? 'Som reativado.' : 'Som no mudo.' };
  return { ok: true, message: `Volume em ${n}%.`, data: { volume: n } };
}

async function brightness(acao, valor) {
  if (!isWin) return NO_WIN;
  const v = Math.max(0, Math.min(100, Number(valor) || 0));
  const cur = `(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop).CurrentBrightness`;
  const target = acao === 'definir' ? `${v}` : acao === 'subir' ? `[Math]::Min(100,${cur}+${v || 15})` : `[Math]::Max(0,${cur}-${v || 15})`;
  const r = await ps(`try { $t=${target}; (Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop) | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{Timeout=1;Brightness=[byte]$t} | Out-Null; [int]$t } catch { 'ERR' }`);
  const out = r.stdout.trim();
  if (!out || out.includes('ERR')) return { ok: false, message: 'Seu monitor não aceita controle de brilho por software (isso só funciona em notebooks e telas internas).' };
  return { ok: true, message: `Brilho em ${out}%.` };
}

// teclas de mídia do Windows (funcionam com qualquer player: Spotify, navegador, VLC...)
async function mediaKey(tecla) {
  if (!isWin) return NO_WIN; const vk = { tocar_pausar: 0xB3, proxima: 0xB0, anterior: 0xB1, parar: 0xB2 }[tecla]; if (!vk) return { ok: false, message: 'Tecla desconhecida.' };
  const r = await ps(`Add-Type -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte b, byte s, int f, int e);' -Name ZKey -Namespace ZW; [ZW.ZKey]::keybd_event(${vk},0,0,0); [ZW.ZKey]::keybd_event(${vk},0,2,0)`);
  return { ok: r.code === 0, message: r.code === 0 ? { tocar_pausar: 'Pronto.', proxima: 'Próxima.', anterior: 'Voltando.', parar: 'Parei.' }[tecla] : 'Não consegui enviar a tecla de mídia.' };
}
async function windows(acao) {
  if (!isWin) return NO_WIN;
  if (acao === 'minimizar_tudo') { await ps('(New-Object -ComObject Shell.Application).MinimizeAll()'); return { ok: true, message: 'Mostrando a área de trabalho.' }; }
  if (acao === 'restaurar') { await ps('(New-Object -ComObject Shell.Application).UndoMinimizeALL()'); return { ok: true, message: 'Janelas de volta.' }; }
  if (acao === 'trocar') { await ps('(New-Object -ComObject WScript.Shell).SendKeys("%{TAB}")'); return { ok: true, message: 'Troquei de janela.' }; }
  return { ok: false, message: 'Ação de janela desconhecida.' };
}

const APP_ALIASES = {
  calculadora: 'calc.exe', 'bloco de notas': 'notepad.exe', notepad: 'notepad.exe', paint: 'mspaint.exe', explorador: 'explorer.exe', 'explorador de arquivos': 'explorer.exe',
  'gerenciador de tarefas': 'taskmgr.exe', 'painel de controle': 'control.exe', cmd: 'cmd.exe', 'prompt de comando': 'cmd.exe', powershell: 'powershell.exe',
  configuracoes: 'ms-settings:', 'configuracoes do windows': 'ms-settings:', chrome: 'chrome.exe', 'google chrome': 'chrome.exe', edge: 'msedge.exe', firefox: 'firefox.exe',
  spotify: 'spotify.exe', discord: 'discord.exe', steam: 'steam.exe', obs: 'obs64.exe', word: 'winword.exe', excel: 'excel.exe', powerpoint: 'powerpnt.exe',
  'recortes': 'snippingtool.exe', 'ferramenta de captura': 'snippingtool.exe', 'monitor de recursos': 'resmon.exe', 'gerenciador de dispositivos': 'devmgmt.msc',
};
async function openApp(nome, userApps = []) {
  if (!isWin) return NO_WIN;
  const f = fold(nome).trim();
  const mine = userApps.find((a) => fold(a.name) === f) || userApps.find((a) => f && (fold(a.name).includes(f) || f.includes(fold(a.name))));
  if (mine) { await run('cmd.exe', ['/c', 'start', '""', mine.path, ...(mine.args ? [mine.args] : [])]); return { ok: true, message: `Abrindo ${mine.name}.` }; }
  const al = APP_ALIASES[f];
  if (al) { await run('cmd.exe', ['/c', 'start', '""', al]); return { ok: true, message: `Abrindo ${nome}.` }; }
  // procura nos atalhos do Menu Iniciar
  const esc = String(nome).replace(/'/g, "''");
  const r = await ps(`$n='${esc}'; $d=@("$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs","$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs"); $f=Get-ChildItem -Path $d -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -like "*$n*" } | Sort-Object { $_.BaseName.Length } | Select-Object -First 1; if ($f) { Start-Process $f.FullName; $f.BaseName } else { 'NAO' }`, { timeout: 25000 });
  const out = r.stdout.trim();
  if (out && out !== 'NAO') return { ok: true, message: `Abrindo ${out}.` };
  const r2 = await run('cmd.exe', ['/c', 'start', '""', nome]);
  return r2.code === 0 ? { ok: true, message: `Tentei abrir ${nome}.` } : { ok: false, message: `Não encontrei o programa "${nome}". Você pode cadastrá-lo em Ajustes > Atalhos de programas.` };
}

async function topProcess() { // processos com mais memória (para o status)
  if (!isWin) return [];
  const r = await ps('Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 Name,@{n="mb";e={[int]($_.WorkingSet64/1MB)}} | ConvertTo-Json -Compress');
  try { const j = JSON.parse(r.stdout); return Array.isArray(j) ? j : [j]; } catch { return []; }
}
module.exports = { mediaKey, freeRam, power, volume, brightness, windows, openApp, topProcess, APP_ALIASES };
