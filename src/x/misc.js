'use strict';
// Peças variadas: macros, extras do celular (adb), resumo da manhã, prompts de texto com IA, biblioteca de assets.
const path = require('path'); const P = require('../powershell'); const { walkFiles } = require('./files'); const { fold } = require('./devtools');

// ---------- macros: sequência de passos. Teclas viram SendKeys do Windows.
const SK_NAMES = { enter: '{ENTER}', tab: '{TAB}', esc: '{ESC}', escape: '{ESC}', up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}', del: '{DEL}', delete: '{DEL}', backspace: '{BKSP}', home: '{HOME}', end: '{END}', pgup: '{PGUP}', pgdn: '{PGDN}', space: ' ', insert: '{INS}' };
function toSendKeys(spec) {
  const parts = String(spec || '').split('+').map((x) => x.trim().toLowerCase()).filter(Boolean); if (!parts.length) throw new Error('Tecla vazia.'); let pre = ''; const key = parts[parts.length - 1];
  for (const m of parts.slice(0, -1)) { if (m === 'ctrl' || m === 'control') pre += '^'; else if (m === 'alt') pre += '%'; else if (m === 'shift') pre += '+'; else if (m === 'win') throw new Error('A tecla Windows não funciona em macros (use abrir programa).'); else throw new Error('Modificador desconhecido: ' + m); }
  const k = SK_NAMES[key] || (/^f([1-9]|1[0-6])$/.test(key) ? `{${key.toUpperCase()}}` : key.length === 1 ? (/[+^%~(){}[\]]/.test(key) ? `{${key}}` : key) : null); if (!k) throw new Error('Tecla desconhecida: ' + key); return pre + k;
}
const STEP_TYPES = ['abrir', 'site', 'texto', 'teclas', 'esperar', 'perfil', 'volume', 'fala', 'foco', 'boost', 'cmd', 'clique'];
function validateMacro(m) {
  const errs = []; if (!m || !String(m.name || '').trim()) errs.push('Dê um nome à macro.'); if (!Array.isArray(m && m.steps) || !m.steps.length) errs.push('Adicione pelo menos um passo.');
  (m.steps || []).forEach((s, i) => { if (!STEP_TYPES.includes(s.type)) errs.push(`Passo ${i + 1}: tipo desconhecido.`); else if (['abrir', 'site', 'texto', 'perfil', 'fala', 'cmd'].includes(s.type) && !String(s.value || '').trim()) errs.push(`Passo ${i + 1}: falta o valor.`); else if (s.type === 'teclas') { try { toSendKeys(s.value); } catch (e) { errs.push(`Passo ${i + 1}: ${e.message}`); } } else if (s.type === 'esperar' && !(+s.value > 0 && +s.value <= 600)) errs.push(`Passo ${i + 1}: espera de 1 a 600 s.`); else if (s.type === 'site' && !/^https?:\/\//i.test(String(s.value))) errs.push(`Passo ${i + 1}: o site precisa começar com http(s)://`); });
  if ((m.steps || []).length > 60) errs.push('No máximo 60 passos.'); return errs;
}
async function runMacro(m, d, { isCancelled = () => false, onStep = () => {} } = {}) {
  const errs = validateMacro(m); if (errs.length) return { ok: false, message: errs[0] }; let n = 0;
  for (const s of m.steps) {
    if (isCancelled()) return { ok: false, message: `Macro interrompida no passo ${n + 1}.` }; onStep(n, s);
    switch (s.type) {
      case 'abrir': await d.openApp(s.value); break; case 'site': await d.openUrl(s.value); break; case 'texto': await d.pasteText(s.value); break; case 'teclas': await d.sendKeys(toSendKeys(s.value)); break;
      case 'esperar': await new Promise((r) => setTimeout(r, Math.min(600, +s.value) * 1000)); break; case 'perfil': await d.profile(s.value); break; case 'volume': await d.volume(+s.value || 0); break;
      case 'fala': await d.say(s.value); break; case 'foco': await d.focus(+s.value || 25); break; case 'boost': await d.boost(); break; case 'cmd': await d.cmd(s.value); break; case 'clique': await d.click(+s.x || 0, +s.y || 0, s.value || 'esquerdo'); break;
    } n++;
  }
  return { ok: true, message: `Macro “${m.name}” executada (${n} passo${n === 1 ? '' : 's'}).` };
}
const psSendKeys = (sk) => `Add-Type -AssemblyName System.Windows.Forms;[System.Windows.Forms.SendKeys]::SendWait('${String(sk).replace(/'/g, "''")}')`;
const psClick = (x, y, btn) => `Add-Type @'\nusing System;using System.Runtime.InteropServices;public class ZM{[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern void mouse_event(uint f,uint x,uint y,uint d,int e);}\n'@;[ZM]::SetCursorPos(${x | 0},${y | 0});Start-Sleep -Milliseconds 60;[ZM]::mouse_event(${btn === 'direito' ? '0x8' : '0x2'},0,0,0,0);[ZM]::mouse_event(${btn === 'direito' ? '0x10' : '0x4'},0,0,0,0)`;
const psVolume = (delta) => `$w=New-Object -ComObject WScript.Shell;1..${Math.min(50, Math.abs(Math.round(delta / 2)))}|ForEach-Object{$w.SendKeys([char]${delta >= 0 ? 175 : 174})}`;

// ---------- celular via adb
function parseNotifications(txt) {
  const out = []; const blocks = ('\n' + String(txt)).split(/\n\s*NotificationRecord\(/).slice(1);
  for (const b of blocks) { const pkg = (/pkg=([\w.]+)/.exec(b) || [])[1]; const title = (/android\.title=(?:[A-Za-z]*(?:String|Sequence) \()?([^\n]*)/.exec(b) || [])[1]; const text = (/android\.text=(?:[A-Za-z]*(?:String|Sequence) \()?([^\n]*)/.exec(b) || [])[1]; const when = +((/when=(\d+)/.exec(b) || [])[1] || 0); const clean = (s) => String(s || '').replace(/\)\s*$/, '').replace(/^\s*null\s*$/, '').trim(); if (!pkg || /^(android|com\.android\.systemui)$/.test(pkg)) continue; const t = clean(title), x = clean(text); if (!t && !x) continue; out.push({ pkg, title: t, text: x, when, id: pkg + '|' + t + '|' + x }); }
  return out;
}
const callState = (txt) => { const m = /mCallState=(\d)/.exec(txt); return m ? +m[1] : 0; }; const callNumber = (txt) => (/mCallIncomingNumber=([+\d]+)/.exec(txt) || [])[1] || '';
const APP_NAMES = { 'com.whatsapp': 'WhatsApp', 'com.whatsapp.w4b': 'WhatsApp Business', 'org.telegram.messenger': 'Telegram', 'com.instagram.android': 'Instagram', 'com.google.android.gm': 'Gmail', 'com.google.android.apps.messaging': 'Mensagens', 'com.discord': 'Discord', 'com.facebook.orca': 'Messenger', 'com.samsung.android.messaging': 'Mensagens', 'com.google.android.youtube': 'YouTube', 'com.twitter.android': 'X' };
const escText = (t) => String(t).replace(/[^\x20-\x7e]/g, '').replace(/ /g, '%s').replace(/([\\'"&|;<>()$`!*?{}\[\]~#^])/g, '\\$1');

// ---------- resumo da manhã
function composeMorning({ name = 'Zeus', now = new Date(), weather, tasks, agendaToday = [], reminders = [], quotes = [], news = [] }) {
  const h = now.getHours(); const sal = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; const parts = []; const items = [];
  const dia = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); parts.push(`${sal}! Hoje é ${dia}.`);
  if (weather) { parts.push(weather); items.push({ k: 'clima', t: weather }); }
  if (agendaToday.length) { const s = 'Na agenda: ' + agendaToday.slice(0, 4).map((e) => (e.time ? e.time + ' ' : '') + e.title).join('; ') + '.'; parts.push(s); items.push({ k: 'agenda', t: s }); }
  if (reminders.length) { const s = 'Lembretes de hoje: ' + reminders.slice(0, 4).map((r) => r.text || r.title || r).join('; ') + '.'; parts.push(s); items.push({ k: 'lembretes', t: s }); }
  if (tasks) { parts.push(tasks); items.push({ k: 'tarefas', t: tasks }); }
  if (quotes.length) { const s = quotes.slice(0, 2).map((q) => `${q.name} a ${q.bid.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} reais`).join(', ') + '.'; parts.push(s); items.push({ k: 'cotacoes', t: s }); }
  if (news.length) { const s = 'Manchete: ' + news[0].title; parts.push(s); items.push({ k: 'noticias', t: s }); }
  return { text: parts.join(' '), items };
}

// ---------- prompts de texto com IA
const TXT_MODES = {
  corrigir: (t) => `Corrija ortografia, gramática e pontuação do texto abaixo, mantendo o sentido, o tom e a formatação. Responda SOMENTE com o texto corrigido.\n\n${t}`,
  formal: (t) => `Reescreva em tom formal e profissional, em português do Brasil, sem mudar o sentido. Responda SOMENTE com o texto.\n\n${t}`,
  informal: (t) => `Reescreva em tom leve, natural e simpático, em português do Brasil. Responda SOMENTE com o texto.\n\n${t}`,
  curto: (t) => `Reescreva de forma mais curta e direta, mantendo as informações importantes. Responda SOMENTE com o texto.\n\n${t}`,
  resumir: (t) => `Resuma em português do Brasil, em até 5 tópicos curtos, só com o que está no texto (não invente nada).\n\n${t}`,
  traduzir_en: (t) => `Traduza para inglês natural. Responda SOMENTE com a tradução.\n\n${t}`,
  traduzir_pt: (t) => `Traduza para português do Brasil natural. Responda SOMENTE com a tradução.\n\n${t}`,
  traduzir_es: (t) => `Traduza para espanhol natural. Responda SOMENTE com a tradução.\n\n${t}`,
  titulos: (t) => `Crie 8 opções de título para um vídeo de tecnologia no YouTube (pt-BR) sobre o tema abaixo. Títulos curtos (até 60 caracteres), com gancho e palavra-chave no começo, sem clickbait enganoso. Uma por linha, numeradas.\n\nTema: ${t}`,
  roteiro: (t) => `Escreva um roteiro de vídeo para YouTube (pt-BR, tom amigável de quem ensina tecnologia) sobre: ${t}\nEstrutura: GANCHO (primeiros 10 s), INTRO curta, 4 a 6 BLOCOS com o que mostrar na tela e o que falar, CTA final (curtir, se inscrever, link na descrição). Seja direto, sem enrolação.`,
  descricao: (t) => `Escreva a descrição de um vídeo do YouTube (pt-BR) sobre: ${t}\nInclua: 2 linhas de resumo com palavras-chave, CAPÍTULOS de exemplo (00:00 …), um espaço para LINKS DE AFILIADO ("🛒 Produtos citados: [coloque os links]"), aviso de que alguns links são de afiliado, e 10 hashtags.`,
  tags: (t) => `Liste 20 tags de YouTube (pt-BR e algumas em inglês) para o vídeo sobre: ${t}. Uma linha só, separadas por vírgula, sem hashtags.`,
  explicar: (t) => `Explique de forma simples, em português do Brasil, como se fosse para um iniciante:\n\n${t}`,
  receita: (t) => `Dê uma receita prática de: ${t}. Formato: INGREDIENTES (lista com quantidades) e MODO DE PREPARO (passos curtos numerados), tempo total e rendimento. Em português do Brasil.`,
};
const buildTextPrompt = (mode, text) => { const f = TXT_MODES[mode]; if (!f) throw new Error('Modo de texto desconhecido.'); const t = String(text || '').trim(); if (!t) throw new Error('Não há texto para processar.'); return f(t.slice(0, 12000)); };
const cleanAi = (s) => String(s || '').replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();

// ---------- biblioteca de assets (B-roll, músicas, SFX, imagens)
const ASSET_EXT = 'mp4 mov mkv webm avi mp3 wav flac ogg m4a png jpg jpeg webp gif svg psd ai'.split(' ');
async function scanAssets(folders, tags = {}) {
  const out = []; for (const f of folders) { const l = await walkFiles(f, { cap: 60000 }); for (const x of l) { const e = path.extname(x.p).slice(1).toLowerCase(); if (!ASSET_EXT.includes(e)) continue; out.push({ p: x.p, name: path.basename(x.p), n: fold(path.basename(x.p)).toLowerCase(), ext: e, size: x.s, m: Math.round(x.m), tags: tags[x.p] || '' }); } } return out;
}
function searchAssets(items, q, kind) { const toks = fold(String(q || '')).toLowerCase().split(/\s+/).filter(Boolean); const K = { video: ['mp4', 'mov', 'mkv', 'webm', 'avi'], audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a'], imagem: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'psd', 'ai'] }[kind]; return items.filter((i) => (!K || K.includes(i.ext)) && toks.every((t) => i.n.includes(t) || fold(i.tags).toLowerCase().includes(t))).sort((a, b) => b.m - a.m).slice(0, 120); }
module.exports = { toSendKeys, validateMacro, runMacro, STEP_TYPES, psSendKeys, psClick, psVolume, parseNotifications, callState, callNumber, APP_NAMES, escText, composeMorning, TXT_MODES, buildTextPrompt, cleanAi, scanAssets, searchAssets };
