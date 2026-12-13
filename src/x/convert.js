'use strict';
// Conversões de arquivos que rodam no processo principal: ícones (.ico), áudio/vídeo (FFmpeg), Word/PDF via Word ou LibreOffice,
// seleção do Explorer e atalhos "Enviar para". A parte de PDF↔imagem↔Word fica no renderer (pdf.js + canvas).
const fs = require('fs'); const path = require('path'); const os = require('os'); const { spawn } = require('child_process');
const P = require('../powershell');

// ---------- .ico com PNGs dentro (aceito pelo Windows Vista+)
function icoFromPngs(list) {
  const items = list.filter((x) => x && x.png && x.png.length).map((x) => ({ size: Math.min(256, x.size | 0), png: x.png })); if (!items.length) throw new Error('Sem imagens para o ícone.');
  const head = Buffer.alloc(6 + 16 * items.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(items.length, 4); let off = head.length;
  items.forEach((it, i) => { const o = 6 + 16 * i; head[o] = it.size >= 256 ? 0 : it.size; head[o + 1] = it.size >= 256 ? 0 : it.size; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(it.png.length, o + 8); head.writeUInt32LE(off, o + 12); off += it.png.length; });
  return Buffer.concat([head, ...items.map((i) => i.png)]);
}
// lê os PNGs de dentro de um .ico (só os embutidos em PNG)
function pngsFromIco(buf) {
  const n = buf.readUInt16LE(4); const out = []; for (let i = 0; i < n; i++) { const o = 6 + 16 * i; const sz = buf.readUInt32LE(o + 8), off = buf.readUInt32LE(o + 12); const d = buf.slice(off, off + sz); if (d.length > 8 && d.readUInt32BE(0) === 0x89504e47) out.push({ size: buf[o] || 256, png: d }); } return out;
}

// ---------- nomes seguros de saída
function uniquePath(dir, name) {
  const ext = path.extname(name); const base = path.basename(name, ext).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 120) || 'arquivo'; let p = path.join(dir, base + ext); let i = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${base} (${i++})${ext}`); return p;
}
const outDirFor = (src, custom) => { if (custom) { try { fs.mkdirSync(custom, { recursive: true }); } catch {} return custom; } return path.dirname(src); };

// ---------- FFmpeg
const FF_PRESETS = {
  mp4: { label: 'Vídeo MP4 (H.264)', ext: 'mp4', args: (o) => (o.gpu ? ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', String(o.crf || 23)] : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(o.crf || 23)]).concat(['-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart']) },
  mp4small: { label: 'Vídeo MP4 menor (comprimir)', ext: 'mp4', args: (o) => ['-vf', 'scale=-2:min(1080\\,ih)', '-c:v', o.gpu ? 'h264_nvenc' : 'libx264'].concat(o.gpu ? ['-preset', 'p5', '-cq', '29'] : ['-preset', 'veryfast', '-crf', '29']).concat(['-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart']) },
  webm: { label: 'Vídeo WebM (VP9)', ext: 'webm', args: () => ['-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-row-mt', '1', '-c:a', 'libopus', '-b:a', '128k'] },
  mkv: { label: 'Trocar para MKV (sem recompressão)', ext: 'mkv', args: () => ['-c', 'copy'] },
  gif: { label: 'GIF animado', ext: 'gif', args: () => ['-vf', 'fps=15,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse', '-loop', '0'] },
  mp3: { label: 'Áudio MP3', ext: 'mp3', args: () => ['-vn', '-c:a', 'libmp3lame', '-q:a', '2'] },
  m4a: { label: 'Áudio M4A (AAC)', ext: 'm4a', args: () => ['-vn', '-c:a', 'aac', '-b:a', '192k'] },
  wav: { label: 'Áudio WAV', ext: 'wav', args: () => ['-vn', '-c:a', 'pcm_s16le'] },
  flac: { label: 'Áudio FLAC (sem perdas)', ext: 'flac', args: () => ['-vn', '-c:a', 'flac'] },
  ogg: { label: 'Áudio OGG (Opus)', ext: 'ogg', args: () => ['-vn', '-c:a', 'libopus', '-b:a', '128k'] },
};
function ffmpegArgs(kind, input, output, o = {}) {
  const p = FF_PRESETS[kind]; if (!p) throw new Error('Formato de mídia desconhecido: ' + kind);
  return ['-hide_banner', '-nostdin', '-y', '-i', input, ...p.args(o), '-progress', 'pipe:1', output];
}
function findFfmpeg(settings, { exists = fs.existsSync, env = process.env, platform = process.platform } = {}) {
  const c = []; const cfg = settings && settings.get && settings.get().convert && settings.get().convert.ffmpegPath; if (cfg) c.push(cfg);
  const exe = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  for (const d of String(env.PATH || env.Path || '').split(path.delimiter)) if (d) c.push(path.join(d, exe));
  if (platform === 'win32') { const la = env.LOCALAPPDATA || '', pf = env.ProgramFiles || 'C:\\Program Files'; c.push(path.join(la, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'), path.join(pf, 'ffmpeg', 'bin', 'ffmpeg.exe'), 'C:\\ffmpeg\\bin\\ffmpeg.exe', path.join(env.USERPROFILE || '', 'scoop', 'shims', 'ffmpeg.exe'), 'C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe'); }
  return c.find((x) => x && exists(x)) || '';
}
function runFfmpeg(bin, args, { onProgress, signal } = {}) {
  return new Promise((resolve) => {
    let dur = 0, err = ''; let p; try { p = spawn(bin, args, { windowsHide: true }); } catch (e) { return resolve({ ok: false, message: 'Não consegui abrir o FFmpeg: ' + e.message }); }
    if (signal) signal.addEventListener('abort', () => { try { p.kill(); } catch {} });
    p.stderr.on('data', (d) => { err += d; if (err.length > 20000) err = err.slice(-8000); const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err); if (m && !dur) dur = +m[1] * 3600 + +m[2] * 60 + +m[3]; });
    let buf = ''; p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); const m = /^out_time_(?:us|ms)=(\d+)/.exec(line); if (m && dur && onProgress) onProgress(Math.min(0.99, +m[1] / 1e6 / dur)); } });
    p.on('error', (e) => resolve({ ok: false, message: 'FFmpeg não abriu: ' + e.message })); p.on('close', (code) => resolve({ ok: code === 0, code, message: code === 0 ? 'Pronto.' : 'O FFmpeg falhou: ' + (err.trim().split('\n').slice(-2).join(' ') || 'código ' + code) }));
  });
}

// ---------- Word / LibreOffice / PDF
const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";
async function wordAvailable() { const r = await P.ps("if (Test-Path 'Registry::HKEY_CLASSES_ROOT\\Word.Application') { 'SIM' } else { 'NAO' }", { timeout: 8000 }); return /SIM/.test(r.stdout); }
function findSoffice({ exists = fs.existsSync, env = process.env } = {}) { const pf = [env.ProgramFiles, env['ProgramFiles(x86)'], 'C:\\Program Files'].filter(Boolean); return pf.map((d) => path.join(d, 'LibreOffice', 'program', 'soffice.exe')).concat(['/usr/bin/soffice', '/usr/local/bin/soffice']).find((x) => exists(x)) || ''; }
async function wordConvert(input, output, kind /* 'pdf' | 'docx' */) {
  const fmt = kind === 'pdf' ? 17 : 16;
  const sc = `$w=$null;try{$w=New-Object -ComObject Word.Application;$w.Visible=$false;$w.DisplayAlerts=0;$d=$w.Documents.Open(${psq(input)},$false,$${kind === 'pdf' ? 'true' : 'false'});` + (kind === 'pdf' ? `$d.ExportAsFixedFormat(${psq(output)},17);` : `$d.SaveAs2(${psq(output)},${fmt});`) + `$d.Close($false);'OK'}catch{'ERRO: '+$_.Exception.Message}finally{if($w){$w.Quit()}}`;
  const r = await P.ps(sc, { timeout: 180000 }); const ok = /OK/.test(r.stdout) && fs.existsSync(output); return { ok, message: ok ? 'Pronto (feito pelo Microsoft Word).' : (/ERRO:\s*(.*)/.exec(r.stdout) || [])[1] || 'O Word não conseguiu converter.' };
}
async function sofficeConvert(bin, input, outDir, target /* 'pdf' | 'docx' */) {
  const r = await P.run(bin, ['--headless', '--convert-to', target, '--outdir', outDir, input], { timeout: 180000 }); const out = path.join(outDir, path.basename(input, path.extname(input)) + '.' + target);
  return { ok: r.code === 0 && fs.existsSync(out), out, message: r.code === 0 ? 'Pronto (feito pelo LibreOffice).' : 'O LibreOffice falhou: ' + String(r.stderr || '').slice(0, 120) };
}

// ---------- Explorer: arquivos selecionados na janela ativa
async function explorerSelection() {
  const sc = `$sh=New-Object -ComObject Shell.Application;Add-Type -Namespace Z -Name W -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();';$fg=[int64][Z.W]::GetForegroundWindow();$best=@();foreach($w in $sh.Windows()){try{$items=@($w.Document.SelectedItems()|ForEach-Object{$_.Path});if($items.Count -gt 0){if([int64]$w.HWND -eq $fg){$best=$items;break}elseif($best.Count -eq 0){$best=$items}}}catch{}};$best|ConvertTo-Json -Compress`;
  const r = await P.ps(sc, { timeout: 15000 }); let v = []; try { v = JSON.parse(r.stdout.trim() || '[]'); } catch {} if (typeof v === 'string') v = [v]; return (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x);
}

// ---------- "Enviar para" do Windows
const SENDTO = [
  { job: 'topdf', name: 'Assistant Lago - Converter para PDF' }, { job: 'pdf2docx', name: 'Assistant Lago - PDF para Word' }, { job: 'pdf2img', name: 'Assistant Lago - PDF para imagens' }, { job: 'imgconv', name: 'Assistant Lago - Imagem para PNG-JPG-WebP' }, { job: 'zip', name: 'Assistant Lago - Compactar em ZIP' }, { job: 'hash', name: 'Assistant Lago - Ver hash do arquivo' },
];
function jobArgv(argv) { // ['--zeus-job=pdf2docx', 'C:\\a.pdf', ...]
  const a = (argv || []).slice(); const i = a.findIndex((x) => /^--zeus-job=/.test(x)); if (i < 0) return null; const job = a[i].split('=')[1]; const files = a.slice(i + 1).filter((x) => x && !x.startsWith('--')); return SENDTO.some((s) => s.job === job) && files.length ? { job, files } : null;
}
async function installSendTo({ exe, appPath, packaged }) {
  const lines = SENDTO.map((s) => `$l=$ws.CreateShortcut((Join-Path $d ${psq(s.name + '.lnk')}));$l.TargetPath=${psq(exe)};$l.Arguments=${psq((packaged ? '' : '"' + appPath + '" ') + '--zeus-job=' + s.job)};$l.IconLocation=${psq(exe + ',0')};$l.Description='Assistant Lago - Xerife Tech';$l.Save()`);
  const r = await P.ps(`$ws=New-Object -ComObject WScript.Shell;$d=[Environment]::GetFolderPath('SendTo');${lines.join(';')};'OK'`, { timeout: 20000 }); return { ok: /OK/.test(r.stdout), message: /OK/.test(r.stdout) ? 'Atalhos criados no menu “Enviar para” (clique direito no arquivo → Enviar para → Assistant Lago…).' : 'Não consegui criar os atalhos.' };
}
async function removeSendTo() { const r = await P.ps(`$d=[Environment]::GetFolderPath('SendTo');Get-ChildItem $d -Filter 'Assistant Lago - *.lnk'|Remove-Item -Force;'OK'`, { timeout: 15000 }); return { ok: /OK/.test(r.stdout), message: 'Atalhos “Enviar para” removidos.' }; }

module.exports = { icoFromPngs, pngsFromIco, uniquePath, outDirFor, FF_PRESETS, ffmpegArgs, findFfmpeg, runFfmpeg, wordAvailable, findSoffice, wordConvert, sofficeConvert, explorerSelection, SENDTO, jobArgv, installSendTo, removeSendTo };
