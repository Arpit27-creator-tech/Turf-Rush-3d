import React from 'react';
import { ArrowRight, Coins, Crown, Infinity as InfinityIcon, Sparkles, Star, Trophy } from 'lucide-react';
import type { RevealAdvanceResult } from '../game/characterReveal';
import type { LevelConfig } from '../game/levelGenerator';
import { CharacterSilhouettePreview } from './CharacterSilhouettePreview';

interface StageClearOverlayProps {
  level: LevelConfig;
  percent: number;
  kills: number;
  starsEarned: number;
  revealProgress: RevealAdvanceResult | null;
  onNextLevel: () => void;
  onContinueEndless: () => void;
}

export const StageClearOverlay: React.FC<StageClearOverlayProps> = ({
  level,
  percent,
  kills,
  starsEarned,
  revealProgress,
  onNextLevel,
  onContinueEndless,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-xs">
      <div className="paper-card w-full max-w-sm rounded-3xl p-6 sm:p-7 text-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-extrabold uppercase tracking-wider mb-2.5">
          <Trophy className="w-3.5 h-3.5" />
          Level {level.levelNumber} Cleared
        </div>

        <h2 className="font-display text-3xl font-bold text-slate-900">{level.title}</h2>
        <p className="text-xs font-bold text-slate-500 mt-1">
          Reached {percent.toFixed(1)}% (Goal: {level.targetCapturePercent}%)
        </p>

        {/* Stars Earned */}
        <div className="flex items-center justify-center gap-2 my-3.5">
          {[1, 2, 3].map((s) => (
            <Star
              key={s}
              className={`w-7 h-7 transition-transform ${
                s <= starsEarned
                  ? 'text-amber-400 fill-amber-400 scale-110 drop-shadow-xs'
                  : 'text-slate-200'
              }`}
            />
          ))}
        </div>

        {/* Next Unlock Character Reveal +10% Banner */}
        {revealProgress && (
          <div className="rounded-2xl bg-slate-900 text-white p-3.5 mb-4 flex items-center gap-3 text-left shadow-md">
            <CharacterSilhouettePreview
              character={revealProgress.character}
              revealPercent={revealProgress.nextPercent}
              owned={revealProgress.newlyUnlocked}
              sizeClass="w-12 h-12"
            />

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold truncate flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  {revealProgress.character.name}
                </span>
                {revealProgress.newlyUnlocked ? (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                    UNLOCKED!
                  </span>
                ) : (
                  revealProgress.gainedPercent > 0 && (
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500 text-white">
                      +{revealProgress.gainedPercent}%
                    </span>
                  )
                )}
              </div>
              <div className="text-[11px] font-bold text-sky-300 font-tabular mt-0.5">
                {revealProgress.newlyUnlocked
                  ? '100% True Color Unlocked — Added to Owned!'
                  : `${revealProgress.prevPercent}% → ${revealProgress.nextPercent}% Revealed`}
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/15 mt-1.5 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${revealProgress.nextPercent}%`,
                    backgroundColor: revealProgress.character.trueColor,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold uppercase text-slate-400 mb-1">
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              Territory
            </div>
            <div className="font-display text-2xl font-bold text-emerald-600 font-tabular">
              {percent.toFixed(1)}%
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold uppercase text-slate-400 mb-1">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              Reward
            </div>
            <div className="font-display text-2xl font-bold text-amber-600 font-tabular">
              +{level.clearRewardCoins}
            </div>
          </div>
        </div>

        <div className="text-xs font-bold text-slate-500 mb-4">Kills this stage: {kills}</div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onNextLevel}
            className="w-full py-3.5 px-4 rounded-2xl font-display font-bold text-lg text-white bg-gradient-to-r from-emerald-500 to-sky-500 hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(16,185,129,0.3)] border-b-4 border-emerald-700 cursor-pointer"
          >
            Next Level (Lv.{level.levelNumber + 1})
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onContinueEndless}
            className="w-full py-3 px-4 rounded-2xl font-display font-bold text-base text-slate-800 bg-amber-300 hover:bg-amber-200 active:scale-[0.98] transition flex items-center justify-center gap-2 border-b-4 border-amber-500 cursor-pointer"
          >
            <InfinityIcon className="w-5 h-5" />
            Continue in Endless Mode
          </button>
        </div>
      </div>
    </div>
  );
};
