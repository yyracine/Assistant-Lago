'use strict';
// IA local opcional (Ollama, código aberto): roda no próprio computador, sem cota e sem internet.
// Instale em ollama.com e baixe um modelo (ex.: "ollama pull llama3.2"); depois informe o nome do modelo em Ajustes.
class Ollama {
  constructor({ settings, fetchImpl = fetch }) { this.settings = settings; this.fetch = fetchImpl; }
  cfg() { const o = (this.settings.get().ollama) || {}; return { url: String(o.url || 'http://127.0.0.1:11434').replace(/\/$/, ''), model: String(o.model || '').trim() }; }
  enabled() { return !!this.cfg().model; }
  async _j(path, body, timeout = 60000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try { const r = await this.fetch(this.cfg().url + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
      if (!r.ok) throw new Error('Ollama respondeu ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  async models() { const j = await this._j('/api/tags', null, 4000); return (j.models || []).map((m) => m.name); }
  // context: texto de apoio (ex.: trecho da Wikipédia) para a resposta ficar fiel à fonte
  async ask(prompt, { system = '', context = '' } = {}) {
    const msgs = []; if (system) msgs.push({ role: 'system', content: system });
    msgs.push({ role: 'user', content: (context ? 'Use SOMENTE estas informações para responder:\n' + context + '\n\n' : '') + prompt });
    const j = await this._j('/api/chat', { model: this.cfg().model, messages: msgs, stream: false, think: false, options: { temperature: 0.3, num_predict: 300 } });
    return String((j.message && j.message.content) || '').trim();
  }
}
// conversa com histórico (formato do Gemini: {role:'user'|'model', parts:[{text}]})
Ollama.prototype.chat = async function (history, { system = '' } = {}) {
  const msgs = []; if (system) msgs.push({ role: 'system', content: system });
  for (const h of history || []) msgs.push({ role: h.role === 'model' ? 'assistant' : 'user', content: (h.parts || []).map((x) => x.text || '').join('') });
  const j = await this._j('/api/chat', { model: this.cfg().model, messages: msgs, stream: false, think: false, keep_alive: '30m', options: { temperature: 0.5, num_predict: 400 } });
  return String((j.message && j.message.content) || '').trim();
};
module.exports = { Ollama };
