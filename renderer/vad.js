/* Segmentador de fala (VAD por energia) + WAV. Roda no navegador e no Node (testes). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.ZeusVAD = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SENS = { baixa: 0.014, media: 0.008, alta: 0.0045 };

  class Segmenter {
    // fala curtinha (só o nome, "Assistant Lago..."): espera um pouco mais (shortHangMs) para juntar com o resto do pedido
    constructor(o = {}) {
      this.sr = o.sampleRate || 16000;
      this.frame = Math.round(this.sr * 0.02);
      this.minThr = SENS[o.sensitivity] || SENS.media;
      this.hangMs = o.hangoverMs || 400; this.shortMs = o.shortMs || 750; this.shortHangMs = o.shortHangMs || 800; this.maxMs = o.maxMs || 12000; this.minMs = o.minMs || 300; this.minVoicedMs = o.minVoicedMs || 300; this.preMs = 360;
      this.noise = 0.003; this.buf = new Float32Array(0); this.reset();
    }
    reset() { this.speaking = false; this.voiced = 0; this.hot = 0; this.sil = 0; this.seg = []; this.pre = []; this.segFrames = 0; this.paused = false; this.buf = new Float32Array(0); }
    setSensitivity(s) { this.minThr = SENS[s] || SENS.media; }
    setPaused(p) { this.paused = !!p; if (p) { this.speaking = false; this.seg = []; this.pre = []; this.hot = 0; this.sil = 0; this.buf = new Float32Array(0); } }
    threshold() { return Math.max(this.minThr, this.noise * 2.8); }
    push(chunk) {
      const ev = [];
      if (this.paused) return ev;
      const all = new Float32Array(this.buf.length + chunk.length); all.set(this.buf); all.set(chunk, this.buf.length);
      let off = 0;
      while (all.length - off >= this.frame) {
        const f = all.slice(off, off + this.frame); off += this.frame;
        let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i];
        const rms = Math.sqrt(s / f.length); const loud = rms > this.threshold();
        ev.push({ type: 'level', rms });
        if (!this.speaking) {
          if (!loud) this.noise = this.noise * 0.97 + rms * 0.03;
          this.pre.push(f); if (this.pre.length > Math.round(this.preMs / 20)) this.pre.shift();
          this.hot = loud ? this.hot + 1 : 0;
          if (this.hot >= 3) { this.speaking = true; this.voiced = this.hot; this.seg = this.pre.slice(); this.pre = []; this.sil = 0; this.segFrames = this.seg.length; ev.push({ type: 'start' }); }
        } else {
          this.seg.push(f); this.segFrames++; if (loud) this.voiced++; this.sil = loud ? 0 : this.sil + 1;
          const ms = this.segFrames * 20;
          const hang = this.voiced * 20 < this.shortMs ? this.shortHangMs : this.hangMs;
          if (this.sil * 20 >= hang || ms >= this.maxMs) {
            const keep = Math.max(0, this.seg.length - Math.max(0, this.sil - 7)); // mantém ~140ms de silêncio no fim
            const frames = this.seg.slice(0, keep || this.seg.length);
            const dur = frames.length * 20;
            this.speaking = false; this.hot = 0; this.sil = 0; this.seg = []; this.segFrames = 0;
            if (dur >= this.minMs && this.voiced * 20 >= this.minVoicedMs) { const out = new Float32Array(frames.length * this.frame); frames.forEach((fr, i) => out.set(fr, i * this.frame)); ev.push({ type: 'end', samples: out, durationMs: dur }); }
            else ev.push({ type: 'cancel' });
          }
        }
      }
      this.buf = all.slice(off);
      return ev;
    }
  }

  function encodeWav(samples, sampleRate) {
    const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return new Uint8Array(buf);
  }
  function pcm16ToWav(pcm, sampleRate) { // pcm: Uint8Array little-endian 16-bit mono
    const buf = new Uint8Array(44 + pcm.length), v = new DataView(buf.buffer);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, pcm.length, true); buf.set(pcm, 44); return buf;
  }
  return { Segmenter, encodeWav, pcm16ToWav, SENS };
});
