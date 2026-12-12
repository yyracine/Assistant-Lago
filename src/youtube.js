'use strict';
// Busca no YouTube sem conta: lê a página de resultados e extrai os vídeos.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function durSec(txt) { if (!txt) return null; const p = txt.split(':').map(Number); if (p.some(isNaN)) return null; return p.reduce((a, n) => a * 60 + n, 0); }
function findAll(node, key, out = [], depth = 0) {
  if (!node || typeof node !== 'object' || depth > 40) return out;
  if (Array.isArray(node)) { for (const x of node) findAll(x, key, out, depth + 1); return out; }
  if (node[key]) out.push(node[key]);
  for (const k of Object.keys(node)) if (k !== key) findAll(node[k], key, out, depth + 1);
  return out;
}
function parseResults(html) {
  const res = [];
  const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) || html.match(/ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/);
  if (m) {
    try {
      const data = JSON.parse(m[1]);
      for (const v of findAll(data, 'videoRenderer')) {
        if (!v.videoId) continue;
        const title = (v.title?.runs || []).map((r) => r.text).join('') || v.title?.simpleText || '';
        const channel = (v.ownerText?.runs || []).map((r) => r.text).join('') || '';
        const dur = v.lengthText?.simpleText || null;
        const live = !!(v.badges || []).some((b) => /live|ao vivo/i.test(JSON.stringify(b))) || !dur;
        if (!res.find((x) => x.id === v.videoId)) res.push({ id: v.videoId, title, channel, duration: dur, seconds: durSec(dur), live });
      }
    } catch {}
  }
  if (!res.length) { const seen = new Set(); for (const mm of html.matchAll(/"videoId":"([\w-]{11})"/g)) if (!seen.has(mm[1])) { seen.add(mm[1]); res.push({ id: mm[1], title: '', channel: '', duration: null, seconds: null, live: false }); } }
  return res;
}
async function search(query, { fetchImpl = fetch, limit = 10, base = 'https://www.youtube.com' } = {}) {
  const url = `${base}/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%253D%253D&hl=pt-BR&gl=BR`;
  const r = await fetchImpl(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Cookie: 'CONSENT=YES+cb; SOCS=CAI' } });
  if (!r.ok) throw new Error('YouTube respondeu ' + r.status);
  return parseResults(await r.text()).slice(0, limit);
}
// Para música: prefere faixas "normais" (até 12 min, não ao vivo) e coloca na frente.
function rankForMusic(list) {
  const ok = (v) => !v.live && (v.seconds === null || v.seconds <= 12 * 60);
  return [...list.filter(ok), ...list.filter((v) => !ok(v))];
}
// O player embutido só toca vídeos que permitem incorporação. O oEmbed do YouTube responde 401/403 (bloqueado) ou 404 (removido/privado):
// checa todos em paralelo (rápido) e descarta os que dariam "Este vídeo não está disponível". Se a checagem falhar (rede), mantém o vídeo.
async function embeddable(list, { fetchImpl = fetch, timeout = 2500, base = 'https://www.youtube.com' } = {}) {
  const chk = async (v) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try { const r = await fetchImpl(`${base}/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + v.id)}`, { signal: ctl.signal, headers: { 'User-Agent': UA } });
      if (r.status === 401 || r.status === 403 || r.status === 404) return false;
      if (r.ok && !v.title) { try { const j = await r.json(); v.title = j.title || v.title; v.channel = j.author_name || v.channel; } catch {} }
      return true; } catch { return true; } finally { clearTimeout(t); }
  };
  const ok = await Promise.all(list.map(chk)); return list.filter((_, i) => ok[i]);
}
// Busca já filtrada para o player; se nada servir, tenta variações da busca.
async function searchPlayable(query, { fetchImpl = fetch, limit = 8, music = true, skip = [], base } = {}) {
  const skipSet = new Set(skip); const variants = [query, query + ' audio', query + ' letra', query + ' clipe oficial'];
  for (const q of variants) {
    let l = []; try { l = await search(q, { fetchImpl, base }); } catch { continue; }
    l = l.filter((v) => !skipSet.has(v.id)); if (music) l = rankForMusic(l);
    const ok = await embeddable(l.slice(0, 10), { fetchImpl, base }); if (ok.length) return ok.slice(0, limit);
  }
  return [];
}

// Lista de reprodução do YouTube (link ou id) -> faixas. Lê a página pública, sem conta.
function parsePlaylist(html) {
  const out = []; const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) || html.match(/ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/); if (!m) return { title: '', tracks: out };
  let data; try { data = JSON.parse(m[1]); } catch { return { title: '', tracks: out }; }
  for (const v of findAll(data, 'playlistVideoRenderer')) {
    if (!v.videoId) continue; const title = (v.title?.runs || []).map((r) => r.text).join('') || v.title?.simpleText || '';
    const channel = (v.shortBylineText?.runs || []).map((r) => r.text).join('') || ''; const dur = v.lengthText?.simpleText || null;
    if (!out.find((x) => x.id === v.videoId)) out.push({ id: v.videoId, title, channel: channel.replace(/ - Topic$/i, ''), duration: dur, seconds: durSec(dur) });
  }
  const t = findAll(data, 'playlistHeaderRenderer')[0]; const title = (t && ((t.title?.simpleText) || (t.title?.runs || []).map((r) => r.text).join(''))) || (data.metadata?.playlistMetadataRenderer?.title) || '';
  return { title, tracks: out };
}
function playlistId(x) { const s = String(x || '').trim(); const m = s.match(/[?&]list=([\w-]{10,64})/); if (m) return m[1]; return /^(PL|OL|UU|RD|LL|FL)[\w-]{8,64}$/.test(s) ? s : ''; }
async function playlist(urlOrId, { fetchImpl = fetch, base = 'https://www.youtube.com' } = {}) {
  const id = playlistId(urlOrId); if (!id) throw new Error('Cole o link de uma lista do YouTube (com "list=").');
  const r = await fetchImpl(`${base}/playlist?list=${id}&hl=pt-BR&gl=BR`, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Cookie: 'CONSENT=YES+cb; SOCS=CAI' } });
  if (!r.ok) throw new Error('YouTube respondeu ' + r.status); const res = parsePlaylist(await r.text()); if (!res.tracks.length) throw new Error('Não encontrei vídeos nessa lista (ela pode ser privada).'); return res;
}
// capa de um vídeo (miniatura do YouTube)
const thumb = (id, q = 'mqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
module.exports = { search, parseResults, rankForMusic, durSec, embeddable, searchPlayable, parsePlaylist, playlist, playlistId, thumb };
