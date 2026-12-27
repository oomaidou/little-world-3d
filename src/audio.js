export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.ambientNodes = [];
    this.ambientTimers = [];
    this.map = 'meadow';
    this.ready = false;
  }

  ensure() {
    if (this.ctx) { this.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : .42;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = .004;
    comp.release.value = .2;
    this.master.connect(comp).connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoise();
    this.ready = true;
    this.startAmbient(this.map);
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : .42, t + .15);
    }
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * .92 + white * .08;
      data[i] = last * 3.2 + white * .25;
    }
    return buffer;
  }

  now() { return this.ctx.currentTime; }

  noise(duration, { gain = .2, filter = 'lowpass', freq = 1600, q = .7, attack = .002, dest = null } = {}) {
    if (!this.ctx) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = filter; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    const t = this.now();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(dest || this.master);
    src.start(t);
    src.stop(t + duration + .02);
    return { src, gain: g, filter: f };
  }

  tone(freq, duration, { type = 'sine', gain = .15, endFreq = null, attack = .004, dest = null } = {}) {
    if (!this.ctx) return null;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = this.now();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(dest || this.master);
    osc.start(t);
    osc.stop(t + duration + .03);
    return { osc, gain: g };
  }

  click() {
    if (!this.ready) return;
    this.tone(720, .045, { type: 'triangle', gain: .055, endFreq: 980 });
    this.noise(.02, { gain: .014, filter: 'highpass', freq: 2800 });
  }

  uiOpen() {
    if (!this.ready) return;
    this.tone(460, .08, { type: 'sine', gain: .045, endFreq: 680 });
    this.tone(760, .1, { type: 'triangle', gain: .028, endFreq: 900 });
  }

  shoot(type = 'pistol') {
    if (!this.ready) return;
    const t = this.now();
    if (type === 'shotgun') {
      this.noise(.22, { gain: .4, filter: 'lowpass', freq: 1300, q: .5 });
      this.noise(.09, { gain: .24, filter: 'highpass', freq: 900 });
      this.tone(96, .2, { type: 'sine', gain: .34, endFreq: 38 });
    } else if (type === 'rifle') {
      this.noise(.075, { gain: .3, filter: 'bandpass', freq: 1900, q: .55 });
      this.tone(150, .09, { type: 'square', gain: .13, endFreq: 48 });
      this.tone(70, .12, { type: 'sine', gain: .21, endFreq: 38 });
    } else if (type === 'sniper') {
      this.noise(.3, { gain: .42, filter: 'lowpass', freq: 700 });
      this.noise(.06, { gain: .3, filter: 'highpass', freq: 2400 });
      this.tone(110, .28, { type: 'sine', gain: .36, endFreq: 32 });
    } else {
      this.noise(.07, { gain: .26, filter: 'bandpass', freq: 2100, q: .6 });
      this.tone(150, .08, { type: 'triangle', gain: .14, endFreq: 60 });
      this.tone(82, .1, { type: 'sine', gain: .17, endFreq: 42 });
    }
  }

  hit(head = false) {
    if (!this.ready) return;
    this.tone(head ? 980 : 640, .05, { type: 'triangle', gain: head ? .15 : .1, endFreq: head ? 1380 : 760 });
    this.noise(.035, { gain: .08, filter: 'bandpass', freq: 900 });
  }

  hurt() {
    if (!this.ready) return;
    this.tone(260, .12, { type: 'sawtooth', gain: .045, endFreq: 160 });
    this.tone(320, .18, { type: 'triangle', gain: .035, endFreq: 180 });
  }

  ko() {
    if (!this.ready) return;
    this.tone(360, .13, { type: 'triangle', gain: .1, endFreq: 520 });
    this.tone(540, .22, { type: 'sine', gain: .085, endFreq: 720 });
    this.tone(880, .3, { type: 'sine', gain: .045, endFreq: 1050 });
  }

  cash() {
    if (!this.ready) return;
    this.tone(1320, .06, { type: 'triangle', gain: .06 });
    setTimeout(() => this.tone(1760, .11, { type: 'triangle', gain: .065 }), 60);
    this.tone(880, .1, { type: 'sine', gain: .028, endFreq: 1200 });
  }

  error() {
    if (!this.ready) return;
    this.tone(190, .12, { type: 'square', gain: .045, endFreq: 140 });
    this.tone(160, .16, { type: 'triangle', gain: .035, endFreq: 110 });
  }

  throwItem() {
    if (!this.ready) return;
    this.noise(.28, { gain: .08, filter: 'bandpass', freq: 800, q: 1.5, attack: .04 });
    this.tone(300, .18, { type: 'sine', gain: .03, endFreq: 160 });
  }

  reload() {
    if (!this.ready) return;
    this.noise(.05, { gain: .06, filter: 'highpass', freq: 2300 });
    setTimeout(() => this.noise(.04, { gain: .045, filter: 'highpass', freq: 3000 }), 130);
  }

  splash() {
    if (!this.ready) return;
    this.noise(.3, { gain: .14, filter: 'lowpass', freq: 1800, q: .4 });
    this.tone(230, .18, { type: 'sine', gain: .04, endFreq: 90 });
  }

  fireWhoosh() {
    if (!this.ready) return;
    this.noise(.4, { gain: .1, filter: 'bandpass', freq: 620, q: 1.6, attack: .02 });
    this.tone(110, .3, { type: 'sawtooth', gain: .03, endFreq: 70 });
  }

  clickCuff() {
    if (!this.ready) return;
    this.noise(.025, { gain: .12, filter: 'highpass', freq: 4200 });
    this.tone(2100, .025, { type: 'square', gain: .035, endFreq: 1800 });
    setTimeout(() => { this.noise(.025, { gain: .1, filter: 'highpass', freq: 4000 }); }, 70);
  }

  hook() {
    if (!this.ready) return;
    this.noise(.16, { gain: .075, filter: 'bandpass', freq: 1100, q: 2 });
    this.tone(460, .13, { type: 'triangle', gain: .038, endFreq: 900 });
  }

  phoneOpen() {
    if (!this.ready) return;
    this.tone(520, .1, { type: 'sine', gain: .045, endFreq: 840 });
    setTimeout(() => this.tone(1040, .12, { type: 'triangle', gain: .035, endFreq: 1200 }), 80);
  }

  mapTransition() {
    if (!this.ready) return;
    this.noise(.6, { gain: .05, filter: 'bandpass', freq: 450, q: 1.2, attack: .18 });
    this.tone(220, .45, { type: 'sine', gain: .035, endFreq: 340 });
  }

  startAmbient(mapId) {
    this.map = mapId;
    if (!this.ready) return;
    this.stopAmbient();
    const ctx = this.ctx;
    const t = this.now();
    if (mapId === 'backrooms') {
      // fluorescent hum
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = 120;
      osc2.type = 'triangle'; osc2.frequency.value = 240.6;
      g.gain.value = .012;
      osc.connect(g).connect(this.master);
      osc2.connect(g);
      osc.start(t); osc2.start(t);
      this.ambientNodes.push({ osc, osc2, g });
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 340;
      const ng = ctx.createGain(); ng.gain.value = .015;
      src.connect(f).connect(ng).connect(this.master);
      src.start(t);
      this.ambientNodes.push({ src, g: ng });
    } else if (mapId === 'beach') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 750; f.Q.value = .5;
      const g = ctx.createGain(); g.gain.value = .04;
      const lfo = ctx.createOscillator(); lfo.frequency.value = .11;
      const lg = ctx.createGain(); lg.gain.value = .025;
      lfo.connect(lg).connect(g.gain);
      src.connect(f).connect(g).connect(this.master);
      src.start(t); lfo.start(t);
      this.ambientNodes.push({ src, lfo, g });
    } else if (mapId === 'construction') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300; f.Q.value = .8;
      const g = ctx.createGain(); g.gain.value = .018;
      src.connect(f).connect(g).connect(this.master);
      src.start(t);
      this.ambientNodes.push({ src, g });
      this.ambientTimers.push(setInterval(() => {
        if (!this.ready || this.muted) return;
        this.tone(84 + Math.random() * 22, .14, { type: 'square', gain: .014, endFreq: 60 });
      }, 3600));
    } else {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .35;
      const g = ctx.createGain(); g.gain.value = .018;
      src.connect(f).connect(g).connect(this.master);
      src.start(t);
      this.ambientNodes.push({ src, g });
      this.ambientTimers.push(setInterval(() => {
        if (!this.ready || this.muted) return;
        const base = 1200 + Math.random() * 1100;
        for (let i = 0; i < 2; i++) {
          setTimeout(() => {
            if (!this.ready || this.muted) return;
            this.tone(base + i * 170, .08, { type: 'sine', gain: .012, endFreq: base + i * 170 + 160 });
          }, i * 100);
        }
      }, 5800 + Math.random() * 4000));
    }
  }

  stopAmbient() {
    for (const n of this.ambientNodes) {
      try { n.osc?.stop(); n.osc2?.stop(); n.src?.stop(); n.lfo?.stop(); n.g?.disconnect(); } catch { /* noop */ }
    }
    this.ambientNodes = [];
    for (const t of this.ambientTimers) clearInterval(t);
    this.ambientTimers = [];
  }
}
