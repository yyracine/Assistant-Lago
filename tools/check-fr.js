'use strict';
// Vérifie la traduction française des pages d'interface dans un vrai Chrome :
// liste les textes encore en portugais et enregistre une capture.
const path = require('path'); const fs = require('fs');
const { chromium } = require('playwright-core');
const { startUiServer } = require('../src/uiserver');
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

const SETTINGS = {
  name: 'Zeus', aliases: [], version: '1.16.1-fr',
  gemini: { balance: true, modelChat: 'gemini-2.5-flash', modelTranscribe: 'gemini-2.5-flash-lite', modelTts: 'x', news: true, refine: true, off: true, modelsV: 2 },
  voice: { listening: false, speak: true, engine: 'edge', edgeVoice: 'fr-FR-DeniseNeural', piperVoice: 'faber', quiet: false, shortSpeech: true, standby: false, stopMode: 'standby', startPhrase: 'commencer', stopPhrase: 'repos', rate: 1, winVoice: '', voiceName: 'Kore', followUpSec: 8, sensitivity: 'media', micId: '', outId: '', chime: true, volume: 1, maxPerMinute: 12, maxIdleSec: 7, stt: 'auto', denoise: 'medio', voiceV: 6 },
  ui: { lastTab: 'inicio', lastSubs: {}, rememberTab: true, dimWhenIdle: true, adaptive: true, autoGrow: true, dock: false, dockTab: 'notas', orbX: null, orbY: null, orbSize: 64, snap: true, hints: {}, lite: false, accent: '#00e5ff', compact: { w: 900, h: 506 }, full: null },
  system: { autostart: true, startHidden: true, confirmDanger: true, hotkeyTalk: 'Ctrl+Alt+Z', hotkeyMute: 'Ctrl+Alt+M', hotkeyBoost: 'Ctrl+Alt+B', hotkeyDock: 'Ctrl+Alt+J', city: 'Paris', icsUrl: '', mediaVideo: 'player', mediaMusic: 'player', internalV: 1, duck: true },
  search: { mode: 'auto' }, ai: { provider: 'auto', fallback: true, searchGemini: true, groqModel: 'openai/gpt-oss-20b', orModel: '', omniOn: false, omniUrl: '', omniModel: '' },
  ollama: { url: 'http://127.0.0.1:11434', model: '' }, info: { topics: ['france', 'technologie'], quotes: ['USD', 'EUR'] }, home: { url: '' },
  apps: [], customCommands: [], gamer: { auto: false, processes: [], freeRam: true, closeApps: [], powerPlan: false },
  alerts: { enabled: true, cpu: 92, ram: 92, gpuTemp: 85, diskGb: 5, battery: 15 }, spotify: { clientId: '', connected: false },
  phone: { adbPath: '', scrcpyPath: '', ideviceinfoPath: '', airplayPath: '', shareDir: '', receiveDir: '' },
  schedules: [], clean: { custom: [] }, boost: { closeApps: [], suspend: [], suspendOnFocus: true }, focus: { minutes: 25, silence: true, suspend: [], close: [], silenceZeus: true },
  alarms: { overlay: true, sound: true, spoken: true, position: 'direita', seconds: 30, snooze: 10, lead: 2, blink: true, preSound: true },
  adblock: { on: true }, sleep: { on: false, minutes: 20 }, clip: { on: true, persist: false, rules: [] }, flags: { hasGeminiKey: false, hasSpotify: false, encrypted: true },
};

const STUB = `(() => {
  const L = {};
  window.api = {
    pathOf: () => '',
    invoke: (ch, p) => { if (ch === 'settings:get') return Promise.resolve(${JSON.stringify(SETTINGS)});
      if (ch === 'app:info') return Promise.resolve({ version: '1.16.1-fr' });
      if (ch === 'devices:get') return Promise.resolve({ mics: [], outs: [] });
      if (ch === 'clean:analyze') return Promise.resolve([{ id: 'temp', label: 'Arquivos temporários', bytes: 1e9, files: 200 }]);
      if (ch === 'reminders:list') return Promise.resolve({ items: [], notes: [] });
      if (ch === 'history:get') return Promise.resolve([]);
      if (ch === 'sys:stats') return Promise.resolve({ stats: { cpu: 12, ramPct: 40, ramUsed: 6e9, ramTotal: 16e9, disk: { freeGb: 200, totalGb: 900 }, gpu: null, uptimeH: 3 }, gamer: false });
      if (ch === 'phone:info') return Promise.resolve({ adb: false, scrcpy: false, devices: [], mirroring: false, transfer: null });
      return Promise.resolve({ ok: true }); },
    send: () => {}, on: (ch, cb) => { (L[ch] = L[ch] || []).push(cb); return () => {}; },
  };
  window.__emit = (ch, p) => (L[ch] || []).forEach((f) => f(p));
  window.__L = L;
})();`;

const PT = /\b(não|você|para|com o|uma|dos|das|está|aqui|mais|seu|sua|tudo|como|quando|porque|também|já|agora|depois|abrir|fechar|salvar|cancelar|limpar|arquivo|pasta|programa|computador|memória|voz|falar|isso|isto|meu|minha|tem|vai|era|foi|são|nesta|deste|onde|qual|quem|pode|faça|fazer|dele|dela|nós|eles|elas|muito|pouco|sem|até|entre|cada|outro|outra|novo|nova|primeiro|última|hoje|ontem|amanhã|hora|minuto|segundo|usar|usou|tela|botão|janela|ajustes|configuração|instalar|desinstalar|backup|limpeza|site|sites|vídeo|música|notícia|notícias|clima|lembrete|lembretes|família|remédio|senha|segurança|aviso|erro|sucesso|carregando|aguarde|copiar|colar|mover|renomear|excluir|apagar|criar|editar|nome|tamanho|data|valor|total|buscar|procurar|resultado|lista|campo|escolha|selecione|modo|simples|fácil|completo|rápido|lento|ativo|inativo|ligado|desligado|apenas|sobre|estes|estas|esses|essas|aquilo|nada|algo|todo|toda|todos|todas|mesmo|mesma|ainda|antes|durante|enquanto|então|assim|pois|mas|porém|contudo|embora)\b/i;
const ACC = /[ãõ]|\b(ção|ções|ncia)\b/i;
const FRWORDS = /\b(le|la|les|des|du|un|une|et|est|pour|avec|dans|sur|vous|votre|nous|notre|qui|que|quoi|plus|tout|tous|toute|être|fait|faire|ouvrir|fermer|enregistrer|annuler|nettoyer|fichier|dossier|programme|ordinateur|mémoire|voix|parler|ceci|cela|mon|ma|mes|sont|peut|très|peu|sans|jusqu|entre|chaque|autre|nouveau|nouvelle|premier|dernière|aujourd|hier|demain|heure|minute|seconde|écran|bouton|fenêtre|réglages|configuration|installer|désinstaller|sauvegarde|nettoyage|internet|site|vidéo|musique|actualité|actualités|météo|rappel|rappels|famille|médicament|mot de passe|sécurité|avertissement|erreur|succès|chargement|patientez|copier|coller|déplacer|renommer|supprimer|effacer|créer|modifier|nom|taille|date|valeur|total|chercher|rechercher|résultat|liste|champ|choix|sélectionnez|mode|simple|facile|complet|rapide|lent|actif|inactif|allumé|éteint)\b/i;

function looksPT(s) {
  const t = String(s).replace(/\s+/g, ' ').trim();
  if (t.length < 3 || !/\p{L}/u.test(t)) return false;
  if (/^(https?:|\d|[\w.-]+@)/.test(t)) return false;
  if (ACC.test(t)) return true;
  const pt = t.match(new RegExp(PT.source, 'gi')) || [];
  const fr = t.match(new RegExp(FRWORDS.source, 'gi')) || [];
  return pt.length > fr.length && pt.length > 0;
}

(async () => {
  const ui = await startUiServer(path.join(__dirname, '..', 'renderer'));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const pages = process.argv.slice(2).length ? process.argv.slice(2) : ['panel.html'];
  let total = 0;
  for (const file of pages) {
    const ctx = await browser.newContext({ viewport: { width: 924, height: 560 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(STUB);
    await page.goto(`${ui.origin}/${file}`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    const found = await page.evaluate((src) => {
      const re = new RegExp(src, 'i');
      const acc = /[ãõ]/;
      const out = new Map();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) {
        const el = n.parentElement; if (!el) continue;
        if (/^(SCRIPT|STYLE|CODE|PRE)$/.test(el.tagName)) continue;
        const txt = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (txt.length < 3) continue;
        if (acc.test(txt) || re.test(txt)) out.set(txt, (out.get(txt) || 0) + 1);
      }
      for (const el of document.querySelectorAll('[placeholder],[title],[aria-label]')) for (const a of ['placeholder', 'title', 'aria-label']) {
        const v = el.getAttribute(a); if (!v || v.length < 3) continue; if (acc.test(v) || re.test(v)) out.set(v + ' [' + a + ']', 1);
      }
      return [...out.keys()];
    }, PT.source);
    // clics sur tous les onglets pour charger les contenus dynamiques
    const tabs = await page.$$('[data-tab]');
    for (const tb of tabs.slice(0, 24)) { try { await tb.click({ timeout: 700 }); await page.waitForTimeout(120); } catch {} }
    const found2 = await page.evaluate((src) => {
      const re = new RegExp(src, 'i'); const acc = /[ãõ]/; const out = new Set();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) { const el = n.parentElement; if (!el) continue; if (/^(SCRIPT|STYLE|CODE|PRE)$/.test(el.tagName)) continue; const txt = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (txt.length < 3) continue; if (acc.test(txt) || re.test(txt)) out.add(txt); }
      return [...out];
    }, PT.source);
    const all = [...new Set([...found, ...found2])].filter(looksPT).sort((a, b) => a.length - b.length);
    await page.screenshot({ path: path.join(OUT, file.replace(/[^\w.]/g, '_') + '.png'), fullPage: false });
    fs.writeFileSync(path.join(OUT, 'reste-' + file.replace(/[^\w.]/g, '_') + '.txt'), all.join('\n'), 'utf8');
    console.log(`\n=== ${file} : ${all.length} textes encore en portugais (erreurs JS: ${errors.length}) ===`);
    for (const x of all.slice(0, 400)) console.log('  ' + JSON.stringify(x));
    if (errors.length) console.log('ERREURS:', errors.slice(0, 5));
    total += all.length;
    await ctx.close();
  }
  await browser.close(); ui.server.close();
  console.log('\nTOTAL restant :', total);
})();
