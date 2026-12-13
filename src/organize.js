'use strict';
// Organizar pasta por tipo/data e renomear em lote. Sempre mostra a prévia antes, nunca apaga nada e guarda o desfazer.
const fs = require('fs'); const fsp = fs.promises; const path = require('path');

const CATS = { 'Imagens': 'jpg jpeg png gif webp bmp tif tiff heic avif svg ico raw cr2 nef psd', 'Vídeos': 'mp4 mkv mov avi wmv flv webm m4v mpg mpeg 3gp ts', 'Áudios': 'mp3 wav flac aac ogg m4a wma opus mid', 'Documentos': 'pdf doc docx xls xlsx ppt pptx txt rtf odt ods csv md epub json xml', 'Compactados': 'zip rar 7z tar gz bz2 xz iso img', 'Programas': 'exe msi msix apk appx bat cmd ps1 jar', '3D e impressão': 'stl 3mf obj gcode fbx blend step stp glb gltf', 'Fontes': 'ttf otf woff woff2' };
const BY_EXT = {}; for (const [c, l] of Object.entries(CATS)) for (const e of l.split(' ')) BY_EXT[e] = c;
const SKIP_EXT = new Set(['crdownload', 'part', 'tmp', 'partial', 'download', 'opdownload', 'lnk', 'ini', 'db']);
const catOf = (name) => { const e = path.extname(name).slice(1).toLowerCase(); return BY_EXT[e] || 'Outros'; };
const MESES = ['01-janeiro', '02-fevereiro', '03-março', '04-abril', '05-maio', '06-junho', '07-julho', '08-agosto', '09-setembro', '10-outubro', '11-novembro', '12-dezembro'];

// pasta aceitável: caminho absoluto, fora da raiz do disco e de pastas do sistema
function safeDir(dir, env = process.env) {
  if (!dir || !path.isAbsolute(dir)) return false; const n = path.resolve(dir).replace(/[\\/]+$/, '');
  if (/^[a-z]:$/i.test(n) || n === '/' || n.split(/[\\/]/).filter(Boolean).length < 2) return false;
  if (/^[a-z]:[\\/](windows|program files|program files \(x86\)|programdata)([\\/]|$)/i.test(n)) return false;
  const home = env.USERPROFILE || env.HOME || ''; if (home && path.resolve(home) === n) return false; return true;
}
function uniqueName(dir, name, taken) { const ext = path.extname(name), base = path.basename(name, ext); let n = name, i = 2; while (taken.has(path.join(dir, n).toLowerCase()) || fs.existsSync(path.join(dir, n))) n = `${base} (${i++})${ext}`; taken.add(path.join(dir, n).toLowerCase()); return n; }
async function preview(dir, { mode = 'tipo', now = Date.now(), minAgeMs = 120000 } = {}) {
  if (!safeDir(dir)) throw new Error('Escolha uma pasta (não vale o disco inteiro nem pastas do Windows).');
  const ents = await fsp.readdir(dir, { withFileTypes: true }); const moves = []; const taken = new Set(); let skipped = 0;
  for (const e of ents) {
    if (!e.isFile()) continue; const ext = path.extname(e.name).slice(1).toLowerCase(); if (SKIP_EXT.has(ext) || e.name.startsWith('.') || /^desktop\.ini$/i.test(e.name)) { skipped++; continue; }
    let st; try { st = await fsp.stat(path.join(dir, e.name)); } catch { continue; } if (now - st.mtimeMs < minAgeMs) { skipped++; continue; }
    const d = new Date(st.mtimeMs); const parts = []; if (mode === 'tipo' || mode === 'tipo-data') parts.push(catOf(e.name)); if (mode === 'data' || mode === 'tipo-data') parts.push(String(d.getFullYear()), MESES[d.getMonth()]);
    const sub = path.join(dir, ...parts); const name = uniqueName(sub, e.name, taken); moves.push({ from: path.join(dir, e.name), to: path.join(sub, name), size: st.size, group: parts.join(' / ') });
  }
  return { moves, skipped, summary: summarize(moves) };
}
function summarize(moves) { const g = {}; for (const m of moves) g[m.group] = (g[m.group] || 0) + 1; return Object.entries(g).map(([k, v]) => ({ group: k, count: v })); }
async function apply(moves, { logFile } = {}) {
  const done = []; const failed = [];
  for (const m of moves || []) {
    try { if (!safeDir(path.dirname(m.from)) || !safeDir(path.dirname(m.to))) throw new Error('caminho não permitido'); if (!fs.existsSync(m.from)) throw new Error('arquivo não existe mais'); if (fs.existsSync(m.to)) throw new Error('já existe um arquivo com esse nome'); await fsp.mkdir(path.dirname(m.to), { recursive: true }); await fsp.rename(m.from, m.to); done.push({ from: m.from, to: m.to }); }
    catch (e) { failed.push({ ...m, error: String(e.message || e) }); }
  }
  if (logFile && done.length) { try { fs.writeFileSync(logFile, JSON.stringify({ at: Date.now(), moves: done })); } catch {} }
  return { done: done.length, failed, moves: done };
}
async function undo(logFile) {
  let j; try { j = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch { return { ok: false, message: 'Não há nada para desfazer.' }; }
  let n = 0, bad = 0; for (const m of [...j.moves].reverse()) { try { if (fs.existsSync(m.to) && !fs.existsSync(m.from)) { await fsp.mkdir(path.dirname(m.from), { recursive: true }); await fsp.rename(m.to, m.from); n++; } else bad++; } catch { bad++; } }
  // tira pastas que ficaram vazias
  const dirs = new Set(j.moves.map((m) => path.dirname(m.to))); for (const d of dirs) { try { await fsp.rmdir(d); } catch {} try { await fsp.rmdir(path.dirname(d)); } catch {} }
  try { fs.unlinkSync(logFile); } catch {} return { ok: true, message: `Desfeito: ${n} arquivo${n === 1 ? '' : 's'} de volta${bad ? ` (${bad} não deu para voltar)` : ''}.` };
}
// renomear em lote: modelo com {n} número, {nome} nome original, {data} data do arquivo
async function renamePreview(dir, { pattern = '{nome}', prefix = '', start = 1, pad = 2, only = '', find = '', replace = '' } = {}) {
  if (!safeDir(dir)) throw new Error('Escolha uma pasta (não vale o disco inteiro nem pastas do Windows).');
  const ents = (await fsp.readdir(dir, { withFileTypes: true })).filter((e) => e.isFile() && !e.name.startsWith('.') && !/^desktop\.ini$/i.test(e.name)); const exts = String(only || '').toLowerCase().split(/[ ,;]+/).map((x) => x.replace(/^\./, '')).filter(Boolean);
  const list = ents.filter((e) => !exts.length || exts.includes(path.extname(e.name).slice(1).toLowerCase())).map((e) => e.name).sort((a, b) => a.localeCompare(b, 'fr-FR', { numeric: true }));
  const out = []; const taken = new Set(list.map((x) => x.toLowerCase())); let n = Number(start) || 1;
  for (const name of list) {
    const ext = path.extname(name), base = path.basename(name, ext); let st = null; try { st = await fsp.stat(path.join(dir, name)); } catch {}
    const d = st ? new Date(st.mtimeMs) : new Date(); const data = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let nb = String(pattern).replace(/\{n\}/g, String(n).padStart(Math.max(1, Math.min(6, Number(pad) || 1)), '0')).replace(/\{nome\}/g, base).replace(/\{data\}/g, data); if (find) nb = nb.split(find).join(replace || '');
    nb = (String(prefix) + nb).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 120) || base; n++;
    let target = nb + ext; if (target !== name) { let i = 2; while (taken.has(target.toLowerCase())) target = `${nb} (${i++})${ext}`; taken.delete(name.toLowerCase()); taken.add(target.toLowerCase()); }
    if (target !== name) out.push({ from: path.join(dir, name), to: path.join(dir, target), group: 'renomear' });
  }
  return { moves: out, skipped: list.length - out.length, summary: [{ group: 'renomear', count: out.length }] };
}
module.exports = { preview, apply, undo, renamePreview, safeDir, catOf, CATS };
