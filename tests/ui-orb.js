'use strict';
const path = require('path'); const fs = require('fs'); const assert = require('assert'); const { chromium } = require('playwright'); const { startUiServer } = require('../src/uiserver');
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p)); let ok = 0, bad = 0; const T = async (n, f) => { try { await f(); ok++; } catch (e) { bad++; console.error('FALHOU', n, '-', String(e.message).split('\n')[0]); } };
(async () => {
  const ui = await startUiServer(path.join(__dirname, '..', 'renderer')); const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] }); const page = await (await b.newContext({ viewport: { width: 120, height: 120 } })).newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(`(() => { const L = {}; window.__sent = []; window.api = { on: (ch, f) => { (L[ch] = L[ch] || []).push(f); }, send: (ch, p) => window.__sent.push(ch), invoke: async () => ({}) }; })();`);
  await page.goto(ui.origin + '/orb.html'); await page.waitForTimeout(200);
  const sent = () => page.evaluate(() => window.__sent.splice(0)); const m = page.mouse;
  await T('clique simples envia orb:click', async () => { await m.move(50, 50); await m.down(); await m.up(); await page.waitForTimeout(400); assert.deepStrictEqual(await sent(), ['orb:click']); });
  await T('arrastar envia dragStart e drop ao soltar', async () => { await m.move(50, 50); await m.down(); await m.move(70, 70, { steps: 4 }); await m.up(); const s = await sent(); assert.deepStrictEqual(s, ['orb:dragStart', 'orb:drop']); });
  await T('soltar o botão fora da janela não deixa o gesto preso (próximo clique funciona)', async () => { await m.move(50, 50); await m.down(); await m.move(70, 70, { steps: 3 }); await m.move(400, 400, { steps: 3 }); await m.up(); await page.waitForTimeout(100); await sent(); await m.move(50, 50); await m.down(); await m.up(); await page.waitForTimeout(400); assert.deepStrictEqual(await sent(), ['orb:click']); });
  await T('mousemove sem botão (solto fora, sem evento) encerra o arrasto', async () => { await page.evaluate(() => { const o = document.getElementById('orb'); o.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, pointerId: 9, screenX: 10, screenY: 10, bubbles: true })); window.dispatchEvent(new PointerEvent('pointermove', { buttons: 1, screenX: 40, screenY: 40, bubbles: true })); window.dispatchEvent(new PointerEvent('pointermove', { buttons: 0, screenX: 60, screenY: 60, bubbles: true })); }); const s = await sent(); assert.deepStrictEqual(s, ['orb:dragStart', 'orb:drop']); });
  await T('duplo clique envia orb:dbl', async () => { await m.move(50, 50); await m.down(); await m.up(); await m.down(); await m.up(); await page.waitForTimeout(400); assert.deepStrictEqual(await sent(), ['orb:dbl']); });
  await T('sem erros', async () => assert.deepStrictEqual(errs, []));
  await b.close(); ui.server.close(); console.log(`ui-orb: ${ok} ok, ${bad} falhas`); process.exit(bad ? 1 : 0);
})();
