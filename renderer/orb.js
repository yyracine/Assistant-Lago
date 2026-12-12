(function () {
  window.__orbIcon = '';
  const api = window.api; const orb = document.getElementById('orb');
  const pL = document.getElementById('pL'), pR = document.getElementById('pR'); const ring = document.querySelector('.ring');
  api.on('state', (s) => { orb.className = (s.mode || 'idle') + (s.pinned ? ' pinned' : '') + window.__orbIcon; orb.title = s.mode === 'sleeping' ? `${s.name} — dormindo (clique para acordar)` : `${s.name} — ${s.mode}${s.pinned ? ' · 📌 janela fixada' : ''}  (clique: abrir/fechar · 2 cliques: fixar/soltar)`; });
  api.on('orb:look', ({ x, y }) => { const t = `translate(${(x * 4).toFixed(2)}px,${(y * 5).toFixed(2)}px)`; pL.style.transform = t; pR.style.transform = t; });
  api.on('level', ({ rms }) => { const lv = Math.min(1, rms * 12); ring.style.strokeWidth = (2.2 + lv * 3.5).toFixed(2); });
  api.on('settings', (s) => { document.documentElement.style.setProperty('--ac', s.ui.accent || '#00e5ff'); document.body.classList.toggle('lite', !!s.ui.lite); });
  api.invoke('settings:get').then((s) => { if (s && s.ui) { document.documentElement.style.setProperty('--ac', s.ui.accent || '#00e5ff'); document.body.classList.toggle('lite', !!s.ui.lite); } });
  // arrastar/clicar: o ponteiro fica capturado até soltar (mesmo fora da janela) e QUALQUER sinal de que o botão foi solto encerra o gesto.
  let down = null, dragging = false, clicks = 0, clickTimer = null; // 1 clique abre/fecha; 2 cliques fixam ou soltam
  const finish = (cancel) => { if (!down) return; const was = dragging; down = null; dragging = false;
    if (was) return api.send('orb:drop', {}); if (cancel) return;
    clicks++; clearTimeout(clickTimer); if (clicks >= 2) { clicks = 0; return api.send('orb:dbl', {}); } clickTimer = setTimeout(() => { clicks = 0; api.send('orb:click', {}); }, 240); };
  orb.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; if (down) finish(true); dragging = false; down = { sx: e.screenX, sy: e.screenY, id: e.pointerId }; try { orb.setPointerCapture(e.pointerId); } catch {} });
  window.addEventListener('pointermove', (e) => { if (!down) return; if (!(e.buttons & 1)) return finish(false); const dx = e.screenX - down.sx, dy = e.screenY - down.sy; if (!dragging && Math.hypot(dx, dy) > 5) { dragging = true; api.send('orb:dragStart', {}); } });
  window.addEventListener('pointerup', () => finish(false)); window.addEventListener('pointercancel', () => finish(false)); window.addEventListener('lostpointercapture', () => setTimeout(() => finish(false), 30)); window.addEventListener('blur', () => finish(false));
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  // ícone personalizado
  const cust = document.getElementById('cust');
  const setIcon = (i) => { orb.classList.remove('custom', 'shape-redondo', 'shape-quadrado'); window.__orbIcon = ''; if (i && i.orb && i.mode !== 'octopus') { cust.src = i.orb; window.__orbIcon = ' custom' + (i.shape && i.shape !== 'circulo' ? ' shape-' + i.shape : ''); orb.className += window.__orbIcon; } };
  api.on('x:icon', setIcon); api.invoke('x:icon:get').then(setIcon).catch(() => {});
})();
