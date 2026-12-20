const LOOP_GUIDE_STORAGE_KEY = 'paperio2_seen_loop_guide';

export function hasSeenLoopGuide(): boolean {
  try {
    return localStorage.getItem(LOOP_GUIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markLoopGuideSeen(): void {
  try {
    localStorage.setItem(LOOP_GUIDE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function resetLoopGuideSeen(): void {
  try {
    localStorage.removeItem(LOOP_GUIDE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
