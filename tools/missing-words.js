'use strict';
// Liste les libellés d'un seul mot encore en portugais (ceux que l'extracteur ignorait).
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FR = require(path.join(ROOT, 'renderer/fr-core.js'));
for (const f of ['ui', 'ui2', 'x', 'msg', 'srcx', 'fr2', 'words', 'words2', 'words3']) { try { require(path.join(ROOT, 'renderer/fr-dict-' + f + '.js')); } catch {} }
const files = [];
function walk(p) { const st = fs.statSync(p); if (st.isDirectory()) { if (/node_modules|[.]git|vendor|tools|dist/.test(path.basename(p))) return; for (const e of fs.readdirSync(p)) walk(path.join(p, e)); } else if (/[.](js|html)$/.test(p) && !/fr-dict|fr-core|tests/.test(p)) files.push(p); }
['main.js', 'preload.js', 'renderer', 'src'].forEach((r) => { const p = path.join(ROOT, r); if (fs.existsSync(p)) walk(p); });

const PTWORDS = new Set(`acima abaixo acessar acao ação acoes ações adicionar aguardando aguarde ajustar ajuste ajustes alerta alertas aluno analisar analise análise anota anotacao anotação anotacoes anotacoes anual apagar aparecer aparencia aparência aplicar apos após arquivo arquivos armazenamento assinatura atalho atalhos ativar ativo ativos atual atualizar audio áudio autenticacao autenticação auto automatico automático avançado avancado aviso avisos baixar baixando bateria bem buscar buscando cada cadeado cadastrar cadastro camera câmera campo captura carregando carregar caso celular chamada chave chaves cidades ciencia ciência claro clique clicar codigo código colar comando comandos como compra compras comum conectar conexao conexão confianca confiança confirmar configuracao configuração configuracoes configurações congelar consultar contagem contas contatos conteudo conteúdo continuar controle copiar copiando criar cozinha dados data dataehora deletar denunciar desativar desconectar descrever desenho desenhar desktop destino detalhes devagar digite digital disponivel disponível dizer documento documentos download duracao duração editar email energia enviar equipamento equipamentos erros escola escolha escolher escrever escuta espera esperando esquecer estacao estação estilo exibir explorar exportar favoritos fechar fechando ferramenta ferramentas figura filtro filtros fonte formato forca força forte fotos fundo funcoes funções gadget ganhos gastos geral grafico gráfico gravar gravando grupo grupos guardar guardados hora horario horário horas hoje icone ícone iconess imagem imagens imprimir impressora inativo iniciar inicio início instalar instalacao instalação instante internet idioma itens janela janelas jogando jogos leitura lembrar lembrete lembretes ler lendo liberar lido limpar limpando limite limpeza listar lista listas livre livros local lupa mac maio maquina máquina marcar marcas medir memoria memória mensagem mensagens menu mes mês microfone mudo musica música musicas músicas navegador necessario necessário ninguem ninguém nivel nível noite nome nomes notas notificacao notificação notificacoes notificações nova novas novo novos numeros números objeto olhar opcao opção opcoes opções opcional ordenar organizar ouvir ouvindo painel palavra palavras partida pasta pastas pedido perguntar permissao permissão pesquisa pesquisar pesquisa pilha placa plano poderar portugues português preco preço previsao previsão privacidade problemas procurando procurar programado programa programas pronuncia pronúncia quando quantidade questao questão rapido rápido reabrir recebidos recente recentes receita recuperar redefinir reduzir regiao região registro relatorio relatório remover renomear reparar repetir resposta respostas restaurar resumo resultado retornar rodando rotina rotinas saida saída salvar salvando saudacao saudação segredo seguranca segurança selecionar sem senha senhas servico serviço similar sistema sistemas sobre som sugestao sugestão sugestoes sugestões suporte tamanho tarefa tarefas teclado tempo tempos testar texto textos timeros tipografia tiro titulo título tocar todos toque total trabalho traduzir traducao tradução trocar tudo ultima última unico único usar usuario usuário usuarios usuários util útil validar valor valores velocidade verificar versao versão video vídeo videos vídeos vinculo vínculo visivel visível volume voltar wifi`.split(/\s+/));
const seen = new Map();
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  let list = [];
  if (f.endsWith('.html')) { for (const m of src.matchAll(/>([^<>]+)</g)) list.push(m[1]); for (const m of src.matchAll(/(?:placeholder|title|aria-label|alt|value)="([^"]*)"/g)) list.push(m[1]); }
  else for (const m of src.matchAll(/'([^'\\\n]{3,40})'|"([^"\\\n]{3,40})"/g)) list.push(m[1] || m[2] || '');
  for (const raw of list) {
    const t = String(raw).replace(/\s+/g, ' ').trim();
    if (!/^[A-Za-zÀ-ÿ]{3,30}$/.test(t)) continue;          // un seul mot
    const w = t.toLowerCase();
    if (!PTWORDS.has(w)) continue;
    if (FR.translate(t) !== t) continue;                   // déjà traduit
    if (!seen.has(w)) seen.set(w, new Set());
    seen.get(w).add(t);
  }
}
const words = [...seen.keys()].sort();
console.log('mots restants :', words.length);
console.log(words.map((w) => [...seen.get(w)].join('/')).join('\n'));
