// Zero-asset procedural Web Audio API sound effects for Turf Rush 3D.

export const SFX_CONFIG = {
  CAPTURE_BASE_HZ: 370,
  CAPTURE_MAX_SEMITONES: 14,
  SHOCK_START_HZ: 165,
  SHOCK_END_HZ: 38,
  TENSION_BASE_HZ: 210,
  TENSION_COOLDOWN_MS: 2400,
} as const;

class SoundFxManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastTensionMs = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getReadyContext(): AudioContext | null {
    if (this.muted) return null;
    return this.unlock();
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Soft marimba/bubble pop whose pitch scales upward with both captured percent and combo.
   */
  playCapturePop(percentGained = 0.5, comboCount = 1): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const sizeStep = Math.min(8, Math.max(0, Math.floor(percentGained * 1.4)));
    const comboStep = Math.min(6, Math.max(0, comboCount - 1));
    const semitones = Math.min(14, sizeStep + comboStep);
    const baseFreq = SFX_CONFIG.CAPTURE_BASE_HZ * Math.pow(2, semitones / 12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.86, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.42, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    // Richer harmonic overtone for larger steals
    if (percentGained >= 1.2 || comboCount >= 3) {
      const overtone = ctx.createOscillator();
      const oGain = ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(baseFreq * 1.5, now + 0.025);
      oGain.gain.setValueAtTime(0.001, now + 0.025);
      oGain.gain.linearRampToValueAtTime(0.065, now + 0.04);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      overtone.connect(oGain);
      oGain.connect(ctx.destination);
      overtone.start(now + 0.025);
      overtone.stop(now + 0.18);
    }
  }

  /**
   * Crisp two-note arcade chime + subtle low thump when eliminating a rival.
   */
  playEliminationChime(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Subtle low thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.2, now + 0.01);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thump.connect(tGain);
    tGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.19);

    // Crisp two-note arcade chime
    const notes = [659.25, 987.77];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(freq, t);
      cGain.gain.setValueAtTime(0.001, t);
      cGain.gain.linearRampToValueAtTime(0.11, t + 0.012);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      chime.connect(cGain);
      cGain.connect(ctx.destination);
      chime.start(t);
      chime.stop(t + 0.17);
    });
  }

  /**
   * Short filtered noise burst for Dash (Space) or Sandstorm (E) whoosh.
   */
  playDashWhoosh(duration = 0.22): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(520, now + duration);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /**
   * Punchy bass zap for SHOCK / Thunder Shock ability.
   */
  playShockZap(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(SFX_CONFIG.SHOCK_START_HZ, now);
    bass.frequency.exponentialRampToValueAtTime(SFX_CONFIG.SHOCK_END_HZ, now + 0.24);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.24);

    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    bass.connect(filter);
    filter.connect(bGain);
    bGain.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.28);
  }

  /**
   * Soft tension cue when stepping outside home turf (rate-limited).
   */
  playOutsideTensionCue(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastTensionMs < SFX_CONFIG.TENSION_COOLDOWN_MS) return;

    const ctx = this.getReadyContext();
    if (!ctx) return;
    this.lastTensionMs = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(SFX_CONFIG.TENSION_BASE_HZ, now);
    osc.frequency.exponentialRampToValueAtTime(SFX_CONFIG.TENSION_BASE_HZ * 1.18, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /**
   * Subtle crisp click for arcade UI buttons.
   */
  playUiClick(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.035);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  /**
   * Short upbeat 3-note chord arpeggio on country conquest.
   */
  playVictoryFanfare(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}

export const soundFx = new SoundFxManager();
