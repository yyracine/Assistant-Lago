'use strict';
// Qual IA responde primeiro. Motores: groq, openrouter, local (Ollama) e gemini.
// ai.provider:
//   auto         = economiza o Gemini: Groq → OpenRouter → IA local → Gemini (o Gemini fica de reserva)
//   gemini-first = Gemini enquanto tiver cota; depois as outras
//   local-first  = IA local → Groq → OpenRouter → Gemini
//   gemini | local | groq | openrouter = só aquela (groq/openrouter ainda caem no Gemini se "reserva" estiver ligada)
function engineOrder({ settings, gemini, ollama, cloud, forSearch = false, preferLocal = false }) {
  const ai = (settings.get().ai) || {}; const p = ai.provider || 'auto';
  const gOk = !!(gemini && gemini.hasKey()); const gFree = gOk && !(gemini.coolLeft && gemini.coolLeft('chat') > 0);
  const lOk = !!(ollama && ollama.enabled());
  const cOk = (id) => !!(cloud && cloud.enabled(id) && !(cloud.coolLeft && cloud.coolLeft(id) > 0));
  const avail = { gemini: gOk, local: lOk, groq: cOk('groq'), openrouter: cOk('openrouter'), omniroute: cOk('omniroute') };
  let o;
  if (p === 'gemini') o = ['gemini'];
  else if (p === 'local') o = ['local'];
  else if (p === 'groq' || p === 'openrouter' || p === 'omniroute') o = ai.fallback === false ? [p] : [p, ...['omniroute', 'groq', 'openrouter', 'local', 'gemini'].filter((e) => e !== p)];
  else if (p === 'local-first') o = ['local', 'omniroute', 'groq', 'openrouter', 'gemini'];
  else if (p === 'gemini-first') o = gFree ? ['gemini', 'omniroute', 'groq', 'openrouter', 'local'] : ['omniroute', 'groq', 'openrouter', 'local', 'gemini'];
  else o = ['omniroute', 'groq', 'openrouter', 'local', 'gemini'];
  o = o.filter((e) => avail[e]);
  // pesquisa na web só o Gemini faz: ele vai na frente nessas perguntas (se estiver ligado em Ajustes)
  if (forSearch && ai.searchGemini !== false && gFree && o.includes('gemini') && p !== 'local' && p !== 'groq' && p !== 'openrouter') o = ['gemini', ...o.filter((e) => e !== 'gemini')];
  // logs e scripts do Windows: se tiver IA local, ela vai na frente (nada sai do computador)
  if (preferLocal && o.includes('local')) o = ['local', ...o.filter((e) => e !== 'local')];
  return o;
}

// Pergunta simples (sem ferramentas) à primeira IA disponível. grounded = com pesquisa na web (só o Gemini).
async function askAny(ctx, prompt, { system = '', grounded = false, context = '', preferLocal = false } = {}) {
  const { gemini, ollama, cloud } = ctx; let lastErr = null; const used = (engine, model) => { try { ctx.emit && ctx.emit('ai:used', { engine, model: model || '' }); } catch {} };
  for (const eng of engineOrder({ ...ctx, forSearch: grounded, preferLocal })) {
    try {
      if (eng === 'gemini') { const t = await gemini.ask(prompt, { grounded, system }); if (t) { used('gemini', gemini.lastModel); return { ok: true, text: t, engine: eng }; } }
      else if (eng === 'local') { const t = await ollama.ask(prompt, { system, context }); if (t) { used('local', ollama.cfg().model); return { ok: true, text: t, engine: eng }; } }
      else { const t = await cloud.ask(eng, prompt, { system, context }); if (t) { used(eng, cloud.model(eng)); return { ok: true, text: t, engine: eng }; } }
    } catch (e) { lastErr = e; }
  }
  return { ok: false, text: '', error: lastErr };
}
module.exports = { engineOrder, askAny };
