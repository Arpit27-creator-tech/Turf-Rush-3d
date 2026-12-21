export interface Reward {
  coins?: number;
  unlockHero?: string;
  label: string;
  expiresAt?: string;
}

export type RedeemResult =
  | { ok: true; reward: Reward }
  | { ok: false; error: string };

export const REDEEMED_CODES_STORAGE_KEY = 'turf_rush_redeemed_codes';

export const REDEEM_CODES: Record<string, Reward> = {
  TURFLAUNCH: {
    coins: 500,
    label: '500 Coins',
  },
  VOLTSPARK: {
    unlockHero: 'volt-spark',
    label: 'Volt Spark Hero',
  },
  WINTER2026: {
    coins: 1000,
    label: '1,000 Coins',
    expiresAt: '2027-01-31',
  },
  PIKACHU1000: {
    coins: 1000,
    unlockHero: 'volt-spark',
    label: 'Volt Spark Hero + 1,000 Coins',
  },
  '1000COINS': {
    coins: 1000,
    label: '1,000 Coins',
  },
};

function readRedeemedCodes(): string[] {
  try {
    const raw = localStorage.getItem(REDEEMED_CODES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeRedeemedCodes(codes: string[]): void {
  try {
    localStorage.setItem(REDEEMED_CODES_STORAGE_KEY, JSON.stringify(codes));
  } catch {
    // Ignore storage errors in incognito or restricted WebViews
  }
}

export function redeemCode(rawInput: string): RedeemResult {
  const code = rawInput.trim().toUpperCase();
  if (!code) {
    return { ok: false, error: 'Please enter a redeem code.' };
  }

  const reward = REDEEM_CODES[code];
  if (!reward) {
    return { ok: false, error: 'Invalid redeem code.' };
  }

  if (reward.expiresAt) {
    const expiry = new Date(`${reward.expiresAt}T23:59:59`);
    if (!Number.isNaN(expiry.getTime()) && Date.now() > expiry.getTime()) {
      return { ok: false, error: 'This code has expired.' };
    }
  }

  const claimed = readRedeemedCodes();
  if (claimed.includes(code)) {
    return { ok: false, error: 'Code already redeemed.' };
  }

  writeRedeemedCodes([...claimed, code]);
  return { ok: true, reward };
}
