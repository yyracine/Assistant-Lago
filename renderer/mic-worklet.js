// Captura do microfone (AudioWorklet): aplica o supressor de ruído (denoise-core.js) e entrega blocos de 1024 amostras.
class ZeusMic extends AudioWorkletProcessor {
  constructor(o) {
    super(); this.buf = new Float32Array(1024); this.n = 0; this.dn = null; this.level = (o && o.processorOptions && o.processorOptions.denoise) || 'medio';
    this.setLevel(this.level); this.port.onmessage = (e) => { if (e.data && e.data.denoise) this.setLevel(e.data.denoise); };
  }
  setLevel(l) {
    this.level = l; const D = globalThis.ZeusDenoise;
    if (!D || l === 'off') { this.dn = null; return; }
    if (!this.dn) this.dn = new D.Denoiser({ sampleRate, level: l }); else this.dn.setLevel(l);
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]; if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { let o = this.dn ? this.dn.process(this.buf) : this.buf.slice(0);
        let bad = false; for (let k = 0; k < o.length; k += 16) if (!Number.isFinite(o[k])) { bad = true; break; }
        if (bad) { if (this.dn) this.dn.reset(); o = this.buf.slice(0); } // se o supressor falhar, passa o áudio original
        this.port.postMessage(o); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('zeus-mic', ZeusMic);
