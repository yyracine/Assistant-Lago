'use strict';
// Servidor local (Wi‑Fi) para trocar arquivos com iPhone/Android via QR Code. Só roda enquanto você deixar ligado.
const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os'); const crypto = require('crypto');

function lanIp() {
  const c = []; for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) c.push(a.address);
  return c.find((x) => x.startsWith('192.168.')) || c.find((x) => x.startsWith('10.')) || c[0] || '127.0.0.1';
}
const PAGE = String.raw`<!doctype html><html lang="fr-FR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assistant Lago - Transferência</title><style>
:root{color-scheme:dark}body{margin:0;font-family:system-ui,sans-serif;background:#070b16;color:#e8f6ff}
header{padding:20px;text-align:center;background:linear-gradient(135deg,#06324a,#0a1a2e);border-bottom:1px solid #00e5ff55}
h1{margin:0;font-size:22px;color:#00e5ff;letter-spacing:1px}p.s{margin:4px 0 0;color:#8fb8c9;font-size:13px}
main{padding:16px;max-width:560px;margin:auto}.card{background:#0e1830;border:1px solid #1d3b5c;border-radius:16px;padding:16px;margin-bottom:16px}
h2{margin:0 0 10px;font-size:16px;color:#39ff88}button,label.b{display:block;width:100%;box-sizing:border-box;text-align:center;padding:14px;border-radius:12px;border:0;background:#00e5ff;color:#001018;font-weight:700;font-size:16px}
input[type=file]{display:none}.bar{height:8px;background:#162a47;border-radius:8px;overflow:hidden;margin-top:10px}.bar i{display:block;height:100%;width:0;background:#39ff88;transition:width .2s}
a.f{display:flex;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid #1d3b5c;color:#e8f6ff;text-decoration:none;font-size:14px}a.f span{color:#8fb8c9}
textarea{width:100%;box-sizing:border-box;border-radius:10px;border:1px solid #1d3b5c;background:#070b16;color:#e8f6ff;padding:10px;min-height:70px;margin-bottom:8px}
#ctl .g{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}#ctl button{padding:12px 4px;font-size:14px}footer{text-align:center;color:#5d7f93;font-size:12px;padding:20px}.log{font-size:13px;color:#8fb8c9;margin-top:8px;white-space:pre-line}</style></head><body>
<header><h1>ZEUS • TRANSFERÊNCIA</h1><p class="s">Envie fotos, vídeos e arquivos para o computador</p></header><main>
<div class="card"><h2>Enviar para o computador</h2><label class="b" for="f">Escolher fotos, vídeos ou arquivos</label><input id="f" type="file" multiple>
<div class="bar"><i id="pb"></i></div><div class="log" id="lg"></div></div>
<div class="card"><h2>Baixar do computador</h2><div id="ls">Carregando…</div></div>
<div class="card"><h2>Enviar texto ao computador</h2><textarea id="tx" placeholder="Cole um link ou texto"></textarea><button id="st">Enviar texto</button></div>
<div class="card" id="ctl" style="display:none"><h2>Controle remoto do PC</h2><div class="g">
<button data-a="vol_down">🔉 −</button><button data-a="vol_up">🔊 +</button><button data-a="mute">🔇 Mudo</button><button data-a="prev">⏮</button><button data-a="play">⏯</button><button data-a="next">⏭</button>
<button data-a="lock">🔒 Bloquear</button><button data-a="boost">🚀 Boost</button><button data-a="pomo">🍅 Pomodoro</button><button data-a="sleep" data-c="1">😴 Suspender</button><button data-a="shutdown" data-c="1">⏻ Desligar</button><button data-a="abort">✖ Cancelar</button></div>
<div id="apps" class="g" style="margin-top:8px"></div><div class="log" id="cl"></div></div>
</main><footer>Criado por Xerife Tech</footer><script>
const T=new URLSearchParams(location.search).get('t');const lg=document.getElementById('lg'),pb=document.getElementById('pb');
function up(files,i){if(i>=files.length){lg.textContent+='\nConcluído ✔';load();return}const f=files[i];const x=new XMLHttpRequest();
x.open('PUT','/up/'+encodeURIComponent(f.name)+'?t='+T);x.upload.onprogress=e=>{if(e.lengthComputable)pb.style.width=(100*e.loaded/e.total)+'%'};
x.onload=()=>{lg.textContent+='\n'+(x.status==200?'✔ ':'✖ ')+f.name;pb.style.width='0';up(files,i+1)};x.onerror=()=>{lg.textContent+='\n✖ '+f.name;up(files,i+1)};x.send(f)}
document.getElementById('f').onchange=e=>{lg.textContent='Enviando '+e.target.files.length+' arquivo(s)…';up([...e.target.files],0)};
function load(){fetch('/api/list?t='+T).then(r=>r.json()).then(l=>{const el=document.getElementById('ls');el.innerHTML=l.length?'':'Nenhum arquivo compartilhado. Coloque arquivos na pasta de compartilhamento do Assistant Lago.';
l.forEach(f=>{const a=document.createElement('a');a.className='f';a.href='/dl/'+encodeURIComponent(f.name)+'?t='+T;a.innerHTML='<b></b><span></span>';a.firstChild.textContent=f.name;a.lastChild.textContent=(f.size/1048576).toFixed(1)+' MB';el.appendChild(a)})})}
document.getElementById('st').onclick=()=>{const v=document.getElementById('tx').value.trim();if(!v)return;fetch('/api/text?t='+T,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:v})}).then(()=>{document.getElementById('tx').value='';lg.textContent='Texto enviado ✔'})};load();

function ctl(a,arg){fetch('/api/ctl?t='+T,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({act:a,arg:arg})}).then(r=>r.json()).then(r=>{document.getElementById('cl').textContent=r.message||r.error||''}).catch(()=>{document.getElementById('cl').textContent='Sem resposta do PC.'})}
fetch('/api/ctl/info?t='+T).then(r=>r.ok?r.json():null).then(i=>{if(!i)return;document.getElementById('ctl').style.display='block';const ap=document.getElementById('apps');(i.apps||[]).forEach(n=>{const b=document.createElement('button');b.textContent='▶ '+n;b.onclick=()=>ctl('app',n);ap.appendChild(b)});document.querySelectorAll('#ctl button[data-a]').forEach(b=>{b.onclick=()=>{if(b.dataset.c&&!confirm('Tem certeza?'))return;ctl(b.dataset.a)}})}).catch(()=>{});
</script></body></html>`;

function safeName(n) { let b = path.basename(String(n || '').replace(/[\\/]+/g, '/')).replace(/[<>:"|?*\x00-\x1f]/g, '_').trim().slice(0, 180); return b && b !== '.' && b !== '..' ? b : 'arquivo'; }
function uniquePath(dir, name) {
  let p = path.join(dir, name); if (!fs.existsSync(p)) return p; const ext = path.extname(name), base = path.basename(name, ext);
  for (let i = 1; i < 10000; i++) { p = path.join(dir, `${base} (${i})${ext}`); if (!fs.existsSync(p)) return p; } return path.join(dir, Date.now() + name);
}
function startTransfer({ shareDir, receiveDir, onEvent = () => {}, control = () => null, port = 0, idleMs = 60 * 60 * 1000, host = '0.0.0.0' }) {
  fs.mkdirSync(shareDir, { recursive: true }); fs.mkdirSync(receiveDir, { recursive: true });
  const token = crypto.randomBytes(6).toString('hex'); let idle;
  const bump = () => { clearTimeout(idle); idle = setTimeout(() => api.stop(), idleMs); };
  const okTok = (u) => { const t = u.searchParams.get('t') || ''; return t.length === token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token)); };
  const server = http.createServer((req, res) => {
    bump(); const u = new URL(req.url, 'http://x');
    const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type + (type.startsWith('text') || type === 'application/json' ? '; charset=utf-8' : ''), 'cache-control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    if (u.pathname === '/' || u.pathname === '/m' || u.pathname === '/m/') return okTok(u) ? send(200, PAGE, 'text/html') : send(403, 'Link inválido. Escaneie o QR Code novamente.', 'text/plain');
    if (!okTok(u)) return send(403, { error: 'forbidden' });
    if (req.method === 'GET' && u.pathname === '/api/list') {
      try { return send(200, fs.readdirSync(shareDir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => ({ name: e.name, size: fs.statSync(path.join(shareDir, e.name)).size }))); } catch { return send(200, []); }
    }
    if (req.method === 'GET' && u.pathname.startsWith('/dl/')) {
      const name = safeName(decodeURIComponent(u.pathname.slice(4))); const p = path.join(shareDir, name);
      if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return send(404, { error: 'not found' });
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(p).size, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });
      onEvent({ type: 'download', name }); return fs.createReadStream(p).pipe(res);
    }
    if (req.method === 'PUT' && u.pathname.startsWith('/up/')) {
      const name = safeName(decodeURIComponent(u.pathname.slice(4))); const dest = uniquePath(receiveDir, name); const out = fs.createWriteStream(dest);
      req.pipe(out); out.on('finish', () => { onEvent({ type: 'upload', name: path.basename(dest), path: dest }); send(200, { ok: true }); }); out.on('error', () => send(500, { error: 'write' })); req.on('aborted', () => { out.destroy(); fs.unlink(dest, () => {}); }); return;
    }
    if (req.method === 'POST' && u.pathname === '/api/text') {
      let b = ''; req.on('data', (d) => { b += d; if (b.length > 100000) req.destroy(); }); req.on('end', () => { try { const t = String(JSON.parse(b).text || '').slice(0, 20000); onEvent({ type: 'text', text: t }); send(200, { ok: true }); } catch { send(400, { error: 'bad' }); } }); return;
    }
    if (u.pathname === '/api/ctl/info') { const c = control(); return c ? send(200, c.info()) : send(404, { error: 'off' }); }
    if (req.method === 'POST' && u.pathname === '/api/ctl') {
      const c = control(); if (!c) return send(403, { error: 'O controle remoto está desligado no Assistant Lago (Manutenção → Celular+).' });
      let b = ''; req.on('data', (d) => { b += d; if (b.length > 2000) req.destroy(); }); req.on('end', async () => { try { const j = JSON.parse(b); const msg = await c.run(String(j.act || ''), j.arg == null ? '' : String(j.arg).slice(0, 80)); onEvent({ type: 'control', act: j.act }); send(200, { ok: true, message: msg }); } catch (e) { send(400, { error: String(e.message || e) }); } }); return;
    }
    send(404, { error: 'not found' });
  });
  const api = {
    server, token, shareDir, receiveDir, port: null, ip: lanIp(), url: null,
    listen() { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { api.port = server.address().port; api.url = `http://${api.ip}:${api.port}/m/?t=${token}`; bump(); resolve(api); }); }); },
    stop() { clearTimeout(idle); try { server.close(); server.closeAllConnections?.(); } catch {} onEvent({ type: 'stopped' }); },
  };
  return api;
}
module.exports = { startTransfer, safeName, lanIp };
