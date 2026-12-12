// Cartões de aviso na tela (lembretes, alarmes e timers). Cada cartão: Feito / Adiar / Dispensar.
// Cartões de contagem regressiva: aparecem antes da hora e piscam cada vez mais rápido conforme o horário chega.
(function () {
  'use strict';
  const api = window.api; const stack = document.getElementById('stack');
  const h = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) { if (n === 'class') e.className = v; else if (n === 'text') e.textContent = v; else if (n.startsWith('on')) e.addEventListener(n.slice(2), v); else e.setAttribute(n, v); } k.flat().forEach((c) => c != null && e.append(c.nodeType ? c : document.createTextNode(c))); return e; };
  const ICON = { timer: '⏱ Timer', alarm: '⏰ Alarme', reminder: '🔔 Lembrete' };
  const act = (id, a, minutes) => api.send('alert:action', { id, act: a, minutes });
  let ups = []; let tmr = null; let blink = true;
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60), r = s % 60; return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min` : `${m}:${String(r).padStart(2, '0')}`; };
  // fase do pisca: calmo (>5 min) → atento (1–5 min) → perto (10–60 s) → agora (<10 s)
  const phase = (s) => (s > 300 ? 'calm' : s > 60 ? 'soon' : s > 10 ? 'near' : 'now');
  function tick() { const now = Date.now(); for (const u of ups) { if (!u.el) continue; const s = (u.at - now) / 1000; u.time.textContent = s <= 0 ? 'agora!' : fmt(s); const p = phase(s); if (u.p !== p) { u.p = p; u.el.className = 'al up ' + u.type + ' ' + (blink ? 'ph-' + p : 'ph-calm'); } u.bar.style.width = Math.max(0, Math.min(100, (s / (u.total || 600)) * 100)) + '%'; } }
  api.on('alert:list', ({ items, more, upcoming, blink: bk }) => {
    blink = bk !== false; const now = Date.now();
    ups = (upcoming || []).map((u) => { const o = { ...u, total: Math.max(30, (u.at - now) / 1000 + 5), p: '' }; o.time = h('b', { class: 'cd', text: '' }); o.bar = h('i', { class: 'ubar' });
      o.el = h('div', { class: 'al up ' + u.type }, h('h5', { text: (ICON[u.type] || 'Aviso') + ' — chegando' }), h('p', { text: u.text }), h('div', { class: 'cdrow' }, h('span', { class: 'sub', text: 'faltam' }), o.time, h('button', { title: 'Esconder este aviso prévio', text: '✕', onclick: () => act(u.id, 'hideUp') })), h('div', { class: 'ubarw' }, o.bar)); return o; });
    stack.replaceChildren(...ups.map((u) => u.el), ...items.map((a) => h('div', { class: 'al fired ' + a.type + (blink ? ' blink' : '') }, h('h5', { text: a.title || ICON[a.type] || 'Aviso' }), h('p', { text: a.text }),
      h('div', { class: 'row' }, h('button', { class: 'main', text: '✓ Feito', onclick: () => act(a.id, 'dismiss') }), ...(a.src ? [5, a.snooze || 10, 30].filter((v, i, l) => l.indexOf(v) === i).map((m) => h('button', { text: `Adiar ${m} min`, onclick: () => act(a.id, 'snooze', m) })) : []), h('button', { text: '✕', title: 'Dispensar', onclick: () => act(a.id, 'dismiss') })),
      a.seconds ? h('i', { class: 'bar', style: `animation-duration:${a.seconds}s` }) : '')), more ? h('div', { class: 'more', text: `+ ${more} aviso(s) esperando` }) : '');
    clearInterval(tmr); if (ups.length) { tick(); tmr = setInterval(tick, 250); }
  });
})();
