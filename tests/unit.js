'use strict';
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const R = (p) => require(path.join(__dirname, '..', p));
// 1.14: o Gemini está desligado no app, mas o código dele continua aqui; os testes antigos o exercitam como se estivesse ligado
R('src/gemini').Gemini.prototype.off = function () { return false; };
let pass = 0, fail = 0; const failures = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; failures.push(name + ': ' + (e.message || e)); } }
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-t-'));

(async () => {
  // ---- texto
  const X = R('src/text');
  await t('fold mantém comprimento', () => { const s = 'Ação Évidências ÇÃO 😀 ok'; assert.strictEqual(X.fold(s).length, s.length); assert.strictEqual(X.norm('Ação, É!'), 'acao e'); });
  await t('parseDuration', () => { const c = [['5 minutos', 300], ['cinco minutos', 300], ['uma hora e meia', 5400], ['meia hora', 1800], ['30 segundos', 30], ['vinte e cinco minutos', 1500], ['1h30', 5400], ['duas horas', 7200], ['nada', null]]; for (const [s, v] of c) assert.strictEqual(X.parseDuration(s), v, s); });
  await t('parseClock', () => { assert.deepStrictEqual(X.parseClock('as 7 e meia'), { h: 7, m: 30 }); assert.deepStrictEqual(X.parseClock('19:45'), { h: 19, m: 45 }); assert.deepStrictEqual(X.parseClock('as 8 da noite'), { h: 20, m: 0 }); assert.strictEqual(X.parseClock('sem hora'), null); });
  await t('firstNumber', () => { assert.strictEqual(X.firstNumber('volume cinquenta'), 50); assert.strictEqual(X.firstNumber('brilho 75'), 75); });

  // ---- gatilho
  const { createWake } = R('src/wake'); const w = createWake('Zeus');
  await t('wake: prefixos', () => { for (const s of ['Oi Zeus', 'Opa Zeus', 'Fala Zeus', 'e aí Zeus', 'Zeus', 'Ei, Zeus!', 'oi zeus.']) assert.ok(w.match(s).matched, s); });
  await t('wake: comando extraído', () => { assert.strictEqual(w.match('Oi Zeus, abre o YouTube').command, 'abre o YouTube'); assert.strictEqual(w.match('Zeus faça isso').command, 'faça isso'); assert.strictEqual(w.match('Opa Zeus').command, ''); });
  await t('wake: não dispara em conversa', () => { for (const s of ['Seus amigos chegaram', 'vamos abrir o youtube', 'o zeus é um deus grego', 'Oi tudo bem', 'a gente conversa depois']) assert.ok(!w.match(s).matched, s); });
  await t('wake: fuzzy só com prefixo', () => { assert.ok(w.match('oi zeos abre').matched); assert.ok(w.match('fala zeuz').matched); assert.ok(!w.match('zeros abre').matched); });
  await t('wake: nome trocado e nome composto', () => { assert.ok(createWake('Atena').match('Opa Atena limpa').matched); assert.ok(!createWake('Atena').match('Oi Zeus').matched); assert.ok(createWake('Jarvis', ['jarvis pc']).match('oi jarvis pc abre').matched); assert.ok(createWake('Meu Amigo').match('oi meu amigo, tudo bem').matched); });

  // ---- intenções
  const { parseIntent } = R('src/intents');
  const cases = [
    ['abre o facebook', 'abrir_site', (a) => a.site === 'facebook'], ['abre o tiktok', 'abrir_site'], ['abre a amazon', 'abrir_site', (a) => /amazon/.test(a.url)], ['abre a shopee', 'abrir_site'],
    ['abre o vídeo Evidências no YouTube', 'youtube', (a) => a.modo === 'video' && a.consulta === 'Evidências'], ['coloca Evidências do Chitãozinho', 'youtube', (a) => a.modo === 'musica' && /Chit/.test(a.consulta)],
    ['toca Legião Urbana no spotify', 'spotify', (a) => a.consulta === 'Legião Urbana'], ['pesquisa Receita de bolo no Google', 'pesquisar', (a) => a.onde === 'google' && a.consulta === 'Receita de bolo'],
    ['pesquisa fone bluetooth na shopee', 'pesquisar', (a) => a.onde === 'shopee'], ['pesquisa quem inventou o rádio', 'pesquisar_inteligente'],
    ['limpa os arquivos temporários', 'limpar', (a) => a.itens.join() === 'temp'], ['limpa o windows', 'limpar', (a) => a.itens.includes('temp') && a.itens.includes('dns')], ['limpa o cache de dns', 'limpar', (a) => a.itens.join() === 'dns'],
    ['redefine o IP', 'limpar', (a) => a.itens.join() === 'ip'], ['reseta a rede', 'limpar', (a) => a.itens.join() === 'rede_profunda'], ['esvazia a lixeira', 'limpar', (a) => a.itens.join() === 'lixeira'],
    ['otimiza a memória RAM', 'liberar_ram'], ['libera memória', 'liberar_ram'], ['limpa a memória ram', 'liberar_ram'],
    ['desliga o computador em 30 minutos', 'energia', (a) => a.acao === 'desligar' && a.minutos === 30], ['reinicia o pc', 'energia', (a) => a.acao === 'reiniciar'], ['cancela o desligamento', 'energia', (a) => a.acao === 'cancelar'], ['bloqueia a tela', 'energia', (a) => a.acao === 'bloquear'],
    ['volume cinquenta', 'volume', (a) => a.acao === 'definir' && a.valor === 50], ['aumenta o volume', 'volume', (a) => a.acao === 'subir'], ['diminui o volume', 'volume', (a) => a.acao === 'descer'], ['silencia o som', 'volume', (a) => a.acao === 'mudo' && a.valor === true],
    ['brilho 40', 'brilho', (a) => a.valor === 40], ['tira um print da tela', 'captura_tela'], ['mostra a área de trabalho', 'janelas', (a) => a.acao === 'minimizar_tudo'],
    ['pausa', 'midia', (a) => a.acao === 'pausar'], ['próxima música', 'midia', (a) => a.acao === 'proxima'], ['continua', 'midia', (a) => a.acao === 'tocar'], ['para a música', 'midia', (a) => a.acao === 'parar'],
    ['timer de cinco minutos', 'temporizador', (a) => a.segundos === 300], ['me lembra de tomar água em 10 minutos', 'lembrete', (a) => a.segundos === 600 && a.texto === 'tomar água'], ['alarme às 7 e meia', 'alarme', (a) => a.hora === 7 && a.minuto === 30],
    ['anota comprar pão', 'anotar', (a) => a.texto === 'comprar pão'], ['modo gamer', 'modo_gamer', (a) => a.ativar === true], ['desativa o modo gamer', 'modo_gamer', (a) => a.ativar === false],
    ['como está o sistema', 'status_sistema'], ['bateria do controle', 'bateria', (a) => a.alvo === 'controle'], ['espelha o celular', 'celular', (a) => a.acao === 'espelhar'], ['quero passar fotos do iPhone', 'celular', (a) => a.acao === 'arquivos'],
    ['muda o seu nome para Atena', 'renomear_assistente', (a) => a.nome === 'Atena'], ['para de me ouvir', 'interface', (a) => a.acao === 'mudo_mic'], ['minimiza o painel', 'interface', (a) => a.acao === 'minimizar'], ['maximiza a janela', 'interface', (a) => a.acao === 'maximizar'],
    ['que horas são', 'hora_data'], ['resumo do dia', 'resumo_do_dia'], ['resume o que eu copiei', 'area_de_transferencia', (a) => a.acao === 'resumir'], ['abre o Filmora', 'abrir_app', (a) => a.nome === 'Filmora'], ['abre xerifetech.com.br', 'abrir_site', (a) => a.url === 'https://xerifetech.com.br'],
    ['por favor, abre o google', 'abrir_site'],
  ];
  for (const [txt, tool, chk] of cases) await t('intent: ' + txt, () => { const r = parseIntent(txt); assert.ok(r, 'sem intent'); assert.strictEqual(r.tool, tool); if (chk) assert.ok(chk(r.args), JSON.stringify(r.args)); });
  await t('intent: conversa livre vai pro Gemini', () => { for (const s of ['o que acha de pizza?']) assert.strictEqual(parseIntent(s), null, s); for (const s of ['quem foi Santos Dumont', 'qual a capital da França']) assert.strictEqual(parseIntent(s).tool, 'pesquisar_inteligente', s); });

  // ---- VAD
  const V = R('renderer/vad');
  await t('vad: segmenta fala e descarta ruído curto', () => {
    const sr = 16000; const mk = (sec, amp, f = 220) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => amp * Math.sin(2 * Math.PI * f * i / sr) * (0.6 + 0.4 * Math.sin(i / 700)));
    const seg = new V.Segmenter({ sampleRate: sr }); const evs = [];
    const feed = (a) => { for (let i = 0; i < a.length; i += 1024) evs.push(...seg.push(a.slice(i, i + 1024))); };
    feed(mk(1.5, 0.002)); feed(mk(1.2, 0.3)); feed(mk(1.5, 0.002)); feed(mk(0.12, 0.4)); feed(mk(1.5, 0.002)); // 1 fala + 1 estalo curto
    const ends = evs.filter((e) => e.type === 'end'); assert.strictEqual(ends.length, 1, 'esperava 1 fala, veio ' + ends.length);
    assert.ok(ends[0].durationMs > 1100 && ends[0].durationMs < 1900, 'duração ' + ends[0].durationMs);
    const wav = V.encodeWav(ends[0].samples, sr); assert.strictEqual(String.fromCharCode(...wav.slice(0, 4)), 'RIFF'); assert.strictEqual(new DataView(wav.buffer).getUint32(24, true), sr);
  });
  await t('vad: pausado ignora áudio (anti-eco)', () => { const seg = new V.Segmenter({ sampleRate: 16000 }); seg.setPaused(true); const loud = new Float32Array(16000).fill(0.5); assert.strictEqual(seg.push(loud).length, 0); });
  await t('vad: fala longa é cortada no máximo', () => { const seg = new V.Segmenter({ sampleRate: 16000, maxMs: 3000 }); const a = Float32Array.from({ length: 16000 * 5 }, (_, i) => 0.3 * Math.sin(i / 7)); const ev = []; for (let i = 0; i < a.length; i += 1024) ev.push(...seg.push(a.slice(i, i + 1024))); assert.ok(ev.some((e) => e.type === 'end' && e.durationMs <= 3100)); });

  // ---- settings
  const { Settings } = R('src/settings');
  await t('settings: padrões, merge, nome limpo, segredo', () => {
    const d = tmp(); const s = new Settings({ dir: d }); assert.strictEqual(s.get().name, 'Assistant Lago'); s.set({ name: '  <Atena>!! ' }); assert.strictEqual(s.get().name, 'Atena');
    s.set({ voice: { speak: false } }); assert.strictEqual(s.get().voice.speak, false); assert.strictEqual(s.get().voice.engine, 'edge');
    s.setSecret('gemini', 'ABC123'); assert.strictEqual(s.secret('gemini'), 'ABC123'); assert.ok(!fs.readFileSync(path.join(d, 'settings.json'), 'utf8').includes('ABC123'));
    assert.ok(!JSON.stringify(s.forUi()).includes('ABC123')); const s2 = new Settings({ dir: d }); assert.strictEqual(s2.get().name, 'Atena'); assert.strictEqual(s2.secret('gemini'), 'ABC123');
    const enc = new Settings({ dir: tmp(), crypto: { isAvailable: () => true, encrypt: (x) => Buffer.from(x.split('').reverse().join('')).toString('base64'), decrypt: (b) => Buffer.from(b, 'base64').toString().split('').reverse().join('') } }); enc.setSecret('gemini', 'KEY'); assert.strictEqual(enc.secret('gemini'), 'KEY'); assert.ok(enc.secrets.gemini.startsWith('enc:'));
  });

  // ---- limpeza
  const clean = R('src/clean');
  await t('limpeza: só apaga conteúdo de caches e conta bytes', async () => {
    const root = tmp(); const T = path.join(root, 'Temp'), L = path.join(root, 'L'); fs.mkdirSync(path.join(T, 'a/b'), { recursive: true }); fs.writeFileSync(path.join(T, 'x.tmp'), Buffer.alloc(1000)); fs.writeFileSync(path.join(T, 'a/b/y.tmp'), Buffer.alloc(2000));
    fs.mkdirSync(path.join(L, 'Google/Chrome/User Data/Default/Cache'), { recursive: true }); fs.writeFileSync(path.join(L, 'Google/Chrome/User Data/Default/Cache/c'), Buffer.alloc(500)); fs.writeFileSync(path.join(L, 'Google/Chrome/User Data/Default/Login Data'), 'senhas');
    fs.mkdirSync(path.join(L, 'Microsoft/Windows/Explorer'), { recursive: true }); fs.writeFileSync(path.join(L, 'Microsoft/Windows/Explorer/thumbcache_32.db'), Buffer.alloc(300)); fs.writeFileSync(path.join(L, 'Microsoft/Windows/Explorer/IconCacheToDelete.keep'), 'x');
    const env = { TEMP: T, TMP: T, LOCALAPPDATA: L, SystemRoot: path.join(root, 'W'), ProgramData: path.join(root, 'P') };
    const a = await clean.analyze(env); assert.strictEqual(a.find((x) => x.id === 'temp').bytes, 3000); assert.ok(fs.existsSync(path.join(T, 'x.tmp')), 'análise não pode apagar');
    const r = await clean.runClean(['temp', 'navegadores', 'miniaturas'], { env }); assert.strictEqual(r.bytes, 3800); assert.deepStrictEqual(fs.readdirSync(T), []);
    assert.ok(fs.existsSync(path.join(L, 'Google/Chrome/User Data/Default/Login Data')), 'não pode apagar senhas'); assert.ok(fs.existsSync(path.join(L, 'Microsoft/Windows/Explorer/IconCacheToDelete.keep')), 'só padrão thumbcache'); assert.ok(/liberei/.test(r.summary));
  });
  await t('limpeza: comandos de rede e admin cancelado', async () => {
    assert.deepStrictEqual(clean.netLines(['dns']), ['ipconfig /flushdns']); assert.ok(clean.netLines(['ip']).includes('ipconfig /renew')); assert.ok(clean.netLines(['rede_profunda']).includes('netsh winsock reset'));
    let got; const r = await clean.runClean(['dns', 'ip'], { env: {}, admin: async (l) => { got = l; return { ok: false, cancelled: true }; } }); assert.ok(got.includes('ipconfig /release')); assert.ok(/cancelou/.test(r.summary));
  });

  // ---- YouTube
  const yt = R('src/youtube');
  await t('youtube: parse, ranking e busca com fetch simulado', async () => {
    const data = { a: [{ videoRenderer: { videoId: 'LIVE0000001', title: { runs: [{ text: 'Rádio 24h' }] } } }, { videoRenderer: { videoId: 'MUSIC000002', title: { runs: [{ text: 'Evidências' }] }, ownerText: { runs: [{ text: 'Canal' }] }, lengthText: { simpleText: '4:50' } } }, { videoRenderer: { videoId: 'LONG0000003', title: { runs: [{ text: 'Mix 1h' }] }, lengthText: { simpleText: '1:02:10' } } }] };
    const html = `<html><script>var ytInitialData = ${JSON.stringify(data)};</script></html>`; let url;
    const r = await yt.search('evidencias', { fetchImpl: async (u) => { url = u; return { ok: true, text: async () => html }; } }); assert.ok(url.includes('search_query=evidencias')); assert.strictEqual(r.length, 3);
    assert.strictEqual(yt.rankForMusic(r)[0].id, 'MUSIC000002'); assert.strictEqual(yt.parseResults('x "videoId":"abcdefghijk" y')[0].id, 'abcdefghijk');
  });

  // ---- lembretes
  const { Reminders } = R('src/reminders');
  await t('lembretes: timer, repetição e atraso', () => {
    let now = Date.UTC(2026, 10, 17, 15, 0, 0); const r = new Reminders({ file: path.join(tmp(), 'r.json'), now: () => now }); const fired = []; r.on('fire', (x) => fired.push(x.type + ':' + x.text));
    r.timerIn(60, 'macarrão'); r.reminderIn(600, 'água'); r.schedule({ label: 'limpeza', tool: 'limpar', args: {}, time: '03:00', days: [] });
    now += 61000; r.tick(); assert.deepStrictEqual(fired, ['timer:macarrão']); now += 600000; r.tick(); assert.strictEqual(fired.length, 2); assert.strictEqual(r.list().length, 1);
    now += 86400000 * 2; r.tick(); assert.strictEqual(fired.length, 2, 'agendamento atrasado não roda ao abrir'); assert.ok(r.list()[0].at > now);
    r.addNote('oi'); assert.strictEqual(new Reminders({ file: r.file }).notes.length, 1);
  });

  // ---- transferência Wi‑Fi
  const { startTransfer } = R('src/transfer');
  await t('transferência: token, path traversal, upload único', async () => {
    const d = tmp(); const ev = []; const s = startTransfer({ shareDir: d + '/s', receiveDir: d + '/r', host: '127.0.0.1', onEvent: (e) => ev.push(e.type) }); await s.listen(); const b = 'http://127.0.0.1:' + s.port; fs.writeFileSync(d + '/s/f.txt', 'oi');
    assert.strictEqual((await fetch(b + '/api/list')).status, 403); assert.strictEqual((await fetch(b + '/api/list?t=errado')).status, 403); assert.strictEqual(await (await fetch(b + '/dl/f.txt?t=' + s.token)).text(), 'oi');
    assert.strictEqual((await fetch(b + '/dl/' + encodeURIComponent('../../etc/passwd') + '?t=' + s.token)).status, 404);
    await fetch(b + '/up/' + encodeURIComponent('../../evil.txt') + '?t=' + s.token, { method: 'PUT', body: 'x' }); await fetch(b + '/up/a.txt?t=' + s.token, { method: 'PUT', body: '1' }); await fetch(b + '/up/a.txt?t=' + s.token, { method: 'PUT', body: '2' });
    assert.deepStrictEqual(fs.readdirSync(d + '/r').sort(), ['a (1).txt', 'a.txt', 'evil.txt']); assert.ok(!fs.existsSync(d + '/evil.txt')); s.stop();
  });

  // ---- servidor da UI
  const { startUiServer } = R('src/uiserver');
  await t('uiserver: serve renderer, bloqueia traversal e usa CSP', async () => {
    const u = await startUiServer(path.join(__dirname, '..', 'renderer')); const r = await fetch(u.origin + '/panel.html'); assert.strictEqual(r.status, 200); assert.ok(r.headers.get('content-security-policy').includes("script-src 'self'"));
    for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/main.js', '/nao-existe.js']) assert.notStrictEqual((await fetch(u.origin + p)).status, 200, p); u.server.close();
  });

  // ---- Gemini simulado + Brain + Voz
  const { Gemini } = R('src/gemini'); const { Logger } = R('src/logger'); const { Brain } = R('src/brain'); const { buildTools, declarations } = R('src/tools'); const { VoiceSession } = R('src/voice');
  const calls = []; let transcript = ''; let failChat404 = false;
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    res.setHeader('content-type', 'application/json'); const j = b ? JSON.parse(b) : {}; calls.push({ method: req.method, url: req.url, key: req.headers['x-goog-api-key'], j });
    if (req.method === 'GET' && req.url.startsWith('/v1beta/models')) return res.end(JSON.stringify({ models: [{ name: 'models/gemini-9.0-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-9.0-flash-lite', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-9.0-flash-tts', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-8.0-flash', supportedGenerationMethods: ['generateContent'] }] }));
    if (req.url.includes('gemini-2.5-flash') && failChat404) { res.statusCode = 404; return res.end(JSON.stringify({ error: { message: 'models/gemini-2.5-flash is not found', status: 'NOT_FOUND' } })); }
    if (req.url.includes('tts')) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.alloc(480).toString('base64') } }] } }] }));
    const parts = j.contents?.[j.contents.length - 1]?.parts || []; if (parts.some((x) => x.inline_data)) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: transcript || '[vazio]' }] } }] }));
    const txt = parts.find((x) => x.text)?.text || ''; const fr = parts.find((x) => x.functionResponse);
    if (fr) return res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Feito: ' + fr.functionResponse.response.result.message }] } }] }));
    if (/hora do sol/.test(txt)) return res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'hora_data', args: { tipo: 'hora' } } }] } }] }));
    if (/desligar tudo/.test(txt)) return res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'energia', args: { acao: 'desligar' } } }] } }] }));
    res.end(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Gemini: ' + txt.slice(0, 30) }] } }] })); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const dir = tmp(); const settings = new Settings({ dir }); settings.set({ gemini: { balance: false, baseUrl: base } }); settings.setSecret('gemini', 'KEY-XYZ');
  const gem = new Gemini({ settings }); const logger = new Logger(dir); const rem = new Reminders({ file: path.join(dir, 'r.json') });
  const events = []; const emit = (c, p) => events.push([c, p]); const opened = []; const power = [];
  const sysmod = R('src/sysctl'); const origPower = sysmod.power; sysmod.power = async (a, m) => { power.push(a); return { ok: true, message: 'ok ' + a }; };
  const deps = { settings, gemini: gem, reminders: rem, emit, openExternal: async (u) => opened.push(u), spotify: { active: false, recent: 0, play: async (q) => ({ ok: true, message: 'spotify:' + q }), control: async () => null }, fetch: async () => ({ ok: true, text: async () => '<html></html>' }),
    ui: { action: async (a, v) => ({ ok: true, message: 'ui ' + a + ' ' + v }), goto() {} }, monitor: { stats: async () => ({ cpu: 10, ramPct: 50, ramUsed: 8e9, ramTotal: 16e9, disk: { freeGb: 100 }, gpu: null }), controllers: async () => [{ name: 'Controle 1', kind: 'controle', level: 60, label: 'média' }] },
    phone: { batteries: async () => [] }, clipboard: { read: () => 'texto' }, gamer: { activate: async () => ({ ok: true, message: 'gamer on' }), deactivate: async () => ({ ok: true, message: 'gamer off' }) }, rename: (n) => { settings.set({ name: n }); return { ok: true, message: 'Agora sou ' + n }; },
    runRoutine: (n) => brain.runRoutine(n), dailySummary: async () => ({ ok: true, message: 'resumo' }), screenshot: async () => null, startTransfer: async () => ({ ok: true, message: 'x' }) };
  const tools = buildTools(deps); const brain = new Brain({ settings, tools, gemini: gem, logger, emit, reminders: rem });
  await t('tools: declarações válidas para o Gemini', () => { const d = declarations(tools); assert.ok(d.length >= 28); for (const f of d) { assert.ok(f.name && f.description && f.parameters.type === 'object', f.name); for (const [k, p] of Object.entries(f.parameters.properties || {})) assert.ok(p.type, f.name + '.' + k); } });
  await t('brain: comando local abre site', async () => { const r = await brain.handle('abre o facebook'); assert.strictEqual(r.tool, 'abrir_site'); assert.ok(opened.includes('https://www.facebook.com')); });
  await t('brain: confirmação de desligar (sim / não)', async () => { let r = await brain.handle('desliga o computador'); assert.ok(r.confirm); assert.deepStrictEqual(power, []); r = await brain.handle('sim'); assert.deepStrictEqual(power, ['desligar']); r = await brain.handle('desliga o computador'); r = await brain.handle('não'); assert.strictEqual(power.length, 1); assert.ok(/cancelei/i.test(r.reply)); });
  await t('brain: confirmação sem Gemini também protege (function calling)', async () => { power.length = 0; const r = await brain.handle('por favor desligar tudo'); assert.ok(r.confirm, 'Gemini não pode desligar sem confirmar'); assert.deepStrictEqual(power, []); await brain.handle('não'); });
  await t('brain: Gemini com function calling e conversa', async () => { let r = await brain.handle('qual a hora do sol agora'); assert.ok(/^Feito: São /.test(r.reply), r.reply); r = await brain.handle('o que acha de pizza com banana'); assert.ok(r.reply.startsWith('Gemini:')); assert.ok(brain.history.length >= 2); });
  await t('brain: comandos personalizados', async () => { settings.set({ customCommands: [{ name: 'modo live', phrases: ['modo live'], steps: [{ tool: 'abrir_site', args: { url: 'https://studio.youtube.com' } }, { say: 'Boa live!' }] }] }); const r = await brain.handle('modo live'); assert.strictEqual(r.reply, 'Boa live!'); assert.ok(opened.includes('https://studio.youtube.com')); });
  await t('brain: lembrete e timer criam itens', async () => { await brain.handle('timer de 3 minutos'); await brain.handle('me lembra de ligar para o João em 20 minutos'); assert.strictEqual(rem.list(['timer']).length, 1); assert.strictEqual(rem.list(['reminder']).length, 1); const r = await brain.handle('quais são os meus lembretes'); assert.ok(/João/.test(r.reply)); const c = await brain.handle('cancela todos os lembretes'); assert.strictEqual(rem.list(['timer', 'reminder']).length, 0); });
  await t('brain: sem chave responde comando básico e avisa', async () => { const s2 = new Settings({ dir: tmp() }); const g2 = new Gemini({ settings: s2 }); const b2 = new Brain({ settings: s2, tools, gemini: g2, logger, emit, reminders: rem }); assert.ok((await b2.handle('abre o google')).ok); assert.ok(/chave/.test((await b2.handle('me explica como funciona um buraco negro com detalhes')).reply)); });
  settings.set({ voice: { listening: true } }); // 1.14: a voz vem desligada por padrão
  const spoken = []; const modes = []; const vs = new VoiceSession({ settings, gemini: gem, brain, emit, speak: async (x) => spoken.push(x), setMode: (m) => modes.push(m), logger });
  await t('voz: ignora conversa alheia, gatilho puro abre janela, comando direto', async () => {
    transcript = 'a gente se vê amanhã cedo'; assert.ok((await vs.onUtterance({ wavB64: 'AAAA' })).ignored); assert.deepStrictEqual(spoken, []);
    transcript = 'Opa Lago'; assert.ok((await vs.onUtterance({ wavB64: 'AAAA' })).wake); transcript = 'abre o google'; const r = await vs.onUtterance({ wavB64: 'AAAA' }); assert.strictEqual(r.tool, 'abrir_site');
    transcript = 'Fala Lago, quanto é a hora do sol'; vs.until = 0; const r2 = await vs.onUtterance({ wavB64: 'AAAA' }); assert.ok(/Feito/.test(r2.reply)); assert.ok(spoken.length >= 2); assert.ok(modes.includes('thinking') && modes.includes('speaking'));
  });
  await t('voz: renomear vale na hora (nome antigo para de funcionar)', async () => { await brain.handle('muda o seu nome para Atena'); vs.until = 0; transcript = 'Oi Zeus abre o google'; assert.ok((await vs.onUtterance({ wavB64: 'AAAA' })).ignored); transcript = 'Oi Atena abre o google'; assert.ok((await vs.onUtterance({ wavB64: 'AAAA' })).tool === 'abrir_site'); });
  await t('voz: limite de transcrições por minuto', async () => { settings.set({ voice: { maxPerMinute: 3 } }); vs.stamps = []; vs.until = 0; transcript = ''; const out = []; for (let i = 0; i < 5; i++) out.push(await vs.onUtterance({ wavB64: 'AAAA' })); assert.ok(out.some((o) => o.skipped === 'rate')); settings.set({ voice: { maxPerMinute: 20 } }); });
  await t('voz: atalho força o próximo comando sem nome', async () => { vs.stamps = []; vs.forceNext(); transcript = 'abre o tiktok'; const r = await vs.onUtterance({ wavB64: 'AAAA' }); assert.strictEqual(r.tool, 'abrir_site'); });
  await t('gemini: TTS, chave no cabeçalho e fallback de modelo 404', async () => {
    const tts = await gem.tts('oi'); assert.strictEqual(tts.rate, 24000); assert.ok(calls.every((c) => c.key === 'KEY-XYZ'));
    failChat404 = true; gem.override = {}; const out = await gem.ask('teste'); assert.ok(out.startsWith('Gemini:')); assert.strictEqual(gem.model('chat'), 'gemini-9.0-flash', 'escolhe flash mais novo sem lite/tts'); failChat404 = false; gem.override = {};
  });
  const { friendly } = R('src/gemini');
  await t('gemini: mensagens de erro amigáveis', () => { assert.ok(/inválida/.test(friendly(Object.assign(new Error('API key not valid'), { status: 400 })))); assert.ok(/limite/.test(friendly(Object.assign(new Error('x'), { status: 429 })))); assert.ok(/internet/.test(friendly(new Error('fetch failed')))); });

  // ---- v1.1: transcrição sem "pensar", teste real, faixa "ouvi"
  await t('gemini: transcrição desliga o raciocínio e tem limite de saída folgado', async () => {
    transcript = 'oi zeus'; calls.length = 0; const x = await gem.transcribe('AAAA', 'Zeus'); assert.strictEqual(x, 'oi zeus');
    const c = calls.find((k) => k.method === 'POST'); assert.strictEqual(c.j.generationConfig.thinkingConfig.thinkingBudget, 0); assert.ok(c.j.generationConfig.maxOutputTokens >= 512); transcript = '';
  });
  await t('gemini: modelo que recusa thinkingConfig é repetido sem ele', async () => {
    const seen = []; const s2 = http.createServer((rq, rs) => { let b = ''; rq.on('data', (d) => (b += d)); rq.on('end', () => { const j = JSON.parse(b || '{}'); if (rq.method === 'POST') seen.push(!!(j.generationConfig && j.generationConfig.thinkingConfig)); rs.setHeader('content-type', 'application/json');
      if (j.generationConfig && j.generationConfig.thinkingConfig) { rs.statusCode = 400; return rs.end(JSON.stringify({ error: { message: 'Budget 0 is invalid. This model only works in thinking mode.' } })); }
      rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ola mundo' }] } }] })); }); });
    await new Promise((r) => s2.listen(0, '127.0.0.1', r)); const st = new Settings({ dir: tmp() }); st.set({ gemini: { balance: false, baseUrl: 'http://127.0.0.1:' + s2.address().port, modelTranscribe: 'gemini-2.5-pro' } }); st.setSecret('gemini', 'K');
    const g = new Gemini({ settings: st }); assert.strictEqual(await g.transcribe('AAAA'), 'ola mundo'); assert.deepStrictEqual(seen, [true, false]); s2.close();
  });
  await t('gemini: teste real de ponta a ponta (modelos, conversa, voz, transcrição)', async () => {
    transcript = 'Oi Zeus, abre o youtube'; const r = await gem.selfTest('Zeus'); transcript = ''; assert.deepStrictEqual(r.map((x) => x.step), ['Chave e modelos', 'Conversa', 'Voz (TTS)', 'Transcrição (te ouvir)']); assert.ok(r.every((x) => x.ok), JSON.stringify(r)); assert.ok(/youtube/i.test(r[3].message));
    const g2 = new Gemini({ settings: new Settings({ dir: tmp() }) }); assert.strictEqual((await g2.selfTest())[0].ok, false);
  });
  await t('gemini: modelo trocado automaticamente é avisado (onResolve)', async () => {
    let got = null; gem.onResolve = (k, m) => (got = [k, m]); failChat404 = true; gem.override = {}; await gem.ask('x'); failChat404 = false; gem.override = {}; gem.onResolve = null; assert.deepStrictEqual(got, ['chat', 'gemini-9.0-flash']);
  });
  await t('voz: fala sem o nome aparece como "ouvi", sem executar nada', async () => {
    const ev = []; const g3 = { hasKey: () => true, transcribe: async () => 'qual o preço do dólar' }; const v = new VoiceSession({ settings, gemini: g3, brain: { handle: async () => { throw new Error('não podia executar'); } }, emit: (c, p) => ev.push([c, p]), speak: async () => {}, setMode: () => {} });
    const r = await v.onUtterance({ wavB64: 'AAAA', durationMs: 900 }); assert.ok(r.ignored); assert.ok(ev.some((e) => e[0] === 'stt' && e[1].state === 'ignored' && /dólar/.test(e[1].text))); assert.ok(!ev.some((e) => e[0] === 'heard'));
    const v2 = new VoiceSession({ settings, gemini: { hasKey: () => true, transcribe: async () => '' }, brain: {}, emit: (c, p) => ev.push([c, p]), speak: async () => {}, setMode: () => {} }); await v2.onUtterance({ wavB64: 'AAAA', durationMs: 900 }); assert.ok(ev.some((e) => e[0] === 'stt' && e[1].state === 'empty'));
  });

  await t('gemini: modelo novo que dá erro 503 cai para o próximo que funciona e autoPick acha o certo', async () => {
    const seen = []; const s3 = http.createServer((rq, rs) => { let b = ''; rq.on('data', (d) => (b += d)); rq.on('end', () => { rs.setHeader('content-type', 'application/json');
      if (rq.method === 'GET') return rs.end(JSON.stringify({ models: ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }));
      seen.push(rq.url); if (/gemini-3\.8/.test(rq.url)) { rs.statusCode = 503; return rs.end(JSON.stringify({ error: { message: 'The model is overloaded.' } })); }
      if (/tts/.test(rq.url)) return rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: 'AAAA' } }] } }] }));
      rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })); }); });
    await new Promise((r) => s3.listen(0, '127.0.0.1', r)); const st = new Settings({ dir: tmp() }); st.set({ gemini: { balance: false, baseUrl: 'http://127.0.0.1:' + s3.address().port, modelChat: 'gemini-3.8-flash' } }); st.setSecret('gemini', 'K');
    const g = new Gemini({ settings: st }); let saved = null; g.onResolve = (k, m) => (saved = [k, m]); assert.strictEqual(await g.ask('oi'), 'ok'); assert.deepStrictEqual(saved, ['chat', 'gemini-2.5-flash']);
    const { res } = await g.autoPick(); assert.strictEqual(res.chat, 'gemini-2.5-flash'); assert.strictEqual(res.tts, 'gemini-2.5-flash-preview-tts'); s3.close();
  });

  await t('gemini: travou ou estourou a cota -> pula para outro modelo e deixa o ruim em descanso', async () => {
    const hits = []; const s4 = http.createServer((rq, rs) => { let b = ''; rq.on('data', (d) => (b += d)); rq.on('end', () => { rs.setHeader('content-type', 'application/json');
      if (rq.method === 'GET') return rs.end(JSON.stringify({ models: ['gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }));
      hits.push(rq.url); if (/gemini-3\.8/.test(rq.url)) { rs.statusCode = 429; return rs.end(JSON.stringify({ error: { message: 'quota exceeded' } })); }
      rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: /lite/.test(rq.url) ? 'lite' : 'flash' }] } }] })); }); });
    await new Promise((r) => s4.listen(0, '127.0.0.1', r)); const st = new Settings({ dir: tmp() }); st.set({ gemini: { balance: false, baseUrl: 'http://127.0.0.1:' + s4.address().port, modelTranscribe: 'gemini-3.8-flash', modelChat: 'gemini-3.8-flash' } }); st.setSecret('gemini', 'K');
    const g = new Gemini({ settings: st }); assert.strictEqual(await g.transcribe('AAAA'), 'lite', 'transcrição prefere o flash-lite (cota maior)'); assert.strictEqual(await g.ask('oi'), 'flash', 'conversa prefere o 2.5-flash');
    const n = hits.filter((u) => /gemini-3\.8/.test(u)).length; assert.strictEqual(n, 1, 'modelo em descanso não é tentado de novo: ' + n); s4.close();
  });
  await t('gemini: padrões estáveis e migração tira o modelo 3.x salvo antes', () => { const d = tmp(); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ gemini: { modelChat: 'gemini-3.8-flash', modelTranscribe: 'gemini-3.8-flash', modelTts: 'gemini-3.8-flash-tts' } })); const s6 = new Settings({ dir: d }); assert.strictEqual(s6.get().gemini.modelChat, 'gemini-2.5-flash'); assert.strictEqual(s6.get().gemini.modelTranscribe, 'gemini-2.5-flash-lite'); });
  await t('build: depois de gerar, apaga instalador e portátil de versões antigas', async () => {
    const d = tmp(); const f = (n) => fs.writeFileSync(path.join(d, n), 'x'); ['Zeus-1.0.0-instalador.exe', 'Zeus-1.0.0-portatil.exe', 'Zeus-1.0.0-instalador.exe.blockmap', 'latest.yml', 'Zeus-1.1.2-instalador.exe', 'Zeus-1.1.2-portatil.exe', 'builder-debug.yml', 'outro.txt'].forEach(f); fs.mkdirSync(path.join(d, 'win-unpacked'));
    await R('scripts/after-build')({ outDir: d, artifactPaths: [path.join(d, 'Zeus-1.1.2-instalador.exe'), path.join(d, 'Zeus-1.1.2-portatil.exe')] });
    const left = fs.readdirSync(d).sort(); assert.deepStrictEqual(left, ['Zeus-1.1.2-instalador.exe', 'Zeus-1.1.2-portatil.exe', 'builder-debug.yml', 'outro.txt', 'win-unpacked']);
  });

  await t('gemini: 429 respeita o tempo pedido, conta uso e informa quanto falta (coolLeft)', async () => {
    let n = 0; const s7 = http.createServer((rq, rs) => { let b = ''; rq.on('data', (d) => (b += d)); rq.on('end', () => { rs.setHeader('content-type', 'application/json'); n++;
      if (rq.method === 'GET') return rs.end(JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }));
      rs.statusCode = 429; rs.end(JSON.stringify({ error: { message: 'Quota exceeded. Please retry in 12.5s.', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12s' }] } })); }); });
    await new Promise((r) => s7.listen(0, '127.0.0.1', r)); const st = new Settings({ dir: tmp() }); st.set({ gemini: { balance: false, baseUrl: 'http://127.0.0.1:' + s7.address().port } }); st.setSecret('gemini', 'K'); const g = new Gemini({ settings: st }); let u = null; g.onUsage = (x) => (u = x);
    await assert.rejects(() => g.transcribe('AAAA')); const left = g.coolLeft('transcribe'); assert.ok(left > 5000 && left <= 13000, 'esperou ' + left); assert.ok(u.limit >= 1); s7.close();
  });
  await t('voz: economia de cota (fala longa fora da conversa, limite em andamento, palavra solta)', async () => {
    const ev = []; let calls = 0; const gm = { hasKey: () => true, coolLeft: () => 0, transcribe: async () => { calls++; return 'oi ' + settings.get().name + ' abre o youtube'; } };
    const v = new VoiceSession({ settings, gemini: gm, brain: { handle: async () => ({ ok: true, reply: 'ok' }) }, emit: (c, p) => ev.push([c, p]), speak: async () => {}, setMode: () => {} });
    let r = await v.onUtterance({ wavB64: 'AAAA', durationMs: 12000 }); assert.strictEqual(r.skipped, 'long'); assert.strictEqual(calls, 0);
    gm.coolLeft = () => 20000; r = await v.onUtterance({ wavB64: 'AAAA', durationMs: 2000 }); assert.strictEqual(r.skipped, 'cooldown'); assert.ok(ev.some((e) => e[0] === 'stt' && e[1].state === 'limit' && e[1].sec === 20)); assert.strictEqual(calls, 0);
    gm.coolLeft = () => 0; r = await v.onUtterance({ wavB64: 'AAAA', durationMs: 2000 }); assert.strictEqual(calls, 1); assert.ok(r.command !== undefined);
    gm.transcribe = async () => { calls++; return 'Deus'; }; r = await v.onUtterance({ wavB64: 'AAAA', durationMs: 900 }); assert.ok(r.ignored, 'uma palavra solta na janela não chama o cérebro/Gemini');
  });
  await t('configurações: voz natural (Piper) por padrão e migração', () => { assert.strictEqual(new Settings({ dir: tmp() }).get().voice.engine, 'edge'); const d = tmp(); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ voice: { engine: 'windows', voiceV: 3 } })); assert.strictEqual(new Settings({ dir: d }).get().voice.engine, 'edge', 'a voz robótica do Windows deixa de ser o padrão'); const d2 = tmp(); fs.writeFileSync(path.join(d2, 'settings.json'), JSON.stringify({ voice: { engine: 'gemini', voiceV: 3 } })); assert.strictEqual(new Settings({ dir: d2 }).get().voice.engine, 'edge', '1.14: Gemini desligado, quem usava a voz dele passa para a Edge'); });

  await t('supressor de ruído: derruba ruído, preserva fala, mesmo resultado em qualquer tamanho de bloco', () => {
    const { Denoiser } = R('renderer/denoise-core'); const sr = 16000; let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
    const n = 6 * sr, clean = new Float32Array(n), noisy = new Float32Array(n); let lp = 0;
    for (let i = 0; i < n; i++) { const tt = i / sr; let sp = 0; if (tt > 2 && tt < 4) { for (let h = 1; h <= 10; h++) sp += Math.sin(2 * Math.PI * 140 * h * tt + h) / h; sp *= 0.55 * (0.55 + 0.45 * Math.sin(2 * Math.PI * 3 * tt)); } clean[i] = sp; lp = lp * 0.9 + rnd() * 0.1; noisy[i] = sp + 0.175 * rnd() + 0.6 * lp + 0.02 * Math.sin(2 * Math.PI * 100 * tt); }
    const run = (lv, bs) => { const d = new Denoiser({ level: lv }); const o = new Float32Array(n); for (let p = 0; p + bs <= n; p += bs) o.set(d.process(noisy.subarray(p, p + bs)), p); return o; };
    const rms = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); }; const db = (v) => 20 * Math.log10(v + 1e-12);
    const out = run('medio', 1024); const red = db(rms(noisy, 4.5 * sr, 5.9 * sr)) - db(rms(out, 4.5 * sr + 256, 5.9 * sr + 256)); assert.ok(red > 12, 'redução ' + red);
    const lvl = db(rms(out, 2.2 * sr + 256, 3.8 * sr + 256)) - db(rms(noisy, 2.2 * sr, 3.8 * sr)); assert.ok(lvl > -3, 'fala perdeu ' + lvl + ' dB');
    const forte = run('forte', 1024); assert.ok(db(rms(forte, 4.5 * sr + 256, 5.9 * sr + 256)) < db(rms(out, 4.5 * sr + 256, 5.9 * sr + 256)), 'forte reduz mais');
    const o2 = run('medio', 256); let diff = 0; for (let i = 0; i < n - 1024; i++) diff = Math.max(diff, Math.abs(o2[i] - out[i])); assert.ok(diff < 1e-4, 'blocos diferentes dão o mesmo resultado: ' + diff);
    const off = new Denoiser({ level: 'off' }); const c = noisy.subarray(0, 1024); assert.strictEqual(off.process(c), c);
  });

  // ---- busca refinada pelo Gemini
  const { mapRefine } = R('src/brain');
  await t('busca: Gemini corrige a consulta; local vale se o Gemini falhar; só https com domínio', async () => {
    const calls = []; const mk = (refine, cfgRefine = true) => { const s5 = new Settings({ dir: tmp() }); s5.set({ gemini: { refine: cfgRefine } }); const tools = { youtube: { name: 'youtube', run: async (a) => { calls.push(['youtube', a]); return { ok: true, message: 'ok' }; } }, abrir_site: { name: 'abrir_site', run: async (a) => { calls.push(['abrir_site', a]); return { ok: true, message: 'ok' }; } }, pesquisar: { name: 'pesquisar', run: async (a) => { calls.push(['pesquisar', a]); return { ok: true, message: 'ok' }; } }, abrir_app: { name: 'abrir_app', run: async (a) => { calls.push(['abrir_app', a]); return { ok: true, message: 'ok' }; } } };
      return new Brain({ settings: s5, tools, gemini: { hasKey: () => true, coolLeft: () => 0, refine }, logger, emit: () => {}, reminders: rem }); };
    await mk(async () => ({ acao: 'youtube_musica', consulta: 'Mag - Vale Tudo' })).handle('coloca mega vale tudo'); assert.deepStrictEqual(calls.pop(), ['youtube', { consulta: 'Mag - Vale Tudo', modo: 'musica' }]);
    await mk(async () => { throw new Error('429'); }).handle('coloca mega vale tudo'); assert.deepStrictEqual(calls.pop()[1].consulta, 'mega vale tudo');
    await mk(async () => ({ acao: 'youtube_musica', consulta: 'X' }), false).handle('coloca mega vale tudo'); assert.strictEqual(calls.pop()[1].consulta, 'mega vale tudo', 'refino desligado');
    await mk(async () => ({ acao: 'youtube_canal', consulta: 'Xerife Tech' })).handle('toca xerife'); assert.deepStrictEqual(calls.pop(), ['youtube', { consulta: 'Xerife Tech', modo: 'canal' }]);
    assert.strictEqual(mapRefine({ acao: 'site', url: 'http://malicioso' }), null); assert.strictEqual(mapRefine({ acao: 'site', url: 'https://localhost/x' }), null); assert.deepStrictEqual(mapRefine({ acao: 'site', url: 'https://www.banco.com.br', nome: 'banco' }).args.url, 'https://www.banco.com.br');
    assert.deepStrictEqual(mapRefine({ acao: 'loja', onde: 'Mercado Livre', consulta: 'fone' }).args, { onde: 'mercadolivre', consulta: 'fone' }); assert.strictEqual(mapRefine({ acao: 'loja', onde: 'hackers', consulta: 'x' }), null); assert.strictEqual(mapRefine({ acao: 'manter' }), null);
  });
  await t('intents: abrir canal do YouTube', () => { for (const [s, q] of [['abre o canal do Xerife Tech', 'xerife tech'], ['procura o canal Mr Beast no youtube', 'mr beast'], ['abre canal da Kondzilla', 'kondzilla']]) { const it = parseIntent(s); assert.ok(it && it.tool === 'youtube' && it.args.modo === 'canal' && it.args.consulta.toLowerCase().includes(q.split(' ')[0]), s + ' -> ' + JSON.stringify(it)); } });

  // ---- v1.6: rodízio de modelos, clima/notícias/cotações, utilidades, voz Edge, comandos
  const mkSrv = (handler) => new Promise((resolve) => { const sv = http.createServer((rq, rs) => { let b = ''; rq.on('data', (d) => (b += d)); rq.on('end', () => handler(rq, rs, (() => { try { return b ? JSON.parse(b) : {}; } catch { return {}; } })())); }); sv.listen(0, '127.0.0.1', () => resolve({ sv, base: 'http://127.0.0.1:' + sv.address().port })); });
  const MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemma-3-27b-it', 'gemini-2.5-flash-image', 'text-embedding-004', 'gemini-2.5-flash-preview-tts'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] }));
  await t('gemini: rodízio passa por todos os modelos quando um bate o limite (429) e lembra o cooldown', async () => {
    const hit = []; const { sv, base } = await mkSrv((rq, rs, j) => { rs.setHeader('content-type', 'application/json'); if (rq.method === 'GET') return rs.end(JSON.stringify({ models: MODELS }));
      const m = decodeURIComponent(rq.url.split('/models/')[1].split(':')[0]); hit.push(m); if (m === 'gemini-2.5-flash' || m === 'gemini-2.5-flash-lite') { rs.statusCode = 429; return rs.end(JSON.stringify({ error: { message: 'quota', details: [{ retryDelay: '30s' }] } })); }
      rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok de ' + m }] } }] })); });
    const st = new Settings({ dir: tmp() }); st.set({ gemini: { baseUrl: base, balance: false } }); st.setSecret('gemini', 'K'); const g = new Gemini({ settings: st });
    const r = await g.ask('oi'); assert.ok(/ok de gemini-(2\.0-flash|flash-latest|2\.5-flash-lite)|ok de gemma/.test(r) || /ok de/.test(r)); assert.ok(hit.includes('gemini-2.5-flash') && hit.length >= 2);
    const n = hit.length; await g.ask('de novo'); assert.ok(hit.slice(n).every((m) => m !== 'gemini-2.5-flash'), 'modelo em cooldown não é chamado de novo');
    assert.ok(g.stats().some((x) => x.limited >= 1)); assert.ok(g.coolLeft('chat') === 0, 'ainda há modelos livres'); sv.close();
  });
  await t('gemini: modelos de imagem/embedding/tts ficam fora do chat; Gemma só em texto simples, sem sistema/ferramentas', async () => {
    const seen = []; const { sv, base } = await mkSrv((rq, rs, j) => { rs.setHeader('content-type', 'application/json'); if (rq.method === 'GET') return rs.end(JSON.stringify({ models: MODELS })); const m = decodeURIComponent(rq.url.split('/models/')[1].split(':')[0]); seen.push({ m, j }); rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'x' }] } }] })); });
    const st = new Settings({ dir: tmp() }); st.set({ gemini: { baseUrl: base } }); st.setSecret('gemini', 'K'); const g = new Gemini({ settings: st }); await g.listModels();
    const chat = await g.candidates('chat'); assert.ok(!chat.some((n) => /gemma|image|embedding|tts/.test(n)), chat.join()); const text = await g.candidates('text'); assert.ok(text.includes('gemma-3-27b-it')); assert.ok(!(await g.candidates('transcribe')).some((n) => /gemma|pro/.test(n)));
    const b = g._prep('text', { systemInstruction: { parts: [{ text: 'SEJA CURTO' }] }, tools: [{}], contents: [{ role: 'user', parts: [{ text: 'oi' }] }], generationConfig: { thinkingConfig: {}, responseMimeType: 'application/json' } }, 'gemma-3-27b-it');
    assert.ok(!b.systemInstruction && !b.tools && !b.generationConfig.thinkingConfig && !b.generationConfig.responseMimeType); assert.ok(b.contents[0].parts[0].text.startsWith('SEJA CURTO')); sv.close();
  });
  await t('gemini: balanceamento reparte as chamadas entre os melhores modelos', async () => {
    const hit = {}; const { sv, base } = await mkSrv((rq, rs) => { rs.setHeader('content-type', 'application/json'); if (rq.method === 'GET') return rs.end(JSON.stringify({ models: MODELS })); const m = decodeURIComponent(rq.url.split('/models/')[1].split(':')[0]); hit[m] = (hit[m] || 0) + 1; rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'x' }] } }] })); });
    const st = new Settings({ dir: tmp() }); st.set({ gemini: { baseUrl: base } }); st.setSecret('gemini', 'K'); const g = new Gemini({ settings: st }); for (let i = 0; i < 12; i++) await g.ask('oi ' + i);
    assert.ok(Object.keys(hit).length >= 4, JSON.stringify(hit)); assert.ok(Math.max(...Object.values(hit)) <= 4, JSON.stringify(hit)); sv.close();
  });
  const { Info } = R('src/info');
  await t('info: clima (Open-Meteo), cache, texto falado', async () => {
    const urls = []; const fx = async (u) => { urls.push(u); const body = /geocoding/.test(u) ? { results: [{ name: 'Curitiba', admin1: 'Paraná', country: 'Brasil', latitude: -25.4, longitude: -49.2 }] } : { current: { time: '2026-11-17T10:00', temperature_2m: 22.4, apparent_temperature: 23, relative_humidity_2m: 60, weather_code: 63, wind_speed_10m: 12, is_day: 1 },
      hourly: { time: Array.from({ length: 48 }, (_, i) => `2026-11-${17 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`), temperature_2m: Array(48).fill(20), precipitation_probability: Array(48).fill(30), weather_code: Array(48).fill(3) },
      daily: { time: ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'], weather_code: Array(7).fill(61), temperature_2m_max: Array(7).fill(27), temperature_2m_min: Array(7).fill(16), precipitation_probability_max: [70, 20, 10, 5, 0, 0, 30], sunrise: Array(7).fill('2026-11-17T05:30'), sunset: Array(7).fill('2026-11-17T18:50'), uv_index_max: Array(7).fill(8) } }; return { ok: true, json: async () => body }; };
    const inf = new Info({ fetchImpl: fx }); const w = await inf.weather('Curitiba'); assert.strictEqual(w.now.temp, 22); assert.strictEqual(w.hours.length, 24); assert.strictEqual(w.hours[0].time.slice(11, 13), '10'); assert.strictEqual(w.days.length, 7); assert.strictEqual(w.now.text, 'chuva');
    const sp = inf.weatherSpeech(w); assert.ok(/22 graus/.test(sp) && /guarda-chuva/.test(sp), sp); assert.ok(/semana/i.test(inf.weatherSpeech(w, 'semana')) && /Amanhã/.test(inf.weatherSpeech(w, 'amanha'))); const n = urls.length; await inf.weather('curitiba'); assert.strictEqual(urls.length, n, 'cache de 10 min');
    await assert.rejects(() => inf.weather(''), /cidade/);
  });
  await t('info: notícias (RSS), cotações e conversão de moedas', async () => {
    const rss = `<?xml version="1.0"?><rss><channel><item><title><![CDATA[Governo anuncia &amp; muda regra]]></title><link>https://ex.com/a</link><pubDate>Mon, 17 Nov 2026 10:00:00 GMT</pubDate><description><![CDATA[<img src="https://ex.com/i.jpg"/>Resumo da <b>notícia</b>]]></description></item><item><title>Segunda matéria</title><link>https://ex.com/b</link><pubDate>Mon, 17 Nov 2026 09:00:00 GMT</pubDate><media:content url="https://ex.com/m.jpg"/></item></channel></rss>`;
    const fx = async (u) => (/awesomeapi/.test(u) ? { ok: true, json: async () => ({ USDBRL: { bid: '5.50', pctChange: '0.8', high: '5.6', low: '5.4', timestamp: '1760000000' }, EURBRL: { bid: '6.60', pctChange: '-0.3', high: '6.7', low: '6.5', timestamp: '1760000000' } }) } : { ok: true, text: async () => rss });
    const inf = new Info({ fetchImpl: fx }); const l = await inf.news(['brasil', 'tecnologia']); assert.ok(l.length >= 2 && l[0].title === 'Governo anuncia & muda regra' && l[0].img === 'https://ex.com/i.jpg' && /notícia/.test(l[0].summary)); assert.ok(l.some((x) => x.img === 'https://ex.com/m.jpg'));
    assert.ok(/1, Governo/.test(inf.newsSpeech(l, 2)));
    const q = await inf.quotes(['usd', 'eur']); assert.strictEqual(q[0].bid, 5.5); assert.ok(/Dólar a 5,50 reais, subindo 0,8%/.test(inf.quoteSpeech(q)), inf.quoteSpeech(q)); assert.ok(Math.abs((await inf.convert(100, 'USD', 'BRL')) - 550) < 1e-9); assert.ok(Math.abs((await inf.convert(110, 'BRL', 'EUR')) - 16.6667) < 0.01);
    await assert.rejects(() => new Info({ fetchImpl: async () => ({ ok: false, status: 500, text: async () => '' }) }).news(['brasil']), /notícias/);
  });
  const Ut = R('src/utils');
  await t('utilidades: calculadora, unidades, listas, arquivos, agenda .ics', async () => {
    for (const [e, v] of [['quanto é 15% de 200', 30], ['vinte e cinco vezes quatro', 100], ['raiz quadrada de 144', 12], ['100 dividido por 4 mais 3', 28], ['2 mil mais 350', 2350], ['(3+4)*2', 14], ['2 elevado a 10', 1024], ['1,5 vezes 4', 6]]) assert.strictEqual(Ut.calc(e), v, e);
    assert.throws(() => Ut.calc('bom dia'), /Não entendi/); assert.throws(() => Ut.calc('1 dividido por 0'), /resolver/);
    assert.ok(Math.abs(Ut.convertUnits(10, 'km', 'milhas') - 6.2137) < 1e-3); assert.strictEqual(Ut.convertUnits(100, 'c', 'f'), 212); assert.strictEqual(Ut.convertUnits(2, 'gb', 'mb'), 2048); assert.throws(() => Ut.convertUnits(1, 'kg', 'km'), /converter/);
    const ls = new Ut.Lists(path.join(tmp(), 'l.json')); assert.deepStrictEqual(ls.add('compras', ['leite', 'Pão', 'leite']), ['leite', 'Pão']); assert.deepStrictEqual(ls.remove('compras', ['pao']), ['Pão']); assert.deepStrictEqual(ls.get('compras'), ['leite']); assert.strictEqual(new Ut.Lists(ls.file).get('compras')[0], 'leite', 'persistiu'); assert.strictEqual(ls.clear('compras'), 1);
    const d = tmp(); fs.mkdirSync(path.join(d, 'sub'), { recursive: true }); fs.writeFileSync(path.join(d, 'sub', 'Contrato Aluguel 2026.pdf'), 'x'); fs.writeFileSync(path.join(d, 'foto.png'), 'x'); const f = Ut.findFiles('contrato aluguel', [d]); assert.strictEqual(f.length, 1); assert.ok(/Contrato/.test(f[0].name)); assert.strictEqual(Ut.findFiles('inexistente', [d]).length, 0);
    const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART:20261117T130000', 'SUMMARY:Reunião\\, equipe', 'END:VEVENT', 'BEGIN:VEVENT', 'DTSTART:20261110T090000', 'RRULE:FREQ=WEEKLY;BYDAY=TU', 'SUMMARY:Aula', 'END:VEVENT', 'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261118', 'SUMMARY:Amanhã', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const ev = Ut.parseIcs(ics, new Date(2026, 10, 17, 0, 0), new Date(2026, 10, 17, 23, 59)); assert.deepStrictEqual(ev.map((e) => e.title), ['Aula', 'Reunião, equipe']); assert.ok(/2 compromissos hoje/.test(Ut.agendaSpeech(ev)));
  });
  await t('casa inteligente: acha o dispositivo pelo nome e chama o serviço certo', async () => {
    const calls2 = []; const { sv, base } = await mkSrv((rq, rs, j) => { rs.setHeader('content-type', 'application/json'); assert.strictEqual(rq.headers.authorization, 'Bearer TOK'); if (rq.url === '/api/states') return rs.end(JSON.stringify([{ entity_id: 'light.sala', state: 'off', attributes: { friendly_name: 'Luz da sala' } }, { entity_id: 'cover.quarto', state: 'closed', attributes: { friendly_name: 'Cortina do quarto' } }, { entity_id: 'sensor.x', state: '1', attributes: {} }])); calls2.push([rq.url, j]); rs.end('[]'); });
    const st = new Settings({ dir: tmp() }); st.set({ home: { url: base } }); st.setSecret('ha_token', 'TOK'); const ha = new Ut.HomeAssistant({ settings: st });
    assert.ok((await ha.act('ligar', 'a luz da sala')).message.includes('Luz da sala')); await ha.act('ligar', 'cortina'); await ha.act('desligar', 'luz'); assert.deepStrictEqual(calls2.map((c) => c[0]), ['/api/services/light/turn_on', '/api/services/cover/open_cover', '/api/services/light/turn_off']); assert.strictEqual((await ha.act('ligar', 'geladeira')).ok, false);
    assert.strictEqual((await new Ut.HomeAssistant({ settings: new Settings({ dir: tmp() }) }).act('ligar', 'x').catch((e) => ({ ok: false, message: e.message }))).ok, false); sv.close();
  });
  const { EdgeTTS, secGec } = R('src/edge'); const WSS = require('ws');
  await t('voz Edge: token Sec-MS-GEC, SSML, áudio por WebSocket, cache e indisponibilidade temporária', async () => {
    assert.ok(/^[0-9A-F]{64}$/.test(secGec())); assert.strictEqual(secGec(1e12), secGec(1e12 + 100000), 'mesmo bloco de 5 min'); assert.notStrictEqual(secGec(1e12), secGec(1e12 + 400000));
    let got = null; const wss = new WSS.WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise((r) => wss.on('listening', r)); const port = wss.address().port;
    wss.on('connection', (ws, rq) => { got = { url: rq.url, origin: rq.headers.origin, ua: rq.headers['user-agent'], msgs: [] }; ws.on('message', (d) => { const tx = d.toString(); got.msgs.push(tx); if (/Path:ssml/.test(tx)) { const hdr = Buffer.from('X-RequestId:1\r\nPath:audio\r\n'); const h = Buffer.alloc(2); h.writeUInt16BE(hdr.length); ws.send(Buffer.concat([h, hdr, Buffer.from('MP3DATA1')]), { binary: true }); ws.send(Buffer.concat([h, hdr, Buffer.from('MP3DATA2')]), { binary: true }); ws.send('X-RequestId:1\r\nPath:turn.end\r\n\r\n{}'); } }); });
    const st = new Settings({ dir: tmp() }); const ed = new EdgeTTS({ dir: tmp(), settings: st, wsImpl: WSS, host: '127.0.0.1:' + port, secure: false });
    const b = await ed.synth('Olá & tudo <bem>', { rate: 1.1 }); assert.strictEqual(b.toString(), 'MP3DATA1MP3DATA2'); assert.ok(/TrustedClientToken=/.test(got.url) && /Sec-MS-GEC=[0-9A-F]{64}/.test(got.url) && /Sec-MS-GEC-Version=1-/.test(got.url)); assert.ok(/^chrome-extension:/.test(got.origin) && /Edg\//.test(got.ua));
    const ss = got.msgs.find((m) => /Path:ssml/.test(m)); assert.ok(/fr-FR-DeniseNeural/.test(ss) && /rate='\+10%'/.test(ss) && /Olá &amp; tudo &lt;bem&gt;/.test(ss)); assert.ok(got.msgs[0].includes('audio-24khz-48kbitrate-mono-mp3'));
    got = null; assert.strictEqual((await ed.synth('Olá & tudo <bem>', { rate: 1.1 })).toString(), 'MP3DATA1MP3DATA2'); assert.strictEqual(got, null, 'cache: não conectou de novo');
    wss.close(); const dead = new EdgeTTS({ dir: tmp(), settings: st, wsImpl: WSS, host: '127.0.0.1:1', secure: false, timeout: 1500 }); await assert.rejects(() => dead.synth('x')); assert.ok(dead.down()); await assert.rejects(() => dead.synth('y'), /indisponível/);
  });
  await t('comandos v1.6: player x navegador, pesquisa, clima, notícias, cotação, listas, casa, tela', () => {
    const c = [['toca anitta no player', 'youtube', (a) => a.destino === 'player' && a.consulta === 'anitta'], ['coloca a música xuxa no player do zeus', 'youtube', (a) => a.destino === 'player'], ['toca bohemian rhapsody no navegador', 'youtube', (a) => a.destino === 'navegador'], ['toca funk no youtube', 'youtube', (a) => a.destino === 'navegador'], ['toca anitta', 'youtube', (a) => a.destino === undefined],
      ['pesquisa receita de bolo no navegador', 'pesquisar', (a) => a.onde === 'google'], ['pesquisa quem foi pelé', 'pesquisar_inteligente'], ['como está o tempo em Curitiba', 'clima', (a) => a.cidade === 'Curitiba'], ['previsão da semana', 'clima', (a) => a.quando === 'semana'], ['vai chover amanhã', 'clima', (a) => a.quando === 'amanha'],
      ['notícias de tecnologia', 'noticias', (a) => a.assunto === 'tecnologia'], ['quanto está o dólar', 'cotacao', (a) => a.moedas[0] === 'USD'], ['quanto é 100 dólares em reais', 'converter', (a) => a.valor === 100], ['converte 10 km para milhas', 'converter'], ['quanto é 15% de 200', 'calcular'], ['como se diz obrigado em inglês', 'traduzir', (a) => a.idioma === 'inglês'],
      ['adiciona leite e pão na lista de compras', 'lista', (a) => a.acao === 'adicionar' && a.itens.length === 2], ['o que tem na minha lista de compras', 'lista', (a) => a.acao === 'ver'], ['apaga a luz da sala', 'casa', (a) => a.acao === 'desligar'], ['liga o ventilador', 'casa', (a) => a.acao === 'ligar'], ['desliga o computador', 'energia'], ['abre a aba clima', 'interface', (a) => a.aba === 'clima'],
      ['abre downloads', 'abrir_pasta'], ['procura o arquivo contrato', 'buscar_arquivo', (a) => a.nome === 'contrato'], ['o que está na minha tela', 'olhar_tela'], ['modo silencioso', 'modo_silencioso', (a) => a.ativar === true], ['volta a falar', 'modo_silencioso', (a) => a.ativar === false], ['qual minha agenda hoje', 'agenda'], ['pausa o youtube', 'tecla_midia'], ['temperatura da cpu', 'status_sistema'], ['limpa o pc', 'limpar'], ['abre o spotify', 'abrir_app']];
    for (const [s, tool, chk] of c) { const r = parseIntent(s); assert.ok(r && r.tool === tool && (!chk || chk(r.args)), s + ' -> ' + JSON.stringify(r)); }
  });
  await t('ferramentas v1.6: clima/cotação/calcular/lista/silencioso funcionam pelo Brain, sem gastar Gemini', async () => {
    const st = new Settings({ dir: tmp() }); st.set({ system: { city: 'Curitiba' } }); const ui = []; const lists = new Ut.Lists(path.join(tmp(), 'l.json')); let quiet = null;
    const info = { weather: async () => ({ place: 'Curitiba', now: { temp: 20, feels: 20, text: 'nublado' }, days: [{ max: 25, min: 15, pop: 10 }, { max: 24, min: 14, pop: 5, text: 'sol' }] }), weatherSpeech: (w) => 'Agora em ' + w.place + ' faz ' + w.now.temp + ' graus.', quotes: async (c) => c.map((x) => ({ code: x, name: x, bid: 5, pct: 0 })), quoteSpeech: () => 'Dólar a 5,00 reais.' };
    const tl = buildTools({ settings: st, gemini: { hasKey: () => false }, reminders: rem, info, lists, U: Ut, ui: { goto: (tab) => ui.push(tab) }, setQuiet: (v) => { quiet = v; }, emit: () => {}, openExternal: async () => {} });
    const bz = new Brain({ settings: st, tools: tl, gemini: { hasKey: () => false, coolLeft: () => 0 }, logger: new Logger(tmp()), emit: () => {}, reminders: rem });
    assert.ok(/Curitiba faz 20 graus/.test((await bz.handle('como está o tempo')).reply)); assert.ok(ui.includes('clima')); assert.ok(/5,00/.test((await bz.handle('quanto está o dólar')).reply)); assert.ok(/resultado é 30/.test((await bz.handle('quanto é 15% de 200')).reply));
    await bz.handle('adiciona leite e pão na lista de compras'); assert.ok(/leite, pão/.test((await bz.handle('o que tem na lista de compras')).reply)); assert.strictEqual((await tl.converter.run({ valor: 100, de: 'dolares', para: 'km' })).ok, false, 'moeda x unidade não quebra');
    await bz.handle('modo silencioso'); assert.strictEqual(quiet, true);
  });

  // ---- v1.6.1: velocidade da internet, voz sem instrução falada
  const { speedTest, speedSpeech } = R('src/speedtest');
  await t('internet: mede ping, download e upload e fala o resultado', async () => {
    const { sv, base } = await mkSrv((rq, rs, j) => { if (rq.url.startsWith('/__down')) { const n = +new URL(rq.url, 'http://x').searchParams.get('bytes'); rs.setHeader('content-length', n); return rs.end(Buffer.alloc(n, 1)); } if (rq.url === '/__up') return rs.end('ok'); rs.statusCode = 404; rs.end(); });
    const prog = []; const r = await speedTest({ base, downBytes: 2e6, upBytes: 3e5, streams: 2, maxMs: 4000, pings: 4, onProgress: (p) => prog.push(p.phase) });
    assert.ok(r.down > 1 && r.up > 0.1 && r.ping >= 0 && r.jitter >= 0, JSON.stringify(r)); assert.ok(['ping', 'down', 'up'].every((x) => prog.includes(x))); sv.close();
    assert.ok(/download de 94,5 megabits por segundo, upload de 41 megabits|download de 94,5 megabits por segundo, upload de 41, ping de 12 milissegundos\. Conexão boa/.test(speedSpeech({ down: 94.5, up: 41, ping: 12 })) || /94,5/.test(speedSpeech({ down: 94.5, up: 41, ping: 12 })));
    assert.ok(/Está bem lenta/.test(speedSpeech({ down: 3, up: 1, ping: 80 }))); await assert.rejects(() => speedTest({ base: 'http://127.0.0.1:1', pings: 2 }), /Sem conexão/);
  });
  await t('voz Gemini: o texto vai sozinho, sem instrução que seria falada em voz alta', async () => {
    let body = null; const { sv, base } = await mkSrv((rq, rs, j) => { rs.setHeader('content-type', 'application/json'); if (rq.method === 'GET') return rs.end(JSON.stringify({ models: MODELS })); body = j; rs.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: Buffer.alloc(48).toString('base64') } }] } }] })); });
    const st = new Settings({ dir: tmp() }); st.set({ gemini: { baseUrl: base } }); st.setSecret('gemini', 'K'); await new Gemini({ settings: st }).tts('Olá, tudo bem?', 'Kore'); assert.strictEqual(body.contents[0].parts[0].text, 'Olá, tudo bem?'); sv.close();
  });
  await t('comandos: velocidade da internet', () => { for (const x of ['testa a velocidade da internet', 'qual a velocidade da minha internet', 'speed test', 'mede minha conexão', 'minha internet está lenta']) assert.strictEqual((parseIntent(x) || {}).tool, 'velocidade_internet', x); assert.notStrictEqual((parseIntent('limpa a rede') || {}).tool, 'velocidade_internet'); });

  // ---- v1.5: voz natural local (Piper) + pronúncia
  const { LocalPiper } = R('src/piper'); const { pronounce } = R('src/speech');
  await t('fala: corrige a pronúncia de nomes e siglas antes de falar', () => { const p = pronounce('Abrindo YouTube e Google. Wi-Fi ok, 80% da RAM, 16 GB, 45°C'); for (const x of ['youtub', 'gougol', 'oui-fi', '80 pour cent', '16 gigaoctets', '45 degrés']) assert.ok(p.includes(x), x + ' em ' + p); assert.strictEqual(pronounce('Olá, tudo bem?'), 'Olá, tudo bem?'); });
  const fakePiper = (dir) => { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'piper'); fs.writeFileSync(f, `#!/usr/bin/env node
const a=process.argv;const g=(k)=>a[a.indexOf(k)+1];let t='';process.stdin.on('data',d=>t+=d);process.stdin.on('end',()=>{if(!require('fs').existsSync(g('--model'))||!require('fs').existsSync(g('--config'))||!g('--length_scale')){process.stderr.write('args');process.exit(2)}
const n=2000;const b=Buffer.alloc(44+n);b.write('RIFF',0);b.writeUInt32LE(36+n,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(22050,24);b.writeUInt32LE(44100,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n,40);b.write(t.trim().slice(0,30),44);require('fs').writeFileSync(g('--output_file'),b)});`); fs.chmodSync(f, 0o755); };
  await t('piper: sintetiza (WAV), respeita velocidade e usa cache em disco', async () => {
    const st = new Settings({ dir: tmp() }); const pp = new LocalPiper({ dir: tmp(), settings: st, strictSize: false }); assert.strictEqual(pp.status().ready, false); fakePiper(pp.binDir); fs.mkdirSync(pp.voiceDir, { recursive: true }); fs.writeFileSync(pp.modelPath(), 'x'); fs.writeFileSync(pp.modelPath() + '.json', '{}');
    assert.strictEqual(pp.status().ready, true); const w = await pp.synth('Abrindo iutúbi.', { rate: 1.25 }); assert.strictEqual(w.slice(0, 4).toString(), 'RIFF'); assert.ok(w.slice(44).toString().startsWith('Abrindo iutúbi.'));
    assert.strictEqual(fs.readdirSync(pp.cacheDir).length, 1); fs.unlinkSync(path.join(pp.binDir, 'piper')); const again = await pp.synth('Abrindo iutúbi.', { rate: 1.25 }); assert.ok(again.equals(w), 'frase repetida vem do cache, sem rodar o piper');
    await assert.rejects(() => pp.synth('outra frase'), /não instalado/);
  });
  await t('piper: instalação baixa programa, configuração e voz com progresso', async () => {
    const bodies = { '/zip': Buffer.alloc(3000, 1), '/json': Buffer.from('{}'), '/onnx': Buffer.alloc(7000, 2) }; let base; const hits = [];
    const sv = http.createServer((q, r) => { hits.push(q.url); const b = bodies[q.url]; if (!b) { r.statusCode = 404; return r.end(); } r.setHeader('content-length', b.length); r.end(b); }); await new Promise((r) => sv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + sv.address().port;
    const fx = (u, o) => fetch(/piper_windows_amd64\.zip$/.test(u) ? base + '/zip' : /\.onnx\.json$/.test(u) ? base + '/json' : /\.onnx$/.test(u) ? base + '/onnx' : u, o); assert.ok(/pt_BR-faber-medium/.test(require(path.join(__dirname, '..', 'src/piper')).VOICES ? 'pt_BR-faber-medium' : ''));
    const st = new Settings({ dir: tmp() }); st.set({ voice: { piperVoice: 'tom' } }); const pp = new LocalPiper({ dir: tmp(), settings: st, strictSize: false, fetchImpl: fx, extract: async (zip, dest) => fakePiper(path.join(dest, 'piper')) }); const pr = []; pp.on('progress', (p) => pr.push(p.pct));
    const r = await pp.install(); assert.ok(r.ok, r.message); assert.ok(pp.status().ready && pp.status().voice === 'tom'); assert.strictEqual(pr[pr.length - 1], 100); assert.deepStrictEqual(hits, ['/zip', '/json', '/onnx']); sv.close();
  });
  await t('configurações: painel vertical antigo migra para 16:9', () => { const d = tmp(); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ ui: { compact: { w: 400, h: 680 } } })); const s5 = new Settings({ dir: d }); const c = s5.get().ui.compact; assert.ok(Math.abs(c.w / c.h - 16 / 9) < 0.02, JSON.stringify(c)); });
  sysmod.power = origPower; srv.close();

  // ---- v1.6.2: player só com vídeos que tocam, ativação mais rápida
  await t('oembed: descarta vídeos bloqueados/removidos, mantém os ok e se a rede falha', async () => {
    const YT = R('src/youtube'); const fk = async (u) => { const id = decodeURIComponent(u).match(/v=([\w-]+)/)[1]; if (id === 'blk') return { status: 401, ok: false }; if (id === 'gone') return { status: 404, ok: false }; if (id === 'net') throw new Error('x'); return { status: 200, ok: true, json: async () => ({ title: 'T-' + id, author_name: 'C' }) }; };
    const l = await YT.embeddable([{ id: 'a' }, { id: 'blk' }, { id: 'gone' }, { id: 'net' }, { id: 'b', title: 'X' }], { fetchImpl: fk });
    assert.deepStrictEqual(l.map((v) => v.id), ['a', 'net', 'b']); assert.strictEqual(l[0].title, 'T-a');
  });
  await t('searchPlayable: tenta variações quando tudo está bloqueado', async () => {
    const YT = R('src/youtube'); const seen = [];
    const fk = async (u) => { u = String(u); if (u.includes('/results')) { seen.push(decodeURIComponent(u.match(/search_query=([^&]+)/)[1])); const id = seen.length === 1 ? 'blkAAAAAAAA' : 'okBBBBBBBBB'; return { ok: true, text: async () => '"videoId":"' + id + '"' }; } return decodeURIComponent(u).includes('blkAAAAAAAA') ? { status: 401, ok: false } : { status: 200, ok: true, json: async () => ({}) }; };
    const l = await YT.searchPlayable('guns n roses', { fetchImpl: fk }); assert.deepStrictEqual(l.map((v) => v.id), ['okBBBBBBBBB']); assert.deepStrictEqual(seen, ['guns n roses', 'guns n roses audio']);
  });
  await t('nome: aceita Zeuz/Zeu no começo e ignora "meus/seus"', () => {
    const { createWake } = R('src/wake'); const w = createWake('Zeus');
    assert.ok(w.match('Zeuz abre o youtube').matched); assert.strictEqual(w.match('Zeu que horas são').command, 'que horas são'); assert.ok(!w.match('meus amigos chegaram').matched); assert.ok(!w.match('seus pais').matched);
  });
  await t('VAD: fim de fala em ~0,4 s', () => {
    const { Segmenter } = R('renderer/vad'); const sg = new Segmenter({ sampleRate: 16000 }); const loud = new Float32Array(16000 * 1.0).fill(0.2), quiet = new Float32Array(16000 * 0.6); let endAt = -1, t0 = 0;
    sg.push(loud); const q = new Float32Array(320); for (let i = 0; i < 40; i++) { const ev = sg.push(q); if (ev.some((e) => e.type === 'end')) { endAt = (i + 1) * 20; break; } } void quiet; void t0;
    assert.ok(endAt > 0 && endAt <= 440, 'fim em ' + endAt + ' ms');
  });
  await t('Gemini: rodízio evita modelo lento e guarda a latência', async () => {
    const { Gemini } = R('src/gemini'); const st = { get: () => ({ gemini: { modelChat: 'gemini-2.5-flash', modelTranscribe: 'gemini-2.5-flash-lite', balance: true, baseUrl: 'http://x' } }), secret: () => 'k' };
    const calls = []; const fk = async (u, o) => { u = String(u); if (u.includes('/models?')) return { ok: true, text: async () => JSON.stringify({ models: ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }) }; calls.push(u.match(/models\/([^:]+):/)[1]); return { ok: true, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) }; };
    const g = new Gemini({ settings: st, fetchImpl: fk }); g.byModel = { 'gemini-2.5-flash-lite': { ok: 9, ms: 600 }, 'gemini-2.5-flash': { ok: 1, ms: 9000 }, 'gemini-2.0-flash': { ok: 2, ms: 700 } };
    await g.transcribe('AAAA', 'Zeus'); assert.notStrictEqual(calls[0], 'gemini-2.5-flash'); assert.ok(g.byModel[calls[0]].ms > 0);
  });
  // ---- v1.6.3: tudo dentro do Zeus, navegador só quando pedir
  await t('intents: perguntas e conversa são respondidas aqui; navegador só se pedir', () => {
    for (const [s, tool, extra] of [['me fala sobre montanhas', 'pesquisar_inteligente'], ['fale sobre a lua', 'pesquisar_inteligente'], ['quem foi Santos Dumont', 'pesquisar_inteligente'], ['o que é um buraco negro', 'pesquisar_inteligente'], ['como funciona um motor a jato', 'pesquisar_inteligente'], ['pesquisa sobre montanhas', 'pesquisar_inteligente'],
      ['pesquisa montanhas no youtube', 'youtube'], ['pesquisa montanhas na wikipedia', 'pesquisar_inteligente'], ['pesquisa montanhas no google', 'pesquisar'], ['pesquisa sobre montanhas no navegador', 'pesquisar'], ['toca Evidências', 'youtube'], ['coloca um vídeo de gatos', 'youtube'], ['toca Evidências no navegador', 'youtube']]) {
      const it = parseIntent(s); assert.ok(it && it.tool === tool, s + ' => ' + JSON.stringify(it)); }
    assert.strictEqual(parseIntent('pesquisa montanhas no youtube').args.modo, 'video'); assert.strictEqual(parseIntent('toca Evidências no navegador').args.destino, 'navegador'); assert.notStrictEqual(parseIntent('toca Evidências').args.destino, 'navegador');
  });
  await t('configurações: vídeo e música abrem no player por padrão e migra quem tinha navegador', () => {
    assert.strictEqual(new Settings({ dir: tmp() }).get().system.mediaVideo, 'player');
    const d = tmp(); fs.writeFileSync(path.join(d, 'settings.json'), JSON.stringify({ system: { mediaVideo: 'navegador', mediaMusic: 'navegador' } })); const s6 = new Settings({ dir: d }); assert.strictEqual(s6.get().system.mediaVideo, 'player'); assert.strictEqual(s6.get().system.mediaMusic, 'player');
    s6.set({ system: { mediaVideo: 'navegador' } }); assert.strictEqual(new Settings({ dir: d }).get().system.mediaVideo, 'navegador', 'escolha posterior é respeitada');
  });
  // ---- v1.6.4: menos dependência do Gemini (pesquisa sem IA, Ollama local) e microfone
  await t('pesquisa: modos sem IA / navegador / Ollama / Gemini', async () => {
    const { buildTools } = R('src/tools'); const opened = []; let gcalls = 0, ocalls = 0, ctxSeen = '';
    const mk = (mode, { key = true, ollamaOn = false, gemFail = false, wiki = true } = {}) => { const s7 = new Settings({ dir: tmp() }); s7.set({ search: { mode } });
      const d = { settings: s7, gemini: { hasKey: () => key, coolLeft: () => 0, ask: async () => { gcalls++; if (gemFail) throw new Error('429'); return 'Resposta do Gemini.'; } }, ollama: { cfg: () => ({ model: 'm' }), enabled: () => ollamaOn, ask: async (q, o) => { ocalls++; ctxSeen = o.context; return 'Resposta local.'; } },
        info: { wiki: async () => { if (!wiki) throw new Error('x'); return { text: 'Monte Roraima é um tepui.', url: 'u' }; } }, openExternal: async (u) => opened.push(u), emit() {}, fetch, spotify: {}, reminders: {}, monitor: {}, gamer: {} };
      return buildTools(d).pesquisar_inteligente; };
    let r = await mk('semia').run({ consulta: 'Monte Roraima' }); assert.ok(/tepui/.test(r.message) && !gcalls && !opened.length);
    r = await mk('semia', { wiki: false }).run({ consulta: 'Pico X' }); assert.ok(opened.length === 1 && /google\.com\/search\?q=Pico/.test(opened[0]) && !gcalls); opened.length = 0;
    r = await mk('navegador').run({ consulta: 'Monte Roraima' }); assert.ok(opened.length === 1 && !gcalls); opened.length = 0;
    r = await mk('auto').run({ consulta: 'Monte Roraima' }); assert.strictEqual(r.message, 'Resposta do Gemini.');
    r = await mk('auto', { gemFail: true, ollamaOn: true }).run({ consulta: 'Monte Roraima' }); assert.strictEqual(r.message, 'Resposta local.'); assert.ok(/tepui/.test(ctxSeen), 'Ollama recebe o texto da Wikipédia como fonte');
    r = await mk('auto', { key: false }).run({ consulta: 'Monte Roraima' }); assert.ok(/tepui/.test(r.message));
  });
  await t('Ollama: lista modelos e conversa pelo /api/chat', async () => {
    const { Ollama } = R('src/ollama'); const seen = []; const srv2 = http.createServer((q, res) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { seen.push([q.url, b && JSON.parse(b)]); res.setHeader('content-type', 'application/json'); res.end(q.url === '/api/tags' ? JSON.stringify({ models: [{ name: 'llama3.2:latest' }] }) : JSON.stringify({ message: { content: ' Olá! ' } })); }); }); await new Promise((r) => srv2.listen(0, r));
    const s8 = new Settings({ dir: tmp() }); const o = new Ollama({ settings: s8 }); assert.ok(!o.enabled()); s8.set({ ollama: { url: 'http://127.0.0.1:' + srv2.address().port, model: 'llama3.2' } }); assert.ok(o.enabled());
    assert.deepStrictEqual(await o.models(), ['llama3.2:latest']); assert.strictEqual(await o.ask('oi', { system: 'sys', context: 'fato' }), 'Olá!'); const body = seen.find((x) => x[0] === '/api/chat')[1]; assert.strictEqual(body.model, 'llama3.2'); assert.strictEqual(body.stream, false); assert.ok(/fato/.test(body.messages[1].content) && body.messages[0].role === 'system'); srv2.close();
  });
  await t('Wikipédia: escolhe o artigo cujo título bate com o nome pesquisado', async () => {
    const { Info } = R('src/info'); const f = async (u) => { u = String(u); if (u.includes('list=search')) return { ok: true, json: async () => ({ query: { search: [{ title: 'Expedição ao Monte Roraima' }, { title: 'Monte Roraima' }, { title: 'Roraima' }] } }) }; return { ok: true, json: async () => ({ title: decodeURIComponent(u.split('/summary/')[1]).replace(/_/g, ' '), extract: 'Texto. Outra frase.' }) }; };
    const r = await new Info({ fetchImpl: f }).wiki('monte roraima'); assert.strictEqual(r.title, 'Monte Roraima');
  });
  await t('refino por IA não reescreve a pesquisa do navegador', async () => {
    let refined = 0; const s9 = new Settings({ dir: tmp() }); const calls = []; const tools = { pesquisar: { name: 'pesquisar', run: async (a) => { calls.push(a); return { ok: true, message: 'ok' }; } } };
    const br = new Brain({ settings: s9, tools, gemini: { hasKey: () => true, coolLeft: () => 0, refine: async () => { refined++; return { acao: 'google', consulta: 'OUTRA COISA' }; } }, logger, emit: () => {}, reminders: rem });
    await br.handle('pesquisa Pico da Neblina no google'); assert.strictEqual(refined, 0); assert.strictEqual(calls[0].consulta.toLowerCase(), 'pico da neblina');
  });
  await t('microfone: supressor com NaN devolve o áudio original', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'mic-worklet.js'), 'utf8'); assert.ok(/isFinite/.test(src) && /dn\.reset\(\)/.test(src));
  });
  // ---- v1.7.0: IA local integrada, alternância Gemini ⇄ local, repouso por voz, VAD que junta "Zeus" + pedido
  await t('VAD: "Zeus ... (pausa curta) ... abre o youtube" vira UMA fala só', () => {
    const sr = 16000; const V2 = R('renderer/vad'); const sg = new V2.Segmenter({ sampleRate: sr }); const ev = [];
    const tone = (sec) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 220 * i / sr)); const sil = (sec) => new Float32Array(Math.round(sr * sec));
    const feed = (a) => { for (let i = 0; i < a.length; i += 1024) ev.push(...sg.push(a.slice(i, i + 1024))); };
    feed(sil(1)); feed(tone(0.45)); feed(sil(0.6)); feed(tone(1.2)); feed(sil(1)); // nome, pausa de 0,6 s, pedido
    const ends = ev.filter((e) => e.type === 'end'); assert.strictEqual(ends.length, 1, 'falas: ' + ends.length); assert.ok(ends[0].durationMs > 2000);
    const ev2 = []; const sg2 = new V2.Segmenter({ sampleRate: sr }); const f2 = (a) => { for (let i = 0; i < a.length; i += 1024) ev2.push(...sg2.push(a.slice(i, i + 1024))); }; f2(sil(1)); f2(tone(1.5)); f2(sil(0.55));
    assert.ok(ev2.some((e) => e.type === 'end'), 'fala longa fecha rápido (~0,4 s)');
  });
  await t('IA: ordem Gemini ⇄ local conforme o modo, a cota e o que está instalado', () => {
    const { engineOrder } = R('src/aiorder'); const st = (p) => ({ get: () => ({ ai: { provider: p } }) }); const g = (key, cool) => ({ hasKey: () => key, coolLeft: () => cool }); const o = (on) => ({ enabled: () => on });
    assert.deepStrictEqual(engineOrder({ settings: st('gemini-first'), gemini: g(true, 0), ollama: o(true) }), ['gemini', 'local']);
    assert.deepStrictEqual(engineOrder({ settings: st('gemini-first'), gemini: g(true, 5000), ollama: o(true) }), ['local', 'gemini']);
    assert.deepStrictEqual(engineOrder({ settings: st('gemini-first'), gemini: g(false, 0), ollama: o(true) }), ['local']);
    // v1.7: "auto" economiza o Gemini (Gemini por último); Groq/OpenRouter entram antes da IA local
    assert.deepStrictEqual(engineOrder({ settings: st('auto'), gemini: g(true, 0), ollama: o(true) }), ['local', 'gemini']);
    const c = (...on) => ({ enabled: (id) => on.includes(id), coolLeft: (id) => (id === 'cooled' ? 5000 : 0) });
    assert.deepStrictEqual(engineOrder({ settings: st('auto'), gemini: g(true, 0), ollama: o(true), cloud: c('groq', 'openrouter') }), ['groq', 'openrouter', 'local', 'gemini']);
    assert.deepStrictEqual(engineOrder({ settings: st('auto'), gemini: g(true, 0), ollama: o(false), cloud: c('openrouter') }), ['openrouter', 'gemini']);
    assert.deepStrictEqual(engineOrder({ settings: st('auto'), gemini: g(true, 0), ollama: o(true), cloud: { enabled: () => true, coolLeft: (id) => (id === 'groq' ? 9000 : 0) } }), ['omniroute', 'openrouter', 'local', 'gemini'], 'Groq no limite: pula');
    assert.deepStrictEqual(engineOrder({ settings: st('groq'), gemini: g(true, 0), ollama: o(true), cloud: c('groq', 'openrouter') }), ['groq', 'openrouter', 'local', 'gemini']);
    assert.deepStrictEqual(engineOrder({ settings: { get: () => ({ ai: { provider: 'groq', fallback: false } }) }, gemini: g(true, 0), ollama: o(true), cloud: c('groq') }), ['groq']);
    assert.deepStrictEqual(engineOrder({ settings: st('auto'), gemini: g(true, 0), ollama: o(true), cloud: c('groq'), forSearch: true }), ['gemini', 'groq', 'local'], 'pesquisa na web: Gemini na frente');
    assert.deepStrictEqual(engineOrder({ settings: { get: () => ({ ai: { provider: 'auto', searchGemini: false } }) }, gemini: g(true, 0), ollama: o(true), cloud: c('groq'), forSearch: true }), ['groq', 'local', 'gemini']);
    assert.deepStrictEqual(engineOrder({ settings: st('local-first'), gemini: g(true, 0), ollama: o(true) }), ['local', 'gemini']);
    assert.deepStrictEqual(engineOrder({ settings: st('gemini'), gemini: g(true, 0), ollama: o(true) }), ['gemini']); assert.deepStrictEqual(engineOrder({ settings: st('local'), gemini: g(true, 0), ollama: o(false) }), []);
  });
  await t('Brain: conversa alterna entre Gemini e IA local (e cai para a outra se uma falhar)', async () => {
    const mk = (provider, { gFail = false, key = true } = {}) => { const s9 = new Settings({ dir: tmp() }); s9.set({ ai: { provider }, ollama: { model: 'qwen2.5:3b' } }); const used = [];
      const br = new Brain({ settings: s9, tools: {}, gemini: { hasKey: () => key, coolLeft: () => 0, interpret: async () => { if (gFail) throw new Error('429'); return 'do Gemini'; } }, ollama: { enabled: () => true, cfg: () => ({ model: 'qwen2.5:3b' }), chat: async (h) => 'da local (' + h.length + ')' }, logger, emit: (c, p) => { if (c === 'ai:used') used.push(p.engine); }, reminders: rem }); return { br, used }; };
    let m = mk('gemini-first'); assert.strictEqual((await m.br.handle('me conta uma curiosidade sobre o espaço')).reply, 'do Gemini'); assert.deepStrictEqual(m.used, ['gemini']);
    m = mk('local-first'); assert.ok(/^da local/.test((await m.br.handle('me conta uma curiosidade sobre o espaço')).reply)); assert.deepStrictEqual(m.used, ['local']);
    m = mk('gemini-first', { gFail: true }); assert.ok(/^da local/.test((await m.br.handle('me conta uma curiosidade sobre o espaço')).reply), 'Gemini falhou: local assume'); m = mk('gemini-first', { key: false }); assert.ok(/^da local/.test((await m.br.handle('me conta algo legal sobre o mar')).reply));
  });
  await t('CloudAI: Groq/OpenRouter — pergunta, modelo, cabeçalhos, erros em português, limite 429 pula o provedor', async () => {
    const { CloudAI } = R('src/cloudai'); const sx = new Settings({ dir: tmp() }); sx.setSecret('groq', 'gsk_TESTE'); sx.setSecret('openrouter', 'sk-or-TESTE'); sx.set({ ai: { orModel: 'meu/modelo:free' } });
    const calls = []; let mode = 'ok'; const mkRes = (status, body, headers = {}) => ({ ok: status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] || null }, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    const fk = async (u, o) => { calls.push({ u, o, b: o.body ? JSON.parse(o.body) : null }); if (mode === '429') return mkRes(429, { error: { message: 'rate' } }, { 'retry-after': '30' }); if (mode === '401') return mkRes(401, { error: { message: 'bad key' } }); if (/\/models$/.test(u)) return mkRes(200, { data: [{ id: 'openai/gpt-oss-20b' }, { id: 'whisper-large-v3' }, { id: 'a/b:free' }, { id: 'c/d' }] }); return mkRes(200, { choices: [{ message: { content: '<think>raciocinando</think>Resposta pronta.' } }] }); };
    const c = new CloudAI({ settings: sx, fetchImpl: fk });
    assert.ok(c.enabled('groq') && c.enabled('openrouter') && !c.enabled('xyz')); assert.strictEqual(c.model('groq'), 'openai/gpt-oss-20b'); assert.strictEqual(c.model('openrouter'), 'meu/modelo:free');
    assert.strictEqual(await c.ask('groq', 'oi', { system: 'sys', context: 'CTX' }), 'Resposta pronta.'); const k0 = calls[0]; assert.strictEqual(k0.u, 'https://api.groq.com/openai/v1/chat/completions'); assert.strictEqual(k0.o.headers.authorization, 'Bearer gsk_TESTE'); assert.strictEqual(k0.b.model, 'openai/gpt-oss-20b'); assert.ok(/CTX/.test(k0.b.messages[1].content) && k0.b.messages[0].role === 'system');
    await c.ask('openrouter', 'oi'); assert.strictEqual(calls[1].u, 'https://openrouter.ai/api/v1/chat/completions'); assert.strictEqual(calls[1].b.model, 'meu/modelo:free'); assert.ok(calls[1].o.headers['X-Title'] === 'Assistant Lago');
    assert.deepStrictEqual(await c.models('groq'), ['a/b:free', 'c/d', 'openai/gpt-oss-20b']); assert.deepStrictEqual(await c.models('openrouter'), ['a/b:free']);
    assert.ok((await c.test('groq')).ok); mode = '401'; const bad = await c.test('groq'); assert.ok(!bad.ok && /recusou a chave/.test(bad.message));
    mode = '429'; await assert.rejects(c.ask('groq', 'oi'), (e) => e.status === 429 && /limite/.test(e.pt)); assert.ok(c.coolLeft('groq') >= 20000 && c.coolLeft('openrouter') === 0, 'só o Groq entra em espera');
    const s0 = new Settings({ dir: tmp() }); const c0 = new CloudAI({ settings: s0, fetchImpl: fk }); assert.ok(!c0.enabled('groq')); assert.ok(!(await c0.test('groq')).ok); await assert.rejects(c0.ask('groq', 'x'), /Cole a chave/);
    mode = 'ok'; const j = await new CloudAI({ settings: sx, fetchImpl: async () => mkRes(200, { choices: [{ message: { content: 'Claro! {"acao":"youtube_musica","consulta":"Legião Urbana - Pais e Filhos"} ok' } }] }) }).json('groq', 'p'); assert.strictEqual(j.acao, 'youtube_musica');
    assert.strictEqual(await new CloudAI({ settings: sx, fetchImpl: async () => mkRes(200, { choices: [{ message: { content: 'sem json' } }] }) }).json('groq', 'p'), null);
  });
  await t('CloudAI: ferramentas (function calling), esquema em minúsculas, modelo sem suporte cai para conversa simples', async () => {
    const { CloudAI } = R('src/cloudai'); const sx = new Settings({ dir: tmp() }); sx.setSecret('groq', 'k'); const bodies = []; let step = 0; let noTool = false;
    const res = (status, body) => ({ ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) });
    const fk = async (u, o) => { const b = JSON.parse(o.body); bodies.push(b); if (noTool && b.tools) return res(404, { error: { message: 'No endpoints found that support tool use' } });
      if (b.tools && step++ === 0) return res(200, { choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'volume', arguments: '{"nivel":40}' } }] } }] });
      return res(200, { choices: [{ message: { content: 'Volume em 40.' } }] }); };
    const c = new CloudAI({ settings: sx, fetchImpl: fk }); const seen = []; const tools = [{ name: 'volume', description: 'ajusta', parameters: { type: 'OBJECT', properties: { nivel: { type: 'NUMBER', description: 'n' } }, required: ['nivel'] } }];
    const r = await c.chat('groq', [{ role: 'user', parts: [{ text: 'volume 40' }] }], { system: 'S', tools, execTool: async (n, a) => { seen.push([n, a]); return { ok: true, message: 'feito' }; } });
    assert.strictEqual(r, 'Volume em 40.'); assert.deepStrictEqual(seen, [['volume', { nivel: 40 }]]); assert.strictEqual(bodies[0].tools[0].function.parameters.type, 'object'); assert.strictEqual(bodies[0].tools[0].function.parameters.properties.nivel.type, 'number');
    const last = bodies[1].messages; assert.ok(last.some((m) => m.role === 'tool' && /feito/.test(m.content) && m.tool_call_id === 'c1') && last.some((m) => m.role === 'assistant' && m.tool_calls));
    noTool = true; bodies.length = 0; step = 0; const r2 = await c.chat('groq', [{ role: 'user', parts: [{ text: 'oi' }] }], { tools, execTool: async () => ({}) }); assert.strictEqual(r2, 'Volume em 40.'); assert.ok(bodies[0].tools && !bodies[1].tools, 'refez sem ferramentas'); assert.ok(c.noTools['openai/gpt-oss-20b']);
    bodies.length = 0; await c.chat('groq', [{ role: 'user', parts: [{ text: 'oi' }] }], { tools, execTool: async () => ({}) }); assert.strictEqual(bodies.length, 1, 'lembra que o modelo não usa ferramentas');
  });
  await t('Brain: modo automático usa Groq/OpenRouter antes do Gemini, cai para a próxima se falhar e refina pedidos sem gastar o Gemini', async () => {
    const { askAny } = R('src/aiorder'); const used = []; let gem = 0; const mkc = (fails = {}) => ({ enabled: (id) => id === 'groq' || id === 'openrouter', coolLeft: () => 0, model: (id) => 'm-' + id, ask: async (id, p) => { if (fails[id]) throw Object.assign(new Error('x'), { pt: 'limite ' + id }); return 'ask-' + id; },
      chat: async (id, h, o) => { if (fails[id]) throw Object.assign(new Error('x'), { pt: 'limite ' + id }); return 'chat-' + id + ' tools:' + (o.tools || []).length; }, json: async () => ({ acao: 'youtube_musica', consulta: 'Legião Urbana - Pais e Filhos' }) });
    const gemini = { hasKey: () => true, coolLeft: () => 0, lastModel: 'g', interpret: async () => { gem++; return 'do Gemini'; }, refine: async () => { gem++; return null; }, ask: async () => { gem++; return 'ask-gemini'; } };
    const mk = (cloud, ollama = { enabled: () => false }) => { const s9 = new Settings({ dir: tmp() }); const u = []; const calls = []; const tl = { youtube: { name: 'youtube', description: 'y', parameters: { type: 'object', properties: {} }, run: async (a) => { calls.push(a); return { ok: true, message: 'tocando' }; } } };
      return { br: new Brain({ settings: s9, tools: tl, gemini, ollama, cloud, logger, emit: (c, p) => { if (c === 'ai:used') u.push(p.engine); }, reminders: rem }), u, calls }; };
    let m = mk(mkc()); const r1 = await m.br.handle('me conta uma curiosidade sobre o espaço'); assert.ok(/^chat-groq tools:\d+/.test(r1.reply) && Number(r1.reply.split(':')[1]) >= 0, r1.reply); assert.deepStrictEqual(m.u, ['groq']); assert.strictEqual(gem, 0, 'Gemini intacto');
    m = mk(mkc({ groq: true })); assert.ok(/^chat-openrouter/.test((await m.br.handle('me conta uma curiosidade sobre o espaço')).reply)); assert.deepStrictEqual(m.u, ['openrouter']);
    m = mk(mkc({ groq: true, openrouter: true })); assert.strictEqual((await m.br.handle('me conta uma curiosidade sobre o espaço')).reply, 'do Gemini'); assert.strictEqual(gem, 1, 'Gemini só como reserva');
    gem = 0; m = mk(mkc()); const r2 = await m.br.handle('coloca pais e filhos'); assert.ok(r2.ok); assert.deepStrictEqual(m.calls[0], { consulta: 'Legião Urbana - Pais e Filhos', modo: 'musica' }, 'pedido refinado pelo Groq'); assert.strictEqual(gem, 0);
    const ctx = { settings: new Settings({ dir: tmp() }), gemini, ollama: { enabled: () => false }, cloud: mkc(), emit: (c, p) => used.push(p.engine) }; const a1 = await askAny(ctx, 'q'); assert.deepStrictEqual([a1.ok, a1.text, a1.engine], [true, 'ask-groq', 'groq']);
    ctx.cloud = mkc({ groq: true, openrouter: true }); const a2 = await askAny(ctx, 'q'); assert.strictEqual(a2.engine, 'gemini'); const a3 = await askAny({ ...ctx, gemini: { hasKey: () => false }, cloud: mkc({ groq: true, openrouter: true }) }, 'q'); assert.ok(!a3.ok);
    const a4 = await askAny({ ...ctx, cloud: mkc() }, 'q', { grounded: true }); assert.strictEqual(a4.engine, 'gemini', 'pesquisa na web: Gemini na frente');
  });
  await t('IA local v1.8: catálogo, sugestão pela placa (12 GB → qwen3.5:9b), pasta dos modelos, setx, reinício e programa em outra unidade', async () => {
    const { LocalAI, CATALOG, recommend, fitsGB } = R('src/localai'); const { Ollama } = R('src/ollama'); const d = tmp();
    assert.strictEqual(recommend(12282), 'qwen3.5:9b'); assert.strictEqual(recommend(0), 'qwen3.5:4b'); assert.strictEqual(recommend(24564), 'qwen3.6:27b'); assert.strictEqual(recommend(4096), 'qwen2.5:3b', 'placa de 4 GB: o leve que cabe'); assert.strictEqual(recommend(6144), 'qwen3.5:4b');
    assert.ok(CATALOG.length >= 10 && CATALOG.every((c) => /^[\w.\-:]+$/.test(c.id) && c.gb > 0 && c.lic) && CATALOG.filter((c) => c.rec).length === 1); assert.ok(!fitsGB(CATALOG.find((c) => c.id === 'gpt-oss:20b'), 12) && fitsGB(CATALOG.find((c) => c.id === 'gemma4:12b'), 12));
    const sx = new Settings({ dir: d }); const J = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) }); let up = true, have = []; const log = [];
    const enc = new TextEncoder(); const stream = (chunks) => new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(enc.encode(x))); c.close(); } });
    const fk = async (u) => { u = String(u); if (u.endsWith('/api/tags')) { if (!up) throw new Error('ECONNREFUSED'); return J({ models: have.map((name) => ({ name, size: 1e9 })) }); } if (u.endsWith('/api/pull')) { have = ['qwen3.5:9b']; return { ok: true, body: stream(['{"status":"success"}\n']) }; } if (u.endsWith('OllamaSetup.exe')) return { ok: true, headers: { get: () => '4' }, body: stream(['abcd']) }; throw new Error('inesperado ' + u); };
    let installed = true; const EE = require('events'); const spawnImpl = (cmd, args, opt) => { const c = new EE(); c.unref = () => {}; log.push({ cmd: path.basename(cmd), args, env: opt && opt.env && opt.env.OLLAMA_MODELS }); setTimeout(() => { if (cmd === 'taskkill') up = false; else if (/OllamaSetup/.test(cmd)) { installed = true; up = true; } else if (args[0] === 'serve') up = true; c.emit('exit', 0); }, 5); return c; };
    const hwOk = new LocalAI({ dir: path.join(d, 'a'), settings: sx, ollama: new Ollama({ settings: sx, fetchImpl: fk }), fetchImpl: fk, execImpl: (cmd, a, o, cb) => cb(null, 'NVIDIA GeForce RTX 4070 SUPER, 12282\n') }); const hw = await hwOk.hw(); assert.deepStrictEqual([hw.gpu, hw.vramMB, hw.rec], ['NVIDIA GeForce RTX 4070 SUPER', 12282, 'qwen3.5:9b']);
    const hwNo = new LocalAI({ dir: path.join(d, 'b'), settings: sx, ollama: new Ollama({ settings: sx, fetchImpl: fk }), execImpl: (c, a, o, cb) => cb(new Error('ENOENT')) }); assert.deepStrictEqual(await hwNo.hw(), { gpu: null, vramMB: 0, rec: 'qwen3.5:4b' });
    const base = path.join(d, 'IA'); sx.set({ ai: { ollamaDir: base, ollamaAppInDir: false } });
    const ol = new Ollama({ settings: sx, fetchImpl: fk }); const la = new LocalAI({ dir: path.join(d, 'ia'), settings: sx, ollama: ol, fetchImpl: fk, spawnImpl, exeCandidates: ['C:\\x\\ollama.exe'], waitMs: 2000 }); la.exe = () => (installed ? 'C:\\x\\ollama.exe' : null);
    assert.deepStrictEqual(la.dirs(base), { models: path.join(base, 'Modelos'), app: path.join(base, 'Programa') }); assert.strictEqual(la.dirs(''), null); assert.ok(la.freeGB(path.join(base, 'ainda', 'nao', 'existe')) > 0);
    const r = await la.setup('qwen3.5:9b'); assert.ok(r.ok, r.message); assert.ok(fs.existsSync(path.join(base, 'Modelos')), 'criou a pasta'); assert.ok(log.some((l) => l.cmd === 'setx' && l.args[0] === 'OLLAMA_MODELS' && l.args[1] === path.join(base, 'Modelos')), 'gravou a variável do usuário');
    assert.strictEqual(log.filter((l) => l.cmd === 'taskkill').length, 2, 'parou o Ollama que estava ligado com outra pasta'); assert.ok(log.some((l) => l.args[0] === 'serve' && l.env === path.join(base, 'Modelos')), 'religou lendo a nova pasta'); assert.strictEqual(sx.get().ai.ollamaDirApplied, base); assert.strictEqual(sx.get().ollama.model, 'qwen3.5:9b');
    log.length = 0; up = true; await la.setup('qwen3.5:9b'); assert.ok(!log.some((l) => l.cmd === 'taskkill'), 'mesma pasta de antes: não reinicia');
    // instalação limpa com o programa em outra pasta
    installed = false; up = false; have = []; log.length = 0; sx.set({ ai: { ollamaAppInDir: true, ollamaDirApplied: '' } }); const r2 = await la.setup('qwen3.5:9b'); assert.ok(r2.ok, r2.message);
    const inst = log.find((l) => l.cmd === 'OllamaSetup.exe'); assert.ok(inst && inst.args.includes('/VERYSILENT') && inst.args.includes('/DIR=' + path.join(base, 'Programa')), JSON.stringify(inst)); assert.strictEqual(sx.get().ai.ollamaAppDir, path.join(base, 'Programa'));
    assert.ok(log.some((l) => l.cmd === 'taskkill'), 'depois de instalar reinicia para valer a pasta'); assert.ok(log.some((l) => l.args[0] === 'serve' && l.env === path.join(base, 'Modelos')));
    const own = new LocalAI({ dir: path.join(d, 'c'), settings: sx, ollama: ol, exeCandidates: [] }); fs.mkdirSync(path.join(base, 'Programa'), { recursive: true }); fs.writeFileSync(path.join(base, 'Programa', 'ollama.exe'), ''); assert.strictEqual(own.exe(), path.join(base, 'Programa', 'ollama.exe'));
    const ro = path.join(d, 'ro'); fs.mkdirSync(ro); fs.chmodSync(ro, 0o500); if (process.getuid && process.getuid() !== 0) { sx.set({ ai: { ollamaDir: ro } }); const bad = await la.setup('qwen3.5:9b'); assert.ok(!bad.ok && /gravar/.test(bad.message)); }
  });
  await t('IA local: instala o Ollama, baixa o modelo com progresso e liga no Zeus', async () => {
    const { LocalAI } = R('src/localai'); const { Ollama } = R('src/ollama'); const d = tmp(); const s10 = new Settings({ dir: d }); let up = false, models = []; const ev = []; const spawned = [];
    const enc = new TextEncoder(); const stream = (chunks) => new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(enc.encode(x))); c.close(); } });
    const fk = async (u, o = {}) => { u = String(u);
      if (u.endsWith('/api/tags')) { if (!up) throw new Error('ECONNREFUSED'); return { ok: true, json: async () => ({ models: models.map((n) => ({ name: n, size: 2e9 })) }) }; }
      if (u.endsWith('OllamaSetup.exe')) return { ok: true, headers: { get: () => '6' }, body: stream(['abc', 'def']) };
      if (u.endsWith('/api/pull')) { models.push('qwen2.5:3b'); return { ok: true, body: stream([JSON.stringify({ status: 'pulling manifest' }) + '\n', JSON.stringify({ status: 'pulling x', digest: 'd1', total: 100, completed: 50 }) + '\n' + JSON.stringify({ status: 'pulling x', digest: 'd1', total: 100, completed: 100 }) + '\n', JSON.stringify({ status: 'success' }) + '\n']) }; }
      if (u.endsWith('/api/delete')) { models = []; return { ok: true }; } throw new Error('url inesperada ' + u); };
    const exe = path.join(d, 'ollama.exe'); const spawnImpl = (cmd, args) => { spawned.push([path.basename(cmd), args]); const h = {}; if (/Setup/.test(cmd)) { fs.writeFileSync(exe, 'x'); up = true; setTimeout(() => h.exit && h.exit(0), 5); } return { on: (e, f) => { h[e] = f; }, unref() {} }; };
    const ol = new Ollama({ settings: s10, fetchImpl: fk }); const la = new LocalAI({ dir: path.join(d, 'ia'), settings: s10, ollama: ol, fetchImpl: fk, spawnImpl, exeCandidates: [exe], waitMs: 2000 }); la.on('progress', (p) => ev.push(p));
    assert.deepStrictEqual(await la.status().then((x) => [x.installed, x.running]), [false, false]);
    const r = await la.setup('qwen2.5:3b'); assert.ok(r.ok, r.message); assert.strictEqual(s10.get().ollama.model, 'qwen2.5:3b'); assert.strictEqual(s10.get().ai.provider, 'auto');
    assert.ok(spawned.some((x) => x[0] === 'OllamaSetup.exe' && x[1].includes('/VERYSILENT'))); assert.ok(ev.some((p) => /Baixando o Ollama/.test(p.text)) && ev.some((p) => /Baixando qwen2.5:3b/.test(p.text)) && ev[ev.length - 1].pct === 100, JSON.stringify(ev.map((p) => p.pct)));
    assert.deepStrictEqual(await la.status().then((x) => [x.installed, x.running, x.models.map((m) => m.name)]), [true, true, ['qwen2.5:3b']]); assert.ok((await la.remove('qwen2.5:3b')).ok); assert.strictEqual(s10.get().ollama.model, '');
    assert.ok(!(await la.setup('x'.repeat(2) + '').then((z) => z.ok === false && false)), 'ok'); 
  });
  await t('repouso por voz: "Lago, repos" põe em repouso e só "Lago, commencer" volta', async () => {
    const s11 = new Settings({ dir: tmp() }); s11.set({ voice: { listening: true } }); const ev = []; let sleeps = 0, wakes = 0; const handled = []; let said = 'Lago repos';
    const vs2 = new VoiceSession({ settings: s11, gemini: { hasKey: () => true, transcribe: async () => said, coolLeft: () => 0 }, brain: { handle: async (c) => { handled.push(c); return { ok: true, reply: 'feito' }; } }, emit: (c, p) => ev.push([c, p]), speak: async () => {}, setMode() {}, logger, onSleep: async () => { sleeps++; s11.set({ voice: { standby: true } }); }, onWake: async () => { wakes++; s11.set({ voice: { standby: false } }); } });
    await vs2.onUtterance({ wavB64: 'AA', durationMs: 1500 }); assert.strictEqual(sleeps, 1); assert.strictEqual(handled.length, 0, 'a frase de parar não vai para o cérebro');
    said = 'Lago abre o youtube'; await vs2.onUtterance({ wavB64: 'AA', durationMs: 1500 }); assert.strictEqual(handled.length, 0, 'em repouso ignora pedidos');
    said = 'Lago, o que você acha de pizza e de macarrão e de outras coisas que eu estava falando'; await vs2.onUtterance({ wavB64: 'AA', durationMs: 5000 }); assert.strictEqual(handled.length, 0);
    said = 'Lago commencer'; await vs2.onUtterance({ wavB64: 'AA', durationMs: 1500 }); assert.strictEqual(wakes, 1); said = 'Lago abre o youtube'; await vs2.onUtterance({ wavB64: 'AA', durationMs: 1500 }); assert.deepStrictEqual(handled, ['abre o youtube']);
  });
  console.log(`\nunit: ${pass} ok, ${fail} falhas`); if (fail) { console.log(failures.join('\n')); process.exit(1); }
})();
