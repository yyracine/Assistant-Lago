'use strict';
// Assistant Lago 1.15 — backup rápido (discos/nuvem), atualização automática de programas, transferência pelo Wi-Fi com o celular e avisos de notificações.
// Canais: x:ex:drives, x:ex:autoupd:get/set/run, x:ex:phone:start/stop/status/share, x:ex:notif:set
const fs = require('fs'); const path = require('path'); const os = require('os'); const crypto = require('crypto'); const http = require('http');
const P = require('../powershell');

const MAX_FILE = 2 * 1024 * 1024 * 1024; // 2 GB por arquivo
const SESSION_MS = 15 * 60 * 1000; // o servidor do celular desliga sozinho em 15 min
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

// ---------------- nomes de arquivo seguros
function safeName(raw) {
  let n = String(raw == null ? '' : raw); try { n = decodeURIComponent(n); } catch { /* usa como veio */ }
  n = n.split(/[\\/]/).pop() || ''; // só o nome, nunca pasta
  n = n.replace(/[\u0000-\u001f<>:"|?*]/g, '_').replace(/\.\.+/g, '.').replace(/^[\s.]+/, '').replace(/[\s.]+$/, '');
  if (RESERVED.test(n)) n = '_' + n;
  if (n.length > 150) { const e = path.extname(n).slice(0, 12); n = n.slice(0, 150 - e.length) + e; }
  return n || 'arquivo';
}
function uniqueIn(dir, name) {
  const ext = path.extname(name); const stem = name.slice(0, name.length - ext.length); let out = path.join(dir, name); let i = 1;
  while (fs.existsSync(out) || fs.existsSync(out + '.part')) out = path.join(dir, `${stem} (${i++})${ext}`);
  return out;
}

// ---------------- IP da rede local (pula adaptadores virtuais)
function lanIp() {
  const ifs = os.networkInterfaces(); const cands = [];
  for (const [name, list] of Object.entries(ifs)) for (const a of list || []) {
    if (a.family !== 'IPv4' || a.internal) continue; const virt = /vEthernet|VirtualBox|VMware|Loopback|Hyper-V|WSL|Bluetooth|Tailscale|ZeroTier/i.test(name);
    const priv = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address); cands.push({ ip: a.address, score: (priv ? 2 : 0) + (virt ? -3 : 0) + (/^192\.168\./.test(a.address) ? 1 : 0) });
  }
  cands.sort((a, b) => b.score - a.score); return cands.length ? cands[0].ip : '127.0.0.1';
}
const isLan = (addr) => { const a = String(addr || '').replace(/^::ffff:/, ''); return a === '127.0.0.1' || a === '::1' || /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(a); };

const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

function pageHtml(base, share) {
  return `<!doctype html><html lang="fr-FR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Assistant Lago — arquivos</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0a1020;color:#e8f0ff;padding:18px}h1{font-size:20px;margin:0 0 4px}p{color:#9fb3c8;margin:4px 0 14px}.c{background:#12203a;border:1px solid #1f3a66;border-radius:16px;padding:16px;margin-bottom:14px}
label.b,a.b{display:block;text-align:center;background:linear-gradient(135deg,#00e5ff,#7b4dff);color:#02111f;font-weight:700;padding:16px;border-radius:14px;text-decoration:none;font-size:17px}input[type=file]{display:none}
.f{margin-top:10px;font-size:14px;word-break:break-all}.bar{height:6px;background:#1f3a66;border-radius:3px;margin-top:4px;overflow:hidden}.bar i{display:block;height:100%;width:0;background:#00e5ff}.ok{color:#5af0c8}.er{color:#ff6b6b}</style></head><body>
<h1>📲 Assistant Lago</h1><p>Mande fotos e arquivos para o computador, sem cabo.</p>
<div class="c"><label class="b" for="f">📤 Escolher arquivos para enviar</label><input id="f" type="file" multiple><div id="l"></div></div>
${share ? `<div class="c"><b>Do computador para o celular</b><p>${esc(share.name)} (${(share.size / 1048576).toFixed(1)} MB)</p><a class="b" href="${base}/get">📥 Baixar no celular</a></div>` : ''}
<script>
const L=document.getElementById('l');document.getElementById('f').onchange=function(e){for(const f of e.target.files)send(f);e.target.value='';};
function send(f){const d=document.createElement('div');d.className='f';d.textContent=f.name;const b=document.createElement('div');b.className='bar';const i=document.createElement('i');b.append(i);d.append(b);L.prepend(d);
const x=new XMLHttpRequest();x.open('PUT','${base}/up');x.setRequestHeader('X-Name',encodeURIComponent(f.name));x.upload.onprogress=function(p){if(p.lengthComputable)i.style.width=Math.round(p.loaded/p.total*100)+'%';};
x.onload=function(){if(x.status===200){i.style.width='100%';d.classList.add('ok');d.append(' ✔ enviado');}else{d.classList.add('er');d.append(' ✖ '+(x.responseText||x.status));}};x.onerror=function(){d.classList.add('er');d.append(' ✖ falhou');};x.send(f);}
</script></body></html>`;
}

// ---------------- servidor de transferência (exportado para teste isolado)
function createTransfer({ dir, getIp = lanIp, onReceive, maxBytes = MAX_FILE, sessionMs = SESSION_MS, lanOnly = true } = {}) {
  const T = { server: null, token: '', port: 0, ip: '', dir, received: [], share: null, expiresAt: 0, active: 0, timer: null };
  const status = () => ({ on: !!T.server, url: T.server ? `http://${T.ip}:${T.port}/${T.token}` : '', dir: T.dir, expiresAt: T.expiresAt, received: T.received.slice(-50).reverse(), share: T.share ? { name: path.basename(T.share), size: (() => { try { return fs.statSync(T.share).size; } catch { return 0; } })() } : null });
  const send = (res, code, body, type = 'text/plain; charset=utf-8', extra = {}) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra }); res.end(body); };

  function handle(req, res) {
    if (lanOnly && !isLan(req.socket.remoteAddress)) return send(res, 403, 'Só a rede local.');
    let u; try { u = new URL(req.url, 'http://x'); } catch { return send(res, 400, 'Pedido inválido.'); }
    const parts = u.pathname.split('/').filter(Boolean); // [token, ação]
    if (!T.token || parts[0] !== T.token) return send(res, 404, 'Não encontrado.');
    const base = '/' + T.token; const act = parts[1] || '';
    if (parts.length > 2) return send(res, 404, 'Não encontrado.');
    if (req.method === 'GET' && !act) return send(res, 200, pageHtml(base, T.share && fs.existsSync(T.share) ? { name: path.basename(T.share), size: fs.statSync(T.share).size } : null), 'text/html; charset=utf-8');
    if (req.method === 'GET' && act === 'get') {
      if (!T.share || !fs.existsSync(T.share)) return send(res, 404, 'Nenhum arquivo para baixar.');
      const st = fs.statSync(T.share); const nm = path.basename(T.share);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Content-Disposition': `attachment; filename="${nm.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nm)}`, 'Cache-Control': 'no-store' });
      T.active++; const rs = fs.createReadStream(T.share); const done = () => { T.active = Math.max(0, T.active - 1); }; rs.on('close', done); rs.on('error', () => { try { res.destroy(); } catch {} }); res.on('close', () => rs.destroy()); rs.pipe(res); return;
    }
    if ((req.method === 'PUT' || req.method === 'POST') && act === 'up') {
      const len = +req.headers['content-length'] || 0; if (len > maxBytes) { res.setHeader('Connection', 'close'); return send(res, 413, 'Arquivo grande demais (limite de 2 GB).'); }
      const name = safeName(req.headers['x-name'] || u.searchParams.get('n') || ''); fs.mkdirSync(T.dir, { recursive: true }); const out = uniqueIn(T.dir, name); const part = out + '.part';
      let got = 0, failed = false; const ws = fs.createWriteStream(part); T.active++;
      const fail = (code, msg) => { if (failed) return; failed = true; T.active = Math.max(0, T.active - 1); try { ws.destroy(); } catch {} fs.unlink(part, () => {}); if (!res.headersSent) { res.setHeader('Connection', 'close'); send(res, code, msg); } };
      req.on('data', (d) => { got += d.length; if (got > maxBytes) { req.unpipe(ws); fail(413, 'Arquivo grande demais (limite de 2 GB).'); req.destroy(); } });
      req.on('aborted', () => fail(400, 'Envio interrompido.')); req.on('error', () => fail(400, 'Envio interrompido.')); ws.on('error', () => fail(500, 'Não consegui gravar o arquivo.'));
      ws.on('finish', () => { if (failed) return; fs.rename(part, out, (e) => { T.active = Math.max(0, T.active - 1); if (e) { fs.unlink(part, () => {}); return send(res, 500, 'Não consegui gravar o arquivo.'); } const item = { name: path.basename(out), size: got, at: Date.now(), path: out }; T.received.push(item); if (onReceive) { try { onReceive(item); } catch {} } send(res, 200, 'ok'); }); });
      req.pipe(ws); return;
    }
    return send(res, 404, 'Não encontrado.');
  }

  T.start = () => new Promise((resolve, reject) => {
    if (T.server) return resolve(status());
    T.token = crypto.randomBytes(12).toString('base64url'); T.ip = getIp(); const srv = http.createServer(handle); srv.requestTimeout = 0; srv.headersTimeout = 30000;
    srv.once('error', reject);
    srv.listen(0, '0.0.0.0', () => { T.server = srv; T.port = srv.address().port; T.expiresAt = Date.now() + sessionMs; T.timer = setInterval(() => { if (Date.now() >= T.expiresAt && !T.active) T.stop(); }, 5000); if (T.timer.unref) T.timer.unref(); resolve(status()); });
  });
  T.stop = () => { clearInterval(T.timer); T.timer = null; const s = T.server; T.server = null; T.token = ''; T.share = null; if (s) { try { s.close(); if (s.closeAllConnections) s.closeAllConnections(); } catch {} } return status(); };
  T.status = status;
  T.setShare = (p) => { if (!p || !path.isAbsolute(p) || !fs.existsSync(p) || !fs.statSync(p).isFile()) throw new Error('Escolha um arquivo (não uma pasta).'); T.share = p; return status(); };
  return T;
}

// ---------------- Windows: discos externos e nuvens
const DRIVES_PS = `$r=@(); Get-CimInstance Win32_LogicalDisk | ForEach-Object { $usb=$false; if($_.DriveType -eq 2){$usb=$true} elseif($_.DriveType -eq 3){ try{ $p=Get-Partition -DriveLetter $_.DeviceID.Substring(0,1) -ErrorAction Stop; $d=Get-Disk -Number $p.DiskNumber -ErrorAction Stop; if($d.BusType -eq 'USB'){$usb=$true} }catch{} } if($usb -and $_.Size){ $r += [pscustomobject]@{letter=$_.DeviceID; name=[string]$_.VolumeName; size=[int64]$_.Size; free=[int64]$_.FreeSpace} } }; ConvertTo-Json -InputObject @($r) -Compress`;
function cloudFolders(letters) {
  const out = []; const add = (kind, p) => { if (p && !out.some((o) => o.path.toLowerCase() === p.toLowerCase())) { try { if (fs.statSync(p).isDirectory()) out.push({ kind, path: p }); } catch {} } };
  const home = os.homedir();
  add('OneDrive', process.env.OneDriveConsumer); add('OneDrive', process.env.OneDrive); add('OneDrive', process.env.OneDriveCommercial);
  try { for (const d of fs.readdirSync(home)) if (/^OneDrive/i.test(d)) add('OneDrive', path.join(home, d)); } catch {}
  add('Google Drive', path.join(home, 'Google Drive')); add('Google Drive', path.join(home, 'My Drive')); add('Google Drive', path.join(home, 'Meu Drive'));
  for (const l of letters) for (const n of ['Meu Drive', 'My Drive']) add('Google Drive', `${l}\\${n}`);
  return out;
}

module.exports = function register(c) {
  const H = (ch, fn) => c.H('x:' + ch, async (a, e) => { try { const r = await fn(a || {}, e); return r === undefined ? { ok: true } : r; } catch (err) { return { ok: false, message: String((err && err.message) || err) }; } });
  const X = () => (c.settings.get().x || {}); const setX = (patch) => c.settings.set({ x: patch });
  const okPath = (p) => typeof p === 'string' && path.isAbsolute(p) && !/\u0000/.test(p);

  // ================= 1. backup rápido
  H('ex:drives', async () => {
    const r = await P.ps(DRIVES_PS, { timeout: 25000 }); let drives = [];
    if (r.code === 0) { try { const j = JSON.parse(String(r.stdout).trim() || '[]'); drives = (Array.isArray(j) ? j : [j]).filter((d) => d && d.letter).map((d) => ({ letter: d.letter, name: d.name || '', size: d.size, free: d.free })); } catch { /* lista vazia */ } }
    const cloud = cloudFolders(drives.map((d) => d.letter)); const ex = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
    const srcs = { fotos: c.getPath('pictures'), documentos: c.getPath('documents'), desktop: c.getPath('desktop') };
    for (const k of Object.keys(srcs)) if (!ex(srcs[k])) delete srcs[k];
    return { ok: true, drives, cloud, sources: srcs, pc: os.hostname() };
  });

  // ================= 2. atualizar programas sozinho
  const Sys = require('./sys'); let updRunning = false;
  const updCfg = () => ({ on: false, day: 0, time: '10:00', idle: true, since: 0, last: 0, result: null, ...(X().autoUpd || {}) });
  const dueAt = (cfg, now = new Date()) => { // a ocorrência (dia/hora) mais recente que já passou
    const [h, m] = String(cfg.time || '10:00').split(':').map(Number); const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 0, m || 0);
    d.setDate(d.getDate() - ((now.getDay() - (cfg.day | 0) + 7) % 7)); if (d > now) d.setDate(d.getDate() - 7); return d;
  };
  const idleOk = () => { try { return c.electron.powerMonitor.getSystemIdleTime() >= 180; } catch { return true; } };
  async function runUpdate(manual) {
    if (updRunning) return { ok: false, message: 'Já estou atualizando.' }; updRunning = true; c.toPanel('x:ex:autoupd', { running: true });
    let res;
    try {
      const before = await Sys.wingetList(); const n0 = before.length;
      if (!n0) res = { ok: true, before: 0, after: 0, updated: 0, message: 'Tudo já estava atualizado.' };
      else {
        const r = await P.run('winget', ['upgrade', '--all', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity', '--include-unknown'], { timeout: 60 * 60000 });
        if (r.spawnError) throw new Error('O winget não está instalado (vem com o Windows 11).');
        let n1 = n0; try { n1 = (await Sys.wingetList()).length; } catch {} const upd = Math.max(0, n0 - n1);
        res = { ok: true, before: n0, after: n1, updated: upd, message: upd ? `${upd} programa${upd === 1 ? '' : 's'} atualizado${upd === 1 ? '' : 's'}.` + (n1 ? ` ${n1} ficaram para depois (pedem permissão ou estão abertos).` : '') : `Não consegui atualizar os ${n0} da lista (podem estar abertos ou pedir permissão).` };
        try { if (c.stats && upd) c.stats.add('updates', upd); } catch {}
      }
    } catch (e) { res = { ok: false, message: String(e.message || e) }; }
    res.at = Date.now(); res.manual = !!manual; setX({ autoUpd: { last: res.at, result: res } }); updRunning = false;
    c.toast(`⬆️ Programas: ${res.message}`, res.ok ? 'info' : 'erro'); c.toPanel('x:ex:autoupd', { running: false, cfg: updCfg() }); return { ok: res.ok, ...res };
  }
  H('ex:autoupd:get', () => ({ ok: true, cfg: updCfg(), running: updRunning }));
  H('ex:autoupd:set', (a) => { const cur = updCfg(); const patch = {}; if (a.on != null) { patch.on = !!a.on; if (a.on && !cur.on) patch.since = Date.now(); } if (a.day != null) patch.day = Math.max(0, Math.min(6, a.day | 0)); if (a.time != null && /^\d{1,2}:\d{2}$/.test(a.time)) patch.time = a.time; if (a.idle != null) patch.idle = !!a.idle; setX({ autoUpd: patch }); return { ok: true, cfg: updCfg() }; });
  H('ex:autoupd:run', () => { runUpdate(true); return { ok: true, message: 'Atualizando em segundo plano. Aviso quando terminar.' }; });
  const updTick = () => {
    const cfg = updCfg(); if (!cfg.on || updRunning) return; const now = new Date(); const at = dueAt(cfg, now);
    if (cfg.last >= at.getTime()) return; if (at.getTime() < (cfg.since || 0)) return; // ligou depois do horário: só na próxima ocorrência
    if (now - at > 7 * 86400000) return; if (cfg.idle && !idleOk()) return; runUpdate(false);
  };
  const updIv = setInterval(updTick, 60000); if (updIv.unref) updIv.unref(); setTimeout(updTick, 45000).unref?.();

  // ================= 3. celular pelo Wi-Fi
  const recvDir = () => path.join(c.getPath('downloads'), 'Do celular');
  let T = null;
  const tr = () => (T || (T = createTransfer({ dir: recvDir(), onReceive: (it) => { c.toast(`📥 Recebi do celular: ${it.name}`); c.toPanel('x:ex:phone', T.status()); } })));
  H('ex:phone:start', async () => { const t = tr(); t.dir = recvDir(); const s = await t.start(); c.toPanel('x:ex:phone', s); return { ok: true, ...s }; });
  H('ex:phone:stop', () => { const s = T ? T.stop() : { on: false, received: [] }; c.toPanel('x:ex:phone', s); return { ok: true, ...s }; });
  H('ex:phone:status', () => ({ ok: true, ...(T ? T.status() : { on: false, url: '', dir: recvDir(), received: [], share: null }) }));
  H('ex:phone:share', ({ path: p }) => { if (!okPath(p)) throw new Error('Caminho inválido.'); if (!T || !T.server) throw new Error('Ligue o recebimento primeiro.'); const s = T.setShare(p); c.toPanel('x:ex:phone', s); return { ok: true, ...s }; });

  // ================= notificações do celular no PC (toast)
  const M = require('./misc'); const seen = new Set(); let seeded = false; let nIv = null; let nBusy = false;
  const notifCfg = () => ({ on: false, ...(X().notifToast || {}) });
  async function notifTick() {
    if (nBusy || !notifCfg().on || !c.phone || (X().notifs && X().notifs.on)) return; // se o aviso antigo (alerta) estiver ligado, não duplica
    nBusy = true;
    try {
      const r = await c.phone.adb(['shell', 'dumpsys', 'notification', '--noredact'], { timeout: 12000 }); if (r.missing || r.code !== 0) return;
      const first = !seeded; seeded = true;
      for (const it of M.parseNotifications(r.stdout)) {
        const key = String(it.id || crypto.createHash('sha1').update([it.pkg, it.title, it.text, it.when].join('|')).digest('hex')); if (seen.has(key)) continue; seen.add(key); if (seen.size > 800) seen.delete(seen.values().next().value);
        if (first) continue; if (it.when && it.when < Date.now() - 180000) continue; // só as novas
        c.toast(`📱 ${M.APP_NAMES[it.pkg] || 'Celular'}: ${(it.title ? it.title + ' — ' : '') + (it.text || '')}`.slice(0, 220));
      }
    } catch { /* sem celular */ } finally { nBusy = false; }
  }
  function notifSetup() { clearInterval(nIv); nIv = null; seeded = false; if (notifCfg().on) { nIv = setInterval(notifTick, 30000); if (nIv.unref) nIv.unref(); } }
  H('ex:notif:get', () => ({ ok: true, on: notifCfg().on, legacy: !!(X().notifs && X().notifs.on) }));
  H('ex:notif:set', ({ on }) => { setX({ notifToast: { on: !!on } }); notifSetup(); return { ok: true }; });
  notifSetup();
};
module.exports.createTransfer = createTransfer; module.exports.safeName = safeName;
