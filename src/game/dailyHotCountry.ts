import { WORLD_COUNTRIES, type CountryLevelDef } from './worldConquest';

const DAILY_HOT_CLAIMED_KEY = 'paperio2_daily_hot_country_claimed_date';

/**
 * Returns local calendar date in YYYY-MM-DD format so the daily challenge resets at local midnight.
 */
export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyHotCountry(date = new Date()): CountryLevelDef {
  const key = getLocalDateKey(date);
  const idx = hashDateKey(key) % WORLD_COUNTRIES.length;
  return WORLD_COUNTRIES[idx];
}

export function getDailyHotCountryClaimedDate(): string {
  try {
    return localStorage.getItem(DAILY_HOT_CLAIMED_KEY) ?? '';
  } catch {
    return '';
  }
}

export function isDailyHotCountryClaimedToday(date = new Date()): boolean {
  return getDailyHotCountryClaimedDate() === getLocalDateKey(date);
}

export function isDailyHotCountryAvailable(countryId: string, date = new Date()): boolean {
  return getDailyHotCountry(date).id === countryId && !isDailyHotCountryClaimedToday(date);
}

export function claimDailyHotCountryToday(date = new Date()): void {
  try {
    localStorage.setItem(DAILY_HOT_CLAIMED_KEY, getLocalDateKey(date));
  } catch {
    // Ignore storage errors
  }
}

export function resetDailyHotCountryClaimed(): void {
  try {
    localStorage.removeItem(DAILY_HOT_CLAIMED_KEY);
  } catch {
    // Ignore storage errors
  }
}
