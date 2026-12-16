import type { PowerUpType } from '../game/powerups';

const MUTE_KEY = 'paperio2_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private userMuted: boolean;
  private sfxEnabled = true;
  private adMuted = false;

  constructor() {
    try {
      this.userMuted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.userMuted = false;
    }
  }

  private get effectiveMuted(): boolean {
    return this.userMuted || !this.sfxEnabled || this.adMuted;
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  setMuted(muted: boolean): void {
    this.userMuted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.effectiveMuted || typeof window === 'undefined') return null;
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

  unlock(): void {
    this.ensureContext();
  }

  isMuted(): boolean {
    return this.userMuted;
  }

  toggleMute(): boolean {
    this.userMuted = !this.userMuted;
    try {
      localStorage.setItem(MUTE_KEY, this.userMuted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (!this.userMuted) {
      this.playUiClick();
    }
    return this.userMuted;
  }

  /**
   * Mutes audio temporarily during video/rewarded ads without overwriting user mute preference.
   */
  setMutedForAd(muted: boolean): void {
    this.adMuted = muted;
  }

  /**
   * Ascending pitch pop/chime scaled by recent capture combo count.
   */
  playCapture(comboCount = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clampedCombo = Math.min(10, Math.max(1, comboCount));
    const semitoneRatio = Math.pow(2, (clampedCombo - 1) / 12);
    const baseFreq = 390 * semitoneRatio;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.38, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    if (clampedCombo >= 3) {
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(baseFreq * 1.5, now + 0.03);
      sGain.gain.setValueAtTime(0.001, now + 0.03);
      sGain.gain.linearRampToValueAtTime(0.06, now + 0.045);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      shimmer.connect(sGain);
      sGain.connect(ctx.destination);
      shimmer.start(now + 0.03);
      shimmer.stop(now + 0.17);
    }
  }

  /**
   * Punchy low-end thud + bright high snap on elimination.
   */
  playElimination(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Low-end thud
    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.18);
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.24, now + 0.01);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.22);

    // Bright high snap
    const snap = ctx.createOscillator();
    const sGain = ctx.createGain();
    snap.type = 'sine';
    snap.frequency.setValueAtTime(920, now + 0.015);
    snap.frequency.exponentialRampToValueAtTime(1420, now + 0.09);
    sGain.gain.setValueAtTime(0.001, now + 0.015);
    sGain.gain.linearRampToValueAtTime(0.11, now + 0.025);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    snap.connect(sGain);
    sGain.connect(ctx.destination);
    snap.start(now + 0.015);
    snap.stop(now + 0.16);
  }

  /**
   * Short upbeat arpeggio on stage clear / level up.
   */
  playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.07;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /**
   * Bright celebratory shimmer when a character reveals +10% true color.
   */
  playRevealAdvance(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [659.25, 880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.06;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /**
   * Descending defeat tone.
   */
  playDeath(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 311.13, 233.08];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.095;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.17);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  /**
   * Subtle crisp UI tap.
   */
  playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(510, now + 0.035);

    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Electric thunder crackle + resonant sweep on Volt Spark's [E] Thunder Shock.
   */
  playThunderShock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Electric discharge crackle sweep
    const snap = ctx.createOscillator();
    const sFilter = ctx.createBiquadFilter();
    const sGain = ctx.createGain();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(1480, now);
    snap.frequency.exponentialRampToValueAtTime(190, now + 0.24);
    sFilter.type = 'bandpass';
    sFilter.frequency.setValueAtTime(2200, now);
    sFilter.frequency.exponentialRampToValueAtTime(620, now + 0.24);
    sFilter.Q.value = 1.6;
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.22, now + 0.012);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    snap.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.27);

    // High electric chime sparkle
    [880, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.035;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  /**
   * Shimmering frosted-ice crystal whoosh + chime on Frost Fang's [E] Glacial Veil.
   */
  playGlacialVeil(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Airy crystalline shimmer swell
    const whoosh = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const wGain = ctx.createGain();
    whoosh.type = 'triangle';
    whoosh.frequency.setValueAtTime(320, now);
    whoosh.frequency.exponentialRampToValueAtTime(980, now + 0.34);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.34);
    filter.Q.value = 1.9;
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.14, now + 0.045);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    whoosh.connect(filter);
    filter.connect(wGain);
    wGain.connect(ctx.destination);
    whoosh.start(now);
    whoosh.stop(now + 0.4);

    // High frost bell triad (C6 - E6 - B6)
    [1046.5, 1318.5, 1975.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.045;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /**
   * Swirling desert wind sweep + warm pentatonic chime on Dune Strider's [E] Sandstorm.
   */
  playSandstorm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const gust = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gGain = ctx.createGain();
    gust.type = 'sawtooth';
    gust.frequency.setValueAtTime(160, now);
    gust.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    gust.frequency.exponentialRampToValueAtTime(190, now + 0.48);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(2100, now + 0.24);
    filter.frequency.exponentialRampToValueAtTime(900, now + 0.48);
    filter.Q.value = 1.4;
    gGain.gain.setValueAtTime(0.001, now);
    gGain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    gust.connect(filter);
    filter.connect(gGain);
    gGain.connect(ctx.destination);
    gust.start(now);
    gust.stop(now + 0.52);

    // Warm golden desert triad (D5 - F5 - A5)
    [587.33, 698.46, 880.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.05;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /**
   * Distinct procedural Web Audio effects for all 5 power-ups.
   */
  playPowerUp(type: PowerUpType): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'color_bomb') {
      // Deep paint-splash pop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.24);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
      return;
    }

    if (type === 'speed') {
      // Rising whoosh
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.24);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.22);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
      return;
    }

    if (type === 'shield') {
      // Energy hum + bright high ping
      const hum = ctx.createOscillator();
      const hGain = ctx.createGain();
      hum.type = 'triangle';
      hum.frequency.setValueAtTime(196, now);
      hum.frequency.exponentialRampToValueAtTime(293.66, now + 0.22);
      hGain.gain.setValueAtTime(0.001, now);
      hGain.gain.linearRampToValueAtTime(0.14, now + 0.03);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      hum.connect(hGain);
      hGain.connect(ctx.destination);
      hum.start(now);
      hum.stop(now + 0.3);

      const ping = ctx.createOscillator();
      const pGain = ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1046.5, now + 0.04);
      pGain.gain.setValueAtTime(0.001, now + 0.04);
      pGain.gain.linearRampToValueAtTime(0.11, now + 0.06);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      ping.connect(pGain);
      pGain.connect(ctx.destination);
      ping.start(now + 0.04);
      ping.stop(now + 0.27);
      return;
    }

    if (type === 'freeze') {
      // Crystalline chime cascade
      [1174.66, 1567.98, 2093.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.055;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
      return;
    }

    // Magnet: warm dual-tone sweep
    [330, 495, 660].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.05;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }
}

export const soundEngine = new SoundEngine();
