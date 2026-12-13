'use strict';
// Contrôle de l'application réelle via CDP : parcourt tous les onglets du panneau et liste
// les textes encore en portugais (détecteur tools/pt-detect.js).
const path = require('path'); const fs = require('fs');
const { chromium } = require('playwright-core');
const { isPortuguese } = require('./pt-detect');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  let panel = ctx.pages().find((p) => /panel\.html/.test(p.url()));
  if (!panel) {
    const orb = ctx.pages().find((p) => /orb\.html/.test(p.url()));
    if (orb) { await orb.evaluate(() => window.api.send('orb:click', {})); await new Promise((r) => setTimeout(r, 1500)); }
    panel = ctx.pages().find((p) => /panel\.html/.test(p.url()));
  }
  if (!panel) { console.log('panneau introuvable'); await browser.close(); return; }
  await panel.waitForTimeout(600);
  // s'assure que le panneau est bien affiché (sinon aucun élément n'a de rectangle)
  for (let i = 0; i < 3; i++) {
    const st = await panel.evaluate(() => ({ txt: document.body.innerText.length, rects: [...document.querySelectorAll('nav button')].some((b) => b.getClientRects().length) }));
    if (st.txt > 200 && st.rects) break;
    const orb = ctx.pages().find((p) => /orb\.html/.test(p.url()));
    if (orb) { try { await orb.evaluate(() => window.api.send('orb:click', {})); } catch {} }
    await new Promise((r) => setTimeout(r, 900));
  }
  console.log('état du panneau :', JSON.stringify(await panel.evaluate(() => ({ txt: document.body.innerText.length, rects: [...document.querySelectorAll('nav button')].some((b) => b.getClientRects().length) }))));

  const all = new Map();
  const collect = async (where) => {
    const list = await panel.evaluate(() => {
      const out = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {
        const el = n.parentElement; if (!el) continue;
        if (/^(SCRIPT|STYLE|CODE|PRE)$/.test(el.tagName)) continue;
        if (!el.getClientRects().length && el.tagName !== 'OPTION') continue;
        const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (t.length > 2) out.push(t);
      }
      for (const el of document.querySelectorAll('[placeholder],[title],[aria-label]')) for (const a of ['placeholder', 'title', 'aria-label']) {
        const v = el.getAttribute(a); if (v && v.trim().length > 2) out.push(v + ' [' + a + ']');
      }
      return out;
    });
    for (const t of list) if (!all.has(t) && isPortuguese(t)) all.set(t, where);
  };

  await collect('vue actuelle');
  const tabsList = await panel.evaluate(() => [...document.querySelectorAll('nav#nav button[data-tab]')].map((b) => b.dataset.tab));
  for (const id of tabsList) {
    await panel.evaluate((t) => { const b = document.querySelector('nav#nav button[data-tab="' + t + '"]'); if (b) b.click(); }, id);
    await panel.waitForTimeout(400);
    await collect('onglet ' + id);
    const subs = await panel.evaluate(() => [...document.querySelectorAll('button[data-go]')].map((b) => b.dataset.go));
    for (const s of subs) {
      await panel.evaluate((v) => { const b = document.querySelector('button[data-go="' + v + '"]'); if (b) b.click(); }, s);
      await panel.waitForTimeout(300);
      await collect(id + ' / ' + s);
    }
  }
  try { await panel.screenshot({ path: path.join(OUT, 'panel-reel.png'), timeout: 8000, animations: 'disabled' }); } catch (e) { console.log('(capture impossible)'); }
  const rows = [...all.entries()];
  fs.writeFileSync(path.join(OUT, 'reste-live.json'), JSON.stringify(rows, null, 1), 'utf8');
  console.log('titre :', await panel.title(), '| textes encore en portugais :', rows.length);
  for (const [t, where] of rows) console.log('  [' + where + '] ' + JSON.stringify(t));
  await browser.close();
})();
