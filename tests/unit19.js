'use strict';
// Testes da versão 1.9: desinstalador profundo, caches pesados, notas, SpotTube, área de transferência, perfis, organizar, lembretes, foco.
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const R = (p) => require(path.join(__dirname, '..', p));
let pass = 0, fail = 0; const failures = [];
async function t(name, fn) { try { await fn(); pass++; } catch (e) { fail++; failures.push(name + ': ' + (e.message || e)); } }
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-t19-'));
const ENV = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', ProgramData: 'C:\\ProgramData', APPDATA: 'C:\\Users\\x\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local', USERPROFILE: 'C:\\Users\\x', SystemRoot: 'C:\\Windows' };

(async () => {
  const U = R('src/uninstall.js');
  await t('desinstalador: pastas e chaves só dentro de raízes permitidas, nunca a raiz nem o Windows', () => {
    assert.ok(U.safeFolder('C:\\Users\\x\\AppData\\Roaming\\FooEditor', ENV)); assert.ok(U.safeFolder('C:\\Program Files\\Foo Editor', ENV));
    for (const bad of ['C:\\', 'C:\\Windows\\System32', 'C:\\Users\\x\\Documents', 'C:\\Users\\x\\AppData\\Roaming', 'C:\\Program Files', 'C:\\Program Files\\WindowsApps\\Foo', 'C:\\Users\\x\\AppData\\Roaming\\Microsoft', 'D:\\Jogos\\Foo', '', null]) assert.ok(!U.safeFolder(bad, ENV), String(bad));
    assert.ok(U.safeKey('HKCU\\Software\\FooEditor')); assert.ok(U.safeKey('HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{ABC}'));
    for (const bad of ['HKLM\\SOFTWARE', 'HKCU\\Software', 'HKLM\\SYSTEM\\CurrentControlSet', 'HKCU\\Software\\Microsoft', 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', '', null]) assert.ok(!U.safeKey(bad), String(bad));
  });
  await t('desinstalador: restos do programa — forte marcado, fabricante fraco, nada de outros programas', () => {
    const prog = { id: 'a', name: 'Foo Editor Pro 3.1 (x64)', publisher: 'FooCorp Inc.', location: 'C:\\Program Files\\Foo Editor' };
    const dir = (p) => ({ p, n: p.split('\\').pop(), t: 'd' });
    const inv = { folders: ['C:\\Users\\x\\AppData\\Roaming\\FooEditor', 'C:\\Users\\x\\AppData\\Local\\FooCorp', 'C:\\Users\\x\\AppData\\Roaming\\Adobe', 'C:\\Users\\x\\AppData\\Local\\Microsoft', 'C:\\Users\\x\\AppData\\Roaming\\Mozilla'].map(dir),
      regs: [{ p: 'HKCU\\Software\\FooEditor', n: 'FooEditor' }, { p: 'HKCU\\Software\\Microsoft', n: 'Microsoft' }, { p: 'HKCU\\Software\\Other', n: 'Other' }], run: [], services: [{ name: 'FooEditorSvc', display: 'Foo Editor Service', path: 'C:\\Program Files\\Foo Editor\\svc.exe' }, { name: 'Spooler', display: 'Print Spooler', path: 'C:\\Windows\\System32\\spoolsv.exe' }], tasks: [{ name: 'FooEditor Update', path: '\\', exec: 'C:\\Program Files\\Foo Editor\\upd.exe' }, { name: 'MicrosoftEdgeUpdate', path: '\\', exec: 'C:\\Program Files (x86)\\Microsoft\\EdgeUpdate.exe' }] };
    const r = U.matchLeftovers(prog, inv, ENV); const paths = r.map((x) => x.path.toLowerCase());
    assert.ok(paths.includes('c:\\program files\\foo editor')); assert.ok(paths.includes('c:\\users\\x\\appdata\\roaming\\fooeditor')); assert.ok(r.find((x) => x.path === 'C:\\Users\\x\\AppData\\Roaming\\FooEditor').strong);
    const fab = r.find((x) => x.path === 'C:\\Users\\x\\AppData\\Local\\FooCorp'); assert.ok(fab && fab.strong === false, 'pasta do fabricante vem desmarcada');
    for (const p of paths) assert.ok(!/adobe|mozilla|\\microsoft$|spooler|edgeupdate|hkcu\\software\\other/.test(p), 'não toca em: ' + p);
    assert.ok(r.some((x) => x.kind === 'service' && /FooEditorSvc/.test(x.path))); assert.ok(r.some((x) => x.kind === 'task' && /FooEditor Update/.test(x.path))); assert.ok(r.every((x) => x.kind !== 'regkey' || U.safeKey(x.path)));
  });
  await t('desinstalador: nome muito curto/genérico não casa com tudo', () => {
    const k = U.keyTokens({ name: 'App', publisher: 'Microsoft Corporation' }); assert.strictEqual(U.matchName('Application Data', k), null); assert.strictEqual(U.matchName('Microsoft', k), null, 'nunca o fabricante Microsoft');
  });

  const H = R('src/cachehunt.js');
  await t('caches pesados: só pastas de cache; nunca projeto/backup/biblioteca; pasta própria validada', () => {
    assert.ok(H.CACHE_NAME.test('Media Cache Files') && H.CACHE_NAME.test('GPUCache') && H.CACHE_NAME.test('Logs')); assert.ok(!H.CACHE_NAME.test('Projects') && !H.CACHE_NAME.test('Autosave')); assert.ok(H.NEVER_PART.test('Project Backups') && H.NEVER_PART.test('Biblioteca'));
    assert.ok(H.customOk('C:\\Users\\x\\AppData\\Local\\MeuEditor\\Cache', ENV)); for (const bad of ['C:\\', 'C:\\Users\\x', 'C:\\Users\\x\\Documents', 'C:\\Windows', 'C:\\Program Files', '']) assert.ok(!H.customOk(bad, ENV), bad);
  });
  await t('caches pesados: descobre só cache/temp/logs e ignora projeto, backup e biblioteca; app aberto = pulado', async () => {
    const d = tmp(); const mk = (...p) => { fs.mkdirSync(path.join(d, ...p), { recursive: true }); return path.join(d, ...p); }; const cache = mk('Filmora', 'Cache'); mk('Filmora', 'Projects', 'Cache'); mk('Filmora', 'Project Backups'); mk('Filmora', 'Autosave'); mk('Filmora', 'Library'); const logs = mk('Filmora', 'Logs'); mk('Filmora', 'Presets'); fs.writeFileSync(path.join(cache, 'a.tmp'), 'x');
    const found = (await H.discover(d)).sort(); assert.deepStrictEqual(found, [cache, logs].sort(), JSON.stringify(found));
    const on = await H.heavyTargets({ env: ENV, running: new Set(['filmora.exe', 'resolve.exe']), custom: [] }); assert.ok(on.editores_video.skipped.map((x) => x.toLowerCase()).includes('filmora.exe')); assert.deepStrictEqual(on.editores_video.dirs, []);
  });

  const { Notes } = R('src/notes.js');
  await t('notas: salvam em arquivo, sobrevivem a reabrir, têm cópia de segurança e atualizam sem perder', () => {
    const f = path.join(tmp(), 'notas.json'); let n = new Notes({ file: f }); const a = n.save({ body: 'Ideia de vídeo\nmontar setup' }).note; assert.strictEqual(a.title, 'Ideia de vídeo'); n.save({ id: a.id, body: 'Ideia de vídeo\nmontar setup novo' }); n.save({ body: 'Lista de compras' });
    n = new Notes({ file: f }); assert.strictEqual(n.list().length, 2); assert.strictEqual(n.get(a.id).body, 'Ideia de vídeo\nmontar setup novo'); assert.ok(fs.existsSync(f + '.bak'));
    fs.writeFileSync(f, '{corrompido'); n = new Notes({ file: f }); assert.ok(n.list().length >= 1, 'recupera da cópia');
    n.save({ id: a.id, pinned: true }); assert.strictEqual(n.list()[0].id, a.id, 'fixada vem primeiro'); assert.strictEqual(n.delete(a.id), 1); assert.strictEqual(n.get(a.id), null); n.save({ body: 'Lista final' }); assert.ok(/^# Lista final/.test(n.toMarkdown()));
  });
  await t('notas: importa as anotações antigas uma única vez', () => { const f = path.join(tmp(), 'n.json'); const n = new Notes({ file: f }); n.importLegacy([{ id: 'o1', t: 5, text: 'comprar cabo' }]); n.importLegacy([{ id: 'o1', t: 5, text: 'comprar cabo' }]); assert.strictEqual(n.list().length, 1); });

  const { Library, cover } = R('src/library.js');
  await t('SpotTube: playlists, curtidas, recentes, ordem e persistência', () => {
    const f = path.join(tmp(), 'lib.json'); let l = new Library({ file: f }); const A = { id: 'AAAAAAAAAAA', title: 'Evidências', channel: 'Chitãozinho & Xororó - Topic' }, B = { id: 'BBBBBBBBBBB', title: 'Trem Bala', channel: 'Ana Vilela' }, C = { id: 'CCCCCCCCCCC', title: 'Azul', channel: 'Tim Maia' };
    const p = l.create('Foco', [A]); assert.strictEqual(l.add(p.id, B).ok, true); assert.ok(l.add(p.id, B).dup, 'não duplica'); assert.strictEqual(l.addMany(p.id, [C, B]), 1); assert.deepStrictEqual(l.find('foco').tracks.map((t) => t.id), ['AAAAAAAAAAA', 'BBBBBBBBBBB', 'CCCCCCCCCCC']);
    assert.ok(l.move(p.id, 2, 0)); assert.strictEqual(l.find(p.id).tracks[0].id, 'CCCCCCCCCCC'); assert.ok(l.removeTrack(p.id, 'CCCCCCCCCCC')); assert.strictEqual(l.like(A), true); assert.ok(l.isLiked(A.id)); l.like(A, false); assert.ok(!l.isLiked(A.id));
    l.played(A); l.played(B); l.played(A); assert.strictEqual(l.all().recent[0].id, 'AAAAAAAAAAA'); assert.strictEqual(l.all().recent.length, 2); assert.strictEqual(l.topChannels(1)[0].name, 'Chitãozinho & Xororó');
    l = new Library({ file: f }); assert.strictEqual(l.all().playlists[0].tracks.length, 2); assert.ok(l.rename(p.id, 'Treino')); assert.ok(l.find('treino')); assert.strictEqual(l.add('x', { id: 'inválido!' }).ok, false); assert.strictEqual(l.remove(p.id), 1); assert.ok(/^https:\/\/i\.ytimg\.com\/vi\/AAAAAAAAAAA\//.test(cover('AAAAAAAAAAA')));
  });

  const { ClipHistory, processLink, kindOf } = R('src/clipboard.js');
  await t('área de transferência: histórico sem repetir, fixados persistem, pausa, limpar', () => {
    const f = path.join(tmp(), 'c.json'); let c = new ClipHistory({ file: f }); c.ingest('olá'); c.ingest('olá'); c.ingest('https://exemplo.com/a'); assert.strictEqual(c.list().length, 2); assert.strictEqual(kindOf('https://exemplo.com/a'), 'link');
    const id = c.list()[1].id; c.pin(id, true, 'saudação'); c.ingest('segredo123'); c.clear(); assert.strictEqual(c.list().length, 1); c = new ClipHistory({ file: f }); assert.strictEqual(c.list().length, 1); assert.ok(c.list()[0].pinned, 'só o fixado vai para o disco');
    c.paused = true; assert.strictEqual(c.ingest('novo'), null); c.paused = false; c.ignore = 'copiado pelo zeus'; assert.strictEqual(c.ingest('copiado pelo zeus'), null); assert.ok(c.addSnippet('Link na descrição', 'cta').pinned); assert.strictEqual(c.addSnippet('  '), null);
  });
  await t('área de transferência: limpa rastreadores e aplica afiliado só onde há regra', () => {
    const rules = [{ host: 'amazon.com.br', param: 'tag', value: 'xerifetech-20' }];
    const a = processLink('https://www.amazon.com.br/dp/B0ABC?utm_source=x&fbclid=zzz&ref=abc&tag=outro&psc=1', rules); assert.ok(a.ok); const u = new URL(a.link); assert.strictEqual(u.searchParams.get('tag'), 'xerifetech-20'); assert.ok(!u.searchParams.has('utm_source') && !u.searchParams.has('fbclid')); assert.strictEqual(u.searchParams.get('psc'), '1');
    const b = processLink('https://loja.com/p?utm_medium=a&id=7', rules); assert.ok(b.ok && !/utm_/.test(b.link) && /id=7/.test(b.link) && !/tag=/.test(b.link)); assert.strictEqual(processLink('isso não é link', rules).ok, false); assert.strictEqual(processLink('javascript:alert(1)', rules).ok, false);
  });

  const Pf = R('src/profiles.js');
  await t('perfis: padrões, limpeza de passos inválidos e execução com falha isolada', async () => {
    assert.deepStrictEqual(Pf.DEFAULTS.map((p) => p.id), ['gravacao', 'manutencao', 'jogo', 'normal']); const c = Pf.cleanProfile({ name: '  Meu  ', steps: [{ t: 'app', v: 'obs' }, { t: 'hackear', v: 'x' }, null, { t: 'focus', v: 30 }] }); assert.strictEqual(c.name, 'Meu'); assert.deepStrictEqual(c.steps.map((s) => s.t), ['app', 'focus']);
    const calls = []; const d = new Proxy({}, { get: (_o, k) => async (...a) => { calls.push([k, ...a]); if (k === 'openApp') throw new Error('não achei'); return { ok: true }; } });
    const r = await Pf.runProfile({ steps: [{ t: 'app', v: 'obs' }, { t: 'boost' }, { t: 'say', v: 'pronto' }] }, d); assert.ok(calls.some((c) => c[0] === 'boost') && calls.some((c) => c[0] === 'say'), 'um passo falhar não para os outros'); assert.ok(r && (r.message || r.log));
  });

  const O = R('src/organize.js');
  await t('organizar pasta: prévia não mexe, aplica, desfaz; recusa pasta do sistema; renomeia em lote', async () => {
    const d = tmp(); for (const [n, c] of [['foto.png', 'a'], ['video.mp4', 'b'], ['doc.pdf', 'c'], ['setup.exe', 'd'], ['nota.txt', 'e']]) { fs.writeFileSync(path.join(d, n), c); fs.utimesSync(path.join(d, n), new Date(2020, 0, 5), new Date(2020, 0, 5)); }
    await assert.rejects(() => O.preview('C:\\Windows'), /pasta/i); await assert.rejects(() => O.preview('C:\\'), /pasta/i);
    const pv = await O.preview(d, { mode: 'tipo' }); assert.strictEqual(pv.moves.length, 5); assert.ok(fs.existsSync(path.join(d, 'foto.png')), 'prévia não move nada');
    const log = path.join(tmp(), 'u.json'); const ap = await O.apply(pv.moves, { logFile: log }); assert.strictEqual(ap.done, 5); assert.ok(!fs.existsSync(path.join(d, 'foto.png'))); assert.ok(fs.readdirSync(d).every((x) => fs.statSync(path.join(d, x)).isDirectory()));
    const un = await O.undo(log); assert.ok(un.ok); assert.ok(fs.existsSync(path.join(d, 'foto.png')) && fs.existsSync(path.join(d, 'video.mp4')));
    const rp = await O.renamePreview(d, { pattern: 'Arquivo {n}', start: 1, pad: 2, only: 'png, mp4' }); assert.deepStrictEqual(rp.moves.map((m) => path.basename(m.to)).sort(), ['Arquivo 01.png', 'Arquivo 02.mp4'].sort()); assert.ok(fs.existsSync(path.join(d, 'foto.png')));
    const rp2 = await O.renamePreview(d, { pattern: '{nome}', find: 'foto', replace: 'imagem', only: 'png' }); assert.strictEqual(path.basename(rp2.moves[0].to), 'imagem.png');
  });
  await t('organizar pasta: não sobrescreve arquivo existente e pula arquivos recentes', async () => {
    const d = tmp(); fs.writeFileSync(path.join(d, 'a.png'), '1'); fs.utimesSync(path.join(d, 'a.png'), new Date(2020, 1, 1), new Date(2020, 1, 1)); fs.mkdirSync(path.join(d, 'Imagens')); fs.writeFileSync(path.join(d, 'Imagens', 'a.png'), 'outro'); fs.writeFileSync(path.join(d, 'novo.png'), 'agora');
    const pv = await O.preview(d, { mode: 'tipo' }); assert.strictEqual(pv.moves.length, 1); assert.notStrictEqual(path.basename(pv.moves[0].to), 'a.png', 'nome único'); await O.apply(pv.moves, { logFile: path.join(tmp(), 'l.json') }); assert.strictEqual(fs.readFileSync(path.join(d, 'Imagens', 'a.png'), 'utf8'), 'outro'); assert.ok(fs.existsSync(path.join(d, 'novo.png')), 'recente fica');
  });

  const { Reminders } = R('src/reminders.js');
  await t('lembretes: data/hora específicas, passado recusado, repetição por dia, adiar, som/aviso guardados', () => {
    const base = new Date(2026, 5, 10, 8, 0, 0).getTime(); const r = new Reminders({ file: path.join(tmp(), 'r.json'), now: () => base });
    const ok = r.create({ text: 'Dentista', date: '2026-06-12', time: '09:30', sound: false, overlay: true }); assert.ok(ok.ok); assert.strictEqual(ok.item.at, new Date(2026, 5, 12, 9, 30).getTime()); assert.strictEqual(ok.item.sound, false); assert.ok(/12\/06/.test(r.describe(ok.item)), r.describe(ok.item));
    assert.strictEqual(r.create({ text: 'x', date: '2026-06-01', time: '09:00' }).ok, false); assert.strictEqual(r.create({ text: '', date: '2026-06-12', time: '09:00' }).ok, false); assert.strictEqual(r.create({ text: 'sem data' }).ok, false);
    const rep = r.create({ text: 'Água', time: '10:00', days: [1, 3] }); assert.ok(rep.ok && rep.item.repeat.days.join() === '1,3'); const d = new Date(rep.item.at); assert.ok([1, 3].includes(d.getDay()) && d.getHours() === 10);
    const sn = r.snooze(ok.item, 10); assert.strictEqual(sn.at, base + 600000); assert.strictEqual(sn.sound, false, 'adiar mantém o som desligado'); assert.strictEqual(r.create({ text: 'em 10', at: base + 600000 }).item.at, base + 600000);
  });
  await t('lembretes: continuam depois de reiniciar o Zeus (salvos em arquivo)', () => { const f = path.join(tmp(), 'r.json'); const base = Date.now(); let r = new Reminders({ file: f, now: () => base }); r.create({ text: 'Persistir', at: base + 3600000 }); r = new Reminders({ file: f, now: () => base }); assert.ok(r.list().some((i) => i.text === 'Persistir')); });

  const { FocusMode } = R('src/focus.js');
  await t('Modo Foco: silencia, congela, restaura no fim/parada e restaura valores anteriores', async () => {
    const reg = { noc: 1, push: 1 }; const psCalls = []; let nowT = 1000000;
    const psImpl = async (cmd) => { psCalls.push(cmd); if (/Get-ItemProperty/.test(cmd)) return { stdout: `${reg.noc}|${reg.push}` }; const m = cmd.match(/-Value (\d)[\s\S]*?-Value (\d)/); if (m) { reg.noc = +m[1]; reg.push = +m[2]; } return { stdout: 'OK' }; };
    const frozen = []; const procs = { setSuspended: async (p, on) => { frozen.push([p, on]); return { ok: true }; }, list: async () => [{ name: 'chrome', exe: 'chrome.exe', pids: [11], protected: false }], closeNames: async () => [] };
    const f = new FocusMode({ settings: { get: () => ({ focus: {} }) }, procs, psImpl, now: () => nowT }); const ends = []; f.on('end', (e) => ends.push(e));
    const r = await f.start({ minutes: 1, silence: true, suspend: ['chrome.exe'] }); assert.ok(r.ok && f.state().active); assert.strictEqual(f.state().left, 60);
    const s = await f.start({ minutes: 5 }); assert.ok(/já está ligado/.test(s.message)); await f.stop('manual'); assert.ok(!f.state().active); assert.ok(ends.length === 1);
    if (process.platform === 'win32') assert.deepStrictEqual(reg, { noc: 1, push: 1 });
  });

  const Pr = R('src/procs.js');
  await t('processos: protegidos nunca são fechados/congelados; sugeridos são só apps comuns', () => { for (const n of ['explorer', 'svchost.exe', 'lsass', 'winlogon', 'dwm', 'System']) assert.ok(Pr.isProtected(n), n); assert.ok(!Pr.isProtected('chrome')); assert.ok(Pr.SUGGESTED_CLOSE.every((x) => !Pr.isProtected(x))); });

  // intents e ferramentas novas
  const { parseIntent } = R('src/intents.js');
  await t('intents 1.9: boost, foco, perfis, desinstalar, congelar, drivers, painel, playlists', () => {
    const k = (s) => { const r = parseIntent(s, { name: 'Zeus' }); return r && (r.tool || r.type || r.name) ? JSON.stringify(r) : JSON.stringify(r); };
    for (const [q, w] of [['faz um boost no pc', /boost/], ['liga o modo foco por 45 minutos', /foco/i], ['ativa o modo gravação', /perfil/], ['desinstala o filmora', /desinstalar/], ['congela o chrome', /suspender/], ['atualiza os drivers', /drivers/], ['mostra o painel flutuante', /painel/]]) assert.ok(w.test(k(q)), q + ' → ' + k(q));
  });
  await t('ferramentas 1.9 carregam e têm nomes únicos', () => {
    const { buildTools } = R('src/tools/index.js'); const noop = async () => ({ ok: true }); const d = new Proxy({ settings: { get: () => ({ clean: { custom: [] }, boost: {}, focus: {}, profiles: [] }) } }, { get: (o, k) => (k in o ? o[k] : noop) }); const tl = buildTools(d); const names = (tl.list ? tl.list() : tl.defs || Object.keys(tl.map || tl)).map((x) => x.name || x);
    assert.ok(names.length >= 60); assert.strictEqual(new Set(names).size, names.length); for (const n of ['boost', 'modo_foco', 'suspender_apps', 'perfil', 'desinstalar_programa', 'inicializacao', 'drivers', 'painel_hardware', 'organizar_pasta', 'gerar_script', 'anotar']) assert.ok(names.includes(n), n);
  });


  await t('IPC: todo canal que a interface usa está liberado no preload e tem quem responda no main', () => {
    const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); const pre = rd('preload.js'); const set = (name) => new Set([...pre.match(new RegExp(name + ' = new Set\\(\\[([\\s\\S]*?)\\]\\)'))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
    const INV = set('INVOKE'), SEND = set('SEND'), ON = set('ON'); const main = rd('main.js') + rd('src/ipcx.js');
    const used = { invoke: new Set(), send: new Set(), on: new Set() };
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'renderer')).filter((x) => x.endsWith('.js'))) { const c = rd('renderer/' + f); for (const m of c.matchAll(/api\.invoke\('([^']+)'/g)) used.invoke.add(m[1]); for (const m of c.matchAll(/api\.send\('([^']+)'/g)) used.send.add(m[1]); for (const m of c.matchAll(/api\.on\('([^']+)'/g)) used.on.add(m[1]); }
    const miss = (a, b) => [...a].filter((x) => !b.has(x) && !/^x:/.test(x)); assert.deepStrictEqual(miss(used.invoke, INV), [], 'invoke fora do preload'); assert.deepStrictEqual(miss(used.send, SEND), [], 'send fora do preload'); assert.deepStrictEqual(miss(used.on, ON), [], 'on fora do preload');
    const handled = (ch) => main.includes(`H('${ch}'`) || main.includes(`ipcMain.handle('${ch}'`) || main.includes(`handle('${ch}'`); const noH = [...INV].filter((c) => !handled(c)); assert.deepStrictEqual(noH, [], 'sem handler: ' + noH.join(', '));
    const sent = (ch) => main.includes(`'${ch}'`); assert.deepStrictEqual([...SEND].filter((c) => !sent(c)), [], 'send sem ipcMain.on');
  });

  console.log(`unit19: ${pass} ok, ${fail} falhas`); if (fail) { console.log(failures.map((f) => ' ✗ ' + f).join('\n')); process.exit(1); }
})();
