// Assistant Lago 1.9 — Otimizar: limpeza focada, Boost/Foco/Congelar, Inicialização, Desinstalador profundo, Drivers; Perfis em Rotinas; novos ajustes.
(function () {
  'use strict';
  const Z = window.__z; if (!Z) return; const { api, h, $, toast, say, fmtB } = Z; const Zp = window.__zp;
  const setS = (patch) => api.invoke('settings:set', patch);
  const sw = (el, t) => h('label', { class: 'sw' }, el, h('span'), ' ' + t);
  const lines = (s) => String(s || '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  const mb = (n) => (n / 1048576 >= 1024 ? (n / 1073741824).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB');

  // ---------------- LIMPEZA: pastas próprias de cache
  const cl = $('#tab-limpeza'); const customCard = h('div', { class: 'card2' }); cl.append(customCard);
  async function drawCustom() {
    const S = Z.S() || {}; const list = (S.clean && S.clean.custom) || [];
    customCard.replaceChildren(h('h4', { text: '🎬 Caches de editores de vídeo, imagem e fatiadores 3D' }), h('div', { class: 'sub', text: 'O Assistant Lago acha sozinho os caches de DaVinci, Premiere, Filmora, CapCut, Photoshop, Blender, Cura, PrusaSlicer, Bambu Studio e outros — só pastas de cache/temporários/logs. Nunca toca em projetos, mídia, bibliotecas nem backups, e pula o programa se ele estiver aberto. Marque os itens acima e clique em “Limpar selecionados”.' }),
      h('div', { class: 'sub', text: 'Pastas de cache que você mesmo escolheu:' }), h('div', { class: 'list' }, ...(list.length ? list.map((d) => h('div', { class: 'li' }, h('span', { class: 'g mono', title: d, text: d }), h('button', { text: '✕', title: 'Remover da lista', onclick: async () => { await api.invoke('clean:removeDir', { dir: d }); } }))) : [h('div', { class: 'sub', text: 'Nenhuma.' })])),
      h('div', { class: 'row' }, h('button', { class: 'ghost', text: '＋ Adicionar pasta de cache…', onclick: async () => { const r = await api.invoke('clean:addDir'); if (r && r.message) toast(r.message, r.ok ? '' : 'erro'); } })));
  }
  Z.on('limpeza', drawCustom); api.on('settings', () => { if ($('#tab-limpeza').classList.contains('on')) drawCustom(); });

  // ---------------- BOOST + FOCO + CONGELAR
  const pb = $('#pane-boost'); let fst = { active: false }; let fTimer = null;
  const fmtT = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  function drawFocus() { const el = $('#focusBox'); if (!el) return; if (!fst.active) { el.replaceChildren(); return; } el.replaceChildren(h('div', { class: 'focusbar' }, h('span', { text: '🎯' }), h('div', { style: 'flex:1' }, h('div', { text: 'Modo Foco ligado' + (fst.opts && fst.opts.label ? ' — ' + fst.opts.label : '') }), h('small', { class: 'sub', text: 'Notificações do Windows silenciadas' })), h('b', { id: 'fLeft', text: fmtT(fst.left || 0) }), h('button', { class: 'no', text: 'Parar', onclick: () => api.invoke('focus:stop') }))); }
  api.on('focus:state', (st) => { fst = st; drawFocus(); }); const loadFocus = async () => { fst = await api.invoke('focus:state'); drawFocus(); };
  async function procList() {
    const box = $('#procBox'); box.replaceChildren(h('div', { class: 'sub', text: 'Lendo programas abertos…' })); const r = await api.invoke('proc:list'); const items = (r.items || []).filter((p) => p.ws > 40 * 1048576 || p.window).slice(0, 40);
    box.replaceChildren(...items.map((p) => h('div', { class: 'prog' }, h('div', { class: 'g' }, h('b', { text: p.name + (p.suspended ? '  ❄️ congelado' : '') }), h('small', { text: `${mb(p.ws)} de RAM${p.window ? ' · janela aberta' : ' · segundo plano'}${p.protected ? ' · do sistema' : ''}` })),
      p.protected ? h('span', { class: 'pill', text: 'protegido' }) : [h('button', { class: 'ghost', text: p.suspended ? '▶ Descongelar' : '❄ Congelar', title: 'Congelar pausa o programa sem fechar (0% de CPU); descongelar volta de onde parou', onclick: async () => { const x = await api.invoke('proc:suspend', { pids: p.pids, on: !p.suspended }); toast(x.message || (x.ok ? 'Pronto.' : 'Não deu.'), x.ok ? '' : 'erro'); procList(); } }), h('button', { class: 'ghost', text: 'Fechar', onclick: async () => { if (!confirm(`Fechar ${p.name}? Trabalho não salvo nele será perdido.`)) return; const x = await api.invoke('proc:close', { names: [p.exe] }); toast(x.message); procList(); } })])));
  }
  function drawBoost() {
    const S = Z.S() || {}; const bs = S.boost || {}; const fs = S.focus || {}; const wd = S.widget || {};
    const close = h('textarea', { rows: 3, placeholder: 'OneDrive.exe\nDiscord.exe', value: (bs.closeApps || []).join('\n') }); const susp = h('textarea', { rows: 3, placeholder: 'chrome.exe\nsteam.exe', value: (bs.suspend || []).join('\n') });
    const fm = h('input', { type: 'number', min: 1, max: 600, value: fs.minutes || 25 }); const fl = h('input', { placeholder: 'Em que vai focar? (opcional)' }); const fsil = h('input', { type: 'checkbox' }); fsil.checked = fs.silence !== false; const fz = h('input', { type: 'checkbox' }); fz.checked = !!(fs.suspend && fs.suspend.length);
    const msg = h('div', { class: 'sub' });
    pb.replaceChildren(h('div', { id: 'focusBox' }),
      h('div', { class: 'card2' }, h('h4', { text: '🚀 PC Boost instantâneo' }), h('div', { class: 'sub', text: 'Libera memória RAM, fecha os programas inúteis da lista e deixa o Windows no plano de desempenho. Atalho global: Ctrl+Alt+B (ou diga “boost”).' }),
        h('div', { class: 'row' }, h('button', { text: '🚀 Dar boost agora', onclick: async (e) => { e.target.disabled = true; const r = await api.invoke('boost:run'); e.target.disabled = false; say(msg, r.message, !!r.ok); procList(); } }), h('button', { class: 'ghost', text: '▶ Descongelar tudo', onclick: async () => { const r = await api.invoke('boost:undo'); say(msg, r.message, !!r.ok); procList(); } })), msg,
        h('label', { class: 'f' }, 'Programas que o Boost pode FECHAR (um por linha)', close), h('label', { class: 'f' }, 'Programas que o Boost pode CONGELAR (pausa sem fechar)', susp),
        h('div', { class: 'row' }, h('button', { class: 'ghost', text: 'Salvar listas', onclick: async () => { await setS({ boost: { closeApps: lines(close.value), suspend: lines(susp.value) } }); say(msg, 'Listas salvas.', true); } }), h('button', { class: 'ghost', text: '＋ Sugeridos', title: 'OneDrive, Teams, Discord, Steam, launchers…', onclick: async () => { const r = await api.invoke('proc:list'); close.value = [...new Set([...lines(close.value), ...(r.suggested || [])])].join('\n'); } }))),
      h('div', { class: 'card2' }, h('h4', { text: '🎯 Modo Foco' }), h('div', { class: 'sub', text: 'Silencia as notificações do Windows (pop-ups, avisos de apps) enquanto você grava, edita ou joga, e devolve tudo no fim — mesmo se o Assistant Lago fechar.' }),
        h('div', { class: 'grid2' }, h('label', { class: 'f' }, 'Minutos', fm), h('label', { class: 'f' }, 'Foco em', fl)), h('div', { class: 'grid2' }, sw(fsil, 'Silenciar notificações'), sw(fz, 'Congelar a lista de cima')),
        h('div', { class: 'row' }, h('button', { text: '🎯 Ligar foco', onclick: async () => { const r = await api.invoke('focus:start', { minutes: +fm.value || 25, label: fl.value, silence: fsil.checked, suspend: fz.checked ? lines(susp.value) : [] }); toast(r.message, r.ok ? '' : 'erro'); loadFocus(); } }), h('button', { class: 'ghost', text: 'Salvar como padrão', onclick: async () => { await setS({ focus: { minutes: +fm.value || 25, silence: fsil.checked, suspend: fz.checked ? lines(susp.value) : [] } }); toast('Padrão salvo.'); } }))),
      h('div', { class: 'card2' }, h('h4', { text: '📟 Painel flutuante de hardware' }), h('div', { class: 'sub', text: 'Janelinha sempre por cima com CPU, GPU, temperatura, RAM e rede (neon). Dá para arrastar, deixar compacta e ajustar a transparência.' }),
        h('div', { class: 'row' }, sw(h('input', { type: 'checkbox', ...(wd.on ? { checked: '' } : {}), onchange: (e) => api.invoke('widget:set', { on: e.target.checked }) }), 'Mostrar painel flutuante'), sw(h('input', { type: 'checkbox', ...(wd.temp !== false ? { checked: '' } : {}), onchange: (e) => setS({ widget: { temp: e.target.checked } }) }), 'Temperaturas'))),
      h('div', { class: 'card2' }, h('h4', { text: '❄️ Programas abertos (RAM e congelar)' }), h('div', { class: 'row' }, h('button', { class: 'ghost', text: '↻ Atualizar', onclick: procList })), h('div', { id: 'procBox', class: 'list' })));
    loadFocus(); procList();
  }
  Z.on('otimizar/boost', drawBoost); setInterval(() => { if (fst.active && $('#fLeft')) { fst.left = Math.max(0, (fst.left || 0) - 1); $('#fLeft').textContent = fmtT(fst.left); } }, 1000);

  // ---------------- INICIALIZAÇÃO
  const ps_ = $('#pane-startup'); let sq = '';
  async function drawStartup() {
    ps_.replaceChildren(h('div', { class: 'sub', text: 'Lendo programas que iniciam com o Windows…' })); const r = await api.invoke('startup:list'); const all = r.items || [];
    const draw = () => { const l = all.filter((x) => !sq || (x.name + x.command).toLowerCase().includes(sq.toLowerCase())); box.replaceChildren(...l.map((x) => h('div', { class: 'prog' }, h('label', { class: 'sw' }, h('input', { type: 'checkbox', ...(x.enabled ? { checked: '' } : {}), onchange: async (e) => { const t = e.target; const res = await api.invoke('startup:toggle', { id: x.id, enabled: t.checked }); if (!res.ok) { t.checked = !t.checked; toast(res.message || 'Não consegui mudar (pode precisar de administrador).', 'erro'); } else toast(`${x.name}: ${t.checked ? 'vai iniciar com o Windows' : 'não inicia mais com o Windows'}.`); } }), h('span')),
      h('div', { class: 'g' }, h('b', { text: x.name }), h('small', { class: 'mono', title: x.command, text: x.command })), h('span', { class: 'tag', text: x.label || x.kind }), h('button', { class: 'ghost', text: '📂', title: 'Mostrar o arquivo', onclick: () => api.invoke('startup:open', { id: x.id }) })))); if (!l.length) box.append(h('div', { class: 'sub', text: 'Nada encontrado.' })); };
    const box = h('div', { class: 'list' });
    ps_.replaceChildren(h('div', { class: 'sub', text: 'Desligue o que não precisa abrir sozinho: o Windows liga mais rápido e sobra memória. Nada é apagado — dá para religar a qualquer momento. Para silenciar pop-ups enquanto trabalha, use o Modo Foco.' }), h('div', { class: 'row' }, h('input', { placeholder: 'Buscar…', oninput: (e) => { sq = e.target.value; draw(); } }), h('button', { class: 'ghost', text: '↻', onclick: drawStartup })), box); draw();
  }
  Z.on('otimizar/startup', drawStartup);

  // ---------------- DESINSTALADOR PROFUNDO
  const pu = $('#pane-uninst'); let progs = []; let pq = ''; let sortBy = 'name'; let cur = null;
  const kindIco = { folder: '📁', file: '📄', regkey: '🗝️', regvalue: '🗝️', service: '⚙️', task: '🕒', run: '🚀' };
  async function drawUninst() {
    pu.replaceChildren(h('div', { class: 'sub', text: 'Lendo programas instalados…' })); const r = await api.invoke('prog:list'); progs = r.items || []; paintUninst();
  }
  function paintUninst() {
    const list = h('div', { class: 'list' }); const search = h('input', { placeholder: 'Buscar programa…', value: pq, oninput: (e) => { pq = e.target.value; drawList(); } });
    const sel = h('select', { onchange: (e) => { sortBy = e.target.value; drawList(); } }, ...[['name', 'Nome'], ['size', 'Maior primeiro'], ['date', 'Mais recente']].map(([v, t]) => h('option', { value: v, text: t, ...(sortBy === v ? { selected: '' } : {}) })));
    const drawList = () => { let l = progs.filter((p) => !pq || (p.name + ' ' + (p.publisher || '')).toLowerCase().includes(pq.toLowerCase())); l = [...l].sort((a, b) => sortBy === 'size' ? (b.sizeKb || 0) - (a.sizeKb || 0) : sortBy === 'date' ? String(b.date || '').localeCompare(String(a.date || '')) : a.name.localeCompare(b.name, 'fr-FR')); list.replaceChildren(...l.slice(0, 300).map((p) => h('div', { class: 'prog' }, h('div', { class: 'g' }, h('b', { title: p.name, text: p.name }), h('small', { text: [p.version, p.publisher, p.sizeKb ? fmtB(p.sizeKb * 1024) : '', p.kind === 'store' ? 'Loja' : ''].filter(Boolean).join(' · ') })),
      p.protected ? h('span', { class: 'pill', text: 'protegido' }) : [h('button', { text: '🗑️ Desinstalar', title: 'Desinstala e depois procura os restos', onclick: () => removeProg(p) }), h('button', { class: 'ghost', text: '🔍 Só restos', title: 'Para programa que já foi desinstalado: procura o que sobrou', onclick: () => leftovers(p) })]))); if (!l.length) list.append(h('div', { class: 'sub', text: 'Nada encontrado.' })); };
    pu.replaceChildren(h('div', { class: 'sub', text: `${progs.length} programas. O desinstalador absoluto roda o desinstalador do próprio programa e depois procura pastas, entradas do registro, serviços e tarefas que sobraram — com prévia, e guarda cópia do registro apagado.` }), h('div', { class: 'row' }, search, sel, h('button', { class: 'ghost', text: '↻', onclick: drawUninst }), h('button', { class: 'ghost', text: '📂 Backups', title: 'Abrir a pasta com as cópias do registro apagado', onclick: () => api.invoke('app:openPath', { which: 'backups' }) })), list, h('div', { id: 'leftBox' })); drawList();
  }
  async function removeProg(p) {
    if (!confirm(`Desinstalar "${p.name}"?\n\nO Assistant Lago abre o desinstalador do programa e, depois, procura os restos para você aprovar.`)) return;
    const r = await api.invoke('prog:uninstall', { id: p.id }); toast(r.message, r.ok ? '' : 'erro'); await leftovers(p);
  }
  async function leftovers(p) {
    const box = $('#leftBox'); box.replaceChildren(h('div', { class: 'card2' }, h('div', { class: 'sub', text: `Procurando restos de ${p.name}…` }))); box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const r = await api.invoke('prog:scan', { id: p.id }); if (!r.ok) return box.replaceChildren(h('div', { class: 'card2 sub', text: r.message }));
    const items = r.items || []; if (!items.length) return box.replaceChildren(h('div', { class: 'card2' }, h('h4', { text: '✅ Limpo' }), h('div', { class: 'sub', text: `Não sobrou nada de ${p.name}.` })));
    const boxes = []; const msg = h('div', { class: 'sub' });
    const rows = items.map((it) => { const cb = h('input', { type: 'checkbox', ...(it.strong ? { checked: '' } : {}) }); boxes.push([cb, it]); return h('label', { class: 'li' }, cb, h('span', { class: 'tag' + (it.kind.startsWith('reg') ? ' reg' : '') + (it.strong ? '' : ' fraco'), text: kindIco[it.kind] ? kindIco[it.kind] + ' ' + it.kind : it.kind }), h('span', { class: 'g mono', title: it.path, text: it.path }), h('small', { text: it.bytes ? fmtB(it.bytes) : it.why ? '' : '' }), it.why ? h('small', { title: it.why, text: it.strong ? '' : '⚠️ ' + it.why }) : ''); });
    box.replaceChildren(h('div', { class: 'card2 leftovers' }, h('h4', { text: `🧹 Restos de ${p.name} (${items.length})` }), h('div', { class: 'sub', text: 'Marcados = têm o nome do programa com certeza. Os com ⚠️ (pastas do fabricante) vêm desmarcados: pode ter outros programas dele. Confira antes de apagar.' }), h('div', { class: 'list' }, ...rows),
      h('div', { class: 'row' }, h('button', { class: 'ghost', text: 'Marcar tudo', onclick: () => boxes.forEach(([c]) => (c.checked = true)) }), h('button', { class: 'ghost', text: 'Desmarcar', onclick: () => boxes.forEach(([c]) => (c.checked = false)) }), h('button', { class: 'no', text: '🗑️ Apagar marcados', onclick: async (e) => { const pick = boxes.filter(([c]) => c.checked).map(([, it]) => it); if (!pick.length) return say(msg, 'Nada marcado.', false); if (!confirm(`Apagar ${pick.length} item(ns) de ${p.name}? Uma cópia do registro será guardada.`)) return; e.target.disabled = true; const x = await api.invoke('prog:clean', { items: pick, name: p.name }); say(msg, x.message, !!x.ok); progs = progs.filter((q) => q.id !== p.id); } })), msg));
  }
  api.on('prog:search', ({ q }) => { pq = q || ''; Zp.goto('otimizar/desinstalar'); });
  Z.on('otimizar/desinstalar', drawUninst);

  // ---------------- DRIVERS
  const pd = $('#pane-drivers');
  async function drawDrivers() {
    pd.replaceChildren(h('div', { class: 'card2' }, h('h4', { text: '🧩 Drivers' }), h('div', { class: 'sub', text: 'Procura drivers desatualizados e novos para placa de vídeo, chipset, áudio, rede e periféricos.' }), h('div', { class: 'row' }, h('button', { text: '🔎 Procurar drivers', onclick: scanDrivers }))), h('div', { id: 'drvBox' }));
  }
  async function scanDrivers() {
    const box = $('#drvBox'); box.replaceChildren(h('div', { class: 'card2 sub', text: 'Analisando (pode levar até 1–2 minutos)…' })); const r = await api.invoke('drv:scan'); if (!r || r.ok === false) return box.replaceChildren(h('div', { class: 'card2 sub', text: (r && r.message) || 'Não consegui analisar.' }));
    const g = r.gpu; const vend = (v) => h('button', { class: 'ghost', text: 'Página oficial ' + v, onclick: () => api.invoke('drv:open', { vendor: v }) });
    const msg = h('div', { class: 'sub' }); const old = (r.drivers || []).filter((d) => d.old).slice(0, 25);
    box.replaceChildren(
      g ? h('div', { class: 'card2' }, h('h4', { text: '🎮 Placa de vídeo' }), h('div', { text: `${g.name || ''} · driver ${g.version || '?'}${g.date ? ' · de ' + new Date(g.date).toLocaleDateString('fr-FR') : ''}` }), g.old ? h('div', { class: 'pill warn', text: `Driver com ${Math.round((g.ageDays || 0) / 30)} meses — vale atualizar` }) : h('div', { class: 'pill on', text: 'Driver recente' }), h('div', { class: 'row' }, ...(g.vendor ? [vend(g.vendor)] : [vend('nvidia'), vend('amd'), vend('intel')]))) : '',
      h('div', { class: 'card2' }, h('h4', { text: `${(r.pending || []).length} driver(s) novo(s) disponível(is)` }), ...((r.pending || []).length ? (r.pending || []).map((d) => h('div', { class: 'li' }, h('span', { class: 'g', text: d.title || d.name }), h('small', { text: d.size ? fmtB(d.size) : '' }))) : [h('div', { class: 'sub', text: 'Nenhum driver novo encontrado. Está tudo em dia.' })]),
        (r.pending || []).length ? h('div', { class: 'row' }, h('button', { text: '⬇ Instalar drivers', onclick: async (e) => { if (!confirm('Instalar os drivers pendentes? O Windows vai pedir permissão de administrador e pode precisar reiniciar.')) return; e.target.disabled = true; const x = await api.invoke('drv:install'); say(msg, x.message, !!x.ok); e.target.disabled = false; } })) : '', msg),
      h('div', { class: 'card2' }, h('h4', { text: `Drivers antigos (${old.length})` }), ...(old.length ? old.map((d) => h('div', { class: 'li' }, h('span', { class: 'g', title: d.name, text: d.name }), h('small', { text: `${d.version || ''} · ${Math.round((d.ageDays || 0) / 365 * 10) / 10} anos` }))) : [h('div', { class: 'sub', text: 'Nenhum driver muito antigo.' })]), h('div', { class: 'sub', text: 'Driver antigo nem sempre é problema (alguns nunca mudam). Atualize só os que dão trouble.' })));
  }
  Z.on('otimizar/drivers', drawDrivers);

  // ---------------- ROTINAS: perfis de ambiente (macros)
  const rot = $('#tab-rotinas'); const pcard = h('div', { class: 'card2' }); rot.prepend(pcard);
  async function drawProfiles() {
    const r = await api.invoke('prof:list'); const types = r.types || {}; const list = r.items || [];
    pcard.replaceChildren(h('h4', { text: '🎛️ Perfis de ambiente' }), h('div', { class: 'sub', text: 'Um clique prepara o PC para um cenário (ou diga “modo gravação”). Edite os passos como quiser.' }),
      h('div', { class: 'list' }, ...list.map((p) => h('div', { class: 'prog' }, h('div', { class: 'g' }, h('b', { text: `${p.icon || '⚙️'} ${p.name}` }), h('small', { text: (p.steps || []).map((s) => types[s.t] || s.t).join(' → ') })), h('button', { text: '▶ Ativar', onclick: async () => { let x = await api.invoke('prof:run', { id: p.id }); if (x.needsConfirm) { if (!confirm(x.message)) return; x = await api.invoke('prof:run', { id: p.id, confirmed: true }); } toast(x.message, x.ok ? '' : 'erro'); } }), h('button', { class: 'ghost', text: '✎', title: 'Editar', onclick: () => editProfile(p, types) }), h('button', { class: 'ghost', text: '✕', onclick: async () => { if (confirm('Apagar o perfil ' + p.name + '?')) { await api.invoke('prof:delete', { id: p.id }); drawProfiles(); } } })))),
      h('div', { class: 'row' }, h('button', { class: 'ghost', text: '＋ Novo perfil', onclick: () => editProfile({ name: 'Meu perfil', icon: '⚙️', steps: [] }, types) }), h('button', { class: 'ghost', text: 'Restaurar os de fábrica', onclick: async () => { if (confirm('Voltar os perfis ao padrão? Os seus serão apagados.')) { await api.invoke('prof:reset'); drawProfiles(); } } })), h('div', { id: 'profEd' }));
  }
  function editProfile(p, types) {
    const name = h('input', { value: p.name }); const icon = h('input', { value: p.icon || '⚙️', style: 'width:60px;flex:none' }); const warn = h('input', { value: p.warn || '', placeholder: 'Aviso para confirmar antes de rodar (opcional)' }); const stepsBox = h('div', { class: 'list' }); const steps = (p.steps || []).map((s) => ({ ...s }));
    const draw = () => stepsBox.replaceChildren(...steps.map((s, i) => h('div', { class: 'row', style: 'margin:0' }, h('select', { onchange: (e) => { s.t = e.target.value; } }, ...Object.entries(types).map(([k, t]) => h('option', { value: k, text: t, ...(s.t === k ? { selected: '' } : {}) }))), h('input', { value: s.v === undefined ? '' : String(s.v), placeholder: 'valor (programa, site, minutos…)', oninput: (e) => { s.v = e.target.value; } }), h('button', { class: 'ghost', text: '✕', onclick: () => { steps.splice(i, 1); draw(); } })))); draw();
    $('#profEd').replaceChildren(h('div', { class: 'card2' }, h('div', { class: 'row' }, icon, name), h('label', { class: 'f' }, 'Confirmação', warn), h('div', { class: 'sub', text: 'Passos (rodam de cima para baixo):' }), stepsBox, h('div', { class: 'row' }, h('button', { class: 'ghost', text: '＋ Passo', onclick: () => { steps.push({ t: 'app', v: '' }); draw(); } }), h('button', { text: 'Salvar perfil', onclick: async () => { await api.invoke('prof:save', { profile: { ...p, name: name.value, icon: icon.value, warn: warn.value, steps: steps.map((s) => ({ ...s, v: ['focus', 'volume'].includes(s.t) ? Number(s.v) || 0 : s.v === 'true' ? true : s.v === 'false' ? false : s.v })) } }); $('#profEd').replaceChildren(); drawProfiles(); } }))));
  }
  Z.on('rotinas', drawProfiles); api.on('settings', () => { if (rot.classList.contains('active')) drawProfiles(); });

  // ---------------- AJUSTES: avisos na tela, atalhos novos
  const ajGeral = $('#pane-aj-geral'); const aCard = h('div', { class: 'card2' }); ajGeral.append(aCard);
  function drawAlarms() {
    const S = Z.S() || {}; const al = S.alarms || {}; const ui = S.ui || {};
    const chk = (v, def, fn) => { const i = h('input', { type: 'checkbox', onchange: (e) => fn(e.target.checked) }); i.checked = v === undefined ? def : v !== false; return i; };
    aCard.replaceChildren(h('h4', { text: '🔔 Avisos e janela' }), h('div', { class: 'grid2' }, sw(chk(al.overlay, true, (v) => setS({ alarms: { overlay: v } })), 'Avisar com cartão na tela'), sw(chk(al.sound, true, (v) => setS({ alarms: { sound: v } })), 'Tocar som'), sw(chk(al.spoken, true, (v) => setS({ alarms: { spoken: v } })), 'Falar o lembrete'), sw(chk(ui.autoGrow, true, (v) => setS({ ui: { autoGrow: v } })), 'Janela cresce sozinha quando a aba pede')),
      h('div', { class: 'grid2' }, h('label', { class: 'f' }, 'Posição do aviso', h('select', { onchange: (e) => setS({ alarms: { position: e.target.value } }) }, ...[['direita', 'Canto direito'], ['esquerda', 'Canto esquerdo'], ['centro', 'Centro da tela']].map(([v, t]) => h('option', { value: v, text: t, ...((al.position || 'direita') === v ? { selected: '' } : {}) })))), h('label', { class: 'f' }, 'Começar a avisar quantos minutos antes (0 = desligado)', h('input', { type: 'number', min: 0, max: 120, value: al.lead === undefined ? 10 : al.lead, onchange: (e) => setS({ alarms: { lead: Math.max(0, +e.target.value || 0) } }) })), sw(chk(al.preSound, true, (v) => setS({ alarms: { preSound: v } })), 'Sons de aviso conforme o horário chega'), sw(chk(al.blink, true, (v) => setS({ alarms: { blink: v } })), 'Cartão pisca cada vez mais rápido perto da hora'), h('label', { class: 'f' }, 'Some sozinho em (segundos, 0 = fica até dispensar)', h('input', { type: 'number', min: 0, max: 600, value: al.seconds === undefined ? 0 : al.seconds, onchange: (e) => setS({ alarms: { seconds: +e.target.value || 0 } }) }))),
      h('div', { class: 'grid2' }, sw(chk((S.sleep || {}).on, false, (v) => setS({ sleep: { on: v } })), '😴 Adormecer o Assistant Lago quando ficar muito tempo sem uso (libera memória)'), h('label', { class: 'f' }, 'Adormecer depois de quantos minutos parado', h('input', { type: 'number', min: 1, max: 240, value: (S.sleep || {}).minutes || 20, onchange: (e) => setS({ sleep: { minutes: Math.max(1, +e.target.value || 20) } }) }))),
      h('div', { class: 'sub', text: 'Dormindo, o ícone fecha os olhos e a tela pesada é descarregada da memória. Clique no ícone, use o atalho ou diga o nome dele para acordar: tudo recarrega e sincroniza sozinho. Não dorme com música tocando, janela aberta ou modo foco ativo.' }),
      h('div', { class: 'row' }, h('button', { class: 'ghost', text: '😴 Adormecer agora', onclick: () => api.invoke('x:sleep:now') }), h('button', { class: 'ghost', text: '🔔 Testar aviso', onclick: () => api.invoke('alarms:test') }), h('button', { class: 'ghost', text: 'Redefinir tamanho da janela', onclick: () => setS({ ui: { compact: null, full: null } }).then(() => toast('Na próxima vez que abrir, volta ao tamanho padrão.')) })),
      h('div', { class: 'sub', text: 'Atalhos: Ctrl+Alt+B = PC Boost · Ctrl+Alt+J = barra lateral de notas e ferramentas · Ctrl+J (com o painel aberto) alterna a barra · duplo clique no topo = tela cheia.' }));
  }
  Z.on('ajustes/geral', drawAlarms);
  Z.afterScan = () => {};
})();
