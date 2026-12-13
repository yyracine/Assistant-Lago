'use strict';
// Affiche le texte visible de quelques onglets de l'application réelle (contrôle final).
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = b.contexts()[0];
  const panel = ctx.pages().find((p) => /panel\.html/.test(p.url()));
  if (!panel) { console.log('panneau introuvable'); await b.close(); return; }
  console.log('titre de la fenêtre :', await panel.title());
  for (const tab of ['inicio', 'ajustes', 'sistema', 'otimizar', 'info']) {
    await panel.evaluate((t) => { const btn = document.querySelector('nav#nav button[data-tab="' + t + '"]'); if (btn) btn.click(); }, tab);
    await panel.waitForTimeout(500);
    const txt = await panel.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 520));
    console.log('=== ' + tab + ' ===\n' + txt + '\n');
  }
  await b.close();
})();
