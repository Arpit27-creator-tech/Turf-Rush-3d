export type BiomeId = 'grass' | 'desert' | 'ice' | 'volcanic' | 'cyber';

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  badgeColor: string;
  floorBaseColor: string;
  rimColor: string;
  cliffColor: string;
  borderColor: string;
  backgroundColor: string;
  fogColor: string;
  directionalLightTint: string;
  ambientLightTint: string;
  particleAccent: string;
  isDark: boolean;
}

export const BIOMES: readonly BiomeConfig[] = [
  {
    id: 'grass',
    name: 'Meadows',
    badgeColor: '#22c55e',
    floorBaseColor: '#4bbd46',
    rimColor: '#15803d',
    cliffColor: '#6b4f35',
    borderColor: '#4ade80',
    backgroundColor: '#a7e8d8',
    fogColor: '#a7e8d8',
    directionalLightTint: '#fffdf2',
    ambientLightTint: '#e6ffec',
    particleAccent: '#4ade80',
    isDark: false,
  },
  {
    id: 'desert',
    name: 'Sunlit Desert',
    badgeColor: '#d97706',
    floorBaseColor: '#f59e0b',
    rimColor: '#c28340',
    cliffColor: '#9a5b25',
    borderColor: '#fbbf24',
    backgroundColor: '#f8d59a',
    fogColor: '#f8d59a',
    directionalLightTint: '#ffe8bd',
    ambientLightTint: '#fbd38d',
    particleAccent: '#fbbf24',
    isDark: false,
  },
  {
    id: 'ice',
    name: 'Frost',
    badgeColor: '#0284c7',
    floorBaseColor: '#9adbf9',
    rimColor: '#0369a1',
    cliffColor: '#164e63',
    borderColor: '#38bdf8',
    backgroundColor: '#a6d8f7',
    fogColor: '#a6d8f7',
    directionalLightTint: '#f8fcff',
    ambientLightTint: '#bfdbfe',
    particleAccent: '#7dd3fc',
    isDark: false,
  },
  {
    id: 'volcanic',
    name: 'Volcanic Basalt',
    badgeColor: '#ea580c',
    floorBaseColor: '#252129',
    rimColor: '#9a3412',
    cliffColor: '#1c1917',
    borderColor: '#f97316',
    backgroundColor: '#17131c',
    fogColor: '#17131c',
    directionalLightTint: '#ffedd5',
    ambientLightTint: '#fca5a5',
    particleAccent: '#fb923c',
    isDark: true,
  },
  {
    id: 'cyber',
    name: 'Cyber Grid',
    badgeColor: '#06b6d4',
    floorBaseColor: '#10182b',
    rimColor: '#0e7490',
    cliffColor: '#0b1120',
    borderColor: '#22d3ee',
    backgroundColor: '#090e1c',
    fogColor: '#090e1c',
    directionalLightTint: '#e0f2fe',
    ambientLightTint: '#93c5fd',
    particleAccent: '#22d3ee',
    isDark: true,
  },
];

export function getBiomeById(id: BiomeId): BiomeConfig {
  return BIOMES.find((b) => b.id === id) ?? BIOMES[0];
}

function createBiomePrng(seed: number): () => number {
  let s = (seed | 0) + 0x9e3779b9;
  return () => {
    s = Math.imul(s ^ (s >>> 15), s | 1);
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically paints a seamless 512x512 tileable floor pattern for the given biome.
 */
export function paintBiomeFloorCanvas(canvas: HTMLCanvasElement, biomeId: BiomeId): void {
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const biome = getBiomeById(biomeId);

  ctx.fillStyle = biome.floorBaseColor;
  ctx.fillRect(0, 0, size, size);

  const seedMap: Record<BiomeId, number> = {
    grass: 101,
    desert: 202,
    ice: 303,
    volcanic: 404,
    cyber: 505,
  };
  const rand = createBiomePrng(seedMap[biomeId]);

  // Draw helper that wraps shapes across tile boundaries so RepeatWrapping stays 100% seamless.
  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (let oy = -size; oy <= size; oy += size) {
      for (let ox = -size; ox <= size; ox += size) {
        fn(ox, oy);
      }
    }
  };

  if (biomeId === 'grass') {
    // Seamless multi-frequency sunlit turf shading + rich grass tufts
    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;
    const inv = (Math.PI * 2) / size;
    for (let y = 0; y < size; y++) {
      const sy1 = Math.sin(y * inv * 2);
      const cy2 = Math.cos(y * inv * 5 + 1.1);
      const sy3 = Math.sin(y * inv * 9 + 2.4);
      for (let x = 0; x < size; x++) {
        const wave =
          Math.sin(x * inv * 2 + 0.5) * sy1 * 0.48 +
          Math.cos(x * inv * 5 + sy1) * cy2 * 0.34 +
          Math.sin(x * inv * 9 + 1.7) * sy3 * 0.18;
        const micro = (rand() - 0.5) * 14;
        const delta = wave * 15 + micro;
        const idx = (y * size + x) * 4;
        data[idx] = Math.max(0, Math.min(255, data[idx] + delta * 0.82));
        data[idx + 1] = Math.max(0, Math.min(255, data[idx + 1] + delta * 1.18));
        data[idx + 2] = Math.max(0, Math.min(255, data[idx + 2] + delta * 0.38));
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Dense 3-blade grass tufts with sunlit lime highlights & deep mossy shadows
    for (let i = 0; i < 950; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const isHighlight = rand() > 0.46;
      ctx.strokeStyle = isHighlight
        ? 'rgba(190, 242, 100, 0.36)'
        : 'rgba(30, 68, 22, 0.32)';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      const blades = 3;
      const spread = 3.6 + rand() * 2.5;
      const baseH = 5.0 + rand() * 6.5;
      drawWrapped((ox, oy) => {
        if (x + ox < -12 || x + ox > size + 12 || y + oy < -12 || y + oy > size + 12) return;
        for (let b = 0; b < blades; b++) {
          const offset = (b - 1) * (spread * 0.55);
          const lean = offset * 1.45 + (rand() - 0.5) * 1.8;
          const bh = baseH * (b === 1 ? 1.12 : 0.82);
          ctx.beginPath();
          ctx.moveTo(x + ox + offset * 0.35, y + oy);
          ctx.lineTo(x + ox + lean, y + oy - bh);
          ctx.stroke();
        }
      });
    }
    return;
  }

  if (biomeId === 'desert') {
    // Organic wind-swept sand dunes (#b45309 troughs -> #f59e0b midtones -> #fde68a crests)
    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;
    const inv = (Math.PI * 2) / size;

    for (let y = 0; y < size; y++) {
      const wy = y * inv;
      for (let x = 0; x < size; x++) {
        const wx = x * inv;
        const warp = Math.sin(wx * 2 - wy * 3) * 0.65 + Math.cos(wy * 2 + 0.5) * 0.35;
        const phase = wx * 2 + wy * 1 + warp;
        const ridge =
          0.5 +
          0.32 * Math.sin(phase) +
          0.16 * Math.sin(phase * 3 + Math.cos(wx * 2) * 0.85) +
          0.08 * Math.sin((wx * 5 + wy * 4) * 1.0);
        const grain = (rand() - 0.5) * 0.08;
        const t = Math.max(0, Math.min(1, ridge + grain));

        // #b45309 (180, 83, 9) -> #f59e0b (245, 158, 11) -> #fde68a (253, 230, 138)
        let r: number;
        let g: number;
        let b: number;
        if (t < 0.38) {
          const u = t / 0.38;
          r = 180 + (245 - 180) * u;
          g = 83 + (158 - 83) * u;
          b = 9 + (11 - 9) * u;
        } else {
          const u = (t - 0.38) / 0.62;
          r = 245 + (253 - 245) * u;
          g = 158 + (230 - 158) * u;
          b = 11 + (138 - 11) * u;
        }

        const idx = (y * size + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle sunlit silica glints & darker warm mineral flecks
    for (let i = 0; i < 480; i++) {
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(254, 243, 199, 0.36)' : 'rgba(146, 64, 14, 0.2)';
      ctx.fillRect(rand() * size, rand() * size, 1.6, 1.6);
    }
    return;
  }

  if (biomeId === 'ice') {
    // Rich glacial blue-to-snow color palette (#7dd3fc -> #bae6fd -> #f0f9ff) across wind-swept drifts
    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;
    const inv = (Math.PI * 2) / size;

    // Color stops: #7dd3fc (125, 211, 252) -> #bae6fd (186, 230, 253) -> #f0f9ff (240, 249, 255)
    for (let y = 0; y < size; y++) {
      const windY = y * inv;
      for (let x = 0; x < size; x++) {
        const windX = x * inv;
        const drift =
          0.5 +
          0.28 * Math.sin(windX * 2 + Math.sin(windY * 2) * 0.9) +
          0.14 * Math.cos(windX * 5 - windY * 3 + 0.7) +
          0.08 * Math.sin((windX + windY) * 8);
        const micro = (rand() - 0.5) * 0.04;
        const t = Math.max(0, Math.min(1, drift + micro));

        let r: number;
        let g: number;
        let b: number;
        if (t < 0.55) {
          const u = t / 0.55;
          r = 125 + (186 - 125) * u;
          g = 211 + (230 - 211) * u;
          b = 252 + (253 - 252) * u;
        } else {
          const u = (t - 0.55) / 0.45;
          r = 186 + (240 - 186) * u;
          g = 230 + (249 - 230) * u;
          b = 253 + (255 - 253) * u;
        }

        const idx = (y * size + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle wind-swept snow streaks wrapped seamlessly across tile edges
    ctx.lineCap = 'round';
    for (let i = 0; i < 42; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const len = 42 + rand() * 58;
      const ang = -0.28 + (rand() - 0.5) * 0.14;
      const ex = sx + Math.cos(ang) * len;
      const ey = sy + Math.sin(ang) * len;
      ctx.strokeStyle =
        rand() > 0.4 ? 'rgba(240, 249, 255, 0.46)' : 'rgba(125, 211, 252, 0.28)';
      ctx.lineWidth = 2.5 + rand() * 3.5;
      drawWrapped((ox, oy) => {
        if (
          Math.max(sx, ex) + ox < -10 ||
          Math.min(sx, ex) + ox > size + 10 ||
          Math.max(sy, ey) + oy < -10 ||
          Math.min(sy, ey) + oy > size + 10
        ) {
          return;
        }
        ctx.beginPath();
        ctx.moveTo(sx + ox, sy + oy);
        ctx.quadraticCurveTo(
          (sx + ex) * 0.5 + ox,
          (sy + ey) * 0.5 + oy - 5,
          ex + ox,
          ey + oy
        );
        ctx.stroke();
      });
    }

    // Sharp branching translucent ice cracks with bright specular highlights
    const drawBranchCrack = (
      x0: number,
      y0: number,
      angle: number,
      length: number,
      depth: number
    ) => {
      const segs = depth === 0 ? 5 : 3;
      const stepLen = length / segs;
      const pts: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }];
      let cx = x0;
      let cy = y0;
      let curAng = angle;

      for (let s = 0; s < segs; s++) {
        curAng += (rand() - 0.5) * 0.65;
        cx += Math.cos(curAng) * stepLen;
        cy += Math.sin(curAng) * stepLen;
        pts.push({ x: cx, y: cy });

        if (depth === 0 && s > 0 && s < segs && rand() > 0.35) {
          const branchSide = rand() > 0.5 ? 1 : -1;
          drawBranchCrack(cx, cy, curAng + branchSide * (0.55 + rand() * 0.5), length * 0.48, 1);
        }
      }

      drawWrapped((ox, oy) => {
        ctx.strokeStyle = depth === 0 ? 'rgba(3, 105, 161, 0.34)' : 'rgba(14, 165, 233, 0.24)';
        ctx.lineWidth = depth === 0 ? 1.8 : 1.1;
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          if (k === 0) ctx.moveTo(pts[k].x + ox, pts[k].y + oy);
          else ctx.lineTo(pts[k].x + ox, pts[k].y + oy);
        }
        ctx.stroke();

        // Crisp snow-white ice fissure rim highlight offset by 1px
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.62)';
        ctx.lineWidth = depth === 0 ? 0.9 : 0.6;
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          if (k === 0) ctx.moveTo(pts[k].x + ox + 1.1, pts[k].y + oy + 1.1);
          else ctx.lineTo(pts[k].x + ox + 1.1, pts[k].y + oy + 1.1);
        }
        ctx.stroke();
      });
    };

    for (let i = 0; i < 16; i++) {
      drawBranchCrack(rand() * size, rand() * size, rand() * Math.PI * 2, 54 + rand() * 68, 0);
    }

    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = rand() > 0.4 ? 'rgba(240, 249, 255, 0.7)' : 'rgba(125, 211, 252, 0.42)';
      ctx.fillRect(rand() * size, rand() * size, 1.8, 1.8);
    }
    return;
  }

  if (biomeId === 'volcanic') {
    // Basalt stone grain & faint glowing ember flecks
    for (let i = 0; i < 640; i++) {
      ctx.fillStyle =
        rand() > 0.15 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(249, 115, 22, 0.24)';
      const s = 1.2 + rand() * 2.8;
      ctx.fillRect(rand() * size, rand() * size, s, s);
    }
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.16)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 28; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const dx = (rand() - 0.5) * 48;
      const dy = (rand() - 0.5) * 48;
      drawWrapped((ox, oy) => {
        if (x + ox < -50 || x + ox > size + 50 || y + oy < -50 || y + oy > size + 50) return;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + dx, y + oy + dy);
        ctx.stroke();
      });
    }
    return;
  }

  // 'cyber': two-tier neon tech-grid (#1E293B / #1D4ED8 fine sub-grid + #22D3EE / #6366F1 major sector grid)
  ctx.fillStyle = '#0b1222';
  ctx.fillRect(0, 0, size, size);

  // Tier 1: Subtle fine grid (#1E293B base lines + #1D4ED8 low-opacity accents)
  const fineStep = 32;
  ctx.lineWidth = 1;
  for (let p = 0; p < size; p += fineStep) {
    ctx.strokeStyle = p % 64 === 0 ? 'rgba(29, 78, 216, 0.26)' : 'rgba(30, 41, 59, 0.72)';
    ctx.beginPath();
    ctx.moveTo(p + 0.5, 0);
    ctx.lineTo(p + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p + 0.5);
    ctx.lineTo(size, p + 0.5);
    ctx.stroke();
  }

  // Subtle recessed circuit traces within alternating sectors
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(16, 48);
  ctx.lineTo(48, 48);
  ctx.lineTo(64, 64);
  ctx.moveTo(192, 160);
  ctx.lineTo(224, 160);
  ctx.lineTo(240, 176);
  ctx.moveTo(320, 352);
  ctx.lineTo(352, 352);
  ctx.lineTo(368, 368);
  ctx.stroke();

  // Tier 2: Sharper major sector grid (128px) + cyan/indigo intersections
  const majorStep = 128;
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.34)';
  ctx.lineWidth = 2;
  for (let p = 0; p < size; p += majorStep) {
    ctx.beginPath();
    ctx.moveTo(p + 0.5, 0);
    ctx.lineTo(p + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p + 0.5);
    ctx.lineTo(size, p + 0.5);
    ctx.stroke();
  }

  // Glowing cyan + indigo intersection nodes
  for (let y = 0; y < size; y += majorStep) {
    for (let x = 0; x < size; x += majorStep) {
      for (const oy of [0, size]) {
        for (const ox of [0, size]) {
          const cx = x + ox;
          const cy = y + oy;
          if (cx > size + 12 || cy > size + 12) continue;
          ctx.fillStyle = 'rgba(99, 102, 241, 0.45)';
          ctx.fillRect(cx - 5, cy - 5, 10, 10);
          ctx.fillStyle = 'rgba(34, 211, 238, 0.78)';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

/**
 * Deterministic 512x512 seamless surface roughness/bump map matching the Frost biome's
 * snowdrifts (higher roughness) and recessed crystalline ice cracks (glossy specular glints).
 */
export function paintIceFloorSurfaceMap(canvas: HTMLCanvasElement): void {
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createBiomePrng(303);

  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const inv = (Math.PI * 2) / size;

  for (let y = 0; y < size; y++) {
    const windY = y * inv;
    for (let x = 0; x < size; x++) {
      const windX = x * inv;
      const drift =
        0.5 +
        0.28 * Math.sin(windX * 2 + Math.sin(windY * 2) * 0.9) +
        0.14 * Math.cos(windX * 5 - windY * 3 + 0.7) +
        0.08 * Math.sin((windX + windY) * 8);
      // Smooth icy patches ~85 (glossy), snowdrifts ~215 (matte snow)
      const val = Math.max(55, Math.min(235, Math.round(90 + drift * 128 + (rand() - 0.5) * 14)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (let oy = -size; oy <= size; oy += size) {
      for (let ox = -size; ox <= size; ox += size) {
        fn(ox, oy);
      }
    }
  };

  // Recessed smooth/shiny ice crack lines (low gray values => crisp bump troughs + specular glint)
  ctx.strokeStyle = 'rgba(28, 28, 28, 0.78)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    let cx = rand() * size;
    let cy = rand() * size;
    let ang = rand() * Math.PI * 2;
    const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
    const stepLen = (52 + rand() * 64) / 4;
    for (let s = 0; s < 4; s++) {
      ang += (rand() - 0.5) * 0.65;
      cx += Math.cos(ang) * stepLen;
      cy += Math.sin(ang) * stepLen;
      pts.push({ x: cx, y: cy });
    }
    drawWrapped((ox, oy) => {
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].x + ox, pts[k].y + oy);
        else ctx.lineTo(pts[k].x + ox, pts[k].y + oy);
      }
      ctx.stroke();
    });
  }
}

/**
 * Deterministic 512x512 seamless height/bump map matching the Desert biome's
 * curved wind-swept sand dune ridges and troughs for dynamic sunlight relief.
 */
export function paintDesertFloorBumpMap(canvas: HTMLCanvasElement): void {
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createBiomePrng(202);

  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const inv = (Math.PI * 2) / size;

  for (let y = 0; y < size; y++) {
    const wy = y * inv;
    for (let x = 0; x < size; x++) {
      const wx = x * inv;
      const warp = Math.sin(wx * 2 - wy * 3) * 0.65 + Math.cos(wy * 2 + 0.5) * 0.35;
      const phase = wx * 2 + wy * 1 + warp;
      const ridge =
        0.5 +
        0.32 * Math.sin(phase) +
        0.16 * Math.sin(phase * 3 + Math.cos(wx * 2) * 0.85) +
        0.08 * Math.sin((wx * 5 + wy * 4) * 1.0);
      const grain = (rand() - 0.5) * 0.08;
      const t = Math.max(0, Math.min(1, ridge + grain));
      const val = Math.max(24, Math.min(248, Math.round(35 + t * 210)));

      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Deterministic 256x256 pre-rendered minimap base texture matching the active biome's
 * ground palette & macro surface features cleanly scaled for a compact circular minimap.
 */
export function paintMinimapBaseCanvas(canvas: HTMLCanvasElement, biomeId: BiomeId): void {
  const size = 256;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const biome = getBiomeById(biomeId);
  const rand = createBiomePrng(biomeId.charCodeAt(0) * 97 + biomeId.length * 31);

  ctx.fillStyle = biome.floorBaseColor;
  ctx.fillRect(0, 0, size, size);

  if (biomeId === 'grass') {
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    const inv = (Math.PI * 2) / size;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave =
          Math.sin(x * inv * 3 + Math.cos(y * inv * 2)) * 0.5 +
          Math.cos(y * inv * 4 - x * inv * 2) * 0.35;
        const micro = (rand() - 0.5) * 8;
        const delta = wave * 11 + micro;
        const idx = (y * size + x) * 4;
        d[idx] = Math.max(0, Math.min(255, d[idx] + delta * 0.6));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + delta * 1.05));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + delta * 0.5));
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle organic lawn blades
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 220; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(187, 247, 208, 0.22)' : 'rgba(20, 83, 45, 0.2)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 4, y - 3 - rand() * 3.5);
      ctx.stroke();
    }
  } else if (biomeId === 'ice') {
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    const inv = (Math.PI * 2) / size;
    for (let y = 0; y < size; y++) {
      const wy = y * inv;
      for (let x = 0; x < size; x++) {
        const wx = x * inv;
        const drift =
          0.5 +
          0.3 * Math.sin(wx * 2.5 + Math.sin(wy * 2) * 0.9) +
          0.16 * Math.cos(wx * 4 - wy * 3);
        const t = Math.max(0, Math.min(1, drift + (rand() - 0.5) * 0.05));
        const idx = (y * size + x) * 4;
        if (t < 0.5) {
          const u = t * 2;
          d[idx] = 125 + (186 - 125) * u;
          d[idx + 1] = 211 + (230 - 211) * u;
          d[idx + 2] = 252 + (253 - 252) * u;
        } else {
          const u = (t - 0.5) * 2;
          d[idx] = 186 + (240 - 186) * u;
          d[idx + 1] = 230 + (249 - 230) * u;
          d[idx + 2] = 253 + (255 - 253) * u;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Crisp glacial ice fracture lines
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      let cx = rand() * size;
      let cy = rand() * size;
      let ang = rand() * Math.PI * 2;
      const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
      for (let s = 0; s < 4; s++) {
        ang += (rand() - 0.5) * 0.7;
        cx += Math.cos(ang) * (10 + rand() * 14);
        cy += Math.sin(ang) * (10 + rand() * 14);
        pts.push({ x: cx, y: cy });
      }
      ctx.strokeStyle = 'rgba(3, 105, 161, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].x, pts[k].y);
        else ctx.lineTo(pts[k].x, pts[k].y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(240, 249, 255, 0.72)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].x + 1, pts[k].y + 1);
        else ctx.lineTo(pts[k].x + 1, pts[k].y + 1);
      }
      ctx.stroke();
    }
  } else if (biomeId === 'desert') {
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    const inv = (Math.PI * 2) / size;
    for (let y = 0; y < size; y++) {
      const wy = y * inv;
      for (let x = 0; x < size; x++) {
        const wx = x * inv;
        const warp = Math.sin(wx * 2 - wy * 3) * 0.65 + Math.cos(wy * 2 + 0.5) * 0.35;
        const phase = wx * 2.4 + wy * 1.2 + warp;
        const ridge = 0.5 + 0.34 * Math.sin(phase) + 0.14 * Math.sin(phase * 3);
        const t = Math.max(0, Math.min(1, ridge + (rand() - 0.5) * 0.06));
        const idx = (y * size + x) * 4;
        if (t < 0.4) {
          const u = t / 0.4;
          d[idx] = 180 + (245 - 180) * u;
          d[idx + 1] = 83 + (158 - 83) * u;
          d[idx + 2] = 9 + (11 - 9) * u;
        } else {
          const u = (t - 0.4) / 0.6;
          d[idx] = 245 + (253 - 245) * u;
          d[idx + 1] = 158 + (230 - 158) * u;
          d[idx + 2] = 11 + (138 - 11) * u;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } else if (biomeId === 'volcanic') {
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle =
        rand() > 0.2 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(249, 115, 22, 0.32)';
      const s = 1.2 + rand() * 2.4;
      ctx.fillRect(rand() * size, rand() * size, s, s);
    }
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 16; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 34, y + (rand() - 0.5) * 34);
      ctx.stroke();
    }
  } else {
    // 'cyber': obsidian navy with crisp glowing radar grid lines
    const step = 32;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
    ctx.lineWidth = 1.2;
    for (let p = 0; p <= size; p += step) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
    for (let y = 0; y <= size; y += step) {
      for (let x = 0; x <= size; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Soft recessed perimeter shading toward circular arena wall
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, half * 0.58, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.85, 'rgba(15, 23, 42, 0.08)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}
