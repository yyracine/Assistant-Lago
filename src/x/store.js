'use strict';
// Armazém JSON simples e seguro (grava com arquivo temporário, aceita arquivo corrompido, salva com atraso para não pesar).
const fs = require('fs'); const path = require('path');
class JStore {
  constructor(file, defaults) { this.file = file; this.def = defaults; this.d = null; this._t = null; this.dirty = false; }
  get data() { if (!this.d) this.load(); return this.d; }
  load() { try { const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.d = raw && typeof raw === 'object' ? { ...JSON.parse(JSON.stringify(this.def)), ...raw } : JSON.parse(JSON.stringify(this.def)); } catch { this.d = JSON.parse(JSON.stringify(this.def)); } return this.d; }
  save(now = false) { this.dirty = true; clearTimeout(this._t); if (now) return this.flush(); this._t = setTimeout(() => this.flush(), 400); if (this._t.unref) this._t.unref(); }
  flush() { if (!this.dirty || !this.d) return; this.dirty = false; try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); const tmp = this.file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.d)); fs.renameSync(tmp, this.file); } catch {} }
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
module.exports = { JStore, uid };
