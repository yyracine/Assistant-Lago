'use strict';
// Assistant Lago 1.15 — Modo fácil: tela simples, detector de golpe, acessibilidade, guias do Windows, explicar documento e rotinas de 1 clique.
const fs = require('fs'); const os = require('os'); const path = require('path');
const P = require('../powershell');

// ---------- OCR nativo do Windows (Windows.Media.Ocr), gravado num .ps1 temporário
const OCR_PS = [
  "param([string]$Img)",
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = [Text.Encoding]::UTF8",
  "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
  "$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]",
  "$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]",
  "$null = [Windows.Storage.StorageFile, Windows.Foundation, ContentType = WindowsRuntime]",
  "$asTaskG = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]",
  "function Wait-Op($op, [Type]$t) { $task = $asTaskG.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }",
  "$eng = $null",
  "try { $lang = New-Object Windows.Globalization.Language 'fr-FR'; if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($lang)) { $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang) } } catch {}",
  "if (-not $eng) { $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }",
  "if (-not $eng) { Write-Output 'ERRO: o Windows não tem idioma de leitura (OCR) instalado.'; exit 2 }",
  "$file = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Img)) ([Windows.Storage.StorageFile])",
  "$stream = Wait-Op ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])",
  "$dec = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])",
  "$bmp = Wait-Op ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])",
  "$res = Wait-Op ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])",
  "$lines = @(); foreach ($l in $res.Lines) { $lines += $l.Text }",
  "Write-Output ($lines -join \"`n\")",
].join('\r\n');

async function ocrArquivo(img) {
  const f = path.join(os.tmpdir(), 'zeus_ocr.ps1'); fs.writeFileSync(f, '\ufeff' + OCR_PS, 'utf8');
  const r = await P.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f, '-Img', path.resolve(img)], { timeout: 60000 });
  const txt = String(r.stdout || '').replace(/\r/g, '').trim();
  if (/^ERRO:/.test(txt)) throw new Error(txt.replace(/^ERRO:\s*/, ''));
  if (r.code !== 0 && !txt) throw new Error('Não consegui ler o texto da imagem.' + (r.stderr ? ' ' + String(r.stderr).split('\n')[0] : ''));
  return txt;
}

// ---------- detector de golpe (regras locais)
const ENCURTADORES = /\b(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|ow\.ly|shorturl\.at|tiny\.cc|encurtador\.com\.br|l\.ead\.me|s\.id|v\.gd)\b/i;
const MARCAS = ['itau', 'bradesco', 'santander', 'caixa', 'nubank', 'inter', 'bancodobrasil', 'mercadolivre', 'mercadopago', 'magalu', 'magazineluiza', 'americanas', 'shopee', 'amazon', 'netflix', 'correios', 'sedex', 'receita', 'gov', 'detran', 'serasa', 'paypal', 'whatsapp', 'instagram', 'facebook', 'google', 'apple', 'microsoft', 'pix', 'sicredi', 'picpay', 'c6bank', 'btg', 'azul', 'latam', 'gol'];
const DOMINIOS_OFICIAIS = /(^|\.)(itau\.com\.br|bradesco\.com\.br|santander\.com\.br|caixa\.gov\.br|nubank\.com\.br|bancointer\.com\.br|bb\.com\.br|mercadolivre\.com\.br|mercadolivre\.com|mercadopago\.com\.br|magazineluiza\.com\.br|americanas\.com\.br|shopee\.com\.br|amazon\.com\.br|amazon\.com|netflix\.com|correios\.com\.br|gov\.br|serasa\.com\.br|paypal\.com|whatsapp\.com|instagram\.com|facebook\.com|google\.com|apple\.com|microsoft\.com|picpay\.com|sicredi\.com\.br|c6bank\.com\.br|btgpactual\.com|voeazul\.com\.br|latam\.com|voegol\.com\.br)$/i;
const REGRAS = [
  { re: /(urgente|[uú]ltimas? horas|[uú]ltimo aviso|[uú]ltimo dia|hoje [aà]s? \d|em at[eé] \d+ ?(h|horas|minutos)|imediatamente|agora mesmo|n[aã]o perca|expira|prazo (final|de \d+)|[uú]ltima chance)/i, pts: 2, txt: 'Tem pressa e ameaça de prazo. Golpista quer que você aja sem pensar.' },
  { re: /(sua conta (ser[aá]|foi|est[aá]|ficar[aá])|conta (bloqueada|suspensa|encerrada|cancelada)|cart[aã]o (bloqueado|cancelado)|acesso (bloqueado|suspenso)|bloquead[oa]|suspens[aãoe]|cancelamento)/i, pts: 2, txt: 'Diz que sua conta ou cartão será bloqueado. Bancos de verdade não avisam assim.' },
  { re: /(\bpix\b|chave pix|transfer[eê]ncia|fa[cç]a um (pix|dep[oó]sito)|dep[oó]sito|boleto)/i, pts: 2, txt: 'Fala de Pix, depósito ou boleto. Confira com a pessoa ou o banco por outro canal antes de pagar.' },
  { re: /(senha|c[oó]digo (de )?(verifica[cç][aã]o|seguran[cç]a|sms|acesso|confirma[cç][aã]o)|token|cvv|c[oó]digo que (chegou|enviamos|recebeu)|n[uú]mero do cart[aã]o|dados (do cart[aã]o|banc[aá]rios)|cpf e|confirm(e|ar) (seus )?dados|atualiz(e|ar) (seus )?dados|recadastr)/i, pts: 3, txt: 'Pede senha, código, cartão ou seus dados. Nunca passe isso para ninguém.' },
  { re: /(ganhou|parab[eé]ns!?.{0,30}(sortead|ganh|premi)|sorteio|pr[eê]mio|brinde gr[aá]tis|resgate (seu|o) pr[eê]mio|voc[eê] foi (sorteado|selecionado|escolhido)|dinheiro esquecido|valores a receber|liberad[oa] para saque|gr[aá]tis)/i, pts: 2, txt: 'Promete prêmio, sorteio ou dinheiro fácil. Se parece bom demais, costuma ser golpe.' },
  { re: /(oi m[aã]e|oi pai|meu n[uú]mero novo|mudei de n[uú]mero|troquei de (n[uú]mero|celular|chip)|este [eé] meu novo|salva (meu|o) (n[uú]mero|contato)|quebrou (meu )?celular|perdi (meu )?celular)/i, pts: 3, txt: 'Parece o golpe do "número novo" de parente. Ligue para o número antigo da pessoa antes de mandar dinheiro.' },
  { re: /(preciso (de )?(um )?(favor|dinheiro|emprestado|que (me )?(ajude|empreste|pague))|pode me (emprestar|ajudar com)|empresta.{0,15}(pix|dinheiro)|pagar (uma )?conta (pra|para) mim|conta (bloqueada|travada).{0,20}(pix|pagar))/i, pts: 2, txt: 'Alguém pedindo dinheiro por mensagem. Confirme por ligação de voz ou vídeo.' },
  { re: /(clique (aqui|no link|abaixo)|acesse (o link|agora|abaixo)|toque (aqui|no link)|baixe o (app|aplicativo)|instale (o )?(app|aplicativo|programa)|anydesk|teamviewer|acesso remoto|apk)/i, pts: 2, txt: 'Pede para clicar em link ou instalar programa. Isso é o jeito mais comum de roubar dados.' },
  { re: /(central de (seguran[cç]a|atendimento)|equipe de (seguran[cç]a|fraude)|departamento (de )?(fraude|seguran[cç]a)|falamos do (banco|seu banco)|aqui [eé] do (banco|setor)|compra (suspeita|n[aã]o reconhecida)|detectamos (uma )?(atividade|acesso|compra))/i, pts: 2, txt: 'Diz ser do banco ou da central de segurança. Desligue e ligue você mesmo para o número do cartão.' },
  { re: /(multa|d[ií]vida|negativad|inscrit[oa] no serasa|processo|intima[cç][aã]o|mandado|restitui[cç][aã]o|imposto de renda.{0,25}(libera|dispon[ií]vel|pendente)|encomenda (retida|parada|aguardando)|taxa (de )?(libera[cç][aã]o|desembara[cç]o|entrega)|pacote (retido|aguardando))/i, pts: 2, txt: 'Cobra multa, dívida ou taxa de encomenda. Confira só no site ou app oficial que você mesmo abrir.' },
  { re: /(investimento.{0,30}(garantid|sem risco|lucro|rendimento)|renda extra|ganhe? (r\$ ?)?\d+.{0,20}(por dia|por semana|em casa)|trabalhe em casa|dobre (seu )?dinheiro|lucro (garantido|r[aá]pido)|vaga (de )?(emprego )?(home ?office|remota).{0,30}(pix|taxa|pagar)|cripto.{0,30}(lucro|garant))/i, pts: 2, txt: 'Promete lucro garantido ou renda extra fácil. Quem promete isso quase sempre quer seu dinheiro.' },
];
function achaLinks(t) { return [...String(t).matchAll(/(?:https?:\/\/|www\.)[^\s<>"')]+|\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|xyz|top|click|site|online|shop|link|club|vip|app|co|me|cc|ru|cn|tk|ml|ga|cf|gq|br|ly|gl|is|ee|id|ad|at)(?:\.br)?(?:\/[^\s<>"')]*)?/gi)].map((m) => m[0].replace(/[.,;:!?]+$/, '')); }
function hostDe(u) { try { return new URL(/^https?:/i.test(u) ? u : 'http://' + u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } }
function analisaGolpe(texto) {
  const t = String(texto || '').trim(); if (!t) return { ok: false, message: 'Cole uma mensagem, e-mail ou link para eu olhar.' };
  const motivos = []; let pts = 0; const links = [...new Set(achaLinks(t))].slice(0, 12);
  for (const r of REGRAS) if (r.re.test(t)) { pts += r.pts; motivos.push(r.txt); }
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const l of links) {
    const host = hostDe(l); if (!host) continue; const hn = norm(host).replace(/[^a-z0-9.-]/g, '');
    if (ENCURTADORES.test(host)) { pts += 2; motivos.push(`O link "${l}" é encurtado: não dá para ver para onde ele leva.`); continue; }
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) { pts += 3; motivos.push(`O link "${l}" usa só números (IP) em vez de um nome de site.`); continue; }
    const semTraco = hn.replace(/-/g, '');
    const marca = MARCAS.find((m) => semTraco.includes(m));
    if (marca && !DOMINIOS_OFICIAIS.test(host)) { pts += 4; motivos.push(`O endereço "${host}" imita "${marca}", mas não é o site oficial.`); }
    else if (/(\.|-)(xyz|top|click|site|online|shop|link|club|vip|tk|ml|ga|cf|gq|cc|ru|cn)$/.test(host)) { pts += 2; motivos.push(`O endereço "${host}" termina com uma extensão muito usada em golpe.`); }
    else if ((host.match(/-/g) || []).length >= 3 || host.split('.').length >= 5) { pts += 1; motivos.push(`O endereço "${host}" é estranho e comprido.`); }
    if (/xn--/.test(host)) { pts += 3; motivos.push(`O endereço "${host}" usa letras disfarçadas (parecem normais, mas não são).`); }
  }
  if (/[A-ZÁÉÍÓÚ]{12,}/.test(t) || (t.match(/!{2,}/g) || []).length) { pts += 1; motivos.push('Muita letra maiúscula ou exclamação para chamar atenção.'); }
  if (/\b(prezado|caro) (cliente|usu[aá]rio|correntista)\b/i.test(t)) { pts += 1; motivos.push('Trata você por "cliente" em vez do seu nome.'); }
  if (/\b(voce|vc)\b.*\b(recebeu|tem)\b.*\b(mensagem|notifica)/i.test(norm(t)) && t.length < 25) pts += 0;
  const nivel = pts >= 5 ? 'golpe' : pts >= 2 ? 'atencao' : 'seguro';
  const titulos = { seguro: 'Parece seguro', atencao: 'Atenção: tem sinais de golpe', golpe: 'Provável golpe!' };
  const dicas = nivel === 'seguro'
    ? ['Não achei sinais comuns de golpe, mas isso não é garantia.', 'Se pedir dinheiro, senha ou código, desconfie mesmo assim.', 'Na dúvida, ligue para a empresa ou pessoa pelo número que você já tinha.']
    : ['Não clique em nenhum link e não baixe nada dessa mensagem.', 'Não passe senha, código, CPF ou dados do cartão.', 'Não faça Pix ou pagamento. Ligue para a pessoa ou empresa pelo número que você já tinha (nunca o da mensagem).', 'Para checar sua conta, abra você mesmo o aplicativo oficial ou digite o site na barra do navegador.', 'Se já clicou ou passou dados: troque a senha, ligue para o banco e peça para bloquear o cartão.', 'Apague a mensagem e bloqueie o número. Denuncie em denuncia.sp.gov.br ou na delegacia online.'];
  if (!motivos.length) motivos.push('Nenhum sinal clássico de golpe encontrado nas regras do Assistant Lago.');
  return { ok: true, nivel, titulo: titulos[nivel], pontos: pts, motivos, dicas, links };
}

// ---------- guias do Windows: só estes endereços podem ser abertos
const URIS_OK = new Set(['ms-settings:', 'ms-settings:network-wifi', 'ms-settings:network', 'ms-settings:bluetooth', 'ms-settings:printers', 'ms-settings:personalization-background', 'ms-settings:easeofaccess-display', 'ms-settings:easeofaccess', 'ms-settings:appsfeatures', 'ms-settings:sound', 'ms-settings:windowsupdate', 'ms-settings:storagesense', 'ms-settings:signinoptions', 'ms-settings:display', 'ms-settings:powersleep', 'ms-settings:defaultapps', 'ms-settings:privacy', 'ms-settings:about', 'ms-settings:startupapps', 'ms-settings:recovery', 'ms-settings:dateandtime', 'ms-settings:clipboard', 'ms-settings:camera', 'ms-settings:privacy-webcam', 'ms-settings:privacy-microphone', 'ms-settings:taskbar', 'ms-settings:mousetouchpad', 'ms-settings:typing', 'ms-settings:notifications', 'ms-settings:nightlight', 'ms-settings:batterysaver', 'ms-settings:network-airplanemode', 'ms-settings:easeofaccess-narrator', 'ms-settings:easeofaccess-magnifier', 'ms-settings:easeofaccess-highcontrast', 'ms-settings:easeofaccess-keyboard', 'ms-settings:easeofaccess-cursor', 'ms-settings:easeofaccess-mousepointer', 'ms-settings:easeofaccess-colorfilter', 'ms-settings:easeofaccess-audio', 'ms-settings:easeofaccess-visualeffects', 'ms-settings:easeofaccess-closedcaptioning', 'ms-settings:easeofaccess-speechrecognition', 'ms-settings:easeofaccess-eyecontrol', 'ms-settings:easeofaccess-textcursor', 'ms-settings:easeofaccess-mouse', 'ms-settings:easeofaccess-keyboard-filterkeys', 'ms-settings:easeofaccess-keyboard-stickykeys', 'ms-settings:easeofaccess-keyboard-togglekeys', 'ms-settings:easeofaccess-keyboard-onscreenkeyboard', 'ms-settings:easeofaccess-display-textsize']);
const URI_RE = /^ms-settings:[a-z0-9-]*$/i;
const SITES_OK = new Set(['https://web.whatsapp.com', 'https://www.youtube.com', 'https://www.google.com/search?q=previs%C3%A3o+do+tempo']);

const PEDIDO_DOC = 'Explique très simplement, pour une personne peu habituée, le document ci-dessous (texte lu par OCR, il peut contenir des erreurs). Réponds en points courts : 1) De quoi il s’agit ; 2) Montant (s’il y en a un) ; 3) Échéance ou délai (s’il y en a) ; 4) Ce que la personne doit faire maintenant ; 5) Un éventuel signal d’alerte (arnaque, facture bizarre). Si tu ne sais pas, dis que ce n’est pas clair. N’invente aucune donnée.\n\nTEXTE DU DOCUMENT :\n';
const SYS_GOLPE = 'Tu es un spécialiste des arnaques numériques (virements, WhatsApp, faux e-mails, faux organismes, faux conseillers bancaires, arnaque au « nouveau numéro », liens frauduleux). Analyse le texte que l’utilisateur envoie et réponds en français, simplement et brièvement (8 lignes maximum) : commence par « Verdict : sûr », « Verdict : attention » ou « Verdict : probable arnaque », puis les raisons et ce qu’il faut faire. Ne demande jamais de cliquer sur quoi que ce soit. N’invente aucun fait sur l’expéditeur.';

const ROTINAS = {
  bomdia: { name: 'Bom dia', phrases: ['bom dia zeus', 'comecar o dia', 'rotina bom dia'], steps: [{ say: 'Bom dia! Vou te contar como está o dia.' }, { tool: 'clima', args: { quando: 'agora' } }, { tool: 'resumo_do_dia' }, { tool: 'noticias', args: { assunto: 'brasil' } }] },
  estudar: { name: 'Hora de estudar', phrases: ['hora de estudar', 'modo estudo', 'vou estudar'], steps: [{ say: 'Hora de estudar! Foco por 25 minutos.' }, { tool: 'modo_foco', args: { acao: 'ligar', minutos: 25 } }, { tool: 'pomodoro', args: { acao: 'iniciar' } }, { tool: 'abrir_site', args: { url: 'https://www.youtube.com/results?search_query=m%C3%BAsica+para+estudar+lofi' } }] },
  jogo: { name: 'Modo jogo', phrases: ['modo jogo', 'vou jogar', 'hora de jogar'], steps: [{ say: 'Preparando o PC para jogar.' }, { tool: 'boost' }, { tool: 'modo_gamer', args: { ativar: true } }, { tool: 'volume', args: { acao: 'definir', valor: 60 } }] },
  boanoite: { name: 'Boa noite', phrases: ['boa noite zeus', 'rotina boa noite', 'ir dormir'], steps: [{ say: 'Boa noite! Vou baixar o volume, desligar o modo jogo e bloquear o computador.' }, { tool: 'modo_gamer', args: { ativar: false } }, { tool: 'modo_foco', args: { acao: 'desligar' } }, { tool: 'volume', args: { acao: 'definir', valor: 10 } }, { tool: 'energia', args: { acao: 'bloquear' } }] },
};

module.exports = function register(c) {
  const H = (ch, fn) => c.H('x:' + ch, async (a, e) => { try { const r = await fn(a || {}, e); return r === undefined ? { ok: true } : r; } catch (err) { return { ok: false, message: String((err && err.message) || err) }; } });
  const { clipboard, shell, desktopCapturer, screen } = c.electron;
  const X = () => (c.settings.get().x || {}); const F = () => X().facil || {};
  const salvaF = (patch) => { c.settings.set({ x: { ...X(), facil: { ...F(), ...patch } } }); return F(); };
  const aviso = (t) => { try { c.toast(t); } catch {} };

  H('facil:get', () => ({ ok: true, facil: { contatos: [], letraGrande: false, altoContraste: false, lerCopia: false, ...F() }, ia: !!(c.ask) }));
  H('facil:set', ({ patch }) => { const p = {}; for (const k of ['letraGrande', 'altoContraste', 'lerCopia']) if (patch && patch[k] !== undefined) p[k] = !!patch[k]; const f = salvaF(p); if (p.lerCopia !== undefined) vigiaCopia(); return { ok: true, facil: f }; });
  H('facil:contatos', ({ contatos }) => {
    const lista = (Array.isArray(contatos) ? contatos : []).map((x) => ({ nome: String(x.nome || '').trim().slice(0, 40), numero: String(x.numero || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '') })).filter((x) => x.nome && /^\d{10,11}$/.test(x.numero)).slice(0, 30);
    salvaF({ contatos: lista }); return { ok: true, contatos: lista };
  });
  H('facil:abrir', async ({ uri, site, contato }) => {
    if (uri) { const u = String(uri).trim(); if (!(URI_RE.test(u) && URIS_OK.has(u.toLowerCase()))) return { ok: false, message: 'Esse atalho não é permitido.' }; await shell.openExternal(u); return { ok: true }; }
    if (site) { const u = String(site); if (!SITES_OK.has(u)) return { ok: false, message: 'Esse site não está na lista.' }; await shell.openExternal(u); return { ok: true }; }
    if (contato) { const n = String(contato).replace(/\D/g, ''); if (!/^\d{10,11}$/.test(n)) return { ok: false, message: 'Número inválido. Use DDD + número.' }; await shell.openExternal('https://wa.me/55' + n); return { ok: true }; }
    return { ok: false, message: 'Nada para abrir.' };
  });
  H('facil:golpe', ({ texto }) => analisaGolpe(texto));
  H('facil:golpeIA', async ({ texto }) => {
    const t = String(texto || '').trim().slice(0, 4000); if (!t) return { ok: false, message: 'Cole o texto primeiro.' };
    if (!c.ask) return { ok: false, message: 'Nenhuma IA disponível. Cole uma chave grátis do Groq em Ajustes.' };
    const txt = await c.ask('Mensagem para analisar:\n"""\n' + t + '\n"""', { system: SYS_GOLPE }); return { ok: true, texto: txt };
  });

  // ---------- ler em voz alta
  const falar = (t) => { try { return c.speak(String(t).slice(0, 3000)); } catch { return null; } };
  H('facil:falar', ({ texto }) => { if (!String(texto || '').trim()) return { ok: false, message: 'Sem texto para ler.' }; falar(texto); return { ok: true }; });
  H('facil:lerCopia', () => { const t = clipboard.readText(); if (!t.trim()) return { ok: false, message: 'Não tem texto copiado. Selecione um texto e aperte Ctrl+C.' }; falar(t); return { ok: true, texto: t }; });
  let timerCopia = null, ultimaCopia = null;
  function vigiaCopia() {
    if (timerCopia) { clearInterval(timerCopia); timerCopia = null; }
    if (!F().lerCopia) return;
    try { ultimaCopia = clipboard.readText(); } catch { ultimaCopia = ''; }
    timerCopia = setInterval(() => { try { const t = clipboard.readText(); if (t && t !== ultimaCopia) { ultimaCopia = t; if (t.trim().length >= 2) falar(t); } else ultimaCopia = t; } catch {} }, 1200);
    if (timerCopia.unref) timerCopia.unref();
  }
  vigiaCopia();

  H('facil:lerTela', async () => {
    const d = screen.getPrimaryDisplay();
    const w = Math.min(3840, Math.round(d.size.width * d.scaleFactor)), hh = Math.min(2160, Math.round(d.size.height * d.scaleFactor));
    const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w, height: hh } });
    const s = src.find((x) => x.display_id === String(d.id)) || src[0]; if (!s) return { ok: false, message: 'Não consegui capturar a tela.' };
    const f = path.join(os.tmpdir(), 'zeus_lertela_' + Date.now() + '.png'); fs.writeFileSync(f, s.thumbnail.toPNG());
    try { const txt = await ocrArquivo(f); if (!txt) return { ok: false, message: 'Não achei texto na tela.' }; falar(txt); return { ok: true, texto: txt }; }
    finally { try { fs.unlinkSync(f); } catch {} }
  });

  // ---------- explicar documento
  H('facil:documento', async ({ path: p }) => {
    if (typeof p !== 'string' || !path.isAbsolute(p) || !fs.existsSync(p)) return { ok: false, message: 'Arquivo não encontrado.' };
    const ext = path.extname(p).toLowerCase();
    if (ext === '.pdf') return { ok: false, message: 'Por enquanto leio só fotos e imagens (JPG, PNG, BMP, WEBP). Se for PDF, tire um print da página e escolha o print.' };
    if (!['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.gif', '.tif', '.tiff'].includes(ext)) return { ok: false, message: 'Escolha uma foto ou imagem do documento.' };
    if (fs.statSync(p).size > 40 * 1048576) return { ok: false, message: 'A imagem é grande demais.' };
    const txt = await ocrArquivo(p); if (!txt || txt.length < 8) return { ok: false, message: 'Não consegui ler texto nessa imagem. Tente uma foto mais nítida, bem de frente e com boa luz.' };
    let explicacao = '';
    try { explicacao = await c.ask(PEDIDO_DOC + txt.slice(0, 6000), { system: 'Tu expliques des documents (factures, avis, courriers, ordonnances) en français simple et court.' }); }
    catch (e) { return { ok: true, texto: txt, explicacao: '', message: String(e.message || e) }; }
    return { ok: true, texto: txt, explicacao };
  });

  // ---------- rotinas
  H('facil:rotinas', () => { const ja = new Set((c.settings.get().customCommands || []).map((r) => r.name)); return { ok: true, rotinas: Object.entries(ROTINAS).map(([id, r]) => ({ id, name: r.name, phrases: r.phrases, steps: r.steps, adicionada: ja.has(r.name) })) }; });
  H('facil:rotina', ({ id }) => {
    const r = ROTINAS[id]; if (!r) return { ok: false, message: 'Rotina desconhecida.' };
    const atual = c.settings.get().customCommands || []; const novo = { name: r.name, phrases: [...r.phrases], steps: JSON.parse(JSON.stringify(r.steps)) };
    c.settings.set({ customCommands: [...atual.filter((x) => x.name !== r.name), novo] });
    return { ok: true, message: `Rotina "${r.name}" adicionada. Fale: "${r.phrases[0]}".` };
  });
  aviso; // reservado
};
module.exports.analisaGolpe = analisaGolpe; module.exports.ocrArquivo = ocrArquivo;
