import React, { useEffect, useRef } from 'react';
import { paintMinimapBaseCanvas, type BiomeId } from '../game/biomes';
import { GRID_RES, type PaperEngine } from '../game/PaperEngine';

interface MinimapProps {
  engineRef: React.MutableRefObject<PaperEngine>;
}

const MAP_SIZE = 128;
const MAP_PAD = 2;
const MAP_INNER = MAP_SIZE - MAP_PAD * 2;
const MINIMAP_GRID_RES = 192; // Unblurred integer ownerId grid downsampled cleanly per territory version

function worldToMinimapCoord(worldCoord: number, arenaRadius: number): number {
  return ((worldCoord + arenaRadius) / (arenaRadius * 2)) * MAP_INNER + MAP_PAD;
}

function drawMinimapCrown(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  accentColor: string,
  isPlayer: boolean
): void {
  const hw = 5.2 * scale;
  const hh = 3.8 * scale;

  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-hw, hh);
  ctx.lineTo(-hw * 1.08, -hh * 0.68);
  ctx.lineTo(-hw * 0.44, -hh * 0.05);
  ctx.lineTo(0, -hh * 1.05);
  ctx.lineTo(hw * 0.44, -hh * 0.05);
  ctx.lineTo(hw * 1.08, -hh * 0.68);
  ctx.lineTo(hw, hh);
  ctx.closePath();

  // Dark contrast outline + optional white outer halo for human player leader
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = isPlayer ? 2.1 : 2.3;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.fill();

  // Crisp jewel dot in leader's territory color
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(0, hh * 0.35, 1.35 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function brightenHexForTrail(r: number, g: number, b: number): string {
  const br = Math.min(255, Math.round(r + (255 - r) * 0.36));
  const bg = Math.min(255, Math.round(g + (255 - g) * 0.36));
  const bb = Math.min(255, Math.round(b + (255 - b) * 0.36));
  return `rgb(${br}, ${bg}, ${bb})`;
}

export const Minimap: React.FC<MinimapProps> = ({ engineRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Offscreen unblurred ownerId bitmap (redrawn only on engine.territoryVersion change)
    const terrCanvas = document.createElement('canvas');
    terrCanvas.width = MINIMAP_GRID_RES;
    terrCanvas.height = MINIMAP_GRID_RES;
    const terrCtx = terrCanvas.getContext('2d')!;
    const terrImgData = terrCtx.createImageData(MINIMAP_GRID_RES, MINIMAP_GRID_RES);

    const ownerR = new Uint8Array(40);
    const ownerG = new Uint8Array(40);
    const ownerB = new Uint8Array(40);
    const borderR = new Uint8Array(40);
    const borderG = new Uint8Array(40);
    const borderB = new Uint8Array(40);
    const trailStrokeStyles: string[] = new Array(40).fill('#ffffff');

    // Cached 256x256 pre-rendered biome background canvases (built once per biomeId)
    const biomeBaseCache = new Map<BiomeId, HTMLCanvasElement>();
    const getBiomeBaseCanvas = (biomeId: BiomeId): HTMLCanvasElement => {
      let cached = biomeBaseCache.get(biomeId);
      if (!cached) {
        cached = document.createElement('canvas');
        paintMinimapBaseCanvas(cached, biomeId);
        biomeBaseCache.set(biomeId, cached);
      }
      return cached;
    };

    let lastTerritoryVersion = -1;
    let rafId = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (now - lastDraw < 33) return; // Smooth ~30 Hz real-time trail updates with negligible overhead
      lastDraw = now;

      const engine = engineRef.current;
      const r = MAP_SIZE / 2;
      const arenaR = engine.arenaRadius;

      // Dirty-flag integer ownerId fill (zero blur or RGB bleeding)
      if (lastTerritoryVersion !== engine.territoryVersion) {
        lastTerritoryVersion = engine.territoryVersion;
        ownerR.fill(0);
        ownerG.fill(0);
        ownerB.fill(0);
        for (const p of engine.players) {
          if (p.id <= 0 || p.id >= 40) continue;
          const [cr, cg, cb] = hexToRgbTuple(p.skin.base);
          ownerR[p.id] = cr;
          ownerG[p.id] = cg;
          ownerB[p.id] = cb;
          borderR[p.id] = Math.round(cr * 0.46);
          borderG[p.id] = Math.round(cg * 0.46);
          borderB[p.id] = Math.round(cb * 0.46);
          trailStrokeStyles[p.id] = brightenHexForTrail(cr, cg, cb);
        }

        const out = terrImgData.data;
        const grid = engine.ownerGrid;
        const step = GRID_RES / MINIMAP_GRID_RES;
        for (let my = 0; my < MINIMAP_GRID_RES; my++) {
          const sy = Math.min(GRID_RES - 1, Math.floor((my + 0.5) * step));
          const syPrev = Math.max(0, Math.floor((my - 0.5) * step));
          const syNext = Math.min(GRID_RES - 1, Math.floor((my + 1.5) * step));
          const gridRow = sy * GRID_RES;
          const gridRowPrev = syPrev * GRID_RES;
          const gridRowNext = syNext * GRID_RES;
          const outRow = my * MINIMAP_GRID_RES;

          for (let mx = 0; mx < MINIMAP_GRID_RES; mx++) {
            const sx = Math.min(GRID_RES - 1, Math.floor((mx + 0.5) * step));
            const sxPrev = Math.max(0, Math.floor((mx - 0.5) * step));
            const sxNext = Math.min(GRID_RES - 1, Math.floor((mx + 1.5) * step));
            const oid = grid[gridRow + sx];
            const dst = (outRow + mx) * 4;

            if (oid > 0 && oid < 40) {
              const isSeam =
                oid !== grid[gridRow + sxNext] ||
                oid !== grid[gridRow + sxPrev] ||
                oid !== grid[gridRowNext + sx] ||
                oid !== grid[gridRowPrev + sx];
              out[dst] = isSeam ? borderR[oid] : ownerR[oid];
              out[dst + 1] = isSeam ? borderG[oid] : ownerG[oid];
              out[dst + 2] = isSeam ? borderB[oid] : ownerB[oid];
              out[dst + 3] = 255;
            } else {
              out[dst] = 0;
              out[dst + 1] = 0;
              out[dst + 2] = 0;
              out[dst + 3] = 0;
            }
          }
        }
        terrCtx.putImageData(terrImgData, 0, 0);
      }

      ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);

      // Circular clip
      ctx.save();
      ctx.beginPath();
      ctx.arc(r, r, r - MAP_PAD, 0, Math.PI * 2);
      ctx.clip();

      // 1. Pre-cached active biome base canvas + crisp unblurred territory fills
      const baseBiomeCanvas = getBiomeBaseCanvas(engine.currentLevel.biomeId);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(baseBiomeCanvas, 0, 0, MAP_SIZE, MAP_SIZE);

      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 0.96;
      ctx.drawImage(terrCanvas, MAP_PAD, MAP_PAD, MAP_INNER, MAP_INNER);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = true;

      // 2. Live unclosed character trails with dark contrasting halo for bright biomes
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++) {
        const wantPlayer = pass === 1;
        for (let idx = 0; idx < engine.players.length; idx++) {
          const p = engine.players[idx];
          if (!p.alive || p.isBot === wantPlayer) continue;
          const pts = p.trailPoints;
          if (pts.length < 2) continue;

          const strokeCol = p.id < 40 ? trailStrokeStyles[p.id] : p.skin.trail;
          const ptStep = pts.length > 96 ? 2 : 1;

          ctx.beginPath();
          ctx.moveTo(
            worldToMinimapCoord(pts[0].x, arenaR),
            worldToMinimapCoord(pts[0].z, arenaR)
          );
          for (let i = ptStep; i < pts.length; i += ptStep) {
            ctx.lineTo(
              worldToMinimapCoord(pts[i].x, arenaR),
              worldToMinimapCoord(pts[i].z, arenaR)
            );
          }
          ctx.lineTo(
            worldToMinimapCoord(p.x, arenaR),
            worldToMinimapCoord(p.z, arenaR)
          );

          // Dark contrast halo beneath bright trails (keeps yellow/cyan legible on sand/snow)
          ctx.globalAlpha = 0.72;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.lineWidth = p.isBot ? 3.0 : 3.7;
          ctx.stroke();

          ctx.globalAlpha = p.isBot ? 0.94 : 1.0;
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = p.isBot ? 1.55 : 2.15;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Tie-stable #1 territory leader ID shared with 3D crown & leaderboard
      const leaderId = engine.getLeaderId();

      // 3. Draw non-leader bot dots first, deferring leader's crown marker to top
      let leaderBotX = 0;
      let leaderBotY = 0;
      let leaderBotColor = '#fbbf24';
      let hasLeaderBot = false;

      for (const p of engine.players) {
        if (!p.alive || !p.isBot) continue;
        const mx = worldToMinimapCoord(p.x, arenaR);
        const my = worldToMinimapCoord(p.z, arenaR);

        if (p.id === leaderId) {
          leaderBotX = mx;
          leaderBotY = my;
          leaderBotColor = p.skin.base;
          hasLeaderBot = true;
          continue;
        }

        ctx.fillStyle = p.skin.base;
        ctx.beginPath();
        ctx.arc(mx, my, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      if (hasLeaderBot) {
        drawMinimapCrown(ctx, leaderBotX, leaderBotY, 0.92, leaderBotColor, false);
      }

      // Draw human player on top (crisp crown icon instead of dot when #1 leader)
      const player = engine.getPlayer();
      if (player && player.alive) {
        const px = worldToMinimapCoord(player.x, arenaR);
        const py = worldToMinimapCoord(player.z, arenaR);

        // High-contrast heading pointer (dark outline + white core)
        const hx = px + Math.cos(player.angle) * 7.2;
        const hy = py + Math.sin(player.angle) * 7.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(hx, hy);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.4;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        if (player.id === leaderId) {
          drawMinimapCrown(ctx, px, py, 1.05, player.skin.base, true);
        } else {
          ctx.fillStyle = player.skin.base;
          ctx.beginPath();
          ctx.arc(px, py, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      ctx.restore();

      // Layered circular rim border matching active biome's arena wall & glowing border
      const theme = engine.currentLevel.theme;
      ctx.strokeStyle = theme.rimColor;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(r, r, r - MAP_PAD, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = theme.borderColor;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(r, r, r - MAP_PAD, 0, Math.PI * 2);
      ctx.stroke();
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      biomeBaseCache.clear();
    };
  }, [engineRef]);

  return (
    <div className="hud-glass rounded-full overflow-hidden shadow-[0_10px_28px_rgba(2,6,23,0.45)]">
      <canvas
        ref={canvasRef}
        width={MAP_SIZE}
        height={MAP_SIZE}
        className="w-24 h-24 sm:w-32 sm:h-32 block"
      />
    </div>
  );
};
