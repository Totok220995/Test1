// Procedural Web Audio engine: diesel turbo rumble, pneumatic air-brake hiss,
// turn-signal click, rain ambience, standard horn, and Indonesian Klakson Telolet Basuri.

export class BusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private muted = false;
  private initialized = false;
  private teloletPlaying = false;
  private teloletTimeout: number | null = null;
  private lastBrakeActive = false;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Diesel Engine Low Rumble
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      filter.Q.value = 2.2;
      this.engineFilter = filter;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.08;
      this.engineGain = engineGain;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 42;
      osc1.connect(filter);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 21;
      osc2.connect(filter);

      filter.connect(engineGain);
      engineGain.connect(master);
      osc1.start();
      osc2.start();
      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;

      // Subtle Turbo Whistle
      const turbo = ctx.createOscillator();
      turbo.type = 'sine';
      turbo.frequency.value = 600;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turbo.connect(turboGain);
      turboGain.connect(master);
      turbo.start();
      this.turboOsc = turbo;
      this.turboGain = turboGain;

      // Rain pink-ish noise loop
      const bufSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const out = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        out[i] = (lastOut + 0.08 * white) / 1.08;
        lastOut = out[i];
        out[i] *= 1.8;
      }
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1400;
      rainFilter.Q.value = 0.6;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      this.initialized = true;
    } catch {
      // Ignore Web Audio errors on locked browsers
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.06);
    }
  }

  public update(speedKmh: number, rpmRatio: number, throttling: boolean, braking: boolean, isRaining: boolean, isPlaying: boolean): void {
    if (!this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain || !this.turboOsc || !this.turboGain || !this.rainGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const baseFreq = 36 + rpmRatio * 68;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(
      140 + rpmRatio * 280 + (throttling ? 110 : 0),
      now,
      0.08,
    );
    const targetVol = isPlaying ? 0.1 + rpmRatio * 0.14 + (throttling ? 0.05 : 0) : 0.04;
    this.engineGain.gain.setTargetAtTime(targetVol, now, 0.08);

    const turboVol = isPlaying && speedKmh > 35 && throttling ? Math.min(0.032, (rpmRatio - 0.3) * 0.045) : 0;
    this.turboOsc.frequency.setTargetAtTime(750 + rpmRatio * 1250, now, 0.09);
    this.turboGain.gain.setTargetAtTime(Math.max(0, turboVol), now, 0.1);

    this.rainGain.gain.setTargetAtTime(isRaining ? 0.18 : 0, now, 0.35);

    // Pneumatic air-brake hiss on heavy brake release
    if (this.lastBrakeActive && !braking && speedKmh > 12 && isPlaying) {
      this.playAirBrakeHiss();
    }
    this.lastBrakeActive = braking;
  }

  public playAirBrakeHiss(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.28);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2600;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playBlinkerTick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = on ? 920 : 720;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playHornStart(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.hornOsc1) return;
    const now = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.value = 220;
    o2.frequency.value = 277.18; // major third air horn chord
    filter.type = 'bandpass';
    filter.frequency.value = 780;
    filter.Q.value = 1.4;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.03);

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    o1.start(now);
    o2.start(now);

    this.hornOsc1 = o1;
    this.hornOsc2 = o2;
    this.hornGain = gain;
  }

  public playHornStop(): void {
    if (!this.ctx || !this.hornOsc1 || !this.hornOsc2 || !this.hornGain) return;
    const now = this.ctx.currentTime;
    this.hornGain.gain.cancelScheduledValues(now);
    this.hornGain.gain.setTargetAtTime(0.0001, now, 0.03);
    const o1 = this.hornOsc1;
    const o2 = this.hornOsc2;
    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.hornGain = null;
    window.setTimeout(() => {
      try {
        o1.stop();
        o2.stop();
      } catch {
        // already stopped
      }
    }, 150);
  }

  public playTelolet(onComplete?: () => void): boolean {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.teloletPlaying) return false;
    this.teloletPlaying = true;

    // Iconic cheerful 6-horn Basuri melodic phrase ("Om Telolet Om")
    const notes: Array<[number, number, number]> = [
      // [freq, startOffset, duration]
      [523.25, 0.0, 0.14],
      [659.25, 0.15, 0.14],
      [783.99, 0.30, 0.16],
      [659.25, 0.48, 0.12],
      [783.99, 0.62, 0.16],
      [1046.5, 0.80, 0.24],
      [880.0, 1.07, 0.13],
      [783.99, 1.22, 0.13],
      [659.25, 1.37, 0.16],
      [783.99, 1.55, 0.14],
      [659.25, 1.71, 0.14],
      [523.25, 1.87, 0.32],
    ];

    const startTime = this.ctx.currentTime + 0.02;
    for (const [freq, offset, dur] of notes) {
      const t0 = startTime + offset;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(freq, t0);
      o2.frequency.setValueAtTime(freq * 1.004, t0); // warm air-horn chorus detune

      filter.type = 'bandpass';
      filter.frequency.value = freq * 1.8;
      filter.Q.value = 1.6;

      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.24, t0 + 0.015);
      g.gain.setValueAtTime(0.21, t0 + dur - 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur + 0.02);

      o1.connect(filter);
      o2.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      o1.start(t0);
      o2.start(t0);
      o1.stop(t0 + dur + 0.03);
      o2.stop(t0 + dur + 0.03);
    }

    if (this.teloletTimeout) window.clearTimeout(this.teloletTimeout);
    this.teloletTimeout = window.setTimeout(() => {
      this.teloletPlaying = false;
      onComplete?.();
    }, 2280);
    return true;
  }

  public playCollisionThud(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playCashChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1318.5, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public dispose(): void {
    if (this.teloletTimeout) window.clearTimeout(this.teloletTimeout);
    this.playHornStop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
