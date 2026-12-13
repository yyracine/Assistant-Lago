'use strict';
const DEFAULT_BASE = 'https://generativelanguage.googleapis.com';

function friendly(e) {
  const m = String(e.message || e);
  if (e.name === 'AbortError') return 'O Gemini demorou demais para responder.';
  if (e.status === 400 && /API key/i.test(m)) return 'A chave do Gemini parece inválida. Confira em Ajustes.';
  if (e.status === 401 || e.status === 403) return 'O Gemini recusou a chave (sem permissão). Confira a chave em Ajustes.';
  if (e.status === 429) return 'Atingi o limite de uso do Gemini por agora. Tente de novo em instantes.';
  if (e.status >= 500) return 'O Gemini está instável agora (' + (e.model ? e.model + ': ' : '') + String(m).slice(0, 120) + '). Use "Escolher modelos automaticamente" em Ajustes.';
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(m)) return 'Sem conexão com a internet para falar com o Gemini.';
  return 'Erro do Gemini: ' + m;
}

class Gemini {
  constructor({ settings, fetchImpl = fetch }) { this.settings = settings; this.fetch = fetchImpl; this.override = {}; this.cool = {}; this.byModel = {}; this.usage = { day: '', transcribe: 0, chat: 0, tts: 0, limit: 0 }; }
  _count(kind, limited) { const d = new Date().toDateString(); if (this.usage.day !== d) this.usage = { day: d, transcribe: 0, chat: 0, tts: 0, limit: 0 }; if (limited) this.usage.limit++; else this.usage[kind] = (this.usage[kind] || 0) + 1; if (this.onUsage) try { this.onUsage(this.usage); } catch {} }
  // quanto falta (ms) até algum modelo desse tipo voltar a ficar disponível; 0 = pode chamar agora
  coolLeft(kind) { const now = Date.now(); const names = new Set([this.model(kind)]); (this._cands || []).forEach((n) => { if (this._fits(kind, n)) names.add(n); }); let min = Infinity; for (const n of names) min = Math.min(min, Math.max(0, (this.cool[n] || 0) - now)); return min === Infinity ? 0 : min; }
  // o modelo serve para esse tipo de tarefa? ("text" aceita também Gemma, que não tem ferramentas nem instrução de sistema)
  _fits(kind, n) {
    const bad = /(image|live|audio|embedding|robotics|computer|veo|imagen|aqa|learnlm|vision|thinking|native|deep-research|-tts|tts-)/;
    if (kind === 'tts') return /tts/.test(n);
    if (/^gemma/.test(n)) return kind === 'text' && !/(vision|it-qat)/.test(n) && !/\b(1b|270m)\b/.test(n);
    return /^gemini/.test(n) && /(flash|pro)/.test(n) && !bad.test(n) && !(kind === 'transcribe' && /pro/.test(n));
  }
  stats() { return Object.entries(this.byModel || {}).map(([m, v]) => ({ model: m, ok: v.ok || 0, limited: v.limited || 0, coolSec: Math.ceil(Math.max(0, (this.cool[m] || 0) - Date.now()) / 1000) })).sort((x, y) => y.ok - x.ok); }
  key() { return this.settings.secret('gemini'); }
  off() { return (this.settings.get().gemini || {}).off !== false; } // 1.14: Gemini desativado provisoriamente
  hasKey() { return !this.off() && !!this.key(); }
  base() { return (this.settings.get().gemini.baseUrl || DEFAULT_BASE).replace(/\/$/, ''); }
  model(kind) { if (kind === 'text') kind = 'chat'; const g = this.settings.get().gemini; return this.override[kind] || (kind === 'tts' ? g.modelTts : kind === 'transcribe' ? g.modelTranscribe : g.modelChat); }

  async _req(method, path, body, timeout = 45000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await this.fetch(this.base() + path, { method, headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key() }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
      const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
      if (!r.ok) { const e = new Error(j?.error?.message || 'HTTP ' + r.status); e.status = r.status;
        const raw = JSON.stringify(j || {}); const rd = (raw.match(/"retryDelay"\s*:\s*"([\d.]+)s"/) || raw.match(/retry in ([\d.]+)s/i) || [])[1]; if (rd) e.retryMs = Math.ceil(parseFloat(rd) * 1000); e.daily = /PerDay|per day|daily/i.test(raw); throw e; }
      return j;
    } finally { clearTimeout(t); }
  }
  async listModels() {
    const j = await this._req('GET', '/v1beta/models?pageSize=200'); const out = [];
    for (const m of j.models || []) if ((m.supportedGenerationMethods || []).includes('generateContent')) out.push(m.name.replace(/^models\//, ''));
    return out;
  }
  async resolveModel(kind) {
    const all = await this.listModels();
    const ver = (n) => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    let c;
    if (kind === 'tts') c = all.filter((n) => /tts/.test(n) && /flash/.test(n));
    else c = all.filter((n) => /^gemini-[\d.]+-flash(-latest)?$/.test(n) || /^gemini-flash-latest$/.test(n));
    if (!c.length && kind !== 'tts') c = all.filter((n) => /flash/.test(n) && !/(lite|tts|image|live|audio|thinking|exp|robotics|embedding)/.test(n));
    c.sort((a, b) => ver(b) - ver(a) || a.length - b.length);
    return c[0] || null;
  }
  // Modelos "pensantes" (2.5, 3.x...) gastam o limite de saída pensando e devolvem texto vazio: desliga o raciocínio
  // nas tarefas rápidas. Se o modelo não aceitar (ex.: Pro), tenta de novo sem esse ajuste.
  _prep(kind, body, model = '') {
    if (kind === 'tts') return body;
    if (/^gemma/.test(model)) { // Gemma: sem instrução de sistema, ferramentas, raciocínio nem JSON forçado
      const b = { ...body }; const sys = b.systemInstruction?.parts?.map((x) => x.text).join('\n'); delete b.systemInstruction; delete b.tools;
      if (sys && b.contents && b.contents[0]) b.contents = [{ ...b.contents[0], parts: [{ text: sys + '\n\n' }, ...b.contents[0].parts] }, ...b.contents.slice(1)];
      const gc = { ...(b.generationConfig || {}) }; delete gc.thinkingConfig; delete gc.responseMimeType; delete gc.responseSchema; b.generationConfig = gc; return b;
    }
    const gc = { ...(body.generationConfig || {}) }; gc.thinkingConfig = { thinkingBudget: 0 };
    return { ...body, generationConfig: gc };
  }
  async _send(kind, model, body, timeout) {
    const path = `/v1beta/models/${encodeURIComponent(model)}:generateContent`; const b = this._prep(kind, body, model); const bm = (this.byModel[model] = this.byModel[model] || { ok: 0, limited: 0 });
    const strip = () => { const gc = { ...(b.generationConfig || {}) }; delete gc.thinkingConfig; return { ...b, generationConfig: gc }; };
    try { const t0 = Date.now(); const r0 = await this._req('POST', path, b, timeout); this._count(kind); bm.ok++; const ms = Date.now() - t0; bm.ms = bm.ms ? Math.round(bm.ms * 0.7 + ms * 0.3) : ms; return r0; }
    catch (e) {
      e.model = model; if (e.status === 429) { this._count(kind, true); bm.limited++; }
      // alguns modelos (Pro, 3.x...) recusam ou falham com o ajuste de raciocínio: repete sem ele
      if (b.generationConfig && b.generationConfig.thinkingConfig && (e.status === 400 || e.status >= 500)) { try { return await this._req('POST', path, strip(), timeout); } catch (e2) { e2.model = model; throw e2; } }
      throw e;
    }
  }
  // Candidatos em ordem de confiança: modelos estáveis e rápidos primeiro (os "novos/preview" têm cota mínima na chave grátis
  // e costumam travar), depois os demais do mais novo para o mais antigo.
  async candidates(kind) {
    if (!this._cands) { this._cands = await this.listModels(); this._candsAt = Date.now(); }
    else if (Date.now() - this._candsAt > 600000 && !this._refreshing) { this._refreshing = true; this._candsAt = Date.now(); this.listModels().then((l) => { this._cands = l; }).catch(() => {}).finally(() => { this._refreshing = false; }); } // atualiza a lista em segundo plano (não atrasa o comando)
    const ver = (n) => { const m = n.match(/(?:gemini|gemma)-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    const c = this._cands.filter((n) => this._fits(kind, n));
    const PREF = kind === 'tts' ? [/^gemini-2\.5-flash-preview-tts$/, /^gemini-2\.5-flash-tts$/, /^gemini-2\.5-pro-preview-tts$/]
      : kind === 'transcribe' ? [/^gemini-2\.5-flash-lite$/, /^gemini-2\.5-flash$/, /^gemini-flash-lite-latest$/, /^gemini-flash-latest$/, /^gemini-2\.0-flash$/, /^gemini-2\.0-flash-lite$/]
      : [/^gemini-2\.5-flash$/, /^gemini-flash-latest$/, /^gemini-2\.5-flash-lite$/, /^gemini-flash-lite-latest$/, /^gemini-2\.0-flash$/, /^gemini-2\.0-flash-lite$/];
    const pi = (n) => { const i = PREF.findIndex((r) => r.test(n)); return i < 0 ? 99 : i; };
    const rank = (n) => (/^gemma/.test(n) ? 200 : 0) + (/preview|exp/.test(n) ? 100 : 0) + (/lite/.test(n) ? 10 : 0) + (/pro/.test(n) ? 5 : 0);
    return c.sort((a, b) => pi(a) - pi(b) || rank(a) - rank(b) || ver(b) - ver(a) || a.length - b.length);
  }
  _retryable(e) { return e.name === 'AbortError' || e.status === 404 || e.status === 429 || e.status === 400 || e.status >= 500 || /not found|no longer available|deprecated|not supported/i.test(e.message || ''); }
  // Rodízio: usa todos os modelos grátis da chave. Cada modelo tem a própria cota diária/por minuto: quando um limita, o próximo assume;
  // com "balanceamento" ligado, também reveza entre os melhores para a cota de nenhum acabar cedo.
  async generate(kind, body) {
    const T = kind === 'transcribe' ? 7000 : 30000; const first = this.model(kind); let last; const cooled = (m) => (this.cool[m] || 0) > Date.now();
    let all = [first]; try { all = [...new Set([first, ...(await this.candidates(kind))])]; } catch {}
    let order = all.filter((m) => !cooled(m));
    if (this.settings.get().gemini.balance !== false && kind !== 'tts' && order.length > 1) {
      let top = order.slice(0, Math.min(6, order.length)); { const known = top.map((m) => this.byModel[m] && this.byModel[m].ms).filter(Boolean); if (known.length) { const best = Math.min(...known); top = top.filter((m) => !(this.byModel[m] && this.byModel[m].ms > best * 2 + 500)); } if (!top.length) top = order.slice(0, 1); } const used = (m) => (this.byModel[m] ? this.byModel[m].ok : 0);
      const sorted = top.map((m, i) => ({ m, i })).sort((x, y) => used(x.m) - used(y.m) || x.i - y.i).map((x) => x.m); order = [...sorted, ...order.filter((m) => !sorted.includes(m))];
    }
    const fail = (m, e) => { last = e; e.model = e.model || m; if (!this._retryable(e)) throw e; this.cool[m] = Date.now() + (e.status === 429 ? (e.daily ? 3 * 3600000 : Math.min(Math.max(e.retryMs || 60000, 5000), 120000)) : 30000); };
    let n = 0;
    for (const m of order) {
      if (n++ >= 10) break;
      try { const r = await this._send(kind, m, body, n === 1 ? T : (kind === 'transcribe' ? 6000 : 12000)); if (m !== first && (n > 1 || cooled(first))) { const k2 = kind === 'text' ? 'chat' : kind; this.override[k2] = m; if (this.onResolve) try { this.onResolve(k2, m); } catch {} } this.lastModel = m; return r; }
      catch (e) { fail(m, e); }
    }
    if (!last) { const left = this.coolLeft(kind); const e = new Error('Todos os modelos gratuitos atingiram o limite por agora.'); e.status = 429; e.retryMs = left; e.model = first; throw e; }
    throw last;
  }
  // Procura de verdade os modelos que respondem (e rápido) para o botão "Escolher modelos automaticamente".
  async autoPick() {
    const res = {}; const tried = {}; const { pcm16ToWav } = require('../renderer/vad');
    const silent = Buffer.from(pcm16ToWav(Buffer.alloc(16000 * 2), 16000)).toString('base64');
    const probe = { chat: { contents: [{ role: 'user', parts: [{ text: 'Responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 256 } },
      transcribe: { contents: [{ role: 'user', parts: [{ text: 'Transcris l’audio en français. S’il n’y a pas de parole, réponds : [vide]' }, { inline_data: { mime_type: 'audio/wav', data: silent } }] }], generationConfig: { maxOutputTokens: 256 } },
      tts: { contents: [{ parts: [{ text: 'Diga: ok' }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } } } };
    for (const kind of ['chat', 'transcribe', 'tts']) {
      tried[kind] = [];
      for (const m of (await this.candidates(kind)).slice(0, 6)) {
        const t0 = Date.now();
        try { const j = await this._send(kind, m, probe[kind], 12000); const ok = (j.candidates?.[0]?.content?.parts || []).some((x) => x.text || x.inlineData || x.inline_data); if (ok) { res[kind] = m; break; } tried[kind].push(m + ': resposta vazia'); }
        catch (e) { tried[kind].push(m + ': ' + (e.name === 'AbortError' ? 'demorou mais de 12 s' : (e.status || '') + ' ' + String(e.message).slice(0, 70))); }
        void t0;
      }
    }
    return { res, tried };
  }
  async transcribe(wavB64, name = 'Assistant Lago') {
    const j = await this.generate('transcribe', {
      contents: [{ role: 'user', parts: [{ text: `Transcris en français. Nom de l'assistant : "${name}". Sans parole humaine claire : [vide]. Uniquement la transcription.` }, { inline_data: { mime_type: 'audio/wav', data: wavB64 } }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 512 },
    });
    const t = (j.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
    return /^\[?\s*(?:vazio|vide)\s*\]?\.?$/i.test(t) ? '' : t;
  }
  // Entende o pedido de busca/abrir (a transcrição pode ter erros) e devolve a ação exata. Rápido: 1 chamada de texto, até ~8 s.
  static refinePrompt(text, local = {}) {
    return `Demande dictée en français (la transcription peut contenir des erreurs sur les noms propres) : "${text}"\nInterprétation simple déjà faite : ${JSON.stringify(local)}\n\nDécide l'action EXACTE en corrigeant les noms d'artistes, de morceaux, de chaînes, de jeux et de sites grâce à tes connaissances.\n- youtube_musica: jouer un morceau (requête au format "Artiste - Titre" quand tu le sais)\n- youtube_video: regarder une vidéo précise (requête avec le titre/sujet exact)\n- youtube_canal: ouvrir une chaîne YouTube (requête = nom de la chaîne)\n- google: chercher sur Google (requête optimisée)\n- loja: chercher sur amazon, shopee, mercadolivre, olx ou maps (champ onde + requête)\n- site: ouvrir un site par son nom (url officielle complète avec https:// si tu es sûr)\n- app: ouvrir un programme Windows (champ nome)\n- manter: l'interprétation simple est déjà correcte`;
  }
  async refine(text, local = {}) {
    const body = { contents: [{ role: 'user', parts: [{ text: Gemini.refinePrompt(text, local) }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 512, responseMimeType: 'application/json', responseSchema: { type: 'OBJECT', properties: { acao: { type: 'STRING', enum: ['youtube_musica', 'youtube_video', 'youtube_canal', 'google', 'loja', 'site', 'app', 'manter'] }, consulta: { type: 'STRING' }, onde: { type: 'STRING' }, url: { type: 'STRING' }, nome: { type: 'STRING' } }, required: ['acao'] } } };
    const tryModel = async (m) => this._send('chat', m, body, 8000);
    let j; const first = this.model('chat');
    try { j = await tryModel(first); } catch (e) { if (!this._retryable(e)) return null; const alt = (await this.candidates('chat').catch(() => [])).find((m) => m !== first && (this.cool[m] || 0) < Date.now()); if (!alt) return null; try { j = await tryModel(alt); } catch { return null; } }
    const t = (j.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join(''); try { return JSON.parse(t); } catch { return null; }
  }
  async interpret({ text, history = [], tools = [], execTool, system }) {
    const contents = [...history, { role: 'user', parts: [{ text }] }];
    for (let round = 0; round < 5; round++) {
      const j = await this.generate('chat', { systemInstruction: { parts: [{ text: system }] }, contents, tools: tools.length ? [{ functionDeclarations: tools }] : undefined, generationConfig: { temperature: 0.5, maxOutputTokens: 2048 } });
      const cand = j.candidates?.[0]; const parts = cand?.content?.parts || []; const calls = parts.filter((p) => p.functionCall);
      if (!calls.length) return (parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('') || '').trim();
      contents.push(cand.content);
      const resp = [];
      for (const c of calls) { const out = await execTool(c.functionCall.name, c.functionCall.args || {}); resp.push({ functionResponse: { name: c.functionCall.name, response: { result: out } } }); }
      contents.push({ role: 'user', parts: resp });
    }
    return 'J’ai fait ce que j’ai pu, mais je me suis perdue en route. Tu peux répéter ?';
  }
  async ask(prompt, { grounded = false, system = '' } = {}) {
    const j = await this.generate(grounded ? 'chat' : 'text', { systemInstruction: system ? { parts: [{ text: system }] } : undefined, contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: grounded ? [{ google_search: {} }] : undefined, generationConfig: { temperature: 0.4, maxOutputTokens: 2048 } });
    return (j.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
  }
  async askImage(prompt, jpegB64) {
    const j = await this.generate('chat', { contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: jpegB64 } }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 1024 } });
    return (j.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
  }
  async tts(text, voiceName = 'Kore') {
    const j = await this.generate('tts', { contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } } });
    const p = (j.candidates?.[0]?.content?.parts || []).find((x) => x.inlineData || x.inline_data); const d = p && (p.inlineData || p.inline_data);
    if (!d || !d.data) throw new Error('O Gemini não devolveu áudio.');
    const mt = d.mimeType || d.mime_type || ''; const rate = parseInt((mt.match(/rate=(\d+)/) || [])[1] || '24000', 10);
    return { pcmB64: d.data, rate };
  }
}

// Teste real, de ponta a ponta: lista modelos, conversa, voz (TTS) e transcrição (usa o áudio gerado pelo próprio TTS).
Gemini.prototype.selfTest = async function (name = 'Assistant Lago') {
  const out = []; const add = (step, ok, message, model) => out.push({ step, ok, message, model });
  if (!this.hasKey()) { add('Chave', false, 'Cole a chave do Gemini e salve.'); return out; }
  try { const l = await this.listModels(); add('Chave e modelos', true, l.length + ' modelos disponíveis para sua chave.'); }
  catch (e) { add('Chave e modelos', false, friendly(e)); return out; }
  try { const t = await this.ask('Responda apenas com a palavra: funcionando'); add('Conversa', !!t, t ? 'Respondeu: ' + t.slice(0, 40) : 'Resposta vazia.', this.model('chat')); } catch (e) { add('Conversa', false, friendly(e), this.model('chat')); }
  let wav = null;
  try { const r = await this.tts('Oi ' + name + ', abre o youtube'); const { pcm16ToWav } = require('../renderer/vad'); wav = Buffer.from(pcm16ToWav(Buffer.from(r.pcmB64, 'base64'), r.rate)).toString('base64'); add('Voz (TTS)', true, 'Gerou áudio de resposta.', this.model('tts')); }
  catch (e) { add('Voz (TTS)', false, friendly(e) + ' (sem isso o Assistant Lago responde com a voz do Windows)', this.model('tts')); }
  if (wav) { try { const t = await this.transcribe(wav, name); add('Transcrição (te ouvir)', !!t, t ? 'Entendeu: “' + t.slice(0, 60) + '”' : 'Voltou vazio.', this.model('transcribe')); } catch (e) { add('Transcrição (te ouvir)', false, friendly(e), this.model('transcribe')); } }
  else { try { const { pcm16ToWav } = require('../renderer/vad'); const n = 16000; const b = Buffer.alloc(n * 2); const w = Buffer.from(pcm16ToWav(b, 16000)).toString('base64'); await this.transcribe(w, name); add('Transcrição (te ouvir)', true, 'Aceitou áudio.', this.model('transcribe')); } catch (e) { add('Transcrição (te ouvir)', false, friendly(e), this.model('transcribe')); } }
  return out;
};
module.exports = { Gemini, friendly };
