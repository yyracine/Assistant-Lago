'use strict';
// Registro único de ferramentas: usado pelos comandos locais E como "function calling" do Gemini.
const { engineOrder, askAny } = require('../aiorder'); const clean = require('../clean'); const sys = require('../sysctl'); const yt = require('../youtube');
const { searchUrl } = require('../sites'); const { formatBytes, formatDuration, fold } = require('../text'); const { Info } = require('../info');
const { speedSpeech } = require('../speedtest');
const CODE = { dolar: 'USD', dolares: 'USD', 'dolar americano': 'USD', usd: 'USD', euro: 'EUR', euros: 'EUR', libra: 'GBP', libras: 'GBP', 'libra esterlina': 'GBP', bitcoin: 'BTC', bitcoins: 'BTC', btc: 'BTC', ethereum: 'ETH', eth: 'ETH', real: 'BRL', reais: 'BRL', brl: 'BRL', peso: 'ARS', pesos: 'ARS', 'peso argentino': 'ARS', iene: 'JPY', ienes: 'JPY', 'dolar canadense': 'CAD', yuan: 'CNY', franco: 'CHF', 'dolar australiano': 'AUD', dogecoin: 'DOGE', solana: 'SOL', tether: 'USDT' };

const S = (description, extra = {}) => ({ type: 'string', description, ...extra });
const N = (description) => ({ type: 'number', description });
const obj = (properties = {}, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });

function buildTools(d) {
  const T = {};
  const def = (name, description, parameters, run, extra = {}) => { T[name] = { name, description, parameters: parameters || obj(), run, ...extra }; };
  const cfg = () => d.settings.get();
  const ctx = () => ({ settings: d.settings, gemini: d.gemini, ollama: d.ollama, cloud: d.cloud, emit: d.emit });

  // ---------- limpeza / memória / energia
  def('limpar', 'Limpa o Windows (não é otimização, pode ser feito sempre). itens: temp, cache, miniaturas, navegadores, lixeira, dns, rede, ip (liberar e renovar), rede_profunda (Winsock/TCP-IP).',
    obj({ itens: { type: 'array', items: { type: 'string', enum: ['temp', 'cache', 'miniaturas', 'navegadores', 'lixeira', 'dns', 'rede', 'ip', 'rede_profunda', 'editores_video', 'editores_imagem', 'fatiadores3d', 'personalizadas', 'tudo'] }, description: 'O que limpar' } }),
    async (a) => {
      d.emit('task', { id: 'limpar', label: 'Limpeza em andamento…', state: 'run' });
      const r = await clean.runClean(a.itens, { custom: (cfg().clean && cfg().clean.custom) || [], onProgress: (t) => d.emit('task', { id: 'limpar', label: t, state: 'run' }) });
      d.emit('task', { id: 'limpar', label: r.summary, state: 'done' });
      return { ok: true, message: r.summary, data: r };
    }, { confirmWhen: (a) => ((a.itens || []).includes('rede_profunda') ? 'Isso redefine a pilha de rede e exige reiniciar o computador. Quer continuar?' : null) });
  def('liberar_ram', 'Libera memória RAM (otimização de memória).', obj(), async () => { d.emit('task', { id: 'ram', label: 'Liberando memória…', state: 'run' }); const r = await sys.freeRam(); d.emit('task', { id: 'ram', label: r.message, state: 'done' }); return r; });
  def('energia', 'Controla a energia: desligar, reiniciar, suspender, hibernar, bloquear ou cancelar um desligamento agendado.',
    obj({ acao: S('Ação', { enum: ['desligar', 'reiniciar', 'suspender', 'hibernar', 'bloquear', 'cancelar'] }), minutos: N('Atraso em minutos (opcional)') }, ['acao']),
    (a) => sys.power(a.acao, a.minutos || 0),
    { confirmWhen: (a) => (['desligar', 'reiniciar', 'hibernar'].includes(a.acao) ? `Quer mesmo ${a.acao === 'desligar' ? 'desligar' : a.acao === 'reiniciar' ? 'reiniciar' : 'hibernar'} o computador${a.minutos ? ' em ' + a.minutos + ' minutos' : ' agora'}?` : null) });
  def('volume', 'Controla o volume do Windows.', obj({ acao: S('Ação', { enum: ['definir', 'subir', 'descer', 'mudo'] }), valor: N('0-100 (percentual, ou passo) ou true/false para mudo') }, ['acao']), (a) => sys.volume(a.acao, a.valor));
  def('brilho', 'Controla o brilho da tela (notebooks).', obj({ acao: S('Ação', { enum: ['definir', 'subir', 'descer'] }), valor: N('0-100') }, ['acao']), (a) => sys.brightness(a.acao, a.valor));
  def('captura_tela', 'Tira um print da tela e salva em Imagens/Assistant Lago.', obj(), async () => { const p = await d.screenshot(); return p ? { ok: true, message: 'Print salvo em ' + p } : { ok: false, message: 'Não consegui capturar a tela.' }; });
  def('janelas', 'Controla janelas do Windows.', obj({ acao: S('Ação', { enum: ['minimizar_tudo', 'restaurar', 'trocar'] }) }, ['acao']), (a) => sys.windows(a.acao));
  def('abrir_app', 'Abre um programa instalado (ex.: calculadora, Filmora, Steam).', obj({ nome: S('Nome do programa') }, ['nome']), async (a) => { const r = await sys.openApp(a.nome, cfg().apps); if (r && r.ok === false) { const { resolveSite } = require('../sites'); const st = resolveSite(a.nome); if (st && st.url) { await d.openExternal(st.url); return { ok: true, message: `Não achei o programa ${a.nome} instalado, então abri o site.` }; } } return r; });

  // ---------- web
  def('abrir_site', 'Abre um site no navegador padrão (Facebook, TikTok, Amazon, Shopee...).', obj({ site: S('Nome do site'), url: S('URL completa, se souber') }),
    async (a) => { const url = a.url || (a.site ? searchUrl(a.site, '').replace(/[?&].*$/, '') : ''); if (!url) return { ok: false, message: 'Qual site?' }; await d.openExternal(url); return { ok: true, message: `Abrindo ${a.site || url}.` }; });
  def('pesquisar', 'SOMENTE quando o usuário pedir explicitamente para abrir no navegador/Google ou em uma loja/mapa (amazon, shopee, mercadolivre, olx, maps): abre a pesquisa no navegador. Para perguntas e assuntos use pesquisar_inteligente; para músicas e vídeos use youtube.',
    obj({ onde: S('Site da pesquisa'), consulta: S('O que pesquisar') }, ['onde', 'consulta']),
    async (a) => { await d.openExternal(searchUrl(a.onde, a.consulta)); return { ok: true, message: `Pesquisando "${a.consulta}" ${/^(youtube|amazon|shopee|google|olx|maps|mercadolivre)/.test(fold(a.onde)) ? 'no ' : 'em '}${a.onde}.` }; });
  def('pesquisar_inteligente', 'Pesquisa e RESPONDE falando (sem abrir o navegador): fatos, assuntos, notícias, preços, esportes. Use para perguntas e "me fala sobre". Só use "pesquisar" se o usuário pedir para abrir no navegador.', obj({ consulta: S('Pergunta ou assunto') }, ['consulta']),
    async (a) => {
      const mode = (cfg().search && cfg().search.mode) || 'auto'; const q = a.consulta;
      const browser = async (why) => { await d.openExternal(searchUrl('google', q)); return { ok: true, message: `${why}Abri a pesquisa "${q}" no Google.` }; };
      if (mode === 'navegador') return browser('');
      let w = null; const wiki = async () => { if (w !== null) return w; try { const r = await d.info.wiki(q); w = { ok: true, message: r.text + ' (Fonte: Wikipédia)', data: r }; } catch { w = false; } return w; };
      // 1) modo "sem IA": só fontes abertas (Wikipédia); se não houver artigo, abre a pesquisa exata no navegador
      if (mode === 'semia') { const r = await wiki(); return r || browser('Não achei um artigo sobre isso na Wikipédia. '); }
      // 2) IAs na ordem do momento (Gemini com pesquisa na web na frente; Groq/OpenRouter/IA local respondem com a Wikipédia como apoio)
      const w0 = await wiki(); const r = await askAny(ctx(), `Cherche sur Internet et réponds de façon directe et courte (4 phrases maximum), en français : ${q}`, { grounded: true, context: w0 && w0.data ? w0.data.text : '', system: 'Tu es un assistant vocal. Réponds en texte simple, sans markdown, sans listes et sans URL.' });
      if (r.ok) return { ok: true, message: r.text };
      // 4) fontes abertas / navegador
      return (await wiki()) || browser('Sem IA disponível e sem artigo na Wikipédia. ');
    });
  def('youtube', 'Procura no YouTube e abre no navegador (música, vídeo ou canal).', obj({ consulta: S('O que procurar'), modo: S('musica, video ou canal', { enum: ['musica', 'video', 'canal'] }) }, ['consulta']),
    async (a) => {
      if (a.modo === 'canal') {
        const u = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(a.consulta) + '&sp=EgIQAg%253D%253D'; let direct = null;
        try { const r = await d.fetch(u.replace('%253D', '%3D'), { headers: { 'accept-language': 'fr-FR,fr;q=0.9', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36' } }); const h = await r.text(); const i = h.indexOf('"channelRenderer"'); if (i >= 0) direct = (h.slice(i, i + 6000).match(/"canonicalBaseUrl":"(\/(?:@|channel\/|c\/|user\/)[^"]+)"/) || [])[1] || null; } catch {}
        await d.openExternal(direct ? 'https://www.youtube.com' + direct : u.replace('%253D', '%3D')); return { ok: true, message: direct ? `Abrindo o canal ${a.consulta}.` : `Procurando o canal "${a.consulta}" no YouTube.` };
      }
      const modo = a.modo === 'musica' ? 'musica' : 'video'; // 1.14: sem player interno (SpotTube saiu); tudo abre no navegador
      let list; try { list = await yt.search(a.consulta, { fetchImpl: d.fetch }); } catch { list = []; }
      if (!list.length) { await d.openExternal(searchUrl('youtube', a.consulta)); return { ok: true, message: `Abri a busca "${a.consulta}" no YouTube.` }; }
      const top = (modo === 'musica' ? yt.rankForMusic(list) : list)[0];
      await d.openExternal('https://www.youtube.com/watch?v=' + top.id); return { ok: true, message: `Abrindo "${top.title || a.consulta}" no YouTube.`, data: top };
    });
  def('spotify', 'Toca uma música/artista/playlist no Spotify.', obj({ consulta: S('Música ou artista') }, ['consulta']), (a) => d.spotify.play(a.consulta));
  def('midia', 'Controla a música/vídeo que estiver tocando no PC (Spotify, navegador, qualquer player): pausar, tocar, parar, proxima, anterior, volume.', obj({ acao: S('Ação', { enum: ['pausar', 'tocar', 'parar', 'proxima', 'anterior', 'volume', 'volume_mais', 'volume_menos'] }), valor: N('Volume 0-100') }, ['acao']),
    async (a) => {
      if (d.spotify.active) { const r = await d.spotify.control(a.acao, a.valor); if (r) return r; }
      const k = { pausar: 'tocar_pausar', tocar: 'tocar_pausar', parar: 'parar', proxima: 'proxima', anterior: 'anterior' }[a.acao]; // 1.14: sem player interno, usa as teclas de mídia do Windows
      if (k) return sys.mediaKey(k);
      const v = { volume: { acao: 'definir', valor: a.valor }, volume_mais: { acao: 'subir', valor: 10 }, volume_menos: { acao: 'descer', valor: 10 } }[a.acao]; if (v) return T.volume.run(v);
      return { ok: false, message: 'Não entendi o que fazer com a música.' };
    });

  // ---------- lembretes / notas
  def('temporizador', 'Cria um timer de contagem regressiva.', obj({ segundos: N('Duração em segundos'), rotulo: S('Nome do timer') }, ['segundos']),
    (a) => { d.reminders.timerIn(a.segundos, a.rotulo || ''); return { ok: true, message: `Timer de ${formatDuration(a.segundos)} iniciado.` }; });
  def('lembrete', 'Cria um lembrete: daqui a X segundos OU em um horário (hora e minuto).', obj({ texto: S('O que lembrar'), segundos: N('Daqui a quantos segundos'), hora: N('Hora 0-23'), minuto: N('Minuto') }, ['texto']),
    (a) => { if (a.segundos) { d.reminders.reminderIn(a.segundos, a.texto); return { ok: true, message: `Pode deixar, te lembro de ${a.texto} em ${formatDuration(a.segundos)}.` }; } if (a.hora !== undefined) { d.reminders.reminderAt(a.hora, a.minuto || 0, a.texto); return { ok: true, message: `Combinado, te lembro de ${a.texto} às ${String(a.hora).padStart(2, '0')}:${String(a.minuto || 0).padStart(2, '0')}.` }; } return { ok: false, message: 'Quando devo lembrar?' }; });
  def('alarme', 'Cria um alarme para um horário.', obj({ hora: N('Hora 0-23'), minuto: N('Minuto'), rotulo: S('Nome') }, ['hora']),
    (a) => { d.reminders.reminderAt(a.hora, a.minuto || 0, a.rotulo || 'Alarme', 'alarm'); return { ok: true, message: `Alarme marcado para ${String(a.hora).padStart(2, '0')}:${String(a.minuto || 0).padStart(2, '0')}.` }; });
  def('anotar', 'Salva uma anotação de texto.', obj({ texto: S('Texto da nota') }, ['texto']), (a) => { d.reminders.addNote(a.texto); return { ok: true, message: 'Anotado.' }; });
  def('listar_lembretes', 'Lista lembretes, timers e alarmes ativos.', obj(), () => { const l = d.reminders.list(['timer', 'alarm', 'reminder']); return { ok: true, message: l.length ? 'Você tem: ' + l.map((i) => d.reminders.describe(i)).join('; ') + '.' : 'Você não tem lembretes, timers ou alarmes ativos.' }; });
  def('cancelar_lembretes', 'Cancela todos os lembretes, timers e alarmes.', obj(), () => { const n = d.reminders.cancel('all', ['timer', 'alarm', 'reminder']); return { ok: true, message: n ? `Cancelei ${n} item${n > 1 ? 's' : ''}.` : 'Não havia nada para cancelar.' }; });

  // ---------- sistema / modo gamer / baterias / celular
  def('modo_gamer', 'Liga ou desliga o modo gamer (libera RAM, fecha apps configurados, plano de energia).', obj({ ativar: { type: 'boolean' } }, ['ativar']), async (a) => { if (a.ativar) { d.gamer.manual = true; return d.gamer.activate('manual'); } return d.gamer.deactivate(); });
  def('status_sistema', 'Informa uso de CPU, memória, disco e GPU.', obj(), async () => {
    const s = await d.monitor.stats({ withGpu: true });
    let m = `CPU em ${s.cpu}%, memória em ${s.ramPct}% (${formatBytes(s.ramUsed)} de ${formatBytes(s.ramTotal)})`;
    if (s.disk.freeGb !== null) m += `, ${s.disk.freeGb} GB livres no disco`;
    if (s.gpu) m += `, placa de vídeo ${s.gpu.util}% de uso a ${s.gpu.temp} graus`; return { ok: true, message: m + '.', data: s };
  });
  def('bateria', 'Mostra a bateria de controles, celulares e dispositivos Bluetooth.', obj({ alvo: S('controle, celular ou todos', { enum: ['controle', 'celular', 'todos'] }) }), async (a) => {
    const all = [...(await d.monitor.controllers()), ...(await d.phone.batteries())]; d.emit('batteries', all);
    const f = a.alvo === 'controle' ? all.filter((x) => x.kind === 'controle') : a.alvo === 'celular' ? all.filter((x) => x.kind === 'celular') : all;
    return { ok: true, message: f.length ? f.map((x) => `${x.name}: ${x.label || x.level + '%'}`).join('. ') + '.' : 'Não encontrei dispositivos com bateria' + (a.alvo === 'celular' ? ' (conecte o celular em Celular)' : '') + '.', data: f };
  });
  def('celular', 'Espelha a tela do celular, pareia ou abre a transferência de arquivos.', obj({ acao: S('Ação', { enum: ['espelhar', 'parear', 'arquivos'] }) }, ['acao']), async (a) => {
    if (a.acao === 'arquivos') { const r = await d.startTransfer(); d.ui.goto('celular', true); return r; }
    if (a.acao === 'parear') { d.ui.goto('celular', true); return { ok: true, message: 'Abri a aba Celular para parear.' }; }
    const r = await d.phone.mirror(); if (!r.ok) d.ui.goto('celular', true); return r;
  });
  def('area_de_transferencia', 'Resume, traduz ou explica o texto que o usuário copiou (Ctrl+C).', obj({ acao: S('Ação', { enum: ['resumir', 'traduzir', 'explicar'] }), idioma: S('Idioma de destino') }, ['acao']), async (a) => {
    const txt = (d.clipboard.read() || '').trim(); if (!txt) return { ok: false, message: 'Não há texto copiado.' };
    const p = { resumir: 'Résume en quelques phrases', traduzir: `Traduis en ${a.idioma || 'français'}`, explicar: 'Explique simplement' }[a.acao] || 'Résume';
    const r = await askAny(ctx(), `${p} o texto a seguir. Responda em texto simples, sem markdown.\n\n${txt.slice(0, 8000)}`); return r.ok ? { ok: true, message: r.text } : { ok: false, message: 'Preciso de uma IA para isso. Cole uma chave (Groq, OpenRouter ou Gemini) em IAs.' };
  });
  def('resumo_do_dia', 'Resumo do dia: data, clima, lembretes e notícias.', obj(), async () => d.dailySummary());
  def('hora_data', 'Informa a hora ou a data atual.', obj({ tipo: S('hora ou data', { enum: ['hora', 'data'] }) }), (a) => {
    const n = new Date(); return { ok: true, message: a.tipo === 'data' ? 'Hoje é ' + n.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.' : 'São ' + n.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' e ').replace(/ e 00$/, ' em ponto') + '.' };
  });
  def('rotina', 'Executa uma rotina personalizada cadastrada pelo usuário.', obj({ nome: S('Nome da rotina') }, ['nome']), (a) => d.runRoutine(a.nome));


  // ---------- v1.6: clima, notícias, cotações
  def('clima', 'Informa o clima: agora, hoje, amanhã ou a previsão da semana, de uma cidade (padrão: a cidade do usuário).', obj({ quando: S('agora, amanha ou semana', { enum: ['agora', 'amanha', 'semana'] }), cidade: S('Cidade (opcional)') }),
    async (a) => { const city = a.cidade || cfg().system.city; try { const w = await d.info.weather(city); d.ui.goto('clima', true); return { ok: true, message: d.info.weatherSpeech(w, a.quando || 'agora'), data: w }; } catch (e) { return { ok: false, message: e.message }; } });
  def('noticias', 'Lê as principais notícias do dia (brasil, tecnologia, games, esportes, economia, mundo, ciencia, entretenimento) e abre a aba Notícias.', obj({ assunto: S('Assunto', { enum: Object.keys(Info.FEEDS) }) }),
    async (a) => { try { const topics = a.assunto ? [a.assunto] : (cfg().info.topics || ['brasil']); const l = await d.info.news(topics); d.ui.goto('noticias', true); return { ok: true, message: d.info.newsSpeech(l, 4), data: l }; } catch (e) { return { ok: false, message: e.message }; } });
  def('cotacao', 'Informa a cotação de moedas e criptomoedas em reais (dólar, euro, libra, bitcoin, ethereum, peso argentino...).', obj({ moedas: { type: 'array', items: { type: 'string' }, description: 'Códigos: USD, EUR, GBP, BTC, ETH, ARS, JPY...' } }),
    async (a) => { try { const codes = (a.moedas && a.moedas.length ? a.moedas : ['USD', 'EUR', 'BTC']).map((c) => CODE[fold(c)] || c.toUpperCase()); const q = await d.info.quotes(codes); if (!a.moedas || !a.moedas.length) d.ui.goto('cotacoes', true); return { ok: true, message: d.info.quoteSpeech(q), data: q }; } catch (e) { return { ok: false, message: e.message }; } });

  def('velocidade_internet', 'Mede a velocidade da internet (download, upload e ping) e informa.', obj(), async () => { try { const r = await d.speedTest(); return { ok: true, message: speedSpeech(r), data: r }; } catch (e) { return { ok: false, message: e.message }; } });

  // ---------- calculadora, conversões, tradução
  def('calcular', 'Resolve uma conta de matemática (soma, subtração, multiplicação, divisão, porcentagem, potência, raiz). Ex.: "15% de 200".', obj({ conta: S('A conta, em texto') }, ['conta']),
    (a) => { try { const r = d.U.calc(a.conta); return { ok: true, message: `O resultado é ${d.U.fmtNum(r)}.`, data: r }; } catch (e) { return { ok: false, message: e.message }; } });
  def('converter', 'Converte unidades (km, milhas, kg, libras, °C, °F, GB, MB...) ou moedas (dólar, euro, bitcoin → reais).', obj({ valor: N('Quantidade'), de: S('Unidade ou moeda de origem'), para: S('Unidade ou moeda de destino') }, ['valor', 'de', 'para']),
    async (a) => {
      const fc = CODE[fold(a.de)] || (/^[a-z]{3,4}$/i.test(a.de) && Info.COINS[a.de.toUpperCase()] ? a.de.toUpperCase() : null), tc = CODE[fold(a.para)] || (/^[a-z]{3,4}$/i.test(a.para) && Info.COINS[a.para.toUpperCase()] ? a.para.toUpperCase() : null);
      try { if (fc && tc) { const r = await d.info.convert(a.valor, fc, tc); return { ok: true, message: `${d.U.fmtNum(a.valor)} ${a.de} são ${d.U.fmtNum(Math.round(r * 100) / 100)} ${a.para}.` }; }
        const r = d.U.convertUnits(a.valor, a.de, a.para); return { ok: true, message: `${d.U.fmtNum(a.valor)} ${a.de} são ${d.U.fmtNum(Math.round(r * 10000) / 10000)} ${a.para}.` }; } catch (e) { return { ok: false, message: e.message }; }
    });
  def('traduzir', 'Traduz um texto para outro idioma (e diz a tradução).', obj({ texto: S('Texto'), idioma: S('Idioma de destino, ex.: inglês') }, ['texto', 'idioma']),
    async (a) => { const r = await askAny(ctx(), `Traduza para ${a.idioma}. Responda SOMENTE com a tradução, sem aspas e sem explicações: ${a.texto}`); return r.ok ? { ok: true, message: `Em ${a.idioma}: ${r.text}` } : { ok: false, message: 'Preciso de uma IA para traduzir. Cole uma chave (Groq, OpenRouter ou Gemini) em IAs.' }; });

  // ---------- listas, notas, arquivos, pastas
  def('lista', 'Gerencia listas por voz (compras, tarefas, filmes...): adicionar, ver, remover itens ou limpar.', obj({ acao: S('Ação', { enum: ['adicionar', 'ver', 'remover', 'limpar'] }), lista: S('Nome da lista (padrão: compras)'), itens: { type: 'array', items: { type: 'string' } } }, ['acao']),
    (a) => {
      const nome = fold(a.lista || 'compras') || 'compras'; const itens = a.itens || [];
      if (a.acao === 'adicionar') { const ad = d.lists.add(nome, itens); return { ok: true, message: ad.length ? `Adicionei à lista de ${nome}: ${ad.join(', ')}.` : 'Esses itens já estavam na lista.' }; }
      if (a.acao === 'remover') { const rm = d.lists.remove(nome, itens); return { ok: true, message: rm.length ? `Tirei da lista de ${nome}: ${rm.join(', ')}.` : 'Não achei esses itens na lista.' }; }
      if (a.acao === 'limpar') { const n = d.lists.clear(nome); return { ok: true, message: n ? `Limpei a lista de ${nome}.` : 'A lista já estava vazia.' }; }
      const l = d.lists.get(nome); return { ok: true, message: l.length ? `Na lista de ${nome} tem: ${l.join(', ')}.` : `A lista de ${nome} está vazia.`, data: l };
    });
  def('ler_notas', 'Lê as últimas anotações salvas.', obj(), () => { const n = d.reminders.notes.slice(-5); return { ok: true, message: n.length ? 'Suas últimas notas: ' + n.map((x) => x.text).join('; ') + '.' : 'Você não tem notas salvas.' }; });
  def('buscar_arquivo', 'Procura um arquivo ou pasta no computador pelo nome (Documentos, Downloads, Imagens, Vídeos, Músicas, Área de trabalho) e abre/mostra.', obj({ nome: S('Parte do nome') }, ['nome']),
    async (a) => {
      const roots = ['documents', 'downloads', 'pictures', 'videos', 'music', 'desktop'].map((n) => { try { return d.getPath(n); } catch { return null; } }).filter(Boolean);
      const r = d.U.findFiles(a.nome, roots); if (!r.length) return { ok: false, message: `Não achei nada com "${a.nome}" nas suas pastas principais.` };
      const top = r[0]; if (top.dir) await d.openPath(top.path); else d.showItem(top.path); return { ok: true, message: `Achei ${r.length === 1 ? 'um item' : r.length + ' itens'}. Mostrei "${top.name}".`, data: r };
    });
  def('abrir_pasta', 'Abre uma pasta do Windows: downloads, documentos, imagens, videos, musicas, area de trabalho.', obj({ pasta: S('Qual pasta') }, ['pasta']),
    async (a) => { const k = { downloads: 'downloads', download: 'downloads', documentos: 'documents', imagens: 'pictures', fotos: 'pictures', videos: 'videos', musicas: 'music', 'area de trabalho': 'desktop', desktop: 'desktop' }[fold(a.pasta)]; if (!k) return { ok: false, message: 'Não conheço essa pasta.' }; await d.openPath(d.getPath(k)); return { ok: true, message: `Abrindo ${a.pasta}.` }; });

  // ---------- agenda, casa, tela, modos
  def('agenda', 'Lê os compromissos do calendário do usuário (hoje ou amanhã).', obj({ dia: S('hoje ou amanha', { enum: ['hoje', 'amanha'] }) }),
    async (a) => { try { const ev = await d.agenda(a.dia === 'amanha' ? 1 : 0); return { ok: true, message: d.U.agendaSpeech(ev, a.dia === 'amanha' ? 'amanhã' : 'hoje'), data: ev }; } catch (e) { return { ok: false, message: e.message }; } });
  def('casa', 'Controla a casa inteligente (Home Assistant): ligar, desligar, alternar ou ver o estado de luzes, tomadas, ventiladores, cortinas, cenas.', obj({ acao: S('Ação', { enum: ['ligar', 'desligar', 'alternar', 'status'] }), dispositivo: S('Nome do dispositivo, ex.: luz da sala') }, ['acao', 'dispositivo']),
    async (a) => { try { return await d.ha.act(a.acao, a.dispositivo); } catch (e) { return { ok: false, message: e.message }; } });
  def('olhar_tela', 'Olha para a tela do computador e responde uma pergunta sobre o que está nela (ex.: "o que é esse erro?", "resume o que estou lendo").', obj({ pergunta: S('O que o usuário quer saber sobre a tela') }),
    async (a) => { if (!d.gemini.hasKey()) return { ok: false, message: 'Olhar a tela usa o Gemini, que está desativado nesta versão.' }; const b64 = await d.screenshotB64(); if (!b64) return { ok: false, message: 'Não consegui capturar a tela.' };
      const t = await d.gemini.askImage(`${a.pergunta || 'Décris ce qui est à l’écran et ce que je peux faire ensuite.'}\nRéponds en français, en 4 phrases maximum, texte simple, pour être lu à voix haute.`, b64); return { ok: true, message: t || 'Je n’ai pas réussi à comprendre l’écran.' }; });
  def('modo_silencioso', 'Liga/desliga o modo silencioso: o Assistant Lago continua obedecendo, mas só mostra as respostas em texto (sem falar).', obj({ ativar: { type: 'boolean' } }, ['ativar']),
    (a) => { d.setQuiet(a.ativar); return { ok: true, message: a.ativar ? 'Modo silencioso ligado. Vou responder só por texto.' : 'Voltei a falar.' }; });
  def('tecla_midia', 'Controla qualquer player do Windows com as teclas de mídia (tocar/pausar, próxima, anterior, parar).', obj({ tecla: S('Tecla', { enum: ['tocar_pausar', 'proxima', 'anterior', 'parar'] }) }, ['tecla']), (a) => sys.mediaKey(a.tecla));

  // ---------- interface
  def('interface', 'Controla o próprio Assistant Lago: minimizar/maximizar painel, abrir/fechar painel, silenciar microfone (privacidade), calar a voz.', obj({ acao: S('Ação', { enum: ['minimizar', 'maximizar', 'abrir_painel', 'fechar_painel', 'abrir_ajustes', 'abrir_aba', 'mudo_mic', 'calar'] }), valor: { type: 'boolean' }, aba: S('Aba para abrir', { enum: ['inicio', 'player', 'spottube', 'clima', 'noticias', 'cotacoes', 'limpeza', 'otimizar', 'desinstalar', 'inicializacao', 'drivers', 'foco', 'sistema', 'celular', 'rotinas', 'perfis', 'notas', 'lembretes', 'ferramentas', 'ia', 'historico', 'ajustes'] }) }, ['acao']), async (a) => d.ui.action(a.acao, a.acao === 'abrir_aba' ? a.aba : a.valor));
  require('./extra')(def, d, { S, N, obj });
  require('./x110')(def, d, { S, N, obj });
  require('./x111')(def, d, { S, N, obj });
  def('renomear_assistente', 'Troca o nome (palavra de ativação) do assistente.', obj({ nome: S('Novo nome') }, ['nome']), (a) => d.rename(a.nome));
  return T;
}
function declarations(tools) { return Object.values(tools).map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })); }
module.exports = { buildTools, declarations };
