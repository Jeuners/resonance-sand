// Sound from note events: no samples, no audio files. Drone + glass bells + reverb (WebAudio).
// Key: A minor pentatonic (A C D E G), root A2 = 110 Hz, 54 BPM. Change the constants to retune.
// Never starts on its own: start() must be called from a click.
const A2 = 110;
const PENTA = [0, 3, 5, 7, 10];
const TON = [];                                   // 15 notes: A3 to G5
for (let o = 0; o < 3; o++) for (const s of PENTA) TON.push(12 + o * 12 + s);
const hz = (halbtoene) => A2 * 2 ** (halbtoene / 12);
const EIGHTH = 60 / 54 / 2;

function impulse(ctx, sekunden, abfall) {
  const n = Math.floor(ctx.sampleRate * sekunden), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** abfall;
  }
  return buf;
}

export class Sound {
  constructor() {
    this.an = false; this.volume = 0.5; this.density = 0.6; this.amp = 0;
    this.n = 1; this.m = 2; this.pos = 5;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.an) return;
      document.hidden ? this.ctx.suspend() : this.ctx.resume();
    });
  }

  async start() {
    if (!this.ctx) this.build();
    await this.ctx.resume();
    this.an = true;
    this.master.gain.setTargetAtTime(this.volume * 0.6, this.ctx.currentTime, 0.8); // fade in gently
    this.nextTime = this.ctx.currentTime + 0.2;
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 100);
    this.setMode(this.n, this.m, false);
  }

  stop() {
    if (!this.ctx) return;
    this.an = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    clearInterval(this.timer);
    setTimeout(() => { if (!this.an) this.ctx.suspend(); }, 1500);
  }

  setVolume(v) { this.volume = v; if (this.an) this.master.gain.setTargetAtTime(v * 0.6, this.ctx.currentTime, 0.1); }

  build() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    this.bus = ctx.createGain();
    const reverb = ctx.createConvolver(); reverb.buffer = impulse(ctx, 3.4, 2.4);
    const reverbLevel = ctx.createGain(); reverbLevel.gain.value = 0.6;
    this.bus.connect(this.master); this.bus.connect(reverb); reverb.connect(reverbLevel).connect(this.master);
    this.master.connect(comp).connect(ctx.destination);

    // Drone: sub A0 + root A1 (55 Hz), a little A2 and a fifth on top
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 420;
    const dg = ctx.createGain(); dg.gain.value = 0.3;
    this.filter.connect(dg).connect(this.bus);
    for (const [f, g, cent] of [[27.5, 0.3, 0], [55, 0.65, 0], [55, 0.3, 5], [110, 0.12, 4], [165, 0.04, -3]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = f; o.detune.value = cent; og.gain.value = g;
      o.connect(og).connect(this.filter); o.start();
    }
    const lfo = ctx.createOscillator(), lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.06; lfoDepth.gain.value = 0.06; lfo.connect(lfoDepth).connect(dg.gain); lfo.start();

    // "Om" voice: sawtooth waves at 55 Hz through two vowel filters. A slow cycle (about 9 s)
    // opens the formant from "m" (closed) to "o" (open) and back.
    const voice = ctx.createGain(); voice.gain.value = 0.2;
    const source = ctx.createGain(); source.gain.value = 1;
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 1800;
    source.connect(low);
    for (const [f, cent] of [[55, -6], [55, 6], [110, 0]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cent;
      const og = ctx.createGain(); og.gain.value = f === 110 ? 0.25 : 0.5;
      o.connect(og).connect(source); o.start();
    }
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 390; f1.Q.value = 5;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 820; f2.Q.value = 7;
    const g2 = ctx.createGain(); g2.gain.value = 0.55;
    low.connect(f1); low.connect(f2); f1.connect(voice); f2.connect(g2).connect(voice);
    voice.connect(this.bus);
    const om = ctx.createOscillator(), omDepth = ctx.createGain(), omDepth2 = ctx.createGain();
    om.frequency.value = 0.11; omDepth.gain.value = 140; omDepth2.gain.value = 260;
    om.connect(omDepth).connect(f1.frequency); om.connect(omDepth2).connect(f2.frequency); om.start();

    // Pad voice follows the vibration pattern
    this.pad = ctx.createOscillator(); this.pad.type = 'triangle'; this.pad.frequency.value = hz(TON[0] - 12);
    const pg = ctx.createGain(); pg.gain.value = 0.05;
    this.pad.connect(pg).connect(this.bus); this.pad.start();
  }

  /** Pattern n,m -> one scale note; the pad glides there, plus a short arpeggio. */
  setMode(n, m, arp = true) {
    this.n = n; this.m = m;
    if (!this.an) return;
    const idx = (n * 2 + m * 3) % TON.length;
    this.pad.frequency.setTargetAtTime(hz(TON[idx % 5] - 12), this.ctx.currentTime, 0.9);
    this.pos = idx;
    if (arp && this.density > 0) {
      const t = this.ctx.currentTime + 0.05;
      [0, 2, 4].forEach((s, i) => this.bell(t + i * 0.32, (idx + s) % TON.length, 0.45 * this.density + 0.1));
    }
  }

  tick() {
    const ctx = this.ctx, a = Math.min(this.amp, 1);
    this.filter.frequency.setTargetAtTime(300 + a * 1100, ctx.currentTime, 0.4);
    while (this.nextTime < ctx.currentTime + 0.3) {
      if (Math.random() < this.density * a * 0.9) {
        this.pos = Math.max(0, Math.min(TON.length - 1, this.pos + [-2, -1, 1, 2][(Math.random() * 4) | 0]));
        this.bell(this.nextTime, this.pos, 0.25 + 0.5 * a * Math.random());
      }
      this.nextTime += EIGHTH;
    }
  }

  /** Glass bell: FM with overtones, long decay, random stereo position. */
  bell(t, idx, vel) {
    const ctx = this.ctx, f = hz(TON[idx]);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    const env = ctx.createGain(), pan = ctx.createStereoPanner();
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.value = f * 1.2 * vel;
    mod.connect(mg).connect(car.frequency);
    const duration = 2.6 + 2 * (1 - idx / TON.length);
    env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(0.35 * vel, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    pan.pan.value = Math.random() * 1.2 - 0.6;
    car.connect(env); env.connect(pan).connect(this.bus);
    // bright overtone, shorter
    const harm = ctx.createOscillator(), og = ctx.createGain();
    harm.frequency.value = f * 2.756; og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(0.06 * vel, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + duration * 0.35);
    harm.connect(og).connect(pan);
    for (const o of [car, mod, harm]) { o.start(t); o.stop(t + duration + 0.1); }
  }
}
