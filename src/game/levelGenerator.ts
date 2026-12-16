import { getBiomeById, type BiomeConfig, type BiomeId } from './biomes.ts';

export interface LevelTheme {
  biomeName: string;
  floorColor: string;
  rimColor: string;
  borderColor: string;
  backgroundColor: string;
  fogColor: string;
  directionalLightTint: string;
  ambientLightTint: string;
  particleAccent: string;
  isDark: boolean;
}

export type LevelModifierId =
  | 'standard'
  | 'fast_bots'
  | 'rich_coins'
  | 'high_target'
  | 'turbo_arena';

export interface LevelModifier {
  id: LevelModifierId;
  label: string;
  description: string;
  badgeColor: string;
}

export interface LevelConfig {
  levelNumber: number;
  chapterIndex: number;
  stageInChapter: number;
  biomeId: BiomeId;
  biomeName: string;
  biome: BiomeConfig;
  title: string;
  targetCapturePercent: number;
  arenaRadius: number;
  botCount: number;
  botSpeedMultiplier: number;
  playerSpeedMultiplier: number;
  botAggression: number;
  coinMultiplier: number;
  clearRewardCoins: number;
  modifier: LevelModifier;
  theme: LevelTheme;
}

export const LEVELS_PER_CHAPTER = 10;
export const LEVELS_PER_BIOME = 10;
export const BASE_CATALOG_LEVELS = 120;

export const LEVEL_MODIFIERS: readonly LevelModifier[] = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Classic balanced arena rules',
    badgeColor: '#64748b',
  },
  {
    id: 'fast_bots',
    label: 'Fast Bots',
    description: 'Rivals move +15% faster',
    badgeColor: '#f43f5e',
  },
  {
    id: 'rich_coins',
    label: 'Rich Rewards',
    description: '+50% coins from captures & kills',
    badgeColor: '#f59e0b',
  },
  {
    id: 'high_target',
    label: 'High Target',
    description: '+4% capture goal & +35% clear bonus',
    badgeColor: '#8b5cf6',
  },
  {
    id: 'turbo_arena',
    label: 'Turbo Pace',
    description: '+12% movement speed for everyone',
    badgeColor: '#06b6d4',
  },
];

/**
 * Deterministic Mulberry32 PRNG returning [0, 1) for a given integer seed.
 */
export function seededRandom(seed: number): () => number {
  let state = (seed | 0) + 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedurally and deterministically generates a full LevelConfig from any levelNumber >= 1.
 * - Levels 1–10: Grass / Meadows (`'grass'`)
 * - Levels 11–20: Frost / Ice (`'ice'`)
 * - Levels 21+: Cycles Desert -> Volcanic -> Cyber -> Grass -> Frost every 10 levels.
 */
export function getLevelConfig(levelNumber: number): LevelConfig {
  const lvl = Math.max(1, Math.floor(levelNumber));
  const rand = seededRandom(lvl * 7919 + 104729);

  const chapterIndex = Math.floor((lvl - 1) / LEVELS_PER_CHAPTER);
  const stageInChapter = ((lvl - 1) % LEVELS_PER_CHAPTER) + 1;

  let biomeId: BiomeId;
  let repeatCycle = 0;
  if (lvl <= 10) {
    biomeId = 'grass';
  } else if (lvl <= 20) {
    biomeId = 'ice';
  } else {
    const postIntroBiomes: readonly BiomeId[] = ['desert', 'volcanic', 'cyber', 'grass', 'ice'];
    const postSetIndex = Math.floor((lvl - 21) / LEVELS_PER_BIOME);
    biomeId = postIntroBiomes[postSetIndex % postIntroBiomes.length];
    repeatCycle = Math.floor(postSetIndex / postIntroBiomes.length);
  }
  const biome = getBiomeById(biomeId);

  // Keep Levels 1–20 lighting pure to their base biome; subtle warmth shift on later repeat cycles
  const repeatWarmShift = lvl > 20 && repeatCycle % 2 === 1;

  const theme: LevelTheme = {
    biomeName: biome.name,
    floorColor: biome.floorBaseColor,
    rimColor: biome.rimColor,
    borderColor: biome.borderColor,
    backgroundColor: biome.backgroundColor,
    fogColor: biome.fogColor,
    directionalLightTint: repeatWarmShift && !biome.isDark ? '#fff5e6' : biome.directionalLightTint,
    ambientLightTint: biome.ambientLightTint,
    particleAccent: biome.particleAccent,
    isDark: biome.isDark,
  };

  let modifier = LEVEL_MODIFIERS[0];
  if (lvl > 1) {
    const roll = rand();
    if (roll < 0.34) modifier = LEVEL_MODIFIERS[0];
    else if (roll < 0.52) modifier = LEVEL_MODIFIERS[1];
    else if (roll < 0.7) modifier = LEVEL_MODIFIERS[2];
    else if (roll < 0.86) modifier = LEVEL_MODIFIERS[3];
    else modifier = LEVEL_MODIFIERS[4];
  }

  const baseCurve = 12 + 30 * (1 - Math.exp(-(lvl - 1) / 40));
  const jitterPct = (rand() - 0.5) * 2.5;
  const modTargetBonus = modifier.id === 'high_target' ? 4 : 0;
  const targetCapturePercent = Math.min(
    45,
    Math.max(12, Math.round(baseCurve + jitterPct + modTargetBonus))
  );

  const baseRadius = 220 + Math.min(118, Math.floor((lvl - 1) * 1.45));
  const radiusJitter = Math.round((rand() - 0.5) * 10);
  const arenaRadius = Math.max(215, Math.min(345, baseRadius + radiusJitter));

  const botCount = Math.min(22, 15 + Math.floor((lvl - 1) / 5));

  let botSpeedMultiplier = Math.min(1.22, 0.9 + (1 - Math.exp(-(lvl - 1) / 32)) * 0.3);
  let playerSpeedMultiplier = 1.0;

  if (modifier.id === 'fast_bots') {
    botSpeedMultiplier *= 1.15;
  } else if (modifier.id === 'turbo_arena') {
    botSpeedMultiplier *= 1.12;
    playerSpeedMultiplier = 1.12;
  }

  const botAggression = Math.min(
    0.95,
    Number((0.32 + (1 - Math.exp(-(lvl - 1) / 28)) * 0.6).toFixed(2))
  );

  const coinMultiplier = modifier.id === 'rich_coins' ? 1.5 : 1.0;
  const baseReward = 35 + Math.min(220, (lvl - 1) * 3);
  const clearRewardCoins = Math.round(
    baseReward * (modifier.id === 'high_target' ? 1.35 : modifier.id === 'rich_coins' ? 1.25 : 1.0)
  );

  return {
    levelNumber: lvl,
    chapterIndex,
    stageInChapter,
    biomeId: biome.id,
    biomeName: biome.name,
    biome,
    title: `${biome.name} • ${lvl}`,
    targetCapturePercent,
    arenaRadius,
    botCount,
    botSpeedMultiplier: Number(botSpeedMultiplier.toFixed(3)),
    playerSpeedMultiplier,
    botAggression,
    coinMultiplier,
    clearRewardCoins,
    modifier,
    theme,
  };
}
