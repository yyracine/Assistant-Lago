'use strict';
const path = require('path'); const fs = require('fs'); const os = require('os');
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, globalShortcut, shell, clipboard, nativeImage, safeStorage, session, desktopCapturer, dialog, Notification } = require('electron');
const { Settings } = require('./src/settings'); const { Logger } = require('./src/logger'); const { Ollama } = require('./src/ollama'); const { LocalAI, CATALOG, fitsGB } = require('./src/localai'); const { CloudAI } = require('./src/cloudai');
const { Gemini, friendly } = require('./src/gemini');
const { Reminders } = require('./src/reminders'); const { Monitor } = require('./src/monitor'); const { GameMode } = require('./src/gamer');
const { Spotify } = require('./src/spotify'); const { Phone } = require('./src/phone'); const { startTransfer } = require('./src/transfer');
const { Brain } = require('./src/brain'); const { buildTools } = require('./src/tools'); const { VoiceSession } = require('./src/voice'); const { LocalPiper } = require('./src/piper'); const { EdgeTTS } = require('./src/edge'); const { speedTest, speedSpeech } = require('./src/speedtest'); const { Info } = require('./src/info'); const U = require('./src/utils'); const { pronounce } = require('./src/speech');
const { startUiServer } = require('./src/uiserver'); const clean = require('./src/clean'); const sys = require('./src/sysctl');
const { pcm16ToWav } = require('./renderer/vad'); const { formatDuration, formatBytes } = require('./src/text');
const procs = require('./src/procs'); const startup = require('./src/startup'); const drivers = require('./src/drivers'); const uninst = require('./src/uninstall');
const { FocusMode } = require('./src/focus'); const { Notes } = require('./src/notes'); const { Library } = require('./src/library'); const { ClipHistory } = require('./src/clipboard');
const profilesMod = require('./src/profiles'); const organize = require('./src/organize'); const term = require('./src/term'); const ytlib = require('./src/youtube'); const registerExtra = require('./src/ipcx'); const registerX = require('./src/x/ipc'); const startX = require('./src/x/ipc2');
const VERSION = require('./package.json').version;
const { makeFetch } = require('./src/http'); const { net } = require('electron'); const zfetch = makeFetch(net);

try { app.setName('Assistant Lago'); } catch {} // nom affiché dans Windows (dossiers de données, notifications)
app.setAppUserModelId('tech.assistantlago.app');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let cloud, localai, ollama, settings, logger, gemini, reminders, monitor, gamer, spotify, phone, brain, voice, tools, ui = { origin: '' }, transfer = null;
let piper, edge, info, lists, ha; let orb, panel, engine, tray; let mode = 'idle'; let panelMode = 'hidden'; let pinned = false; let closeTimer = null; let deviceList = { mics: [], outs: [] }; let winVoices = [];
let notes, library, clipH, focus, devWatch, alertWin = null, widgetWin = null, widgetTimer = null, widgetN = 0; const alertsActive = []; let nowTrack = null; let panelFree = null, autoGrown = false, gesture = null;
let xCtx = null, xSvc = null, trayCustom = null, deps0 = null; let speakId = 0; const waiters = new Map(); let lastToast = {}; let quitting = false;
const PANEL_W = () => Math.min(settings.get().ui.compact.w, screen.getPrimaryDisplay().workArea.width - 60), PANEL_H = () => Math.min(settings.get().ui.compact.h, screen.getPrimaryDisplay().workArea.height - 60);
const PAD = 12; // margem transparente (sombra) ao redor do painel

// ---------------- version française : traduction des textes sortants
const FRi = require('./src/i18n/fr'); const tr = FRi.t, trDeep = FRi.tDeep;
// menus (barre d'état et menus contextuels) : libellés en français
if (Menu && typeof Menu.buildFromTemplate === 'function') { const _buildMenu = Menu.buildFromTemplate.bind(Menu);
  Menu.buildFromTemplate = (tpl) => _buildMenu((tpl || []).map((it) => (it && typeof it.label === 'string' ? { ...it, label: tr(it.label) } : it))); }
// boîtes de dialogue natives
function trDialogOpts(a) { if (!a || typeof a !== 'object') return a; const o = { ...a }; for (const k of ['title', 'message', 'detail', 'checkboxLabel', 'buttonLabel']) if (typeof o[k] === 'string') o[k] = tr(o[k]); if (Array.isArray(o.buttons)) o.buttons = o.buttons.map((s) => tr(s)); if (Array.isArray(o.filters)) o.filters = o.filters.map((f) => ({ ...f, name: tr(f.name) })); return o; }
if (dialog) { const wrapD = (fn) => (typeof fn !== 'function' ? fn : function (a, b) { return fn.call(dialog, trDialogOpts(a), b); });
  dialog.showMessageBox = wrapD(dialog.showMessageBox); dialog.showOpenDialog = wrapD(dialog.showOpenDialog); dialog.showSaveDialog = wrapD(dialog.showSaveDialog);
  if (typeof dialog.showErrorBox === 'function') { const eb = dialog.showErrorBox.bind(dialog); dialog.showErrorBox = (a, b) => eb(tr(a), tr(b)); } }

const all = () => [orb, panel, engine].filter((w) => w && !w.isDestroyed());
// (les textes affichés sont traduits à l'écran par renderer/fr.js : envoyer les charges utiles intactes)
const broadcast = (ch, p) => all().forEach((w) => { try { w.webContents.send(ch, p); } catch {} });
const toPanel = (ch, p) => { if (panel && !panel.isDestroyed()) try { panel.webContents.send(ch, p); } catch {} };
const emit = (ch, p, kind) => { if (ch === 'chime') return toEngine('engine:chime', { kind: p }); if (ch === 'toast') return toast(typeof p === 'string' ? p : (p && p.text) || '', kind || (p && p.kind) || 'info'); if (ch === 'player:load' && p && p.show) { showPanel(panelMode === 'full' ? 'full' : 'compact', { focus: false }); toPanel('ui:goto', 'player'); } broadcast(ch, p); };
const toEngine = (ch, p) => { if (engine && !engine.isDestroyed()) try { engine.webContents.send(ch, p); } catch {} };
function toast(text, kind = 'info') { logger && logger.add('aviso', text); broadcast('toast', { text: tr(text), kind }); }
function openExternal(url) { if (!/^(https?:|spotify:)/i.test(String(url))) return Promise.resolve(); return shell.openExternal(String(url)); }

// ---------------- estado / modo
let asleep = false; let lastActive = Date.now(); const touch = () => { lastActive = Date.now(); };
function stateObj() { const v = settings.get().voice; return { mode: asleep ? 'sleeping' : v.listening ? mode : 'muted', asleep, listening: v.listening, name: settings.get().name, pinned, panel: panelMode }; }
function setMode(m) {
  if (m !== 'idle') { touch(); if (asleep && (m === 'thinking' || m === 'speaking')) wakeUp('voz'); }
  mode = m; broadcast('state', stateObj());
  broadcast('duck', { on: settings.get().system.duck && (m === 'thinking' || m === 'speaking') });
  if (tray) tray.setToolTip(`${settings.get().name} — ${{ idle: 'en attente', listening: 'à l’écoute', thinking: 'réflexion', speaking: 'parle', muted: 'confidentialité (muet)' }[stateObj().mode] || ''}`);
}

// ---------------- janelas
function webPrefs(throttle = false) { return { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: !!throttle, autoplayPolicy: 'no-user-gesture-required', spellcheck: false }; }
// janelas novas: as do próprio Assistant Lago abrem no navegador; as pedidas pelo quadro de anúncio só abrem se a pessoa clicou nele (nada de popunder)
function lock(w) { w.webContents.setWindowOpenHandler(({ url, referrer }) => { const ref = String((referrer && referrer.url) || ''); if (ref.startsWith(ui.origin) || /^https:\/\/(www\.)?youtube(-nocookie)?\.com\//i.test(ref) || (xCtx && xCtx.adsAllowOpen && xCtx.adsAllowOpen())) openExternal(url); return { action: 'deny' }; }); w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ui.origin)) e.preventDefault(); }); }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function orbSize() { return settings.get().ui.orbSize + 16; }
function defaultOrbPos() { const wa = screen.getPrimaryDisplay().workArea; return { x: Math.round(wa.x + wa.width / 2 - orbSize() / 2), y: wa.y + 2 }; }
// setPosition em janela transparente com escala fracionária do Windows faz a janela crescer: sempre fixar o tamanho com setBounds
function setOrbXY(x, y) { const s = orbSize(); if (!orb || orb.isDestroyed()) return; orb.setBounds({ x: Math.round(x), y: Math.round(y), width: s, height: s }); }
let orbDrag = null;
function orbDragStart() { orbDragStop(); const c = screen.getCursorScreenPoint(); const b = orb.getBounds(); orbDrag = { cx: c.x, cy: c.y, x: b.x, y: b.y, lx: c.x, ly: c.y, still: Date.now(), t0: Date.now(), t: setInterval(() => { if (!orbDrag) return; const q = screen.getCursorScreenPoint();
    if (q.x !== orbDrag.lx || q.y !== orbDrag.ly) { orbDrag.lx = q.x; orbDrag.ly = q.y; orbDrag.still = Date.now(); } else if (Date.now() - orbDrag.still > 2500 || Date.now() - orbDrag.t0 > 25000) { orbDragStop(); try { snapOrb(); savePos(); if (panelMode === 'compact') placeCompact(); } catch {} return; } /* botão solto fora da janela: não deixa o ícone preso */
    const p = fitOrb(orbDrag.x + q.x - orbDrag.cx, orbDrag.y + q.y - orbDrag.cy); setOrbXY(p.x, p.y); if (panelMode === 'compact') placeCompact(); }, 12) }; }
function orbDragStop() { if (orbDrag) { clearInterval(orbDrag.t); orbDrag = null; } }
function fitOrb(x, y) {
  const s = orbSize(); const d = screen.getDisplayNearestPoint({ x: x + s / 2, y: y + s / 2 }); const wa = d.workArea;
  return { x: Math.round(clamp(x, wa.x - 8, wa.x + wa.width - s + 8)), y: Math.round(clamp(y, wa.y - 8, wa.y + wa.height - s + 8)) };
}
function createOrb() {
  const s = orbSize(); const u = settings.get().ui; const p = u.orbX === null ? defaultOrbPos() : fitOrb(u.orbX, u.orbY);
  orb = new BrowserWindow({ x: p.x, y: p.y, width: s, height: s, frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: false, show: false, webPreferences: webPrefs() });
  orb.setAlwaysOnTop(true, 'screen-saver'); orb.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); lock(orb);
  orb.loadURL(ui.origin + '/orb.html'); orb.once('ready-to-show', () => orb.showInactive());
}
// ---------------- adormecer (opcional): depois de um tempo sem uso o Assistant Lago descarrega a tela pesada (painel) para liberar memória
// e o ícone vira "dormindo". Qualquer clique, atalho, a palavra de ativação ou um aviso acordam tudo e recarregam o painel.
function sleepEligible() {
  const c = settings.get().sleep || {}; if (!c.on || asleep) return false; if (panelMode !== 'hidden' || pinned || gesture) return false;
  if (nowTrack) return false; if (mode !== 'idle') return false; try { if (focus && focus.state && focus.state().active) return false; } catch {}
  return Date.now() - lastActive >= Math.max(1, Math.min(240, Number(c.minutes) || 20)) * 60000;
}
function goSleep(force) {
  if (asleep || !panel || panel.isDestroyed()) return false; if (!force && !sleepEligible()) return false;
  asleep = true; try { panel.webContents.loadURL('about:blank'); } catch {} try { session.defaultSession.clearCache(); } catch {}
  try { if (typeof global.gc === 'function') global.gc(); } catch {} broadcast('state', stateObj()); buildTray(); logger.add('info', 'Assistant Lago adormeceu (painel descarregado).'); return true;
}
function wakeUp(why, then) {
  if (!asleep) { if (then) then(); return; } asleep = false; touch(); broadcast('state', stateObj()); buildTray();
  if (!panel || panel.isDestroyed()) { if (then) then(); return; }
  const done = () => { try { broadcast('state', stateObj()); toPanel('settings', settings.get()); } catch {} if (then) then(); };
  panel.webContents.once('did-finish-load', () => setTimeout(done, 120)); try { panel.webContents.loadURL(ui.origin + '/panel.html'); } catch { done(); }
}
// garante que o estado interno (panelMode) bate com a janela de verdade: evita "cliquei e não abriu"
function syncPanel() {
  if (!panel || panel.isDestroyed()) { try { createPanel(); } catch {} panelMode = 'hidden'; return; }
  const vis = panel.isVisible() && !panel.isMinimized();
  if (panelMode !== 'hidden' && !vis) panelMode = 'hidden'; else if (panelMode === 'hidden' && vis) { try { panel.hide(); } catch {} }
  try { if (panel.webContents.isCrashed()) panel.webContents.reload(); } catch {}
}
// sempre por cima de tudo (inclusive de janelas que roubam o topo): reafirma o nível da janela de tempos em tempos
function keepOnTop() {
  try { if (orb && !orb.isDestroyed() && orb.isVisible()) { orb.setAlwaysOnTop(true, 'screen-saver'); orb.moveTop(); } } catch {}
  try { if (panel && !panel.isDestroyed() && panelMode !== 'hidden' && panel.isVisible()) { panel.setAlwaysOnTop(true, 'screen-saver'); panel.moveTop(); } } catch {}
  try { if (alertWin && !alertWin.isDestroyed() && alertWin.isVisible()) alertWin.moveTop(); } catch {}
}
function createPanel() {
  panel = new BrowserWindow({ width: PANEL_W() + PAD * 2, height: PANEL_H() + PAD * 2, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false, fullscreenable: false, webPreferences: webPrefs() });
  panel.setAlwaysOnTop(true, 'screen-saver'); try { panel.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch {} lock(panel); panel.loadURL(ui.origin + '/panel.html');
  // recuperação: se a tela do painel travar ou fechar sozinha, recarrega sem o usuário precisar fazer nada
  let unrT = null; panel.on('unresponsive', () => { clearTimeout(unrT); unrT = setTimeout(() => { try { logger.add('aviso', 'painel não respondia: recarregando'); panel.webContents.reloadIgnoringCache(); } catch {} }, 4000); }); panel.on('responsive', () => clearTimeout(unrT));
  panel.webContents.on('render-process-gone', (_e, d) => { logger.add('erro', 'painel caiu (' + (d && d.reason) + '): recarregando'); setTimeout(() => { try { if (!asleep) panel.webContents.reload(); } catch {} }, 300); });
  panel.webContents.on('did-fail-load', (_e, code, desc, url) => { if (code !== -3 && url && !/about:blank/.test(url)) setTimeout(() => { try { if (!asleep) panel.webContents.loadURL(ui.origin + '/panel.html'); } catch {} }, 800); });
  panel.on('focus', () => { try { if (xCtx && xCtx.adsFocus) xCtx.adsFocus(); } catch {} }); // clique direto no anúncio com o painel sem foco
  panel.on('close', (e) => { if (!quitting) { e.preventDefault(); hidePanel(true); } });
  panel.on('minimize', () => { panelMode = 'hidden'; try { panel.restore(); panel.hide(); } catch {} });
}
function createEngine() {
  engine = new BrowserWindow({ width: 320, height: 200, show: false, skipTaskbar: true, webPreferences: webPrefs() }); lock(engine); engine.loadURL(ui.origin + '/engine.html');
}
function placeCompact() {
  const ob = orb.getBounds(); const d = screen.getDisplayMatching(ob); const wa = d.workArea; const w = PANEL_W() + PAD * 2, h = PANEL_H() + PAD * 2;
  const below = ob.y + ob.height / 2 < wa.y + wa.height * 0.5;
  let x = ob.x + ob.width / 2 - w / 2, y = below ? ob.y + ob.height - 10 - PAD : ob.y - h + 10 + PAD;
  if (pinned && panelFree) { x = panelFree.x; y = panelFree.y; }
  x = clamp(x, wa.x - PAD, wa.x + wa.width - w + PAD); y = clamp(y, wa.y - PAD, wa.y + wa.height - h + PAD);
  panel.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h }); toPanel('panel:mode', { mode: 'compact', below });
}
function placeFull() {
  const d = screen.getDisplayMatching(orb.getBounds()); const wa = d.workArea; const sv = settings.get().ui.full; let w = sv && sv.w ? Math.min(sv.w, wa.width - 20) : Math.min(1200, wa.width - 40), h = sv && sv.h ? Math.min(sv.h, wa.height - 20) : Math.round(w * 9 / 16); if (!(sv && sv.w) && h > wa.height - 40) { h = wa.height - 40; w = Math.round(h * 16 / 9); }
  panel.setBounds({ x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h }); toPanel('panel:mode', { mode: 'full' });
}
function showPanel(m = 'compact', { focus = false } = {}) {
  touch(); if (asleep) { wakeUp('painel', () => showPanel(m, { focus })); return; }
  clearTimeout(closeTimer); if (!panel || panel.isDestroyed()) return;
  const was = panelMode;
  if (m === 'full') { panel.setAlwaysOnTop(true, 'screen-saver'); panel.setSkipTaskbar(false); placeFull(); } else { panel.setAlwaysOnTop(true, 'screen-saver'); panel.setSkipTaskbar(true); placeCompact(); }
  panelMode = m; if (panel.isMinimized()) panel.restore();
  if (focus || m === 'full') { panel.show(); panel.focus(); } else panel.showInactive(); try { panel.moveTop(); } catch {}
  toPanel('panel:open', { mode: m, first: was === 'hidden' }); broadcast('state', stateObj());
}
function hidePanel(force = false) {
  if (gesture) return; // durante arrasto/redimensionamento o painel nunca fecha sozinho
  if (!panel || panel.isDestroyed() || panelMode === 'hidden') return; if (pinned && !force) return;
  clearTimeout(closeTimer); panelMode = 'hidden'; toPanel('panel:close', {}); broadcast('state', stateObj());
  setTimeout(() => { if (panelMode === 'hidden' && panel && !panel.isDestroyed()) panel.hide(); }, 230);
}
function togglePin(on) {
  pinned = on === undefined ? !pinned : !!on; clearTimeout(closeTimer); if (!pinned) panelFree = null;
  if (pinned && panelMode === 'hidden') showPanel('compact', { focus: true });
  hintOnce(pinned ? 'pin' : 'unpin', pinned ? '📌 Janela fixada. Dois cliques no ícone para soltar.' : 'Janela solta. Um clique no ícone fecha.');
  broadcast('state', stateObj());
}
// dicas de uso: aparecem só 2 vezes (nas primeiras vezes), depois ficam quietas
function hintOnce(key, text, max = 2) { try { const h = (settings.get().ui.hints) || {}; const n = h[key] || 0; if (n >= max) return false; settings.set({ ui: { hints: { [key]: n + 1 } } }); toast(text, 'info'); return true; } catch { return false; } }

// ---------------- arrastar e redimensionar o painel (as bordas e o cabeçalho mandam o gesto; aqui lemos o mouse até soltar)
const MIN_W = 640, MIN_H = 400;
function endGesture() {
  if (!gesture) return; clearInterval(gesture.timer); clearTimeout(gesture.guard); const g = gesture; gesture = null; if (!panel || panel.isDestroyed()) return;
  const b = panel.getBounds();
  if (g.mode === 'resize') { if (panelMode === 'full') settings.set({ ui: { full: { w: b.width, h: b.height } } }); else settings.set({ ui: { compact: { w: b.width - PAD * 2, h: b.height - PAD * 2 } } }); autoGrown = false; if (panelMode === 'compact' && pinned) panelFree = { x: b.x, y: b.y }; toPanel('panel:size', { w: b.width, h: b.height }); }
  else if (panelMode === 'compact') panelFree = { x: b.x, y: b.y };
}
function startGesture({ mode, edge }) {
  if (!panel || panel.isDestroyed() || panelMode === 'hidden') return; endGesture();
  const c0 = screen.getCursorScreenPoint(); const b0 = panel.getBounds(); const wa = screen.getDisplayMatching(b0).workArea; const full = panelMode === 'full'; const pad = full ? 0 : PAD;
  const minW = MIN_W + pad * 2, minH = MIN_H + pad * 2, maxW = wa.width + pad * 2, maxH = wa.height + pad * 2; const e = String(edge || '');
  let lc = c0, still = Date.now(); const step = () => {
    const c = screen.getCursorScreenPoint(); if (c.x !== lc.x || c.y !== lc.y) { lc = c; still = Date.now(); } else if (Date.now() - still > 2500) return endGesture(); // soltou o botão fora da janela
    const dx = c.x - c0.x, dy = c.y - c0.y; let { x, y, width, height } = b0;
    if (mode === 'move') { x = clamp(b0.x + dx, wa.x - width + 140, wa.x + wa.width - 140); y = clamp(b0.y + dy, wa.y - pad, wa.y + wa.height - 70); }
    else {
      if (e.includes('e')) width = clamp(b0.width + dx, minW, Math.min(maxW, wa.x + wa.width + pad - b0.x));
      if (e.includes('s')) height = clamp(b0.height + dy, minH, Math.min(maxH, wa.y + wa.height + pad - b0.y));
      if (e.includes('w')) { const nw = clamp(b0.width - dx, minW, Math.min(maxW, b0.x + b0.width - (wa.x - pad))); x = b0.x + b0.width - nw; width = nw; }
      if (e.includes('n')) { const nh = clamp(b0.height - dy, minH, Math.min(maxH, b0.y + b0.height - (wa.y - pad))); y = b0.y + b0.height - nh; height = nh; }
    }
    const nb = { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }; const o = gesture.last; if (o && o.x === nb.x && o.y === nb.y && o.width === nb.width && o.height === nb.height) return; gesture.last = nb;
    try { panel.setBounds(nb); } catch {}
  };
  gesture = { mode, timer: setInterval(step, 16), guard: setTimeout(endGesture, 20000) };
}
// "janela esperta": algumas abas pedem mais espaço; o painel cresce sozinho (só aumenta) e volta ao tamanho do usuário em abas leves
function ensureSize(w, h) {
  if (!panel || panel.isDestroyed() || panelMode !== 'compact' || gesture || !settings.get().ui.autoGrow) return { ok: true, skipped: true };
  const wa = screen.getDisplayMatching(panel.getBounds()).workArea; const b = panel.getBounds(); const base = { w: PANEL_W() + PAD * 2, h: PANEL_H() + PAD * 2 };
  const want = w ? { w: Math.min(Math.max(base.w, w + PAD * 2), wa.width + PAD * 2), h: Math.min(Math.max(base.h, h + PAD * 2), wa.height + PAD * 2) } : base;
  if (Math.abs(b.width - want.w) < 8 && Math.abs(b.height - want.h) < 8) return { ok: true };
  if (!w && !autoGrown) return { ok: true }; autoGrown = !!w;
  const to = { x: clamp(b.x + (b.width - want.w) / 2, wa.x - PAD, wa.x + wa.width - want.w + PAD), y: clamp(b.y, wa.y - PAD, wa.y + wa.height - want.h + PAD), width: want.w, height: want.h }; let i = 0; const from = { ...b };
  const t = setInterval(() => { i++; const k = 1 - Math.pow(1 - i / 7, 3); try { panel.setBounds({ x: Math.round(from.x + (to.x - from.x) * k), y: Math.round(from.y + (to.y - from.y) * k), width: Math.round(from.width + (to.width - from.width) * k), height: Math.round(from.height + (to.height - from.height) * k) }); } catch {} if (i >= 7) clearInterval(t); }, 16);
  return { ok: true, grown: !!w };
}

// ---------------- aviso de lembrete na tela (janela própria, por cima de tudo, sem roubar o foco)
let adBlocked = 0;
let upcoming = []; let upSig = ''; const upHidden = new Set();
function upcomingTick() {
  const al = settings.get().alarms || {}; const lead = Math.max(0, Math.min(120, Number(al.lead === undefined ? 10 : al.lead))) * 60000; let list = [];
  if (lead > 0 && al.overlay !== false) { const now = Date.now(); try { list = reminders.list(['reminder', 'alarm', 'timer']).map((i) => ({ id: 'r' + i.id, at: i.at, type: i.type, text: i.text || (i.type === 'timer' ? 'Timer' : i.type === 'alarm' ? 'Alarme' : 'Lembrete'), src: { type: i.type, text: i.text, sound: i.sound, overlay: i.overlay, id: i.id } })); } catch {}
    try { if (xCtx && xCtx.upcomingX) list.push(...xCtx.upcomingX(lead)); } catch {}
    list = list.filter((i) => i.at > now && i.at - now <= lead && !upHidden.has(i.id)).sort((a, b) => a.at - b.at).slice(0, 3); }
  const sig = list.map((i) => i.id).join(','); upcoming = list; if (sig !== upSig) { upSig = sig; layoutAlerts(); }
  // sons do aviso prévio: um toque suave quando o cartão aparece, dois no último minuto e um tique por segundo nos últimos 5 s
  if (al.sound !== false && al.preSound !== false) { const now = Date.now(); for (const u of list) { const st = upSnd.get(u.id) || (upSnd.set(u.id, { a: 0, w: 0, t: 99 }), upSnd.get(u.id)); const left = Math.ceil((u.at - now) / 1000);
      if (!st.a) { st.a = 1; toEngine('engine:chime', { kind: 'pre' }); } else if (left <= 60 && !st.w) { st.w = 1; toEngine('engine:chime', { kind: 'warn' }); } else if (left <= 5 && left >= 1 && st.t !== left) { st.t = left; toEngine('engine:chime', { kind: 'tick' }); } }
    if (upSnd.size > 200) for (const k of [...upSnd.keys()]) if (!list.some((u) => u.id === k)) upSnd.delete(k); }
}
const upSnd = new Map();
function layoutAlerts() {
  if (!alertsActive.length && !upcoming.length) { if (alertWin && !alertWin.isDestroyed()) alertWin.hide(); return; }
  const wa = screen.getPrimaryDisplay().workArea; const pos = settings.get().alarms.position || 'direita'; const n = Math.min(alertsActive.length, 4) + upcoming.length; const w = 400, h = n * 112 + 24;
  const x = pos === 'esquerda' ? wa.x + 14 : pos === 'centro' ? Math.round(wa.x + (wa.width - w) / 2) : wa.x + wa.width - w - 14; const y = pos === 'centro' ? Math.round(wa.y + wa.height * 0.18) : wa.y + 14;
  if (!alertWin || alertWin.isDestroyed()) {
    alertWin = new BrowserWindow({ x, y, width: w, height: h, frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: false, show: false, webPreferences: webPrefs(true) });
    alertWin.setAlwaysOnTop(true, 'screen-saver'); lock(alertWin); alertWin.webContents.once('did-finish-load', () => { alertWin.__ready = true; pushAlerts(); }); alertWin.loadURL(ui.origin + '/alert.html');
  }
  alertWin.setBounds({ x, y, width: w, height: h }); if (!alertWin.isVisible()) alertWin.showInactive(); pushAlerts();
}
function pushAlerts() { if (alertWin && !alertWin.isDestroyed() && alertWin.__ready) try { alertWin.webContents.send('alert:list', { items: alertsActive.slice(-4).reverse(), more: Math.max(0, alertsActive.length - 4), upcoming: upcoming.map((u) => ({ id: u.id, at: u.at, type: u.type, text: u.text })), blink: (settings.get().alarms || {}).blink !== false }); } catch {} }
function showAlert(a) {
  const id = a.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 5)); const al = settings.get().alarms || {};
  alertsActive.push({ id, title: a.title || 'Lembrete', text: a.text || '', type: a.type || 'reminder', snooze: a.snooze || al.snooze || 10, at: Date.now(), src: a.src || null });
  layoutAlerts(); if (al.seconds > 0) setTimeout(() => dismissAlert(id), al.seconds * 1000);
}
function dismissAlert(id) { const i = alertsActive.findIndex((x) => x.id === id); if (i >= 0) alertsActive.splice(i, 1); layoutAlerts(); }
function alertAction({ id, act, minutes }) {
  if (act === 'hideUp') { upHidden.add(id); upcomingTick(); layoutAlerts(); return; }
  const a = alertsActive.find((x) => x.id === id); if (!a) return;
  if (act === 'snooze' && a.src) { reminders.snooze(a.src, minutes || a.snooze); toast(`Ok, te lembro de novo em ${minutes || a.snooze} minutos.`); }
  dismissAlert(id);
}

// ---------------- painel flutuante de hardware (widget)
function widgetApply() { if (widgetWin && !widgetWin.isDestroyed()) { try { widgetWin.setOpacity(settings.get().widget.opacity || 0.92); } catch {} } }
function widgetSize(compact) { return compact ? { w: 230, h: 84 } : { w: 264, h: 204 }; }
function widgetTick() {
  if (!widgetWin || widgetWin.isDestroyed()) return; widgetN++;
  monitor.widgetStats({ temp: settings.get().widget.temp !== false && widgetN % 5 === 1 }).then((st) => { if (widgetWin && !widgetWin.isDestroyed()) widgetWin.webContents.send('widget:stats', st); }).catch(() => {});
}
function openWidget() {
  if (widgetWin && !widgetWin.isDestroyed()) { widgetWin.show(); return; }
  const w = settings.get().widget; const sz = widgetSize(w.compact); const wa = screen.getPrimaryDisplay().workArea;
  const x = w.x === null || w.x === undefined ? wa.x + wa.width - sz.w - 24 : w.x; const y = w.y === null || w.y === undefined ? wa.y + 80 : w.y;
  widgetWin = new BrowserWindow({ x: clamp(x, wa.x - 20, wa.x + wa.width - 60), y: clamp(y, wa.y - 10, wa.y + wa.height - 40), width: sz.w, height: sz.h, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, webPreferences: webPrefs(true) });
  widgetWin.setAlwaysOnTop(true, 'screen-saver'); lock(widgetWin); widgetWin.loadURL(ui.origin + '/widget.html'); widgetWin.once('ready-to-show', () => { if (!widgetWin || widgetWin.isDestroyed()) return; widgetWin.showInactive(); widgetApply(); widgetTick(); });
  widgetWin.on('moved', () => { try { const b = widgetWin.getBounds(); settings.set({ widget: { x: b.x, y: b.y } }); } catch {} });
  widgetWin.on('closed', () => { clearInterval(widgetTimer); widgetTimer = null; widgetWin = null; });
  clearInterval(widgetTimer); widgetTimer = setInterval(widgetTick, 2000);
}
function widgetSet(on) {
  settings.set({ widget: { on: !!on } }); if (on) openWidget(); else { clearInterval(widgetTimer); widgetTimer = null; if (widgetWin && !widgetWin.isDestroyed()) widgetWin.close(); widgetWin = null; }
  broadcast('settings', settings.forUi()); return { ok: true, message: on ? 'Painel de hardware ligado. Arraste para onde quiser.' : 'Painel de hardware desligado.' };
}
function widgetCompact(compact) { settings.set({ widget: { compact } }); if (widgetWin && !widgetWin.isDestroyed()) { const sz = widgetSize(compact); const b = widgetWin.getBounds(); widgetWin.setBounds({ x: b.x, y: b.y, width: sz.w, height: sz.h }); widgetWin.webContents.send('widget:mode', { compact }); } return { ok: true }; }

// ---------------- boost, congelar, perfis
const frozenPids = new Set();
async function boostRun() {
  const r = await procs.boost({ settings, freeRam: () => sys.freeRam(), emit: (t) => emit('task', { id: 'boost', label: t, state: 'run' }) });
  const want = new Set(((settings.get().boost || {}).suspend || []).map((x) => String(x).toLowerCase())); if (want.size) { const all = await procs.list(); for (const p of all) if (want.has(p.exe.toLowerCase()) && !p.protected) p.pids.forEach((x) => frozenPids.add(x)); }
  toast(r.message); return r;
}
async function suspendApps(on, names) {
  if (!on) { const ids = [...frozenPids]; if (!ids.length) return { ok: true, message: 'Não havia nada congelado por mim.' }; const r = await procs.setSuspended(ids, false); frozenPids.clear(); return { ok: true, message: r.ok ? 'Programas retomados.' : 'Nada para retomar.' }; }
  const list = (names && names.length ? names : (settings.get().boost || {}).suspend || []).map((x) => String(x).toLowerCase().replace(/\.exe$/, ''));
  if (!list.length) return { ok: false, message: 'Diga quais programas congelar (ex.: "congela o chrome") ou monte a lista na aba Otimizar → Boost e foco.' };
  const all = await procs.list(); const pids = all.filter((p) => !p.protected && list.some((n) => p.name.toLowerCase() === n || p.name.toLowerCase().includes(n))).flatMap((p) => p.pids);
  if (!pids.length) return { ok: false, message: 'Não achei esses programas abertos.' }; const r = await procs.setSuspended(pids, true); if (r.ok) pids.forEach((x) => frozenPids.add(x)); return r.ok ? { ok: true, message: r.message + ' Diga "descongela tudo" para voltar.' } : r;
}
async function runProfile(p) {
  const r = await profilesMod.runProfile(p, {
    openApp: (n) => sys.openApp(n, settings.get().apps), openSite: async (u) => { await openExternal(/^https?:/i.test(u) ? u : 'https://' + u); return { ok: true }; },
    openPath: async (pth) => { const e = await shell.openPath(pth); return { ok: !e, message: e || '' }; }, close: (names) => procs.closeNames(names), boost: () => boostRun(), focusStart: (m) => { const f = settings.get().focus || {}; return focus.start({ minutes: m, silence: f.silence !== false, suspend: f.suspend || [], close: f.close || [] }); }, focusStop: () => focus.stop('manual'),
    gamer: (on) => { if (on) { gamer.manual = true; return gamer.activate('manual'); } return gamer.deactivate(); }, setVolume: (v) => sys.volume('definir', v), power: async (k) => { const g = k === 'alto' ? profilesMod.HIGH : profilesMod.BALANCED; const r = await require('./src/powershell').run('powercfg', ['/setactive', g]); return { ok: r.code === 0, message: r.code === 0 ? 'plano de energia ' + (k === 'alto' ? 'alto desempenho' : 'equilibrado') : 'não consegui mudar o plano' }; },
    say: (t) => speak(t), tool: (n, a) => brain.exec(n, a || {}, { confirmed: true }), sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  });
  toast(r.message); logger.add('perfil', r.message + ' ' + r.log.join(' | ')); broadcast('chat', { role: 'zeus', text: r.message + '\n' + r.log.join('\n'), ok: r.ok }); return r;
}
async function screenshotDataUrl() {
  const d = screen.getPrimaryDisplay(); const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.min(2560, Math.round(d.size.width * d.scaleFactor)), height: Math.min(1440, Math.round(d.size.height * d.scaleFactor)) } });
  const sc = src.find((x) => x.display_id === String(d.id)) || src[0]; return sc ? sc.thumbnail.toDataURL() : null;
}

// ---------------- orb: eventos
let cursorTimer = null; let lastLook = { x: 9, y: 9 };
function startLook() { // olhos do polvo seguem o mouse; ritmo adaptativo: rápido enquanto o mouse se mexe, bem mais lento quando parado/escondido
  let still = 0; const tick = () => {
    let next = 110;
    try {
      if (orb && !orb.isDestroyed() && orb.isVisible() && !(settings.get().ui || {}).lite) {
        const c = screen.getCursorScreenPoint(); const b = orb.getBounds();
        const dx = (c.x - (b.x + b.width / 2)) / 450, dy = (c.y - (b.y + b.height / 2)) / 450; const x = clamp(dx, -1, 1), y = clamp(dy, -1, 1);
        if (Math.abs(x - lastLook.x) > 0.04 || Math.abs(y - lastLook.y) > 0.04) { lastLook = { x, y }; still = 0; if (!asleep) try { orb.webContents.send('orb:look', { x, y }); } catch {} } else still++;
        next = still > 30 ? 350 : 110;
      } else next = 1000;
    } catch {}
    cursorTimer = setTimeout(tick, next);
  }; tick();
}
function savePos() { const b = orb.getBounds(); settings.set({ ui: { orbX: b.x, orbY: b.y } }); }
function snapOrb() {
  if (!settings.get().ui.snap) return; const b = orb.getBounds(); const wa = screen.getDisplayMatching(b).workArea; const T = 36; let { x, y } = b;
  if (Math.abs(b.x - wa.x) < T) x = wa.x - 8; else if (Math.abs(b.x + b.width - (wa.x + wa.width)) < T) x = wa.x + wa.width - b.width + 8;
  if (Math.abs(b.y - wa.y) < T) y = wa.y - 4; else if (Math.abs(b.y + b.height - (wa.y + wa.height)) < T) y = wa.y + wa.height - b.height + 4;
  setOrbXY(x, y);
}
function orbPreset(name) {
  const s = orbSize(); const wa = screen.getDisplayMatching(orb.getBounds()).workArea; const cx = wa.x + wa.width / 2 - s / 2, cy = wa.y + wa.height / 2 - s / 2;
  const P = { 'topo-centro': [cx, wa.y - 4], 'topo-esquerda': [wa.x + 20, wa.y - 4], 'topo-direita': [wa.x + wa.width - s - 20, wa.y - 4], 'esquerda': [wa.x - 8, cy], 'direita': [wa.x + wa.width - s + 8, cy], 'baixo-centro': [cx, wa.y + wa.height - s + 4], 'baixo-esquerda': [wa.x + 20, wa.y + wa.height - s + 4], 'baixo-direita': [wa.x + wa.width - s - 20, wa.y + wa.height - s + 4] }[name];
  if (!P) return; setOrbXY(P[0], P[1]); savePos(); if (panelMode === 'compact') placeCompact();
}

// ---------------- voz: falar
const cleanSpeech = (t) => String(t || '').replace(/https?:\/\/\S+/g, '').replace(/[*_`#>~|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 1800);
function splitChunks(t, max = 380) {
  const sents = t.split(/(?<=[.!?…])\s+/); const out = []; let cur = '';
  for (const s of sents) { if ((cur + ' ' + s).trim().length > max && cur) { out.push(cur.trim()); cur = s; } else cur = (cur + ' ' + s).trim(); }
  if (cur) out.push(cur); return out.flatMap((c) => (c.length > max * 1.5 ? c.match(new RegExp(`.{1,${max}}(\\s|$)`, 'g')) || [c] : [c]));
}
function waitEngine(id, ms = 90000) { return new Promise((res) => { const to = setTimeout(() => { waiters.delete(id); res(); }, ms); waiters.set(id, () => { clearTimeout(to); res(); }); }); }
let idc = 0;
const wavFile = (dir, key) => path.join(dir, key + '.wav');
// cache de voz (Edge/Piper): respostas repetidas ("Pausado.", "Volume em 30%", "Curti...") saem na hora, sem síntese nem rede
const memTts = new Map();
async function cachedSynth(eng, voice, rate, text, fn) {
  const key = require('crypto').createHash('sha1').update(`v1|${eng}|${voice}|${rate}|${text}`).digest('hex'); if (memTts.has(key)) { const b = memTts.get(key); memTts.delete(key); memTts.set(key, b); return b; }
  const dir = path.join(app.getPath('userData'), 'tts-cache'); const f = path.join(dir, eng + '-' + key + '.bin'); let b = null; try { b = fs.readFileSync(f); } catch {}
  if (!b) { b = await fn(); try { fs.mkdirSync(dir, { recursive: true }); if (b && b.length < 2e6) fs.writeFileSync(f, b); } catch {} }
  memTts.set(key, b); if (memTts.size > 80) memTts.delete(memTts.keys().next().value); return b;
}
async function geminiWav(text, voiceName) { // 1 chamada por resposta; frases repetidas vêm do cache em disco (não gastam cota)
  const dir = path.join(app.getPath('userData'), 'tts-cache'); fs.mkdirSync(dir, { recursive: true }); const f = wavFile(dir, require('crypto').createHash('sha1').update(`v2|${gemini.model('tts')}|${voiceName}|${text}`).digest('hex'));
  try { return fs.readFileSync(f); } catch {}
  const r = await gemini.tts(text, voiceName); const wav = Buffer.from(pcm16ToWav(Buffer.from(r.pcmB64, 'base64'), r.rate)); try { fs.writeFileSync(f, wav); const fl = fs.readdirSync(dir).map((x) => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((m, n) => n.t - m.t); fl.slice(200).forEach((o) => fs.unlinkSync(path.join(dir, o.x))); } catch {} return wav;
}
const toastOnce = (k, msg) => { if (!lastToast[k] || Date.now() - lastToast[k] > 300000) { lastToast[k] = Date.now(); toast(msg); } };
async function playWavBuf(buf, my, mime) { if (my !== speakId) return false; const id = ++idc; toEngine('engine:play', { id, wavB64: buf.toString('base64'), mime }); await waitEngine(id); return my === speakId; }
async function speak(text) { // fala e, ao terminar normalmente, toca o "tim" curtinho de fim
  const spoke = await speakInner(text); const v = settings.get().voice;
  if (spoke && v.chime !== false && v.endChime !== false) toEngine('engine:chime', { kind: 'done' });
}
async function speakInner(text) {
  text = tr(String(text == null ? '' : text)); // la voix parle toujours en français
  const v = settings.get().voice; if (!v.speak) return; if (v.quiet || (v.quietOnGame && gamer && gamer.active)) return; // modo silencioso: só mostra o texto
  let t = cleanSpeech(text); if (!t) return; const my = ++speakId;
  if (v.shortSpeech !== false && t.length > 320) { let o = ''; for (const x of t.split(/(?<=[.!?])\s+/)) { if (o && (o + ' ' + x).length > 300) break; o = (o + ' ' + x).trim(); } t = o || t.slice(0, 300); } // fala só o essencial; o texto completo fica no painel
  const order = v.engine === 'gemini' ? ['gemini', 'edge', 'piper', 'windows'] : v.engine === 'edge' ? ['edge', 'piper', 'windows'] : v.engine === 'piper' ? ['piper', 'windows'] : ['windows'];
  for (const eng of order) {
    if (my !== speakId) return false;
    try {
      if (eng === 'gemini') {
        if (!gemini.hasKey() || gemini.coolLeft('tts')) continue; const chunks = splitChunks(t, 500); const one = chunks[0] + (chunks[1] && (chunks[0] + chunks[1]).length <= 520 ? ' ' + chunks[1] : '');
        const wav = await geminiWav(one, v.voiceName); if (!(await playWavBuf(wav, my))) return false; return true;
      }
      if (eng === 'edge') {
        if (edge.down()) { if (v.engine === 'edge') toastOnce('edge', 'A voz online (Edge) está indisponível agora — usando a voz natural local.'); continue; }
        const chunks = splitChunks(pronounce(t), 240).slice(0, 4); const jobs = chunks.map((c) => cachedSynth('edge', v.edgeVoice || '', v.rate || 1, c, () => edge.synth(c, { rate: v.rate || 1 }))); jobs.forEach((j) => j.catch(() => {}));
        for (const j of jobs) { const w = await j; if (!(await playWavBuf(w, my, 'audio/mpeg'))) return false; } return true;
      }
      if (eng === 'piper') {
        if (!piper.ready()) { if (v.engine === 'piper') toastOnce('piper', 'A voz natural ainda não está instalada (Ajustes → Voz). Usando a voz do Windows por enquanto.'); continue; }
        const chunks = splitChunks(pronounce(t), 240).slice(0, 6); const jobs = chunks.map((c) => cachedSynth('piper', v.piperVoice || '', v.rate || 1, c, () => piper.synth(c, { rate: v.rate || 1 }))); jobs.forEach((j) => j.catch(() => {}));
        for (const j of jobs) { const w = await j; if (!(await playWavBuf(w, my))) return false; } return true;
      }
    } catch (e) { if (eng === 'gemini') toastOnce('tts', 'Voz do Gemini indisponível (' + friendly(e) + ') — usando outra voz.'); else logger.add('erro', eng + ' voz: ' + e.message); }
  }
  for (const c of splitChunks(pronounce(t)).slice(0, 4)) { if (my !== speakId) return false; const id = ++idc; toEngine('engine:speakLocal', { id, text: c }); await waitEngine(id); }
  return my === speakId;
}
function stopSpeaking() { speakId++; toEngine('engine:stop', {}); for (const [, f] of waiters) f(); waiters.clear(); }

// ---------------- serviços auxiliares
async function screenshot() {
  const d = screen.getPrimaryDisplay(); const sz = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
  const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: sz }); const s = src.find((x) => x.display_id === String(d.id)) || src[0]; if (!s) return null;
  const dir = path.join(app.getPath('pictures'), 'Assistant Lago'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'print_' + new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + '.png'); fs.writeFileSync(f, s.thumbnail.toPNG()); return f;
}
async function screenshotB64(maxW = 1280) {
  const d = screen.getPrimaryDisplay(); const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) } });
  const sc = src.find((x) => x.display_id === String(d.id)) || src[0]; if (!sc) return null; let img = sc.thumbnail; const sz = img.getSize(); if (sz.width > maxW) img = img.resize({ width: maxW }); return img.toJPEG(70).toString('base64');
}
async function runSpeed() {
  broadcast('net:progress', { phase: 'start' }); emit('task', { id: 'net', label: 'Medindo a velocidade da internet…', state: 'run' });
  try { const r = await speedTest({ fetchImpl: zfetch, onProgress: (p) => broadcast('net:progress', p) }); broadcast('net:result', r); emit('task', { id: 'net', label: speedSpeech(r), state: 'done' }); return r; }
  catch (e) { emit('task', { id: 'net', label: e.message, state: 'done' }); broadcast('net:progress', { phase: 'error', message: e.message }); throw e; }
}
async function startTransferSvc() {
  if (transfer) return { ok: true, message: 'A transferência por Wi‑Fi já está ligada.', data: await transferInfo() };
  const docs = path.join(app.getPath('documents'), 'Assistant Lago'); const p = settings.get().phone;
  transfer = startTransfer({ control: () => (((settings.get().x || {}).remote || {}).on && xCtx ? xCtx.remoteControl : null), shareDir: p.shareDir || path.join(docs, 'Compartilhado'), receiveDir: p.receiveDir || path.join(docs, 'Recebidos'), onEvent: (e) => {
    if (e.type === 'upload') toast('Recebi do celular: ' + e.name); else if (e.type === 'text') { clipboard.writeText(e.text); toast('Texto do celular copiado para sua área de transferência.'); } else if (e.type === 'stopped') { transfer = null; broadcast('phone:transfer', null); }
  } });
  try { await transfer.listen(); } catch (e) { transfer = null; return { ok: false, message: 'Não consegui ligar a transferência: ' + e.message }; }
  const info = await transferInfo(); broadcast('phone:transfer', info);
  return { ok: true, message: 'Transferência ligada. Escaneie o QR Code com a câmera do celular (mesmo Wi‑Fi). Se o Windows perguntar sobre o firewall, permita em redes privadas.', data: info };
}
async function transferInfo() { if (!transfer) return null; let qr = null; try { qr = await require('qrcode').toDataURL(transfer.url, { margin: 1, width: 240 }); } catch {} return { url: transfer.url, qr, receiveDir: transfer.receiveDir, shareDir: transfer.shareDir }; }

async function dailySummary() {
  const parts = []; const now = new Date(); const h = now.getHours(); const set = settings.get();
  parts.push(`${h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'} ! Nous sommes le ${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}.`);
  if (set.system.city) { try { parts.push(info.weatherSpeech(await info.weather(set.system.city))); } catch { parts.push('Je n’ai pas pu consulter la météo.'); } } else parts.push('Indiquez votre ville dans l’onglet Météo pour que j’ajoute le temps.');
  const today = reminders.list(['reminder', 'alarm', 'timer']).filter((i) => new Date(i.at).toDateString() === now.toDateString());
  parts.push(today.length ? 'Seus lembretes de hoje: ' + today.map((i) => reminders.describe(i)).join('; ') + '.' : 'Você não tem lembretes para hoje.');
  try { const ag = await agenda(0); if (ag.length) parts.push(U.agendaSpeech(ag, 'hoje')); } catch {}
  try { const q = await info.quotes(['USD', 'EUR']); parts.push('Cotações: ' + info.quoteSpeech(q)); } catch {}
  if (set.gemini.news !== false) { try { parts.push(info.newsSpeech(await info.news(set.info?.topics || ['brasil', 'tecnologia']), 3)); } catch {} }
  return { ok: true, message: parts.join(' ') };
}
async function agenda(offsetDays = 0) {
  const src = settings.get().system.icsUrl; if (!src) throw new Error('Cole o link do seu calendário (.ics) em Ajustes → Agenda.');
  const txt = /^https?:/i.test(src) ? await (await zfetch(src)).text() : fs.readFileSync(src, 'utf8'); const a = new Date(); a.setDate(a.getDate() + offsetDays); a.setHours(0, 0, 0, 0); const b = new Date(a); b.setHours(23, 59, 59, 999);
  return U.parseIcs(txt, a, b);
}
function rename(nome) {
  const n = Settings.cleanName(nome); if (!n || n.length < 2) return { ok: false, message: 'Esse nome não serve. Use de 2 a 24 letras ou números.' };
  settings.set({ name: n }); broadcast('name', n); broadcast('state', stateObj()); return { ok: true, message: `Pronto! A partir de agora é só me chamar de ${n}. Por exemplo: "Oi ${n}".` };
}
const uiApi = {
  goto(tab, open) { if (open) showPanel(panelMode === 'full' ? 'full' : 'compact', { focus: false }); toPanel('ui:goto', tab); },
  emit(ch, p) { toPanel(ch, p); },
  async action(a, v) {
    switch (a) {
      case 'minimizar': hidePanel(true); return { ok: true, message: 'Pronto, fiquei só no cantinho.' };
      case 'maximizar': showPanel('full', { focus: true }); return { ok: true, message: 'Abrindo a janela completa.' };
      case 'abrir_painel': pinned = true; showPanel('compact'); return { ok: true, message: 'Painel aberto.' };
      case 'fechar_painel': pinned = false; hidePanel(true); return { ok: true, message: 'Painel fechado.' };
      case 'abrir_ajustes': showPanel('full', { focus: true }); toPanel('ui:goto', 'ajustes'); return { ok: true, message: 'Abri os ajustes.' };
      case 'abrir_aba': { const t = String(v || 'inicio'); showPanel(panelMode === 'full' ? 'full' : 'compact', { focus: false }); toPanel('ui:goto', t); return { ok: true, message: `Abrindo ${t}.` }; }
      case 'calar': stopSpeaking(); return { ok: true, message: '' };
      case 'mudo_mic': { const mute = v !== false; setListening(!mute); if (!mute && !settings.get().voice.listening) return { ok: true, message: 'Para conversar por voz, siga o passo a passo que abri no painel (chave grátis do Groq).' }; return { ok: true, message: mute ? `Modo privacidade ligado. Não estou mais ouvindo. Para voltar, use o ícone da bandeja ou ${settings.get().system.hotkeyMute}.` : 'Voltei a ouvir.' }; }
      default: return { ok: false, message: 'Ação de interface desconhecida.' };
    }
  },
};
function setStandby(on) { settings.set({ voice: { standby: !!on } }); setMode('idle'); buildTray(); broadcast('settings', settings.forUi()); toast(on ? `Em repouso: só respondo a "${settings.get().name}, ${settings.get().voice.startPhrase}".` : 'Voltei a ouvir.'); }
async function voiceSleep() { const s = settings.get(); const v = s.voice; if (v.stopMode === 'off') { await speak(`Ok, parei de ouvir. Para voltar, use ${s.system.hotkeyMute}.`); setListening(false); } else { await speak(`Ok, em repouso. Diga ${s.name}, ${v.startPhrase}, para me chamar.`); setStandby(true); } }
function setListening(on) { if (on && !cloud.key('groq') && !gemini.hasKey()) { showPanel(panelMode === 'full' ? 'full' : 'compact', { focus: true }); setTimeout(() => toPanel('voice:tut', {}), 300); return; } // 1.14: sem a chave grátis, mostra o tutorial
  settings.set({ voice: { listening: !!on, ...(on ? { standby: false } : {}) } }); applyEngineConfig(); setMode('idle'); buildTray(); }
function applyEngineConfig() { const v = settings.get().voice; toEngine('engine:config', { micId: v.micId, outId: v.outId, sensitivity: v.sensitivity, listening: v.listening, volume: v.volume, chime: v.chime, denoise: v.denoise, rate: v.rate, winVoice: v.winVoice }); }

// ---------------- bandeja, atalhos, autostart
function buildTray() {
  const icon = trayCustom || nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png')); if (tray && trayCustom !== undefined) { try { tray.setImage(icon); } catch {} } if (!tray) { tray = new Tray(icon); tray.on('double-click', () => showPanel('full', { focus: true })); }
  const s = settings.get();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `${s.name} ${VERSION}`, enabled: false }, { type: 'separator' },
    { label: 'Ouvrir le panneau', click: () => { pinned = true; showPanel('compact', { focus: true }); } }, { label: 'Fixer / détacher le panneau', click: () => togglePin() }, { label: 'Fenêtre complète', click: () => showPanel('full', { focus: true }) },
    { label: 'Boost PC maintenant', click: () => { boostRun().catch(() => {}); } },
    { label: 'Mode concentration (25 min)', type: 'checkbox', checked: !!(focus && focus.active), click: (mi) => { if (mi.checked) focus.start({ minutes: 25, silence: true, suspend: (settings.get().focus || {}).suspend || [], close: [] }); else focus.stop('manual'); } },
    { label: 'Panneau matériel flottant', type: 'checkbox', checked: !!settings.get().widget.on, click: (mi) => widgetSet(mi.checked) },
    { label: 'Notes et rappels (barre latérale)', click: () => { showPanel(panelMode === 'full' ? 'full' : 'compact', { focus: true }); toPanel('ui:dock', { open: true }); } },
    { label: 'Écouter maintenant (sans dire le nom)', click: () => voice.forceNext() },
    { label: 'Veille (n’écoute que la phrase de réveil)', type: 'checkbox', checked: !!s.voice.standby, click: (mi) => setStandby(mi.checked) },
    { label: 'Mode confidentialité (arrêter d’écouter)', type: 'checkbox', checked: !s.voice.listening, click: (m) => setListening(!m.checked) },
    { label: 'Démarrer avec Windows', type: 'checkbox', checked: s.system.autostart, click: (m) => { settings.set({ system: { autostart: m.checked } }); applyAutostart(); } },
    { type: 'separator' }, { label: 'Quitter', click: () => { quitting = true; app.quit(); } },
  ]));
}
// 1.14: na versão portátil o process.execPath é uma pasta temporária que some; o Windows tem que abrir o .exe portátil de verdade
function applyAutostart() { try { if (!app.isPackaged) return; const on = !!settings.get().system.autostart; const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  if (process.env.PORTABLE_EXECUTABLE_FILE) { try { app.setLoginItemSettings({ openAtLogin: false, args: ['--hidden'] }); } catch {} } // apaga a entrada antiga que apontava para a pasta temporária
  app.setLoginItemSettings({ openAtLogin: on, path: exe, args: ['--hidden'] }); } catch {} }
function registerHotkeys() {
  globalShortcut.unregisterAll(); const s = settings.get().system;
  try { if (s.hotkeyTalk) globalShortcut.register(s.hotkeyTalk, () => voice.forceNext()); } catch {}
  try { if (s.hotkeyBoost) globalShortcut.register(s.hotkeyBoost, () => { boostRun().catch(() => {}); }); } catch {}
  try { if (s.hotkeyDock) globalShortcut.register(s.hotkeyDock, () => { showPanel(panelMode === 'full' ? 'full' : 'compact', { focus: true }); toPanel('ui:dock', { toggle: true }); }); } catch {}
  try { if (xSvc) xSvc.registerHotkeys(); } catch {}
  try { if (s.hotkeyMute) globalShortcut.register(s.hotkeyMute, () => { if (settings.get().voice.standby) return setStandby(false); setListening(!settings.get().voice.listening); toast(settings.get().voice.listening ? 'Voltei a ouvir.' : 'Modo privacidade: parei de ouvir.'); }); } catch {}
}

// ---------------- IPC
const ALLOWED_SETTINGS = new Set(['name', 'aliases', 'gemini', 'voice', 'ui', 'system', 'apps', 'customCommands', 'gamer', 'alerts', 'spotify', 'phone', 'info', 'home', 'search', 'ollama', 'ai', 'clean', 'boost', 'focus', 'alarms', 'clip', 'profiles', 'widget', 'x', 'convert']);
function applySettingsSideEffects(patch) {
  if (patch.system) { applyAutostart(); registerHotkeys(); }
  if (patch.voice) applyEngineConfig();
  if (patch.widget) widgetApply(); if (patch.clip && clipH) clipH.paused = settings.get().clip.on === false;
  if (patch.name) { broadcast('name', settings.get().name); buildTray(); }
  if (patch.ui && patch.ui.orbSize && orb) { const s = orbSize(); const b = orb.getBounds(); orb.setBounds({ x: b.x, y: b.y, width: s, height: s }); }
  broadcast('settings', settings.forUi());
}
function setupIpc() {
  const H = (ch, fn) => ipcMain.handle(ch, async (e, p) => { try { return await fn(p || {}, e); } catch (err) { return { ok: false, message: String(err.message || err) }; } });
  H('settings:get', () => settings.forUi());
  H('settings:set', (patch) => { const clean_ = {}; for (const k of Object.keys(patch)) if (ALLOWED_SETTINGS.has(k)) clean_[k] = patch[k]; settings.set(clean_); if (clean_.voice && (clean_.voice.piperVoice !== undefined) && piper) broadcast('piper:status', piper.status());
    applySettingsSideEffects(clean_); return { ok: true }; });
  H('secret:set', ({ key, value }) => { if (!['gemini', 'ha_token', 'groq', 'openrouter', 'omniroute'].includes(key)) return { ok: false }; settings.setSecret(key, String(value || '').trim()); if (key === 'gemini') gemini.override = {}; broadcast('settings', settings.forUi()); return { ok: true }; });
  H('brain:text', async ({ text, speakIt }) => { broadcast('chat', { role: 'user', text }); setMode('thinking'); const r = await brain.handle(text, { source: 'texto' }); broadcast('chat', { role: 'zeus', text: r.reply, ok: r.ok, confirm: r.confirm }); setMode('idle'); if (speakIt && r.reply) speak(r.reply); return r; });
  H('brain:confirm', async ({ yes }) => { const r = await brain.answerConfirm(yes); broadcast('chat', { role: 'zeus', text: r.message || r.reply, ok: r.ok }); return r; });
  H('tools:run', async ({ name, args }) => { const r = await brain.exec(name, args || {}); if (r.message) broadcast('chat', { role: 'zeus', text: r.message, ok: r.ok, confirm: r.confirm }); return r; });
  H('win:mode', ({ mode: m }) => { if (m === 'full') showPanel('full', { focus: true }); else if (m === 'compact') showPanel('compact', { focus: true }); else hidePanel(true); return { ok: true }; });
  H('win:minimize', () => { hidePanel(true); return { ok: true }; });
  H('win:close', () => { pinned = false; hidePanel(true); return { ok: true }; });
  H('win:pin', ({ on }) => { pinned = on === undefined ? !pinned : !!on; broadcast('state', stateObj()); return { ok: true, pinned }; });
  H('win:nav', ({ tab }) => { toPanel('ui:goto', String(tab || 'inicio')); return { ok: true }; });
  H('clean:run', async ({ itens }) => brain.exec('limpar', { itens }));
  H('sys:stats', async () => ({ stats: await monitor.stats({ withGpu: true }), gamer: gamer.active, batteries: [] }));
  H('gamer:state', () => ({ active: gamer.active }));
  H('reminders:list', () => ({ items: reminders.list().map((i) => ({ ...i, desc: reminders.describe(i) })), notes: notes.list().map((n) => ({ id: n.id, t: n.updated, text: n.body })) }));
  H('reminders:cancel', ({ id }) => ({ ok: true, n: reminders.cancel(id) }));
  H('reminders:schedule', ({ label, tool, args, time, days }) => { reminders.schedule({ label, tool, args, time, days }); return { ok: true }; });
  H('phone:info', async () => ({ ...(await phone.info()), transfer: await transferInfo() }));
  H('phone:download', () => phone.download((t) => broadcast('task', { id: 'phone', label: t, state: 'run' })).then((r) => { broadcast('task', { id: 'phone', label: r.message, state: 'done' }); return r; }));
  H('phone:mirror', ({ serial }) => phone.mirror(serial)); H('phone:stop', () => phone.stopMirror()); H('phone:wireless', ({ serial }) => phone.enableWireless(serial));
  H('phone:connect', ({ hostport }) => phone.connect(String(hostport || '').trim())); H('phone:pair', ({ hostport, code }) => phone.pair(String(hostport || '').trim(), String(code || '').trim()));
  H('phone:disconnect', () => { phone.cancelPairing(); return phone.disconnectAll(); }); H('phone:qr', () => phone.qrPairing()); H('phone:qrCancel', () => { phone.cancelPairing(); return { ok: true }; });
  H('phone:push', async () => { const r = await dialog.showOpenDialog(panel, { properties: ['openFile', 'multiSelections'] }); if (r.canceled) return { ok: false, message: 'Cancelado.' }; let last; for (const f of r.filePaths) last = await phone.pushFile(f); return last; });
  H('phone:pull', async () => { const dest = path.join(app.getPath('documents'), 'Assistant Lago', 'Do celular'); return phone.pull('/sdcard/DCIM/Camera', dest); });
  H('phone:airplay', () => phone.airplay()); H('phone:transferStart', () => startTransferSvc()); H('phone:transferStop', () => { if (transfer) transfer.stop(); return { ok: true }; });
  H('phone:batteries', async () => { const l = [...(await monitor.controllers()), ...(await phone.batteries())]; broadcast('batteries', l); return l; });
  H('spotify:connect', () => spotify.connect().then((r) => { broadcast('settings', settings.forUi()); return r; }));
  H('spotify:disconnect', () => { const r = spotify.disconnect(); broadcast('settings', settings.forUi()); return r; });
  H('gemini:test', async () => { if (!gemini.hasKey()) return { ok: false, message: 'Cole a chave primeiro.' }; try { const t = await gemini.ask('Responda apenas com a palavra: funcionando'); return { ok: true, message: 'Gemini respondeu: ' + t.slice(0, 60) + ' (modelo ' + gemini.model('chat') + ')' }; } catch (e) { return { ok: false, message: friendly(e) }; } });
  H('piper:status', () => piper.status());
  H('piper:install', async (a) => piper.install({ force: !!(a && a.force) }));
  H('piper:cancel', () => { piper.cancel(); return { ok: true }; });
  H('gemini:selftest', async () => { const r = await gemini.selfTest(settings.get().name); return { ok: r.every((x) => x.ok), steps: r }; });
  H('gemini:auto', async () => { try { const { res, tried } = await gemini.autoPick(); const g = {}; if (res.chat) g.modelChat = res.chat; if (res.transcribe || res.chat) g.modelTranscribe = res.transcribe || res.chat; if (res.tts) g.modelTts = res.tts; if (!g.modelChat) return { ok: false, message: 'Nenhum modelo de conversa respondeu: ' + (tried.chat || []).slice(0, 3).join(' | ') }; gemini.override = {}; settings.set({ gemini: g }); return { ok: true, message: 'Modelos que funcionaram: conversa ' + g.modelChat + ', transcrição ' + g.modelTranscribe + (g.modelTts ? ', voz ' + g.modelTts : ' (voz: nenhum TTS respondeu, uso a voz do Windows)'), models: g }; } catch (e) { return { ok: false, message: friendly(e) }; } });
  H('ollama:test', async () => { try { if (!ollama.enabled()) return { ok: false, message: 'Informe o nome do modelo (ex.: llama3.2) e instale-o com "ollama pull".' }; const l = await ollama.models(); const mod = ollama.cfg().model; if (!l.some((x) => x === mod || x.split(':')[0] === mod.split(':')[0])) return { ok: false, message: 'O Ollama está rodando, mas não tem o modelo "' + mod + '". Instalados: ' + (l.join(', ') || 'nenhum') }; const t = await ollama.ask('Responda apenas: funcionando'); return { ok: !!t, message: t ? 'Ollama respondeu: ' + t.slice(0, 40) : 'Resposta vazia.' }; } catch (e) { return { ok: false, message: 'Não consegui falar com o Ollama (está aberto? ' + ollama.cfg().url + '): ' + e.message }; } });
  H('ai:status', async () => { const ai = settings.get().ai || {}; const st = await localai.status(); const hw = await localai.hw(); const d = localai.dirs(ai.ollamaDir);
    return { ...st, hw, dir: ai.ollamaDir || '', modelsDir: d ? d.models : '', freeGB: ai.ollamaDir ? localai.freeGB(ai.ollamaDir) : null, catalog: CATALOG.map((c) => ({ ...c, fits: fitsGB(c, hw.vramMB / 1024) })) }; });
  H('ai:pickDir', async () => { const ai = settings.get().ai || {}; const r = await dialog.showOpenDialog(panel && !panel.isDestroyed() ? panel : undefined, { title: 'Escolha a pasta ou unidade para o Ollama e os modelos (ex.: D:\\IA)', properties: ['openDirectory', 'createDirectory'], defaultPath: ai.ollamaDir || undefined }); if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true }; settings.set({ ai: { ollamaDir: r.filePaths[0] } }); broadcast('settings', settings.forUi()); return { ok: true, dir: r.filePaths[0], freeGB: localai.freeGB(r.filePaths[0]) }; });
  H('ai:clearDir', () => { settings.set({ ai: { ollamaDir: '', ollamaAppInDir: false } }); broadcast('settings', settings.forUi()); return { ok: true }; });
  H('cloud:test', async (a) => cloud.test(String((a && a.id) || '')));
  H('cloud:models', async (a) => { const id = String((a && a.id) || ''); try { return { ok: true, models: await cloud.models(id) }; } catch (e) { return { ok: false, message: e.pt || e.message }; } });
  H('ai:setup', async (a) => { const n = String((a && a.name) || '').trim(); if (!/^[\w.:\-\/]{2,60}$/.test(n)) return { ok: false, message: 'Nome de modelo inválido.' }; const r = await localai.setup(n); broadcast('settings', settings.forUi()); return r; });
  H('ai:use', (a) => { localai.use(String((a && a.name) || '')); broadcast('settings', settings.forUi()); return { ok: true }; });
  H('ai:remove', async (a) => localai.remove(String((a && a.name) || '')));
  H('ai:cancel', () => { localai.cancel(); return { ok: true }; });
  H('mic:scan', () => { toEngine('engine:scanMics', {}); return { ok: true }; });
  ipcMain.on('voice:scan', (_e, p) => broadcast('mics:scan', p));
  H('mic:test', async () => { if (!settings.get().voice.listening) return { ok: false, message: 'O microfone está em modo privacidade. Volte a ouvir primeiro.' }; toEngine('engine:testRecord', { ms: 4000 }); return { ok: true }; });
  H('gemini:models', async () => { try { return { ok: true, models: await gemini.listModels() }; } catch (e) { return { ok: false, message: friendly(e) }; } });
  H('history:get', () => logger.recent(120)); H('history:clear', () => { logger.clear(); return { ok: true }; });
  H('app:openExternal', ({ url }) => { openExternal(url); return { ok: true }; });
  H('app:openPath', ({ which }) => { const p = which === 'recebidos' ? (transfer?.receiveDir || settings.get().phone.receiveDir || path.join(app.getPath('documents'), 'Assistant Lago', 'Recebidos')) : which === 'prints' ? path.join(app.getPath('pictures'), 'Assistant Lago') : which === 'backups' ? path.join(app.getPath('userData'), 'desinstalador-backups') : which === 'scripts' ? path.join(app.getPath('documents'), 'Assistant Lago', 'Scripts') : which === 'gravacoes' ? path.join(app.getPath('videos'), 'Assistant Lago') : app.getPath('userData'); fs.mkdirSync(p, { recursive: true }); shell.openPath(p); return { ok: true }; });
  H('app:info', () => ({ version: VERSION, packaged: app.isPackaged, platform: process.platform }));
  H('orb:preset', ({ name }) => { orbPreset(name); return { ok: true }; });
  H('devices:get', () => deviceList);
  H('voice:talk', () => { voice.forceNext(); return { ok: true }; });
  // ---- informações ao vivo (clima, notícias, cotações) e utilidades
  H('info:weather', async (a) => { try { const city = String(a.city || settings.get().system.city || '').trim(); if (a.city && a.save) settings.set({ system: { city } }); return { ok: true, data: await info.weather(city) }; } catch (e) { return { ok: false, message: e.message }; } });
  H('info:news', async (a) => { try { const t = (Array.isArray(a.topics) && a.topics.length ? a.topics : settings.get().info.topics).filter((x) => Info.FEEDS[x]); return { ok: true, data: await info.news(t.length ? t : ['brasil'], { limit: 16 }), topics: Object.entries(Info.TOPIC_LABEL) }; } catch (e) { return { ok: false, message: e.message }; } });
  H('info:quotes', async (a) => { try { return { ok: true, data: await info.quotes(Array.isArray(a.codes) && a.codes.length ? a.codes : settings.get().info.quotes), coins: Info.COINS }; } catch (e) { return { ok: false, message: e.message }; } });
  H('info:open', (a) => { if (/^https?:\/\//i.test(String(a.url || ''))) openExternal(a.url); return { ok: true }; });
  H('net:speed', async () => { try { return { ok: true, data: await runSpeed() }; } catch (e) { return { ok: false, message: e.message }; } });
  H('models:stats', () => ({ ok: true, data: gemini.stats(), last: gemini.lastModel || '' }));
  H('lists:get', () => ({ ok: true, data: lists.all() }));
  H('ha:test', async () => { try { const l = await ha.devices(); return { ok: true, message: `Conectado! Encontrei ${l.length} dispositivos controláveis.` }; } catch (e) { return { ok: false, message: e.message }; } });
  H('settings:export', async () => { const r = await dialog.showSaveDialog(panel, { title: 'Salvar backup das configurações', defaultPath: path.join(app.getPath('documents'), 'zeus-backup.json'), filters: [{ name: 'JSON', extensions: ['json'] }] }); if (r.canceled || !r.filePath) return { ok: false, message: 'Cancelado.' }; const d = JSON.parse(JSON.stringify(settings.get())); fs.writeFileSync(r.filePath, JSON.stringify({ zeus: VERSION, settings: d, listas: lists.data }, null, 2)); return { ok: true, message: 'Backup salvo em ' + r.filePath + ' (a chave do Gemini não vai junto, por segurança).' }; });
  H('settings:import', async () => { const r = await dialog.showOpenDialog(panel, { title: 'Restaurar backup', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] }); if (r.canceled || !r.filePaths[0]) return { ok: false, message: 'Cancelado.' }; let j; try { j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { return { ok: false, message: 'Arquivo inválido.' }; } const cl = {}; for (const k of Object.keys(j.settings || {})) if (ALLOWED_SETTINGS.has(k)) cl[k] = j.settings[k]; settings.set(cl); if (j.listas && typeof j.listas === 'object') { lists.data = j.listas; lists._save(); } applySettingsSideEffects(cl); return { ok: true, message: 'Configurações restauradas.' }; });
  H('voice:test', async () => { await speak(`Oi! Eu sou ${settings.get().name}, seu assistente. Posso abrir o YouTube, tocar suas músicas e cuidar do seu computador.`); return { ok: true }; });
  H('voice:stopSpeaking', () => { stopSpeaking(); return { ok: true }; });
  H('player:alt', async (a) => { try { const list = await require('./src/youtube').searchPlayable(String((a && a.query) || ''), { skip: Array.isArray(a && a.skip) ? a.skip.slice(0, 40) : [], limit: 6 }); return { ok: true, list }; } catch (e) { return { ok: false, list: [] }; } });

  registerExtra({ frozenPids, H, settings, logger, notes, library, clipH, reminders, focus, procs, startup, drivers, uninst, organize, term, yt: ytlib, clean, tools, getPath: (n) => app.getPath(n), emit, broadcast, showItem: (p) => shell.showItemInFolder(p), dialog, panelWin: () => (panel && !panel.isDestroyed() ? panel : undefined), openExternal, boostRun, suspendApps, runProfile, showAlert, clipboardWrite: (t) => clipboard.writeText(t), clipboardImage: (buf) => { try { clipboard.writeImage(nativeImage.createFromBuffer(buf)); } catch {} }, screenshotDataUrl, nowPlaying: () => nowTrack, setNowPlaying: (t) => { nowTrack = t; }, fetch, ensureSize, widgetSet, widgetCompact, widgetApply });
  xCtx = { H, settings, logger, electron: require('electron'), getPath: (n) => app.getPath(n), appPath: __dirname, broadcast, toast, showAlert, speak, showPanel, hidePanel, toEngine, fetch: zfetch,
    get gemini() { return gemini; }, get ollama() { return ollama; }, get cloud() { return cloud; }, get phone() { return phone; }, get info() { return info; }, get lists() { return lists; }, get reminders() { return reminders; }, get focus() { return focus; }, get clipH() { return clipH; },
    emit, toPanel, panelWin: () => (panel && !panel.isDestroyed() ? panel : undefined), webPrefs, lock, origin: () => ui.origin, boostRun, setListening, voice: () => voice, openApp: (v) => sys.openApp(v, settings.get().apps), openUrl: openExternal, runProfileByName: (n) => deps0.runProfileByName(n),
    orbHide: () => { if (orb && !orb.isDestroyed()) orb.hide(); }, orbShow: () => { if (orb && !orb.isDestroyed()) orb.showInactive(); }, setTrayIcon: (img) => { trayCustom = img; buildTray(); }, reRegisterHotkeys: () => registerHotkeys(), rulesChanged: () => {}, rulesTick: () => {}, broadcastWidget: (ch, p) => { if (widgetWin && !widgetWin.isDestroyed()) try { widgetWin.webContents.send(ch, p); } catch {} } };
  registerX(xCtx); try { require('./src/x/ipc3')(xCtx); } catch (e) { logger.add('erro', 'internet/programas: ' + e.message); } for (const m of ['facil', 'familia', 'extras115', 'anuncios']) { try { require('./src/x/' + m)(xCtx); } catch (e) { logger.add('erro', m + ': ' + e.message); } }
  ipcMain.on('win:gesture', (_e, p) => startGesture(p || {})); ipcMain.on('win:gestureEnd', () => endGesture()); ipcMain.on('alert:action', (_e, p) => alertAction(p || {}));
  // 1 clique: abre (ou foca) o painel para digitar. 2 cliques: fixa/solta o painel (o mesmo que o botão 📌).
  // 1 clique abre; 1 clique de novo fecha (mesmo fixada); 2 cliques fixam/soltam. Nada abre ou fecha só por encostar o mouse.
  ipcMain.on('orb:click', () => { touch(); orbDragStop(); endGesture(); syncPanel(); if (asleep) return wakeUp('clique', () => showPanel('compact', { focus: true })); if (panelMode === 'hidden') showPanel('compact', { focus: true }); else { pinned = false; hidePanel(true); } });
  ipcMain.on('orb:dbl', () => { touch(); orbDragStop(); endGesture(); syncPanel(); if (asleep) return wakeUp('clique', () => showPanel('compact', { focus: true })); togglePin(); });
  ipcMain.on('orb:dragStart', () => orbDragStart());
  ipcMain.on('orb:move', (_e, { x, y }) => { if (orbDrag) return; const p = fitOrb(x, y); setOrbXY(p.x, p.y); if (panelMode === 'compact') placeCompact(); });
  ipcMain.on('orb:drop', () => { orbDragStop(); snapOrb(); savePos(); if (panelMode === 'compact') placeCompact(); });
  ipcMain.on('panel:hover', () => {});
  ipcMain.on('panel:focus', () => {});
  ipcMain.on('voice:utterance', (_e, p) => { voice.onUtterance(p).catch((err) => logger.add('erro', 'voz: ' + err.message)); });
  ipcMain.on('voice:playEnd', (_e, { id }) => { const f = waiters.get(id); if (f) { waiters.delete(id); f(); } });
  ipcMain.on('voice:level', (_e, p) => { if (orb && !orb.isDestroyed()) try { orb.webContents.send('level', p); } catch {} toPanel('level', p); });
  ipcMain.on('voice:testClip', async (_e, c) => {
    if (c.error) return broadcast('diag', { kind: 'mic', ok: false, message: c.error });
    const peakDb = c.peak > 0 ? Math.round(20 * Math.log10(c.peak)) : -99;
    if (c.peak < 0.01 && c.raw >= 0.01) { settings.set({ voice: { denoise: 'off' } }); return broadcast('diag', { kind: 'mic', ok: false, message: 'O microfone capta, mas o supressor de ruído estava anulando o som. Desliguei o supressor (Ajustes → Voz e áudio); teste de novo.' }); }
    if (c.peak < 0.01) return broadcast('diag', { kind: 'mic', ok: false, message: `Nenhum som chegou (pico ${peakDb} dB). O microfone escolhido está mudo ou é o errado (em microfones USB, como o Fifine, veja se o botão/toque de mudo não está ativo e se outro programa, como OBS ou Discord, não o está usando). Clique em "Procurar microfone" para eu achar o que funciona, ou troque o "Microfone do Assistant Lago" em Ajustes e confira Windows > Privacidade > Microfone.` });
        if (!cloud.key('groq') && !gemini.hasKey()) return broadcast('diag', { kind: 'mic', ok: true, message: `O microfone está captando (pico ${peakDb} dB). Falta salvar a chave grátis do Groq (Ajustes → IAs e chaves) para eu entender o que você diz.` });
    try { const t0 = Date.now(); const useG = !cloud.key('groq'); const t = useG ? await gemini.transcribe(c.wavB64, settings.get().name) : await cloud.transcribe(c.wavB64, settings.get().name); const via = useG ? (gemini.lastModel || 'Gemini') : 'Groq Whisper'; const sec = ((Date.now() - t0) / 1000).toFixed(1);
      broadcast('diag', { kind: 'mic', ok: !!t, message: t ? `Captei e entendi (${via}, ${sec} s): “${t}” (pico ${peakDb} dB)` : `O microfone capta (pico ${peakDb} dB), mas não achei fala. Fale mais perto/alto durante os 4 segundos.` }); }
    catch (e) { broadcast('diag', { kind: 'mic', ok: false, message: 'O microfone capta, mas a transcrição falhou: ' + (e.friendly || friendly(e)) }); }
  });
  ipcMain.on('voice:vad', (_e, { speaking }) => { if (mode === 'idle' || mode === 'listening') broadcast('duck', { on: !!speaking && settings.get().system.duck && settings.get().voice.listening && voice.windowOpen() }); broadcast('vad', { speaking }); });
  ipcMain.on('voice:error', (_e, { message }) => { toast(message, 'erro'); });
  ipcMain.on('voice:winVoices', (_e, l) => { winVoices = l; broadcast('winVoices', l); });
  H('voice:winVoices', () => winVoices);
  ipcMain.on('voice:devices', (_e, d) => { deviceList = d; broadcast('devices', d); });
  ipcMain.on('engine:ready', () => { applyEngineConfig(); });
}

// ---------------- inicialização
// Un profil venu de la version « Zeus » (portugaise) est adapté au français : nom, phrases de veille,
// voix et thèmes par défaut.
function migrateFrenchDefaults() {
  try {
    const s = settings.get(); const patch = {}; const voice = {};
    if (/^\s*zeus\s*$/i.test(s.name || '')) { patch.name = 'Assistant Lago'; const al = (s.aliases || []).filter((a) => !/^\s*zeus\s*$/i.test(a)); patch.aliases = [...new Set(['Lago', 'Assistant', ...al])]; }
    if (/^(começar|comecar)$/i.test(s.voice.startPhrase || '')) voice.startPhrase = 'commencer';
    if (/^(descansar|parar)$/i.test(s.voice.stopPhrase || '')) voice.stopPhrase = 'repos';
    if (/^pt-BR/i.test(s.voice.edgeVoice || '')) voice.edgeVoice = 'fr-FR-DeniseNeural';
    if (/^(faber|cadu|jeff|edresson)$/i.test(s.voice.piperVoice || '')) voice.piperVoice = 'siwis';
    if (Object.keys(voice).length) patch.voice = voice;
    const topics = (s.info || {}).topics || [];
    if (topics.includes('brasil')) patch.info = { topics: topics.map((t) => (t === 'brasil' ? 'france' : t)) };
    if (Object.keys(patch).length) { settings.set(patch); if (logger) logger.add('info', 'profil adapté à la version française : ' + Object.keys(patch).join(', ')); }
  } catch {}
}

// Reprend les réglages et la clé de l'ancienne version « Zeus » au premier lancement.
function migrateOldProfile(dir) {
  try {
    const old = path.join(path.dirname(dir), 'Zeus');
    if (old === dir || fs.existsSync(path.join(dir, 'settings.json')) || !fs.existsSync(path.join(old, 'settings.json'))) return;
    fs.mkdirSync(dir, { recursive: true });
    for (const f of ['settings.json', 'secrets.json', 'notas.json', 'lembretes.json']) { try { if (fs.existsSync(path.join(old, f))) fs.copyFileSync(path.join(old, f), path.join(dir, f)); } catch {} }
  } catch {}
}

async function init() {
  const dir = app.getPath('userData');
  migrateOldProfile(dir);
  settings = new Settings({ dir, crypto: { isAvailable: () => safeStorage.isEncryptionAvailable(), encrypt: (s) => safeStorage.encryptString(s).toString('base64'), decrypt: (b) => safeStorage.decryptString(Buffer.from(b, 'base64')) } });
  migrateFrenchDefaults();
  try { const al = settings.get().alarms || {}; if (!al.v2) settings.set({ alarms: { v2: true, ...(al.lead === 10 || al.lead === undefined ? { lead: 2 } : {}), ...(!al.seconds ? { seconds: 30 } : {}) } }); } catch {} // 1.12.1: aviso só perto da hora e some sozinho
  logger = new Logger(dir); gemini = new Gemini({ settings, fetchImpl: zfetch }); ollama = new Ollama({ settings }); cloud = new CloudAI({ settings, fetchImpl: zfetch }); localai = new LocalAI({ dir: path.join(dir, 'ia-local'), settings, ollama }); localai.on('progress', (p) => broadcast('ai:progress', p)); gemini.onUsage = (u) => broadcast('usage', u); gemini.onResolve = (kind, m) => { const key = kind === 'tts' ? 'modelTts' : kind === 'transcribe' ? 'modelTranscribe' : 'modelChat'; settings.set({ gemini: { [key]: m } }); logger.add('aviso', 'Modelo Gemini ajustado automaticamente para ' + m); }; reminders = new Reminders({ file: path.join(dir, 'lembretes.json') }); monitor = new Monitor({ settings });
  gamer = new GameMode({ settings, freeRam: () => sys.freeRam() }); spotify = new Spotify({ settings, openExternal, fetchImpl: zfetch });
  let qr = null; try { qr = require('qrcode'); } catch {} phone = new Phone({ settings, toolsDir: path.join(dir, 'ferramentas'), qr, fetchImpl: zfetch });
  notes = new Notes({ file: path.join(dir, 'notas.json') }); try { notes.importLegacy(reminders.takeLegacyNotes()); } catch {}
  library = new Library({ file: path.join(dir, 'spottube.json') }); clipH = new ClipHistory({ file: path.join(dir, 'area-de-transferencia.json') }); clipH.paused = settings.get().clip.on === false; try { clipH.last = clipboard.readText(); } catch {}
  focus = new FocusMode({ settings, procs }); devWatch = new drivers.DeviceWatch({ onNew: (l) => { const names = l.map((d) => d.name).slice(0, 3).join(', '); toast(`Dispositivo novo conectado: ${names}. Em Otimizar → Drivers dá para checar o driver.`); logger.add('dispositivo', names); } });
  ui = await startUiServer(path.join(__dirname, 'renderer'));
  edge = new EdgeTTS({ dir: path.join(dir, 'edge'), settings }); info = new Info({ fetchImpl: zfetch }); lists = new U.Lists(path.join(dir, 'listas.json')); ha = new U.HomeAssistant({ settings });
  const deps = { x: () => xCtx, settings, gemini, ollama, cloud, reminders, monitor, gamer, spotify, phone, emit, openExternal, fetch: zfetch, clipboard: { read: () => clipboard.readText() }, screenshot, screenshotB64, agenda, speedTest: runSpeed, info, lists, ha, U, openPath: (p) => shell.openPath(p), showItem: (p) => shell.showItemInFolder(p), getPath: (n) => app.getPath(n), setQuiet: (on) => { settings.set({ voice: { quiet: !!on } }); broadcast('settings', settings.forUi()); }, startTransfer: startTransferSvc, dailySummary, rename, ui: uiApi, runRoutine: (n) => brain.runRoutine(n),
    notes, library, focus, procs, clipH, boostRun, suspendApps, startupList: () => startup.list(), widgetSet, nowPlaying: () => nowTrack,
    runProfileByName: async (n) => { const f = require('./src/text').fold; const l = settings.get().profiles || []; const p = l.find((x) => f(x.name) === f(n)) || l.find((x) => f(x.name).includes(f(n)) || f(n).includes(f(x.name))); return p ? runProfile(p) : { ok: false, message: 'Não achei esse perfil. Veja a lista em Rotinas → Perfis.' }; },
    profileWarn: (n) => { const f = require('./src/text').fold; const p = (settings.get().profiles || []).find((x) => f(x.name) === f(n) || f(x.name).includes(f(n))); return p && p.warn ? p.warn : null; },
    playPlaylist: async (name, shuffle) => { const f = require('./src/text').fold; const liked = /curtid|favorit/.test(f(name)); const pl = liked ? { name: 'Músicas curtidas', tracks: library.d.liked } : library.find(name); if (!pl || !pl.tracks.length) return { ok: false, message: pl ? `A playlist ${pl.name} está vazia.` : `Não achei a playlist "${name}".` }; let q = pl.tracks.map((t) => ({ ...t })); if (shuffle) q = q.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); emit('player:load', { queue: q, index: 0, query: pl.name, show: true, playlist: pl.name }); return { ok: true, message: `Tocando ${pl.name}${shuffle ? ' no modo aleatório' : ''}.` }; } };
  deps0 = deps; tools = buildTools(deps); brain = new Brain({ settings, tools, gemini, logger, emit, reminders, ollama, cloud });
  piper = new LocalPiper({ dir: path.join(dir, 'piper'), settings });
  piper.on('progress', (p) => broadcast('piper:progress', p)); piper.on('status', (st) => broadcast('piper:status', st));
  voice = new VoiceSession({ settings, gemini, cloud, brain, emit, speak, setMode, logger, onSleep: voiceSleep, onWake: async () => { setStandby(false); } });

  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, det) => cb((perm === 'media' || perm === 'display-capture') && String(det.requestingUrl || '').startsWith(ui.origin)));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => (perm === 'media' || perm === 'display-capture') && String(origin || '').startsWith(ui.origin));
  try { if (session.defaultSession.setDisplayMediaRequestHandler) session.defaultSession.setDisplayMediaRequestHandler((req, cb) => { desktopCapturer.getSources({ types: ['screen'] }).then((src) => cb(src[0] ? { video: src[0], audio: 'loopback' } : {})).catch(() => cb({})); }); } catch {}
  setupIpc(); createEngine(); createOrb(); createPanel(); buildTray(); xSvc = startX(xCtx); xSvc.start(); registerHotkeys(); applyAutostart(); startLook();
  { const j = process.argv.slice(1); if (xCtx.handleArgv) xCtx.handleArgv(j); }

  reminders.on('fire', async (it) => {
    if (it.type === 'schedule') { const r = await brain.exec(it.tool, it.args || {}, { confirmed: true }); toast(`${it.text || 'Tarefa agendada'}: ${r.message || 'feito'}`); return; }
    const msg = { timer: `Seu timer${it.text ? ' de ' + it.text : ''} terminou!`, alarm: `Alarme${it.text && it.text !== 'Alarme' ? ': ' + it.text : '!'}`, reminder: `${it.late ? 'Lembrete atrasado: ' : 'Lembrete: '}${it.text}` }[it.type] || it.text;
    const al = settings.get().alarms || {}; const sound = al.sound !== false && it.sound !== false; const overlay = al.overlay !== false && it.overlay !== false;
    broadcast('alert', { text: msg, type: it.type }); toast(msg, 'alerta');
    if (overlay) { upHidden.delete('r' + it.id); showAlert({ title: { timer: '⏱ Timer', alarm: '⏰ Alarme', reminder: '🔔 Lembrete' }[it.type] || 'Aviso', text: it.text || msg, type: it.type, src: { type: it.type, text: it.text, sound: it.sound, overlay: it.overlay } }); }
    else { try { new Notification({ title: settings.get().name, body: tr(msg) }).show(); } catch {} }
    if (sound) { toEngine('engine:chime', { kind: 'alarm' }); if (al.spoken !== false) speak(msg); }
  });
  reminders.on('change', () => { toPanel('reminders', {}); upcomingTick(); }); reminders.start(); setInterval(upcomingTick, 1000); setInterval(() => { try { goSleep(false); } catch {} }, 30000); setInterval(keepOnTop, 2500); ipcMain.handle('x:sleep:now', () => { pinned = false; try { hidePanel(true); } catch {} setTimeout(() => goSleep(true), 350); return { ok: true }; }); ipcMain.handle('x:sleep:wake', () => { wakeUp('manual'); return { ok: true }; }); notes.on('change', () => toPanel('notes:changed', {})); library.on('change', () => toPanel('lib:changed', {})); clipH.on('change', () => toPanel('clip:changed', {}));
  focus.on('change', (st) => { toPanel('focus:state', st); buildTray(); }); focus.on('tick', (st) => toPanel('focus:state', st)); focus.on('end', ({ why, label, minutes }) => { if (why === 'fim') { showAlert({ title: '🎯 Foco concluído', text: `${minutes} minutos de foco${label ? ' em ' + label : ''}. Boa! Faça uma pausa.`, type: 'alarm' }); toEngine('engine:chime', { kind: 'alarm' }); } });
  setInterval(() => { if (!settings.get().clip.on) return; try { clipH.ingest(clipboard.readText(), !!settings.get().clip.persist); } catch {} }, 1200);
  devWatch.start(25000); if (settings.get().widget.on) openWidget();
  monitor.on('stats', (s) => { if (panelMode !== 'hidden') toPanel('stats', s); if (xCtx && xCtx.onStats) xCtx.onStats(s); });
  setInterval(() => { try { const busy = panelMode !== 'hidden' || (widgetWin && !widgetWin.isDestroyed() && widgetWin.isVisible()) || gamer.active; monitor.retune(busy ? ((settings.get().ui || {}).lite ? 8000 : 5000) : 25000); } catch {} }, 4000).unref();
  monitor.on('alert', ({ text }) => { toast(text, 'alerta'); speak(text); }); monitor.on('batteries', (l) => toPanel('batteries', l)); monitor.start(5000);
  gamer.on('auto', (m) => { toast(m); speak(m); }); gamer.on('change', (s) => broadcast('toast', { text: s.active ? 'Modo gamer ligado' : 'Modo gamer desligado', kind: 'info' })); gamer.start();
  phone.on('update', () => toPanel('phone:update', {})); phone.on('toast', (t) => toast(t));
  settings.on('change', () => buildTray());
  setMode('idle');

  if (!settings.get().firstRunDone) { settings.set({ firstRunDone: true }); setTimeout(() => { showPanel('full', { focus: true }); toPanel('ui:goto', 'ajustes'); }, 1500); }
  logger.add('app', `Assistant Lago ${VERSION} iniciado`);
  setTimeout(prewarm, 4000);
}
// Aquecimento: deixa pronto o que costuma atrasar o primeiro comando (lista de modelos, conexão com o Gemini, frases curtas em áudio)
async function prewarm() {
  try { if (ollama.enabled() && !(await localai.running())) await localai.ensureRunning(); } catch {} // IA local escolhida: liga o Ollama junto com o Assistant Lago
  try { if (gemini.hasKey()) { await gemini.candidates('transcribe'); gemini.candidates('chat').catch(() => {}); } } catch {}
  try { const v = settings.get().voice; if (v.engine === 'edge' && v.speak && !edge.down()) for (const f of ['Pronto.', 'Feito.', 'Ok.', 'Não entendi.', 'Tudo bem, cancelei.']) { if (edge.down()) break; await edge.synth(f, { rate: v.rate || 1 }).catch(() => {}); } } catch {}
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (xCtx && xCtx.handleArgv && xCtx.handleArgv(argv || [])) return; if (panel) { pinned = true; showPanel('compact', { focus: true }); } });
  app.whenReady().then(init).catch((e) => { console.error(e); dialog.showErrorBox('Assistant Lago', 'Erreur au démarrage : ' + (e && e.stack || e)); app.quit(); });
  app.on('window-all-closed', (e) => { if (!quitting) e.preventDefault?.(); });
  let cleaned = false; // ao sair: devolve as notificações do Windows e descongela o que o Assistant Lago congelou
  app.on('before-quit', (e) => { quitting = true; if (cleaned) return; if ((focus && focus.active) || frozenPids.size) { e.preventDefault(); cleaned = true; Promise.allSettled([focus && focus.active ? focus.stop('sair') : null, frozenPids.size ? procs.setSuspended([...frozenPids], false) : null]).then(() => app.quit()); } });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); try { xSvc && xSvc.stop(); monitor && monitor.stop(); reminders && reminders.stop(); gamer && gamer.stop(); devWatch && devWatch.stop(); transfer && transfer.stop(); phone && phone.stopMirror(); } catch {} });
}
