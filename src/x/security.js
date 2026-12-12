'use strict';
// Segurança: cofre de senhas (mestre + AES-256-GCM), checagem de vazamento (HIBP), programas suspeitos e bloqueio por proximidade.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const P = require('../powershell'); const { uid } = require('./store');

class PasswordVault {
  constructor({ file, autoLockMs = 5 * 60000 }) { this.file = file; this.key = null; this.salt = null; this.items = null; this.autoLockMs = autoLockMs; this._t = null; this.onLock = null; }
  exists() { return fs.existsSync(this.file); }
  unlocked() { return !!this.items; }
  _derive(pw, salt) { return crypto.scryptSync(String(pw), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }); }
  _touch() { clearTimeout(this._t); if (this.items && this.autoLockMs) { this._t = setTimeout(() => this.lock(true), this.autoLockMs); if (this._t.unref) this._t.unref(); } }
  _write() { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', this.key, iv); const enc = Buffer.concat([c.update(JSON.stringify(this.items), 'utf8'), c.final()]); const out = { v: 1, kdf: 'scrypt15', salt: this.salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }; fs.mkdirSync(path.dirname(this.file), { recursive: true }); const tmp = this.file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(out)); fs.renameSync(tmp, this.file); }
  create(master) { if (this.exists()) throw new Error('Já existe um cofre de senhas.'); if (String(master || '').length < 8) throw new Error('A senha mestra precisa ter pelo menos 8 caracteres.'); this.salt = crypto.randomBytes(16); this.key = this._derive(master, this.salt); this.items = []; this._write(); this._touch(); return true; }
  unlock(master) {
    let j; try { j = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { throw new Error('Não achei o cofre de senhas.'); }
    const salt = Buffer.from(j.salt, 'base64'); const key = this._derive(master, salt);
    try { const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(j.iv, 'base64')); d.setAuthTag(Buffer.from(j.tag, 'base64')); this.items = JSON.parse(Buffer.concat([d.update(Buffer.from(j.data, 'base64')), d.final()]).toString('utf8')); } catch { throw new Error('Senha mestra errada.'); }
    this.key = key; this.salt = salt; this._touch(); return true;
  }
  lock(auto) { this.key = null; this.items = null; clearTimeout(this._t); if (this.onLock) this.onLock(!!auto); }
  _need() { if (!this.items) throw new Error('O cofre está trancado.'); this._touch(); }
  list(q = '') { this._need(); const f = String(q || '').toLowerCase(); return this.items.filter((i) => !f || (i.site + ' ' + i.user + ' ' + (i.tags || '')).toLowerCase().includes(f)).map((i) => ({ id: i.id, site: i.site, user: i.user, tags: i.tags || '', notes: i.notes ? '•' : '', updated: i.updated })).sort((a, b) => a.site.localeCompare(b.site, 'pt-BR')); }
  get(id) { this._need(); const i = this.items.find((x) => x.id === id); if (!i) throw new Error('Item não encontrado.'); return { ...i }; }
  save(e) { this._need(); const site = String(e.site || '').trim().slice(0, 120); if (!site) throw new Error('Dê um nome ou site.'); if (!e.pass) throw new Error('A senha está vazia.'); let i = e.id && this.items.find((x) => x.id === e.id); if (!i) { i = { id: uid() }; this.items.push(i); } Object.assign(i, { site, user: String(e.user || '').slice(0, 120), pass: String(e.pass).slice(0, 500), notes: String(e.notes || '').slice(0, 2000), tags: String(e.tags || '').slice(0, 80), url: String(e.url || '').slice(0, 300), updated: Date.now() }); this._write(); return { id: i.id }; }
  remove(id) { this._need(); this.items = this.items.filter((x) => x.id !== id); this._write(); }
  change(oldPw, newPw) { this.unlock(oldPw); if (String(newPw || '').length < 8) throw new Error('A nova senha mestra precisa ter pelo menos 8 caracteres.'); this.salt = crypto.randomBytes(16); this.key = this._derive(newPw, this.salt); this._write(); return true; }
  importCsv(text) { // formato do Chrome/Edge: name,url,username,password,note
    this._need(); const rows = parseCsv(text); if (rows.length < 2) throw new Error('CSV vazio.'); const h = rows[0].map((x) => x.trim().toLowerCase()); const ix = (n) => h.indexOf(n); let n = 0;
    for (const r of rows.slice(1)) { const pass = r[ix('password')]; if (!pass) continue; const site = r[ix('name')] || r[ix('url')] || 'Importado'; const user = r[ix('username')] || ''; if (this.items.some((x) => x.site === site && x.user === user && x.pass === pass)) continue; this.items.push({ id: uid(), site, user, pass, url: r[ix('url')] || '', notes: r[ix('note')] || '', tags: 'importado', updated: Date.now() }); n++; } this._write(); return n;
  }
}
function parseCsv(t) { const rows = []; let row = [], cur = '', q = false; t = String(t).replace(/^\ufeff/, ''); for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; } if (cur || row.length) { row.push(cur); rows.push(row); } return rows.filter((r) => r.some((x) => x !== '')); }

// ---------- vazamentos (Have I Been Pwned)
async function pwnedPassword(pw, fetchImpl) {
  const h = crypto.createHash('sha1').update(String(pw), 'utf8').digest('hex').toUpperCase(); const pre = h.slice(0, 5), suf = h.slice(5);
  const r = await fetchImpl('https://api.pwnedpasswords.com/range/' + pre, { headers: { 'Add-Padding': 'true', 'user-agent': 'ZeusAssistente' } }); if (!r.ok) throw new Error('O serviço de vazamentos respondeu ' + r.status + '.'); const txt = await r.text();
  for (const line of txt.split(/\r?\n/)) { const [s, c] = line.split(':'); if (s && s.trim() === suf) return +c || 0; } return 0;
}
async function pwnedAccount(email, key, fetchImpl) {
  if (!key) throw new Error('A checagem de e-mail do Have I Been Pwned exige uma chave de API (paga, no site haveibeenpwned.com/API/Key). A checagem de senhas é grátis e não precisa de chave.');
  const r = await fetchImpl('https://haveibeenpwned.com/api/v3/breachedaccount/' + encodeURIComponent(email) + '?truncateResponse=false', { headers: { 'hibp-api-key': key, 'user-agent': 'ZeusAssistente' } });
  if (r.status === 404) return []; if (r.status === 401) throw new Error('Chave do Have I Been Pwned recusada.'); if (r.status === 429) throw new Error('Muitas consultas: espere alguns segundos.'); if (!r.ok) throw new Error('O serviço respondeu ' + r.status + '.');
  return (await r.json()).map((b) => ({ nome: b.Name, data: b.BreachDate, dados: (b.DataClasses || []).join(', ') }));
}

// ---------- programas suspeitos (conexões de rede + assinatura digital)
const SYS = /^[a-z]:\\windows\\(system32|syswow64|winsxs)\\/i; const OK_DIR = /^[a-z]:\\(program files|program files \(x86\)|windows)\\/i;
function classify(e) { // e: { name, path, signed: 'Valid'|'NotSigned'|'HashMismatch'|..., signer, conns, listen }
  const why = []; let score = 0; const p = String(e.path || ''); const n = String(e.name || '').toLowerCase();
  if (!p) { why.push('não consegui ler o caminho (pode ser do sistema ou protegido)'); score += 1; }
  if (e.signed === 'NotSigned') { why.push('sem assinatura digital'); score += 2; } else if (e.signed && e.signed !== 'Valid') { why.push('assinatura digital inválida (' + e.signed + ')'); score += 4; }
  if (/\\(temp|tmp)\\|\\appdata\\local\\temp|\\downloads\\|\\users\\public\\|\\\$recycle\.bin\\/i.test(p)) { why.push('roda de uma pasta temporária/Downloads'); score += 3; }
  else if (/\\appdata\\(roaming|local)\\/i.test(p) && e.signed !== 'Valid') { why.push('roda de AppData sem assinatura'); score += 1; }
  if (/^(svchost|lsass|csrss|winlogon|services|explorer|smss|wininit|taskhostw|dwm)\.exe$/.test(n) && !SYS.test(p) && !/^[a-z]:\\windows\\explorer\.exe$/i.test(p) && p) { why.push('nome de processo do Windows rodando de lugar errado'); score += 6; }
  if (e.listen && !OK_DIR.test(p) && e.signed !== 'Valid') { why.push('aceita conexões de fora'); score += 2; }
  if (e.conns > 15 && e.signed !== 'Valid') { why.push(`${e.conns} conexões abertas`); score += 1; }
  return { ...e, score, level: score >= 6 ? 'alto' : score >= 3 ? 'medio' : 'baixo', why };
}
async function suspiciousScan({ limit = 70 } = {}) {
  const sc = `$c=Get-NetTCPConnection -ErrorAction SilentlyContinue|Where-Object{$_.State -in 'Established','Listen'}|Group-Object OwningProcess;$o=@();foreach($g in $c){try{$p=Get-Process -Id $g.Name -ErrorAction Stop;$path=$p.Path;$s=$null;if($path){$s=Get-AuthenticodeSignature -LiteralPath $path -ErrorAction SilentlyContinue};$o+=[pscustomobject]@{pid=$p.Id;name=$p.ProcessName+'.exe';path=$path;signed=if($s){[string]$s.Status}else{''};signer=if($s -and $s.SignerCertificate){($s.SignerCertificate.Subject -replace '^.*?CN=([^,]+).*$','$1')}else{''};conns=@($g.Group|Where-Object State -eq 'Established').Count;listen=@($g.Group|Where-Object State -eq 'Listen').Count -gt 0;remote=@($g.Group|Where-Object{$_.State -eq 'Established'}|Select-Object -First 3 -ExpandProperty RemoteAddress)}}catch{}};$o|Select-Object -First ${limit}|ConvertTo-Json -Compress -Depth 3`;
  const r = await P.ps(sc, { timeout: 90000 }); let v = []; try { v = JSON.parse(r.stdout.trim() || '[]'); } catch { throw new Error('Não consegui ler os processos de rede.'); } if (!Array.isArray(v)) v = [v];
  return v.map(classify).sort((a, b) => b.score - a.score);
}
// "quem está usando a internet": conexões por programa
async function netUsers() {
  const sc = `Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue|Where-Object{$_.RemoteAddress -notmatch '^(127\\.|::1|0\\.0\\.0\\.0)'}|Group-Object OwningProcess|ForEach-Object{try{$p=Get-Process -Id $_.Name -ErrorAction Stop;[pscustomobject]@{name=$p.ProcessName;pid=$p.Id;conns=$_.Count;remote=@($_.Group|Select-Object -First 3 -ExpandProperty RemoteAddress)}}catch{}}|Sort-Object conns -Descending|Select-Object -First 40|ConvertTo-Json -Compress -Depth 3`;
  const r = await P.ps(sc, { timeout: 30000 }); let v = []; try { v = JSON.parse(r.stdout.trim() || '[]'); } catch {} return Array.isArray(v) ? v : [v];
}
async function openPorts() {
  const sc = `Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue|ForEach-Object{$n='';try{$n=(Get-Process -Id $_.OwningProcess -ErrorAction Stop).ProcessName}catch{};[pscustomobject]@{port=$_.LocalPort;addr=$_.LocalAddress;pid=$_.OwningProcess;name=$n}}|Sort-Object port|ConvertTo-Json -Compress`;
  const r = await P.ps(sc, { timeout: 30000 }); let v = []; try { v = JSON.parse(r.stdout.trim() || '[]'); } catch {} v = Array.isArray(v) ? v : [v]; const seen = new Set(); return v.filter((x) => { const k = x.port + '|' + x.name; if (seen.has(k)) return false; seen.add(k); return true; }).map((x) => ({ ...x, exposed: !/^(127\.|::1)/.test(x.addr) }));
}

// ---------- bloqueio por proximidade (celular na rede Wi-Fi)
class Proximity {
  constructor({ misses = 3 } = {}) { this.misses = misses; this.bad = 0; this.locked = false; }
  feed(reachable) { if (reachable) { this.bad = 0; if (this.locked) { this.locked = false; return 'voltou'; } return null; } this.bad++; if (this.bad >= this.misses && !this.locked) { this.locked = true; return 'bloquear'; } return null; }
}
const lockScreen = () => P.run('rundll32.exe', ['user32.dll,LockWorkStation'], { timeout: 5000 });
async function pingHost(ip) { if (!/^[0-9a-f.:]+$/i.test(ip)) return false; const r = process.platform === 'win32' ? await P.run('ping', ['-n', '1', '-w', '900', ip], { timeout: 4000 }) : await P.run('ping', ['-c', '1', '-W', '1', ip], { timeout: 4000 }); return r.code === 0 && !/inacess|unreachable|esgotado|timed out/i.test(r.stdout); }
module.exports = { PasswordVault, parseCsv, pwnedPassword, pwnedAccount, classify, suspiciousScan, netUsers, openPorts, Proximity, lockScreen, pingHost };
