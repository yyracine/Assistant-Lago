'use strict';
// Assistant Lago 1.15 — telas extras: backup rápido (Arquivos → Backup), atualizar programas sozinho (Manutenção) e celular pelo Wi-Fi (Manutenção → Celular+).
// As telas antigas (conv.js e tools.js) chamam K.exBackupCard, K.exAutoUpdCard e K.exPhoneCards na hora de montar.
(function () {
  'use strict'; const K = window.__x; if (!K) return; const { h, toast } = K;
  const DIAS = [[0, 'Domingo'], [1, 'Segunda'], [2, 'Terça'], [3, 'Quarta'], [4, 'Quinta'], [5, 'Sexta'], [6, 'Sábado']];
  const join = (...p) => p.join('\\').replace(/\\{2,}/g, '\\');
  const safe = (s) => String(s || 'PC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'PC';

  // ---------- 1. backup rápido
  K.exBackupCard = (refresh) => {
    const st = K.msg(); const bar = K.bar(); const dest = K.select([]); const box = h('div'); let info = { drives: [], cloud: [], sources: {}, pc: 'PC' };
    const NOMES = { fotos: 'Fotos', documentos: 'Documentos', desktop: 'Área de trabalho' };
    async function load() {
      const r = await K.call('ex:drives'); if (!r.ok) { st.say(r.message || 'Não consegui procurar os discos.', false); return; } info = r;
      const opts = [...r.drives.map((d) => [d.letter + '\\', `💽 ${d.letter} ${d.name || 'Disco externo'} · ${K.bytes(d.free)} livres`]), ...r.cloud.map((c) => [c.path, `☁️ ${c.kind} · ${c.path}`])];
      dest.replaceChildren(...opts.map(([v, l]) => h('option', { value: v, text: l }))); box.replaceChildren(opts.length ? K.row(K.sub('Guardar em:'), dest) : K.sub('Não achei pendrive, HD externo, OneDrive nem Google Drive. Conecte um disco e clique em “Procurar de novo”, ou use o formulário abaixo para escolher a pasta.'));
      for (const b of btns) b.disabled = !opts.length;
    }
    async function go(label, keys) {
      const src = keys.map((k) => info.sources[k]).filter(Boolean); if (!src.length) return st.say('Não achei essas pastas neste PC.', false); if (!dest.value) return st.say('Escolha onde guardar.', false);
      const folder = join(dest.value, 'Backup Assistant Lago', safe(info.pc)); const name = label + ' (Assistant Lago)';
      st.say('Criando o backup…'); const lst = await K.call('backup:list'); const old = (lst.jobs || []).find((j) => j.name === name);
      const sv = await K.call('backup:save', { job: { id: old && old.id, name, src, dest: folder, mode: 'incremental', keep: 0, schedule: { type: 'weekly', time: '22:00', days: [0] } } });
      if (!sv.ok) return st.say(sv.message, false); const id = sv.job.id; bar.set(0); const off = K.listen('bk' + id, (p) => bar.set(p)); st.say(`Copiando ${label.toLowerCase()} para ${folder}…`);
      const x = await K.call('backup:run', { id }); off(); bar.set(null); st.say(x.ok ? `${x.message} Repete sozinho todo domingo às 22:00 (o PC precisa estar ligado e o disco conectado).` : x.message, x.ok); if (refresh) refresh();
    }
    const mk = (t, label, keys) => K.btn(t, () => go(label, keys)); const btns = [mk('📷 Fotos', 'Fotos', ['fotos']), mk('📄 Documentos', 'Documentos', ['documentos']), mk('🖥️ Área de trabalho', 'Área de trabalho', ['desktop']), mk('⭐ Tudo isso', 'Tudo isso', ['fotos', 'documentos', 'desktop'])];
    const again = K.btn('🔄 Procurar de novo', load, { cls: 'ghost' }); load();
    return K.card('⚡ Backup rápido', K.sub('Um clique: copia para o seu pendrive, HD externo ou pasta da nuvem, repete toda semana e já faz a primeira cópia agora. Só copia o que mudou, nunca apaga nada.'), box, K.row(...btns, again), st, bar, K.sub('Nuvem grátis: escolha a pasta do OneDrive ou do Google Drive como destino (aparece na lista se estiver instalado). Ela sobe para a internet sozinha.'));
  };

  // ---------- 2. atualizar programas sozinho
  K.exAutoUpdCard = () => {
    const st = K.msg(); const last = K.sub(''); let cfg = { on: false, day: 0, time: '10:00', idle: true };
    const day = K.select(DIAS.map(([v, l]) => [String(v), l]), '0'); const time = K.input('', { type: 'time', value: '10:00', w: '120px' });
    const save = async (patch) => { const r = await K.call('ex:autoupd:set', patch); if (!r.ok) st.say(r.message, false); else { cfg = r.cfg; show(); } };
    const on = K.check('Atualizar tudo automaticamente toda semana', false, (v) => save({ on: v })); const idle = K.check('Só quando o PC estiver parado (sem uso há 3 minutos)', true, (v) => save({ idle: v }));
    day.addEventListener('change', () => save({ day: +day.value })); time.addEventListener('change', () => save({ time: time.value }));
    function show() { on.input.checked = !!cfg.on; idle.input.checked = cfg.idle !== false; day.value = String(cfg.day | 0); if (cfg.time) time.value = cfg.time; last.textContent = cfg.last ? `Última vez: ${new Date(cfg.last).toLocaleString('fr-FR')}${cfg.result ? ' — ' + cfg.result.message : ''}` : 'Ainda não rodou.'; }
    K.call('ex:autoupd:get').then((r) => { if (r.ok) { cfg = r.cfg; show(); if (r.running) st.say('Atualizando em segundo plano…'); } });
    K.on('ex:autoupd', (p) => { if (p && p.cfg) { cfg = p.cfg; show(); } st.say(p && p.running ? 'Atualizando em segundo plano…' : '', true); });
    return K.card('🔁 Atualização automática', K.sub('O Assistant Lago roda o winget sozinho no dia e hora escolhidos, sem pedir administrador, e avisa quando terminar. Se o PC estava desligado no horário, atualiza na próxima vez que ligar (até 7 dias depois).'), on, K.row(K.sub('Dia:'), day, K.sub('Hora:'), time), idle, K.row(K.btn('▶️ Rodar agora', async () => { if (!K.ask('Atualizar todos os programas agora? Pode levar vários minutos e continua em segundo plano.')) return; const r = await K.call('ex:autoupd:run'); st.say(r.message, r.ok); })), last, st);
  };

  // ---------- 3. celular pelo Wi-Fi
  K.exPhoneCards = () => {
    const st = K.msg(); const qr = h('img', { style: 'display:none;width:220px;height:220px;border-radius:12px;background:#fff;padding:6px' }); const url = h('div', { class: 'sub', style: 'word-break:break-all;user-select:all' }); const left = h('span', { class: 'sub' }); const list = K.list(); const shareInfo = h('div', { class: 'sub' }); let s = { on: false }; let lastUrl = '';
    const toggle = K.btn('', async () => { if (s.on) { const r = await K.call('ex:phone:stop'); st.say('Desligado.', true); return paint(r); } st.say('Ligando…'); const r = await K.call('ex:phone:start'); if (!r.ok) return st.say(r.message, false); st.say('Pronto! Abra a câmera do celular e aponte para o QR (o celular precisa estar no mesmo Wi-Fi). Se o Windows perguntar sobre o firewall, permita “redes privadas”.', true); paint(r); });
    const open = K.btn('📂 Abrir pasta', async () => { const r = await K.call('fs:dirs'); const d = s.dir || (r.downloads + '\\Do celular'); const x = await K.call('fs:open', { path: d }); if (!x.ok) st.say('A pasta ainda não existe: ela aparece quando chegar o primeiro arquivo.', false); }, { cls: 'ghost' });
    const send = K.btn('📥 Mandar arquivo para o celular…', async () => { if (!s.on) return st.say('Ligue o Wi-Fi primeiro (botão acima).', false); const p = await K.pick({ title: 'Arquivo para o celular' }); if (!p[0]) return; const r = await K.call('ex:phone:share', { path: p[0] }); if (!r.ok) return st.say(r.message, false); st.say('Atualize a página no celular: o botão de baixar aparece lá.', true); paint(r); }, { cls: 'ghost' });
    async function paint(r) {
      s = r || s; toggle.textContent = s.on ? '⏹ Parar' : '📡 Ligar recebimento pelo Wi-Fi'; url.textContent = s.on ? s.url : ''; if (s.on && s.url !== lastUrl) { lastUrl = s.url; const q = await K.call('qr', { text: s.url, size: 360 }); if (q.ok) { qr.src = q.dataUrl; } } qr.style.display = s.on ? 'block' : 'none'; if (!s.on) lastUrl = '';
      shareInfo.textContent = s.share ? `Disponível para baixar no celular: ${s.share.name} (${K.bytes(s.share.size)})` : '';
      const rec = s.received || []; list.replaceChildren(...rec.map((f) => h('div', { class: 'xit' }, h('span', { class: 'xt', text: `${f.name} · ${K.bytes(f.size)}` }), K.btn('📂', () => K.reveal(f.path), { cls: 'ghost', title: 'Mostrar na pasta' })))); if (!rec.length) K.empty(list, s.on ? 'Nada recebido ainda.' : '');
    }
    K.on('ex:phone', paint); K.call('ex:phone:status').then(paint);
    let seen = false; const tick = setInterval(() => { if (list.isConnected) seen = true; else if (seen) return clearInterval(tick); left.textContent = s.on && s.expiresAt ? `Desliga sozinho em ${K.fmtTime(Math.max(0, (s.expiresAt - Date.now()) / 1000))}.` : ''; }, 1000);
    const wifi = K.card('📶 Arquivos do celular pelo Wi-Fi (sem cabo)', K.sub('Liga um endereço temporário só na sua rede, protegido por um código aleatório. Escaneie o QR no celular, escolha fotos ou arquivos e eles caem na pasta Downloads\\Do celular. Limite de 2 GB por arquivo; desliga sozinho em 15 minutos.'), K.row(toggle, open, send), K.row(qr), url, left, shareInfo, st, list);
    const nt = K.msg(); const nOn = K.check('Mostrar no PC as novas notificações do celular (aviso rápido, confere a cada 30 s)', false, async (v) => { const r = await K.call('ex:notif:set', { on: v }); nt.say(v ? 'Ligado. Precisa do celular conectado pelo adb (aba Celular).' : 'Desligado.', r.ok); });
    K.call('ex:notif:get').then((r) => { if (r.ok) { nOn.input.checked = r.on; if (r.legacy) nt.say('A opção “Mostrar notificações do celular no PC” acima também está ligada: ela já mostra os avisos, então esta fica quieta para não repetir.'); } });
    return [wifi]; // o aviso de notificações já existe no cartão antigo "Notificações do celular"; void nOn; void nt;
  };
})();
