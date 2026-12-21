import bgmLoopUrl from '../assets/bgm-loop.wav';

const BGM_MUTE_STORAGE_KEY = 'turf_rush_muted';
const DEFAULT_BGM_VOLUME = 0.28;

class AudioManager {
  private audio: HTMLAudioElement | null = null;
  private muted = false;
  private adPaused = false;
  private unlocked = false;
  private volume = DEFAULT_BGM_VOLUME;
  private visibilityBound = false;

  constructor() {
    this.muted = this.readMutedFromStorage();
  }

  private readMutedFromStorage(): boolean {
    try {
      return localStorage.getItem(BGM_MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private writeMutedToStorage(val: boolean): void {
    try {
      localStorage.setItem(BGM_MUTE_STORAGE_KEY, val ? '1' : '0');
    } catch {
      // Ignore storage errors in incognito/restricted WebViews
    }
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio(bgmLoopUrl);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.volume;
      el.muted = this.muted;
      this.audio = el;
    }
    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    return this.audio;
  }

  private handleVisibilityChange = (): void => {
    if (!this.audio) return;
    if (document.hidden) {
      this.audio.pause();
    } else if (this.unlocked && !this.muted && !this.adPaused) {
      void this.audio.play().catch(() => {
        // Ignore autoplay restrictions
      });
    }
  };

  unlockAndPlay(): void {
    this.unlocked = true;
    const el = this.ensureAudio();
    if (!el || this.muted || this.adPaused || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }
    if (el.paused) {
      void el.play().catch(() => {
        // Ignore autoplay promise rejection before gesture completes
      });
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.audio) {
      this.audio.volume = this.volume;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.writeMutedToStorage(muted);
    if (this.audio) {
      this.audio.muted = muted;
      if (muted) {
        this.audio.pause();
      } else if (this.unlocked && !this.adPaused && (typeof document === 'undefined' || !document.hidden)) {
        void this.audio.play().catch(() => {
          // Ignore autoplay restriction
        });
      }
    }
  }

  setPausedForAd(paused: boolean): void {
    this.adPaused = paused;
    if (!this.audio) return;
    if (paused) {
      this.audio.pause();
    } else if (this.unlocked && !this.muted && (typeof document === 'undefined' || !document.hidden)) {
      void this.audio.play().catch(() => {
        // Ignore autoplay restriction
      });
    }
  }

  pause(): void {
    this.audio?.pause();
  }

  dispose(): void {
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = false;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    this.unlocked = false;
  }
}

export const audioManager = new AudioManager();
