'use strict';
// Área de transferência avançada: guarda o que você copiou, deixa fixar textos/scripts que usa sempre
// e organiza links (limpa rastreadores e aplica a sua etiqueta de afiliado por site).
const fs = require('fs'); const { EventEmitter } = require('events');
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const URL_RE = /^https?:\/\/[^\s]+$/i;
const TRACK = /^(utm_[a-z_]+|fbclid|gclid|gbraid|wbraid|msclkid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|yclid|dclid|twclid|ttclid|vero_id|oly_enc_id|oly_anon_id|spm|scm)$/i;

function kindOf(t) { if (URL_RE.test(t.trim())) return 'link'; if (/^\s*(@echo off|param\(|function |import |const |let |var |def |#!\/|<\?php|SELECT |\{[\s\S]*\}\s*$)/i.test(t) || (t.split('\n').length > 2 && /[{};=]/.test(t) && /\n\s{2,}\S/.test(t))) return 'codigo'; return 'texto'; }
// remove rastreadores e aplica as regras de afiliado: [{ host: 'amazon.com.br', param: 'tag', value: 'seu-id-20' }]
function processLink(raw, rules = []) {
  let u; try { u = new URL(String(raw).trim()); } catch { return { ok: false, link: raw, changes: [] }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, link: raw, changes: [] };
  const changes = []; const host = u.hostname.replace(/^www\./, '').toLowerCase();
  for (const k of [...u.searchParams.keys()]) if (TRACK.test(k) || (k === 'si' && /youtu/.test(host))) { u.searchParams.delete(k); changes.push('tirei ' + k); }
  for (const r of rules || []) { const h = String(r.host || '').replace(/^www\./, '').toLowerCase(); if (!h || !r.param || !r.value) continue; if (host === h || host.endsWith('.' + h)) { if (u.searchParams.get(r.param) !== String(r.value)) { u.searchParams.set(r.param, String(r.value)); changes.push(`${r.param}=${r.value}`); } } }
  return { ok: true, link: u.toString(), changes, host };
}
class ClipHistory extends EventEmitter {
  constructor({ file, max = 150, now = () => Date.now() }) { super(); this.file = file; this.max = max; this.now = now; this.items = []; this.last = ''; this.ignore = null; this.paused = false; this._load(); }
  _load() { try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.items = (j.items || []).filter((x) => x && x.text); } catch {} }
  // só os fixados vão para o disco (o histórico comum fica só na memória, por privacidade) — a menos que persist=true
  _save(persist = false) { try { const keep = this.items.filter((i) => i.pinned || persist); fs.writeFileSync(this.file + '.tmp', JSON.stringify({ items: keep })); fs.renameSync(this.file + '.tmp', this.file); } catch {} }
  ingest(text, persist = false) {
    const t = String(text == null ? '' : text); if (this.paused || !t.trim() || t === this.last) return null; this.last = t;
    if (this.ignore !== null && t === this.ignore) { this.ignore = null; return null; } if (t.length > 20000) return null;
    const old = this.items.find((i) => i.text === t); if (old) { old.t = this.now(); this.items.sort((a, b) => b.t - a.t); this.emit('change'); return old; }
    const it = { id: id(), text: t, t: this.now(), kind: kindOf(t), pinned: false, label: '' }; this.items.unshift(it);
    const free = this.items.filter((i) => !i.pinned); if (free.length > this.max) { const drop = new Set(free.slice(this.max).map((i) => i.id)); this.items = this.items.filter((i) => !drop.has(i.id)); }
    this._save(persist); this.emit('change'); return it;
  }
  list({ q = '', kind = '' } = {}) { const s = String(q || '').toLowerCase(); return this.items.filter((i) => (!kind || (kind === 'fixados' ? i.pinned : i.kind === kind)) && (!s || (i.text + ' ' + i.label).toLowerCase().includes(s))).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.t - a.t).map((i) => ({ ...i, text: i.text.slice(0, 4000) })); }
  get(cid) { return this.items.find((i) => i.id === cid) || null; }
  pin(cid, on, label) { const i = this.get(cid); if (!i) return false; i.pinned = on === undefined ? !i.pinned : !!on; if (label !== undefined) i.label = String(label).slice(0, 60); this._save(); this.emit('change'); return i.pinned; }
  addSnippet(text, label) { const t = String(text || '').trim(); if (!t) return null; const it = { id: id(), text: t, t: this.now(), kind: kindOf(t), pinned: true, label: String(label || '').slice(0, 60) }; this.items.unshift(it); this._save(); this.emit('change'); return it; }
  delete(cid) { const n = this.items.length; this.items = this.items.filter((i) => i.id !== cid); this._save(); this.emit('change'); return n - this.items.length; }
  clear() { const n = this.items.filter((i) => !i.pinned).length; this.items = this.items.filter((i) => i.pinned); this._save(); this.emit('change'); return n; }
}
module.exports = { ClipHistory, processLink, kindOf };
