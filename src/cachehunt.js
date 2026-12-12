'use strict';
// Caches pesados de editores de vídeo, editores de imagem, 3D e fatiadores.
// Regra de segurança: só entram pastas com nome de cache/temporário/log (nunca projetos, backups ou salvamento automático)
// e só dentro das pastas dos fabricantes conhecidos. Programa aberto = pasta ignorada.
const fs = require('fs'); const fsp = fs.promises; const path = require('path');

const CACHE_NAME = /^(cache|caches|code ?cache|gpu ?cache|shader ?cache|dawn ?cache|grshadercache|media ?cache( files)?|peak files|render ?cache|preview ?cache|proxy ?cache|thumbs?|thumbnails?|tmp|temp|logs?|crash ?pad|crash ?reports?|crashes|dumps?|cache ?clip|cacheclip|webcache|service worker|blob_storage|optimized ?media|cached ?data)$/i;
const NEVER_PART = /(backup|autosave|auto ?save|project|projeto|draft|rascunho|library|biblioteca|plugins?|presets?|templates?|export|saved|original|assets|favorites|favoritos|gallery|stills?)/i;

const GROUPS = {
  editores_video: { label: 'Cache de editores de vídeo (Premiere, After Effects, DaVinci, Filmora, CapCut, OBS…)', apps: ['Adobe Premiere Pro.exe', 'AfterFX.exe', 'Adobe Media Encoder.exe', 'Resolve.exe', 'Wondershare Filmora.exe', 'Filmora.exe', 'CapCut.exe', 'obs64.exe', 'Camtasia.exe', 'vegas200.exe', 'Shotcut.exe', 'kdenlive.exe'],
    exact: ['%APPDATA%\\Adobe\\Common\\Media Cache Files', '%APPDATA%\\Adobe\\Common\\Media Cache', '%APPDATA%\\Adobe\\Common\\Peak Files', '%APPDATA%\\Blackmagic Design\\DaVinci Resolve\\Support\\CacheClip', '%PROGRAMDATA%\\Blackmagic Design\\DaVinci Resolve\\Support\\CacheClip'],
    roots: ['%LOCALAPPDATA%\\Wondershare', '%APPDATA%\\Wondershare', '%PROGRAMDATA%\\Wondershare', '%USERPROFILE%\\Documents\\Wondershare', '%LOCALAPPDATA%\\CapCut', '%APPDATA%\\CapCut', '%APPDATA%\\obs-studio', '%LOCALAPPDATA%\\TechSmith', '%APPDATA%\\TechSmith', '%LOCALAPPDATA%\\Meltytech', '%APPDATA%\\Meltytech', '%LOCALAPPDATA%\\Adobe\\Premiere Pro', '%APPDATA%\\Adobe\\Premiere Pro', '%APPDATA%\\Adobe\\After Effects', '%LOCALAPPDATA%\\Adobe\\After Effects', '%APPDATA%\\Blackmagic Design', '%LOCALAPPDATA%\\Blackmagic Design'] },
  editores_imagem: { label: 'Cache de editores de imagem (Photoshop, Lightroom, GIMP, Krita, Affinity, Figma…)', apps: ['Photoshop.exe', 'Lightroom.exe', 'lightroomclassic.exe', 'gimp-2.10.exe', 'gimp-3.exe', 'krita.exe', 'Affinity Photo.exe', 'Figma.exe', 'Inkscape.exe', 'PaintDotNet.exe'],
    exact: ['%APPDATA%\\Adobe\\CameraRaw\\Cache', '%LOCALAPPDATA%\\Adobe\\CameraRaw\\Cache'],
    roots: ['%APPDATA%\\Adobe\\Adobe Photoshop 2020', '%APPDATA%\\Adobe\\Adobe Photoshop 2021', '%APPDATA%\\Adobe\\Adobe Photoshop 2022', '%APPDATA%\\Adobe\\Adobe Photoshop 2023', '%APPDATA%\\Adobe\\Adobe Photoshop 2024', '%APPDATA%\\Adobe\\Adobe Photoshop 2025', '%APPDATA%\\Adobe\\Adobe Photoshop 2026', '%LOCALAPPDATA%\\Adobe\\Lightroom', '%APPDATA%\\Adobe\\Lightroom', '%APPDATA%\\GIMP', '%LOCALAPPDATA%\\GIMP', '%LOCALAPPDATA%\\krita', '%APPDATA%\\krita', '%APPDATA%\\Affinity', '%LOCALAPPDATA%\\Affinity', '%APPDATA%\\Figma', '%APPDATA%\\inkscape', '%LOCALAPPDATA%\\paint.net'] },
  fatiadores3d: { label: 'Cache de fatiadores e 3D (Cura, PrusaSlicer, Orca, Bambu Studio, Creality Print, Blender…)', apps: ['UltiMaker-Cura.exe', 'cura.exe', 'prusa-slicer.exe', 'orca-slicer.exe', 'bambu-studio.exe', 'CrealityPrint.exe', 'blender.exe', 'SuperSlicer.exe', 'Simplify3D.exe', 'Meshmixer.exe'],
    exact: [],
    roots: ['%APPDATA%\\cura', '%LOCALAPPDATA%\\cura', '%APPDATA%\\UltiMaker', '%LOCALAPPDATA%\\UltiMaker', '%APPDATA%\\PrusaSlicer', '%APPDATA%\\OrcaSlicer', '%APPDATA%\\BambuStudio', '%APPDATA%\\Creality', '%LOCALAPPDATA%\\Creality', '%APPDATA%\\SuperSlicer', '%APPDATA%\\Blender Foundation', '%LOCALAPPDATA%\\Blender Foundation', '%APPDATA%\\Simplify3D', '%LOCALAPPDATA%\\Simplify3D'] },
};

const expand = (p, env) => String(p).replace(/%([^%]+)%/g, (_m, k) => env[k] || env[Object.keys(env).find((x) => x.toLowerCase() === k.toLowerCase())] || '');
const exists = async (p) => { try { await fsp.access(p); return true; } catch { return false; } };

// procura pastas com nome de cache dentro de uma raiz (profundidade limitada); não entra numa pasta já escolhida
async function discover(root, depth = 5, out = []) {
  let ents; try { ents = await fsp.readdir(root, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (!e.isDirectory()) continue; const p = path.join(root, e.name);
    if (NEVER_PART.test(e.name) && !CACHE_NAME.test(e.name)) continue;
    if (CACHE_NAME.test(e.name)) { if (!NEVER_PART.test(p.slice(root.length))) out.push(p); continue; }
    if (depth > 1) await discover(p, depth - 1, out);
  }
  return out;
}
// pastas do usuário que nunca podem entrar como "pasta personalizada"
function customOk(p, env = process.env) {
  if (!p || typeof p !== 'string') return false; const n = path.win32.normalize(p).replace(/[\\/]+$/, '');
  if (/^[a-z]:$/i.test(n) || n.split('\\').filter(Boolean).length < 3) return false;
  const home = env.USERPROFILE || ''; const bad = [home, home && home + '\\Desktop', home && home + '\\Documents', home && home + '\\Downloads', home && home + '\\Videos', home && home + '\\Pictures', home && home + '\\Music', env.SystemRoot, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData, env.APPDATA, env.LOCALAPPDATA].filter(Boolean).map((x) => path.win32.normalize(x).toLowerCase());
  return !bad.includes(n.toLowerCase()) && !/^[a-z]:\\(windows|program files|program files \(x86\))(\\|$)/i.test(n);
}
// devolve { id: { dirs, label, skipped: [apps abertos], found } } para os grupos pesados
async function heavyTargets({ env = process.env, running = new Set(), custom = [] } = {}) {
  const out = {}; const run = running instanceof Set ? running : new Set([...running].map((x) => String(x).toLowerCase()));
  for (const [id, g] of Object.entries(GROUPS)) {
    const dirs = []; const seen = new Set();
    for (const e of g.exact) { const p = expand(e, env); if (p && !seen.has(p.toLowerCase()) && await exists(p)) { seen.add(p.toLowerCase()); dirs.push(p); } }
    for (const r of g.roots) { const root = expand(r, env); if (!root || !(await exists(root))) continue; for (const d of await discover(root)) if (!seen.has(d.toLowerCase())) { seen.add(d.toLowerCase()); dirs.push(d); } }
    const open = g.apps.filter((a) => run.has(a.toLowerCase()));
    out[id] = { label: g.label, dirs: open.length ? [] : dirs, found: dirs.length, skipped: open };
  }
  const cdirs = []; for (const c of custom || []) if (customOk(c, env) && await exists(c)) cdirs.push(path.win32.normalize(c));
  out.personalizadas = { label: 'Pastas de cache que você adicionou', dirs: cdirs, found: cdirs.length, skipped: [] };
  return out;
}
module.exports = { heavyTargets, discover, customOk, GROUPS, CACHE_NAME, NEVER_PART, expand };
