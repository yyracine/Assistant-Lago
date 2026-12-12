'use strict';
// Voz neural da Microsoft (a mesma do "Ler em voz alta" do Edge): gratuita, sem chave e muito natural.
// Serviço não oficial: precisa de internet e pode mudar; por isso o Zeus tem Piper e Windows como reserva.
const crypto = require('crypto'); const fs = require('fs'); const path = require('path');
const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const HOST = 'speech.platform.bing.com';
const WS_PATH = '/consumer/speech/synthesize/readaloud/edge/v1';
const CHROME = '143.0.3650.75';
const VOICES = {
  'pt-BR-FranciscaNeural': { label: 'Francisca — feminina, clara (a mais parecida com a Alexa)', g: 'F' },
  'pt-BR-ThalitaMultilingualNeural': { label: 'Thalita — feminina, jovem e expressiva', g: 'F' },
  'pt-BR-AntonioNeural': { label: 'Antônio — masculina, firme', g: 'M' },
  'en-US-AvaMultilingualNeural': { label: 'Ava — feminina, suave (multilíngue)', g: 'F' },
  'en-US-EmmaMultilingualNeural': { label: 'Emma — feminina, calorosa (multilíngue)', g: 'F' },
  'fr-FR-VivienneMultilingualNeural': { label: 'Vivienne — feminina, elegante (multilíngue)', g: 'F' },
  'en-US-AndrewMultilingualNeural': { label: 'Andrew — masculina, natural (multilíngue)', g: 'M' },
  'en-US-BrianMultilingualNeural': { label: 'Brian — masculina, casual (multilíngue)', g: 'M' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
function secGec(now = Date.now()) { let t = Math.floor(now / 1000) + 11644473600; t -= t % 300; return crypto.createHash('sha256').update(String(BigInt(t) * 10000000n) + TOKEN, 'ascii').digest('hex').toUpperCase(); }
const stamp = () => new Date().toUTCString().replace('GMT', 'GMT+0000 (Coordinated Universal Time)');

class EdgeTTS {
  constructor({ dir, settings, wsImpl, host = HOST, secure = true, timeout = 15000 }) {
    this.dir = dir; this.settings = settings; this.WS = wsImpl; this.host = host; this.secure = secure; this.timeout = timeout; this.cacheDir = path.join(dir, 'cache'); fs.mkdirSync(this.cacheDir, { recursive: true });
    this.failUntil = 0;
  }
  voiceId() { const v = this.settings.get().voice.edgeVoice; return VOICES[v] ? v : 'pt-BR-FranciscaNeural'; }
  // depois de falhar, não tenta de novo por 2 min (vai direto para a voz de reserva e não atrasa a resposta)
  down() { return Date.now() < this.failUntil; }
  _ws() { return this.WS || require('ws'); }
  _url() { return `${this.secure ? 'wss' : 'ws'}://${this.host}${WS_PATH}?TrustedClientToken=${TOKEN}&Sec-MS-GEC=${secGec()}&Sec-MS-GEC-Version=1-${CHROME}&ConnectionId=${crypto.randomUUID().replace(/-/g, '')}`; }
  ssml(text, voice, rate = 1, pitch = 0) {
    const r = Math.round((rate - 1) * 100), p = Math.round(pitch);
    return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='pt-BR'><voice name='${voice}'><prosody pitch='${p >= 0 ? '+' : ''}${p}Hz' rate='${r >= 0 ? '+' : ''}${r}%' volume='+0%'>${esc(text)}</prosody></voice></speak>`;
  }
  async synth(text, { rate, voice } = {}) {
    text = String(text || '').trim(); if (!text) throw new Error('Texto vazio.');
    const v = voice || this.voiceId(); const rt = rate || this.settings.get().voice.rate || 1;
    const key = crypto.createHash('sha1').update(`${v}|${rt}|${text}`).digest('hex'); const f = path.join(this.cacheDir, key + '.mp3');
    try { return fs.readFileSync(f); } catch {}
    if (this.down()) throw new Error('Voz online indisponível (usando a de reserva).');
    try {
      const buf = await this._fetch(text, v, rt); try { fs.writeFileSync(f, buf); const l = fs.readdirSync(this.cacheDir).map((x) => ({ x, t: fs.statSync(path.join(this.cacheDir, x)).mtimeMs })).sort((a, b) => b.t - a.t); l.slice(300).forEach((o) => fs.unlinkSync(path.join(this.cacheDir, o.x))); } catch {}
      this.failUntil = 0; return buf;
    } catch (e) { this.failUntil = Date.now() + 120000; throw e; }
  }
  _fetch(text, voice, rate) {
    const WS = this._ws();
    return new Promise((resolve, reject) => {
      const chunks = []; let done = false; let ws;
      const fin = (err) => { if (done) return; done = true; clearTimeout(tm); try { ws && ws.close(); } catch {} err ? reject(err) : resolve(Buffer.concat(chunks)); };
      const tm = setTimeout(() => fin(new Error('A voz online demorou demais.')), this.timeout);
      try {
        ws = new WS(this._url(), { perMessageDeflate: false, headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache', Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold', 'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME.split('.')[0]}.0.0.0 Safari/537.36 Edg/${CHROME.split('.')[0]}.0.0.0`, 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'muid=' + crypto.randomBytes(16).toString('hex').toUpperCase() + ';' } });
      } catch (e) { return fin(e); }
      ws.on('open', () => {
        ws.send(`X-Timestamp:${stamp()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`);
        ws.send(`X-RequestId:${crypto.randomUUID().replace(/-/g, '')}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${stamp()}Z\r\nPath:ssml\r\n\r\n${this.ssml(text, voice, rate)}`);
      });
      ws.on('message', (data, isBinary) => {
        if (!isBinary) { if (/Path:turn\.end/.test(String(data))) fin(chunks.length ? null : new Error('A voz online não devolveu áudio.')); return; }
        const b = Buffer.isBuffer(data) ? data : Buffer.from(data); const hl = b.readUInt16BE(0); if (/Path:audio/.test(b.slice(2, 2 + hl).toString())) chunks.push(b.slice(2 + hl));
      });
      ws.on('unexpected-response', (_q, res) => fin(new Error('A voz online recusou a conexão (' + res.statusCode + ').')));
      ws.on('error', (e) => fin(e)); ws.on('close', () => fin(chunks.length ? null : new Error('Conexão da voz online encerrada.')));
    });
  }
}
module.exports = { EdgeTTS, VOICES, secGec };
