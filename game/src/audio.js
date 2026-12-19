// All sound is synthesized with WebAudio: a puttering mail-plane engine
// whose pitch follows the throttle, wind that rises with airspeed, and
// small chimes for rings, warnings and the landing roll. Nothing loads.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  // Browsers only allow audio after a gesture, so the graph is built on
  // the first click or keypress and simply stays silent before that.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, chopped by a slow LFO
    // so it putters like a small piston engine rather than humming.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const chop = ctx.createOscillator();
    chop.type = 'square';
    chop.frequency.value = 11;
    const chopGain = ctx.createGain();
    chopGain.gain.value = 0.35;
    chop.connect(chopGain);
    chopGain.connect(this.engineGain.gain);
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    chop.start();
    this.subOsc = sub;
    this.chopOsc = chop;

    // Wind: looped filtered noise, gain tied to airspeed each frame.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 650;
    windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  // Called every frame with the flight state; smooth ramps keep the
  // engine from zippering as the throttle moves.
  update(throttle, speed, airborne, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = running ? 52 + throttle * 88 : 0;
    this.engineOsc.frequency.setTargetAtTime(Math.max(rpm, 1), t, 0.08);
    this.subOsc.frequency.setTargetAtTime(Math.max(rpm / 2, 1), t, 0.08);
    this.chopOsc.frequency.setTargetAtTime(8 + throttle * 17, t, 0.1);
    this.engineGain.gain.setTargetAtTime(running ? 0.045 + throttle * 0.075 : 0, t, 0.12);
    const wind = airborne ? Math.min(0.14, Math.max(0, (speed - 18) * 0.0022)) : speed * 0.0006;
    this.windGain.gain.setTargetAtTime(wind, t, 0.25);
  }

  tone(freq, dur, type, gain, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  ringChime(centred) {
    this.tone(880, 0.35, 'sine', 0.16);
    this.tone(1318, 0.45, 'sine', 0.14, 0.09);
    if (centred) this.tone(1760, 0.6, 'sine', 0.15, 0.18);
  }

  warning() {
    this.tone(1180, 0.14, 'square', 0.045);
    this.tone(1180, 0.14, 'square', 0.045, 0.2);
  }

  thump(hard) {
    this.tone(hard ? 70 : 95, 0.3, 'sine', hard ? 0.4 : 0.22, 0, 38);
  }

  crash() {
    this.tone(160, 0.9, 'sawtooth', 0.3, 0, 34);
    this.tone(90, 1.1, 'square', 0.22, 0.05, 28);
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.16, i * 0.14));
  }
}
