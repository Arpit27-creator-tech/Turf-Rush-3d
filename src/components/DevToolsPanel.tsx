import React, { useState } from 'react';
import {
  Bug,
  ChevronDown,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type { RevealCharacterDef } from '../game/characterReveal';
import type { LevelConfig } from '../game/levelGenerator';
import { POWERUP_CATALOG, POWERUP_TYPES, type PowerUpType } from '../game/powerups';

interface DevToolsPanelProps {
  currentLevel: LevelConfig;
  selectedLevelNumber: number;
  phase: 'menu' | 'playing' | 'level_clear' | 'gameover';
  nextUnlockChar: RevealCharacterDef | null;
  nextUnlockPercent: number;
  invulnerable: boolean;
  onJumpLevel: (levelNumber: number) => void;
  onInstantWin: () => void;
  onSetRevealPercent: (percent: 0 | 90 | 100) => void;
  onResetSaveData: () => void;
  onSpawnPowerUp: (type: PowerUpType) => void;
  onToggleInvulnerable: () => void;
}

export const DevToolsPanel: React.FC<DevToolsPanelProps> = ({
  currentLevel,
  selectedLevelNumber,
  phase,
  nextUnlockChar,
  nextUnlockPercent,
  invulnerable,
  onJumpLevel,
  onInstantWin,
  onSetRevealPercent,
  onResetSaveData,
  onSpawnPowerUp,
  onToggleInvulnerable,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [levelInput, setLevelInput] = useState<string>(String(selectedLevelNumber));

  const clampLevel = (n: number) => Math.max(1, Math.min(999, Math.floor(n)));

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(levelInput, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = clampLevel(parsed);
    setLevelInput(String(clamped));
    onJumpLevel(clamped);
  };

  const stepLevel = (delta: number) => {
    const next = clampLevel(currentLevel.levelNumber + delta);
    setLevelInput(String(next));
    onJumpLevel(next);
  };

  if (!expanded) {
    return (
      <div className="fixed bottom-24 right-2 sm:bottom-3 sm:right-3 z-50">
        <button
          type="button"
          onClick={() => {
            setLevelInput(String(currentLevel.levelNumber));
            setExpanded(true);
          }}
          className="hud-glass rounded-full px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300 hover:border-amber-400/50 transition cursor-pointer"
          title="Open Developer Tools"
        >
          <Bug className="w-3.5 h-3.5 text-amber-400" />
          <span>DEV</span>
          <span className="text-slate-300 font-tabular">Lv.{currentLevel.levelNumber}</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed bottom-3 right-3 z-50 w-[290px] max-h-[82vh] overflow-y-auto hud-glass rounded-2xl p-3 text-white shadow-2xl flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-1.5">
          <Bug className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-extrabold tracking-wide text-amber-300">DEV TOOLS</span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-200">
            {phase.toUpperCase()}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-label="Collapse Dev Tools"
          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {/* 1. Level Jumper */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
          <span>Level Jumper</span>
          <span className="text-amber-300 truncate max-w-[165px]">
            Lv.{currentLevel.levelNumber} • {currentLevel.biomeName}
          </span>
        </div>

        <form onSubmit={handleJumpSubmit} className="flex gap-1.5">
          <input
            type="number"
            min={1}
            max={999}
            value={levelInput}
            onChange={(e) => setLevelInput(e.target.value)}
            aria-label="Level number"
            className="w-20 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-white/15 text-xs font-extrabold text-white font-tabular focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="flex-1 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
          >
            Jump Level
          </button>
        </form>

        <div className="grid grid-cols-4 gap-1">
          {[-10, -1, 1, 10].map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => stepLevel(delta)}
              className="py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-extrabold font-tabular transition cursor-pointer"
            >
              {delta > 0 ? `+${delta}` : delta}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Instant Win / Clear Level */}
      <button
        type="button"
        onClick={onInstantWin}
        className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
      >
        <Trophy className="w-3.5 h-3.5" />
        <span>Instant Win / Clear Level</span>
      </button>

      {/* 3. Character Reveal & Save Helpers */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span className="flex items-center gap-1 text-slate-300 truncate">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            {nextUnlockChar ? `Reveal: ${nextUnlockChar.name}` : 'All Heroes Unlocked'}
          </span>
          <span className="text-amber-300 font-tabular shrink-0">{nextUnlockPercent}%</span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {([0, 90, 100] as const).map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => onSetRevealPercent(pct)}
              className="py-1 rounded-lg bg-white/10 hover:bg-amber-400/25 hover:text-amber-200 text-[11px] font-extrabold font-tabular transition cursor-pointer"
            >
              Set {pct}%
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onResetSaveData}
          className="mt-0.5 w-full py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-rose-200 text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset All Save Data</span>
        </button>
      </div>

      {/* 4. Gameplay Testing Toggles */}
      <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
        <button
          type="button"
          onClick={onToggleInvulnerable}
          className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold flex items-center justify-between border transition cursor-pointer ${
            invulnerable
              ? 'bg-amber-400/25 border-amber-400/60 text-amber-200'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            Invulnerable (Testing)
          </span>
          <span>{invulnerable ? 'ON' : 'OFF'}</span>
        </button>

        <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1 mt-0.5">
          <Zap className="w-3 h-3 text-amber-400" />
          <span>Spawn Power-Up Ahead ({phase === 'playing' ? 'Active' : 'Needs Playing'})</span>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {POWERUP_TYPES.map((type) => {
            const meta = POWERUP_CATALOG[type];
            return (
              <button
                key={type}
                type="button"
                disabled={phase !== 'playing'}
                onClick={() => onSpawnPowerUp(type)}
                className="py-1 px-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-[10px] font-extrabold flex items-center gap-1.5 truncate transition cursor-pointer disabled:cursor-not-allowed"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
