/* Motor de voz (janela oculta, sempre ativo): microfone -> VAD -> envia falas; toca respostas e sons. */
(function () {
  const api = window.api; const { Segmenter, encodeWav } = window.ZeusVAD;
  let cfg = { micId: '', outId: '', sensitivity: 'media', listening: true, volume: 1, chime: true, denoise: 'medio', rate: 1, winVoice: '' };
  let ana = null, ctx = null, stream = null, node = null, seg = null, starting = false, playing = 0, lastLevel = 0, retry = null, lastChunk = 0, rec = null;
  const u8b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const b64u8 = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

  async function listDevices() {
    try { const d = await navigator.mediaDevices.enumerateDevices(); const f = (k) => d.filter((x) => x.kind === k).map((x, i) => ({ id: x.deviceId, label: x.label || (k === 'audioinput' ? 'Microfone ' : 'Saída ') + (i + 1) }));
      api.send('voice:devices', { mics: f('audioinput'), outs: f('audiooutput') }); } catch {}
  }
  async function stopMic() {
    try { node && node.disconnect(); } catch {} try { stream && stream.getTracks().forEach((t) => t.stop()); } catch {} try { ctx && (await ctx.close()); } catch {}
    node = null; stream = null; ctx = null; seg = null;
  }
  async function startMic() {
    if (starting) return; starting = true; clearTimeout(retry);
    try {
      await stopMic(); if (!cfg.listening) { starting = false; return; }
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }; if (cfg.micId) audio.deviceId = { exact: cfg.micId };
      try { stream = await navigator.mediaDevices.getUserMedia({ audio }); }
      catch (e) { if (cfg.micId) { delete audio.deviceId; stream = await navigator.mediaDevices.getUserMedia({ audio }); api.send('voice:error', { message: 'O microfone escolhido não está disponível; usei o padrão.' }); } else throw e; }
      ctx = new AudioContext({ sampleRate: 16000, latencyHint: 'interactive' }); await ctx.audioWorklet.addModule('denoise-core.js'); await ctx.audioWorklet.addModule('mic-worklet.js');
      const src = ctx.createMediaStreamSource(stream); ana = ctx.createAnalyser(); ana.fftSize = 1024; src.connect(ana); node = new AudioWorkletNode(ctx, 'zeus-mic', { processorOptions: { denoise: cfg.denoise } }); const mute = ctx.createGain(); mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(ctx.destination);
      if (ctx.state !== 'running') { try { await ctx.resume(); } catch {} }
      lastChunk = performance.now(); seg = new Segmenter({ sampleRate: ctx.sampleRate, sensitivity: cfg.sensitivity }); seg.setPaused(playing > 0);
      node.port.onmessage = (e) => onChunk(e.data);
      listDevices();
    } catch (e) {
      api.send('voice:error', { message: 'Não consegui abrir o microfone: ' + (e.message || e.name) + '. Verifique a permissão de microfone do Windows (Privacidade > Microfone).' });
      retry = setTimeout(startMic, 20000);
    } finally { starting = false; }
  }
  function onChunk(chunk) {
    lastChunk = performance.now(); if (rec) { rec.parts.push(chunk.slice()); for (let i = 0; i < chunk.length; i++) { const a = Math.abs(chunk[i]); if (a > rec.peak) rec.peak = a; } }
    if (!seg) return;
    for (const ev of seg.push(chunk)) {
      if (ev.type === 'level') { const t = performance.now(); if (t - lastLevel > 90) { lastLevel = t; api.send('voice:level', { rms: ev.rms }); } }
      else if (ev.type === 'start') api.send('voice:vad', { speaking: true });
      else if (ev.type === 'cancel') api.send('voice:vad', { speaking: false });
      else if (ev.type === 'end') { api.send('voice:vad', { speaking: false }); api.send('voice:utterance', { wavB64: u8b64(encodeWav(ev.samples, ctx ? ctx.sampleRate : 16000)), durationMs: ev.durationMs }); }
    }
  }

  // vigia: se o microfone parar de entregar áudio (Windows suspendeu, aparelho trocado...), reabre sozinho
  setInterval(() => {
    if (!cfg.listening || starting) return;
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx && performance.now() - lastChunk > 6000) { api.send('voice:error', { message: 'O microfone parou de enviar áudio; reiniciando-o…' }); startMic(); }
    if (stream && stream.getAudioTracks().every((t) => t.readyState === 'ended')) startMic();
  }, 3000);
  // teste de microfone: grava alguns segundos e devolve o clipe + o pico de volume
  function testRecord(ms) {
    if (!ctx || !cfg.listening) return api.send('voice:testClip', { error: 'O microfone está desligado (modo privacidade) ou não abriu.' });
    rec = { parts: [], peak: 0, raw: 0 }; const buf = ana ? new Float32Array(ana.fftSize) : null;
    const iv = setInterval(() => { if (!rec || !buf) return; ana.getFloatTimeDomainData(buf); for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > rec.raw) rec.raw = a; } }, 40); // pico do sinal ANTES do supressor de ruído
    setTimeout(() => { clearInterval(iv);
      const r = rec; rec = null; if (!r) return; let n = 0; r.parts.forEach((p) => (n += p.length)); const all = new Float32Array(n); let o = 0; r.parts.forEach((p) => { all.set(p, o); o += p.length; });
      api.send('voice:testClip', { wavB64: u8b64(encodeWav(all, ctx ? ctx.sampleRate : 16000)), peak: r.peak, raw: r.raw, ms: Math.round(n / (ctx ? ctx.sampleRate : 16000) * 1000) });
    }, ms);
  }
  // procura qual microfone está mandando som (sem filtros do Chromium): fale durante a busca
  async function scanMics() {
    const out = []; let devs = []; try { devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId); } catch {}
    for (const d of devs) {
      let st = null, c2 = null, peak = 0, err = '';
      try { st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: d.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        c2 = new AudioContext(); const a2 = c2.createAnalyser(); a2.fftSize = 1024; c2.createMediaStreamSource(st).connect(a2); if (c2.state !== 'running') await c2.resume(); const b = new Float32Array(1024); const t0 = performance.now();
        while (performance.now() - t0 < 1400) { await new Promise((r) => setTimeout(r, 40)); a2.getFloatTimeDomainData(b); for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > peak) peak = v; } }
      } catch (e) { err = e.name || 'erro'; }
      try { st && st.getTracks().forEach((t) => t.stop()); } catch {} try { c2 && (await c2.close()); } catch {}
      out.push({ id: d.deviceId, label: d.label || 'Microfone', peak, err });
    }
    api.send('voice:scan', { list: out });
  }
  api.on('engine:scanMics', () => scanMics());
  api.on('engine:testRecord', ({ ms }) => testRecord(ms || 4000));

  // ---------- saída de áudio
  const pause = (on) => { if (on) { playing++; seg && seg.setPaused(true); } else { playing = Math.max(0, playing - 1); if (!playing) setTimeout(() => { if (!playing && seg) seg.setPaused(false); }, 200); } };
  const currentAudio = new Set();
  async function playWav(id, wavB64, mime = 'audio/wav') {
    pause(true);
    try {
      const url = URL.createObjectURL(new Blob([b64u8(wavB64)], { type: mime })); const a = new Audio(url); a.volume = Math.max(0, Math.min(1, cfg.volume)); currentAudio.add(a);
      if (cfg.outId && a.setSinkId) { try { await a.setSinkId(cfg.outId); } catch {} }
      await new Promise((res) => { a.onended = res; a.onerror = res; a.play().catch(res); });
      currentAudio.delete(a); URL.revokeObjectURL(url);
    } finally { pause(false); api.send('voice:playEnd', { id }); }
  }
  // meilleure voix française installée sous Windows : celle choisie ; sinon les « naturelles/en ligne » puis les connues
  function ptVoices() { return speechSynthesis.getVoices().filter((x) => /^fr/i.test(x.lang)); }
  function pickVoice() { const l = ptVoices(); return l.find((x) => cfg.winVoice && x.name === cfg.winVoice) || l.find((x) => /natural|online/i.test(x.name) && /fr[-_]FR/i.test(x.lang)) || l.find((x) => /denise|eloise|henri|vivienne|hortense|julie|paul/i.test(x.name) && /fr[-_]FR/i.test(x.lang)) || l.find((x) => /fr[-_]FR/i.test(x.lang)) || l[0]; }
  const sendVoices = () => { try { api.send('voice:winVoices', ptVoices().map((x) => ({ name: x.name, lang: x.lang }))); } catch {} };
  try { speechSynthesis.onvoiceschanged = sendVoices; sendVoices(); } catch {}
  function speakLocal(id, text) {
    pause(true); let fin = false;
    const done = () => { if (fin) return; fin = true; clearTimeout(guard); pause(false); api.send('voice:playEnd', { id }); };
    const guard = setTimeout(done, 3000 + text.length * 110); // segurança: se o Windows não disparar "fim da fala"
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = 'fr-FR'; u.volume = Math.max(0, Math.min(1, cfg.volume)); const v = pickVoice(); u.rate = Math.max(0.6, Math.min(1.5, cfg.rate || 1));
      if (v) u.voice = v; u.onend = done; u.onerror = done; speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch { done(); }
  }
  let cctx = null;
  async function chime(kind) {
    if (!cfg.chime && !['alarm', 'pre', 'warn', 'tick'].includes(kind)) return;
    try {
      cctx = cctx || new AudioContext(); if (cfg.outId && cctx.setSinkId) { try { await cctx.setSinkId(cfg.outId); } catch {} } if (cctx.state === 'suspended') await cctx.resume();
      const seq = { wake: [[660, 0, .09], [990, .1, .12]], done: [[990, 0, .08], [660, .09, .1]], error: [[220, 0, .25]], pre: [[784, 0, .14], [1047, .16, .2]], warn: [[988, 0, .12], [988, .2, .12], [1319, .4, .22]], tick: [[1500, 0, .05]], alarm: [[880, 0, .18], [880, .3, .18], [880, .6, .18], [1175, .9, .3], [880, 1.5, .18], [880, 1.8, .18], [1175, 2.1, .4]] }[kind] || [];
      pause(true); const t0 = cctx.currentTime; let end = 0;
      for (const [f, at, d] of seq) { const o = cctx.createOscillator(), g = cctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.25 * cfg.volume + 0.001, t0 + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d); o.connect(g); g.connect(cctx.destination); o.start(t0 + at); o.stop(t0 + at + d + 0.02); end = Math.max(end, at + d); }
      setTimeout(() => pause(false), (end + 0.1) * 1000);
    } catch {}
  }
  api.on('engine:config', (c) => { const restart = c.micId !== cfg.micId || c.listening !== cfg.listening || !ctx; const wasSens = cfg.sensitivity, wasDn = cfg.denoise; cfg = { ...cfg, ...c }; if (seg && c.sensitivity !== wasSens) seg.setSensitivity(c.sensitivity); if (node && c.denoise && c.denoise !== wasDn) node.port.postMessage({ denoise: c.denoise }); if (restart) startMic(); });
  api.on('engine:play', ({ id, wavB64, mime }) => playWav(id, wavB64, mime));
  api.on('engine:speakLocal', ({ id, text }) => speakLocal(id, text));
  api.on('engine:chime', ({ kind }) => chime(kind));
  api.on('engine:stop', () => { currentAudio.forEach((a) => { try { a.pause(); a.dispatchEvent(new Event('ended')); } catch {} }); try { speechSynthesis.cancel(); } catch {} });
  navigator.mediaDevices.addEventListener('devicechange', () => { listDevices(); });
  speechSynthesis.onvoiceschanged = () => {};
  api.send('engine:ready', {});
})();
