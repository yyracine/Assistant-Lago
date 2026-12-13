'use strict';
// Ferramentas da versão 1.9: boost, foco, perfis, desinstalador, notas, lembretes por data, erros do Windows e scripts.
const path = require('path'); const fs = require('fs');
const { askAny } = require('../aiorder'); const { fold, formatBytes } = require('../text'); const { ps } = require('../powershell');

module.exports = function extra(def, d, { S, N, obj }) {
  const cfg = () => d.settings.get(); const ctx = () => ({ settings: d.settings, gemini: d.gemini, ollama: d.ollama, cloud: d.cloud, emit: d.emit });

  // ---------- otimização
  def('boost', 'PC Boost: libera memória RAM na hora, fecha os programas da lista de boost e congela os que o usuário escolheu.', obj(), async () => {
    d.emit('task', { id: 'boost', label: 'Turbinando o PC…', state: 'run' }); const r = await d.boostRun(); d.emit('task', { id: 'boost', label: r.message, state: 'done' }); return r; });
  def('modo_foco', 'Liga ou desliga o Modo Foco: silencia as notificações do Windows, congela os programas escolhidos e conta o tempo da sessão.', obj({ acao: S('ligar ou desligar', { enum: ['ligar', 'desligar'] }), minutos: N('Duração em minutos (padrão 25)') }, ['acao']),
    async (a) => { if (a.acao === 'desligar') return d.focus.stop('manual'); const f = cfg().focus; return d.focus.start({ minutes: a.minutos || f.minutes, silence: f.silence !== false, suspend: f.suspend || [], close: f.close || [] }); });
  def('suspender_apps', 'Congela (suspende) ou retoma programas pesados sem fechá-los, para dar todo o poder do PC à tarefa principal.', obj({ acao: S('congelar ou retomar', { enum: ['congelar', 'retomar'] }), programas: { type: 'array', items: { type: 'string' }, description: 'Nomes dos programas (ex.: chrome, discord). Vazio = a lista de suspensão configurada.' } }, ['acao']),
    async (a) => d.suspendApps(a.acao === 'congelar', a.programas || []));
  def('perfil', 'Executa um perfil de ambiente (Modo Gravação, Modo Manutenção, Modo Jogo, Voltar ao normal ou um criado pelo usuário).', obj({ nome: S('Nome do perfil') }, ['nome']), async (a) => d.runProfileByName(a.nome),
    { confirmWhen: (a) => d.profileWarn(a.nome) });
  def('desinstalar_programa', 'Abre o desinstalador profundo do Assistant Lago já procurando o programa (nunca desinstala sozinho).', obj({ nome: S('Nome do programa') }), async (a) => { d.ui.goto('otimizar/desinstalar', true); d.ui.emit && d.ui.emit('prog:search', { q: a.nome || '' }); return { ok: true, message: a.nome ? `Abri o desinstalador procurando "${a.nome}". Escolha o programa e clique em Desinstalar (ele procura os restos depois).` : 'Abri o desinstalador.' }; });
  def('inicializacao', 'Mostra os programas que iniciam com o Windows (abre a tela de inicialização).', obj(), async () => {
    const l = await d.startupList().catch(() => []); d.ui.goto('otimizar/inicializacao', true); const on = l.filter((x) => x.enabled); return { ok: true, message: l.length ? `${on.length} programas iniciam com o Windows (de ${l.length}). Abri a lista para você desligar os que quiser.` : 'Abri a tela de inicialização.', data: l }; });
  def('drivers', 'Verifica drivers desatualizados e atualizações de driver do Windows Update (abre a tela de drivers).', obj(), async () => { d.ui.goto('otimizar/drivers', true); return { ok: true, message: 'Abri a tela de drivers. Clique em Procurar atualizações.' }; });
  def('painel_hardware', 'Mostra ou esconde o painel flutuante com uso de CPU, GPU, temperatura, memória e rede.', obj({ acao: S('mostrar ou esconder', { enum: ['mostrar', 'esconder'] }) }, ['acao']), (a) => d.widgetSet(a.acao === 'mostrar'));
  def('organizar_pasta', 'Organiza uma pasta (ex.: Downloads) em subpastas por tipo ou data, sempre mostrando a prévia antes. Abre a tela de organização.', obj({ pasta: S('downloads, documentos, imagens, videos ou area de trabalho') }), async (a) => { d.ui.goto('ferramentas/organizar', true); if (a.pasta && d.ui.emit) d.ui.emit('org:dir', a.pasta); return { ok: true, message: 'Abri o organizador. Escolha a pasta, confira a prévia e confirme — dá para desfazer.' }; });

  // ---------- IA local/nuvem para o Windows
  def('analisar_erros_windows', 'Lê os erros recentes do Windows (Visualizador de Eventos) e explica em português o que significam e o que fazer.', obj({ horas: N('Quantas horas para trás (padrão 24)') }), async (a) => {
    const h = Math.max(1, Math.min(168, a.horas || 24));
    const r = await ps(`Get-WinEvent -FilterHashtable @{LogName='System','Application'; Level=1,2; StartTime=(Get-Date).AddHours(-${h})} -MaxEvents 40 -ErrorAction SilentlyContinue | ForEach-Object { '[' + $_.TimeCreated.ToString('dd/MM HH:mm') + '] ' + $_.ProviderName + ' (id ' + $_.Id + '): ' + (($_.Message -split "\`n")[0]) } | Out-String`, { timeout: 40000 });
    const log = (r.stdout || '').trim(); if (!log) return { ok: true, message: `Não achei erros graves do Windows nas últimas ${h} horas. Tudo tranquilo!` };
    const ai = await askAny(ctx(), `Analyse ces erreurs Windows et explique en français, simplement et brièvement (6 phrases maximum) : lesquelles sont les plus importantes, ce qu'elles provoquent et quoi faire. N'invente rien qui ne soit pas dans le texte.\n\n${log.slice(0, 6000)}`, { preferLocal: true });
    return { ok: true, message: ai.ok ? ai.text : 'Achei erros recentes, mas preciso de uma IA para explicar. Cole uma chave (Groq, OpenRouter ou Gemini) ou instale uma IA local em Ajustes → IAs.\n' + log.split('\n').slice(0, 6).join('\n') }; });
  def('gerar_script', 'Cria um script .bat ou .ps1 a partir de uma descrição e salva em Documentos/Assistant Lago/Scripts. Nunca executa sozinho.', obj({ descricao: S('O que o script deve fazer'), tipo: S('bat ou ps1', { enum: ['bat', 'ps1'] }) }, ['descricao']), async (a) => {
    const tipo = a.tipo === 'ps1' ? 'ps1' : 'bat';
    const ai = await askAny(ctx(), `Escreva um script ${tipo === 'bat' ? 'em lote (.bat) do Windows' : 'PowerShell (.ps1)'} que faça: ${a.descricao}\nResponda SOMENTE com o código do script, sem markdown e sem explicação. Comece com um comentário de uma linha dizendo o que faz. Não use comandos destrutivos (formatar, apagar pastas do sistema).`, { preferLocal: true });
    if (!ai.ok) return { ok: false, message: 'Preciso de uma IA para escrever o script. Cole uma chave (Groq, OpenRouter ou Gemini) ou instale uma IA local em Ajustes → IAs.' };
    let code = String(ai.text || '').replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim(); if (!code) return { ok: false, message: 'A IA não devolveu nenhum código.' };
    const dir = path.join(d.getPath('documents'), 'Assistant Lago', 'Scripts'); fs.mkdirSync(dir, { recursive: true });
    const name = (fold(a.descricao).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'script') + '.' + tipo; const f = path.join(dir, name); fs.writeFileSync(f, tipo === 'bat' ? code.replace(/\r?\n/g, '\r\n') : '﻿' + code);
    d.showItem && d.showItem(f); return { ok: true, message: `Escrevi o script e salvei em ${f}. Leia antes de executar: eu nunca rodo scripts sozinho.`, data: { file: f } }; });

  // ---------- notas e lembretes
  def('anotar', 'Salva uma anotação de texto (aparece na barra de Notas).', obj({ texto: S('Texto da nota') }, ['texto']), (a) => { d.notes.add(a.texto); return { ok: true, message: 'Anotado.' }; });
  def('ler_notas', 'Lê as últimas anotações salvas.', obj(), () => { const n = d.notes.list().slice(0, 5); return { ok: true, message: n.length ? 'Suas últimas notas: ' + n.map((x) => x.title + (x.body && x.body.trim() !== x.title ? ': ' + x.body.replace(/\s+/g, ' ').slice(0, 120) : '')).join('; ') + '.' : 'Você não tem notas salvas.' }; });
  def('lembrete_em_data', 'Cria um lembrete para um dia e hora específicos, com aviso na tela (e som, se quiser). Pode repetir em dias da semana.', obj({ texto: S('O que lembrar'), data: S('Data AAAA-MM-DD (omita para repetir toda semana)'), hora: N('Hora 0-23'), minuto: N('Minuto'), dias_semana: { type: 'array', items: { type: 'number' }, description: 'Repetir nestes dias (0=domingo ... 6=sábado)' }, som: { type: 'boolean' } }, ['texto', 'hora']),
    (a) => { const time = `${String(a.hora).padStart(2, '0')}:${String(a.minuto || 0).padStart(2, '0')}`; const r = d.reminders.create({ text: a.texto, date: a.data, time, days: a.dias_semana, sound: a.som !== false }); if (!r.ok) return r; return { ok: true, message: `Pronto, ${d.reminders.describe(r.item)}.` }; });

  void formatBytes; void N;
};
