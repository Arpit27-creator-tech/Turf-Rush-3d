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
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-900/80 md:bg-slate-900/35 md:backdrop-blur-xs">
      <div className="paper-card w-full max-w-sm rounded-3xl p-6 sm:p-8 text-center">
        <div className="mb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-extrabold uppercase tracking-wider mb-2">
            Game Over
          </div>
          <h2 className="font-display text-3xl font-bold text-slate-900">NICE TRY!</h2>
          <p className="text-xs font-bold text-slate-500 mt-1">{stats.reason}</p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mb-4">
          <div className="clay-surface rounded-2xl p-3">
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

          <div className="clay-surface rounded-2xl p-3">
            <div className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase text-slate-400 mb-1">
              <Skull className="w-3 h-3 text-rose-500" />
              Kills
            </div>
            <div className="font-display text-2xl font-bold text-slate-800 font-tabular">
              {stats.kills}
            </div>
          </div>

          <div className="clay-surface rounded-2xl p-3">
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
              className="clay-btn-amber w-full py-3.5 px-4 rounded-2xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
            >
              <Film className="w-5 h-5" />
              {adBusy ? 'Loading Ad...' : 'EXTRA LIFE (Watch Ad)'}
            </button>
          )}

          <button
            type="button"
            onClick={onPlayAgain}
            className="arcade-btn-primary w-full py-3.5 px-4 rounded-2xl font-display font-bold text-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            Play Again
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="arcade-btn-white w-full py-2.5 px-4 rounded-xl font-bold text-sm text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
