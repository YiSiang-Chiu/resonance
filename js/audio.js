// Web Audio 合成引擎。訊號鏈：
// 音階 voice → bus → 低通濾波 → 扭曲 → 壓縮器(Limiter) → master → analyser → 喇叭
// 鼓組 → drumBus ───────────────────→ 壓縮器
(function () {
  const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25]; // A 小調五聲
  const PRESETS = { // vol 音量, a 起音, d 衰減, s 延音比例, r 釋放
    sub_bass:    { vol: .5,  a: .01,  d: .2,  s: .8,  r: .12 },
    acid_lead:   { vol: .26, a: .005, d: .15, s: .6,  r: .08 },
    fm_pluck:    { vol: .4,  a: .002, d: .18, s: .05, r: .25 },
    ambient_pad: { vol: .2,  a: .5,   d: .5,  s: .9,  r: 1.2 }
  };
  const E = { ctx: null, voices: {}, preset: 'acid_lead', presets: Object.keys(PRESETS) };

  E.init = function () {
    if (E.ctx) { E.ctx.resume(); return; }
    const c = E.ctx = new (window.AudioContext || window.webkitAudioContext)();
    E.bus = c.createGain(); E.drumBus = c.createGain();
    E.filter = c.createBiquadFilter(); E.filter.type = 'lowpass'; E.filter.Q.value = 4;
    E.shaper = c.createWaveShaper(); E.shaper.oversample = '4x';
    const comp = c.createDynamicsCompressor(); // 防破音：多鍵同按時壓住峰值
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 12;
    comp.attack.value = .003; comp.release.value = .2;
    E.master = c.createGain(); E.master.gain.value = .8;
    E.analyser = c.createAnalyser(); E.analyser.fftSize = 1024; E.analyser.smoothingTimeConstant = .8;
    E.bus.connect(E.filter); E.filter.connect(E.shaper); E.shaper.connect(comp);
    E.drumBus.connect(comp); comp.connect(E.master); E.master.connect(E.analyser); E.analyser.connect(c.destination);
    E.freq = new Uint8Array(E.analyser.frequencyBinCount); E.wave = new Uint8Array(E.analyser.fftSize);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    E.noiseBuf = nb;
    E.setCutoff(.7); E.setDist(.12);
  };

  E.setCutoff = v => { // v: 0~1 → 200Hz ~ 18kHz（對數）
    const f = 200 * Math.pow(90, v);
    if (E.ctx) E.filter.frequency.setTargetAtTime(f, E.ctx.currentTime, .03);
    return f;
  };
  E.setDist = v => {
    if (!E.ctx) return;
    const k = 1 + v * 10, n = 256, cv = new Float32Array(n);
    for (let i = 0; i < n; i++) cv[i] = Math.tanh((i / (n - 1) * 2 - 1) * k);
    E.shaper.curve = cv;
  };

  E.noteOn = function (i) {
    if (!E.ctx || E.voices[i]) return; // 已在發聲就不重複
    const c = E.ctx, t = c.currentTime, f = SCALE[i], p = PRESETS[E.preset];
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(p.vol, t + p.a);
    g.gain.setTargetAtTime(p.vol * p.s, t + p.a, p.d);
    g.connect(E.bus);
    const nodes = [];
    const osc = (type, fr, det, dest) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = fr; o.detune.value = det || 0;
      o.connect(dest || g); o.start(t); nodes.push(o); return o;
    };
    const lp = (freq, q) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.Q.value = q; b.frequency.value = freq; b.connect(g); return b; };
    if (E.preset === 'sub_bass') { osc('sine', f / 2); osc('triangle', f / 4); }
    else if (E.preset === 'acid_lead') {
      const b = lp(3500, 10); b.frequency.setTargetAtTime(700, t, .2);
      osc('sawtooth', f, 0, b); osc('square', f, 7, b);
    } else if (E.preset === 'fm_pluck') {
      const m = c.createGain(); m.gain.setValueAtTime(f * 4, t); m.gain.setTargetAtTime(0, t, .15);
      const car = osc('sine', f); const mod = osc('sine', f * 2, 0, m); m.connect(car.frequency);
    } else { const b = lp(1400, 1); [-12, 0, 12].forEach(d => osc('sawtooth', f, d, b)); }
    E.voices[i] = { g, nodes, p };
  };

  E.noteOff = function (i) { // 平滑釋放，避免爆音
    const v = E.voices[i]; if (!v) return;
    const t = E.ctx.currentTime;
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.setTargetAtTime(0, t, v.p.r / 3);
    v.nodes.forEach(o => o.stop(t + v.p.r * 2 + .1));
    delete E.voices[i];
  };
  E.allOff = () => Object.keys(E.voices).forEach(E.noteOff);

  E.drum = function (type, vol) {
    if (!E.ctx) return;
    const c = E.ctx, t = c.currentTime, out = c.createGain();
    out.gain.value = vol == null ? 1 : vol; out.connect(E.drumBus);
    const env = (g, peak, dur) => { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); };
    const noise = (hp, dur, peak) => {
      const s = c.createBufferSource(); s.buffer = E.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
      const g = c.createGain(); env(g, peak, dur);
      s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * .5, dur + .02);
    };
    if (type === 'kick') {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + .12);
      env(g, 1, .45); o.connect(g); g.connect(out); o.start(t); o.stop(t + .5);
    } else if (type === 'snare') {
      noise(1500, .2, .6);
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 190;
      env(g, .4, .1); o.connect(g); g.connect(out); o.start(t); o.stop(t + .12);
    } else if (type === 'hat') { noise(7500, .06, .3); }
    else if (type === 'glitch') { // 短促連發切音
      for (let k = 0; k < 6; k++) {
        const o = c.createOscillator(), g = c.createGain(), st = t + k * .045;
        o.type = 'square'; o.frequency.value = SCALE[Math.floor(Math.random() * 9)] * [1, 2, 4][k % 3];
        g.gain.setValueAtTime(.16, st); g.gain.setValueAtTime(0, st + .03);
        o.connect(g); g.connect(out); o.start(st); o.stop(st + .035);
      }
    }
  };

  E.read = () => { if (!E.ctx) return null; E.analyser.getByteFrequencyData(E.freq); E.analyser.getByteTimeDomainData(E.wave); return E; };
  window.AudioEngine = E;
})();
