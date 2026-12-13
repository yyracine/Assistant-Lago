'use strict';
// Terminal rápido da caixa de ferramentas. Só é chamado pelo que VOCÊ digita na tela (nunca pelas IAs).
const { run, ps, runAdmin, isWin } = require('./powershell');
const clip = (s, n = 24000) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '\n… (saída cortada)' : s; };
async function exec({ cmd, shell = 'cmd', admin = false, cwd, timeout = 60000 } = {}) {
  const c = String(cmd || '').trim(); if (!c) return { ok: false, out: 'Digite um comando.' }; if (c.length > 4000) return { ok: false, out: 'Comando grande demais.' };
  if (!isWin) return { ok: false, out: 'O terminal do Assistant Lago só funciona no Windows.' };
  if (admin) { const r = await runAdmin([shell === 'powershell' ? `powershell -NoProfile -ExecutionPolicy Bypass -Command "${c.replace(/"/g, '\\"')}"` : c], { timeout: 180000 }); return r.cancelled ? { ok: false, out: 'Você cancelou o pedido de permissão do Windows.' } : { ok: true, code: 0, out: clip(r.log) || '(sem saída)', admin: true }; }
  if (shell === 'powershell') { const r = await ps(c, { timeout }); return { ok: r.code === 0, code: r.code, out: clip((r.stdout || '') + (r.stderr ? '\n' + r.stderr : '')) || '(sem saída)', timedOut: r.timedOut }; }
  const r = await run('cmd.exe', ['/d', '/s', '/c', 'chcp 65001>nul & ' + c], { timeout, cwd: cwd || undefined }); return { ok: r.code === 0, code: r.code, out: clip((r.stdout || '') + (r.stderr ? '\n' + r.stderr : '')) || '(sem saída)', timedOut: r.timedOut };
}
module.exports = { exec };
