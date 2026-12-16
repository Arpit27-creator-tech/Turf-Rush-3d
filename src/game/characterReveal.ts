import type { CharacterMeshKind, FaceStyle } from './cosmetics.ts';

export const LEVELS_PER_CHARACTER = 10;
export const REVEAL_STEP_PERCENT = 10;
export const STARTER_CHARACTER_ID = 'starter_cube';

export interface RevealCharacterDef {
  id: string;
  name: string;
  chapterIndex: number; // -1 for starter, 0-based for unlock chapters (0 = Levels 1-10)
  startLevel: number;
  endLevel: number;
  meshKind: CharacterMeshKind;
  trueColor: string;
  edgeColor: string;
  trailColor: string;
  faceStyle: FaceStyle;
  roughness: number;
  metalness: number;
}

export const STARTER_CHARACTER: RevealCharacterDef = {
  id: STARTER_CHARACTER_ID,
  name: 'Classic Cube',
  chapterIndex: -1,
  startLevel: 0,
  endLevel: 0,
  meshKind: 'cube',
  trueColor: '#ffca28',
  edgeColor: '#e69500',
  trailColor: '#ffd95e',
  faceStyle: 'happy',
  roughness: 0.4,
  metalness: 0.08,
};

export const REVEAL_CHARACTERS: readonly RevealCharacterDef[] = [
  {
    id: 'volt_spark',
    name: 'Volt Spark',
    chapterIndex: 0,
    startLevel: 1,
    endLevel: 10,
    meshKind: 'volt',
    trueColor: '#FFD60A',
    edgeColor: '#CA8A04',
    trailColor: '#FDE047',
    faceStyle: 'happy',
    roughness: 0.25,
    metalness: 0.06,
  },
  {
    id: 'frost_fang',
    name: 'Frost Fang',
    chapterIndex: 1,
    startLevel: 11,
    endLevel: 20,
    meshKind: 'yeti',
    trueColor: '#F8FAFC',
    edgeColor: '#BAE6FD',
    trailColor: '#BAE6FD',
    faceStyle: 'yeti',
    roughness: 0.62,
    metalness: 0.04,
  },
  {
    id: 'dune_strider',
    name: 'Dune Strider',
    chapterIndex: 2,
    startLevel: 21,
    endLevel: 30,
    meshKind: 'camel',
    trueColor: '#D69E5E',
    edgeColor: '#C2410C',
    trailColor: '#FDE68A',
    faceStyle: 'camel',
    roughness: 0.45,
    metalness: 0.04,
  },
  {
    id: 'char_ember',
    name: 'Ember Gem',
    chapterIndex: 3,
    startLevel: 31,
    endLevel: 40,
    meshKind: 'gem',
    trueColor: '#f97316',
    edgeColor: '#c2410c',
    trailColor: '#fb923c',
    faceStyle: 'fierce',
    roughness: 0.28,
    metalness: 0.32,
  },
  {
    id: 'char_cyber',
    name: 'Volt Cube',
    chapterIndex: 4,
    startLevel: 41,
    endLevel: 50,
    meshKind: 'cube',
    trueColor: '#06b6d4',
    edgeColor: '#0e7490',
    trailColor: '#22d3ee',
    faceStyle: 'star',
    roughness: 0.22,
    metalness: 0.45,
  },
  {
    id: 'char_sakura',
    name: 'Blossom Puck',
    chapterIndex: 5,
    startLevel: 51,
    endLevel: 60,
    meshKind: 'puck',
    trueColor: '#ec4899',
    edgeColor: '#be185d',
    trailColor: '#f472b6',
    faceStyle: 'happy',
    roughness: 0.32,
    metalness: 0.15,
  },
  {
    id: 'char_aurora',
    name: 'Aurora Prism',
    chapterIndex: 6,
    startLevel: 61,
    endLevel: 70,
    meshKind: 'prism',
    trueColor: '#a855f7',
    edgeColor: '#6b21a8',
    trailColor: '#c084fc',
    faceStyle: 'star',
    roughness: 0.22,
    metalness: 0.4,
  },
  {
    id: 'char_jade',
    name: 'Jade Core',
    chapterIndex: 7,
    startLevel: 71,
    endLevel: 80,
    meshKind: 'gem',
    trueColor: '#10b981',
    edgeColor: '#047857',
    trailColor: '#34d399',
    faceStyle: 'cool',
    roughness: 0.2,
    metalness: 0.38,
  },
  {
    id: 'char_cobalt',
    name: 'Cobalt Titan',
    chapterIndex: 8,
    startLevel: 81,
    endLevel: 90,
    meshKind: 'cube',
    trueColor: '#3b82f6',
    edgeColor: '#1d4ed8',
    trailColor: '#60a5fa',
    faceStyle: 'fierce',
    roughness: 0.26,
    metalness: 0.42,
  },
  {
    id: 'char_solar',
    name: 'Solar Crown',
    chapterIndex: 9,
    startLevel: 91,
    endLevel: 100,
    meshKind: 'gem',
    trueColor: '#eab308',
    edgeColor: '#a16207',
    trailColor: '#fde047',
    faceStyle: 'star',
    roughness: 0.16,
    metalness: 0.65,
  },
  {
    id: 'char_crimson',
    name: 'Crimson Nova',
    chapterIndex: 10,
    startLevel: 101,
    endLevel: 110,
    meshKind: 'prism',
    trueColor: '#f43f5e',
    edgeColor: '#be123c',
    trailColor: '#fb7185',
    faceStyle: 'fierce',
    roughness: 0.25,
    metalness: 0.35,
  },
  {
    id: 'char_apex',
    name: 'Apex Legend',
    chapterIndex: 11,
    startLevel: 111,
    endLevel: 120,
    meshKind: 'cube',
    trueColor: '#6366f1',
    edgeColor: '#3730a3',
    trailColor: '#818cf8',
    faceStyle: 'cool',
    roughness: 0.18,
    metalness: 0.6,
  },
];

export const ALL_CHARACTERS: readonly RevealCharacterDef[] = [
  STARTER_CHARACTER,
  ...REVEAL_CHARACTERS,
];

export interface CharacterRevealState {
  equippedRevealCharId: string;
  /** Owned characters always render at 100% full true color with zero silhouette clipping. */
  ownedCharacterIds: string[];
  /** Next unlockable character currently showing 0%->100% silhouette reveal progression. */
  nextUnlockCharacterId: string | null;
  /** Live 0..100 reveal percent specifically for `nextUnlockCharacterId`. */
  revealPercent: number;
  /** Unique completed level numbers mapped per unlockable character id. */
  completedByChar: Record<string, number[]>;
}

const REVEAL_STORAGE_KEY = 'paperio2_char_reveal_v2';
const LEGACY_REVEAL_STORAGE_KEY = 'paperio2_char_reveal_v1';

export function getCharacterForLevel(levelNumber: number): RevealCharacterDef {
  const chapter = Math.floor(Math.max(0, levelNumber - 1) / LEVELS_PER_CHARACTER);
  return REVEAL_CHARACTERS[chapter % REVEAL_CHARACTERS.length];
}

export function getRevealCharacterById(id: string): RevealCharacterDef {
  if (id === 'char_sprout') return REVEAL_CHARACTERS[0];
  if (id === 'char_glacier') return REVEAL_CHARACTERS[1];
  if (id === 'char_dune') return REVEAL_CHARACTERS[2];
  return ALL_CHARACTERS.find((c) => c.id === id) ?? STARTER_CHARACTER;
}

export function isCharacterOwned(state: CharacterRevealState, charId: string): boolean {
  return state.ownedCharacterIds.includes(charId);
}

/**
 * Returns the raw completed-level reveal percent (0..100), OR 100 immediately if owned.
 */
export function getCharacterRevealPercent(state: CharacterRevealState, charId: string): number {
  if (state.ownedCharacterIds.includes(charId)) return 100;
  const list = state.completedByChar[charId];
  if (!list || list.length === 0) return 0;
  return Math.min(100, list.length * REVEAL_STEP_PERCENT);
}

export function getRemainingLevelsForCharacter(
  state: CharacterRevealState,
  charId: string
): number {
  const pct = getCharacterRevealPercent(state, charId);
  return Math.max(0, Math.round((100 - pct) / REVEAL_STEP_PERCENT));
}

/**
 * Only already-owned characters can be equipped into the 3D arena (always 100% true color).
 */
export function isRevealCharacterEquippable(
  state: CharacterRevealState,
  charId: string
): boolean {
  return isCharacterOwned(state, charId);
}

/**
 * Resolves the next locked character being unlocked along level progression.
 * If the current level's chapter hero is still locked, that hero is next;
 * otherwise advances to the first remaining locked character.
 */
export function resolveNextUnlockCharacter(
  ownedCharacterIds: readonly string[],
  currentLevelNumber?: number
): RevealCharacterDef | null {
  if (typeof currentLevelNumber === 'number' && currentLevelNumber >= 1) {
    const levelTarget = getCharacterForLevel(currentLevelNumber);
    if (!ownedCharacterIds.includes(levelTarget.id)) {
      return levelTarget;
    }
  }
  return REVEAL_CHARACTERS.find((c) => !ownedCharacterIds.includes(c.id)) ?? null;
}

export interface NextUnlockSummary {
  character: RevealCharacterDef | null;
  revealPercent: number;
  remainingLevels: number;
}

export function getNextUnlockSummary(
  state: CharacterRevealState,
  currentLevelNumber?: number
): NextUnlockSummary {
  const character = resolveNextUnlockCharacter(state.ownedCharacterIds, currentLevelNumber);
  if (!character) {
    return { character: null, revealPercent: 100, remainingLevels: 0 };
  }
  const revealPercent = getCharacterRevealPercent(state, character.id);
  const remainingLevels = Math.max(0, Math.round((100 - revealPercent) / REVEAL_STEP_PERCENT));
  return { character, revealPercent, remainingLevels };
}

/**
 * Active equipped player avatar ALWAYS renders in 100% full true colors.
 */
export function getActivePlayerRenderRevealPercent(state: CharacterRevealState): number {
  return isCharacterOwned(state, state.equippedRevealCharId) ? 100 : 100;
}

export interface RevealAdvanceResult {
  nextState: CharacterRevealState;
  character: RevealCharacterDef;
  prevPercent: number;
  nextPercent: number;
  gainedPercent: number;
  newlyUnlocked: boolean;
}

export function recordLevelCompletionForReveal(
  state: CharacterRevealState,
  levelNumber: number
): RevealAdvanceResult {
  const chapterChar = getCharacterForLevel(levelNumber);
  // If that chapter's hero is already owned, award progress toward the next unlockable hero instead if unowned
  const targetChar =
    !state.ownedCharacterIds.includes(chapterChar.id)
      ? chapterChar
      : (resolveNextUnlockCharacter(state.ownedCharacterIds, levelNumber + 1) ?? chapterChar);

  const prevList = state.completedByChar[targetChar.id] ?? [];
  const prevPercent = state.ownedCharacterIds.includes(targetChar.id)
    ? 100
    : Math.min(100, prevList.length * REVEAL_STEP_PERCENT);

  if (
    state.ownedCharacterIds.includes(targetChar.id) ||
    prevList.includes(levelNumber) ||
    prevPercent >= 100
  ) {
    const ownedSet = new Set(state.ownedCharacterIds);
    if (prevPercent >= 100) ownedSet.add(targetChar.id);
    const ownedArr = [...ownedSet];
    const nextHero = resolveNextUnlockCharacter(ownedArr, levelNumber + 1);
    const nextHeroPct = nextHero
      ? Math.min(100, (state.completedByChar[nextHero.id]?.length ?? 0) * REVEAL_STEP_PERCENT)
      : 100;

    return {
      nextState: {
        ...state,
        ownedCharacterIds: ownedArr,
        nextUnlockCharacterId: nextHero ? nextHero.id : null,
        revealPercent: nextHeroPct,
      },
      character: targetChar,
      prevPercent,
      nextPercent: prevPercent,
      gainedPercent: 0,
      newlyUnlocked: false,
    };
  }

  const nextList = [...prevList, levelNumber];
  const nextPercent = Math.min(100, nextList.length * REVEAL_STEP_PERCENT);
  const completedByChar = {
    ...state.completedByChar,
    [targetChar.id]: nextList,
  };

  const newlyUnlocked = nextPercent >= 100;
  const nextOwned = newlyUnlocked
    ? [...new Set([...state.ownedCharacterIds, targetChar.id])]
    : state.ownedCharacterIds;

  const nextHero = resolveNextUnlockCharacter(nextOwned, levelNumber + 1);
  const nextHeroPct = nextHero
    ? Math.min(100, (completedByChar[nextHero.id]?.length ?? 0) * REVEAL_STEP_PERCENT)
    : 100;

  return {
    nextState: {
      ...state,
      ownedCharacterIds: nextOwned,
      nextUnlockCharacterId: nextHero ? nextHero.id : null,
      revealPercent: nextHeroPct,
      completedByChar,
    },
    character: targetChar,
    prevPercent,
    nextPercent,
    gainedPercent: nextPercent - prevPercent,
    newlyUnlocked,
  };
}

/**
 * Maps revealPercent (0..100) across vertical bounds [minY, maxY] to a clipping threshold Y.
 */
export function computeRevealClipY(minY: number, maxY: number, revealPercent: number): number {
  const ratio = Math.max(0, Math.min(1, revealPercent / 100));
  return minY + (maxY - minY) * ratio;
}

function buildDefaultState(): CharacterRevealState {
  const firstUnlock = REVEAL_CHARACTERS[0];
  return {
    equippedRevealCharId: STARTER_CHARACTER_ID,
    ownedCharacterIds: [STARTER_CHARACTER_ID],
    nextUnlockCharacterId: firstUnlock.id,
    revealPercent: 0,
    completedByChar: {},
  };
}

function normalizeRevealId(rawKey: string): string {
  if (rawKey === 'char_sprout') return 'volt_spark';
  if (rawKey === 'char_glacier') return 'frost_fang';
  if (rawKey === 'char_dune') return 'dune_strider';
  return rawKey;
}

function sanitizeCompletedMap(rawMap: unknown): Record<string, number[]> {
  const validMap: Record<string, number[]> = {};
  if (!rawMap || typeof rawMap !== 'object') return validMap;

  for (const [rawKey, v] of Object.entries(rawMap)) {
    const key = normalizeRevealId(rawKey);
    if (!REVEAL_CHARACTERS.some((c) => c.id === key)) continue;
    if (Array.isArray(v)) {
      const cleaned = Array.from(new Set(v.filter((n) => typeof n === 'number' && n >= 1)));
      if (cleaned.length > 0) {
        validMap[key] = cleaned;
      }
    }
  }
  return validMap;
}

export function loadCharacterRevealState(): CharacterRevealState {
  const defaults = buildDefaultState();

  try {
    const raw =
      localStorage.getItem(REVEAL_STORAGE_KEY) ?? localStorage.getItem(LEGACY_REVEAL_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CharacterRevealState>;

    const completedByChar = sanitizeCompletedMap(parsed.completedByChar);
    const ownedSet = new Set<string>([STARTER_CHARACTER_ID]);

    if (Array.isArray(parsed.ownedCharacterIds)) {
      for (const rawId of parsed.ownedCharacterIds) {
        if (typeof rawId === 'string') {
          const id = normalizeRevealId(rawId);
          if (ALL_CHARACTERS.some((c) => c.id === id)) {
            ownedSet.add(id);
          }
        }
      }
    }

    // Any character whose reveal completions reached 100% is automatically owned
    for (const c of REVEAL_CHARACTERS) {
      if ((completedByChar[c.id]?.length ?? 0) * REVEAL_STEP_PERCENT >= 100) {
        ownedSet.add(c.id);
      }
    }

    const ownedCharacterIds = [...ownedSet];
    const requestedEq =
      typeof parsed.equippedRevealCharId === 'string'
        ? normalizeRevealId(parsed.equippedRevealCharId)
        : STARTER_CHARACTER_ID;

    const equippedRevealCharId = ownedSet.has(requestedEq) ? requestedEq : STARTER_CHARACTER_ID;
    const nextHero = resolveNextUnlockCharacter(ownedCharacterIds);
    const revealPercent = nextHero
      ? Math.min(100, (completedByChar[nextHero.id]?.length ?? 0) * REVEAL_STEP_PERCENT)
      : 100;

    return {
      equippedRevealCharId,
      ownedCharacterIds,
      nextUnlockCharacterId: nextHero ? nextHero.id : null,
      revealPercent,
      completedByChar,
    };
  } catch {
    return defaults;
  }
}

export function saveCharacterRevealState(state: CharacterRevealState): void {
  try {
    localStorage.setItem(REVEAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function resetCharacterRevealStorage(): CharacterRevealState {
  try {
    localStorage.removeItem(REVEAL_STORAGE_KEY);
    localStorage.removeItem(LEGACY_REVEAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return buildDefaultState();
}

/**
 * Dev-only helper: sets a character's reveal progress cleanly to 0%, 90%, or 100%,
 * updating `ownedCharacterIds`, `nextUnlockCharacterId`, and `revealPercent`.
 */
export function setCharacterRevealPercentDev(
  state: CharacterRevealState,
  charId: string,
  percent: 0 | 90 | 100
): CharacterRevealState {
  const targetChar = getRevealCharacterById(charId);
  if (targetChar.id === STARTER_CHARACTER_ID) return state;

  const stepCount = Math.round(percent / REVEAL_STEP_PERCENT);
  const seededLevels: number[] = [];
  for (let i = 0; i < stepCount; i++) {
    // Use high synthetic IDs (>= 10001) so Dev Set 90% persists cleanly and any stage win hits 100%
    seededLevels.push(10001 + i);
  }

  const completedByChar = { ...state.completedByChar };
  if (seededLevels.length > 0) {
    completedByChar[targetChar.id] = seededLevels;
  } else {
    delete completedByChar[targetChar.id];
  }

  const ownedSet = new Set(state.ownedCharacterIds);
  if (percent >= 100) {
    ownedSet.add(targetChar.id);
  } else {
    ownedSet.delete(targetChar.id);
  }
  ownedSet.add(STARTER_CHARACTER_ID);

  const ownedCharacterIds = [...ownedSet];
  const equippedRevealCharId = ownedSet.has(state.equippedRevealCharId)
    ? state.equippedRevealCharId
    : STARTER_CHARACTER_ID;
  const nextHero = resolveNextUnlockCharacter(ownedCharacterIds);
  const revealPercent = nextHero
    ? Math.min(100, (completedByChar[nextHero.id]?.length ?? 0) * REVEAL_STEP_PERCENT)
    : 100;

  return {
    equippedRevealCharId,
    ownedCharacterIds,
    nextUnlockCharacterId: nextHero ? nextHero.id : null,
    revealPercent,
    completedByChar,
  };
}
