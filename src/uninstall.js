'use strict';
// Desinstalador profundo: lista os programas, roda o desinstalador oficial e depois procura o que sobrou
// (pastas, atalhos, chaves do registro, entradas de inicialização, serviços e tarefas agendadas).
// A busca é separada da análise: o Windows só entrega o inventário (listas de nomes) e o casamento é feito aqui,
// em JavaScript, para poder ser testado e para nunca apagar nada fora das áreas permitidas.
const fs = require('fs'); const fsp = fs.promises; const os = require('os'); const path = require('path');
const { ps, run, runAdmin, isWin } = require('./powershell');
const { fold } = require('./text');

const slug = (s) => fold(String(s || '')).replace(/[^a-z0-9]+/g, '');
const NOISE = new Set(['inc', 'ltd', 'llc', 'corp', 'corporation', 'co', 'company', 'gmbh', 'sa', 'sl', 'limited', 'software', 'technologies', 'technology', 'international', 'group', 'the', 'and', 'for', 'ltda', 'pty', 'bv', 'ag', 'oy', 'org', 'foundation']);
const GENERIC = new Set(['app', 'apps', 'launcher', 'client', 'studio', 'editor', 'player', 'pro', 'free', 'lite', 'plus', 'setup', 'installer', 'update', 'updater', 'tools', 'tool', 'suite', 'desktop', 'windows', 'microsoft', 'system', 'service', 'services', 'driver', 'drivers', 'runtime', 'redistributable', 'x64', 'x86', 'version', 'beta', 'portable', 'video', 'audio', 'media', 'game', 'games', 'manager', 'center', 'web', 'pc', 'cloud', 'data', 'common', 'files', 'program', 'programs', 'default', 'user', 'users', 'public', 'local', 'temp', 'cache', 'config']);

// nomes que nunca devem ser oferecidos para apagar (sistema e componentes compartilhados)
const NEVER_NAMES = new Set(['microsoft', 'windows', 'windowsapps', 'windows nt', 'classes', 'policies', 'wow6432node', 'common files', 'internet explorer', 'windows defender', 'windows mail', 'windows media player', 'windows photo viewer', 'windows portable devices', 'windowspowershell', 'dotnet', 'reference assemblies', 'msbuild', 'modifiablewindowsapps', 'packages', 'programs', 'temp', 'tmp', 'system32', 'syswow64', 'drivers', 'intel', 'amd', 'nvidia corporation', 'nvidia', 'realtek', 'google', 'mozilla', 'adobe', 'apple', 'oracle', 'java', 'sun', 'python', 'nodejs', 'git', 'zeus', 'xerife', 'xerife tech', 'microsoft shared', 'uninstall information', 'installer', 'package cache', 'ssh', 'regid.1991-06.com.microsoft', 'clients', 'registeredapplications', 'odbc', 'setup', 'classes', 'cryptography', 'dolby', 'waves', 'asus', 'msi', 'dell', 'hp', 'lenovo', 'acer'].map(fold));
const PROTECTED_PROGRAM = /(microsoft visual c\+\+|\.net (runtime|sdk|core|desktop|framework)|windows (driver|sdk|software development|kit)|webview2|microsoft edge|nvidia (graphics driver|hd audio|physx|frameview|app|geforce)|amd (software|chipset|radeon)|intel\(r\)|intel (graphics|chipset|management|wireless|bluetooth|rapid|driver)|realtek|directx|vulkan|openal|xbox|gaming services|zeus\b)/i;

function keyTokens(prog) {
  const nm = String((prog && prog.name) || '').replace(/\(.*?\)/g, ' ').replace(/\b(x64|x86|64-bit|32-bit|64 bits|32 bits|v?\d+(\.\d+)*[a-z]?)\b/gi, ' ');
  const words = fold(nm).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !NOISE.has(w));
  const full = slug(words.join(''));
  const strongWords = words.filter((w) => w.length >= 4 && !GENERIC.has(w));
  const pubWords = fold(String((prog && prog.publisher) || '').replace(/\(.*?\)/g, ' ')).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !NOISE.has(w));
  const publisher = slug(pubWords.join(''));
  return { full, words, strongWords, publisher, pubFirst: pubWords[0] || '' };
}
const isNever = (name) => NEVER_NAMES.has(fold(String(name || '')).trim());

// decide se um nome de pasta/chave pertence ao programa. Devolve null, 'forte' ou 'fraco'
function matchName(name, k) {
  const s = slug(name); if (!s || s.length < 3) return null; if (isNever(name)) return null;
  if (k.full.length >= 4 && (s === k.full || (s.includes(k.full) && k.full.length >= 5) || (k.full.includes(s) && s.length >= 6))) return 'forte';
  for (const w of k.strongWords) if (w.length >= 5 && (s === w || s.startsWith(w) || s.endsWith(w))) return 'forte';
  if (k.publisher.length >= 4 && (s === k.publisher || (k.pubFirst.length >= 4 && s === k.pubFirst))) return 'fraco';
  return null;
}
const under = (child, parent) => { const c = path.win32.normalize(child).toLowerCase().replace(/[\\/]+$/, ''); const p = path.win32.normalize(parent).toLowerCase().replace(/[\\/]+$/, ''); return c.length > p.length && c.startsWith(p + '\\'); };

function allowedRoots(env = process.env) {
  const j = (...a) => a.filter(Boolean).join('\\'); const R = [];
  const add = (p) => { if (p) R.push(p); };
  add(env.ProgramFiles); add(env['ProgramFiles(x86)']); add(env.ProgramData);
  add(env.APPDATA); add(env.LOCALAPPDATA); if (env.LOCALAPPDATA) { add(j(env.LOCALAPPDATA, 'Programs')); } if (env.USERPROFILE) add(j(env.USERPROFILE, 'AppData', 'LocalLow'));
  if (env.APPDATA) add(j(env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs')); if (env.ProgramData) add(j(env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
  if (env.USERPROFILE) add(j(env.USERPROFILE, 'Desktop')); if (env.PUBLIC) add(j(env.PUBLIC, 'Desktop'));
  return [...new Set(R)];
}
// um caminho só pode ser apagado se estiver DENTRO de uma raiz permitida (nunca a própria raiz) e não for um nome protegido
function safeFolder(p, env = process.env) {
  if (!p || typeof p !== 'string') return false; const n = path.win32.normalize(p);
  if (/^[a-z]:\\?$/i.test(n)) return false; if (n.length < 12) return false;
  const roots = allowedRoots(env); const ok = roots.some((r) => under(n, r)); if (!ok) return false;
  const rel = roots.map((r) => (under(n, r) ? n.slice(r.length + 1) : null)).filter(Boolean).sort((a, b) => a.length - b.length)[0] || '';
  const first = fold(rel.split('\\')[0]); if (NEVER_NAMES.has(first) && !rel.includes('\\')) return false;
  if (/\\(windows|system32|syswow64|winsxs|windowsapps)(\\|$)/i.test(n)) return false;
  return true;
}
const REG_ROOTS = [/^HKCU\\Software\\[^\\]+/i, /^HKLM\\SOFTWARE\\[^\\]+/i, /^HKLM\\SOFTWARE\\WOW6432Node\\[^\\]+/i, /^HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\(Uninstall|App Paths)\\[^\\]+/i, /^HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\(Uninstall|App Paths)\\[^\\]+/i, /^HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\[^\\]+/i, /^HKLM\\SYSTEM\\CurrentControlSet\\Services\\[^\\]+$/i];
function safeKey(k) {
  if (!k || typeof k !== 'string') return false; const n = k.replace(/\//g, '\\').replace(/\\+$/, '');
  if (!REG_ROOTS.some((re) => re.test(n))) return false;
  const parts = n.split('\\'); const vendor = fold(/WOW6432Node/i.test(n) ? parts[parts.indexOf(parts.find((x) => /WOW6432Node/i.test(x))) + 1] : parts[2] || '');
  if (/\\Microsoft\\Windows\\CurrentVersion\\(Uninstall|App Paths)\\/i.test(n) || /Services\\/i.test(n)) return true;
  return !!vendor && !NEVER_NAMES.has(vendor);
}

// ---------- inventário do Windows
const PS_PROGS = String.raw`
$keys = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
$out = @()
foreach ($k in $keys) { Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName -and $_.DisplayName -notmatch '^(Update for|Security Update|Hotfix|KB\d+)' } | ForEach-Object {
  $out += [pscustomobject]@{ kind='win32'; key=$_.PSPath -replace '^Microsoft\.PowerShell\.Core\\Registry::',''; name=[string]$_.DisplayName; version=[string]$_.DisplayVersion; publisher=[string]$_.Publisher; location=[string]$_.InstallLocation; icon=[string]$_.DisplayIcon; uninstall=[string]$_.UninstallString; quiet=[string]$_.QuietUninstallString; sizeKb=[int64]($_.EstimatedSize + 0); date=[string]$_.InstallDate; msi=[bool]$_.WindowsInstaller } } }
$out | ConvertTo-Json -Compress -Depth 3`;
const PS_APPX = String.raw`Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.SignatureKind -ne 'System' -and $_.Name -notmatch '^(Microsoft\.(Windows|UI|VCLibs|NET|Services|WindowsStore|DesktopAppInstaller|SecHealth|StorePurchase|Win32WebViewHost|AAD|AccountsControl|BioEnrollment|CredDialogHost|ECApp|LockApp|XboxGameCallableUI|Edge|MicrosoftEdge))' } | ForEach-Object { [pscustomobject]@{ kind='store'; key=$_.PackageFullName; name=($_.Name -replace '^Microsoft\.',''); version=[string]$_.Version; publisher=[string]($_.PublisherId); location=[string]$_.InstallLocation; uninstall=''; quiet=''; sizeKb=0; date=''; msi=$false } } | ConvertTo-Json -Compress -Depth 3`;
function asArray(txt) { try { const j = JSON.parse(String(txt || '').trim() || '[]'); return Array.isArray(j) ? j : j ? [j] : []; } catch { return []; } }
function cleanProg(p) {
  const id = slug(p.name) + '|' + slug(p.version) + '|' + (p.kind === 'store' ? 's' : 'w');
  return { id, kind: p.kind, key: p.key || '', name: String(p.name || '').trim(), version: p.version || '', publisher: String(p.publisher || '').trim(), location: String(p.location || '').replace(/^"|"$/g, '').replace(/[\\/]+$/, ''), icon: p.icon || '', uninstall: p.uninstall || '', quiet: p.quiet || '', sizeKb: Number(p.sizeKb) || 0, date: p.date || '', msi: !!p.msi, protected: PROTECTED_PROGRAM.test(p.name || '') };
}
async function listPrograms({ withStore = true } = {}) {
  if (!isWin) return [];
  const [a, b] = await Promise.all([ps(PS_PROGS, { timeout: 60000 }), withStore ? ps(PS_APPX, { timeout: 60000 }) : { stdout: '[]' }]);
  const seen = new Set(); const list = [];
  for (const p of [...asArray(a.stdout), ...asArray(b.stdout)]) { const c = cleanProg(p); if (!c.name || seen.has(c.id)) continue; seen.add(c.id); list.push(c); }
  return list.sort((x, y) => fold(x.name).localeCompare(fold(y.name)));
}

// ---------- desinstalar (roda o desinstalador oficial e espera terminar)
function uninstallCommand(p) {
  const q = (p.quiet || '').trim(); const u = (p.uninstall || '').trim();
  const msi = (u + ' ' + q).match(/\{[0-9A-Fa-f-]{36}\}/);
  if (/msiexec/i.test(u + q) && msi) return { cmd: `msiexec.exe /x ${msi[0]} /qb-! /norestart`, silent: true };
  if (q) return { cmd: q, silent: true };
  if (u) return { cmd: u, silent: false };
  return null;
}
async function uninstall(p, { admin = false, timeout = 20 * 60 * 1000 } = {}) {
  if (!isWin) return { ok: false, message: 'Só funciona no Windows.' };
  if (p.kind === 'store') { const r = await ps(`Remove-AppxPackage -Package '${String(p.key).replace(/'/g, "''")}' -ErrorAction Stop; 'OK'`, { timeout: 120000 }); return /OK/.test(r.stdout) ? { ok: true, message: `${p.name} removido.` } : { ok: false, message: 'Não consegui remover o app da Microsoft Store: ' + (r.stderr || r.stdout).trim().slice(0, 200) }; }
  const c = uninstallCommand(p); if (!c) return { ok: false, message: 'Este programa não informa como desinstalar. Use a busca de restos para limpar o que sobrou.', noUninstaller: true };
  const lines = [`call ${c.cmd}`];
  if (admin) { const r = await runAdmin(lines, { timeout }); return r.cancelled ? { ok: false, message: 'Você cancelou o pedido de permissão do Windows.' } : { ok: true, message: `Desinstalador de ${p.name} concluído.`, log: r.log }; }
  const bat = path.join(os.tmpdir(), `zeus_unins_${Date.now()}.bat`); fs.writeFileSync(bat, ['@echo off', ...lines, 'exit /b 0'].join('\r\n'));
  const r = await ps(`Start-Process -FilePath cmd.exe -ArgumentList '/c','"${bat}"' -Wait -WindowStyle Hidden; 'OK'`, { timeout }); try { fs.unlinkSync(bat); } catch {}
  return /OK/.test(r.stdout) ? { ok: true, message: `Desinstalador de ${p.name} concluído.` } : { ok: false, message: 'O desinstalador não terminou: ' + (r.stderr || '').trim().slice(0, 160), timedOut: r.timedOut };
}

// ---------- inventário de pastas, registro, inicialização, serviços e tarefas
const PS_INVENTORY = (roots) => String.raw`
$roots = ConvertFrom-Json '${JSON.stringify(roots).replace(/'/g, "''")}'
$folders = @()
foreach ($r in $roots) { if (-not (Test-Path -LiteralPath $r)) { continue }
  foreach ($d in (Get-ChildItem -LiteralPath $r -Force -ErrorAction SilentlyContinue)) {
    if ($d.PSIsContainer) { $folders += [pscustomobject]@{ p=$d.FullName; n=$d.Name; t='d'; root=$r }
      foreach ($d2 in (Get-ChildItem -LiteralPath $d.FullName -Force -Directory -ErrorAction SilentlyContinue)) { $folders += [pscustomobject]@{ p=$d2.FullName; n=$d2.Name; t='d'; root=$r; parent=$d.Name } } }
    elseif ($d.Extension -in '.lnk','.url') { $folders += [pscustomobject]@{ p=$d.FullName; n=$d.BaseName; t='f'; root=$r } } } }
$regs = @()
foreach ($base in 'HKCU:\Software','HKLM:\SOFTWARE','HKLM:\SOFTWARE\WOW6432Node') {
  foreach ($k in (Get-ChildItem $base -ErrorAction SilentlyContinue)) { $regs += [pscustomobject]@{ p=($k.Name -replace '^HKEY_CURRENT_USER','HKCU' -replace '^HKEY_LOCAL_MACHINE','HKLM'); n=$k.PSChildName }
    if ($k.PSChildName -notin 'Microsoft','Classes','Policies','WOW6432Node','Windows') { foreach ($k2 in (Get-ChildItem $k.PSPath -ErrorAction SilentlyContinue)) { $regs += [pscustomobject]@{ p=($k2.Name -replace '^HKEY_CURRENT_USER','HKCU' -replace '^HKEY_LOCAL_MACHINE','HKLM'); n=$k2.PSChildName; parent=$k.PSChildName } } } } }
foreach ($b in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths','HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths','HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall','HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall') {
  foreach ($k in (Get-ChildItem $b -ErrorAction SilentlyContinue)) { $dn = ''; try { $dn = [string](Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue).DisplayName } catch {}
    $regs += [pscustomobject]@{ p=($k.Name -replace '^HKEY_CURRENT_USER','HKCU' -replace '^HKEY_LOCAL_MACHINE','HKLM'); n=$k.PSChildName; display=$dn; app=$true } } }
$runv = @()
foreach ($rk in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run','HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run') {
  $o = Get-ItemProperty $rk -ErrorAction SilentlyContinue; if ($o) { foreach ($pp in $o.PSObject.Properties) { if ($pp.Name -notmatch '^PS') { $runv += [pscustomobject]@{ key=($rk -replace 'HKCU:','HKCU' -replace 'HKLM:','HKLM'); name=$pp.Name; data=[string]$pp.Value } } } } }
$svc = @(Get-CimInstance Win32_Service -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ name=$_.Name; display=$_.DisplayName; path=[string]$_.PathName } })
$tasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { $_.TaskPath -notmatch '^\\Microsoft\\' } | ForEach-Object { [pscustomobject]@{ name=$_.TaskName; path=$_.TaskPath; exec=[string](($_.Actions | ForEach-Object { $_.Execute }) -join ';') } })
[pscustomobject]@{ folders=$folders; regs=$regs; run=$runv; services=$svc; tasks=$tasks } | ConvertTo-Json -Compress -Depth 4`;

function asList(x) { return Array.isArray(x) ? x : x ? [x] : []; }
// Casamento puro (testável): recebe o programa e o inventário e devolve os restos encontrados
function matchLeftovers(prog, inv, env = process.env) {
  const k = keyTokens(prog); const items = []; const seen = new Set(); const add = (it) => { const key = it.kind + '|' + it.path.toLowerCase(); if (seen.has(key)) return; seen.add(key); items.push(it); };
  const loc = prog.location ? path.win32.normalize(prog.location) : '';
  if (loc && safeFolder(loc, env) && !/^[a-z]:\\(program files|program files \(x86\)|programdata|users)$/i.test(loc)) add({ kind: 'folder', path: loc, strong: true, why: 'pasta de instalação do programa' });
  for (const f of asList(inv.folders)) {
    if (!f || !f.p || !safeFolder(f.p, env)) continue;
    const m = matchName(f.n, k); if (!m) continue;
    if (f.t === 'f') { add({ kind: 'file', path: f.p, strong: m === 'forte', why: 'atalho do programa' }); continue; }
    if (m === 'fraco') { if (f.parent) continue; add({ kind: 'folder', path: f.p, strong: false, why: 'pasta do fabricante (pode ter outros programas dele)', vendor: true }); continue; }
    add({ kind: 'folder', path: f.p, strong: true, why: 'pasta com o nome do programa' });
  }
  // dentro da pasta do fabricante: subpasta com o nome do programa já entrou acima (profundidade 2)
  for (const r of asList(inv.regs)) {
    if (!r || !r.p) continue; const key = String(r.p).replace(/\//g, '\\');
    if (!safeKey(key)) continue;
    let m = null;
    if (r.app) { if (/Uninstall/i.test(key)) { const dn = r.display || ''; if (dn && slug(dn) === slug(prog.name)) m = 'forte'; } else { const exe = slug(String(r.n).replace(/\.exe$/i, '')); if (exe && (k.full && exe.includes(k.full))) m = 'forte'; } }
    else m = matchName(r.n, k);
    if (!m) continue;
    if (m === 'fraco' && r.parent) continue;
    add({ kind: 'regkey', path: key, strong: m === 'forte', why: r.app ? (/Uninstall/i.test(key) ? 'registro de desinstalação' : 'atalho de execução (App Paths)') : (m === 'fraco' ? 'chave do fabricante (pode ter outros programas dele)' : 'configurações do programa no registro'), vendor: m === 'fraco' });
  }
  for (const v of asList(inv.run)) { if (!v || !v.name) continue; const text = fold(v.data + ' ' + v.name); if ((loc && fold(v.data).includes(fold(loc))) || (k.full.length >= 5 && slug(v.name + v.data).includes(k.full))) add({ kind: 'regvalue', path: `${v.key}::${v.name}`, strong: true, why: 'inicia junto com o Windows', data: v.data }); void text; }
  for (const s of asList(inv.services)) { if (!s || !s.name) continue; if ((loc && fold(s.path).includes(fold(loc))) || (k.full.length >= 5 && slug(s.name + s.display).includes(k.full) && !/microsoft/i.test(s.path))) add({ kind: 'service', path: s.name, strong: !!loc && fold(s.path).includes(fold(loc)), why: 'serviço do Windows deixado pelo programa' }); }
  for (const t of asList(inv.tasks)) { if (!t || !t.name) continue; if ((loc && fold(t.exec).includes(fold(loc))) || (k.full.length >= 5 && slug(t.name + t.path).includes(k.full))) add({ kind: 'task', path: (t.path || '\\') + t.name, strong: true, why: 'tarefa agendada do programa' }); }
  return items;
}
async function dirSize(p, cap = 3e4) { let total = 0, n = 0; const walk = async (d) => { let ents; try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { return; } for (const e of ents) { if (++n > cap) return; const f = path.join(d, e.name); try { if (e.isDirectory()) await walk(f); else total += (await fsp.stat(f)).size; } catch {} } }; try { const st = await fsp.stat(p); if (st.isDirectory()) await walk(p); else total = st.size; } catch {} return total; }
async function scanLeftovers(prog, { env = process.env } = {}) {
  if (!isWin) return { items: [], message: 'Só funciona no Windows.' };
  const roots = allowedRoots(env).filter((r) => !/Desktop$/i.test(r) || true);
  const r = await ps(PS_INVENTORY(roots), { timeout: 120000 }); let inv = {}; try { inv = JSON.parse((r.stdout || '').trim() || '{}'); } catch {}
  const items = matchLeftovers(prog, inv, env);
  for (const it of items) if (it.kind === 'folder' || it.kind === 'file') it.bytes = await dirSize(it.path);
  return { items };
}

// ---------- remoção (revalida tudo antes de apagar e guarda cópia do registro)
async function removeLeftovers(items, { backupDir, env = process.env, log = () => {} } = {}) {
  if (!isWin) return { ok: false, message: 'Só funciona no Windows.' };
  const res = { removed: [], failed: [], bytes: 0, backup: '' }; const admin = []; const regExports = [];
  fs.mkdirSync(backupDir, { recursive: true }); const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  for (const it of items || []) {
    try {
      if (it.kind === 'folder' || it.kind === 'file') {
        if (!safeFolder(it.path, env)) { res.failed.push({ ...it, error: 'caminho protegido, não apago' }); continue; }
        try { await fsp.rm(it.path, { recursive: true, force: true, maxRetries: 2, retryDelay: 200 }); } catch (e) { void e; }
        if (fs.existsSync(it.path)) admin.push(`${it.kind === 'folder' ? 'rd /s /q' : 'del /f /q'} "${it.path}"`, `rem ${it.path}`); res.bytes += it.bytes || 0; res.removed.push(it);
      } else if (it.kind === 'regkey') {
        if (!safeKey(it.path)) { res.failed.push({ ...it, error: 'chave protegida, não apago' }); continue; }
        regExports.push(it.path); res.removed.push(it);
      } else if (it.kind === 'regvalue') {
        const [key, name] = String(it.path).split('::'); if (!/^HK(CU|LM)\\Software\\(WOW6432Node\\)?Microsoft\\Windows\\CurrentVersion\\Run$/i.test(key || '') || !name) { res.failed.push({ ...it, error: 'valor inválido' }); continue; }
        regExports.push(`${key}::${name}`); res.removed.push(it);
      } else if (it.kind === 'service') {
        if (!/^[\w.\-]{2,80}$/.test(it.path)) { res.failed.push({ ...it, error: 'nome inválido' }); continue; } admin.push(`sc stop "${it.path}"`, `sc delete "${it.path}"`); res.removed.push(it);
      } else if (it.kind === 'task') {
        if (/^\\Microsoft\\/i.test(it.path) || !/^\\.{1,200}$/.test(it.path)) { res.failed.push({ ...it, error: 'tarefa protegida' }); continue; } admin.push(`schtasks /delete /tn "${it.path}" /f`); res.removed.push(it);
      }
    } catch (e) { res.failed.push({ ...it, error: String(e.message || e) }); }
  }
  // registro: exporta uma cópia (.reg) e depois apaga. HKLM/serviços/tarefas vão num único pedido de administrador.
  const hkcuLines = [], hklmLines = [];
  const backupFile = path.join(backupDir, `registro-${stamp}.reg`); let bi = 0;
  for (const k of regExports) {
    const isVal = k.includes('::'); const key = isVal ? k.split('::')[0] : k; const val = isVal ? k.split('::')[1] : null; const target = /^HKLM/i.test(key) ? hklmLines : hkcuLines;
    const part = path.join(backupDir, `registro-${stamp}-${++bi}.reg`); target.push(`reg export "${key}" "${part}" /y >nul 2>&1`);
    target.push(val ? `reg delete "${key}" /v "${val}" /f` : `reg delete "${key}" /f`);
  }
  if (hkcuLines.length) { const bat = path.join(os.tmpdir(), `zeus_reg_${Date.now()}.bat`); fs.writeFileSync(bat, ['@echo off', ...hkcuLines].join('\r\n')); await run('cmd.exe', ['/c', bat], { timeout: 60000 }); try { fs.unlinkSync(bat); } catch {} }
  const adminLines = [...hklmLines, ...admin]; if (adminLines.length) { const r = await runAdmin(adminLines, { timeout: 120000 }); if (r.cancelled) res.failed.push({ kind: 'admin', path: '', error: 'Você cancelou o pedido de permissão; ficaram itens que precisam de administrador.' }); }
  res.backup = regExports.length ? backupDir : ''; void backupFile; log(res);
  return { ok: true, ...res };
}
module.exports = { listPrograms, uninstall, uninstallCommand, scanLeftovers, matchLeftovers, removeLeftovers, keyTokens, matchName, safeFolder, safeKey, allowedRoots, cleanProg, dirSize, slug, PROTECTED_PROGRAM };
