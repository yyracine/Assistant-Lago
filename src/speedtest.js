'use strict';
// Medidor de velocidade da internet (servidores públicos da Cloudflare, sem chave): latência, download e upload.
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const r1 = (n) => Math.round(n * 10) / 10;

async function speedTest({ fetchImpl = fetch, base = 'https://speed.cloudflare.com', onProgress = () => {}, downBytes = 25e6, upBytes = 5e6, streams = 4, maxMs = 8000, pings = 6 } = {}) {
  const now = () => Number(process.hrtime.bigint()) / 1e6; const out = { ping: null, jitter: null, down: null, up: null, server: 'Cloudflare' };
  // ---- latência
  try {
    const t = []; for (let i = 0; i < pings; i++) { const a = now(); const r = await fetchImpl(`${base}/__down?bytes=0&r=${i}`, { cache: 'no-store' }); await r.arrayBuffer(); if (i > 0) t.push(now() - a); }
    out.ping = Math.round(median(t)); out.jitter = Math.round(t.length > 1 ? t.slice(1).reduce((s, v, i) => s + Math.abs(v - t[i]), 0) / (t.length - 1) : 0); onProgress({ phase: 'ping', ping: out.ping });
  } catch (e) { throw new Error('Sem conexão com a internet para medir.'); }
  // ---- download (vários fluxos em paralelo, com tempo máximo)
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), maxMs); let bytes = 0; const t0 = now(); let lastTick = 0;
    await Promise.all(Array.from({ length: streams }, async (_, i) => {
      try { const r = await fetchImpl(`${base}/__down?bytes=${downBytes}&r=${i}`, { signal: ctl.signal, cache: 'no-store' }); const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; bytes += value.length; const t = now(); if (t - lastTick > 250) { lastTick = t; onProgress({ phase: 'down', mbps: r1(bytes * 8 / ((t - t0) / 1000) / 1e6) }); } } } catch (e) { if (e.name !== 'AbortError') throw e; }
    }));
    clearTimeout(timer); const sec = (now() - t0) / 1000; if (bytes > 0) out.down = r1(bytes * 8 / sec / 1e6); onProgress({ phase: 'down', mbps: out.down, done: true });
  } catch (e) { /* segue para o upload */ }
  // ---- upload
  try {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), maxMs); const body = Buffer.alloc(upBytes, 97); let sent = 0; const t0 = now();
    await Promise.all(Array.from({ length: 3 }, async () => { try { const r = await fetchImpl(`${base}/__up`, { method: 'POST', body, signal: ctl.signal, headers: { 'content-type': 'application/octet-stream' } }); await r.arrayBuffer(); sent += upBytes; } catch (e) { if (e.name !== 'AbortError') throw e; } }));
    clearTimeout(timer); const sec = (now() - t0) / 1000; if (sent > 0) out.up = r1(sent * 8 / sec / 1e6); onProgress({ phase: 'up', mbps: out.up, done: true });
  } catch (e) { /* upload é opcional */ }
  if (out.down === null && out.up === null) throw new Error('Não consegui medir a velocidade agora.');
  return out;
}
const mb = (n) => String(n).replace('.', ',');
function speedSpeech(r) {
  const p = []; if (r.down !== null) p.push(`download de ${mb(Math.round(r.down * 10) / 10)} megabits por segundo`); if (r.up !== null) p.push(`upload de ${mb(Math.round(r.up * 10) / 10)}`); if (r.ping !== null) p.push(`ping de ${r.ping} milissegundos`);
  let q = ''; if (r.down !== null) q = r.down >= 100 ? ' Conexão excelente.' : r.down >= 30 ? ' Conexão boa.' : r.down >= 10 ? ' Dá para o básico, mas está meio lenta.' : ' Está bem lenta.';
  return 'Sua internet tem ' + p.join(', ') + '.' + q;
}
module.exports = { speedTest, speedSpeech };
