import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { CharacterUnlockModal } from './components/CharacterUnlockModal';
import { CosmeticsModal } from './components/CosmeticsModal';
import { DevToolsPanel } from './components/DevToolsPanel';
import { GameHud, type KillBannerItem } from './components/GameHud';
import { GuideModal } from './components/GuideModal';
import { LevelSelectModal } from './components/LevelSelectModal';
import { MainMenuOverlay, type MenuModalType } from './components/MainMenuOverlay';
import { MatchSummaryOverlay, type MatchSummaryData } from './components/MatchSummaryOverlay';
import { PaperCanvas } from './components/PaperCanvas';
import { SettingsModal } from './components/SettingsModal';
import {
  getActivePlayerRenderRevealPercent,
  getNextUnlockSummary,
  isCharacterOwned,
  loadCharacterRevealState,
  recordLevelCompletionForReveal,
  resetCharacterRevealStorage,
  REVEAL_CHARACTERS,
  saveCharacterRevealState,
  setCharacterRevealPercentDev,
  type CharacterRevealState,
  type RevealAdvanceResult,
  type RevealCharacterDef,
} from './game/characterReveal';
import {
  ALL_COSMETICS,
  CHARACTER_SKINS,
  loadInventory,
  resetInventoryStorage,
  saveInventory,
  setLevelStars,
  type CosmeticItem,
  type GameSettings,
  type PlayerInventoryState,
} from './game/cosmetics';
import { getLevelConfig } from './game/levelGenerator';
import { isDevModeEnabled } from './game/devMode';
import { PaperEngine, type PaperEvent, type PaperHudSnapshot } from './game/PaperEngine';
import type { PowerUpType } from './game/powerups';
import type { CapturePopupSpawn, PaperRenderer } from './renderer/PaperRenderer';

const INITIAL_HUD: PaperHudSnapshot = {
  phase: 'menu',
  level: getLevelConfig(1),
  endlessMode: false,
  playerPercent: 0,
  playerKills: 0,
  roundKills: 0,
  coinsEarnedRun: 0,
  survivalTime: 0,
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
  const [selectedLevelNumber, setSelectedLevelNumber] = useState<number>(
    () => inventory.highestUnlockedLevel
  );
  const [nickname, setNickname] = useState<string>('Player');
  const [activeModal, setActiveModal] = useState<MenuModalType>('none');
  const [matchSummary, setMatchSummary] = useState<MatchSummaryData | null>(null);
  const [pendingUnlockReveal, setPendingUnlockReveal] = useState<RevealAdvanceResult | null>(
    null
  );
  const [unlockModalData, setUnlockModalData] = useState<RevealAdvanceResult | null>(null);
  const runBaselineBestRef = useRef<number>(inventory.bestPercent);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [devModeEnabled] = useState<boolean>(() => isDevModeEnabled());
  const [devInvulnerable, setDevInvulnerable] = useState<boolean>(false);

  const [hud, setHud] = useState<PaperHudSnapshot>(INITIAL_HUD);
  const [killBanners, setKillBanners] = useState<KillBannerItem[]>([]);
  const [capturePopups, setCapturePopups] = useState<CapturePopupSpawn[]>([]);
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
    rendererRef.current?.setQuality(inventory.settings.graphicsQuality);
    // Initial mount sync only; subsequent updates happen in handlers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateInventory = useCallback(
    (updater: (prev: PlayerInventoryState) => PlayerInventoryState) => {
      setInventory((prev) => {
        const next = updater(prev);
        saveInventory(next);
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

  const handleToggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      updateInventory((prev) => {
        const nextSettings: GameSettings = { ...prev.settings, ...patch };
        if (patch.sfxEnabled !== undefined) {
          soundEngine.setSfxEnabled(nextSettings.sfxEnabled);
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

  const handleSelectLevel = useCallback((levelNumber: number) => {
    soundEngine.playUiClick();
    setSelectedLevelNumber(levelNumber);
    engineRef.current.setLevel(levelNumber);
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleOpenModal = useCallback((modal: MenuModalType) => {
    soundEngine.playUiClick();
    setActiveModal(modal);
  }, []);

  const handlePlay = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setActiveModal('none');
    setMatchSummary(null);
    setPendingUnlockReveal(null);
    setUnlockModalData(null);
    setKillBanners([]);
    setCapturePopups([]);
    runBaselineBestRef.current = inventory.bestPercent;
    engineRef.current.startPlayerGame(
      nickname,
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      selectedLevelNumber,
      equippedRevealPct
    );
    setHud(engineRef.current.getHudSnapshot());
  }, [
    nickname,
    inventory.bestPercent,
    inventory.equippedSkinId,
    inventory.equippedMeshId,
    inventory.equippedTrailId,
    inventory.equippedTopperId,
    selectedLevelNumber,
    equippedRevealPct,
  ]);

  const handleBackToMenu = useCallback(() => {
    soundEngine.playUiClick();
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
    engineRef.current.startPlayerGame(
      nickname,
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      nextLevel,
      equippedRevealPct
    );
    setHud(engineRef.current.getHudSnapshot());
  }, [
    selectedLevelNumber,
    nickname,
    inventory.bestPercent,
    inventory.equippedSkinId,
    inventory.equippedMeshId,
    inventory.equippedTrailId,
    inventory.equippedTopperId,
    equippedRevealPct,
  ]);

  const handleContinueEndless = useCallback(() => {
    soundEngine.playUiClick();
    engineRef.current.continueEndlessMode();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleTriggerDash = useCallback(() => {
    if (engineRef.current.triggerPlayerDash()) {
      soundEngine.unlock();
      soundEngine.playPowerUp('speed');
      setHud(engineRef.current.getHudSnapshot());
    }
  }, []);

  const handleTriggerAbility = useCallback(() => {
    const triggered = engineRef.current.triggerPlayerAbility();
    if (triggered === 'thunder_shock') {
      soundEngine.unlock();
      soundEngine.playThunderShock();
      setHud(engineRef.current.getHudSnapshot());
    } else if (triggered === 'glacial_veil') {
      soundEngine.unlock();
      soundEngine.playGlacialVeil();
      setHud(engineRef.current.getHudSnapshot());
    } else if (triggered === 'sandstorm') {
      soundEngine.unlock();
      soundEngine.playSandstorm();
      setHud(engineRef.current.getHudSnapshot());
    }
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

  const handleDevJumpLevel = useCallback(
    (levelNumber: number) => {
      const clamped = Math.max(1, Math.min(999, Math.floor(levelNumber)));
      soundEngine.playUiClick();
      setSelectedLevelNumber(clamped);
      setMatchSummary(null);
      setPendingUnlockReveal(null);
      setUnlockModalData(null);
      setKillBanners([]);
      setCapturePopups([]);

      if (engineRef.current.phase === 'playing') {
        runBaselineBestRef.current = inventory.bestPercent;
        engineRef.current.startPlayerGame(
          nickname,
          inventory.equippedSkinId,
          inventory.equippedMeshId,
          inventory.equippedTrailId,
          inventory.equippedTopperId,
          clamped,
          100
        );
      } else {
        engineRef.current.setLevel(clamped);
        if (engineRef.current.phase !== 'menu') {
          engineRef.current.initMenuArena();
        }
      }
      setHud(engineRef.current.getHudSnapshot());
    },
    [
      nickname,
      inventory.bestPercent,
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
    ]
  );

  const handleDevInstantWin = useCallback(() => {
    soundEngine.unlock();
    setActiveModal('none');
    setMatchSummary(null);
    setPendingUnlockReveal(null);
    setUnlockModalData(null);
    if (engineRef.current.phase !== 'playing') {
      runBaselineBestRef.current = inventory.bestPercent;
      engineRef.current.startPlayerGame(
        nickname,
        inventory.equippedSkinId,
        inventory.equippedMeshId,
        inventory.equippedTrailId,
        inventory.equippedTopperId,
        selectedLevelNumber,
        100
      );
    }
    engineRef.current.devTriggerStageClear();
    setHud(engineRef.current.getHudSnapshot());
  }, [
    nickname,
    inventory.bestPercent,
    inventory.equippedSkinId,
    inventory.equippedMeshId,
    inventory.equippedTrailId,
    inventory.equippedTopperId,
    selectedLevelNumber,
  ]);

  const handleDevSetRevealPercent = useCallback(
    (percent: 0 | 90 | 100) => {
      soundEngine.playUiClick();
      const targetId =
        nextUnlock.character?.id ?? REVEAL_CHARACTERS[0].id;
      const nextReveal = setCharacterRevealPercentDev(
        revealStateRef.current,
        targetId,
        percent
      );
      revealStateRef.current = nextReveal;
      setRevealState(nextReveal);
      saveCharacterRevealState(nextReveal);
      if (percent >= 100) {
        const unlockedChar = nextUnlock.character ?? REVEAL_CHARACTERS[0];
        const meshId = `mesh_${unlockedChar.meshKind}`;
        updateInventory((prev) =>
          prev.unlockedIds.includes(meshId)
            ? prev
            : { ...prev, unlockedIds: [...prev.unlockedIds, meshId] }
        );
        setUnlockModalData({
          nextState: nextReveal,
          character: unlockedChar,
          prevPercent: 90,
          nextPercent: 100,
          gainedPercent: 10,
          newlyUnlocked: true,
        });
      }
    },
    [nextUnlock.character, updateInventory]
  );

  const handleDevResetSaveData = useCallback(() => {
    soundEngine.playUiClick();
    resetInventoryStorage();
    const freshInv = loadInventory();
    const freshReveal = resetCharacterRevealStorage();
    setInventory(freshInv);
    revealStateRef.current = freshReveal;
    setRevealState(freshReveal);
    setSelectedLevelNumber(1);
    setMatchSummary(null);
    setPendingUnlockReveal(null);
    setUnlockModalData(null);
    runBaselineBestRef.current = 0;
    setActiveModal('none');
    engineRef.current.setDevInvulnerable(false);
    setDevInvulnerable(false);
    engineRef.current.setLevel(1);
    engineRef.current.applyPlayerCosmetics(
      freshInv.equippedSkinId,
      freshInv.equippedMeshId,
      freshInv.equippedTrailId,
      freshInv.equippedTopperId,
      100
    );
    engineRef.current.initMenuArena();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleDevSpawnPowerUp = useCallback((type: PowerUpType) => {
    soundEngine.playUiClick();
    engineRef.current.devSpawnPowerUpNearPlayer(type);
  }, []);

  const handleDevToggleInvulnerable = useCallback(() => {
    soundEngine.playUiClick();
    setDevInvulnerable((prev) => {
      const next = !prev;
      engineRef.current.setDevInvulnerable(next);
      return next;
    });
  }, []);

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
      soundEngine.setMutedForAd(true);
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
        return true;
      } finally {
        soundEngine.setMutedForAd(false);
        soundEngine.playLevelUp();
      }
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

  const triggerRewardedRevive = useCallback(async (): Promise<boolean> => {
    soundEngine.unlock();
    soundEngine.setMutedForAd(true);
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
      soundEngine.playCapture(4);
    }
  }, []);

  const handleHudUpdate = useCallback((snapshot: PaperHudSnapshot) => {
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
          soundEngine.playCapture(ev.comboCount);
          if (ev.coinsEarned > 0) earnedCoinsDelta += ev.coinsEarned;
        } else if (ev.type === 'powerup' && ev.entityId === playerId) {
          soundEngine.playPowerUp(ev.powerType);
        } else if (ev.type === 'kill') {
          if (ev.killerId === playerId) {
            soundEngine.playElimination();
            if (ev.coinsEarned > 0) earnedCoinsDelta += ev.coinsEarned;
            newBanners.push({
              id: bannerIdRef.current++,
              text: `You eliminated ${ev.victimName}!`,
              color: ev.color,
            });
          } else if (ev.victimId === playerId) {
            soundEngine.playDeath();
          } else if (ev.killerName) {
            newBanners.push({
              id: bannerIdRef.current++,
              text: `${ev.killerName} eliminated ${ev.victimName}`,
              color: ev.color,
            });
          }
        } else if (ev.type === 'level_clear') {
          soundEngine.playLevelUp();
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

        setMatchSummary({
          outcome: 'clear',
          level: getLevelConfig(clearedEvent.levelNumber),
          scorePercent,
          previousBestScore: prevBest,
          bestScorePercent,
          isNewBest,
          timePlayedSeconds: clearedEvent.survivalTime,
          killsCount: clearedEvent.kills,
          coinsEarned: clearedEvent.coinsEarnedRun,
          starsEarned: clearedEvent.starsEarned,
          canRevive: false,
        });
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
          coinsEarned: diedEvent.coinsEarned,
          starsEarned: 0,
          reason: diedEvent.reason,
          canRevive: snap.canRevive,
        });
      }

      if (
        earnedCoinsDelta > 0 ||
        clearedEvent !== null ||
        diedEvent !== null ||
        newlyUnlockedMeshId !== null
      ) {
        const clearedNum = clearedEvent ? clearedEvent.levelNumber : null;
        const clearStars = clearedEvent ? clearedEvent.starsEarned : 0;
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

  return (
    <main className="relative w-full h-full overflow-hidden">
      <PaperCanvas
        engineRef={engineRef}
        rendererRef={rendererRef}
        paused={unlockModalData !== null}
        onHudUpdate={handleHudUpdate}
        onEvents={handleEvents}
        onCapturePopup={handleCapturePopup}
      />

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
        />
      )}

      {hud.phase === 'menu' && (
        <MainMenuOverlay
          nickname={nickname}
          onNicknameChange={setNickname}
          inventory={inventory}
          revealState={revealState}
          selectedLevelNumber={selectedLevelNumber}
          onSelectLevel={handleSelectLevel}
          onOpenModal={handleOpenModal}
          dailyBonusAvailable={dailyBonusAvailable}
          onClaimDailyBonus={handleClaimDailyBonus}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPlay={handlePlay}
        />
      )}

      {activeModal === 'level' && (
        <LevelSelectModal
          inventory={inventory}
          selectedLevelNumber={selectedLevelNumber}
          onSelectLevel={handleSelectLevel}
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
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'guide' && <GuideModal onClose={() => setActiveModal('none')} />}

      {matchSummary && (
        <MatchSummaryOverlay
          summary={matchSummary}
          accentColor={activeSkin.base}
          onContinue={handleContinueFromSummary}
          onRevive={matchSummary.canRevive ? triggerRewardedRevive : undefined}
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

      {devModeEnabled && (
        <DevToolsPanel
          currentLevel={hud.level}
          selectedLevelNumber={selectedLevelNumber}
          phase={hud.phase}
          nextUnlockChar={nextUnlock.character}
          nextUnlockPercent={nextUnlock.revealPercent}
          invulnerable={devInvulnerable}
          onJumpLevel={handleDevJumpLevel}
          onInstantWin={handleDevInstantWin}
          onSetRevealPercent={handleDevSetRevealPercent}
          onResetSaveData={handleDevResetSaveData}
          onSpawnPowerUp={handleDevSpawnPowerUp}
          onToggleInvulnerable={handleDevToggleInvulnerable}
        />
      )}
    </main>
  );
}

export default App;
