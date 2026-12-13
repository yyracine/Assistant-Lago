/* Assistant Lago FR — dictionnaire : interface du panneau (panel.html, panel.js, z19-*). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./fr-core.js'));
  else factory(root.ZeusFR);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (FR) {
  FR.add({
    // ---- accueil / chat
    'Olá! Eu sou o': 'Bonjour ! Je suis', 'e peça o que quiser': 'et demandez ce que vous voulez',
    '. Posso limpar o Windows, liberar RAM, abrir sites e programas, criar lembretes, controlar o PC e muito mais. Fale ou digite um comando.':
      '. Je peux nettoyer Windows, libérer de la RAM, ouvrir des sites et des programmes, créer des rappels, contrôler le PC et bien plus. Parlez ou tapez une commande.',
    'Digite um comando… (ex.: abre o youtube)': 'Tapez une commande… (ex. : ouvre youtube)',
    'Digite um comando…': 'Tapez une commande…', 'Enviar': 'Envoyer', 'Parar de falar': 'Arrêter de parler',
    'Ouvir agora': 'Écouter maintenant', 'Falar agora (sem dizer o nome)': 'Parler maintenant (sans dire le nom)',
    'Ouvir sempre (microfone ativo)': 'Toujours écouter (micro actif)', 'Perguntar': 'Demander', 'Pergunte': 'Demandez',
    'Ainda ninguém respondeu nesta sessão.': 'Personne n’a encore répondu dans cette session.',
    'Limpar histórico': 'Effacer l’historique', 'Histórico': 'Historique', 'Copiar': 'Copier', 'Copiado': 'Copié',
    // ---- onglets / navigation
    'Início': 'Accueil', 'Otimizar': 'Optimiser', 'Programas': 'Programmes', 'Internet': 'Internet', 'Arquivos': 'Fichiers',
    'Família': 'Famille', 'Modo fácil': 'Mode facile', 'Ajustes': 'Réglages', 'Notícias': 'Actualités', 'Clima': 'Météo',
    'Anotações': 'Notes', 'Lembretes': 'Rappels', 'Celular': 'Téléphone', 'Rotinas': 'Routines', 'Segurança': 'Sécurité',
    'Produtividade': 'Productivité', 'Manutenção': 'Maintenance', 'Podcasts': 'Podcasts', 'Músicas': 'Musiques',
    'Conversas': 'Conversations', 'Ferramentas': 'Outils', 'Vídeos': 'Vidéos', 'Jogos': 'Jeux', 'Player': 'Lecteur',
    'Painel': 'Panneau', 'Fechar': 'Fermer', 'Fechar painel': 'Fermer le panneau', 'Voltar': 'Retour', 'Avançar': 'Avancer',
    'Ir para uma aba… ou pergunte ao Assistant Lago (Enter)': 'Aller à un onglet… ou demandez à Assistant Lago (Entrée)',
    '↑↓ escolhe · Enter abre · Esc fecha · Ctrl+K abre de qualquer lugar · Alt+←/→ volta e avança · Ctrl+1…9 abas':
      '↑↓ choisit · Entrée ouvre · Esc ferme · Ctrl+K ouvre de partout · Alt+←/→ recule/avance · Ctrl+1…9 onglets',
    // ---- boutons / actions génériques
    'Salvar': 'Enregistrer', 'Salvar chave': 'Enregistrer la clé', 'Salvar nome': 'Enregistrer le nom',
    'Salvar comando': 'Enregistrer la commande', 'Salvar e ligar a voz': 'Enregistrer et activer la voix',
    'Cancelar': 'Annuler', 'Agora não': 'Pas maintenant', 'Sim': 'Oui', 'Não': 'Non', 'OK': 'OK', 'Pronto': 'Terminé',
    'Ativar': 'Activer', 'Ativar agora': 'Activer maintenant', 'Desativar': 'Désactiver', 'Instalar': 'Installer',
    'Instalar e ligar': 'Installer et activer', 'Instalar voz': 'Installer la voix', 'Testar': 'Tester',
    'Testar agora': 'Tester maintenant', 'Testar conexão': 'Tester la connexion', 'Testar tudo (real)': 'Tout tester (réel)',
    'Atualizar': 'Actualiser', 'Clique em atualizar.': 'Cliquez sur actualiser.', 'Listar modelos': 'Lister les modèles',
    'Adicionar programa': 'Ajouter un programme', 'Nova anotação…': 'Nouvelle note…', 'Anotação': 'Note',
    'Limpar selecionados': 'Nettoyer la sélection', 'Limpar Windows': 'Nettoyer Windows', 'Liberar RAM': 'Libérer la RAM',
    'Liberar RAM agora': 'Libérer la RAM maintenant', 'Resumo do dia': 'Résumé du jour', 'Como instalar': 'Comment installer',
    'Desconectar tudo': 'Tout déconnecter', 'Conectar Spotify': 'Connecter Spotify', 'Parear com código': 'Associer avec un code',
    'Parear por QR Code': 'Associer par QR Code', 'Código de pareamento': 'Code d’association', 'Enviar arquivo': 'Envoyer un fichier',
    'Espelhar tela': 'Miroir de l’écran', 'Abrir recepteur AirPlay': 'Ouvrir le récepteur AirPlay',
    'Abrir receptor AirPlay': 'Ouvrir le récepteur AirPlay', 'Copiar fotos da câmera': 'Copier les photos de l’appareil',
    'Cabo → sem fio': 'Câble → sans fil', 'Abrir pasta recebida': 'Ouvrir le dossier reçu', 'Abrir pasta de dados': 'Ouvir le dossier de données',
    'Escolher pasta ou unidade': 'Choisir un dossier ou un disque', 'Abrir o site do Groq': 'Ouvrir le site de Groq',
    'Pegar chave grátis': 'Obtenir une clé gratuite', 'Ouvir amostra da voz': 'Écouter un échantillon de la voix',
    'Baixar a voz selecionada': 'Télécharger la voix choisie', 'Procurar microfone': 'Rechercher un micro',
    'Instalar ferramentas (scrcpy/adb)': 'Installer les outils (scrcpy/adb)', 'Entrar no YouTube (navegador)': 'Ouvrir YouTube (navigateur)',
    'Black Friday': 'Black Friday', 'Criado por Xerife Tech': 'Créé par Xerife Tech', 'Assistente de voz para Windows': 'Assistant vocal pour Windows',
    'Velocidade da internet': 'Vitesse d’Internet', 'Próximas horas': 'Prochaines heures', 'Editar': 'Modifier', 'Apagar': 'Supprimer',
    'Adicionar': 'Ajouter', 'Remover': 'Retirer', 'Excluir': 'Supprimer', 'Renomear': 'Renommer', 'Mover': 'Déplacer',
    // ---- réglages : sections et libellés
    'Nome do assistente': 'Nom de l’assistant', 'Nome falado': 'Nom prononcé', 'Apelidos extras (separe por vírgula)': 'Surnoms supplémentaires (séparés par des virgules)',
    'Frases que ativam (separe por vírgula)': 'Phrases d’activation (séparées par des virgules)',
    'Gatilhos: “Oi / Opa / Fala / E aí / Ei + nome”, ou só “nome, faça isso”. Troque quando quiser.':
      'Déclencheurs : « Salut / Hé / Coucou / Bonjour + nom », ou juste « nom, fais ça ». Changez quand vous voulez.',
    'Sua cidade (clima)': 'Votre ville (météo)', 'Sua cidade (ex.: São Paulo)': 'Votre ville (ex. : Paris)',
    'Porto Alegre': 'Paris', 'Notícias no resumo do dia': 'Actualités dans le résumé du jour', 'Tema e cor': 'Thème et couleur',
    'Cor de destaque': 'Couleur d’accent', 'Tamanho do ícone': 'Taille de l’icône', 'Ícone flutuante': 'Icône flottante',
    'Arraste o ícone com o mouse para colocá-lo onde quiser.': 'Faites glisser l’icône avec la souris pour la placer où vous voulez.',
    'Ícone: 1 clique abre e fecha · 2 cliques fixam/soltam.': 'Icône : 1 clic ouvre et ferme · 2 clics fixent/détachent.',
    'Fixar o painel aberto (ou dois cliques no ícone do Assistant Lago)': 'Fixer le panneau ouvert (ou double-clic sur l’icône Assistant Lago)',
    'Fixam ou soltam. Atalhos no painel: Ctrl+K (paleta), Ctrl+1…9 (abas), Alt+←/→ (voltar/avançar), / (digitar).':
      'Fixent ou détachent. Raccourcis du panneau : Ctrl+K (palette), Ctrl+1…9 (onglets), Alt+←/→ (reculer/avancer), / (saisir).',
    'Painel fixado esmaece quando o mouse sai': 'Le panneau fixé s’estompe quand la souris sort',
    'Fixar / soltar o painel': 'Fixer / détacher le panneau', 'Janela completa (clique duplo no topo)': 'Fenêtre complète (double-clic en haut)',
    'Grudar nas bordas ao soltar': 'Coller aux bords au relâchement', 'Lembrar a última aba aberta': 'Mémoriser le dernier onglet',
    'Um clique': 'Un clic', 'Padrão': 'Par défaut', 'Média': 'Moyenne', 'Médio (recomendado)': 'Moyen (recommandé)',
    'Alta (voz baixa)': 'Élevée (voix faible)', 'Forte (ambiente muito barulhento)': 'Forte (environnement très bruyant)',
    'Sensibilidade do microfone': 'Sensibilité du micro', 'Microfone do Assistant Lago': 'Micro de Assistant Lago',
    'Microfone: ligado = você fala com o Assistant Lago por voz. Desligado = uso manual (digitando).':
      'Micro : activé = vous parlez à Assistant Lago à la voix. Désactivé = usage manuel (clavier).',
    'Desligar o microfone (só volta pelo atalho ou bandeja)': 'Couper le micro (retour par raccourci ou zone de notification)',
    'Supressor de ruído (ventilador, TV, teclado…)': 'Réduction de bruit (ventilateur, TV, clavier…)',
    'Saída de som do Assistant Lago': 'Sortie audio de Assistant Lago', 'Volume das respostas': 'Volume des réponses',
    'Velocidade da fala': 'Vitesse de la parole', 'Voz do Windows (se usada)': 'Voix de Windows (si utilisée)',
    'Voz e áudio': 'Voix et audio', 'Voz do Assistant Lago': 'Voix de Assistant Lago', 'Modos de voz': 'Modes de voix',
    'Voz neural online': 'Voix neuronale en ligne', 'Voz local (Piper)': 'Voix locale (Piper)', 'Voz do Gemini': 'Voix de Gemini',
    'Modelo de voz (TTS)': 'Modèle de voix (TTS)', 'Modelo de conversa': 'Modèle de conversation',
    'Modelo de transcrição': 'Modèle de transcription', 'Neural online (estilo Alexa) — grátis, a mais natural ✔':
      'Neuronale en ligne (style Alexa) — gratuite, la plus naturelle ✔',
    'Neural local (Piper) — offline, sem limite': 'Neuronale locale (Piper) — hors ligne, sans limite',
    'Automática (a mais natural)': 'Automatique (la plus naturelle)', 'Voz local offline (Piper) — reserva sem internet':
      'Voix locale hors ligne (Piper) — secours sans Internet',
    'Responder falando': 'Répondre en parlant', 'Modo silencioso (só texto, sem falar)': 'Mode silencieux (texte seul, sans parler)',
    'Avisar por voz': 'Prévenir par la voix', 'Sons de ativação': 'Sons d’activation', 'Falar só o essencial (texto completo fica na tela)':
      'Ne dire que l’essentiel (le texte complet reste à l’écran)', 'Conversa contínua (segundos)': 'Conversation continue (secondes)',
    'Ficar em repouso (só ouve "Assistant Lago, começar" e gasta quase nada)': 'Rester en veille (n’écoute que « Assistant Lago, commencer » et ne consomme presque rien)',
    'Em repouso agora': 'En veille maintenant', 'Frase para voltar (diga "Assistant Lago, …")': 'Phrase de retour (dites « Assistant Lago, … »)',
    'Frase para parar (diga "Assistant Lago, …")': 'Phrase d’arrêt (dites « Assistant Lago, … »)', 'Ao dizer a frase de parar': 'Quand la phrase d’arrêt est dite',
    'Captação: atalho e frases': 'Capture : raccourci et phrases', 'Atalho: ligar/desligar a captação': 'Raccourci : activer/désactiver la capture',
    'Atalho: ouvir agora': 'Raccourci : écouter maintenant', 'Como eu te ouço e entendo': 'Comment je vous écoute et vous comprends',
    'O Assistant Lago entende o que você fala pelo Whisper do Groq (grátis: cole a chave em Ajustes → IAs e chaves). O microfone começa desligado: ligue no botão 🎙️ Mic do topo.':
      'Assistant Lago comprend ce que vous dites grâce au Whisper de Groq (gratuit : collez la clé dans Réglages → IA et clés). Le micro démarre éteint : activez-le avec le bouton 🎙️ Micro en haut.',
    'O atalho de ligar/desligar a captação fica em "Atalho: ligar/desligar a captação", logo abaixo (ex.: Ctrl+Alt+M). Para o Assistant Lago ouvir a frase de voltar, o microfone precisa estar aberto — por isso o repouso; para parar totalmente, use "Desligar o microfone".':
      'Le raccourci d’activation de la capture se trouve dans « Raccourci : activer/désactiver la capture », juste en dessous (ex. : Ctrl+Alt+M). Pour que Assistant Lago entende la phrase de retour, le micro doit rester ouvert — d’où la veille ; pour tout arrêter, utilisez « Couper le micro ».',
    'Dica: com música alta no PC, use fone de ouvido ou aumente o volume da sua voz; o Assistant Lago diminui o player sozinho quando você fala.':
      'Astuce : avec de la musique forte sur le PC, utilisez un casque ou parlez plus fort ; Assistant Lago baisse le lecteur automatiquement quand vous parlez.',
    'A voz é opcional e grátis. Para eu entender o que você fala, uso o reconhecimento do': 'La voix est facultative et gratuite. Pour comprendre ce que vous dites, j’utilise la reconnaissance de',
    ', que dá uma chave gratuita. Leva 1 minuto:': ', qui donne une clé gratuite. Cela prend 1 minute :',
    'Link secreto do calendário (formato .ics) ou caminho do arquivo': 'Lien secret du calendrier (format .ics) ou chemin du fichier',
    'No Google Agenda: Configurações do calendário → "Endereço secreto no formato iCal".': 'Dans Google Agenda : Paramètres du calendrier → « Adresse secrète au format iCal ».',
    'Spotify — Client ID (crie um app em developer.spotify.com e use o redirect abaixo)': 'Spotify — Client ID (créez une app sur developer.spotify.com et utilisez la redirection ci-dessous)',
    'Token de acesso de longa duração': 'Jeton d’accès de longue durée', 'Cole o token': 'Collez le jeton',
    '· O controle total do Spotify exige conta Premium.': '· Le contrôle total de Spotify exige un compte Premium.',
    'Como o Assistant Lago escolhe a IA': 'Comment Assistant Lago choisit l’IA', 'IAs e chaves': 'IA et clés', 'IAs na nuvem (planos grátis)': 'IA dans le cloud (offres gratuites)',
    'IAs locais no seu PC (instalam e já ficam ligadas)': 'IA locales sur votre PC (s’installent et restent actives)',
    'Cole a chave do Groq (começa com gsk_…)': 'Collez la clé Groq (commence par gsk_…)', 'Cole aqui a chave (gsk_…)': 'Collez la clé ici (gsk_…)',
    'Cole a chave do OpenRouter (começa com sk-or-…)': 'Collez la clé OpenRouter (commence par sk-or-…)',
    'Cole a chave da API do Gemini': 'Collez la clé d’API Gemini', 'Testar tudo (real)': 'Tout tester (réel)',
    'As chaves ficam guardadas cifradas neste PC. No OpenRouter use modelos que terminam em :free.':
      'Les clés sont stockées chiffrées sur ce PC. Sur OpenRouter, utilisez des modèles terminés par :free.',
    'Se a escolhida falhar ou chegar no limite, tentar as outras': 'Si celle choisie échoue ou atteint sa limite, essayer les autres',
    'Revezar os modelos para a cota durar mais': 'Alterner les modèles pour faire durer le quota', 'Escolher modelos automaticamente': 'Choisir les modèles automatiquement',
    'Groq primeiro': 'Groq d’abord', 'OpenRouter primeiro': 'OpenRouter d’abord', 'OmniRoute primeiro': 'OmniRoute d’abord',
    'IA local primeiro (mais privado)': 'IA locale d’abord (plus privé)', 'Gemini (desativado nesta versão)': 'Gemini (désactivé dans cette version)',
    'Usar o OmniRoute no chat': 'Utiliser OmniRoute dans le chat', 'Combo ou modelo (clique em Listar)': 'Combo ou modèle (cliquez sur Lister)',
    '(várias IAs grátis num combo só, roda no seu PC)': '(plusieurs IA gratuites en un seul combo, tourne sur votre PC)',
    'Automático: OmniRoute → Groq → OpenRouter → IA local': 'Automatique : OmniRoute → Groq → OpenRouter → IA locale',
    'Automático (IA grátis; se faltar, IA local ou Wikipédia)': 'Automatique (IA gratuite ; sinon IA locale ou Wikipédia)',
    'Sem IA: só Wikipédia (e Google se não houver artigo)': 'Sans IA : uniquement Wikipédia (et Google s’il n’y a pas d’article)',
    'Só IA local (funciona sem internet)': 'IA locale uniquement (fonctionne sans Internet)',
    'Quem responde primeiro': 'Qui répond en premier', 'Sempre abrir a pesquisa no navegador': 'Toujours ouvrir la recherche dans le navigateur',
    'Quando eu pedir "me fala sobre…" / "pesquisa…"': 'Quand je demande « parle-moi de… » / « cherche… »',
    'Gemini acerta as buscas (músicas, canais, sites)': 'Gemini affine les recherches (musiques, chaînes, sites)',
    'Pesquisa e IA local (menos dependência do Gemini)': 'Recherche et IA locale (moins de dépendance à Gemini)',
    'Perguntas que precisam da internet ("me fala sobre…") usam o Gemini, o único com busca na web': 'Les questions qui exigent Internet (« parle-moi de… ») utilisent Gemini, le seul avec recherche web',
    'Os comandos comuns (abrir programas, limpar, volume, lembretes…) funcionam sem IA nenhuma. As IAs abaixo entram no chat para entender pedidos livres e responder perguntas — e aí o Assistant Lago executa de verdade (abre, liga, cria, procura). A escuta por voz usa a chave grátis do Groq.':
      'Les commandes courantes (ouvrir des programmes, nettoyer, volume, rappels…) fonctionnent sans aucune IA. Les IA ci-dessous entrent dans le chat pour comprendre les demandes libres et répondre aux questions — puis Assistant Lago exécute vraiment (ouvre, allume, crée, cherche). L’écoute vocale utilise la clé gratuite de Groq.',
    '"Pesquisa X no navegador/Google" sempre abre o navegador com as suas palavras exatas, sem IA no meio. As IAs locais ficam logo abaixo.':
      '« Cherche X dans le navigateur/Google » ouvre toujours le navigateur avec vos mots exacts, sans IA au milieu. Les IA locales sont juste en dessous.',
    'Tudo é feito pelo Assistant Lago: ele instala o Ollama (código aberto), baixa o modelo na pasta escolhida e liga. Roda no seu PC, sem cota e sem internet. A voz local do Piper continua em Ajustes → Voz.':
      'Tout est fait par Assistant Lago : il installe Ollama (open source), télécharge le modèle dans le dossier choisi et l’active. Ça tourne sur votre PC, sans quota et sans Internet. La voix locale Piper reste dans Réglages → Voix.',
    'Onde guardar o Ollama e os modelos': 'Où stocker Ollama et les modèles', 'Instalar também o programa Ollama nessa pasta (senão só os modelos vão para lá)':
      'Installer aussi le programme Ollama dans ce dossier (sinon seuls les modèles y vont)',
    'Padrão do Windows (unidade C:)': 'Par défaut de Windows (lecteur C:)', 'Outro modelo do Ollama (ex.: mistral:7b)': 'Autre modèle Ollama (ex. : mistral:7b)',
    'Backup das configurações': 'Sauvegarde des réglages', 'Abrir pasta de dados': 'Ouvrir le dossier de données',
    // ---- optimiser / nettoyage
    'Limpezas seguras (só esvaziam caches e temporários). Podem ser repetidas sempre.': 'Nettoyages sûrs (ils vident seulement les caches et les fichiers temporaires). Répétables à volonté.',
    'Limpeza agendada': 'Nettoyage programmé', 'Agendar limpeza': 'Programmer le nettoyage', 'Todo dia': 'Tous les jours',
    'Dias úteis': 'Jours ouvrés', 'Sábados': 'Samedis', 'Programas que abrem com o Windows': 'Programmes qui démarrent avec Windows',
    'Modo gamer': 'Mode gamer', 'Ativar sozinho ao abrir um jogo': 'Activer seul à l’ouverture d’un jeu', 'Ficar em silêncio no modo gamer': 'Rester silencieux en mode gamer',
    'Programas de jogos (um por linha, ex.: cod.exe)': 'Programmes de jeux (un par ligne, ex. : cod.exe)', 'Plano de energia alto desempenho': 'Plan d’alimentation hautes performances',
    'Fechar ao ativar (um por linha, ex.: onedrive.exe)': 'Fermer à l’activation (un par ligne, ex. : onedrive.exe)',
    'Memória RAM': 'Mémoire RAM', 'CPU acima de (%)': 'CPU au-dessus de (%)', 'RAM acima de (%)': 'RAM au-dessus de (%)',
    'GPU acima de (°C)': 'GPU au-dessus de (°C)', 'Disco livre abaixo de (GB)': 'Disque libre en dessous de (Go)',
    'Bateria do controle abaixo de (%)': 'Batterie de la manette en dessous de (%)',
    // ---- fichiers / appareils
    'Pasta compartilhada com o celular': 'Dossier partagé avec le téléphone', 'Pasta de arquivos recebidos': 'Dossier des fichiers reçus',
    'Ligue, escaneie o QR com a câmera do celular e envie fotos/vídeos ao PC (ou baixe arquivos do PC).':
      'Activez, scannez le QR avec la caméra du téléphone et envoyez photos/vidéos au PC (ou téléchargez des fichiers du PC).',
    'Espelhamento sem fio via AirPlay (precisa de um receptor, ex.: UxPlay, configurado em Ajustes). Fotos e vídeos: use a transferência por Wi‑Fi abaixo. A bateria do iPhone só aparece por USB com libimobiledevice.':
      'Miroir sans fil via AirPlay (nécessite un récepteur, ex. : UxPlay, configuré dans Réglages). Photos et vidéos : utilisez le transfert Wi‑Fi ci-dessous. La batterie de l’iPhone n’apparaît qu’en USB avec libimobiledevice.',
    'Transferência de arquivos por Wi‑Fi (iPhone e Android)': 'Transfert de fichiers par Wi‑Fi (iPhone et Android)',
    'Android — espelhar e conectar': 'Android — miroir et connexion', 'iPhone': 'iPhone',
    // ---- rappels / notes
    'Diga: “me lembra de tomar água em 10 minutos”, “timer de 5 minutos”, “alarme às 7 e meia”.':
      'Dites : « rappelle-moi de boire de l’eau dans 10 minutes », « minuteur de 5 minutes », « réveil à 7 h 30 ».',
    'Lembretes, timers e alarmes': 'Rappels, minuteurs et réveils', 'Anotações, lembretes, área de transferência e ferramentas (Ctrl+J)':
      'Notes, rappels, presse-papiers et outils (Ctrl+J)',
    // ---- commandes personnalisées
    'Comandos e rotinas personalizados': 'Commandes et routines personnalisées', 'Passos (um por linha). Exemplos:': 'Étapes (une par ligne). Exemples :',
    'Rotina': 'Routine', 'Atalhos de programas': 'Raccourcis de programmes', 'Caminho do .exe': 'Chemin du .exe',
    // ---- divers
    'Integrações': 'Intégrations', 'Confirmar desligar/reiniciar': 'Confirmer arrêt/redémarrage', 'Iniciar com o Windows': 'Démarrer avec Windows',
    'Abrir painel': 'Ouvrir le panneau', 'Definir': 'Définir', 'Escolher': 'Choisir', 'Selecionar': 'Sélectionner',
    'Carregando…': 'Chargement…', 'Carregando': 'Chargement', 'Atualizado às': 'Actualisé à', 'Concluído às': 'Terminé à',
    'Agora': 'Maintenant', 'Hoje': 'Aujourd’hui', 'Ontem': 'Hier', 'Amanhã': 'Demain', 'agora': 'à l’instant',
    'Nenhum resultado': 'Aucun résultat', 'Nenhum item': 'Aucun élément', 'Sim, desligar': 'Oui, éteindre',
  });
});
