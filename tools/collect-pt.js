'use strict';
// Récupère les textes portugais d'origine (traduction désactivée) sur tous les onglets du panneau.
const path = require('path'); const fs = require('fs');
const { chromium } = require('playwright-core');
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
  // ouvre puis fixe le panneau pour qu'il reste visible pendant la collecte
  const orb0 = ctx.pages().find((p) => /orb\.html/.test(p.url()));
  if (orb0) { try { await orb0.evaluate(() => window.api.send('orb:click', {})); } catch {} }
  await new Promise((r) => setTimeout(r, 900));
  try { await panel.evaluate(() => window.api.invoke('win:pin', {})); } catch {}
  await new Promise((r) => setTimeout(r, 600));
  await panel.addInitScript(() => { window.__frDisable = true; });
  await panel.reload({ waitUntil: 'load' });
  await panel.waitForTimeout(1800);
  for (let i = 0; i < 4; i++) {
    const n = await panel.evaluate(() => document.body.innerText.length);
    if (n > 300) break;
    const orb = ctx.pages().find((p) => /orb\.html/.test(p.url()));
    if (orb) { try { await orb.evaluate(() => window.api.send('orb:click', {})); } catch {} }
    await new Promise((r) => setTimeout(r, 900));
  }
  console.log('panneau visible :', await panel.evaluate(() => document.body.innerText.length), 'caractères');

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
    for (const t of list) if (!all.has(t)) all.set(t, where);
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
  const rows = [...all.entries()].map(([s, where]) => ({ s, where }));
  fs.writeFileSync(path.join(OUT, 'reste-pt.json'), JSON.stringify(rows, null, 1), 'utf8');
  fs.writeFileSync(path.join(OUT, 'reste-pt.txt'), rows.map((r) => JSON.stringify(r.s)).join('\n'), 'utf8');
  console.log('textes portugais collectés :', rows.length);
  await browser.close();
})();
