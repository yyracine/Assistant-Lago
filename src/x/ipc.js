'use strict';
// Canais IPC "x:*" da versão 1.10: arquivos/conversão, texto, produtividade, segurança, sistema, dev. (Janelas, atalhos globais e vigias ficam em ipc2.js.)
const fs = require('fs'); const path = require('path'); const os = require('os'); const crypto = require('crypto');
const { Prod } = require('./prod'); const D = require('./devtools'); const F = require('./files'); const Z = require('./zip'); const C = require('./convert');
const Sec = require('./security'); const Sys = require('./sys'); const W = require('./web'); const M = require('./misc'); const { imagesToPdf } = require('./pdfwrite'); const { buildDocx } = require('./docx');
const { JStore, uid } = require('./store'); const { askAny } = require('../aiorder'); const { formatBytes } = require('../text'); const organize = require('../organize');

const READ_EXT = /\.(pdf|png|jpe?g|webp|gif|bmp|ico|svg|docx?|xlsx?|pptx?|txt|md|html?|csv|json|srt|vtt|ass|zip|zvault|log|rtf|odt)$/i;

module.exports = function registerX(c) {
  const { settings, logger, electron } = c; const { dialog, shell, clipboard, nativeImage, BrowserWindow } = electron;
  const S = () => settings.get(); const X = () => S().x || {};
  const userDir = (...p) => path.join(c.getPath('userData'), ...p);
  const prod = new Prod({ file: userDir('produtividade.json') }); const stats = new Sys.Stats(userDir('estatisticas.json'));
  c.upcomingX = (ms) => prod.upcoming(ms);
  const vault = new Sec.PasswordVault({ file: userDir('cofre-senhas.zpw') }); const index = new F.FileIndex();
  const ctl = new Map(); // cancelamentos por id de tarefa longa
  const panelWin = () => c.panelWin();
  const H = (ch, fn) => c.H('x:' + ch, async (a, e) => { try { const r = await fn(a || {}, e); return r === undefined ? { ok: true } : r; } catch (err) { return { ok: false, message: String((err && err.message) || err) }; } });
  const progress = (id, pct, msg) => c.toPanel('x:progress', { id, pct, msg });
  const ask = async (prompt, o = {}) => { const r = await askAny({ settings, gemini: c.gemini, ollama: c.ollama, cloud: c.cloud, emit: c.emit }, prompt, o); if (!r.ok) throw new Error('Preciso de uma IA para isso. Cole uma chave (Groq, OpenRouter ou Gemini) ou instale uma IA local em Ajustes → IAs e chaves.'); return M.cleanAi(r.text); };
  const buf = (b) => (Buffer.isBuffer(b) ? b : b instanceof ArrayBuffer ? Buffer.from(b) : ArrayBuffer.isView(b) ? Buffer.from(b.buffer, b.byteOffset, b.byteLength) : Buffer.from(b || []));
  const docsDir = (...p) => path.join(c.getPath('documents'), 'Assistant Lago', ...p);
  const okPath = (p) => typeof p === 'string' && path.isAbsolute(p) && !/[\u0000]/.test(p);
  c.prod = prod; c.stats = stats; c.vault = vault; c.index = index; c.ask = ask;
  vault.onLock = (auto) => { c.toPanel('x:pw:locked', { auto }); };

  // ================= janelas de arquivos e utilidades
  H('pick', async ({ mode = 'open', multi = false, filters, title, defaultPath }) => {
    const props = mode === 'dir' ? ['openDirectory', 'createDirectory'] : mode === 'save' ? [] : ['openFile', ...(multi ? ['multiSelections'] : [])];
    const r = mode === 'save' ? await dialog.showSaveDialog(panelWin(), { title, defaultPath, filters }) : await dialog.showOpenDialog(panelWin(), { title, defaultPath, properties: props, filters });
    if (r.canceled) return { ok: false, cancelled: true, paths: [] }; return { ok: true, paths: mode === 'save' ? [r.filePath] : r.filePaths };
  });
  H('fs:read', ({ path: p, max = 400 }) => { if (!okPath(p) || !READ_EXT.test(p)) throw new Error('Tipo de arquivo não permitido.'); const st = fs.statSync(p); if (st.size > max * 1048576) throw new Error(`Arquivo grande demais (${formatBytes(st.size)}).`); return { ok: true, data: fs.readFileSync(p), name: path.basename(p), size: st.size }; });
  H('fs:write', ({ dir, name, data, unique = true }) => { if (!okPath(dir)) throw new Error('Pasta inválida.'); fs.mkdirSync(dir, { recursive: true }); const out = unique ? C.uniquePath(dir, name) : path.join(dir, path.basename(name)); fs.writeFileSync(out, buf(data)); return { ok: true, path: out }; });
  H('fs:stat', ({ path: p }) => { const st = fs.statSync(p); return { ok: true, size: st.size, dir: st.isDirectory(), m: st.mtimeMs, name: path.basename(p) }; });
  H('fs:reveal', ({ path: p }) => { if (okPath(p)) shell.showItemInFolder(p); }); H('fs:open', async ({ path: p }) => { if (!okPath(p)) return { ok: false }; const e = await shell.openPath(p); return { ok: !e, message: e }; });
  H('fs:trash', async ({ paths }) => { let n = 0; for (const p of paths || []) { if (!okPath(p)) continue; try { await shell.trashItem(p); n++; } catch {} } return { ok: true, n, message: `${n} arquivo${n === 1 ? '' : 's'} na Lixeira.` }; });
  H('fs:dirs', () => ({ ok: true, downloads: c.getPath('downloads'), documents: c.getPath('documents'), pictures: c.getPath('pictures'), videos: c.getPath('videos'), music: c.getPath('music'), desktop: c.getPath('desktop') }));
  H('clip:write', ({ text }) => { clipboard.writeText(String(text || '')); if (c.clipH) c.clipH.last = String(text || ''); return { ok: true }; });
  H('clip:writeImage', ({ dataUrl }) => { clipboard.writeImage(nativeImage.createFromDataURL(dataUrl)); return { ok: true }; });
  H('secret:set', ({ key, value }) => { if (!['hibp', 'ytkey'].includes(key)) throw new Error('Chave não permitida.'); settings.setSecret('x_' + key, String(value || '').trim()); return { ok: true, has: settings.hasSecret('x_' + key) }; });
  H('secret:has', ({ key }) => ({ ok: true, has: settings.hasSecret('x_' + key) }));

  // ================= conversão
  H('conv:caps', async () => ({ ok: true, ffmpeg: C.findFfmpeg(settings), word: await C.wordAvailable().catch(() => false), soffice: C.findSoffice(), presets: Object.entries(C.FF_PRESETS).map(([id, p]) => ({ id, label: p.label, ext: p.ext })), win: process.platform === 'win32' }));
  H('conv:imgs2pdf', ({ jpegs, out, dir, name, size, margin, title }) => { const pages = (jpegs || []).map((j) => ({ jpeg: buf(j) })); const pdf = imagesToPdf(pages, { size: size || 'a4', margin: margin == null ? 24 : margin, title }); const o = out || C.uniquePath(dir, name || 'imagens.pdf'); fs.writeFileSync(o, pdf); stats.add('conversions'); return { ok: true, path: o, pages: pages.length, message: `PDF criado com ${pages.length} página${pages.length === 1 ? '' : 's'}.` }; });
  H('conv:docx', ({ blocks, out, dir, name, title }) => { const bl = (blocks || []).map((b) => (b.type === 'img' ? { ...b, data: buf(b.data) } : b)); const o = out || C.uniquePath(dir, name || 'documento.docx'); fs.writeFileSync(o, buildDocx(bl, { title })); stats.add('conversions'); return { ok: true, path: o, message: 'Documento do Word criado.' }; });
  H('conv:office', async ({ file, kind = 'pdf', dir }) => { // docx/xlsx/pptx/odt → pdf (Word ou LibreOffice) | pdf → docx (Word)
    if (!okPath(file)) throw new Error('Arquivo inválido.'); const outDir = C.outDirFor(file, dir); const ext = path.extname(file).toLowerCase(); const out = C.uniquePath(outDir, path.basename(file, ext) + '.' + kind);
    if (kind === 'pdf' && /\.(txt|md|html?|csv|log)$/i.test(ext)) return printText(file, out);
    const word = await C.wordAvailable().catch(() => false);
    if (word && /\.(docx?|rtf|odt|txt|pdf)$/i.test(ext) && !(kind === 'pdf' && ext === '.pdf')) { const r = await C.wordConvert(file, out, kind); if (r.ok) { stats.add('conversions'); return { ...r, path: out }; } }
    const so = C.findSoffice(); if (so) { const r = await C.sofficeConvert(so, file, outDir, kind); if (r.ok) { stats.add('conversions'); return { ...r, path: r.out }; } return r; }
    return { ok: false, message: kind === 'pdf' ? 'Para converter Word/Excel/PowerPoint em PDF preciso do Microsoft Office ou do LibreOffice (grátis) instalado.' : 'Para esse formato preciso do Microsoft Word ou do LibreOffice instalado.' };
  });
  async function printText(file, out) { // texto/markdown/html → PDF pelo próprio Chromium
    const raw = fs.readFileSync(file, 'utf8'); const ext = path.extname(file).toLowerCase(); const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); let body;
    if (/\.html?$/.test(ext)) body = raw; else if (ext === '.md') body = esc(raw).replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h1>$1</h1>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/^[-*] (.*)$/gm, '<li>$1</li>').replace(/\n\n/g, '<br><br>'); else body = `<pre style="white-space:pre-wrap;font:13px Consolas,monospace">${esc(raw)}</pre>`;
    const html = `<!doctype html><meta charset="utf-8"><style>body{font:14px Segoe UI,Arial;line-height:1.5;margin:0}code{background:#eee;padding:1px 4px}</style>${body}`; const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    try { await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)); const pdf = await win.webContents.printToPDF({ pageSize: 'A4', margins: { marginType: 'default' }, printBackground: true }); fs.writeFileSync(out, pdf); } finally { win.destroy(); }
    stats.add('conversions'); return { ok: true, path: out, message: 'PDF criado.' };
  }
  H('conv:media', async ({ file, kind, dir, gpu, crf, id = 'media' }) => {
    const bin = C.findFfmpeg(settings); if (!bin) return { ok: false, needFfmpeg: true, message: 'Para converter áudio e vídeo preciso do FFmpeg. Clique em “Instalar FFmpeg” (usa o winget) ou aponte o ffmpeg.exe.' }; const p = C.FF_PRESETS[kind]; if (!p || !okPath(file)) throw new Error('Pedido inválido.');
    const out = C.uniquePath(C.outDirFor(file, dir), path.basename(file, path.extname(file)) + (['mp4small'].includes(kind) ? ' (menor)' : '') + '.' + p.ext); const ac = new AbortController(); ctl.set(id, ac);
    const r = await C.runFfmpeg(bin, C.ffmpegArgs(kind, file, out, { gpu, crf }), { onProgress: (x) => progress(id, x, ''), signal: ac.signal }); ctl.delete(id); if (r.ok) stats.add('conversions'); else try { fs.unlinkSync(out); } catch {} return { ...r, path: r.ok ? out : undefined };
  });
  H('conv:cancel', ({ id }) => { const a = ctl.get(id); if (a) a.abort(); return { ok: true }; });
  H('conv:ffmpegPath', ({ path: p }) => { if (p && !fs.existsSync(p)) throw new Error('Esse arquivo não existe.'); settings.set({ convert: { ffmpegPath: p || '' } }); return { ok: true }; });
  H('conv:ffmpegInstall', async () => { const P = require('../powershell'); c.toast('Instalando o FFmpeg pelo winget… isso pode levar alguns minutos.'); const r = await P.run('winget', ['install', '--id', 'Gyan.FFmpeg', '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements'], { timeout: 15 * 60000 }); return r.code === 0 ? { ok: true, message: 'FFmpeg instalado. Feche e abra o Assistant Lago para ele ser encontrado (ou clique em verificar).' } : { ok: false, message: 'Não consegui instalar: ' + String(r.stdout || r.stderr).trim().split('\n').slice(-1)[0].slice(0, 140) }; });
  H('conv:ico', ({ pngs, out }) => { const ico = C.icoFromPngs((pngs || []).map((p) => ({ size: p.size, png: buf(p.png) }))); fs.writeFileSync(out, ico); return { ok: true, path: out }; });
  H('conv:sendto', async ({ on }) => (on ? C.installSendTo({ exe: process.execPath, appPath: c.appPath, packaged: electron.app.isPackaged }) : C.removeSendTo()));
  H('conv:selection', async () => ({ ok: true, files: await C.explorerSelection() }));
  H('subs:convert', ({ text, to, shift }) => { const cues = D.parseSubs(text); if (!cues.length) throw new Error('Não achei legendas nesse texto.'); return { ok: true, out: D.subsTo(cues, to, { shift: +shift || 0 }), count: cues.length }; });
  H('subs:file', ({ file, to, shift, dir }) => { const cues = D.parseSubs(fs.readFileSync(file, 'utf8')); if (!cues.length) throw new Error('Não achei legendas nesse arquivo.'); const o = C.uniquePath(C.outDirFor(file, dir), path.basename(file, path.extname(file)) + '.' + to); fs.writeFileSync(o, (to === 'srt' || to === 'vtt' || to === 'txt' ? '﻿' : '') + D.subsTo(cues, to, { shift: +shift || 0 })); stats.add('conversions'); return { ok: true, path: o, count: cues.length }; });
  H('hash:file', async ({ file }) => { const out = {}; for (const a of ['md5', 'sha1', 'sha256']) out[a] = await new Promise((res, rej) => { const h = crypto.createHash(a); fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); }); return { ok: true, hashes: out, size: fs.statSync(file).size }; });

  // ================= compactar / extrair / cofre / metadados
  H('zip:make', async ({ paths, out, id = 'zip' }) => { const r = await F.compress(paths, out, { onProgress: (p) => progress(id, p.done / Math.max(1, p.total), p.name) }); return { ok: true, path: out, files: r.files, bytes: r.bytes, message: `ZIP criado: ${r.files} arquivos, ${formatBytes(r.bytes)}.` }; });
  H('zip:list', ({ file }) => ({ ok: true, items: Z.readDirectory(file).map((i) => ({ name: i.name, size: i.usize, dir: i.dir })).slice(0, 2000) }));
  H('zip:extract', ({ file, dest }) => { const r = Z.unzipTo(file, dest); return { ok: true, ...r, message: `${r.files} arquivos extraídos.` }; });
  H('vault:enc', async ({ file, password, removeOriginal, id = 'vault' }) => { const r = await F.encryptFile(file, password, { onProgress: (p) => progress(id, p, '') }); if (removeOriginal) { try { await shell.trashItem(file); } catch {} } return { ok: true, path: r.out, message: 'Arquivo cifrado. Guarde a senha: sem ela não dá para abrir.' }; });
  H('vault:dec', async ({ file, password, dir }) => { const r = await F.decryptFile(file, password, dir || path.dirname(file)); return { ok: true, path: r.out, message: 'Arquivo aberto.' }; });
  H('meta:info', ({ file }) => { const b = fs.readFileSync(file); if (b[0] === 0xff && b[1] === 0xd8) return { ok: true, kind: 'jpeg', ...F.exifInfo(b) }; return { ok: true, kind: path.extname(file).slice(1) }; });
  H('meta:strip', ({ file, dir }) => { const ext = path.extname(file).toLowerCase(); const out = C.uniquePath(C.outDirFor(file, dir), path.basename(file, ext) + ' (limpo)' + ext); let removed = 0; if (/\.jpe?g$/.test(ext)) { const r = F.stripJpeg(fs.readFileSync(file)); fs.writeFileSync(out, r.data); removed = r.removed; } else if (ext === '.png') { const r = F.stripPng(fs.readFileSync(file)); fs.writeFileSync(out, r.data); removed = r.removed; } else if (/\.(docx|xlsx|pptx)$/.test(ext)) { removed = F.stripOffice(file, out).removed; } else throw new Error('Use JPG, PNG, DOCX, XLSX ou PPTX.'); return { ok: true, path: out, removed, message: 'Cópia sem dados pessoais criada (o original não foi alterado).' }; });

  // ================= busca, duplicados, espaço
  H('find:build', async () => { const x = X(); const roots = [...new Set([c.getPath('desktop'), c.getPath('documents'), c.getPath('downloads'), c.getPath('pictures'), c.getPath('videos'), c.getPath('music'), ...((x.search && x.search.roots) || [])])].filter((d) => fs.existsSync(d)); const r = await index.build(roots, { onProgress: (n) => c.toPanel('x:find:progress', { n }) }); return { ...r, roots, message: r.ok ? `Indexei ${r.count.toLocaleString('fr-FR')} itens.` : r.message }; });
  H('find:status', () => ({ ok: true, count: index.items.length, building: index.building, at: index.builtAt, roots: index.roots }));
  H('find:search', async ({ q, kind }) => { if (!index.items.length && !index.building) await index.build([c.getPath('desktop'), c.getPath('documents'), c.getPath('downloads'), c.getPath('pictures'), c.getPath('videos'), c.getPath('music')].filter((d) => fs.existsSync(d))); return { ok: true, items: index.search(q, { kind }), count: index.items.length }; });
  H('dup:scan', async ({ dirs, minKb = 100, id = 'dup' }) => { const ac = new AbortController(); ctl.set(id, ac); const r = await F.findDuplicates(dirs, { minSize: minKb * 1024, onProgress: (p) => c.toPanel('x:find:progress', { id, ...p }), isCancelled: () => ac.signal.aborted }); ctl.delete(id); return { ok: true, ...r }; });
  H('space:scan', async ({ dir }) => ({ ok: true, ...(await F.diskUsage(dir, { onProgress: (p) => c.toPanel('x:find:progress', { id: 'space', ...p }) })) }));

  // ================= regras de organização
  const rules = () => (prod.d.orgRules = prod.d.orgRules || []);
  H('rules:list', () => ({ ok: true, rules: rules(), watch: (X().orgWatch || {}) }));
  H('rules:save', ({ rules: r, watchDir, watchOn }) => { prod.d.orgRules = (r || []).map((x) => ({ id: x.id || uid(), name: String(x.name || '').slice(0, 40), ext: String(x.ext || ''), contains: String(x.contains || ''), dest: String(x.dest || ''), byMonth: !!x.byMonth, on: x.on !== false })).filter((x) => x.dest); prod.save(); if (watchDir !== undefined || watchOn !== undefined) settings.set({ x: { orgWatch: { dir: watchDir || (X().orgWatch || {}).dir || c.getPath('downloads'), on: !!watchOn } } }); c.rulesChanged && c.rulesChanged(); return { ok: true }; });
  H('rules:preview', async ({ dir }) => { const moves = await F.ruleMoves(dir, rules(), { safeDir: organize.safeDir, minAgeMs: 30000 }); return { ok: true, moves, summary: moves.reduce((a, m) => { a[m.group] = (a[m.group] || 0) + 1; return a; }, {}) }; });
  H('rules:run', async ({ moves }) => { const r = await organize.apply(moves, { logFile: userDir('organizar-ultimo.json') }); stats.add('organized', r.done); return { ok: true, ...r, message: `${r.done} arquivo${r.done === 1 ? '' : 's'} organizado${r.done === 1 ? '' : 's'}.` }; });

  // ================= backup
  const jobs = () => (prod.d.backups = prod.d.backups || []);
  H('backup:list', () => ({ ok: true, jobs: jobs() }));
  H('backup:save', ({ job }) => { const j = { id: job.id || uid(), name: String(job.name || 'Backup').slice(0, 40), src: (job.src || []).filter(okPath), dest: String(job.dest || ''), mode: ['incremental', 'espelho', 'zip'].includes(job.mode) ? job.mode : 'incremental', exclude: String(job.exclude || 'node_modules,.git,*.tmp,Thumbs.db'), keep: Math.max(0, Math.min(50, job.keep | 0)), schedule: job.schedule || { type: 'manual' }, lastRun: job.lastRun || 0, last: job.last || null }; if (!j.src.length || !okPath(j.dest)) throw new Error('Escolha as pastas de origem e o destino.'); const i = jobs().findIndex((x) => x.id === j.id); if (i >= 0) jobs()[i] = { ...jobs()[i], ...j }; else jobs().push(j); prod.save(); return { ok: true, job: j }; });
  H('backup:remove', ({ id }) => { prod.d.backups = jobs().filter((j) => j.id !== id); prod.save(); return { ok: true }; });
  async function runBackupJob(j, manual) { const ac = new AbortController(); ctl.set('bk' + j.id, ac); try { const r = await F.runBackup(j, { onProgress: (p) => progress('bk' + j.id, p.done / Math.max(1, p.total || 1), p.name || ''), isCancelled: () => ac.signal.aborted }); j.lastRun = Date.now(); j.last = { at: j.lastRun, copied: r.copied, skipped: r.skipped, bytes: r.bytes, errors: r.errors.length, ok: !r.errors.length }; prod.save(); stats.add('backups'); const msg = `Backup “${j.name}”: ${r.copied} copiados, ${r.skipped} iguais${r.errors.length ? `, ${r.errors.length} erros` : ''}.`; if (!manual) c.toast(msg); return { ok: true, ...r, message: msg }; } catch (e) { j.last = { at: Date.now(), ok: false, error: e.message }; j.lastRun = Date.now(); prod.save(); if (!manual) c.toast(`Backup “${j.name}” falhou: ${e.message}`, 'erro'); throw e; } finally { ctl.delete('bk' + j.id); } }
  H('backup:run', async ({ id }) => { const j = jobs().find((x) => x.id === id); if (!j) throw new Error('Backup não encontrado.'); return runBackupJob(j, true); });
  H('backup:cancel', ({ id }) => { const a = ctl.get('bk' + id); if (a) a.abort(); return { ok: true }; });
  c.runAllBackups = async () => { let n = 0; for (const j of jobs()) { try { await runBackupJob(j, true); n++; } catch {} } return n; };
  c.runDueBackups = async () => { for (const j of jobs()) if (F.backupDue(j)) { try { await runBackupJob(j, false); } catch {} } };

  // ================= texto
  H('text:op', ({ op, text }) => { const f = D.TEXT_OPS[op]; if (!f) throw new Error('Operação desconhecida.'); return { ok: true, out: f(String(text || '')) }; });
  H('text:count', ({ text }) => ({ ok: true, ...D.countText(text) }));
  H('text:ai', async ({ mode, text }) => ({ ok: true, out: await ask(M.buildTextPrompt(mode, text)) }));
  H('text:summarize', async ({ url, file }) => { let t, title = ''; if (url) { const r = await W.pageText(url, c.fetch); t = r.text; title = r.title; } else if (file) { t = fs.readFileSync(file, 'utf8'); title = path.basename(file); } else throw new Error('Dê um link ou um arquivo de texto.'); if (t.length < 80) throw new Error('Quase não achei texto nessa página.'); return { ok: true, title, out: await ask(M.buildTextPrompt('resumir', t.slice(0, 9000)), {}) }; });
  H('snip:list', () => ({ ok: true, items: prod.d.snippets }));
  H('snip:add', ({ key, text }) => ({ ok: true, item: prod.addSnippet(key, text) })); H('snip:remove', ({ id }) => { prod.removeSnippet(id); return { ok: true }; });
  H('snip:expand', ({ key }) => { const t = prod.expand(key, { clip: clipboard.readText() }); return t == null ? { ok: false, message: 'Não existe essa abreviação.' } : { ok: true, out: t }; });
  H('snip:copy', ({ id }) => { const s = prod.d.snippets.find((x) => x.id === id); if (!s) throw new Error('Não achei.'); s.uses++; prod.save(); const t = prod.fill(s.text, { clip: clipboard.readText() }); clipboard.writeText(t); if (c.clipH) c.clipH.last = t; return { ok: true, message: 'Copiado. Cole onde quiser (Ctrl+V).' }; });

  // ================= produtividade
  H('tasks:list', ({ filter }) => ({ ok: true, items: prod.listTasks({ filter }), summary: prod.todaySummary().text }));
  H('tasks:add', async (a) => { const t = prod.addTask(a); if (a.remind && t.due) { try { const at = new Date(t.due + 'T' + (t.time || '09:00') + ':00').getTime(); if (at > Date.now()) c.reminders.add({ type: 'reminder', text: t.title, at }); } catch {} } return { ok: true, item: t }; });
  H('tasks:update', ({ id, patch }) => ({ ok: true, item: prod.updateTask(id, patch || {}) })); H('tasks:toggle', ({ id }) => ({ ok: true, item: prod.toggleTask(id) })); H('tasks:remove', ({ id }) => { prod.removeTask(id); return { ok: true }; }); H('tasks:clear', () => { prod.clearDone(); return { ok: true }; });
  H('goals:get', () => ({ ok: true, goals: prod.goals() })); H('goals:set', ({ i, text }) => ({ ok: true, goals: prod.setGoal(i, text) })); H('goals:toggle', ({ id }) => ({ ok: true, goals: prod.toggleGoal(id) }));
  H('habits:list', () => ({ ok: true, items: prod.habits() })); H('habits:add', ({ name, icon }) => { prod.addHabit(name, icon); return { ok: true, items: prod.habits() }; }); H('habits:remove', ({ id }) => { prod.removeHabit(id); return { ok: true, items: prod.habits() }; }); H('habits:toggle', ({ id, date }) => { prod.toggleHabit(id, date); return { ok: true, items: prod.habits() }; });
  H('agenda:list', ({ days = 45 }) => ({ ok: true, items: prod.agenda(new Date(), days), all: prod.d.agenda })); H('agenda:add', (a) => ({ ok: true, item: prod.addEvent(a) })); H('agenda:remove', ({ id }) => { prod.removeEvent(id); return { ok: true }; });
  H('pomo:state', () => ({ ok: true, ...prod.pomoState() })); H('pomo:start', ({ phase }) => ({ ok: true, ...prod.pomoStart(phase || 'work') })); H('pomo:pause', () => ({ ok: true, ...prod.pomoPause() })); H('pomo:stop', () => ({ ok: true, ...prod.pomoStop() })); H('pomo:skip', () => ({ ok: true, ...prod.pomoSkip() })); H('pomo:cfg', (p) => { prod.setPomoCfg(p); return { ok: true, ...prod.pomoState() }; });
  H('well:get', () => ({ ok: true, w: prod.wellness() })); H('well:set', (w) => ({ ok: true, w: prod.setWellness(w) }));
  H('timers:list', () => ({ ok: true, items: prod.timersView() })); H('timers:add', ({ seconds, label }) => ({ ok: true, item: prod.addTimer(seconds, label) })); H('timers:cancel', ({ id }) => { prod.cancelTimer(id); return { ok: true }; });
  H('money:get', ({ month }) => ({ ok: true, ...prod.moneySummary(month) })); H('money:add', (a) => ({ ok: true, item: prod.addMoney(a) })); H('money:remove', ({ id }) => { prod.removeMoney(id); return { ok: true }; });
  H('check:list', () => ({ ok: true, items: prod.checklists() })); H('check:new', ({ name, from }) => ({ ok: true, item: prod.newChecklist(name, from) })); H('check:item', ({ id, i, done }) => ({ ok: true, item: prod.checkItem(id, i, done) })); H('check:add', ({ id, t }) => ({ ok: true, item: prod.addCheckItem(id, t) })); H('check:remove', ({ id }) => { prod.removeChecklist(id); return { ok: true }; });
  H('links:list', () => ({ ok: true, items: prod.d.links })); H('links:add', (a) => ({ ok: true, item: prod.addLink(a) })); H('links:remove', ({ id }) => { prod.removeLink(id); return { ok: true }; });
  H('links:copy', ({ id, short }) => { const l = prod.useLink(id); const t = short && l.short ? l.short : l.url; clipboard.writeText(t); if (c.clipH) c.clipH.last = t; return { ok: true, item: l, message: 'Link copiado (usos: ' + l.uses + ').' }; });
  H('links:short', async ({ id }) => { const l = prod.d.links.find((x) => x.id === id); if (!l) throw new Error('Link não encontrado.'); const s = await W.shorten(l.url, c.fetch); prod.setShort(id, s); return { ok: true, short: s }; });
  H('shop:list', () => ({ ok: true, items: c.lists ? c.lists.get('compras') : [] }));
  H('recipes:ask', async ({ q }) => { const out = await ask(M.buildTextPrompt('receita', q)); return { ok: true, out }; }); H('recipes:save', ({ title, text }) => { prod.d.recipes.unshift({ id: uid(), title: String(title).slice(0, 80), text: String(text).slice(0, 8000), at: Date.now() }); prod.d.recipes.length = Math.min(prod.d.recipes.length, 100); prod.save(); return { ok: true }; }); H('recipes:list', () => ({ ok: true, items: prod.d.recipes })); H('recipes:remove', ({ id }) => { prod.d.recipes = prod.d.recipes.filter((r) => r.id !== id); prod.save(); return { ok: true }; });
  H('cmds:list', () => ({ ok: true, items: prod.d.cmds })); H('cmds:save', ({ name, cmd, id }) => { if (!String(cmd || '').trim()) throw new Error('Escreva o comando.'); const i = id && prod.d.cmds.find((x) => x.id === id); if (i) Object.assign(i, { name, cmd }); else prod.d.cmds.push({ id: uid(), name: String(name || cmd).slice(0, 60), cmd: String(cmd).slice(0, 500) }); prod.save(); return { ok: true, items: prod.d.cmds }; }); H('cmds:remove', ({ id }) => { prod.d.cmds = prod.d.cmds.filter((x) => x.id !== id); prod.save(); return { ok: true, items: prod.d.cmds }; });

  // ================= segurança
  H('pw:status', () => ({ ok: true, exists: vault.exists(), unlocked: vault.unlocked() })); H('pw:create', ({ master }) => { vault.create(master); return { ok: true }; }); H('pw:unlock', ({ master }) => { vault.unlock(master); return { ok: true }; }); H('pw:lock', () => { vault.lock(); return { ok: true }; });
  H('pw:list', ({ q }) => ({ ok: true, items: vault.list(q) })); H('pw:get', ({ id }) => ({ ok: true, item: vault.get(id) })); H('pw:save', (e) => ({ ok: true, ...vault.save(e) })); H('pw:remove', ({ id }) => { vault.remove(id); return { ok: true }; }); H('pw:change', ({ old, next }) => { vault.change(old, next); return { ok: true }; });
  H('pw:import', ({ text }) => ({ ok: true, n: vault.importCsv(text) }));
  H('pw:copy', ({ id, what = 'pass' }) => { const it = vault.get(id); const t = what === 'user' ? it.user : it.pass; clipboard.writeText(t); if (c.clipH) c.clipH.last = t; if (what === 'pass') { clearTimeout(vault._clr); vault._clr = setTimeout(() => { try { if (clipboard.readText() === t) clipboard.clear(); } catch {} }, 30000); } return { ok: true, message: what === 'pass' ? 'Senha copiada — some da área de transferência em 30 s.' : 'Usuário copiado.' }; });
  H('pw:gen', (o) => { const p = D.passwordGen(o); return { ok: true, pass: p, ...D.passwordScore(p) }; }); H('pw:score', ({ pass }) => ({ ok: true, ...D.passwordScore(pass) }));
  H('leak:pw', async ({ pass }) => { const n = await Sec.pwnedPassword(pass, c.fetch); return { ok: true, count: n, message: n ? `Essa senha apareceu ${n.toLocaleString('fr-FR')} vezes em vazamentos. Troque-a.` : 'Essa senha não aparece em vazamentos conhecidos.' }; });
  H('leak:vault', async () => { const out = []; for (const it of vault.list()) { const full = vault.get(it.id); try { const n = await Sec.pwnedPassword(full.pass, c.fetch); if (n) out.push({ id: it.id, site: it.site, user: it.user, count: n }); } catch (e) { throw e; } await new Promise((r) => setTimeout(r, 120)); } return { ok: true, bad: out, message: out.length ? `${out.length} senha(s) do cofre apareceram em vazamentos.` : 'Nenhuma senha do cofre aparece em vazamentos conhecidos.' }; });
  H('leak:email', async ({ email }) => { const l = await Sec.pwnedAccount(email, settings.secret('x_hibp'), c.fetch); return { ok: true, breaches: l, message: l.length ? `Esse e-mail aparece em ${l.length} vazamento(s).` : 'Esse e-mail não aparece em vazamentos conhecidos.' }; });
  H('susp:scan', async () => ({ ok: true, items: await Sec.suspiciousScan() })); H('net:users', async () => ({ ok: true, items: await Sec.netUsers() })); H('ports:list', async () => ({ ok: true, items: await Sec.openPorts() }));
  H('lock:now', async () => { await Sec.lockScreen(); return { ok: true }; });

  // ================= sistema
  H('sys:health', async () => ({ ok: true, ...(await Sys.health()) })); H('sys:plans', async () => ({ ok: true, plans: await Sys.listPlans(), presets: Sys.PLANS })); H('sys:setPlan', ({ guid }) => Sys.setPlan(guid));
  H('sys:wingetList', async () => ({ ok: true, items: await Sys.wingetList() })); H('sys:wingetUp', async ({ id }) => { const r = await Sys.wingetUpgrade(id); stats.add('updates', id ? 1 : 3); return r; });
  H('sys:repairs', () => ({ ok: true, items: Sys.REPAIRS.map(({ id, label, admin, mins, reboot }) => ({ id, label, admin, mins, reboot })) })); H('sys:repair', ({ id }) => Sys.runRepair(id));
  H('sys:updInfo', () => ({ ok: true, ...Sys.updateCacheInfo() })); H('sys:updClean', () => Sys.cleanUpdates({}));
  H('sys:restore', ({ desc }) => Sys.restorePoint(desc)); H('sys:netdiag', async () => ({ ok: true, ...(await Sys.netDiag()) })); H('sys:report', ({ month }) => ({ ok: true, ...stats.report(month) }));
  H('stats:add', ({ key, n }) => { if (/^[a-zA-Z]{2,20}$/.test(String(key))) stats.add(key, +n || 1); return { ok: true }; });
  H('usage:report', ({ days }) => ({ ok: true, ...c.usage.report(days || 7), running: c.usage.running() })); H('usage:toggle', ({ on }) => { settings.set({ x: { usage: { on: !!on } } }); if (on) c.usage.start(); else c.usage.stop(); return { ok: true, running: c.usage.running() }; });

  // ================= desenvolvedor
  H('dev:run', ({ tool, a, b, c: c3 }) => {
    switch (tool) {
      case 'hash': return { ok: true, out: D.hashes(a) }; case 'b64enc': return { ok: true, out: D.b64.enc(a) }; case 'b64dec': return { ok: true, out: D.b64.dec(a) };
      case 'urlenc': return { ok: true, out: encodeURIComponent(a) }; case 'urldec': return { ok: true, out: decodeURIComponent(a) };
      case 'json': return { ok: true, out: D.jsonTool(a, b) }; case 'jwt': return { ok: true, out: JSON.stringify(D.jwtDecode(a), null, 2) };
      case 'regex': return { ok: true, out: D.regexTest(a, b || 'g', c3 || '') }; case 'ts': return { ok: true, out: D.timestamp(a) }; case 'color': return { ok: true, out: D.colorConv(a) };
      case 'uuid': return { ok: true, out: Array.from({ length: Math.min(20, +a || 1) }, () => D.uuid()).join('\n') }; case 'lorem': return { ok: true, out: D.lorem(+a || 50) };
      default: throw new Error('Ferramenta desconhecida.');
    }
  });
  H('calc', ({ expr }) => ({ ok: true, out: D.calc(expr) })); H('unit', ({ cat, v, from, to }) => ({ ok: true, out: D.convertUnit(cat, v, from, to) })); H('units:list', () => ({ ok: true, units: Object.fromEntries(Object.entries(D.UNITS).map(([k, v]) => [k, Object.keys(v.u)])), temp: ['C', 'F', 'K'] }));
  H('http', async (a) => ({ ok: true, ...(await W.httpRequest(a, c.fetch)) }));
  H('qr', async ({ text, size = 280 }) => { let qr; try { qr = require('qrcode'); } catch { throw new Error('O gerador de QR Code (pacote qrcode) não está instalado. Rode npm install.'); } return { ok: true, dataUrl: await qr.toDataURL(String(text || ' ').slice(0, 2000), { margin: 2, width: size, errorCorrectionLevel: 'M' }) }; });
  H('logs:read', ({ file, tail = 400 }) => { const st = fs.statSync(file); const len = Math.min(st.size, 1500000); const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, st.size - len); fs.closeSync(fd); const lines = b.toString('utf8').split(/\r?\n/); return { ok: true, lines: lines.slice(-Math.min(5000, tail)), total: lines.length, size: st.size }; });
  H('logs:explain', async ({ text }) => ({ ok: true, out: await ask(`Explique en français, simplement (8 lignes maximum), ce que montrent ces journaux, quels sont les problèmes les plus importants et quoi faire. N'invente rien qui ne soit pas dans le texte.\n\n${String(text).slice(0, 7000)}`, { preferLocal: true }) }));
  H('logs:windows', async ({ kind = 'erros', hours = 24 }) => { const P = require('../powershell'); const lvl = kind === 'erros' ? '1,2' : '1,2,3'; const r = await P.ps(`Get-WinEvent -FilterHashtable @{LogName='System','Application'; Level=${lvl}; StartTime=(Get-Date).AddHours(-${Math.min(168, +hours || 24)})} -MaxEvents 200 -ErrorAction SilentlyContinue | ForEach-Object { '[' + $_.TimeCreated.ToString('dd/MM HH:mm') + '] ' + $_.LevelDisplayName + ' | ' + $_.ProviderName + ' (id ' + $_.Id + '): ' + (($_.Message -split "\`n")[0]) } | Out-String -Width 300`, { timeout: 40000 }); return { ok: true, lines: String(r.stdout || '').split(/\r?\n/).filter(Boolean) }; });
};
