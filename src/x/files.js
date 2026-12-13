'use strict';
// Arquivos: busca instantânea (índice próprio), duplicados, espaço em disco, regras de organização, cofre cifrado, backup, ZIP e limpeza de metadados.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const zlib = require('zlib');
const Z = require('./zip'); const { fold } = require('./devtools');
const tick = () => new Promise((r) => setImmediate(r));
const SKIP_DIRS = /^(node_modules|\.git|\.svn|\$recycle\.bin|system volume information|windows|appdata|programdata|\.cache|__pycache__|\.gradle|\.npm|\.vscode)$/i;

// ---------------- busca instantânea
class FileIndex {
  constructor({ cap = 400000 } = {}) { this.cap = cap; this.items = []; this.building = false; this.builtAt = 0; this.roots = []; this.cancel = false; }
  async build(roots, { onProgress } = {}) {
    if (this.building) return { ok: false, message: 'Já estou indexando.' }; this.building = true; this.cancel = false; this.roots = roots.slice(); const out = []; let n = 0;
    const walk = async (dir, depth) => {
      if (this.cancel || out.length >= this.cap || depth > 12) return; let d; try { d = await fs.promises.opendir(dir); } catch { return; }
      const subs = []; try { for await (const e of d) { if (out.length >= this.cap) break; if (e.name.startsWith('.') && e.isDirectory()) continue; const p = path.join(dir, e.name); if (e.isDirectory()) { if (!SKIP_DIRS.test(e.name)) subs.push(p); out.push({ p, n: fold(e.name).toLowerCase(), d: 1 }); } else if (e.isFile()) { let st = null; try { st = await fs.promises.stat(p); } catch {} out.push({ p, n: fold(e.name).toLowerCase(), s: st ? st.size : 0, m: st ? Math.round(st.mtimeMs) : 0 }); } if (++n % 400 === 0) { if (onProgress) onProgress(out.length); await tick(); } } } catch {}
      for (const s of subs) await walk(s, depth + 1);
    };
    try { for (const r of roots) await walk(r, 0); this.items = out; this.builtAt = Date.now(); } finally { this.building = false; }
    return { ok: true, count: out.length };
  }
  stop() { this.cancel = true; }
  search(q, { limit = 80, kind = '' } = {}) {
    const toks = fold(String(q || '')).toLowerCase().split(/\s+/).filter(Boolean); if (!toks.length) return [];
    const exts = { img: 'jpg jpeg png gif webp bmp svg heic', doc: 'pdf doc docx txt md odt rtf xls xlsx ppt pptx csv', video: 'mp4 mkv mov avi webm', audio: 'mp3 wav flac m4a ogg', zip: 'zip rar 7z', exe: 'exe msi bat ps1' }[kind]; const set = exts ? new Set(exts.split(' ')) : null;
    const res = []; for (const it of this.items) { if (set && (it.d || !set.has(path.extname(it.n).slice(1)))) continue; let ok = true, score = 0; for (const t of toks) { const i = it.n.indexOf(t); if (i < 0) { if (fold(it.p).toLowerCase().indexOf(t) < 0) { ok = false; break; } score += 40; } else score += i === 0 ? 0 : /[^a-z0-9]/.test(it.n[i - 1]) ? 4 : 12; } if (!ok) continue; score += it.n.length * 0.15 + (it.d ? 3 : 0); res.push({ it, score }); }
    res.sort((a, b) => a.score - b.score || (b.it.m || 0) - (a.it.m || 0)); return res.slice(0, limit).map((r) => ({ p: r.it.p, name: path.basename(r.it.p), dir: path.dirname(r.it.p), dirItem: !!r.it.d, size: r.it.s || 0, m: r.it.m || 0 }));
  }
}

// ---------------- duplicados
async function hashFile(p, { partial = false } = {}) {
  const h = crypto.createHash('sha1');
  if (partial) { const fd = await fs.promises.open(p, 'r'); try { const st = await fd.stat(); const b = Buffer.alloc(65536); let r = await fd.read(b, 0, 65536, 0); h.update(b.slice(0, r.bytesRead)); if (st.size > 131072) { r = await fd.read(b, 0, 65536, st.size - 65536); h.update(b.slice(0, r.bytesRead)); } } finally { await fd.close(); } return h.digest('hex'); }
  return new Promise((res, rej) => { const rs = fs.createReadStream(p); rs.on('data', (c) => h.update(c)); rs.on('end', () => res(h.digest('hex'))); rs.on('error', rej); });
}
async function walkFiles(dir, { minSize = 0, cap = 300000, onFile } = {}) {
  const out = []; let n = 0; const rec = async (d, depth) => { if (depth > 14 || out.length >= cap) return; let it; try { it = await fs.promises.opendir(d); } catch { return; } const subs = []; try { for await (const e of it) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!SKIP_DIRS.test(e.name)) subs.push(p); } else if (e.isFile()) { let st; try { st = await fs.promises.stat(p); } catch { continue; } if (st.size >= minSize) { out.push({ p, s: st.size, m: st.mtimeMs }); if (onFile) onFile(out.length); } if (++n % 300 === 0) await tick(); } } } catch {} for (const s of subs) await rec(s, depth + 1); }; await rec(dir, 0); return out;
}
async function findDuplicates(dirs, { minSize = 1024, onProgress, isCancelled = () => false } = {}) {
  let all = []; for (const d of dirs) { all = all.concat(await walkFiles(d, { minSize, onFile: (n) => onProgress && onProgress({ phase: 'lendo', n }) })); if (isCancelled()) return { groups: [], cancelled: true }; }
  const bySize = new Map(); for (const f of all) { (bySize.get(f.s) || bySize.set(f.s, []).get(f.s)).push(f); }
  const groups = []; let k = 0; const cand = [...bySize.values()].filter((l) => l.length > 1);
  for (const l of cand) {
    const part = new Map(); for (const f of l) { try { const h = await hashFile(f.p, { partial: true }); (part.get(h) || part.set(h, []).get(h)).push(f); } catch {} if (isCancelled()) return { groups: [], cancelled: true }; }
    for (const pl of part.values()) { if (pl.length < 2) continue; const full = new Map(); for (const f of pl) { try { const h = await hashFile(f.p); (full.get(h) || full.set(h, []).get(h)).push(f); } catch {} } for (const fl of full.values()) if (fl.length > 1) groups.push({ size: fl[0].s, files: fl.sort((a, b) => a.m - b.m).map((f) => ({ p: f.p, m: Math.round(f.m) })) }); }
    if (++k % 20 === 0) { if (onProgress) onProgress({ phase: 'comparando', n: k, total: cand.length }); await tick(); }
  }
  groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1));
  return { groups, wasted: groups.reduce((t, g) => t + g.size * (g.files.length - 1), 0), scanned: all.length };
}

// ---------------- espaço em disco: tamanho por subpasta + maiores arquivos
async function diskUsage(dir, { top = 25, maxMs = 25000, onProgress } = {}) {
  const t0 = Date.now(); const children = new Map(); const big = []; let total = 0, n = 0, partial = false;
  const rec = async (d, bucket, depth) => {
    if (Date.now() - t0 > maxMs) { partial = true; return; } let it; try { it = await fs.promises.opendir(d); } catch { return; }
    try { for await (const e of it) { const p = path.join(d, e.name); if (e.isSymbolicLink()) continue; if (e.isDirectory()) { await rec(p, bucket || p, depth + 1); } else if (e.isFile()) { let st; try { st = await fs.promises.stat(p); } catch { continue; } total += st.size; const key = bucket || '(arquivos soltos)'; children.set(key, (children.get(key) || 0) + st.size); if (st.size > 5e7) { big.push({ p, s: st.size }); if (big.length > 400) { big.sort((a, b) => b.s - a.s); big.length = 200; } } if (++n % 400 === 0) { if (onProgress) onProgress({ files: n, total }); await tick(); } } } } catch {}
  };
  await rec(dir, null, 0); big.sort((a, b) => b.s - a.s);
  return { dir, total, files: n, partial, folders: [...children.entries()].map(([p, s]) => ({ p, name: p === '(arquivos soltos)' ? p : path.basename(p), s })).sort((a, b) => b.s - a.s).slice(0, top), biggest: big.slice(0, top) };
}

// ---------------- regras de organização automática
function matchRule(rule, name, st) {
  const ext = path.extname(name).slice(1).toLowerCase(); if (rule.ext) { const l = String(rule.ext).toLowerCase().split(/[ ,;.]+/).filter(Boolean); if (!l.includes(ext)) return false; }
  if (rule.contains) { const l = fold(String(rule.contains)).toLowerCase().split(/[,;]+/).map((x) => x.trim()).filter(Boolean); const n = fold(name).toLowerCase(); if (!l.some((x) => n.includes(x))) return false; }
  if (rule.minMB && st.size < rule.minMB * 1048576) return false; if (rule.olderDays && Date.now() - st.mtimeMs < rule.olderDays * 86400000) return false; return true;
}
const MES = ['01-janeiro', '02-fevereiro', '03-março', '04-abril', '05-maio', '06-junho', '07-julho', '08-agosto', '09-setembro', '10-outubro', '11-novembro', '12-dezembro'];
async function ruleMoves(dir, rules, { minAgeMs = 120000, safeDir } = {}) {
  const moves = []; const taken = new Set(); const ents = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of ents) {
    if (!e.isFile() || e.name.startsWith('.') || /^desktop\.ini$/i.test(e.name) || /\.(crdownload|part|tmp|partial|download|opdownload)$/i.test(e.name)) continue; let st; try { st = await fs.promises.stat(path.join(dir, e.name)); } catch { continue; } if (Date.now() - st.mtimeMs < minAgeMs) continue;
    for (const r of rules || []) {
      if (!r || r.on === false || !r.dest || !matchRule(r, e.name, st)) continue; let dest = path.resolve(String(r.dest)); if (r.byMonth) { const d = new Date(st.mtimeMs); dest = path.join(dest, String(d.getFullYear()), MES[d.getMonth()]); } if (safeDir && !safeDir(dest)) continue; if (path.resolve(dest) === path.resolve(dir)) continue;
      let name = e.name; const ext = path.extname(name), base = path.basename(name, ext); let i = 2; while (taken.has(path.join(dest, name).toLowerCase()) || fs.existsSync(path.join(dest, name))) name = `${base} (${i++})${ext}`; taken.add(path.join(dest, name).toLowerCase());
      moves.push({ from: path.join(dir, e.name), to: path.join(dest, name), size: st.size, group: r.name || path.basename(dest) }); break;
    }
  }
  return moves;
}

// ---------------- cofre: arquivos cifrados com senha (AES-256-GCM + scrypt)
const MAGIC = Buffer.from('ZVLT1');
function deriveKey(pw, salt) { return crypto.scryptSync(String(pw), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }); }
async function encryptFile(src, pw, { dest, onProgress } = {}) {
  if (!pw || String(pw).length < 4) throw new Error('Use uma senha com pelo menos 4 caracteres.'); const st = fs.statSync(src); if (!st.isFile()) throw new Error('Escolha um arquivo.');
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12); const key = deriveKey(pw, salt); const verifier = crypto.createHmac('sha256', key).update('zeus-vault').digest().slice(0, 16); const name = Buffer.from(path.basename(src), 'utf8');
  const out = dest || src + '.zvault'; const tmp = out + '.part'; const ws = fs.createWriteStream(tmp); const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const nl = Buffer.alloc(2); nl.writeUInt16LE(name.length); ws.write(Buffer.concat([MAGIC, salt, iv, verifier, nl, name])); let done = 0;
  await new Promise((res, rej) => { const rs = fs.createReadStream(src); rs.on('data', (ch) => { done += ch.length; if (onProgress) onProgress(done / Math.max(1, st.size)); }); rs.pipe(c).pipe(ws, { end: false }); c.on('end', () => { ws.end(c.getAuthTag(), res); }); rs.on('error', rej); c.on('error', rej); ws.on('error', rej); });
  fs.renameSync(tmp, out); return { out, size: fs.statSync(out).size };
}
function readHeader(fd) { const h = Buffer.alloc(5 + 16 + 12 + 16 + 2); fs.readSync(fd, h, 0, h.length, 0); if (!h.slice(0, 5).equals(MAGIC)) throw new Error('Esse arquivo não foi criado pelo cofre do Assistant Lago.'); const nl = h.readUInt16LE(h.length - 2); const nb = Buffer.alloc(nl); fs.readSync(fd, nb, 0, nl, h.length); return { salt: h.slice(5, 21), iv: h.slice(21, 33), verifier: h.slice(33, 49), name: nb.toString('utf8'), start: h.length + nl }; }
async function decryptFile(src, pw, destDir) {
  const fd = fs.openSync(src, 'r'); let hd; try { hd = readHeader(fd); const size = fs.fstatSync(fd).size; const key = deriveKey(pw, hd.salt); const ver = crypto.createHmac('sha256', key).update('zeus-vault').digest().slice(0, 16); if (!crypto.timingSafeEqual(ver, hd.verifier)) throw new Error('Senha errada.');
    const tag = Buffer.alloc(16); fs.readSync(fd, tag, 0, 16, size - 16); const d = crypto.createDecipheriv('aes-256-gcm', key, hd.iv); d.setAuthTag(tag); fs.mkdirSync(destDir, { recursive: true }); const base = path.basename(hd.name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') || 'arquivo'; let out = path.join(destDir, base); let i = 2; while (fs.existsSync(out)) out = path.join(destDir, `${path.basename(base, path.extname(base))} (${i++})${path.extname(base)}`);
    const tmp = out + '.part'; await new Promise((res, rej) => { const rs = fs.createReadStream(src, { start: hd.start, end: size - 17 }); const ws = fs.createWriteStream(tmp); rs.pipe(d).pipe(ws); ws.on('finish', res); d.on('error', () => rej(new Error('Arquivo alterado ou corrompido.'))); rs.on('error', rej); ws.on('error', rej); }).catch((e) => { try { fs.unlinkSync(tmp); } catch {} throw e; });
    fs.renameSync(tmp, out); return { out };
  } finally { fs.closeSync(fd); }
}

// ---------------- backup
const globRe = (g) => new RegExp('^' + String(g).trim().replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
async function runBackup(job, { onProgress, isCancelled = () => false, now = new Date() } = {}) {
  if (!job.dest || !job.src || !job.src.length) throw new Error('Escolha o que copiar e para onde.'); const dest = path.resolve(job.dest); const excl = String(job.exclude || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map(globRe);
  for (const s of job.src) if (path.resolve(dest).toLowerCase().startsWith(path.resolve(s).toLowerCase() + path.sep)) throw new Error('O destino não pode ficar dentro da pasta de origem.');
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  fs.mkdirSync(dest, { recursive: true }); const res = { copied: 0, skipped: 0, bytes: 0, errors: [], mode: job.mode };
  if (job.mode === 'zip') {
    let items = []; for (const s of job.src) { const st = fs.statSync(s); items = items.concat(st.isDirectory() ? Z.walk(s).filter((i) => !excl.some((r) => r.test(path.basename(i.abs)))) : [{ abs: s, name: path.basename(s) }]); }
    const out = path.join(dest, `${String(job.name || 'backup').replace(/[<>:"/\\|?*]/g, '_')}_${stamp}.zip`); const r = await Z.zipToFile(out, items, { onProgress: (p) => onProgress && onProgress({ done: p.done, total: p.total, name: p.name }) }); res.copied = r.files; res.bytes = r.bytes; res.out = out;
    if (job.keep > 0) { const pre = String(job.name || 'backup').replace(/[<>:"/\\|?*]/g, '_') + '_'; const old = fs.readdirSync(dest).filter((f) => f.startsWith(pre) && f.endsWith('.zip')).sort(); while (old.length > job.keep) { try { fs.unlinkSync(path.join(dest, old.shift())); } catch { break; } } }
    return res;
  }
  for (const s of job.src) {
    const st = fs.statSync(s); const base = path.basename(s) || 'unidade'; const target = path.join(dest, base);
    const files = st.isDirectory() ? await walkFiles(s, { cap: 1e6 }) : [{ p: s, s: st.size, m: st.mtimeMs }]; let n = 0;
    for (const f of files) {
      if (isCancelled()) { res.cancelled = true; return res; } if (excl.some((r) => r.test(path.basename(f.p)))) { res.skipped++; continue; }
      const rel = st.isDirectory() ? path.relative(s, f.p) : path.basename(f.p); const to = st.isDirectory() ? path.join(target, rel) : path.join(dest, rel);
      try { let ds = null; try { ds = fs.statSync(to); } catch {} if (ds && ds.size === f.s && Math.abs(ds.mtimeMs - f.m) < 2500) { res.skipped++; continue; } fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(f.p, to); fs.utimesSync(to, new Date(), new Date(f.m)); res.copied++; res.bytes += f.s; } catch (e) { res.errors.push(path.basename(f.p) + ': ' + (e.code || e.message)); }
      if (++n % 50 === 0) { if (onProgress) onProgress({ done: n, total: files.length }); await tick(); }
    }
    if (job.mode === 'espelho' && st.isDirectory()) { // arquivos que sumiram da origem vão para _removidos (nunca são apagados)
      const keep = new Set(files.map((f) => path.relative(s, f.p).toLowerCase())); const bin = path.join(dest, '_removidos', stamp, base); const old = await walkFiles(target, { cap: 1e6 }).catch(() => []);
      for (const o of old) { const rel = path.relative(target, o.p); if (!keep.has(rel.toLowerCase())) { try { const to = path.join(bin, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(o.p, to); res.moved = (res.moved || 0) + 1; } catch {} } }
    }
  }
  return res;
}
function backupDue(job, now = new Date(), last = job.lastRun || 0) {
  const sc = job.schedule || {}; if (!sc.type || sc.type === 'manual') return false; const [h, m] = String(sc.time || '02:00').split(':').map(Number); const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  if (now < at) return false; if (last >= at.getTime()) return false; if (sc.type === 'weekly' && !(sc.days || [1]).includes(now.getDay())) return false; return true;
}

// ---------------- compactar / extrair
async function compress(paths, out, { onProgress } = {}) {
  let items = []; for (const p of paths) { const st = fs.statSync(p); if (st.isDirectory()) items = items.concat(Z.walk(p)); else items.push({ abs: p, name: path.basename(p) }); }
  if (!items.length) throw new Error('Nada para compactar.'); return Z.zipToFile(out, items, { onProgress });
}

// ---------------- metadados (fotos, PNG, Office)
function stripJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error('JPEG inválido.'); const out = [b.slice(0, 2)]; let i = 2; let removed = 0;
  while (i + 4 <= b.length) { if (b[i] !== 0xff) break; const m = b[i + 1]; if (m === 0xda) { out.push(b.slice(i)); i = b.length; break; } if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { out.push(b.slice(i, i + 2)); i += 2; continue; } const len = b.readUInt16BE(i + 2); const seg = b.slice(i, i + 2 + len); const keep = !(m === 0xe1 || m === 0xed || m === 0xfe || (m >= 0xe3 && m <= 0xef && m !== 0xee)); if (keep) out.push(seg); else removed += seg.length; i += 2 + len; }
  if (i < b.length) out.push(b.slice(i)); return { data: Buffer.concat(out), removed };
}
function stripPng(b) {
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG inválido.'); const out = [b.slice(0, 8)]; let i = 8, removed = 0; const DROP = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);
  while (i + 12 <= b.length) { const len = b.readUInt32BE(i); const type = b.slice(i + 4, i + 8).toString('latin1'); const chunk = b.slice(i, i + 12 + len); if (DROP.has(type)) removed += chunk.length; else out.push(chunk); i += 12 + len; if (type === 'IEND') break; }
  return { data: Buffer.concat(out), removed };
}
function exifInfo(b) { // fabricante, modelo, data e se há GPS
  const r = { gps: false }; try {
    let i = 2; while (i + 4 < b.length && b[i] === 0xff) { const m = b[i + 1]; const len = b.readUInt16BE(i + 2); if (m === 0xe1 && b.slice(i + 4, i + 10).toString('latin1') === 'Exif\0\0') { const t = i + 10; const le = b.slice(t, t + 2).toString() === 'II'; const u16 = (o) => (le ? b.readUInt16LE(t + o) : b.readUInt16BE(t + o)); const u32 = (o) => (le ? b.readUInt32LE(t + o) : b.readUInt32BE(t + o)); const ifd = u32(4); const n = u16(ifd);
        for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; const tag = u16(e); const cnt = u32(e + 4); const off = cnt > 4 ? u32(e + 8) : e + 8; const s = () => b.slice(t + off, t + off + Math.max(0, cnt - 1)).toString('latin1'); if (tag === 0x010f) r.make = s(); else if (tag === 0x0110) r.model = s(); else if (tag === 0x0132) r.date = s(); else if (tag === 0x8825) r.gps = true; } break; } if (m === 0xda) break; i += 2 + len; }
  } catch {} return r;
}
function stripOffice(file, out) {
  const items = Z.readDirectory(file); const keep = []; let removed = 0;
  for (const it of items) { if (it.dir) continue; let data = Z.readEntry(file, it); if (/^docProps\/core\.xml$/i.test(it.name)) { data = Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"/>'); removed++; } else if (/^docProps\/app\.xml$/i.test(it.name)) { data = Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>'); removed++; } else if (/^docProps\/custom\.xml$/i.test(it.name)) { removed++; continue; } keep.push({ name: it.name, data }); }
  fs.writeFileSync(out, Z.zipBuffer(keep)); return { removed };
}
module.exports = { FileIndex, findDuplicates, hashFile, walkFiles, diskUsage, matchRule, ruleMoves, encryptFile, decryptFile, runBackup, backupDue, compress, stripJpeg, stripPng, exifInfo, stripOffice, SKIP_DIRS };
