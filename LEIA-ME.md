# Zeus — Assistente de voz para Windows  (v1.16.1)
Criado por **Xerife Tech** · https://www.youtube.com/@xerifetech

## Como gerar o .exe
1. Instale o Node.js LTS (https://nodejs.org).
2. Dê dois cliques em **build.bat**. Em `dist/` saem o instalador (Setup) e a versão portátil.
3. Para só testar sem gerar o .exe: **rodar.bat**.

## Primeiros passos
1. Abra o Zeus (olhinhos na tela). Encoste o mouse: o painel abre. Clique para fixar.
2. **Ajustes → Chave do Gemini**: cole sua chave (https://aistudio.google.com/apikey). Ela é guardada cifrada.
3. Escolha microfone e alto-falante em Ajustes. Se algum modelo do Gemini não funcionar, use **Listar modelos** e escolha outro.
4. Diga: "Oi Zeus, ..." / "Opa Zeus" / "Fala Zeus" / "E aí Zeus" / "Zeus, faça isso".
   Troque o nome quando quiser: "Zeus, muda seu nome para Atena" ou em Ajustes.

## Novidades da 1.16.1
- Além da faixa do rodapé, um quadro de anúncio (300x250) no **fim** das abas Info, Otimizar, Sistema, Programas, Internet e Manutenção. Ele só começa no **2º dia de uso**, aparece de vez em quando (no máximo 1 a cada 15 minutos, só quando a pessoa rola até o fim) e sai quando ela troca de aba. A faixa do rodapé continua igual.
- Nunca há anúncio no Início/chat, Modo fácil, Família, Segurança ("É golpe?"), Ajustes nem na tela de pagamento. Nada de janela que abre sozinha.
- Cada quadro tem "✕ Tirar anúncios", que abre a mesma oferta de R$ 7,99 (chave vitalícia, até 10 PCs). Com a chave, somem a faixa e todos os quadros.

## Novidades da 1.16.0
- O Zeus continua **totalmente grátis**. Agora mostra um anúncio discreto dos patrocinadores no rodapé do painel (nunca abre janelas sozinho; só abre a página se você clicar no anúncio).
- **Seja o patrocinador**: em "✕ Fechar anúncio", um Pix único de **R$ 7,99** tira todos os anúncios e dá uma **chave vitalícia** (XRF-…) que vale em até **10 computadores**. Não é versão Pro: o Zeus é o mesmo, só fica limpo. A chave fica em Ajustes; em outro PC use "Tenho uma chave".

## Novidades da 1.15.0
- Nova aba **Modo fácil**: tela simples com botões grandes e contatos do WhatsApp, "É golpe?" (analisa mensagem/link), acessibilidade (letra grande, alto contraste, ler o que copiar, ler a tela com OCR do Windows), 17 guias "Como fazer no Windows", explicar documento (foto de conta/boleto/receita) e rotinas de 1 clique (Bom dia, Hora de estudar, Modo jogo, Boa noite).
- Nova aba **Família**: remédios com "Já tomei" e aviso ao familiar pelo app grátis ntfy; controle dos pais (bloquear sites, horário de uso, limite diário, PIN); tradutor de 8 idiomas, também por voz.
- Backup rápido de fotos/documentos para pendrive, HD externo ou pasta do OneDrive.
- Atualizar todos os programas sozinho toda semana.
- Receber e mandar arquivos do celular pelo Wi-Fi com QR Code, sem cabo.
- Inglês e espanhol agora traduzem todas as abas e subabas.

## Novidades da 1.14.0
- Conversa por voz vem **desligada**. Ao ligar o microfone sem chave, abre um tutorial curto para colar a chave grátis do Groq (o Groq também passa a ouvir a voz).
- Saíram: Jogos retrô (com emuladores), SpotTube, Criador e Dev. Calculadora e QR Code foram para **Dia a dia**.
- Gemini desligado por enquanto (o cartão fica escondido em Ajustes). Novas IAs só para o chat: Groq, OpenRouter (modelos grátis novos), **OmniRoute** e IA local (Ollama), que agora também **executa ações** pedidas no chat.
- O chat manda para a IA só as ferramentas ligadas ao pedido: cabe no limite grátis e a ação acontece de verdade (ex.: "quanto de RAM estou usando").
- Nova aba **Internet**: testa e aplica o DNS mais rápido, ping e estabilidade, teste de velocidade.
- Nova aba **Programas**: catálogo com 156 programas (com ícones) e busca em todo o winget; instala em silêncio com a barra de progresso dentro do botão.
- Personalizar: 21 bonequinhos, robôs e IAs novos para o ícone; o ícone não corta mais nos cantos; imagem própria pode ficar inteira ou preencher.
- Drivers: textos mais simples. Avisos sem a sombra quadrada.
- Abrir com o Windows corrigido na versão portátil.

## Novidades da 1.13.1 (correção de travamentos)
- **Ícone/painel não ficam mais "presos" depois de mover**: o arrasto agora captura o ponteiro e termina com qualquer sinal de que o botão foi solto (mesmo fora da janela); se o Windows perder o evento, o Zeus solta sozinho em 2,5 s. Antes, um arrasto preso engolia os cliques seguintes ("clica e não abre").
- **Sempre por cima**: ícone, painel (inclusive em tela cheia) e avisos reafirmam o nível "acima de tudo" a cada poucos segundos e ao abrir.
- **Recuperação automática**: se a tela do painel travar, cair ou falhar ao carregar, o Zeus recarrega sozinho; o clique no ícone confere se o painel realmente está como o Zeus acha que está.

## Novidades da 1.13.0
- **Ferramentas na barra lateral**: Arquivos, Produtivo, Dia a dia, Criador, Texto, Dev, Segurança, Manutenção, Personalizar e Jogos retrô agora ficam direto na lateral, a um clique (sem o menu "Mais").
- **Ícone com microfone desligado**: continua de olhos abertos e elegante; só muda a cor do anel para âmbar e ganha uma bolinha de aviso.
- **Adormecer (opcional)**: em Ajustes → Avisos. Depois de X minutos sem uso o ícone dorme (olhos fechados, "z z Z" suave) e a tela pesada é descarregada da memória. Clique no ícone, atalho ou chamar pelo nome acorda e recarrega tudo. Não dorme com música tocando, painel aberto ou modo foco. Há também o botão "Adormecer agora".

## Novidades da 1.12.1
- **Botão de microfone no topo** do Zeus (🎙️ verde = ligado, 🔇 vermelho = desligado): desligue para usar só digitando e ligue quando quiser falar. Vale também pelo ícone da bandeja/atalho.
- **Avisos mais discretos**: o cartão de lembrete só aparece perto da hora (padrão 2 min antes, configurável) e, quando chega a hora, some sozinho depois de 30 s (também configurável; 0 = fica até dispensar).
- **Sons de aviso**: toque suave quando o cartão aparece, duplo no último minuto, tiques nos últimos 5 segundos e o alarme na hora. Dá para desligar em Ajustes → Avisos.

## Novidades da 1.12.0
- **Bloqueador de anúncios no SpotTube** (Ajustes → Avisos e janela → 🛡️): corta os pedidos de anúncio do player e, se algum escapar, silencia e tenta pular. Dá para desligar.
- **Aviso prévio com contagem regressiva**: lembretes, alarmes, timers e compromissos da agenda aparecem num cartão no canto de cima da tela (padrão: 10 min antes) e piscam cada vez mais rápido: calmo → atento (5 min) → âmbar (1 min) → vermelho rápido (10 s). Quando chega a hora, o cartão continua piscando até você dispensar. Configurável (minutos antes, ligar/desligar o pisca).

## Novidades da 1.11.0
- **Jogos retrô** (menu 🧩 Mais → 🕹️ Jogos retrô): biblioteca em grade com capas e barra lateral por plataforma (estilo console), sinopse e favoritos. Aponte a pasta dos jogos: capas (libretro-thumbnails) e sinopses (Wikipédia) vêm sozinhas e a biblioteca fica salva (não reprocessa ao abrir). “Executar” abre em tela cheia; Esc ou Ctrl+Alt+Shift+Q fecha.
- **Emuladores com 1 clique**: RetroArch + núcleos (NES, SNES, GB/GBC/GBA, N64, Mega Drive, Master System, Saturn, Dreamcast, PS1, PC Engine, Atari, Neo Geo/Arcade, DOS…), melonDS (DS), Azahar (3DS), Dolphin (GameCube/Wii), PPSSPP (PSP) e PCSX2 (PS2). Se um falhar: “Apontar programa…” e escolha o seu .exe/pasta.
- **Controle universal**: mapeie uma vez no RetroArch (vale para todos os núcleos), testador de controle, zona morta e teclas. Navegação da biblioteca pelo controle (direcional/A/X/LB/RB).
- **Voz**: “joga Super Mario World”, “fecha o jogo”, “abre jogos retrô”.
- Música sempre no SpotTube; “curte/favorita/salva essa música” curte; +1200 comandos locais (sem depender do Gemini); reconhecimento mais tolerante da palavra de ativação; cache de voz; ícone não cresce ao arrastar; redimensionamento mais seguro.

## Novidades da 1.10.0
- **Correções**: chaves de IA saneadas e rede do Chromium (mensagens de erro legíveis em vez de "Sem conexão"); dicas e avisos aparecem só 1–2 vezes; o painel não abre mais ao encostar o mouse — **clique abre, clique fecha, duplo clique fixa**.
- **Conversão de arquivos**: PDF→Word (texto editável ou fiel ao layout), PDF→imagens, imagens→PDF, imagem→PNG/JPG/WebP/ICO, vídeo/áudio (FFmpeg) e Office→PDF; atalhos no botão direito (“Enviar para”) e arrastar e soltar.
- **Ícones personalizados**: troque o polvo por ícones prontos, emoji, texto ou uma imagem sua; vale para orbe, bandeja e janela (.ico multi-tamanho).
- **Menu 🧩 Mais** com 9 áreas novas: Arquivos, Produtivo, Dia a dia, Criador, Texto, Dev, Segurança, Manutenção e Personalizar (tarefas, pomodoro, hábitos, cofre de senhas, calculadora, QR, buscas, backup, atalhos globais etc.).
- **Desempenho**: janelas em segundo plano com throttling, laços adaptativos, modo leve e menos consultas ao sistema.
- Atalhos globais usam Ctrl+Alt+Shift+letra (compatível com teclado ABNT2). Veja a tela Personalizar → Atalhos.

## Novidades da 1.9.0
- **Interface reorganizada**: o menu ficou **Início · SpotTube · Otimizar · Sistema · Celular · Rotinas · Info · Ajustes**. *Otimizar* é uma aba só, com submenu (Limpeza, Boost e foco, Inicialização, Desinstalar, Drivers). *Info* reúne Clima, Notícias e Cotações. *Ajustes* concentra tudo que é configuração, incluindo **IAs e chaves/API**, Voz e áudio, Integrações e Histórico. Os nomes antigos ("abre a aba IAs", "limpeza") continuam funcionando, e a **Ctrl+K** acha qualquer sub-aba. Acesso rápido por voz ou atalho continua para limpeza, boost etc.
- **Janela que se adapta**: arraste pelo topo para mover, pelas bordas/cantos para redimensionar, clique duplo no topo alterna tela cheia. O conteúdo se reorganiza sozinho conforme a largura e a janela cresce quando a aba pede mais espaço (SpotTube, Otimizar) — dá para desligar em Ajustes → Geral.
- **Barra lateral de ferramentas** (botão 🧰 ou **Ctrl+J**; **Ctrl+Alt+J** abre de qualquer lugar): **Notas** que salvam sozinhas em arquivo (com cópia de segurança), **Lembretes** com dia/hora, repetição por dia da semana, aviso na tela e som liga/desliga, **Área de transferência** (histórico, fixados, limpar link/afiliado) e **Ferramentas** (captura de tela com setas/texto/tarja, gravação de tela, conversor de moedas, bloco temporário, terminal, organizar e renomear pasta com prévia e desfazer).
- **Aviso na tela**: lembretes, alarmes, timers e o fim do Modo Foco aparecem como cartões por cima de tudo, com ✓ Feito, Adiar e Dispensar (posição e som nos Ajustes).
- **Desinstalador absoluto** (Otimizar → Desinstalar): roda o desinstalador do programa e depois procura pastas, arquivos, chaves do registro, serviços e tarefas que sobraram (inclusive em AppData). Você vê a lista, os itens de certeza vêm marcados e os do fabricante desmarcados; o registro apagado é copiado para uma pasta de backup.
- **PC Boost** (Ctrl+Alt+B ou "faz um boost"): libera RAM, fecha a sua lista de programas inúteis e pode congelar apps pesados (pausa sem fechar). **Modo Foco**: silencia as notificações do Windows e devolve tudo no fim, mesmo se o Zeus fechar. **Inicialização**: liga/desliga o que abre com o Windows. **Limpeza focada** em caches de editores de vídeo/imagem e fatiadores 3D (nunca projetos, só com o programa fechado). **Drivers**: procura drivers antigos e atualizações do Windows Update, com páginas oficiais NVIDIA/AMD/Intel, e avisa de dispositivo novo.
- **Perfis de ambiente** (Rotinas): "Modo Gravação", "Modo Manutenção", "Modo Jogo" e "Voltar ao normal" em um clique ou por voz; edite os passos como quiser.
- **Painel flutuante de hardware** (Otimizar → Boost e foco): CPU, GPU, temperaturas, RAM e rede em neon, sempre por cima, arrastável, compacto, com transparência (role o mouse sobre ele).
- **SpotTube** (antigo Player, com ícone do YouTube): visual estilo Spotify grátis em cima do YouTube — Início com recentes e prateleiras, busca, biblioteca, **playlists** (criar, renomear, reordenar, importar do YouTube), músicas curtidas, capas, fila, aleatório e repetir. O player antigo e o Spotify continuam em "Player clássico".
- **IA e comandos novos**: "cria um script .bat…", "analisa os erros do Windows", "organiza meus downloads", "toca minha playlist X", "curte essa música", "congela o chrome", "modo foco por 45 minutos".
- Para quem programa: os testes novos estão em `tests/unit19.js`; rode `node tests/run-all.js`.

## Novidades da 1.8.0
- **IAs de texto de verdade**: Groq, OpenRouter e Ollama (no seu PC) entram como cérebro do Zeus. O Gemini fica de reserva e para o que só ele faz: escuta, voz e pesquisa na web. Em **IAs** cole as chaves (botão 🔑 abre a página para gerar), escolha o modelo e clique em Testar. O modo **Automático** usa Groq → OpenRouter → IA local → Gemini; se uma falhar ou chegar no limite, passa para a próxima.
- **Ollama com pasta à sua escolha**: escolha a pasta ou unidade (ex.: D:\IA) para os modelos e, se quiser, para o próprio Ollama. O botão "Instalar e ligar" baixa, instala, aponta a pasta, liga e baixa o modelo. O Zeus detecta a placa NVIDIA e marca o modelo sugerido (12 GB → Qwen 3.5 9B). A lista traz os melhores gratuitos com tamanho e licença.
- **Janela mais esperta**: *dois cliques no ícone fixam ou soltam* o painel (o ícone mostra 📌); um clique abre/foca. O painel fixado esmaece quando o mouse sai. Atalhos no painel: **Ctrl+K** (paleta: ir para uma aba ou perguntar ao Zeus), **Ctrl+1…9/0** (abas), **Ctrl+Tab**, **Alt+←/→** e botões voltar/avançar do mouse (histórico), **/** (digitar). Lembra a última aba aberta. Item "Fixar / soltar o painel" na bandeja.
- Observação: o modo "Automático" agora economiza o Gemini. Para o comportamento antigo escolha "Gemini primeiro".

## Exemplos de comandos
- "Oi Zeus, limpa o Windows" · "libera a memória RAM" · "limpa o cache de DNS" · "reseta a rede"
- "abre o youtube" · "abre o facebook" · "pesquisa no google receita de bolo" · "coloca Evidências"
- "desliga o computador em 30 minutos" · "volume 40" · "brilho 70" · "tira um print"
- "me lembra de tomar água em 10 minutos" · "timer de 5 minutos" · "alarme às 7 e meia" · "anota comprar pão"
- "modo gamer" · "como está o computador" · "bateria do controle" · "resumo do dia"
- Comandos próprios (Rotinas): crie "modo live" com vários passos.

## Atalhos
Ctrl+Alt+Z: falar sem dizer o nome · Ctrl+Alt+M: modo privacidade (desliga o microfone) · Ctrl+Alt+B: PC Boost · Ctrl+Alt+J: barra lateral (notas e ferramentas).

## Observações
- Ações de risco (desligar, reiniciar) pedem confirmação por padrão.
- Limpezas só esvaziam caches/temporários; não apagam senhas nem cookies. DNS/rede pedem permissão de administrador.
- Celular: precisa de adb/scrcpy (botão "Baixar ferramentas"). Transferência por Wi‑Fi: o Windows pode pedir liberação no firewall.
- O Zeus nunca abre seu canal ao fechar; o link do crédito só abre se você clicar.
- Spotify é opcional (Ajustes → Spotify, informe o Client ID). YouTube funciona sem conta.

## Se ele não te escutar (v1.6.0)
1. **Ajustes → Voz e áudio → Testar microfone (4 s)**: fale algo. Mostra se o som chega e o que o Gemini entendeu.
2. **Ajustes → Gemini → Testar tudo (real)**: testa chave, conversa, voz e transcrição de verdade. **Escolher modelos automaticamente** acha os modelos da sua chave (inclusive a gratuita do AI Studio).
3. Na tela **Início**, a faixa abaixo de "Diga Oi Zeus" mostra o volume do microfone e o que foi ouvido (mesmo sem dizer o nome).
4. Confira também Windows → Configurações → Privacidade → Microfone (permitir apps de área de trabalho).

## Novidades da v1.1.x
- Corrigido: transcrição voltava vazia com modelos Gemini "pensantes" e os avisos de erro não apareciam.
- Painel em 16:9 com menu lateral; modelos do Gemini com ajuste automático; testes reais de microfone e Gemini.
- v1.1.1: se o modelo do Gemini der erro (ex.: "instável" / 503), o Zeus testa outros modelos da sua chave e usa o primeiro que responde; mostra o motivo real do erro.
- v1.1.2: transcrição usa o modelo rápido gemini-2.5-flash-lite (cota maior na chave grátis); modelos que travam/estouram a cota são pulados por 1 minuto; ao gerar o .exe a pasta dist apaga as versões antigas.
- v1.2.0: economia de cota do Gemini: voz do Windows por padrão (a voz do Gemini gasta muita cota), falas longas ignoradas fora da conversa, uma palavra solta não vira chamada, limite diário/por minuto respeitado com contagem regressiva e contador "Gemini hoje" na tela Início. Resposta mais rápida (fim de fala em 0,6 s).
- v1.3.0: supressor de ruído próprio (Ajustes → Voz e áudio: Desligado/Fraco/Médio/Forte; Médio corta ~15 dB de ruído de fundo); rodapé mostra só a versão.
- v1.4.0: **reconhecimento de voz local (Whisper / whisper.cpp)**: Ajustes → Reconhecimento de voz local → Instalar. Baixa uma vez (programa do GitHub + modelo do Hugging Face) e depois transcreve sem internet, sem limite e sem gastar o Gemini. Modelos: Rápido, Equilibrado (recomendado), Preciso (turbo, melhor com placa NVIDIA; escolha "Placa NVIDIA" e "Reinstalar programa"). Se o local falhar, o Zeus usa o Gemini como plano B. O Gemini passa a só entender buscas: corrige nomes de músicas/canais/sites e abre o resultado exato (YouTube música/vídeo/canal, Google, lojas, sites). Comando novo: "abre o canal do …".
- v1.5.0: **voz natural local (Piper)** no lugar da voz robótica do Windows: Ajustes → Voz e áudio → Instalar voz (~85 MB, uma vez; depois offline, grátis e sem limite). Vozes: Faber (recomendada), Cadu, Jeff, Edresson. Também: velocidade da fala, escolha da voz do Windows, 19 vozes do Gemini, botão "Ouvir amostra", correção de pronúncia (YouTube, Google, Wi‑Fi, RAM…) e cache de respostas repetidas. Ordem de fallback: Gemini → Piper → Windows.

- v1.6.0 (grande atualização):
  - **Whisper removido.** Agora o Gemini transcreve, com **rodízio automático entre todos os modelos grátis da sua chave** (os que geram texto; o Zeus ignora embeddings, imagens e áudio). Cada modelo tem a própria cota: quando um limita, o próximo assume, e o "revezamento" distribui as chamadas para nenhuma cota acabar cedo. Veja o uso por modelo em Ajustes → "Como eu te ouço e entendo".
  - **Voz neural online estilo Alexa** (Microsoft Francisca/Thalita/Antônio + 5 vozes multilíngues), grátis e sem chave. Cadeia de reserva: Neural online → Piper (offline) → Windows. Com Gemini como principal: Gemini → online → Piper → Windows. Serviço não oficial: se a Microsoft mudar algo, o Zeus avisa e usa o Piper.
  - **Player x navegador:** "toca X **no player**" toca dentro do Zeus; "toca X **no navegador**/no YouTube" abre o navegador; "pesquisa X no navegador" abre o Google. "Pesquisa X" responde falando (Gemini com busca na web; sem cota, usa a Wikipédia).
  - **Abas novas:** Clima (agora, 24 h, semana), Notícias (por assunto) e Cotações (dólar, euro, bitcoin... com conversor). Sem chave e sem gastar cota. Comandos: "como está o tempo em Curitiba", "previsão da semana", "notícias de tecnologia", "quanto está o dólar".
  - **Utilidades por voz:** calculadora ("quanto é 15% de 200"), conversões ("converte 10 km para milhas", "100 dólares em reais"), tradução ("como se diz obrigado em inglês"), listas ("adiciona leite na lista de compras"), notas, buscar arquivo ("procura o arquivo contrato"), abrir pastas, agenda (.ics/Google Agenda), casa inteligente (Home Assistant: "apaga a luz da sala"), "o que está na minha tela", teclas de mídia ("pausa o youtube"), modo silencioso.
  - **Outros:** fala só o essencial (texto completo no painel), silêncio automático no modo gamer, 8 cores de tema, backup/restauração das configurações, resumo do dia com clima, agenda, cotação e manchetes.
- v1.6.1: menu lateral compacto (todas as abas, inclusive Ajustes, aparecem na janela pequena); a voz do Gemini não fala mais a instrução "diga em português…" no começo; **medidor de velocidade da internet** (Sistema → Velocidade da internet, ou diga "testa a velocidade da internet"): download, upload e ping; **"tim" curto ao terminar de falar** (desligável em voice.endChime).

## v1.6.2 — mais rápido e sem "vídeo indisponível"
- **Player:** antes de tocar, o Zeus confere quais vídeos permitem ser reproduzidos dentro dele e só coloca esses na fila. Se algum falhar mesmo assim, pula na hora para o próximo; se a fila acabar, procura outras versões (áudio, letra, clipe) sozinho. Não abre mais o YouTube no navegador por conta própria (só se você pedir "no navegador").
- **Ativação pelo nome:** o Zeus agora considera que você terminou de falar em ~0,4 s (antes 0,6 s) e volta a ouvir 0,2 s depois de falar (antes 0,45 s). Também aceita pequenos erros de transcrição no nome ("Zeuz", "Zeu").
- **Resposta:** transcrição com prompt menor e limite de 7 s no primeiro modelo (se demorar, já tenta outro); o rodízio evita modelos lentos; a lista de modelos é atualizada em segundo plano; o refinamento da busca tem prazo de 1,6 s; frases curtas ("Pronto", "Feito"...) ficam em cache de voz desde a abertura.

## v1.6.3 — tudo dentro do Zeus
- Músicas **e vídeos** tocam no player do Zeus por padrão (quem tinha "Navegador" foi migrado para "Player"; dá para mudar em Ajustes). Ao pedir um vídeo, o painel abre na aba Player.
- Perguntas ("me fala sobre montanhas", "quem foi…", "o que é…", "como funciona…") são respondidas por voz e aparecem no painel, sem abrir o navegador. "Pesquisa X no YouTube" toca no player; na Wikipedia, responde falando.
- O navegador só abre quando você pedir: "no navegador", "no Google", "abre o site…", "toca no navegador", lojas e mapas.
- O Gemini recebeu a mesma regra (instruções e descrição das ferramentas).

## v1.6.4 — microfone e menos dependência da IA
- **Microfone:** novo botão "Procurar microfone" (Ajustes → Voz e áudio): testa cada microfone e mostra qual está mandando som, com botão "Usar". O teste agora também compara o sinal antes e depois do supressor de ruído; se o supressor estiver anulando o som, ele é desligado sozinho. O supressor passou a se proteger contra falhas.
- **Pesquisa (Ajustes → "Pesquisa e IA local"):** Automático (Gemini; se faltar cota, IA local/Wikipédia), Sem IA (só Wikipédia; sem artigo, abre o Google) ou Sempre no navegador. A Wikipédia agora escolhe o artigo cujo título bate com o nome pesquisado.
- "Pesquisa X no navegador/Google" usa exatamente as suas palavras: a IA não reescreve mais essa busca.
- **IA local opcional (Ollama, código aberto):** responde sem cota e sem internet quando o Gemini falha ou quando não há chave.

## v1.7.0 — IA local integrada, captação por frases, mais responsivo
- **Nova aba "IA local":** escolha um modelo e clique em "Instalar e ligar". O Zeus instala o Ollama (código aberto) se faltar, baixa o modelo, liga e já deixa em modo automático. Catálogo com modelos de 0,8 a 4,9 GB, mais um campo para qualquer outro modelo do Ollama.
- **Alternância em tempo real Gemini ⇄ IA local** (aba IA local → "Quem responde"): Automático (Gemini; sem cota/chave/internet, assume a local), IA local primeiro, só Gemini ou só local. A aba mostra quem respondeu por último.
- **"Zeus" + pedido numa fala só:** se você diz só o nome e faz uma pausa curta, o Zeus espera um pouco mais (0,8 s) e junta com o pedido. Falas normais fecham mais rápido (0,4 s).
- **Captação (Ajustes):** atalho de ligar/desligar (padrão Ctrl+Alt+M) e frases configuráveis: "Zeus, descansar" (parar) e "Zeus, começar" (voltar). Ao parar, escolha entre ficar em repouso (ouve só frases curtas, quase sem custo) ou desligar o microfone (volta só pelo atalho/bandeja).
