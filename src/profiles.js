'use strict';
// Perfis de ambiente (macros de setup): um clique prepara o Windows para um cenário.
const path = require('path');
const HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'; const BALANCED = '381b4222-f694-41f0-9685-ff5bb260df2e';

// Passos: { t: tipo, v: valor, a: argumentos extras }. O usuário pode editar tudo na tela.
const DEFAULTS = [
  { id: 'gravacao', name: 'Modo Gravação', icon: '🎬', warn: 'Vou fechar o Chrome e o Edge, liberar memória, silenciar o Windows e ligar o Modo Foco (sem notificações). Continuar?', steps: [
    { t: 'close', v: 'chrome.exe' }, { t: 'close', v: 'msedge.exe' }, { t: 'boost' }, { t: 'focus', v: 120 }, { t: 'volume', v: 0 }, { t: 'app', v: 'obs' }, { t: 'say', v: 'Modo gravação pronto. Boa gravação!' }] },
  { id: 'manutencao', name: 'Modo Manutenção', icon: '🛠️', warn: '', steps: [
    { t: 'open', v: 'diskmgmt.msc' }, { t: 'open', v: 'devmgmt.msc' }, { t: 'open', v: '%USERPROFILE%\\Downloads' }, { t: 'say', v: 'Ferramentas de manutenção abertas.' }] },
  { id: 'jogo', name: 'Modo Jogo', icon: '🎮', warn: '', steps: [{ t: 'gamer', v: true }, { t: 'power', v: 'alto' }, { t: 'focus', v: 180 }, { t: 'say', v: 'Modo jogo ligado.' }] },
  { id: 'normal', name: 'Voltar ao normal', icon: '↩️', warn: '', steps: [{ t: 'unfocus' }, { t: 'gamer', v: false }, { t: 'power', v: 'equilibrado' }, { t: 'volume', v: 40 }, { t: 'say', v: 'Tudo de volta ao normal.' }] },
];
const TYPES = { app: 'Abrir programa', site: 'Abrir site', open: 'Abrir pasta/arquivo', close: 'Fechar programa', boost: 'PC Boost', focus: 'Modo Foco (minutos)', unfocus: 'Desligar Modo Foco', gamer: 'Modo gamer', volume: 'Volume (0-100)', power: 'Plano de energia', say: 'Falar', wait: 'Esperar (segundos)', tool: 'Ferramenta do Assistant Lago' };
function cleanProfile(p) {
  const steps = (Array.isArray(p.steps) ? p.steps : []).filter((s) => s && TYPES[s.t]).slice(0, 40).map((s) => ({ t: s.t, ...(s.v !== undefined ? { v: s.v } : {}), ...(s.a ? { a: s.a } : {}) }));
  return { id: String(p.id || Date.now().toString(36)).replace(/[^\w-]/g, '').slice(0, 30), name: String(p.name || 'Perfil').trim().slice(0, 40) || 'Perfil', icon: String(p.icon || '⚙️').slice(0, 4), warn: String(p.warn || '').slice(0, 300), steps };
}
const expandEnv = (s, env = process.env) => String(s).replace(/%([^%]+)%/g, (_m, k) => env[k] || '');
// d: { openApp, openSite, openPath, close, boost, focusStart, focusStop, gamer, setVolume, power, say, tool, sleep }
async function runProfile(p, d) {
  const log = []; let okN = 0;
  for (const s of p.steps || []) {
    try {
      let r = { ok: true };
      switch (s.t) {
        case 'app': r = await d.openApp(String(s.v)); break; case 'site': r = await d.openSite(String(s.v)); break; case 'open': r = await d.openPath(expandEnv(s.v)); break;
        case 'close': { const n = await d.close([String(s.v)]); r = { ok: true, message: n.length ? `${s.v} fechado` : `${s.v} não estava aberto` }; break; }
        case 'boost': r = await d.boost(); break; case 'focus': r = await d.focusStart(Number(s.v) || 25); break; case 'unfocus': r = await d.focusStop(); break;
        case 'gamer': r = await d.gamer(s.v !== false); break; case 'volume': r = await d.setVolume(Number(s.v)); break; case 'power': r = await d.power(String(s.v)); break;
        case 'say': await d.say(String(s.v)); r = { ok: true }; break; case 'wait': await d.sleep(Math.min(600, Number(s.v) || 1) * 1000); break; case 'tool': r = await d.tool(String(s.v), s.a || {}); break;
        default: r = { ok: false, message: 'passo desconhecido' };
      }
      if (r && r.ok === false) log.push(`✗ ${TYPES[s.t]}${s.v !== undefined ? ' ' + s.v : ''}: ${r.message || 'falhou'}`); else { okN++; log.push(`✓ ${TYPES[s.t]}${s.v !== undefined && s.t !== 'say' ? ' ' + s.v : ''}${r && r.message && s.t !== 'say' ? ' — ' + String(r.message).slice(0, 80) : ''}`); }
    } catch (e) { log.push(`✗ ${TYPES[s.t]}: ${String(e.message || e).slice(0, 80)}`); }
  }
  return { ok: okN > 0 || !(p.steps || []).length, message: `${p.name}: ${okN} de ${(p.steps || []).length} passos feitos.`, log };
}
module.exports = { DEFAULTS, TYPES, cleanProfile, runProfile, expandEnv, HIGH, BALANCED };
