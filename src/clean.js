'use strict';
// Limpezas recorrentes e seguras: só esvazia o CONTEÚDO de pastas de cache/temporários conhecidas.
const fs = require('fs'); const fsp = fs.promises; const path = require('path');
const { ps, runAdmin, isWin } = require('./powershell');
const { formatBytes } = require('./text');
const hunt = require('./cachehunt');

const LABELS = {
  temp: 'Arquivos temporários', cache: 'Cache do Windows e de jogos (DirectX/NVIDIA/AMD)', miniaturas: 'Cache de miniaturas e ícones',
  navegadores: 'Cache dos navegadores (Chrome, Edge, Brave, Firefox)', lixeira: 'Lixeira', dns: 'Cache de DNS', rede: 'Cache de rede (ARP/NetBIOS)',
  ip: 'Redefinir IP (liberar e renovar)', editores_video: 'Cache de editores de vídeo', editores_imagem: 'Cache de editores de imagem', fatiadores3d: 'Cache de fatiadores e 3D', personalizadas: 'Pastas de cache que você adicionou', rede_profunda: 'Redefinir pilha de rede (Winsock/TCP-IP, exige reiniciar)',
};
const DEFAULT_ITEMS = ['temp', 'cache', 'miniaturas', 'navegadores', 'lixeira', 'dns'];
const HEAVY = ['editores_video', 'editores_imagem', 'fatiadores3d', 'personalizadas'];
async function runningSet() { if (!isWin) return new Set(); try { const r = await require('./powershell').run('tasklist', ['/fo', 'csv', '/nh'], { timeout: 8000 }); return new Set(r.stdout.split('\n').map((l) => (l.split('","')[0] || '').replace(/"/g, '').trim().toLowerCase()).filter(Boolean)); } catch { return new Set(); } }

async function chromiumProfiles(base) {
  try { const e = await fsp.readdir(base, { withFileTypes: true }); return e.filter((d) => d.isDirectory() && (d.name === 'Default' || /^Profile \d+$/.test(d.name))).map((d) => path.join(base, d.name)); } catch { return []; }
}
async function firefoxProfiles(base) {
  try { const e = await fsp.readdir(base, { withFileTypes: true }); return e.filter((d) => d.isDirectory()).map((d) => path.join(base, d.name, 'cache2')); } catch { return []; }
}
async function buildTargets(env = process.env) {
  const L = env.LOCALAPPDATA || '', S = env.SystemRoot || 'C:\\Windows', P = env.ProgramData || 'C:\\ProgramData';
  const j = (...a) => path.join(...a);
  const t = {};
  t.temp = { dirs: [...new Set([env.TEMP, env.TMP, j(S, 'Temp')].filter(Boolean))] };
  t.cache = { dirs: [j(L, 'Microsoft', 'Windows', 'INetCache'), j(L, 'D3DSCache'), j(L, 'NVIDIA', 'DXCache'), j(L, 'NVIDIA', 'GLCache'), j(L, 'AMD', 'DxCache'), j(L, 'CrashDumps'), j(L, 'Microsoft', 'Windows', 'WER'), j(P, 'Microsoft', 'Windows', 'WER', 'ReportQueue')].filter((d) => L || !d.startsWith(j('', ''))) };
  t.miniaturas = { dirs: [j(L, 'Microsoft', 'Windows', 'Explorer')], filePattern: /^(thumbcache|iconcache)_.*\.db$/i, noRecurse: true };
  const bases = [j(L, 'Google', 'Chrome', 'User Data'), j(L, 'Microsoft', 'Edge', 'User Data'), j(L, 'BraveSoftware', 'Brave-Browser', 'User Data')];
  const dirs = [];
  for (const b of bases) for (const p of await chromiumProfiles(b)) for (const c of ['Cache', 'Code Cache', 'GPUCache', j('Service Worker', 'CacheStorage')]) dirs.push(j(p, c));
  dirs.push(...(await firefoxProfiles(j(L, 'Mozilla', 'Firefox', 'Profiles'))));
  t.navegadores = { dirs };
  return t;
}

async function sweep(dir, o, acc) {
  let ents; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) {
        if (o.noRecurse) continue;
        await sweep(p, o, acc);
        if (!o.dryRun) { try { await fsp.rmdir(p); } catch {} }
      } else {
        if (o.filePattern && !o.filePattern.test(e.name)) continue;
        const st = await fsp.lstat(p);
        if (!o.dryRun) await fsp.unlink(p);
        acc.bytes += st.size; acc.files++;
      }
    } catch { acc.skipped++; }
  }
}
async function cleanTarget(def, { dryRun = false } = {}) {
  const acc = { bytes: 0, files: 0, skipped: 0 };
  for (const d of def.dirs) if (d) await sweep(d, { filePattern: def.filePattern, noRecurse: def.noRecurse, dryRun }, acc);
  return acc;
}

function netLines(items) {
  const l = [];
  if (items.includes('dns')) l.push('ipconfig /flushdns');
  if (items.includes('rede')) l.push('arp -d *', 'nbtstat -R', 'nbtstat -RR', 'ipconfig /flushdns');
  if (items.includes('ip')) l.push('ipconfig /release', 'ipconfig /renew', 'ipconfig /flushdns');
  if (items.includes('rede_profunda')) l.push('netsh winsock reset', 'netsh int ip reset', 'ipconfig /flushdns');
  return [...new Set(l)];
}

// Analisa (sem apagar) para a tela de limpeza.
async function analyze(env = process.env, { custom = [], running } = {}) {
  const t = await buildTargets(env); const out = [];
  for (const k of ['temp', 'cache', 'miniaturas', 'navegadores']) { const r = await cleanTarget(t[k], { dryRun: true }); out.push({ id: k, label: LABELS[k], bytes: r.bytes, files: r.files }); }
  out.push({ id: 'lixeira', label: LABELS.lixeira, bytes: null, files: null });
  const hv = await hunt.heavyTargets({ env, running: running || (await runningSet()), custom });
  for (const k of HEAVY) { const h = hv[k]; if (!h || (!h.found && k !== 'personalizadas')) continue; const r = h.dirs.length ? await cleanTarget({ dirs: h.dirs }, { dryRun: true }) : { bytes: 0, files: 0 }; out.push({ id: k, label: h.label || LABELS[k], bytes: r.bytes, files: r.files, heavy: true, dirs: h.found, skipped: h.skipped }); }
  for (const k of ['dns', 'rede', 'ip', 'rede_profunda']) out.push({ id: k, label: LABELS[k], bytes: null, files: null, admin: true });
  return out;
}

// Executa a limpeza. onProgress(texto) é opcional.
async function runClean(items, { env = process.env, onProgress = () => {}, admin = runAdmin, shellPs = ps, custom = [], running } = {}) {
  const want = [...new Set((items && items.length ? items : DEFAULT_ITEMS).map(String))];
  if (want.includes('tudo')) want.splice(want.indexOf('tudo'), 1, ...DEFAULT_ITEMS);
  const targets = await buildTargets(env); const res = { bytes: 0, files: 0, skipped: 0, done: [], notes: [] };
  for (const k of ['temp', 'cache', 'miniaturas', 'navegadores']) {
    if (!want.includes(k)) continue;
    onProgress(`Limpando: ${LABELS[k]}…`);
    const r = await cleanTarget(targets[k]); res.bytes += r.bytes; res.files += r.files; res.skipped += r.skipped; res.done.push(k);
  }
  if (want.some((k) => HEAVY.includes(k))) {
    const hv = await hunt.heavyTargets({ env, running: running || (await runningSet()), custom });
    for (const k of HEAVY) {
      if (!want.includes(k) || !hv[k]) continue; onProgress(`Limpando: ${LABELS[k]}…`);
      if (hv[k].skipped.length) res.notes.push(`${LABELS[k]}: feche ${hv[k].skipped.join(', ')} para limpar.`);
      const r = await cleanTarget({ dirs: hv[k].dirs }); res.bytes += r.bytes; res.files += r.files; res.skipped += r.skipped; if (hv[k].dirs.length) res.done.push(k);
    }
  }
  if (want.includes('lixeira')) {
    onProgress('Esvaziando a lixeira…');
    if (isWin) { await shellPs('Clear-RecycleBin -Force -ErrorAction SilentlyContinue'); res.done.push('lixeira'); } else res.notes.push('Lixeira só no Windows.');
  }
  const nl = netLines(want);
  if (nl.length) {
    onProgress('Limpando rede (o Windows vai pedir permissão de administrador)…');
    const r = await admin(nl);
    if (r.cancelled) res.notes.push('Você cancelou o pedido de administrador, então a parte de rede não foi feita.');
    else if (r.unsupported) res.notes.push('Limpeza de rede só no Windows.');
    else { for (const k of ['dns', 'rede', 'ip', 'rede_profunda']) if (want.includes(k)) res.done.push(k); if (want.includes('rede_profunda')) res.notes.push('Reinicie o computador para concluir a redefinição da rede.'); }
  }
  res.summary = summarize(res);
  return res;
}
function summarize(r) {
  const parts = [];
  if (r.done.some((k) => ['temp', 'cache', 'miniaturas', 'navegadores', ...HEAVY].includes(k))) parts.push(`liberei ${formatBytes(r.bytes)} (${r.files} arquivos)`);
  const other = r.done.filter((k) => ['lixeira', 'dns', 'rede', 'ip', 'rede_profunda'].includes(k)).map((k) => ({ lixeira: 'lixeira esvaziada', dns: 'DNS limpo', rede: 'cache de rede limpo', ip: 'IP renovado', rede_profunda: 'rede redefinida' }[k]));
  parts.push(...other);
  let s = parts.length ? 'Pronto: ' + parts.join(', ') + '.' : 'Nada foi limpo.';
  if (r.notes.length) s += ' ' + r.notes.join(' ');
  return s;
}
module.exports = { runClean, analyze, buildTargets, cleanTarget, netLines, LABELS, DEFAULT_ITEMS, HEAVY, runningSet };
