const STORAGE_KEY = 'turf_rush_match_challenges_v1';

export interface MatchChallengeDef {
  id: string;
  label: string;
  target: number;
  rewardCoins: number;
  metric: 'kills' | 'maxPercent' | 'combos' | 'survivalTime' | 'biggestSteal';
}

export interface MatchChallengeProgress extends MatchChallengeDef {
  progress: number;
  completed: boolean;
}

export interface MatchChallengesState {
  dateKey: string;
  challenges: MatchChallengeProgress[];
}

export interface MatchChallengeUpdateInput {
  kills: number;
  maxPercent: number;
  combosTriggered: number;
  survivalTime: number;
  biggestStealPercent: number;
}

export interface MatchChallengeUpdateResult {
  state: MatchChallengesState;
  newlyCompleted: MatchChallengeProgress[];
  bonusCoins: number;
}

const CHALLENGE_POOL: MatchChallengeDef[] = [
  {
    id: 'elim_2',
    label: 'Eliminate 2 rivals',
    target: 2,
    rewardCoins: 60,
    metric: 'kills',
  },
  {
    id: 'capture_30',
    label: 'Capture 30% turf in one match',
    target: 30,
    rewardCoins: 75,
    metric: 'maxPercent',
  },
  {
    id: 'combos_3',
    label: 'Trigger 3 loop combos',
    target: 3,
    rewardCoins: 65,
    metric: 'combos',
  },
  {
    id: 'survive_45',
    label: 'Survive 45s in a match',
    target: 45,
    rewardCoins: 55,
    metric: 'survivalTime',
  },
  {
    id: 'steal_12',
    label: 'Steal 12% in a single loop',
    target: 12,
    rewardCoins: 70,
    metric: 'biggestSteal',
  },
];

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function selectDailyChallenges(dateKey: string): MatchChallengeProgress[] {
  const seed = hashDateKey(dateKey);
  const pool = [...CHALLENGE_POOL];
  const chosen: MatchChallengeProgress[] = [];
  let cursor = seed;
  while (chosen.length < 3 && pool.length > 0) {
    const idx = cursor % pool.length;
    const def = pool.splice(idx, 1)[0];
    chosen.push({
      ...def,
      progress: 0,
      completed: false,
    });
    cursor = Math.imul(cursor ^ 0x9e3779b9, 1664525) >>> 0;
  }
  return chosen;
}

export function loadMatchChallengesState(date: Date = new Date()): MatchChallengesState {
  const today = getLocalDateKey(date);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MatchChallengesState>;
      if (parsed.dateKey === today && Array.isArray(parsed.challenges) && parsed.challenges.length === 3) {
        return {
          dateKey: today,
          challenges: parsed.challenges.map((c) => ({
            id: String(c.id),
            label: String(c.label),
            target: Number(c.target) || 1,
            rewardCoins: Number(c.rewardCoins) || 50,
            metric: c.metric ?? 'kills',
            progress: Math.max(0, Number(c.progress) || 0),
            completed: Boolean(c.completed),
          })),
        };
      }
    }
  } catch {
    // Ignore storage failures in restricted WebViews
  }

  const fresh: MatchChallengesState = {
    dateKey: today,
    challenges: selectDailyChallenges(today),
  };
  saveMatchChallengesState(fresh);
  return fresh;
}

export function saveMatchChallengesState(state: MatchChallengesState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures
  }
}

export function clearMatchChallengesState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function recordMatchChallengeProgress(
  input: MatchChallengeUpdateInput,
  date: Date = new Date()
): MatchChallengeUpdateResult {
  const current = loadMatchChallengesState(date);
  const newlyCompleted: MatchChallengeProgress[] = [];
  let bonusCoins = 0;

  const updatedChallenges = current.challenges.map((ch) => {
    if (ch.completed) return ch;

    let nextProgress = ch.progress;
    if (ch.metric === 'kills') {
      nextProgress = Math.min(ch.target, ch.progress + Math.max(0, Math.floor(input.kills)));
    } else if (ch.metric === 'combos') {
      nextProgress = Math.min(ch.target, ch.progress + Math.max(0, Math.floor(input.combosTriggered)));
    } else if (ch.metric === 'maxPercent') {
      nextProgress = Math.min(ch.target, Math.max(ch.progress, Math.floor(input.maxPercent)));
    } else if (ch.metric === 'survivalTime') {
      nextProgress = Math.min(ch.target, Math.max(ch.progress, Math.floor(input.survivalTime)));
    } else if (ch.metric === 'biggestSteal') {
      nextProgress = Math.min(ch.target, Math.max(ch.progress, Math.floor(input.biggestStealPercent)));
    }

    const completed = nextProgress >= ch.target;
    const nextItem: MatchChallengeProgress = {
      ...ch,
      progress: nextProgress,
      completed,
    };

    if (completed && !ch.completed) {
      newlyCompleted.push(nextItem);
      bonusCoins += ch.rewardCoins;
    }

    return nextItem;
  });

  const nextState: MatchChallengesState = {
    dateKey: current.dateKey,
    challenges: updatedChallenges,
  };
  saveMatchChallengesState(nextState);

  return {
    state: nextState,
    newlyCompleted,
    bonusCoins,
  };
}
