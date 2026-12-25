import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { soundFx } from './audio/soundFx';
import { resetGameProgress } from './game/resetGame';
import {
  claimDailyHotCountryToday,
  isDailyHotCountryAvailable,
} from './game/dailyHotCountry';
import { haptics } from './mobile/haptics';
import { sdkBridge } from './sdk/sdkBridge';
import { CharacterUnlockModal } from './components/CharacterUnlockModal';
import { CosmeticsModal } from './components/CosmeticsModal';
import { CountryTransitionCard } from './components/CountryTransitionCard';
import { GameHud, type KillBannerItem } from './components/GameHud';
import { GuideModal } from './components/GuideModal';
import { MainMenuOverlay, type MenuModalType } from './components/MainMenuOverlay';
import { MatchSummaryOverlay, type MatchSummaryData } from './components/MatchSummaryOverlay';
import { PaperCanvas, type FpsStats } from './components/PaperCanvas';
import { SettingsModal } from './components/SettingsModal';
import {
  UnlockCelebration,
  type UnlockCelebrationData,
} from './components/UnlockCelebration';
import { WorldConquestMap } from './components/WorldConquestMap';
import {
  getActivePlayerRenderRevealPercent,
  getNextUnlockSummary,
  isCharacterOwned,
  loadCharacterRevealState,
  recordLevelCompletionForReveal,
  saveCharacterRevealState,
  setCharacterRevealPercentDev,
  type CharacterRevealState,
  type RevealAdvanceResult,
  type RevealCharacterDef,
} from './game/characterReveal';
import type { Reward } from './utils/redeemCodes';
import {
  ALL_COSMETICS,
  CHARACTER_SKINS,
  loadInventory,
  recordClearedCountry,
  saveInventory,
  setLevelStars,
  type CosmeticItem,
  type GameSettings,
  type PlayerInventoryState,
} from './game/cosmetics';
import { DEV_TOOLS_ENABLED } from './game/devMode';
import { getLevelConfig } from './game/levelGenerator';
import {
  countConqueredCountries,
  getCountryByLevelNumber,
  getNextTargetCountry,
  TOTAL_CONQUEST_COUNTRIES,
} from './game/worldConquest';
import { PaperEngine, type PaperEvent, type PaperHudSnapshot } from './game/PaperEngine';
import {
  loadMatchChallengesState,
  recordMatchChallengeProgress,
  type MatchChallengesState,
} from './game/matchChallenges';
import { audioManager } from './utils/audioManager';
import { loadFpsLimit, saveFpsLimit, type FpsLimit } from './utils/fpsLimit';
import type { CapturePopupSpawn, PaperRenderer } from './renderer/PaperRenderer';

const DevToolsGate = DEV_TOOLS_ENABLED
  ? lazy(() => import('./components/DevToolsGate'))
  : null;

const INITIAL_HUD: PaperHudSnapshot = {
  phase: 'menu',
  level: getLevelConfig(1),
  endlessMode: false,
  playerPercent: 0,
  playerKills: 0,
  roundKills: 0,
  coinsEarnedRun: 0,
  survivalTime: 0,
  comboCount: 0,
  comboTimer: 0,
  comboMultiplier: 1,
  isVoltEquipped: false,
  isYetiEquipped: false,
  isCamelEquipped: false,
  activePowerUps: {
    speed: 0,
    shield: 0,
    freeze: 0,
    magnet: 0,
    slowed: 0,
    dash: 0,
    dashCooldown: 0,
    shockCooldown: 0,
    veil: 0,
    veilCooldown: 0,
    sandstorm: 0,
    sandstormCooldown: 0,
  },
  leaderboard: [],
  leaderId: -1,
  canRevive: false,
  finalStats: null,
};

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function reconcileInventoryWithReveal(
  inv: PlayerInventoryState,
  rev: CharacterRevealState
): PlayerInventoryState {
  let changed = false;
  const unlockedSet = new Set(inv.unlockedIds);

  if (isCharacterOwned(rev, 'volt_spark')) {
    if (!unlockedSet.has('mesh_volt')) {
      unlockedSet.add('mesh_volt');
      changed = true;
    }
    if (!unlockedSet.has('skin_sunny')) {
      unlockedSet.add('skin_sunny');
      changed = true;
    }
  }
  if (isCharacterOwned(rev, 'frost_fang')) {
    if (!unlockedSet.has('mesh_yeti')) {
      unlockedSet.add('mesh_yeti');
      changed = true;
    }
    if (!unlockedSet.has('skin_frost_fang')) {
      unlockedSet.add('skin_frost_fang');
      changed = true;
    }
  }
  if (isCharacterOwned(rev, 'dune_strider')) {
    if (!unlockedSet.has('mesh_camel')) {
      unlockedSet.add('mesh_camel');
      changed = true;
    }
    if (!unlockedSet.has('skin_dune_strider')) {
      unlockedSet.add('skin_dune_strider');
      changed = true;
    }
  }

  let equippedMeshId = inv.equippedMeshId;
  let equippedSkinId = inv.equippedSkinId;
  if (rev.equippedRevealCharId === 'frost_fang' && equippedMeshId !== 'mesh_yeti') {
    equippedMeshId = 'mesh_yeti';
    changed = true;
  } else if (rev.equippedRevealCharId === 'dune_strider' && equippedMeshId !== 'mesh_camel') {
    equippedMeshId = 'mesh_camel';
    changed = true;
  } else if (rev.equippedRevealCharId === 'volt_spark' && equippedMeshId !== 'mesh_volt') {
    equippedMeshId = 'mesh_volt';
    changed = true;
  }

  if (!changed) return inv;
  const next: PlayerInventoryState = {
    ...inv,
    unlockedIds: [...unlockedSet],
    equippedMeshId,
    equippedSkinId,
  };
  saveInventory(next);
  return next;
}

export function App() {
  const engineRef = useRef<PaperEngine>(new PaperEngine(1));
  const rendererRef = useRef<PaperRenderer | null>(null);

  const [revealState, setRevealState] = useState<CharacterRevealState>(() =>
    loadCharacterRevealState()
  );
  const [inventory, setInventory] = useState<PlayerInventoryState>(() =>
    reconcileInventoryWithReveal(loadInventory(), loadCharacterRevealState())
  );
  const revealStateRef = useRef<CharacterRevealState>(revealState);
  useEffect(() => {
    revealStateRef.current = revealState;
  }, [revealState]);
  const [selectedLevelNumber, setSelectedLevelNumber] = useState<number>(() =>
    countConqueredCountries(inventory.clearedCountries) < TOTAL_CONQUEST_COUNTRIES
      ? getNextTargetCountry(inventory.clearedCountries).levelNumber
      : inventory.highestUnlockedLevel
  );
  const [nickname, setNickname] = useState<string>('Player');
  const [fpsStats, setFpsStats] = useState<FpsStats>({
    fps: 60,
    frameMs: 16.7,
    maxFrameMs: 16.7,
    updateMs: 0,
    renderMs: 0,
    calls: 0,
    triangles: 0,
    tier: 'high',
  });
  const [fpsLimit, setFpsLimit] = useState<FpsLimit>(() => loadFpsLimit());
  const [challengesState, setChallengesState] = useState<MatchChallengesState>(() =>
    loadMatchChallengesState()
  );
  const runCombosTriggeredRef = useRef(0);
  const [activeModal, setActiveModal] = useState<MenuModalType>('none');
  const [matchSummary, setMatchSummary] = useState<MatchSummaryData | null>(null);
  const [pendingUnlockReveal, setPendingUnlockReveal] = useState<RevealAdvanceResult | null>(
    null
  );
  const [unlockModalData, setUnlockModalData] = useState<RevealAdvanceResult | null>(null);
  const runBaselineBestRef = useRef<number>(inventory.bestPercent);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [hud, setHud] = useState<PaperHudSnapshot>(INITIAL_HUD);
  const [killBanners, setKillBanners] = useState<KillBannerItem[]>([]);
  const [capturePopups, setCapturePopups] = useState<CapturePopupSpawn[]>([]);
  const [resetToastVisible, setResetToastVisible] = useState(false);
  const [celebration, setCelebration] = useState<UnlockCelebrationData | null>(null);
  const resetToastTimerRef = useRef<number | null>(null);
  const [transitionLevel, setTransitionLevel] = useState<ReturnType<typeof getLevelConfig> | null>(
    null
  );
  const transitionTimerRef = useRef<number | null>(null);
  const victoryDelayTimerRef = useRef<number | null>(null);
  const sfxEnabledRef = useRef<boolean>(inventory.settings.sfxEnabled);
  const bannerIdRef = useRef(1);

  const activeLevelForUnlock =
    hud.phase === 'playing' ? hud.level.levelNumber : selectedLevelNumber;
  const nextUnlock = getNextUnlockSummary(revealState, activeLevelForUnlock);
  const equippedRevealPct = getActivePlayerRenderRevealPercent(revealState);

  // Sync engine & renderer with persisted settings, cosmetics, and reveal state on mount
  useEffect(() => {
    engineRef.current.setLevel(selectedLevelNumber);
    engineRef.current.setTurnSensitivity(inventory.settings.steeringSensitivity);
    engineRef.current.applyPlayerCosmetics(
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      equippedRevealPct
    );
    soundEngine.setSfxEnabled(inventory.settings.sfxEnabled);
    soundFx.setMuted(soundEngine.isMuted() || !inventory.settings.sfxEnabled);
    audioManager.setMuted(soundEngine.isMuted());
    rendererRef.current?.setQuality(inventory.settings.graphicsQuality);
    void sdkBridge.init((adMuted) => {
      soundEngine.setMutedForAd(adMuted);
      soundFx.setMuted(adMuted || soundEngine.isMuted() || !sfxEnabledRef.current);
      audioManager.setPausedForAd(adMuted);
    });

    const unlockBgm = () => {
      audioManager.unlockAndPlay();
    };
    window.addEventListener('pointerdown', unlockBgm, { once: true, passive: true });
    window.addEventListener('keydown', unlockBgm, { once: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockBgm);
      window.removeEventListener('keydown', unlockBgm);
      audioManager.dispose();
    };
    // Initial mount sync only; subsequent updates happen in handlers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendingInventorySaveRef = useRef<number | null>(null);
  const latestInventoryRef = useRef<PlayerInventoryState>(inventory);

  useEffect(() => {
    const flushPendingSave = () => {
      if (pendingInventorySaveRef.current !== null) {
        window.clearTimeout(pendingInventorySaveRef.current);
        pendingInventorySaveRef.current = null;
        saveInventory(latestInventoryRef.current);
      }
    };
    window.addEventListener('pagehide', flushPendingSave);
    return () => {
      flushPendingSave();
      window.removeEventListener('pagehide', flushPendingSave);
    };
  }, []);

  const updateInventory = useCallback(
    (updater: (prev: PlayerInventoryState) => PlayerInventoryState) => {
      setInventory((prev) => {
        const next = updater(prev);
        latestInventoryRef.current = next;
        if (pendingInventorySaveRef.current !== null) {
          window.clearTimeout(pendingInventorySaveRef.current);
        }
        pendingInventorySaveRef.current = window.setTimeout(() => {
          pendingInventorySaveRef.current = null;
          saveInventory(latestInventoryRef.current);
        }, 250);
        return next;
      });
    },
    []
  );

  const updateRevealState = useCallback(
    (updater: (prev: CharacterRevealState) => CharacterRevealState) => {
      setRevealState((prev) => {
        const next = updater(prev);
        saveCharacterRevealState(next);
        return next;
      });
    },
    []
  );

  const activeSkin =
    CHARACTER_SKINS.find((s) => s.id === inventory.equippedSkinId) ?? CHARACTER_SKINS[0];

  const todayKey = getTodayKey();
  const dailyBonusAvailable = inventory.lastBonusDate !== todayKey;

  const handleClaimDailyBonus = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playLevelUp();
    updateInventory((prev) => {
      if (prev.lastBonusDate === todayKey) return prev;
      return {
        ...prev,
        coins: prev.coins + 30,
        lastBonusDate: todayKey,
      };
    });
  }, [todayKey, updateInventory]);

  const handleChangeFpsLimit = useCallback((limit: FpsLimit) => {
    saveFpsLimit(limit);
    setFpsLimit(limit);
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
    soundFx.setMuted(nextMuted || !inventory.settings.sfxEnabled);
    audioManager.setMuted(nextMuted);
    if (!nextMuted) {
      audioManager.unlockAndPlay();
    }
  }, [inventory.settings.sfxEnabled]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      updateInventory((prev) => {
        const nextSettings: GameSettings = { ...prev.settings, ...patch };
        if (patch.sfxEnabled !== undefined) {
          sfxEnabledRef.current = nextSettings.sfxEnabled;
          soundEngine.setSfxEnabled(nextSettings.sfxEnabled);
          soundFx.setMuted(soundEngine.isMuted() || !nextSettings.sfxEnabled);
        }
        if (patch.graphicsQuality !== undefined) {
          rendererRef.current?.setQuality(nextSettings.graphicsQuality);
        }
        if (patch.steeringSensitivity !== undefined) {
          engineRef.current.setTurnSensitivity(nextSettings.steeringSensitivity);
        }
        return { ...prev, settings: nextSettings };
      });
    },
    [updateInventory]
  );

  const handleGrantRedeemReward = useCallback(
    (reward: Reward) => {
      soundFx.unlock();

      let nextReveal = revealStateRef.current;
      if (reward.unlockHero) {
        const normalizedHeroId = reward.unlockHero.replace(/-/g, '_');
        nextReveal = setCharacterRevealPercentDev(nextReveal, normalizedHeroId, 100);
        revealStateRef.current = nextReveal;
        setRevealState(nextReveal);
        saveCharacterRevealState(nextReveal);
      }

      updateInventory((prev) => {
        const withCoins: PlayerInventoryState = {
          ...prev,
          coins: prev.coins + (reward.coins ?? 0),
        };
        return reward.unlockHero ? reconcileInventoryWithReveal(withCoins, nextReveal) : withCoins;
      });

      setCelebration({
        title: 'UNLOCKED!',
        subtitle: reward.label,
        kind: reward.unlockHero ? 'hero' : 'coins',
      });
    },
    [updateInventory]
  );

  const handleResetGame = useCallback(() => {
    soundFx.unlock();
    soundFx.playUiClick();
    if (victoryDelayTimerRef.current !== null) {
      window.clearTimeout(victoryDelayTimerRef.current);
      victoryDelayTimerRef.current = null;
    }

    const { inventory: freshInventory, revealState: freshReveal, initialLevelNumber } =
      resetGameProgress(inventory.settings);

    setInventory(freshInventory);
    setRevealState(freshReveal);
    setChallengesState(loadMatchChallengesState());
    runCombosTriggeredRef.current = 0;
    setSelectedLevelNumber(initialLevelNumber);
    runBaselineBestRef.current = 0;
    setMatchSummary(null);
    setPendingUnlockReveal(null);
    setUnlockModalData(null);
    setKillBanners([]);
    setCapturePopups([]);
    setActiveModal('none');

    engineRef.current.setLevel(initialLevelNumber);
    engineRef.current.applyPlayerCosmetics(
      freshInventory.equippedSkinId,
      freshInventory.equippedMeshId,
      freshInventory.equippedTrailId,
      freshInventory.equippedTopperId,
      getActivePlayerRenderRevealPercent(freshReveal)
    );
    engineRef.current.initMenuArena();
    setHud(engineRef.current.getHudSnapshot());

    if (resetToastTimerRef.current !== null) {
      window.clearTimeout(resetToastTimerRef.current);
    }
    setResetToastVisible(true);
    resetToastTimerRef.current = window.setTimeout(() => {
      setResetToastVisible(false);
      resetToastTimerRef.current = null;
    }, 2600);
  }, [inventory.settings]);

  const handleSelectLevel = useCallback((levelNumber: number) => {
    soundFx.unlock();
    soundFx.playUiClick();
    setSelectedLevelNumber(levelNumber);
    engineRef.current.setLevel(levelNumber);
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleOpenModal = useCallback((modal: MenuModalType) => {
    soundFx.unlock();
    soundFx.playUiClick();
    setActiveModal(modal);
  }, []);

  const showCountryTransition = useCallback((levelNumber: number) => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    setTransitionLevel(getLevelConfig(levelNumber));
    transitionTimerRef.current = window.setTimeout(() => {
      setTransitionLevel(null);
      transitionTimerRef.current = null;
    }, 680);
  }, []);

  const handlePlayLevel = useCallback(
    (levelNumber: number) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      audioManager.unlockAndPlay();
      if (victoryDelayTimerRef.current !== null) {
        window.clearTimeout(victoryDelayTimerRef.current);
        victoryDelayTimerRef.current = null;
      }
      setSelectedLevelNumber(levelNumber);
      setActiveModal('none');
      setMatchSummary(null);
      setPendingUnlockReveal(null);
      setUnlockModalData(null);
      setKillBanners([]);
      setCapturePopups([]);
      runBaselineBestRef.current = inventory.bestPercent;
      showCountryTransition(levelNumber);
      const skinId = inventory.equippedSkinId;
      const meshId = inventory.equippedMeshId;
      const trailId = inventory.equippedTrailId;
      const topperId = inventory.equippedTopperId;
      const revealPct = equippedRevealPct;
      requestAnimationFrame(() => {
        engineRef.current.startPlayerGame(
          nickname,
          skinId,
          meshId,
          trailId,
          topperId,
          levelNumber,
          revealPct
        );
        setHud(engineRef.current.getHudSnapshot());
      });
    },
    [
      nickname,
      inventory.bestPercent,
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      equippedRevealPct,
      showCountryTransition,
    ]
  );

  const handlePlay = useCallback(() => {
    handlePlayLevel(selectedLevelNumber);
  }, [handlePlayLevel, selectedLevelNumber]);

  const handleBackToMenu = useCallback(() => {
    soundEngine.playUiClick();
    if (victoryDelayTimerRef.current !== null) {
      window.clearTimeout(victoryDelayTimerRef.current);
      victoryDelayTimerRef.current = null;
    }
    setActiveModal('none');
    setMatchSummary(null);
    setPendingUnlockReveal(null);
    setUnlockModalData(null);
    setKillBanners([]);
    setCapturePopups([]);
    engineRef.current.initMenuArena();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleNextLevel = useCallback(() => {
    soundEngine.playUiClick();
    const nextLevel = selectedLevelNumber + 1;
    setSelectedLevelNumber(nextLevel);
    setMatchSummary(null);
    setPendingUnlockReveal(null);
    setUnlockModalData(null);
    setKillBanners([]);
    setCapturePopups([]);
    runBaselineBestRef.current = inventory.bestPercent;
    showCountryTransition(nextLevel);
    const skinId = inventory.equippedSkinId;
    const meshId = inventory.equippedMeshId;
    const trailId = inventory.equippedTrailId;
    const topperId = inventory.equippedTopperId;
    const revealPct = equippedRevealPct;
    requestAnimationFrame(() => {
      engineRef.current.startPlayerGame(
        nickname,
        skinId,
        meshId,
        trailId,
        topperId,
        nextLevel,
        revealPct
      );
      setHud(engineRef.current.getHudSnapshot());
    });
  }, [
    selectedLevelNumber,
    nickname,
    inventory.bestPercent,
    inventory.equippedSkinId,
    inventory.equippedMeshId,
    inventory.equippedTrailId,
    inventory.equippedTopperId,
    equippedRevealPct,
    showCountryTransition,
  ]);

  const handleContinueEndless = useCallback(() => {
    soundEngine.playUiClick();
    engineRef.current.continueEndlessMode();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleTriggerDash = useCallback(() => {
    if (engineRef.current.triggerPlayerDash()) {
      requestAnimationFrame(() => {
        soundEngine.unlock();
        soundFx.unlock();
        soundFx.playDashWhoosh();
      });
    }
  }, []);

  const handleTriggerAbility = useCallback(() => {
    const triggered = engineRef.current.triggerPlayerAbility();
    if (!triggered) return;
    requestAnimationFrame(() => {
      soundEngine.unlock();
      soundFx.unlock();
      if (triggered === 'thunder_shock') {
        soundEngine.playThunderShock();
        soundFx.playShockZap();
      } else if (triggered === 'glacial_veil') {
        soundEngine.playGlacialVeil();
      } else if (triggered === 'sandstorm') {
        soundEngine.playSandstorm();
        soundFx.playDashWhoosh(0.28);
      }
    });
  }, []);

  const handleConfirmUnlockModal = useCallback(() => {
    if (!unlockModalData) return;
    soundEngine.playUiClick();

    const unlocked = unlockModalData.newlyUnlocked || unlockModalData.nextPercent >= 100;
    const char = unlockModalData.character;
    let nextSkinId = inventory.equippedSkinId;
    let nextMeshId = inventory.equippedMeshId;
    const nextTrailId = inventory.equippedTrailId;
    const nextTopperId = inventory.equippedTopperId;

    if (unlocked) {
      nextMeshId = `mesh_${char.meshKind}`;
      if (char.id === 'volt_spark') {
        nextSkinId = 'skin_sunny';
      } else if (char.id === 'frost_fang') {
        nextSkinId = 'skin_frost_fang';
      } else if (char.id === 'dune_strider') {
        nextSkinId = 'skin_dune_strider';
      }
      updateRevealState((prev) => ({
        ...prev,
        equippedRevealCharId: char.id,
      }));
      updateInventory((prev) => {
        const unlockedIds = [...prev.unlockedIds];
        if (!unlockedIds.includes(nextMeshId)) unlockedIds.push(nextMeshId);
        if (!unlockedIds.includes(nextSkinId)) unlockedIds.push(nextSkinId);
        return {
          ...prev,
          unlockedIds,
          equippedSkinId: nextSkinId,
          equippedMeshId: nextMeshId,
        };
      });
    }

    setUnlockModalData(null);
    setPendingUnlockReveal(null);
    setMatchSummary(null);

    if (engineRef.current.phase === 'level_clear') {
      const nextLevel = selectedLevelNumber + 1;
      setSelectedLevelNumber(nextLevel);
      setKillBanners([]);
      setCapturePopups([]);
      runBaselineBestRef.current = inventory.bestPercent;
      engineRef.current.startPlayerGame(
        nickname,
        nextSkinId,
        nextMeshId,
        nextTrailId,
        nextTopperId,
        nextLevel,
        100
      );
      setHud(engineRef.current.getHudSnapshot());
    } else {
      engineRef.current.applyPlayerCosmetics(
        nextSkinId,
        nextMeshId,
        nextTrailId,
        nextTopperId,
        100
      );
      setHud(engineRef.current.getHudSnapshot());
    }
  }, [
    unlockModalData,
    inventory.bestPercent,
    inventory.equippedSkinId,
    inventory.equippedMeshId,
    inventory.equippedTrailId,
    inventory.equippedTopperId,
    selectedLevelNumber,
    nickname,
    updateRevealState,
    updateInventory,
  ]);

  const handleContinueFromSummary = useCallback(() => {
    if (!matchSummary) return;
    soundEngine.playUiClick();

    if (matchSummary.outcome === 'clear') {
      setMatchSummary(null);
      if (pendingUnlockReveal) {
        soundEngine.playRevealAdvance();
        setUnlockModalData(pendingUnlockReveal);
        setPendingUnlockReveal(null);
      } else {
        handleNextLevel();
      }
      return;
    }

    setMatchSummary(null);
    handlePlay();
  }, [matchSummary, pendingUnlockReveal, handleNextLevel, handlePlay]);

  const handleEquipRevealCharacter = useCallback(
    (char: RevealCharacterDef) => {
      if (!isCharacterOwned(revealState, char.id)) return;
      const nextMeshId = `mesh_${char.meshKind}`;
      const forcedSkinId =
        char.id === 'volt_spark'
          ? 'skin_sunny'
          : char.id === 'frost_fang'
            ? 'skin_frost_fang'
            : char.id === 'dune_strider'
              ? 'skin_dune_strider'
              : null;
      const nextSkinId = forcedSkinId ?? inventory.equippedSkinId;
      updateRevealState((prev) => ({
        ...prev,
        equippedRevealCharId: char.id,
      }));
      updateInventory((prev) => {
        const unlockedIds = [...prev.unlockedIds];
        if (!unlockedIds.includes(nextMeshId)) unlockedIds.push(nextMeshId);
        if (forcedSkinId && !unlockedIds.includes(forcedSkinId)) {
          unlockedIds.push(forcedSkinId);
        }
        return {
          ...prev,
          unlockedIds,
          equippedSkinId: forcedSkinId ?? prev.equippedSkinId,
          equippedMeshId: nextMeshId,
        };
      });
      engineRef.current.applyPlayerCosmetics(
        nextSkinId,
        nextMeshId,
        inventory.equippedTrailId,
        inventory.equippedTopperId,
        100
      );
      setHud(engineRef.current.getHudSnapshot());
    },
    [
      revealState,
      inventory.equippedSkinId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      updateRevealState,
      updateInventory,
    ]
  );

  const handleEquipCosmetic = useCallback(
    (item: CosmeticItem) => {
      const nextSkinId = item.category === 'skin' ? item.id : inventory.equippedSkinId;
      const nextMeshId = item.category === 'mesh' ? item.id : inventory.equippedMeshId;
      const nextTrailId = item.category === 'trail' ? item.id : inventory.equippedTrailId;
      const nextTopperId = item.category === 'topper' ? item.id : inventory.equippedTopperId;

      updateInventory((prev) => ({
        ...prev,
        equippedSkinId: item.category === 'skin' ? item.id : prev.equippedSkinId,
        equippedMeshId: item.category === 'mesh' ? item.id : prev.equippedMeshId,
        equippedTrailId: item.category === 'trail' ? item.id : prev.equippedTrailId,
        equippedTopperId: item.category === 'topper' ? item.id : prev.equippedTopperId,
      }));
      engineRef.current.applyPlayerCosmetics(
        nextSkinId,
        nextMeshId,
        nextTrailId,
        nextTopperId,
        equippedRevealPct
      );
      setHud(engineRef.current.getHudSnapshot());
      setCelebration({
        title: 'UNLOCKED!',
        subtitle: item.name,
        kind: 'item',
      });
    },
    [
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      equippedRevealPct,
      updateInventory,
    ]
  );

  const handleBuyWithCoins = useCallback(
    (item: CosmeticItem) => {
      if (inventory.unlockedIds.includes(item.id) || inventory.coins < item.price) return;
      const nextSkinId = item.category === 'skin' ? item.id : inventory.equippedSkinId;
      const nextMeshId = item.category === 'mesh' ? item.id : inventory.equippedMeshId;
      const nextTrailId = item.category === 'trail' ? item.id : inventory.equippedTrailId;
      const nextTopperId = item.category === 'topper' ? item.id : inventory.equippedTopperId;

      updateInventory((prev) => {
        if (prev.unlockedIds.includes(item.id) || prev.coins < item.price) return prev;
        return {
          ...prev,
          coins: prev.coins - item.price,
          unlockedIds: [...prev.unlockedIds, item.id],
          equippedSkinId: item.category === 'skin' ? item.id : prev.equippedSkinId,
          equippedMeshId: item.category === 'mesh' ? item.id : prev.equippedMeshId,
          equippedTrailId: item.category === 'trail' ? item.id : prev.equippedTrailId,
          equippedTopperId: item.category === 'topper' ? item.id : prev.equippedTopperId,
        };
      });
      engineRef.current.applyPlayerCosmetics(
        nextSkinId,
        nextMeshId,
        nextTrailId,
        nextTopperId,
        equippedRevealPct
      );
      setHud(engineRef.current.getHudSnapshot());
      setCelebration({
        title: 'UNLOCKED!',
        subtitle: item.name,
        kind: 'item',
      });
    },
    [
      inventory.unlockedIds,
      inventory.coins,
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      equippedRevealPct,
      updateInventory,
    ]
  );

  const onUnlockWithRewardedAd = useCallback(
    async (itemId: string): Promise<boolean> => {
      soundEngine.unlock();
      soundFx.unlock();
      soundEngine.setMutedForAd(true);
      soundFx.setMuted(true);
      audioManager.setPausedForAd(true);
      try {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 900);
        });
        const item = ALL_COSMETICS.find((c) => c.id === itemId);
        if (!item) return false;
        const nextSkinId = item.category === 'skin' ? item.id : inventory.equippedSkinId;
        const nextMeshId = item.category === 'mesh' ? item.id : inventory.equippedMeshId;
        const nextTrailId = item.category === 'trail' ? item.id : inventory.equippedTrailId;
        const nextTopperId = item.category === 'topper' ? item.id : inventory.equippedTopperId;

        updateInventory((prev) => {
          const unlockedIds = prev.unlockedIds.includes(itemId)
            ? prev.unlockedIds
            : [...prev.unlockedIds, itemId];
          return {
            ...prev,
            unlockedIds,
            equippedSkinId: item.category === 'skin' ? item.id : prev.equippedSkinId,
            equippedMeshId: item.category === 'mesh' ? item.id : prev.equippedMeshId,
            equippedTrailId: item.category === 'trail' ? item.id : prev.equippedTrailId,
            equippedTopperId: item.category === 'topper' ? item.id : prev.equippedTopperId,
          };
        });
        engineRef.current.applyPlayerCosmetics(
          nextSkinId,
          nextMeshId,
          nextTrailId,
          nextTopperId,
          equippedRevealPct
        );
        setHud(engineRef.current.getHudSnapshot());
        setCelebration({
          title: 'UNLOCKED!',
          subtitle: item.name,
          kind: 'item',
        });
        return true;
      } finally {
        soundEngine.setMutedForAd(false);
        soundFx.setMuted(soundEngine.isMuted() || !inventory.settings.sfxEnabled);
        audioManager.setPausedForAd(false);
        soundEngine.playLevelUp();
      }
    },
    [
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      inventory.settings.sfxEnabled,
      equippedRevealPct,
      updateInventory,
    ]
  );

  const triggerRewardedRevive = useCallback(async (): Promise<boolean> => {
    soundEngine.unlock();
    soundFx.unlock();
    soundEngine.setMutedForAd(true);
    soundFx.setMuted(true);
    audioManager.setPausedForAd(true);
    try {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 850);
      });
      const revived = engineRef.current.revivePlayer();
      if (revived) {
        setMatchSummary(null);
        setHud(engineRef.current.getHudSnapshot());
      }
      return revived;
    } finally {
      soundEngine.setMutedForAd(false);
      soundFx.setMuted(soundEngine.isMuted() || !inventory.settings.sfxEnabled);
      audioManager.setPausedForAd(false);
      soundEngine.playCapture(4);
    }
  }, [inventory.settings.sfxEnabled]);

  const handleRequestDoubleCoins = useCallback(async (): Promise<boolean> => {
    if (!matchSummary || matchSummary.outcome !== 'clear' || matchSummary.coinsEarned <= 0) {
      return false;
    }
    const ok = await sdkBridge.requestRewardedAd(async () => true);
    if (!ok) return false;
    const bonus = matchSummary.coinsEarned;
    updateInventory((prev) => ({
      ...prev,
      coins: prev.coins + bonus,
    }));
    setMatchSummary((prev) =>
      prev ? { ...prev, coinsEarned: prev.coinsEarned + bonus } : prev
    );
    setCelebration({
      title: '2× REWARD!',
      subtitle: `+${bonus} Bonus Coins`,
      kind: 'coins',
      icon: '🪙',
    });
    return true;
  }, [matchSummary, updateInventory]);

  const handleRequestHeroTrial = useCallback(async (): Promise<boolean> => {
    const ok = await sdkBridge.requestRewardedAd(async () => true);
    if (!ok) return false;
    setMatchSummary(null);
    return triggerRewardedRevive();
  }, [triggerRewardedRevive]);

  const wasOutsideTurfRef = useRef(false);
  const handleHudUpdate = useCallback((snapshot: PaperHudSnapshot) => {
    const p = engineRef.current.getPlayer();
    const isTrailing = Boolean(
      snapshot.phase === 'playing' && p && p.alive && p.trailPoints.length > 0
    );
    if (isTrailing && !wasOutsideTurfRef.current) {
      soundFx.playOutsideTensionCue();
    }
    wasOutsideTurfRef.current = isTrailing;
    setHud(snapshot);
  }, []);

  const handleEvents = useCallback(
    (events: PaperEvent[], playerId: number | null) => {
      const newBanners: KillBannerItem[] = [];
      let earnedCoinsDelta = 0;
      let clearedEvent: Extract<PaperEvent, { type: 'level_clear' }> | null = null;
      let diedEvent: Extract<PaperEvent, { type: 'player_died' }> | null = null;

      for (const ev of events) {
        if (ev.type === 'capture' && ev.entityId === playerId) {
          soundFx.playCapturePop(ev.percentGained, ev.comboCount);
          haptics.impactLight();
          if (ev.comboCount >= 2) {
            runCombosTriggeredRef.current += 1;
          }
          if (ev.coinsEarned > 0) earnedCoinsDelta += ev.coinsEarned;
        } else if (ev.type === 'powerup' && ev.entityId === playerId) {
          soundEngine.playPowerUp(ev.powerType);
        } else if (ev.type === 'kill') {
          if (ev.victimId === playerId) {
            soundEngine.playDeath();
          } else if (ev.killerId === ev.victimId) {
            // Skip self-elimination entries in the kill feed
          } else if (ev.killerId === playerId) {
            soundFx.playEliminationChime();
            haptics.impactMedium();
            if (ev.coinsEarned > 0) earnedCoinsDelta += ev.coinsEarned;
            newBanners.push({
              id: bannerIdRef.current++,
              text: `You eliminated ${ev.victimName}!`,
              color: ev.color,
            });
          } else if (ev.killerName && ev.killerName !== ev.victimName) {
            newBanners.push({
              id: bannerIdRef.current++,
              text: `${ev.killerName} eliminated ${ev.victimName}`,
              color: ev.color,
            });
          }
        } else if (ev.type === 'level_clear') {
          soundFx.playVictoryFanfare();
          haptics.notifySuccess();
          sdkBridge.happytime();
          earnedCoinsDelta += ev.rewardCoins;
          clearedEvent = ev;
        } else if (ev.type === 'player_died') {
          diedEvent = ev;
        }
      }

      let newlyUnlockedMeshId: string | null = null;
      let nextBestPercent = runBaselineBestRef.current;

      if (clearedEvent !== null) {
        const advance = recordLevelCompletionForReveal(
          revealStateRef.current,
          clearedEvent.levelNumber
        );
        revealStateRef.current = advance.nextState;
        setRevealState(advance.nextState);
        saveCharacterRevealState(advance.nextState);

        setPendingUnlockReveal(
          advance.gainedPercent > 0 || advance.newlyUnlocked ? advance : null
        );
        if (advance.newlyUnlocked) {
          newlyUnlockedMeshId = `mesh_${advance.character.meshKind}`;
          sdkBridge.happytime();
          setCelebration({
            title: 'HERO UNLOCKED!',
            subtitle: advance.character.name,
            kind: 'hero',
          });
        }

        const activePct = getActivePlayerRenderRevealPercent(advance.nextState);
        engineRef.current.applyPlayerCosmetics(
          inventory.equippedSkinId,
          inventory.equippedMeshId,
          inventory.equippedTrailId,
          inventory.equippedTopperId,
          activePct
        );

        const prevBest = runBaselineBestRef.current;
        const scorePercent = clearedEvent.percent;
        const isNewBest = scorePercent > prevBest;
        const bestScorePercent = Math.max(prevBest, scorePercent);
        nextBestPercent = bestScorePercent;
        runBaselineBestRef.current = bestScorePercent;

        const clearedCountry = getCountryByLevelNumber(clearedEvent.levelNumber);
        let dailyHotBonusApplied = false;
        let finalCoinsEarned = clearedEvent.coinsEarnedRun;
        if (clearedCountry && isDailyHotCountryAvailable(clearedCountry.id)) {
          claimDailyHotCountryToday();
          dailyHotBonusApplied = true;
          earnedCoinsDelta += clearedEvent.coinsEarnedRun;
          finalCoinsEarned = clearedEvent.coinsEarnedRun * 2;
        }

        if (victoryDelayTimerRef.current !== null) {
          window.clearTimeout(victoryDelayTimerRef.current);
        }
        const summaryPayload: MatchSummaryData = {
          outcome: 'clear',
          level: getLevelConfig(clearedEvent.levelNumber),
          scorePercent,
          previousBestScore: prevBest,
          bestScorePercent,
          isNewBest,
          timePlayedSeconds: clearedEvent.survivalTime,
          killsCount: clearedEvent.kills,
          biggestStealPercent: clearedEvent.biggestStealPercent,
          coinsEarned: finalCoinsEarned,
          dailyHotBonusApplied,
          starsEarned: clearedEvent.starsEarned,
          canRevive: false,
        };
        victoryDelayTimerRef.current = window.setTimeout(() => {
          victoryDelayTimerRef.current = null;
          setMatchSummary(summaryPayload);
        }, 500);
      } else if (diedEvent !== null) {
        const prevBest = runBaselineBestRef.current;
        const scorePercent = diedEvent.percent;
        const isNewBest = scorePercent > prevBest;
        const bestScorePercent = Math.max(prevBest, scorePercent);
        nextBestPercent = bestScorePercent;
        runBaselineBestRef.current = bestScorePercent;

        const snap = engineRef.current.getHudSnapshot();
        setMatchSummary({
          outcome: 'eliminated',
          level: snap.level,
          scorePercent,
          previousBestScore: prevBest,
          bestScorePercent,
          isNewBest,
          timePlayedSeconds: diedEvent.survivalTime,
          killsCount: diedEvent.kills,
          biggestStealPercent: diedEvent.biggestStealPercent,
          coinsEarned: diedEvent.coinsEarned,
          starsEarned: 0,
          reason: diedEvent.reason,
          canRevive: snap.canRevive,
        });
      }

      if (clearedEvent !== null || diedEvent !== null) {
        const challengeResult = recordMatchChallengeProgress({
          kills: clearedEvent ? clearedEvent.kills : diedEvent!.kills,
          maxPercent: clearedEvent ? clearedEvent.percent : diedEvent!.percent,
          combosTriggered: runCombosTriggeredRef.current,
          survivalTime: clearedEvent
            ? clearedEvent.survivalTime
            : diedEvent!.survivalTime,
          biggestStealPercent: clearedEvent
            ? clearedEvent.biggestStealPercent
            : diedEvent!.biggestStealPercent,
        });
        runCombosTriggeredRef.current = 0;
        setChallengesState(challengeResult.state);
        if (challengeResult.bonusCoins > 0) {
          earnedCoinsDelta += challengeResult.bonusCoins;
        }
        if (challengeResult.newlyCompleted.length > 0) {
          setCelebration({
            title: 'CHALLENGE COMPLETE!',
            subtitle: `${challengeResult.newlyCompleted
              .map((c) => c.label)
              .join(' • ')} (+${challengeResult.bonusCoins} Coins)`,
            kind: 'coins',
            icon: '🏆',
          });
        }
      }

      if (
        earnedCoinsDelta > 0 ||
        clearedEvent !== null ||
        diedEvent !== null ||
        newlyUnlockedMeshId !== null
      ) {
        const clearedNum = clearedEvent ? clearedEvent.levelNumber : null;
        const clearStars = clearedEvent ? clearedEvent.starsEarned : 0;
        const clearedCountry =
          clearedNum !== null ? getCountryByLevelNumber(clearedNum) : undefined;
        const clearedPct = clearedEvent ? clearedEvent.percent : 0;
        updateInventory((prev) => {
          const unlockedIds =
            newlyUnlockedMeshId && !prev.unlockedIds.includes(newlyUnlockedMeshId)
              ? [...prev.unlockedIds, newlyUnlockedMeshId]
              : prev.unlockedIds;
          return {
            ...prev,
            coins: prev.coins + earnedCoinsDelta,
            bestPercent: Math.max(prev.bestPercent, nextBestPercent),
            unlockedIds,
            highestUnlockedLevel:
              clearedNum !== null
                ? Math.max(prev.highestUnlockedLevel, clearedNum + 1)
                : prev.highestUnlockedLevel,
            levelStars:
              clearedNum !== null
                ? setLevelStars(prev.levelStars, clearedNum, clearStars)
                : prev.levelStars,
            clearedCountries: clearedCountry
              ? recordClearedCountry(
                  prev.clearedCountries,
                  clearedCountry.id,
                  clearedPct,
                  clearStars
                )
              : prev.clearedCountries,
          };
        });
      }

      if (newBanners.length > 0) {
        setKillBanners((prev) => [...prev.slice(-2), ...newBanners].slice(-3));
      }
    },
    [
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      updateInventory,
    ]
  );

  const handleCapturePopup = useCallback((popup: CapturePopupSpawn) => {
    setCapturePopups((prev) => [...prev.slice(-5), popup]);
  }, []);

  useEffect(() => {
    if (killBanners.length === 0) return;
    const t = window.setTimeout(() => {
      setKillBanners((prev) => prev.slice(1));
    }, 3000);
    return () => window.clearTimeout(t);
  }, [killBanners]);

  useEffect(() => {
    if (capturePopups.length === 0) return;
    const t = window.setTimeout(() => {
      setCapturePopups((prev) => prev.slice(1));
    }, 1050);
    return () => window.clearTimeout(t);
  }, [capturePopups]);

  useEffect(() => {
    const isActivelyPlaying =
      hud.phase === 'playing' &&
      activeModal === 'none' &&
      unlockModalData === null &&
      transitionLevel === null &&
      matchSummary === null;
    if (isActivelyPlaying) {
      sdkBridge.gameplayStart();
    } else {
      sdkBridge.gameplayStop();
    }
  }, [hud.phase, activeModal, unlockModalData, transitionLevel, matchSummary]);

  return (
    <main className="relative w-full h-full overflow-hidden">
      <PaperCanvas
        engineRef={engineRef}
        rendererRef={rendererRef}
        paused={
          unlockModalData !== null ||
          transitionLevel !== null ||
          (hud.phase === 'playing' && activeModal !== 'none')
        }
        onHudUpdate={handleHudUpdate}
        onEvents={handleEvents}
        onCapturePopup={handleCapturePopup}
        onFpsUpdate={setFpsStats}
      />

      {transitionLevel && <CountryTransitionCard level={transitionLevel} />}

      {hud.phase === 'playing' && (
        <GameHud
          engineRef={engineRef}
          hud={hud}
          playerColor={activeSkin.base}
          totalCoins={inventory.coins}
          nextUnlockChar={nextUnlock.character}
          nextUnlockPercent={nextUnlock.revealPercent}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => handleOpenModal('settings')}
          onTriggerDash={handleTriggerDash}
          onTriggerAbility={handleTriggerAbility}
          killBanners={killBanners}
          capturePopups={capturePopups}
          fpsStats={fpsStats}
        />
      )}

      {hud.phase === 'menu' && (
        <MainMenuOverlay
          nickname={nickname}
          onNicknameChange={setNickname}
          inventory={inventory}
          revealState={revealState}
          selectedLevelNumber={selectedLevelNumber}
          onOpenModal={handleOpenModal}
          dailyBonusAvailable={dailyBonusAvailable}
          onClaimDailyBonus={handleClaimDailyBonus}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPlay={handlePlay}
        />
      )}

      {activeModal === 'level' && (
        <WorldConquestMap
          inventory={inventory}
          selectedLevelNumber={selectedLevelNumber}
          onSelectLevel={handleSelectLevel}
          onPlayLevel={handlePlayLevel}
          onClose={() => setActiveModal('none')}
        />
      )}

      {(activeModal === 'skin' || activeModal === 'character') && (
        <CosmeticsModal
          mode={activeModal}
          inventory={inventory}
          revealState={revealState}
          onClose={() => setActiveModal('none')}
          onEquip={handleEquipCosmetic}
          onEquipRevealCharacter={handleEquipRevealCharacter}
          onBuyWithCoins={handleBuyWithCoins}
          onUnlockWithRewardedAd={onUnlockWithRewardedAd}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          muted={muted}
          onToggleMute={handleToggleMute}
          settings={inventory.settings}
          onUpdateSettings={handleUpdateSettings}
          fpsLimit={fpsLimit}
          onChangeFpsLimit={handleChangeFpsLimit}
          onGrantReward={handleGrantRedeemReward}
          onResetGame={handleResetGame}
          onClose={() => setActiveModal('none')}
        />
      )}

      {resetToastVisible && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 rounded-full bg-emerald-600 border-2 border-emerald-400 text-white text-xs sm:text-sm font-extrabold shadow-lg">
          Game progress reset!
        </div>
      )}

      {celebration && (
        <UnlockCelebration data={celebration} onClose={() => setCelebration(null)} />
      )}

      {activeModal === 'guide' && <GuideModal onClose={() => setActiveModal('none')} />}

      {matchSummary && (
        <MatchSummaryOverlay
          summary={matchSummary}
          accentColor={activeSkin.base}
          revealProgress={pendingUnlockReveal}
          nextUnlock={nextUnlock}
          nextTargetCountry={
            getCountryByLevelNumber(matchSummary.level.levelNumber + 1) ??
            getNextTargetCountry(inventory.clearedCountries)
          }
          challenges={challengesState.challenges}
          onContinue={handleContinueFromSummary}
          onRequestRevive={matchSummary.canRevive ? triggerRewardedRevive : undefined}
          onRequestDoubleCoins={
            sdkBridge.hasAdSdk() &&
            matchSummary.outcome === 'clear' &&
            matchSummary.coinsEarned > 0
              ? handleRequestDoubleCoins
              : undefined
          }
          onRequestHeroTrial={
            sdkBridge.hasAdSdk() && matchSummary.outcome === 'eliminated'
              ? handleRequestHeroTrial
              : undefined
          }
          onBackToMenu={handleBackToMenu}
        />
      )}

      {unlockModalData && (
        <CharacterUnlockModal
          reveal={unlockModalData}
          levelNumber={hud.level.levelNumber}
          onConfirm={handleConfirmUnlockModal}
          onContinueEndless={
            hud.phase === 'level_clear'
              ? () => {
                  setUnlockModalData(null);
                  setPendingUnlockReveal(null);
                  handleContinueEndless();
                }
              : undefined
          }
        />
      )}

      {DEV_TOOLS_ENABLED && DevToolsGate && (
        <Suspense fallback={null}>
          <DevToolsGate
            engineRef={engineRef}
            revealStateRef={revealStateRef}
            runBaselineBestRef={runBaselineBestRef}
            currentLevel={hud.level}
            selectedLevelNumber={selectedLevelNumber}
            phase={hud.phase}
            nickname={nickname}
            inventory={inventory}
            nextUnlockChar={nextUnlock.character}
            nextUnlockPercent={nextUnlock.revealPercent}
            setSelectedLevelNumber={setSelectedLevelNumber}
            setMatchSummary={setMatchSummary}
            setPendingUnlockReveal={setPendingUnlockReveal}
            setUnlockModalData={setUnlockModalData}
            setKillBanners={setKillBanners}
            setCapturePopups={setCapturePopups}
            setActiveModal={setActiveModal}
            setInventory={setInventory}
            setRevealState={setRevealState}
            setHud={setHud}
            updateInventory={updateInventory}
          />
        </Suspense>
      )}
    </main>
  );
}

export default App;
