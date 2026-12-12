'use strict';
// Zeus 1.10 — telas novas no Chrome real (Playwright) ligadas aos módulos reais do backend (zip/pdf/docx) e ao pdf.js do renderer.
const path = require('path'); const fs = require('fs'); const assert = require('assert'); const { spawnSync } = require('child_process');
const { chromium } = require('playwright'); const { startUiServer } = require('../src/uiserver');
const SHOTS = process.env.SHOTS || '/tmp/zeus-shots'; fs.mkdirSync(SHOTS, { recursive: true });

const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
let ok = 0, bad = 0; const T = async (n, f) => { try { await f(); ok++; } catch (e) { bad++; console.error('FALHOU', n, '-', String(e.message).split('\n')[0]); } };

const toBuf = (v) => (Array.isArray(v) ? Buffer.from(v) : v && typeof v === 'object' ? Buffer.from(Object.values(v)) : Buffer.from(v || []));
const SHIM = `(() => { const L = {}; window.__calls = []; window.__sends = [];
  window.api = { invoke: (ch, p) => { window.__calls.push([ch, p && !p.data && !p.jpegs && !p.blocks ? p : '(bin)']); return window.__invoke(ch, JSON.stringify(p === undefined ? null : p)).then((r) => JSON.parse(r)); }, send: (ch, p) => window.__sends.push([ch, p]), on: (ch, cb) => { (L[ch] = L[ch] || []).push(cb); return () => {}; } };
  window.__emit = (ch, p) => (L[ch] || []).forEach((f) => f(p)); })();`;
const SETTINGS = Object.assign({ name: 'Zeus', aliases: [], gemini: { modelChat: 'gemini-2.5-flash', modelTranscribe: 'gemini-2.5-flash', modelTts: 'gemini-2.5-flash-preview-tts', news: true }, voice: { listening: true, speak: true, engine: 'gemini', voiceName: 'Kore', followUpSec: 8, sensitivity: 'media', micId: '', outId: '', chime: true, volume: 1 }, ui: { orbSize: 64, openOnHover: true, autoCloseMs: 900, snap: true, accent: '#00e5ff' }, system: { autostart: true, confirmDanger: true, hotkeyTalk: 'Ctrl+Alt+Z', hotkeyMute: 'Ctrl+Alt+M', city: '', mediaMusic: 'player', mediaVideo: 'navegador', duck: true }, apps: [], customCommands: [], gamer: { auto: false, processes: ['cod.exe'], closeApps: [], freeRam: true, powerPlan: false }, alerts: { enabled: true, cpu: 92, ram: 92, gpuTemp: 85, diskGb: 5, battery: 15 }, spotify: { clientId: '' }, phone: { airplayPath: '', ideviceinfoPath: '', receiveDir: '', shareDir: '' }, flags: { hasGeminiKey: false, hasSpotify: false, encrypted: true } }, { x: { theme: 'padrao', lang: 'pt', morning: {}, rain: {}, smart: {}, prox: {}, widgets: {} } });

const os = require('os'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ur-')); const roms = path.join(tmp, 'roms');
for (const f of ['snes/Super Mario World (USA).sfc', 'snes/F-Zero (USA).sfc', 'gba/Pokemon Emerald.gba', 'n64/Mario Kart 64.z64', 'nds/Mario Kart DS.nds', 'psx/Crash/Crash.cue']) { const p = path.join(roms, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(4096, 1)); }
const H = {}; const pushes = []; const backend = { H: (ch, fn) => { H[ch] = fn; }, getPath: () => path.join(tmp, 'ud'), toPanel: (ch, p) => pushes.push([ch, p]), fetch: async () => ({ ok: false, status: 404 }), logger: { add() {} }, settings: {}, toast() {}, electron: { shell: { openPath() {} } }, hidePanel() {}, showPanel() {} };
let nextPick = [];
const state = { settings: JSON.parse(JSON.stringify(SETTINGS)) };
async function handle(ch, p) { if (H[ch]) return H[ch](p || {}); switch (ch) { case 'settings:get': return state.settings; case 'app:info': return { version: '1.13.1' }; case 'x:pick': return { ok: true, paths: nextPick }; default: return /^x:/.test(ch) ? { ok: true, items: [], jobs: [], rules: [], hist: [], lists: [], steps: [] } : []; } }
(async () => {
  const ui = await startUiServer(path.join(__dirname, '..', 'renderer'));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  await page.exposeFunction('__invoke', async (ch, p) => JSON.stringify(await handle(ch, JSON.parse(p)))); await page.addInitScript(SHIM); await page.goto(ui.origin + '/panel.html'); await page.waitForTimeout(400);
  await page.evaluate(() => { window.__emit('panel:mode', { mode: 'full', below: true }); window.__emit('panel:open', { mode: 'full' }); window.__emit('state', { mode: 'idle', listening: true, name: 'Zeus', pinned: false }); }); await page.waitForTimeout(400); const X = (fn, a) => page.evaluate(fn, a);
  await T('botão de microfone no topo: desliga/liga e reflete o estado', async () => { assert(await X(() => !!document.querySelector('#hdr #bMic.micon'))); await page.evaluate(() => { window.__calls.length = 0; }); await page.click('#bMic'); await page.waitForTimeout(200); const c = await X(() => window.__calls.filter((x) => x[0] === 'tools:run').map((x) => x[1])); assert(c.some((a) => a.args.acao === 'mudo_mic' && a.args.valor === true), JSON.stringify(c)); assert(await X(() => document.querySelector('#bMic').classList.contains('micoff'))); await X(() => window.__emit('state', { mode: 'idle', listening: true, name: 'Zeus', pinned: false })); assert(await X(() => document.querySelector('#bMic').classList.contains('micon'))); await page.screenshot({ path: SHOTS + '/mic-topo.png' }); });
  await T('sem erros de script', async () => { assert.deepStrictEqual(errors, []); });
  await browser.close(); ui.server.close(); console.log(`ui111: ${ok} ok, ${bad} falhas`); process.exit(bad ? 1 : 0);
})();
