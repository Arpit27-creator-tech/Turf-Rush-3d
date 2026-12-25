export type FpsLimit = 30 | 60 | 90 | 0;

const STORAGE_KEY = 'turf_rush_fps_limit';

function parseFpsLimit(raw: string | null): FpsLimit {
  if (raw === '30') return 30;
  if (raw === '60') return 60;
  if (raw === '90') return 90;
  if (raw === '0') return 0;
  return 60;
}

let activeFpsLimit: FpsLimit = (() => {
  if (typeof window === 'undefined') return 60;
  try {
    return parseFpsLimit(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return 60;
  }
})();

export function getActiveFpsLimit(): FpsLimit {
  return activeFpsLimit;
}

export function loadFpsLimit(): FpsLimit {
  if (typeof window === 'undefined') return activeFpsLimit;
  try {
    activeFpsLimit = parseFpsLimit(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
  return activeFpsLimit;
}

export function saveFpsLimit(limit: FpsLimit): void {
  activeFpsLimit = limit;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(limit));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}
