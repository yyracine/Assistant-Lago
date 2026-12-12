'use strict';
const fs = require('fs'); const path = require('path');
class Logger {
  constructor(dir) { this.file = path.join(dir, 'historico.jsonl'); this.ring = []; fs.mkdirSync(dir, { recursive: true }); this._load(); }
  _load() {
    try {
      const st = fs.statSync(this.file);
      let lines = fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean);
      if (st.size > 2 * 1024 * 1024) { lines = lines.slice(-1000); fs.writeFileSync(this.file, lines.join('\n') + '\n'); }
      this.ring = lines.slice(-300).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    } catch {}
  }
  add(kind, text, extra = {}) {
    const e = { t: Date.now(), kind, text: String(text || '').slice(0, 2000), ...extra };
    this.ring.push(e); if (this.ring.length > 300) this.ring.shift();
    try { fs.appendFileSync(this.file, JSON.stringify(e) + '\n'); } catch {}
    return e;
  }
  recent(n = 100) { return this.ring.slice(-n); }
  clear() { this.ring = []; try { fs.writeFileSync(this.file, ''); } catch {} }
}
module.exports = { Logger };
