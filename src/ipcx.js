'use strict';
// Canais IPC da versão 1.9 (otimização, desinstalador, notas, lembretes, área de transferência, perfis, ferramentas, SpotTube).
// Ficam aqui para o main.js não virar um arquivo gigante. `c` traz os serviços e as funções de janela do main.
const path = require('path'); const fs = require('fs');

module.exports = function registerExtra(c) {
  const { H, settings, logger, notes, library, clipH, reminders, focus, procs, startup, drivers, uninst, organize, term, yt, clean, tools } = c;
  const S = () => settings.get();
  let progCache = []; let startCache = []; const frozen = c.frozenPids || new Set(); const recs = new Map(); let lastOrg = { moves: [] };
  const userDir = (...p) => path.join(c.getPath('userData'), ...p);
  const orgLog = () => userDir('organizar-ultimo.json');
  const pubProg = (p) => ({ id: p.id, kind: p.kind, name: p.name, version: p.version, publisher: p.publisher, location: p.location, sizeKb: p.sizeKb, date: p.date, protected: p.protected, canUninstall: !!(p.uninstall || p.quiet || p.kind === 'store') });

  // ---------- desinstalador profundo
  H('prog:list', async () => { progCache = await uninst.listPrograms(); return { ok: true, items: progCache.map(pubProg) }; });
  H('prog:uninstall', async ({ id, admin }) => {
    const p = progCache.find((x) => x.id === id); if (!p) return { ok: false, message: 'Atualize a lista de programas e tente de novo.' };
    c.emit('task', { id: 'unins', label: `Desinstalando ${p.name}… (siga o assistente de desinstalação se ele aparecer)`, state: 'run' });
    const r = await uninst.uninstall(p, { admin: !!admin }); c.emit('task', { id: 'unins', label: r.message, state: 'done' }); logger.add('desinstalar', `${p.name}: ${r.message}`); return r;
  });
  H('prog:scan', async ({ id }) => {
    const p = progCache.find((x) => x.id === id); if (!p) return { ok: false, message: 'Atualize a lista de programas e tente de novo.' };
    c.emit('task', { id: 'unscan', label: `Procurando restos de ${p.name} (pastas, registro, inicialização)…`, state: 'run' });
    const r = await uninst.scanLeftovers(p); const items = (r.items || []).map((it, i) => ({ ...it, n: i })); c.emit('task', { id: 'unscan', label: items.length ? `Achei ${items.length} resto${items.length > 1 ? 's' : ''} de ${p.name}.` : `Não sobrou nada de ${p.name}.`, state: 'done' });
    return { ok: true, items, program: p.name };
  });
  H('prog:clean', async ({ items, name }) => {
    if (!Array.isArray(items) || !items.length) return { ok: false, message: 'Nada marcado.' };
    const r = await uninst.removeLeftovers(items.slice(0, 500), { backupDir: userDir('desinstalador-backups'), log: () => {} });
    const msg = `Limpei ${r.removed.length} item${r.removed.length === 1 ? '' : 'ns'}${r.bytes ? ' (' + require('./text').formatBytes(r.bytes) + ')' : ''}${r.failed.length ? `; ${r.failed.length} não deu para apagar` : ''}.${r.backup ? ' Guardei uma cópia do registro apagado em "Abrir backups".' : ''}`;
    logger.add('desinstalar', `restos de ${name || 'programa'}: ${msg}`); return { ...r, message: msg };
  });

  // ---------- processos, boost, congelar
  H('proc:list', async () => { const l = await procs.list(); const fz = new Set(); for (const p of l) if (p.pids.some((x) => frozen.has(x))) { p.suspended = true; fz.add(p.exe); } return { ok: true, items: l.slice(0, 120), suggested: procs.SUGGESTED_CLOSE }; });
  H('proc:suspend', async ({ pids, on }) => { const r = await procs.setSuspended(pids, on !== false); if (r.ok) for (const p of pids || []) { if (on !== false) frozen.add(Number(p)); else frozen.delete(Number(p)); } c.broadcast('proc:changed', {}); return r; });
  H('proc:close', async ({ names }) => { const done = await procs.closeNames(names || []); return { ok: true, message: done.length ? `Fechei: ${done.join(', ')}.` : 'Nada foi fechado (os nomes podem estar protegidos ou fechados).', done }; });
  H('boost:run', () => c.boostRun()); H('boost:undo', () => c.suspendApps(false, []));
  H('startup:list', async () => { startCache = await startup.list(); return { ok: true, items: startCache.map(({ id, name, command, scope, kind, enabled, label }) => ({ id, name, command, scope, kind, enabled, label })) }; });
  H('startup:toggle', async ({ id, enabled }) => { const e = startCache.find((x) => x.id === id); if (!e) return { ok: false, message: 'Atualize a lista.' }; const r = await startup.setEnabled(e, !!enabled); if (r.ok) e.enabled = !!enabled; return r; });
  H('startup:open', ({ id }) => { const e = startCache.find((x) => x.id === id); if (!e) return { ok: false }; const m = e.command.match(/^"([^"]+)"/) || e.command.match(/^([A-Za-z]:\\[^"]*?\.(?:exe|lnk|bat|cmd))/i); if (m && fs.existsSync(m[1])) { c.showItem(m[1]); return { ok: true }; } return { ok: false, message: 'Não achei o arquivo desse item.' }; });
  H('focus:start', ({ minutes, silence, suspend, close, label }) => { const f = S().focus || {}; return focus.start({ minutes: minutes || f.minutes, silence: silence !== undefined ? !!silence : f.silence !== false, suspend: suspend || f.suspend || [], close: close || f.close || [], label }); });
  H('focus:stop', () => focus.stop('manual')); H('focus:state', () => ({ ok: true, ...focus.state() }));
  H('drv:scan', async () => { c.emit('task', { id: 'drv', label: 'Procurando drivers e atualizações (pode levar 1 minuto)…', state: 'run' }); const r = await drivers.scan(); c.emit('task', { id: 'drv', label: `${r.drivers.length} drivers lidos, ${r.pending.length} atualização(ões) disponível(is).`, state: 'done' }); return { ok: true, ...r }; });
  H('drv:install', () => drivers.installPending());
  H('drv:open', ({ vendor }) => { const u = drivers.VENDOR_PAGES[String(vendor)]; if (!u) return { ok: false }; c.openExternal(u); return { ok: true }; });
  H('clean:analyze', () => clean.analyze(process.env, { custom: (S().clean || {}).custom || [] }));
  H('clean:addDir', async () => { const r = await c.dialog.showOpenDialog(c.panelWin(), { title: 'Escolha uma pasta de CACHE (só o conteúdo dela será limpo)', properties: ['openDirectory'] }); if (r.canceled || !r.filePaths[0]) return { ok: false }; const d = r.filePaths[0]; if (!require('./cachehunt').customOk(d)) return { ok: false, message: 'Essa pasta é importante demais (disco inteiro, Documentos, Downloads, Vídeos, Windows…). Escolha a pasta de cache do programa.' }; const cur = (S().clean || {}).custom || []; if (!cur.includes(d)) settings.set({ clean: { custom: [...cur, d] } }); c.broadcast('settings', settings.forUi()); return { ok: true, dir: d }; });
  H('clean:removeDir', ({ dir }) => { settings.set({ clean: { custom: ((S().clean || {}).custom || []).filter((x) => x !== dir) } }); c.broadcast('settings', settings.forUi()); return { ok: true }; });

  // ---------- notas
  H('notes:list', ({ q } = {}) => notes.list({ q })); H('notes:save', (p) => notes.save(p || {})); H('notes:delete', ({ id }) => ({ ok: true, n: notes.delete(id) })); H('notes:add', ({ text }) => notes.add(String(text || '').slice(0, 20000)));
  H('notes:export', async () => { const r = await c.dialog.showSaveDialog(c.panelWin(), { title: 'Exportar anotações', defaultPath: path.join(c.getPath('documents'), 'zeus-notas.md'), filters: [{ name: 'Markdown', extensions: ['md', 'txt'] }] }); if (r.canceled || !r.filePath) return { ok: false }; fs.writeFileSync(r.filePath, notes.toMarkdown()); return { ok: true, message: 'Notas exportadas para ' + r.filePath }; });

  // ---------- lembretes
  H('reminders:create', (p) => { const r = reminders.create(p || {}); return r.ok ? { ok: true, desc: reminders.describe(r.item) } : r; });
  H('reminders:snooze', ({ id, minutes }) => { const it = reminders.items.find((x) => x.id === id); if (!it) return { ok: false }; reminders.snooze(it, minutes); if (!it.repeat) reminders.cancel(id); return { ok: true }; });
  H('alarms:test', () => { c.showAlert({ title: 'Teste de lembrete', text: 'É assim que o aviso aparece na tela.', type: 'reminder', sound: S().alarms.sound !== false }); try { if (c.reminders && S().alarms.lead !== 0) c.reminders.reminderIn(40, 'Exemplo: aviso com contagem regressiva'); } catch {} return { ok: true }; });

  // ---------- área de transferência
  H('clip:list', (a) => ({ ok: true, items: clipH.list(a || {}), on: S().clip.on !== false, rules: S().clip.rules || [] }));
  H('clip:copy', ({ id }) => { const i = clipH.get(id); if (!i) return { ok: false }; clipH.ignore = i.text; c.clipboardWrite(i.text); return { ok: true, message: 'Copiado.' }; });
  H('clip:pin', ({ id, on, label }) => ({ ok: true, pinned: clipH.pin(id, on, label) })); H('clip:del', ({ id }) => ({ ok: true, n: clipH.delete(id) })); H('clip:clear', () => ({ ok: true, n: clipH.clear() }));
  H('clip:snippet', ({ text, label }) => { const i = clipH.addSnippet(text, label); return i ? { ok: true, item: i } : { ok: false, message: 'Escreva o texto.' }; });
  H('clip:toggle', ({ on }) => { settings.set({ clip: { on: !!on } }); clipH.paused = !on; c.broadcast('settings', settings.forUi()); return { ok: true }; });
  H('clip:link', ({ id, text, copy }) => { const i = id ? clipH.get(id) : null; const raw = i ? i.text : String(text || ''); const r = require('./clipboard').processLink(raw.trim(), S().clip.rules || []); if (!r.ok) return { ok: false, message: 'Isso não parece um link.' }; if (copy) { clipH.ignore = r.link; c.clipboardWrite(r.link); } return { ok: true, ...r }; });
  H('clip:rules', ({ rules }) => { const clean_ = (Array.isArray(rules) ? rules : []).filter((r) => r && r.host && r.param && r.value).slice(0, 30).map((r) => ({ host: String(r.host).slice(0, 80), param: String(r.param).slice(0, 30), value: String(r.value).slice(0, 80) })); settings.set({ clip: { rules: clean_ } }); c.broadcast('settings', settings.forUi()); return { ok: true }; });

  // ---------- perfis (macros)
  H('prof:list', () => ({ ok: true, items: S().profiles || [], types: require('./profiles').TYPES }));
  H('prof:run', async ({ id, confirmed }) => { const p = (S().profiles || []).find((x) => x.id === id); if (!p) return { ok: false, message: 'Perfil não encontrado.' }; if (p.warn && !confirmed) return { ok: false, needsConfirm: true, message: p.warn }; return c.runProfile(p); });
  H('prof:save', ({ profile }) => { const pr = require('./profiles').cleanProfile(profile || {}); const list = [...(S().profiles || [])]; const i = list.findIndex((x) => x.id === pr.id); if (i >= 0) list[i] = pr; else list.push(pr); settings.set({ profiles: list }); c.broadcast('settings', settings.forUi()); return { ok: true, profile: pr }; });
  H('prof:delete', ({ id }) => { settings.set({ profiles: (S().profiles || []).filter((x) => x.id !== id) }); c.broadcast('settings', settings.forUi()); return { ok: true }; });
  H('prof:reset', () => { settings.set({ profiles: require('./profiles').DEFAULTS.map((p) => ({ ...p, steps: p.steps.map((x) => ({ ...x })) })) }); c.broadcast('settings', settings.forUi()); return { ok: true }; });

  // ---------- caixa de ferramentas
  H('term:run', (a) => term.exec({ cmd: a.cmd, shell: a.shell === 'powershell' ? 'powershell' : 'cmd', admin: !!a.admin }));
  H('shot:grab', async () => { const d = await c.screenshotDataUrl(); return d ? { ok: true, dataUrl: d } : { ok: false, message: 'Não consegui capturar a tela.' }; });
  H('shot:save', ({ dataUrl, copy }) => { const m = String(dataUrl || '').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/); if (!m) return { ok: false, message: 'Imagem inválida.' }; const buf = Buffer.from(m[1], 'base64'); if (copy) { c.clipboardImage(buf); return { ok: true, message: 'Imagem copiada.' }; } const dir = path.join(c.getPath('pictures'), 'Assistant Lago'); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'anotado_' + new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + '.png'); fs.writeFileSync(f, buf); c.showItem(f); return { ok: true, message: 'Salvo em ' + f, file: f }; });
  H('rec:chunk', ({ id, b64, name }) => { let r = recs.get(id); if (!r) { const dir = path.join(c.getPath('videos'), 'Assistant Lago'); fs.mkdirSync(dir, { recursive: true }); r = { file: path.join(dir, `gravacao_${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.webm`) }; recs.set(id, r); } if (b64) fs.appendFileSync(r.file, Buffer.from(b64, 'base64')); void name; return { ok: true }; });
  H('rec:end', ({ id }) => { const r = recs.get(id); recs.delete(id); if (!r) return { ok: false }; c.showItem(r.file); return { ok: true, file: r.file, message: 'Gravação salva em ' + r.file }; });
  H('org:pick', async () => { const r = await c.dialog.showOpenDialog(c.panelWin(), { title: 'Escolha a pasta para organizar', properties: ['openDirectory'], defaultPath: c.getPath('downloads') }); return r.canceled || !r.filePaths[0] ? { ok: false } : { ok: true, dir: r.filePaths[0] }; });
  H('org:known', ({ name }) => { const k = { downloads: 'downloads', documentos: 'documents', imagens: 'pictures', videos: 'videos', musicas: 'music', 'area de trabalho': 'desktop' }[require('./text').fold(String(name || ''))]; return k ? { ok: true, dir: c.getPath(k) } : { ok: false }; });
  H('org:preview', async ({ dir, mode }) => { try { const r = await organize.preview(dir, { mode }); lastOrg = { dir, moves: r.moves }; return { ok: true, count: r.moves.length, skipped: r.skipped, summary: r.summary, sample: r.moves.slice(0, 40).map((m) => ({ from: path.basename(m.from), to: path.relative(dir, m.to) })) }; } catch (e) { return { ok: false, message: e.message }; } });
  H('org:run', async () => { if (!lastOrg.moves.length) return { ok: false, message: 'Faça a prévia primeiro.' }; const r = await organize.apply(lastOrg.moves, { logFile: orgLog() }); lastOrg = { moves: [] }; return { ok: true, message: `Organizei ${r.done} arquivo${r.done === 1 ? '' : 's'}${r.failed.length ? `; ${r.failed.length} ficaram onde estavam` : ''}. Dá para desfazer.`, done: r.done }; });
  H('org:undo', () => organize.undo(orgLog()));
  H('rename:run', async () => { if (!lastOrg.moves.length) return { ok: false, message: 'Faça a prévia primeiro.' }; const r = await organize.apply(lastOrg.moves, { logFile: orgLog() }); lastOrg = { moves: [] }; return { ok: true, message: `Renomeei ${r.done} arquivo${r.done === 1 ? '' : 's'}${r.failed.length ? `; ${r.failed.length} não deu` : ''}. Dá para desfazer em Ferramentas.` }; });
  H('rename:preview', async ({ dir, ...o }) => { try { const r = await organize.renamePreview(dir, o); lastOrg = { dir, moves: r.moves }; return { ok: true, count: r.moves.length, sample: r.moves.slice(0, 60).map((m) => ({ from: path.basename(m.from), to: path.basename(m.to) })) }; } catch (e) { return { ok: false, message: e.message }; } });

  // ---------- SpotTube
  H('lib:get', () => ({ ok: true, ...library.all(), now: c.nowPlaying() }));
  H('lib:create', ({ name, tracks }) => ({ ok: true, playlist: library.create(name, tracks) })); H('lib:rename', ({ id, name }) => ({ ok: library.rename(id, name) })); H('lib:delete', ({ id }) => ({ ok: true, n: library.remove(id) }));
  H('lib:add', ({ id, track }) => library.add(id, track)); H('lib:addMany', ({ id, tracks }) => ({ ok: true, n: library.addMany(id, tracks) })); H('lib:remove', ({ id, tid }) => ({ ok: library.removeTrack(id, tid) })); H('lib:move', ({ id, from, to }) => ({ ok: library.move(id, from, to) }));
  H('lib:like', ({ track, on }) => ({ ok: true, liked: library.like(track, on) })); H('lib:clearRecent', () => { library.clearRecent(); return { ok: true }; });
  H('lib:import', async ({ url, id }) => { try { const r = await yt.playlist(url, { fetchImpl: c.fetch }); let p = id ? library.d.playlists.find((x) => x.id === id) : null; if (!p) p = library.create(r.title || 'Lista importada'); const n = library.addMany(p.id, r.tracks); return { ok: true, playlist: p, n, message: `Importei ${n} música${n === 1 ? '' : 's'} para "${p.name}".` }; } catch (e) { return { ok: false, message: e.message }; } });
  H('music:search', async ({ q, limit }) => { try { const l = yt.rankForMusic(await yt.search(String(q || '').slice(0, 120), { fetchImpl: c.fetch, limit: 30 })).slice(0, Math.min(30, limit || 20)); return { ok: true, items: l.map((v) => ({ id: v.id, title: v.title, channel: String(v.channel || '').replace(/ - Topic$/i, ''), duration: v.duration, seconds: v.seconds })) }; } catch (e) { return { ok: false, message: 'Não consegui buscar agora (sem internet?).', items: [] }; } });
  H('player:report', ({ track, state } = {}) => { if (track && track.id) { c.setNowPlaying(track); library.played(track); } if (state === 'stopped') c.setNowPlaying(null); return { ok: true }; });

  // ---------- janela e painel flutuante
  H('win:ensure', ({ w, h }) => c.ensureSize(w, h)); H('win:dock', ({ on }) => { settings.set({ ui: { dock: !!on } }); return { ok: true }; });
  H('widget:set', ({ on }) => c.widgetSet(!!on)); H('widget:state', () => ({ ok: true, on: !!(S().widget || {}).on, ...(S().widget || {}) })); H('widget:compact', ({ compact }) => c.widgetCompact(!!compact)); H('widget:opacity', ({ v }) => { settings.set({ widget: { opacity: Math.max(0.35, Math.min(1, Number(v) || 0.9)) } }); c.widgetApply(); return { ok: true }; });
  void tools;
};
