(function () {
  'use strict';
  const api = window.api; const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const shell = $('#shell'); let S = null; let mouseIn = false; let editing = false; let pinned = false; let tabNow = 'inicio'; const hist = ['inicio']; let hpos = 0; let dimT = null;
  const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'value') e.value = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } kids.flat().forEach((c) => c != null && e.append(c.nodeType ? c : document.createTextNode(c))); return e; };
  const fmtB = (n) => { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return (i > 1 ? n.toFixed(1) : Math.round(n)) + ' ' + u[i]; };
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const nest = (p, v) => p.split('.').reverse().reduce((a, k) => ({ [k]: a }), v);

  // ---------- toasts / chat
  function toast(text, kind) { const t = h('div', { class: 'toast ' + (kind || ''), text }); $('#toasts').append(t); setTimeout(() => t.remove(), 6500); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); }
  function msg(role, text, cls = '') { if (!text) return; const c = $('#chat'); c.append(h('div', { class: 'msg ' + role + ' ' + cls, text })); while (c.children.length > 80) c.firstChild.remove(); c.scrollTop = c.scrollHeight; }
  api.on('toast', ({ text, kind }) => toast(text, kind));
  api.on('chat', ({ role, text, ok }) => msg(role === 'user' ? 'u' : 'z', text, ok === false ? 'bad' : ''));
  api.on('heard', ({ text }) => msg('u', text));
  // faixa "ouvindo": nível do microfone + o que foi entendido (mesmo sem dizer o nome), para ver que está funcionando
  const nmNow = () => ($('#nm').textContent || 'Assistant Lago'); let lvl = 0;
  api.on('level', ({ rms }) => { lvl = Math.max(rms * 9, lvl * 0.8); $('#lvlBar').style.width = Math.min(100, Math.round(lvl * 100)) + '%'; });
  api.on('vad', ({ speaking }) => { if (speaking) $('#hearTxt').textContent = '🎙️ Te ouvindo…'; });
  api.on('stt', ({ state, text, message, sec }) => { const t = $('#hearTxt'); if (state === 'transcribing') t.textContent = '⏳ Entendendo o que você disse…'; else if (state === 'empty') t.textContent = '🎤 Só ouvi ruído, sem fala. Fale mais perto do microfone.'; else if (state === 'standby') t.textContent = '😴 Em repouso. Diga “' + nmNow() + ', começar” para eu voltar.'; else if (state === 'ignored') t.textContent = '👂 Ouvi: “' + text + '”. Comece com “Oi ' + nmNow() + '” para eu obedecer.'; else if (state === 'heard') t.textContent = '✅ Entendi: “' + text + '”'; else if (state === 'long') t.textContent = '👂 Fala longa ignorada (economizo sua cota do Gemini). Comandos curtos: “Oi ' + nmNow() + ', …”'; else if (state === 'limit') t.textContent = '⏳ Limite do Gemini atingido; volto a te ouvir em ' + sec + ' s (você pode digitar).'; else if (state === 'error') t.textContent = '⚠️ ' + message; });
  api.on('usage', (u) => { $('#useTxt').textContent = 'Gemini hoje: ' + (u.transcribe + u.chat + u.tts) + ' chamadas' + (u.limit ? ' · ' + u.limit + ' limites' : ''); $('#useTxt').title = 'escuta ' + u.transcribe + ' · conversa ' + u.chat + ' · voz ' + u.tts; });
  api.on('diag', ({ kind, ok, message }) => { if (kind === 'mic') { const e = $('#micRes'); e.textContent = message; e.style.color = ok ? 'var(--ok)' : 'var(--bad)'; $('#micTest').disabled = false; } });
  api.on('alert', ({ text }) => msg('z', '⏰ ' + text));
  api.on('confirm', (c) => { $('#confirm').classList.toggle('hide', !c); if (c) $('#cfq').textContent = c.text; });
  api.on('task', (t) => { let e = $('#task-' + t.id); if (!e) { e = h('div', { class: 'task', id: 'task-' + t.id }, h('div', { class: 'sp' }), h('span')); $('#tasks').append(e); } e.className = 'task ' + (t.state === 'done' ? 'done' : ''); $('span', e).textContent = t.label; if (t.state === 'done') setTimeout(() => e.remove(), 9000); });
  const stateTxt = { idle: 'aguardando', listening: 'ouvindo você…', thinking: 'pensando…', speaking: 'falando…', muted: 'privacidade (não estou ouvindo)' };
  api.on('state', (s) => { $('#stt').textContent = stateTxt[s.mode] || s.mode; $('#bStop').classList.toggle('hide', s.mode !== 'speaking'); pinned = s.pinned; $('#bPin').classList.toggle('on', pinned); micSet(s.listening !== false); $('#chipMute').textContent = s.listening ? '🔒 Privacidade' : '🎤 Voltar a ouvir'; $('#micmsg').textContent = s.listening ? '' : 'Microfone desligado (modo privacidade).'; setName(s.name); });
  function setName(n) { if (!n) return; $('#nm').textContent = n; $$('.nmv').forEach((e) => (e.textContent = n)); document.title = n; if (document.activeElement !== $('#nameIn')) $('#nameIn').value = n; }
  api.on('name', setName);
  api.on('panel:mode', ({ mode, below }) => { shell.classList.toggle('full', mode === 'full'); shell.classList.toggle('compact', mode !== 'full'); if (below !== undefined) shell.classList.toggle('below', below); $('#bFull').textContent = mode === 'full' ? '⤡' : '⤢'; });
  api.on('panel:open', ({ mode }) => { requestAnimationFrame(() => shell.classList.add('open')); refreshTab(tabNow); });
  api.on('panel:close', () => shell.classList.remove('open'));
  api.on('ui:goto', (t) => goto(t));

  // ---------- abas
  // ---------- abas e sub-abas (Otimizar, Info e Ajustes têm submenu; os nomes antigos continuam valendo)
  const LEG = new Set(['limpeza', 'ia', 'historico', 'clima', 'noticias', 'cotacoes']);
  const ALIAS = { limpeza: ['otimizar', 'limpeza'], ia: ['ajustes', 'ia'], historico: ['ajustes', 'historico'], clima: ['info', 'clima'], noticias: ['info', 'noticias'], cotacoes: ['info', 'cotacoes'], boost: ['otimizar', 'boost'], foco: ['otimizar', 'boost'], inicializacao: ['otimizar', 'startup'], startup: ['otimizar', 'startup'], desinstalar: ['otimizar', 'desinstalar'], drivers: ['otimizar', 'drivers'], voz: ['ajustes', 'voz'], spottube: ['player'] };
  function resolve(t) { t = String(t || ''); if (t.includes('/')) { const [a, b] = t.split('/'); return ALIAS[a] && !b ? { tab: ALIAS[a][0], sub: ALIAS[a][1] } : { tab: a, sub: b }; } if (ALIAS[t]) return { tab: ALIAS[t][0], sub: ALIAS[t][1] }; return { tab: t }; }
  const subIds = (sec) => (sec.dataset.subs || '').split(',').filter(Boolean).map((x) => x.split(':')[0]);
  function goto(t, nav) {
    const r = resolve(t); const sec = $('#tab-' + r.tab); if (!sec || !sec.classList.contains('tab')) return;
    let sub = r.sub; const ids = subIds(sec);
    if (ids.length) { if (!ids.includes(sub)) sub = (S && S.ui && S.ui.lastSubs && S.ui.lastSubs[r.tab]) || sec.dataset.cur || ids[0]; if (!ids.includes(sub)) sub = ids[0]; sec.dataset.cur = sub; } else sub = undefined;
    const key = r.tab + (sub ? '/' + sub : '');
    if (!nav && key !== tabKey) { hist.splice(hpos + 1); hist.push(key); hpos = hist.length - 1; if (hist.length > 30) { hist.shift(); hpos--; } }
    tabKey = key; tabNow = sub && LEG.has(sub) ? sub : r.tab;
    if (S && S.ui && S.ui.rememberTab !== false && S.ui.lastTab !== key) { S.ui.lastTab = key; if (sub) { S.ui.lastSubs = { ...(S.ui.lastSubs || {}), [r.tab]: sub }; } clearTimeout(goto._t); goto._t = setTimeout(() => api.invoke('settings:set', { ui: { lastTab: key, ...(sub ? { lastSubs: { ...(S.ui.lastSubs || {}), [r.tab]: sub } } : {}) } }), 600); }
    $$('nav button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === r.tab)); $$('.tab').forEach((x) => x.classList.toggle('active', x.id === 'tab-' + r.tab));
    $$(':scope > .pane', sec).forEach((x) => x.classList.toggle('on', x.dataset.sub === sub)); $$('.subnav button', sec).forEach((b) => b.classList.toggle('on', b.dataset.sub === sub));
    refreshTab(tabNow); if (window.__z) try { window.__z.onTab(r.tab, sub); } catch (e) { console.error(e); }
  }
  let tabKey = 'inicio';
  $$('nav button[data-tab]').forEach((b) => b.addEventListener('click', () => goto(b.dataset.tab)));
  function refreshTab(t) { if (t === 'limpeza') scan(); else if (t === 'sistema') { refStats(); } else if (t === 'celular') refPhone(); else if (t === 'rotinas') refRem(); else if (t === 'historico') refHist(); else if (t === 'player') renderQueue(); else if (t === 'clima') loadWx(false); else if (t === 'noticias') loadNews(); else if (t === 'cotacoes') loadQuotes(); else if (t === 'ia') aiLoad(); else if (t === 'ajustes') loadModels(); }

  // ---------- janela
  $('#bPin').onclick = () => api.invoke('win:pin', {}); $('#bMin').onclick = () => api.invoke('win:minimize');
  $('#bFull').onclick = () => api.invoke('win:mode', { mode: shell.classList.contains('full') ? 'compact' : 'full' });
  $('#bStop').onclick = () => api.invoke('voice:stopSpeaking');
  document.documentElement.addEventListener('mouseenter', () => { mouseIn = true; });
  document.documentElement.addEventListener('mouseleave', () => { mouseIn = false; });
  document.addEventListener('focusin', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { editing = true; api.send('panel:focus', { editing: true }); } });
  document.addEventListener('focusout', () => { editing = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#pal').classList.contains('hide')) return palClose(); if (editing && document.activeElement && document.activeElement.blur) return document.activeElement.blur(); api.invoke('win:close'); } });
  // ---------- navegação rápida: histórico (Alt+←/→, botões voltar/avançar do mouse), Ctrl+1…9, Ctrl+Tab e paleta Ctrl+K
  const tabIds = () => $$('nav button[data-tab]').map((b) => b.dataset.tab);
  function back() { if (hpos > 0) { hpos--; goto(hist[hpos], true); } } function fwd() { if (hpos < hist.length - 1) { hpos++; goto(hist[hpos], true); } }
  function cycle(d) { const l = tabIds(); const cur = resolve(tabNow).tab; goto(l[(l.indexOf(cur) + d + l.length) % l.length]); }
  document.addEventListener('keydown', (e) => {
    const pal = !$('#pal').classList.contains('hide'); if (pal) return;
    if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); return palOpen(); }
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); return back(); } if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); return fwd(); }
    if (e.ctrlKey && e.key === 'Tab') { e.preventDefault(); return cycle(e.shiftKey ? -1 : 1); }
    if (e.ctrlKey && !e.altKey && /^[0-9]$/.test(e.key)) { const l = tabIds(); const t = l[e.key === '0' ? 9 : +e.key - 1]; if (t) { e.preventDefault(); goto(t); } }
    if (e.key === '/' && !editing && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (tabNow !== 'inicio') goto('inicio'); $('#ti').focus(); }
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 3) { e.preventDefault(); back(); } else if (e.button === 4) { e.preventDefault(); fwd(); } });
  function palTabs() { const out = []; $$('nav button[data-tab]').forEach((b) => { const tab = b.dataset.tab; const label = $('span', b).textContent; const ico = $('i', b).textContent; out.push({ tab, label, ico }); const sec = $('#tab-' + tab); if (sec && sec.dataset.subs) sec.dataset.subs.split(',').forEach((x) => { const [id, lb] = x.split(':'); out.push({ tab: tab + '/' + id, label: label + ' › ' + lb.replace(/^\S+\s/, ''), ico: lb.split(' ')[0] }); }); }); return out; }
  let palSel = 0; let palItems = [];
  const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const palExtra = { sub: [], files: [], q: '' };
  function palRender() {
    const raw = $('#palIn').value.trim(); const q = fold(raw); const tabs = palTabs().filter((x) => !q || fold(x.label).includes(q) || fold(x.tab).includes(q));
    palItems = tabs.map((x) => ({ kind: 'tab', ...x }));
    if (q.length >= 2) { // busca universal: telas internas (sub-abas), tarefas, notas e arquivos
      palItems.push(...subTabs().filter((x) => fold(x.label).includes(q) && !palItems.some((y) => y.tab === x.tab)).slice(0, 6).map((x) => ({ kind: 'tab', ...x })));
      if (window.__xPal && palExtra.q !== q) { palExtra.q = q; palExtra.files = []; window.__xPal(raw, (items) => { if (palExtra.q === q) { palExtra.files = items.slice(0, 10); palRender2(); } }); }
      palItems.push(...palExtra.files);
    }
    if (q) palItems.push({ kind: 'ask', text: raw }); palSel = Math.min(palSel, Math.max(0, palItems.length - 1)); palDraw();
  }
  function palRender2() { const raw = $('#palIn').value.trim(); if (!raw) return; const ask = palItems.filter((i) => i.kind === 'ask'); palItems = palItems.filter((i) => i.kind !== 'ask' && i.kind !== 'find' && i.kind !== 'item'); palItems.push(...palExtra.files, ...ask); palDraw(); }
  function subTabs() { const out = []; $$('section.tab[data-subs]').forEach((sec) => { const tab = sec.id.replace('tab-', ''); sec.dataset.subs.split(',').forEach((x) => { const [id, label] = x.split(':'); out.push({ tab: tab + '/' + id, label, ico: '▸' }); }); }); return out; }
  function palDraw() { $('#palList').replaceChildren(...palItems.map((it, i) => h('div', { class: 'pi' + (i === palSel ? ' on' : ''), onclick: () => palGo(it), onmousemove: () => { palSel = i; palMark(); } }, it.kind === 'tab' ? it.ico + ' Ir para ' + it.label : it.kind === 'ask' ? '💬 Perguntar ao Assistant Lago: ' + it.text : it.label))); }
  function palMark() { $$('#palList .pi').forEach((e, i) => e.classList.toggle('on', i === palSel)); }
  function palOpen() { $('#pal').classList.remove('hide'); $('#palIn').value = ''; palSel = 0; palRender(); $('#palIn').focus(); }
  function palClose() { $('#pal').classList.add('hide'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  function palGo(it) { palClose(); if (!it) return; if (it.kind === 'tab') goto(it.tab); else if (it.kind === 'find' || it.kind === 'item') { if (it.run) it.run(); } else { goto('inicio'); api.invoke('brain:text', { text: it.text }); } }
  $('#palIn').addEventListener('input', () => { palSel = 0; palRender(); });
  $('#palIn').addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); palMark(); } else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); palMark(); } else if (e.key === 'Enter') { e.preventDefault(); palGo(palItems[palSel]); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); palClose(); } });
  $('#pal').addEventListener('mousedown', (e) => { if (e.target === $('#pal')) palClose(); });
  // painel fixado esmaece quando o mouse sai (não atrapalha o que está atrás); volta ao normal ao encostar
  function dimOn() { return pinned && !mouseIn && !editing && shell.classList.contains('compact') && (!S || !S.ui || S.ui.dimWhenIdle !== false); }
  function dimTick() { clearTimeout(dimT); dimT = setTimeout(() => shell.classList.toggle('dim', dimOn()), mouseIn ? 0 : 3500); }
  document.documentElement.addEventListener('mouseenter', () => { shell.classList.remove('dim'); clearTimeout(dimT); }); document.documentElement.addEventListener('mouseleave', dimTick); document.addEventListener('focusin', () => { shell.classList.remove('dim'); });
  api.on('state', () => dimTick());

  // ---------- início
  $('#tf').onsubmit = async (e) => { e.preventDefault(); const t = $('#ti').value.trim(); if (!t) return; $('#ti').value = ''; await api.invoke('brain:text', { text: t }); };
  $('#bMic').onclick = () => { api.invoke('voice:talk'); msg('h', 'Pode falar…'); };
  $('#cfY').onclick = () => api.invoke('brain:confirm', { yes: true }); $('#cfN').onclick = () => api.invoke('brain:confirm', { yes: false });
  $$('[data-run]').forEach((b) => b.addEventListener('click', () => api.invoke('tools:run', { name: b.dataset.run, args: b.dataset.args ? JSON.parse(b.dataset.args) : {} })));
  let micOn = true; function micSet(on) { micOn = on; const b = $('#bMic'); b.classList.toggle('micon', on); b.classList.toggle('micoff', !on); b.textContent = on ? '🎙️ Mic' : '🔇 Mic'; b.title = on ? 'Microfone ligado: fale com o Assistant Lago. Clique para desligar (uso manual).' : 'Microfone desligado: uso manual. Clique para ligar a voz.'; }
  // 1.14: a voz começa desligada; ao ligar sem a chave grátis do Groq, mostra o tutorial
  const vtShow = (on) => { $('#vtut').classList.toggle('hide', !on); if (on) { $('#vtMsg').textContent = ''; setTimeout(() => $('#vtKey').focus(), 50); } };
  window.__zVoiceTut = () => vtShow(true); api.on('voice:tut', () => vtShow(true));
  $('#vtOpen').onclick = () => api.invoke('app:openExternal', { url: 'https://console.groq.com/keys' });
  $('#vtClose').onclick = () => vtShow(false);
  $('#vtKey').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#vtSave').click(); if (e.key === 'Escape') vtShow(false); });
  $('#vtSave').onclick = async () => { const v = $('#vtKey').value.trim(); const m = $('#vtMsg'); if (!/^gsk_\w{20,}/.test(v)) { m.textContent = 'Essa não parece uma chave do Groq (ela começa com gsk_). Copie de novo no site.'; m.style.color = 'var(--bad)'; return; }
    m.textContent = 'Conferindo a chave…'; m.style.color = ''; await api.invoke('secret:set', { key: 'groq', value: v }); const t = await api.invoke('cloud:test', { id: 'groq' });
    if (!t.ok) { m.textContent = t.message; m.style.color = 'var(--bad)'; return; } $('#vtKey').value = ''; vtShow(false); micSet(true); await api.invoke('tools:run', { name: 'interface', args: { acao: 'mudo_mic', valor: false } }); toast('Pronto! Voz ligada. Diga “Oi ' + ((S && S.name) || 'Assistant Lago') + '”.'); };
  $('#bMic').onclick = async () => { if (!micOn && S && S.flags && !S.flags.hasGroqKey && !S.flags.hasGeminiKey) return vtShow(true); micSet(!micOn); const r = await api.invoke('tools:run', { name: 'interface', args: { acao: 'mudo_mic', valor: !micOn ? true : false } }); if (r && r.ok === false) micSet(!micOn); };
  $('#chipMute').onclick = () => api.invoke('tools:run', { name: 'interface', args: { acao: 'mudo_mic', valor: S ? S.voice.listening : true } });

  // ---------- configurações (binding genérico)
  function readEl(el) { if (el.type === 'checkbox') return el.checked; if (el.type === 'number' || el.type === 'range') return Number(el.value); if (el.dataset.lines !== undefined) return el.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean); if (el.dataset.csv !== undefined) return el.value.split(',').map((s) => s.trim()).filter(Boolean); return el.value; }
  function writeEl(el, v) { if (el.type === 'checkbox') el.checked = !!v; else if (Array.isArray(v)) el.value = el.dataset.lines !== undefined ? v.join('\n') : v.join(', '); else if (document.activeElement !== el) el.value = v ?? ''; }
  let firstApply = true;
  function applySettings(s) { S = s; setTimeout(cloudStatus, 0); if (s.voice && typeof micSet === 'function') micSet(!!s.voice.listening); if (firstApply) { firstApply = false; if (s.ui && s.ui.rememberTab !== false && s.ui.lastTab && $('#tab-' + resolve(s.ui.lastTab).tab)) { hist[0] = s.ui.lastTab; tabKey = ''; goto(s.ui.lastTab, true); } } $$('[data-s]').forEach((el) => writeEl(el, get(s, el.dataset.s))); setName(s.name); document.documentElement.style.setProperty('--ac', s.ui.accent || '#00e5ff'); $('#gkst').textContent = s.flags.hasGeminiKey ? '✔ Chave do Gemini salva' + (s.flags.encrypted ? ' (criptografada)' : '') : '⚠ Sem chave do Gemini — sem ela eu só entendo comandos básicos e não ouço sua voz.'; $('#onb').classList.toggle('hide', s.flags.hasGeminiKey);
    $('#gmToggle').dataset.ready = '1'; renderApps(); renderCC(); }
  $$('[data-s]').forEach((el) => el.addEventListener(el.type === 'range' || el.type === 'color' ? 'change' : 'change', async () => { await api.invoke('settings:set', nest(el.dataset.s, readEl(el))); }));
  api.on('settings', applySettings);
  $('#nameSave').onclick = async () => { const n = $('#nameIn').value.trim(); if (n.length < 2) return toast('Use pelo menos 2 letras.'); await api.invoke('settings:set', { name: n }); toast('Agora me chame de ' + n + '!'); };
  $('#gkSave').onclick = async () => { const v = $('#gkey').value.trim(); await api.invoke('secret:set', { key: 'gemini', value: v }); $('#gkey').value = ''; toast(v ? 'Chave salva com segurança.' : 'Chave removida.'); };
  $('#gkTest').onclick = async () => { const r = await api.invoke('gemini:test'); toast(r.message, r.ok ? '' : 'erro'); };

  // ---------- v1.6: clima, notícias, cotações, modelos, tema
  const fmtDay = (iso, i) => (i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''));
  async function loadWx(force) {
    const city = ($('#cityIn').value || (S && S.system.city) || '').trim(); if (document.activeElement !== $('#cityIn') && !$('#cityIn').value && S) $('#cityIn').value = S.system.city || '';
    if (!city) { $('#wxMsg').textContent = 'Digite sua cidade acima para ver o clima.'; return; }
    $('#wxMsg').textContent = 'Carregando…'; const r = await api.invoke('info:weather', { city, save: force }); if (!r.ok) { $('#wxMsg').textContent = r.message; $('#wxNow').classList.add('hide'); return; }
    const w = r.data; $('#wxMsg').textContent = '📍 ' + w.place; $('#wxNow').classList.remove('hide'); $('#wxIc').textContent = w.now.icon; $('#wxT').textContent = w.now.temp + '°C';
    $('#wxD').textContent = w.now.text + ' · sensação ' + w.now.feels + '°'; $('#wxP').textContent = '💧 ' + w.now.humidity + '%   💨 ' + w.now.wind + ' km/h   🌅 ' + w.sunrise + '   🌇 ' + w.sunset;
    $('#wxHours').replaceChildren(...w.hours.map((x) => h('div', { class: 'hr' }, h('small', { text: x.time.slice(11, 13) + 'h' }), h('div', { text: x.icon }), h('b', { text: x.temp + '°' }), h('small', { text: x.pop ? x.pop + '%' : '' }))));
    $('#wxDays').replaceChildren(...w.days.map((d, i) => h('div', { class: 'dy' }, h('b', { text: fmtDay(d.date, i) }), h('span', { text: d.icon }), h('span', { text: d.text }), h('span', { text: d.min + '° / ' + d.max + '°' + (d.pop >= 20 ? '  💧' + d.pop + '%' : '') }))));
  }
  $('#citySave').onclick = () => loadWx(true); $('#cityRef').onclick = () => loadWx(false); $('#cityIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadWx(true); });
  let nwTopics = null; let nwTopicSel = null;
  async function loadNews(topics) {
    const sel = topics || nwTopicSel || (S && S.info && S.info.topics) || ['brasil']; $('#nwMsg').textContent = 'Carregando notícias…'; const r = await api.invoke('info:news', { topics: sel });
    if (!r.ok) { $('#nwMsg').textContent = r.message; return; } $('#nwMsg').textContent = ''; nwTopicSel = sel;
    $('#nwTopics').replaceChildren(...r.topics.map(([k, label]) => h('button', { class: sel.includes(k) ? 'on' : '', text: label, onclick: () => { const n = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]; if (!n.length) return; api.invoke('settings:set', { info: { topics: n } }); loadNews(n); } })));
    $('#nwList').replaceChildren(...r.data.map((n) => h('div', { class: 'nw', onclick: () => api.invoke('info:open', { url: n.link }) }, n.img ? h('img', { src: n.img, referrerpolicy: 'no-referrer', onerror: (e) => e.target.remove() }) : null, h('div', {}, h('b', { text: n.title }), h('small', { text: n.source + (n.at ? ' · ' + new Date(n.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '') })))));
  }
  let qCoins = {}; let qData = [];
  const money = (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: v < 1 ? 4 : 2, maximumFractionDigits: v < 1 ? 4 : 2 });
  async function loadQuotes(codes) {
    $('#qtMsg').textContent = 'Carregando…'; const r = await api.invoke('info:quotes', { codes }); if (!r.ok) { $('#qtMsg').textContent = r.message; return; } $('#qtMsg').textContent = ''; qCoins = r.coins; qData = r.data; $('#qtAt').textContent = 'Atualizado às ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    $('#qtList').replaceChildren(...r.data.map((q) => h('div', { class: 'qc' }, h('small', { text: q.name + ' (' + q.code + ')' }), h('b', { text: 'R$ ' + money(q.bid) }), h('small', { class: q.pct >= 0 ? 'up' : 'dn', text: (q.pct >= 0 ? '▲ ' : '▼ ') + Math.abs(q.pct).toFixed(2).replace('.', ',') + '%' }))));
    const have = r.data.map((q) => q.code); const all = Object.keys(r.coins);
    $('#qtPick').replaceChildren(...all.map((c) => h('button', { class: have.includes(c) ? 'on' : '', text: c, title: r.coins[c], onclick: () => { const n = have.includes(c) ? have.filter((x) => x !== c) : [...have, c]; if (!n.length) return; api.invoke('settings:set', { info: { quotes: n } }); loadQuotes(n); } })));
    const opts = ['BRL', ...have]; for (const id of ['#cvA', '#cvB']) { const cur = $(id).value; $(id).replaceChildren(...opts.map((c) => h('option', { value: c, text: c }))); $(id).value = opts.includes(cur) ? cur : (id === '#cvA' ? (have[0] || 'USD') : 'BRL'); } convShow();
  }
  function convShow() { const v = Number($('#cvV').value) || 0, a = $('#cvA').value, b = $('#cvB').value; const rate = (c) => (c === 'BRL' ? 1 : (qData.find((q) => q.code === c) || {}).bid); const x = rate(a), y = rate(b); $('#cvR').textContent = x && y ? '= ' + money(v * x / y) + ' ' + b : ''; }
  ['#cvV', '#cvA', '#cvB'].forEach((i) => $(i).addEventListener('input', convShow)); $('#qtRef').onclick = () => loadQuotes();
  setInterval(() => { if (!shell.classList.contains('open')) return; if (tabNow === 'cotacoes') loadQuotes(); else if (tabNow === 'clima') loadWx(false); else if (tabNow === 'noticias') loadNews(); }, 120000);
  async function loadModels() { const r = await api.invoke('models:stats'); if (!r.ok) return; $('#mdlStats').replaceChildren(...(r.data.length ? r.data : []).slice(0, 14).map((m) => h('div', { class: 'mdl' }, h('span', { text: m.model + (m.model === r.last ? ' ← agora' : '') }), h('small', { text: m.ok + ' ok' }), h('small', { text: m.coolSec > 0 ? '⏳ ' + m.coolSec + ' s' : m.limited ? m.limited + ' limites' : '' })))); if (!r.data.length) $('#mdlStats').replaceChildren(h('div', { class: 'sub', text: 'Os modelos aparecem aqui conforme são usados (o Assistant Lago alterna entre todos os grátis da sua chave).' })); }
  api.on('usage', () => { if (tabNow === 'ajustes') loadModels(); });
  const THEMES = [['#00e5ff', 'Ciano'], ['#39ff88', 'Verde'], ['#b36bff', 'Roxo'], ['#ff9f1c', 'Laranja'], ['#ff5c8a', 'Rosa'], ['#ff4d4d', 'Vermelho'], ['#ffd23f', 'Amarelo'], ['#4d7cff', 'Azul']];
  $('#themeRow').replaceChildren(...THEMES.map(([c, n]) => h('button', { class: 'sw3', type: 'button', title: n, style: 'background:' + c + ';color:' + c, onclick: () => api.invoke('settings:set', { ui: { accent: c } }) })));
  const netShow = (r) => { $('#netD').textContent = r.down != null ? r.down : '—'; $('#netU').textContent = r.up != null ? r.up : '—'; $('#netP').textContent = r.ping != null ? r.ping : '—'; };
  api.on('net:progress', (p) => { if (p.phase === 'start') { $('#netGo').disabled = true; $('#netMsg').textContent = 'Medindo…'; $('#netD').textContent = $('#netU').textContent = $('#netP').textContent = '…'; } else if (p.phase === 'ping') { $('#netP').textContent = p.ping; $('#netMsg').textContent = 'Testando download…'; } else if (p.phase === 'down') { $('#netD').textContent = p.mbps ?? '—'; if (p.done) $('#netMsg').textContent = 'Testando upload…'; } else if (p.phase === 'up') { $('#netU').textContent = p.mbps ?? '—'; } else if (p.phase === 'error') { $('#netMsg').textContent = p.message; $('#netGo').disabled = false; } });
  api.on('net:result', (r) => { netShow(r); $('#netMsg').textContent = '✔ Concluído às ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); $('#netGo').disabled = false; });
  $('#netGo').onclick = () => { api.invoke('net:speed'); };
  const haMsg = (t, bad) => { const e = $('#haMsg'); e.textContent = t || ''; e.style.color = bad ? 'var(--bad)' : 'var(--ok)'; };
  $('#haSave').onclick = async () => { await api.invoke('secret:set', { key: 'ha_token', value: $('#haTok').value }); $('#haTok').value = ''; haMsg('Token salvo.'); };
  // ---------- IA local
  let aiBusy = false;
  async function aiLoad() {
    let st; try { st = await api.invoke('ai:status'); } catch { return; } if (!st) return;
    $('#aiSt').textContent = st.running ? '✔ Ollama rodando. Modelo ligado: ' + (st.model || 'nenhum') : st.installed ? 'Ollama instalado, mas desligado (ele liga sozinho ao instalar um modelo ou ao abrir o Assistant Lago).' : 'Ollama ainda não instalado: o botão “Instalar e ligar” já instala tudo.';
    const hw = st.hw || {}; $('#aiHw').textContent = hw.gpu ? `Placa de vídeo: ${hw.gpu} — ${(hw.vramMB / 1024).toFixed(0)} GB de VRAM. Sugestão para ela: ${hw.rec}.` : 'Não detectei placa NVIDIA: sugiro um modelo leve, que roda até no processador.';
    $('#aiDir').value = st.dir ? st.modelsDir : ''; $('#aiAppDir').disabled = !st.dir;
    $('#aiDirInfo').textContent = st.dir ? `Pasta: ${st.modelsDir}${st.freeGB != null ? ' · livre na unidade: ' + st.freeGB + ' GB' : ''}. Modelos que já estavam na pasta antiga continuam lá (mova ou apague à mão).` : 'Sem pasta escolhida: tudo vai para a unidade C: (padrão do Windows).';
    const have = new Set((st.models || []).map((m) => m.name)); const hasM = (id) => have.has(id) || have.has(id + ':latest');
    $('#aiList').replaceChildren(...(st.catalog || []).map((c) => h('div', { class: 'li', title: 'Licença: ' + (c.lic || '—') }, h('span', { class: 'g', text: c.label + (c.id === hw.rec ? ' ★ sugerido para a sua placa' : c.rec ? ' ⭐' : '') + (c.fits === false && hw.vramMB ? ' (pesado para a sua placa)' : '') + ' — ' + c.note }), h('small', { text: c.gb + ' GB' }),
      hasM(c.id) ? (st.model === c.id ? h('button', { text: '✔ Em uso', disabled: '' }) : h('button', { text: 'Usar', onclick: async () => { await api.invoke('ai:use', { name: c.id }); aiLoad(); } })) : h('button', { text: 'Instalar e ligar', onclick: () => aiSetup(c.id) }),
      hasM(c.id) ? h('button', { class: 'ghost', text: '✕', title: 'Remover do computador', onclick: async () => { const r = await api.invoke('ai:remove', { name: c.id }); toast(r.message, r.ok ? '' : 'erro'); aiLoad(); } }) : h('span'))));
  }
  $('#aiDirPick').onclick = async () => { const r = await api.invoke('ai:pickDir'); if (r && r.ok) { toast('Pasta escolhida. Clique em “Instalar e ligar” para aplicar.'); aiLoad(); } };
  $('#aiDirClear').onclick = async () => { await api.invoke('ai:clearDir'); aiLoad(); };
  // ---------- IAs na nuvem (Groq / OpenRouter)
  const CL = { groq: { name: 'Groq', url: 'https://console.groq.com/keys', flag: 'hasGroqKey', presets: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] }, openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/settings/keys', flag: 'hasOpenrouterKey', presets: ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free', 'meta/muse-ember-1.1:free', 'google/gemma-4-26b-a4b-it:free'] }, omniroute: { name: 'OmniRoute', url: 'https://github.com/diegosouzapw/OmniRoute', flag: 'hasOmnirouteKey', presets: [], optional: true } };
  function cloudStatus() { if (!S) return; for (const [id, c] of Object.entries(CL)) { const on = !!(S.flags && S.flags[c.flag]); const e = $('#cs-' + id); if (e) { e.textContent = on ? '✔ chave salva' : c.optional ? '' : 'sem chave'; e.style.color = on ? 'var(--ok)' : ''; } const dl = $('#dl-' + id); if (dl && !dl.children.length) dl.replaceChildren(...c.presets.map((m) => h('option', { value: m }))); } }
  $$('[data-cact]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.id; const c = CL[id]; const out = $('#cr-' + id); const say = (t, ok) => { out.textContent = t; out.style.color = ok ? 'var(--ok)' : ok === false ? 'var(--bad)' : ''; };
    if (b.dataset.cact === 'get') { api.invoke('app:openExternal', { url: c.url }); return say(c.optional ? 'Abri a página do OmniRoute: instale, abra o painel dele (127.0.0.1:20128), monte um combo com as IAs grátis e depois clique em Listar modelos aqui.' : 'Abri a página do ' + c.name + ' no navegador: crie a chave, copie e cole aqui.'); }
    if (b.dataset.cact === 'save') { const v = $('#ck-' + id).value.trim(); if (!v) return say('Cole a chave primeiro.', false); await api.invoke('secret:set', { key: id, value: v }); $('#ck-' + id).value = ''; return say('Chave salva. Clique em Testar.', true); }
    if (b.dataset.cact === 'test') { say('Testando…'); const r = await api.invoke('cloud:test', { id }); return say(r.message, !!r.ok); }
    if (b.dataset.cact === 'list') { say('Buscando modelos…'); const r = await api.invoke('cloud:models', { id }); if (!r.ok) return say(r.message, false); $('#dl-' + id).replaceChildren(...r.models.map((m) => h('option', { value: m }))); say(r.models.length + ' modelos na lista: clique no campo Modelo para escolher.', true); }
  }));
  async function aiSetup(name) { if (aiBusy) return toast('Já estou instalando outra coisa.'); aiBusy = true; $('#aiBarBox').classList.remove('hide'); $('#aiCancel').classList.remove('hide'); $('#aiMsg').style.color = ''; $('#aiMsg').textContent = 'Começando…'; const r = await api.invoke('ai:setup', { name }); aiBusy = false; $('#aiCancel').classList.add('hide'); toast(r.message, r.ok ? '' : 'erro'); if (r.ok) $('#aiBarBox').classList.add('hide'); aiLoad(); }
  api.on('ai:progress', ({ pct, text, kind }) => { $('#aiBarBox').classList.remove('hide'); $('#aiBar').style.width = pct + '%'; $('#aiMsg').textContent = text; $('#aiMsg').style.color = kind === 'erro' ? 'var(--bad)' : kind === 'ok' ? 'var(--ok)' : ''; });
  api.on('ai:used', ({ engine, model }) => { const nm = { local: '🧠 IA local', gemini: '✨ Gemini', groq: '⚡ Groq', openrouter: '🌐 OpenRouter' }[engine] || engine; $('#aiNow').textContent = 'Última resposta: ' + nm + (model ? ' (' + model + ')' : ''); });
  $('#aiCancel').onclick = () => api.invoke('ai:cancel'); $('#aiCustomGo').onclick = () => { const n = $('#aiCustom').value.trim(); if (n) aiSetup(n); };
  $('#haTest').onclick = async () => { haMsg('Testando…'); const r = await api.invoke('ha:test'); haMsg(r.message, !r.ok); };
  $('#bkExp').onclick = async () => { const r = await api.invoke('settings:export'); $('#bkMsg').textContent = r.message || ''; }; $('#bkImp').onclick = async () => { const r = await api.invoke('settings:import'); $('#bkMsg').textContent = r.message || ''; };

  // ---------- Voz natural (Piper)
  const pvMsg = (t, bad) => { const e = $('#pvMsg'); e.textContent = t || ''; e.style.color = bad ? 'var(--bad)' : ''; };
  function pvStatus(st) { if (!st) return; $('#pvSt').textContent = st.ready ? '✔ Voz natural “' + st.voice + '” instalada. Use “Ouvir amostra”.' : 'Ainda não instalada (' + (st.hasBinary ? '✅' : '❌') + ' programa · ' + (st.hasVoice ? '✅' : '❌') + ' voz “' + st.voice + '”). Clique em Instalar voz: baixa uma vez (~85 MB) e depois funciona sem internet.'; $('#pvInst').disabled = $('#pvRe').disabled = !!st.installing; $('#pvCancel').classList.toggle('hide', !st.installing); if (!st.installing) $('#pvBarBox').classList.add('hide'); }
  api.on('piper:status', pvStatus); api.on('piper:progress', ({ pct, text }) => { $('#pvBarBox').classList.remove('hide'); $('#pvBar').style.width = pct + '%'; pvMsg(text); $('#pvCancel').classList.remove('hide'); $('#pvInst').disabled = $('#pvRe').disabled = true; });
  const pvRun = async (force) => { pvMsg('Iniciando…'); $('#pvInst').disabled = $('#pvRe').disabled = true; const r = await api.invoke('piper:install', { force }); pvMsg(r.message, !r.ok); pvStatus(await api.invoke('piper:status')); if (r.ok) api.invoke('voice:test'); };
  $('#pvInst').onclick = () => pvRun(false); $('#pvRe').onclick = () => pvRun(false); $('#pvCancel').onclick = () => api.invoke('piper:cancel');
  const winV = (l) => { const sel = $('#winSel'); const cur = (S && S.voice && S.voice.winVoice) || ''; sel.replaceChildren(h('option', { value: '', text: 'Automática (a mais natural)' }), ...(l || []).map((x) => h('option', { value: x.name, text: x.name }))); sel.value = cur; };
  api.on('winVoices', winV); api.invoke('voice:winVoices').then(winV);
  api.invoke('piper:status').then(pvStatus);
  $('#gkAuto').onclick = async () => { $('#gkAuto').disabled = true; const r = await api.invoke('gemini:auto'); $('#gkAuto').disabled = false; toast(r.message, r.ok ? '' : 'erro'); try { applySettings(await api.invoke('settings:get')); } catch {} };
  $('#gkAll').onclick = async () => { const box = $('#gkRes'); box.replaceChildren(h('div', { class: 'li', text: '⏳ Testando de verdade (conversa, voz e transcrição)…' })); $('#gkAll').disabled = true; const r = await api.invoke('gemini:selftest'); $('#gkAll').disabled = false; box.replaceChildren(...r.steps.map((x) => h('div', { class: 'li' }, h('span', { text: (x.ok ? '✅ ' : '❌ ') + x.step + (x.model ? ' (' + x.model + ')' : '') + ' — ' + x.message })))); };
  $('#micTest').onclick = async () => { const e = $('#micRes'); e.style.color = ''; e.textContent = '🔴 Gravando 4 segundos… diga alguma coisa!'; $('#micTest').disabled = true; const r = await api.invoke('mic:test'); if (!r.ok) { e.textContent = r.message; e.style.color = 'var(--bad)'; $('#micTest').disabled = false; } };
  $('#micScan').onclick = async () => { $('#micScan').disabled = true; const e = $('#micRes'); e.style.color = ''; e.textContent = '🔎 Testando cada microfone (cerca de 2 s cada). FALE ou bata palmas durante a busca…'; $('#micList').replaceChildren(); await api.invoke('mic:scan'); };
  api.on('mics:scan', ({ list }) => {
    $('#micScan').disabled = false; const db = (p) => (p > 0 ? Math.round(20 * Math.log10(p)) : -99); const rows = (list || []).map((x) => ({ ...x, db: db(x.peak) })).sort((a, b) => b.db - a.db); const best = rows[0]; const e = $('#micRes');
    if (!rows.length) { e.textContent = 'Não encontrei nenhum microfone. Confira se está plugado e liberado em Windows > Privacidade > Microfone.'; e.style.color = 'var(--bad)'; return; }
    if (best.db < -55) { e.textContent = 'Nenhum microfone mandou som. Fale mais alto durante a busca, veja o botão de mudo do microfone e a permissão em Windows > Privacidade > Microfone.'; e.style.color = 'var(--bad)'; }
    else { e.textContent = 'Achei som em: ' + best.label + '. Clique para usar.'; e.style.color = 'var(--ok)'; }
    $('#micList').replaceChildren(...rows.map((x) => h('div', { class: 'li' }, h('span', { class: 'g', text: x.label + (x.err ? ' (indisponível: ' + x.err + ')' : '') }), h('small', { text: x.db + ' dB' }), h('button', { text: 'Usar', onclick: async () => { await api.invoke('settings:set', { voice: { micId: x.id } }); toast('Microfone trocado para ' + x.label); try { applySettings(await api.invoke('settings:get')); } catch {} } }))));
  });
  $('#gkModels').onclick = async () => { const r = await api.invoke('gemini:models'); if (!r.ok) return toast(r.message, 'erro'); $('#mdl').replaceChildren(...r.models.map((m) => h('option', { value: m }))); toast(r.models.length + ' modelos disponíveis (use a lista nos campos acima).'); };
  $('#vTest').onclick = () => api.invoke('voice:test'); $('#vTalk').onclick = () => api.invoke('voice:talk');
  $('#ytLogin').onclick = () => api.invoke('app:openExternal', { url: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https://www.youtube.com/' });
  const spC = async () => { const r = await api.invoke('spotify:connect'); toast(r.message, r.ok ? '' : 'erro'); }; $('#spConn2').onclick = spC;
  [['topo-esquerda', '↖ Topo esq.'], ['topo-centro', '⬆ Topo centro'], ['topo-direita', '↗ Topo dir.'], ['esquerda', '⬅ Esquerda'], ['', ''], ['direita', 'Direita ➡'], ['baixo-esquerda', '↙ Baixo esq.'], ['baixo-centro', '⬇ Baixo centro'], ['baixo-direita', '↘ Baixo dir.']].forEach(([k, l]) => $('#presets').append(k ? h('button', { text: l, onclick: () => api.invoke('orb:preset', { name: k }) }) : h('span')));
  const fillDev = (sel, list) => { const cur = sel.value; sel.replaceChildren(h('option', { value: '', text: 'Padrão do sistema' }), ...list.filter((d) => d.id && d.id !== 'default' && d.id !== 'communications').map((d) => h('option', { value: d.id, text: d.label }))); sel.value = S ? get(S, sel.dataset.s) || '' : cur; };
  const devs = (d) => { if (!d) return; fillDev($('#micSel'), d.mics || []); fillDev($('#outSel'), d.outs || []); }; api.on('devices', devs); api.invoke('devices:get').then(devs);

  // SpotTube removido na 1.14: música e vídeo abrem no navegador.
  const P = { q: [], i: 0 }; const noop = () => {};
  window.__zp = { P, playAt: noop, next: noop, prev: noop, setVol: noop, renderQueue: noop, toast, msg, goto, h, fmtB, getS: () => S, ensureYT: noop };
  // ---------- limpeza
  let scanData = [];
  async function scan() { const l = $('#cleanList'); l.replaceChildren(h('div', { class: 'sub', text: 'Analisando…' })); scanData = await api.invoke('clean:analyze'); if (!Array.isArray(scanData)) return; l.replaceChildren(...scanData.map((it) => h('label', { class: 'li', title: it.skipped ? 'Feche o programa e analise de novo' : '' }, h('input', { type: 'checkbox', 'data-id': it.id, ...(['temp', 'cache', 'miniaturas', 'navegadores', 'lixeira', 'dns'].includes(it.id) ? { checked: '' } : {}), ...(it.skipped ? { disabled: '' } : {}) }), h('span', { class: 'g', text: it.label + (it.skipped ? ' (programa aberto)' : '') }), h('small', { text: it.skipped ? 'feche p/ limpar' : it.bytes != null ? fmtB(it.bytes) : it.admin ? 'admin' : '' })))); if (window.__z && window.__z.afterScan) window.__z.afterScan(scanData); }
  $('#clScan').onclick = scan;
  $('#clRun').onclick = async () => { const ids = $$('#cleanList input:checked').map((e) => e.dataset.id); if (!ids.length) return toast('Marque pelo menos um item.'); await api.invoke('clean:run', { itens: ids }); scan(); };
  const refSch = async () => { const r = await api.invoke('reminders:list'); const l = r.items.filter((i) => i.type === 'schedule'); $('#schList').replaceChildren(...l.map((i) => h('div', { class: 'li' }, h('span', { class: 'g', text: `${i.text} — ${i.repeat.time} ${i.repeat.days.length ? '(' + i.repeat.days.map((d) => 'DSTQQSS'[d]).join('') + ')' : '(todo dia)'}` }), h('button', { text: '✕', onclick: async () => { await api.invoke('reminders:cancel', { id: i.id }); refSch(); } })))); };
  $('#schAdd').onclick = async () => { const days = $('#schFreq').value ? $('#schFreq').value.split(',').map(Number) : []; await api.invoke('reminders:schedule', { label: 'Limpeza automática', tool: 'limpar', args: { itens: ['temp', 'cache', 'miniaturas', 'navegadores', 'lixeira', 'dns'] }, time: $('#schTime').value || '03:00', days }); toast('Limpeza agendada (o Assistant Lago precisa estar aberto no horário).'); refSch(); };

  // ---------- sistema
  function meter(label, val, sub, hot) { return h('div', { class: 'meter' }, h('small', { text: label }), h('b', { text: val }), h('small', { text: sub || '' }), h('div', { class: 'bar' }, h('i', { class: hot ? 'hot' : '', style: `width:${Math.min(100, parseFloat(val) || 0)}%` }))); }
  function drawStats(s) { if (!s) return; const m = [meter('CPU', s.cpu + '%', '', s.cpu > 85), meter('Memória', s.ramPct + '%', fmtB(s.ramUsed) + ' / ' + fmtB(s.ramTotal), s.ramPct > 88)]; if (s.disk && s.disk.freeGb != null) m.push(meter('Disco livre', s.disk.freeGb + ' GB', 'de ' + s.disk.totalGb + ' GB', s.disk.freeGb < 10)); if (s.gpu) m.push(meter('GPU', s.gpu.util + '%', s.gpu.name + ' · ' + s.gpu.temp + '°C', s.gpu.temp > 82)); m.push(h('div', { class: 'meter' }, h('small', { text: 'Ligado há' }), h('b', { text: s.uptimeH + ' h' }))); $('#meters').replaceChildren(...m); }
  api.on('stats', drawStats);
  async function refStats() { const r = await api.invoke('sys:stats'); if (r && r.stats) { drawStats(r.stats); $('#gmToggle').checked = r.gamer; } }
  $('#gmToggle').onchange = (e) => api.invoke('tools:run', { name: 'modo_gamer', args: { ativar: e.target.checked } });
  const drawBats = (l) => $('#bats').replaceChildren(...(l && l.length ? l.map((d) => h('div', { class: 'li' }, h('span', { class: 'g', text: (d.kind === 'celular' ? '📱 ' : d.kind === 'controle' ? '🎮 ' : '🔋 ') + d.name }), h('b', { text: d.level != null ? d.level + '%' : d.label || '' }), h('small', { text: d.level != null ? d.label || '' : '' }))) : [h('div', { class: 'sub', text: 'Nenhum dispositivo com bateria encontrado (ligue o controle ou conecte o celular).' })]));
  api.on('batteries', drawBats); $('#batRef').onclick = async () => { $('#bats').replaceChildren(h('div', { class: 'sub', text: 'Procurando…' })); drawBats(await api.invoke('phone:batteries')); };

  // ---------- celular
  async function refPhone() {
    const i = await api.invoke('phone:info'); const d = (i.devices || []).map((x) => `${x.model || x.serial} (${x.state}${x.wifi ? ', sem fio' : ', cabo'})`).join('; ');
    $('#phSt').textContent = (i.adb ? '✔ adb' : '✖ adb') + ' · ' + (i.scrcpy ? '✔ scrcpy' : '✖ scrcpy') + (d ? ' · Dispositivos: ' + d : ' · Nenhum Android conectado') + (i.mirroring ? ' · espelhando' : '');
    if (i.transfer) showTransfer(i.transfer); else $('#trBox').classList.add('hide');
  }
  const say = (r) => r && r.message && toast(r.message, r.ok === false ? 'erro' : '');
  api.on('phone:update', () => { if (tabNow === 'celular') refPhone(); });
  function showTransfer(t) { if (!t) return $('#trBox').classList.add('hide'); $('#trBox').classList.remove('hide'); $('#trImg').src = t.qr || ''; $('#trTxt').textContent = t.url + '\nRecebidos em: ' + t.receiveDir + '\nCompartilhado: ' + t.shareDir; }
  api.on('phone:transfer', showTransfer);
  $('#phTools').onclick = async () => say(await api.invoke('phone:download')); $('#phMirror').onclick = async () => say(await api.invoke('phone:mirror', {})); $('#phStop').onclick = async () => say(await api.invoke('phone:stop'));
  $('#phWifi').onclick = async () => say(await api.invoke('phone:wireless', {}));
  $('#phQr').onclick = async () => { const r = await api.invoke('phone:qr'); say(r); if (r.qr) { $('#qrBox').classList.remove('hide'); $('#qrImg').src = r.qr; $('#qrTxt').textContent = r.message; } };
  $('#phPush').onclick = async () => say(await api.invoke('phone:push')); $('#phPull').onclick = async () => { toast('Copiando… pode demorar.'); say(await api.invoke('phone:pull')); };
  $('#phConn').onclick = async () => say(await api.invoke('phone:connect', { hostport: $('#phHost').value })); $('#phPair').onclick = async () => say(await api.invoke('phone:pair', { hostport: $('#phHost').value, code: $('#phCode').value }));
  $('#phDisc').onclick = async () => say(await api.invoke('phone:disconnect'));
  $('#phAir').onclick = async () => say(await api.invoke('phone:airplay'));
  $('#trOn').onclick = async () => { const r = await api.invoke('phone:transferStart'); say(r); if (r.data) showTransfer(r.data); }; $('#trOff').onclick = async () => { await api.invoke('phone:transferStop'); showTransfer(null); toast('Transferência desligada.'); }; $('#trOpen').onclick = () => api.invoke('app:openPath', { which: 'recebidos' });

  // ---------- rotinas
  async function refRem() {
    const r = await api.invoke('reminders:list'); const L = r.items.filter((i) => i.type !== 'schedule');
    $('#remList').replaceChildren(...(L.length ? L.map((i) => h('div', { class: 'li' }, h('span', { class: 'g', text: i.desc }), h('button', { text: '✕', onclick: async () => { await api.invoke('reminders:cancel', { id: i.id }); refRem(); } }))) : [h('div', { class: 'sub', text: 'Nada agendado.' })]));
    $('#noteList').replaceChildren(...(r.notes || []).slice().reverse().map((n) => h('div', { class: 'li' }, h('span', { class: 'g', text: n.text, title: new Date(n.t).toLocaleString('fr-FR') }), h('button', { text: '✕', onclick: async () => { await api.invoke('notes:delete', { id: n.id }); refRem(); } }))));
    refSch();
  }
  api.on('reminders', () => { if (tabNow === 'rotinas') refRem(); });
  $('#nf').onsubmit = async (e) => { e.preventDefault(); const t = $('#ni').value.trim(); if (!t) return; $('#ni').value = ''; await api.invoke('notes:add', { text: t }); refRem(); };
  function renderApps() { if (!S) return; $('#appList').replaceChildren(...(S.apps.length ? S.apps.map((a, i) => h('div', { class: 'li' }, h('span', { class: 'g', text: a.name + ' → ' + a.path }), h('button', { text: '✕', onclick: async () => { S.apps.splice(i, 1); await api.invoke('settings:set', { apps: S.apps }); } }))) : [h('div', { class: 'sub', text: 'Cadastre programas para abrir por voz (“abre o filmora”).' })])); }
  $('#apAdd').onclick = async () => { const n = $('#apN').value.trim(), p = $('#apP').value.trim(); if (!n || !p) return toast('Preencha nome e caminho.'); await api.invoke('settings:set', { apps: [...S.apps, { name: n, path: p }] }); $('#apN').value = $('#apP').value = ''; };
  function renderCC() { if (!S) return; $('#ccList').replaceChildren(...(S.customCommands.length ? S.customCommands.map((c, i) => h('div', { class: 'li' }, h('span', { class: 'g', text: c.name + ' — “' + (c.phrases || []).join('”, “') + '”' }), h('button', { text: '▶', onclick: () => api.invoke('tools:run', { name: 'rotina', args: { nome: c.name } }) }), h('button', { text: '✕', onclick: async () => { S.customCommands.splice(i, 1); await api.invoke('settings:set', { customCommands: S.customCommands }); } }))) : [h('div', { class: 'sub', text: 'Nenhum comando personalizado ainda.' })])); }
  function parseSteps(txt) {
    const steps = []; for (const raw of txt.split(/\r?\n/)) { const l = raw.trim(); if (!l) continue; let m;
      if ((m = l.match(/^(?:dizer|falar)\s+(.+)$/i))) steps.push({ say: m[1] }); else if ((m = l.match(/^esperar\s+(\d+)/i))) steps.push({ wait: +m[1] });
      else if ((m = l.match(/^([a-z_]+)\s*(\{.*\})?$/i))) { let args = {}; if (m[2]) { try { args = JSON.parse(m[2]); } catch { throw new Error('JSON inválido na linha: ' + l); } } steps.push({ tool: m[1], args }); } else throw new Error('Não entendi a linha: ' + l); }
    return steps;
  }
  $('#ccAdd').onclick = async () => { try { const name = $('#ccName').value.trim(); const phrases = $('#ccPh').value.split(',').map((s) => s.trim()).filter(Boolean); if (!name || !phrases.length) throw new Error('Informe o nome e ao menos uma frase.'); const steps = parseSteps($('#ccSteps').value); if (!steps.length) throw new Error('Adicione ao menos um passo.'); await api.invoke('settings:set', { customCommands: [...S.customCommands.filter((c) => c.name !== name), { name, phrases, steps }] }); $('#ccErr').textContent = ''; $('#ccName').value = $('#ccPh').value = $('#ccSteps').value = ''; toast('Comando salvo!'); } catch (e) { $('#ccErr').textContent = e.message; } };

  // ---------- histórico
  async function refHist() { const l = await api.invoke('history:get'); $('#hist').replaceChildren(...l.slice().reverse().map((e) => h('div', { class: 'li' }, h('small', { text: new Date(e.t).toLocaleTimeString('fr-FR') }), h('span', { class: 'g', text: `[${e.kind}] ${e.text}`, title: e.text })))); }
  $('#hRef').onclick = refHist; $('#hClr').onclick = async () => { await api.invoke('history:clear'); refHist(); }; $('#hOpen').onclick = () => api.invoke('app:openPath', { which: 'dados' });

  // ---------- início
  (async () => { const [s, i] = await Promise.all([api.invoke('settings:get'), api.invoke('app:info')]); applySettings(s); $('#ver').textContent = 'v' + i.version; $('#aboutVer').textContent = 'v' + i.version; })();
})();
