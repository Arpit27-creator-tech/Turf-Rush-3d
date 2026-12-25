import React, { useMemo } from 'react';
import type { LevelConfig } from '../game/levelGenerator';
import { LoadingTips } from './LoadingTips';

interface CountryTransitionCardProps {
  level: LevelConfig;
}

export const CountryTransitionCard: React.FC<CountryTransitionCardProps> = ({ level }) => {
  const svgData = useMemo(() => {
    const poly = level.arenaPolygon;
    const verts = poly.vertices;
    if (verts.length < 3) return null;
    const w = Math.max(10, poly.maxX - poly.minX);
    const h = Math.max(10, poly.maxZ - poly.minZ);
    const padX = w * 0.16;
    const padZ = h * 0.16;
    const viewBox = `${(poly.minX - padX).toFixed(1)} ${(poly.minZ - padZ).toFixed(1)} ${(w + padX * 2).toFixed(1)} ${(h + padZ * 2).toFixed(1)}`;
    const d =
      verts
        .map((v, idx) => `${idx === 0 ? 'M' : 'L'}${v.x.toFixed(1)},${v.z.toFixed(1)}`)
        .join('') + 'Z';
    return { viewBox, d };
  }, [level.arenaPolygon]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-slate-900/35 backdrop-blur-xs pointer-events-none">
      <div className="arcade-card rounded-3xl px-6 py-5 flex items-center gap-4 shadow-2xl max-w-sm w-full animate-kill-pop">
        {svgData && (
          <div className="w-20 h-16 rounded-2xl clay-surface flex items-center justify-center p-2 shrink-0">
            <svg viewBox={svgData.viewBox} className="w-full h-full overflow-visible" aria-hidden="true">
              <path
                d={svgData.d}
                fill={level.biome.badgeColor}
                stroke="#0F172A"
                strokeWidth="2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        )}

        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300 font-tabular">
              Lv.{level.levelNumber}
            </span>
            <span
              className="text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-black/10 text-slate-900"
              style={{ backgroundColor: level.biome.badgeColor }}
            >
              {level.biomeName}
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] truncate leading-tight">
            {level.countryFlag ? `${level.countryFlag} ` : ''}
            {level.title}
          </h2>
          <div className="text-xs font-bold text-slate-500 mt-0.5 font-tabular">
            Target: {level.targetCapturePercent}%
          </div>
        </div>
      </div>

      <div className="fixed bottom-6 inset-x-4 flex justify-center pointer-events-none pb-[env(safe-area-inset-bottom)]">
        <LoadingTips />
      </div>
    </div>
  );
};
