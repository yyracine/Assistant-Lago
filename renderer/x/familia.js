'use strict';
// Assistant Lago 1.15 — aba Família: remédios, controle dos pais e tradutor.
(function () {
  'use strict';
  const K = window.__x; if (!K) return;
  const { h, toast } = K;
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const IDIOMAS = [['pt', 'Português'], ['en', 'Inglês'], ['es', 'Espanhol'], ['fr', 'Francês'], ['it', 'Italiano'], ['de', 'Alemão'], ['ja', 'Japonês'], ['zh', 'Chinês']];
  const dec = (r, fb) => { if (!r || r.ok === false) { toast((r && r.message) || fb || 'Não deu certo.', 'erro'); return false; } return true; };
  const bt = (n) => (n < 10 ? '0' : '') + n;

  // =====================================================================  REMÉDIOS
  function buildRemedios(pane) {
    let est = { lista: [], hoje: [], hist: [], cfg: {} }; let editId = null; let horarios = [];
    const hoje = h('div'), lista = h('div'), hist = h('div');
    // formulário
    const nome = K.input('Nome do remédio (ex.: Losartana)'), dose = K.input('Dose (ex.: 1 comprimido, 50 mg)'), obs = K.input('Observação (ex.: depois do almoço)');
    const hInp = h('input', { type: 'time' }); hInp.value = '08:00'; hInp.style.maxWidth = '120px';
    const chipsH = h('div', { class: 'row' }); const msg = K.msg();
    const diasChk = DIAS.map((d, i) => K.check(d, true)); const diasRow = h('div', { class: 'row' }, ...diasChk);
    const pintaH = () => { chipsH.replaceChildren(...(horarios.length ? horarios.map((x) => h('button', { class: 'ghost', text: x + ' ✕', title: 'Tirar este horário', onclick: () => { horarios = horarios.filter((y) => y !== x); pintaH(); } })) : [h('span', { class: 'sub', text: 'Nenhum horário ainda. Escolha a hora e clique em "Adicionar horário".' })])); };
    const limpa = () => { editId = null; nome.value = dose.value = obs.value = ''; horarios = []; diasChk.forEach((d) => (d.input.checked = true)); pintaH(); msg.say(''); salvarBtn.textContent = '💾 Salvar remédio'; };
    const salvarBtn = K.btn('💾 Salvar remédio', async () => {
      const dias = diasChk.map((d, i) => (d.input.checked ? i : -1)).filter((i) => i >= 0);
      if (!dias.length) { msg.say('Marque pelo menos um dia.', false); return; }
      const r = await K.call('familia:rem:salvar', { item: { id: editId, nome: nome.value, dose: dose.value, obs: obs.value, horarios, dias } });
      if (!r.ok) { msg.say(r.message, false); return; } limpa(); msg.say(r.message, true); await carrega();
    });
    const form = K.card('➕ Cadastrar remédio', nome, dose,
      K.row(hInp, K.btn('➕ Adicionar horário', () => { if (hInp.value && !horarios.includes(hInp.value)) { horarios.push(hInp.value); horarios.sort(); pintaH(); } })), chipsH,
      K.sub('Dias da semana em que toma:'), diasRow, obs, K.row(salvarBtn, K.btn('Limpar', () => limpa(), { cls: 'ghost' }), msg));
    pintaH();

    // configuração do aviso ao familiar
    const pessoa = K.input('Seu nome (aparece no aviso)'), topico = K.input('Tópico do ntfy (ex.: zeus-familia-a1b2c3d4)'), espera = K.input('30', { type: 'number', min: 5, max: 240, w: '90px' });
    const avisar = K.check('Avisar um familiar se eu não confirmar', false); const msg2 = K.msg();
    const lerCfg = () => ({ pessoa: pessoa.value, topico: topico.value.trim(), espera: espera.value, avisar: avisar.input.checked });
    const cfgCard = K.card('📲 Aviso para um familiar (grátis, pelo ntfy)',
      K.sub('Se você não confirmar o remédio, o Assistant Lago repete o aviso uma vez e depois manda uma mensagem para o celular de um familiar.'),
      K.row(h('span', { class: 'sub', text: 'Esperar' }), espera, h('span', { class: 'sub', text: 'minutos antes de repetir/avisar' })), pessoa, avisar,
      K.row(topico, K.btn('🎲 Gerar tópico', async () => { const r = await K.call('familia:rem:topico'); if (r.ok) topico.value = r.topico; })),
      K.row(K.btn('💾 Salvar', async () => { const r = await K.call('familia:rem:cfg', { cfg: lerCfg() }); msg2.say(r.message || '', r.ok); if (r.ok) { avisar.input.checked = r.cfg.avisar; est.cfg = r.cfg; } }),
        K.btn('🔔 Testar aviso ao familiar', async () => { const sv = await K.call('familia:rem:cfg', { cfg: lerCfg() }); if (!sv.ok) { msg2.say(sv.message, false); return; } const r = await K.call('familia:rem:testar'); msg2.say(r.message, r.ok); }), msg2),
      K.sub('Como o familiar recebe, em 3 passos:'),
      K.sub('1) No celular dele, instale o app grátis "ntfy" (Play Store ou App Store).'),
      K.sub('2) Abra o app, toque em + e assine o mesmo tópico que está escrito acima (copie exatamente).'),
      K.sub('3) Clique em "Testar aviso ao familiar": a mensagem deve aparecer no celular dele. Quem souber o tópico lê as mensagens, então use o tópico aleatório e não conte a estranhos.'));

    function pinta() {
      const c = est.cfg || {}; pessoa.value = c.pessoa || ''; topico.value = c.topico || ''; espera.value = c.espera || 30; avisar.input.checked = !!c.avisar;
      // hoje
      if (!est.hoje.length) K.empty(hoje, 'Nenhum remédio programado para hoje.');
      else hoje.replaceChildren(...est.hoje.map((d) => {
        const feito = d.status === 'tomou' || d.status === 'pulou'; const chip = K.chip(d.status === 'tomou' ? '✅ tomou ' + d.quando : d.status === 'pulou' ? '⏭ pulou' : d.status === 'perdeu' ? '⚠️ não confirmou' : 'pendente', d.status === 'tomou' ? 'ok' : d.status === 'pendente' ? 'warn' : 'bad');
        const marca = (st) => async () => { const r = await K.call('familia:rem:marcar', { id: d.id, data: d.data, hora: d.hora, status: st }); if (dec(r)) await carrega(); };
        return h('div', { class: 'row' }, h('b', { text: d.hora }), h('span', { text: ' ' + d.nome + (d.dose ? ' - ' + d.dose : '') + (d.obs ? ' (' + d.obs + ')' : '') }), chip,
          ...(feito ? [] : [K.btn('✅ Já tomei', marca('tomou')), K.btn('Pular', marca('pulou'), { cls: 'ghost' })]));
      }));
      // lista
      if (!est.lista.length) K.empty(lista, 'Você ainda não cadastrou remédios.');
      else lista.replaceChildren(...est.lista.map((it) => h('div', { class: 'row' },
        h('span', { text: '💊 ' + it.nome + (it.dose ? ' - ' + it.dose : '') + ' · ' + (it.horarios || []).join(', ') + ' · ' + (!it.dias || !it.dias.length ? 'todo dia' : it.dias.map((i) => DIAS[i]).join(' ')) }),
        K.btn(it.on === false ? 'Ligar' : 'Pausar', async () => { await K.call('familia:rem:salvar', { item: { ...it, on: it.on === false } }); await carrega(); }, { cls: 'ghost' }),
        K.btn('✏️ Editar', () => { editId = it.id; nome.value = it.nome; dose.value = it.dose || ''; obs.value = it.obs || ''; horarios = (it.horarios || []).slice(); diasChk.forEach((d, i) => (d.input.checked = !it.dias || !it.dias.length || it.dias.includes(i))); pintaH(); salvarBtn.textContent = '💾 Salvar mudanças'; nome.focus(); }, { cls: 'ghost' }),
        K.btn('🗑️', async () => { if (!K.ask(`Apagar o remédio ${it.nome}?`)) return; await K.call('familia:rem:apagar', { id: it.id }); if (editId === it.id) limpa(); await carrega(); }, { cls: 'ghost' }))));
      // histórico
      if (!est.hist.length) K.empty(hist, 'O histórico aparece aqui depois que você confirmar as doses.');
      else hist.replaceChildren(...est.hist.slice(0, 60).map((x) => h('div', { class: 'row' }, h('span', { class: 'sub', text: x.data.split('-').reverse().join('/') + ' ' + x.hora }), h('span', { text: ' ' + x.nome + (x.dose ? ' - ' + x.dose : '') }), K.chip(x.status === 'tomou' ? 'tomou ' + x.quando : x.status === 'pulou' ? 'pulou' : 'não confirmou', x.status === 'tomou' ? 'ok' : x.status === 'pulou' ? 'warn' : 'bad'))));
    }
    async function carrega() { const r = await K.call('familia:rem:estado'); if (r.ok) { est = r; pinta(); } }
    pane.append(K.card('💊 Remédios de hoje', hoje), form, K.card('📋 Meus remédios', lista), cfgCard, K.card('🕘 Histórico (últimos 60 dias)', hist));
    K.on('familia:rem', () => carrega());
    pane._recarrega = carrega; carrega();
  }

  // =====================================================================  CONTROLE DOS PAIS
  function buildPais(pane) {
    let est = null; let pin = ''; let desbloq = false;
    const raiz = h('div');
    async function carrega() { const r = await K.call('familia:pais:estado'); if (!r.ok) { raiz.replaceChildren(K.sub(r.message || 'Não consegui ler.')); return; } est = r; desenha(); }

    function telaPin() {
      const msg = K.msg(); const i = K.input(est.temPin ? 'PIN dos pais' : 'Crie um PIN (4 a 12 números)', { type: 'password', w: '220px', onenter: () => ok.click() });
      const ok = K.btn(est.temPin ? '🔓 Destravar' : '🔒 Criar PIN', async () => {
        if (est.temPin) { const r = await K.call('familia:pais:pin', { acao: 'verificar', atual: i.value }); if (!r.ok) { msg.say(r.message, false); return; } pin = i.value; desbloq = true; desenha(); }
        else { const r = await K.call('familia:pais:pin', { acao: 'definir', pin: i.value }); if (!r.ok) { msg.say(r.message, false); return; } pin = i.value; desbloq = true; await carrega(); toast('PIN guardado.'); }
      });
      return K.card(est.temPin ? '🔒 Área dos pais' : '🔒 Crie o PIN dos pais',
        K.sub(est.temPin ? 'Digite o PIN para mudar o controle dos pais.' : 'Sem PIN, qualquer pessoa pode mudar ou desligar as regras. Crie um PIN que só os pais saibam (fica guardado de forma segura, não dá para ler depois).'),
        K.row(i, ok, msg),
        ...(est.temPin ? [] : [K.row(K.btn('Continuar sem PIN', async () => { desbloq = true; desenha(); }, { cls: 'ghost' }))]));
    }

    function blocoSites() {
      const marcadas = new Set(est.sites.lista || []); const chk = {}; const msg = K.msg();
      const cats = Object.entries(est.categorias).map(([id, c]) => {
        const k = K.check(`${c.nome} (${c.sites.length} sites)`, c.sites.every((s) => marcadas.has(s)), null); chk[id] = k; return k;
      });
      const extra = (est.sites.lista || []).filter((s) => !Object.values(est.categorias).some((c) => c.sites.includes(s)));
      const livre = K.area('Outros sites, um por linha (ex.: exemplo.com)', 4, extra.join('\n'));
      const juntar = () => { const s = new Set(); for (const [id, c] of Object.entries(est.categorias)) if (chk[id].input.checked) c.sites.forEach((x) => s.add(x)); livre.value.split(/[\s,;]+/).filter(Boolean).forEach((x) => s.add(x)); return [...s]; };
      const estado = est.hosts && est.hosts.ativo ? K.chip(`🚫 bloqueando ${est.hosts.dominios.length} sites agora`, 'bad') : K.chip('nenhum bloqueio ativo', 'ok');
      return K.card('🚫 Bloquear sites', estado,
        K.sub('Marque as listas e/ou escreva outros sites. O Windows vai pedir permissão de administrador uma vez.'), ...cats, livre,
        K.row(K.btn('🚫 Aplicar bloqueio', async () => { const lista = juntar(); if (!lista.length) { msg.say('Marque uma lista ou escreva um site.', false); return; } if (!K.ask(`Bloquear ${lista.length} sites neste computador?`)) return; msg.say('Aguarde a janela de permissão do Windows…'); const r = await K.call('familia:pais:sitesAplicar', { pin, dominios: lista }); msg.say(r.message, r.ok); if (r.ok) await carrega(); }),
          K.btn('♻️ Remover bloqueio', async () => { if (!K.ask('Remover todos os sites bloqueados pelo Assistant Lago?')) return; msg.say('Aguarde a janela de permissão do Windows…'); const r = await K.call('familia:pais:sitesRemover', { pin }); msg.say(r.message, r.ok); if (r.ok) await carrega(); }, { cls: 'ghost' }), msg),
        K.sub('O Assistant Lago só mexe no trecho marcado "ZEUS-PAIS" do arquivo hosts; o resto do arquivo não é alterado.'),
        K.sub('Para reforçar: use também o DNS "Cloudflare Família" (aba Internet) e desligue o "DNS seguro" do navegador.'));
    }

    function blocoHora() {
      const hr = est.hora; const msg = K.msg(); const on = K.check('Limitar o horário de uso do computador', hr.on, null); const linhas = [];
      const grade = DIAS.map((nomeDia, i) => { const d = hr.dias[i]; const c = K.check(nomeDia, d.on, null); const a = h('input', { type: 'time' }), b = h('input', { type: 'time' }); a.value = d.ini; b.value = d.fim; a.style.maxWidth = b.style.maxWidth = '120px'; linhas.push({ c, a, b }); return K.row(c, h('span', { class: 'sub', text: 'das' }), a, h('span', { class: 'sub', text: 'às' }), b); });
      return K.card('⏰ Horário de uso', K.sub('Marque os dias que terão limite e a janela permitida. Fora dela o Assistant Lago avisa 5 minutos antes e bloqueia o Windows (repete a cada 2 minutos). Dias desmarcados não têm limite.'), on, ...grade,
        K.row(K.btn('💾 Salvar horário', async () => { const dias = {}; linhas.forEach((l, i) => (dias[i] = { on: l.c.input.checked, ini: l.a.value, fim: l.b.value })); const r = await K.call('familia:pais:salvar', { pin, hora: { on: on.input.checked, dias } }); msg.say(r.message, r.ok); if (r.ok) await carrega(); }), msg));
    }

    function blocoLimite() {
      const lm = est.limite; const msg = K.msg(); const on = K.check('Limitar o tempo de uso por dia', lm.on, null); const horas = K.input('2', { type: 'number', min: 0.5, max: 24, w: '90px' }); horas.value = lm.horas; horas.step = '0.5';
      const usado = est.uso && est.uso.data === K.ymd() ? Math.round(est.uso.seg / 60) : 0;
      return K.card('⏳ Limite diário', K.sub('Conta só o tempo com o PC desbloqueado e em uso (parado mais de 5 minutos não conta). Avisa 5 minutos antes e depois bloqueia.'), on,
        K.row(h('span', { class: 'sub', text: 'Horas por dia:' }), horas), K.sub(`Hoje já usou: ${Math.floor(usado / 60)} h ${usado % 60} min.`),
        K.row(K.btn('💾 Salvar limite', async () => { const r = await K.call('familia:pais:salvar', { pin, limite: { on: on.input.checked, horas: horas.value } }); msg.say(r.message, r.ok); if (r.ok) await carrega(); }), msg));
    }

    function blocoPin() {
      const msg = K.msg(); const novo = K.input('Novo PIN (4 a 12 números)', { type: 'password', w: '220px' });
      return K.card('🔑 PIN dos pais', K.sub(est.temPin ? 'O PIN está ativo.' : 'Ainda sem PIN.'), K.row(novo,
        K.btn(est.temPin ? 'Trocar PIN' : 'Criar PIN', async () => { const r = await K.call('familia:pais:pin', { acao: 'definir', pin: novo.value, atual: pin }); msg.say(r.message, r.ok); if (r.ok) { pin = novo.value; novo.value = ''; await carrega(); } }),
        ...(est.temPin ? [K.btn('Remover PIN', async () => { if (!K.ask('Remover o PIN? Qualquer pessoa poderá mudar as regras.')) return; const r = await K.call('familia:pais:pin', { acao: 'remover', atual: pin }); msg.say(r.message, r.ok); if (r.ok) { pin = ''; desbloq = false; await carrega(); } }, { cls: 'ghost' }), K.btn('🔒 Travar a tela', () => { pin = ''; desbloq = false; desenha(); }, { cls: 'ghost' })] : []), msg));
    }

    function desenha() {
      if (!desbloq && est.temPin) { raiz.replaceChildren(telaPin()); return; }
      if (!desbloq && !est.temPin) { raiz.replaceChildren(telaPin()); return; }
      raiz.replaceChildren(K.sub('Tudo aqui começa desligado. Só ligue o que quiser usar.'), blocoSites(), blocoHora(), blocoLimite(), blocoPin());
    }
    pane.append(raiz); carrega();
    pane._recarrega = carrega;
  }

  // =====================================================================  TRADUTOR
  // grava o microfone e devolve um WAV mono 16 kHz em base64
  async function gravarWav(ms, parar) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = []; const rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const fim = new Promise((res) => (rec.onstop = res)); rec.start(); parar.stop = () => { if (rec.state !== 'inactive') rec.stop(); }; const t = setTimeout(parar.stop, ms);
    await fim; clearTimeout(t); stream.getTracks().forEach((x) => x.stop());
    const buf = await new Blob(chunks).arrayBuffer(); const ac = new (window.AudioContext || window.webkitAudioContext)(); const dec2 = await ac.decodeAudioData(buf); ac.close();
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(dec2.duration * 16000)), 16000); const src = off.createBufferSource(); src.buffer = dec2; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0); const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
    const bytes = new Uint8Array(out.buffer); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin);
  }

  function buildTradutor(pane) {
    const de = K.select([['auto', 'Detectar idioma'], ...IDIOMAS], 'auto'), para = K.select(IDIOMAS, 'en'); const msg = K.msg();
    const entrada = K.area('Escreva ou cole o texto aqui…', 6), saida = K.out('A tradução aparece aqui.', 6);
    const traduzir = async () => { msg.say('Traduzindo…'); const r = await K.call('familia:traduzir', { texto: entrada.value, de: de.value, para: para.value }); if (!r.ok) { msg.say(r.message, false); return; } saida.set(r.texto); msg.say('Pronto (' + r.motor + ').', true); };
    const inverter = () => { const a = de.value === 'auto' ? 'pt' : de.value; de.value = para.value; para.value = a; const t = saida.get(); if (t) { entrada.value = t; saida.set(''); } };
    const parar = {}; let gravando = false; let btnVoz;
    btnVoz = K.btn('🎙️ Falar e traduzir', async (b) => {
      if (gravando) { parar.stop && parar.stop(); return; }
      gravando = true; msg.say('Ouvindo… clique de novo para terminar (máx. 30 s). Fale em português.'); b.textContent = '⏹ Parar';
      try {
        b.disabled = false; const wav = await gravarWav(30000, parar); gravando = false; b.textContent = '🎙️ Falar e traduzir'; msg.say('Entendendo o que você disse…');
        const r = await K.call('familia:ouvir', { wav, de: de.value }); if (!r.ok) { msg.say(r.message, false); return; } entrada.value = r.texto; await traduzir();
      } catch (e) { msg.say('Não consegui usar o microfone: ' + (e.message || e), false); } finally { gravando = false; b.textContent = '🎙️ Falar e traduzir'; }
    });
    pane.append(K.card('🌍 Tradutor', K.row(de, K.btn('⇄', inverter, { title: 'Inverter idiomas', cls: 'ghost' }), para), entrada,
      K.row(K.btn('🌍 Traduzir', traduzir), K.btn('📋 Traduzir o que copiei', async () => { const r = await K.call('familia:clipLer'); if (!r.ok || !r.texto.trim()) { msg.say('A área de transferência está vazia.', false); return; } entrada.value = r.texto; await traduzir(); }, { cls: 'ghost' }), btnVoz, msg),
      saida,
      K.row(K.btn('🔊 Ouvir', async () => { const t = saida.get(); if (!t) { msg.say('Traduza algo primeiro.', false); return; } const r = await K.call('familia:falar', { texto: t }); if (!r.ok) msg.say(r.message, false); else if (para.value !== 'pt') msg.say('Obs.: o Assistant Lago fala com a voz em português, a pronúncia em outro idioma pode ficar estranha.'); }, { cls: 'ghost' })),
      K.sub('Usa a IA grátis configurada em Ajustes (Groq, OpenRouter ou a local).')));
  }

  K.tab({ id: 'familia', icon: '👪', label: 'Família', subs: [
    { id: 'remedios', label: '💊 Remédios', build: buildRemedios, show: (p) => p._recarrega && p._recarrega() },
    { id: 'pais', label: '👨‍👩‍👧 Controle dos pais', build: buildPais, show: (p) => p._recarrega && p._recarrega() },
    { id: 'tradutor', label: '🌍 Tradutor', build: buildTradutor },
  ] });
})();
