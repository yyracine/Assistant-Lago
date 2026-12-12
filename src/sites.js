'use strict';
const { fold } = require('./text');

const SITES = {
  facebook: 'https://www.facebook.com', instagram: 'https://www.instagram.com', tiktok: 'https://www.tiktok.com',
  youtube: 'https://www.youtube.com', amazon: 'https://www.amazon.com.br', shopee: 'https://shopee.com.br',
  mercadolivre: 'https://www.mercadolivre.com.br', whatsapp: 'https://web.whatsapp.com', gmail: 'https://mail.google.com',
  google: 'https://www.google.com.br', netflix: 'https://www.netflix.com', spotify: 'https://open.spotify.com',
  twitter: 'https://x.com', linkedin: 'https://www.linkedin.com', github: 'https://github.com', twitch: 'https://www.twitch.tv',
  discord: 'https://discord.com/app', drive: 'https://drive.google.com', maps: 'https://www.google.com/maps',
  gemini: 'https://gemini.google.com', olx: 'https://www.olx.com.br', aliexpress: 'https://pt.aliexpress.com',
  magalu: 'https://www.magazineluiza.com.br', kabum: 'https://www.kabum.com.br', pinterest: 'https://br.pinterest.com',
  reddit: 'https://www.reddit.com', telegram: 'https://web.telegram.org', canva: 'https://www.canva.com',
  wikipedia: 'https://pt.wikipedia.org', g1: 'https://g1.globo.com', uol: 'https://www.uol.com.br', bing: 'https://www.bing.com',
  steam: 'https://store.steampowered.com', primevideo: 'https://www.primevideo.com', disney: 'https://www.disneyplus.com',
};
const ALIASES = {
  'mercado livre': 'mercadolivre', 'google maps': 'maps', mapas: 'maps', x: 'twitter', insta: 'instagram', face: 'facebook',
  zap: 'whatsapp', 'whatsapp web': 'whatsapp', zapzap: 'whatsapp', 'email': 'gmail', 'e mail': 'gmail', 'prime video': 'primevideo',
  'disney plus': 'disney', 'google drive': 'drive', 'twitter x': 'twitter', 'wiki': 'wikipedia', tik: 'tiktok', 'tik tok': 'tiktok',
  'you tube': 'youtube', 'faceboock': 'facebook', 'shopee brasil': 'shopee', 'amazon brasil': 'amazon',
};
const SEARCH = {
  google: 'https://www.google.com/search?q=', youtube: 'https://www.youtube.com/results?search_query=',
  amazon: 'https://www.amazon.com.br/s?k=', shopee: 'https://shopee.com.br/search?keyword=',
  mercadolivre: 'https://lista.mercadolivre.com.br/', olx: 'https://www.olx.com.br/brasil?q=', maps: 'https://www.google.com/maps/search/',
  wikipedia: 'https://pt.wikipedia.org/w/index.php?search=', bing: 'https://www.bing.com/search?q=',
  tiktok: 'https://www.tiktok.com/search?q=', facebook: 'https://www.facebook.com/search/top?q=', twitter: 'https://x.com/search?q=',
  github: 'https://github.com/search?q=', aliexpress: 'https://pt.aliexpress.com/wholesale?SearchText=',
  magalu: 'https://www.magazineluiza.com.br/busca/', kabum: 'https://www.kabum.com.br/busca/', pinterest: 'https://br.pinterest.com/search/pins/?q=',
  spotify: 'https://open.spotify.com/search/', reddit: 'https://www.reddit.com/search/?q=', steam: 'https://store.steampowered.com/search/?term=',
};

function siteKey(raw) {
  let q = fold(raw).replace(/[^a-z0-9. ]+/g, ' ').replace(/\b(o|a|os|as|site|pagina|do|da|no|na|meu|minha)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return null;
  if (ALIASES[q]) q = ALIASES[q];
  const compact = q.replace(/\s+/g, '');
  if (SITES[q]) return q; if (SITES[compact]) return compact;
  return null;
}
function resolveSite(raw) {
  const key = siteKey(raw);
  if (key) return { key, url: SITES[key] };
  const t = fold(raw).trim().replace(/^(https?:\/\/)/, '').replace(/\s+/g, '');
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/.test(t)) return { key: null, url: 'https://' + t };
  return null;
}
function searchUrl(site, query) {
  const key = siteKey(site) || fold(site).trim();
  const base = SEARCH[key] || SEARCH.google;
  let q = String(query || '').trim();
  if (key === 'mercadolivre') return base + encodeURIComponent(q.replace(/\s+/g, '-'));
  if (key === 'maps' || key === 'magalu' || key === 'kabum' || key === 'spotify') return base + encodeURIComponent(q);
  return base + encodeURIComponent(q);
}
module.exports = { SITES, SEARCH, resolveSite, searchUrl, siteKey };
