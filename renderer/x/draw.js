(function () {
  'use strict'; const cv = document.getElementById('cv'); const c = cv.getContext('2d'); const dpr = window.devicePixelRatio || 1;
  const fit = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; c.scale(dpr, dpr); redraw(); }; let shapes = []; let tool = 'pen', color = '#ff2d55', cur = null, input = null;
  function paint(s) { c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = s.c; c.fillStyle = s.c; c.lineWidth = s.t === 'hl' ? 22 : 4; if (s.t === 'hl') c.globalAlpha = .35;
    if (s.t === 'pen' || s.t === 'hl') { c.beginPath(); s.p.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
    else if (s.t === 'rect') c.strokeRect(s.a[0], s.a[1], s.b[0] - s.a[0], s.b[1] - s.a[1]);
    else if (s.t === 'arrow') { const [x1, y1] = s.a, [x2, y2] = s.b; const ang = Math.atan2(y2 - y1, x2 - x1); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 18 * Math.cos(ang - .45), y2 - 18 * Math.sin(ang - .45)); c.lineTo(x2 - 18 * Math.cos(ang + .45), y2 - 18 * Math.sin(ang + .45)); c.closePath(); c.fill(); }
    else if (s.t === 'text') { c.font = '700 28px Segoe UI'; c.shadowColor = '#000a'; c.shadowBlur = 4; c.fillText(s.s, s.a[0], s.a[1]); } c.restore(); }
  function redraw() { c.clearRect(0, 0, innerWidth, innerHeight); c.fillStyle = 'rgba(0,0,0,0.004)'; c.fillRect(0, 0, innerWidth, innerHeight); shapes.forEach(paint); if (cur) paint(cur); }
  addEventListener('resize', fit); fit();
  cv.addEventListener('mousedown', (e) => { if (input) commit(); const p = [e.clientX, e.clientY]; if (tool === 'text') { input = document.createElement('input'); Object.assign(input.style, { position: 'fixed', left: p[0] + 'px', top: p[1] - 20 + 'px', font: '700 28px Segoe UI', color, background: '#0006', border: '1px dashed #fff', outline: 'none', minWidth: '120px' }); document.body.append(input); input.__p = p; setTimeout(() => input.focus(), 0); input.addEventListener('keydown', (k) => { if (k.key === 'Enter') commit(); if (k.key === 'Escape') { input.remove(); input = null; } k.stopPropagation(); }); return; } cur = { t: tool, c: color, p: [p], a: p, b: p }; });
  cv.addEventListener('mousemove', (e) => { if (!cur) return; const p = [e.clientX, e.clientY]; if (cur.t === 'pen' || cur.t === 'hl') cur.p.push(p); else cur.b = p; redraw(); });
  addEventListener('mouseup', () => { if (cur) { shapes.push(cur); cur = null; redraw(); } });
  function commit() { if (input && input.value.trim()) { shapes.push({ t: 'text', c: color, a: input.__p, s: input.value }); redraw(); } if (input) input.remove(); input = null; }
  document.querySelectorAll('#bar [data-t]').forEach((b) => b.addEventListener('click', () => { tool = b.dataset.t; document.querySelectorAll('#bar [data-t]').forEach((x) => x.classList.toggle('on', x === b)); }));
  document.querySelectorAll('#bar .c').forEach((b) => b.addEventListener('click', () => { color = b.dataset.c; document.querySelectorAll('#bar .c').forEach((x) => x.classList.toggle('on', x === b)); }));
  const undo = () => { shapes.pop(); redraw(); }; document.getElementById('und').onclick = undo; document.getElementById('clr').onclick = () => { shapes = []; redraw(); }; const close = () => window.api.send('x:draw:close'); document.getElementById('cls').onclick = close;
  addEventListener('keydown', (e) => { if (input) return; if (e.key === 'Escape') close(); else if (e.ctrlKey && e.key.toLowerCase() === 'z') undo(); else if (e.key === 'Delete') { shapes = []; redraw(); } else { const m = { p: 'pen', a: 'arrow', r: 'rect', h: 'hl', t: 'text' }[e.key.toLowerCase()]; if (m && !e.ctrlKey) document.querySelector(`#bar [data-t="${m}"]`).click(); } });
})();
