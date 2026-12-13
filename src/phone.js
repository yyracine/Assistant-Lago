'use strict';
// Celulares: Android (adb + scrcpy, com fio ou sem fio/QR), iPhone (AirPlay opcional + bateria por USB).
const fs = require('fs'); const path = require('path'); const os = require('os'); const { spawn } = require('child_process'); const { EventEmitter } = require('events');
const { run, ps, isWin } = require('./powershell');

class Phone extends EventEmitter {
  constructor({ settings, toolsDir, fetchImpl = fetch, qr = null }) {
    super(); this.settings = settings; this.toolsDir = toolsDir; this.fetch = fetchImpl; this.qr = qr; this.mirrorProc = null; this.pairing = null; this.cache = {};
  }
  _find(dir, file, depth = 0) {
    try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isFile() && e.name.toLowerCase() === file) return p; if (e.isDirectory() && depth < 3) { const r = this._find(p, file, depth + 1); if (r) return r; } } } catch {}
    return null;
  }
  async bin(name) { // 'adb' | 'scrcpy' | 'ideviceinfo'
    const cfg = this.settings.get().phone; const ov = { adb: cfg.adbPath, scrcpy: cfg.scrcpyPath, ideviceinfo: cfg.ideviceinfoPath }[name];
    if (ov && fs.existsSync(ov)) return ov;
    const exe = name + (isWin ? '.exe' : '');
    const local = this._find(this.toolsDir, exe.toLowerCase()); if (local) return local;
    const r = await run(isWin ? 'where' : 'which', [name], { timeout: 5000 });
    const first = r.code === 0 ? r.stdout.split(/\r?\n/).find(Boolean) : null; return first || null;
  }
  async adb(args, opts = {}) { const a = await this.bin('adb'); if (!a) return { code: -1, stdout: '', stderr: 'adb não encontrado', missing: true }; return run(a, args, { timeout: 20000, ...opts }); }

  async devices() {
    const r = await this.adb(['devices', '-l']); if (r.missing) return [];
    return r.stdout.split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean).map((l) => {
      const p = l.split(/\s+/); const model = (l.match(/model:(\S+)/) || [])[1] || ''; return { serial: p[0], state: p[1], model: model.replace(/_/g, ' '), wifi: /:\d+$/.test(p[0]) || /^adb-.*_adb-tls/.test(p[0]) };
    });
  }
  async info() {
    const [adb, scrcpy] = [await this.bin('adb'), await this.bin('scrcpy')];
    const devices = adb ? await this.devices() : [];
    return { adb: !!adb, scrcpy: !!scrcpy, devices, mirroring: !!this.mirrorProc, pairing: !!this.pairing, airplay: !!this.settings.get().phone.airplayPath };
  }
  async download(onProgress = () => {}) {
    if (!isWin) return { ok: false, message: 'O download automático é para Windows.' };
    onProgress('Procurando a versão mais recente do scrcpy…');
    const rel = await (await this.fetch('https://api.github.com/repos/Genymobile/scrcpy/releases/latest', { headers: { 'user-agent': 'ZeusAssistente' } })).json();
    const asset = (rel.assets || []).find((a) => /^scrcpy-win64-v[\d.]+\.zip$/.test(a.name)); if (!asset) return { ok: false, message: 'Não achei o pacote do scrcpy para Windows.' };
    onProgress('Baixando ' + asset.name + '…');
    const r = await this.fetch(asset.browser_download_url, { headers: { 'user-agent': 'ZeusAssistente' } }); if (!r.ok) return { ok: false, message: 'Falha no download (' + r.status + ').' };
    fs.mkdirSync(this.toolsDir, { recursive: true }); const zip = path.join(this.toolsDir, 'scrcpy.zip'); fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    onProgress('Extraindo…');
    const ex = await ps(`Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${this.toolsDir.replace(/'/g, "''")}' -Force`, { timeout: 120000 });
    try { fs.unlinkSync(zip); } catch {}
    return ex.code === 0 ? { ok: true, message: 'scrcpy instalado (espelhamento e adb prontos).' } : { ok: false, message: 'Não consegui extrair o scrcpy.' };
  }
  async mirror(serial) {
    const sc = await this.bin('scrcpy'), adb = await this.bin('adb');
    if (!sc || !adb) return { ok: false, needTools: true, message: 'Falta o scrcpy/adb. Use o botão "Instalar ferramentas" na aba Celular.' };
    if (this.mirrorProc) return { ok: true, message: 'O espelhamento já está aberto.' };
    const devs = (await this.devices()).filter((d) => d.state === 'device');
    if (!devs.length) return { ok: false, message: 'Nenhum Android conectado. Ligue o cabo USB (com depuração USB ativada) ou use o pareamento sem fio por QR Code.' };
    const d = devs.find((x) => x.serial === serial) || devs[0];
    const p = spawn(sc, ['-s', d.serial, '--window-title', 'Assistant Lago - Celular', '--stay-awake'], { windowsHide: false, env: { ...process.env, ADB: adb }, detached: false, stdio: 'ignore' });
    this.mirrorProc = p; p.on('close', () => { this.mirrorProc = null; this.emit('update'); }); p.on('error', () => { this.mirrorProc = null; this.emit('update'); });
    this.emit('update'); return { ok: true, message: `Espelhando ${d.model || d.serial} ${d.wifi ? 'sem fio' : 'por cabo'}.` };
  }
  stopMirror() { if (this.mirrorProc) { try { this.mirrorProc.kill(); } catch {} this.mirrorProc = null; } return { ok: true, message: 'Espelhamento encerrado.' }; }
  async enableWireless(serial) { // com o cabo conectado: troca para Wi‑Fi
    const devs = (await this.devices()).filter((d) => d.state === 'device' && !d.wifi); const d = devs.find((x) => x.serial === serial) || devs[0];
    if (!d) return { ok: false, message: 'Conecte o cabo USB primeiro (com depuração USB ativada).' };
    const ipr = await this.adb(['-s', d.serial, 'shell', 'ip', '-f', 'inet', 'addr', 'show', 'wlan0']); const ip = (ipr.stdout.match(/inet\s+(\d+\.\d+\.\d+\.\d+)/) || [])[1];
    if (!ip) return { ok: false, message: 'O celular precisa estar no mesmo Wi‑Fi do computador.' };
    await this.adb(['-s', d.serial, 'tcpip', '5555']); await new Promise((r) => setTimeout(r, 1800));
    const c = await this.adb(['connect', `${ip}:5555`]);
    const ok = /connected/i.test(c.stdout); this.emit('update');
    return ok ? { ok: true, message: `Conectado sem fio em ${ip}. Já pode tirar o cabo.` } : { ok: false, message: 'Não consegui conectar sem fio: ' + (c.stdout || c.stderr).trim() };
  }
  async connect(hostport) { const c = await this.adb(['connect', hostport]); this.emit('update'); return /connected/i.test(c.stdout) ? { ok: true, message: 'Conectado a ' + hostport } : { ok: false, message: (c.stdout || c.stderr).trim() || 'Falha ao conectar.' }; }
  async pair(hostport, code) { const c = await this.adb(['pair', hostport, code]); return /success/i.test(c.stdout) ? { ok: true, message: 'Pareado! Agora conecte pelo IP e porta mostrados em "Depuração sem fio".' } : { ok: false, message: (c.stdout || c.stderr).trim() || 'Falha no pareamento.' }; }
  async disconnectAll() { await this.adb(['disconnect']); this.emit('update'); return { ok: true, message: 'Desconectado.' }; }

  // Pareamento por QR Code (Android 11+: Opções do desenvolvedor > Depuração sem fio > Parear com QR)
  async qrPairing() {
    if (!(await this.bin('adb'))) return { ok: false, needTools: true, message: 'Falta o adb. Use "Instalar ferramentas" primeiro.' };
    this.cancelPairing();
    const name = 'zeus-' + Math.random().toString(36).slice(2, 8), pass = String(Math.floor(100000 + Math.random() * 900000));
    const text = `WIFI:T:ADB;S:${name};P:${pass};;`; let dataUrl = null; try { dataUrl = this.qr ? await this.qr.toDataURL(text, { margin: 1, width: 260 }) : null; } catch {}
    const st = { name, pass, stop: false }; this.pairing = st; const t0 = Date.now();
    (async () => {
      while (!st.stop && Date.now() - t0 < 180000) {
        await new Promise((r) => setTimeout(r, 2000)); if (st.stop) break;
        const m = await this.adb(['mdns', 'services']); const lines = m.stdout.split(/\r?\n/).map((l) => l.trim().split(/\s+/));
        const pr = lines.find((l) => l[1] && l[1].startsWith('_adb-tls-pairing') && l[0] === name);
        if (pr) {
          const r = await this.adb(['pair', pr[2], pass]);
          if (/success/i.test(r.stdout)) {
            await new Promise((x) => setTimeout(x, 2500)); const m2 = await this.adb(['mdns', 'services']);
            const host = pr[2].split(':')[0]; const cn = m2.stdout.split(/\r?\n/).map((l) => l.trim().split(/\s+/)).find((l) => l[1] && l[1].startsWith('_adb-tls-connect') && (l[2] || '').startsWith(host));
            if (cn) await this.adb(['connect', cn[2]]);
            this.pairing = null; this.emit('update'); this.emit('toast', cn ? 'Celular pareado e conectado!' : 'Celular pareado. Falta conectar pela tela de Depuração sem fio.'); return;
          }
        }
      }
      if (this.pairing === st) { this.pairing = null; this.emit('update'); this.emit('toast', 'O pareamento por QR expirou.'); }
    })();
    return { ok: true, qr: dataUrl, text, name, message: dataUrl ? 'Escaneie o QR no celular: Opções do desenvolvedor > Depuração sem fio > Parear com QR Code.' : 'Gerador de QR indisponível (rode npm install).' };
  }
  cancelPairing() { if (this.pairing) { this.pairing.stop = true; this.pairing = null; } }

  async androidBattery() {
    const out = [];
    for (const d of (await this.devices()).filter((x) => x.state === 'device')) {
      const r = await this.adb(['-s', d.serial, 'shell', 'dumpsys', 'battery']); const lv = (r.stdout.match(/level:\s*(\d+)/) || [])[1]; const ac = /status:\s*2/.test(r.stdout);
      if (lv) out.push({ name: d.model || 'Android', kind: 'celular', level: +lv, label: lv + '%' + (ac ? ' (carregando)' : '') });
    }
    return out;
  }
  async iphoneBattery() {
    const b = await this.bin('ideviceinfo'); if (!b) return [];
    const r = await run(b, ['-q', 'com.apple.mobile.battery'], { timeout: 8000 }); const lv = (r.stdout.match(/BatteryCurrentCapacity:\s*(\d+)/) || [])[1];
    return lv ? [{ name: 'iPhone', kind: 'celular', level: +lv, label: lv + '% (USB)' }] : [];
  }
  async batteries() { return [...(await this.androidBattery()), ...(await this.iphoneBattery())]; }

  async pushFile(localPath, serial) {
    const d = (await this.devices()).find((x) => x.state === 'device' && (!serial || x.serial === serial)); if (!d) return { ok: false, message: 'Nenhum Android conectado.' };
    const r = await this.adb(['-s', d.serial, 'push', localPath, '/sdcard/Download/'], { timeout: 600000 }); return r.code === 0 ? { ok: true, message: 'Arquivo enviado para a pasta Download do celular.' } : { ok: false, message: r.stderr.trim() || 'Falha no envio.' };
  }
  async pull(remote, localDir, serial) {
    const d = (await this.devices()).find((x) => x.state === 'device' && (!serial || x.serial === serial)); if (!d) return { ok: false, message: 'Nenhum Android conectado.' };
    fs.mkdirSync(localDir, { recursive: true }); const r = await this.adb(['-s', d.serial, 'pull', remote, localDir], { timeout: 1800000 });
    return r.code === 0 ? { ok: true, message: 'Arquivos copiados para ' + localDir } : { ok: false, message: r.stderr.trim() || 'Falha ao copiar.' };
  }
  airplay() {
    const p = this.settings.get().phone.airplayPath;
    if (!p || !fs.existsSync(p)) return { ok: false, message: 'Para espelhar o iPhone sem fio, instale um receptor AirPlay (ex.: UxPlay) e informe o caminho dele em Ajustes. Depois é só abrir a Central de Controle do iPhone > Espelhar tela.' };
    const c = spawn(p, [], { detached: true, stdio: 'ignore' }); c.unref(); return { ok: true, message: 'Receptor AirPlay aberto. No iPhone: Central de Controle > Espelhar tela.' };
  }
}
module.exports = { Phone };
