import {
  assignBotArchetype,
  BOT_ARCHETYPES,
  distToSegmentSq,
  rotateTowards,
  shortestAngleDiff,
  updateBotController,
  type BotArchetypeId,
  type BotState,
} from './botAI.ts';
import {
  CHARACTER_MESHES,
  CHARACTER_SKINS,
  TOPPER_COSMETICS,
  TRAIL_STYLES,
  type CharacterMeshKind,
  type CharacterSkin,
  type FaceStyle,
  type TopperKind,
  type TrailStyleKind,
} from './cosmetics.ts';
import { getLevelConfig, type LevelConfig } from './levelGenerator.ts';
import {
  clampAndSlidePolygon,
  findBestRespawnPoint,
  segmentToSegmentDistSq,
  findSafeSpawnPoints,
  pointInPolygon,
  rasterizePolygonMask,
  sampleSafePointInPolygon,
  type ArenaPolygonData,
  type Vec2,
} from './polygonGeometry.ts';
import {
  COLOR_BOMB_WORLD_RADIUS,
  FREEZE_PULSE_RADIUS,
  FREEZE_SLOW_MULT,
  MAX_ACTIVE_POWERUPS,
  POWERUP_CATALOG,
  POWERUP_PICKUP_RADIUS,
  POWERUP_SPAWN_INTERVAL,
  POWERUP_TYPES,
  SPEED_BOOST_MULT,
  type ArenaPowerUp,
  type PowerUpType,
} from './powerups.ts';

export const GRID_RES = 768;
export const GRID_CELLS = GRID_RES * GRID_RES;
export const STARTING_PATCH_RADIUS_WORLD = 7.5;

// Top-level movement & steering tuning constants
export const PLAYER_MOVE_SPEED = 19.0; // world units per second (balanced for country-sized arenas)
export const PLAYER_TURN_SPEED = 9.8; // tight angular turn rate for player (rad/s)
export const BOT_TURN_SPEED = 5.4; // angular turn rate for AI bots (rad/s)
export const TURN_SMOOTH_RATE = 13.5; // exponential steering smoothing rate (1/s)
export const SPEED_ACCEL_RATE = 18.0; // exponential acceleration & friction recovery rate (1/s)
export const SELF_TRAIL_SAFE_DIST = 11.5; // safe arc-length tail buffer behind player (world units)
export const SELF_TRAIL_MIN_POINTS = 18; // minimum trail points before self-hit checks activate

// Aliases kept for compatibility
export const PLAYER_SPEED = PLAYER_MOVE_SPEED;
export const TURN_SPEED = BOT_TURN_SPEED;

export const DASH_DURATION = 0.65; // seconds
export const DASH_COOLDOWN = 4.0; // seconds
export const DASH_SPEED_MULT = 1.65;
export const DASH_BURST_MULT = 2.05; // peak initial dash burst multiplier (ease-out curve)
export const SPAWN_GRACE_DURATION = 2.8; // seconds of early-match spawn protection for player
export const VOLT_SHOCK_RADIUS = 20.0; // world units AOE radius for Volt Spark's [E] ability
export const VOLT_STUN_DURATION = 2.0; // seconds hit bots are stunned and protected from cuts
export const VOLT_SHOCK_COOLDOWN = 10.0; // seconds cooldown for Thunder Shock
export const VOLT_SHOCK_KNOCKBACK = 26.0; // radial knockback impulse (world units/sec)
export const KNOCKBACK_FRICTION = 8.5; // exponential ground friction decay for knockback (1/s)
export const SHOCK_CONTROL_DAMP_DURATION = 0.35; // seconds of reduced steering control post-shock
export const YETI_VEIL_DURATION = 2.5; // seconds Frost Fang's Glacial Veil lasts
export const YETI_VEIL_COOLDOWN = 12.0; // seconds cooldown for Glacial Veil
export const YETI_VEIL_SPEED_MULT = 1.15; // +15% speed boost during Glacial Veil
export const DUNE_SANDSTORM_DURATION = 3.0; // seconds Dune Strider's Sandstorm lasts
export const DUNE_SANDSTORM_COOLDOWN = 11.0; // seconds cooldown for Sandstorm
export const DUNE_SANDSTORM_RADIUS = 22.0; // world units radius of Sandstorm gust slow
export const DUNE_SANDSTORM_SPEED_MULT = 1.2; // +20% desert wind speed during Sandstorm
export const DUNE_SANDSTORM_SLOW_MULT = 0.62; // enemy speed multiplier inside Sandstorm gust
export const DUNE_SANDSTORM_SLOW_DURATION = 2.2; // seconds caught enemies are slowed
export const MAX_FOLLOW_TROPHIES = 16; // max pooled mini-bot followers behind player
export const FOLLOWER_SPACING_DIST = 2.8; // spacing along breadcrumb trail (world units)
export const FIXED_DT = 1 / 60;
export const COMBO_DECAY_DURATION = 6.0; // rolling combo decay window in seconds

export function getComboCoinMultiplier(comboCount: number): number {
  if (comboCount >= 4) return 3;
  if (comboCount === 3) return 2;
  if (comboCount === 2) return 1.5;
  return 1;
}

interface BotPalette {
  id: string;
  name: string;
  base: string;
  edge: string;
  trail: string;
  faceStyle: FaceStyle;
  roughness: number;
  metalness: number;
}

const BOT_PALETTES: readonly BotPalette[] = [
  { id: 'b1', name: 'Bubblegum', base: '#ec4899', edge: '#9d174d', trail: '#f472b6', faceStyle: 'happy', roughness: 0.45, metalness: 0.05 },
  { id: 'b2', name: 'Cobalt', base: '#3b82f6', edge: '#1d4ed8', trail: '#60a5fa', faceStyle: 'cool', roughness: 0.45, metalness: 0.05 },
  { id: 'b3', name: 'Lime', base: '#84cc16', edge: '#4d7c0f', trail: '#a3e635', faceStyle: 'wink', roughness: 0.45, metalness: 0.05 },
  { id: 'b4', name: 'Teal', base: '#14b8a6', edge: '#0f766e', trail: '#2dd4bf', faceStyle: 'happy', roughness: 0.45, metalness: 0.05 },
  { id: 'b5', name: 'Indigo', base: '#6366f1', edge: '#3730a3', trail: '#818cf8', faceStyle: 'fierce', roughness: 0.45, metalness: 0.05 },
  { id: 'b6', name: 'Rose', base: '#f43f5e', edge: '#be123c', trail: '#fb7185', faceStyle: 'star', roughness: 0.45, metalness: 0.05 },
  { id: 'b7', name: 'Amber', base: '#f59e0b', edge: '#b45309', trail: '#fbbf24', faceStyle: 'derp', roughness: 0.45, metalness: 0.05 },
  { id: 'b8', name: 'Emerald', base: '#10b981', edge: '#047857', trail: '#34d399', faceStyle: 'happy', roughness: 0.45, metalness: 0.05 },
  { id: 'b9', name: 'Orchid', base: '#d946ef', edge: '#86198f', trail: '#e879f9', faceStyle: 'wink', roughness: 0.45, metalness: 0.05 },
  { id: 'b10', name: 'Cyan', base: '#06b6d4', edge: '#0e7490', trail: '#22d3ee', faceStyle: 'cool', roughness: 0.45, metalness: 0.05 },
  { id: 'b11', name: 'Crimson', base: '#ef4444', edge: '#991b1b', trail: '#f87171', faceStyle: 'fierce', roughness: 0.45, metalness: 0.05 },
  { id: 'b12', name: 'Lavender', base: '#8b5cf6', edge: '#5b21b6', trail: '#a78bfa', faceStyle: 'star', roughness: 0.45, metalness: 0.05 },
];

const BOT_NAMES = [
  'Alex',
  'Maya',
  'Liam',
  'Chloe',
  'Noah',
  'Zoe',
  'Ethan',
  'Aria',
  'Lucas',
  'Mila',
  'Owen',
  'Ruby',
  'Leo',
  'Nora',
  'Jack',
  'Ava',
];

export type { BotArchetypeId, BotState };

export interface TrailPoint {
  x: number;
  z: number;
}

export interface PathBreadcrumb {
  x: number;
  z: number;
  angle: number;
  dist: number;
}

export interface MiniBotFollower {
  id: number;
  color: string;
  meshKind: CharacterMeshKind;
  faceStyle: FaceStyle;
  x: number;
  z: number;
  angle: number;
  spawnAge: number;
}

export interface PaperPlayer {
  id: number;
  name: string;
  isBot: boolean;
  alive: boolean;
  skin: BotPalette;
  meshKind: CharacterMeshKind;
  trailStyle: TrailStyleKind;
  topper: TopperKind;
  revealPercent: number;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  currentSpeed: number;
  knockbackVx: number;
  knockbackVz: number;
  controlDampTimer: number;
  angle: number;
  targetAngle: number | null;
  turnInput: number;
  angularVelocity: number;
  roll: number;
  trailPoints: TrailPoint[];
  trailCells: number[];
  lastPx: number;
  lastPy: number;
  minPx: number;
  maxPx: number;
  minPy: number;
  maxPy: number;
  kills: number;
  spawnTime: number;
  inEnemyTerritory: boolean;
  enemyTerritoryColor: string;
  // Power-up & Dash timers
  speedTimer: number;
  shieldTimer: number;
  spawnGraceTimer: number;
  frozenTimer: number;
  magnetTimer: number;
  freezePulseTimer: number;
  dashTimer: number;
  dashCooldown: number;
  stunTimer: number;
  shockCooldown: number;
  veilTimer: number;
  veilCooldown: number;
  sandstormTimer: number;
  sandstormCooldown: number;
  sandSlowTimer: number;
  // Bot AI
  botArchetype: BotArchetypeId;
  botState: BotState;
  botArcDir: number;
  botStateTimer: number;
  botMaxTrailLen: number;
  botHomeX: number;
  botHomeZ: number;
  botTargetX: number;
  botTargetZ: number;
  botTargetId: number;
  botWanderAngle: number;
  respawnTimer: number;
}

export type PaperEvent =
  | {
      type: 'capture';
      entityId: number;
      percentGained: number;
      comboCount: number;
      coinsEarned: number;
      x: number;
      z: number;
      color: string;
    }
  | {
      type: 'kill';
      killerId: number | null;
      killerName: string | null;
      victimId: number;
      victimName: string;
      coinsEarned: number;
      x: number;
      z: number;
      color: string;
      reason: 'trail' | 'self' | 'head' | 'wiped';
    }
  | {
      type: 'powerup';
      entityId: number;
      powerType: PowerUpType;
      x: number;
      z: number;
      color: string;
    }
  | {
      type: 'thunder_shock';
      entityId: number;
      x: number;
      z: number;
      radius: number;
      hitCount: number;
    }
  | {
      type: 'glacial_veil';
      entityId: number;
      x: number;
      z: number;
      duration: number;
    }
  | {
      type: 'sandstorm';
      entityId: number;
      x: number;
      z: number;
      radius: number;
      hitCount: number;
    }
  | {
      type: 'level_clear';
      playerId: number;
      sweepOriginX: number;
      sweepOriginZ: number;
      levelNumber: number;
      levelTitle: string;
      percent: number;
      kills: number;
      starsEarned: number;
      rewardCoins: number;
      coinsEarnedRun: number;
      survivalTime: number;
      biggestStealPercent: number;
    }
  | {
      type: 'player_died';
      percent: number;
      kills: number;
      survivalTime: number;
      coinsEarned: number;
      biggestStealPercent: number;
      reason: string;
    };

export interface LeaderboardRow {
  id: number;
  name: string;
  color: string;
  percent: number;
  kills: number;
  isPlayer: boolean;
}

export interface PaperHudSnapshot {
  phase: 'menu' | 'playing' | 'level_clear' | 'gameover';
  level: LevelConfig;
  endlessMode: boolean;
  playerPercent: number;
  playerKills: number;
  roundKills: number;
  coinsEarnedRun: number;
  survivalTime: number;
  comboCount: number;
  comboTimer: number;
  comboMultiplier: number;
  isVoltEquipped: boolean;
  isYetiEquipped: boolean;
  isCamelEquipped: boolean;
  activePowerUps: {
    speed: number;
    shield: number;
    freeze: number;
    magnet: number;
    slowed: number;
    dash: number;
    dashCooldown: number;
    shockCooldown: number;
    veil: number;
    veilCooldown: number;
    sandstorm: number;
    sandstormCooldown: number;
  };
  leaderboard: LeaderboardRow[];
  leaderId: number;
  canRevive: boolean;
  finalStats: {
    percent: number;
    kills: number;
    survivalTime: number;
    coinsEarned: number;
    reason: string;
  } | null;
}

export class PaperEngine {
  readonly arenaMask = new Uint8Array(GRID_CELLS);
  readonly ownerGrid = new Uint8Array(GRID_CELLS);
  readonly trailGrid = new Uint8Array(GRID_CELLS);
  readonly territoryCounts = new Int32Array(40);
  totalPlayablePixels = 1;

  private readonly bfsVisited = new Uint8Array(GRID_CELLS);
  private readonly bfsQueue = new Int32Array(GRID_CELLS);

  readonly players: PaperPlayer[] = [];
  readonly powerUps: ArenaPowerUp[] = [];
  readonly events: PaperEvent[] = [];
  readonly miniFollowers: MiniBotFollower[] = [];

  private readonly playerBreadcrumbs: PathBreadcrumb[] = [];
  private playerBreadcrumbDist = 0;
  private nextFollowerId = 1;
  private currentLeaderId = -1;

  phase: 'menu' | 'playing' | 'level_clear' | 'gameover' = 'menu';
  currentLevel: LevelConfig = getLevelConfig(1);
  endlessMode = false;
  simTime = 0;
  territoryVersion = 1;
  worldSessionId = 1;

  private nextPowerUpId = 1;
  private powerUpSpawnTimer = POWERUP_SPAWN_INTERVAL;

  private playerEntity: PaperPlayer | null = null;
  private playerName = 'Player';
  private playerSkin: CharacterSkin = CHARACTER_SKINS[0];
  private playerMeshKind: CharacterMeshKind = 'cube';
  private playerTrailStyle: TrailStyleKind = 'classic';
  private playerTopper: TopperKind = 'none';
  private playerRevealPercent = 100;
  private turnSensitivity = 1.0;

  private comboCount = 0;
  private comboTimer = 0;
  private biggestStealPercent = 0;
  private coinsEarnedRun = 0;
  private matchElapsedSeconds = 0;
  private matchPeakPercent = 0;

  private savedTerritoryPixels: number[] = [];
  private savedKills = 0;
  private savedSurvivalTime = 0;
  private hasRevivedThisRun = false;
  private lastGameOverInfo: PaperHudSnapshot['finalStats'] = null;
  private botCursor = 0;
  private devInvulnerable = false;

  constructor(initialLevelNumber = 1) {
    this.setLevel(initialLevelNumber);
  }

  get arenaRadius(): number {
    return this.currentLevel.arenaRadius;
  }

  get arenaPolygon(): ArenaPolygonData {
    return this.currentLevel.arenaPolygon;
  }

  get gridHalfExtent(): number {
    return this.currentLevel.arenaPolygon.gridHalfExtent;
  }

  get effectiveRadius(): number {
    return this.currentLevel.arenaRadius - 1.8;
  }

  worldToGrid(val: number): number {
    const r = this.currentLevel.arenaPolygon.gridHalfExtent;
    const norm = (val + r) / (r * 2);
    return Math.max(0, Math.min(GRID_RES - 1, Math.floor(norm * (GRID_RES - 1) + 0.5)));
  }

  gridToWorld(p: number): number {
    const r = this.currentLevel.arenaPolygon.gridHalfExtent;
    return (p / (GRID_RES - 1)) * (r * 2) - r;
  }

  setLevel(levelNumber: number): void {
    this.currentLevel = getLevelConfig(levelNumber);
    this.endlessMode = false;
    this.totalPlayablePixels = Math.max(
      1,
      rasterizePolygonMask(this.currentLevel.arenaPolygon, GRID_RES, this.arenaMask)
    );
    if (this.phase === 'menu') {
      this.resetWorld();
    }
  }

  setTurnSensitivity(sensitivity: number): void {
    this.turnSensitivity = Math.max(0.6, Math.min(1.6, sensitivity));
  }

  applyPlayerCosmetics(
    skinId: string,
    meshId: string,
    trailId: string,
    topperId: string,
    revealPercent?: number
  ): void {
    this.playerSkin = CHARACTER_SKINS.find((s) => s.id === skinId) ?? CHARACTER_SKINS[0];
    this.playerMeshKind = CHARACTER_MESHES.find((m) => m.id === meshId)?.kind ?? 'cube';
    this.playerTrailStyle = TRAIL_STYLES.find((t) => t.id === trailId)?.kind ?? 'classic';
    this.playerTopper = TOPPER_COSMETICS.find((t) => t.id === topperId)?.kind ?? 'none';
    if (typeof revealPercent === 'number') {
      this.playerRevealPercent = Math.max(0, Math.min(100, revealPercent));
    }

    if (this.playerEntity) {
      this.playerEntity.skin = this.playerSkin;
      this.playerEntity.meshKind = this.playerMeshKind;
      this.playerEntity.trailStyle = this.playerTrailStyle;
      this.playerEntity.topper = this.playerTopper;
      this.playerEntity.revealPercent = this.playerRevealPercent;
      this.territoryVersion++;
    }
  }

  initMenuArena(): void {
    this.phase = 'menu';
    this.endlessMode = false;
    this.resetWorld(false);
  }

  private resetWorld(includeHumanPlayer = false): void {
    this.worldSessionId++;
    this.ownerGrid.fill(0);
    this.trailGrid.fill(0);
    this.territoryCounts.fill(0);
    this.players.length = 0;
    this.powerUps.length = 0;
    this.events.length = 0;
    this.miniFollowers.length = 0;
    this.playerBreadcrumbs.length = 0;
    this.playerBreadcrumbDist = 0;
    this.simTime = 0;
    this.powerUpSpawnTimer = 2.0;
    this.playerEntity = null;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.biggestStealPercent = 0;
    this.coinsEarnedRun = 0;
    this.savedTerritoryPixels = [];
    this.hasRevivedThisRun = false;
    this.lastGameOverInfo = null;
    this.botCursor = 0;
    this.currentLeaderId = -1;

    const botCount = this.currentLevel.botCount;
    const totalEntities = includeHumanPlayer ? 1 + botCount : botCount;
    const spawnPositions = findSafeSpawnPoints(
      this.currentLevel.arenaPolygon,
      totalEntities,
      STARTING_PATCH_RADIUS_WORLD,
      STARTING_PATCH_RADIUS_WORLD * 2.55
    );

    if (includeHumanPlayer) {
      const player = this.createPlayer(
        1,
        this.playerName,
        false,
        this.playerSkin,
        this.playerMeshKind,
        this.playerTrailStyle,
        this.playerTopper,
        this.playerRevealPercent
      );
      this.players.push(player);
      this.playerEntity = player;
      this.spawnPlayer(player, spawnPositions[0]);
    }

    for (let i = 0; i < botCount; i++) {
      const id = i + 2;
      const palette = BOT_PALETTES[i % BOT_PALETTES.length];
      const bot = this.createPlayer(
        id,
        BOT_NAMES[i % BOT_NAMES.length],
        true,
        palette,
        'cube',
        'classic',
        'none',
        100
      );
      this.players.push(bot);
      const botSpawn = spawnPositions[includeHumanPlayer ? i + 1 : i];
      this.spawnPlayer(bot, botSpawn);
    }

    // Seed initial power-ups across the arena
    for (let i = 0; i < 4; i++) {
      this.trySpawnPowerUp();
    }
    this.territoryVersion++;
  }

  private createPlayer(
    id: number,
    name: string,
    isBot: boolean,
    skin: BotPalette,
    meshKind: CharacterMeshKind,
    trailStyle: TrailStyleKind,
    topper: TopperKind,
    revealPercent: number
  ): PaperPlayer {
    return {
      id,
      name,
      isBot,
      alive: false,
      skin,
      meshKind,
      trailStyle,
      topper,
      revealPercent,
      x: 0,
      z: 0,
      prevX: 0,
      prevZ: 0,
      currentSpeed: PLAYER_MOVE_SPEED,
      knockbackVx: 0,
      knockbackVz: 0,
      controlDampTimer: 0,
      angle: -Math.PI / 2,
      targetAngle: null,
      turnInput: 0,
      angularVelocity: 0,
      roll: 0,
      trailPoints: [],
      trailCells: [],
      lastPx: 256,
      lastPy: 256,
      minPx: 256,
      maxPx: 256,
      minPy: 256,
      maxPy: 256,
      kills: 0,
      spawnTime: this.simTime,
      inEnemyTerritory: false,
      enemyTerritoryColor: '#ffffff',
      speedTimer: 0,
      shieldTimer: 0,
      spawnGraceTimer: 0,
      frozenTimer: 0,
      magnetTimer: 0,
      freezePulseTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      stunTimer: 0,
      shockCooldown: 0,
      veilTimer: 0,
      veilCooldown: 0,
      sandstormTimer: 0,
      sandstormCooldown: 0,
      sandSlowTimer: 0,
      botArchetype: assignBotArchetype(id),
      botState: 'EXPAND',
      botArcDir: Math.random() < 0.5 ? 1 : -1,
      botStateTimer: 0.6,
      botMaxTrailLen: 26,
      botHomeX: 0,
      botHomeZ: 0,
      botTargetX: 0,
      botTargetZ: 0,
      botTargetId: -1,
      botWanderAngle: -Math.PI / 2,
      respawnTimer: 0,
    };
  }

  startPlayerGame(
    name: string,
    skinId: string,
    meshId: string,
    trailId: string,
    topperId: string,
    levelNumber: number,
    revealPercent = 100
  ): void {
    this.playerName = name.trim().slice(0, 14) || 'Player';
    this.setLevel(levelNumber);
    this.applyPlayerCosmetics(skinId, meshId, trailId, topperId, revealPercent);
    this.phase = 'playing';
    this.endlessMode = false;
    this.resetWorld(true);

    const player = this.playerEntity!;
    player.spawnGraceTimer = SPAWN_GRACE_DURATION;
    this.miniFollowers.length = 0;
    this.playerBreadcrumbs.length = 0;
    this.playerBreadcrumbDist = 0;
    this.playerBreadcrumbs.push({
      x: player.x,
      z: player.z,
      angle: player.angle,
      dist: 0,
    });
    this.matchElapsedSeconds = 0;
    this.matchPeakPercent = (this.territoryCounts[player.id] / this.totalPlayablePixels) * 100;
    this.territoryVersion++;
  }

  continueEndlessMode(): void {
    if (this.phase !== 'level_clear') return;
    this.endlessMode = true;
    this.phase = 'playing';
  }

  revivePlayer(): boolean {
    if (
      this.phase !== 'gameover' ||
      this.hasRevivedThisRun ||
      this.savedTerritoryPixels.length === 0
    ) {
      return false;
    }

    this.hasRevivedThisRun = true;
    this.phase = 'playing';
    this.matchElapsedSeconds = this.savedSurvivalTime;
    this.miniFollowers.length = 0;
    this.playerBreadcrumbs.length = 0;
    this.playerBreadcrumbDist = 0;

    let player = this.players.find((p) => !p.isBot);
    if (!player) {
      player = this.createPlayer(
        1,
        this.playerName,
        false,
        this.playerSkin,
        this.playerMeshKind,
        this.playerTrailStyle,
        this.playerTopper,
        this.playerRevealPercent
      );
      this.players.unshift(player);
    }
    this.playerEntity = player;

    let minPx = GRID_RES - 1;
    let maxPx = 0;
    let minPy = GRID_RES - 1;
    let maxPy = 0;
    let sumX = 0;
    let sumY = 0;

    for (let i = 0; i < this.savedTerritoryPixels.length; i++) {
      const idx = this.savedTerritoryPixels[i];
      const prevOwner = this.ownerGrid[idx];
      if (prevOwner !== player.id) {
        if (prevOwner > 0) this.territoryCounts[prevOwner]--;
        this.territoryCounts[player.id]++;
        this.ownerGrid[idx] = player.id;
      }
      if (this.trailGrid[idx] !== 0) {
        this.trailGrid[idx] = 0;
      }
      const px = idx % GRID_RES;
      const py = (idx - px) / GRID_RES;
      if (px < minPx) minPx = px;
      if (px > maxPx) maxPx = px;
      if (py < minPy) minPy = py;
      if (py > maxPy) maxPy = py;
      sumX += px;
      sumY += py;
    }

    const cpx = sumX / this.savedTerritoryPixels.length;
    const cpy = sumY / this.savedTerritoryPixels.length;
    let bestIdx = this.savedTerritoryPixels[0];
    let bestDist = Infinity;
    const step = Math.max(1, Math.floor(this.savedTerritoryPixels.length / 150));
    for (let i = 0; i < this.savedTerritoryPixels.length; i += step) {
      const idx = this.savedTerritoryPixels[i];
      const px = idx % GRID_RES;
      const py = (idx - px) / GRID_RES;
      const d = (px - cpx) * (px - cpx) + (py - cpy) * (py - cpy);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    }

    const spawnPx = bestIdx % GRID_RES;
    const spawnPy = (bestIdx - spawnPx) / GRID_RES;

    player.alive = true;
    player.x = this.gridToWorld(spawnPx);
    player.z = this.gridToWorld(spawnPy);
    player.prevX = player.x;
    player.prevZ = player.z;
    player.currentSpeed = PLAYER_MOVE_SPEED;
    player.knockbackVx = 0;
    player.knockbackVz = 0;
    player.controlDampTimer = 0;
    player.angle = -Math.PI / 2;
    player.targetAngle = null;
    player.turnInput = 0;
    player.roll = 0;
    player.trailPoints = [];
    player.trailCells = [];
    player.lastPx = spawnPx;
    player.lastPy = spawnPy;
    player.minPx = minPx;
    player.maxPx = maxPx;
    player.minPy = minPy;
    player.maxPy = maxPy;
    player.kills = this.savedKills;
    player.spawnTime = this.simTime - this.savedSurvivalTime;
    player.inEnemyTerritory = false;
    player.speedTimer = 0;
    player.shieldTimer = 3.0; // Brief revive shield
    player.frozenTimer = 0;
    player.magnetTimer = 0;
    player.freezePulseTimer = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.stunTimer = 0;
    player.shockCooldown = 0;
    player.veilTimer = 0;
    player.veilCooldown = 0;
    player.sandstormTimer = 0;
    player.sandstormCooldown = 0;
    player.sandSlowTimer = 0;

    this.lastGameOverInfo = null;
    this.territoryVersion++;
    return true;
  }

  private findSafeRespawn(): Vec2 {
    const poly = this.currentLevel.arenaPolygon;
    const avoid: Vec2[] = [];
    for (const other of this.players) {
      if (other.alive) avoid.push({ x: other.x, z: other.z });
    }
    return findBestRespawnPoint(poly, STARTING_PATCH_RADIUS_WORLD, avoid);
  }

  private spawnPlayer(player: PaperPlayer, explicitSpawnPos?: Vec2): void {
    const poly = this.currentLevel.arenaPolygon;
    const spawnPos = explicitSpawnPos ?? this.findSafeRespawn();
    const x = spawnPos.x;
    const z = spawnPos.z;
    const startAngle = Math.random() * Math.PI * 2 - Math.PI;
    const cpx = this.worldToGrid(x);
    const cpy = this.worldToGrid(z);

    player.alive = true;
    player.x = x;
    player.z = z;
    player.prevX = x;
    player.prevZ = z;
    player.currentSpeed = PLAYER_MOVE_SPEED;
    player.knockbackVx = 0;
    player.knockbackVz = 0;
    player.controlDampTimer = 0;
    player.angle = startAngle;
    player.targetAngle = null;
    player.turnInput = 0;
    player.angularVelocity = 0;
    player.roll = 0;
    player.trailPoints = [];
    player.trailCells = [];
    player.lastPx = cpx;
    player.lastPy = cpy;
    player.minPx = cpx;
    player.maxPx = cpx;
    player.minPy = cpy;
    player.maxPy = cpy;
    player.kills = 0;
    player.spawnTime = this.simTime;
    player.inEnemyTerritory = false;
    player.speedTimer = 0;
    player.shieldTimer = 0;
    player.frozenTimer = 0;
    player.magnetTimer = 0;
    player.freezePulseTimer = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.stunTimer = 0;
    player.shockCooldown = 0;
    player.veilTimer = 0;
    player.veilCooldown = 0;
    player.sandstormTimer = 0;
    player.sandstormCooldown = 0;
    player.sandSlowTimer = 0;
    const archetype = assignBotArchetype(player.id);
    const profile = BOT_ARCHETYPES[archetype];
    player.botArchetype = archetype;
    player.botState = 'EXPAND';
    player.botArcDir = Math.random() < 0.5 ? 1 : -1;
    player.botStateTimer = 0.5 + Math.random() * 0.6;
    player.botMaxTrailLen = (18 + Math.random() * 18) * profile.loopScale;
    player.botHomeX = x;
    player.botHomeZ = z;
    player.botTargetId = -1;
    player.botWanderAngle = startAngle;

    // Stamp paired home territory patch centered on exact (spawnPos.x, spawnPos.z),
    // masked cleanly to the country polygon so zero cells bleed across the coastline.
    const patchWorldR = STARTING_PATCH_RADIUS_WORLD;
    const patchWorldRSq = patchWorldR * patchWorldR;
    const patchPxRadius = Math.max(
      10,
      Math.ceil((patchWorldR / (poly.gridHalfExtent * 2)) * (GRID_RES - 1))
    );
    const minY = Math.max(0, cpy - patchPxRadius);
    const maxY = Math.min(GRID_RES - 1, cpy + patchPxRadius);
    const minX = Math.max(0, cpx - patchPxRadius);
    const maxX = Math.min(GRID_RES - 1, cpx + patchPxRadius);

    for (let py = minY; py <= maxY; py++) {
      const wz = this.gridToWorld(py);
      const dz = wz - z;
      const row = py * GRID_RES;
      for (let px = minX; px <= maxX; px++) {
        const wx = this.gridToWorld(px);
        const dx = wx - x;
        if (dx * dx + dz * dz > patchWorldRSq) continue;
        const idx = row + px;
        if (this.arenaMask[idx] === 0 || !pointInPolygon(wx, wz, poly.vertices)) continue;

        const prev = this.ownerGrid[idx];
        if (prev !== player.id) {
          if (prev > 0) this.territoryCounts[prev]--;
          this.territoryCounts[player.id]++;
          this.ownerGrid[idx] = player.id;
        }
        if (this.trailGrid[idx] === player.id) {
          this.trailGrid[idx] = 0;
        }
        if (px < player.minPx) player.minPx = px;
        if (px > player.maxPx) player.maxPx = px;
        if (py < player.minPy) player.minPy = py;
        if (py > player.maxPy) player.maxPy = py;
      }
    }
    this.territoryVersion++;
  }

  /**
   * Pure 360-degree screen-relative steering: sets target heading from normalized 2D screen vector.
   */
  setPlayerTargetVector(dx: number, dz: number): void {
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) {
      p.targetAngle = null;
      return;
    }
    const nx = dx / len;
    const nz = dz / len;
    p.targetAngle = Math.atan2(nz, nx);
    p.turnInput = 0;
  }

  clearPlayerControl(): void {
    const p = this.playerEntity;
    if (!p) return;
    p.turnInput = 0;
    p.targetAngle = null;
  }

  getPlayer(): PaperPlayer | null {
    return this.playerEntity;
  }

  getComboCount(): number {
    return this.comboCount;
  }

  getComboTimer(): number {
    return this.comboTimer;
  }

  triggerPlayerDash(): boolean {
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return false;
    if (p.dashCooldown > 0 || p.stunTimer > 0) return false;
    p.dashTimer = DASH_DURATION;
    p.dashCooldown = DASH_COOLDOWN;
    return true;
  }

  triggerPlayerThunderShock(): boolean {
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return false;
    if (p.meshKind !== 'volt') return false;
    if (p.shockCooldown > 0 || p.stunTimer > 0) return false;

    p.shockCooldown = VOLT_SHOCK_COOLDOWN;
    const rSq = VOLT_SHOCK_RADIUS * VOLT_SHOCK_RADIUS;
    let hitCount = 0;
    for (const other of this.players) {
      if (!other.alive || other.id === p.id) continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= rSq) {
        const dist = Math.sqrt(distSq);
        const dirX = dist > 1e-4 ? dx / dist : Math.cos(other.angle + Math.PI);
        const dirZ = dist > 1e-4 ? dz / dist : Math.sin(other.angle + Math.PI);
        const falloff = 1 - 0.45 * (dist / VOLT_SHOCK_RADIUS);
        const impulse = VOLT_SHOCK_KNOCKBACK * falloff;
        other.knockbackVx += dirX * impulse;
        other.knockbackVz += dirZ * impulse;
        other.controlDampTimer = SHOCK_CONTROL_DAMP_DURATION;
        other.stunTimer = VOLT_STUN_DURATION;
        other.angularVelocity = 0;
        hitCount++;
      }
    }

    this.events.push({
      type: 'thunder_shock',
      entityId: p.id,
      x: p.x,
      z: p.z,
      radius: VOLT_SHOCK_RADIUS,
      hitCount,
    });
    return true;
  }

  triggerPlayerGlacialVeil(): boolean {
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return false;
    if (p.meshKind !== 'yeti') return false;
    if (p.veilCooldown > 0 || p.stunTimer > 0) return false;

    p.veilTimer = YETI_VEIL_DURATION;
    p.veilCooldown = YETI_VEIL_COOLDOWN;

    this.events.push({
      type: 'glacial_veil',
      entityId: p.id,
      x: p.x,
      z: p.z,
      duration: YETI_VEIL_DURATION,
    });
    return true;
  }

  triggerPlayerSandstorm(): boolean {
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return false;
    if (p.meshKind !== 'camel') return false;
    if (p.sandstormCooldown > 0 || p.stunTimer > 0) return false;

    p.sandstormTimer = DUNE_SANDSTORM_DURATION;
    p.sandstormCooldown = DUNE_SANDSTORM_COOLDOWN;

    const rSq = DUNE_SANDSTORM_RADIUS * DUNE_SANDSTORM_RADIUS;
    let hitCount = 0;
    for (const other of this.players) {
      if (!other.alive || other.id === p.id) continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      if (dx * dx + dz * dz <= rSq) {
        other.sandSlowTimer = Math.max(other.sandSlowTimer, DUNE_SANDSTORM_SLOW_DURATION);
        hitCount++;
      }
    }

    this.events.push({
      type: 'sandstorm',
      entityId: p.id,
      x: p.x,
      z: p.z,
      radius: DUNE_SANDSTORM_RADIUS,
      hitCount,
    });
    return true;
  }

  triggerPlayerAbility(): 'thunder_shock' | 'glacial_veil' | 'sandstorm' | null {
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return null;
    if (p.meshKind === 'volt') {
      return this.triggerPlayerThunderShock() ? 'thunder_shock' : null;
    }
    if (p.meshKind === 'yeti') {
      return this.triggerPlayerGlacialVeil() ? 'glacial_veil' : null;
    }
    if (p.meshKind === 'camel') {
      return this.triggerPlayerSandstorm() ? 'sandstorm' : null;
    }
    return null;
  }

  setDevInvulnerable(enabled: boolean): void {
    const allowed =
      typeof import.meta !== 'undefined' &&
      typeof import.meta.env !== 'undefined' &&
      import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true';
    this.devInvulnerable = allowed ? enabled : false;
  }

  isDevInvulnerable(): boolean {
    return this.devInvulnerable;
  }

  devSpawnPowerUpNearPlayer(type: PowerUpType): boolean {
    const allowed =
      typeof import.meta !== 'undefined' &&
      typeof import.meta.env !== 'undefined' &&
      import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true';
    if (!allowed) return false;
    const p = this.playerEntity;
    if (!p || !p.alive) return false;
    const dist = 10;
    const candX = p.x + Math.cos(p.angle) * dist;
    const candZ = p.z + Math.sin(p.angle) * dist;
    const clamped = clampAndSlidePolygon(
      candX,
      candZ,
      0,
      0,
      p.angle,
      p.angle,
      null,
      this.currentLevel.arenaPolygon,
      6
    );
    this.powerUps.push({
      id: this.nextPowerUpId++,
      type,
      x: clamped.x,
      z: clamped.z,
      spawnTime: this.simTime,
    });
    return true;
  }

  devTriggerStageClear(): boolean {
    const allowed =
      typeof import.meta !== 'undefined' &&
      typeof import.meta.env !== 'undefined' &&
      import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true';
    if (!allowed) return false;
    const p = this.playerEntity;
    if (!p || !p.alive || this.phase !== 'playing') return false;
    const currentPct = (this.territoryCounts[p.id] / this.totalPlayablePixels) * 100;
    const clearPct = Math.max(currentPct, this.currentLevel.targetCapturePercent);
    this.endlessMode = false;
    this.completeStageForPlayer(p, clearPct);
    return true;
  }

  getPlayerMoveSpeed(p: PaperPlayer): number {
    if (p.stunTimer > 0) return 0;
    const baseMult = p.isBot
      ? this.currentLevel.botSpeedMultiplier
      : this.currentLevel.playerSpeedMultiplier;
    const speedBuff = p.speedTimer > 0 ? SPEED_BOOST_MULT : 1;
    let dashBuff = 1;
    if (p.dashTimer > 0) {
      const dashProgress = 1 - p.dashTimer / DASH_DURATION;
      const easeOut = (1 - dashProgress) * (1 - dashProgress);
      dashBuff = 1.12 + (DASH_BURST_MULT - 1.12) * easeOut;
    }
    const veilBuff = p.veilTimer > 0 ? YETI_VEIL_SPEED_MULT : 1;
    const stormBuff = p.sandstormTimer > 0 ? DUNE_SANDSTORM_SPEED_MULT : 1;
    const freezeDebuff = p.frozenTimer > 0 ? FREEZE_SLOW_MULT : 1;
    const sandDebuff = p.sandSlowTimer > 0 ? DUNE_SANDSTORM_SLOW_MULT : 1;
    return PLAYER_MOVE_SPEED * baseMult * speedBuff * dashBuff * veilBuff * stormBuff * freezeDebuff * sandDebuff;
  }

  private trySpawnPowerUp(): void {
    if (this.powerUps.length >= MAX_ACTIVE_POWERUPS) return;
    const poly = this.currentLevel.arenaPolygon;

    for (let attempt = 0; attempt < 25; attempt++) {
      const { x, z } = sampleSafePointInPolygon(poly, 8.5, 12);

      const tooClose = this.powerUps.some(
        (pu) => (pu.x - x) * (pu.x - x) + (pu.z - z) * (pu.z - z) < 18 * 18
      );
      if (tooClose) continue;

      const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
      this.powerUps.push({
        id: this.nextPowerUpId++,
        type,
        x,
        z,
        spawnTime: this.simTime,
      });
      return;
    }
  }

  step(rawDt: number): void {
    if (this.phase === 'level_clear') return;

    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.simTime += dt;
    if (this.phase === 'playing') {
      this.matchElapsedSeconds += dt;
      if (this.playerEntity && this.playerEntity.alive) {
        const curPct =
          (this.territoryCounts[this.playerEntity.id] / this.totalPlayablePixels) * 100;
        if (curPct > this.matchPeakPercent) {
          this.matchPeakPercent = curPct;
        }
      }
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
      }
    }

    this.powerUpSpawnTimer -= dt;
    if (this.powerUpSpawnTimer <= 0) {
      this.powerUpSpawnTimer = POWERUP_SPAWN_INTERVAL;
      this.trySpawnPowerUp();
    }

    const arenaPoly = this.currentLevel.arenaPolygon;
    const wallMargin = 1.45;
    const cellSize = (arenaPoly.gridHalfExtent * 2) / (GRID_RES - 1);
    const maxSubStepDist = Math.max(0.05, 0.4 * cellSize);

    for (const p of this.players) {
      if (!p.alive) {
        if (p.isBot) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            this.botCursor++;
            p.name = BOT_NAMES[(p.id + this.botCursor) % BOT_NAMES.length];
            p.skin = BOT_PALETTES[(p.id + this.botCursor) % BOT_PALETTES.length];
            this.spawnPlayer(p);
          }
        }
        continue;
      }

      if (p.speedTimer > 0) p.speedTimer = Math.max(0, p.speedTimer - dt);
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.spawnGraceTimer > 0) p.spawnGraceTimer = Math.max(0, p.spawnGraceTimer - dt);
      if (p.frozenTimer > 0) p.frozenTimer = Math.max(0, p.frozenTimer - dt);
      if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
      if (p.freezePulseTimer > 0) p.freezePulseTimer = Math.max(0, p.freezePulseTimer - dt);
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.shockCooldown > 0) p.shockCooldown = Math.max(0, p.shockCooldown - dt);
      if (p.veilTimer > 0) p.veilTimer = Math.max(0, p.veilTimer - dt);
      if (p.veilCooldown > 0) p.veilCooldown = Math.max(0, p.veilCooldown - dt);
      if (p.sandstormTimer > 0) p.sandstormTimer = Math.max(0, p.sandstormTimer - dt);
      if (p.sandstormCooldown > 0) p.sandstormCooldown = Math.max(0, p.sandstormCooldown - dt);
      if (p.sandSlowTimer > 0) p.sandSlowTimer = Math.max(0, p.sandSlowTimer - dt);
      if (p.controlDampTimer > 0) p.controlDampTimer = Math.max(0, p.controlDampTimer - dt);

      const kbDecay = Math.exp(-KNOCKBACK_FRICTION * dt);
      p.knockbackVx *= kbDecay;
      p.knockbackVz *= kbDecay;
      if (Math.abs(p.knockbackVx) < 0.02) p.knockbackVx = 0;
      if (Math.abs(p.knockbackVz) < 0.02) p.knockbackVz = 0;

      if (p.stunTimer > 0) {
        p.angularVelocity = 0;
        p.roll += (0 - p.roll) * (1 - Math.exp(-14 * dt));
        p.prevX = p.x;
        p.prevZ = p.z;
        if (p.knockbackVx !== 0 || p.knockbackVz !== 0) {
          const kbClamped = clampAndSlidePolygon(
            p.x + p.knockbackVx * dt,
            p.z + p.knockbackVz * dt,
            p.knockbackVx,
            p.knockbackVz,
            p.angle,
            p.angle,
            null,
            arenaPoly,
            wallMargin
          );
          p.x = kbClamped.x;
          p.z = kbClamped.z;
        }
        continue;
      }

      if (p.isBot) {
        this.updateBotAI(p, dt);
      }

      const prevAngle = p.angle;
      let angVel = 0;
      const controlScale = p.controlDampTimer > 0 ? 0.45 : 1;
      if (p.isBot && p.turnInput !== 0) {
        angVel = p.turnInput * BOT_TURN_SPEED * controlScale;
        p.angle = Math.atan2(Math.sin(p.angle + angVel * dt), Math.cos(p.angle + angVel * dt));
      } else if (p.targetAngle !== null) {
        const diff = shortestAngleDiff(p.angle, p.targetAngle);
        const turnRate =
          (p.isBot ? BOT_TURN_SPEED * 1.45 : TURN_SMOOTH_RATE * this.turnSensitivity) *
          controlScale;
        const alpha = 1 - Math.exp(-turnRate * dt);
        const step = diff * alpha;
        angVel = dt > 0 ? step / dt : 0;
        p.angle = Math.atan2(Math.sin(p.angle + step), Math.cos(p.angle + step));
      }

      p.angularVelocity = angVel;
      const targetRoll = Math.max(-0.28, Math.min(0.28, -angVel * 0.032));
      p.roll += (targetRoll - p.roll) * (1 - Math.exp(-12 * dt));

      const prevX = p.x;
      const prevZ = p.z;
      p.prevX = prevX;
      p.prevZ = prevZ;

      const targetSpeed = this.getPlayerMoveSpeed(p);
      if (p.dashTimer > 0 && targetSpeed > p.currentSpeed) {
        p.currentSpeed = targetSpeed;
      } else {
        p.currentSpeed += (targetSpeed - p.currentSpeed) * (1 - Math.exp(-SPEED_ACCEL_RATE * dt));
      }
      const vx = Math.cos(p.angle) * p.currentSpeed + p.knockbackVx;
      const vz = Math.sin(p.angle) * p.currentSpeed + p.knockbackVz;

      const clamped = clampAndSlidePolygon(
        prevX + vx * dt,
        prevZ + vz * dt,
        vx,
        vz,
        p.angle,
        prevAngle,
        p.targetAngle,
        arenaPoly,
        wallMargin
      );
      const nx = clamped.x;
      const nz = clamped.z;
      p.angle = clamped.angle;

      p.x = nx;
      p.z = nz;

      // Sub-step movement when traveling farther than 0.4 * cellSize (e.g. Dash / speed boost)
      // so no grid cell is skipped and loop closure triggers at the exact owned-turf entry cell.
      const frameDist = Math.hypot(nx - prevX, nz - prevZ);
      const subSteps = Math.max(1, Math.min(64, Math.ceil(frameDist / maxSubStepDist)));

      for (let s = 1; s <= subSteps; s++) {
        const frac = s / subSteps;
        const sx = prevX + (nx - prevX) * frac;
        const sz = prevZ + (nz - prevZ) * frac;
        const px = this.worldToGrid(sx);
        const py = this.worldToGrid(sz);
        const idx = py * GRID_RES + px;
        const currentOwner = this.ownerGrid[idx];

        p.inEnemyTerritory = currentOwner !== 0 && currentOwner !== p.id;
        if (p.inEnemyTerritory) {
          const ownerEnt = this.players.find((e) => e.id === currentOwner);
          p.enemyTerritoryColor = ownerEnt ? ownerEnt.skin.base : '#ffffff';
        }

        if (currentOwner === p.id) {
          p.botHomeX = sx;
          p.botHomeZ = sz;
          if (p.trailCells.length > 0) {
            // Seal the final segment right up to the owned-territory entry cell before closing
            this.rasterizeTrailSegment(p, p.lastPx, p.lastPy, px, py);
            this.captureLoop(p);
          } else {
            p.trailPoints.length = 0;
          }
        } else {
          const pts = p.trailPoints;
          if (pts.length === 0) {
            pts.push({ x: this.gridToWorld(p.lastPx), z: this.gridToWorld(p.lastPy) });
            pts.push({ x: sx, z: sz });
          } else {
            const lastPt = pts[pts.length - 1];
            const dSq = (sx - lastPt.x) * (sx - lastPt.x) + (sz - lastPt.z) * (sz - lastPt.z);
            if (Number.isFinite(dSq) && dSq >= 0.25 && dSq <= 16 * 16) {
              pts.push({ x: sx, z: sz });
            }
          }
          this.rasterizeTrailSegment(p, p.lastPx, p.lastPy, px, py);
        }

        p.lastPx = px;
        p.lastPy = py;
      }

      this.checkPowerUpPickups(p);
    }

    if (this.phase === 'playing' && this.playerEntity && this.playerEntity.alive) {
      this.recordBreadcrumbAndUpdateFollowers(this.playerEntity, dt);
    }

    this.resolveCollisions();
  }

  private sampleBreadcrumbAtDist(targetDist: number): { x: number; z: number; angle: number } {
    const crumbs = this.playerBreadcrumbs;
    const len = crumbs.length;
    if (len === 0) {
      const p = this.playerEntity;
      return p ? { x: p.x, z: p.z, angle: p.angle } : { x: 0, z: 0, angle: 0 };
    }
    if (targetDist <= crumbs[0].dist || len === 1) {
      const c = crumbs[0];
      return { x: c.x, z: c.z, angle: c.angle };
    }
    const last = crumbs[len - 1];
    if (targetDist >= last.dist) {
      return { x: last.x, z: last.z, angle: last.angle };
    }

    let lo = 0;
    let hi = len - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (crumbs[mid].dist <= targetDist) lo = mid;
      else hi = mid;
    }
    const a = crumbs[lo];
    const b = crumbs[hi];
    const span = Math.max(1e-5, b.dist - a.dist);
    const t = Math.max(0, Math.min(1, (targetDist - a.dist) / span));
    const aDiff = shortestAngleDiff(a.angle, b.angle);
    return {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      angle: Math.atan2(Math.sin(a.angle + aDiff * t), Math.cos(a.angle + aDiff * t)),
    };
  }

  private recordBreadcrumbAndUpdateFollowers(player: PaperPlayer, dt: number): void {
    const crumbs = this.playerBreadcrumbs;
    if (crumbs.length === 0) {
      this.playerBreadcrumbDist = 0;
      crumbs.push({ x: player.x, z: player.z, angle: player.angle, dist: 0 });
    } else {
      const last = crumbs[crumbs.length - 1];
      const stepDist = Math.hypot(player.x - last.x, player.z - last.z);
      if (stepDist >= 0.45) {
        this.playerBreadcrumbDist += stepDist;
        crumbs.push({
          x: player.x,
          z: player.z,
          angle: player.angle,
          dist: this.playerBreadcrumbDist,
        });

        const maxKeepDist = (MAX_FOLLOW_TROPHIES + 4) * FOLLOWER_SPACING_DIST;
        const minKeepDist = this.playerBreadcrumbDist - maxKeepDist;
        while (crumbs.length > 2 && crumbs[1].dist < minKeepDist) {
          crumbs.shift();
        }
      }
    }

    const posAlpha = 1 - Math.exp(-16 * dt);
    const rotRate = 12 * dt;
    for (let i = 0; i < this.miniFollowers.length; i++) {
      const f = this.miniFollowers[i];
      const targetDist = Math.max(0, this.playerBreadcrumbDist - (i + 1) * FOLLOWER_SPACING_DIST);
      const target = this.sampleBreadcrumbAtDist(targetDist);
      const dx = target.x - f.x;
      const dz = target.z - f.z;
      f.x += dx * posAlpha;
      f.z += dz * posAlpha;
      const desiredAngle =
        dx * dx + dz * dz > 0.02 ? Math.atan2(dz, dx) : target.angle;
      f.angle = rotateTowards(f.angle, desiredAngle, rotRate);
      f.spawnAge += dt;
    }
  }

  private checkPowerUpPickups(p: PaperPlayer): void {
    const rSq = POWERUP_PICKUP_RADIUS * POWERUP_PICKUP_RADIUS;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      const dx = p.x - pu.x;
      const dz = p.z - pu.z;
      if (dx * dx + dz * dz <= rSq) {
        this.applyPowerUpEffect(p, pu);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private applyPowerUpEffect(p: PaperPlayer, pu: ArenaPowerUp): void {
    const meta = POWERUP_CATALOG[pu.type];
    this.events.push({
      type: 'powerup',
      entityId: p.id,
      powerType: pu.type,
      x: pu.x,
      z: pu.z,
      color: pu.type === 'color_bomb' ? p.skin.base : meta.color,
    });

    if (pu.type === 'speed') {
      p.speedTimer = meta.duration;
      return;
    }
    if (pu.type === 'shield') {
      p.shieldTimer = meta.duration;
      return;
    }
    if (pu.type === 'magnet') {
      p.magnetTimer = meta.duration;
      return;
    }
    if (pu.type === 'freeze') {
      p.freezePulseTimer = meta.duration;
      const freezeRSq = FREEZE_PULSE_RADIUS * FREEZE_PULSE_RADIUS;
      for (const other of this.players) {
        if (!other.alive || other.id === p.id) continue;
        const dSq = (other.x - p.x) * (other.x - p.x) + (other.z - p.z) * (other.z - p.z);
        if (dSq <= freezeRSq) {
          other.frozenTimer = meta.duration;
        }
      }
      return;
    }

    // Color Bomb: paint a 20-world-unit radius circle in collector's color
    const cpx = this.worldToGrid(pu.x);
    const cpy = this.worldToGrid(pu.z);
    const radPx = Math.ceil((COLOR_BOMB_WORLD_RADIUS / (this.gridHalfExtent * 2)) * (GRID_RES - 1));
    const rSq = radPx * radPx;
    const minY = Math.max(0, cpy - radPx);
    const maxY = Math.min(GRID_RES - 1, cpy + radPx);
    const minX = Math.max(0, cpx - radPx);
    const maxX = Math.min(GRID_RES - 1, cpx + radPx);

    let claimed = 0;
    for (let py = minY; py <= maxY; py++) {
      const dy = py - cpy;
      const row = py * GRID_RES;
      for (let px = minX; px <= maxX; px++) {
        const dx = px - cpx;
        if (dx * dx + dy * dy > rSq) continue;
        const idx = row + px;
        if (this.arenaMask[idx] === 0) continue;

        const prevOwner = this.ownerGrid[idx];
        if (prevOwner !== p.id) {
          if (prevOwner > 0) this.territoryCounts[prevOwner]--;
          this.territoryCounts[p.id]++;
          this.ownerGrid[idx] = p.id;
          claimed++;
        }
        if (px < p.minPx) p.minPx = px;
        if (px > p.maxPx) p.maxPx = px;
        if (py < p.minPy) p.minPy = py;
        if (py > p.maxPy) p.maxPy = py;
      }
    }

    for (const other of this.players) {
      if (other.alive && other.id !== p.id && this.territoryCounts[other.id] <= 0) {
        this.eliminatePlayer(other, p, 'wiped');
      }
    }

    if (claimed > 0) {
      this.territoryVersion++;
      const percentGained = (claimed / this.totalPlayablePixels) * 100;
      let coinsEarned = 0;
      if (!p.isBot) {
        const mult = this.currentLevel.coinMultiplier * (p.magnetTimer > 0 ? 2 : 1);
        coinsEarned = Math.floor(percentGained * 3.0 * mult);
        if (coinsEarned > 0) this.coinsEarnedRun += coinsEarned;
      }
      this.events.push({
        type: 'capture',
        entityId: p.id,
        percentGained,
        comboCount: 1,
        coinsEarned,
        x: pu.x,
        z: pu.z,
        color: p.skin.base,
      });
      this.checkStageClear(p);
    }
  }

  private rasterizeTrailSegment(
    p: PaperPlayer,
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ): void {
    let cx = x0;
    let cy = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;

    let err = dx - dy;
    const maxSteps = dx + dy + 2;

    for (let step = 0; step < maxSteps; step++) {
      this.stampTrailPixel(p, cx, cy);
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy && cx !== x1) {
        err -= dy;
        cx += sx;
        this.stampTrailPixel(p, cx, cy);
      }
      if (e2 < dx && cy !== y1) {
        err += dx;
        cy += sy;
      }
    }
  }

  private stampTrailPixel(p: PaperPlayer, px: number, py: number): void {
    if (px < 0 || px >= GRID_RES || py < 0 || py >= GRID_RES) return;
    const idx = py * GRID_RES + px;
    if (this.arenaMask[idx] === 0) return;

    if (this.ownerGrid[idx] !== p.id && this.trailGrid[idx] !== p.id) {
      this.trailGrid[idx] = p.id;
      p.trailCells.push(idx);
      if (px < p.minPx) p.minPx = px;
      if (px > p.maxPx) p.maxPx = px;
      if (py < p.minPy) p.minPy = py;
      if (py > p.maxPy) p.maxPy = py;
    }
  }

  private resolveCollisions(): void {
    for (const mover of this.players) {
      if (!mover.alive) continue;

      const moverPx = this.worldToGrid(mover.x);
      const moverPy = this.worldToGrid(mover.z);
      const moverOnOwnTurf = this.ownerGrid[moverPy * GRID_RES + moverPx] === mover.id;

      for (const target of this.players) {
        if (!target.alive || target.trailPoints.length < 2) continue;

        const pts = target.trailPoints;
        const isSelf = target.id === mover.id;

        if (!isSelf && mover.stunTimer > 0) continue;

        if (isSelf) {
          // Never self-collide when inside own territory
          if (moverOnOwnTurf) continue;

          // Walk backward along trailPoints for a speed-aware safe tail buffer behind player
          const safeDist = Math.max(
            SELF_TRAIL_SAFE_DIST,
            this.getPlayerMoveSpeed(mover) * 0.48
          );
          let safeArc = 0;
          let maxIdx = pts.length - 1;
          while (maxIdx > 0 && safeArc < safeDist) {
            const a = pts[maxIdx];
            const b = pts[maxIdx - 1];
            safeArc += Math.hypot(a.x - b.x, a.z - b.z);
            maxIdx--;
          }
          // Require sufficient segments before checking self-intersection
          if (maxIdx <= 1 || pts.length < SELF_TRAIL_MIN_POINTS) continue;

          const selfHitRadiusSq = 0.8 * 0.8;
          let selfHit = false;
          for (let i = 0; i < maxIdx; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            if (distToSegmentSq(mover.x, mover.z, a.x, a.z, b.x, b.z) <= selfHitRadiusSq) {
              selfHit = true;
              break;
            }
          }
          if (selfHit) {
            this.eliminatePlayer(mover, null, 'self');
            break;
          }
          continue;
        }

        const hitRadiusSq = 1.55 * 1.55;
        let hit = false;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          if (
            segmentToSegmentDistSq(
              mover.prevX,
              mover.prevZ,
              mover.x,
              mover.z,
              a.x,
              a.z,
              b.x,
              b.z
            ) <= hitRadiusSq
          ) {
            hit = true;
            break;
          }
        }

        if (hit) {
          if (
            target.shieldTimer <= 0 &&
            target.stunTimer <= 0 &&
            target.veilTimer <= 0 &&
            target.spawnGraceTimer <= 0
          ) {
            this.eliminatePlayer(target, mover, 'trail');
          }
        }
      }

      if (!mover.alive) continue;

      for (const other of this.players) {
        if (!other.alive || other.id <= mover.id) continue;
        // Skip head-on elimination checks when either entity is stunned, in Glacial Veil, or in Spawn Grace
        if (
          mover.stunTimer > 0 ||
          other.stunTimer > 0 ||
          mover.veilTimer > 0 ||
          other.veilTimer > 0 ||
          mover.spawnGraceTimer > 0 ||
          other.spawnGraceTimer > 0
        ) {
          continue;
        }
        const distSq =
          (mover.x - other.x) * (mover.x - other.x) + (mover.z - other.z) * (mover.z - other.z);
        if (distSq < 2.25 * 2.25) {
          const moverShielded = mover.shieldTimer > 0;
          const otherShielded = other.shieldTimer > 0;
          if (moverShielded && !otherShielded) {
            this.eliminatePlayer(other, mover, 'head');
            continue;
          }
          if (otherShielded && !moverShielded) {
            this.eliminatePlayer(mover, other, 'head');
            break;
          }

          const moverCount = this.territoryCounts[mover.id];
          const otherCount = this.territoryCounts[other.id];
          if (moverCount < otherCount) {
            this.eliminatePlayer(mover, other, 'head');
            break;
          } else if (otherCount < moverCount) {
            this.eliminatePlayer(other, mover, 'head');
          } else {
            this.eliminatePlayer(other, mover, 'head');
            this.eliminatePlayer(mover, other, 'head');
            break;
          }
        }
      }
    }
  }

  private resetPlayerTrail(player: PaperPlayer, originX: number, originZ: number): void {
    player.trailPoints.length = 0;
    player.trailCells.length = 0;
    player.lastPx = this.worldToGrid(originX);
    player.lastPy = this.worldToGrid(originZ);
  }

  private captureLoop(player: PaperPlayer): void {
    const id = player.id;
    let newlyClaimed = 0;

    // Coin & Area Magnet widens territory capture thickness slightly (2px radius brush)
    const magnetActive = player.magnetTimer > 0;
    for (let i = 0; i < player.trailCells.length; i++) {
      const idx = player.trailCells[i];
      if (this.trailGrid[idx] === id) {
        this.trailGrid[idx] = 0;
      }
      if (this.arenaMask[idx] === 0) continue;
      const prevOwner = this.ownerGrid[idx];
      if (prevOwner !== id) {
        if (prevOwner > 0) this.territoryCounts[prevOwner]--;
        this.territoryCounts[id]++;
        this.ownerGrid[idx] = id;
        newlyClaimed++;
      }

      if (magnetActive) {
        const cx = idx % GRID_RES;
        const cy = (idx - cx) / GRID_RES;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= GRID_RES) continue;
          for (let dx = -2; dx <= 2; dx++) {
            if (dx * dx + dy * dy > 5) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= GRID_RES) continue;
            const nIdx = ny * GRID_RES + nx;
            if (this.arenaMask[nIdx] === 0) continue;
            const pOwner = this.ownerGrid[nIdx];
            if (pOwner !== id) {
              if (pOwner > 0) this.territoryCounts[pOwner]--;
              this.territoryCounts[id]++;
              this.ownerGrid[nIdx] = id;
              newlyClaimed++;
              if (nx < player.minPx) player.minPx = nx;
              if (nx > player.maxPx) player.maxPx = nx;
              if (ny < player.minPy) player.minPy = ny;
              if (ny > player.maxPy) player.maxPy = ny;
            }
          }
        }
      }
    }
    this.resetPlayerTrail(player, player.x, player.z);

    const bMinX = Math.max(0, player.minPx - 1);
    const bMaxX = Math.min(GRID_RES - 1, player.maxPx + 1);
    const bMinY = Math.max(0, player.minPy - 1);
    const bMaxY = Math.min(GRID_RES - 1, player.maxPy + 1);

    const visited = this.bfsVisited;
    const queue = this.bfsQueue;

    for (let py = bMinY; py <= bMaxY; py++) {
      const row = py * GRID_RES;
      for (let px = bMinX; px <= bMaxX; px++) {
        visited[row + px] = 0;
      }
    }

    let head = 0;
    let tail = 0;

    for (let px = bMinX; px <= bMaxX; px++) {
      const topIdx = bMinY * GRID_RES + px;
      if (this.ownerGrid[topIdx] !== id) {
        visited[topIdx] = 1;
        queue[tail++] = topIdx;
      }
      const botIdx = bMaxY * GRID_RES + px;
      if (visited[botIdx] === 0 && this.ownerGrid[botIdx] !== id) {
        visited[botIdx] = 1;
        queue[tail++] = botIdx;
      }
    }

    for (let py = bMinY + 1; py < bMaxY; py++) {
      const leftIdx = py * GRID_RES + bMinX;
      if (visited[leftIdx] === 0 && this.ownerGrid[leftIdx] !== id) {
        visited[leftIdx] = 1;
        queue[tail++] = leftIdx;
      }
      const rightIdx = py * GRID_RES + bMaxX;
      if (visited[rightIdx] === 0 && this.ownerGrid[rightIdx] !== id) {
        visited[rightIdx] = 1;
        queue[tail++] = rightIdx;
      }
    }

    while (head < tail) {
      const curr = queue[head++];
      const cx = curr % GRID_RES;
      const cy = (curr - cx) / GRID_RES;

      if (cx > bMinX) {
        const n = curr - 1;
        if (visited[n] === 0 && this.ownerGrid[n] !== id) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cx < bMaxX) {
        const n = curr + 1;
        if (visited[n] === 0 && this.ownerGrid[n] !== id) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cy > bMinY) {
        const n = curr - GRID_RES;
        if (visited[n] === 0 && this.ownerGrid[n] !== id) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cy < bMaxY) {
        const n = curr + GRID_RES;
        if (visited[n] === 0 && this.ownerGrid[n] !== id) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    let sumX = player.x;
    let sumZ = player.z;
    let enclosed = 0;

    for (let py = bMinY; py <= bMaxY; py++) {
      const row = py * GRID_RES;
      for (let px = bMinX; px <= bMaxX; px++) {
        const idx = row + px;
        if (visited[idx] === 0 && this.arenaMask[idx] === 1 && this.ownerGrid[idx] !== id) {
          const prevOwner = this.ownerGrid[idx];
          if (prevOwner > 0) this.territoryCounts[prevOwner]--;
          this.territoryCounts[id]++;
          this.ownerGrid[idx] = id;
          newlyClaimed++;
          enclosed++;
          sumX += this.gridToWorld(px);
          sumZ += this.gridToWorld(py);
        }
      }
    }

    for (const other of this.players) {
      if (other.alive && other.id !== id && this.territoryCounts[other.id] <= 0) {
        this.eliminatePlayer(other, player, 'wiped');
      }
    }

    this.territoryVersion++;
    const percentGained = (newlyClaimed / this.totalPlayablePixels) * 100;

    let coinsEarned = 0;
    let combo = 1;
    if (!player.isBot && percentGained >= 0.05) {
      if (percentGained > this.biggestStealPercent) {
        this.biggestStealPercent = percentGained;
      }
      this.comboCount = this.comboTimer > 0 ? this.comboCount + 1 : 1;
      this.comboTimer = COMBO_DECAY_DURATION;
      combo = this.comboCount;
      const comboMult = getComboCoinMultiplier(combo);
      const magnetMult = player.magnetTimer > 0 ? 2 : 1;
      coinsEarned = Math.floor(
        percentGained * 3.0 * this.currentLevel.coinMultiplier * magnetMult * comboMult
      );
      if (coinsEarned > 0) this.coinsEarnedRun += coinsEarned;
    }

    if (percentGained >= 0.05) {
      this.events.push({
        type: 'capture',
        entityId: id,
        percentGained,
        comboCount: combo,
        coinsEarned,
        x: sumX / (enclosed + 1),
        z: sumZ / (enclosed + 1),
        color: player.skin.base,
      });
    }

    this.checkStageClear(player);
  }

  private checkStageClear(player: PaperPlayer): void {
    if (!player.isBot && this.phase === 'playing' && !this.endlessMode) {
      const totalPct = (this.territoryCounts[player.id] / this.totalPlayablePixels) * 100;
      const target = this.currentLevel.targetCapturePercent;
      if (totalPct >= target) {
        this.completeStageForPlayer(player, totalPct);
      }
    }
  }

  private completeStageForPlayer(player: PaperPlayer, totalPct: number): void {
    const target = this.currentLevel.targetCapturePercent;
    this.phase = 'level_clear';
    this.coinsEarnedRun += this.currentLevel.clearRewardCoins;
    const starsEarned =
      player.kills >= 4 || totalPct >= target + 10
        ? 3
        : player.kills >= 2 || totalPct >= target + 5
          ? 2
          : 1;
    this.events.push({
      type: 'level_clear',
      playerId: player.id,
      sweepOriginX: player.x,
      sweepOriginZ: player.z,
      levelNumber: this.currentLevel.levelNumber,
      levelTitle: this.currentLevel.title,
      percent: totalPct,
      kills: player.kills,
      starsEarned,
      rewardCoins: this.currentLevel.clearRewardCoins,
      coinsEarnedRun: this.coinsEarnedRun,
      survivalTime: this.matchElapsedSeconds,
      biggestStealPercent: this.biggestStealPercent,
    });
  }

  private eliminatePlayer(
    victim: PaperPlayer,
    killer: PaperPlayer | null,
    reason: 'trail' | 'self' | 'head' | 'wiped'
  ): void {
    if (!victim.alive) return;
    if (
      !victim.isBot &&
      this.devInvulnerable &&
      typeof import.meta !== 'undefined' &&
      typeof import.meta.env !== 'undefined' &&
      import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true'
    ) {
      return;
    }
    victim.alive = false;

    let killCoins = 0;
    if (killer && killer.id !== victim.id) {
      killer.kills++;
      if (!killer.isBot) {
        killCoins = Math.round(8 * this.currentLevel.coinMultiplier);
        this.coinsEarnedRun += killCoins;
        if (victim.isBot && killer.alive) {
          if (this.miniFollowers.length >= MAX_FOLLOW_TROPHIES) {
            this.miniFollowers.shift();
          }
          const spawnDist = Math.max(
            0,
            this.playerBreadcrumbDist - (this.miniFollowers.length + 1) * FOLLOWER_SPACING_DIST
          );
          const pos = this.sampleBreadcrumbAtDist(spawnDist);
          this.miniFollowers.push({
            id: this.nextFollowerId++,
            color: victim.skin.base,
            meshKind: victim.meshKind,
            faceStyle: victim.skin.faceStyle,
            x: pos.x,
            z: pos.z,
            angle: pos.angle,
            spawnAge: 0,
          });
        }
      }
    }

    const survivalTime = victim.isBot
      ? Math.max(0, this.simTime - victim.spawnTime)
      : this.matchElapsedSeconds;
    const rawPercent = (this.territoryCounts[victim.id] / this.totalPlayablePixels) * 100;
    const percent = victim.isBot ? rawPercent : Math.max(rawPercent, this.matchPeakPercent);

    if (!victim.isBot) {
      this.comboCount = 0;
      this.comboTimer = 0;
      this.miniFollowers.length = 0;
      this.playerBreadcrumbs.length = 0;
      this.playerBreadcrumbDist = 0;
      this.savedTerritoryPixels = [];
      const minX = Math.max(0, victim.minPx);
      const maxX = Math.min(GRID_RES - 1, victim.maxPx);
      const minY = Math.max(0, victim.minPy);
      const maxY = Math.min(GRID_RES - 1, victim.maxPy);
      for (let py = minY; py <= maxY; py++) {
        const row = py * GRID_RES;
        for (let px = minX; px <= maxX; px++) {
          const idx = row + px;
          if (this.ownerGrid[idx] === victim.id) {
            this.savedTerritoryPixels.push(idx);
          }
        }
      }
      this.savedKills = victim.kills;
      this.savedSurvivalTime = survivalTime;
      this.phase = 'gameover';
      const deathReason =
        reason === 'self'
          ? 'Hit your own trail'
          : reason === 'wiped'
            ? 'Territory conquered'
            : reason === 'head'
              ? killer
                ? `Outsized by ${killer.name}`
                : 'Head-on collision'
              : killer
                ? `Eliminated by ${killer.name}`
                : 'Eliminated';
      this.lastGameOverInfo = {
        percent,
        kills: victim.kills,
        survivalTime,
        coinsEarned: this.coinsEarnedRun,
        reason: deathReason,
      };
      this.events.push({
        type: 'player_died',
        percent,
        kills: victim.kills,
        survivalTime,
        coinsEarned: this.coinsEarnedRun,
        biggestStealPercent: this.biggestStealPercent,
        reason: deathReason,
      });
    } else {
      victim.respawnTimer = 2.0;
    }

    this.events.push({
      type: 'kill',
      killerId: killer ? killer.id : null,
      killerName: killer ? killer.name : null,
      victimId: victim.id,
      victimName: victim.name,
      coinsEarned: killCoins,
      x: victim.x,
      z: victim.z,
      color: victim.skin.base,
      reason,
    });

    const vid = victim.id;
    if (vid === this.currentLeaderId) {
      this.currentLeaderId = -1;
    }
    const minX = Math.max(0, victim.minPx);
    const maxX = Math.min(GRID_RES - 1, victim.maxPx);
    const minY = Math.max(0, victim.minPy);
    const maxY = Math.min(GRID_RES - 1, victim.maxPy);

    for (let py = minY; py <= maxY; py++) {
      const row = py * GRID_RES;
      for (let px = minX; px <= maxX; px++) {
        const idx = row + px;
        if (this.ownerGrid[idx] === vid) this.ownerGrid[idx] = 0;
        if (this.trailGrid[idx] === vid) this.trailGrid[idx] = 0;
      }
    }
    this.territoryCounts[vid] = 0;
    victim.trailCells.length = 0;
    victim.trailPoints.length = 0;
    this.territoryVersion++;

    if (
      this.phase === 'playing' &&
      !this.endlessMode &&
      killer &&
      !killer.isBot &&
      killer.alive &&
      !this.players.some((b) => b.isBot && b.alive)
    ) {
      const pct = (this.territoryCounts[killer.id] / this.totalPlayablePixels) * 100;
      this.completeStageForPlayer(killer, pct);
    }
  }

  private updateBotAI(bot: PaperPlayer, dt: number): void {
    const px = this.worldToGrid(bot.x);
    const py = this.worldToGrid(bot.z);
    const onOwnTurf = this.ownerGrid[py * GRID_RES + px] === bot.id;

    updateBotController({
      bot,
      dt,
      players: this.players,
      powerUps: this.powerUps,
      territoryCounts: this.territoryCounts,
      arenaRadius: this.arenaRadius,
      arenaPolygon: this.currentLevel.arenaPolygon,
      botMoveSpeed: this.getPlayerMoveSpeed(bot),
      baseMoveSpeed: PLAYER_SPEED * this.currentLevel.botSpeedMultiplier,
      levelNumber: this.currentLevel.levelNumber,
      botAggression: this.currentLevel.botAggression,
      onOwnTurf,
    });
  }

  drainEvents(): PaperEvent[] {
    if (this.events.length === 0) return [];
    const copy = this.events.slice();
    this.events.length = 0;
    return copy;
  }

  /**
   * Computes the current #1 territory leader ID, keeping the previous leader
   * whenever top territory counts are tied to prevent rapid tie-flicker.
   */
  getLeaderId(): number {
    let bestCount = -1;
    let bestId = -1;
    let prevAlive = false;
    let prevCount = -1;

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      if (!p.alive) continue;
      const count = this.territoryCounts[p.id];
      if (p.id === this.currentLeaderId) {
        prevAlive = true;
        prevCount = count;
      }
      if (count > bestCount) {
        bestCount = count;
        bestId = p.id;
      }
    }

    if (bestId === -1) {
      this.currentLeaderId = -1;
      return -1;
    }

    if (prevAlive && prevCount === bestCount) {
      return this.currentLeaderId;
    }

    this.currentLeaderId = bestId;
    return bestId;
  }

  getHudSnapshot(): PaperHudSnapshot {
    const leaderId = this.getLeaderId();
    const rows: LeaderboardRow[] = [];
    for (const p of this.players) {
      if (!p.alive) continue;
      rows.push({
        id: p.id,
        name: p.name,
        color: p.skin.base,
        percent: (this.territoryCounts[p.id] / this.totalPlayablePixels) * 100,
        kills: p.kills,
        isPlayer: !p.isBot,
      });
    }
    rows.sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent;
      if (a.id === leaderId) return -1;
      if (b.id === leaderId) return 1;
      return 0;
    });
    const p = this.playerEntity;

    return {
      phase: this.phase,
      level: this.currentLevel,
      endlessMode: this.endlessMode,
      playerPercent: p && p.alive ? (this.territoryCounts[p.id] / this.totalPlayablePixels) * 100 : 0,
      playerKills: p ? p.kills : 0,
      roundKills: p ? p.kills : 0,
      coinsEarnedRun: this.coinsEarnedRun,
      survivalTime: this.matchElapsedSeconds,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      comboMultiplier: getComboCoinMultiplier(this.comboCount),
      isVoltEquipped: p ? p.meshKind === 'volt' : false,
      isYetiEquipped: p ? p.meshKind === 'yeti' : false,
      isCamelEquipped: p ? p.meshKind === 'camel' : false,
      activePowerUps: {
        speed: p && p.alive ? p.speedTimer : 0,
        shield: p && p.alive ? p.shieldTimer : 0,
        freeze: p && p.alive ? p.freezePulseTimer : 0,
        magnet: p && p.alive ? p.magnetTimer : 0,
        slowed: p && p.alive ? p.frozenTimer : 0,
        dash: p && p.alive ? p.dashTimer : 0,
        dashCooldown: p && p.alive ? p.dashCooldown : 0,
        shockCooldown: p && p.alive ? p.shockCooldown : 0,
        veil: p && p.alive ? p.veilTimer : 0,
        veilCooldown: p && p.alive ? p.veilCooldown : 0,
        sandstorm: p && p.alive ? p.sandstormTimer : 0,
        sandstormCooldown: p && p.alive ? p.sandstormCooldown : 0,
      },
      leaderboard: rows.slice(0, 5),
      leaderId,
      canRevive:
        this.phase === 'gameover' &&
        !this.hasRevivedThisRun &&
        this.savedTerritoryPixels.length > 0,
      finalStats: this.lastGameOverInfo,
    };
  }
}
