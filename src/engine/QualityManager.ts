import type { GraphicsQuality } from '../game/cosmetics';
import { isMobileDevice } from '../utils/devicePerf';

export type QualityTier = 'high' | 'medium' | 'low';

export interface QualityBudget {
  readonly tier: QualityTier;
  readonly pixelRatioMax: number;
  readonly shadowMode: 'soft1024' | '512' | 'contact';
  readonly shadowMapSize: number;
  readonly particleCap: number;
  readonly dustCap: number;
  readonly expensiveShaders: boolean;
  readonly sunbeams: boolean;
  readonly skirtSlices: number;
  readonly cloudCount: number;
}

export const QUALITY_BUDGETS: Record<QualityTier, QualityBudget> = {
  high: {
    tier: 'high',
    pixelRatioMax: 1.5,
    shadowMode: 'soft1024',
    shadowMapSize: 1024,
    particleCap: 120,
    dustCap: 48,
    expensiveShaders: true,
    sunbeams: true,
    skirtSlices: 5,
    cloudCount: 8,
  },
  medium: {
    tier: 'medium',
    pixelRatioMax: 1.15,
    shadowMode: '512',
    shadowMapSize: 512,
    particleCap: 40,
    dustCap: 16,
    expensiveShaders: true,
    sunbeams: false,
    skirtSlices: 3,
    cloudCount: 4,
  },
  low: {
    tier: 'low',
    pixelRatioMax: 0.9,
    shadowMode: 'contact',
    shadowMapSize: 0,
    particleCap: 15,
    dustCap: 6,
    expensiveShaders: false,
    sunbeams: false,
    skirtSlices: 1,
    cloudCount: 0,
  },
};

export const QUALITY_STEPDOWN_FPS_THRESHOLD = 48;
export const QUALITY_STEPDOWN_HOLD_SECONDS = 2.0;

const WINDOW_SIZE = 60;

export class QualityManager {
  private mode: GraphicsQuality;
  private activeTier: QualityTier;

  private readonly frameSamples = new Float32Array(WINDOW_SIZE);
  private sampleCount = 0;
  private sampleIdx = 0;
  private sampleSumMs = 0;
  private lowFpsDurationSec = 0;

  constructor(initialMode: GraphicsQuality = 'auto') {
    this.mode = initialMode;
    this.activeTier = this.resolveInitialTier(initialMode);
  }

  private resolveInitialTier(mode: GraphicsQuality): QualityTier {
    if (mode === 'high' || mode === 'medium' || mode === 'low') {
      return mode;
    }
    return isMobileDevice() ? 'medium' : 'high';
  }

  getMode(): GraphicsQuality {
    return this.mode;
  }

  getTier(): QualityTier {
    return this.activeTier;
  }

  getBudget(): QualityBudget {
    return QUALITY_BUDGETS[this.activeTier];
  }

  setMode(mode: GraphicsQuality): boolean {
    const prevTier = this.activeTier;
    this.mode = mode;
    this.lowFpsDurationSec = 0;
    this.activeTier = this.resolveInitialTier(mode);
    return this.activeTier !== prevTier;
  }

  /**
   * Records a frame duration in ms into a zero-allocation 60-frame ring buffer.
   * Returns true if Auto mode stepped down to a lower quality tier.
   */
  recordFrame(rawDtMs: number): boolean {
    if (rawDtMs <= 0 || rawDtMs > 250) return false;

    if (this.sampleCount < WINDOW_SIZE) {
      this.frameSamples[this.sampleIdx] = rawDtMs;
      this.sampleSumMs += rawDtMs;
      this.sampleCount++;
      this.sampleIdx = (this.sampleIdx + 1) % WINDOW_SIZE;
    } else {
      this.sampleSumMs -= this.frameSamples[this.sampleIdx];
      this.frameSamples[this.sampleIdx] = rawDtMs;
      this.sampleSumMs += rawDtMs;
      this.sampleIdx = (this.sampleIdx + 1) % WINDOW_SIZE;
    }

    if (this.mode !== 'auto' || this.sampleCount < WINDOW_SIZE || this.activeTier === 'low') {
      return false;
    }

    const avgMs = this.sampleSumMs / this.sampleCount;
    const rollingFps = 1000 / Math.max(1, avgMs);
    const dtSec = rawDtMs / 1000;

    if (rollingFps < QUALITY_STEPDOWN_FPS_THRESHOLD) {
      this.lowFpsDurationSec += dtSec;
      if (this.lowFpsDurationSec >= QUALITY_STEPDOWN_HOLD_SECONDS) {
        this.lowFpsDurationSec = 0;
        this.activeTier = this.activeTier === 'high' ? 'medium' : 'low';
        return true;
      }
    } else {
      this.lowFpsDurationSec = Math.max(0, this.lowFpsDurationSec - dtSec * 0.5);
    }

    return false;
  }
}
