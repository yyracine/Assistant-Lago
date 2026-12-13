/* Supressor de ruído do Assistant Lago: subtração espectral com ganho Wiener "decision-directed" (STFT 512, 50% de sobreposição).
   Roda no AudioWorklet (globalThis.ZeusDenoise) e no Node (testes). Latência: 16 ms. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.ZeusDenoise = api; })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const N = 512, H = N / 2, B = N / 2 + 1;
  const LEVELS = { off: null, fraco: { att: 9, beta: 0.5 }, medio: { att: 15, beta: 0.8 }, forte: { att: 24, beta: 1.3 } };
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = Math.sin(Math.PI * (i + 0.5) / N); // sqrt-Hann: análise*síntese = Hann (reconstrução perfeita com 50%)
  const cosT = new Float32Array(H), sinT = new Float32Array(H); for (let i = 0; i < H; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = -Math.sin(2 * Math.PI * i / N); }
  const rev = new Uint16Array(N); for (let i = 0, bits = Math.log2(N); i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  function fft(re, im, inverse) { // radix-2 in-place
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) { const half = size >> 1, step = N / size;
      for (let s = 0; s < N; s += size) for (let k = 0; k < half; k++) { const wr = cosT[k * step], wi = inverse ? -sinT[k * step] : sinT[k * step]; const a = s + k, b = a + half;
        const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
    if (inverse) for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
  }
  class Denoiser {
    constructor(o = {}) { this.sr = o.sampleRate || 16000; this.setLevel(o.level || 'medio'); this.reset(); }
    setLevel(l) { this.levelName = LEVELS[l] === undefined ? 'medio' : l; const c = LEVELS[this.levelName]; this.cfg = c; this.gmin = c ? Math.pow(10, -c.att / 20) : 1; }
    reset() {
      this.inb = new Float32Array(N); this.out = new Float32Array(H); this.noise = new Float32Array(B).fill(1e-9); this.prevP = new Float32Array(B); this.prevG = new Float32Array(B).fill(1);
      this.re = new Float32Array(N); this.im = new Float32Array(N); this.g = new Float32Array(B); this.frames = 0; this.hot = 0; this.hp = Math.max(1, Math.round(70 * N / this.sr));
    }
    // chunk: Float32Array com múltiplo de 256 amostras. Devolve o mesmo tamanho (atrasado 256 amostras).
    process(chunk) {
      if (!this.cfg) return chunk;
      const out = new Float32Array(chunk.length);
      for (let p = 0; p + H <= chunk.length; p += H) { this.inb.copyWithin(0, H); this.inb.set(chunk.subarray(p, p + H), H); this._frame(out, p); }
      return out;
    }
    _frame(out, p) {
      const { re, im, noise, prevP, prevG, g } = this; const c = this.cfg;
      for (let i = 0; i < N; i++) { re[i] = this.inb[i] * win[i]; im[i] = 0; }
      fft(re, im, false);
      // 1) estimativa do ruído: desce rápido, sobe devagar (e só quando o quadro não parece fala)
      let tot = 0, ntot = 0; const P = new Float32Array(B);
      for (let k = 0; k < B; k++) { P[k] = re[k] * re[k] + im[k] * im[k] + 1e-12; tot += P[k]; ntot += noise[k]; }
      const init = this.frames < 8; const speechy = !init && tot > 2.2 * ntot;
      if (!speechy) this.hot = 0; else this.hot++;
      for (let k = 0; k < B; k++) {
        if (init) noise[k] = this.frames === 0 ? P[k] : noise[k] * 0.7 + P[k] * 0.3;
        else if (!speechy) noise[k] += (P[k] - noise[k]) * 0.04;            // só ruído: média móvel (sem viés)
        else if (this.hot > 50) noise[k] += (P[k] - noise[k]) * 0.02;       // "fala" por mais de ~0,8 s = ruído novo/mais alto
        else if (P[k] < noise[k]) noise[k] += (P[k] - noise[k]) * 0.04;
      }
      // 2) ganho Wiener com SNR a priori (decision-directed)
      for (let k = 0; k < B; k++) {
        const nz = noise[k] * 1.0 + 1e-12; const post = P[k] / nz; const prior = 0.94 * (prevG[k] * prevG[k] * prevP[k] / nz) + 0.06 * Math.max(post - 1, 0);
        let G = prior / (prior + c.beta); if (G < this.gmin) G = this.gmin; if (k < this.hp) G = this.gmin; g[k] = G;
      }
      for (let k = 1; k < B - 1; k++) { const s = (g[k - 1] + 2 * g[k] + g[k + 1]) / 4; g[k] = Math.max(this.gmin, Math.min(1, s * 0.5 + g[k] * 0.5)); }
      for (let k = 0; k < B; k++) { const t = g[k] > prevG[k] ? 0.85 : 0.4; const G = prevG[k] + (g[k] - prevG[k]) * t; prevP[k] = P[k]; prevG[k] = G; g[k] = G; }
      for (let k = 0; k < B; k++) { re[k] *= g[k]; im[k] *= g[k]; if (k > 0 && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
      im[0] = 0; im[N / 2] = 0;
      fft(re, im, true);
      // 3) overlap-add: a 1ª metade completa as amostras pendentes; a 2ª fica para o próximo quadro
      for (let i = 0; i < H; i++) out[p + i] = this.out[i] + re[i] * win[i];
      for (let i = 0; i < H; i++) this.out[i] = re[H + i] * win[H + i];
      this.frames++;
    }
  }
  return { Denoiser, LEVELS, N, H };
});
