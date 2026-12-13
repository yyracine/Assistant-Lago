'use strict';
// Serve a pasta renderer/ só em 127.0.0.1 (necessário para o player do YouTube e para o worklet do microfone).
const http = require('http'); const fs = require('fs'); const path = require('path');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.webp': 'image/webp', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com https://s.ytimg.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; connect-src 'self'; frame-src https://www.youtube.com https://www.youtube-nocookie.com http://localhost:*; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
// Anúncio dos patrocinadores: servido em http://localhost:<porta>/ad/<formato> — outra origem que a do painel (127.0.0.1),
// então o código do anúncio roda isolado e não alcança a tela do Assistant Lago. Pelo endereço "localhost" só existe essa rota.
const AD_KEYS = { '728x90': 'b49762c04222fa5109e9c277a0524468', '468x60': 'f6338a90219643b710d72a2b7379518e', '320x50': '34d238f25ea548637d6def7ba220d86d', '300x250': '243d8f21f0172bc4a01a154405f8991d', '160x600': 'b2e893a6037b308bad217455bd8ca127', '160x300': 'b94412343b4c3db6392592e3958c65cd' };
const AD_CSP = "default-src 'none'; script-src 'unsafe-inline' https:; frame-src https:; img-src https: data:; style-src 'unsafe-inline' https:; connect-src https:; media-src https:; base-uri 'none'; form-action 'none'";
function adPage(fmt) {
  const k = AD_KEYS[fmt]; if (!k) return null; const [w, h] = fmt.split('x').map(Number);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer-when-downgrade"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}body{width:${w}px;height:${h}px}</style></head><body>`
    + `<script>atOptions = { 'key' : '${k}', 'format' : 'iframe', 'height' : ${h}, 'width' : ${w}, 'params' : {} };</script>`
    + `<script data-cfasync="false" src="https://bauval.org/22/${k}"></script></body></html>`;
}
function startUiServer(root, mounts = {}) { // mounts: { '/__x/': () => pasta } — pastas externas servidas só para leitura
  const base = path.resolve(root);
  const server = http.createServer((req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
    if (/^localhost(:\d+)?$/i.test(String(req.headers.host || ''))) {
      const m = p.match(/^\/ad\/(\d+x\d+)$/); const html = m && adPage(m[1]);
      if (!html) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': AD_CSP, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      return res.end(html);
    }
    if (p === '/') p = '/panel.html';
    let dir = base; for (const k of Object.keys(mounts)) if (p.startsWith(k)) { const m = typeof mounts[k] === 'function' ? mounts[k]() : mounts[k]; if (m) { dir = path.resolve(m); p = '/' + p.slice(k.length); } break; }
    const file = path.resolve(path.join(dir, p));
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'content-security-policy': CSP, 'cache-control': /^\/vendor\//.test(p) ? 'public, max-age=86400' : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve({ server, mounts, port: server.address().port, origin: `http://127.0.0.1:${server.address().port}` })); });
}
module.exports = { startUiServer, adPage, AD_KEYS };
