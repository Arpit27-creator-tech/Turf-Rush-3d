import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Crosshair, Lock, Star, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getLevelStars, type PlayerInventoryState } from '../game/cosmetics';
import {
  BASE_CATALOG_LEVELS,
  getLevelConfig,
  LEVELS_PER_CHAPTER,
} from '../game/levelGenerator';

interface LevelSelectModalProps {
  inventory: PlayerInventoryState;
  selectedLevelNumber: number;
  onSelectLevel: (levelNumber: number) => void;
  onClose: () => void;
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  inventory,
  selectedLevelNumber,
  onSelectLevel,
  onClose,
}) => {
  const maxBrowsableLevel = Math.max(
    BASE_CATALOG_LEVELS,
    Math.ceil(inventory.highestUnlockedLevel / LEVELS_PER_CHAPTER) * LEVELS_PER_CHAPTER
  );
  const totalChapters = Math.ceil(maxBrowsableLevel / LEVELS_PER_CHAPTER);

  const [chapterIndex, setChapterIndex] = useState<number>(() =>
    Math.floor((selectedLevelNumber - 1) / LEVELS_PER_CHAPTER)
  );

  const chapterLevels = useMemo(() => {
    const start = chapterIndex * LEVELS_PER_CHAPTER + 1;
    return Array.from({ length: LEVELS_PER_CHAPTER }, (_, i) => getLevelConfig(start + i));
  }, [chapterIndex]);

  const chapterTheme = chapterLevels[0].theme;

  const handleJumpToCurrent = () => {
    soundEngine.playUiClick();
    const targetChapter = Math.floor((inventory.highestUnlockedLevel - 1) / LEVELS_PER_CHAPTER);
    setChapterIndex(targetChapter);
    onSelectLevel(inventory.highestUnlockedLevel);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="paper-card w-full max-w-lg rounded-3xl p-5 sm:p-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Chapter {chapterIndex + 1} of {totalChapters} • Stages {chapterIndex * LEVELS_PER_CHAPTER + 1}–
              {(chapterIndex + 1) * LEVELS_PER_CHAPTER}
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 flex items-center gap-2">
              <span
                className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                style={{ backgroundColor: chapterTheme.rimColor }}
              />
              {chapterLevels[0].biomeName === chapterLevels[5].biomeName
                ? chapterLevels[0].biomeName
                : `${chapterLevels[0].biomeName} / ${chapterLevels[5].biomeName}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close level selector"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Prev / Next Chapter + Jump to Current Level */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={chapterIndex <= 0}
              onClick={() => {
                soundEngine.playUiClick();
                setChapterIndex((c) => Math.max(0, c - 1));
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-extrabold text-slate-700 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition"
            >
              <ChevronLeft className="w-4 h-4" />
              Prev
            </button>

            <button
              type="button"
              disabled={chapterIndex >= totalChapters - 1}
              onClick={() => {
                soundEngine.playUiClick();
                setChapterIndex((c) => Math.min(totalChapters - 1, c + 1));
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-extrabold text-slate-700 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToCurrent}
            className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Current (Lv.{inventory.highestUnlockedLevel})
          </button>
        </div>

        {/* 10-Stage Chapter Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 overflow-y-auto pr-0.5">
          {chapterLevels.map((lvl) => {
            const unlocked = lvl.levelNumber <= inventory.highestUnlockedLevel;
            const selected = lvl.levelNumber === selectedLevelNumber;
            const stars = getLevelStars(inventory.levelStars, lvl.levelNumber);

            return (
              <button
                key={lvl.levelNumber}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  onSelectLevel(lvl.levelNumber);
                  onClose();
                }}
                className={`rounded-2xl p-3 border text-left transition flex flex-col justify-between gap-2 ${
                  !unlocked
                    ? 'bg-slate-100 border-slate-200 text-slate-400 opacity-70 cursor-not-allowed'
                    : selected
                      ? 'bg-slate-900 border-slate-900 text-white shadow-md cursor-pointer'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-sky-300 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-display font-bold text-lg leading-none">
                    {lvl.levelNumber}
                  </span>
                  {!unlocked ? (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <span className="text-[10px] font-extrabold font-tabular opacity-80">
                      {lvl.targetCapturePercent}%
                    </span>
                  )}
                </div>

                {/* Biome badge + Modifier label */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1 text-[10px] font-bold truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: lvl.biome.badgeColor }}
                    />
                    <span className="truncate opacity-85">{lvl.biomeName}</span>
                  </div>
                  <div
                    className="text-[10px] font-extrabold truncate px-1.5 py-0.5 rounded-md text-center"
                    style={{
                      backgroundColor: selected ? 'rgba(255,255,255,0.12)' : `${lvl.modifier.badgeColor}18`,
                      color: selected ? '#e2e8f0' : lvl.modifier.badgeColor,
                    }}
                  >
                    {lvl.modifier.label}
                  </div>
                </div>

                {/* Stars row */}
                <div className="flex items-center justify-center gap-0.5">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= stars
                          ? 'text-amber-400 fill-amber-400'
                          : selected
                            ? 'text-slate-600'
                            : 'text-slate-200'
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
