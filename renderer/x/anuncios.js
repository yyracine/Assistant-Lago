// Zeus 1.16 — anúncio discreto dos patrocinadores no rodapé da tela + "✕ Fechar anúncio" → licença sem anúncios (Pix R$ 7,99, até 10 PCs).
// O anúncio roda isolado em http://localhost:<porta>/ad/<formato> (outra origem que o painel). O Zeus continua 100% grátis.
(function () {
  'use strict';
  const K = window.__x; if (!K) return; const { h, $, toast } = K;
  const PRECO = 'R$ 7,99', LIMITE = 10;
  let st = { semAnuncios: true }, bar = null, frame = null, fmtAtual = '', modal = null, poll = null;

  const lead = (html) => { const p = h('p', { class: 'adlead' }); p.innerHTML = html; return p; }
  // ---------- faixa do anúncio
  function formato() {
    const full = $('#shell') && $('#shell').classList.contains('full'); const w = ($('main') || document.body).clientWidth;
    if (full && w >= 780) return '728x90';
    if (w >= 500) return '468x60';
    return '320x50';
  }
  function montar() {
    if (st.semAnuncios) { desmontar(); return; }
    const main = $('main'); if (!main) return;
    const fmt = formato();
    if (bar && fmt === fmtAtual) return;
    desmontar(); fmtAtual = fmt; const [w, hh] = fmt.split('x').map(Number);
    frame = h('iframe', { class: 'adfr', title: 'Anúncio', width: String(w), height: String(hh), scrolling: 'no', referrerpolicy: 'no-referrer-when-downgrade' });
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    frame.src = 'http://localhost:' + location.port + '/ad/' + fmt;
    frame.addEventListener('mouseenter', () => K.call('ads:hover', { on: true })); frame.addEventListener('mouseleave', () => K.call('ads:hover', { on: false }));
    const fechar = h('button', { class: 'adx', type: 'button', text: '✕ Fechar anúncio', title: 'Tirar os anúncios', onclick: abrirModal });
    bar = h('div', { id: 'adbar', class: 'ad-' + fmt }, h('div', { class: 'adtop' }, h('span', { class: 'adlbl', text: w >= 468 ? 'Patrocinado · ajuda a manter o Zeus grátis' : 'Patrocinado' }), fechar), h('div', { class: 'adbox', style: `width:${w}px;height:${hh}px` }, frame));
    main.append(bar); main.classList.add('has-ad'); main.style.setProperty('--adh', (hh + 30) + 'px');
  }
  function desmontar() { if (bar) bar.remove(); bar = null; frame = null; fmtAtual = ''; const m = $('main'); if (m) m.classList.remove('has-ad'); }
  // clique dentro do anúncio: a janela perde o foco para o quadro → libera a página que o anúncio abrir (só nesse clique)
  window.addEventListener('blur', () => setTimeout(() => { if (frame && document.activeElement === frame) { K.call('ads:click'); try { frame.blur(); } catch {} } }, 0));
  let rzT = null; window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(montar, 250); });
  K.api.on('panel:mode', () => setTimeout(montar, 300));

  // ---------- janela "Tirar os anúncios"
  function fecharModal() { clearInterval(poll); poll = null; if (modal) modal.remove(); modal = null; }
  function abrirModal() {
    fecharModal();
    const corpo = h('div', { class: 'admbody' });
    const box = h('div', { class: 'admbox' },
      h('button', { class: 'admclose', type: 'button', text: '✕', title: 'Fechar', onclick: fecharModal }),
      h('h3', { text: '🚫 Tirar os anúncios do Zeus' }), corpo);
    modal = h('div', { id: 'admodal', onclick: (e) => { if (e.target === modal) fecharModal(); } }, box);
    document.body.append(modal); telaInicio(corpo);
  }
  function telaInicio(corpo) {
    const msg = K.msg();
    const pagar = K.btn('Pagar ' + PRECO + ' com Pix', async () => { msg.say('Gerando o Pix…'); const r = await K.call('ads:pix'); if (!r.ok) return msg.say(r.message || 'Não consegui gerar o Pix agora.', false); telaPix(corpo, r); }, { cls: 'adpay' });
    const chaveIn = K.input('XRF-XXXX-XXXX-XXXX-XXXX', { onenter: () => ativar.click() }); chaveIn.style.flex = '1';
    const ativar = K.btn('Ativar', async () => { const r = await K.call('ads:ativar', { chave: chaveIn.value }); if (r.ok) telaPronto(corpo, r.chave || chaveIn.value, false); else msgC.say(r.message || 'Chave não encontrada.', false); }, { cls: 'ghost' });
    const msgC = K.msg();
    const tenho = h('details', { class: 'adkey' }, h('summary', { text: 'Tenho uma chave' }), K.row(chaveIn, ativar), msgC);
    corpo.replaceChildren(
      lead(`O <b>Zeus é totalmente gratuito</b>. Hoje quem ajuda a mantê-lo são os <b>patrocinadores</b>, por isso aparecem anúncios.`),
      lead(`Se quiser, <b>você pode ser o patrocinador</b>: com <b>${PRECO}</b>, pagos uma vez só, <b>todos os anúncios saem</b> e você ganha uma <b>chave vitalícia</b>. O Zeus fica totalmente limpo, para sempre.`),
      h('div', { class: 'adoffer' },
        h('div', { class: 'adprice', text: PRECO }),
        h('ul', {}, h('li', { text: 'Pagamento único, no Pix' }), h('li', { text: 'Chave vitalícia: sempre sem anúncios' }), h('li', { text: 'Saem todos os anúncios, o Zeus fica limpo' }), h('li', { text: `Vale em até ${LIMITE} computadores` }), h('li', { text: 'Não é versão Pro: o Zeus continua o mesmo, só sem anúncios' }))),
      K.row(pagar, msg), tenho);
  }
  function telaPix(corpo, r) {
    const msg = K.msg(); msg.say('Aguardando o pagamento…');
    const cc = h('textarea', { rows: 3, readonly: true, class: 'adcc' }); cc.value = r.copia_cola || '';
    const qr = r.qr ? h('img', { class: 'adqr', src: r.qr, alt: 'QR Code do Pix' }) : h('div', { class: 'adqr adqr0', text: r.teste ? 'Pix de teste' : 'Use o Pix copia e cola' });
    corpo.replaceChildren(
      lead(`Abra o app do seu banco, escolha <b>Pix › Ler QR Code</b> (ou <b>Pix copia e cola</b>) e pague <b>${PRECO}</b>. Assim que o pagamento cair, os anúncios saem e sua <b>chave vitalícia</b> aparece aqui.`),
      h('div', { class: 'adpix' }, qr, h('div', { class: 'adpixr' }, h('small', { class: 'sub', text: 'Pix copia e cola' }), cc,
        K.row(h('button', { class: 'ghost', type: 'button', text: '📋 Copiar código', onclick: () => { K.api.invoke('x:clip:write', { text: cc.value }); toast('Código Pix copiado.'); } })), msg)),
      K.row(h('button', { class: 'ghost', type: 'button', text: '← Voltar', onclick: () => { clearInterval(poll); telaInicio(corpo); } })));
    let n = 0; clearInterval(poll);
    poll = setInterval(async () => {
      if (++n > 450) { clearInterval(poll); return msg.say('O Pix venceu. Gere outro se quiser.', false); } // 30 min
      const s = await K.call('ads:status', { id: r.id });
      if (s.ok && s.pago) { clearInterval(poll); telaPronto(corpo, s.chave, true); }
    }, 4000);
  }
  function telaPronto(corpo, chave, comprou) {
    corpo.replaceChildren(
      lead(comprou ? '✅ <b>Pagamento recebido. Agora você é o patrocinador do Zeus!</b> Todos os anúncios saíram e o Zeus está limpo neste computador.' : '✅ <b>Chave ativada.</b> Os anúncios saíram deste computador.'),
      h('div', { class: 'adkeybig', text: chave }),
      h('p', { class: 'sub', text: `Esta é a sua chave vitalícia: guarde-a. Ela deixa o Zeus sempre sem anúncios em até ${LIMITE} computadores. Em outro PC, clique em “✕ Fechar anúncio” › “Tenho uma chave”. Ela também fica em Ajustes.` }),
      K.row(h('button', { type: 'button', text: '📋 Copiar a chave', onclick: () => { K.api.invoke('x:clip:write', { text: chave }); toast('Chave copiada.'); } }), h('button', { class: 'ghost', type: 'button', text: 'Fechar', onclick: fecharModal })));
  }

  // ---------- cartão em Ajustes
  function cartaoAjustes() {
    const aj = $('#pane-aj-geral') || $('#tab-ajustes'); if (!aj) return; let c = $('#adcard');
    if (!c) { c = h('div', { id: 'adcard', class: 'card2' }); aj.prepend(c); }
    if (st.semAnuncios) c.replaceChildren(h('h4', { text: 'Sem anúncios' }), K.sub('Obrigado por patrocinar o Zeus! Este computador está sem anúncios. Sua chave vitalícia (vale em até ' + LIMITE + ' computadores):'), h('div', { class: 'adkeybig', text: st.chave || '—' }),
      K.row(h('button', { class: 'ghost', type: 'button', text: '📋 Copiar a chave', onclick: () => { K.api.invoke('x:clip:write', { text: st.chave }); toast('Chave copiada.'); } })));
    else c.replaceChildren(h('h4', { text: 'Anúncios' }), K.sub('O Zeus é grátis e os anúncios são dos patrocinadores. Quer o Zeus totalmente limpo? Seja o patrocinador: ' + PRECO + ' uma vez só e você ganha uma chave vitalícia, sempre sem anúncios, em até ' + LIMITE + ' computadores.'),
      K.row(h('button', { type: 'button', text: '✕ Tirar os anúncios', onclick: abrirModal })));
  }

  function aplicar(s) { if (s && s.ok) st = s; montar(); cartaoAjustes(); }
  K.on('ads:changed', aplicar);
  K.whenReady(async () => { aplicar(await K.call('ads:state')); });
  window.__zads = { abrir: abrirModal, estado: () => st, montar };
})();
