'use strict';
// Zeus 1.16 — anúncios dos patrocinadores e licença sem anúncios (modo simulado, sem internet).
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const { startUiServer, adPage } = require('../src/uiserver');
const ads = require('../src/x/anuncios');

const get = (url, host) => new Promise((res, rej) => { const u = new URL(url); http.get({ hostname: '127.0.0.1', port: u.port, path: u.pathname, headers: { host: host || u.host } }, (r) => { let b = ''; r.on('data', (d) => { b += d; }); r.on('end', () => res({ status: r.statusCode, body: b, csp: r.headers['content-security-policy'] || '' })); }).on('error', rej); });

(async () => {
  let n = 0; const ok = (m) => { n++; console.log('  ok -', m); };
  // chave
  assert.strictEqual(ads.normalizar('xrf abcd-efgh 2345 6789'), 'XRF-ABCD-EFGH-2345-6789'); assert.strictEqual(ads.normalizar('ABCDEFGH23456789'), 'XRF-ABCD-EFGH-2345-6789'); assert.strictEqual(ads.normalizar('abc'), null); ok('normaliza a chave XRF');
  // página do anúncio
  assert.ok(/bauval\.org\/22\/f6338a90219643b710d72a2b7379518e/.test(adPage('468x60'))); assert.strictEqual(adPage('999x1'), null); ok('página do anúncio por formato');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zui-')); fs.writeFileSync(path.join(root, 'panel.html'), '<p>painel</p>');
  const ui = await startUiServer(root);
  try {
    const a = await get(ui.origin + '/ad/468x60', 'localhost:' + ui.port); assert.strictEqual(a.status, 200); assert.ok(/bauval/.test(a.body)); assert.ok(/script-src 'unsafe-inline' https:/.test(a.csp)); ok('anúncio servido só em localhost (outra origem)');
    assert.strictEqual((await get(ui.origin + '/panel.html', 'localhost:' + ui.port)).status, 404); ok('pela origem do anúncio a tela do Zeus não abre');
    assert.strictEqual((await get(ui.origin + '/ad/468x60')).status, 404); ok('pela origem do painel não existe a rota do anúncio');
    const p = await get(ui.origin + '/panel.html'); assert.ok(/frame-src[^;]*http:\/\/localhost:\*/.test(p.csp)); ok('o painel aceita o quadro do anúncio');
  } finally { ui.server.close(); }
  // backend simulado
  process.env.XERIFE_APOIO_SIMULAR = '1'; process.env.ProgramData = fs.mkdtempSync(path.join(os.tmpdir(), 'zpd-'));
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'zud-')); const hs = {}; const sent = [];
  const c = { H: (ch, fn) => { hs[ch] = fn; }, getPath: () => ud, broadcast: (ch, p) => sent.push([ch, p]) };
  ads(c);
  let s = await hs['x:ads:state'](); assert.strictEqual(s.semAnuncios, false); assert.strictEqual(s.programa, 'Assistente Zeus'); ok('começa com anúncios');
  assert.strictEqual(c.adsAllowOpen(), false); ok('anúncio não abre página sem clique (popunder bloqueado)');
  await hs['x:ads:click'](); assert.strictEqual(c.adsAllowOpen(), true); assert.strictEqual(c.adsAllowOpen(), false); ok('clique libera uma página só');
  await hs['x:ads:hover']({ on: true }); c.adsFocus(); assert.strictEqual(c.adsAllowOpen(), true); await hs['x:ads:hover']({ on: false }); c.adsFocus(); assert.strictEqual(c.adsAllowOpen(), false); ok('clique direto no anúncio com o painel sem foco');
  const pix = await hs['x:ads:pix'](); assert.ok(pix.ok && pix.id === 'SIMULADO' && pix.valor === 7.99); ok('Pix de R$ 7,99');
  const realNow = Date.now; Date.now = () => realNow() + 9000;
  try { const st = await hs['x:ads:status']({ id: pix.id }); assert.ok(st.pago && st.chave === 'XRF-TEST-7K4P-9QWE-2MZD'); } finally { Date.now = realNow; }
  s = await hs['x:ads:state'](); assert.strictEqual(s.semAnuncios, true); assert.ok(sent.some(([ch, p]) => ch === 'x:ads:changed' && p.semAnuncios)); ok('pagou → sem anúncios e a tela é avisada');
  await hs['x:ads:sair'](); s = await hs['x:ads:state'](); assert.strictEqual(s.semAnuncios, false); ok('apagar a chave traz os anúncios de volta');
  const bad = await hs['x:ads:ativar']({ chave: 'XRF-AAAA-BBBB-CCCC-DDDD' }); assert.strictEqual(bad.ok, false); const good = await hs['x:ads:ativar']({ chave: 'XRF-TEST-1111-2222-3333' }); assert.strictEqual(good.ok, true); ok('"Tenho uma chave" ativa e recusa chave errada');
  s = await hs['x:ads:sair'](); s = await hs['x:ads:state'](); assert.strictEqual(s.quadros, false); assert.strictEqual((await hs['x:ads:quadro']()).pode, false); assert.strictEqual(s.semAnuncios, false); ok('1º dia: sem quadro quadrado (a faixa continua)');
  const fi = path.join(ud, 'anuncios-inicio.json'); fs.writeFileSync(fi, JSON.stringify({ primeiroDia: '2000-01-01', ultimoQuadro: 0 }));
  s = await hs['x:ads:state'](); assert.strictEqual(s.quadros, true); assert.strictEqual((await hs['x:ads:quadro']()).pode, true); assert.strictEqual((await hs['x:ads:quadro']()).pode, false); ok('2º dia: quadro aparece, mas só 1 vez a cada 15 min');
  const rn = Date.now; Date.now = () => rn() + 16 * 60000; try { assert.strictEqual((await hs['x:ads:quadro']()).pode, true); } finally { Date.now = rn; } ok('depois de 15 min pode aparecer de novo');
  await hs['x:ads:ativar']({ chave: 'XRF-TEST-1111-2222-3333' }); Date.now = () => rn() + 40 * 60000; try { assert.strictEqual((await hs['x:ads:quadro']()).pode, false); } finally { Date.now = rn; } ok('com a chave, nunca aparece quadro');
  const rs = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'x', 'anuncios.js'), 'utf8'); const abas = JSON.parse(rs.match(/const ABAS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  for (const proib of ['inicio', 'facil', 'familia', 'seguranca', 'ajustes']) assert.ok(!abas.includes(proib), proib); assert.ok(abas.length <= 6); ok('quadros de anúncio só em abas permitidas (nunca Início, Modo fácil, Família, Segurança, Ajustes)');
  console.log(`unit116: ${n} testes ok`);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
