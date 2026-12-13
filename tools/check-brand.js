'use strict';
// Vérifie qu'il ne reste aucun « Zeus » visible dans les pages de l'interface.
const path = require('path'); const fs = require('fs');
const { chromium } = require('playwright-core');
const { startUiServer } = require('../src/uiserver');
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
const SETTINGS = { name: 'Assistant Lago', aliases: ['Lago', 'Assistant'], version: '1.16.1',
  gemini: { balance: true, modelChat: 'x', modelTranscribe: 'x', modelTts: 'x', news: true, refine: true, off: true, modelsV: 2 },
  voice: { listening: false, speak: true, engine: 'edge', edgeVoice: 'fr-FR-DeniseNeural', piperVoice: 'siwis', stopMode: 'standby', startPhrase: 'commencer', stopPhrase: 'repos', rate: 1, followUpSec: 8, sensitivity: 'media', chime: true, volume: 1, maxPerMinute: 12, maxIdleSec: 7, stt: 'auto', denoise: 'medio', voiceV: 6, shortSpeech: true },
  ui: { lastTab: 'inicio', lastSubs: {}, rememberTab: true, autoGrow: true, dock: false, dockTab: 'notas', orbSize: 64, snap: true, hints: {}, accent: '#00e5ff', compact: { w: 900, h: 506 } },
  system: { autostart: true, confirmDanger: true, hotkeyTalk: 'Ctrl+Alt+Z', hotkeyMute: 'Ctrl+Alt+M', city: 'Paris', mediaVideo: 'player', mediaMusic: 'player', duck: true },
  ai: {}, ollama: {}, info: { topics: ['france'], quotes: ['EUR'] }, apps: [], customCommands: [], gamer: { processes: [], closeApps: [] },
  alerts: {}, spotify: {}, phone: {}, schedules: [], clean: { custom: [] }, boost: {}, focus: {}, alarms: {}, adblock: { on: true }, sleep: {}, clip: { rules: [] }, flags: {} };
const STUB = `(() => { const L = {}; window.api = { pathOf: () => '', invoke: (ch) => Promise.resolve(ch === 'settings:get' ? ${JSON.stringify(SETTINGS)} : (ch === 'app:info' ? { version: '1.16.1' } : { ok: true })), send: () => {}, on: (c, f) => { (L[c] = L[c] || []).push(f); return () => {}; } }; window.__emit = (c, p) => (L[c] || []).forEach((f) => f(p)); })();`;
(async () => {
  const ui = await startUiServer(path.join(__dirname, '..', 'renderer'));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  let total = 0;
  for (const file of ['panel.html', 'alert.html', 'orb.html', 'widget.html', 'draw.html', 'keys.html']) {
    const page = await browser.newPage({ viewport: { width: 940, height: 560 } });
    await page.addInitScript(STUB);
    await page.goto(`${ui.origin}/${file}`, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    for (const tb of (await page.$$('[data-tab]')).slice(0, 24)) { try { await tb.click({ timeout: 500 }); await page.waitForTimeout(100); } catch {} }
    const hits = await page.evaluate(() => {
      const out = new Set();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = (n.nodeValue || '').trim(); if (/zeus/i.test(t)) out.add(t); }
      for (const el of document.querySelectorAll('[placeholder],[title],[aria-label],[value]')) for (const a of ['placeholder', 'title', 'aria-label', 'value']) { const v = el.getAttribute(a); if (v && /zeus/i.test(v)) out.add(v + ' [' + a + ']'); }
      return [...out];
    });
    console.log(`${file}: ${hits.length} occurrence(s) de « Zeus »`);
    for (const h of hits) console.log('   ' + JSON.stringify(h.slice(0, 160)));
    total += hits.length;
    await page.close();
  }
  await browser.close(); ui.server.close();
  console.log('TOTAL « Zeus » visibles :', total);
})();
