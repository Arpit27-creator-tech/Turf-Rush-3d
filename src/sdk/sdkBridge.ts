interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error?: unknown) => void;
}

interface CrazyGamesSdkV3 {
  init?: () => Promise<void>;
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
  ad?: {
    requestAd?: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
  };
}

interface CrazyGamesWindow extends Window {
  CrazyGames?: {
    SDK?: CrazyGamesSdkV3;
  };
}

class SdkBridge {
  private initialized = false;
  private gameplayActive = false;
  private adMuteHandler: ((muted: boolean) => void) | null = null;

  private getSdk(): CrazyGamesSdkV3 | null {
    if (typeof window === 'undefined') return null;
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) return null;
    return (window as CrazyGamesWindow).CrazyGames?.SDK ?? null;
  }

  async init(onAdMuteChange?: (muted: boolean) => void): Promise<void> {
    if (onAdMuteChange) {
      this.adMuteHandler = onAdMuteChange;
    }
    if (this.initialized) return;
    this.initialized = true;

    const sdk = this.getSdk();
    if (!sdk) return;

    try {
      if (typeof sdk.init === 'function') {
        await sdk.init();
      }
    } catch {
      // Safe no-op locally or outside CrazyGames environment
    }
  }

  setAdMuted(muted: boolean): void {
    this.adMuteHandler?.(muted);
  }

  gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.getSdk()?.game?.gameplayStart?.();
    } catch {
      // Ignore SDK errors outside CrazyGames
    }
  }

  gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.getSdk()?.game?.gameplayStop?.();
    } catch {
      // Ignore SDK errors outside CrazyGames
    }
  }

  happytime(): void {
    try {
      this.getSdk()?.game?.happytime?.();
    } catch {
      // Ignore SDK errors outside CrazyGames
    }
  }

  hasAdSdk(): boolean {
    return Boolean(this.getSdk()?.ad?.requestAd);
  }

  requestRewardedAd(fallbackAction: () => Promise<boolean>): Promise<boolean> {
    const sdk = this.getSdk();
    if (!sdk?.ad?.requestAd) {
      return fallbackAction();
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.setAdMuted(false);
        resolve(ok);
      };

      try {
        sdk.ad!.requestAd!('rewarded', {
          adStarted: () => {
            this.setAdMuted(true);
          },
          adFinished: () => {
            finish(true);
          },
          adError: () => {
            finish(false);
          },
        });
      } catch {
        this.setAdMuted(false);
        void fallbackAction().then(resolve);
      }
    });
  }
}

export const sdkBridge = new SdkBridge();
