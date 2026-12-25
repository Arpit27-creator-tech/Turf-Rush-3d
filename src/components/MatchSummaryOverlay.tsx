import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Coins, Film, Home, RotateCcw, Sparkles, Star, Trophy } from 'lucide-react';
import type { NextUnlockSummary, RevealAdvanceResult } from '../game/characterReveal';
import type { LevelConfig } from '../game/levelGenerator';
import type { CountryLevelDef } from '../game/worldConquest';
import type { MatchChallengeProgress } from '../game/matchChallenges';
import { useIsCompactMobile } from '../hooks/useTouchDevice';
import { CharacterSilhouettePreview } from './CharacterSilhouettePreview';

export interface MatchSummaryData {
  outcome: 'clear' | 'eliminated';
  level: LevelConfig;
  scorePercent: number;
  previousBestScore: number;
  bestScorePercent: number;
  isNewBest: boolean;
  timePlayedSeconds: number;
  killsCount: number;
  biggestStealPercent?: number;
  coinsEarned: number;
  dailyHotBonusApplied?: boolean;
  starsEarned: number;
  reason?: string;
  canRevive: boolean;
}

interface MatchSummaryOverlayProps {
  summary: MatchSummaryData;
  accentColor: string;
  revealProgress?: RevealAdvanceResult | null;
  nextUnlock?: NextUnlockSummary;
  nextTargetCountry?: CountryLevelDef | null;
  challenges?: MatchChallengeProgress[];
  onContinue: () => void;
  onRevive?: () => Promise<boolean>;
  onRequestRevive?: () => Promise<boolean>;
  onRequestDoubleCoins?: () => Promise<boolean>;
  onRequestHeroTrial?: () => Promise<boolean>;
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
  revealProgress,
  nextUnlock,
  nextTargetCountry,
  challenges,
  onContinue,
  onRevive,
  onRequestRevive,
  onRequestDoubleCoins,
  onRequestHeroTrial,
  onBackToMenu,
}) => {
  const [adBusy, setAdBusy] = useState(false);
  const reviveHandler = onRequestRevive ?? onRevive;
  const isClear = summary.outcome === 'clear';
  const isCompactMobile = useIsCompactMobile();

  // Animated earned coin counter (~600ms ease-out count-up on victory)
  const [animatedCoins, setAnimatedCoins] = useState<number>(() =>
    isClear && summary.coinsEarned > 0 ? 0 : summary.coinsEarned
  );

  useEffect(() => {
    if (!isClear || summary.coinsEarned <= 0) return;
    let rafId = 0;
    const start = performance.now();
    const duration = 600;
    const target = summary.coinsEarned;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimatedCoins(Math.round(target * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isClear, summary.coinsEarned]);

  // Animated Next Hero reveal bar ticking from prevPercent -> nextPercent
  const heroForBar = revealProgress?.character ?? nextUnlock?.character ?? null;
  const heroStartPct = revealProgress ? revealProgress.prevPercent : (nextUnlock?.revealPercent ?? 100);
  const heroEndPct = revealProgress ? revealProgress.nextPercent : (nextUnlock?.revealPercent ?? 100);
  const [barPct, setBarPct] = useState<number>(heroStartPct);

  useEffect(() => {
    if (heroEndPct === heroStartPct) return;
    const timer = window.setTimeout(() => {
      setBarPct(heroEndPct);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [heroStartPct, heroEndPct]);

  // Keyboard Enter / Space shortcut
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
    if (!reviveHandler || adBusy) return;
    setAdBusy(true);
    try {
      await reviveHandler();
    } finally {
      setAdBusy(false);
    }
  };

  const handleRewardedAction = async (cb?: () => Promise<boolean>) => {
    if (!cb || adBusy) return;
    setAdBusy(true);
    try {
      await cb();
    } finally {
      setAdBusy(false);
    }
  };

  // Country silhouette SVG path & viewBox for Victory banner
  const countrySvg = useMemo(() => {
    const poly = summary.level.arenaPolygon;
    const verts = poly.vertices;
    if (verts.length < 3) return null;
    const w = Math.max(10, poly.maxX - poly.minX);
    const h = Math.max(10, poly.maxZ - poly.minZ);
    const padX = w * 0.16;
    const padZ = h * 0.2;
    const viewBox = `${(poly.minX - padX).toFixed(1)} ${(poly.minZ - padZ).toFixed(1)} ${(w + padX * 2).toFixed(1)} ${(h + padZ * 2).toFixed(1)}`;
    const d =
      verts
        .map((v, idx) => `${idx === 0 ? 'M' : 'L'}${v.x.toFixed(1)},${v.z.toFixed(1)}`)
        .join('') + 'Z';
    return {
      viewBox,
      d,
      cx: poly.interiorAnchor.x,
      cy: poly.interiorAnchor.z,
      pinScale: Math.max(w, h) / 72,
    };
  }, [summary.level.arenaPolygon]);

  const primaryCtaLabel = isClear
    ? nextTargetCountry
      ? `NEXT TARGET: ${nextTargetCountry.flag} ${nextTargetCountry.name}`
      : `NEXT LEVEL (LV.${summary.level.levelNumber + 1})`
    : 'TRY AGAIN';

  const biggestSteal = summary.biggestStealPercent ?? 0;
  const highlightLabel =
    isClear && summary.timePlayedSeconds > 0 && summary.timePlayedSeconds <= 55
      ? `Fastest Win: ${Math.round(summary.timePlayedSeconds)}s`
      : biggestSteal >= 8 || summary.killsCount < 2
        ? `Biggest Steal: ${biggestSteal.toFixed(1)}%`
        : `Rivals Cut: ${summary.killsCount}`;

  return (
    <div
      className={`fixed inset-0 z-30 flex items-center justify-center bg-slate-900/80 md:bg-slate-900/45 md:backdrop-blur-xs ${
        isCompactMobile ? 'p-2' : 'p-4'
      }`}
    >
      <div
        className={`arcade-card w-full text-center overflow-y-auto ${
          isCompactMobile
            ? 'max-w-lg max-h-[calc(100dvh-16px)] rounded-2xl p-3'
            : 'max-w-md rounded-3xl p-5 sm:p-6'
        }`}
      >
        {/* Top Outcome Pill */}
        <div className={`flex items-center justify-center gap-2 ${isCompactMobile ? 'mb-1' : 'mb-2'}`}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 font-extrabold uppercase tracking-wider ${
              isCompactMobile ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-xs'
            } ${
              isClear
                ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                : 'bg-rose-100 border-rose-300 text-rose-700'
            }`}
          >
            {isClear ? <Trophy className="w-3.5 h-3.5" /> : null}
            {isClear ? 'TERRITORY CONQUERED!' : 'ELIMINATED'}
          </span>
        </div>

        {/* Country Title & Stars */}
        <h2
          className={`font-display font-bold text-[#0F172A] leading-tight ${
            isCompactMobile ? 'text-xl' : 'text-3xl sm:text-4xl'
          }`}
        >
          {summary.level.countryFlag ? `${summary.level.countryFlag} ` : ''}
          {summary.level.title}
        </h2>
        <p className={`font-bold text-slate-500 mt-0.5 ${isCompactMobile ? 'text-[11px]' : 'text-xs'}`}>
          {isClear
            ? `Lv.${summary.level.levelNumber} • ${summary.level.biomeName} • Goal ${summary.level.targetCapturePercent}%`
            : summary.reason || `Lv.${summary.level.levelNumber} • ${summary.level.biomeName}`}
        </p>

        {/* Victory: Conquered Country Silhouette + Dropping Waving Flag + Stars */}
        {isClear && countrySvg && (
          <div
            className={`flex items-center justify-center gap-3 clay-surface rounded-2xl ${
              isCompactMobile ? 'my-2 py-1.5 px-3' : 'my-3 gap-4 py-2.5 px-4'
            }`}
          >
            <svg
              viewBox={countrySvg.viewBox}
              className={`${isCompactMobile ? 'w-16 h-11' : 'w-24 h-16'} overflow-visible shrink-0`}
              aria-hidden="true"
            >
              <path
                d={countrySvg.d}
                fill="#22C55E"
                stroke="#15803D"
                strokeWidth="2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              <g
                transform={`translate(${countrySvg.cx}, ${countrySvg.cy}) scale(${countrySvg.pinScale})`}
              >
                <g className="animate-flag-drop">
                  <circle cx={0} cy={0} r={2.8} fill="#FFFFFF" stroke="#0F172A" strokeWidth={1.1} />
                  <line
                    x1={0}
                    y1={0}
                    x2={0}
                    y2={-16}
                    stroke="#0F172A"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                  />
                  <path
                    d="M0.8,-15.5 Q6,-17.5 11.5,-14.8 Q6,-11.8 0.8,-9.5 Z"
                    fill="#FACC15"
                    stroke="#854D0E"
                    strokeWidth={0.9}
                    className="animate-flag-wave"
                  />
                </g>
              </g>
            </svg>

            <div className="flex flex-col items-start gap-1.5">
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-6 h-6 transition-transform ${
                      s <= summary.starsEarned
                        ? 'text-amber-400 fill-amber-400 drop-shadow-xs scale-105'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100 border-2 border-amber-300 text-amber-800 text-xs font-extrabold font-tabular">
                  <Coins className="w-3.5 h-3.5 text-amber-500" />
                  <span>+{animatedCoins} Coins</span>
                </div>
                {summary.dailyHotBonusApplied && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-300 border border-amber-500 text-amber-950 text-[10px] font-extrabold">
                    2× DAILY BONUS
                  </span>
                )}
              </div>
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 border border-sky-300 text-sky-800 text-[11px] font-extrabold font-tabular">
                <Sparkles className="w-3 h-3 text-sky-600 shrink-0" />
                <span>{highlightLabel}</span>
              </div>
            </div>
          </div>
        )}

        {/* Animated Next Hero Unlock Progress Bar */}
        {isClear && heroForBar && (
          <div
            className={`rounded-2xl clay-surface text-slate-900 flex items-center gap-2.5 text-left ${
              isCompactMobile ? 'mb-2 p-2' : 'mb-3.5 p-3 gap-3'
            }`}
          >
            <CharacterSilhouettePreview
              character={heroForBar}
              revealPercent={barPct}
              owned={Boolean(revealProgress?.newlyUnlocked) || barPct >= 100}
              sizeClass={isCompactMobile ? 'w-8 h-8' : 'w-11 h-11'}
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span className="truncate flex items-center gap-1 text-slate-900">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  {heroForBar.name}
                </span>
                {revealProgress?.newlyUnlocked ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-300 text-amber-950 font-extrabold">
                    UNLOCKED!
                  </span>
                ) : (
                  <span className="text-amber-600 font-tabular shrink-0">{barPct}%</span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200/90 mt-1.5 overflow-hidden shadow-[inset_1px_1px_3px_rgba(15,23,42,0.12)]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                    revealProgress && revealProgress.gainedPercent > 0 ? 'animate-progress-glow' : ''
                  }`}
                  style={{
                    width: `${barPct}%`,
                    backgroundColor: heroForBar.trueColor,
                  }}
                />
              </div>
              {revealProgress && revealProgress.gainedPercent > 0 && (
                <div className="text-[10px] font-bold text-emerald-600 mt-1">
                  +{revealProgress.gainedPercent}% Hero Reveal Progress!
                </div>
              )}
            </div>
          </div>
        )}

        {/* Defeat Highlight Pill */}
        {!isClear && (
          <div className="my-2 flex justify-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 border-2 border-sky-300 text-sky-800 text-xs font-extrabold font-tabular">
              <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>{highlightLabel}</span>
            </div>
          </div>
        )}

        {/* Crisp Light Stat Grid */}
        <div
          className={`grid ${
            isCompactMobile ? 'grid-cols-4 gap-1.5 mb-2.5' : 'grid-cols-2 gap-2.5 mb-4'
          }`}
        >
          <div className={`rounded-xl sm:rounded-2xl clay-surface ${isCompactMobile ? 'p-1.5' : 'p-2.5'}`}>
            <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Territory
            </div>
            <div className={`font-display font-bold text-slate-900 font-tabular ${isCompactMobile ? 'text-sm' : 'text-xl'}`}>
              {summary.scorePercent.toFixed(1)}%
            </div>
          </div>

          <div className={`rounded-xl sm:rounded-2xl clay-surface ${isCompactMobile ? 'p-1.5' : 'p-2.5'}`}>
            <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              {summary.isNewBest ? 'New Best!' : 'Best'}
            </div>
            <div
              className={`font-display font-bold font-tabular ${isCompactMobile ? 'text-sm' : 'text-xl'}`}
              style={{ color: summary.isNewBest ? '#16A34A' : accentColor }}
            >
              {summary.bestScorePercent.toFixed(1)}%
            </div>
          </div>

          <div className={`rounded-xl sm:rounded-2xl clay-surface ${isCompactMobile ? 'p-1.5' : 'p-2.5'}`}>
            <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Time
            </div>
            <div className={`font-display font-bold text-slate-800 font-tabular ${isCompactMobile ? 'text-sm' : 'text-lg'}`}>
              {formatMmSs(summary.timePlayedSeconds)}
            </div>
          </div>

          <div className={`rounded-xl sm:rounded-2xl clay-surface ${isCompactMobile ? 'p-1.5' : 'p-2.5'}`}>
            <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Kills
            </div>
            <div className={`font-display font-bold text-slate-800 font-tabular ${isCompactMobile ? 'text-sm' : 'text-lg'}`}>
              {summary.killsCount}
            </div>
          </div>
        </div>

        {/* Compact Daily Match Challenges Pill */}
        {challenges && challenges.length > 0 && !isCompactMobile && (
          <div className="clay-surface rounded-2xl px-3 py-2 mb-3 text-left">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
              Daily Challenges
            </div>
            <div className="flex flex-col gap-1">
              {challenges.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-2 text-[11px] font-bold"
                >
                  <span
                    className={`truncate ${
                      ch.completed ? 'text-emerald-700 line-through' : 'text-slate-800'
                    }`}
                  >
                    {ch.completed ? '✓ ' : ''}
                    {ch.label}
                  </span>
                  <span className="font-tabular shrink-0 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-white/80 text-slate-700">
                    {ch.completed ? `+${ch.rewardCoins}` : `${ch.progress}/${ch.target}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Primary 1-Tap Action + Secondary Buttons */}
        <div className={`flex flex-col ${isCompactMobile ? 'gap-1.5' : 'gap-2.5'}`}>
          <button
            type="button"
            onClick={onContinue}
            className={`arcade-btn-primary w-full rounded-2xl font-display font-bold tracking-wide flex items-center justify-center gap-2 cursor-pointer ${
              isCompactMobile ? 'py-2 px-4 text-sm' : 'py-3.5 px-5 text-lg'
            }`}
          >
            {!isClear && <RotateCcw className="w-5 h-5" />}
            <span className="truncate">{primaryCtaLabel}</span>
            {isClear && <ArrowRight className="w-5 h-5 shrink-0" />}
          </button>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {!isClear && summary.canRevive && reviveHandler && (
              <button
                type="button"
                disabled={adBusy}
                onClick={handleExtraLife}
                className="clay-btn-amber flex-1 py-2.5 px-4 rounded-xl font-extrabold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Film className="w-3.5 h-3.5" />
                {adBusy ? 'Loading Ad...' : 'Extra Life (Ad)'}
              </button>
            )}

            {isClear && onRequestDoubleCoins && (
              <button
                type="button"
                disabled={adBusy}
                onClick={() => handleRewardedAction(onRequestDoubleCoins)}
                className="clay-btn-amber flex-1 py-2.5 px-4 rounded-xl font-extrabold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Film className="w-3.5 h-3.5" />
                {adBusy ? 'Loading Ad...' : '2× Coins (Ad)'}
              </button>
            )}

            {!isClear && onRequestHeroTrial && (
              <button
                type="button"
                disabled={adBusy}
                onClick={() => handleRewardedAction(onRequestHeroTrial)}
                className="clay-btn-sky flex-1 py-2.5 px-4 rounded-xl font-extrabold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {adBusy ? 'Loading Ad...' : 'Hero Trial (Ad)'}
              </button>
            )}

            <button
              type="button"
              onClick={onBackToMenu}
              className="arcade-btn-white flex-1 py-2.5 px-4 rounded-xl font-extrabold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
