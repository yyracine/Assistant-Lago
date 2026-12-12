'use strict';
// ZIP sem dependências: escreve (em memória ou em streaming para arquivos grandes) e lê/extrai com proteção contra "zip slip".
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf, crc = 0) { let c = (crc ^ 0xffffffff) >>> 0; for (let i = 0; i < buf.length; i++) c = T[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function dosTime(d) { d = d || new Date(); return { t: ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, d: ((Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff }; }
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff); return b; }; const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const cleanName = (n) => String(n).replace(/\\/g, '/').replace(/^\/+/, '');

// ---- em memória (docx, pequenos pacotes)
function zipBuffer(entries) {
  const parts = []; const cds = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(cleanName(e.name), 'utf8'); const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8'); const crc = crc32(raw);
    const def = e.store ? null : zlib.deflateRawSync(raw, { level: 6 }); const useDef = def && def.length < raw.length; const data = useDef ? def : raw; const method = useDef ? 8 : 0; const dt = dosTime(e.mtime);
    const lh = Buffer.concat([u32(0x04034b50), u16(20), u16(0x0800), u16(method), u16(dt.t), u16(dt.d), u32(crc), u32(data.length), u32(raw.length), u16(name.length), u16(0), name]);
    parts.push(lh, data);
    cds.push(Buffer.concat([u32(0x02014b50), u16(0x031e), u16(20), u16(0x0800), u16(method), u16(dt.t), u16(dt.d), u32(crc), u32(data.length), u32(raw.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off), name]));
    off += lh.length + data.length;
  }
  const cd = Buffer.concat(cds); const end = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cd.length), u32(off), u16(0)]);
  return Buffer.concat([...parts, cd, end]);
}

// ---- streaming: items = [{ abs, name }] → arquivo .zip (nada grande fica na memória)
async function zipToFile(out, items, { onProgress, level = 6, signal } = {}) {
  const fd = fs.openSync(out, 'w'); let off = 0; const cds = []; let n = 0;
  const w = (b) => { fs.writeSync(fd, b); off += b.length; };
  try {
    for (const it of items) {
      if (signal && signal.aborted) throw new Error('cancelado');
      let st; try { st = fs.statSync(it.abs); } catch { continue; } if (!st.isFile()) continue;
      const name = Buffer.from(cleanName(it.name), 'utf8'); const dt = dosTime(st.mtime); const start = off;
      w(Buffer.concat([u32(0x04034b50), u16(20), u16(0x0808), u16(8), u16(dt.t), u16(dt.d), u32(0), u32(0), u32(0), u16(name.length), u16(0), name]));
      let crc = 0, usize = 0, csize = 0;
      await new Promise((res, rej) => {
        const rs = fs.createReadStream(it.abs); const df = zlib.createDeflateRaw({ level });
        rs.on('data', (c) => { crc = crc32(c, crc); usize += c.length; }); df.on('data', (c) => { w(c); csize += c.length; });
        rs.on('error', rej); df.on('error', rej); df.on('end', res); rs.pipe(df);
      });
      w(Buffer.concat([u32(0x08074b50), u32(crc), u32(csize), u32(usize)]));
      cds.push(Buffer.concat([u32(0x02014b50), u16(0x031e), u16(20), u16(0x0808), u16(8), u16(dt.t), u16(dt.d), u32(crc), u32(csize), u32(usize), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(start), name]));
      n++; if (onProgress) onProgress({ done: n, total: items.length, name: it.name });
    }
    const cdStart = off; const cd = Buffer.concat(cds); w(cd); w(Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(n), u16(n), u32(cd.length), u32(cdStart), u16(0)]));
  } finally { fs.closeSync(fd); }
  return { files: n, bytes: fs.statSync(out).size };
}

// pasta → lista de itens (sem seguir links, com limite de segurança)
function walk(dir, base = path.basename(dir), out = [], cap = 200000) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) { if (out.length >= cap) break; const p = path.join(dir, e.name); if (e.isSymbolicLink()) continue; if (e.isDirectory()) walk(p, base + '/' + e.name, out, cap); else if (e.isFile()) out.push({ abs: p, name: base + '/' + e.name }); }
  return out;
}

// ---- leitura
function readDirectory(file) {
  const fd = fs.openSync(file, 'r'); try {
    const size = fs.fstatSync(fd).size; const len = Math.min(size, 66000); const tail = Buffer.alloc(len); fs.readSync(fd, tail, 0, len, size - len);
    let e = -1; for (let i = len - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { e = i; break; } if (e < 0) throw new Error('Não é um ZIP válido.');
    const count = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
    if (cdOff === 0xffffffff) throw new Error('ZIP64 não suportado (arquivo gigante).');
    const cd = Buffer.alloc(cdSize); fs.readSync(fd, cd, 0, cdSize, cdOff); const items = []; let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.length; i++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break; const flags = cd.readUInt16LE(p + 8), method = cd.readUInt16LE(p + 10), crc = cd.readUInt32LE(p + 16), cs = cd.readUInt32LE(p + 20), us = cd.readUInt32LE(p + 24);
      const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32), lo = cd.readUInt32LE(p + 42); const name = cd.slice(p + 46, p + 46 + nl).toString(flags & 0x0800 ? 'utf8' : 'latin1');
      items.push({ name, method, crc, csize: cs, usize: us, off: lo, flags, dir: name.endsWith('/'), encrypted: !!(flags & 1) }); p += 46 + nl + xl + cl;
    }
    return items;
  } finally { fs.closeSync(fd); }
}
function readEntry(file, it) {
  if (it.encrypted) throw new Error('ZIP com senha não é suportado.');
  const fd = fs.openSync(file, 'r'); try {
    const lh = Buffer.alloc(30); fs.readSync(fd, lh, 0, 30, it.off); const nl = lh.readUInt16LE(26), xl = lh.readUInt16LE(28); const start = it.off + 30 + nl + xl;
    const comp = Buffer.alloc(it.csize); fs.readSync(fd, comp, 0, it.csize, start);
    const raw = it.method === 0 ? comp : it.method === 8 ? zlib.inflateRawSync(comp) : (() => { throw new Error('Método de compressão não suportado: ' + it.method); })();
    if (crc32(raw) !== it.crc) throw new Error('Arquivo corrompido dentro do ZIP: ' + it.name); return raw;
  } finally { fs.closeSync(fd); }
}
function unzipTo(file, dest, { maxBytes = 8 * 1024 ** 3, onProgress } = {}) {
  const items = readDirectory(file); const root = path.resolve(dest); fs.mkdirSync(root, { recursive: true }); let total = 0, n = 0;
  for (const it of items) {
    const target = path.resolve(root, cleanName(it.name)); if (target !== root && !target.startsWith(root + path.sep)) throw new Error('ZIP suspeito (caminho fora da pasta): ' + it.name);
    if (it.dir) { fs.mkdirSync(target, { recursive: true }); continue; } total += it.usize; if (total > maxBytes) throw new Error('ZIP grande demais para extrair com segurança.');
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, readEntry(file, it)); n++; if (onProgress) onProgress({ done: n, total: items.length, name: it.name });
  }
  return { files: n, dest: root };
}
module.exports = { crc32, zipBuffer, zipToFile, walk, readDirectory, readEntry, unzipTo };
