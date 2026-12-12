'use strict';
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const isWin = process.platform === 'win32';

function run(cmd, args = [], { timeout = 30000, input, cwd, env } = {}) {
  return new Promise((resolve) => {
    let out = '', err = '', done = false, timedOut = false;
    let p;
    try { p = spawn(cmd, args, { windowsHide: true, cwd, env: env || process.env }); }
    catch (e) { return resolve({ code: -1, stdout: '', stderr: String(e.message || e), timedOut: false, spawnError: true }); }
    const t = timeout ? setTimeout(() => { timedOut = true; try { p.kill(); } catch {} }, timeout) : null;
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => { if (done) return; done = true; clearTimeout(t); resolve({ code: -1, stdout: out, stderr: String(e.message || e), timedOut, spawnError: true }); });
    p.on('close', (code) => { if (done) return; done = true; clearTimeout(t); resolve({ code, stdout: out, stderr: err, timedOut }); });
    if (input) { try { p.stdin.write(input); } catch {} }
    try { p.stdin.end(); } catch {}
  });
}
const psEncode = (s) => Buffer.from(s, 'utf16le').toString('base64');
async function ps(script, { timeout = 30000 } = {}) {
  if (!isWin) return { code: -1, stdout: '', stderr: 'Só funciona no Windows.', unsupported: true };
  const pre = '$ProgressPreference="SilentlyContinue";$ErrorActionPreference="Continue";[Console]::OutputEncoding=[Text.Encoding]::UTF8;';
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', psEncode(pre + script)], { timeout });
}
// Executa linhas de cmd com UAC (um único pedido de permissão) e devolve o log.
async function runAdmin(lines, { timeout = 90000 } = {}) {
  if (!isWin) return { ok: false, unsupported: true, log: '' };
  const id = Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const bat = path.join(os.tmpdir(), `zeus_admin_${id}.bat`); const log = path.join(os.tmpdir(), `zeus_admin_${id}.log`);
  fs.writeFileSync(bat, ['@echo off', 'chcp 65001 >nul', '(', ...lines, `) > "${log}" 2>&1`].join('\r\n'));
  const r = await ps(`try { Start-Process -FilePath cmd.exe -ArgumentList '/c','"${bat}"' -Verb RunAs -Wait -WindowStyle Hidden; 'OK' } catch { 'CANCELADO' }`, { timeout });
  let text = ''; try { text = fs.readFileSync(log, 'utf8'); } catch {}
  try { fs.unlinkSync(bat); } catch {} try { fs.unlinkSync(log); } catch {}
  const ok = /OK/.test(r.stdout) && !/CANCELADO/.test(r.stdout);
  return { ok, cancelled: /CANCELADO/.test(r.stdout), log: text };
}
module.exports = { run, ps, runAdmin, psEncode, isWin };
