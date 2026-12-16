import React, { useState } from 'react';
import { Coins, Crown, Film, Home, RotateCcw, Skull } from 'lucide-react';
import type { PaperHudSnapshot } from '../game/PaperEngine';

interface DeathOverlayProps {
  stats: NonNullable<PaperHudSnapshot['finalStats']>;
  canRevive: boolean;
  bestPercent: number;
  playerColor: string;
  triggerRewardedRevive: () => Promise<boolean>;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

export const DeathOverlay: React.FC<DeathOverlayProps> = ({
  stats,
  canRevive,
  bestPercent,
  playerColor,
  triggerRewardedRevive,
  onPlayAgain,
  onBackToMenu,
}) => {
  const [adBusy, setAdBusy] = useState(false);

  const handleExtraLife = async () => {
    if (adBusy) return;
    setAdBusy(true);
    try {
      await triggerRewardedRevive();
    } finally {
      setAdBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-xs">
      <div className="paper-card w-full max-w-sm rounded-3xl p-6 sm:p-8 text-center">
        <div className="mb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-extrabold uppercase tracking-wider mb-2">
            Game Over
          </div>
          <h2 className="font-display text-3xl font-bold text-slate-900">NICE TRY!</h2>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.reason}</p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="rounded-2xl bg-slate-100/90 border border-slate-200/80 p-3">
            <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase text-slate-400 mb-1">
              <Crown className="w-3 h-3 text-amber-500" />
              Area
            </div>
            <div
              className="font-display text-2xl font-bold font-tabular"
              style={{ color: playerColor }}
            >
              {stats.percent.toFixed(1)}%
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/90 border border-slate-200/80 p-3">
            <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase text-slate-400 mb-1">
              <Skull className="w-3 h-3 text-rose-500" />
              Kills
            </div>
            <div className="font-display text-2xl font-bold text-slate-800 font-tabular">
              {stats.kills}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/90 border border-slate-200/80 p-3">
            <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase text-slate-400 mb-1">
              <Coins className="w-3 h-3 text-amber-500" />
              Coins
            </div>
            <div className="font-display text-2xl font-bold text-amber-600 font-tabular">
              +{stats.coinsEarned}
            </div>
          </div>
        </div>

        <div className="text-xs font-extrabold text-slate-500 font-tabular mb-5">
          Best: <span className="text-amber-600">{bestPercent.toFixed(1)}%</span>
        </div>

        <div className="flex flex-col gap-3">
          {canRevive && (
            <button
              type="button"
              disabled={adBusy}
              onClick={handleExtraLife}
              className="w-full py-3.5 px-4 rounded-2xl font-display font-bold text-base text-white bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(245,158,11,0.35)] border-b-4 border-orange-700 cursor-pointer disabled:opacity-70"
            >
              <Film className="w-5 h-5" />
              {adBusy ? 'Loading Ad...' : 'EXTRA LIFE (Watch Ad)'}
            </button>
          )}

          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full py-3.5 px-4 rounded-2xl font-display font-bold text-lg text-white bg-gradient-to-r from-emerald-500 to-sky-500 hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(16,185,129,0.3)] border-b-4 border-emerald-700 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            Play Again
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="w-full py-2.5 px-4 rounded-xl font-bold text-sm text-slate-600 bg-slate-100 hover:bg-slate-200/80 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
