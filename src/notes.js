'use strict';
// Anotações de verdade: várias notas com título, texto, cor e fixar. Salvas em disco a cada alteração
// (gravação atômica + cópia .bak da versão anterior), então não se perdem se o Assistant Lago fechar de repente.
const fs = require('fs'); const { EventEmitter } = require('events');
const COLORS = ['', '#ffd23f', '#39ff88', '#00e5ff', '#ff7ac6', '#ff9a3c', '#b69cff'];
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

class Notes extends EventEmitter {
  constructor({ file, now = () => Date.now() }) { super(); this.file = file; this.now = now; this.items = []; this._load(); }
  _read(f) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(j.notes) ? j.notes : null; } catch { return null; } }
  _load() { this.items = this._read(this.file) || this._read(this.file + '.bak') || []; }
  _save() {
    try { if (fs.existsSync(this.file)) { try { fs.copyFileSync(this.file, this.file + '.bak'); } catch {} } fs.writeFileSync(this.file + '.tmp', JSON.stringify({ v: 1, notes: this.items })); fs.renameSync(this.file + '.tmp', this.file); return true; }
    catch (e) { this.lastError = String(e.message || e); return false; }
  }
  static title(body) { const l = String(body || '').split(/\r?\n/).find((x) => x.trim()); return (l || 'Nova nota').trim().replace(/^#+\s*/, '').slice(0, 60); }
  list({ q = '' } = {}) {
    const s = String(q || '').trim().toLowerCase();
    return this.items.filter((n) => !s || (n.title + ' ' + n.body).toLowerCase().includes(s)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated).map((n) => ({ ...n }));
  }
  get(nid) { const n = this.items.find((x) => x.id === nid); return n ? { ...n } : null; }
  // cria (sem id) ou atualiza (com id). Só mexe nos campos enviados.
  save(p = {}) {
    const t = this.now(); let n = p.id ? this.items.find((x) => x.id === p.id) : null;
    if (!n) { n = { id: p.id || id(), title: '', body: '', color: '', pinned: false, created: t, updated: t }; this.items.push(n); }
    if (p.body !== undefined) { n.body = String(p.body).slice(0, 200000); if (p.title === undefined || !String(p.title).trim()) n.title = Notes.title(n.body); }
    if (p.title !== undefined && String(p.title).trim()) n.title = String(p.title).trim().slice(0, 80);
    if (p.color !== undefined && COLORS.includes(p.color)) n.color = p.color; if (p.pinned !== undefined) n.pinned = !!p.pinned;
    n.updated = t; const ok = this._save(); this.emit('change'); return { ok, note: { ...n } };
  }
  add(text) { return this.save({ body: text }).note; }
  delete(nid) { const before = this.items.length; this.items = this.items.filter((n) => n.id !== nid); this._save(); this.emit('change'); return before - this.items.length; }
  // traz as notas simples do formato antigo (uma linha de texto cada) uma única vez
  importLegacy(old) { let n = 0; for (const o of old || []) { if (!o || !o.text) continue; if (this.items.some((x) => x.legacyId === o.id)) continue; const t = o.t || this.now(); this.items.push({ id: id(), legacyId: o.id, title: Notes.title(o.text), body: String(o.text), color: '', pinned: false, created: t, updated: t }); n++; } if (n) { this._save(); this.emit('change'); } return n; }
  toMarkdown() { return this.list().map((n) => `# ${n.title}\n\n${n.body}\n`).join('\n---\n\n'); }
}
module.exports = { Notes, COLORS };
