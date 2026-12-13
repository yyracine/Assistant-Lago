'use strict';
// Voz neural LOCAL (Piper, MIT): natural, grátis, sem limite e sem internet depois de instalada.
const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const { spawn } = require('child_process'); const { EventEmitter } = require('events');
const isWin = process.platform === 'win32';
// voix Piper françaises (fr_FR)
const VOICES = {
  siwis: { q: 'medium', label: 'Siwis (féminine, naturelle) — recommandée' },
  tom: { q: 'medium', label: 'Tom (masculine, posée)' },
  upmc: { q: 'medium', label: 'UPMC (mixte, claire)' },
  gilles: { q: 'low', label: 'Gilles (masculine, légère et rapide)' },
  mls: { q: 'medium', label: 'MLS (féminine, neutre)' },
};
const BIN_URL = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip';
const VOICE_URL = (n) => { const q = VOICES[n].q; return `https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/${n}/${q}/fr_FR-${n}-${q}`; };
const UA = { 'user-agent': 'ZeusAssistente' };
function findFile(dir, names, depth = 4) { let found = null; const walk = (d, n) => { if (found || n < 0) return; let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) if (e.isFile() && names.includes(e.name.toLowerCase())) { found = path.join(d, e.name); return; } for (const e of es) if (e.isDirectory()) walk(path.join(d, e.name), n - 1); }; walk(dir, depth); return found; }

class LocalPiper extends EventEmitter {
  constructor({ dir, settings, fetchImpl = fetch, extract, spawnImpl = spawn, strictSize = true }) {
    super(); Object.assign(this, { dir, settings, fetch: fetchImpl, spawn: spawnImpl, strict: strictSize }); this.extract = extract || defaultExtract;
    this.binDir = path.join(dir, 'bin'); this.voiceDir = path.join(dir, 'voices'); this.cacheDir = path.join(dir, 'cache'); this.installing = false; this.cancelled = false; this.busy = Promise.resolve(); fs.mkdirSync(dir, { recursive: true });
  }
  voiceId() { const v = this.settings.get().voice.piperVoice; return VOICES[v] ? v : 'siwis'; }
  exe() { return findFile(this.binDir, ['piper.exe', 'piper']); }
  modelPath(v = this.voiceId()) { return path.join(this.voiceDir, `fr_FR-${v}-${VOICES[v].q}.onnx`); }
  hasVoice(v = this.voiceId()) { try { return fs.statSync(this.modelPath(v)).size > (this.strict ? 10e6 : 0) && fs.existsSync(this.modelPath(v) + '.json'); } catch { return false; } }
  status() { const hasBinary = !!this.exe(); const hasVoice = this.hasVoice(); return { ready: hasBinary && hasVoice, hasBinary, hasVoice, voice: this.voiceId(), installing: this.installing }; }
  ready() { return this.status().ready; }
  async _download(url, dest, label, base, span) {
    const r = await this.fetch(url, { headers: UA }); if (!r.ok) throw new Error(`Falha ao baixar ${label} (HTTP ${r.status}).`);
    const total = +r.headers.get('content-length') || 0; let got = 0; const tmp = dest + '.part'; const ws = fs.createWriteStream(tmp); const reader = r.body.getReader(); let last = 0;
    try {
      for (;;) { if (this.cancelled) throw new Error('Cancelado.'); const { done, value } = await reader.read(); if (done) break; got += value.length; if (!ws.write(value)) await new Promise((res) => ws.once('drain', res));
        const now = Date.now(); if (now - last > 400) { last = now; this.emit('progress', { pct: Math.round(base + (total ? (got / total) * span : 0)), text: `${label}: ${(got / 1048576).toFixed(0)}${total ? ' de ' + (total / 1048576).toFixed(0) : ''} MB` }); } }
      await new Promise((res, rej) => ws.end((e) => (e ? rej(e) : res())));
    } catch (e) { try { ws.destroy(); fs.unlinkSync(tmp); } catch {} throw e; }
    fs.renameSync(tmp, dest);
  }
  async install({ force = false } = {}) {
    if (this.installing) return { ok: false, message: 'Já estou instalando.' }; this.installing = true; this.cancelled = false; this.emit('status', this.status());
    try {
      fs.mkdirSync(this.binDir, { recursive: true }); fs.mkdirSync(this.voiceDir, { recursive: true });
      if (force) { try { fs.rmSync(this.binDir, { recursive: true, force: true }); fs.mkdirSync(this.binDir, { recursive: true }); } catch {} }
      if (!this.exe()) {
        const zip = path.join(this.dir, 'piper.zip'); await this._download(BIN_URL, zip, 'Baixando a voz (programa)', 1, 20); this.emit('progress', { pct: 22, text: 'Extraindo…' }); await this.extract(zip, this.binDir); try { fs.unlinkSync(zip); } catch {}
        if (!this.exe()) throw new Error('O pacote baixado não tem o piper.exe.');
      }
      const v = this.voiceId(); const mp = this.modelPath(v);
      if (!this.hasVoice(v)) { await this._download(VOICE_URL(v) + '.onnx.json', mp + '.json', 'Baixando configuração da voz', 24, 2); await this._download(VOICE_URL(v) + '.onnx', mp, 'Baixando a voz ' + v, 26, 73); }
      this.emit('progress', { pct: 100, text: 'Instalado!' }); return { ok: true, message: 'Voz natural instalada.' };
    } catch (e) { return { ok: false, message: e.message }; } finally { this.installing = false; this.emit('status', this.status()); }
  }
  cancel() { this.cancelled = true; }
  // Gera um WAV (Buffer). Cache em disco: frases repetidas ("Abrindo youtube.") saem na hora.
  synth(text, { rate = 1 } = {}) {
    const voice = this.voiceId(); const ls = Math.max(0.6, Math.min(1.6, 1 / (rate || 1))).toFixed(2); const key = crypto.createHash('sha1').update(`${voice}|${ls}|${text}`).digest('hex'); const cf = path.join(this.cacheDir, key + '.wav');
    try { return Promise.resolve(fs.readFileSync(cf)); } catch {}
    const job = this.busy.then(() => new Promise((res, rej) => {
      const exe = this.exe(); if (!exe) return rej(new Error('piper não instalado')); const out = path.join(os.tmpdir(), `zeus_tts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.wav`);
      const p = this.spawn(exe, ['--model', this.modelPath(voice), '--config', this.modelPath(voice) + '.json', '--output_file', out, '--length_scale', ls, '--sentence_silence', '0.2'], { cwd: path.dirname(exe), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      let err = ''; const tm = setTimeout(() => { try { p.kill(); } catch {} rej(new Error('piper demorou demais')); }, 30000);
      p.stderr && p.stderr.on('data', (d) => (err = (err + d).slice(-300))); p.on('error', (e) => { clearTimeout(tm); rej(e); });
      p.on('close', (code) => { clearTimeout(tm); try { const w = fs.readFileSync(out); fs.unlinkSync(out); if (code !== 0 || w.length < 100) return rej(new Error('piper falhou: ' + err)); try { fs.mkdirSync(this.cacheDir, { recursive: true }); fs.writeFileSync(cf, w); this._trim(); } catch {} res(w); } catch { rej(new Error('piper não gerou áudio: ' + err)); } });
      try { p.stdin.write(Buffer.from(text.replace(/\s+/g, ' ').trim() + '\n', 'utf8')); p.stdin.end(); } catch (e) { rej(e); }
    }));
    this.busy = job.catch(() => {}); return job;
  }
  _trim() { try { const fl = fs.readdirSync(this.cacheDir).map((f) => ({ f, t: fs.statSync(path.join(this.cacheDir, f)).mtimeMs })).sort((a, b) => b.t - a.t); fl.slice(300).forEach((x) => fs.unlinkSync(path.join(this.cacheDir, x.f))); } catch {} }
}
async function defaultExtract(zip, dest) {
  if (!isWin) throw new Error('A extração automática é só para Windows.'); const { ps } = require('./powershell'); const q = (s) => "'" + s.replace(/'/g, "''") + "'";
  const r = await ps(`Expand-Archive -LiteralPath ${q(zip)} -DestinationPath ${q(dest)} -Force`, { timeout: 180000 }); if (r.code !== 0) throw new Error('Falha ao extrair: ' + (r.stderr || '').slice(-200));
}
module.exports = { LocalPiper, VOICES };
