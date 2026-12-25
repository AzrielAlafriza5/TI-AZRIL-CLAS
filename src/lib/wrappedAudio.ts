/**
 * Procedural Web Audio API soundtrack & paper page-turn sound effects
 * for the IT AZRIL CLAS Wrapped interactive book. Zero external audio assets needed.
 */

class WrappedAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private isMuted = false;
  private isPlayingMusic = false;
  private step = 0;

  // Warm nostalgic Fmaj7 -> Dm7 -> Bbmaj7 -> C6 chord progression (Hz)
  private readonly chords: number[][] = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [116.54, 174.61, 220.0, 293.66], // Bbmaj7
    [130.81, 196.0, 220.0, 261.63],  // C6
  ];

  // Delicate music-box melody notes per bar
  private readonly melody: Array<number | null> = [
    523.25, null, 659.25, 587.33, 523.25, null, 440.0, null,
    587.33, null, 523.25, 440.0, 349.23, null, 440.0, null,
    466.16, null, 587.33, 523.25, 440.0, null, 349.23, null,
    392.0, null, 523.25, 587.33, 659.25, null, 523.25, null,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.08);
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public startMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.isPlayingMusic) return;

    this.isPlayingMusic = true;
    this.step = 0;

    // Gentle ascending harp chime when opening the book
    this.playOpenBookChime();

    const tickMs = 460; // ~130 eighth-note pulse -> calm, warm tempo
    const playStep = () => {
      if (!this.isPlayingMusic || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;

      // Trigger warm soft pad chord every 8 steps
      if (this.step % 8 === 0) {
        const chordIdx = Math.floor(this.step / 8) % this.chords.length;
        const freqs = this.chords[chordIdx];
        for (const f of freqs) {
          const osc = this.ctx.createOscillator();
          const filter = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(520, now);

          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.032, now + 0.55);
          g.gain.exponentialRampToValueAtTime(0.0008, now + 3.6);

          osc.connect(filter);
          filter.connect(g);
          g.connect(this.masterGain);

          osc.start(now);
          osc.stop(now + 3.8);
        }
      }

      // Gentle electric-piano / bell melody
      const note = this.melody[this.step % this.melody.length];
      if (note) {
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const g = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(note, now);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(note * 2, now);

        const ovGain = this.ctx.createGain();
        ovGain.gain.value = 0.14;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.065, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 1.45);

        osc.connect(g);
        overtone.connect(ovGain);
        ovGain.connect(g);
        g.connect(this.masterGain);

        osc.start(now);
        overtone.start(now);
        osc.stop(now + 1.5);
        overtone.stop(now + 1.5);
      }

      this.step++;
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, tickMs);
  }

  public stopMusic(): void {
    this.isPlayingMusic = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /**
   * Realistic paper-flip sound effect synthesized using filtered noise burst
   * with a sweeping bandpass resonance mimicking crisp book paper turning.
   */
  public playPageFlip(direction: 'next' | 'prev' = 'next'): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const duration = 0.28;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish noise for natural paper grain
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 1.15;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    if (direction === 'next') {
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(680, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(1900, now + duration);
    } else {
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(750, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(1450, now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.15);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.21);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + duration + 0.02);

    // Subtle soft page-settle thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(direction === 'next' ? 140 : 125, now + 0.16);
    thump.frequency.exponentialRampToValueAtTime(65, now + 0.26);
    thumpGain.gain.setValueAtTime(0.001, now + 0.16);
    thumpGain.gain.linearRampToValueAtTime(0.08, now + 0.18);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now + 0.16);
    thump.stop(now + 0.28);
  }

  public playOpenBookChime(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const notes = [349.23, 440.0, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.08, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 1.1);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 1.15);
    });
  }

  public playFinalFanfare(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const notes = [261.63, 349.23, 440.0, 523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.065, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 1.4);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 1.45);
    });
  }

  public playDownloadChime(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    [659.25, 880.0].forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.075, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, start + 0.45);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  public playStampImpact(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    // 1. Heavy low-end stamp thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(160, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.45, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.26);

    // 2. Crisp paper/ink seal transient burst
    const duration = 0.095;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.Q.value = 1.1;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + duration + 0.02);

    // 3. Subtle brass/gold resonance
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(523.25, now + 0.015);
    ringGain.gain.setValueAtTime(0.0001, now + 0.015);
    ringGain.gain.linearRampToValueAtTime(0.05, now + 0.03);
    ringGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.42);
    ring.connect(ringGain);
    ringGain.connect(this.masterGain);
    ring.start(now + 0.015);
    ring.stop(now + 0.44);
  }

  /**
   * Warm celebratory crowd cheer & rhythmic hand applause synthesized via
   * staggered bandpass noise claps plus a shimmering crowd formant swell.
   */
  public playCheerAndApplause(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const totalDuration = 2.65;

    // 1. Pre-generate short crisp clap buffer once for efficiency
    const clapLen = Math.floor(ctx.sampleRate * 0.085);
    const clapBuffer = ctx.createBuffer(1, clapLen, ctx.sampleRate);
    const clapData = clapBuffer.getChannelData(0);
    for (let i = 0; i < clapLen; i++) {
      const t = i / clapLen;
      // Sharp transient + tiny palm slap double-bounce
      const env = Math.exp(-t * 16) + 0.42 * Math.exp(-Math.pow((t - 0.18) * 18, 2));
      clapData[i] = (Math.random() * 2 - 1) * env;
    }

    // Schedule natural swarm of ~46 staggered hand claps swelling then tapering off
    const clapCount = 46;
    for (let i = 0; i < clapCount; i++) {
      const progress = i / clapCount;
      const offset = 0.04 + Math.pow(progress, 0.92) * (totalDuration - 0.45) + (Math.random() - 0.5) * 0.09;
      if (offset < 0) continue;

      const src = ctx.createBufferSource();
      src.buffer = clapBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950 + Math.random() * 1450;
      filter.Q.value = 1.6 + Math.random() * 1.1;

      // Envelope swells quickly at the start, stays warm in middle, fades smoothly
      const swell = Math.sin(Math.min(1, progress) * Math.PI);
      const gain = ctx.createGain();
      gain.gain.value = (0.04 + swell * 0.085) * (0.7 + Math.random() * 0.55);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now + offset);
    }

    // 2. Warm shimmering crowd cheer ("wooo / hooray" formant wash)
    const cheerSize = Math.floor(ctx.sampleRate * totalDuration);
    const cheerBuffer = ctx.createBuffer(1, cheerSize, ctx.sampleRate);
    const cheerData = cheerBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < cheerSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + white * 0.04;
      b1 = 0.98 * b1 + white * 0.05;
      b2 = 0.94 * b2 + white * 0.06;
      cheerData[i] = (b0 + b1 + b2 + white * 0.14) * 0.9;
    }

    const cheerBands = [
      { freq: 520, q: 2.2, peak: 0.065, peakEnd: 680 },
      { freq: 1120, q: 2.6, peak: 0.048, peakEnd: 1380 },
      { freq: 2150, q: 3.1, peak: 0.028, peakEnd: 1850 },
    ];

    for (const band of cheerBands) {
      const src = ctx.createBufferSource();
      src.buffer = cheerBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = band.q;
      filter.frequency.setValueAtTime(band.freq, now);
      filter.frequency.linearRampToValueAtTime(band.peakEnd, now + 0.75);
      filter.frequency.linearRampToValueAtTime(band.freq * 0.95, now + totalDuration);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(band.peak, now + 0.34);
      g.gain.setValueAtTime(band.peak * 0.92, now + 1.15);
      g.gain.exponentialRampToValueAtTime(0.0005, now + totalDuration);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + totalDuration + 0.05);
    }
  }
}

export const wrappedAudio = new WrappedAudioEngine();
