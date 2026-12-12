'use strict';
// Web: cliente HTTP, monitor de preços, alerta de chuva, alertas de cotação, estatísticas do canal, resumo de páginas, encurtador.
const { why } = require('../http');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0 Safari/537.36';
const decodeHtml = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)));

// ---------- cliente HTTP (estilo Postman simples)
async function httpRequest({ method = 'GET', url, headers = {}, body, timeout = 20000 }, fetchImpl) {
  if (!/^https?:\/\//i.test(url || '')) throw new Error('A URL precisa começar com http:// ou https://');
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout); const t0 = Date.now();
  try {
    const opts = { method, headers: { 'user-agent': 'ZeusAssistente', ...headers }, signal: ctl.signal, redirect: 'follow' }; if (body && !['GET', 'HEAD'].includes(method)) opts.body = body;
    const r = await fetchImpl(url, opts); const buf = Buffer.from(await r.arrayBuffer()); const ct = r.headers.get('content-type') || ''; const text = /text|json|xml|javascript|html|csv/i.test(ct) || !ct ? buf.slice(0, 300000).toString('utf8') : `[conteúdo binário: ${ct}, ${buf.length} bytes]`;
    let pretty = text; if (/json/i.test(ct)) { try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch {} }
    const hs = {}; r.headers.forEach((v, k) => { hs[k] = v; });
    return { status: r.status, statusText: r.statusText, ms: Date.now() - t0, size: buf.length, contentType: ct, headers: hs, body: pretty, truncated: buf.length > 300000 };
  } catch (e) { if (e && e.name === 'AbortError') throw new Error('A requisição demorou mais de ' + timeout / 1000 + ' s.'); throw new Error('Falhou: ' + why(e)); } finally { clearTimeout(t); }
}

// ---------- texto de página (para resumir) e preço de produto
function htmlToText(html) {
  let h = String(html).replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const main = /<(article|main)[\s\S]*?<\/\1>/i.exec(h); if (main && main[0].length > 800) h = main[0];
  return decodeHtml(h.replace(/<\/(p|div|h\d|li|tr|br)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}
function pageTitle(html) { const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || /property=["']og:title["'][^>]*content=["']([^"']+)/i.exec(html); return m ? decodeHtml(m[1]).trim().slice(0, 160) : ''; }
function parseBRL(s) {
  s = String(s).replace(/[^\d.,]/g, ''); if (!s) return null; const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) { const dec = lc > ld ? ',' : '.'; s = dec === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); }
  else if (lc >= 0) s = /,\d{1,2}$/.test(s) && s.indexOf(',') === lc ? s.replace(',', '.') : s.replace(/,/g, '');
  else if (ld >= 0) s = /\.\d{1,2}$/.test(s) && s.indexOf('.') === ld ? s : s.replace(/\./g, '');
  const v = parseFloat(s); return isFinite(v) && v > 0 ? v : null;
}
function extractPrice(html) {
  const out = []; const push = (v, src) => { const n = typeof v === 'number' ? v : parseBRL(v); if (n && n < 1e7) out.push({ price: n, src }); };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) { try { const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o.offers) { const of = Array.isArray(o.offers) ? o.offers : [o.offers]; for (const x of of) { if (x.price != null) push(x.price, 'json-ld'); else if (x.lowPrice != null) push(x.lowPrice, 'json-ld'); } } for (const k of Object.keys(o)) if (typeof o[k] === 'object') walk(o[k]); }; walk(JSON.parse(m[1])); } catch {} }
  for (const re of [/property=["'](?:product|og):price:amount["'][^>]*content=["']([^"']+)/i, /content=["']([^"']+)["'][^>]*property=["'](?:product|og):price:amount["']/i, /itemprop=["']price["'][^>]*content=["']([^"']+)/i, /"price"\s*:\s*"?(\d+(?:[.,]\d+)?)"?/i]) { const m = re.exec(html); if (m) push(m[1], 'meta'); }
  if (!out.length) { const m = /R\$\s*([\d.]+,\d{2})/.exec(html); if (m) push(m[1], 'texto'); }
  return out.length ? out[0] : null;
}
async function checkPrice(url, fetchImpl) { const r = await fetchImpl(url, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR,pt;q=0.9' }, redirect: 'follow' }); if (!r.ok) throw new Error('A loja respondeu ' + r.status + (r.status === 403 || r.status === 429 ? ' (bloqueou o acesso automático)' : '') + '.'); const html = await r.text(); const p = extractPrice(html); if (!p) throw new Error('Não achei o preço nessa página (lojas como Shopee e Mercado Livre costumam esconder o preço de leitores automáticos).'); return { price: p.price, title: pageTitle(html), via: p.src }; }
async function pageText(url, fetchImpl) { const r = await fetchImpl(url, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR,pt;q=0.9' }, redirect: 'follow' }); if (!r.ok) throw new Error('O site respondeu ' + r.status + '.'); const html = await r.text(); return { title: pageTitle(html), text: htmlToText(html).slice(0, 30000) }; }

// ---------- chuva: avisa se a probabilidade passa do limite nas próximas horas
function rainAlert(w, { threshold = 50, hours = 6 } = {}) {
  const h = (w.hours || []).slice(0, hours); const hit = h.find((x) => x.pop >= threshold); if (!hit) return null; const hh = new Date(hit.time).getHours();
  return { pop: hit.pop, at: hit.time, text: `🌧️ Vai chover: ${hit.pop}% de chance por volta das ${hh}h. Leve guarda-chuva!` };
}
// ---------- cotações: alertas
function quoteAlerts(rules, quotes) { const out = []; for (const r of rules) { if (r.on === false) continue; const q = quotes.find((x) => x.code === r.code); if (!q) continue; const hit = r.dir === 'abaixo' ? q.bid <= r.value : q.bid >= r.value; if (hit) out.push({ rule: r, q, text: `💱 ${q.name} está em R$ ${q.bid.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} (${r.dir === 'abaixo' ? 'abaixo' : 'acima'} de ${r.value}).` }); } return out; }

// ---------- canal do YouTube (API oficial com a chave do usuário)
async function channelStats(handle, key, fetchImpl) {
  if (!key) throw new Error('Cole sua chave da YouTube Data API v3 (grátis no Google Cloud) para ver as estatísticas.'); handle = String(handle || '').replace(/^@/, '').trim(); if (!handle) throw new Error('Diga o @ do canal.');
  const u = 'https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&forHandle=' + encodeURIComponent('@' + handle) + '&key=' + encodeURIComponent(key); const r = await fetchImpl(u); const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || 'A API do YouTube respondeu ' + r.status + '.'); const c = (j.items || [])[0]; if (!c) throw new Error('Não achei o canal @' + handle + '.');
  const s = c.statistics || {}; return { title: c.snippet.title, subs: s.hiddenSubscriberCount ? null : +s.subscriberCount, views: +s.viewCount, videos: +s.videoCount, at: Date.now() };
}
// ---------- encurtador (is.gd, sem chave)
async function shorten(url, fetchImpl) { if (!/^https?:\/\//i.test(url)) throw new Error('Link inválido.'); const r = await fetchImpl('https://is.gd/create.php?format=simple&url=' + encodeURIComponent(url), { headers: { 'user-agent': 'ZeusAssistente' } }); const t = (await r.text()).trim(); if (!/^https?:\/\//.test(t)) throw new Error('O encurtador recusou: ' + t.slice(0, 80)); return t; }
module.exports = { httpRequest, htmlToText, pageTitle, parseBRL, extractPrice, checkPrice, pageText, rainAlert, quoteAlerts, channelStats, shorten, decodeHtml };
