import type { GraphicsQuality } from '../game/cosmetics';

export type EffectiveQuality = 'low' | 'medium' | 'high';

let cachedIsMobile: boolean | null = null;

export function isMobileDevice(): boolean {
  if (cachedIsMobile !== null) return cachedIsMobile;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const hasTouch = navigator.maxTouchPoints > 0;
  const narrowScreen = window.innerWidth < 1024;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  cachedIsMobile = (hasTouch && narrowScreen) || uaMobile;
  return cachedIsMobile;
}

export function resolveEffectiveQuality(setting: GraphicsQuality): EffectiveQuality {
  if (setting === 'low' || setting === 'medium' || setting === 'high') {
    return setting;
  }
  if (!isMobileDevice()) {
    return 'high';
  }
  return window.innerWidth < 768 || window.innerHeight < 520 ? 'low' : 'medium';
}
