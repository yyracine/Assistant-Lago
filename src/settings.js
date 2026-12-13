'use strict';
const fs = require('fs'); const path = require('path'); const { EventEmitter } = require('events');

const { DEFAULTS: PROFILE_DEFAULTS } = require('./profiles');
const DEFAULTS = {
  version: 1,
  name: 'Assistant Lago', aliases: ['Lago', 'Assistant'],
  gemini: { balance: true, modelChat: 'gemini-2.5-flash', modelTranscribe: 'gemini-2.5-flash-lite', modelsV: 2, modelTts: 'gemini-2.5-flash-preview-tts', baseUrl: 'https://generativelanguage.googleapis.com', news: true, refine: true, off: true },
  voice: { listening: false, speak: true, engine: 'edge', edgeVoice: 'fr-FR-DeniseNeural', piperVoice: 'siwis', quiet: false, quietOnGame: false, shortSpeech: true, standby: false, stopMode: 'standby', startPhrase: 'commencer', stopPhrase: 'repos', rate: 1, winVoice: '', voiceName: 'Kore', followUpSec: 8, sensitivity: 'media', micId: '', outId: '', chime: true, volume: 1, maxPerMinute: 12, maxIdleSec: 7, stt: 'auto', denoise: 'medio', voiceV: 6 },
  ui: { lastTab: 'inicio', lastSubs: {}, rememberTab: true, dimWhenIdle: true, adaptive: true, autoGrow: true, dock: false, dockTab: 'notas', orbX: null, orbY: null, orbSize: 64, snap: true, hints: {}, lite: false, accent: '#00e5ff', compact: { w: 900, h: 506 }, full: null },
  system: { autostart: true, startHidden: true, confirmDanger: true, hotkeyTalk: 'Ctrl+Alt+Z', hotkeyMute: 'Ctrl+Alt+M', hotkeyBoost: 'Ctrl+Alt+B', hotkeyDock: 'Ctrl+Alt+J', city: '', icsUrl: '', mediaVideo: 'player', mediaMusic: 'player', internalV: 1, duck: true },
  search: { mode: 'auto' },
  ai: { provider: 'auto', fallback: true, searchGemini: true, groqModel: 'openai/gpt-oss-20b', orModel: 'google/gemma-4-31b-it:free', ollamaDir: '', ollamaDirApplied: '', ollamaAppInDir: false, ollamaAppDir: '', omniOn: false, omniUrl: 'http://127.0.0.1:20128/v1', omniModel: '' },
  ollama: { url: 'http://127.0.0.1:11434', model: '' },
  info: { topics: ['france', 'technologie'], quotes: ['USD', 'EUR', 'GBP', 'BTC', 'ETH', 'CHF'] },
  home: { url: '' },
  apps: [], customCommands: [],
  gamer: { auto: false, processes: ['cod.exe', 'ModernWarfare.exe', 'cs2.exe', 'VALORANT-Win64-Shipping.exe', 'FortniteClient-Win64-Shipping.exe', 'GTA5.exe', 'LeagueClient.exe'], freeRam: true, closeApps: [], powerPlan: false },
  alerts: { enabled: true, cpu: 92, ram: 92, gpuTemp: 85, diskGb: 5, battery: 15 },
  spotify: { clientId: '', connected: false },
  phone: { adbPath: '', scrcpyPath: '', ideviceinfoPath: '', airplayPath: '', shareDir: '', receiveDir: '' },
  schedules: [],
  clean: { custom: [] },
  boost: { closeApps: [], suspend: [], suspendOnFocus: true },
  focus: { minutes: 25, silence: true, suspend: [], close: [], silenceZeus: true },
  alarms: { overlay: true, sound: true, spoken: true, position: 'direita', seconds: 30, snooze: 10, lead: 2, blink: true, preSound: true },
  adblock: { on: true },
  sleep: { on: false, minutes: 20 },
  clip: { on: true, persist: false, rules: [] },
  profiles: PROFILE_DEFAULTS.map((p) => ({ ...p, steps: p.steps.map((x) => ({ ...x })) })),
  widget: { on: false, x: null, y: null, opacity: 0.92, temp: true, compact: false },
  convert: { ffmpegPath: '' },
  x: { hot: {}, usage: { on: false }, morning: { on: false, time: '08:00', speak: true, last: '' }, rain: { on: false, time: '08:00', th: 50, last: '' }, smart: { disk: true, hog: false }, notifs: { on: false }, remote: { on: false }, callrej: { on: false }, prox: { on: false, ip: '', misses: 3 }, orgWatch: { dir: '', on: false }, search: { roots: [] }, flow: {}, ytHandle: 'xerifetech', theme: 'padrao', accent: '', lang: 'pt', widgets: { pomo: true, tasks: true, clock: true } },
  firstRunDone: false,
};

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
function merge(a, b) { const o = { ...a }; for (const k of Object.keys(b || {})) o[k] = isObj(b[k]) && isObj(a?.[k]) ? merge(a[k], b[k]) : b[k]; return o; }
const clone = (x) => JSON.parse(JSON.stringify(x));

class Settings extends EventEmitter {
  constructor({ dir, crypto }) {
    super(); this.dir = dir; this.file = path.join(dir, 'settings.json'); this.sfile = path.join(dir, 'secrets.json');
    this.crypto = crypto || { isAvailable: () => false }; this.data = clone(DEFAULTS); this.secrets = {};
    fs.mkdirSync(dir, { recursive: true }); this.load();
  }
  load() {
    let raw = null; try { raw = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.data = merge(clone(DEFAULTS), raw); } catch { this.data = clone(DEFAULTS); }
    try { this.secrets = JSON.parse(fs.readFileSync(this.sfile, 'utf8')); } catch { this.secrets = {}; }
    if (raw && !(raw.gemini && raw.gemini.modelsV === 2)) { const d = DEFAULTS.gemini; Object.assign(this.data.gemini, { modelChat: d.modelChat, modelTranscribe: d.modelTranscribe, modelTts: d.modelTts, modelsV: 2 }); this.data.voice.maxPerMinute = DEFAULTS.voice.maxPerMinute; } // v1.1.2: volta aos modelos estáveis
    if (raw && !(raw.voice && raw.voice.voiceV >= 5)) { const keep = raw.voice && raw.voice.engine === 'gemini' && raw.voice.voiceV >= 3; this.data.voice.engine = keep ? 'gemini' : 'edge'; this.data.voice.voiceV = 5; } // v1.6: voz neural online (estilo Alexa) por padrão; Piper e Windows ficam de reserva
    if (raw && !(raw.system && raw.system.internalV === 1)) { this.data.system.mediaVideo = 'player'; this.data.system.mediaMusic = 'player'; this.data.system.internalV = 1; } // v1.6.3: tudo abre/toca dentro do Assistant Lago; navegador só quando você pedir
    if (raw && !(raw.voice && raw.voice.voiceV >= 6)) { this.data.voice.voiceV = 6; if (!this.hasSecret('groq')) this.data.voice.listening = false; } // v1.14: voz agora usa o Groq (grátis); sem a chave começa desligada
    if (this.data.voice.engine === 'gemini') this.data.voice.engine = 'edge'; // v1.14: Gemini desativado
    if (/gemini/.test(String((this.data.ai || {}).provider || ''))) this.data.ai.provider = 'auto';
    this.data.gemini.off = true;
    if (/ling-3\.2-flash/.test(String((this.data.ai || {}).orModel || ''))) this.data.ai.orModel = 'google/gemma-4-31b-it:free'; // v1.14: o antigo deixou de ser grátis
    const c = this.data.ui && this.data.ui.compact; if (c && (c.w < 600 || c.h > c.w)) this.data.ui.compact = { w: 900, h: 506 }; // migra o painel vertical antigo para 16:9
  }
  _write(file, obj) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, 2)); fs.renameSync(tmp, file); }
  get() { return this.data; }
  set(patch) {
    if (patch && patch.name !== undefined) patch.name = Settings.cleanName(patch.name) || this.data.name;
    this.data = merge(this.data, patch || {}); this._write(this.file, this.data); this.emit('change', this.data); return this.data;
  }
  static cleanName(n) { return String(n || '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
  setSecret(key, value) {
    if (value && ['gemini', 'groq', 'openrouter', 'omniroute'].includes(key)) value = String(value).replace(/[^\x21-\x7e]/g, ''); // chaves de API só têm ASCII visível
    if (!value) delete this.secrets[key];
    else if (this.crypto.isAvailable()) this.secrets[key] = 'enc:' + this.crypto.encrypt(String(value));
    else this.secrets[key] = 'b64:' + Buffer.from(String(value)).toString('base64');
    this._write(this.sfile, this.secrets); this.emit('secret', key);
  }
  secret(key) {
    const v = this.secrets[key]; if (!v) return '';
    try { if (v.startsWith('enc:')) return this.crypto.decrypt(v.slice(4)); if (v.startsWith('b64:')) return Buffer.from(v.slice(4), 'base64').toString('utf8'); } catch {}
    return '';
  }
  hasSecret(key) { return !!this.secrets[key]; }
  // Versão para a interface: nunca inclui segredos.
  forUi() { return { ...clone(this.data), flags: { hasGeminiKey: this.data.gemini.off === false && this.hasSecret('gemini'), hasGroqKey: this.hasSecret('groq'), hasOpenrouterKey: this.hasSecret('openrouter'), hasOmnirouteKey: this.hasSecret('omniroute'), hasSpotify: this.hasSecret('spotify_refresh'), encrypted: this.crypto.isAvailable() } }; }
}
module.exports = { Settings, DEFAULTS, merge };
