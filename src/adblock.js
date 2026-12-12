'use strict';
// Bloqueador de anúncios do player do SpotTube (YouTube incorporado): corta pedidos de anúncio/rastreio antes de saírem.
// Não mexe em nenhum outro site e não altera o conteúdo do vídeo. Pode ser desligado em Ajustes.
const HOSTS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'googletagservices.com', 'adservice.google.com', '2mdn.net', 'imasdk.googleapis.com', 'moatads.com', 'adsafeprotected.com', 'innovid.com'];
const YT_PATHS = [/^\/pagead\//, /^\/api\/stats\/ads/, /^\/ptracking/, /^\/get_midroll_/, /^\/api\/stats\/atr/, /^\/youtubei\/v1\/player\/ad_break/];
const isYT = (h) => /(^|\.)youtube(-nocookie)?\.com$/.test(h) || h === 's.youtube.com';
function isAd(url) {
  let u; try { u = new URL(url); } catch { return false; }
  const h = u.hostname.toLowerCase();
  if (HOSTS.some((d) => h === d || h.endsWith('.' + d))) return true;
  if (isYT(h)) return YT_PATHS.some((r) => r.test(u.pathname)) || (/^\/api\/stats\/(ads|qoe)/.test(u.pathname) && /[?&](adformat|ad_|adcontext)/.test(u.search));
  return false;
}
// instala no session do Electron; `enabled()` é lido a cada pedido (liga/desliga na hora)
function install(session, enabled, onBlock) {
  session.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (d, cb) => {
    if (d.resourceType !== 'mainFrame' && enabled() && isAd(d.url)) { if (onBlock) onBlock(d.url); return cb({ cancel: true }); }
    cb({});
  });
}
module.exports = { isAd, install, HOSTS };
