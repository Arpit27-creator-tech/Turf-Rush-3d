import { useEffect, useState } from 'react';

let detectedRealTouch = false;
const touchListeners = new Set<(val: boolean) => void>();
let globalListenersAttached = false;

function notifyTouchDetected(): void {
  if (detectedRealTouch) return;
  detectedRealTouch = true;
  for (const listener of touchListeners) {
    listener(true);
  }
}

function ensureGlobalTouchListeners(): void {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  const onTouchStart = () => {
    notifyTouchDetected();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      notifyTouchDetected();
    }
  };

  window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
}

// Initialize immediately on client load so menu taps also count before GameHud mounts
ensureGlobalTouchListeners();

/**
 * Activates only after real touch input (`touchstart` or `pointerdown` with `pointerType === 'touch'`).
 * Desktop browsers and touchscreen laptops using mouse/trackpad keep `false`.
 */
export function useTouchDevice(): boolean {
  const [isTouch, setIsTouch] = useState<boolean>(detectedRealTouch);

  useEffect(() => {
    ensureGlobalTouchListeners();
    touchListeners.add(setIsTouch);
    return () => {
      touchListeners.delete(setIsTouch);
    };
  }, []);

  return isTouch;
}

/**
 * Returns true for narrow viewports (phones) or short landscape viewports (landscape phones < 520px tall).
 */
export function useCompactViewport(maxWidth = 767, maxHeight = 519): boolean {
  const [compact, setCompact] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      (window.innerWidth <= maxWidth || window.innerHeight <= maxHeight)
  );

  useEffect(() => {
    const onResize = () => {
      setCompact(window.innerWidth <= maxWidth || window.innerHeight <= maxHeight);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [maxWidth, maxHeight]);

  return compact;
}

export function useIsCompactMobile(): boolean {
  return useCompactViewport(767, 519);
}
