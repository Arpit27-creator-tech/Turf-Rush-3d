import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Crown,
  Infinity as InfinityIcon,
  Magnet,
  Settings,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { RevealCharacterDef } from '../game/characterReveal';
import {
  COMBO_DECAY_DURATION,
  DASH_COOLDOWN,
  DASH_DURATION,
  DUNE_SANDSTORM_COOLDOWN,
  DUNE_SANDSTORM_DURATION,
  VOLT_SHOCK_COOLDOWN,
  YETI_VEIL_COOLDOWN,
  YETI_VEIL_DURATION,
  type PaperEngine,
  type PaperHudSnapshot,
} from '../game/PaperEngine';
import { POWERUP_CATALOG } from '../game/powerups';
import type { CapturePopupSpawn } from '../renderer/PaperRenderer';
import type { FpsStats } from './PaperCanvas';
import { useIsCompactMobile, useIsPortraitMobile, useTouchDevice } from '../hooks/useTouchDevice';
import { subscribeLiveHudTimers } from '../utils/liveHudBridge';
import { ArcadeActionMedallion } from './ArcadeActionMedallion';
import { CharacterSilhouettePreview } from './CharacterSilhouettePreview';
import { Minimap } from './Minimap';

export interface KillBannerItem {
  id: number;
  text: string;
  color: string;
}

interface GameHudProps {
  engineRef: React.MutableRefObject<PaperEngine>;
  hud: PaperHudSnapshot;
  playerColor: string;
  totalCoins: number;
  nextUnlockChar: RevealCharacterDef | null;
  nextUnlockPercent: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onTriggerDash: () => void;
  onTriggerAbility: () => void;
  killBanners: KillBannerItem[];
  capturePopups: CapturePopupSpawn[];
  fpsStats?: FpsStats;
}

export const GameHud: React.FC<GameHudProps> = ({
  engineRef,
  hud,
  playerColor,
  totalCoins,
  nextUnlockChar,
  nextUnlockPercent,
  muted,
  onToggleMute,
  onOpenSettings,
  onTriggerDash,
  onTriggerAbility,
  killBanners,
  capturePopups,
  fpsStats,
}) => {
  const goalPct = hud.level.targetCapturePercent;
  const stageProgress = Math.min(100, (hud.playerPercent / goalPct) * 100);
  const revealedSteps = nextUnlockChar
    ? Math.min(10, Math.max(0, Math.round(nextUnlockPercent / 10)))
    : 10;

  const dashActive = hud.activePowerUps.dash > 0;
  const dashOnCooldown = !dashActive && hud.activePowerUps.dashCooldown > 0;
  const dashReady = !dashActive && !dashOnCooldown;
  const dashProgressPct = dashActive
    ? (hud.activePowerUps.dash / DASH_DURATION) * 100
    : dashOnCooldown
      ? ((DASH_COOLDOWN - hud.activePowerUps.dashCooldown) / DASH_COOLDOWN) * 100
      : 100;

  const shockCooldown = hud.activePowerUps.shockCooldown;
  const shockReady = hud.isVoltEquipped && shockCooldown <= 0;
  const shockProgressPct =
    shockCooldown > 0
      ? ((VOLT_SHOCK_COOLDOWN - shockCooldown) / VOLT_SHOCK_COOLDOWN) * 100
      : 100;

  const veilActive = hud.activePowerUps.veil > 0;
  const veilCooldown = hud.activePowerUps.veilCooldown;
  const veilReady = hud.isYetiEquipped && !veilActive && veilCooldown <= 0;
  const veilProgressPct = veilActive
    ? (hud.activePowerUps.veil / YETI_VEIL_DURATION) * 100
    : veilCooldown > 0
      ? ((YETI_VEIL_COOLDOWN - veilCooldown) / YETI_VEIL_COOLDOWN) * 100
      : 100;

  const sandstormActive = hud.activePowerUps.sandstorm > 0;
  const sandstormCooldown = hud.activePowerUps.sandstormCooldown;
  const sandstormReady = hud.isCamelEquipped && !sandstormActive && sandstormCooldown <= 0;
  const sandstormProgressPct = sandstormActive
    ? (hud.activePowerUps.sandstorm / DUNE_SANDSTORM_DURATION) * 100
    : sandstormCooldown > 0
      ? ((DUNE_SANDSTORM_COOLDOWN - sandstormCooldown) / DUNE_SANDSTORM_COOLDOWN) * 100
      : 100;

  const isTouchDevice = useTouchDevice();
  const isCompactMobile = useIsCompactMobile();
  const isPortraitMobile = useIsPortraitMobile();

  const visibleLeaderboard = useMemo(() => {
    const rows = hud.leaderboard.map((row, idx) => ({ row, rank: idx + 1 }));
    if ((!isCompactMobile && !isPortraitMobile) || rows.length <= 3) return rows;
    return rows.slice(0, 3);
  }, [hud.leaderboard, isCompactMobile, isPortraitMobile]);

  const [dashKeyPressed, setDashKeyPressed] = useState(false);
  const [abilityKeyPressed, setAbilityKeyPressed] = useState(false);
  const [hintDismissedByInput, setHintDismissedByInput] = useState(false);

  const comboBarRef = useRef<HTMLDivElement | null>(null);
  const speedTextRef = useRef<HTMLSpanElement | null>(null);
  const speedBarRef = useRef<HTMLDivElement | null>(null);
  const shieldTextRef = useRef<HTMLSpanElement | null>(null);
  const shieldBarRef = useRef<HTMLDivElement | null>(null);
  const veilTextRef = useRef<HTMLSpanElement | null>(null);
  const veilBarRef = useRef<HTMLDivElement | null>(null);
  const sandstormTextRef = useRef<HTMLSpanElement | null>(null);
  const sandstormBarRef = useRef<HTMLDivElement | null>(null);
  const magnetTextRef = useRef<HTMLSpanElement | null>(null);
  const magnetBarRef = useRef<HTMLDivElement | null>(null);
  const freezeTextRef = useRef<HTMLSpanElement | null>(null);
  const freezeBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const lastText = {
      speed: '',
      shield: '',
      veil: '',
      sandstorm: '',
      magnet: '',
      freeze: '',
    };

    const syncBarAndText = (
      textEl: HTMLSpanElement | null,
      barEl: HTMLDivElement | null,
      sec: number,
      frac: number,
      key: keyof typeof lastText
    ) => {
      if (textEl) {
        const next = `${sec.toFixed(1)}s`;
        if (next !== lastText[key]) {
          lastText[key] = next;
          textEl.textContent = next;
        }
      }
      if (barEl) {
        barEl.style.transform = `scaleX(${frac.toFixed(3)})`;
      }
    };

    return subscribeLiveHudTimers((snap) => {
      if (comboBarRef.current) {
        comboBarRef.current.style.transform = `scaleX(${snap.comboFrac.toFixed(3)})`;
      }
      syncBarAndText(speedTextRef.current, speedBarRef.current, snap.speedSec, snap.speedFrac, 'speed');
      syncBarAndText(shieldTextRef.current, shieldBarRef.current, snap.shieldSec, snap.shieldFrac, 'shield');
      syncBarAndText(veilTextRef.current, veilBarRef.current, snap.veilSec, snap.veilFrac, 'veil');
      syncBarAndText(sandstormTextRef.current, sandstormBarRef.current, snap.sandstormSec, snap.sandstormFrac, 'sandstorm');
      syncBarAndText(magnetTextRef.current, magnetBarRef.current, snap.magnetSec, snap.magnetFrac, 'magnet');
      syncBarAndText(freezeTextRef.current, freezeBarRef.current, snap.freezeSec, snap.freezeFrac, 'freeze');
    });
  }, []);

  const showControlHint =
    !hintDismissedByInput &&
    !dashKeyPressed &&
    !abilityKeyPressed &&
    !dashActive &&
    !dashOnCooldown &&
    shockCooldown <= 0 &&
    !veilActive &&
    !sandstormActive &&
    hud.survivalTime <= 6;

  useEffect(() => {
    if (hintDismissedByInput) return;
    let pendingRaf = 0;
    const scheduleDismiss = () => {
      if (pendingRaf) return;
      pendingRaf = requestAnimationFrame(() => {
        pendingRaf = 0;
        setHintDismissedByInput(true);
      });
    };
    const dismissOnSteer = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'KeyZ' ||
        e.code === 'KeyQ' ||
        e.code.startsWith('Arrow')
      ) {
        scheduleDismiss();
      }
    };
    window.addEventListener('keydown', dismissOnSteer, { passive: true });
    window.addEventListener('touchmove', scheduleDismiss, { passive: true, once: true });
    return () => {
      if (pendingRaf) cancelAnimationFrame(pendingRaf);
      window.removeEventListener('keydown', dismissOnSteer);
      window.removeEventListener('touchmove', scheduleDismiss);
    };
  }, [hintDismissedByInput]);

  useEffect(() => {
    let dashRaf = 0;
    let abilityRaf = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey) return;
      if (e.code === 'Space') {
        if (!dashRaf) {
          dashRaf = requestAnimationFrame(() => {
            dashRaf = 0;
            setDashKeyPressed(true);
          });
        }
      } else if (e.code === 'KeyE') {
        if (!abilityRaf) {
          abilityRaf = requestAnimationFrame(() => {
            abilityRaf = 0;
            setAbilityKeyPressed(true);
          });
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (!dashRaf) {
          dashRaf = requestAnimationFrame(() => {
            dashRaf = 0;
            setDashKeyPressed(false);
          });
        }
      } else if (e.code === 'KeyE') {
        if (!abilityRaf) {
          abilityRaf = requestAnimationFrame(() => {
            abilityRaf = 0;
            setAbilityKeyPressed(false);
          });
        }
      }
    };
    const onBlur = () => {
      requestAnimationFrame(() => {
        setDashKeyPressed(false);
        setAbilityKeyPressed(false);
      });
    };
    window.addEventListener('keydown', onKeyDown, { passive: true });
    window.addEventListener('keyup', onKeyUp, { passive: true });
    window.addEventListener('blur', onBlur, { passive: true });
    return () => {
      if (dashRaf) cancelAnimationFrame(dashRaf);
      if (abilityRaf) cancelAnimationFrame(abilityRaf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const hasHeroAbility = hud.isVoltEquipped || hud.isYetiEquipped || hud.isCamelEquipped;
  const dashRemaining = dashActive ? hud.activePowerUps.dash : hud.activePowerUps.dashCooldown;

  return (
    <div className="fixed inset-0 z-20 w-screen max-w-[100vw] overflow-hidden pointer-events-none hud-safe-frame flex flex-col justify-between">
      {/* Floating +3.8% & +coins capture popups */}
      {capturePopups.map((pop) => (
        <div
          key={pop.id}
          className="fixed z-25 pointer-events-none flex flex-col items-center animate-capture-popup"
          style={{
            left: pop.screenX,
            top: pop.screenY,
          }}
        >
          <span
            className="font-display font-bold text-xl sm:text-2xl drop-shadow-[0_2px_8px_rgba(2,6,23,0.75)]"
            style={{ color: pop.color }}
          >
            {pop.text}
          </span>
          {pop.coinsEarned !== undefined && pop.coinsEarned > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-slate-950/75 border border-amber-400/50 text-amber-300 font-extrabold text-[10px] font-tabular shadow-xs">
              <Coins className="w-2.5 h-2.5 text-amber-400" />+{pop.coinsEarned}
            </span>
          )}
        </div>
      ))}

      {/* Top Row: Top-Left Progress & Reveal Card | Top-Center Banners | Top-Right Controls & Leaderboard */}
      <div className="flex flex-col w-full min-w-0">
        <div className="flex items-start justify-between gap-2 sm:gap-3 w-full min-w-0">
          {/* Top-left: Level name & target % progress bar, coins, character reveal card, active power-ups */}
          <div
            className={`flex flex-col min-w-0 ${
              isPortraitMobile
                ? 'flex-1 gap-1 max-w-[calc(100%-136px)]'
                : isCompactMobile
                  ? 'gap-1 max-w-[195px]'
                  : 'gap-2 max-w-[245px] sm:max-w-[275px]'
            }`}
          >
            {isPortraitMobile ? (
              <>
                {/* Compact Portrait Score & Level Card */}
                <div className="hud-glass rounded-xl px-2.5 py-1.5 flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shadow-xs ring-1 ring-white/25 shrink-0"
                    style={{ backgroundColor: playerColor }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="font-display font-bold text-base text-white font-tabular leading-none">
                        {hud.playerPercent.toFixed(1)}%
                      </span>
                      {!hud.endlessMode ? (
                        <span className="text-[10px] font-extrabold text-amber-300 font-tabular shrink-0">
                          / {goalPct}%
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300 shrink-0">
                          <InfinityIcon className="w-3 h-3" />
                          MAX
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-bold text-slate-300 truncate mt-0.5 flex items-center gap-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: hud.level.biome.badgeColor }}
                      />
                      <span className="truncate">
                        Lv.{hud.level.levelNumber} • {hud.level.title}
                      </span>
                    </div>
                    {!hud.endlessMode && (
                      <div className="w-full h-1 rounded-full bg-white/15 mt-1 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-150"
                          style={{ width: `${stageProgress}%`, backgroundColor: playerColor }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Combined Tight Stat Pill Row: Coins + Kills + Slim Gem Progress Chip */}
                <div className="flex items-center gap-1 flex-wrap min-w-0">
                  <div className="hud-glass rounded-lg px-2 py-0.5 flex items-center gap-1.5 text-[10px] font-extrabold font-tabular shrink-0">
                    <span className="flex items-center gap-1 text-amber-300">
                      <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>{totalCoins}</span>
                      {hud.coinsEarnedRun > 0 && (
                        <span className="text-emerald-300">+{hud.coinsEarnedRun}</span>
                      )}
                    </span>
                    <span className="text-white/25">•</span>
                    <span
                      key={hud.roundKills > 0 ? `kill-${hud.roundKills}` : 'kill-0'}
                      aria-label={`Round kills: ${hud.roundKills}`}
                      className={`flex items-center gap-0.5 ${
                        hud.roundKills > 0 ? 'text-white animate-kill-pop' : 'text-slate-200'
                      }`}
                    >
                      <Skull className="w-3 h-3 text-rose-400 shrink-0" />
                      <span>x{hud.roundKills}</span>
                    </span>
                  </div>

                  {nextUnlockChar && (
                    <div className="hud-glass rounded-lg px-1.5 py-0.5 inline-flex items-center gap-1 shrink-0">
                      <CharacterSilhouettePreview
                        character={nextUnlockChar}
                        revealPercent={nextUnlockPercent}
                        owned={false}
                        sizeClass="w-4 h-4"
                      />
                      <span className="text-[10px] font-extrabold font-tabular text-amber-300">
                        {nextUnlockPercent}%
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1 flex-wrap">
                  <div
                    className={`hud-glass rounded-2xl flex items-center flex-1 ${
                      isCompactMobile ? 'px-2 py-1 gap-1.5 min-w-[116px]' : 'px-3 py-2 gap-2.5 min-w-[152px]'
                    }`}
                  >
                    <span
                      className={`${isCompactMobile ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'} rounded-md shadow-xs ring-1 ring-white/25 shrink-0`}
                      style={{ backgroundColor: playerColor }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span
                          className={`font-display font-bold text-white font-tabular leading-none ${
                            isCompactMobile ? 'text-sm' : 'text-lg sm:text-xl'
                          }`}
                        >
                          {hud.playerPercent.toFixed(1)}%
                        </span>
                        {!hud.endlessMode ? (
                          <span className="text-[10px] font-extrabold text-amber-300 font-tabular">
                            / {goalPct}%
                          </span>
                        ) : (
                          <span className="flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                            <InfinityIcon className="w-3 h-3" />
                            MAX
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-bold text-slate-300 truncate mt-0.5 flex items-center gap-1">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: hud.level.biome.badgeColor }}
                        />
                        <span className="truncate">
                          Lv.{hud.level.levelNumber} • {hud.level.title}
                        </span>
                      </div>
                      {!hud.endlessMode && (
                        <div className="w-full h-1.5 rounded-full bg-white/15 mt-1 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{ width: `${stageProgress}%`, backgroundColor: playerColor }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Kills + Coin Counter Badge */}
                  <div className="flex flex-col gap-1">
                    <div
                      className={`hud-glass rounded-xl flex items-center gap-1 text-amber-300 font-extrabold font-tabular ${
                        isCompactMobile ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 gap-1.5 text-xs'
                      }`}
                    >
                      <Coins className={`${isCompactMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-amber-400 shrink-0`} />
                      <span>{totalCoins}</span>
                      {hud.coinsEarnedRun > 0 && (
                        <span className="text-[9px] sm:text-[10px] text-emerald-300">+{hud.coinsEarnedRun}</span>
                      )}
                    </div>
                    <div
                      key={hud.roundKills > 0 ? `kill-${hud.roundKills}` : 'kill-0'}
                      aria-label={`Round kills: ${hud.roundKills}`}
                      className={`hud-glass rounded-xl flex items-center justify-between gap-1 font-extrabold font-tabular pointer-events-none ${
                        isCompactMobile ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 gap-1.5 text-xs'
                      } ${
                        hud.roundKills > 0
                          ? 'text-white ring-1 ring-rose-400/50 animate-kill-pop'
                          : 'text-slate-200'
                      }`}
                    >
                      <Skull className={`${isCompactMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-rose-400 shrink-0`} />
                      <span>x{hud.roundKills}</span>
                    </div>
                  </div>
                </div>

                {/* Compact Next-Unlock Character Reveal Card (collapses to compact icon badge on mobile) */}
                {nextUnlockChar ? (
                  isCompactMobile ? (
                    <div className="hud-glass rounded-xl px-2 py-1 inline-flex items-center gap-1.5 self-start">
                      <CharacterSilhouettePreview
                        character={nextUnlockChar}
                        revealPercent={nextUnlockPercent}
                        owned={false}
                        sizeClass="w-6 h-6"
                      />
                      <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                      <span className="text-[10px] font-extrabold font-tabular text-amber-300">
                        {nextUnlockPercent}%
                      </span>
                    </div>
                  ) : (
                    <div className="hud-glass rounded-2xl px-2.5 py-2 flex items-center gap-2.5">
                      <CharacterSilhouettePreview
                        character={nextUnlockChar}
                        revealPercent={nextUnlockPercent}
                        owned={false}
                        sizeClass="w-9 h-9"
                      />
                      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold">
                          <div className="flex items-center gap-1 min-w-0 text-white">
                            <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                            <span className="truncate">{nextUnlockChar.name}</span>
                            <span className="text-[9px] font-bold text-slate-400 shrink-0">
                              Lv.{nextUnlockChar.startLevel}–{nextUnlockChar.endLevel}
                            </span>
                          </div>
                          <span className="font-tabular text-amber-300 shrink-0">
                            {nextUnlockPercent}%
                          </span>
                        </div>
                        <div
                          className="grid grid-cols-10 gap-0.5"
                          aria-label={`Next unlock ${nextUnlockChar.name} reveal ${nextUnlockPercent}%`}
                        >
                          {Array.from({ length: 10 }, (_, idx) => {
                            const filled = idx < revealedSteps;
                            return (
                              <span
                                key={idx}
                                className="h-1.5 rounded-full transition-colors duration-200"
                                style={{
                                  backgroundColor: filled
                                    ? nextUnlockChar.trueColor
                                    : 'rgba(255, 255, 255, 0.14)',
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )
                ) : !isCompactMobile ? (
                  <div className="hud-glass rounded-2xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-extrabold text-amber-300">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      All Heroes Unlocked
                    </span>
                    <span className="font-tabular">100%</span>
                  </div>
                ) : null}
              </>
            )}

          {/* Loop Combo Multiplier Pill (visible only when comboCount >= 2) */}
          {hud.comboCount >= 2 && hud.comboTimer > 0 && (
            <div
              className={`hud-glass rounded-xl px-2.5 py-1 inline-flex flex-col gap-0.5 self-start border-amber-400/60 ${
                hud.comboTimer <= 2.2 ? 'animate-pulse' : ''
              }`}
            >
              <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold text-amber-300 font-tabular">
                <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                <span>COMBO x{hud.comboMultiplier}</span>
                <span className="text-[9px] text-white/75">({hud.comboCount})</span>
              </div>
              <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  ref={comboBarRef}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                  style={{
                    transform: `scaleX(${Math.min(1, hud.comboTimer / COMBO_DECAY_DURATION)})`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Active Power-Up Timer Pills */}
          <div className="flex flex-col gap-1 max-w-[210px]">
            {hud.activePowerUps.speed > 0 && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-extrabold text-white">
                    <span>SPEED +40%</span>
                    <span ref={speedTextRef} className="font-tabular text-amber-300">
                      {hud.activePowerUps.speed.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 mt-0.5 overflow-hidden">
                    <div
                      ref={speedBarRef}
                      className="h-full w-full origin-left bg-amber-400 rounded-full"
                      style={{
                        transform: `scaleX(${hud.activePowerUps.speed / POWERUP_CATALOG.speed.duration})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.activePowerUps.shield > 0 && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-extrabold text-white">
                    <span>SHIELD</span>
                    <span ref={shieldTextRef} className="font-tabular text-cyan-300">
                      {hud.activePowerUps.shield.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 mt-0.5 overflow-hidden">
                    <div
                      ref={shieldBarRef}
                      className="h-full w-full origin-left bg-cyan-400 rounded-full"
                      style={{
                        transform: `scaleX(${hud.activePowerUps.shield / POWERUP_CATALOG.shield.duration})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {veilActive && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-2">
                <Snowflake className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-extrabold text-white">
                    <span>GLACIAL VEIL +15%</span>
                    <span ref={veilTextRef} className="font-tabular text-sky-200">
                      {hud.activePowerUps.veil.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 mt-0.5 overflow-hidden">
                    <div
                      ref={veilBarRef}
                      className="h-full w-full origin-left bg-sky-300 rounded-full"
                      style={{
                        transform: `scaleX(${hud.activePowerUps.veil / YETI_VEIL_DURATION})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {sandstormActive && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-extrabold text-white">
                    <span>SANDSTORM +20%</span>
                    <span ref={sandstormTextRef} className="font-tabular text-amber-200">
                      {hud.activePowerUps.sandstorm.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 mt-0.5 overflow-hidden">
                    <div
                      ref={sandstormBarRef}
                      className="h-full w-full origin-left bg-amber-400 rounded-full"
                      style={{
                        transform: `scaleX(${hud.activePowerUps.sandstorm / DUNE_SANDSTORM_DURATION})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.activePowerUps.magnet > 0 && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-2">
                <Magnet className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-extrabold text-white">
                    <span>MAGNET 2X</span>
                    <span ref={magnetTextRef} className="font-tabular text-purple-300">
                      {hud.activePowerUps.magnet.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 mt-0.5 overflow-hidden">
                    <div
                      ref={magnetBarRef}
                      className="h-full w-full origin-left bg-purple-400 rounded-full"
                      style={{
                        transform: `scaleX(${hud.activePowerUps.magnet / POWERUP_CATALOG.magnet.duration})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.activePowerUps.freeze > 0 && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-2">
                <Snowflake className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between text-[10px] font-extrabold text-white">
                    <span>FROST PULSE</span>
                    <span ref={freezeTextRef} className="font-tabular text-sky-300">
                      {hud.activePowerUps.freeze.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 mt-0.5 overflow-hidden">
                    <div
                      ref={freezeBarRef}
                      className="h-full w-full origin-left bg-sky-400 rounded-full"
                      style={{
                        transform: `scaleX(${hud.activePowerUps.freeze / POWERUP_CATALOG.freeze.duration})`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.activePowerUps.slowed > 0 && (
              <div className="hud-glass rounded-xl px-2.5 py-1 flex items-center gap-1.5 text-[10px] font-extrabold text-sky-200 border-sky-400/40">
                <Snowflake className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>FROZEN (-45% SPEED) {hud.activePowerUps.slowed.toFixed(1)}s</span>
              </div>
            )}
          </div>
        </div>

        {/* Centered transient callout banners (non-blocking, compact at top center on desktop/landscape) */}
        {!isPortraitMobile && (
          <div className="flex flex-col items-center gap-1 max-w-[200px] sm:max-w-xs pt-0.5 pointer-events-none min-w-0">
            {(isCompactMobile ? killBanners.slice(-1) : killBanners).map((b) => (
              <div
                key={b.id}
                className={`hud-glass rounded-full font-extrabold text-white flex items-center gap-1.5 shadow-md ${
                  isCompactMobile ? 'px-2.5 py-1 text-[10px]' : 'px-4 py-1.5 text-xs gap-2'
                }`}
              >
                <span
                  className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0 ring-1 ring-white/40"
                  style={{ backgroundColor: b.color }}
                />
                <span className="truncate">{b.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Top-right: FPS badge, Sound Mute & Settings above compact Leaderboard */}
        <div className="flex flex-col items-end gap-1 sm:gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            {fpsStats && (
              <div
                aria-label="Frame rate"
                className={`hud-glass rounded-full font-tabular font-extrabold flex items-center gap-1 ${
                  isCompactMobile || isPortraitMobile
                    ? 'px-2 py-1 text-[9px]'
                    : 'px-2.5 py-1 text-[10px]'
                } ${
                  fpsStats.fps >= 52
                    ? 'text-emerald-300'
                    : fpsStats.fps >= 38
                      ? 'text-amber-300'
                      : 'text-rose-400'
                }`}
              >
                <span>{fpsStats.fps} FPS</span>
                <span className="text-white/35">|</span>
                <span className="text-rose-200">max {fpsStats.maxFrameMs}ms</span>
                <span className="hidden sm:inline text-white/35">|</span>
                <span className="hidden sm:inline text-amber-200">
                  {fpsStats.calls}c/{Math.round(fpsStats.triangles / 1000)}k
                </span>
                <span className="text-white/35">|</span>
                <span className="uppercase text-sky-300">{fpsStats.tier}</span>
              </div>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className={`hud-glass rounded-full flex items-center justify-center text-white hover:border-white/30 transition cursor-pointer ${
                isCompactMobile || isPortraitMobile ? 'h-8 w-8' : 'h-10 w-10'
              }`}
            >
              {muted ? (
                <VolumeX className={`${isCompactMobile || isPortraitMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-rose-400`} />
              ) : (
                <Volume2 className={`${isCompactMobile || isPortraitMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-amber-300`} />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
              className={`hud-glass rounded-full flex items-center justify-center text-white hover:border-white/30 transition cursor-pointer ${
                isCompactMobile || isPortraitMobile ? 'h-8 w-8' : 'h-10 w-10'
              }`}
            >
              <Settings className={`${isCompactMobile || isPortraitMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-slate-100`} />
            </button>
          </div>

          <div
            className={`hud-glass rounded-2xl ${
              isPortraitMobile
                ? 'p-1.5 w-[128px]'
                : isCompactMobile
                  ? 'p-1.5 w-[136px]'
                  : 'p-2 w-[170px] sm:w-[214px]'
            }`}
          >
            <div className="flex flex-col gap-0.5 sm:gap-1">
              {visibleLeaderboard.map(({ row, rank }) => {
                const barPct = Math.min(100, Math.max(8, row.percent * 3.2));
                return (
                  <div
                    key={row.id}
                    className={`relative overflow-hidden rounded-lg sm:rounded-xl flex items-center justify-between gap-1 ${
                      isPortraitMobile
                        ? 'px-1.5 py-0.5 text-[11px]'
                        : isCompactMobile
                          ? 'px-1.5 py-0.5 text-[10px]'
                          : 'px-2 py-1 text-xs gap-2'
                    } ${
                      row.isPlayer
                        ? 'ring-1 ring-amber-400/80 bg-white/10 font-extrabold'
                        : 'font-bold'
                    }`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 opacity-30 rounded-lg sm:rounded-xl transition-all duration-150"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: row.color,
                      }}
                    />
                    <div className="relative flex items-center gap-1 sm:gap-1.5 min-w-0">
                      {rank === 1 ? (
                        <Crown className={`${isCompactMobile || isPortraitMobile ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-amber-400 fill-amber-400 shrink-0`} />
                      ) : (
                        <span className="w-3 text-center text-[9px] sm:text-[10px] text-slate-400 font-tabular shrink-0">
                          {rank}
                        </span>
                      )}
                      <span
                        className={`${isCompactMobile || isPortraitMobile ? 'w-2 h-2' : 'w-2.5 h-2.5'} rounded-sm shrink-0 ring-1 ring-white/30`}
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="truncate text-white min-w-0">{row.name}</span>
                    </div>
                    <span className={`relative font-tabular text-amber-200 shrink-0 text-right ${isCompactMobile ? 'text-[10px]' : 'text-[11px]'}`}>
                      {row.percent.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        </div>

        {/* Portrait Kill Feed: max 1 compact toast centered just below the top bar */}
        {isPortraitMobile && killBanners.length > 0 && (
          <div className="flex justify-center mt-1.5 pointer-events-none">
            {killBanners.slice(-1).map((b) => (
              <div
                key={b.id}
                className="hud-glass rounded-full px-3 py-1 text-[11px] font-extrabold text-white flex items-center gap-1.5 shadow-md max-w-[260px]"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0 ring-1 ring-white/40"
                  style={{ backgroundColor: b.color }}
                />
                <span className="truncate">{b.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Minimal Fading Control Hints (auto-dismissed on first move or ability) */}
      <div
        className={`pointer-events-none flex justify-center transition-opacity duration-500 ${
          showControlHint ? 'opacity-95' : 'opacity-0'
        }`}
      >
        {isTouchDevice ? (
          <div className="hud-glass rounded-full px-3 py-1 text-[10px] font-extrabold text-slate-100 flex items-center gap-1.5">
            <span aria-hidden="true">👆</span>
            <span>Drag to Steer</span>
            <span className="text-white/30">•</span>
            <span>Tap Dash</span>
          </div>
        ) : (
          <div className="hud-glass rounded-full px-3 py-1 text-[10px] font-extrabold text-slate-100 flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 border border-white/25 font-mono text-[9px]">
                WASD
              </kbd>
              <span className="text-white/40">/</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 border border-white/25 font-mono text-[9px]">
                ZQSD
              </kbd>
            </span>
            <span className="text-white/30">•</span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 border border-white/25 font-mono text-[9px]">
                SPACE
              </kbd>
              <span>Dash</span>
            </span>
            {hasHeroAbility && (
              <>
                <span className="text-white/30">•</span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 border border-white/25 font-mono text-[9px]">
                    E
                  </kbd>
                  <span>Ability</span>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Row: Circular Minimap (Bottom-Left) + Circular Arcade Action Medallions */}
      <div className="relative flex items-end justify-between gap-3">
        <div className="shrink-0">
          <Minimap engineRef={engineRef} />
        </div>

        {/* Bottom Action Medallions: Centered on desktop with keycaps, bottom-right thumb arc on touch */}
        <div
          className={`pointer-events-auto flex items-end ${
            isTouchDevice
              ? `${isCompactMobile ? 'gap-2' : 'gap-3.5'} justify-end pb-0.5 pr-0.5`
              : 'gap-4 sm:absolute sm:left-1/2 sm:-translate-x-1/2 sm:bottom-1 justify-end pb-2'
          }`}
        >
          <div className={isTouchDevice && hasHeroAbility ? '-translate-y-2.5' : ''}>
            {hasHeroAbility && isTouchDevice && (
              <ArcadeActionMedallion
                variant={
                  hud.isCamelEquipped ? 'sandstorm' : hud.isYetiEquipped ? 'veil' : 'shock'
                }
                label={
                  hud.isCamelEquipped ? 'SANDSTORM' : hud.isYetiEquipped ? 'VEIL' : 'SHOCK'
                }
                keycap="E"
                ariaLabel={
                  hud.isCamelEquipped
                    ? 'Trigger Sandstorm'
                    : hud.isYetiEquipped
                      ? 'Trigger Glacial Veil'
                      : 'Trigger Thunder Shock'
                }
                ready={
                  hud.isCamelEquipped
                    ? sandstormReady
                    : hud.isYetiEquipped
                      ? veilReady
                      : shockReady
                }
                active={
                  hud.isCamelEquipped ? sandstormActive : hud.isYetiEquipped ? veilActive : false
                }
                progressPct={
                  hud.isCamelEquipped
                    ? sandstormProgressPct
                    : hud.isYetiEquipped
                      ? veilProgressPct
                      : shockProgressPct
                }
                remainingSeconds={
                  hud.isCamelEquipped
                    ? sandstormActive
                      ? hud.activePowerUps.sandstorm
                      : sandstormCooldown
                    : hud.isYetiEquipped
                      ? veilActive
                        ? hud.activePowerUps.veil
                        : veilCooldown
                      : shockCooldown
                }
                pressed={abilityKeyPressed}
                showKeycap={false}
                onTrigger={onTriggerAbility}
              />
            )}
          </div>

          <ArcadeActionMedallion
            variant="dash"
            label="DASH"
            keycap="SPACE"
            ariaLabel="Trigger Dash"
            ready={dashReady}
            active={dashActive}
            progressPct={dashProgressPct}
            remainingSeconds={dashRemaining}
            pressed={dashKeyPressed}
            showKeycap={!isTouchDevice}
            onTrigger={onTriggerDash}
          />

          {hasHeroAbility && !isTouchDevice && (
            <ArcadeActionMedallion
              variant={
                hud.isCamelEquipped ? 'sandstorm' : hud.isYetiEquipped ? 'veil' : 'shock'
              }
              label={
                hud.isCamelEquipped ? 'SANDSTORM' : hud.isYetiEquipped ? 'VEIL' : 'SHOCK'
              }
              keycap="E"
              ariaLabel={
                hud.isCamelEquipped
                  ? 'Trigger Sandstorm'
                  : hud.isYetiEquipped
                    ? 'Trigger Glacial Veil'
                    : 'Trigger Thunder Shock'
              }
              ready={
                hud.isCamelEquipped
                  ? sandstormReady
                  : hud.isYetiEquipped
                    ? veilReady
                    : shockReady
              }
              active={
                hud.isCamelEquipped ? sandstormActive : hud.isYetiEquipped ? veilActive : false
              }
              progressPct={
                hud.isCamelEquipped
                  ? sandstormProgressPct
                  : hud.isYetiEquipped
                    ? veilProgressPct
                    : shockProgressPct
              }
              remainingSeconds={
                hud.isCamelEquipped
                  ? sandstormActive
                    ? hud.activePowerUps.sandstorm
                    : sandstormCooldown
                  : hud.isYetiEquipped
                    ? veilActive
                      ? hud.activePowerUps.veil
                      : veilCooldown
                    : shockCooldown
              }
              pressed={abilityKeyPressed}
              showKeycap={true}
              onTrigger={onTriggerAbility}
            />
          )}
        </div>

        {!isTouchDevice && <div className="hidden sm:block w-[106px] shrink-0" />}
      </div>
    </div>
  );
};
