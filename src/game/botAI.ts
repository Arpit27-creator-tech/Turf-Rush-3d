import {
  closestBoundaryPoint,
  pointInPolygon,
  signedDistanceToPolygon,
  type ArenaPolygonData,
} from './polygonGeometry.ts';
import type { ArenaPowerUp, PowerUpType } from './powerups.ts';

export type BotState = 'EXPAND' | 'RETREAT' | 'INTERCEPT' | 'POWERUP';

export type BotArchetypeId = 'greedy' | 'hunter' | 'safe';

export interface BotArchetypeProfile {
  id: BotArchetypeId;
  label: string;
  /** Scales intercept range & aggressiveness (higher = hunts further). */
  aggressionBias: number;
  /** Scales loop length before retreating (higher = draws larger loops). */
  loopScale: number;
  /** Scales threat radius that forces RETREAT (higher = retreats earlier). */
  retreatSensitivity: number;
  /** Base probability [0..1] to commit when a cuttable enemy trail enters range. */
  interceptChance: number;
  /** Multiplier on power-up attraction score. */
  powerupPriority: number;
  /** Angular curve rate (rad/s) while drawing EXPAND loops. */
  baseArcRate: number;
}

/**
 * Distinct bot personality profiles assigned deterministically across bot IDs.
 */
export const BOT_ARCHETYPES: Record<BotArchetypeId, BotArchetypeProfile> = {
  greedy: {
    id: 'greedy',
    label: 'Greedy',
    aggressionBias: 0.92,
    loopScale: 1.38,
    retreatSensitivity: 0.72,
    interceptChance: 0.55,
    powerupPriority: 1.05,
    baseArcRate: 0.46,
  },
  hunter: {
    id: 'hunter',
    label: 'Hunter',
    aggressionBias: 1.42,
    loopScale: 1.0,
    retreatSensitivity: 0.85,
    interceptChance: 0.95,
    powerupPriority: 1.15,
    baseArcRate: 0.65,
  },
  safe: {
    id: 'safe',
    label: 'Safe',
    aggressionBias: 0.68,
    loopScale: 0.68,
    retreatSensitivity: 1.38,
    interceptChance: 0.4,
    powerupPriority: 1.08,
    baseArcRate: 0.95,
  },
};

const ARCHETYPE_ORDER: readonly BotArchetypeId[] = ['greedy', 'hunter', 'safe'];

/**
 * Assigns a deterministic bot personality archetype from the bot's numeric ID.
 */
export function assignBotArchetype(botId: number): BotArchetypeId {
  return ARCHETYPE_ORDER[Math.abs(botId) % ARCHETYPE_ORDER.length];
}

/**
 * Centralized tuning constants for bot AI navigation, hazard avoidance,
 * decision thresholds, target leading, and level scaling.
 */
export const BOT_AI_TUNING = {
  // Look-ahead probe geometry (scaled dynamically with speed)
  forwardLookDist: 10.5,
  angledLookDist: 7.5,
  wallMargin: 10.5,
  wallAvoidWeight: 2.35,
  selfTrailClearance: 4.8,
  selfTrailAvoidWeight: 2.1,
  selfTrailSafeTailWorldLen: 7.5,
  enemyTrailClearance: 4.6,
  enemyTrailAvoidWeight: 1.35,
  dangerBodyClearance: 7.2,
  dangerBodyAvoidWeight: 1.45,

  // Decision thresholds & state timing
  baseMaxTrailPoints: 26,
  minMaxTrailPoints: 14,
  maxMaxTrailPoints: 60,
  retreatThreatRadius: 15.5,
  trailDangerRadius: 18.0,
  baseInterceptRange: 17.0,
  maxInterceptExtraRange: 24.0,
  powerupScanRange: 28.0,
  powerupThreatFloor: 13.5,

  // Target leading when cutting enemy trails
  targetLeadMinTime: 0.12,
  targetLeadMaxTime: 0.45,
  targetLeadFactor: 0.85,

  // Steering smoothing rate (rad/s blending toward combined desire + avoidance)
  steeringBlendRate: 13.0,
  loopCloseReturnBiasStart: 0.56,

  // Power-up desirability scores
  powerupWeights: {
    color_bomb: 1.38,
    shield: 1.18,
    speed: 1.06,
    freeze: 0.96,
    magnet: 0.86,
  } satisfies Record<PowerUpType, number>,
} as const;

export interface BotTrailPoint {
  readonly x: number;
  readonly z: number;
}

export interface BotActorSnapshot {
  readonly id: number;
  readonly isBot: boolean;
  readonly alive: boolean;
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly speedTimer: number;
  readonly shieldTimer: number;
  readonly spawnGraceTimer: number;
  readonly frozenTimer: number;
  readonly dashTimer: number;
  readonly trailPoints: readonly BotTrailPoint[];
}

export interface MutableBotAgent extends BotActorSnapshot {
  targetAngle: number | null;
  turnInput: number;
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
}

export interface BotUpdateContext {
  readonly bot: MutableBotAgent;
  readonly dt: number;
  readonly players: readonly BotActorSnapshot[];
  readonly powerUps: readonly ArenaPowerUp[];
  readonly territoryCounts: Int32Array;
  readonly arenaRadius: number;
  readonly arenaPolygon: ArenaPolygonData;
  readonly botMoveSpeed: number;
  readonly baseMoveSpeed: number;
  readonly levelNumber: number;
  readonly botAggression: number;
  readonly onOwnTurf: boolean;
}

export function shortestAngleDiff(fromAngle: number, toAngle: number): number {
  const diff = Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle));
  return Math.abs(Math.abs(diff) - Math.PI) < 1e-4 ? Math.PI : diff;
}

/**
 * Clamps rotation step strictly to `Math.min(Math.abs(diff), maxStep)` so
 * `currentAngle` never overshoots or oscillates around `targetAngle`.
 */
export function rotateTowards(
  currentAngle: number,
  targetAngle: number,
  maxStep: number
): number {
  const diff = shortestAngleDiff(currentAngle, targetAngle);
  if (Math.abs(diff) <= maxStep) return targetAngle;
  const next = currentAngle + Math.sign(diff) * maxStep;
  return Math.atan2(Math.sin(next), Math.cos(next));
}

export function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) {
    return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

// Pre-allocated scratch buffers so updateBotController makes zero heap allocations per frame.
const PROBE_OFFSETS = [0, 0.42, -0.42, 0.86, -0.86];
const PROBE_FACTORS = [1.0, 0.74, 0.74, 0.56, 0.56];
const PROBE_WEIGHTS = [1.35, 1.0, 1.0, 0.68, 0.68];

const _scratchClosest = {
  x: 0,
  z: 0,
  distSq: 0,
};

function closestPointOnSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): void {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) {
    _scratchClosest.x = ax;
    _scratchClosest.z = az;
    _scratchClosest.distSq = (px - ax) * (px - ax) + (pz - az) * (pz - az);
    return;
  }
  let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + abx * t;
  const cz = az + abz * t;
  _scratchClosest.x = cx;
  _scratchClosest.z = cz;
  _scratchClosest.distSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function estimateActorSpeed(actor: BotActorSnapshot, baseSpeed: number): number {
  let mult = 1;
  if (actor.speedTimer > 0) mult *= 1.4;
  if (actor.dashTimer > 0) mult *= 1.65;
  if (actor.frozenTimer > 0) mult *= 0.55;
  return baseSpeed * mult;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Updates bot state (`EXPAND`, `RETREAT`, `INTERCEPT`, `POWERUP`) and computes
 * a smooth curved `bot.targetAngle` combining desired goal heading with
 * forward/angled look-ahead hazard avoidance (walls, self-trail, enemy trails).
 *
 * Designed for zero per-frame allocations.
 */
export function updateBotController(ctx: BotUpdateContext): void {
  const {
    bot,
    dt,
    players,
    powerUps,
    territoryCounts,
    arenaPolygon,
    botMoveSpeed,
    baseMoveSpeed,
    levelNumber,
    botAggression,
    onOwnTurf,
  } = ctx;

  const profile = BOT_ARCHETYPES[bot.botArchetype];
  const levelProgress = clamp((levelNumber - 1) / 30, 0, 1);
  const skillFactor = clamp(0.45 + botAggression * 0.4 + levelProgress * 0.25, 0.4, 1.18);

  bot.botStateTimer -= dt;
  const trailLen = bot.trailPoints.length;
  const distHome = Math.hypot(bot.x - bot.botHomeX, bot.z - bot.botHomeZ);
  const botTerritory = territoryCounts[bot.id] ?? 0;

  // 1. Single zero-alloc pass over rivals for threat assessment & target-leading intercept search
  let nearestEnemyDist = 9999;
  let minEnemyToTrailDist = 9999;
  let bestInterceptScore = -1;
  let bestInterceptId = -1;
  let bestInterceptX = 0;
  let bestInterceptZ = 0;

  const interceptRange =
    (BOT_AI_TUNING.baseInterceptRange + skillFactor * BOT_AI_TUNING.maxInterceptExtraRange) *
    profile.aggressionBias;
  const canConsiderIntercept =
    trailLen < bot.botMaxTrailLen * 0.72 &&
    (onOwnTurf || distHome < 16 + skillFactor * 14 || trailLen < 12);

  for (let pIdx = 0; pIdx < players.length; pIdx++) {
    const other = players[pIdx];
    if (!other.alive || other.id === bot.id) continue;

    const dx = other.x - bot.x;
    const dz = other.z - bot.z;
    const d = Math.hypot(dx, dz);
    if (d < nearestEnemyDist) {
      nearestEnemyDist = d;
    }

    // Check whether this rival is threatening to cut our exposed trail
    if (trailLen > 2 && d < BOT_AI_TUNING.trailDangerRadius * 2.2) {
      const step = trailLen > 24 ? 3 : 2;
      for (let ti = 0; ti < trailLen; ti += step) {
        const pt = bot.trailPoints[ti];
        const td = Math.hypot(other.x - pt.x, other.z - pt.z);
        if (td < minEnemyToTrailDist) {
          minEnemyToTrailDist = td;
        }
      }
    }

    // Evaluate intercept opportunity on unshielded rival trails
    if (
      !canConsiderIntercept ||
      other.shieldTimer > 0 ||
      other.spawnGraceTimer > 0 ||
      other.trailPoints.length < 3
    ) {
      continue;
    }

    let closestTrailPtDist = 9999;
    let closestTrailX = 0;
    let closestTrailZ = 0;
    const otherPts = other.trailPoints;
    const scanStep = otherPts.length > 26 ? 2 : 1;

    for (let ti = 0; ti < otherPts.length; ti += scanStep) {
      const pt = otherPts[ti];
      const td = Math.hypot(pt.x - bot.x, pt.z - bot.z);
      if (td < closestTrailPtDist) {
        closestTrailPtDist = td;
        closestTrailX = pt.x;
        closestTrailZ = pt.z;
      }
    }

    if (closestTrailPtDist > interceptRange && d > interceptRange) continue;

    // Target leading: aim slightly ahead along enemy movement path when safe to cross
    let aimX = closestTrailX;
    let aimZ = closestTrailZ;
    let effectiveDist = closestTrailPtDist;

    const otherSpeed = estimateActorSpeed(other, baseMoveSpeed);
    const travelTime = clamp(
      d / Math.max(12, botMoveSpeed),
      BOT_AI_TUNING.targetLeadMinTime,
      BOT_AI_TUNING.targetLeadMaxTime
    );
    const leadDist = otherSpeed * travelTime * BOT_AI_TUNING.targetLeadFactor * skillFactor;
    const leadX = other.x + Math.cos(other.angle) * leadDist;
    const leadZ = other.z + Math.sin(other.angle) * leadDist;
    const distToLead = Math.hypot(leadX - bot.x, leadZ - bot.z);

    if (
      signedDistanceToPolygon(leadX, leadZ, arenaPolygon.vertices) < -6 &&
      distToLead <= interceptRange
    ) {
      const arrivalDiff = distToLead / Math.max(12, botMoveSpeed) - leadDist / Math.max(12, otherSpeed);
      const otherTerritory = territoryCounts[other.id] ?? 0;
      const safeToLead =
        arrivalDiff >= 0.04 &&
        (botTerritory >= otherTerritory || bot.shieldTimer > 0 || d > 7.5);
      if (safeToLead && distToLead < closestTrailPtDist * 1.15) {
        aimX = leadX;
        aimZ = leadZ;
        effectiveDist = distToLead;
      }
    }

    if (effectiveDist <= interceptRange) {
      let score =
        (interceptRange - effectiveDist) / interceptRange +
        (other.trailPoints.length * 0.025) +
        (other.id === bot.botTargetId && bot.botState === 'INTERCEPT' ? 0.35 : 0);
      if (other.frozenTimer > 0) score += 0.25;
      if (score > bestInterceptScore) {
        bestInterceptScore = score;
        bestInterceptId = other.id;
        bestInterceptX = aimX;
        bestInterceptZ = aimZ;
      }
    }
  }

  // 2. Evaluate nearby power-ups (zero-alloc scan)
  let bestPowerUpScore = 0;
  let bestPowerUpX = 0;
  let bestPowerUpZ = 0;
  let hasPowerUpTarget = false;

  const canSeekPowerUp =
    trailLen < bot.botMaxTrailLen * 0.65 &&
    nearestEnemyDist > BOT_AI_TUNING.powerupThreatFloor;

  if (canSeekPowerUp && powerUps.length > 0) {
    const scanRange = (BOT_AI_TUNING.powerupScanRange + skillFactor * 10) * profile.powerupPriority;
    const scanRangeSq = scanRange * scanRange;
    for (let i = 0; i < powerUps.length; i++) {
      const pu = powerUps[i];
      const dx = pu.x - bot.x;
      const dz = pu.z - bot.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > scanRangeSq) continue;

      const d = Math.sqrt(dSq);
      const baseWeight = BOT_AI_TUNING.powerupWeights[pu.type] ?? 1.0;
      const score = (baseWeight * profile.powerupPriority) / (d + 7);
      if (score > bestPowerUpScore) {
        bestPowerUpScore = score;
        bestPowerUpX = pu.x;
        bestPowerUpZ = pu.z;
        hasPowerUpTarget = true;
      }
    }
  }

  // 3. State Selection (`RETREAT`, `INTERCEPT`, `POWERUP`, `EXPAND`)
  const retreatThreatDist =
    BOT_AI_TUNING.retreatThreatRadius *
    profile.retreatSensitivity *
    (bot.shieldTimer > 0 ? 0.52 : 1.0);
  const trailDangerDist =
    BOT_AI_TUNING.trailDangerRadius *
    profile.retreatSensitivity *
    (bot.shieldTimer > 0 ? 0.5 : 1.0);

  const trailAtRisk =
    trailLen > 0 &&
    (trailLen >= bot.botMaxTrailLen ||
      nearestEnemyDist < retreatThreatDist ||
      (minEnemyToTrailDist < distHome * 0.94 && minEnemyToTrailDist < trailDangerDist));

  if (trailAtRisk) {
    bot.botState = 'RETREAT';
    bot.botTargetId = -1;
  } else if (
    bestInterceptId !== -1 &&
    (bot.botState === 'INTERCEPT' ||
      bot.botStateTimer <= 0 ||
      Math.random() < profile.interceptChance * (0.65 + skillFactor * 0.35))
  ) {
    bot.botState = 'INTERCEPT';
    bot.botTargetId = bestInterceptId;
    bot.botTargetX = bestInterceptX;
    bot.botTargetZ = bestInterceptZ;
    if (bot.botStateTimer <= 0) {
      bot.botStateTimer = 0.35 + Math.random() * 0.4;
    }
  } else if (hasPowerUpTarget) {
    bot.botState = 'POWERUP';
    bot.botTargetId = -1;
    bot.botTargetX = bestPowerUpX;
    bot.botTargetZ = bestPowerUpZ;
  } else {
    bot.botState = 'EXPAND';
    bot.botTargetId = -1;
    if (onOwnTurf && bot.botStateTimer <= 0) {
      bot.botStateTimer = 0.75 + Math.random() * 1.1;
      const scaledBase =
        BOT_AI_TUNING.baseMaxTrailPoints * profile.loopScale * (0.86 + skillFactor * 0.24);
      bot.botMaxTrailLen = clamp(
        scaledBase * (0.72 + Math.random() * 0.56),
        BOT_AI_TUNING.minMaxTrailPoints,
        BOT_AI_TUNING.maxMaxTrailPoints
      );
      if (Math.random() < 0.32) {
        bot.botArcDir *= -1;
      }
    }
  }

  // 4. Compute desired goal vector (desX, desZ)
  let desX = Math.cos(bot.angle);
  let desZ = Math.sin(bot.angle);

  if (bot.botState === 'INTERCEPT' || bot.botState === 'POWERUP') {
    const gx = bot.botTargetX - bot.x;
    const gz = bot.botTargetZ - bot.z;
    const gLen = Math.hypot(gx, gz);
    if (gLen > 0.01) {
      desX = gx / gLen;
      desZ = gz / gLen;
    }
    bot.botWanderAngle = Math.atan2(desZ, desX);
  } else if (bot.botState === 'RETREAT') {
    const hx = bot.botHomeX - bot.x;
    const hz = bot.botHomeZ - bot.z;
    const hLen = Math.hypot(hx, hz);
    if (hLen > 0.01) {
      desX = hx / hLen;
      desZ = hz / hLen;
    }
    bot.botWanderAngle = Math.atan2(desZ, desX);
  } else {
    // EXPAND: smooth curving arc that naturally loops back after exceeding threshold
    if (bot.botStateTimer <= 0) {
      bot.botStateTimer = 0.6 + Math.random() * 0.9;
      if (trailLen < 4 && Math.random() < 0.25) {
        bot.botArcDir *= -1;
      }
    }

    const arcRate = profile.baseArcRate * (0.85 + (bot.id % 3) * 0.12);
    bot.botWanderAngle += bot.botArcDir * arcRate * dt;
    bot.botWanderAngle = Math.atan2(
      Math.sin(bot.botWanderAngle),
      Math.cos(bot.botWanderAngle)
    );

    // Gently pull loop back toward home territory in outer half of loop for smooth captures
    const loopRatio = bot.botMaxTrailLen > 0 ? trailLen / bot.botMaxTrailLen : 0;
    if (loopRatio > BOT_AI_TUNING.loopCloseReturnBiasStart) {
      const homeAngle = Math.atan2(bot.botHomeZ - bot.z, bot.botHomeX - bot.x);
      const returnPull = clamp((loopRatio - BOT_AI_TUNING.loopCloseReturnBiasStart) * 2.1, 0, 0.72);
      const diffHome = shortestAngleDiff(bot.botWanderAngle, homeAngle);
      bot.botWanderAngle += diffHome * returnPull * dt * 4.5;
    }

    desX = Math.cos(bot.botWanderAngle);
    desZ = Math.sin(bot.botWanderAngle);
  }

  // 5. Forward + Angled Look-Ahead Hazard Avoidance (Boundary, Self-Trail, Enemy Trails & Bodies)
  let avoidX = 0;
  let avoidZ = 0;
  const speedScale = clamp(botMoveSpeed / baseMoveSpeed, 0.75, 1.8);
  const fwdX = Math.cos(bot.angle);
  const fwdZ = Math.sin(bot.angle);

  // Compute safe self-trail exclusion boundary (~7.5 world units behind head)
  let selfSafeEndIdx = -1;
  if (trailLen >= 10) {
    let arcBack = 0;
    let idx = trailLen - 1;
    while (idx > 0 && arcBack < BOT_AI_TUNING.selfTrailSafeTailWorldLen) {
      const a = bot.trailPoints[idx];
      const b = bot.trailPoints[idx - 1];
      arcBack += Math.hypot(a.x - b.x, a.z - b.z);
      idx--;
    }
    selfSafeEndIdx = idx;
  }

  const selfClearSq = BOT_AI_TUNING.selfTrailClearance * BOT_AI_TUNING.selfTrailClearance;
  const enemyClearSq = BOT_AI_TUNING.enemyTrailClearance * BOT_AI_TUNING.enemyTrailClearance;
  const wallMargin = BOT_AI_TUNING.wallMargin;
  const polyVerts = arenaPolygon.vertices;

  // Immediate polygon coastline proximity check at current bot position
  const curInside = pointInPolygon(bot.x, bot.z, polyVerts);
  const curBoundary = closestBoundaryPoint(bot.x, bot.z, polyVerts);
  const curWallDist = curInside ? curBoundary.dist : -curBoundary.dist;
  if (curWallDist < wallMargin) {
    const u = clamp((wallMargin - curWallDist) / wallMargin, 0, 1.5);
    let inX = -curBoundary.outX;
    let inZ = -curBoundary.outZ;
    if (curInside && curBoundary.dist > 1e-4) {
      inX = (bot.x - curBoundary.cx) / curBoundary.dist;
      inZ = (bot.z - curBoundary.cz) / curBoundary.dist;
    } else if (!curInside && curBoundary.dist > 1e-4) {
      inX = (curBoundary.cx - bot.x) / curBoundary.dist;
      inZ = (curBoundary.cz - bot.z) / curBoundary.dist;
    }
    const ccwX = -inZ;
    const ccwZ = inX;
    let sign = fwdX * ccwX + fwdZ * ccwZ >= 0 ? 1 : -1;
    if (Math.abs(fwdX * ccwX + fwdZ * ccwZ) < 0.12) {
      sign = bot.botArcDir;
    }
    const tanX = ccwX * sign;
    const tanZ = ccwZ * sign;
    const wWeight = BOT_AI_TUNING.wallAvoidWeight * u * 1.4;
    avoidX += (inX * 0.78 + tanX * 0.55) * wWeight;
    avoidZ += (inZ * 0.78 + tanZ * 0.55) * wWeight;
  }

  for (let rIdx = 0; rIdx < PROBE_OFFSETS.length; rIdx++) {
    const rayAngle = bot.angle + PROBE_OFFSETS[rIdx];
    const rayDirX = Math.cos(rayAngle);
    const rayDirZ = Math.sin(rayAngle);
    const rayDist =
      (rIdx === 0 ? BOT_AI_TUNING.forwardLookDist : BOT_AI_TUNING.angledLookDist) *
      PROBE_FACTORS[rIdx] *
      speedScale;
    const rayWeight = PROBE_WEIGHTS[rIdx];

    const px = bot.x + rayDirX * rayDist;
    const pz = bot.z + rayDirZ * rayDist;

    // 5a. Polygon boundary proximity at probe point
    const pInside = pointInPolygon(px, pz, polyVerts);
    const pBoundary = closestBoundaryPoint(px, pz, polyVerts);
    const pWallDist = pInside ? pBoundary.dist : -pBoundary.dist;
    if (pWallDist < wallMargin) {
      const urgency = clamp((wallMargin - pWallDist) / wallMargin, 0, 1.6);
      let inX = -pBoundary.outX;
      let inZ = -pBoundary.outZ;
      if (pInside && pBoundary.dist > 1e-4) {
        inX = (px - pBoundary.cx) / pBoundary.dist;
        inZ = (pz - pBoundary.cz) / pBoundary.dist;
      } else if (!pInside && pBoundary.dist > 1e-4) {
        inX = (pBoundary.cx - px) / pBoundary.dist;
        inZ = (pBoundary.cz - pz) / pBoundary.dist;
      }
      const ccwX = -inZ;
      const ccwZ = inX;
      let sign = fwdX * ccwX + fwdZ * ccwZ >= 0 ? 1 : -1;
      if (Math.abs(fwdX * ccwX + fwdZ * ccwZ) < 0.12) {
        sign = bot.botArcDir;
      }
      const w = BOT_AI_TUNING.wallAvoidWeight * urgency * rayWeight * 0.65;
      avoidX += (inX * 0.72 + ccwX * sign * 0.45) * w;
      avoidZ += (inZ * 0.72 + ccwZ * sign * 0.45) * w;
    }

    // 5b. Own active trail look-ahead (prevent tight self-loop collisions)
    if (selfSafeEndIdx > 0) {
      let minSegDistSq = selfClearSq;
      let hitClosestX = 0;
      let hitClosestZ = 0;
      let foundSelfHazard = false;

      for (let si = 0; si < selfSafeEndIdx; si++) {
        const a = bot.trailPoints[si];
        const b = bot.trailPoints[si + 1];
        closestPointOnSegment(px, pz, a.x, a.z, b.x, b.z);
        if (_scratchClosest.distSq < minSegDistSq) {
          minSegDistSq = _scratchClosest.distSq;
          hitClosestX = _scratchClosest.x;
          hitClosestZ = _scratchClosest.z;
          foundSelfHazard = true;
        }
      }

      if (foundSelfHazard) {
        const dist = Math.sqrt(minSegDistSq);
        const urgency = 1 - dist / BOT_AI_TUNING.selfTrailClearance;
        let repX = px - hitClosestX;
        let repZ = pz - hitClosestZ;
        const repLen = Math.hypot(repX, repZ);
        if (repLen > 0.05) {
          repX /= repLen;
          repZ /= repLen;
        } else {
          repX = -fwdZ * bot.botArcDir;
          repZ = fwdX * bot.botArcDir;
        }
        // Add subtle side steer so center ray never balances dead-on
        const sideSign = -fwdZ * repX + fwdX * repZ >= 0 ? 1 : -1;
        const w = BOT_AI_TUNING.selfTrailAvoidWeight * urgency * rayWeight * (0.75 + skillFactor * 0.35);
        avoidX += (repX - fwdZ * sideSign * 0.35) * w;
        avoidZ += (repZ + fwdX * sideSign * 0.35) * w;
      }
    }

    // 5c. Active enemy trails look-ahead (skip target if intentionally intercepting unshielded rival)
    if (rIdx < 3) {
      for (let pIdx = 0; pIdx < players.length; pIdx++) {
        const other = players[pIdx];
        if (!other.alive || other.id === bot.id) continue;
        const isIntentionalTarget =
          bot.botState === 'INTERCEPT' &&
          other.id === bot.botTargetId &&
          other.shieldTimer <= 0;
        if (isIntentionalTarget) continue;

        if (other.trailPoints.length >= 2) {
          const dHead = Math.hypot(other.x - px, other.z - pz);
          if (dHead < 32) {
            const pts = other.trailPoints;
            const step = pts.length > 20 ? 2 : 1;
            for (let ti = 0; ti < pts.length - 1; ti += step) {
              const a = pts[ti];
              const b = pts[Math.min(pts.length - 1, ti + step)];
              closestPointOnSegment(px, pz, a.x, a.z, b.x, b.z);
              if (_scratchClosest.distSq < enemyClearSq) {
                const dist = Math.sqrt(_scratchClosest.distSq);
                const urgency = 1 - dist / BOT_AI_TUNING.enemyTrailClearance;
                const shieldMult = other.shieldTimer > 0 ? 1.55 : 0.85;
                let repX = px - _scratchClosest.x;
                let repZ = pz - _scratchClosest.z;
                const repLen = Math.hypot(repX, repZ);
                if (repLen > 0.05) {
                  repX /= repLen;
                  repZ /= repLen;
                } else {
                  repX = -fwdZ * bot.botArcDir;
                  repZ = fwdX * bot.botArcDir;
                }
                const w = BOT_AI_TUNING.enemyTrailAvoidWeight * urgency * shieldMult * rayWeight;
                avoidX += repX * w;
                avoidZ += repZ * w;
                break;
              }
            }
          }
        }
      }
    }
  }

  // 5d. Avoid head-on collisions with shielded or larger rivals when close
  const dangerClear = BOT_AI_TUNING.dangerBodyClearance;
  for (let pIdx = 0; pIdx < players.length; pIdx++) {
    const other = players[pIdx];
    if (!other.alive || other.id === bot.id) continue;
    const otherTerritory = territoryCounts[other.id] ?? 0;
    const dangerousHeadOn =
      other.shieldTimer > 0 || (otherTerritory > botTerritory && bot.shieldTimer <= 0);
    if (!dangerousHeadOn) continue;

    const dx = bot.x - other.x;
    const dz = bot.z - other.z;
    const d = Math.hypot(dx, dz);
    if (d < dangerClear && d > 0.05) {
      const urgency = 1 - d / dangerClear;
      const w = BOT_AI_TUNING.dangerBodyAvoidWeight * urgency;
      avoidX += (dx / d) * w;
      avoidZ += (dz / d) * w;
    }
  }

  // 6. Blend desired direction + hazard avoidance into smoothed `targetAngle`
  const blendX = desX + avoidX;
  const blendZ = desZ + avoidZ;
  const rawTargetAngle =
    blendX * blendX + blendZ * blendZ > 1e-5 ? Math.atan2(blendZ, blendX) : Math.atan2(desZ, desX);

  bot.turnInput = 0;
  if (bot.targetAngle === null) {
    bot.targetAngle = rawTargetAngle;
  } else {
    const smoothDiff = shortestAngleDiff(bot.targetAngle, rawTargetAngle);
    const alpha = Math.min(1, BOT_AI_TUNING.steeringBlendRate * dt);
    const nextAngle = bot.targetAngle + smoothDiff * alpha;
    bot.targetAngle = Math.atan2(Math.sin(nextAngle), Math.cos(nextAngle));
  }
}
