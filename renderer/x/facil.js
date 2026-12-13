'use strict';
// Assistant Lago 1.15 — Modo fácil: tela simples, detector de golpe, acessibilidade, guias do Windows, explicar documento, rotinas de 1 clique.
(function () {
  'use strict'; const K = window.__x; if (!K) return; const { h, toast, api } = K;
  let ST = { contatos: [], letraGrande: false, altoContraste: false, lerCopia: false };
  const aplica = () => { document.body.classList.toggle('fz-big', !!ST.letraGrande); document.body.classList.toggle('fz-contrast', !!ST.altoContraste); };
  const carrega = async () => { const r = await K.call('facil:get'); if (r.ok && r.facil) { ST = { ...ST, ...r.facil }; aplica(); } return ST; };
  const salva = async (patch) => { Object.assign(ST, patch); aplica(); const r = await K.call('facil:set', { patch }); if (r.ok && r.facil) ST = { ...ST, ...r.facil }; syncChecks(); return r; };
  const checks = {}; const syncChecks = () => { for (const k in checks) checks[k].input.checked = !!ST[k]; };
  carrega(); K.whenReady(carrega);
  const falar = (t) => K.call('facil:falar', { texto: t });

  // ============ 1. Tela simples
  function buildSimples(pane) {
    const grade = h('div', { class: 'fz-grid' });
    const gb = (emoji, texto, fn) => { const b = h('button', { class: 'fz-big-btn', onclick: async () => { try { await fn(); } catch (e) { toast(String(e.message || e), 'erro'); } } }, h('span', { class: 'fz-emo', text: emoji }), h('span', { class: 'fz-txt', text: texto })); return b; };
    const abrir = (o) => async () => { const r = await K.call('facil:abrir', o); if (!r.ok) toast(r.message || 'Não consegui abrir.', 'erro'); };
    const contatosBox = h('div', { class: 'fz-grid' });
    const msg = K.msg();
    const desenha = () => {
      grade.replaceChildren(
        gb('💬', 'Abrir WhatsApp', abrir({ site: 'https://web.whatsapp.com' })),
        gb('▶️', 'Abrir YouTube', abrir({ site: 'https://www.youtube.com' })),
        gb('⛅', 'Ver o tempo', async () => { const r = await api.invoke('tools:run', { name: 'clima', args: { quando: 'agora' } }); if (r && r.message) toast(r.message); }),
        gb('🔠', ST.letraGrande ? 'Letra normal' : 'Aumentar a letra', async () => { await salva({ letraGrande: !ST.letraGrande }); desenha(); }),
      );
      contatosBox.replaceChildren(...(ST.contatos || []).map((c) => gb('📞', 'Falar com ' + c.nome, abrir({ contato: c.numero }))));
      if (!(ST.contatos || []).length) contatosBox.append(h('div', { class: 'sub', text: 'Nenhum contato ainda. Cadastre embaixo.' }));
    };
    const nome = K.input('Nome (ex.: Maria)', { w: '200px' }), num = K.input('Número com DDD (ex.: 11 91234-5678)', { w: '260px' });
    const lista = h('div', { class: 'list' });
    const desenhaLista = () => { lista.replaceChildren(...(ST.contatos || []).map((c, i) => h('div', { class: 'li' }, h('span', { class: 'g', text: c.nome + ' — ' + c.numero }), h('button', { class: 'ghost', text: '✕', title: 'Remover', onclick: async () => { if (!K.ask(`Remover ${c.nome} da lista?`)) return; const n = ST.contatos.filter((_, j) => j !== i); const r = await K.call('facil:contatos', { contatos: n }); if (r.ok) { ST.contatos = r.contatos; desenha(); desenhaLista(); } } })))); };
    pane.append(
      K.card('O que você quer fazer?', grade),
      K.card('Falar com alguém no WhatsApp', contatosBox, K.sub('O botão abre a conversa no WhatsApp (link oficial wa.me).')),
      K.card('Cadastrar contato favorito', K.row(nome, num, K.btn('➕ Adicionar', async () => {
        const n = nome.value.trim(), d = num.value.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
        if (!n) return msg.say('Escreva o nome.', false); if (!/^\d{10,11}$/.test(d)) return msg.say('O número precisa ter DDD + número (10 ou 11 números).', false);
        const r = await K.call('facil:contatos', { contatos: [...(ST.contatos || []).filter((c) => c.numero !== d), { nome: n, numero: d }] });
        if (r.ok) { ST.contatos = r.contatos; nome.value = num.value = ''; msg.say('Contato salvo.', true); desenha(); desenhaLista(); } else msg.say(r.message, false);
      })), msg, lista),
    );
    carrega().then(() => { desenha(); desenhaLista(); });
  }

  // ============ 2. É golpe?
  function buildGolpe(pane) {
    const t = K.area('Cole aqui a mensagem, o e-mail ou o link que você recebeu…', 7);
    const res = h('div'); const msg = K.msg(); let ultimo = '';
    const mostra = (r) => {
      const cor = { seguro: 'ok', atencao: 'warn', golpe: 'bad' }[r.nivel], ico = { seguro: '✅', atencao: '⚠️', golpe: '🚨' }[r.nivel];
      res.replaceChildren(h('div', { class: 'fz-veredito fz-' + cor }, h('span', { class: 'fz-emo', text: ico }), h('b', { text: r.titulo })),
        K.card('Por quê?', h('ul', { class: 'fz-ul' }, ...r.motivos.map((m) => h('li', { text: m })))),
        K.card('O que fazer', h('ul', { class: 'fz-ul' }, ...r.dicas.map((m) => h('li', { text: m })))),
        r.links.length ? K.card('Links encontrados (não foram abertos)', h('ul', { class: 'fz-ul' }, ...r.links.map((l) => h('li', { text: l })))) : null,
        h('div', { class: 'row' }, K.btn('🔊 Ler o resultado', () => falar(r.titulo + '. ' + r.motivos.join(' ') + ' ' + r.dicas.slice(0, 3).join(' '))), K.btn('🤖 Pedir segunda opinião da IA', async (b) => { const ia = h('div', { class: 'sub', text: 'Perguntando…' }); res.append(ia); const a = await K.call('facil:golpeIA', { texto: ultimo }); ia.replaceWith(a.ok ? K.card('Segunda opinião da IA', h('div', { class: 'fz-ia', text: a.texto }), K.row(K.btn('🔊 Ouvir', () => falar(a.texto)))) : h('div', { class: 'sub', style: 'color:var(--bad)', text: a.message || 'A IA não respondeu.' })); })));
    };
    pane.append(K.card('Será que é golpe?', t, K.row(K.btn('🔎 Verificar', async () => { const v = t.value.trim(); if (!v) return msg.say('Cole um texto primeiro.', false); msg.say(''); ultimo = v; const r = await K.call('facil:golpe', { texto: v }); if (!r.ok) return msg.say(r.message, false); mostra(r); }), h('button', { text: '📋 Colar', title: 'Cola o que você copiou', onclick: async () => { try { t.value = await navigator.clipboard.readText(); } catch { t.focus(); toast('Aperte Ctrl+V na caixa para colar.'); } } }), K.btn('🧹 Limpar', () => { t.value = ''; res.replaceChildren(); }), msg), K.sub('Eu só leio o texto. Não abro nenhum link. A análise é feita aqui no seu computador.')), res);
  }

  // ============ 3. Acessibilidade
  function buildAcess(pane) {
    const msg = K.msg(); const tela = h('div');
    const mk = (k, label) => { const c = K.check(label, ST[k], (v) => salva({ [k]: v })); checks[k] = c; return c; };
    pane.append(
      K.card('Deixar mais fácil de ver', mk('letraGrande', 'Letra grande (aumenta tudo no painel)'), mk('altoContraste', 'Alto contraste (fundo preto, letras brancas e amarelas)')),
      K.card('Ouvir textos', mk('lerCopia', 'Ler em voz alta tudo que eu copiar (Ctrl+C)'), K.row(K.btn('🔊 Ler o que copiei agora', async () => { const r = await K.call('facil:lerCopia'); msg.say(r.ok ? 'Lendo…' : r.message, !!r.ok); })), K.sub('Selecione um texto, aperte Ctrl+C e eu leio para você.')),
      K.card('Ler a tela', K.row(K.btn('🔊 Ler a tela agora', async () => { msg.say('Olhando a tela…'); const r = await K.call('facil:lerTela'); if (!r.ok) return msg.say(r.message, false); msg.say('Lendo em voz alta.', true); tela.replaceChildren(K.out('', 10)); tela.firstChild.set(r.texto); })), msg, K.sub('Tiro uma foto da tela, leio o texto que aparece nela e falo em voz alta.'), tela),
      K.card('Mais ajustes do Windows', K.row(K.btn('🔍 Tamanho do texto do Windows', () => K.call('facil:abrir', { uri: 'ms-settings:easeofaccess-display' })), K.btn('🗣️ Narrador do Windows', () => K.call('facil:abrir', { uri: 'ms-settings:easeofaccess-narrator' })), K.btn('🔎 Lupa', () => K.call('facil:abrir', { uri: 'ms-settings:easeofaccess-magnifier' })))),
    );
    carrega().then(syncChecks);
  }

  // ============ 4. Como fazer no Windows
  const GUIAS = [
    ['🖨️', 'Imprimir um documento', ['Abra o arquivo que você quer imprimir.', 'Aperte Ctrl e P juntos no teclado.', 'Escolha a sua impressora na lista.', 'Escolha quantas cópias quer.', 'Clique em Imprimir.'], 'ms-settings:printers'],
    ['📸', 'Tirar um print (foto da tela)', ['Aperte as teclas Windows, Shift e S juntas.', 'A tela escurece. Arraste o mouse para marcar a parte que quer.', 'Solte o mouse. A imagem foi copiada.', 'Abra uma conversa ou documento e aperte Ctrl e V para colar.', 'Para a tela inteira de uma vez, aperte Windows e Print Screen (PrtScn): fica salvo em Imagens > Capturas de tela.'], null],
    ['📶', 'Conectar no Wi-Fi', ['Clique no ícone de internet no canto de baixo da tela, perto do relógio.', 'Clique no nome da sua rede Wi-Fi.', 'Clique em Conectar.', 'Digite a senha do Wi-Fi (geralmente está no roteador).', 'Clique em Avançar e espere conectar.'], 'ms-settings:network-wifi'],
    ['🎧', 'Conectar fone ou caixa Bluetooth', ['Ligue o fone e deixe em modo de pareamento (pisca rápido).', 'Abra a tela de Bluetooth com o botão abaixo.', 'Ligue o Bluetooth, se estiver desligado.', 'Clique em Adicionar dispositivo e depois em Bluetooth.', 'Clique no nome do seu fone quando aparecer.', 'Espere dizer Conectado.'], 'ms-settings:bluetooth'],
    ['🖼️', 'Mudar o papel de parede', ['Abra a tela de Personalização com o botão abaixo.', 'Escolha uma imagem da lista, ou clique em Procurar fotos.', 'Clique na imagem que você gostou.', 'Pronto: o fundo muda na hora.'], 'ms-settings:personalization-background'],
    ['🔠', 'Aumentar a letra do Windows', ['Abra a tela de Acessibilidade com o botão abaixo.', 'Procure Tamanho do texto.', 'Arraste a barrinha para a direita para aumentar.', 'Clique em Aplicar e espere um pouco.', 'Se quiser, aumente também o tamanho de tudo em Vídeo > Escala.'], 'ms-settings:easeofaccess-display'],
    ['🗑️', 'Desinstalar um programa', ['Abra a lista de programas com o botão abaixo.', 'Procure o programa que quer tirar (pode usar a busca).', 'Clique nos três pontinhos ao lado dele.', 'Clique em Desinstalar e confirme.', 'Siga as telinhas até terminar.'], 'ms-settings:appsfeatures'],
    ['📥', 'Achar um arquivo que baixei', ['Aperte as teclas Windows e E juntas para abrir as pastas.', 'No lado esquerdo, clique em Downloads (ou Transferências).', 'Os mais novos aparecem primeiro.', 'Dê dois cliques no arquivo para abrir.', 'No navegador, também dá para apertar Ctrl e J para ver os downloads.'], null],
    ['🖨️', 'Conectar uma impressora', ['Ligue a impressora e conecte no mesmo Wi-Fi (ou com cabo USB).', 'Abra a tela de impressoras com o botão abaixo.', 'Clique em Adicionar dispositivo e espere procurar.', 'Clique no nome da sua impressora quando aparecer.', 'Se não aparecer, clique em A impressora que desejo não está na lista.'], 'ms-settings:printers'],
    ['🔊', 'Mudar o volume e o som', ['Clique no ícone do alto-falante perto do relógio.', 'Arraste a barrinha para aumentar ou diminuir.', 'Para escolher onde sai o som (caixa, fone), clique na setinha ao lado da barra.', 'Abra a tela de Som com o botão abaixo para mais opções.'], 'ms-settings:sound'],
    ['🔑', 'Trocar a senha do Windows', ['Abra as opções de entrada com o botão abaixo.', 'Clique em Senha.', 'Clique em Alterar.', 'Digite a senha de agora e clique em Avançar.', 'Digite a nova senha duas vezes e uma dica para lembrar.', 'Anote a senha nova num lugar seguro.'], 'ms-settings:signinoptions'],
    ['🔄', 'Atualizar o Windows', ['Abra o Windows Update com o botão abaixo.', 'Clique em Verificar se há atualizações.', 'Se aparecer alguma, clique em Baixar e instalar.', 'Quando pedir, clique em Reiniciar agora (salve seu trabalho antes).', 'Não desligue o computador durante a atualização.'], 'ms-settings:windowsupdate'],
    ['🧹', 'Liberar espaço no computador', ['Abra a tela de Armazenamento com o botão abaixo.', 'Veja o que está ocupando mais espaço.', 'Clique em Arquivos temporários e marque o que pode apagar.', 'Clique em Remover arquivos.', 'Esvazie a Lixeira também.', 'Desinstale programas que você não usa mais.'], 'ms-settings:storagesense'],
    ['📋', 'Copiar e colar', ['Selecione o texto ou o arquivo: arraste o mouse por cima.', 'Aperte Ctrl e C juntos para copiar.', 'Clique onde você quer colocar.', 'Aperte Ctrl e V juntos para colar.', 'Para recortar (tirar de um lugar e levar para outro), use Ctrl e X em vez de Ctrl e C.'], null],
    ['📹', 'Fazer chamada de vídeo', ['Veja se a câmera e o microfone estão ligados (abra a tela de Câmera com o botão abaixo).', 'Abra o WhatsApp Web, Meet ou outro programa de chamada.', 'Escolha o contato e clique no ícone de câmera.', 'Se perguntar, clique em Permitir para câmera e microfone.', 'Para desligar, clique no botão vermelho.'], 'ms-settings:privacy-webcam'],
    ['🌙', 'Deixar a tela mais confortável à noite', ['Abra a tela de Luz noturna com o botão abaixo.', 'Clique em Ativar agora.', 'Ajuste a força da cor com a barrinha.', 'Se quiser, programe os horários.'], 'ms-settings:nightlight'],
    ['🔋', 'Economizar bateria do notebook', ['Abra a tela de Bateria com o botão abaixo.', 'Ligue o Economia de bateria.', 'Diminua o brilho da tela.', 'Feche programas que você não está usando.'], 'ms-settings:batterysaver'],
  ];
  function buildGuias(pane) {
    const busca = K.input('Procurar um guia…', { w: '280px' }); const lista = h('div');
    const desenha = () => {
      const q = busca.value.toLowerCase().trim();
      lista.replaceChildren(...GUIAS.filter((g) => !q || g[1].toLowerCase().includes(q)).map(([emo, titulo, passos, uri]) => {
        const det = h('details', { class: 'fz-guia' }, h('summary', {}, h('span', { class: 'fz-emo', text: emo }), h('b', { text: ' ' + titulo })),
          h('ol', { class: 'fz-ul' }, ...passos.map((p) => h('li', { text: p }))),
          h('div', { class: 'row' }, uri ? K.btn('🧭 Abrir a tela certa', async () => { const r = await K.call('facil:abrir', { uri }); if (!r.ok) toast(r.message || 'Não consegui abrir.', 'erro'); }) : null, K.btn('🔊 Ler os passos', () => falar(titulo + '. ' + passos.map((p, i) => 'Passo ' + (i + 1) + '. ' + p).join(' ')))));
        return det;
      }));
    };
    busca.addEventListener('input', desenha); pane.append(K.card('Guias passo a passo', busca, K.sub('Toque num guia para ver os passos.')), lista); desenha();
  }

  // ============ 5. Explicar documento
  function buildDoc(pane) {
    const msg = K.msg(); const res = h('div'); const drop = h('div', {}, 'Arraste a foto aqui ou clique em Escolher');
    const roda = async (p) => {
      if (!p) return; msg.say('Lendo o documento… (pode levar um pouco)'); res.replaceChildren();
      const r = await K.call('facil:documento', { path: p }); if (!r.ok) return msg.say(r.message, false); msg.say('Pronto.', true);
      res.replaceChildren(r.explicacao ? K.card('Explicação simples', h('div', { class: 'fz-ia', text: r.explicacao }), K.row(K.btn('🔊 Ouvir', () => falar(r.explicacao)))) : K.card('Sem IA configurada', K.sub(r.message || 'Não consegui a explicação da IA, mas o texto lido está abaixo.')),
        K.card('Texto que li no documento', (() => { const o = K.out('', 8); o.set(r.texto); return o; })()));
    };
    K.drop(drop, (l) => roda(l[0]), 'Solte a imagem do documento');
    pane.append(K.card('Explicar documento', K.sub('Escolha a foto de uma conta de luz, boleto, receita ou carta. Eu leio e explico em português simples.'), drop,
      K.row(K.btn('📂 Escolher foto ou imagem', async () => { const p = await K.pick({ multi: false, title: 'Escolha a foto do documento', filters: [{ name: 'Imagens', extensions: ['jpg', 'jpeg', 'png', 'bmp', 'webp', 'gif', 'tif', 'tiff'] }] }); await roda(p[0]); }), msg),
      K.sub('Por enquanto leio só imagens (foto ou print). Se for PDF, tire um print da página.')), res);
  }

  // ============ 6. Rotinas de 1 clique
  function buildRotinas(pane) {
    const lista = h('div'); const msg = K.msg();
    const nomes = { say: (s) => 'Falar: "' + s.say + '"', tool: (s) => 'Fazer: ' + s.tool + (s.args && Object.keys(s.args).length ? ' (' + Object.entries(s.args).map(([k, v]) => k + '=' + v).join(', ') + ')' : '') };
    const carregaR = async () => {
      const r = await K.call('facil:rotinas'); if (!r.ok) return lista.replaceChildren(h('div', { class: 'sub', text: r.message || 'Erro.' }));
      lista.replaceChildren(...r.rotinas.map((x) => K.card(({ bomdia: '☀️ ', estudar: '📚 ', jogo: '🎮 ', boanoite: '🌙 ' }[x.id] || '') + x.name,
        K.sub('Fale ou digite: ' + x.phrases.map((p) => '“' + p + '”').join(', ')),
        h('ol', { class: 'fz-ul' }, ...x.steps.map((s) => h('li', { text: (s.say ? nomes.say(s) : nomes.tool(s)) }))),
        K.row(K.btn(x.adicionada ? '🔄 Atualizar' : '➕ Adicionar', async () => { const a = await K.call('facil:rotina', { id: x.id }); msg.say(a.message, !!a.ok); carregaR(); }), x.adicionada ? K.btn('▶ Testar agora', async () => { await api.invoke('tools:run', { name: 'rotina', args: { nome: x.name } }); }) : null, x.adicionada ? K.chip('já adicionada', 'ok') : null))));
    };
    pane.append(K.card('Rotinas de 1 clique', K.sub('Clique em Adicionar e depois é só falar a frase para o Assistant Lago fazer tudo de uma vez. Elas ficam também em Ajustes > Comandos personalizados.'), msg), lista); carregaR();
  }

  K.tab({ id: 'facil', icon: '🤝', label: 'Modo fácil', subs: [
    { id: 'simples', label: '🧓 Tela simples', build: buildSimples },
    { id: 'golpe', label: '🚨 É golpe?', build: buildGolpe },
    { id: 'acess', label: '♿ Acessibilidade', build: buildAcess },
    { id: 'guias', label: '📘 Como fazer no Windows', build: buildGuias },
    { id: 'doc', label: '📄 Explicar documento', build: buildDoc },
    { id: 'rotinas', label: '⚡ Rotinas de 1 clique', build: buildRotinas },
  ] });
})();
