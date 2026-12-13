'use strict';
const { norm } = require('./text');
const { parseIntent } = require('./intents');
const { frToPt } = require('./i18n/fr-cmds'); // version française : commandes FR -> mots PT du moteur local
const { declarations } = require('./tools');
const { engineOrder } = require('./aiorder'); const { Gemini, friendly } = require('./gemini');

const YES = /^(sim|pode|pode sim|confirma|confirmo|confirmado|isso|isso mesmo|manda ver|claro|com certeza|positivo|ok|beleza|uhum|aham|vai|faz isso|fecha|pode ser|quero|desliga|reinicia|vamos|oui|oui vas y|vas y|d accord|confirme|je confirme|c est ca|exactement|bien sur|evidemment|ok pour moi|fais le|d accord pour|go)$/;
const NO = /^(nao|nao quero|cancela|cancelar|deixa|deixa quieto|esquece|melhor nao|negativo|nem pensar|para|pare|desiste|deixa pra la|non|non merci|annule|annuler|laisse|laisse tomber|oublie|pas maintenant|surtout pas|jamais|arrete)$/;

const REFINE = new Set(['youtube', 'spotify', 'abrir_site', 'abrir_app']); // 'pesquisar' (navegador) vai com as suas palavras exatas, sem a IA reescrever
const okUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /\./.test(x.hostname) && !/^(?:localhost|\d+\.\d+\.\d+\.\d+)$/.test(x.hostname); } catch { return false; } };
// Converte a decisão do Gemini em uma ação do Assistant Lago (ou null = manter a interpretação local).
function mapRefine(r, it) {
  if (!r || !r.acao || r.acao === 'manter') return null; const q = String(r.consulta || '').trim().slice(0, 200);
  switch (r.acao) {
    case 'youtube_musica': return q ? { tool: 'youtube', args: { consulta: q, modo: 'musica' } } : null;
    case 'youtube_video': return q ? { tool: 'youtube', args: { consulta: q, modo: 'video' } } : null;
    case 'youtube_canal': return q ? { tool: 'youtube', args: { consulta: q, modo: 'canal' } } : null;
    case 'google': return q ? { tool: 'pesquisar', args: { onde: 'google', consulta: q } } : null;
    case 'loja': { const onde = String(r.onde || '').toLowerCase().replace(/\s+/g, ''); return q && /^(amazon|shopee|mercadolivre|olx|maps)$/.test(onde) ? { tool: 'pesquisar', args: { onde, consulta: q } } : null; }
    case 'site': return okUrl(r.url) ? { tool: 'abrir_site', args: { url: r.url, site: String(r.nome || q || '') } } : null;
    case 'app': return r.nome ? { tool: 'abrir_app', args: { nome: String(r.nome).slice(0, 60) } } : null;
    default: return null;
  }
}
class Brain {
  constructor({ settings, tools, gemini, logger, emit, reminders, ollama, cloud }) {
    this.ollama = ollama; this.cloud = cloud; this.settings = settings; this.tools = tools; this.gemini = gemini; this.log = logger; this.emit = emit; this.reminders = reminders;
    this.pending = null; this.history = [];
  }
  system() {
    const n = this.settings.get().name; const now = new Date();
    return `Tu es ${n}, un assistant vocal qui tourne sur l'ordinateur Windows de l'utilisateur (style Alexa, mais avec le contrôle du PC). Réponds TOUJOURS en français, sur un ton sympathique et direct, avec des phrases courtes (le texte est lu à voix haute) : 3 phrases maximum, sans markdown, sans listes, sans emojis, sans URL. RÈGLE D'OR : tout se passe ici, dans l'assistant. Les musiques et vidéos se jouent dans le lecteur de ${n} (outil youtube) ; aux questions, explications et sujets tu réponds en parlant (utilise pesquisar_inteligente pour les faits d'actualité) — n'ouvre JAMAIS le navigateur, Google ou YouTube externe, sauf si l'utilisateur demande explicitement \"dans le navigateur\", \"sur Google\" ou \"ouvre le site\". Quand l'utilisateur demande une action sur l'ordinateur, utilise les outils disponibles au lieu d'expliquer comment faire. Pour les questions d'actualité, utilise pesquisar_inteligente. Pour raconter des histoires ou discuter, réponds normalement (tu peux être plus long). Les noms des outils et de leurs paramètres sont en portugais : c'est normal, ce sont les identifiants internes. Il est actuellement ${now.toLocaleString('fr-FR')}.`;
  }
  async exec(name, args = {}, { confirmed = false } = {}) {
    const t = this.tools[name]; if (!t) return { ok: false, message: `Não conheço a ação "${name}".` };
    if (!confirmed && this.settings.get().system.confirmDanger && t.confirmWhen) {
      const q = t.confirmWhen(args || {});
      if (q) { this.pending = { name, args, at: Date.now(), q }; this.emit('confirm', { text: q, name, args }); return { ok: false, confirm: true, message: q }; }
    }
    try { const r = await t.run(args || {}, {}); this.log.add('acao', `${name} ${JSON.stringify(args)}`, { ok: !!(r && r.ok) }); return r || { ok: true, message: 'Feito.' }; }
    catch (e) { this.log.add('erro', `${name}: ${e.message}`); return { ok: false, message: 'Não consegui fazer isso: ' + e.message }; }
  }
  // Acerta nomes de músicas/canais/sites. Prefere a IA que não gasta o Gemini; prazo curto: passou disso vale a leitura local.
  async refineWith(text, it) {
    const order = engineOrder({ settings: this.settings, gemini: this.gemini, ollama: this.ollama, cloud: this.cloud });
    const eng = order.find((e) => e === 'groq' || e === 'openrouter' || e === 'omniroute' || (e === 'gemini' && (!this.gemini.coolLeft || !this.gemini.coolLeft('chat'))));
    if (!eng) return null; let tm;
    const job = eng === 'gemini' ? this.gemini.refine(text, it) : this.cloud.json(eng, Gemini.refinePrompt(text, it) + '\nFormato: {"acao": "youtube_musica|youtube_video|youtube_canal|google|loja|site|app|manter", "consulta": "", "onde": "", "url": "", "nome": ""}', 3500);
    const r = await Promise.race([job.catch(() => null), new Promise((res) => { tm = setTimeout(() => res(null), eng === 'gemini' ? 1600 : 3500); })]); clearTimeout(tm); return r;
  }
  async answerConfirm(yes) {
    const p = this.pending; this.pending = null; this.emit('confirm', null);
    if (!p) return { ok: false, message: 'Não há nada para confirmar.' };
    if (!yes) return { ok: true, message: 'Tudo bem, cancelei.' };
    return this.exec(p.name, p.args, { confirmed: true });
  }
  customMatch(text) {
    const nt = norm(text); if (!nt) return null;
    for (const c of this.settings.get().customCommands || []) for (const ph of c.phrases || []) { const np = norm(ph); if (np && (nt === np || nt.startsWith(np + ' ') || nt.endsWith(' ' + np))) return c; }
    return null;
  }
  async runSteps(c, depth = 0) {
    const said = []; let last = null;
    for (const st of c.steps || []) {
      if (st.say) said.push(st.say);
      else if (st.tool) { last = await this.exec(st.tool, st.args || {}); if (last && last.message && !last.ok && last.confirm) { said.push(last.message); break; } }
      else if (st.wait) await new Promise((r) => setTimeout(r, Math.min(60, +st.wait) * 1000));
    }
    return { ok: true, message: said.join(' ') || `Rotina "${c.name}" executada.` };
  }
  async runRoutine(nome) {
    const n = norm(nome); const c = (this.settings.get().customCommands || []).find((x) => norm(x.name) === n || (x.phrases || []).some((p) => norm(p) === n));
    return c ? this.runSteps(c) : { ok: false, message: `Não achei a rotina "${nome}".` };
  }
  // Entrada única para voz e texto.
  async handle(text, { source = 'voz' } = {}) {
    text = String(text || '').trim(); if (!text) return { ok: false, message: '' };
    this.log.add('usuario', text, { source });
    if (this.pending && Date.now() - this.pending.at > 40000) { this.pending = null; this.emit('confirm', null); }
    if (this.pending) {
      const n = norm(text);
      if (YES.test(n)) return this._done(await this.answerConfirm(true));
      if (NO.test(n)) return this._done(await this.answerConfirm(false));
      this.pending = null; this.emit('confirm', null);
    }
    const c = this.customMatch(text); if (c) return this._done(await this.runSteps(c));
    const it = parseIntent(frToPt(text)) || parseIntent(text);
    if (it && this.tools[it.tool]) {
      let use = it; // Gemini só entra para acertar a busca exata (nomes de músicas, canais, sites...); a transcrição é local
      if (REFINE.has(it.tool) && this.settings.get().gemini.refine === true) {
        const r = await this.refineWith(text, it); const m = mapRefine(r, it); if (m && this.tools[m.tool]) { use = m; this.log.add('aviso', `busca refinada: ${JSON.stringify(it.args)} -> ${JSON.stringify(m.args)}`); }
      }
      return this._done(await this.exec(use.tool, use.args), use.tool);
    }
    const order = engineOrder({ settings: this.settings, gemini: this.gemini, ollama: this.ollama, cloud: this.cloud });
    const decl = this.pickTools(text); let toolRan = null; // 1.14: manda só as ferramentas que têm a ver com o pedido (a lista inteira estourava o limite grátis do Groq)
    const execTool = async (n, a) => { const r = await this.exec(n, a); toolRan = r; return { ok: !!r.ok, message: r.message, ...(r.confirm ? { aguardando_confirmacao: true } : {}) }; };
    if (!order.length) return this._done({ ok: false, message: 'Esse pedido eu só entendo com uma IA. Cole uma chave (Groq, OpenRouter ou Gemini) ou instale uma IA local na aba "IAs".' });
    let lastErr = null;
    for (const eng of order) {
      try {
        let reply;
        if (eng === 'gemini') reply = await this.gemini.interpret({ text, history: this.history, tools: declarations(this.tools), system: this.system(), execTool: async (n, a) => { const r = await this.exec(n, a); return { ok: !!r.ok, message: r.message, ...(r.confirm ? { aguardando_confirmacao: true } : {}) }; } });
        else if (eng === 'local') { try { reply = await this.cloud.chat('ollama', [...this.history, { role: 'user', parts: [{ text }] }], { system: this.system(), tools: decl, execTool }); } catch (e) { if (toolRan) throw e; reply = await this.ollama.chat([...this.history, { role: 'user', parts: [{ text }] }], { system: this.system() }); } } // IA local agora também executa ações
        else reply = await this.cloud.chat(eng, [...this.history, { role: 'user', parts: [{ text }] }], { system: this.system(), tools: decl, execTool });
        this.lastEngine = eng; try { this.emit('ai:used', { engine: eng, model: eng === 'local' ? this.ollama.cfg().model : eng === 'gemini' ? this.gemini.lastModel || '' : this.cloud.model(eng) }); } catch {}
        this.history.push({ role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: reply || 'Ok.' }] }); this.history = this.history.slice(-16);
        return this._done({ ok: true, message: this.pending ? this.pending.q : reply || 'Pronto.', confirm: !!this.pending });
      } catch (e) { lastErr = e; if (this.log) this.log.add('aviso', `${eng} falhou: ${e.message}`); if (toolRan) return this._done(toolRan); } // a ação já foi feita: responde com o resultado dela em vez de pedir de novo para outra IA
    }
    return this._done({ ok: false, message: lastErr && lastErr.pt ? lastErr.pt : friendly(lastErr || new Error('sem IA')) });
  }
  pickTools(text, max = 14) {
    const { fold } = require('./text'); const words = new Set(fold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
    const CORE = ['abrir_app', 'abrir_site', 'pesquisar', 'status_sistema', 'lembrete', 'volume', 'interface'];
    const scored = Object.values(this.tools).map((t) => { const hay = fold(t.name.replace(/_/g, ' ') + ' ' + t.description); let s = 0; for (const w of words) if (hay.includes(w.slice(0, Math.max(4, w.length - 2)))) s += hay.split(' ').includes(w) ? 2 : 1; return [t, s]; }).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t.name);
    const names = [...new Set([...scored.slice(0, max), ...CORE])].filter((n) => this.tools[n]);
    return declarations(Object.fromEntries(names.map((n) => [n, this.tools[n]])));
  }
  _done(r, tool) { const out = { ok: !!r.ok, reply: r.message || '', confirm: !!r.confirm, tool, data: r.data }; this.log.add('zeus', out.reply, { tool }); return out; }
}
module.exports = { Brain, YES, NO, mapRefine };
