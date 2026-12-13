'use strict';
// Assistant Lago 1.15 — Família: remédios com aviso a um familiar (ntfy), controle dos pais e tradutor.
const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const P = require('../powershell');

const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : null; };
const fixHora = (s) => { const v = toMin(s); return v == null ? null : `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };

// ---------- listas prontas de sites (controle dos pais)
const CATEGORIAS = {
  adultos: { nome: '🔞 Adultos', sites: ['pornhub.com', 'xvideos.com', 'xnxx.com', 'xhamster.com', 'redtube.com', 'youporn.com', 'spankbang.com', 'brazzers.com', 'onlyfans.com', 'chaturbate.com', 'eporner.com', 'tube8.com', 'tnaflix.com', 'motherless.com', 'porn.com', 'stripchat.com', 'cam4.com', 'bongacams.com'] },
  apostas: { nome: '🎰 Apostas', sites: ['bet365.com', 'betano.com', 'blaze.com', 'stake.com', 'pixbet.com', 'sportingbet.com', 'betfair.com', '1xbet.com', 'esportesdasorte.com', 'betnacional.com', 'vaidebet.com', 'f12.bet', 'novibet.com', '888casino.com', 'betway.com', 'parimatch.com', 'pokerstars.com', 'betmotion.com', 'bodog.com'] },
  redes: { nome: '💬 Redes sociais', sites: ['facebook.com', 'instagram.com', 'tiktok.com', 'twitter.com', 'x.com', 'snapchat.com', 'kwai.com', 'pinterest.com', 'reddit.com', 'discord.com', 'tumblr.com', 'telegram.org'] },
  jogos: { nome: '🎮 Jogos online', sites: ['roblox.com', 'fortnite.com', 'epicgames.com', 'steampowered.com', 'minecraft.net', 'twitch.tv', 'leagueoflegends.com', 'riotgames.com', 'freefiremobile.com', 'garena.com', 'miniclip.com', 'poki.com'] },
};
const MARCA_INI = '# ZEUS-PAIS INICIO', MARCA_FIM = '# ZEUS-PAIS FIM';
const HOSTS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers', 'etc', 'hosts');

function normDominio(s) {
  let d = String(s || '').trim().toLowerCase(); d = d.replace(/^[a-z]+:\/\//, '').split(/[\/?#:\s]/)[0].replace(/^www\./, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d) && d.length <= 100 ? d : '';
}
function lerBlocoHosts() {
  let txt = ''; try { txt = fs.readFileSync(HOSTS, 'utf8'); } catch { return { ok: false, ativo: false, dominios: [] }; }
  const L = txt.split(/\r?\n/); const i = L.findIndex((l) => l.trim() === MARCA_INI); const f = i < 0 ? -1 : L.findIndex((l, k) => k > i && l.trim() === MARCA_FIM);
  if (i < 0 || f < 0) return { ok: true, ativo: false, dominios: [] };
  const set = new Set(); for (const l of L.slice(i + 1, f)) { const m = /^0\.0\.0\.0\s+(\S+)/.exec(l.trim()); if (m) set.add(m[1].replace(/^www\./, '')); }
  return { ok: true, ativo: true, dominios: [...set] };
}
// script PowerShell (roda como administrador): só mexe entre as marcas do Assistant Lago
const PS_HOSTS = `param($lista)
$ErrorActionPreference = 'Stop'
$f = Join-Path $env:SystemRoot 'System32\\drivers\\etc\\hosts'
$raw = [IO.File]::ReadAllText($f)
$linhas = $raw -split "\\r?\\n"
$out = New-Object System.Collections.Generic.List[string]; $buf = New-Object System.Collections.Generic.List[string]; $skip = $false
foreach ($l in $linhas) {
  if (-not $skip) { if ($l.Trim() -eq '${MARCA_INI}') { $skip = $true; $buf.Clear(); $buf.Add($l) } else { $out.Add($l) } }
  else { $buf.Add($l); if ($l.Trim() -eq '${MARCA_FIM}') { $skip = $false; $buf.Clear() } }
}
if ($skip) { foreach ($b in $buf) { $out.Add($b) } }
while ($out.Count -gt 0 -and $out[$out.Count - 1].Trim() -eq '') { $out.RemoveAt($out.Count - 1) }
if ($lista -ne 'REMOVER') {
  $novas = @(Get-Content -LiteralPath $lista -Encoding UTF8)
  if ($novas.Count -gt 0) { $out.Add(''); $out.Add('${MARCA_INI}'); foreach ($n in $novas) { $out.Add($n) }; $out.Add('${MARCA_FIM}') }
}
[IO.File]::WriteAllText($f, (($out -join "\`r\`n") + "\`r\`n"), (New-Object System.Text.UTF8Encoding($false)))
`;

module.exports = function register(c) {
  const H = (ch, fn) => c.H('x:' + ch, async (a, e) => { try { const r = await fn(a || {}, e); return r === undefined ? { ok: true } : r; } catch (err) { return { ok: false, message: String((err && err.message) || err) }; } });
  const S = () => c.settings.get(); const X = () => S().x || {};
  const avisarTela = (ev) => { try { c.toPanel('x:familia:' + ev, { t: Date.now() }); } catch {} };
  const alerta = (title, text, fala) => {
    try { c.showAlert({ title, text, type: 'reminder' }); } catch {}
    try { if ((S().alarms || {}).sound !== false) c.toEngine && c.toEngine('engine:chime', { kind: 'alarm' }); } catch {}
    try { if (fala) c.speak(fala); } catch {}
  };

  // =====================================================================  REMÉDIOS
  const REM_PADRAO = { lista: [], hist: [], cfg: { espera: 30, avisar: false, topico: '', pessoa: '' } };
  const rem = () => { const r = X().remedios || {}; return { lista: Array.isArray(r.lista) ? r.lista : [], hist: Array.isArray(r.hist) ? r.hist : [], cfg: { ...REM_PADRAO.cfg, ...(r.cfg || {}) } }; };
  const saveRem = (r) => { const lim = ymd(new Date(Date.now() - 60 * 864e5)); r.hist = r.hist.filter((h) => h.data >= lim); c.settings.set({ x: { remedios: r } }); };
  const chaveDose = (id, data, hora) => `${id}|${data}|${hora}`;
  const diaOk = (r, d) => !Array.isArray(r.dias) || !r.dias.length || r.dias.includes(d.getDay());
  function dosesDoDia(r, d = new Date()) {
    const data = ymd(d); const out = [];
    for (const it of r.lista) {
      if (it.on === false || !diaOk(it, d)) continue;
      for (const hora of it.horarios || []) {
        const h = r.hist.find((x) => x.id === it.id && x.data === data && x.hora === hora);
        out.push({ id: it.id, nome: it.nome, dose: it.dose || '', obs: it.obs || '', hora, data, status: h ? h.status : 'pendente', quando: h ? h.quando : '' });
      }
    }
    return out.sort((a, b) => a.hora.localeCompare(b.hora));
  }
  function registrar(r, dose, status) {
    r.hist = r.hist.filter((x) => !(x.id === dose.id && x.data === dose.data && x.hora === dose.hora));
    r.hist.push({ data: dose.data, hora: dose.hora, id: dose.id, nome: dose.nome, dose: dose.dose, status, quando: hhmm() });
  }
  const pend = new Map(); // dose já avisada: { n: etapa (1 avisou, 2 repetiu, 3 avisou familiar), t: quando, tent }
  let ultimoAviso = null; // última dose avisada, para o canal familia:tomei

  async function ntfy(topico, texto) {
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(String(topico || ''))) throw new Error('O tópico precisa ter de 6 a 64 letras, números, - ou _.');
    const f = c.fetch || fetch; const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await f('https://ntfy.sh/' + topico, { method: 'POST', headers: { Title: 'Assistant Lago - aviso de remedio', Priority: 'high', Tags: 'pill', 'Content-Type': 'text/plain; charset=utf-8' }, body: Buffer.from(String(texto), 'utf8'), signal: ctl.signal });
      if (!r.ok) throw new Error('O ntfy respondeu ' + r.status + '.');
    } catch (e) { if (e && e.name === 'AbortError') throw new Error('O ntfy demorou demais para responder.'); throw e; } finally { clearTimeout(t); }
  }

  async function remTick() {
    const r = rem(); const agora = new Date(); const nowMs = agora.getTime(); const espera = Math.max(5, +r.cfg.espera || 30) * 60000; let mudou = false;
    for (const dose of dosesDoDia(r, agora)) {
      if (dose.status === 'tomou' || dose.status === 'pulou') continue;
      const key = chaveDose(dose.id, dose.data, dose.hora); const doseMs = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), ...dose.hora.split(':').map(Number)).getTime();
      const diff = nowMs - doseMs; let st = pend.get(key);
      const rotulo = `${dose.nome}${dose.dose ? ' - ' + dose.dose : ''}`;
      if (!st) {
        if (dose.status === 'perdeu' || diff < 0 || diff > 10 * 60000) continue; // só avisa na hora (ou até 10 min depois, se o Assistant Lago abriu agora)
        st = { n: 1, t: nowMs, tent: 0, dose }; pend.set(key, st); ultimoAviso = key;
        alerta('💊 Hora do remédio', `${rotulo} (${dose.hora})\nConfirme na aba Família → Remédios.`, `Hora do remédio ${dose.nome}`); avisarTela('rem');
      } else if (st.n === 1 && nowMs - st.t >= espera) {
        st.n = 2; st.t = nowMs; ultimoAviso = key;
        alerta('💊 Você já tomou o remédio?', `${rotulo} das ${dose.hora} ainda não foi confirmado.`, `Lembrete: você já tomou o remédio ${dose.nome}?`); avisarTela('rem');
      } else if (st.n === 2 && nowMs - st.t >= espera) {
        if (r.cfg.avisar && r.cfg.topico && st.tent < 3) {
          st.tent++;
          try { await ntfy(r.cfg.topico, `${r.cfg.pessoa || 'A pessoa'} ainda não tomou o remédio ${dose.nome} das ${dose.hora}`); st.n = 3; } catch (e) { c.logger && c.logger.warn && c.logger.warn('familia: ntfy falhou: ' + e.message); continue; }
        } else st.n = 3;
        registrar(r, dose, 'perdeu'); mudou = true; avisarTela('rem');
      }
    }
    for (const k of [...pend.keys()]) if (!k.includes('|' + ymd(agora) + '|')) pend.delete(k);
    if (mudou) saveRem(r);
  }
  const limpaDose = (id) => { const l = String(id || '').trim().slice(0, 40); return l; };

  H('familia:rem:estado', () => { const r = rem(); return { ok: true, lista: r.lista, cfg: r.cfg, hoje: dosesDoDia(r), hist: r.hist.slice().sort((a, b) => (b.data + b.quando).localeCompare(a.data + a.quando)).slice(0, 300) }; });
  H('familia:rem:salvar', ({ item }) => {
    const it = item || {}; const nome = String(it.nome || '').trim().slice(0, 80); if (!nome) throw new Error('Escreva o nome do remédio.');
    const horarios = [...new Set((it.horarios || []).map(fixHora).filter(Boolean))].sort(); if (!horarios.length) throw new Error('Coloque pelo menos um horário (ex.: 08:00).');
    const dias = [...new Set((it.dias || []).map(Number).filter((n) => n >= 0 && n <= 6))].sort();
    const r = rem(); const novo = { id: it.id || ('r' + Date.now().toString(36)), nome, dose: String(it.dose || '').trim().slice(0, 60), horarios, dias: dias.length === 7 ? [] : dias, obs: String(it.obs || '').trim().slice(0, 200), on: it.on !== false };
    const i = r.lista.findIndex((x) => x.id === novo.id); if (i >= 0) r.lista[i] = novo; else r.lista.push(novo);
    saveRem(r); avisarTela('rem'); return { ok: true, message: 'Remédio salvo.' };
  });
  H('familia:rem:apagar', ({ id }) => { const r = rem(); r.lista = r.lista.filter((x) => x.id !== id); saveRem(r); avisarTela('rem'); return { ok: true }; });
  H('familia:rem:cfg', ({ cfg }) => {
    const r = rem(); const n = cfg || {}; const topico = String(n.topico || '').trim();
    if (topico && !/^[A-Za-z0-9_-]{6,64}$/.test(topico)) throw new Error('O tópico precisa ter de 6 a 64 letras, números, - ou _ (sem espaço).');
    r.cfg = { espera: Math.max(5, Math.min(240, parseInt(n.espera, 10) || 30)), avisar: !!n.avisar && !!topico, topico, pessoa: String(n.pessoa || '').trim().slice(0, 40) };
    saveRem(r); return { ok: true, message: 'Configuração salva.', cfg: r.cfg };
  });
  H('familia:rem:topico', () => ({ ok: true, topico: 'zeus-familia-' + crypto.randomBytes(4).toString('hex') }));
  H('familia:rem:marcar', ({ id, data, hora, status }) => {
    if (status !== 'tomou' && status !== 'pulou') throw new Error('Ação inválida.');
    const r = rem(); const dose = dosesDoDia(r).find((d) => d.id === id && d.hora === hora && (!data || d.data === data)); if (!dose) throw new Error('Não achei essa dose de hoje.');
    registrar(r, dose, status); saveRem(r); pend.delete(chaveDose(id, dose.data, hora)); avisarTela('rem');
    return { ok: true, message: status === 'tomou' ? 'Anotado: você tomou.' : 'Anotado: dose pulada.' };
  });
  // canal para o chat/atalhos: confirma a dose avisada por último (ou a mais recente ainda pendente)
  H('familia:tomei', () => {
    const r = rem(); const hoje = dosesDoDia(r).filter((d) => d.status === 'pendente' || d.status === 'perdeu'); let dose = null;
    if (ultimoAviso) dose = hoje.find((d) => chaveDose(d.id, d.data, d.hora) === ultimoAviso) || null;
    if (!dose) dose = hoje.filter((d) => d.hora <= hhmm()).pop() || null;
    if (!dose) return { ok: false, message: 'Não tem remédio pendente agora.' };
    registrar(r, dose, 'tomou'); saveRem(r); pend.delete(chaveDose(dose.id, dose.data, dose.hora)); avisarTela('rem');
    return { ok: true, message: `Anotei que você tomou ${dose.nome} das ${dose.hora}.` };
  });
  H('familia:rem:testar', async () => {
    const r = rem(); if (!r.cfg.topico) throw new Error('Escreva ou gere um tópico primeiro e clique em Salvar.');
    await ntfy(r.cfg.topico, `${r.cfg.pessoa || 'Assistant Lago'}: teste do aviso de remédio. Se você leu isto no celular, está tudo certo!`);
    return { ok: true, message: 'Aviso de teste enviado. Veja se chegou no celular do familiar.' };
  });

  // =====================================================================  CONTROLE DOS PAIS
  const PAIS_DIAS = () => { const o = {}; for (let i = 0; i < 7; i++) o[i] = { on: false, ini: '08:00', fim: '21:00' }; return o; };
  const pais = () => { const p = X().pais || {}; return { pin: p.pin || null, sites: { lista: [], ...(p.sites || {}) }, hora: { on: false, ...(p.hora || {}), dias: { ...PAIS_DIAS(), ...((p.hora || {}).dias || {}) } }, limite: { on: false, horas: 2, ...(p.limite || {}) }, uso: p.uso || { data: ymd(), seg: 0 } }; };
  const savePais = (parcial) => c.settings.set({ x: { pais: parcial } });
  const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
  let pinErros = 0, pinBloqAte = 0;
  function conferePin(pin) {
    const p = pais(); if (!p.pin) return true;
    if (Date.now() < pinBloqAte) throw new Error('Muitas tentativas erradas. Espere um minuto.');
    let ok = false; try { const a = Buffer.from(hashPin(pin || '', p.pin.salt), 'hex'), b = Buffer.from(p.pin.hash, 'hex'); ok = a.length === b.length && crypto.timingSafeEqual(a, b); } catch {}
    if (!ok) { if (++pinErros >= 5) { pinErros = 0; pinBloqAte = Date.now() + 60000; } throw new Error('PIN incorreto.'); }
    pinErros = 0; return true;
  }
  const publico = (p) => ({ temPin: !!p.pin, sites: p.sites, hora: p.hora, limite: p.limite, uso: p.uso });

  H('familia:pais:estado', () => { const p = pais(); return { ok: true, ...publico(p), categorias: CATEGORIAS, hosts: lerBlocoHosts() }; });
  H('familia:pais:pin', ({ acao, pin, atual }) => {
    const p = pais(); const novo = String(pin || '');
    if (acao === 'verificar') { conferePin(atual); return { ok: true }; }
    if (acao === 'remover') { conferePin(atual); savePais({ pin: null }); return { ok: true, message: 'PIN removido.' }; }
    if (!/^\d{4,12}$/.test(novo)) throw new Error('O PIN deve ter de 4 a 12 números.');
    if (p.pin) conferePin(atual);
    const salt = crypto.randomBytes(16).toString('hex'); savePais({ pin: { salt, hash: hashPin(novo, salt) } });
    return { ok: true, message: 'PIN dos pais guardado.' };
  });
  H('familia:pais:salvar', ({ pin, hora, limite }) => {
    conferePin(pin); const p = pais(); const patch = {};
    if (hora) {
      const dias = {}; for (let i = 0; i < 7; i++) { const d = (hora.dias || {})[i] || {}; const ini = fixHora(d.ini) || '08:00', fim = fixHora(d.fim) || '21:00'; if (toMin(fim) <= toMin(ini)) throw new Error(`Dia ${i}: o fim precisa ser depois do início.`); dias[i] = { on: !!d.on, ini, fim }; }
      patch.hora = { on: !!hora.on, dias };
    }
    if (limite) patch.limite = { on: !!limite.on, horas: Math.max(0.5, Math.min(24, parseFloat(limite.horas) || 2)) };
    savePais(patch); void p; return { ok: true, message: 'Configuração dos pais salva.' };
  });
  async function aplicarHosts(dominios) {
    const tmp = os.tmpdir(); const id = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const ps1 = path.join(tmp, `zeus_pais_${id}.ps1`); const lst = path.join(tmp, `zeus_pais_${id}.txt`);
    try {
      fs.writeFileSync(ps1, '\ufeff' + PS_HOSTS, 'utf8');
      if (dominios) fs.writeFileSync(lst, dominios.flatMap((d) => [`0.0.0.0 ${d}`, `0.0.0.0 www.${d}`]).join('\r\n') + '\r\n', 'utf8');
      const x = await P.runAdmin([`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps1}" "${dominios ? lst : 'REMOVER'}"`, 'ipconfig /flushdns'], { timeout: 120000 });
      if (x.cancelled) return { ok: false, message: 'Você cancelou o pedido de permissão do Windows.' };
      const b = lerBlocoHosts();
      if (dominios ? !(b.ativo && dominios.every((d) => b.dominios.includes(d))) : b.ativo) return { ok: false, message: 'O Windows (ou o antivírus) não deixou mudar o arquivo hosts. ' + String(x.log || '').trim().slice(0, 200) };
      return { ok: true, hosts: b };
    } finally { try { fs.unlinkSync(ps1); } catch {} try { fs.unlinkSync(lst); } catch {} }
  }
  H('familia:pais:sitesAplicar', async ({ pin, dominios }) => {
    conferePin(pin); const lista = [...new Set((Array.isArray(dominios) ? dominios : []).map(normDominio).filter(Boolean))].slice(0, 400);
    if (!lista.length) throw new Error('A lista está vazia. Marque uma categoria ou escreva um site.');
    const r = await aplicarHosts(lista); if (!r.ok) return r; savePais({ sites: { lista } });
    return { ok: true, hosts: r.hosts, message: `${lista.length} sites bloqueados. Dica: no Chrome/Edge, desligue o "DNS seguro" para o bloqueio valer em tudo, e use também o DNS Cloudflare Família (aba Internet).` };
  });
  H('familia:pais:sitesRemover', async ({ pin }) => {
    conferePin(pin); const r = await aplicarHosts(null); if (!r.ok) return r;
    return { ok: true, hosts: r.hosts, message: 'Bloqueio removido. Só as linhas do Assistant Lago foram tiradas do arquivo hosts.' };
  });

  // vigia de horário e de limite diário (a cada 30 s)
  let travado = false, ultimoTravar = {}, avisoHora = '', avisoLimite = '', ultTick = Date.now(), tickN = 0;
  try { const pm = c.electron.powerMonitor; pm.on('lock-screen', () => { travado = true; }); pm.on('unlock-screen', () => { travado = false; }); } catch {}
  const idle = () => { try { return c.electron.powerMonitor.getSystemIdleTime(); } catch { return 0; } };
  async function bloquear(motivo, k) {
    if (travado || Date.now() - (ultimoTravar[k] || 0) < 120000) return; ultimoTravar[k] = Date.now();
    try { c.toast && c.toast(motivo, 'info'); } catch {}
    await P.run('rundll32.exe', ['user32.dll,LockWorkStation'], { timeout: 8000 });
  }
  async function paisTick() {
    const agora = new Date(); const nowMs = agora.getTime(); const dt = Math.min(60, (nowMs - ultTick) / 1000); ultTick = nowMs; tickN++;
    const p = pais(); const hojeS = ymd(agora);
    // tempo de uso (conta só com o PC desbloqueado e sem ficar parado há mais de 5 min)
    let uso = p.uso.data === hojeS ? p.uso : { data: hojeS, seg: 0 };
    if (!travado && idle() < 300) uso = { data: hojeS, seg: uso.seg + dt };
    if (uso.data !== p.uso.data || tickN % 4 === 0) savePais({ uso: { data: uso.data, seg: Math.round(uso.seg) } });
    if (p.hora.on) {
      const d = p.hora.dias[agora.getDay()]; const nowMin = agora.getHours() * 60 + agora.getMinutes();
      if (d && d.on) {
        const ini = toMin(d.ini), fim = toMin(d.fim);
        if (nowMin >= ini && nowMin < fim) {
          ultimoTravar.hora = 0; const falta = fim - nowMin;
          if (falta <= 5 && avisoHora !== hojeS + fim) { avisoHora = hojeS + fim; alerta('⏰ Horário de uso', `O computador será bloqueado em ${falta} minuto${falta === 1 ? '' : 's'} (às ${d.fim}).`, `Atenção: o computador será bloqueado em ${falta} minutos.`); }
        } else await bloquear(`Fora do horário de uso (${d.ini} às ${d.fim}).`, 'hora');
      }
    }
    if (p.limite.on) {
      const lim = p.limite.horas * 3600; const falta = lim - uso.seg;
      if (falta <= 0) await bloquear('O limite de uso de hoje acabou.', 'lim');
      else if (falta <= 300 && avisoLimite !== hojeS) { avisoLimite = hojeS; const m = Math.max(1, Math.round(falta / 60)); alerta('⏳ Limite de hoje', `Faltam ${m} minuto${m === 1 ? '' : 's'} do tempo de uso de hoje.`, `Atenção: faltam ${m} minutos do tempo de uso de hoje.`); }
    }
  }

  let rodando = false;
  setInterval(async () => { if (rodando) return; rodando = true; try { await remTick(); } catch (e) { c.logger && c.logger.warn && c.logger.warn('familia remTick: ' + e.message); } try { await paisTick(); } catch (e) { c.logger && c.logger.warn && c.logger.warn('familia paisTick: ' + e.message); } rodando = false; }, 30000);

  // =====================================================================  TRADUTOR
  const IDIOMAS = { pt: 'portugais du Brésil', en: 'anglais', es: 'espagnol', fr: 'français', it: 'italien', de: 'allemand', ja: 'japonais', zh: 'chinois (simplifié)' };
  H('familia:traduzir', async ({ texto, de, para }) => {
    const t = String(texto || '').trim(); if (!t) throw new Error('Escreva ou cole o texto.'); if (t.length > 6000) throw new Error('Texto grande demais (máximo 6000 letras).');
    const alvo = IDIOMAS[para]; if (!alvo) throw new Error('Idioma de destino inválido.'); const origem = de && de !== 'auto' ? IDIOMAS[de] : null;
    const system = `Traduis fidèlement${origem ? ' du ' + origem : ''} vers ${alvo}. Réponds UNIQUEMENT avec la traduction, sans explications, sans guillemets et sans notes.`;
    const hist = [{ role: 'user', parts: [{ text: t }] }]; let ultimoErro = null;
    for (const id of ['groq', 'openrouter', 'omniroute']) {
      try { if (!(c.cloud && c.cloud.enabled(id)) || (c.cloud.coolLeft && c.cloud.coolLeft(id) > 0)) continue; const r = await c.cloud.chat(id, hist, { system, maxTokens: 1800 }); if (r && String(r).trim()) return { ok: true, texto: String(r).trim(), motor: id }; } catch (e) { ultimoErro = e; }
    }
    try { if (c.ollama) { const r = await c.ollama.chat(hist, { system }); if (r && String(r).trim()) return { ok: true, texto: String(r).trim(), motor: 'ollama' }; } } catch (e) { ultimoErro = ultimoErro || e; }
    return { ok: false, message: 'Pour traduire, j’ai besoin d’une IA : collez la clé gratuite de Groq dans Réglages → IA et clés.' + (ultimoErro ? ' (' + String(ultimoErro.message || ultimoErro).slice(0, 100) + ')' : '') };
  });
  H('familia:clipLer', () => ({ ok: true, texto: c.electron.clipboard.readText() || '' }));
  // c.speak não aceita idioma/voz: fala com a voz configurada do Assistant Lago (português)
  H('familia:falar', async ({ texto }) => { const t = String(texto || '').trim(); if (!t) throw new Error('Il n’y a rien à dire.'); c.speak(t); return { ok: true }; });
  // transcrição do que foi falado (a tela grava o microfone e manda um WAV); o Groq entende português
  H('familia:ouvir', async ({ wav, de }) => {
    if (!wav) throw new Error('Je n’ai reçu aucun audio.'); if (!(c.cloud && c.cloud.key('groq'))) throw new Error('Pour parler et traduire, collez la clé gratuite de Groq dans Réglages → IA et clés.');
    const txt = await c.cloud.transcribe(String(wav), 'Assistant Lago', 25000, /^(pt|en|es|fr|it|de|ja|zh)$/.test(String(de || '')) ? de : ''); return txt ? { ok: true, texto: txt } : { ok: false, message: 'Je n’ai rien compris. Parlez plus près du micro.' };
  });
};
