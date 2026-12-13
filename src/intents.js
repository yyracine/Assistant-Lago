'use strict';
// Entendimento local (sem internet) dos comandos mais comuns em pt-BR.
// O que não casar aqui vai para o Gemini (function calling).
const { fold, firstNumber, parseDuration, parseClock } = require('./text');
const { resolveSite, siteKey } = require('./sites');
const U = require('./utils');

const LEAD = /^(?:(?:por favor|pf|pfv|pode|poderia|consegue|voce pode|vc pode|quero que voce|eu quero|preciso que voce|faz o seguinte|me ajuda a|agora|entao|ai|tambem)[\s,]+)+/;
const D = (re) => new RegExp(re.source, (re.flags.includes('d') ? re.flags : re.flags + 'd'));
const grp = (m, o, name) => { const ix = m.indices && m.indices.groups && m.indices.groups[name]; return ix ? o.slice(ix[0], ix[1]).trim() : (m.groups?.[name] || '').trim(); };
const cleanQ = (s) => s.replace(/^[\s,.:;-]+|[\s,.:;!?-]+$/g, '').replace(/\s+(?:no|pelo|em|na|dentro d[oa])\s+(?:o\s+)?(?:spot\s?tube|player|zeus)\b/ig, '').replace(/\s+(por favor|pf)$/i, '').trim();

const T = (tool, args = {}) => ({ tool, args });

const RULES = [];
const rule = (re, fn) => RULES.push([D(re), fn]);
require('./intents-x')(rule, T, { grp, parseDuration, firstNumber }); // 1.10: pomodoro, tarefas, gastos, macros…

// ---- identidade / interface
rule(/^(?:muda|mudar|troca|trocar|altera|alterar)\s+(?:o\s+)?(?:teu\s+|seu\s+)?nome\s+(?:para|pra|por)\s+(?<q>.+)$/, (m, o) => T('renomear_assistente', { nome: grp(m, o, 'q') }));
rule(/^(?:(?:de agora em diante\s+)?(?:eu\s+)?(?:vou|vamos)\s+te\s+chamar\s+de|te\s+chamo\s+de|teu nome agora e|seu nome agora e)\s+(?<q>.+)$/, (m, o) => T('renomear_assistente', { nome: grp(m, o, 'q') }));
rule(/\b(?:para|pare|deixa|chega)\s+de\s+(?:me\s+)?(?:ouvir|escutar)\b|\bmodo\s+privacidade\b|\b(?:desliga|desativa|silencia|mutar?)\s+(?:o\s+)?(?:microfone|mic)\b/, () => T('interface', { acao: 'mudo_mic', valor: true }));
rule(/\b(?:volta|volte|ativa|liga|reativa)\w*\s+(?:a\s+|o\s+)?(?:ouvir|escutar|microfone|mic)\b/, () => T('interface', { acao: 'mudo_mic', valor: false }));
rule(/^(?:cala a boca|calado|fica quieto|para de falar|pare de falar|silencio)$/, () => T('interface', { acao: 'calar' }));
rule(/\b(?:minimiza|minimize|minimizar|esconde|esconda|recolhe|recolha)\b.*\b(?:painel|janela|voce|zeus|assistente)\b|\b(?:painel|janela)\b.*\b(?:minimiza|minimizar|esconde)\b/, () => T('interface', { acao: 'minimizar' }));
rule(/\b(?:maximiza|maximize|maximizar|expande|expanda|amplia)\b.*\b(?:janela|painel|tela|voce)?\b|\b(?:abre|abrir|mostra|mostrar)\b.*\b(?:janela completa|painel completo|tela cheia)\b/, () => T('interface', { acao: 'maximizar' }));
rule(/^(?:abre|abrir|mostra|mostrar)\s+(?:o\s+)?painel$/, () => T('interface', { acao: 'abrir_painel' }));
rule(/^(?:fecha|fechar|esconde)\s+(?:o\s+)?painel$/, () => T('interface', { acao: 'fechar_painel' }));
rule(/^(?:abre|abrir|mostra|mostrar)\s+(?:as\s+)?(?:configuracoes|ajustes)\s+(?:do|da)\s+(?:zeus|assistente|voce)$|^(?:abre|abrir)\s+(?:suas?|tuas?|as)\s+configuracoes$/, () => T('interface', { acao: 'abrir_ajustes' }));


// ---- v1.9: otimização, foco, perfis, desinstalar
rule(/\b(?:da|dar|faz|faca|faz um|ativa|liga)\w*\s+(?:um\s+)?(?:pc\s+)?boost\b|^boost$|\bturbina\w*\s+(?:o\s+)?(?:pc|computador|windows)\b|\bacelera\w*\s+(?:o\s+)?(?:pc|computador|windows)\b/, () => T('boost'));
rule(/\b(?:desliga|desativa|para|encerra|sai|termina)\w*\s+(?:do\s+|o\s+|de\s+)?modo\s+foco\b/, () => T('modo_foco', { acao: 'desligar' }));
rule(/\bmodo\s+foco\b/, (m, o) => { const s = parseDuration(o); return T('modo_foco', { acao: 'ligar', ...(s ? { minutos: Math.max(1, Math.round(s / 60)) } : {}) }); });
rule(/\b(?:ativa|liga|abre|executa|roda|inicia|muda para)\w*\s+(?:o\s+)?(?:modo|perfil)\s+(?:de\s+)?(?<q>gravacao|manutencao|normal)\b/, (m, o) => T('perfil', { nome: { gravacao: 'Modo Gravação', manutencao: 'Modo Manutenção', normal: 'Voltar ao normal' }[fold(grp(m, o, 'q'))] }));
rule(/\b(?:ativa|liga|abre|executa|roda)\w*\s+(?:o\s+)?perfil\s+(?<q>.+)$/, (m, o) => T('perfil', { nome: cleanQ(grp(m, o, 'q')) }));
rule(/^(?:desinstala\w*|remove\s+o\s+(?:programa|app|aplicativo)|remover\s+o\s+(?:programa|app|aplicativo))\s+(?:o\s+|a\s+|os\s+|as\s+)?(?:programa\s+|app\s+|aplicativo\s+)?(?<q>.+)$/, (m, o) => T('desinstalar_programa', { nome: cleanQ(grp(m, o, 'q')) }));
rule(/^(?:abre|abrir|mostra|mostrar)\s+(?:o\s+)?desinstalador$/, () => T('desinstalar_programa', {}));
rule(/\b(?:congela\w*|suspende\w*|pausa\w*)\s+(?:o\s+|a\s+|os\s+|as\s+)?(?<q>[a-z0-9 .]+?)\s+(?:pra|para)\s+(?:poupar|economizar|dar|ganhar)\b|^congela\w*\s+(?:o\s+|a\s+|os\s+|as\s+)?(?<q2>[a-z0-9 .]+)$/, (m, o) => { const q = cleanQ(grp(m, o, 'q') || grp(m, o, 'q2')); return T('suspender_apps', { acao: 'congelar', programas: /programas|apps|aplicativos|tudo|pesados/.test(fold(q)) ? [] : [q] }); });
rule(/^(?:descongela\w*|retoma\w*|volta\w*\s+(?:com\s+)?)\s*(?:o\s+|a\s+|os\s+|as\s+)?(?<q>[a-z0-9 .]*)$/, (m, o) => { const q = cleanQ(grp(m, o, 'q')); return /descongela|retoma/.test(fold(o)) ? T('suspender_apps', { acao: 'retomar', programas: !q || /programas|apps|aplicativos|tudo/.test(fold(q)) ? [] : [q] }) : null; });
rule(/\b(?:programas|apps|aplicativos)\b.*\b(?:iniciam|inicializam|abrem|carregam)\b.*\bwindows\b|\binicializacao\b|\bstartup\b/, () => T('inicializacao'));
rule(/\b(?:atualiza\w*|verifica\w*|procura\w*|checa\w*)\s+(?:os\s+|meus\s+)?drivers?\b|\bdrivers?\s+desatualizados?\b/, () => T('drivers'));
rule(/\b(?:analisa\w*|verifica\w*|explica\w*|le|ler|checa\w*)\s+(?:os\s+|meus\s+)?erros?\s+(?:do\s+)?(?:windows|sistema|pc)\b|\bpor que (?:o )?(?:pc|windows|computador) (?:esta|ta) (?:travando|lento|dando erro)\b/, () => T('analisar_erros_windows'));
rule(/\b(?:mostra\w*|abre|abrir|exibe|liga\w*|ativa\w*)\s+(?:o\s+)?(?:painel|widget|monitor)\s+(?:flutuante|de hardware|do hardware|de desempenho)\b/, () => T('painel_hardware', { acao: 'mostrar' }));
rule(/\b(?:esconde\w*|fecha\w*|desliga\w*|some com)\s+(?:o\s+)?(?:painel|widget|monitor)\s+(?:flutuante|de hardware|do hardware|de desempenho)\b/, () => T('painel_hardware', { acao: 'esconder' }));

// ---- memória RAM (antes de "limpar")
rule(/\b(?:otimiz\w*|libera\w*|limp[ae]\w*|esvazia\w*|melhora\w*|desafoga\w*)\b.*\b(?:memoria|ram)\b/, () => T('liberar_ram'));

// ---- rede / IP
rule(/\b(?:redefin\w*|reset\w*|renov\w*|zera\w*|reinici\w*)\b.*\b(?:ip|endereco ip)\b/, () => T('limpar', { itens: ['ip'] }));
rule(/\b(?:reset\w*|redefin\w*|reinici\w*)\b.*\b(?:rede|internet|winsock)\b/, () => T('limpar', { itens: ['rede_profunda'] }));

// ---- limpeza
rule(/\b(?:limp[ae]\w*|limpeza|apaga|apague|esvazia\w*|remove|exclui)\b/, (m, o) => {
  const f = fold(o); const it = new Set();
  if (/\btemp\w*|\btmp\b|temporari/.test(f)) it.add('temp');
  if (/\bdns\b/.test(f)) it.add('dns');
  if (/\bcache\b/.test(f) && !/\b(dns|rede)\b/.test(f)) it.add('cache');
  if (/lixeira/.test(f)) it.add('lixeira');
  if (/navegador|chrome|edge|firefox|brave/.test(f)) it.add('navegadores');
  if (/miniatura|thumb/.test(f)) it.add('miniaturas');
  if (/editor(?:es)? de video|premiere|filmora|capcut|davinci|after effects|camtasia|obs\b/.test(f)) it.add('editores_video');
  if (/editor(?:es)? de imagem|photoshop|lightroom|gimp|krita|affinity|figma/.test(f)) it.add('editores_imagem');
  if (/fatiador|slicer|cura\b|prusa|orca|bambu|creality|impressao 3d|blender/.test(f)) it.add('fatiadores3d');
  if (/cache pesado|cache dos? editores|cache dos? programas de (?:edicao|video|imagem|3d)/.test(f)) { it.add('editores_video'); it.add('editores_imagem'); it.add('fatiadores3d'); }
  if (/\brede\b|network|arp/.test(f)) it.add('rede');
  if (/\b(tudo|completa|geral|windows|computador|pc|sistema|maquina|notebook)\b/.test(f) || !it.size) { ['temp', 'cache', 'miniaturas', 'navegadores', 'lixeira', 'dns'].forEach((x) => it.add(x)); }
  return T('limpar', { itens: [...it] });
});

// ---- energia
rule(/\b(?:cancel\w*|aborta\w*)\b.*\b(?:desligamento|desligar|shutdown|reinicio|reiniciar|agendamento)\b/, () => T('energia', { acao: 'cancelar' }));
rule(/\b(?:desliga\w*|desligar)\b(?!.*\b(?:microfone|mic|som|tela|monitor|video|musica|modo|luz|wifi|bluetooth)\b)/, (m, o) => { const s = parseDuration(o); return T('energia', { acao: 'desligar', minutos: s ? Math.ceil(s / 60) : 0 }); });
rule(/\b(?:reinicia\w*|reboot|restart)\b/, (m, o) => { const s = parseDuration(o); return T('energia', { acao: 'reiniciar', minutos: s ? Math.ceil(s / 60) : 0 }); });
rule(/\bhiberna\w*\b/, () => T('energia', { acao: 'hibernar' }));
rule(/\b(?:suspende\w*|suspender|modo de espera|poe\b.*\bpra dormir|dormir)\b/, () => T('energia', { acao: 'suspender' }));
rule(/\b(?:bloqueia\w*|trava)\b.*\b(?:tela|computador|pc|windows)\b|\bbloquear\b/, () => T('energia', { acao: 'bloquear' }));

// ---- volume / brilho
rule(/\b(?:volume|som)\b.*\b(?:musica|player|video|youtube)\b|\b(?:musica|player|video)\b.*\bvolume\b/, (m, o) => { const n = firstNumber(o); return T('midia', n !== null ? { acao: 'volume', valor: n } : { acao: /baixa|diminu|menos/.test(fold(o)) ? 'volume_menos' : 'volume_mais' }); });
rule(/\b(?:tira|tire|desativa|remove)\b.*\bmudo\b|\b(?:ativa|liga|volta|religa)\w*\s+(?:o\s+)?som\b|\bdesmuta\w*\b/, () => T('volume', { acao: 'mudo', valor: false }));
rule(/\b(?:muta\w*|silencia\w*|mute|mudo)\b.*\b(?:som|computador|pc|volume|audio)?\b|\b(?:coloca|poe|deixa)\b.*\bno mudo\b/, () => T('volume', { acao: 'mudo', valor: true }));
rule(/\bvolume\b|\bsom\b.*\b(?:aumenta|diminui|baixa|sobe|mais|menos)\b/, (m, o) => {
  const f = fold(o), n = firstNumber(o);
  if (n !== null && !/\b(aumenta|sobe|diminui|baixa|abaixa)\b/.test(f)) return T('volume', { acao: 'definir', valor: Math.max(0, Math.min(100, n)) });
  if (/aument|sobe|mais alto|mais forte|maior|alto/.test(f)) return T('volume', { acao: 'subir', valor: n || 10 });
  if (/diminu|baixa|abaixa|menos|mais baixo|menor|reduz/.test(f)) return T('volume', { acao: 'descer', valor: n || 10 });
  return null;
});
rule(/\bbrilho\b/, (m, o) => { const f = fold(o), n = firstNumber(o); if (n !== null && !/aument|diminu|sobe|baixa/.test(f)) return T('brilho', { acao: 'definir', valor: n }); return T('brilho', { acao: /diminu|baixa|abaixa|menos|reduz/.test(f) ? 'descer' : 'subir', valor: n || 15 }); });

// ---- captura / janelas
rule(/\b(?:tira|tire|faz|faca|captura\w*|salva)\b.*\b(?:print|screenshot|captura de tela|foto da tela)\b|\bprint da tela\b|^print$/, () => T('captura_tela'));
rule(/\b(?:minimiza|minimize|minimizar)\b.*\b(?:tudo|todas|janelas)\b|\bmostra\w*\b.*\b(?:area de trabalho|desktop)\b|\blimpa a tela\b/, () => T('janelas', { acao: 'minimizar_tudo' }));
rule(/\b(?:restaura|restaure|volta|desfaz)\b.*\bjanelas\b/, () => T('janelas', { acao: 'restaurar' }));
rule(/\b(?:troca|trocar|muda|mudar|alterna\w*)\b.*\bjanela\b|\bpr[oó]xima janela\b/, () => T('janelas', { acao: 'trocar' }));

// ---- controle de mídia (frases curtas)
const OBJ = '(?:\\s+(?:a|o|essa|esse|aquela)?\\s*(?:musica|video|player|faixa|som|reproducao|musiquinha|cancao))?';
const mid = (words, acao) => rule(new RegExp('^(?:' + words + ')' + OBJ + '$'), () => T('midia', { acao }));
mid('pausa|pausar|pause|pausa ai|para um pouco|para um instante', 'pausar');
mid('continua|continue|continuar|retoma|retomar|despausa|play|da play|toca|toque|volta a tocar|volta a tocar', 'tocar');
mid('para|parar|pare|stop|encerra|fecha|para de tocar', 'parar');
mid('proxima|proximo|pula|pular|avanca|passa|passa pra proxima|proxima faixa|next', 'proxima');
mid('anterior|volta|voltar|volta pra anterior|faixa anterior|previous', 'anterior');

// ---- Spotify / YouTube / pesquisa / sites
rule(/\b(?:toca|toque|coloca|bota|poe|reproduz\w*|ouvir|escutar|quero ouvir|quero escutar)\b\s*(?<q>.*?)\s+(?:no|pelo|em)\s+spotify\b/, (m, o) => T('spotify', { consulta: cleanQ(grp(m, o, 'q').replace(/^(?:a|o|uma?)\s+(?:musica|som|playlist|faixa)\s+(?:d[aeo]s?\s+)?/i, '')) }));
rule(/^(?:abre|abrir|abra)\s+(?:o\s+)?spotify$/, () => T('abrir_app', { nome: 'spotify' }));
rule(/^(?:abre|abrir|abra|acessa|acessar|procura|procure|pesquisa|pesquise|busca|busque|mostra|quero ver|vai para|vai pro|entra no|entra na)\s+(?:o\s+)?canal\s+(?:d[aeo]s?\s+)?(?<q>.+?)(?:\s+(?:no|do|pelo)\s+youtube)?$/, (m, o) => T('youtube', { consulta: cleanQ(grp(m, o, 'q')), modo: 'canal' }));
rule(/^(?:pesquisa|pesquise|pesquisar|procura|procure|busca|busque|procurar|buscar)\s+(?<q>.+?)\s+(?:no|na|em|pelo|pela)\s+(?<s>google|youtube|amazon|shopee|mercado livre|mercadolivre|olx|google maps|maps|wikipedia|bing|tiktok|facebook|twitter|github|aliexpress|magalu|magazine luiza|kabum|pinterest|reddit|steam)$/, (m, o) => {
  const site = fold(grp(m, o, 's')).replace('magazine luiza', 'magalu');
  if (site === 'youtube') return T('youtube', { consulta: cleanQ(grp(m, o, 'q').replace(/^(?:por|sobre)\s+/i, '')), modo: 'video' }); // pesquisa no YouTube: toca dentro do Assistant Lago
  if (site === 'wikipedia') return T('pesquisar_inteligente', { consulta: cleanQ(grp(m, o, 'q').replace(/^(?:por|sobre)\s+/i, '')) });
  return T('pesquisar', { onde: site, consulta: cleanQ(grp(m, o, 'q').replace(/^(?:por|sobre)\s+/i, '')) });
});
rule(/^(?:abre|abrir|abra|assiste|assistir|quero assistir|quero ver|passa|coloca|bota|poe|mostra)\s+(?:o\s+|um\s+|uma\s+|a\s+)?(?:video|clipe|trailer|filme|live|episodio)\s+(?:d[aeo]s?\s+|sobre\s+|do\s+)?(?<q>.+?)(?:\s+(?:no|pelo|em)\s+youtube)?$/, (m, o) => T('youtube', { consulta: cleanQ(grp(m, o, 'q')), modo: 'video' }));
rule(/^(?:toca|toque|coloca|bota|poe|reproduz\w*|quero ouvir|quero escutar|escuta|escute|ouvir|tocar)\s+(?:a\s+|o\s+|uma\s+|um\s+)?(?:musica|som|faixa|clipe|cancao|musiquinha)?\s*(?<q>(?!o computador|o pc|a tela|o brilho|o volume|o som\b|o modo|a luz)\S.*?)(?:\s+(?:no|pelo|em)\s+youtube)?$/, (m, o) => {
  const q = cleanQ(grp(m, o, 'q').replace(/^(?:d[aeo]s?\s+)/i, '')); return q ? T('youtube', { consulta: q, modo: 'musica' }) : null;
});

// ---- v1.6 (A): regras que precisam vir ANTES do "abre X" genérico e das de limpeza/energia
const ruleFirst = (re, fn) => RULES.unshift([D(re), fn]);
ruleFirst(/\b(?<a>liga\w*|acende\w*|desliga\w*|apaga\w*|apague|abre|abra|fecha\w*|alterna\w*)\s+(?:a\s+|o\s+|as\s+|os\s+|toda\s+)?(?<d>(?:luz|luzes|lampada|lampadas|abajur|ventilador|ar condicionado|tomada|cortina|persiana|portao|lustre|fita de led|led|televisao|tv|cena|iluminacao)\b.*)$/, (m, o) => {
  const a = fold(grp(m, o, 'a')); const acao = /^(?:desliga|apaga|apague|fecha)/.test(a) ? 'desligar' : /^alterna/.test(a) ? 'alternar' : 'ligar'; if (/^(?:abre|abra)$/.test(a) && !/cortina|persiana|portao/.test(fold(o))) return null;
  return T('casa', { acao, dispositivo: cleanQ(grp(m, o, 'd')) });
});
ruleFirst(/\b(?:velocidade|speed ?test|teste de velocidade|testa\w*|testar|mede\w*|medir|me[cç]a|como (?:esta|ta)|qual)\b.*\b(?:internet|conexao|wi-?fi|wifi|rede|net)\b|\b(?:internet|conexao|net)\b.*\b(?:velocidade|lenta|devagar|rapida|quantos? (?:mega|mb))\b|^speed ?test$/, () => T('velocidade_internet'));
ruleFirst(/\bmodo\s+silencioso\b|\b(?:fica|ficar|fique)\s+(?:so\s+)?(?:em\s+)?(?:silencio|mudo)\b|\bsem falar\b|\b(?:volta|volte|pode)\s+(?:a\s+)?falar\b/, (m, o) => T('modo_silencioso', { ativar: !/\b(?:desativa|desliga|sai|volta|volte|pode|tira)\b/.test(fold(o)) }));
rule(/^(?:abre|abrir|abra|mostra|mostrar|vai para|vai pra)\s+(?:a\s+)?(?:aba\s+(?:de\s+|do\s+|da\s+)?)?(?<t>clima|tempo|noticias|cotacoes|cotacao|player|spottube|spot tube|limpeza|otimizar|otimizacao|otimizacoes|sistema|celular|rotinas|historico|ajustes|notas|anotacoes|lembretes|ferramentas|perfis|desinstalador|inicializacao|drivers)$/, (m, o) => T('interface', { acao: 'abrir_aba', aba: { tempo: 'clima', cotacao: 'cotacoes', 'spot tube': 'spottube', otimizacao: 'otimizar', otimizacoes: 'otimizar', anotacoes: 'notas', desinstalador: 'desinstalar' }[fold(grp(m, o, 't'))] || fold(grp(m, o, 't')) }));
rule(/^(?:abre|abrir|abra)\s+(?:a\s+|minha\s+|meus\s+|minhas\s+|as\s+|os\s+)?(?:pasta\s+(?:de\s+|do\s+|da\s+)?)?(?<p>downloads?|documentos|imagens|fotos|videos|musicas|area de trabalho)$/, (m, o) => T('abrir_pasta', { pasta: fold(grp(m, o, 'p')) }));
rule(/^(?:procura|procure|acha|ache|encontra|encontre|busca|busque|onde esta|cade)\s+(?:o\s+|a\s+|meu\s+|minha\s+)?(?:arquivo|documento|pdf|planilha|foto|imagem|pasta|video)\s+(?:chamad[oa]\s+|com nome\s+|do nome\s+|de nome\s+)?(?<q>.+?)(?:\s+(?:no|em)\s+(?:meu\s+)?(?:pc|computador))?$/, (m, o) => T('buscar_arquivo', { nome: cleanQ(grp(m, o, 'q')) }));
// player do Assistant Lago x navegador
ruleFirst(/^(?:toca|toque|coloca|bota|poe|reproduz\w*|quero ouvir|quero escutar|ouvir|tocar|escuta|escute|passa|abre|abra|assiste|assistir|quero ver|mostra)\s+(?:a\s+|o\s+|uma\s+|um\s+)?(?:musica|som|faixa|clipe|video|cancao)?\s*(?:d[aeo]s?\s+)?(?<q>.+?)\s+(?:no|pelo|dentro do|dentro da|aqui no|aqui na|aqui dentro do|aqui)\s+(?:player|zeus|assistente|seu player|teu player)(?:\s+do zeus)?$/, (m, o) => { const q = cleanQ(grp(m, o, 'q')); return q ? T('youtube', { consulta: q, modo: /\b(?:video|trailer|assist\w*|ver)\b/.test(fold(o).split(' no player')[0]) && !/musica|ouvir|escut/.test(fold(o)) ? 'video' : 'musica', destino: 'player' }) : null; });
ruleFirst(/^(?:toca|toque|coloca|bota|poe|reproduz\w*|quero ouvir|quero escutar|ouvir|tocar|escuta|escute|passa|abre|abra|assiste|assistir|quero ver|mostra)\s+(?:a\s+|o\s+|uma\s+|um\s+)?(?:musica|som|faixa|clipe|video|cancao)?\s*(?:d[aeo]s?\s+)?(?<q>.+?)\s+(?:no|pelo|em|na)\s+(?:navegador|chrome|edge|browser|youtube|site do youtube|pagina do youtube)(?:\s+do youtube)?$/, (m, o) => { const q = cleanQ(grp(m, o, 'q')); if (!q || resolveSite(q) || /^(?:o\s+)?(?:youtube|site|navegador|spotify)$/.test(fold(q))) return null; return T('youtube', { consulta: q, modo: /\b(?:video|trailer|assist\w*|quero ver)\b/.test(fold(o)) ? 'video' : 'musica', destino: 'navegador' }); });
ruleFirst(/^(?:pesquisa|pesquise|pesquisar|procura|procure|busca|busque|procurar|buscar)\s+(?:por\s+|sobre\s+)?(?<q>.+?)\s+(?:no|pelo|em)\s+(?:navegador|chrome|edge|browser)$/, (m, o) => T('pesquisar', { onde: 'google', consulta: cleanQ(grp(m, o, 'q')) }));
rule(/^(?:abre|abrir|abra|acessa|acessar|entra no|entra na|vai para o|vai pro|vai no|me leva para o|me leva pro)\s+(?:o\s+|a\s+|no\s+|na\s+|o site\s+|site\s+|a pagina\s+)?(?<q>.+)$/, (m, o) => {
  const q = cleanQ(grp(m, o, 'q')); const s = resolveSite(q);
  if (s) return T('abrir_site', { site: s.key || '', url: s.url });
  return T('abrir_app', { nome: q });
});
rule(/^(?:pesquisa|pesquise|pesquisar|procura|procure|busca|busque|me fala sobre|pesquisa ai)\s+(?:por\s+|sobre\s+|a respeito de\s+)?(?<q>.+)$/, (m, o) => T('pesquisar_inteligente', { consulta: cleanQ(grp(m, o, 'q')) }));


// ---- v1.6 (B): clima, notícias, cotações, contas, conversões, listas, agenda, tela
const notSearch = (o) => !/^(?:pesquis|procur|busc)/.test(fold(o));
rule(/\b(?:previsao do tempo|previsao|clima|vai chover|vai fazer (?:frio|calor)|temperatura (?:la fora|hoje|agora|amanha|em|de|na|no|da cidade)|como (?:esta|ta) o tempo|que tempo|faz (?:frio|calor)|ta (?:frio|calor|chovendo)|esta (?:frio|calor|chovendo)|chuva (?:hoje|amanha))\b/, (m, o) => {
  if (!notSearch(o)) return null; const f = fold(o); const c = f.match(/\bem\s+(?<c>[a-z]+(?: [a-z]+){0,2}?)(?:\s+(?:hoje|amanha|agora|essa semana|na semana|nessa semana|esta semana))?$/);
  return T('clima', { quando: /semana|proximos dias|7 dias|sete dias|5 dias|cinco dias/.test(f) ? 'semana' : /amanha/.test(f) ? 'amanha' : 'agora', ...(c && !/casa|geral/.test(c.groups.c) ? { cidade: o.slice(f.lastIndexOf(c.groups.c)).replace(/\s+(hoje|amanh[ãa]|agora).*$/i, '').trim() } : {}) });
});
rule(/\b(?:noticias?|manchetes?|o que (?:esta|ta) acontecendo|jornal)\b/, (m, o) => { if (!notSearch(o) || /lembr|alarme|timer/.test(fold(o))) return null; const f = fold(o); const as = /tecnologia|tech\b/.test(f) ? 'tecnologia' : /game|jogo/.test(f) ? 'games' : /esporte|futebol/.test(f) ? 'esportes' : /economia|mercado|dinheiro/.test(f) ? 'economia' : /mundo|internacional/.test(f) ? 'mundo' : /ciencia|saude/.test(f) ? 'ciencia' : /entretenimento|famosos|cinema|serie/.test(f) ? 'entretenimento' : /brasil/.test(f) ? 'brasil' : null; return T('noticias', as ? { assunto: as } : {}); });
const CUR = 'dolar|dolares|euro|euros|libra|libras|bitcoin|bitcoins|ethereum|peso|pesos|iene|ienes|yuan|real|reais|btc|usd|eur';
const UNIT = 'km|quilometros?|metros?|mm|cm|milhas?|polegadas?|pes|jardas?|kg|quilos?|gramas?|g|libras?|oncas?|toneladas?|litros?|ml|galao|galoes|xicaras?|copos?|graus celsius|graus fahrenheit|celsius|fahrenheit|kelvin|gb|mb|tb|kb|km/h|mph|m/s|nos|horas?|minutos?|segundos?|dias?|semanas?';
rule(new RegExp('\\b(?:converte\\w*|transforma\\w*|quant[oa]s?|quanto vale|qual (?:e|o valor))\\b.*?(?<n>\\d+(?:[.,]\\d+)?)\\s*(?<de>' + CUR + '|' + UNIT + ')\\s+(?:em|para|pra|vale em|sao em|da em|fica em)\\s+(?<para>' + CUR + '|' + UNIT + ')\\s*$'), (m, o) => T('converter', { valor: parseFloat(grp(m, o, 'n').replace(',', '.')), de: fold(grp(m, o, 'de')), para: fold(grp(m, o, 'para')) }));
rule(new RegExp('\\b(?:cotacao|cotacoes|quanto (?:ta|esta|custa|vale|anda)\\s+(?:o\\s+|a\\s+|um\\s+|uma\\s+)?(?:' + CUR + ')|(?:' + CUR + ')\\s+(?:hoje|agora)|como (?:esta|ta) o (?:dolar|euro|bitcoin)|preco d[oa] (?:' + CUR + '))\\b'), (m, o) => { if (!notSearch(o)) return null; const f = fold(o); const l = []; for (const [re, c] of [[/dolar|dolares|usd/, 'USD'], [/euro/, 'EUR'], [/libra/, 'GBP'], [/bitcoin|btc/, 'BTC'], [/ethereum/, 'ETH'], [/peso/, 'ARS'], [/iene/, 'JPY'], [/yuan/, 'CNY']]) if (re.test(f)) l.push(c); return T('cotacao', l.length ? { moedas: l } : {}); });
rule(/^(?:quanto (?:e|da|fica|sera|vale)|calcula\w*|me diz quanto e|qual (?:e )?o resultado d[eao]|resultado d[eao])\s+(?<q>.+)$/, (m, o) => { const q = grp(m, o, 'q'); try { U.calc(q); } catch { return null; } return T('calcular', { conta: q }); });
rule(/^(?:como (?:se )?(?:diz|fala|escreve)|traduz\w*|me ajuda a traduzir)\s+(?<t>.+?)\s+(?:em|para|pra|no)\s+(?<i>ingles|espanhol|frances|italiano|alemao|japones|chines|portugues|russo|coreano|arabe|holandes|turco|polones)$/, (m, o) => T('traduzir', { texto: cleanQ(grp(m, o, 't')).replace(/^["“]|["”]$/g, ''), idioma: fold(grp(m, o, 'i')).replace('ingles', 'inglês').replace('frances', 'francês').replace('alemao', 'alemão').replace('japones', 'japonês').replace('chines', 'chinês').replace('portugues', 'português').replace('arabe', 'árabe').replace('holandes', 'holandês').replace('polones', 'polonês') }));
rule(/\b(?:adiciona\w*|coloca\w*|poe|inclui\w*|bota|anota\w*)\s+(?<q>.+?)\s+(?:na|a|em)\s+(?:minha\s+|nossa\s+)?lista(?:\s+de\s+(?<l>[a-z]+))?$/, (m, o) => T('lista', { acao: 'adicionar', lista: grp(m, o, 'l') || 'compras', itens: U.splitItems(grp(m, o, 'q')) }));
rule(/\b(?:tira|tire|remove\w*|retira\w*|risca\w*)\s+(?<q>.+?)\s+(?:da|de|na)\s+(?:minha\s+)?lista(?:\s+de\s+(?<l>[a-z]+))?$/, (m, o) => T('lista', { acao: 'remover', lista: grp(m, o, 'l') || 'compras', itens: U.splitItems(grp(m, o, 'q')) }));
rule(/\b(?:limpa|limpe|apaga|esvazia\w*|zera\w*)\s+(?:a\s+|minha\s+)?lista(?:\s+de\s+(?<l>[a-z]+))?$/, (m, o) => T('lista', { acao: 'limpar', lista: grp(m, o, 'l') || 'compras' }));
rule(/\b(?:o que (?:tem|falta|ta|esta)\s+(?:na|em)|le|ler|le pra mim|mostra|qual (?:e )?a|quais (?:sao )?as)\s+(?:minha\s+|nossa\s+)?lista(?:\s+de\s+(?<l>[a-z]+))?$|^(?:minha\s+)?lista de (?<l2>compras|tarefas|filmes)$/, (m, o) => T('lista', { acao: 'ver', lista: grp(m, o, 'l') || grp(m, o, 'l2') || 'compras' }));
rule(/\b(?:le|ler|leia|quais sao|mostra|mostrar|me fala)\b.*\b(?:minhas\s+|ultimas\s+)?notas\b|\bultimas notas\b/, () => T('ler_notas'));
rule(/\b(?:agenda|compromissos?|calendario|reunioes?|eventos?)\b.*\b(?:hoje|amanha)\b|\b(?:minha agenda|meus compromissos|o que tenho (?:hoje|amanha)|tenho (?:algum )?compromisso)\b/, (m, o) => T('agenda', { dia: /amanha/.test(fold(o)) ? 'amanha' : 'hoje' }));
rule(/\b(?:olha|olhe|ve|veja|le|leia|resume|resuma|explica|explique|analisa|analise)\b.*\b(?:tela|isso aqui|esse erro|o que (?:eu )?(?:estou|to) (?:lendo|vendo))\b|\bo que (?:esta|tem|ta) (?:na|aparecendo na) (?:minha )?tela\b/, (m, o) => { if (/\b(?:copiei|copiado|area de transferencia)\b/.test(fold(o))) return null; return T('olhar_tela', { pergunta: cleanQ(o) }); });
rule(/\b(?:pausa|pausar|pause)\s+o\s+(?:youtube|navegador)\b|\b(?:pausa|pausar|pause|continua|continue|toca|despausa|proxima|pula|anterior|volta)\b.*\b(?:no windows|do windows|do navegador|no navegador|do youtube|no youtube|do video|no video|do vlc|do pc|do computador)\b/, (m, o) => { const f = fold(o); return T('tecla_midia', { tecla: /proxima|pula/.test(f) ? 'proxima' : /anterior|volta/.test(f) ? 'anterior' : 'tocar_pausar' }); });

// ---- lembretes / timers / notas
rule(/\b(?:cancela\w*|apaga\w*|remove|limpa)\b.*\b(?:lembretes?|alarmes?|timers?|temporizadores?)\b/, () => T('cancelar_lembretes'));
rule(/\b(?:quais|lista\w*|mostra\w*|meus)\b.*\b(?:lembretes?|alarmes?|timers?)\b|\bque alarmes\b/, () => T('listar_lembretes'));
rule(/\b(?:timer|temporizador|cronometro|contagem regressiva)\b/, (m, o) => { const s = parseDuration(o); return s ? T('temporizador', { segundos: s }) : null; });
rule(/\b(?:me\s+)?(?:lembra\w*|lembre\w*|avisa\w*|avise\w*)\b.*?\b(?:daqui a|daqui|em)\s+(?<w>[^,]+?)\s+(?:de|para|pra|que|sobre)\s+(?<q>.+)$/, (m, o) => { const s = parseDuration(grp(m, o, 'w')); return s ? T('lembrete', { texto: cleanQ(grp(m, o, 'q')), segundos: s }) : null; });
rule(/\b(?:me\s+)?(?:lembra\w*|lembre\w*|avisa\w*|avise\w*)\b\s+(?:de|para|pra|que|sobre)\s+(?<q>.+?)\s+(?:daqui a|daqui|em)\s+(?<w>.+)$/, (m, o) => { const s = parseDuration(grp(m, o, 'w')); return s ? T('lembrete', { texto: cleanQ(grp(m, o, 'q')), segundos: s }) : null; });
rule(/\b(?:me\s+)?(?:lembra\w*|lembre\w*|avisa\w*|avise\w*)\b\s+(?:de|para|pra|que|sobre)\s+(?<q>.+?)\s+(?:as|às|pras)\s+(?<w>.+)$/, (m, o) => { const c = parseClock('as ' + grp(m, o, 'w')); return c ? T('lembrete', { texto: cleanQ(grp(m, o, 'q')), hora: c.h, minuto: c.m }) : null; });
rule(/\balarme\b/, (m, o) => { const c = parseClock(o); if (!c) return null; return T('alarme', { hora: c.h, minuto: c.m, rotulo: '' }); });
rule(/^(?:anota|anote|anotar|toma nota|tome nota|salva uma nota|salve uma nota)\s+(?:que\s+|ai\s+|isso\s+|isso:\s*)?(?<q>.+)$/, (m, o) => T('anotar', { texto: cleanQ(grp(m, o, 'q')) }));

// ---- modos / sistema / celular / extras
rule(/\bmodo\s+(?:gamer|jogo|jogos)\b/, (m, o) => T('modo_gamer', { ativar: !/\b(?:desativa|desliga|sai|saia|tira|encerra|para)\b/.test(fold(o)) }));
rule(/\b(?:status|como\s+(?:esta|ta|anda))\b.*\b(?:sistema|pc|computador|cpu|memoria|ram|gpu|disco|maquina)\b|\b(?:temperatura|uso)\s+(?:da|do)\s+(?:cpu|gpu|processador|placa de video)\b|\bdesempenho\b.*\b(?:pc|computador)\b/, () => T('status_sistema'));
rule(/\bbateria\b|\bnivel de carga\b/, (m, o) => { const f = fold(o); return T('bateria', { alvo: /controle|joystick|gamepad|xbox|dualsense|ps\d/.test(f) ? 'controle' : /celular|telefone|iphone|android|smartphone/.test(f) ? 'celular' : 'todos' }); });
rule(/\b(?:espelh\w*|conect\w*|parea\w*|pareamento|projeta\w*)\b.*\b(?:celular|telefone|iphone|android|smartphone|tela do celular)\b|\b(?:celular|iphone|android)\b.*\b(?:espelh\w*|parear|pareamento)\b/, (m, o) => T('celular', { acao: /parea|pareamento|conect/.test(fold(o)) && !/espelh/.test(fold(o)) ? 'parear' : 'espelhar' }));
rule(/\b(?:arquivos?|fotos?|videos?|transferir|enviar|receber)\b.*\b(?:celular|iphone|android|telefone)\b|\b(?:celular|iphone|android)\b.*\b(?:arquivos|fotos|transfer\w*)\b/, () => T('celular', { acao: 'arquivos' }));
rule(/\b(?:resum\w*|traduz\w*|explic\w*)\b.*\b(?:que (?:eu )?copiei|copiado|area de transferencia|clipboard|esse texto copiado)\b/, (m, o) => { const f = fold(o); return T('area_de_transferencia', { acao: /traduz/.test(f) ? 'traduzir' : /explic/.test(f) ? 'explicar' : 'resumir', idioma: /ingles/.test(f) ? 'inglês' : /espanhol/.test(f) ? 'espanhol' : 'português' }); });
rule(/\bresumo\b.*\bdia\b|\bo que tem pra hoje\b|\bcomo (?:esta|ta) (?:o |meu )?dia\b|^bom dia$/, () => T('resumo_do_dia'));
rule(/\bque horas (?:sao|e)\b|\bhoras?\b$|\bque dia (?:e )?hoje\b|\bdata de hoje\b|\bque dia da semana\b/, (m, o) => T('hora_data', { tipo: /dia|data/.test(fold(o)) ? 'data' : 'hora' }));
rule(/\b(?:executa|executar|roda|rodar|ativa|ativar|inicia|iniciar)\s+(?:a\s+)?rotina\s+(?<q>.+)$/, (m, o) => T('rotina', { nome: cleanQ(grp(m, o, 'q')) }));

// ---- v1.6.3: perguntas e conversa são respondidas por voz aqui dentro (nada de abrir navegador)
rule(/^(?:me\s+)?(?:fala|fale|conta|conte|explica|explique|diz|diga|resume|resuma)\s+(?:um pouco\s+|mais\s+)?(?:sobre|a respeito d[eoa]s?|d[eoa]s?)\s+(?<q>.+)$/, (m, o) => T('pesquisar_inteligente', { consulta: cleanQ(grp(m, o, 'q')) }));
rule(/^(?:o que (?:e|significa|quer dizer)|quem (?:e|foi|era|descobriu|inventou|criou)|como funciona|como se faz|por que|porque|qual (?:e )?(?:a )?diferenca entre|quando (?:foi|nasceu|morreu|comecou|acabou)|onde (?:fica|nasceu)|quantos? .+ (?:tem|existem|moram)|qual (?:e )?(?:o|a) (?:maior|menor|capital|populacao|distancia))\b.+/, (m, o) => T('pesquisar_inteligente', { consulta: cleanQ(o) }));
{ let pri = 0; const rulePri = (re, fn) => RULES.splice(pri++, 0, [D(re), fn]); require('./intents-cmds')(rulePri, T, { grp, parseDuration, firstNumber, fold, parseIntent: (t) => parseIntent(t) }); } // 1.11: catálogo de comandos do dia a dia (prioridade sobre as regras genéricas)

function parseIntent(text) {
  let o = String(text || '').trim().replace(/[.!?…]+$/g, '').trim();
  if (!o) return null;
  let f = fold(o);
  const lead = f.match(LEAD); if (lead) { o = o.slice(lead[0].length); f = f.slice(lead[0].length); }
  if (!f) return null;
  for (const [re, fn] of RULES) {
    re.lastIndex = 0; const m = re.exec(f); if (!m) continue;
    const r = fn(m, o); if (r) return r;
  }
  return null;
}
module.exports = { parseIntent };
