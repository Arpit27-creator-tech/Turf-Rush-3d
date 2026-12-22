import {
  resetCharacterRevealStorage,
  type CharacterRevealState,
} from './characterReveal';
import { resetLoopGuideSeen } from './onboarding';
import { resetDailyHotCountryClaimed } from './dailyHotCountry';
import { clearMatchChallengesState } from './matchChallenges';
import {
  loadInventory,
  resetInventoryStorage,
  saveInventory,
  type GameSettings,
  type PlayerInventoryState,
} from './cosmetics';

const OPTIONAL_PROGRESS_KEYS = [
  'paperio2_active_match',
  'turf_rush_active_match',
  'turf_rush_xp',
];

export interface ResetGameResult {
  inventory: PlayerInventoryState;
  revealState: CharacterRevealState;
  initialLevelNumber: number;
}

/**
 * Selectively wipes gameplay progression keys in `localStorage`
 * (conquered countries, bonus stars, coins, hero unlocks, level/XP, active match save)
 * while preserving audio/mute settings (`paperio2_muted`, `settings`) and any Remove Ads entitlement flags.
 */
export function resetGameProgress(preservedSettings?: GameSettings): ResetGameResult {
  resetInventoryStorage();
  resetLoopGuideSeen();
  resetDailyHotCountryClaimed();
  clearMatchChallengesState();
  const revealState = resetCharacterRevealStorage();

  try {
    for (const key of OPTIONAL_PROGRESS_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }

  const freshInventory = loadInventory();
  const nextInventory: PlayerInventoryState = preservedSettings
    ? { ...freshInventory, settings: { ...preservedSettings } }
    : freshInventory;

  saveInventory(nextInventory);

  return {
    inventory: nextInventory,
    revealState,
    initialLevelNumber: 1,
  };
}
