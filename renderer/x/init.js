// Assistant Lago 1.10 — inicialização das telas novas: eventos do main, busca universal (Ctrl+K), tarefas "Enviar para".
(function () {
  'use strict';
  const K = window.__x; if (!K) return; const { api, toast } = K;
  // trabalhos vindos do "Enviar para" / atalho do Explorer: abre a tela de converter (monta se preciso) e entrega os arquivos
  api.on('x:job', (p) => { window.__zp.goto('arquivos/converter'); setTimeout(() => { if (K.jobHandler) K.jobHandler(p); }, 120); });
  api.on('x:focus', ({ what }) => { if (what === 'task') setTimeout(() => { const i = document.querySelector('#tab-prod .pane[data-sub="tarefas"] input'); if (i) i.focus(); }, 200); });
  // busca universal
  window.__xPal = async (q, cb) => {
    const items = []; const low = q.toLowerCase();
    try { const t = await K.call('tasks:list', { filter: 'abertas' }); for (const x of (t.items || [])) if (x.title.toLowerCase().includes(low)) items.push({ kind: 'item', label: '✅ Tarefa: ' + x.title, run: () => window.__zp.goto('prod/tarefas') }); } catch {}
    try { const n = await api.invoke('notes:list', {}); for (const x of (n.items || n.notes || []).slice(0, 80)) if (String(x.text || '').toLowerCase().includes(low)) items.push({ kind: 'item', label: '📝 Nota: ' + String(x.text).slice(0, 60), run: () => window.__zp.goto('inicio') }); } catch {}
    cb(items.slice(0, 5));
    try { const r = await K.call('find:search', { q }); if (r.ok) cb([...items.slice(0, 4), ...r.items.slice(0, 6).map((f) => ({ kind: 'find', label: (f.dirItem ? '📁 ' : '📄 ') + f.name, run: () => K.call('fs:open', { path: f.p }) }))]); } catch {}
  };
  setTimeout(() => { K.ready.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); }, 0);
})();
