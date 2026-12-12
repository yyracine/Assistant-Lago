'use strict';
// 1.10 — comandos de voz novos (entendimento local, sem internet). Recebe o texto já sem acentos e em minúsculas.
module.exports = function intentsX(rule, T, { grp, parseDuration, firstNumber }) {
  const mins = (o) => { const s = parseDuration(o); return s ? Math.max(1, Math.round(s / 60)) : null; };
  // Pomodoro
  rule(/\b(?:comeca\w*|inicia\w*|liga\w*|bota\w*|vamos)\b.*\bpomodoro\b|\bpomodoro\b.*\b(?:comeca|inicia|liga)/, () => T('pomodoro', { acao: 'iniciar' }));
  rule(/\b(?:pausa|pausar|pause|retoma\w*|continua\w*)\b.*\bpomodoro\b/, () => T('pomodoro', { acao: 'pausar' }));
  rule(/\b(?:para|parar|pare|cancela\w*|encerra\w*|desliga\w*)\b.*\bpomodoro\b/, () => T('pomodoro', { acao: 'parar' }));
  rule(/\b(?:pula\w*|proximo)\b.*\b(?:pomodoro|bloco)\b/, () => T('pomodoro', { acao: 'pular' }));
  rule(/\b(?:quanto tempo falta|como esta)\b.*\bpomodoro\b/, () => T('pomodoro', { acao: 'status' }));
  // tarefas
  rule(/\b(?:o que|quais?|quantas?)\b.*\b(?:falta|tarefas?|pendente\w*|tenho que fazer)\b.*\b(?:hoje|fazer|aberta\w*)?$|\bminhas tarefas\b|\bo que falta (?:fazer|hoje)\b/, () => T('tarefa', { acao: 'listar' }));
  rule(/\b(?:cria\w*|adiciona\w*|anota\w*|nova)\s+(?:uma\s+)?tarefa\s*(?:de|para|:)?\s+(?<q>.+)$/, (m, o) => T('tarefa', { acao: 'adicionar', titulo: grp(m, o, 'q') }));
  rule(/\b(?:conclui\w*|terminei|finaliza\w*|marca\w*(?: como)? (?:feita|concluida))\s+(?:a\s+)?(?:tarefa\s+)?(?<q>.+)$/, (m, o) => /tarefa/.test(m[0]) || /\b(?:tarefa)\b/.test(o.toLowerCase()) ? T('tarefa', { acao: 'concluir', titulo: grp(m, o, 'q') }) : null);
  // resumo da manhã
  rule(/\b(?:resumo|briefing)\s+(?:da\s+)?manha\b|\bbom dia zeus\b|\bme (?:atualiza|poe a par)\b.*\bhoje\b/, () => T('resumo_manha'));
  // gastos
  rule(/\b(?:gastei|paguei|comprei)\s+(?:r\$\s*)?(?<v>[\d.,]+)\s*(?:reais|real|r\$)?\s*(?:(?:no|na|em|com|de|para)\s+(?<c>.+))?$/, (m, o) => T('gasto', { valor: grp(m, o, 'v'), categoria: grp(m, o, 'c') || 'Outros' }));
  rule(/\b(?:quanto|qual)\b.*\b(?:gastei|gasto)\b.*\b(?:mes|esse mes)\b/, () => T('gasto', { acao: 'resumo' }));
  // macros e modos
  rule(/\b(?:executa\w*|roda\w*|inicia\w*|faz|ativa\w*)\s+(?:a\s+)?macro\s+(?<q>.+)$/, (m, o) => T('macro', { nome: grp(m, o, 'q') }));
  rule(/\bmodo\s+(?<q>trabalho|estudo|reuniao|cinema|jogo|edicao de video)\b/, (m, o) => (/edicao/.test(m[0]) ? T('modo_edicao') : T('macro', { nome: 'modo ' + grp(m, o, 'q') })));
  rule(/\b(?:modo\s+edicao|prepara\w*\s+(?:o\s+pc\s+)?para\s+editar)\b/, () => T('modo_edicao'));
  // utilidades
  rule(/\b(?:gera\w*|cria\w*|faz)\s+(?:uma\s+)?senha\s+(?:forte|segura|aleatoria)\b/, () => T('senha_forte'));
  rule(/\b(?:liga\w*|ativa\w*|inicia\w*|comeca\w*)\s+(?:o\s+)?ditado\b|\bmodo\s+ditado\b/, () => T('ditado', { acao: 'ligar' }));
  rule(/\b(?:desliga\w*|para|pare|encerra\w*)\s+(?:o\s+)?ditado\b/, () => T('ditado', { acao: 'desligar' }));
  rule(/\b(?:esconde\s+tudo|modo\s+discreto|modo\s+privacidade\s+total|limpa\s+meus\s+rastros)\b/, () => T('privacidade_total'));
  rule(/\bconverte\w*\s+(?:o\s+)?(?:arquivo|pdf|documento)\s+(?:selecionado|que (?:eu )?selecionei)\b|\bconverter\s+(?:o\s+)?selecionado\b/, () => T('converter_selecao'));
  rule(/\b(?:desenha\w*|escreve\w*|anota\w*)\s+na\s+tela\b|\bmodo\s+(?:desenho|caneta)\b/, () => T('desenhar_tela'));
  rule(/\b(?:mostra\w*|exibe\w*|liga\w*)\s+(?:as\s+)?(?:teclas|cliques)\b/, () => T('mostrar_teclas', { acao: 'ligar' }));
  rule(/\b(?:esconde\w*|desliga\w*|para\w*)\s+(?:de\s+mostrar\s+)?(?:as\s+)?(?:teclas|cliques)\b/, () => T('mostrar_teclas', { acao: 'desligar' }));
  rule(/\b(?:faz|executa\w*|roda\w*)\s+(?:o\s+)?backup\b/, () => T('backup_agora'));
  rule(/\b(?:marca\w*|fiz|completei)\s+(?:o\s+)?habito\s+(?<q>.+)$/, (m, o) => T('habito', { nome: grp(m, o, 'q') }));
  rule(/\b(?:quanto tempo|quantas horas)\b.*\b(?:usei|fiquei)\b.*\b(?:hoje|semana)\b|\btempo de uso\b/, () => T('tempo_uso'));
};
