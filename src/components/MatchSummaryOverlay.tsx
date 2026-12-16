import React, { useEffect, useState } from 'react';
import { Film, Home } from 'lucide-react';
import type { LevelConfig } from '../game/levelGenerator';

export interface MatchSummaryData {
  outcome: 'clear' | 'eliminated';
  level: LevelConfig;
  scorePercent: number;
  previousBestScore: number;
  bestScorePercent: number;
  isNewBest: boolean;
  timePlayedSeconds: number;
  killsCount: number;
  coinsEarned: number;
  starsEarned: number;
  reason?: string;
  canRevive: boolean;
}

interface MatchSummaryOverlayProps {
  summary: MatchSummaryData;
  accentColor: string;
  onContinue: () => void;
  onRevive?: () => Promise<boolean>;
  onBackToMenu: () => void;
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MatchSummaryOverlay: React.FC<MatchSummaryOverlayProps> = ({
  summary,
  accentColor,
  onContinue,
  onRevive,
  onBackToMenu,
}) => {
  const [adBusy, setAdBusy] = useState(false);

  // Allow Enter / Space shortcut to activate CONTINUE cleanly (ignoring initial key hold repeats)
  useEffect(() => {
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, 140);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!armed || e.repeat || adBusy) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onContinue();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onContinue, adBusy]);

  const handleExtraLife = async () => {
    if (!onRevive || adBusy) return;
    setAdBusy(true);
    try {
      await onRevive();
    } finally {
      setAdBusy(false);
    }
  };

  const isClear = summary.outcome === 'clear';

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
      style={{ backgroundColor: 'rgba(12, 18, 20, 0.72)' }}
    >
      <div className="w-full max-w-[380px] flex flex-col items-center text-center">
        {/* Top Center Header: Original Logo/Title + Match Result */}
        <div className="mb-5">
          <div className="font-display text-lg font-bold tracking-tight text-white/85 mb-1">
            TURF<span className="text-sky-400"> RUSH</span>{' '}
            <span
              className="inline-block px-1.5 py-0.5 rounded-md text-[11px] font-black text-slate-950 align-middle"
              style={{ backgroundColor: accentColor }}
            >
              3D
            </span>
          </div>

          <h2
            className={`font-display text-4xl sm:text-[42px] font-black uppercase tracking-wider leading-none ${
              isClear
                ? 'text-transparent bg-clip-text bg-gradient-to-b from-amber-300 via-yellow-200 to-emerald-400 drop-shadow-[0_4px_18px_rgba(34,197,94,0.35)]'
                : 'text-rose-400 drop-shadow-[0_4px_18px_rgba(244,63,94,0.4)]'
            }`}
          >
            {isClear ? 'STAGE CLEAR!' : 'ELIMINATED'}
          </h2>

          <p className="text-xs font-extrabold uppercase tracking-widest text-slate-300 mt-2">
            {isClear
              ? `Level ${summary.level.levelNumber} • ${summary.level.title}`
              : summary.reason || `Level ${summary.level.levelNumber}`}
          </p>
        </div>

        {/* Wide High-Contrast CONTINUE Bar */}
        <button
          type="button"
          onClick={onContinue}
          className="w-full max-w-[330px] py-3.5 px-6 rounded-2xl font-display font-black text-xl uppercase tracking-[0.14em] text-slate-950 bg-gradient-to-b from-white via-slate-100 to-slate-200 hover:brightness-105 active:scale-[0.98] transition shadow-[0_12px_32px_rgba(0,0,0,0.45)] border-b-4 border-slate-400 cursor-pointer flex items-center justify-center gap-2.5 mb-7"
        >
          <span>CONTINUE</span>
          <kbd className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-slate-900/10 text-[10px] font-extrabold tracking-wider text-slate-700">
            ENTER
          </kbd>
        </button>

        {/* Crisp Two-Column Stat Block Centered Below CONTINUE */}
        <div className="w-full max-w-[330px] rounded-2xl bg-slate-950/55 border border-white/15 px-5 py-4 backdrop-blur-md">
          <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2.5 items-baseline">
            <span className="text-right text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-300">
              YOUR SCORE:
            </span>
            <span className="text-left font-display text-lg sm:text-xl font-bold font-tabular text-white">
              {summary.scorePercent.toFixed(2)}%
            </span>

            <span
              className="text-right text-xs sm:text-[13px] font-extrabold uppercase tracking-wider"
              style={{ color: summary.isNewBest ? '#22c55e' : '#cbd5e1' }}
            >
              {summary.isNewBest ? 'NEW BEST SCORE:' : 'BEST SCORE:'}
            </span>
            <span
              className="text-left font-display text-lg sm:text-xl font-bold font-tabular"
              style={{ color: summary.isNewBest ? '#22c55e' : '#ffffff' }}
            >
              {summary.bestScorePercent.toFixed(2)}%
            </span>

            <span className="text-right text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-300">
              TIME PLAYED:
            </span>
            <span className="text-left font-display text-lg sm:text-xl font-bold font-tabular text-white">
              {formatMmSs(summary.timePlayedSeconds)}
            </span>

            <span className="text-right text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-slate-300">
              PLAYERS KILLED:
            </span>
            <span className="text-left font-display text-lg sm:text-xl font-bold font-tabular text-white">
              {summary.killsCount}
            </span>

            {summary.coinsEarned > 0 && (
              <>
                <span className="text-right text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-amber-300">
                  COINS EARNED:
                </span>
                <span className="text-left font-display text-lg sm:text-xl font-bold font-tabular text-amber-300">
                  +{summary.coinsEarned}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Optional Secondary Actions (Rewarded Extra Life + Main Menu) */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {!isClear && summary.canRevive && onRevive && (
            <button
              type="button"
              disabled={adBusy}
              onClick={handleExtraLife}
              className="py-2 px-4 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-xs uppercase tracking-wide flex items-center gap-1.5 shadow-lg hover:brightness-105 active:scale-95 transition cursor-pointer disabled:opacity-60"
            >
              <Film className="w-3.5 h-3.5" />
              {adBusy ? 'Loading Ad...' : 'Extra Life (Watch Ad)'}
            </button>
          )}

          <button
            type="button"
            onClick={onBackToMenu}
            className="py-2 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 font-bold text-xs uppercase tracking-wide flex items-center gap-1.5 transition cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
