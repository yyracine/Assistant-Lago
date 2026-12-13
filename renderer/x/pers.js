// Assistant Lago 1.10 — Personalizar: ícone, temas, modo leve, widgets, atalhos, macros, idioma, backup.
(function () {
  'use strict';
  const K = window.__x; if (!K) return; const { h, toast, api } = K; const S = () => (window.__zp.getS && window.__zp.getS()) || {};
  const root = document.documentElement;

  // ---------- temas
  const THEMES = { padrao: ['Neon (padrão)', {}], oceano: ['Oceano', { '--ac': '#4db8ff', '--ok': '#5af0c8', '--bg': '#050d18', '--bg2': '#0a1a30', '--bg3': '#0f2848', '--bd': '#1a4468' }], floresta: ['Floresta', { '--ac': '#5cff9a', '--ok': '#c6ff5c', '--bg': '#06110b', '--bg2': '#0c1f15', '--bg3': '#12301f', '--bd': '#1f5236' }], sunset: ['Pôr do sol', { '--ac': '#ff8a4d', '--ok': '#ffd23f', '--bg': '#140a0a', '--bg2': '#26110f', '--bg3': '#3a1a14', '--bd': '#613024' }], roxo: ['Ultravioleta', { '--ac': '#b784ff', '--ok': '#ff7ad9', '--bg': '#0d0716', '--bg2': '#1a0f2c', '--bg3': '#271645', '--bd': '#47306e' }], grafite: ['Grafite', { '--ac': '#9fb3c8', '--ok': '#7ee0a3', '--bg': '#0e0f12', '--bg2': '#181a20', '--bg3': '#232630', '--bd': '#363a48' }] };
  const VARS = ['--ac', '--ok', '--bg', '--bg2', '--bg3', '--bd'];
  function applyLook(s) { const x = (s && s.x) || {}; for (const v of VARS) root.style.removeProperty(v); const t = THEMES[x.theme] || THEMES.padrao; for (const [k, v] of Object.entries(t[1])) root.style.setProperty(k, v); if (x.accent && /^#[0-9a-f]{6}$/i.test(x.accent)) root.style.setProperty('--ac', x.accent); document.body.classList.toggle('lite', !!(s && s.ui && s.ui.lite)); }
  api.on('settings', applyLook); K.whenReady(() => applyLook(S())); setTimeout(() => applyLook(S()), 400); setTimeout(() => applyLook(S()), 1500);

  // ---------- ícone
  const PRESETS = {
    raio: ['⚡ Raio', (c) => `<path d="M138 18 56 142h56l-14 96 102-132h-60z" fill="#fff"/>`], coroa: ['👑 Coroa', () => `<path d="M40 190 28 80l54 44 46-72 46 72 54-44-12 110z" fill="#fff"/><rect x="40" y="198" width="176" height="18" rx="6" fill="#fff"/>`],
    escudo: ['🛡️ Escudo', () => `<path d="M128 22 40 56v70c0 56 38 90 88 108 50-18 88-52 88-108V56z" fill="#fff"/>`], robo: ['🤖 Robô', (c) => `<rect x="52" y="76" width="152" height="124" rx="28" fill="#fff"/><circle cx="96" cy="130" r="18" fill="${c}"/><circle cx="160" cy="130" r="18" fill="${c}"/><rect x="92" y="170" width="72" height="10" rx="5" fill="${c}"/><rect x="120" y="42" width="16" height="36" fill="#fff"/><circle cx="128" cy="38" r="12" fill="#fff"/>`],
    chama: ['🔥 Chama', () => `<path d="M132 20c10 44 62 66 62 126a66 66 0 0 1-132 0c0-30 18-48 30-66 2 22 12 34 24 38-8-34 2-68 16-98z" fill="#fff"/>`], estrela: ['⭐ Estrela', () => `<path d="M128 24l32 68 74 10-54 52 14 74-66-36-66 36 14-74-54-52 74-10z" fill="#fff"/>`],
    olho: ['👁️ Olho', (c) => `<path d="M16 128C52 70 92 48 128 48s76 22 112 80c-36 58-76 80-112 80S52 186 16 128z" fill="#fff"/><circle cx="128" cy="128" r="40" fill="${c}"/><circle cx="128" cy="128" r="18" fill="#fff"/>`], chip: ['🧠 Chip', (c) => `<rect x="64" y="64" width="128" height="128" rx="18" fill="#fff"/><rect x="92" y="92" width="72" height="72" rx="8" fill="${c}"/>${[84, 114, 144, 172].map((p) => `<rect x="${p}" y="32" width="10" height="30" fill="#fff"/><rect x="${p}" y="194" width="10" height="30" fill="#fff"/><rect x="32" y="${p}" width="30" height="10" fill="#fff"/><rect x="194" y="${p}" width="30" height="10" fill="#fff"/>`).join('')}`],
    planeta: ['🪐 Planeta', (c) => `<circle cx="128" cy="128" r="62" fill="#fff"/><ellipse cx="128" cy="132" rx="112" ry="26" fill="none" stroke="${c}" stroke-width="14" transform="rotate(-18 128 128)"/><ellipse cx="128" cy="132" rx="112" ry="26" fill="none" stroke="#fff" stroke-width="7" transform="rotate(-18 128 128)"/>`], trovao: ['🌩️ Nuvem', () => `<path d="M72 168a44 44 0 0 1 4-88 60 60 0 0 1 112 12 38 38 0 0 1-4 76z" fill="#fff"/><path d="M132 150l-22 40h22l-10 34 38-52h-24l12-22z" fill="#ffd23f"/>` ],
  };
  for (const [id, v] of Object.entries(window.__zMascots || {})) PRESETS[id] = [v[0], v[1], 'm']; // 1.14: bonequinhos, robôs e IAs
  const st = { preset: 'robofofo', c1: '#00e5ff', c2: '#7b4dff', shape: 'circulo', img: null, kind: 'preset', fit: 'inteira' };
  // 1.14: área segura por forma — no círculo o desenho encolhe para nada encostar na borda (antes os cantos eram cortados)
  const SAFE = { glyph: { circulo: 0.64, redondo: 0.74, quadrado: 0.8 }, m: { circulo: 0.9, redondo: 0.94, quadrado: 0.98 }, img: { circulo: 0.72, redondo: 0.84, quadrado: 0.92 } };
  const loadSvg = (svg) => new Promise((res, no) => { const i = new Image(); i.onload = () => res(i); i.onerror = no; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  const render = (size, o) => renderWith(Object.assign({}, st, o || {}), size);
  async function renderWith(st, size) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d'); const r = st.shape === 'circulo' ? size / 2 : st.shape === 'redondo' ? size * 0.22 : 0;
    c.save(); c.beginPath(); if (r >= size / 2) c.arc(size / 2, size / 2, size / 2, 0, 7); else c.roundRect(0, 0, size, size, r); c.clip();
    const bg = () => { const g = c.createLinearGradient(0, 0, size, size); g.addColorStop(0, st.c1); g.addColorStop(1, st.c2); c.fillStyle = g; c.fillRect(0, 0, size, size); };
    c.imageSmoothingQuality = 'high';
    if (st.kind === 'image' && st.img) {
      const W = st.img.naturalWidth || 256, H = st.img.naturalHeight || 256;
      if (st.fit === 'preencher') { const k = Math.max(size / W, size / H); c.drawImage(st.img, (size - W * k) / 2, (size - H * k) / 2, W * k, H * k); }
      else { bg(); const box = size * SAFE.img[st.shape]; const k = Math.min(box / W, box / H); c.drawImage(st.img, (size - W * k) / 2, (size - H * k) / 2, W * k, H * k); } // inteira: a imagem toda aparece, sem cortar
    } else {
      bg(); const P = PRESETS[st.preset] || PRESETS.raio; const sc = (P[2] === 'm' ? SAFE.m : SAFE.glyph)[st.shape]; const off = 128 * (1 - sc);
      const img = await loadSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${size}" height="${size}"><g transform="translate(${off} ${off}) scale(${sc})">${P[1](st.c2)}</g></svg>`); c.drawImage(img, 0, 0, size, size);
    }
    c.restore(); return cv;
  }
  const png = async (cv) => new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/png'))).arrayBuffer());

  K.tab({ id: 'pers', icon: '🎨', label: 'Personalizar', subs: [
    { id: 'icone', label: '🐙 Ícone', build(pane) {
      const prev = h('canvas', { width: 96, height: 96, style: 'width:96px;height:96px;border-radius:12px;background:#0006' }); const grid = h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin:8px 0' }); const msg = K.msg();
      const c1 = K.input('', { type: 'color', value: st.c1 }); const c2 = K.input('', { type: 'color', value: st.c2 }); const sh = K.select([['circulo', 'Círculo'], ['redondo', 'Quadrado arredondado'], ['quadrado', 'Quadrado']], st.shape);
      const draw = async () => { const cv = await render(96); const x = prev.getContext('2d'); x.clearRect(0, 0, 96, 96); x.drawImage(cv, 0, 0); };
      const fit = K.select([['inteira', 'Imagem inteira (sem cortar)'], ['preencher', 'Preencher a forma toda']], st.fit); fit.addEventListener('change', () => { st.fit = fit.value; draw(); });
      const thumbs = []; const mk = (id, label) => { const im = h('img', { width: 44, height: 44, style: 'width:44px;height:44px;display:block;margin:0 auto 4px' }); thumbs.push([id, im]); return h('button', { class: 'ghost xico', title: label, onclick: () => { st.kind = 'preset'; st.preset = id; draw(); } }, im, h('small', { text: label.replace(/^\S+\s/, '') })); };
      const grpM = h('div', { class: 'xgrid xicos' }); const grpG = h('div', { class: 'xgrid xicos' });
      for (const [id, [label, , kind]] of Object.entries(PRESETS)) (kind === 'm' ? grpM : grpG).append(mk(id, label));
      grid.append(K.sub('Bonequinhos, robôs e IAs'), grpM, K.sub('Símbolos'), grpG);
      const redrawThumbs = async () => { for (const [id, im] of thumbs) { const cv = await render(88, { kind: 'preset', preset: id }); im.src = cv.toDataURL(); } };
      let tt; const later = () => { clearTimeout(tt); tt = setTimeout(redrawThumbs, 250); };
      c1.addEventListener('input', () => { st.c1 = c1.value; draw(); later(); }); c2.addEventListener('input', () => { st.c2 = c2.value; draw(); later(); }); sh.addEventListener('change', () => { st.shape = sh.value; draw(); later(); });
      const upload = K.btn('🖼️ Usar minha imagem…', async () => { const p = await K.pick({ filters: [{ name: 'Imagem', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'ico'] }] }); if (!p[0]) return; const b = await K.readFile(p[0], 30); const url = URL.createObjectURL(new Blob([b], { type: { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', ico: 'image/x-icon' }[K.ext(p[0])] || 'image/jpeg' })); const i = new Image(); i.onload = () => { st.img = i; st.kind = 'image'; draw(); }; i.onerror = () => msg.say('Não consegui abrir essa imagem.', false); i.src = url; });
      const apply = K.btn('✅ Aplicar este ícone', async () => { msg.say('Aplicando…'); const orb = await png(await render(128)); const tray = await png(await render(32)); const win = await png(await render(256)); const ico = []; for (const s of [16, 24, 32, 48, 64, 128, 256]) ico.push({ size: s, png: await png(await render(s)) }); const r = await K.call('icon:set', { mode: st.kind === 'image' ? 'image' : 'preset', preset: st.preset, shape: st.shape, orb, tray, win, ico }); msg.say(r.message, r.ok); });
      const reset = K.btn('↩️ Voltar ao polvo original', async () => { const r = await K.call('icon:reset'); msg.say(r.message, r.ok); }, { cls: 'ghost' }); const exp = K.btn('💾 Salvar .ico (para o .exe)', async () => { const r = await K.call('icon:export'); if (!r.cancelled) msg.say(r.message, r.ok); }, { cls: 'ghost' });
      pane.append(K.card('Ícone do Assistant Lago', K.sub('Troca a bolinha flutuante, o ícone da bandeja e o da janela. Escolha um bonequinho, robô, IA ou símbolo, ou use a sua imagem. O polvo é o original — dá para voltar a qualquer momento.'), K.row(prev, h('div', {}, K.row(K.sub('Cores'), c1, c2, K.sub('Forma'), sh), K.row(upload, fit))), grid, K.row(apply, reset, exp), msg), K.sub('Observação: o ícone do arquivo .exe e do atalho do Windows é gravado na hora de compilar. Use “Salvar .ico”, troque assets/icon.ico do projeto e rode o build.bat.')); draw(); redrawThumbs();
    } },
    { id: 'aparencia', label: '🎨 Aparência', build(pane) {
      const s = S(); const x = s.x || {}; const grid = h('div', { class: 'xgrid' }); const acc = K.input('', { type: 'color', value: x.accent || '#00e5ff' });
      for (const [id, [label, vars]] of Object.entries(THEMES)) { const t = h('button', { class: 'ghost', text: label, onclick: async () => { await api.invoke('settings:set', { x: { theme: id, accent: '' } }); toast('Tema: ' + label); } }); t.style.borderLeft = `6px solid ${vars['--ac'] || '#00e5ff'}`; grid.append(t); }
      const lite = K.check('Modo leve: sem animações, sem desfoque e com menos consultas em segundo plano (mais fluido em PCs fracos e em jogos)', !!(s.ui && s.ui.lite), async (v) => { await api.invoke('settings:set', { ui: { lite: v } }); toast(v ? 'Modo leve ligado.' : 'Modo leve desligado.'); });
      const wd = x.widgets || {}; const w1 = K.check('Pomodoro no painel flutuante', wd.pomo !== false, (v) => api.invoke('settings:set', { x: { widgets: { pomo: v } } })); const w2 = K.check('Próxima tarefa no painel flutuante', wd.tasks !== false, (v) => api.invoke('settings:set', { x: { widgets: { tasks: v } } })); const w3 = K.check('Relógio no painel flutuante', wd.clock !== false, (v) => api.invoke('settings:set', { x: { widgets: { clock: v } } }));
      pane.append(K.card('Tema', grid, K.row(K.sub('Cor de destaque'), acc, K.btn('Aplicar', async () => { await api.invoke('settings:set', { x: { accent: acc.value } }); }, { cls: 'ghost' }))), K.card('Desempenho', lite, K.sub('Dica: o Assistant Lago já mede o sistema só a cada 20 s quando o painel está fechado.')), K.card('Widgets do painel flutuante', w1, w2, w3, K.sub('Mude o que aparece no widget fixo (Ajustes → Widget).')));
    } },
    { id: 'atalhos', label: '⌨️ Atalhos', build(pane) {
      const list = h('div'); const st2 = K.msg(); let cur = {}, defs = {};
      const draw = (labels) => { list.replaceChildren(...Object.keys(labels).map((k) => { const i = K.input('', { value: cur[k], w: '190px' }); i.readOnly = true; i.placeholder = 'clique e aperte as teclas'; i.addEventListener('keydown', (e) => { e.preventDefault(); if (e.key === 'Escape') return i.blur(); if (e.key === 'Backspace' || e.key === 'Delete') { i.value = ''; cur[k] = ''; return; } const m = []; if (e.ctrlKey) m.push('Ctrl'); if (e.altKey) m.push('Alt'); if (e.shiftKey) m.push('Shift'); if (e.metaKey) m.push('Super'); const key = e.key.length === 1 ? e.key.toUpperCase() : ({ ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ' ': 'Space' }[e.key] || e.key); if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return; if (!m.length && !/^F\d+$/.test(key)) return st2.say('Use pelo menos Ctrl, Alt ou Shift junto.', false); i.value = cur[k] = [...m, key].join('+'); }); return K.row(h('span', { class: 'xt', text: labels[k], style: 'flex:1;min-width:180px' }), i, K.btn('↩️', () => { i.value = cur[k] = defs[k]; }, { cls: 'ghost', title: 'Padrão' })); })); };
      K.call('hot:get').then((r) => { cur = { ...r.hot }; defs = r.defaults; draw(r.labels); });
      pane.append(K.card('Atalhos globais', K.sub('Clique no campo e aperte a combinação. Apague para desligar. Use Ctrl+Alt+Shift para não atrapalhar o teclado ABNT2 (o AltGr é Ctrl+Alt).'), list, K.row(K.btn('💾 Salvar atalhos', async () => { const r = await K.call('hot:set', { hot: cur }); st2.say(r.ok ? 'Atalhos atualizados.' : r.message, r.ok); }), st2)));
    } },
    { id: 'macros', label: '🤖 Macros e modos', build(pane) {
      const list = K.list(); let types = []; const nm = K.input('Nome da macro (ex.: modo trabalho)'); const vz = K.input('Frase de voz (opcional)'); const steps = h('div'); let cur = [];
      const lbl = { abrir: 'Abrir programa', site: 'Abrir site', texto: 'Digitar/colar texto', teclas: 'Enviar teclas (SendKeys)', esperar: 'Esperar (segundos)', perfil: 'Rodar perfil do Assistant Lago', volume: 'Volume (+/− 10)', fala: 'Falar', foco: 'Modo Foco (minutos)', boost: 'PC Boost', cmd: 'Comando do CMD', clique: 'Clique (x,y)' };
      const drawSteps = () => { steps.replaceChildren(...cur.map((s, i) => { const t = K.select(types.map((x) => [x, lbl[x] || x]), s.type); const v = K.input('valor', { value: s.value }); t.addEventListener('change', () => { s.type = t.value; }); v.addEventListener('input', () => { s.value = v.value; }); return K.row(t, v, K.btn('✖', () => { cur.splice(i, 1); drawSteps(); }, { cls: 'ghost' })); })); };
      async function draw() { const r = await K.call('macro:list'); types = r.types; list.replaceChildren(...(r.items || []).map((m) => h('div', { class: 'xit' }, h('b', { text: m.name }), h('span', { class: 'xt', text: m.steps.length + ' passos' + (m.voice ? ' · “' + m.voice + '”' : '') }), K.btn('▶️', async (b) => { const x = await K.call('macro:run', { id: m.id }); toast(x.message || (x.ok ? 'Pronto.' : 'Falhou.')); }, { cls: 'ghost' }), K.btn('✏️', () => { nm.value = m.name; vz.value = m.voice || ''; cur = m.steps.map((s) => ({ ...s })); nm.dataset.id = m.id; drawSteps(); }, { cls: 'ghost' }), K.btn('🗑️', async () => { await K.call('macro:remove', { id: m.id }); draw(); }, { cls: 'ghost' })))); if (!(r.items || []).length) K.empty(list, 'Nenhuma macro ainda.'); drawSteps(); }
      pane.append(K.card('Minhas macros', list), K.card('Criar / editar macro', K.sub('Encadeie passos: abrir programas, sites, digitar, esperar, rodar perfis… Por voz: “Assistant Lago, executa a macro modo trabalho”.'), K.row(nm, vz), steps, K.row(K.btn('➕ Passo', () => { cur.push({ type: types[0] || 'abrir', value: '' }); drawSteps(); }, { cls: 'ghost' }), K.btn('💾 Salvar macro', async () => { const r = await K.call('macro:save', { macro: { id: nm.dataset.id || undefined, name: nm.value, voice: vz.value, steps: cur } }); if (!r.ok) return toast(r.message, 'erro'); nm.value = vz.value = ''; delete nm.dataset.id; cur = []; draw(); toast('Macro salva.'); }), K.btn('⏹ Parar macro em execução', () => K.call('macro:stop'), { cls: 'ghost' })))); draw();
    } },
    { id: 'idioma', label: '🌎 Idioma', build(pane) {
      const sel = K.select([['pt', 'Português (Brasil)'], ['en', 'English'], ['es', 'Español']], (S().x && S().x.lang) || 'pt'); pane.append(K.card('Idioma da interface', K.sub('Traduz os menus e botões principais. As respostas do Assistant Lago seguem em português; as de IA podem ser pedidas em outro idioma.'), K.row(sel, K.btn('Aplicar', async () => { await api.invoke('settings:set', { x: { lang: sel.value } }); applyLang(sel.value); toast('Ok!'); }))));
    } },
    { id: 'backup', label: '💾 Backup', build(pane) {
      const st2 = K.msg(); pane.append(K.card('Backup e restauração das configurações', K.sub('Salva configurações, tarefas, hábitos, notas, listas e o cofre de senhas (cifrado) num arquivo .zeusbackup. As chaves de API não entram: cole-as de novo.'), K.row(K.btn('💾 Fazer backup…', async () => { const r = await K.call('cfg:backup'); if (!r.cancelled) st2.say(r.message, r.ok); }), K.btn('♻️ Restaurar backup…', async () => { if (!K.ask('Restaurar vai substituir seus dados atuais e reiniciar o Assistant Lago. Continuar?')) return; const r = await K.call('cfg:restore'); if (!r.cancelled) st2.say(r.message, r.ok); }, { cls: 'ghost' })), st2));
    } },
  ] });

  // ---------- idiomas (tradução leve dos rótulos principais)
  // [português, English, Español] — chave = texto SEM o emoji da frente; o emoji é mantido
  const TR = [
    ['Início', 'Home', 'Inicio'], ['Otimizar', 'Optimize', 'Optimizar'], ['Sistema', 'System', 'Sistema'], ['Celular', 'Phone', 'Móvil'], ['Rotinas', 'Routines', 'Rutinas'], ['Info', 'Info', 'Info'], ['Ajustes', 'Settings', 'Ajustes'], ['Ferramentas', 'Tools', 'Herramientas'],
    ['Arquivos', 'Files', 'Archivos'], ['Internet', 'Internet', 'Internet'], ['Programas', 'Programs', 'Programas'], ['Personalizar', 'Customize', 'Personalizar'], ['Produtivo', 'Productivity', 'Productivo'], ['Dia a dia', 'Daily life', 'Día a día'], ['Texto', 'Text', 'Texto'], ['Segurança', 'Security', 'Seguridad'], ['Manutenção', 'Maintenance', 'Mantenimiento'],
    ['Modo fácil', 'Easy mode', 'Modo fácil'], ['Família', 'Family', 'Familia'], ['Criador', 'Creator', 'Creador'], ['Converter', 'Convert', 'Convertir'], ['Tarefas', 'Tasks', 'Tareas'], ['Foco', 'Focus', 'Foco'],
    ['Buscar', 'Search', 'Buscar'], ['Duplicados e espaço', 'Duplicates and space', 'Duplicados y espacio'], ['Organizar', 'Organize', 'Organizar'], ['Backup', 'Backup', 'Copia de seguridad'], ['Cofre e privacidade', 'Vault and privacy', 'Caja fuerte y privacidad'],
    ['DNS mais rápido', 'Faster DNS', 'DNS más rápido'], ['Ping e estabilidade', 'Ping and stability', 'Ping y estabilidad'], ['Instalar programas', 'Install programs', 'Instalar programas'], ['Todos', 'All', 'Todos'], ['Buscar qualquer programa', 'Search any program', 'Buscar cualquier programa'],
    ['Ícone', 'Icon', 'Icono'], ['Aparência', 'Appearance', 'Apariencia'], ['Atalhos', 'Shortcuts', 'Atajos'], ['Macros e modos', 'Macros and modes', 'Macros y modos'], ['Idioma', 'Language', 'Idioma'],
    ['Hábitos e metas', 'Habits and goals', 'Hábitos y metas'], ['Agenda', 'Calendar', 'Agenda'], ['Bem-estar', 'Well-being', 'Bienestar'], ['Timers', 'Timers', 'Temporizadores'], ['Checklists', 'Checklists', 'Listas de tareas'], ['Resumo da manhã', 'Morning summary', 'Resumen de la mañana'],
    ['Compras', 'Shopping', 'Compras'], ['Receitas', 'Recipes', 'Recetas'], ['Gastos', 'Expenses', 'Gastos'], ['Cotações e preços', 'Rates and prices', 'Cotizaciones y precios'], ['Calculadora', 'Calculator', 'Calculadora'], ['QR Code', 'QR Code', 'Código QR'],
    ['Escrever com IA', 'Write with AI', 'Escribir con IA'], ['Resumir', 'Summarize', 'Resumir'], ['Roteiro e títulos', 'Scripts and titles', 'Guion y títulos'], ['Expansor', 'Expander', 'Expansor'], ['Ditado', 'Dictation', 'Dictado'], ['Legendas', 'Subtitles', 'Subtítulos'],
    ['Senhas', 'Passwords', 'Contraseñas'], ['Vazamentos', 'Leaks', 'Filtraciones'], ['Programas suspeitos', 'Suspicious programs', 'Programas sospechosos'], ['Quem usa a internet', 'Who uses the internet', 'Quién usa internet'], ['Privacidade', 'Privacy', 'Privacidad'],
    ['Saúde do PC', 'PC health', 'Salud del PC'], ['Energia', 'Power', 'Energía'], ['Atualizar programas', 'Update programs', 'Actualizar programas'], ['Reparo e limpeza', 'Repair and cleanup', 'Reparación y limpieza'], ['Rede', 'Network', 'Red'], ['Relatório', 'Report', 'Informe'], ['Celular+', 'Phone+', 'Móvil+'],
    ['Limpeza', 'Cleanup', 'Limpieza'], ['Boost e foco', 'Boost and focus', 'Boost y enfoque'], ['Inicialização', 'Startup', 'Inicio de Windows'], ['Desinstalar', 'Uninstall', 'Desinstalar'], ['Drivers', 'Drivers', 'Controladores'], ['Clima', 'Weather', 'Clima'], ['Notícias', 'News', 'Noticias'], ['Cotações', 'Exchange rates', 'Cotizaciones'],
    ['Geral', 'General', 'General'], ['IAs e chaves', 'AIs and keys', 'IAs y claves'], ['Voz e áudio', 'Voice and audio', 'Voz y audio'], ['Integrações', 'Integrations', 'Integraciones'], ['Histórico', 'History', 'Historial'],
    ['Tela simples', 'Simple screen', 'Pantalla simple'], ['É golpe?', 'Is it a scam?', '¿Es una estafa?'], ['Acessibilidade', 'Accessibility', 'Accesibilidad'], ['Como fazer no Windows', 'How to do it in Windows', 'Cómo hacerlo en Windows'], ['Explicar documento', 'Explain document', 'Explicar documento'], ['Rotinas de 1 clique', 'One-click routines', 'Rutinas de 1 clic'],
    ['Remédios', 'Medicines', 'Medicamentos'], ['Controle dos pais', 'Parental controls', 'Control parental'], ['Tradutor', 'Translator', 'Traductor'],
  ];
  const EN = {}, ES = {}; for (const [p, e, s2] of TR) { EN[p] = e; ES[p] = s2; }
  // traduz um texto mantendo o emoji da frente e um sufixo tipo " (12)"; sem tradução conhecida, devolve o original
  const trText = (pt, M) => { if (!M) return pt; const m = /^([^\p{L}\p{N}]*)(.*?)(\s*\(.*\))?\s*$/su.exec(pt); if (!m) return pt; const t = M[m[2]]; return t === undefined ? pt : m[1] + t + (m[3] || ''); };
  function applyLang(l) {
    const M = l === 'en' ? EN : l === 'es' ? ES : null; document.documentElement.lang = l === 'pt' ? 'fr-FR' : l;
    // botões da barra lateral (antigos e novos), título "Ferramentas" e botões de sub-aba de todas as abas
    for (const el of K.$$('nav button span, nav .navsep, .subnav button')) {
      if (el.dataset.pt == null || (el.dataset.tr != null && el.textContent !== el.dataset.tr)) el.dataset.pt = el.textContent; // texto trocado por outra tela: guarda o novo original
      const t = trText(el.dataset.pt, M); el.textContent = t; el.dataset.tr = t;
    }
  }
  window.__zApplyLang = applyLang; // quem criar abas depois pode chamar para traduzir os botões novos
  K.whenReady(() => applyLang((S().x && S().x.lang) || 'pt'));
})();
