'use strict';
// IA local integrada: instala o Ollama (código aberto), baixa o modelo escolhido e já deixa tudo ligado no Assistant Lago.
const fs = require('fs'); const os = require('os'); const path = require('path');
const { spawn, execFile } = require('child_process'); const { EventEmitter } = require('events');

const CATALOG = [
  { id: 'qwen3.5:9b', label: 'Qwen 3.5 — 9B', gb: 6.6, rank: 10, tag: 'Recomendado', lic: 'Apache 2.0', note: 'Melhor custo-benefício: bom português, rápido em placa de 8 a 12 GB.', rec: true },
  { id: 'gemma4:12b', label: 'Gemma 4 — 12B', gb: 7.6, rank: 9, tag: 'Ótimo em escrita', lic: 'Apache 2.0', note: 'Do Google (família do Gemini). Texto natural e muitos idiomas.' },
  { id: 'qwen3.5:4b', label: 'Qwen 3.5 — 4B', gb: 3.4, rank: 4, tag: 'Leve', lic: 'Apache 2.0', note: 'Roda em qualquer placa. Qualidade média.' },
  { id: 'mistral-nemo:12b', label: 'Mistral Nemo — 12B', gb: 7.1, rank: 6, tag: 'Alternativa', lic: 'Apache 2.0', note: 'Bom em conversa longa e multilíngue.' },
  { id: 'llama3.1:8b', label: 'Llama 3.1 — 8B', gb: 4.9, rank: 5, tag: 'Clássico', lic: 'Licença Llama (uso comercial permitido na maioria dos casos)', note: 'O mais usado do mundo; português bom.' },
  { id: 'phi4:14b', label: 'Phi-4 — 14B', gb: 9.1, rank: 5, tag: 'Raciocínio', lic: 'MIT', note: 'Forte em lógica; português mais fraco. Enche uma placa de 12 GB.' },
  { id: 'deepseek-r1:14b', label: 'DeepSeek-R1 — 14B', gb: 9.0, rank: 3, tag: 'Raciocínio', lic: 'MIT', note: 'Pensa antes de responder (lento para conversar por voz).' },
  { id: 'gpt-oss:20b', label: 'gpt-oss — 20B', gb: 14, rank: 7, tag: 'Placa 16 GB', lic: 'Apache 2.0', note: 'Da OpenAI. Em 12 GB parte roda na CPU (bem mais lento).' },
  { id: 'gemma4:26b', label: 'Gemma 4 — 26B', gb: 17, rank: 12, tag: 'Placa 24 GB', lic: 'Apache 2.0', note: 'Qualidade alta; precisa de ~24 GB de VRAM.' },
  { id: 'qwen3.6:27b', label: 'Qwen 3.6 — 27B', gb: 17, rank: 13, tag: 'Placa 24 GB', lic: 'Apache 2.0', note: 'O mais forte da lista; precisa de ~24 GB de VRAM.' },
  { id: 'qwen2.5:3b', label: 'Qwen 2.5 — 3B', gb: 1.9, rank: 3, tag: 'Leve', lic: 'Qwen Research (veja a licença)', note: 'Muito leve; bom para PCs fracos.' },
  { id: 'llama3.2:3b', label: 'Llama 3.2 — 3B', gb: 2.0, rank: 3, tag: 'Leve', lic: 'Licença Llama', note: 'Equilibrado e simpático nas conversas.' },
  { id: 'gemma3:1b', label: 'Gemma 3 — 1B', gb: 0.8, rank: 1, tag: 'Mínimo', lic: 'Gemma (veja a licença)', note: 'Levíssimo, para PCs muito fracos.' },
];
const fitsGB = (m, vramGB) => !!vramGB && m.gb * 1.25 <= vramGB; // sobra ~25% para o contexto
function recommend(vramMB) { const v = vramMB ? vramMB / 1024 : 0; const ok = CATALOG.filter((m) => fitsGB(m, v)).sort((a, b) => b.rank - a.rank); return (ok[0] || CATALOG.find((m) => m.id === 'qwen3.5:4b')).id; }
const SETUP_URL = 'https://ollama.com/download/OllamaSetup.exe';

class LocalAI extends EventEmitter {
  constructor({ dir, settings, ollama, fetchImpl = fetch, spawnImpl = spawn, execImpl = execFile, exeCandidates, setupUrl = SETUP_URL, waitMs = 30000 }) {
    super(); Object.assign(this, { dir, settings, ollama, fetch: fetchImpl, spawn: spawnImpl, exec: execImpl, setupUrl, waitMs }); fs.mkdirSync(dir, { recursive: true });
    this.cands = exeCandidates || [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe'), 'C:\\Program Files\\Ollama\\ollama.exe', '/usr/local/bin/ollama', '/usr/bin/ollama'];
    this.busy = false; this.cancelled = false; this.ctl = null;
  }
  catalog() { return CATALOG; }
  exe() { const own = (this.settings.get().ai || {}).ollamaAppDir; return [...(own ? [path.join(own, 'ollama.exe')] : []), ...this.cands].find((p) => { try { return p && fs.statSync(p).isFile(); } catch { return false; } }) || null; }
  dirs(base) { return base ? { models: path.join(base, 'Modelos'), app: path.join(base, 'Programa') } : null; }
  freeGB(dir) { try { let d = dir; while (d && !fs.existsSync(d)) { const up = path.dirname(d); if (up === d) break; d = up; } const st = fs.statfsSync(d); return Math.round((st.bavail * st.bsize) / 1e8) / 10; } catch { return null; } }
  hw() { return new Promise((res) => { const none = { gpu: null, vramMB: 0, rec: recommend(0) }; try { this.exec('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { timeout: 5000, windowsHide: true }, (err, out) => { if (err || !out) return res(none); const [name, mem] = String(out).split('\n')[0].split(','); const mb = parseInt(mem, 10) || 0; res({ gpu: (name || '').trim(), vramMB: mb, rec: recommend(mb) }); }); } catch { res(none); } }); }
  setUserEnv(dir) { return new Promise((res) => { try { const c = this.spawn('setx', ['OLLAMA_MODELS', dir], { windowsHide: true, stdio: 'ignore' }); c.on('error', () => res(false)); c.on('exit', (code) => res(code === 0)); } catch { res(false); } }); }
  stop() { return new Promise((res) => { let n = 2; const done = () => { if (--n === 0) setTimeout(res, 1200); }; for (const im of ['ollama app.exe', 'ollama.exe']) { try { const c = this.spawn('taskkill', ['/IM', im, '/F'], { windowsHide: true, stdio: 'ignore' }); c.on('error', done); c.on('exit', done); } catch { done(); } } }); }
  envNow() { const d = this.dirs((this.settings.get().ai || {}).ollamaDir); return d ? { OLLAMA_MODELS: d.models } : {}; }
  async running() { try { await this.ollama.models(); return true; } catch { return false; } }
  async status() {
    const running = await this.running(); let models = [];
    if (running) { try { const j = await this.ollama._j('/api/tags', null, 4000); models = (j.models || []).map((m) => ({ name: m.name, gb: +(m.size / 1e9).toFixed(1) })); } catch {} }
    return { installed: !!this.exe() || running, running, models, model: this.ollama.cfg().model, busy: this.busy };
  }
  _p(pct, text, kind = 'info') { this.emit('progress', { pct: Math.max(0, Math.min(100, Math.round(pct))), text, kind }); }
  async _download(url, file, from, to, label) {
    this.ctl = new AbortController(); const r = await this.fetch(url, { signal: this.ctl.signal, redirect: 'follow' }); if (!r.ok) throw new Error('Falha ao baixar (' + r.status + ').');
    const total = +r.headers.get('content-length') || 0; const out = fs.createWriteStream(file); let got = 0;
    try { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; if (this.cancelled) throw new Error('Cancelado.'); got += value.length; if (!out.write(Buffer.from(value))) await new Promise((res) => out.once('drain', res)); if (total) this._p(from + (to - from) * got / total, `${label}: ${(got / 1e6).toFixed(0)} de ${(total / 1e6).toFixed(0)} MB`); } }
    finally { await new Promise((res) => out.end(res)); }
  }
  async ensureRunning(env) {
    if (await this.running()) return true; const exe = this.exe(); if (!exe) return false;
    try { const c = this.spawn(exe, ['serve'], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, ...(env || this.envNow()) } }); c.on && c.on('error', () => {}); c.unref && c.unref(); } catch {}
    const t0 = Date.now(); while (Date.now() - t0 < this.waitMs) { if (await this.running()) return true; await new Promise((r) => setTimeout(r, 500)); } return false;
  }
  async installEngine(appDir = '') {
    if (this.exe() || await this.running()) return this.ensureRunning();
    const file = path.join(this.dir, 'OllamaSetup.exe'); this._p(1, 'Baixando o Ollama…');
    await this._download(this.setupUrl, file, 1, 40, 'Baixando o Ollama'); this._p(42, 'Instalando o Ollama (pode aparecer um pedido de permissão do Windows)…');
    await new Promise((res, rej) => { const c = this.spawn(file, ['/VERYSILENT', '/NORESTART', '/SUPPRESSMSGBOXES', ...(appDir ? ['/DIR=' + appDir] : [])], { stdio: 'ignore' }); const tm = setTimeout(() => rej(new Error('A instalação do Ollama demorou demais.')), 8 * 60000); c.on('error', (e) => { clearTimeout(tm); rej(e); }); c.on('exit', (code) => { clearTimeout(tm); code === 0 || code === null ? res() : rej(new Error('O instalador do Ollama terminou com erro ' + code + '.')); }); });
    this._p(50, 'Iniciando o Ollama…'); if (!(await this.ensureRunning())) throw new Error('Instalei o Ollama, mas ele não respondeu. Abra o Ollama pelo menu Iniciar e tente de novo.');
    try { fs.unlinkSync(file); } catch {} return true;
  }
  async pull(name, from = 50, to = 98) {
    this.ctl = new AbortController(); const r = await this.fetch(this.ollama.cfg().url + '/api/pull', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, stream: true }), signal: this.ctl.signal });
    if (!r.ok) throw new Error('O Ollama recusou baixar "' + name + '" (' + r.status + ').');
    const layers = {}; let buf = ''; const rd = r.body.getReader(); const dec = new TextDecoder(); let okEnd = false;
    for (;;) { const { done, value } = await rd.read(); if (done) break; if (this.cancelled) throw new Error('Cancelado.'); buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; let j; try { j = JSON.parse(line); } catch { continue; }
        if (j.error) throw new Error(j.error); if (j.status === 'success') okEnd = true; if (j.digest && j.total) layers[j.digest] = { t: j.total, c: j.completed || 0 };
        const L = Object.values(layers); const tot = L.reduce((a, x) => a + x.t, 0), cur = L.reduce((a, x) => a + x.c, 0); if (tot) this._p(from + (to - from) * cur / tot, `Baixando ${name}: ${(cur / 1e9).toFixed(1)} de ${(tot / 1e9).toFixed(1)} GB`); else this._p(from, j.status || 'Preparando…'); } }
    if (!okEnd) throw new Error('O download de "' + name + '" não terminou.');
  }
  // instala o que faltar, baixa o modelo, liga no Assistant Lago e deixa o modo automático (Gemini ⇄ local)
  async setup(name) {
    if (this.busy) return { ok: false, message: 'Já estou instalando outra coisa. Aguarde terminar.' };
    this.busy = true; this.cancelled = false;
    try {
      const ai = this.settings.get().ai || {}; const base = ai.ollamaDir || ''; const d = this.dirs(base); const appInDir = !!(d && ai.ollamaAppInDir); let env = {}; let freshInstall = false;
      if (d) { fs.mkdirSync(d.models, { recursive: true }); try { fs.accessSync(d.models, fs.constants.W_OK); } catch { throw new Error('Não consigo gravar na pasta escolhida. Escolha outra pasta ou unidade.'); } env = { OLLAMA_MODELS: d.models }; this._p(1, 'Configurando a pasta dos modelos…'); await this.setUserEnv(d.models); }
      if (!this.exe() && !(await this.running())) { freshInstall = true; if (appInDir) fs.mkdirSync(d.app, { recursive: true }); }
      await this.installEngine(appInDir ? d.app : '');
      // o Ollama só lê a pasta de modelos ao iniciar: se já estava ligado (ou acabou de ser instalado), reinicia com a pasta nova
      if (d && (freshInstall || ai.ollamaDirApplied !== base) && (await this.running())) { this._p(52, 'Reiniciando o Ollama para usar a nova pasta…'); await this.stop(); }
      if (!(await this.ensureRunning(env))) throw new Error('Não consegui iniciar o Ollama.');
      const have = (await this.status()).models.some((m) => m.name === name || m.name === name + ':latest'); if (!have) await this.pull(name);
      this.use(name); this.settings.set({ ai: { ollamaDirApplied: base, ...(appInDir ? { ollamaAppDir: d.app } : {}) } }); this._p(100, 'Pronto! “' + name + '” instalado e ligado' + (d ? ' em ' + d.models : '') + '.', 'ok');
      return { ok: true, message: 'IA local “' + name + '” instalada e ligada. O Assistant Lago agora usa ela (e o Gemini fica de reserva).' };
    } catch (e) { this._p(0, e.message, 'erro'); return { ok: false, message: e.message }; } finally { this.busy = false; this.ctl = null; }
  }
  use(name) { const ai = this.settings.get().ai || {}; this.settings.set({ ollama: { model: name }, ai: { provider: ai.provider === 'gemini' ? 'auto' : ai.provider || 'auto' } }); }
  cancel() { this.cancelled = true; try { this.ctl && this.ctl.abort(); } catch {} }
  async remove(name) {
    const r = await this.fetch(this.ollama.cfg().url + '/api/delete', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) }); if (!r.ok) return { ok: false, message: 'Não consegui remover (' + r.status + ').' };
    if (this.ollama.cfg().model === name) this.settings.set({ ollama: { model: '' } }); return { ok: true, message: 'Modelo removido.' };
  }
}
module.exports = { LocalAI, CATALOG, recommend, fitsGB };
