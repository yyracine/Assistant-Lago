// Painel flutuante de hardware: CPU, GPU, RAM e rede, em neon. Atualizado pelo Assistant Lago a cada ~2 s.
(function () {
  'use strict';
  const api = window.api; const $ = (s) => document.querySelector(s); const w = $('#w');
  const rate = (b) => { b = b || 0; return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB/s' : Math.round(b / 1024) + ' KB/s'; };
  const set = (id, pct, text, temp) => { const m = $(id); if (!m) return; pct = Math.max(0, Math.min(100, Math.round(pct || 0))); m.querySelector('i').style.width = pct + '%'; m.querySelector('.v').textContent = text; m.classList.toggle('warn', pct >= 70 && pct < 90); m.classList.toggle('hot', pct >= 90 || (temp || 0) >= 85); };
  api.on('widget:stats', (s) => {
    set('#mCpu', s.cpu, Math.round(s.cpu) + '%', s.cpuTemp); $('#tCpu').textContent = s.cpuTemp ? Math.round(s.cpuTemp) + '°' : '';
    if (s.gpu) { $('#mGpu').style.display = ''; set('#mGpu', s.gpu.util, Math.round(s.gpu.util) + '%', s.gpu.temp); $('#tGpu').textContent = s.gpu.temp ? s.gpu.temp + '°' : ''; } else $('#mGpu').style.display = 'none';
    set('#mRam', s.ramPct, `${(s.ramUsed / 1073741824).toFixed(1)} GB`); $('#nd').textContent = rate(s.net && s.net.down); $('#nu').textContent = rate(s.net && s.net.up);
  });
  api.on('widget:mode', ({ compact, opacity }) => { w.classList.toggle('compact', !!compact); if (opacity) document.body.style.opacity = opacity; });
  $('#bMode').onclick = () => api.invoke('widget:compact', { compact: !w.classList.contains('compact') }); $('#bX').onclick = () => api.invoke('widget:set', { on: false }); $('#bBoost').onclick = () => api.invoke('boost:run');
  api.invoke('widget:state').then((s) => { w.classList.toggle('compact', !!s.compact); if (s.opacity) document.body.style.opacity = s.opacity; }).catch(() => {});
  w.addEventListener('wheel', (e) => { e.preventDefault(); api.invoke('widget:state').then((s) => api.invoke('widget:opacity', { v: Math.max(0.35, Math.min(1, (s.opacity || 0.9) + (e.deltaY < 0 ? 0.05 : -0.05))) })); }, { passive: false });
})();
