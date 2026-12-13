// Assistant Lago 1.9 — núcleo da camada nova: sub-abas, janela redimensionável/adaptável, barra lateral (dock).
(function () {
  'use strict';
  const api = window.api; const Zp = window.__zp; if (!api || !Zp) return;
  const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const { h, toast, fmtB } = Zp; const shell = $('#shell');
  const Z = window.__z = { api, $, $$, h, toast, fmtB, hooks: {}, dockTabs: {}, S: () => Zp.getS(),
    on(tabKey, fn) { (Z.hooks[tabKey] = Z.hooks[tabKey] || []).push(fn); },
    onTab(tab, sub) { for (const k of [tab, tab + '/' + sub, sub]) for (const f of Z.hooks[k] || []) { try { f(); } catch (e) { console.error(e); } } hint(tab, sub); },
    say(el, text, ok) { if (!el) return; el.textContent = text || ''; el.style.color = ok === false ? 'var(--bad)' : ok ? 'var(--ok)' : 'var(--mu)'; },
    btn(text, fn, cls = '') { return h('button', { class: cls, text, onclick: fn }); },
    async call(ch, p, label) { try { const r = await api.invoke(ch, p); return r; } catch (e) { toast((label || ch) + ': ' + (e.message || e), 'erro'); return { ok: false, message: String(e.message || e) }; } } };
  window.__zNow = (v) => { Z.nowTrack = v || null; (Z.nowListeners || []).forEach((f) => f(v)); };
  Z.nowListeners = [];

  // ---------- sub-abas (menu de cima de cada aba agrupada)
  $$('section.tab[data-subs]').forEach((sec) => {
    const tab = sec.id.replace('tab-', ''); const nav = h('div', { class: 'subnav' });
    sec.dataset.subs.split(',').forEach((x) => { const [id, label] = x.split(':'); nav.append(h('button', { 'data-sub': id, text: label, onclick: () => Zp.goto(tab + '/' + id) })); });
    sec.prepend(nav);
  });

  // ---------- janela: arrastar pelo topo, redimensionar pelas bordas, duplo clique alterna completo
  let gest = false; const endG = () => { if (gest) { gest = false; api.send('win:gestureEnd'); } };
  $('#hdr').addEventListener('mousedown', (e) => { if (e.button !== 0 || e.target.closest('button,input,select')) return; gest = true; api.send('win:gesture', { mode: 'move' }); });
  $('#hdr').addEventListener('dblclick', (e) => { if (e.target.closest('button,input,select')) return; endG(); api.invoke('win:mode', { mode: shell.classList.contains('full') ? 'compact' : 'full' }); });
  $$('#rz i').forEach((i) => i.addEventListener('mousedown', (e) => { if (e.button !== 0) return; e.preventDefault(); gest = true; api.send('win:gesture', { mode: 'resize', edge: i.dataset.e }); }));
  window.addEventListener('mouseup', endG); window.addEventListener('pointerup', endG); window.addEventListener('pointercancel', endG); window.addEventListener('blur', endG);
  window.addEventListener('mousemove', (e) => { if (gest && e.buttons === 0) endG(); }, true); document.addEventListener('mouseleave', () => { if (gest) setTimeout(() => { if (gest) endG(); }, 400); });
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('#hdr,#rz')) api.send('win:gestureEnd'); }, true); // clique comum: qualquer gesto antigo que ficou preso é encerrado

  // adaptação automática: classes por largura (w-xs … w-xl) para o conteúdo se reorganizar sozinho
  const widthClass = (w) => (w < 470 ? 'w-xs' : w < 640 ? 'w-sm' : w < 860 ? 'w-md' : w < 1060 ? 'w-lg' : 'w-xl');
  let wc = ''; const adapt = () => { const c = widthClass(shell.clientWidth); if (c !== wc) { shell.classList.remove('w-xs', 'w-sm', 'w-md', 'w-lg', 'w-xl'); shell.classList.add(c); wc = c; } };
  try { new ResizeObserver(adapt).observe(shell); } catch { window.addEventListener('resize', adapt); } adapt();
  // abas que pedem mais espaço: a janela cresce sozinha (se "ajustar automaticamente" estiver ligado) e volta ao tamanho normal depois
  const WANT = { player: [1040, 600], otimizar: [900, 560], ajustes: [900, 560], rotinas: [820, 560] };
  let hintT = null; function hint(tab) { clearTimeout(hintT); hintT = setTimeout(() => { const w = WANT[tab]; api.invoke('win:ensure', w ? { w: w[0], h: w[1] } : {}).catch(() => {}); }, 250); }

  // ---------- barra lateral (dock)
  const dock = $('#dock'); $('#card').append(dock); let dockOn = false; let dockNow = 'notas';
  const DT = [['notas', '📝 Notas'], ['lembretes', '⏰ Lembretes'], ['clip', '📋 Cópias'], ['tools', '🧰 Ferramentas']];
  function dockRender(id) { dockNow = id || dockNow; $$('#dockTabs button').forEach((b) => b.classList.toggle('on', b.dataset.d === dockNow)); const f = Z.dockTabs[dockNow]; const body = $('#dockBody'); body.replaceChildren(); if (f) f(body); }
  function setDock(on, silent) { dockOn = on === undefined ? !dockOn : !!on; dock.classList.toggle('hide', false); dock.classList.toggle('open', dockOn); shell.classList.toggle('dock-in', dockOn); $('#dockBtn').classList.toggle('on', dockOn); $('#bDock').classList.toggle('on', dockOn); if (dockOn) dockRender(); if (!silent) api.invoke('win:dock', { on: dockOn }).catch(() => {}); }
  $('#dockTabs').replaceChildren(...DT.map(([id, t]) => h('button', { 'data-d': id, text: t, onclick: () => dockRender(id) })));
  $('#dockBtn').onclick = () => setDock(); $('#bDock').onclick = () => setDock();
  document.addEventListener('keydown', (e) => { if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'j') { e.preventDefault(); setDock(); } });
  api.on('ui:dock', ({ open, toggle, tab }) => { if (tab) dockNow = tab; setDock(toggle ? undefined : open !== false); });
  api.on('notes:changed', () => { if (dockOn && dockNow === 'notas' && !document.activeElement.closest('#dockBody')) dockRender(); });
  api.on('reminders', () => { if (dockOn && dockNow === 'lembretes') dockRender(); });
  api.on('clip:changed', () => { if (dockOn && dockNow === 'clip' && !document.activeElement.closest('#dockBody')) dockRender(); });
  Z.openDock = (tab) => { if (tab) dockNow = tab; setDock(true); };
  setTimeout(() => { const S = Zp.getS(); if (S && S.ui && S.ui.dock) setDock(true, true); }, 700);
  window.__zDockOpen = () => dockOn;
})();
