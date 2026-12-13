'use strict';
// Gera PDF a partir de imagens JPEG (sem dependências). A conversão de PNG/WebP/BMP/GIF → JPEG é feita no renderer (canvas).
function jpegInfo(b) {
  if (!Buffer.isBuffer(b) || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) throw new Error('Imagem JPEG inválida.');
  let i = 2; let adobe = false;
  while (i + 4 < b.length) {
    if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xff) { i++; continue; }
    if (m === 0xee && b.slice(i + 4, i + 9).toString() === 'Adobe') adobe = true;
    if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), comps: b[i + 9], adobe };
    if (m === 0xd9 || m === 0xda) break; i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('Não achei o tamanho da imagem JPEG.');
}
const SIZES = { a4: [595.276, 841.89], carta: [612, 792], a5: [419.53, 595.276] };
// pages: [{ jpeg: Buffer }]  opts: { size: 'fit'|'a4'|'carta'|'a5', margin: pontos, title }
function imagesToPdf(pages, { size = 'a4', margin = 24, title = '' } = {}) {
  if (!pages.length) throw new Error('Nenhuma imagem para o PDF.');
  const objs = []; const add = (s) => { objs.push(Buffer.isBuffer(s) ? s : Buffer.from(s, 'latin1')); return objs.length; };
  const catalog = add(''); const pagesId = add(''); const kids = [];
  pages.forEach((pg, n) => {
    const info = jpegInfo(pg.jpeg); const cs = info.comps === 1 ? '/DeviceGray' : info.comps === 4 ? '/DeviceCMYK' : '/DeviceRGB'; const dec = info.comps === 4 && info.adobe ? ' /Decode [1 0 1 0 1 0 1 0]' : '';
    let pw, ph, dw, dh, x, y;
    if (size === 'fit') { pw = info.w * 0.75; ph = info.h * 0.75; dw = pw; dh = ph; x = 0; y = 0; }
    else { let [a, b] = SIZES[size] || SIZES.a4; if (info.w > info.h) [a, b] = [b, a]; pw = a; ph = b; const m = Math.max(0, margin); const k = Math.min((pw - 2 * m) / info.w, (ph - 2 * m) / info.h); dw = info.w * k; dh = info.h * k; x = (pw - dw) / 2; y = (ph - dh) / 2; }
    const imgId = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode${dec} /Length ${pg.jpeg.length} >>\nstream\n`, 'latin1'), pg.jpeg, Buffer.from('\nendstream', 'latin1')]));
    const content = `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im${n} Do Q`; const cId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im${n} ${imgId} 0 R >> >> /Contents ${cId} 0 R >>`));
  });
  objs[pagesId - 1] = Buffer.from(`<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`, 'latin1');
  objs[catalog - 1] = Buffer.from(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`, 'latin1');
  const hex = Buffer.from('﻿' + String(title || 'Assistant Lago'), 'utf16le').swap16().toString('hex'); const infoId = add(`<< /Producer (Assistant Lago - Xerife Tech) /Title <${hex}> >>`);
  const out = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')]; const offs = []; let pos = out[0].length;
  objs.forEach((o, i) => { offs.push(pos); const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), o, Buffer.from('\nendobj\n', 'latin1')]); out.push(b); pos += b.length; });
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`; for (const o of offs) xref += String(o).padStart(10, '0') + ' 00000 n \n';
  out.push(Buffer.from(xref + `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${infoId} 0 R >>\nstartxref\n${pos}\n%%EOF\n`, 'latin1')); return Buffer.concat(out);
}
module.exports = { imagesToPdf, jpegInfo, SIZES };
