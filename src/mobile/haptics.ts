interface CapacitorHapticsPlugin {
  impact?: (options: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void> | void;
  notification?: (options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void> | void;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      Haptics?: CapacitorHapticsPlugin;
    };
  };
}

function getHapticsPlugin(): CapacitorHapticsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap?.Plugins?.Haptics) return null;
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) {
    return null;
  }
  return cap.Plugins.Haptics;
}

/**
 * Safe Capacitor Haptics wrapper (no-op on web/desktop browsers).
 */
export const haptics = {
  impactLight(): void {
    try {
      void getHapticsPlugin()?.impact?.({ style: 'LIGHT' });
    } catch {
      // Ignore native bridge errors
    }
  },

  impactMedium(): void {
    try {
      void getHapticsPlugin()?.impact?.({ style: 'MEDIUM' });
    } catch {
      // Ignore native bridge errors
    }
  },

  notifySuccess(): void {
    try {
      void getHapticsPlugin()?.notification?.({ type: 'SUCCESS' });
    } catch {
      // Ignore native bridge errors
    }
  },
};
