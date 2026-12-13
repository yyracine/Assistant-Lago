'use strict';
// Assistant Lago 1.16 — anúncios dos patrocinadores + licença sem anúncios.
// O Assistant Lago é grátis. O "✕ Fechar anúncio" oferece um Pix único de R$ 7,99 que gera uma chave XRF-XXXX-XXXX-XXXX-XXXX:
// licença vitalícia sem anúncios em até 10 computadores (não é versão Pro: só some o anúncio).
// Servidor: plugin Xerife Vendas >= 1.14.0 (rotas /apoio/pix, /apoio/status, /apoio/chave com programa "Assistente Assistant Lago"),
// que também registra a venda na aba Vendas e no /painel.
// Canais: x:ads:quadro, x:ads:state, x:ads:pix, x:ads:status, x:ads:ativar, x:ads:click, x:ads:hover, x:ads:sair
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const os = require('os');
const { execFile } = require('child_process');

const PROGRAMA = 'Assistente Assistant Lago';
const REVER_MS = 7 * 24 * 3600 * 1000;
const FORMATOS = require('../uiserver').AD_KEYS;

function normalizar(chave) {
  let c = String(chave || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.startsWith('XRF')) c = c.slice(3);
  return c.length === 16 ? 'XRF-' + c.match(/.{4}/g).join('-') : null;
}
function lerIni(f) { const d = {}; try { for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([^=#;]+?)\s*=\s*(.*)$/); if (m) d[m[1].toLowerCase()] = m[2].trim(); } } catch {} return d; }

module.exports = function registerAnuncios(c) {
  const H = (ch, fn) => c.H('x:ads:' + ch, fn);
  const site = () => (process.env.ZEUS_APOIO_SITE || process.env.XERIFE_APOIO_SITE || 'https://xerifetech.com').replace(/\/+$/, '');
  const simular = () => process.env.XERIFE_APOIO_SIMULAR === '1';
  const arquivo = () => path.join(c.getPath('userData'), 'sem-anuncios.json');
  const compartilhado = path.join(process.env.ProgramData || 'C:\\ProgramData', 'XerifeTech', 'apoio-chave.ini'); // mesma chave dos outros programas da Xerife Tech

  // ---------- identificação do computador (igual aos outros programas da Xerife Tech)
  let idCache = null;
  function idAparelho() {
    if (idCache) return Promise.resolve(idCache);
    return new Promise((res) => {
      execFile('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], { windowsHide: true, timeout: 8000 }, (err, out) => {
        const m = String(out || '').match(/MachineGuid\s+REG_SZ\s+([0-9a-f-]+)/i);
        const base = m ? m[1].toLowerCase() : os.hostname();
        idCache = crypto.createHash('sha256').update('xerife-apoio|' + base).digest('hex').slice(0, 48); res(idCache);
      });
    });
  }

  // ---------- chave guardada
  function ler() {
    try { const d = JSON.parse(fs.readFileSync(arquivo(), 'utf8')); if (normalizar(d.chave)) return d; } catch {}
    return null;
  }
  function gravar(chave, token, teste) {
    const d = { chave, token: token || '', conferido: new Date().toISOString(), teste: !!teste, programa: PROGRAMA };
    try { fs.mkdirSync(path.dirname(arquivo()), { recursive: true }); fs.writeFileSync(arquivo(), JSON.stringify(d, null, 2)); } catch {}
    if (!teste) { // deixa a chave valendo também nos outros programas da Xerife Tech deste PC (se der para escrever)
      try { fs.mkdirSync(path.dirname(compartilhado), { recursive: true }); fs.writeFileSync(compartilhado, `chave=${chave}\r\ntoken=${token || ''}\r\nconferido=${d.conferido}\r\nteste=0\r\nprograma=${PROGRAMA}\r\n`); } catch {}
    }
    estado.sem = true; avisar(); return d;
  }
  // ---------- quadro quadrado das abas: só a partir do 2º dia de uso e no máximo 1 a cada 15 min (a faixa do rodapé não muda)
  const INTERVALO_QUADRO = 15 * 60 * 1000;
  const arqInicio = () => path.join(c.getPath('userData'), 'anuncios-inicio.json');
  const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function dadosInicio() {
    let d = null; try { d = JSON.parse(fs.readFileSync(arqInicio(), 'utf8')); } catch {}
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d.primeiroDia || '')) { d = { primeiroDia: hoje(), ultimoQuadro: 0 }; salvarInicio(d); }
    return d;
  }
  function salvarInicio(d) { try { fs.mkdirSync(path.dirname(arqInicio()), { recursive: true }); fs.writeFileSync(arqInicio(), JSON.stringify(d, null, 2)); } catch {} }
  const quadroLiberado = () => process.env.ZEUS_QUADRO_JA === '1' || hoje() > dadosInicio().primeiroDia;
  function pedirQuadro() {
    if (estado.sem || !quadroLiberado()) return { ok: true, pode: false };
    const d = dadosInicio(); const agora = Date.now();
    if (agora - (Number(d.ultimoQuadro) || 0) < INTERVALO_QUADRO) return { ok: true, pode: false };
    d.ultimoQuadro = agora; salvarInicio(d); return { ok: true, pode: true };
  }

  function apagar() { try { fs.unlinkSync(arquivo()); } catch {} estado.sem = false; avisar(); }

  // ---------- site
  async function post(rota, corpo) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(site() + '/?rest_route=/xerife-vendas/v1/apoio/' + rota, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'AssistenteZeus/1.0' }, body: JSON.stringify(corpo), signal: ctl.signal });
      let j = null; try { j = await r.json(); } catch {}
      if (!j || typeof j !== 'object') throw new Error('O site respondeu ' + r.status + '.');
      j.http = r.status; return j;
    } finally { clearTimeout(t); }
  }
  const msgDe = (j, padrao) => (j && (j.mensagem || j.message)) || padrao;

  async function ativar(chave) {
    const ch = normalizar(chave);
    if (!ch) return { ok: false, http: 400, message: 'A chave tem o formato XRF-XXXX-XXXX-XXXX-XXXX.' };
    if (simular()) {
      const ok = ch.startsWith('XRF-TEST'); if (ok) gravar(ch, 'simulado', true);
      return { ok, http: ok ? 200 : 403, message: ok ? '' : 'Chave não encontrada ou desativada.' };
    }
    const j = await post('chave', { chave: ch, aparelho: await idAparelho(), nome: os.hostname(), programa: PROGRAMA });
    if (j.ok) { gravar(ch, j.token, false); return { ok: true, chave: ch, limite: j.limite || 0 }; }
    return { ok: false, http: j.http, message: msgDe(j, 'Chave não encontrada ou desativada.') };
  }

  // ---------- estado
  const estado = { sem: false, pronto: false, clicouEm: 0, emCima: false };
  function avisar() { try { c.broadcast('x:ads:changed', publico()); } catch {} }
  function publico() {
    const d = ler();
    return { ok: true, semAnuncios: !!estado.sem, chave: d ? d.chave : '', teste: !!(d && d.teste), simular: simular(), site: site(), formatos: Object.keys(FORMATOS), programa: PROGRAMA, quadros: !estado.sem && quadroLiberado() };
  }
  async function conferir() {
    let d = ler();
    if (!d) { // chave que outro programa da Xerife Tech já ativou neste PC
      const ini = lerIni(compartilhado);
      if (normalizar(ini.chave) && !simular()) { try { const r = await ativar(ini.chave); if (r.ok) d = ler(); } catch {} }
    }
    if (!d) { estado.sem = false; return; }
    estado.sem = true;
    if (simular() || d.teste) return;
    if (Date.now() - (Date.parse(d.conferido) || 0) < REVER_MS) return;
    try {
      const r = await ativar(d.chave);
      if (!r.ok && r.http === 403) apagar(); // a chave foi desativada no painel
    } catch { /* sem internet: continua valendo */ }
  }
  const inicio = conferir().catch(() => {}).finally(() => { estado.pronto = true; avisar(); });

  // ---------- canais
  H('state', async () => { await inicio; return publico(); });
  let simDesde = 0;
  H('pix', async () => {
    if (simular()) { simDesde = Date.now(); return { ok: true, id: 'SIMULADO', valor: 7.99, teste: true, copia_cola: '00020126PIX-DE-TESTE-ASSISTENTE-ZEUS', qr: '' }; }
    const j = await post('pix', { aparelho: await idAparelho(), nome: os.hostname(), tipo: 'chave', programa: PROGRAMA });
    if (!j.ok) return { ok: false, message: msgDe(j, 'O Pix não pôde ser gerado agora. Tente de novo mais tarde.') };
    return { ok: true, id: j.id, valor: j.valor, teste: !!j.teste, copia_cola: j.copia_cola || '', qr: j.qr ? 'data:image/png;base64,' + j.qr : '', expira: j.expira };
  });
  H('status', async ({ id }) => {
    if (simular()) {
      const pago = id === 'SIMULADO' && Date.now() - simDesde > 8000;
      if (pago) gravar('XRF-TEST-7K4P-9QWE-2MZD', 'simulado', true);
      return { ok: true, pago, chave: pago ? 'XRF-TEST-7K4P-9QWE-2MZD' : '' };
    }
    const j = await post('status', { aparelho: await idAparelho(), id: String(id || '') });
    const ch = normalizar(j.chave);
    if (j.pago && ch) { gravar(ch, j.token, !!j.teste); return { ok: true, pago: true, chave: ch }; }
    if (!j.ok) return { ok: false, message: msgDe(j, 'Não consegui conferir o pagamento.') };
    return { ok: true, pago: false, status: j.status || '' };
  });
  H('ativar', async ({ chave }) => { try { return await ativar(chave); } catch (e) { return { ok: false, message: 'Sem conexão com o site agora. Tente de novo em instantes.' }; } });
  H('sair', async () => { apagar(); return { ok: true }; });
  // o clique no anúncio acontece dentro do quadro do patrocinador; a tela avisa para liberar a página que ele abrir
  H('click', async () => { estado.clicouEm = Date.now(); return { ok: true }; });
  H('quadro', async () => pedirQuadro());
  dadosInicio(); // marca o primeiro dia de uso já na primeira abertura
  H('hover', async ({ on }) => { estado.emCima = !!on; return { ok: true }; });
  // usado pelo main.js (setWindowOpenHandler): só abre o que o anúncio pedir se a pessoa clicou nele agora
  c.adsAllowOpen = () => { const ok = Date.now() - estado.clicouEm < 3000; if (ok) estado.clicouEm = 0; return ok; };
  c.adsFocus = () => { if (estado.emCima) estado.clicouEm = Date.now(); };
  c.adsFree = () => !!estado.sem;
};
module.exports.normalizar = normalizar;
module.exports.FORMATOS = FORMATOS;
