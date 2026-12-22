export interface Vec2 {
  readonly x: number;
  readonly z: number;
}

export interface ArenaPolygonData {
  readonly vertices: readonly Vec2[];
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxRadius: number;
  readonly gridHalfExtent: number;
  readonly interiorAnchor: Vec2;
}

export interface ClosestBoundaryResult {
  readonly cx: number;
  readonly cz: number;
  readonly dist: number;
  readonly outX: number;
  readonly outZ: number;
}

function pointToSegDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-10) {
    const ex = px - ax;
    const ez = pz - az;
    return ex * ex + ez * ez;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  const ex = px - cx;
  const ez = pz - cz;
  return ex * ex + ez * ez;
}

function segmentsIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): boolean {
  const abx = bx - ax;
  const abz = bz - az;
  const cdx = dx - cx;
  const cdz = dz - cz;
  const denom = abx * cdz - abz * cdx;
  if (Math.abs(denom) <= 1e-10) return false;
  const acx = cx - ax;
  const acz = cz - az;
  const t = (acx * cdz - acz * cdx) / denom;
  const u = (acx * abz - acz * abx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/**
 * Fast allocation-free 2D segment-to-segment squared distance for swept anti-tunneling checks.
 */
export function segmentToSegmentDistSq(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
): number {
  if (segmentsIntersect2D(ax, az, bx, bz, cx, cz, dx, dz)) {
    return 0;
  }
  return Math.min(
    pointToSegDistSq(ax, az, cx, cz, dx, dz),
    pointToSegDistSq(bx, bz, cx, cz, dx, dz),
    pointToSegDistSq(cx, cz, ax, az, bx, bz),
    pointToSegDistSq(dx, dz, ax, az, bx, bz)
  );
}

/**
 * Signed shoelace area in (x, z) coordinates where +x is East and +z is South.
 * Positive signed area corresponds to standard boundary order where outward edge normal is (dz, -dx).
 */
export function computeSignedArea(pts: readonly Vec2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.z - b.x * a.z;
  }
  return area * 0.5;
}

export function computePolygonCentroid(pts: readonly Vec2[]): Vec2 {
  const signedArea = computeSignedArea(pts);
  if (Math.abs(signedArea) < 1e-6) {
    let sx = 0;
    let sz = 0;
    for (const p of pts) {
      sx += p.x;
      sz += p.z;
    }
    return { x: sx / pts.length, z: sz / pts.length };
  }

  let cx = 0;
  let cz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const f = a.x * b.z - b.x * a.z;
    cx += (a.x + b.x) * f;
    cz += (a.z + b.z) * f;
  }
  const factor = 1 / (6 * signedArea);
  return { x: cx * factor, z: cz * factor };
}

function perpDistSq(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    return (p.x - a.x) * (p.x - a.x) + (p.z - a.z) * (p.z - a.z);
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq));
  const px = a.x + dx * t;
  const pz = a.z + dz * t;
  return (p.x - px) * (p.x - px) + (p.z - pz) * (p.z - pz);
}

function simplifyClosedDouglasPeucker(pts: readonly Vec2[], tol: number): Vec2[] {
  if (pts.length <= 6) return pts.slice();

  // Split closed ring into two open polylines at farthest point from pts[0]
  let splitIdx = Math.floor(pts.length / 2);
  let maxDSq = -1;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[0].x;
    const dz = pts[i].z - pts[0].z;
    const dSq = dx * dx + dz * dz;
    if (dSq > maxDSq) {
      maxDSq = dSq;
      splitIdx = i;
    }
  }

  const tolSq = tol * tol;
  const dpOpen = (slice: readonly Vec2[]): Vec2[] => {
    if (slice.length <= 2) return slice.slice();
    let bestIdx = 0;
    let bestDistSq = 0;
    const first = slice[0];
    const last = slice[slice.length - 1];
    for (let i = 1; i < slice.length - 1; i++) {
      const dSq = perpDistSq(slice[i], first, last);
      if (dSq > bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    if (bestDistSq > tolSq) {
      const left = dpOpen(slice.slice(0, bestIdx + 1));
      const right = dpOpen(slice.slice(bestIdx));
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  };

  const partA = dpOpen(pts.slice(0, splitIdx + 1));
  const partB = dpOpen([...pts.slice(splitIdx), pts[0]]);
  const merged = [...partA.slice(0, -1), ...partB.slice(0, -1)];
  return merged.length >= 6 ? merged : pts.slice();
}

function applyChaikinPass(pts: readonly Vec2[], weight = 0.25): Vec2[] {
  const out: Vec2[] = [];
  const inv = 1 - weight;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    out.push({
      x: a.x * inv + b.x * weight,
      z: a.z * inv + b.z * weight,
    });
    out.push({
      x: a.x * weight + b.x * inv,
      z: a.z * weight + b.z * inv,
    });
  }
  return out;
}

function findInteriorAnchor(vertices: readonly Vec2[]): Vec2 {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const v of vertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
  }

  let bestPoint: Vec2 = { x: 0, z: 0 };
  let bestDist = -1;
  const steps = 28;
  for (let iz = 1; iz < steps; iz++) {
    const z = minZ + ((maxZ - minZ) * iz) / steps;
    for (let ix = 1; ix < steps; ix++) {
      const x = minX + ((maxX - minX) * ix) / steps;
      if (!pointInPolygon(x, z, vertices)) continue;
      const d = closestBoundaryPoint(x, z, vertices).dist;
      if (d > bestDist) {
        bestDist = d;
        bestPoint = { x, z };
      }
    }
  }
  return bestPoint;
}

export function buildCirclePolygon(radius: number, segments = 40): ArenaPolygonData {
  const vertices: Vec2[] = [];
  for (let i = 0; i < segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    vertices.push({
      x: Math.cos(ang) * radius,
      z: Math.sin(ang) * radius,
    });
  }
  return finalizeArenaPolygon(vertices);
}

/**
 * Normalizes a raw flat [x0, z0, x1, z1, ...] ring to centroid-centered world coordinates
 * scaled to match `arenaScale`, simplified & subtly smoothed to ~24-48 clean vertices.
 */
export function buildNormalizedArenaPolygon(
  rawFlat: readonly number[],
  arenaScale: number
): ArenaPolygonData {
  if (rawFlat.length < 6) {
    return buildCirclePolygon(arenaScale, 40);
  }

  let pts: Vec2[] = [];
  for (let i = 0; i + 1 < rawFlat.length; i += 2) {
    pts.push({ x: rawFlat[i], z: rawFlat[i + 1] });
  }

  // Ensure consistent positive signed area (outward normal = (dz, -dx))
  if (computeSignedArea(pts) < 0) {
    pts.reverse();
  }

  // Gentle aspect ratio guard so ultra-thin countries (e.g., Chile) remain fluidly playable
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const maxAspect = 2.35;
  if (spanX / spanZ > maxAspect) {
    const zBoost = spanX / spanZ / maxAspect;
    pts = pts.map((p) => ({ x: p.x, z: p.z * zBoost }));
  } else if (spanZ / spanX > maxAspect) {
    const xBoost = spanZ / spanX / maxAspect;
    pts = pts.map((p) => ({ x: p.x * xBoost, z: p.z }));
  }

  // Step 1: Simplify raw coastline to ~14-24 structural control vertices
  // so 2-3 closed Chaikin corner-cutting passes produce smooth curves while keeping identity.
  const diag = Math.hypot(spanX, spanZ);
  let tol = diag * 0.022;
  let simplified = simplifyClosedDouglasPeucker(pts, tol);
  for (let iter = 0; iter < 8 && simplified.length > 22; iter++) {
    tol *= 1.28;
    simplified = simplifyClosedDouglasPeucker(pts, tol);
  }
  for (let iter = 0; iter < 6 && simplified.length < 13 && pts.length >= 13; iter++) {
    tol *= 0.65;
    simplified = simplifyClosedDouglasPeucker(pts, tol);
  }

  // Step 2: Multi-pass closed Chaikin corner-cutting (never simplify back to sharp corners afterward)
  const passes = simplified.length <= 18 ? 3 : 2;
  let smoothed = simplified;
  for (let p = 0; p < passes; p++) {
    smoothed = applyChaikinPass(smoothed, 0.25);
  }

  if (computeSignedArea(smoothed) < 0) {
    smoothed.reverse();
  }

  // Center on centroid and scale so polygon surface area matches pi * arenaScale^2
  const centroid = computePolygonCentroid(smoothed);
  const area = Math.max(1, Math.abs(computeSignedArea(smoothed)));
  const scale = arenaScale * Math.sqrt(Math.PI / area);

  const normalized: Vec2[] = smoothed.map((p) => ({
    x: (p.x - centroid.x) * scale,
    z: (p.z - centroid.z) * scale,
  }));

  return finalizeArenaPolygon(normalized);
}

function finalizeArenaPolygon(vertices: readonly Vec2[]): ArenaPolygonData {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxRadius = 0;

  for (const v of vertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
    const r = Math.hypot(v.x, v.z);
    if (r > maxRadius) maxRadius = r;
  }

  const maxCoord = Math.max(
    Math.abs(minX),
    Math.abs(maxX),
    Math.abs(minZ),
    Math.abs(maxZ)
  );
  const gridHalfExtent = Math.ceil(maxCoord * 1.05);
  const interiorAnchor = findInteriorAnchor(vertices);

  return {
    vertices,
    minX,
    maxX,
    minZ,
    maxZ,
    maxRadius,
    gridHalfExtent,
    interiorAnchor,
  };
}

/**
 * Fast ray-casting 2D point-in-polygon check in (x, z) coordinates.
 */
export function pointInPolygon(x: number, z: number, vertices: readonly Vec2[]): boolean {
  let inside = false;
  const n = vertices.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = vertices[i].x;
    const zi = vertices[i].z;
    const xj = vertices[j].x;
    const zj = vertices[j].z;

    const intersects =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function isPointInPolygon(pt: Vec2, polygon: ArenaPolygonData): boolean {
  return pointInPolygon(pt.x, pt.z, polygon.vertices);
}

/**
 * Finds the closest point on the polygon perimeter and its outward normal.
 */
export function closestBoundaryPoint(
  x: number,
  z: number,
  vertices: readonly Vec2[]
): ClosestBoundaryResult {
  let bestDistSq = Infinity;
  let bestCx = 0;
  let bestCz = 0;
  let bestOutX = 1;
  let bestOutZ = 0;

  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-8) continue;

    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq));
    const cx = a.x + dx * t;
    const cz = a.z + dz * t;
    const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestCx = cx;
      bestCz = cz;
      const len = Math.sqrt(lenSq);
      bestOutX = dz / len;
      bestOutZ = -dx / len;
    }
  }

  return {
    cx: bestCx,
    cz: bestCz,
    dist: Math.sqrt(bestDistSq),
    outX: bestOutX,
    outZ: bestOutZ,
  };
}

/**
 * Signed distance to polygon boundary (< 0 inside, > 0 outside).
 */
export function signedDistanceToPolygon(
  x: number,
  z: number,
  vertices: readonly Vec2[]
): number {
  const closest = closestBoundaryPoint(x, z, vertices);
  return pointInPolygon(x, z, vertices) ? -closest.dist : closest.dist;
}

/**
 * Clamps an actor smoothly inside the polygon with `wallMargin` clearance and computes
 * a fluid wall-slide heading along the border normal when pressing into a coastline edge.
 */
export function clampAndSlidePolygon(
  nx: number,
  nz: number,
  vx: number,
  vz: number,
  angle: number,
  prevAngle: number,
  targetAngle: number | null,
  polygon: ArenaPolygonData,
  wallMargin: number
): { x: number; z: number; angle: number } {
  const verts = polygon.vertices;
  const inside = pointInPolygon(nx, nz, verts);
  const closest = closestBoundaryPoint(nx, nz, verts);

  if (inside && closest.dist >= wallMargin) {
    return { x: nx, z: nz, angle };
  }

  // Determine smooth outward normal (using vector to/from closest point on convex corners)
  let outX = closest.outX;
  let outZ = closest.outZ;
  if (closest.dist > 1e-4) {
    if (inside) {
      outX = (closest.cx - nx) / closest.dist;
      outZ = (closest.cz - nz) / closest.dist;
    } else {
      outX = (nx - closest.cx) / closest.dist;
      outZ = (nz - closest.cz) / closest.dist;
    }
  }

  let clampedX = closest.cx - outX * wallMargin;
  let clampedZ = closest.cz - outZ * wallMargin;

  // Fallback guard for sharp peninsula tips / acute corners
  if (!pointInPolygon(clampedX, clampedZ, verts)) {
    const edgeInX = closest.cx - closest.outX * wallMargin;
    const edgeInZ = closest.cz - closest.outZ * wallMargin;
    if (pointInPolygon(edgeInX, edgeInZ, verts)) {
      clampedX = edgeInX;
      clampedZ = edgeInZ;
    } else {
      const anchor = polygon.interiorAnchor;
      const toAnchorX = anchor.x - closest.cx;
      const toAnchorZ = anchor.z - closest.cz;
      const toLen = Math.hypot(toAnchorX, toAnchorZ) || 1;
      let resolved = false;
      for (const distMult of [1, 2, 4, 8]) {
        const step = Math.min(toLen, wallMargin * distMult);
        const tx = closest.cx + (toAnchorX / toLen) * step;
        const tz = closest.cz + (toAnchorZ / toLen) * step;
        if (pointInPolygon(tx, tz, verts)) {
          clampedX = tx;
          clampedZ = tz;
          resolved = true;
          break;
        }
      }
      if (!resolved) {
        clampedX = anchor.x;
        clampedZ = anchor.z;
      }
    }
  }

  let nextAngle = angle;
  const vn = vx * outX + vz * outZ;
  if (vn > 0) {
    const tvx = vx - vn * outX;
    const tvz = vz - vn * outZ;
    const tLenSq = tvx * tvx + tvz * tvz;
    const targetIntoWall =
      targetAngle !== null &&
      Math.cos(targetAngle) * outX + Math.sin(targetAngle) * outZ > 0.7;

    if (tLenSq > 0.05 && !targetIntoWall) {
      nextAngle = Math.atan2(tvz, tvx);
    } else {
      const ccwX = -outZ;
      const ccwZ = outX;
      const refAngle = targetIntoWall ? prevAngle : (targetAngle ?? angle);
      const dot = Math.cos(refAngle) * ccwX + Math.sin(refAngle) * ccwZ;
      const sign = dot >= 0 ? 1 : -1;
      nextAngle = Math.atan2(ccwZ * sign, ccwX * sign);
    }
  }

  return { x: clampedX, z: clampedZ, angle: nextAngle };
}

interface InteriorCandidate {
  x: number;
  z: number;
  distToBorder: number;
}

function collectInteriorCandidates(
  polygon: ArenaPolygonData,
  gridSteps = 26
): InteriorCandidate[] {
  const { vertices, minX, maxX, minZ, maxZ } = polygon;
  const candidates: InteriorCandidate[] = [];

  for (let iz = 1; iz < gridSteps; iz++) {
    const z = minZ + ((maxZ - minZ) * iz) / gridSteps;
    for (let ix = 1; ix < gridSteps; ix++) {
      const x = minX + ((maxX - minX) * ix) / gridSteps;
      if (!pointInPolygon(x, z, vertices)) continue;
      const distToBorder = closestBoundaryPoint(x, z, vertices).dist;
      candidates.push({ x, z, distToBorder });
    }
  }

  if (candidates.length === 0) {
    const anchor = polygon.interiorAnchor;
    candidates.push({
      x: anchor.x,
      z: anchor.z,
      distToBorder: closestBoundaryPoint(anchor.x, anchor.z, vertices).dist,
    });
  }

  candidates.sort((a, b) => b.distToBorder - a.distToBorder);
  return candidates;
}

/**
 * Computes `count` safe interior spawn positions inside `polygon`:
 * - Samples an adaptive interior grid inside the polygon bounding box
 * - Rejects points within `patchRadius + 1.0` of the border (falling back to deepest point if narrow)
 * - Places index 0 (the player) at the deepest interior point, and distributes remaining spawns
 *   at well-spaced interior positions respecting `minSpacing`.
 */
export function findSafeSpawnPoints(
  polygon: ArenaPolygonData,
  count: number,
  patchRadius: number,
  minSpacing: number
): Vec2[] {
  if (count <= 0) return [];

  const allInterior = collectInteriorCandidates(polygon, 28);
  const requiredClearance = patchRadius + 1.0;
  let safePool = allInterior.filter((c) => c.distToBorder >= requiredClearance);
  if (safePool.length === 0) {
    // Narrow country fallback: keep the deepest interior candidates available
    safePool = allInterior.slice(0, Math.max(1, Math.min(allInterior.length, count * 2)));
  }

  const picked: Vec2[] = [];
  const usedIndices = new Set<number>();

  // Index 0 (Player): deepest interior point
  picked.push({ x: safePool[0].x, z: safePool[0].z });
  usedIndices.add(0);

  // Remaining indices (Bots): farthest-point sampling preferring >= minSpacing
  const minSpacingSq = minSpacing * minSpacing;
  while (picked.length < count) {
    let bestIdx = -1;
    let bestScore = -1;

    for (let i = 0; i < safePool.length; i++) {
      if (usedIndices.has(i)) continue;
      const cand = safePool[i];
      let minDistSq = Infinity;
      for (const p of picked) {
        const dx = cand.x - p.x;
        const dz = cand.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) minDistSq = dSq;
      }

      // Strongly prefer candidates that clear minSpacing and also have solid border clearance
      const spacingBonus = minDistSq >= minSpacingSq ? 10000 : 0;
      const score = spacingBonus + Math.sqrt(minDistSq) + cand.distToBorder * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      usedIndices.add(bestIdx);
      picked.push({ x: safePool[bestIdx].x, z: safePool[bestIdx].z });
      continue;
    }

    // If safePool has fewer points than bots, fall back to well-spaced points from allInterior
    let fallbackCand = safePool[0];
    let fallbackDistSq = -1;
    for (const cand of allInterior) {
      let minDistSq = Infinity;
      for (const p of picked) {
        const dx = cand.x - p.x;
        const dz = cand.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) minDistSq = dSq;
      }
      if (minDistSq > fallbackDistSq) {
        fallbackDistSq = minDistSq;
        fallbackCand = cand;
      }
    }
    picked.push({ x: fallbackCand.x, z: fallbackCand.z });
  }

  return picked;
}

/**
 * Picks a single safe interior spawn point avoiding active entities (used for mid-game bot respawns).
 */
export function findBestRespawnPoint(
  polygon: ArenaPolygonData,
  patchRadius: number,
  avoidPositions: readonly Vec2[]
): Vec2 {
  const allInterior = collectInteriorCandidates(polygon, 22);
  const requiredClearance = patchRadius + 1.0;
  let safePool = allInterior.filter((c) => c.distToBorder >= requiredClearance);
  if (safePool.length === 0) {
    safePool = allInterior.slice(0, 1);
  }

  let best = safePool[0];
  let bestScore = -1;
  // Evaluate top safe candidates (shuffled slightly via random tie-break for variety)
  const limit = Math.min(safePool.length, 160);
  for (let i = 0; i < limit; i++) {
    const cand = safePool[i];
    let minDist = 9999;
    for (const other of avoidPositions) {
      const d = Math.hypot(other.x - cand.x, other.z - cand.z);
      if (d < minDist) minDist = d;
    }
    const score = minDist + Math.min(cand.distToBorder, patchRadius * 2.5) * 0.2 + Math.random() * 4;
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  return { x: best.x, z: best.z };
}

/**
 * Samples a point safely inside the polygon with at least `minWallDist` clearance.
 */
export function sampleSafePointInPolygon(
  polygon: ArenaPolygonData,
  minWallDist: number,
  maxAttempts = 48
): Vec2 {
  const { vertices, minX, maxX, minZ, maxZ, interiorAnchor } = polygon;
  const safeMinX = minX + minWallDist;
  const safeMaxX = maxX - minWallDist;
  const safeMinZ = minZ + minWallDist;
  const safeMaxZ = maxZ - minWallDist;

  if (safeMaxX > safeMinX && safeMaxZ > safeMinZ) {
    for (let i = 0; i < maxAttempts; i++) {
      const x = safeMinX + Math.random() * (safeMaxX - safeMinX);
      const z = safeMinZ + Math.random() * (safeMaxZ - safeMinZ);
      if (
        pointInPolygon(x, z, vertices) &&
        closestBoundaryPoint(x, z, vertices).dist >= minWallDist
      ) {
        return { x, z };
      }
    }
  }

  // Fallback: smaller margin if country is narrow
  const relaxedMargin = Math.max(4, minWallDist * 0.45);
  for (let i = 0; i < 24; i++) {
    const x = minX + Math.random() * (maxX - minX);
    const z = minZ + Math.random() * (maxZ - minZ);
    if (
      pointInPolygon(x, z, vertices) &&
      closestBoundaryPoint(x, z, vertices).dist >= relaxedMargin
    ) {
      return { x, z };
    }
  }

  return interiorAnchor;
}

/**
 * Fast scanline rasterizer populating `outMask` (`1` inside polygon, `0` outside).
 */
export function rasterizePolygonMask(
  polygon: ArenaPolygonData,
  gridRes: number,
  outMask: Uint8Array
): number {
  outMask.fill(0);
  const verts = polygon.vertices;
  const n = verts.length;
  const halfExtent = polygon.gridHalfExtent;
  const intersections: number[] = [];
  let playableCount = 0;

  for (let py = 0; py < gridRes; py++) {
    const wz = (py / (gridRes - 1)) * (halfExtent * 2) - halfExtent;
    intersections.length = 0;

    for (let i = 0, j = n - 1; i < n; j = i++) {
      const zi = verts[i].z;
      const zj = verts[j].z;
      if ((zi <= wz && zj > wz) || (zj <= wz && zi > wz)) {
        const xi = verts[i].x;
        const xj = verts[j].x;
        const wx = xi + ((wz - zi) / (zj - zi)) * (xj - xi);
        intersections.push(wx);
      }
    }

    if (intersections.length < 2) continue;
    intersections.sort((a, b) => a - b);

    const rowOffset = py * gridRes;
    for (let k = 0; k + 1 < intersections.length; k += 2) {
      const xStart = intersections[k];
      const xEnd = intersections[k + 1];
      const px0 = Math.max(
        0,
        Math.ceil(((xStart + halfExtent) / (halfExtent * 2)) * (gridRes - 1))
      );
      const px1 = Math.min(
        gridRes - 1,
        Math.floor(((xEnd + halfExtent) / (halfExtent * 2)) * (gridRes - 1))
      );
      for (let px = px0; px <= px1; px++) {
        outMask[rowOffset + px] = 1;
        playableCount++;
      }
    }
  }

  return playableCount;
}
