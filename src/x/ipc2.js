'use strict';
// 1.10 — serviços em segundo plano (agenda, pausas, backup, preços, chuva, proximidade…), atalhos globais, janelas de sobreposição, ícone, servidor do celular.
const fs = require('fs'); const path = require('path'); const os = require('os');
const P = require('../powershell'); const { spawn } = require('child_process'); const Sec = require('./security'); const W = require('./web'); const M = require('./misc'); const Wt = require('./watch'); const C = require('./convert'); const Sys = require('./sys'); const D = require('./devtools');
const { uid } = require('./store'); const { ymd } = require('./prod');

// Ctrl+Alt+Shift evita roubar o AltGr do teclado ABNT2 (Ctrl+Alt+letra digita símbolos)
const DEFAULT_HOT = { expand: 'Ctrl+Alt+Shift+E', fix: 'Ctrl+Alt+Shift+F', translate: 'Ctrl+Alt+Shift+T', rewrite: 'Ctrl+Alt+Shift+R', dictate: 'Ctrl+Alt+Shift+D', convert: 'Ctrl+Alt+Shift+P', search: 'Ctrl+Alt+Shift+S', pomo: 'Ctrl+Alt+Shift+O', privacy: 'Ctrl+Alt+Shift+X', draw: 'Ctrl+Alt+Shift+A', task: 'Ctrl+Alt+Shift+N' };
const HOT_LABELS = { expand: 'Expandir abreviação selecionada', fix: 'Corrigir texto selecionado (IA)', translate: 'Traduzir texto selecionado (IA)', rewrite: 'Reescrever texto selecionado (menu)', dictate: 'Ditado em qualquer programa', convert: 'Converter arquivo selecionado no Explorer', search: 'Buscar arquivos', pomo: 'Pomodoro: iniciar/pausar', privacy: 'Modo privacidade', draw: 'Desenhar na tela', task: 'Nova tarefa rápida' };

// ---- ajudante persistente para enviar teclas (espera você soltar Ctrl/Alt/Shift antes; fecha sozinho após 5 min parado)
class KeyHelper {
  constructor() { this.p = null; this.q = []; this.idle = null; this.buf = ''; }
  _ensure() {
    if (this.p || process.platform !== 'win32') return;
    const sc = String.raw`Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;using System.Runtime.InteropServices;public class ZK2{[DllImport("user32.dll")]public static extern short GetAsyncKeyState(int k);public static bool D(int k){return (GetAsyncKeyState(k)&0x8000)!=0;}}
'@
[Console]::Out.WriteLine('ready')
while(($l=[Console]::In.ReadLine()) -ne $null){try{$t=0;while($t -lt 40 -and ([ZK2]::D(17) -or [ZK2]::D(18) -or [ZK2]::D(16) -or [ZK2]::D(91) -or [ZK2]::D(92))){Start-Sleep -Milliseconds 25;$t++};$k=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($l));[System.Windows.Forms.SendKeys]::SendWait($k);[Console]::Out.WriteLine('ok')}catch{[Console]::Out.WriteLine('err')}}`;
    this.p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', P.psEncode(sc)], { windowsHide: true }); this.buf = '';
    this.p.stdout.on('data', (d) => { this.buf += d; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (l === 'ok' || l === 'err') { const w = this.q.shift(); if (w) w(l === 'ok'); } } });
    const done = () => { this.p = null; for (const w of this.q.splice(0)) w(false); }; this.p.on('close', done); this.p.on('error', done);
  }
  send(keys) { return new Promise((res) => { if (process.platform !== 'win32') return res(false); this._ensure(); if (!this.p) return res(false); const to = setTimeout(() => res(false), 6000); this.q.push((ok) => { clearTimeout(to); res(ok); }); try { this.p.stdin.write(Buffer.from(keys, 'utf8').toString('base64') + '\n'); } catch { res(false); } clearTimeout(this.idle); this.idle = setTimeout(() => this.stop(), 300000); if (this.idle.unref) this.idle.unref(); }); }
  stop() { if (this.p) { try { this.p.stdin.end(); this.p.kill(); } catch {} this.p = null; } }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = function startX(c) {
  const { settings, electron, prod, stats, vault } = c; const { BrowserWindow, globalShortcut, clipboard, nativeImage, screen, shell, ipcMain } = electron;
  const S = () => settings.get(); const X = () => S().x || {}; const userDir = (...p) => path.join(c.getPath('userData'), ...p);
  const keys = new KeyHelper(); let tickTimer = null; let n = 0; let timerIv = null; let drawWin = null, keysWin = null, keyProc = null, privacyOn = false; const cool = {}; const usage = new Wt.UsageTracker({ file: userDir('tempo-de-uso.json') }); c.usage = usage;
  const prox = new Sec.Proximity({ misses: 3 }); const seenNotifs = new Set(); let ramHigh = 0; let hogPrev = null; let dictOff = null;
  const H = (ch, fn) => c.H('x:' + ch, async (a, e) => { try { const r = await fn(a || {}, e); return r === undefined ? { ok: true } : r; } catch (err) { return { ok: false, message: String((err && err.message) || err) }; } });
  const once = (k, ms) => { const t = Date.now(); if (t - (cool[k] || 0) < ms) return false; cool[k] = t; return true; };
  function notify(title, text, { speak = false, sound = true, type = 'reminder' } = {}) { c.showAlert({ title, text, type }); if (sound && (S().alarms || {}).sound !== false) c.toEngine('engine:chime', { kind: 'alarm' }); if (speak && (S().alarms || {}).spoken !== false) c.speak(text); }

  // ================= selecionar / colar texto em qualquer programa
  async function grabSelection() {
    const old = clipboard.readText(); const mark = '\u0001zeus' + Date.now(); clipboard.writeText(mark); if (c.clipH) c.clipH.last = mark;
    const ok = await keys.send('^c'); let got = ''; for (let i = 0; i < 12 && ok; i++) { await sleep(50); const t = clipboard.readText(); if (t !== mark) { got = t; break; } }
    clipboard.writeText(old); if (c.clipH) c.clipH.last = old; return { text: got, old };
  }
  async function pasteText(text) { const old = clipboard.readText(); clipboard.writeText(text); if (c.clipH) c.clipH.last = text; const ok = await keys.send('^v'); await sleep(250); clipboard.writeText(old); if (c.clipH) c.clipH.last = old; return ok; }
  const looksPt = (t) => (t.match(/\b(de|que|não|para|com|uma|os|as|do|da|em|é|você|isso|mais|como)\b/gi) || []).length >= Math.max(1, t.split(/\s+/).length / 14);
  async function hotText(mode) {
    const { text } = await grabSelection(); if (!text.trim()) return c.toast('Selecione um texto primeiro e aperte o atalho de novo.');
    if (mode === 'rewrite') { c.showPanel('compact', { focus: true }); c.toPanel('x:text:incoming', { text }); c.toPanel('ui:goto', 'texto/ia'); return; }
    c.toast(mode === 'fix' ? '✍️ Corrigindo…' : '🌐 Traduzindo…'); const m = mode === 'fix' ? 'corrigir' : looksPt(text) ? 'traduzir_en' : 'traduzir_pt';
    try { const out = await c.ask(M.buildTextPrompt(m, text)); if (!(await pasteText(out))) { clipboard.writeText(out); c.toast('Não consegui colar sozinho: o resultado está na área de transferência (Ctrl+V).'); } else c.toast('✅ Pronto.'); } catch (e) { c.toast(e.message, 'erro'); }
  }
  async function hotExpand() { const { text } = await grabSelection(); const t = text.trim(); if (!t) return c.toast('Selecione a abreviação (ex.: ;email) e aperte o atalho.'); const out = prod.expand(t, { clip: clipboard.readText() }); if (out == null) return c.toast(`Não existe a abreviação “${t.slice(0, 30)}”. Crie em Texto → Atalhos.`); await pasteText(out); }
  function dictate(on) {
    const v = c.voice(); if (!v) return; const want = on === undefined ? !v.dictate : !!on; clearTimeout(dictOff);
    if (!want) { v.dictate = null; c.toast('🎙️ Ditado desligado.'); c.toPanel('x:dictate', { on: false }); return { on: false }; }
    if (!c.gemini.hasKey() && !(c.cloud && c.cloud.key('groq'))) { c.toast('O ditado precisa da chave grátis do Groq: cole em Ajustes → IAs e chaves.', 'erro'); return { on: false }; } if (!S().voice.listening) c.setListening(true);
    const arm = () => { clearTimeout(dictOff); dictOff = setTimeout(() => dictate(false), 120000); }; arm();
    v.dictate = { onStop: () => dictate(false), onText: async (t) => { arm(); await pasteText(String(t).trim() + ' '); } }; c.toast('🎙️ Ditado ligado: fale e eu digito onde o cursor estiver. Aperte o atalho de novo para parar.'); c.toPanel('x:dictate', { on: true }); return { on: true };
  }

  // ================= privacidade
  async function privacy(on) {
    privacyOn = on === undefined ? !privacyOn : !!on;
    if (privacyOn) { try { clipboard.clear(); } catch {} try { c.clipH && c.clipH.clear && c.clipH.clear(); } catch {} vault.lock(); c.orbHide(); c.hidePanel(); c.setListening(false);
      const rec = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Recent'); try { for (const f of fs.readdirSync(rec)) if (/\.lnk$/i.test(f)) try { fs.unlinkSync(path.join(rec, f)); } catch {} } catch {}
      P.ps("(New-Object -ComObject Shell.Application).MinimizeAll()", { timeout: 8000 }).catch(() => {}); c.toast('🔒 Modo privacidade: escondi o Assistant Lago, limpei a área de transferência e os arquivos recentes, tranquei o cofre e parei de ouvir. Aperte o atalho de novo para voltar.'); }
    else { c.orbShow(); c.setListening(true); c.toast('Modo privacidade desligado.'); }
    return { on: privacyOn };
  }

  // ================= sobreposições: desenhar na tela e mostrar teclas/cliques
  const dispAtCursor = () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  function overlay(file, focusable) { const d = dispAtCursor(); const w = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true, alwaysOnTop: true, focusable, hasShadow: false, show: false, enableLargerThanScreen: true, webPreferences: c.webPrefs() }); w.setAlwaysOnTop(true, 'screen-saver'); c.lock(w); w.loadURL(c.origin() + '/' + file); w.once('ready-to-show', () => { w.show(); if (focusable) w.focus(); }); w.__d = d.bounds; return w; }
  function toggleDraw(on) { const want = on === undefined ? !(drawWin && !drawWin.isDestroyed()) : on; if (!want) { if (drawWin && !drawWin.isDestroyed()) drawWin.close(); drawWin = null; return { on: false }; } if (drawWin && !drawWin.isDestroyed()) return { on: true }; drawWin = overlay('draw.html', true); drawWin.on('closed', () => { drawWin = null; }); return { on: true }; }
  ipcMain.on('x:draw:close', () => toggleDraw(false));
  function toggleKeys(on) {
    const want = on === undefined ? !keyProc : !!on;
    if (!want) { if (keyProc) { try { keyProc.kill(); } catch {} keyProc = null; } if (keysWin && !keysWin.isDestroyed()) keysWin.close(); keysWin = null; return { on: false }; }
    if (keyProc) return { on: true }; keysWin = overlay('keys.html', false); keysWin.setIgnoreMouseEvents(true); keysWin.on('closed', () => { keysWin = null; });
    keyProc = Wt.startKeyViz((e) => { if (keysWin && !keysWin.isDestroyed()) { const b = keysWin.__d; keysWin.webContents.send('x:keys', e.type === 'click' ? { ...e, x: e.x - b.x, y: e.y - b.y } : e); } }); if (!keyProc) { toggleKeys(false); return { on: false, message: 'Só funciona no Windows.' }; } return { on: true };
  }

  // ================= ícone personalizado
  const iconDir = () => { const d = userDir('icone'); fs.mkdirSync(d, { recursive: true }); return d; };
  const iconMeta = () => { try { return JSON.parse(fs.readFileSync(path.join(iconDir(), 'meta.json'), 'utf8')); } catch { return { mode: 'octopus' }; } };
  function iconImage(kind) { try { const f = path.join(iconDir(), kind + '.png'); if (fs.existsSync(f)) { const i = nativeImage.createFromPath(f); return i.isEmpty() ? null : i; } } catch {} return null; }
  c.customTrayIcon = () => (iconMeta().mode === 'octopus' ? null : iconImage('tray'));
  function applyIcon() { const m = iconMeta(); const tray = m.mode === 'octopus' ? null : iconImage('tray'); const win = m.mode === 'octopus' ? null : iconImage('window'); try { c.setTrayIcon(tray); } catch {} try { const p = c.panelWin(); if (p && win) p.setIcon(win); } catch {} let orbUrl = null; if (m.mode !== 'octopus') { try { orbUrl = 'data:image/png;base64,' + fs.readFileSync(path.join(iconDir(), 'orb.png')).toString('base64'); } catch {} } c.broadcast('x:icon', { mode: orbUrl ? m.mode : 'octopus', orb: orbUrl, shape: m.shape || 'circulo' }); }
  H('icon:get', () => { const m = iconMeta(); let orb = null; try { orb = 'data:image/png;base64,' + fs.readFileSync(path.join(iconDir(), 'orb.png')).toString('base64'); } catch {} return { ok: true, ...m, orb: m.mode === 'octopus' ? null : orb }; });
  H('icon:set', ({ mode, preset, shape, orb, tray, win, ico }) => { const d = iconDir(); const w = (n, b) => b && fs.writeFileSync(path.join(d, n), Buffer.from(b)); w('orb.png', orb); w('tray.png', tray); w('window.png', win); if (ico) fs.writeFileSync(path.join(d, 'app.ico'), C.icoFromPngs(ico.map((x) => ({ size: x.size, png: Buffer.from(x.png) })))); fs.writeFileSync(path.join(d, 'meta.json'), JSON.stringify({ mode, preset: preset || '', shape: shape || 'circulo', at: Date.now() })); applyIcon(); return { ok: true, message: 'Ícone aplicado.' }; });
  H('icon:reset', () => { fs.writeFileSync(path.join(iconDir(), 'meta.json'), JSON.stringify({ mode: 'octopus' })); applyIcon(); return { ok: true, message: 'Voltei para o polvo original.' }; });
  H('icon:export', async () => { const f = path.join(iconDir(), 'app.ico'); if (!fs.existsSync(f)) throw new Error('Escolha e aplique um ícone antes.'); const r = await electron.dialog.showSaveDialog(c.panelWin(), { title: 'Salvar o .ico do Assistant Lago', defaultPath: path.join(c.getPath('desktop'), 'zeus-icone.ico'), filters: [{ name: 'Ícone', extensions: ['ico'] }] }); if (r.canceled) return { ok: false, cancelled: true }; fs.copyFileSync(f, r.filePath); let extra = ''; if (!electron.app.isPackaged) { try { const dst = path.join(c.appPath, 'assets'); fs.copyFileSync(f, path.join(dst, 'icon.ico')); const t = path.join(iconDir(), 'tray.png'); if (fs.existsSync(t)) fs.copyFileSync(t, path.join(dst, 'tray.png')); extra = ' Também atualizei assets/icon.ico do projeto: rode o build.bat para o .exe sair com esse ícone.'; } catch {} } return { ok: true, path: r.filePath, message: 'Ícone salvo. Para o próprio .exe usar esse ícone, troque assets/icon.ico do projeto e rode o build.bat.' + extra }; });
  const thumbCache = new Map();
  H('thumb', async ({ path: p, w = 160, h = 90 }) => { if (!path.isAbsolute(p)) return { ok: false }; const k = p + w; if (thumbCache.has(k)) return { ok: true, url: thumbCache.get(k) }; let img = null; try { img = await nativeImage.createThumbnailFromPath(p, { width: w, height: h }); } catch {} if (!img || img.isEmpty()) { if (/\.(png|jpe?g|bmp|gif|ico)$/i.test(p)) { img = nativeImage.createFromPath(p); if (!img.isEmpty()) img = img.resize({ width: w }); } } if (!img || img.isEmpty()) return { ok: false }; const u = img.toDataURL(); thumbCache.set(k, u); if (thumbCache.size > 300) thumbCache.delete(thumbCache.keys().next().value); return { ok: true, url: u }; });

  // ================= macros e perfis
  const macros = () => prod.d.macros; const macroDeps = () => ({ openApp: (v) => c.openApp(v), openUrl: (v) => c.openUrl(v), pasteText: (t) => pasteText(t), sendKeys: (k) => keys.send(k), profile: (v) => c.runProfileByName(v), volume: (d) => P.ps(M.psVolume(d), { timeout: 15000 }), say: (t) => c.speak(t), focus: (m) => c.focus.start({ minutes: m, silence: true }), boost: () => c.boostRun(), cmd: (l) => P.run('cmd.exe', ['/c', l], { timeout: 120000 }), click: (x, y, b) => P.ps(M.psClick(x, y, b), { timeout: 8000 }) });
  let macroAbort = false;
  H('macro:list', () => ({ ok: true, items: macros(), types: M.STEP_TYPES })); H('macro:remove', ({ id }) => { prod.d.macros = macros().filter((m) => m.id !== id); prod.save(); return { ok: true }; });
  H('macro:save', ({ macro }) => { const errs = M.validateMacro(macro); if (errs.length) throw new Error(errs[0]); const m = { id: macro.id || uid(), name: String(macro.name).slice(0, 50), steps: macro.steps.map((s) => ({ type: s.type, value: String(s.value == null ? '' : s.value).slice(0, 600), x: s.x, y: s.y })), voice: String(macro.voice || '').slice(0, 40) }; const i = macros().findIndex((x) => x.id === m.id); if (i >= 0) macros()[i] = m; else macros().push(m); prod.save(); return { ok: true, item: m }; });
  async function runMacroByName(name, byId) { const f = require('../text').fold; const m = byId ? macros().find((x) => x.id === name) : macros().find((x) => f(x.name) === f(name)) || macros().find((x) => f(x.name).includes(f(name)) || (x.voice && f(x.voice) === f(name))); if (!m) return { ok: false, message: 'Não achei essa macro.' }; macroAbort = false; return M.runMacro(m, macroDeps(), { isCancelled: () => macroAbort, onStep: (i, s) => c.toPanel('x:progress', { id: 'macro', pct: (i + 1) / m.steps.length, msg: s.type }) }); }
  H('macro:run', ({ id }) => runMacroByName(id, true)); H('macro:stop', () => { macroAbort = true; return { ok: true }; }); c.runMacroByName = runMacroByName;

  // ================= modos e fluxos
  H('flow:get', () => ({ ok: true, flow: (X().flow || {}) }));
  const runFlow = async (flow) => { const f = { ...(X().flow || {}), ...(flow || {}) }; settings.set({ x: { flow: f } }); const log = []; const step = async (label, fn) => { try { const r = await fn(); log.push('✔ ' + label + (r && r.message ? ': ' + r.message : '')); } catch (e) { log.push('✖ ' + label + ': ' + e.message); } };
    if (f.plan) await step('Plano de energia: alto desempenho', async () => { const l = await Sys.listPlans(); const hp = l.find((p) => p.guid === Sys.PLANS.desempenho) || l.find((p) => /alto|high|desempenho/i.test(p.name)); return hp ? Sys.setPlan(hp.guid) : { message: 'plano não existe neste PC' }; });
    if (f.boost) await step('PC Boost', () => c.boostRun()); if (f.focus) await step('Modo Foco', () => c.focus.start({ minutes: f.focusMin || 90, silence: true, suspend: [], close: [] }));
    if (f.profile) await step('Perfil ' + f.profile, () => c.runProfileByName(f.profile)); if (f.projects) await step('Pasta de projetos', async () => { const e = await shell.openPath(f.projects); if (e) throw new Error(e); }); if (f.editor) await step('Abrir o editor', async () => { const e = await shell.openPath(f.editor); if (e) throw new Error(e); });
    c.toast('🎬 Modo edição pronto.'); return { ok: true, log, message: log.join('\n') }; };
  H('flow:run', ({ flow }) => runFlow(flow));
  H('assets:get', () => ({ ok: true, folders: prod.d.assets.folders, tags: Object.keys(prod.d.assets.tags).length }));
  H('assets:folders', ({ folders }) => { prod.d.assets.folders = (folders || []).filter((f) => path.isAbsolute(f)); prod.save(); return { ok: true }; });
  let assetCache = []; H('assets:scan', async () => { assetCache = await M.scanAssets(prod.d.assets.folders, prod.d.assets.tags); return { ok: true, count: assetCache.length }; });
  H('assets:search', ({ q, kind }) => ({ ok: true, items: M.searchAssets(assetCache, q, kind), count: assetCache.length }));
  H('assets:tag', ({ path: p, tags }) => { if (tags) prod.d.assets.tags[p] = String(tags).slice(0, 120); else delete prod.d.assets.tags[p]; prod.save(); const it = assetCache.find((x) => x.p === p); if (it) it.tags = tags || ''; return { ok: true }; });
  H('yt:stats', async ({ handle }) => { const r = await W.channelStats(handle || X().ytHandle || 'xerifetech', settings.secret('x_ytkey'), c.fetch); const hist = (prod.d.ytHist = prod.d.ytHist || []); const last = hist[hist.length - 1]; if (!last || Date.now() - last.at > 6 * 3600000) { hist.push({ ...r }); if (hist.length > 120) hist.shift(); prod.save(); } settings.set({ x: { ytHandle: String(handle || X().ytHandle || 'xerifetech').replace(/^@/, '') } }); return { ok: true, ...r, hist: hist.slice(-30) }; });
  H('price:list', () => ({ ok: true, items: prod.d.watches })); H('price:remove', ({ id }) => { prod.d.watches = prod.d.watches.filter((w) => w.id !== id); prod.save(); return { ok: true }; });
  async function checkWatch(w, quiet) { const r = await W.checkPrice(w.url, c.fetch); const prev = w.last; w.last = r.price; w.title = w.title || r.title; w.lastAt = Date.now(); w.min = w.min == null ? r.price : Math.min(w.min, r.price); (w.hist = w.hist || []).push({ t: Date.now(), p: r.price }); if (w.hist.length > 60) w.hist.shift(); prod.save(); const hit = (w.target && r.price <= w.target) || (prev && r.price < prev * 0.95); if (hit && !quiet) notify('🏷️ Preço baixou', `${w.name || r.title}: R$ ${r.price.toLocaleString('fr-FR')}${prev && prev !== r.price ? ` (antes R$ ${prev.toLocaleString('fr-FR')})` : ''}`, { speak: false, type: 'info' }); return r; }
  H('price:add', async ({ url, name, target }) => { const w = { id: uid(), url, name: String(name || '').slice(0, 80), target: +target || 0, hist: [] }; const r = await checkWatch(w, true); prod.d.watches.unshift(w); prod.save(); return { ok: true, item: w, message: `Achei: R$ ${r.price.toLocaleString('fr-FR')}` }; });
  H('price:check', async ({ id }) => { const w = prod.d.watches.find((x) => x.id === id); if (!w) throw new Error('Item não encontrado.'); const r = await checkWatch(w, false); return { ok: true, item: w, message: `R$ ${r.price.toLocaleString('fr-FR')}` }; });
  H('qalert:list', () => ({ ok: true, items: prod.d.priceAlerts })); H('qalert:add', ({ code, dir, value }) => { if (!/^[A-Za-z]{3,5}$/.test(String(code)) || !(+value > 0)) throw new Error('Moeda ou valor inválido.'); prod.d.priceAlerts.push({ id: uid(), code: String(code).toUpperCase(), dir: dir === 'abaixo' ? 'abaixo' : 'acima', value: +value, on: true }); prod.save(); return { ok: true, items: prod.d.priceAlerts }; }); H('qalert:remove', ({ id }) => { prod.d.priceAlerts = prod.d.priceAlerts.filter((x) => x.id !== id); prod.save(); return { ok: true, items: prod.d.priceAlerts }; });
  H('lists:all', () => ({ ok: true, lists: c.lists.all() })); H('lists:add', ({ name, items }) => { c.lists.add(name || 'compras', Array.isArray(items) ? items : String(items).split(/[,;\n]+/)); return { ok: true, lists: c.lists.all() }; }); H('lists:remove', ({ name, item }) => { c.lists.remove(name || 'compras', [item]); return { ok: true, lists: c.lists.all() }; }); H('lists:clear', ({ name }) => { c.lists.clear(name || 'compras'); return { ok: true, lists: c.lists.all() }; });

  // ================= celular
  const adb = (a) => c.phone.adb(a, { timeout: 12000 });
  H('phone:notifs', async () => { const r = await adb(['shell', 'dumpsys', 'notification', '--noredact']); if (r.missing) throw new Error('O adb não está instalado (Celular → Instalar ferramentas).'); if (r.code !== 0) throw new Error('Nenhum celular conectado por USB/Wi-Fi.'); const list = M.parseNotifications(r.stdout).map((x) => ({ ...x, app: M.APP_NAMES[x.pkg] || x.pkg.split('.').slice(-1)[0] })); return { ok: true, items: list.slice(0, 40) }; });
  H('phone:openLink', async ({ url }) => { if (!/^https?:\/\//i.test(url)) throw new Error('Link inválido.'); const r = await adb(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url]); return r.code === 0 ? { ok: true, message: 'Abri o link no celular.' } : { ok: false, message: 'Não consegui falar com o celular (conecte pelo USB ou Wi-Fi).' }; });
  H('phone:typeText', async ({ text }) => { const r = await adb(['shell', 'input', 'text', M.escText(String(text).slice(0, 300))]); return r.code === 0 ? { ok: true, message: 'Texto digitado no campo aberto do celular (só letras sem acento).' } : { ok: false, message: 'Não consegui falar com o celular.' }; });
  H('phone:find', async () => { c.openUrl('https://www.google.com/android/find'); let ring = false; try { await adb(['shell', 'media', 'volume', '--stream', '2', '--set', '15']); const r = await adb(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-t', 'audio/*', '-d', 'content://settings/system/alarm_alert']); ring = r.code === 0; } catch {} return { ok: true, message: ring ? 'Abri o Google Localizar e tentei tocar um som no celular (depende do modelo).' : 'Abri o Google Localizar Dispositivo — lá você toca o som e vê o mapa.' }; });
  H('phone:toggle', ({ key, on }) => { if (!['notifs', 'callrej', 'prox'].includes(key)) throw new Error('Opção inválida.'); settings.set({ x: { [key]: { on: !!on } } }); setupPhoneTimers(); return { ok: true }; });
  H('prox:set', ({ ip, on, misses }) => { if (ip && !/^[0-9.]{7,15}$/.test(ip)) throw new Error('IP inválido (ex.: 192.168.0.25).'); settings.set({ x: { prox: { on: !!on, ip: ip || X().prox.ip, misses: Math.min(10, Math.max(2, misses | 0 || 3)) } } }); prox.misses = X().prox.misses; prox.locked = false; prox.bad = 0; setupPhoneTimers(); return { ok: true }; });
  let notifIv = null, callIv = null, proxIv = null; let callBusy = false;
  function setupPhoneTimers() {
    clearInterval(notifIv); clearInterval(callIv); clearInterval(proxIv); notifIv = callIv = proxIv = null; const x = X();
    if (x.notifs && x.notifs.on) notifIv = setInterval(async () => { try { const r = await adb(['shell', 'dumpsys', 'notification', '--noredact']); if (r.code !== 0) return; for (const it of M.parseNotifications(r.stdout)) { if (seenNotifs.has(it.id)) continue; seenNotifs.add(it.id); if (seenNotifs.size > 600) seenNotifs.delete(seenNotifs.values().next().value); if (seenNotifs.size > 1 && it.when > Date.now() - 120000) c.showAlert({ title: '📱 ' + (M.APP_NAMES[it.pkg] || 'Celular'), text: (it.title ? it.title + ': ' : '') + it.text, type: 'info' }); } } catch {} }, 15000);
    if (x.callrej && x.callrej.on) callIv = setInterval(async () => { if (callBusy || !(c.focus && c.focus.active)) return; callBusy = true; try { const r = await adb(['shell', 'dumpsys', 'telephony.registry']); if (r.code === 0 && M.callState(r.stdout) === 1) { await adb(['shell', 'input', 'keyevent', '6']); const num = M.callNumber(r.stdout); c.toast(`📵 Recusei uma chamada${num ? ' de ' + num : ''} (modo foco).`); } } catch {} callBusy = false; }, 4000);
    if (x.prox && x.prox.on && x.prox.ip) proxIv = setInterval(async () => { const ok = await Sec.pingHost(x.prox.ip); const r = prox.feed(ok); if (r === 'bloquear') { await Sec.lockScreen(); c.toast('🔒 Seu celular saiu da rede: bloqueei a tela.'); } else if (r === 'voltou') c.toast('📶 Celular voltou à rede.'); }, 10000);
    for (const t of [notifIv, callIv, proxIv]) if (t && t.unref) t.unref();
  }

  // ================= servidor do celular: controle remoto
  const mediaKey = (k) => P.ps(`(New-Object -ComObject WScript.Shell).SendKeys([char]${k})`, { timeout: 8000 });
  c.remoteControl = { info: () => ({ apps: (S().apps || []).slice(0, 12).map((a) => a.name || a.nome || String(a)), pomo: true }), run: async (act, arg) => {
    switch (act) {
      case 'vol_up': await P.ps(M.psVolume(10), { timeout: 15000 }); return 'Volume +'; case 'vol_down': await P.ps(M.psVolume(-10), { timeout: 15000 }); return 'Volume −'; case 'mute': await mediaKey(173); return 'Mudo alternado';
      case 'play': await mediaKey(179); return 'Play/pausa'; case 'next': await mediaKey(176); return 'Próxima'; case 'prev': await mediaKey(177); return 'Anterior';
      case 'lock': await Sec.lockScreen(); return 'Tela bloqueada'; case 'sleep': await P.run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0'], { timeout: 5000 }); return 'Suspendendo…';
      case 'shutdown': await P.run('shutdown', ['/s', '/t', '30', '/c', 'Assistant Lago: desligando em 30 s (cancele pelo celular ou rode shutdown /a)']); return 'Desligando em 30 s'; case 'restart': await P.run('shutdown', ['/r', '/t', '30']); return 'Reiniciando em 30 s'; case 'abort': await P.run('shutdown', ['/a']); return 'Cancelado';
      case 'boost': await c.boostRun(); return 'Boost feito'; case 'pomo': prod.pomo.running || prod.pomo.phase === 'idle' ? prod.pomoStart('work') : prod.pomoPause(); return 'Pomodoro alternado';
      case 'app': { const r = await c.openApp(String(arg || '')); return (r && r.message) || 'Abrindo…'; } default: throw new Error('Ação desconhecida.');
    } } };

  // ================= vigias periódicos
  async function morningRun({ speak = true } = {}) {
    const x = X(); const now = new Date(); let wx = ''; if (S().system.city) { try { wx = c.info.weatherSpeech(await c.info.weather(S().system.city)); } catch {} } const ag = prod.agenda(now, 1).filter((e) => e.day === ymd(now)); let quotes = []; try { quotes = await c.info.quotes(['USD', 'EUR']); } catch {} let news = []; try { if (S().gemini.news !== false) news = await c.info.news(S().info.topics || ['brasil', 'tecnologia']); } catch {}
    const rem = c.reminders.list(['reminder', 'alarm']).filter((i) => new Date(i.at).toDateString() === now.toDateString()).map((i) => ({ text: i.text })); const hab = prod.habits().filter((h) => !h.today).length;
    const r = M.composeMorning({ name: S().name, now, weather: wx, tasks: prod.todaySummary().text + (hab ? ` Faltam ${hab} hábito${hab > 1 ? 's' : ''} hoje.` : ''), agendaToday: ag, reminders: rem, quotes, news }); settings.set({ x: { morning: { last: ymd(now) } } });
    c.broadcast('chat', { role: 'zeus', text: r.text, ok: true }); if (speak) c.speak(r.text); return { ok: true, ...r };
  }
  H('morning:run', () => morningRun({ speak: false })); H('morning:speak', () => morningRun({ speak: true }));
  c.morningRun = morningRun;
  async function minute() {
    const nowD = new Date(); const x = X();
    for (const d of prod.dueEvents()) notify('📅 Agenda', d.text, { speak: true });
    for (const d of prod.wellDue()) notify('Pausa', d.text, { speak: false });
    if (x.morning && x.morning.on && x.morning.last !== ymd(nowD)) { const [h, m] = String(x.morning.time || '08:00').split(':').map(Number); if (nowD.getHours() * 60 + nowD.getMinutes() >= h * 60 + m && nowD.getHours() < 13) await morningRun({ speak: x.morning.speak !== false }).catch(() => {}); }
    if (x.rain && x.rain.on && x.rain.last !== ymd(nowD) && S().system.city) { const [h, m] = String(x.rain.time || '08:00').split(':').map(Number); if (nowD.getHours() * 60 + nowD.getMinutes() >= h * 60 + m && nowD.getHours() < 20) { settings.set({ x: { rain: { last: ymd(nowD) } } }); try { const a = W.rainAlert(await c.info.weather(S().system.city), { threshold: x.rain.th || 50, hours: 10 }); if (a) notify('🌧️ Chuva', a.text, { speak: true, type: 'info' }); } catch {} } }
    c.runDueBackups && c.runDueBackups();
    if (c.rulesTick) c.rulesTick();
    if (n % 3 === 0) { for (const w of prod.d.watches) if (!w.lastAt || Date.now() - w.lastAt > 3 * 3600000) { try { await checkWatch(w, false); } catch {} await sleep(1500); } }
    if (prod.d.priceAlerts.some((a) => a.on) && n % 5 === 0) { try { const codes = [...new Set(prod.d.priceAlerts.map((a) => a.code))]; const q = await c.info.quotes(codes); for (const a of W.quoteAlerts(prod.d.priceAlerts, q)) if (once('qa' + a.rule.id, 6 * 3600000)) notify('💱 Cotação', a.text, { speak: true, type: 'info' }); } catch {} }
    if (n % 10 === 0 && (x.smart || {}).disk !== false) { for (let i = 67; i <= 90; i++) { const dr = String.fromCharCode(i) + ':\\'; try { const s = fs.statfsSync(dr); const tot = s.blocks * s.bsize, free = s.bavail * s.bsize; if (tot > 5e9 && free / tot < 0.08 && free < 25e9 && once('disk' + dr, 6 * 3600000)) notify('💾 Disco quase cheio', `O disco ${dr} tem só ${(free / 1073741824).toFixed(1)} GB livres. Quer que eu limpe? (Otimizar → Limpeza)`, { speak: true, type: 'info' }); } catch {} } }
    if ((x.smart || {}).hog && n % 1 === 0) hogCheck();
    if (n % 1440 === 0) usage.prune();
  }
  async function hogCheck() { const r = await P.ps("Get-Process|Where-Object{$_.CPU -gt 0}|Select-Object Id,ProcessName,CPU|ConvertTo-Json -Compress", { timeout: 15000 }); let l; try { l = JSON.parse(r.stdout); } catch { return; } if (!Array.isArray(l)) return; const cur = new Map(l.map((p) => [p.Id, p])); if (hogPrev) { const dt = (Date.now() - hogPrev.t) / 1000; for (const [id, p] of cur) { const o = hogPrev.m.get(id); if (!o || o.ProcessName !== p.ProcessName) continue; const pct = ((p.CPU - o.CPU) / dt / os.cpus().length) * 100; if (pct >= 60 && !/^(system|idle|zeus|electron|dwm)$/i.test(p.ProcessName) && once('hog' + p.ProcessName, 30 * 60000)) notify('🔥 Programa pesado', `${p.ProcessName} está usando ${Math.round(pct)}% do processador. Quer congelar ou fechar? (Otimizar → Boost e foco)`, { speak: true, type: 'info' }); } } hogPrev = { t: Date.now(), m: cur }; }
  c.onStats = (s) => { if (s.ramPct >= 92) { if (++ramHigh >= 24 && once('ramhigh', 15 * 60000)) notify('🧠 Memória alta', `A memória está em ${s.ramPct}% há uns 2 minutos. Clique em Boost para liberar.`, { speak: true, type: 'info' }); } else ramHigh = 0; };

  // timers de cozinha (1 s só enquanto existir algum)
  function timersTick() { for (const t of prod.timersDue()) notify('⏱️ ' + t.label, `${t.label} terminou!`, { speak: true, type: 'timer' }); if (!prod.timers.length) { clearInterval(timerIv); timerIv = null; } }
  prod.on('timers', () => { if (prod.timers.length && !timerIv) { timerIv = setInterval(timersTick, 1000); if (timerIv.unref) timerIv.unref(); } c.toPanel('x:timers', prod.timersView()); });
  // Pomodoro ↔ Foco
  prod.on('pomo', (s) => { c.toPanel('x:pomo', s); c.broadcastWidget && c.broadcastWidget('x:pomo', s); });
  prod.on('pomo:phase', async ({ phase, start }) => { const cfg = prod.pomoCfg(); if (!cfg.focus) return; try { if (phase === 'work' && start) await c.focus.start({ minutes: cfg.work + 1, silence: true, suspend: [], close: [], label: 'Pomodoro' }); else if (c.focus.active) await c.focus.stop('pomodoro'); } catch {} });
  prod.on('pomo:end', ({ phase, next, natural }) => { if (!natural) return; if (phase === 'work') { stats.add('focusMin', prod.pomoCfg().work); notify('🍅 Pomodoro concluído', next === 'long' ? 'Hora de uma pausa longa! Levante, beba água.' : 'Pausa curta: alongue e olhe longe.', { speak: true }); } else notify('⏰ Pausa acabou', 'Vamos voltar ao foco!', { speak: true }); });

  // ================= atalhos globais (editáveis)
  function hot() { return { ...DEFAULT_HOT, ...(X().hot || {}) }; }
  const ACTIONS = { expand: hotExpand, fix: () => hotText('fix'), translate: () => hotText('translate'), rewrite: () => hotText('rewrite'), dictate: () => dictate(), search: () => { c.showPanel('compact', { focus: true }); c.toPanel('ui:goto', 'arquivos/buscar'); }, pomo: () => { const s = prod.pomoState(); if (s.phase === 'idle') prod.pomoStart('work'); else prod.pomoPause(); c.toast(prod.pomo.running ? '🍅 Pomodoro rodando.' : '⏸ Pomodoro pausado.'); }, privacy: () => privacy(), draw: () => toggleDraw(), task: () => { c.showPanel('compact', { focus: true }); c.toPanel('ui:goto', 'prod/tarefas'); c.toPanel('x:focus', { what: 'task' }); },
    convert: async () => { const files = await C.explorerSelection(); c.showPanel('compact', { focus: true }); c.toPanel('ui:goto', 'arquivos/converter'); c.toPanel('x:job', { job: 'auto', files }); if (!files.length) c.toast('Selecione um arquivo no Explorer e aperte o atalho — ou arraste-o para a tela de conversão.'); } };
  function registerHotkeys() { const h = hot(); const bad = []; for (const [k, fn] of Object.entries(ACTIONS)) { const a = h[k]; if (!a) continue; try { if (!globalShortcut.register(a, () => { Promise.resolve(fn()).catch((e) => c.toast(String(e.message || e), 'erro')); })) bad.push(a); } catch { bad.push(a); } } if (bad.length) c.logger.add('aviso', 'Atalhos não registrados (já usados por outro programa): ' + bad.join(', ')); }
  H('hot:get', () => ({ ok: true, hot: hot(), labels: HOT_LABELS, defaults: DEFAULT_HOT })); H('hot:set', ({ hot: h }) => { const clean = {}; for (const k of Object.keys(DEFAULT_HOT)) clean[k] = String((h || {})[k] == null ? DEFAULT_HOT[k] : h[k]).trim(); settings.set({ x: { hot: clean } }); c.reRegisterHotkeys(); return { ok: true, hot: hot() }; });
  H('overlay:draw', ({ on }) => toggleDraw(on)); H('overlay:keys', ({ on }) => toggleKeys(on)); H('privacy', ({ on }) => privacy(on)); H('dictate', ({ on }) => dictate(on));
  H('magnifier', () => { P.run('magnify.exe', [], { timeout: 3000 }); return { ok: true, message: 'Lupa do Windows aberta (Win + “+” aproxima, Win + Esc fecha).' }; });
  H('keys:send', async ({ keys: k }) => ({ ok: await keys.send(k) }));

  // ================= tarefas "Enviar para" e linha de comando
  async function handleJob(job, files) {
    if (!files || !files.length) return; if (job === 'zip') { const out = C.uniquePath(path.dirname(files[0]), (files.length === 1 ? path.basename(files[0], path.extname(files[0])) : 'arquivos') + '.zip'); try { const F = require('./files'); const r = await F.compress(files, out); stats.add('conversions'); c.toast(`ZIP criado: ${path.basename(out)} (${r.files} arquivos).`); shell.showItemInFolder(out); } catch (e) { c.toast('Não consegui compactar: ' + e.message, 'erro'); } return; }
    if (job === 'hash') { const crypto = require('crypto'); const h = crypto.createHash('sha256'); await new Promise((res) => fs.createReadStream(files[0]).on('data', (d) => h.update(d)).on('end', res).on('error', res)); const hex = h.digest('hex'); clipboard.writeText(hex); c.showAlert({ title: 'SHA-256 copiado', text: `${path.basename(files[0])}\n${hex.slice(0, 32)}…`, type: 'info' }); return; }
    c.showPanel('compact', { focus: true }); c.toPanel('ui:goto', 'arquivos/converter'); c.toPanel('x:job', { job, files });
  }
  c.handleArgv = (argv) => { const j = C.jobArgv(argv); if (!j) return false; setTimeout(() => handleJob(j.job, j.files), 800); return true; };

  // ================= backup completo das configurações
  H('cfg:backup', async () => { const r = await electron.dialog.showSaveDialog(c.panelWin(), { title: 'Salvar backup do Assistant Lago', defaultPath: path.join(c.getPath('documents'), `Assistant Lago-backup-${ymd(new Date())}.zeusbackup`), filters: [{ name: 'Backup do Assistant Lago', extensions: ['zeusbackup'] }] }); if (r.canceled) return { ok: false, cancelled: true }; const Z = require('./zip'); prod.flush(); const files = ['settings.json', 'produtividade.json', 'notas.json', 'spottube.json', 'listas.json', 'estatisticas.json', 'tempo-de-uso.json', 'lembretes.json', 'cofre-senhas.zpw', 'area-de-transferencia.json']; const ents = []; for (const f of files) { const p = userDir(f); if (fs.existsSync(p)) ents.push({ name: f, data: fs.readFileSync(p) }); } ents.push({ name: 'LEIA-ME.txt', data: 'Backup do Assistant Lago. Chaves de API não entram (são cifradas pelo Windows e presas a este usuário): cole-as de novo depois de restaurar.' }); fs.writeFileSync(r.filePath, Z.zipBuffer(ents)); return { ok: true, path: r.filePath, message: `Backup salvo (${ents.length - 1} arquivos). As chaves de API não entram; o cofre de senhas vai cifrado.` }; });
  H('cfg:restore', async () => { const r = await electron.dialog.showOpenDialog(c.panelWin(), { title: 'Restaurar backup do Assistant Lago', properties: ['openFile'], filters: [{ name: 'Backup do Assistant Lago', extensions: ['zeusbackup', 'zip'] }] }); if (r.canceled) return { ok: false, cancelled: true }; const Z = require('./zip'); const items = Z.readDirectory(r.filePaths[0]); const allowed = /^(settings|produtividade|notas|spottube|listas|estatisticas|tempo-de-uso|lembretes|area-de-transferencia)\.json$|^cofre-senhas\.zpw$/; let n = 0; for (const it of items) { if (!allowed.test(it.name)) continue; const data = Z.readEntry(r.filePaths[0], it); if (it.name.endsWith('.json')) JSON.parse(data.toString('utf8')); fs.writeFileSync(userDir(it.name), data); n++; } if (!n) throw new Error('Esse arquivo não parece ser um backup do Assistant Lago.'); setTimeout(() => { electron.app.relaunch(); electron.app.exit(0); }, 1500); return { ok: true, message: `Restaurei ${n} arquivos. O Assistant Lago vai reiniciar sozinho.` }; });

  c.x = { flowRun: runFlow, hot: (k) => (ACTIONS[k] ? ACTIONS[k]() : null), privacy, dictate, toggleDraw, toggleKeys, runMacro: runMacroByName };
  // ================= ciclo de vida
  function start() {
    prod.checklists(); setupPhoneTimers(); tickTimer = setInterval(() => { n++; minute().catch(() => {}); }, 60000); if (tickTimer.unref) tickTimer.unref(); setTimeout(() => minute().catch(() => {}), 25000);
    if (X().usage && X().usage.on) usage.start(); applyIcon(); if (prod.timers.length) prod.emit('timers');
  }
  function stop() { clearInterval(tickTimer); clearInterval(timerIv); clearInterval(notifIv); clearInterval(callIv); clearInterval(proxIv); usage.stop(); keys.stop(); toggleKeys(false); prod.pomoStop(); prod.flush(); stats.flush(); vault.lock(); }
  return { start, stop, registerHotkeys, handleArgv: c.handleArgv, applyIcon, privacy, toggleDraw, DEFAULT_HOT };
};
