// Assistant Lago 1.14 — abas Internet (DNS mais rápido, escolher DNS, ping) e Programas (instalar pelo winget).
(function () {
  'use strict';
  const K = window.__x; if (!K) return; const { h, toast } = K;
  // 1.14: ícone do programa (site oficial) e barra de progresso dentro do botão
  const CAT_ICO = { nav: '🌐', com: '💬', midia: '🎵', cria: '🎨', office: '📄', util: '🧰', hw: '🌡️', seg: '🛡️', rede: '📡', jogos: '🎮', ia: '🤖', estudo: '📚', dev: '💻', base: '⚙️' };
  const appIcon = (it) => { const box = h('div', { class: 'xappico', text: CAT_ICO[it.cat] || '📦' }); const src = it.icon || (it.site ? 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(it.site) : ''); if (src) { const im = h('img', { alt: '', referrerpolicy: 'no-referrer' }); im.onload = () => { if (im.naturalWidth > 16 || it.icon) { box.textContent = ''; box.append(im); } }; im.src = src; } return box; };
  const BTN = new Map(); // id -> botão, para a barra acompanhar mesmo se a tela redesenhar
  const paint = (b, p) => { if (!b) return; b.classList.add('xprog'); b.disabled = true; if (p.phase === 'instalando' || p.pct == null) { b.classList.add('xind'); b.style.setProperty('--p', '100%'); b.textContent = '⚙️ Instalando…'; } else { b.classList.remove('xind'); b.style.setProperty('--p', p.pct + '%'); b.textContent = `⬇ Baixando ${p.pct}%`; } };
  K.on('appProgress', (p) => { if (p.state === 'run') paint(BTN.get(p.id), p); });
  const badge = (text, color) => h('span', { class: 'xbadge', text, style: color ? `background:${color}22;color:${color};border-color:${color}66` : '' });

  // ================== INTERNET
  K.tab({ id: 'internet', icon: '🌐', label: 'Internet', subs: [
    { id: 'dns', label: '⚡ DNS mais rápido', build(pane) {
      const st = K.msg(); const cur = h('div', { class: 'sub' }); const res = K.list(); let list = []; let current = [];
      const showCur = () => { const ads = current.filter((a) => a.internet); cur.textContent = ads.length ? 'Agora: ' + ads.map((a) => `${a.alias} → ${a.dns.length ? a.dns.join(', ') : 'automático'}`).join(' · ') : 'Não achei conexão ativa.'; };
      const nameOf = (ips) => { const d = list.find((x) => x.ips[0] === ips[0]); return d ? d.name : null; };
      async function load() { const r = await K.call('net:dnsList'); if (!r.ok) return st.say(r.message, false); list = r.list; current = r.current || []; showCur(); const ads = current.filter((a) => a.internet); const n = ads[0] && ads[0].dns.length ? nameOf(ads[0].dns) : null; if (n) cur.textContent += `  (${n})`; draw(list.map((d) => ({ ...d }))); }
      async function apply(d) { if (!K.ask(d.auto ? 'Voltar o DNS para o automático do provedor? O Windows vai pedir permissão.' : `Trocar o DNS para ${d.name} (${d.ips.join(' e ')})? O Windows vai pedir permissão de administrador.`)) return; st.say('Aplicando… aceite o pedido do Windows.'); const r = await K.call('net:dnsApply', d.auto ? { auto: true } : { id: d.id }); st.say(r.message, !!r.ok); if (r.now) { current = r.now; showCur(); } }
      function draw(rows, bench) {
        res.replaceChildren(...rows.map((d, i) => h('div', { class: 'li', style: 'align-items:center;gap:10px' },
          h('span', { class: 'g' }, h('b', { text: (bench ? (i + 1) + 'º  ' : '') + d.name }), d.ips && d.ips.length ? h('small', { text: '  ' + d.ips.join(' · '), style: 'opacity:.7' }) : '', h('div', { class: 'sub', text: d.note || '' })),
          bench ? (d.ok ? h('small', { text: `${d.first} ms (1ª) · ${d.cached} ms (repetida)${d.fail ? ` · ${d.fail} falha(s)` : ''}` }) : badge('não respondeu', '#ff4d6d')) : '',
          bench && i === 0 && d.ok ? badge('mais rápido', '#39ff88') : '',
          d.id !== 'atual' && d.ips && d.ips.length ? K.btn('Usar', () => apply(d), { cls: 'ghost' }) : '')));
      }
      const go = K.btn('⚡ Testar todos os DNS', async () => {
        st.say('Testando… leva uns 20 a 40 segundos.'); const off = K.on('netProgress', (p) => st.say(`${p.text} (${p.i + 1}/${p.n})`));
        const r = await K.call('net:dnsBench'); off && off(); if (!r.ok) return st.say(r.message, false);
        draw(r.list, true); const cur0 = r.list.find((x) => x.id === 'atual'); const b = r.best;
        st.say(b ? (cur0 && cur0.ok && cur0.score <= b.score + 5 ? 'O seu DNS atual já está entre os mais rápidos. Não precisa trocar.' : `O mais rápido para você é o ${b.name}. Clique em "Usar" para trocar.`) : 'Nenhum DNS respondeu: veja se a internet está ligada.', true);
      });
      pane.append(
        K.card('DNS: o “catálogo de endereços” da internet', K.sub('Um DNS mais rápido faz os sites e jogos começarem a carregar antes, e alguns ainda bloqueiam golpes, anúncios ou conteúdo adulto. O teste mede cada um daqui da sua casa e mostra o melhor.'), cur, K.row(go, K.btn('↩️ Voltar ao automático', () => apply({ auto: true }), { cls: 'ghost' }), K.btn('🧹 Limpar cache de DNS', async () => { const r = await K.call('net:flush'); st.say(r.message, !!r.ok); }, { cls: 'ghost' })), st, res),
        K.card('Usar outro DNS', (() => { const a = K.input('DNS principal (ex.: 1.1.1.1)', { w: '200px' }); const b = K.input('Secundário (opcional)', { w: '200px' }); return K.row(a, b, K.btn('Aplicar', async () => { if (!K.ask(`Trocar o DNS para ${a.value}${b.value ? ' e ' + b.value : ''}?`)) return; st.say('Aplicando…'); const r = await K.call('net:dnsApply', { ips: [a.value.trim(), b.value.trim()].filter(Boolean) }); st.say(r.message, !!r.ok); if (r.now) { current = r.now; showCur(); } }, { cls: 'ghost' })); })()));
      load();
    } },
    { id: 'ping', label: '📶 Ping e estabilidade', build(pane) {
      const st = K.msg(); const out = K.list(); const host = K.input('Endereço (ex.: 1.1.1.1 ou google.com)', { value: '1.1.1.1', w: '260px' });
      const row = (n, r) => h('div', { class: 'li' }, h('span', { class: 'g', text: n }), r.ok ? h('small', { text: `${r.ms} ms · variação ${r.jitter ?? '-'} ms · perda ${Math.round((r.lost / r.sent) * 100)}%` }) : badge('sem resposta', '#ff4d6d'),
        r.ok ? badge(r.ms < 40 && r.lost === 0 ? 'ótimo' : r.ms < 90 && r.lost <= 1 ? 'bom' : 'ruim', r.ms < 40 && r.lost === 0 ? '#39ff88' : r.ms < 90 && r.lost <= 1 ? '#ffd23f' : '#ff4d6d') : '');
      pane.append(K.card('Teste de ping', K.sub('Ping é o tempo de ida e volta até um servidor. Para jogos, abaixo de 40 ms é ótimo; “variação” alta e perda de pacotes causam travadas.'),
        K.row(host, K.btn('📶 Testar', async () => { st.say('Medindo (10 pacotes)…'); const r = await K.call('net:ping', { host: host.value }); st.say(''); if (!r.ok) return st.say(r.message, false); out.prepend(row(r.host, r)); }), K.btn('🎮 Testar servidores de jogos', async () => { st.say('Medindo…'); const r = await K.call('net:pingGames'); st.say(''); if (r.ok) r.list.forEach((x) => out.prepend(row(x.name, x))); }, { cls: 'ghost' })), st, out),
        K.card('Dicas rápidas para melhorar a internet', K.sub('• Para jogar, prefira cabo de rede ao Wi-Fi. • No Wi-Fi, use a rede de 5 GHz e fique perto do roteador. • Reinicie o roteador se o ping subir do nada. • Feche downloads e atualizações enquanto joga. • Teste o DNS na aba ao lado.'),
          K.row(K.btn('🚀 Testar velocidade', async () => { st.say('Testando velocidade…'); const r = await K.api.invoke('tools:run', { name: 'velocidade_internet', args: {} }); st.say((r && r.message) || 'Pronto.', r && r.ok !== false); }, { cls: 'ghost' }))));
    } },
  ] });

  // ================== PROGRAMAS (winget)
  K.tab({ id: 'programas', icon: '📦', label: 'Programas', subs: [
    { id: 'catalogo', label: '📦 Instalar programas', build(pane) {
      const st = K.msg(); const grid = h('div', { class: 'xapps' }); const q = K.input('Filtrar o catálogo…', { w: '260px' }); let items = [], cats = [], inst = new Set(), cat = 'todos'; const running = new Map();
      const chips = h('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' });
      const card = (it) => { const has = inst.has(it.id.toLowerCase()); const b = K.btn(has ? '✔ Instalado' : '⬇ Instalar', () => install(it, b), { cls: has ? 'ghost' : '' }); if (has) b.disabled = true; if (running.has(it.id)) paint(b, running.get(it.id)); BTN.set(it.id, b);
        const c = h('div', { class: 'xapp' }, h('div', { class: 'xapphead' }, appIcon(it), h('div', {}, h('b', { text: it.name }), h('small', { text: it.id, style: 'display:block;opacity:.5' }))), h('div', { class: 'sub', text: it.desc || it.id }), b); c.dataset.id = it.id; return c; };
      function draw() { const f = q.value.toLowerCase().trim(); const l = items.filter((it) => (cat === 'todos' || it.cat === cat) && (!f || (it.name + ' ' + it.desc + ' ' + it.id).toLowerCase().includes(f))); grid.replaceChildren(...l.map(card)); if (!l.length) grid.append(K.sub('Nada no catálogo com esse nome. Use a busca no winget (aba ao lado) para achar qualquer programa.')); }
      const off = K.on('appProgress', (p) => { if (running.has(p.id) && p.state === 'run') running.set(p.id, p); });
      async function install(it) { const p0 = { phase: 'baixando', pct: 0 }; running.set(it.id, p0); paint(BTN.get(it.id), p0); st.say(`Instalando ${it.name} em silêncio… se o Windows pedir permissão, aceite.`);
        const r = await K.call('apps:install', { id: it.id, name: it.name }); running.delete(it.id); if (r.ok) inst.add(it.id.toLowerCase()); st.say(r.message, !!r.ok); toast(r.message, r.ok ? '' : 'erro'); const b = BTN.get(it.id); if (b) { b.classList.remove('xprog', 'xind'); b.style.removeProperty('--p'); } draw(); }
      const setCat = (c) => { cat = c; chips.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.c === c)); draw(); };
      q.addEventListener('input', draw);
      pane.append(K.card('Instalar programas com 1 clique', K.sub('Catálogo com os programas mais usados, gratuitos ou com versão grátis. O Assistant Lago instala pelo winget (o instalador oficial da Microsoft), sempre da fonte original, sem propaganda nem “baixaki”.'), K.row(q, K.btn('↻ Ver o que já tenho', async () => { st.say('Lendo programas instalados…'); const r = await K.call('apps:installed', { force: true }); if (r.ok) { inst = new Set(r.ids); st.say(''); draw(); } else st.say(r.message, false); }, { cls: 'ghost' })), chips, st), grid);
      (async () => { const r = await K.call('apps:catalog'); if (!r.ok) return st.say(r.message, false); items = r.items; cats = r.cats; chips.replaceChildren(...[{ id: 'todos', label: '⭐ Todos (' + items.length + ')' }, ...cats].map((c) => { const b = h('button', { class: 'ghost chip', text: c.label, onclick: () => setCat(c.id) }); b.dataset.c = c.id; return b; })); setCat('todos');
        st.say('Conferindo o que já está instalado…'); const i = await K.call('apps:installed', {}); if (i.ok) { inst = new Set(i.ids); st.say(''); draw(); } else st.say(i.message, false); })();
    } },
    { id: 'buscar', label: '🔎 Buscar qualquer programa', build(pane) {
      const st = K.msg(); const out = K.list(); const q = K.input('Nome do programa (ex.: whatsapp, photoshop express, java)…', { onenter: () => go.click() });
      const go = K.btn('🔎 Buscar no winget', async () => { st.say('Procurando…'); out.replaceChildren(); const r = await K.call('apps:search', { q: q.value }); if (!r.ok) return st.say(r.message, false); st.say(r.items.length ? r.items.length + ' resultado(s).' : 'Nada encontrado com esse nome.', !!r.items.length);
        out.replaceChildren(...r.items.map((it) => h('div', { class: 'li' }, h('span', { class: 'g' }, h('b', { text: it.name }), h('small', { text: '  ' + it.id + (it.version ? ' · v' + it.version : ''), style: 'opacity:.7' })),
          (() => { const b = K.btn('⬇ Instalar', async () => { BTN.set(it.id, b); paint(b, { phase: 'baixando', pct: 0 }); st.say(`Instalando ${it.name} em silêncio…`); const x = await K.call('apps:install', { id: it.id, name: it.name }); st.say(x.message, !!x.ok); b.classList.remove('xprog', 'xind'); b.style.removeProperty('--p'); b.textContent = x.ok ? '✔ Instalado' : '⬇ Instalar'; b.disabled = !!x.ok; }, { cls: 'ghost' }); return b; })()))); });
      pane.append(K.card('Buscar no catálogo completo do winget', K.sub('São milhares de programas. Digite o nome e instale com um clique. Para atualizar o que você já tem, use Manutenção → Atualizar programas.'), K.row(q, go), st, out));
    } },
  ] });
})();
