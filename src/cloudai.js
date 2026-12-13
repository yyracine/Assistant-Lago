'use strict';
const { why } = require('./http');
// IAs de texto na nuvem com API compatível com a da OpenAI: Groq e OpenRouter (ambos com plano grátis).
// Servem de "cérebro" do Assistant Lago para economizar a cota do Gemini. O Gemini continua com a escuta, a voz e a pesquisa na web.
const PROVIDERS = {
  groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-20b', field: 'groqModel', keyUrl: 'https://console.groq.com/keys', presets: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] },
  openrouter: { name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'google/gemma-4-31b-it:free', field: 'orModel', keyUrl: 'https://openrouter.ai/settings/keys', presets: ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free', 'meta/muse-ember-1.1:free', 'google/gemma-4-26b-a4b-it:free'] },
  // 1.14: OmniRoute = roteador local (código aberto) que junta várias IAs grátis num "combo" e troca sozinho quando uma chega no limite. Chave opcional.
  ollama: { name: 'IA local', base: 'http://127.0.0.1:11434/v1', model: '', field: '', local: true, internal: true },
  omniroute: { name: 'OmniRoute', base: 'http://127.0.0.1:20128/v1', model: '', field: 'omniModel', urlField: 'omniUrl', keyUrl: 'https://github.com/diegosouzapw/OmniRoute', presets: [], local: true },
};
const IDS = Object.keys(PROVIDERS).filter((k) => !PROVIDERS[k].internal);
const clean = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^\s+|\s+$/g, '');

class CloudError extends Error { constructor(pt, status, id) { super(pt); this.pt = pt; this.status = status; this.provider = id; } }

class CloudAI {
  constructor({ settings, fetchImpl }) { this.settings = settings; this._f = fetchImpl; this.cool = {}; this.noTools = {}; this.last = {}; }
  get fetch() { return this._f || fetch; }
  ids() { return IDS; }
  info(id) { return PROVIDERS[id]; }
  key(id) { return String(this.settings.secret(id) || '').replace(/[^\x21-\x7e]/g, ''); } // chave só tem ASCII visível: espaço/quebra de linha colados quebrariam o cabeçalho
  enabled(id) { if (!PROVIDERS[id]) return false; if (id === 'ollama') return !!this.model(id); if (PROVIDERS[id].local) { const ai = this.settings.get().ai || {}; return !!ai.omniOn && !!this.model(id); } return !!this.key(id); }
  base(id) { if (id === 'ollama') return String(((this.settings.get().ollama) || {}).url || 'http://127.0.0.1:11434').replace(/\/+$/, '') + '/v1'; const p = PROVIDERS[id]; const ai = (this.settings.get().ai) || {}; return String((p.urlField && ai[p.urlField]) || p.base).trim().replace(/\/+$/, ''); }
  model(id) { if (id === 'ollama') return String(((this.settings.get().ollama) || {}).model || '').trim(); const p = PROVIDERS[id]; const ai = (this.settings.get().ai) || {}; return String(ai[p.field] || p.model).trim(); }
  coolLeft(id) { return Math.max(0, (this.cool[id] || 0) - Date.now()); }
  _headers(id) {
    const h = { 'content-type': 'application/json' }; if (this.key(id)) h.authorization = 'Bearer ' + this.key(id);
    if (id === 'openrouter') { h['HTTP-Referer'] = 'https://www.youtube.com/@xerifetech'; h['X-Title'] = 'Assistant Lago'; }
    return h;
  }
  _err(id, status, text, retryAfter) {
    const n = PROVIDERS[id].name; let m = '';
    try { const j = JSON.parse(text); m = (j.error && (j.error.message || j.error.code)) || j.message || ''; } catch { m = String(text || '').slice(0, 160); }
    if (status === 401 || status === 403) return new CloudError(`O ${n} recusou a chave. Confira a chave em Ajustes → IA.`, status, id);
    if (status === 429) { this.cool[id] = Date.now() + Math.min(120, Math.max(20, +retryAfter || 60)) * 1000; return new CloudError(`Atingi o limite de uso do ${n} por agora.`, status, id); }
    if (status === 404 || status === 400) return new CloudError(`O ${n} não aceitou o modelo "${this.model(id)}": ${String(m).slice(0, 120)}`, status, id);
    if (status >= 500) { this.cool[id] = Date.now() + 30000; return new CloudError(`O ${n} está instável agora (${status}).`, status, id); }
    return new CloudError(`Erro do ${n} (${status}): ${String(m).slice(0, 120)}`, status, id);
  }
  async _post(id, body, timeout = 30000) {
    if (!this.key(id) && !PROVIDERS[id].local) throw new CloudError(`Cole a chave do ${PROVIDERS[id].name} em Ajustes → IA.`, 401, id);
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await this.fetch(this.base(id) + '/chat/completions', { method: 'POST', headers: this._headers(id), body: JSON.stringify(body), signal: ctl.signal });
      const txt = await r.text();
      if (!r.ok) throw this._err(id, r.status, txt, r.headers && r.headers.get && r.headers.get('retry-after'));
      let j; try { j = JSON.parse(txt); } catch { throw new CloudError(`O ${PROVIDERS[id].name} devolveu uma resposta inválida.`, 502, id); }
      if (j.error) throw this._err(id, +j.error.code || 500, JSON.stringify(j), 0);
      return j;
    } catch (e) {
      if (e instanceof CloudError) throw e;
      if (e && e.name === 'AbortError') throw new CloudError(`O ${PROVIDERS[id].name} demorou demais para responder.`, 408, id);
      this.lastWhy = why(e); throw new CloudError(`Sem conexão com o ${PROVIDERS[id].name}: ${this.lastWhy}.`, 0, id);
    } finally { clearTimeout(t); }
  }
  // histórico no formato do Gemini -> mensagens da OpenAI
  toMessages(history, system) {
    const m = []; if (system) m.push({ role: 'system', content: system });
    for (const h of history || []) m.push({ role: h.role === 'model' ? 'assistant' : 'user', content: (h.parts || []).map((x) => x.text || '').join('') });
    return m;
  }
  schema(s) { // Gemini aceita MAIÚSCULAS; a OpenAI quer JSON Schema em minúsculas
    if (Array.isArray(s)) return s.map((x) => this.schema(x)); if (!s || typeof s !== 'object') return s;
    const o = {}; for (const k of Object.keys(s)) o[k] = k === 'type' && typeof s[k] === 'string' ? s[k].toLowerCase() : this.schema(s[k]); return o;
  }
  async chat(id, history, { system = '', tools = [], execTool, maxTokens = 700 } = {}) {
    const model = this.model(id); const msgs = this.toMessages(history, system);
    const useTools = tools.length && !this.noTools[model] && typeof execTool === 'function';
    const defs = useTools ? tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: this.schema(t.parameters || { type: 'object', properties: {} }) } })) : null;
    for (let round = 0; round < 5; round++) {
      let j;
      try { j = await this._post(id, { model, messages: msgs, temperature: 0.5, max_tokens: maxTokens, ...(defs ? { tools: defs, tool_choice: 'auto' } : {}) }, id === 'ollama' ? 120000 : 30000); }
      catch (e) { if (defs && (e.status === 404 || e.status === 400) && /tool|function/i.test(e.message)) { this.noTools[model] = true; return this.chat(id, history, { system, tools: [], maxTokens }); } throw e; }
      this.last[id] = model; const msg = j.choices && j.choices[0] && j.choices[0].message; if (!msg) throw new CloudError(`O ${PROVIDERS[id].name} não devolveu resposta.`, 502, id);
      const calls = msg.tool_calls || [];
      if (!calls.length) return clean(msg.content);
      msgs.push({ role: 'assistant', content: msg.content || '', tool_calls: calls });
      for (const c of calls) {
        let args = {}; try { args = JSON.parse((c.function && c.function.arguments) || '{}'); } catch {}
        const out = await execTool(c.function.name, args);
        msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(out) });
      }
    }
    return 'Fiz o que pude, mas me perdi no meio do caminho. Pode repetir?';
  }
  async ask(id, prompt, { system = '', context = '', maxTokens = 500 } = {}) {
    const content = (context ? 'Use SOMENTE estas informações para responder:\n' + context + '\n\n' : '') + prompt;
    const j = await this._post(id, { model: this.model(id), messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content }], temperature: 0.3, max_tokens: maxTokens });
    this.last[id] = this.model(id); return clean(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
  }
  // resposta em JSON (para interpretar o pedido falado); devolve null se não vier JSON válido
  async json(id, prompt, timeout = 8000) {
    const j = await this._post(id, { model: this.model(id), messages: [{ role: 'user', content: prompt + '\n\nResponda SOMENTE com um objeto JSON, sem texto extra.' }], temperature: 0, max_tokens: 400 }, timeout);
    const t = clean(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content); const m = t.match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; }
  }
  async test(id) {
    if (!PROVIDERS[id]) return { ok: false, message: 'Provedor desconhecido.' }; if (!this.key(id) && !PROVIDERS[id].local) return { ok: false, message: `Cole a chave do ${PROVIDERS[id].name} primeiro.` };
    try { const t = await this.ask(id, 'Responda apenas com a palavra: funcionando', { maxTokens: 400 }); return { ok: true, message: `${PROVIDERS[id].name} funcionando (modelo ${this.model(id)}). Respondeu: ${(t || '').slice(0, 40)}` }; }
    catch (e) { return { ok: false, message: e.pt || e.message }; }
  }
  async models(id) {
    if (!this.key(id) && !PROVIDERS[id].local) throw new CloudError(`Cole a chave do ${PROVIDERS[id].name} primeiro.`, 401, id);
    let r, txt; try { r = await this.fetch(this.base(id) + '/models', { headers: this._headers(id) }); txt = await r.text(); } catch (e) { throw new CloudError(`Sem conexão com o ${PROVIDERS[id].name}: ${why(e)}.`, 0, id); }
     if (!r.ok) throw this._err(id, r.status, txt, 0);
    let j; try { j = JSON.parse(txt); } catch { j = {}; } let l = (j.data || []).map((m) => m.id).filter(Boolean);
    if (id === 'openrouter') l = l.filter((x) => /:free$/.test(x)); else l = l.filter((x) => !/whisper|tts|guard|embed|orpheus|playai/i.test(x));
    return l.sort();
  }
  // 1.14: reconhecimento de voz grátis pelo Groq (Whisper). wavB64 = áudio WAV 16 kHz em base64.
  canHear() { return !!this.key('groq') && !(this.coolLeft('groq-stt') > 0); }
  async transcribe(wavB64, name = 'Assistant Lago', timeout = 12000, lang = 'fr') {
    if (!this.key('groq')) throw new CloudError('Pour parler à la voix, collez la clé gratuite de Groq dans Réglages → IA et clés.', 401, 'groq');
    const fd = new FormData(); fd.append('file', new Blob([Buffer.from(wavB64, 'base64')], { type: 'audio/wav' }), 'fala.wav');
    fd.append('model', 'whisper-large-v3-turbo'); if (lang) fd.append('language', lang); // vazio = o Whisper descobre o idioma sozinho fd.append('response_format', 'json'); fd.append('temperature', '0');
    fd.append('prompt', `${name}, oi ${name}.`); // ajuda o Whisper a escrever o nome do assistente certo
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await this.fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + this.key('groq') }, body: fd, signal: ctl.signal });
      const txt = await r.text();
      if (!r.ok) { const e = this._err('groq', r.status, txt, r.headers && r.headers.get && r.headers.get('retry-after')); if (r.status === 429) { this.cool['groq-stt'] = this.cool.groq; delete this.cool.groq; } throw e; }
      let j = {}; try { j = JSON.parse(txt); } catch {}
      const out = String(j.text || '').trim(); this.last.stt = 'Groq Whisper';
      return /^(obrigad[oa] por assistir|legendas? pela comunidade|\.+)$/i.test(out) ? '' : out; // frases que o Whisper inventa no silêncio
    } catch (e) {
      if (e instanceof CloudError) throw e;
      if (e && e.name === 'AbortError') throw new CloudError('O Groq demorou demais para entender o áudio.', 408, 'groq');
      throw new CloudError('Sem conexão com o Groq: ' + why(e) + '.', 0, 'groq');
    } finally { clearTimeout(t); }
  }
}
module.exports = { CloudAI, PROVIDERS, IDS, CloudError };
