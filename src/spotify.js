'use strict';
// Integração opcional com o Spotify (OAuth PKCE no navegador). Sem conectar, o Assistant Lago só abre o Spotify.
const http = require('http'); const crypto = require('crypto');
const PORT = 48613; const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

class Spotify {
  constructor({ settings, openExternal, fetchImpl = fetch }) { this.settings = settings; this.open = openExternal; this.fetch = fetchImpl; this.access = null; this.exp = 0; this.recent = 0; }
  get connected() { return this.settings.hasSecret('spotify_refresh'); }
  get active() { return this.connected && Date.now() - this.recent < 2 * 3600 * 1000; }
  redirectUri() { return REDIRECT; }
  async connect() {
    const cid = this.settings.get().spotify.clientId; if (!cid) return { ok: false, message: 'Cole o Client ID do seu app do Spotify em Ajustes antes de conectar.' };
    const verifier = b64u(crypto.randomBytes(48)); const challenge = b64u(crypto.createHash('sha256').update(verifier).digest()); const state = b64u(crypto.randomBytes(12));
    const code = await new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        const u = new URL(req.url, REDIRECT);
        if (u.pathname !== '/callback') { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<body style="font-family:sans-serif;background:#0b1020;color:#e8f6ff;text-align:center;padding-top:80px"><h2>Assistant Lago conectado ao Spotify ✔</h2><p>Pode fechar esta aba.</p></body>');
        clearTimeout(to); srv.close();
        if (u.searchParams.get('state') !== state) return reject(new Error('Resposta inválida do Spotify.'));
        u.searchParams.get('code') ? resolve(u.searchParams.get('code')) : reject(new Error(u.searchParams.get('error') || 'Autorização negada.'));
      });
      const to = setTimeout(() => { srv.close(); reject(new Error('Tempo esgotado esperando a autorização.')); }, 180000);
      srv.on('error', (e) => { clearTimeout(to); reject(e); });
      srv.listen(PORT, '127.0.0.1', () => {
        const q = new URLSearchParams({ client_id: cid, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, code_challenge_method: 'S256', code_challenge: challenge, state });
        this.open('https://accounts.spotify.com/authorize?' + q);
      });
    });
    await this._token({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: cid, code_verifier: verifier });
    this.settings.set({ spotify: { connected: true } });
    return { ok: true, message: 'Spotify conectado!' };
  }
  disconnect() { this.settings.setSecret('spotify_refresh', ''); this.access = null; this.settings.set({ spotify: { connected: false } }); return { ok: true, message: 'Spotify desconectado.' }; }
  async _token(body) {
    const r = await this.fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error_description || j.error || 'Falha no login do Spotify.');
    this.access = j.access_token; this.exp = Date.now() + (j.expires_in - 60) * 1000; if (j.refresh_token) this.settings.setSecret('spotify_refresh', j.refresh_token);
  }
  async _auth() {
    if (this.access && Date.now() < this.exp) return this.access;
    const rt = this.settings.secret('spotify_refresh'); if (!rt) throw new Error('Spotify não conectado.');
    await this._token({ grant_type: 'refresh_token', refresh_token: rt, client_id: this.settings.get().spotify.clientId }); return this.access;
  }
  async api(method, path, body) {
    const tk = await this._auth();
    const r = await this.fetch('https://api.spotify.com/v1' + path, { method, headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 204) return {}; const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch {}
    if (!r.ok) { const e = new Error(j.error?.message || 'Spotify ' + r.status); e.status = r.status; e.reason = j.error?.reason; throw e; } return j;
  }
  async play(query) {
    if (!this.connected) {
      this.open('spotify:search:' + encodeURIComponent(query)); // abre o app (se instalado); senão o usuário vê a busca na web
      setTimeout(() => {}, 0);
      return { ok: true, message: `Abri a busca "${query}" no Spotify. Conecte sua conta em Ajustes para eu tocar direto.`, fallback: true };
    }
    try {
      const s = await this.api('GET', '/search?type=track&limit=1&market=from_token&q=' + encodeURIComponent(query));
      const t = s.tracks?.items?.[0]; if (!t) return { ok: false, message: `Não achei "${query}" no Spotify.` };
      await this._playUri(t.uri); this.recent = Date.now();
      return { ok: true, message: `Tocando ${t.name}, de ${t.artists.map((a) => a.name).join(' e ')}, no Spotify.` };
    } catch (e) {
      if (e.status === 403) return { ok: false, message: 'O controle do Spotify exige conta Premium.' };
      return { ok: false, message: 'Spotify: ' + e.message };
    }
  }
  async _playUri(uri) {
    try { await this.api('PUT', '/me/player/play', { uris: [uri] }); }
    catch (e) {
      if (e.status !== 404) throw e;
      this.open('spotify:'); await new Promise((r) => setTimeout(r, 4000));
      const d = await this.api('GET', '/me/player/devices'); const dev = d.devices?.[0]; if (!dev) throw new Error('Nenhum aparelho com Spotify aberto.');
      await this.api('PUT', '/me/player/play?device_id=' + dev.id, { uris: [uri] });
    }
  }
  async control(acao, valor) {
    if (!this.connected) return null;
    try {
      if (acao === 'pausar' || acao === 'parar') await this.api('PUT', '/me/player/pause');
      else if (acao === 'tocar') await this.api('PUT', '/me/player/play');
      else if (acao === 'proxima') await this.api('POST', '/me/player/next');
      else if (acao === 'anterior') await this.api('POST', '/me/player/previous');
      else if (acao === 'volume') await this.api('PUT', '/me/player/volume?volume_percent=' + Math.max(0, Math.min(100, Math.round(valor))));
      else return null;
      return { ok: true, message: 'Ok, no Spotify.' };
    } catch (e) { return { ok: false, message: 'Spotify: ' + e.message }; }
  }
}
module.exports = { Spotify, REDIRECT };
