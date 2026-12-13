// Assistant Lago 1.10 — kit de interface: ajudantes de DOM, fábrica de abas/sub-abas e utilidades de arquivo.
(function () {
  'use strict';
  const Z = window.__z, Zp = window.__zp; if (!Z || !Zp) return;
  const { api, h, $, $$, toast } = Z;
  const K = window.__x = { api, h, $, $$, toast, subs: {}, progress: {}, tabs: [] };
  K.call = async (ch, p) => { try { const r = await api.invoke('x:' + ch, p || {}); if (r && r.ok === false && r.message && !r.cancelled && !p?.quiet) { /* quem chamou decide */ } return r || { ok: false }; } catch (e) { return { ok: false, message: String(e.message || e) }; } };
  K.bytes = (n) => { n = +n || 0; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + ' ' + u[i]; };
  K.base = (p) => String(p || '').split(/[\\/]/).pop(); K.dirOf = (p) => String(p || '').replace(/[\\/][^\\/]*$/, ''); K.ext = (p) => (K.base(p).match(/\.([^.]+)$/) || [, ''])[1].toLowerCase(); K.stem = (p) => K.base(p).replace(/\.[^.]+$/, '');
  K.card = (title, ...kids) => h('div', { class: 'card2' }, title ? h('h4', { text: title }) : null, ...kids);
  K.row = (...kids) => h('div', { class: 'row' }, ...kids);
  K.sub = (text) => h('div', { class: 'sub', text });
  K.input = (ph, o = {}) => { const i = h('input', { type: o.type || 'text', placeholder: ph || '' }); if (o.value != null) i.value = o.value; if (o.w) i.style.maxWidth = o.w; if (o.min != null) i.min = o.min; if (o.max != null) i.max = o.max; if (o.title) i.title = o.title; if (o.onenter) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') o.onenter(); }); return i; };
  K.area = (ph, rows = 5, value = '') => { const t = h('textarea', { placeholder: ph || '', rows }); t.value = value; t.style.width = '100%'; t.style.resize = 'vertical'; return t; };
  K.select = (opts, val) => { const s = h('select'); for (const o of opts) { const [v, l] = Array.isArray(o) ? o : [o, o]; s.append(h('option', { value: v, text: l })); } if (val != null) s.value = val; return s; };
  K.check = (label, on, fn) => { const c = h('input', { type: 'checkbox' }); c.checked = !!on; if (fn) c.addEventListener('change', () => fn(c.checked)); const l = h('label', { class: 'chk' }, c, ' ' + label); l.input = c; return l; };
  K.msg = () => { const e = h('span', { class: 'sub xmsg' }); e.say = (t, ok) => { e.textContent = t || ''; e.style.color = ok === false ? 'var(--bad)' : ok ? 'var(--ok)' : 'var(--mu)'; }; return e; };
  // botão assíncrono: desliga enquanto roda e mostra o resultado em msg
  K.btn = (text, fn, o = {}) => { const b = h('button', { class: o.cls || '', text, title: o.title || '' }); b.addEventListener('click', async () => { if (b.disabled) return; b.disabled = true; try { await fn(b); } catch (e) { toast(String(e.message || e), 'erro'); } finally { b.disabled = false; } }); return b; };
  K.out = (ph, rows = 6) => { const t = K.area(ph, rows); t.readOnly = true; const cp = h('button', { class: 'ghost', text: '📋 Copiar', onclick: () => { api.invoke('x:clip:write', { text: t.value }); toast('Copiado.'); } }); const box = h('div', {}, t, h('div', { class: 'row' }, cp)); box.t = t; box.set = (v) => { t.value = v == null ? '' : v; }; box.get = () => t.value; return box; };
  K.list = () => h('div', { class: 'list' });
  K.empty = (el, text) => { el.replaceChildren(h('div', { class: 'sub', text })); };
  K.chip = (text, cls = '') => h('span', { class: 'xchip ' + cls, text });
  K.ask = (q) => window.confirm(q);
  K.ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  K.fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  K.pick = async (o) => { const r = await K.call('pick', o); return r.ok ? r.paths : []; };
  K.pathOf = (f) => { try { return (api.pathOf && api.pathOf(f)) || f.path || ''; } catch { return ''; } };
  K.drop = (el, fn, label) => { el.classList.add('xdrop'); if (label) el.dataset.label = label; ['dragenter', 'dragover'].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); el.classList.add('over'); })); ['dragleave', 'drop'].forEach((ev) => el.addEventListener(ev, () => el.classList.remove('over'))); el.addEventListener('drop', (e) => { e.preventDefault(); const l = [...(e.dataTransfer.files || [])].map(K.pathOf).filter(Boolean); if (l.length) fn(l); }); return el; };
  K.readFile = async (p, max) => { const r = await K.call('fs:read', { path: p, max }); if (!r.ok) throw new Error(r.message || 'Não consegui ler o arquivo.'); return r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data); };
  K.writeFile = async (dir, name, data) => { const r = await K.call('fs:write', { dir, name, data }); if (!r.ok) throw new Error(r.message || 'Não consegui salvar.'); return r.path; };
  K.reveal = (p) => K.call('fs:reveal', { path: p });
  K.link = (text, fn) => h('a', { href: '#', class: 'xlink', text, onclick: (e) => { e.preventDefault(); fn(); } });
  K.bar = () => { const i = h('i'); const b = h('div', { class: 'xbar' }, i); b.set = (p) => { b.style.display = p == null ? 'none' : 'block'; i.style.width = Math.round(Math.max(0, Math.min(1, p || 0)) * 100) + '%'; }; b.set(null); return b; };
  K.listen = (id, fn) => { K.progress[id] = fn; return () => { delete K.progress[id]; }; };
  api.on('x:progress', (p) => { const f = K.progress[p && p.id]; if (f) f(p.pct, p.msg); });
  K.thumb = async (img, p, w = 120, hh = 70) => { const r = await K.call('thumb', { path: p, w, h: hh }); if (r.ok) img.src = r.url; };

  // ---------- fábrica de abas
  // spec: { id, icon, label, subs:[{id,label,build(pane,ctx), show?(pane)}] }
  // as telas novas ficam direto na barra lateral (um clique), depois das telas principais e antes de "Ferramentas"
  const nav = $('nav'), dockBtn = $('#dockBtn'); let sepDone = false;
  const prevOnTab = Z.onTab; Z.onTab = (t, sub) => { prevOnTab(t, sub); $$('nav button[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === t)); };
  K.tab = (spec) => {
    const btn = h('button', { 'data-go': spec.id, title: spec.label }, h('i', { text: spec.icon }), h('span', { text: spec.label }));
    if (!sepDone) { sepDone = true; nav.insertBefore(h('div', { class: 'navsep', text: 'Ferramentas' }), dockBtn); } nav.insertBefore(btn, dockBtn); const main = $('main'); const sec = h('section', { id: 'tab-' + spec.id, class: 'tab xtab' }); sec.dataset.subs = spec.subs.map((s) => s.id + ':' + s.label).join(',');
    const sn = h('div', { class: 'subnav' }); spec.subs.forEach((s) => sn.append(h('button', { 'data-sub': s.id, text: s.label, onclick: () => Zp.goto(spec.id + '/' + s.id) }))); sec.append(sn);
    for (const s of spec.subs) { const pane = h('div', { class: 'pane', 'data-sub': s.id }); sec.append(pane); let built = false;
      Z.on(spec.id + '/' + s.id, () => { if (!built) { built = true; try { s.build(pane); } catch (e) { pane.append(h('div', { class: 'sub', text: 'Erro ao montar esta tela: ' + e.message })); console.error(e); } } if (s.show) try { s.show(pane); } catch (e) { console.error(e); } }); K.subs[spec.id + '/' + s.id] = { pane, spec: s }; }
    main.append(sec); btn.addEventListener('click', () => Zp.goto(spec.id)); K.tabs.push(spec); return sec;
  };
  // ---------- atualizações ao vivo vindas do main
  K.on = (ch, fn) => api.on('x:' + ch, fn);
  K.ready = []; K.whenReady = (fn) => K.ready.push(fn);
})();
