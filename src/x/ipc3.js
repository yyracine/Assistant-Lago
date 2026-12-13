'use strict';
// Assistant Lago 1.14 — abas novas: Internet (testar e escolher DNS, ping) e Programas (instalar pelo winget).
const dns = require('dns').promises;
const P = require('../powershell');
const CATALOG = require('./catalogo');

// ---------- DNS
const DNS_LIST = [
  { id: 'cloudflare', name: 'Cloudflare', ips: ['1.1.1.1', '1.0.0.1'], note: 'Rápido e focado em privacidade.' },
  { id: 'google', name: 'Google', ips: ['8.8.8.8', '8.8.4.4'], note: 'Muito estável no mundo todo.' },
  { id: 'quad9', name: 'Quad9', ips: ['9.9.9.9', '149.112.112.112'], note: 'Bloqueia sites de golpe e vírus.' },
  { id: 'opendns', name: 'OpenDNS (Cisco)', ips: ['208.67.222.222', '208.67.220.220'], note: 'Clássico e confiável.' },
  { id: 'adguard', name: 'AdGuard', ips: ['94.140.14.14', '94.140.15.15'], note: 'Bloqueia anúncios e rastreadores em todos os programas.' },
  { id: 'controld', name: 'Control D', ips: ['76.76.2.0', '76.76.10.0'], note: 'Sem filtro, rápido.' },
  { id: 'cf-familia', name: 'Cloudflare Família', ips: ['1.1.1.3', '1.0.0.3'], note: 'Bloqueia vírus e conteúdo adulto (bom para crianças).' },
  { id: 'adguard-familia', name: 'AdGuard Família', ips: ['94.140.14.15', '94.140.15.16'], note: 'Anúncios + conteúdo adulto bloqueados, busca segura.' },
  { id: 'cleanbrowsing', name: 'CleanBrowsing Família', ips: ['185.228.168.168', '185.228.169.168'], note: 'Filtro familiar.' },
  { id: 'level3', name: 'Level3 / Lumen', ips: ['4.2.2.1', '4.2.2.2'], note: 'Backbone grande, às vezes o mais rápido no Brasil.' },
];
const DOMAINS = ['google.com', 'youtube.com', 'whatsapp.net', 'instagram.com', 'netflix.com', 'globo.com', 'mercadolivre.com.br', 'amazon.com.br', 'microsoft.com', 'steampowered.com'];
const timeoutP = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), ms));
async function timeResolve(server, host) {
  const t0 = process.hrtime.bigint();
  try { if (server) { const r = new dns.Resolver({ timeout: 2000, tries: 1 }); r.setServers([server]); await Promise.race([r.resolve4(host), timeoutP(2500)]); } else await Promise.race([dns.lookup(host), timeoutP(2500)]); return Number(process.hrtime.bigint() - t0) / 1e6; }
  catch { return null; }
}
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
// Mede cada DNS: primeira consulta (sem cache no servidor) e a média de consultas repetidas. Nota menor = melhor.
async function benchOne(server) {
  const first = [], again = []; let fail = 0;
  for (const d of DOMAINS) { const a = await timeResolve(server, d); if (a == null) fail++; else first.push(a); const b = await timeResolve(server, d); if (b != null) again.push(b); }
  const f = median(first), g = median(again); const ok = first.length >= DOMAINS.length / 2;
  return { ok, first: f == null ? null : Math.round(f), cached: g == null ? null : Math.round(g), fail, score: ok ? Math.round((f || 0) * 0.6 + (g || 0) * 0.4 + fail * 150) : 99999 };
}
async function currentDns() {
  const r = await P.ps("Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object { $c = Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue; $g = (Get-NetIPConfiguration -InterfaceIndex $_.ifIndex -ErrorAction SilentlyContinue).IPv4DefaultGateway; [pscustomobject]@{ alias = $_.Name; desc = $_.InterfaceDescription; dns = @($c.ServerAddresses); gw = [bool]$g } } | ConvertTo-Json -Compress", { timeout: 20000 });
  let j = []; try { j = JSON.parse(r.stdout || '[]'); } catch {} if (!Array.isArray(j)) j = [j];
  return j.filter((x) => x && x.alias).map((x) => ({ alias: String(x.alias), desc: String(x.desc || ''), dns: (Array.isArray(x.dns) ? x.dns : [x.dns]).filter(Boolean), internet: !!x.gw }));
}
const safeAlias = (a) => { const s = String(a || ''); if (!s || /["%&|<>^\r\n]/.test(s)) throw new Error('Nome de conexão inválido.'); return s; };
const safeIp = (ip) => { if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(String(ip))) throw new Error('IP de DNS inválido: ' + ip); return ip; };
async function applyDns({ ips, auto }) {
  const ads = (await currentDns()).filter((a) => a.internet); if (!ads.length) throw new Error('Não achei nenhuma conexão com internet ativa.');
  const lines = [];
  for (const a of ads) {
    const n = safeAlias(a.alias);
    if (auto) lines.push(`netsh interface ipv4 set dnsservers name="${n}" source=dhcp`);
    else { const [p, s] = ips.map(safeIp); lines.push(`netsh interface ipv4 set dnsservers name="${n}" static ${p} primary validate=no`); if (s) lines.push(`netsh interface ipv4 add dnsservers name="${n}" ${s} index=2 validate=no`); }
  }
  lines.push('ipconfig /flushdns');
  const x = await P.runAdmin(lines, { timeout: 120000 });
  if (x.cancelled) return { ok: false, message: 'Você cancelou o pedido de permissão do Windows.' };
  const now = await currentDns(); const want = auto ? null : ips[0]; const okAll = auto ? true : now.filter((a) => a.internet).every((a) => a.dns[0] === want);
  return { ok: okAll, message: okAll ? (auto ? 'Voltei o DNS para o automático do provedor.' : `DNS trocado para ${ips.join(' e ')} em ${ads.map((a) => a.alias).join(', ')}.`) : 'O Windows não confirmou a troca em todas as conexões. Tente de novo.', now };
}
async function pingMs(host, n = 10) {
  const r = await P.run('ping', ['-n', String(n), '-w', '1500', host], { timeout: n * 2000 + 4000 });
  const t = [...String(r.stdout).matchAll(/(?:tempo|time)[=<]\s*([\d.,]+)\s*ms/gi)].map((m) => parseFloat(m[1].replace(',', '.')));
  const avg = t.length ? t.reduce((a, b) => a + b, 0) / t.length : null; const jit = t.length > 1 ? t.slice(1).reduce((a, v, i) => a + Math.abs(v - t[i]), 0) / (t.length - 1) : null;
  return { host, ok: t.length > 0, ms: avg == null ? null : Math.round(avg), jitter: jit == null ? null : Math.round(jit), lost: n - t.length, sent: n };
}

// ---------- winget
function cols(txt) {
  const lines = String(txt).split(/\r\n|\n|\r/).filter((l) => !/^\s*[-\\|/]\s*$/.test(l) && !/[█▒]/.test(l)); // tira o giro e a barra de progresso do winget
  const di = lines.findIndex((l) => /^-{5,}\s*$/.test(l.trim())); if (di < 1) return { head: [], rows: [] };
  const head = lines[di - 1]; const pos = []; const re = /\S+/g; let m; while ((m = re.exec(head))) pos.push(m.index);
  const rows = lines.slice(di + 1).filter((l) => l.trim()).map((l) => pos.map((p, i) => l.slice(p, pos[i + 1] === undefined ? undefined : pos[i + 1]).trim()));
  return { head: pos, rows };
}
function parseSearch(txt) { const { rows } = cols(txt); return rows.filter((r) => r[1] && !/\s/.test(r[1]) && /\./.test(r[1])).map((r) => ({ name: r[0], id: r[1], version: r[2] || '', source: r[r.length - 1] || '' })).slice(0, 60); }
let installedCache = null, installedAt = 0;
async function installedIds(force) {
  if (!force && installedCache && Date.now() - installedAt < 5 * 60000) return installedCache;
  const r = await P.run('winget', ['list', '--accept-source-agreements', '--disable-interactivity'], { timeout: 120000 });
  if (r.spawnError) throw new Error('O winget não está instalado (vem com o Windows 11 e o 10 atualizado — instale o “Instalador de Aplicativo” na Microsoft Store).');
  const ids = new Set(); for (const row of cols(r.stdout).rows) if (row[1]) ids.add(row[1].toLowerCase());
  installedCache = ids; installedAt = Date.now(); return ids;
}
// roda o winget lendo a saída aos poucos para mostrar a barra: baixando (com %) e depois instalando
const { spawn } = require('child_process');
const UNIT = { KB: 1 / 1024, MB: 1, GB: 1024 };
function wingetLive(args, onProgress, timeout = 40 * 60000) {
  return new Promise((resolve) => {
    let out = '', err = '', last = -1, phase = 'baixando', done = false; let p;
    try { p = spawn('winget', args, { windowsHide: true }); } catch (e) { return resolve({ code: -1, stdout: '', stderr: String(e.message || e), spawnError: true }); }
    const t = setTimeout(() => { try { p.kill(); } catch {} }, timeout);
    const feed = (chunk) => { const txt = String(chunk); out += txt;
      for (const l of txt.split(/\r\n|\n|\r/)) {
        let pct = null; const m = l.match(/([\d.,]+)\s*(KB|MB|GB)\s*\/\s*([\d.,]+)\s*(KB|MB|GB)/i);
        if (m) { const a = parseFloat(m[1].replace(',', '.')) * UNIT[m[2].toUpperCase()], b = parseFloat(m[3].replace(',', '.')) * UNIT[m[4].toUpperCase()]; if (b > 0) pct = Math.min(100, Math.round((a / b) * 100)); }
        else { const q = l.match(/(\d{1,3})\s*%/); if (q && /[█▒]/.test(l)) pct = Math.min(100, +q[1]); }
        if (/(Iniciando|Starting) (a instala|package install)|Instalando|Installing/i.test(l) && phase !== 'instalando') { phase = 'instalando'; onProgress({ phase, pct: null, text: 'Instalando…' }); }
        else if (pct != null && phase === 'baixando' && pct !== last) { last = pct; onProgress({ phase, pct, text: `Baixando… ${pct}%` }); }
      } };
    p.stdout.on('data', feed); p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => { if (done) return; done = true; clearTimeout(t); resolve({ code: -1, stdout: out, stderr: String(e.message || e), spawnError: true }); });
    p.on('close', (code) => { if (done) return; done = true; clearTimeout(t); resolve({ code, stdout: out, stderr: err }); });
  });
}
const safeId = (id) => { if (!/^[\w.\-+]+$/.test(String(id || ''))) throw new Error('ID de programa inválido.'); return id; };

module.exports = function register(c) {
  const H = (ch, fn) => c.H('x:' + ch, async (a, e) => { try { const r = await fn(a || {}, e); return r === undefined ? { ok: true } : r; } catch (err) { return { ok: false, message: String((err && err.message) || err) }; } });
  H('net:dnsList', async () => ({ ok: true, list: DNS_LIST, current: await currentDns() }));
  H('net:dnsBench', async () => {
    const out = [];
    let curIp = null; try { const a = (await currentDns()).find((x) => x.internet && x.dns.length); curIp = a ? a.dns.find((ip) => /^\d+\.\d+\.\d+\.\d+$/.test(ip)) || null : null; } catch {}
    const prov = await benchOne(curIp); out.push({ id: 'atual', name: 'O seu DNS atual' + (curIp ? ` (${curIp})` : ''), ips: [], note: 'O que o PC usa agora (provedor ou o que você escolheu).', ...prov }); // mede o servidor de verdade, sem o cache do Windows
    for (const d of DNS_LIST) { c.toPanel('x:netProgress', { text: `Testando ${d.name}…`, i: out.length, n: DNS_LIST.length + 1 }); out.push({ ...d, ...(await benchOne(d.ips[0])) }); }
    const ranked = out.slice().sort((a, b) => a.score - b.score); return { ok: true, list: ranked, best: ranked.find((x) => x.id !== 'atual' && x.ok) };
  });
  H('net:dnsApply', async ({ id, ips, auto }) => { const d = DNS_LIST.find((x) => x.id === id); const use = d ? d.ips : Array.isArray(ips) ? ips.slice(0, 2) : []; if (!auto && !use.length) throw new Error('Escolha um DNS.'); return applyDns({ ips: use, auto: !!auto }); });
  H('net:flush', async () => { const r = await P.run('ipconfig', ['/flushdns'], { timeout: 20000 }); return { ok: r.code === 0, message: r.code === 0 ? 'Cache de DNS limpo.' : 'Não consegui limpar o cache de DNS.' }; });
  H('net:ping', async ({ host }) => { const h = String(host || '1.1.1.1').trim(); if (!/^[\w.\-]{2,100}$/.test(h)) throw new Error('Endereço inválido.'); return { ok: true, ...(await pingMs(h, 10)) }; });
  H('net:pingGames', async () => { const hosts = [['Cloudflare', '1.1.1.1'], ['Google', '8.8.8.8'], ['Servidores no Brasil (AWS São Paulo)', 'dynamodb.sa-east-1.amazonaws.com'], ['Steam', 'store.steampowered.com']]; const out = []; for (const [n, h] of hosts) out.push({ name: n, ...(await pingMs(h, 6)) }); return { ok: true, list: out }; });

  H('apps:catalog', async () => ({ ok: true, cats: CATALOG.cats, items: CATALOG.items }));
  H('apps:installed', async ({ force }) => ({ ok: true, ids: [...(await installedIds(!!force))] }));
  H('apps:search', async ({ q }) => {
    const s = String(q || '').trim(); if (s.length < 2) return { ok: true, items: [] }; if (/["&|<>^%]/.test(s)) throw new Error('Busca inválida.');
    const r = await P.run('winget', ['search', s, '--accept-source-agreements', '--disable-interactivity', '--source', 'winget'], { timeout: 60000 });
    if (r.spawnError) throw new Error('O winget não está instalado neste Windows.');
    const low = s.toLowerCase(); const rank = (it) => (it.name.toLowerCase() === low ? 0 : it.name.toLowerCase().startsWith(low) ? 1 : it.name.toLowerCase().includes(low) ? 2 : it.id.toLowerCase().includes(low) ? 3 : 4);
    return { ok: true, items: parseSearch(r.stdout).sort((a, b) => rank(a) - rank(b)) };
  });
  const busy = new Set();
  H('apps:install', async ({ id, name }) => {
    safeId(id); if (busy.has(id)) return { ok: false, message: 'Já estou instalando esse.' }; busy.add(id);
    c.toPanel('x:appProgress', { id, state: 'run', text: `Baixando e instalando ${name || id}…` });
    try {
      const r = await wingetLive(['install', '--id', id, '--exact', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity', '--source', 'winget'], (p) => c.toPanel('x:appProgress', { id, state: 'run', ...p }));
      const out = String(r.stdout || '') + String(r.stderr || ''); const already = /já está instalado|already installed|No available upgrade|nenhuma atualiza/i.test(out);
      const ok = r.code === 0 || already; if (ok && installedCache) installedCache.add(String(id).toLowerCase());
      const msg = ok ? (already ? `${name || id} já estava instalado.` : `${name || id} instalado!`) : /No package found|Nenhum pacote/i.test(out) ? `Não achei ${id} no catálogo do winget.` : /cancel/i.test(out) ? 'Instalação cancelada.' : `O winget não conseguiu instalar ${name || id} (código ${r.code}).`;
      c.toPanel('x:appProgress', { id, state: ok ? 'done' : 'error', text: msg }); return { ok, message: msg };
    } finally { busy.delete(id); }
  });
};
