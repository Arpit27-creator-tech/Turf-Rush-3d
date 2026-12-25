import {
  getCountryById,
  getCountryByLevelNumber,
  type ClearedCountriesMap,
} from './worldConquest.ts';

export type FaceStyle = 'happy' | 'cool' | 'wink' | 'fierce' | 'star' | 'derp' | 'yeti' | 'camel';

export interface CharacterSkin {
  id: string;
  category: 'skin';
  name: string;
  base: string;
  edge: string;
  trail: string;
  faceStyle: FaceStyle;
  roughness: number;
  metalness: number;
  price: number;
  starterUnlocked: boolean;
}

export type TrailStyleKind = 'classic' | 'checker' | 'frost' | 'gold_glow';

export interface TrailCosmetic {
  id: string;
  category: 'trail';
  name: string;
  description: string;
  kind: TrailStyleKind;
  price: number;
  starterUnlocked: boolean;
}

export type TopperKind = 'none' | 'crown' | 'halo' | 'spark_ring';

export type CharacterMeshKind = 'volt' | 'yeti' | 'camel' | 'cube' | 'puck' | 'prism' | 'gem';

export interface CharacterMeshCosmetic {
  id: string;
  category: 'mesh';
  name: string;
  description: string;
  kind: CharacterMeshKind;
  price: number;
  starterUnlocked: boolean;
}

export interface TopperCosmetic {
  id: string;
  category: 'topper';
  name: string;
  description: string;
  kind: TopperKind;
  accentColor: string;
  price: number;
  starterUnlocked: boolean;
}

export type CosmeticItem =
  | CharacterSkin
  | CharacterMeshCosmetic
  | TrailCosmetic
  | TopperCosmetic;

export const CHARACTER_SKINS: readonly CharacterSkin[] = [
  {
    id: 'skin_coral',
    category: 'skin',
    name: 'Coral Pop',
    base: '#ff5252',
    edge: '#c62828',
    trail: '#ff7b7b',
    faceStyle: 'happy',
    roughness: 0.45,
    metalness: 0.04,
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'skin_sky',
    category: 'skin',
    name: 'Azure Sky',
    base: '#29b6f6',
    edge: '#0277bd',
    trail: '#67d0ff',
    faceStyle: 'cool',
    roughness: 0.42,
    metalness: 0.06,
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'skin_mint',
    category: 'skin',
    name: 'Fresh Mint',
    base: '#26de81',
    edge: '#109c56',
    trail: '#5ceaa2',
    faceStyle: 'wink',
    roughness: 0.45,
    metalness: 0.04,
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'skin_sunny',
    category: 'skin',
    name: 'Citrus Gold',
    base: '#FFD60A',
    edge: '#CA8A04',
    trail: '#FDE047',
    faceStyle: 'happy',
    roughness: 0.25,
    metalness: 0.06,
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'skin_grape',
    category: 'skin',
    name: 'Berry Violet',
    base: '#ab47bc',
    edge: '#6a1b9a',
    trail: '#c978d6',
    faceStyle: 'star',
    roughness: 0.35,
    metalness: 0.12,
    price: 45,
    starterUnlocked: false,
  },
  {
    id: 'skin_tangerine',
    category: 'skin',
    name: 'Tangerine',
    base: '#ff7043',
    edge: '#bf360c',
    trail: '#ff9675',
    faceStyle: 'fierce',
    roughness: 0.42,
    metalness: 0.06,
    price: 60,
    starterUnlocked: false,
  },
  {
    id: 'skin_royal',
    category: 'skin',
    name: 'Royal Chrome',
    base: '#f59e0b',
    edge: '#b45309',
    trail: '#fde047',
    faceStyle: 'cool',
    roughness: 0.18,
    metalness: 0.65,
    price: 110,
    starterUnlocked: false,
  },
  {
    id: 'skin_panda',
    category: 'skin',
    name: 'Panda Ink',
    base: '#334155',
    edge: '#0f172a',
    trail: '#64748b',
    faceStyle: 'derp',
    roughness: 0.3,
    metalness: 0.2,
    price: 90,
    starterUnlocked: false,
  },
  {
    id: 'skin_prism',
    category: 'skin',
    name: 'Cyber Teal',
    base: '#06b6d4',
    edge: '#0e7490',
    trail: '#22d3ee',
    faceStyle: 'star',
    roughness: 0.22,
    metalness: 0.45,
    price: 130,
    starterUnlocked: false,
  },
  {
    id: 'skin_crimson',
    category: 'skin',
    name: 'Crimson Edge',
    base: '#e11d48',
    edge: '#881337',
    trail: '#fb7185',
    faceStyle: 'fierce',
    roughness: 0.28,
    metalness: 0.3,
    price: 150,
    starterUnlocked: false,
  },
  {
    id: 'skin_frost_fang',
    category: 'skin',
    name: 'Frost Fang Coat',
    base: '#E0F2FE',
    edge: '#0284C7',
    trail: '#BAE6FD',
    faceStyle: 'yeti',
    roughness: 0.58,
    metalness: 0.04,
    price: 0,
    starterUnlocked: false,
  },
  {
    id: 'skin_dune_strider',
    category: 'skin',
    name: 'Dune Strider',
    base: '#D69E5E',
    edge: '#B45309',
    trail: '#FDE68A',
    faceStyle: 'camel',
    roughness: 0.45,
    metalness: 0.04,
    price: 0,
    starterUnlocked: false,
  },
];

export const TRAIL_STYLES: readonly TrailCosmetic[] = [
  {
    id: 'trail_classic',
    category: 'trail',
    name: 'Classic',
    description: 'Clean solid tint with crisp white center highlight',
    kind: 'classic',
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'trail_checker',
    category: 'trail',
    name: 'Checker',
    description: 'Stylized high-contrast racing stripe & checker pattern',
    kind: 'checker',
    price: 500,
    starterUnlocked: false,
  },
  {
    id: 'trail_frost',
    category: 'trail',
    name: 'Frost',
    description: 'Cool icy shimmer with subtle crystalline edge tint',
    kind: 'frost',
    price: 1000,
    starterUnlocked: false,
  },
  {
    id: 'trail_gold',
    category: 'trail',
    name: 'Gold Glow',
    description: 'Warm metallic gold ribbon with bright luminous center edge',
    kind: 'gold_glow',
    price: 2000,
    starterUnlocked: false,
  },
];

export const TOPPER_COSMETICS: readonly TopperCosmetic[] = [
  {
    id: 'topper_none',
    category: 'topper',
    name: 'Clean Cube',
    description: 'Classic unadorned paper cube',
    kind: 'none',
    accentColor: '#94a3b8',
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'topper_halo',
    category: 'topper',
    name: 'Angel Halo',
    description: 'Floating sky-blue luminous ring',
    kind: 'halo',
    accentColor: '#38bdf8',
    price: 75,
    starterUnlocked: false,
  },
  {
    id: 'topper_spark',
    category: 'topper',
    name: 'Spark Ring',
    description: 'Tilted orbital aura ring',
    kind: 'spark_ring',
    accentColor: '#a855f7',
    price: 110,
    starterUnlocked: false,
  },
  {
    id: 'topper_crown',
    category: 'topper',
    name: 'Mini Crown',
    description: 'Signature golden royal topper',
    kind: 'crown',
    accentColor: '#f59e0b',
    price: 160,
    starterUnlocked: false,
  },
];

export const CHARACTER_MESHES: readonly CharacterMeshCosmetic[] = [
  {
    id: 'mesh_volt',
    category: 'mesh',
    name: 'Volt Spark',
    description: 'Rounded cube with pointed ears & lightning tail',
    kind: 'volt',
    price: 0,
    starterUnlocked: false,
  },
  {
    id: 'mesh_yeti',
    category: 'mesh',
    name: 'Frost Fang',
    description: 'Fluffy Yeti hero with ice horns, snow breath & [E] Glacial Veil',
    kind: 'yeti',
    price: 0,
    starterUnlocked: false,
  },
  {
    id: 'mesh_camel',
    category: 'mesh',
    name: 'Dune Strider',
    description: 'Twin-humped desert camel with woven blanket & [E] Sandstorm',
    kind: 'camel',
    price: 0,
    starterUnlocked: false,
  },
  {
    id: 'mesh_cube',
    category: 'mesh',
    name: 'Classic Cube',
    description: 'Signature beveled 3D arena block',
    kind: 'cube',
    price: 0,
    starterUnlocked: true,
  },
  {
    id: 'mesh_puck',
    category: 'mesh',
    name: 'Aero Puck',
    description: 'Smooth cylindrical glider pawn',
    kind: 'puck',
    price: 65,
    starterUnlocked: false,
  },
  {
    id: 'mesh_prism',
    category: 'mesh',
    name: 'Hex Prism',
    description: 'Six-sided cyber monolith',
    kind: 'prism',
    price: 100,
    starterUnlocked: false,
  },
  {
    id: 'mesh_gem',
    category: 'mesh',
    name: 'Crystal Core',
    description: 'Faceted diamond avatar mesh',
    kind: 'gem',
    price: 145,
    starterUnlocked: false,
  },
];

export const ALL_COSMETICS: readonly CosmeticItem[] = [
  ...CHARACTER_SKINS,
  ...CHARACTER_MESHES,
  ...TRAIL_STYLES,
  ...TOPPER_COSMETICS,
];

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export interface GameSettings {
  sfxEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  steeringSensitivity: number;
}

export interface PlayerInventoryState {
  coins: number;
  unlockedIds: string[];
  equippedSkinId: string;
  equippedMeshId: string;
  equippedTrailId: string;
  equippedTopperId: string;
  highestUnlockedLevel: number;
  /** Compact packed digit string ('0'..'3') indexed by (levelNumber - 1) */
  levelStars: string;
  /** World Conquest persisted clear records keyed by country ID */
  clearedCountries: ClearedCountriesMap;
  bestPercent: number;
  lastBonusDate: string;
  settings: GameSettings;
}

const INVENTORY_STORAGE_KEY = 'paperio2_inventory_v4';

export function getLevelStars(levelStars: string, levelNumber: number): number {
  const idx = levelNumber - 1;
  if (idx < 0 || idx >= levelStars.length) return 0;
  const code = levelStars.charCodeAt(idx) - 48;
  return code >= 0 && code <= 3 ? code : 0;
}

export function setLevelStars(levelStars: string, levelNumber: number, stars: number): string {
  const idx = levelNumber - 1;
  if (idx < 0) return levelStars;
  const clamped = Math.max(0, Math.min(3, Math.floor(stars)));
  const current = getLevelStars(levelStars, levelNumber);
  if (clamped <= current && idx < levelStars.length) return levelStars;

  const padded = levelStars.length <= idx ? levelStars.padEnd(idx + 1, '0') : levelStars;
  const best = Math.max(current, clamped);
  return padded.slice(0, idx) + String(best) + padded.slice(idx + 1);
}

export function recordClearedCountry(
  clearedCountries: ClearedCountriesMap,
  countryId: string,
  percent: number,
  stars: number
): ClearedCountriesMap {
  if (!getCountryById(countryId)) return clearedCountries;
  const existing = clearedCountries[countryId];
  const clampedStars = Math.max(1, Math.min(3, Math.floor(stars)));
  const roundedPct = Math.round(Math.max(0, percent) * 10) / 10;

  if (existing && roundedPct <= existing.bestPct && clampedStars <= existing.stars) {
    return clearedCountries;
  }

  return {
    ...clearedCountries,
    [countryId]: {
      bestPct: existing ? Math.max(existing.bestPct, roundedPct) : roundedPct,
      stars: existing ? Math.max(existing.stars, clampedStars) : clampedStars,
    },
  };
}

function sanitizeClearedCountries(
  raw: unknown,
  legacyLevelStars: string
): ClearedCountriesMap {
  const result: ClearedCountriesMap = {};
  if (raw && typeof raw === 'object') {
    for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
      if (!getCountryById(id) || !entry || typeof entry !== 'object') continue;
      const obj = entry as { bestPct?: unknown; stars?: unknown };
      const bestPct =
        typeof obj.bestPct === 'number' && Number.isFinite(obj.bestPct) && obj.bestPct >= 0
          ? Math.round(obj.bestPct * 10) / 10
          : 0;
      const stars =
        typeof obj.stars === 'number' && Number.isFinite(obj.stars)
          ? Math.max(1, Math.min(3, Math.floor(obj.stars)))
          : 1;
      result[id] = { bestPct, stars };
    }
    return result;
  }

  // Migrate legacy star progression if player had prior level clears before World Conquest
  for (let i = 0; i < legacyLevelStars.length; i++) {
    const stars = getLevelStars(legacyLevelStars, i + 1);
    if (stars >= 1) {
      const country = getCountryByLevelNumber(i + 1);
      if (country) {
        result[country.id] = {
          bestPct: country.goalPercent,
          stars,
        };
      }
    }
  }
  return result;
}

export function getDefaultUnlockedIds(): string[] {
  return ALL_COSMETICS.filter((c) => c.starterUnlocked).map((c) => c.id);
}

export function loadInventory(): PlayerInventoryState {
  const defaults: PlayerInventoryState = {
    coins: 50,
    unlockedIds: getDefaultUnlockedIds(),
    equippedSkinId: 'skin_sunny',
    equippedMeshId: 'mesh_cube',
    equippedTrailId: 'trail_classic',
    equippedTopperId: 'topper_none',
    highestUnlockedLevel: 1,
    levelStars: '',
    clearedCountries: {},
    bestPercent: 0,
    lastBonusDate: '',
    settings: {
      sfxEnabled: true,
      graphicsQuality: 'auto',
      steeringSensitivity: 1.0,
    },
  };

  try {
    const raw = localStorage.getItem(INVENTORY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PlayerInventoryState>;
    const unlockedSet = new Set([
      ...defaults.unlockedIds,
      ...(Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : []),
    ]);

    const levelStars = typeof parsed.levelStars === 'string' ? parsed.levelStars : '';

    return {
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? parsed.coins : defaults.coins,
      unlockedIds: [...unlockedSet],
      equippedSkinId:
        typeof parsed.equippedSkinId === 'string' && unlockedSet.has(parsed.equippedSkinId)
          ? parsed.equippedSkinId
          : defaults.equippedSkinId,
      equippedMeshId:
        typeof parsed.equippedMeshId === 'string' && unlockedSet.has(parsed.equippedMeshId)
          ? parsed.equippedMeshId
          : defaults.equippedMeshId,
      equippedTrailId:
        typeof parsed.equippedTrailId === 'string' && unlockedSet.has(parsed.equippedTrailId)
          ? parsed.equippedTrailId
          : defaults.equippedTrailId,
      equippedTopperId:
        typeof parsed.equippedTopperId === 'string' && unlockedSet.has(parsed.equippedTopperId)
          ? parsed.equippedTopperId
          : defaults.equippedTopperId,
      highestUnlockedLevel:
        typeof parsed.highestUnlockedLevel === 'number' && parsed.highestUnlockedLevel >= 1
          ? Math.floor(parsed.highestUnlockedLevel)
          : 1,
      levelStars,
      clearedCountries: sanitizeClearedCountries(parsed.clearedCountries, levelStars),
      bestPercent:
        typeof parsed.bestPercent === 'number' && parsed.bestPercent >= 0
          ? parsed.bestPercent
          : 0,
      lastBonusDate: typeof parsed.lastBonusDate === 'string' ? parsed.lastBonusDate : '',
      settings: {
        sfxEnabled:
          typeof parsed.settings?.sfxEnabled === 'boolean' ? parsed.settings.sfxEnabled : true,
        graphicsQuality:
          parsed.settings?.graphicsQuality === 'auto' ||
          parsed.settings?.graphicsQuality === 'low' ||
          parsed.settings?.graphicsQuality === 'medium' ||
          parsed.settings?.graphicsQuality === 'high'
            ? parsed.settings.graphicsQuality
            : 'auto',
        steeringSensitivity:
          typeof parsed.settings?.steeringSensitivity === 'number'
            ? Math.max(0.6, Math.min(1.6, parsed.settings.steeringSensitivity))
            : 1.0,
      },
    };
  } catch {
    return defaults;
  }
}

export function saveInventory(state: PlayerInventoryState): void {
  try {
    localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function resetInventoryStorage(): void {
  try {
    localStorage.removeItem(INVENTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
