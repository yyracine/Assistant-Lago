'use strict';
// Biblioteca do SpotTube: playlists, músicas curtidas, tocadas recentemente e contagem por canal (para "feito para você").
const fs = require('fs'); const { EventEmitter } = require('events');
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const cover = (vid) => `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
const cleanTrack = (t) => (t && /^[\w-]{11}$/.test(String(t.id || '')) ? { id: t.id, title: String(t.title || '').slice(0, 140), channel: String(t.channel || '').slice(0, 80), duration: t.duration || null, seconds: t.seconds ?? null } : null);

class Library extends EventEmitter {
  constructor({ file, now = () => Date.now() }) { super(); this.file = file; this.now = now; this.d = { playlists: [], liked: [], recent: [], plays: {} }; this._load(); }
  _load() { for (const f of [this.file, this.file + '.bak']) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); this.d = { playlists: j.playlists || [], liked: j.liked || [], recent: j.recent || [], plays: j.plays || {} }; return; } catch {} } }
  _save() { try { if (fs.existsSync(this.file)) { try { fs.copyFileSync(this.file, this.file + '.bak'); } catch {} } fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.d)); fs.renameSync(this.file + '.tmp', this.file); } catch {} this.emit('change'); }
  all() { return { playlists: this.d.playlists.map((p) => ({ ...p, cover: p.tracks[0] ? cover(p.tracks[0].id) : '' })), liked: this.d.liked, recent: this.d.recent.map((r) => r.track), topChannels: this.topChannels(6) }; }
  find(ref) { const s = String(ref || '').trim(); if (!s) return null; const f = require('./text').fold; return this.d.playlists.find((p) => p.id === s) || this.d.playlists.find((p) => f(p.name) === f(s)) || this.d.playlists.find((p) => f(p.name).includes(f(s))) || null; }
  create(name, tracks = []) {
    const n = String(name || '').trim().slice(0, 60) || 'Nova playlist'; const p = { id: id(), name: n, created: this.now(), tracks: tracks.map(cleanTrack).filter(Boolean) };
    this.d.playlists.push(p); this._save(); return p;
  }
  rename(pid, name) { const p = this.d.playlists.find((x) => x.id === pid); if (!p || !String(name || '').trim()) return false; p.name = String(name).trim().slice(0, 60); this._save(); return true; }
  remove(pid) { const n = this.d.playlists.length; this.d.playlists = this.d.playlists.filter((p) => p.id !== pid); if (n !== this.d.playlists.length) this._save(); return n - this.d.playlists.length; }
  add(pid, track) { const t = cleanTrack(track); const p = this.d.playlists.find((x) => x.id === pid); if (!p || !t) return { ok: false }; if (p.tracks.some((x) => x.id === t.id)) return { ok: true, dup: true, playlist: p }; p.tracks.push(t); this._save(); return { ok: true, playlist: p }; }
  addMany(pid, tracks) { const p = this.d.playlists.find((x) => x.id === pid); if (!p) return 0; let n = 0; for (const tr of tracks || []) { const t = cleanTrack(tr); if (t && !p.tracks.some((x) => x.id === t.id)) { p.tracks.push(t); n++; } } if (n) this._save(); return n; }
  removeTrack(pid, tid) { const p = this.d.playlists.find((x) => x.id === pid); if (!p) return false; const n = p.tracks.length; p.tracks = p.tracks.filter((t) => t.id !== tid); if (n !== p.tracks.length) this._save(); return n !== p.tracks.length; }
  move(pid, from, to) { const p = this.d.playlists.find((x) => x.id === pid); if (!p || from < 0 || from >= p.tracks.length) return false; const t = Math.max(0, Math.min(p.tracks.length - 1, to)); const [x] = p.tracks.splice(from, 1); p.tracks.splice(t, 0, x); this._save(); return true; }
  isLiked(tid) { return this.d.liked.some((t) => t.id === tid); }
  like(track, on) { const t = cleanTrack(track); if (!t) return false; const has = this.isLiked(t.id); const want = on === undefined ? !has : !!on; if (want && !has) this.d.liked.unshift(t); else if (!want && has) this.d.liked = this.d.liked.filter((x) => x.id !== t.id); else return want; this._save(); return want; }
  played(track) {
    const t = cleanTrack(track); if (!t) return; this.d.recent = [{ track: t, at: this.now() }, ...this.d.recent.filter((r) => r.track.id !== t.id)].slice(0, 60);
    const ch = (t.channel || '').replace(/ - Topic$/i, '').trim(); if (ch) this.d.plays[ch] = (this.d.plays[ch] || 0) + 1; this._save();
  }
  topChannels(n = 5) { return Object.entries(this.d.plays).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count })); }
  clearRecent() { this.d.recent = []; this._save(); }
}
module.exports = { Library, cover, cleanTrack };
