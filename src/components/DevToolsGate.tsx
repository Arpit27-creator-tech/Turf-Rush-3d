import React, { useCallback, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  resetCharacterRevealStorage,
  REVEAL_CHARACTERS,
  saveCharacterRevealState,
  setCharacterRevealPercentDev,
  type CharacterRevealState,
  type RevealAdvanceResult,
  type RevealCharacterDef,
} from '../game/characterReveal';
import {
  loadInventory,
  resetInventoryStorage,
  type PlayerInventoryState,
} from '../game/cosmetics';
import type { LevelConfig } from '../game/levelGenerator';
import type { PaperEngine, PaperHudSnapshot } from '../game/PaperEngine';
import type { PowerUpType } from '../game/powerups';
import { DevToolsPanel } from './DevToolsPanel';
import type { KillBannerItem } from './GameHud';
import type { MenuModalType } from './MainMenuOverlay';
import type { MatchSummaryData } from './MatchSummaryOverlay';
import type { CapturePopupSpawn } from '../renderer/PaperRenderer';

interface DevToolsGateProps {
  engineRef: React.MutableRefObject<PaperEngine>;
  revealStateRef: React.MutableRefObject<CharacterRevealState>;
  runBaselineBestRef: React.MutableRefObject<number>;
  currentLevel: LevelConfig;
  selectedLevelNumber: number;
  phase: 'menu' | 'playing' | 'level_clear' | 'gameover';
  nickname: string;
  inventory: PlayerInventoryState;
  nextUnlockChar: RevealCharacterDef | null;
  nextUnlockPercent: number;
  setSelectedLevelNumber: React.Dispatch<React.SetStateAction<number>>;
  setMatchSummary: React.Dispatch<React.SetStateAction<MatchSummaryData | null>>;
  setPendingUnlockReveal: React.Dispatch<React.SetStateAction<RevealAdvanceResult | null>>;
  setUnlockModalData: React.Dispatch<React.SetStateAction<RevealAdvanceResult | null>>;
  setKillBanners: React.Dispatch<React.SetStateAction<KillBannerItem[]>>;
  setCapturePopups: React.Dispatch<React.SetStateAction<CapturePopupSpawn[]>>;
  setActiveModal: React.Dispatch<React.SetStateAction<MenuModalType>>;
  setInventory: React.Dispatch<React.SetStateAction<PlayerInventoryState>>;
  setRevealState: React.Dispatch<React.SetStateAction<CharacterRevealState>>;
  setHud: React.Dispatch<React.SetStateAction<PaperHudSnapshot>>;
  updateInventory: (updater: (prev: PlayerInventoryState) => PlayerInventoryState) => void;
}

const DevToolsGate: React.FC<DevToolsGateProps> = ({
  engineRef,
  revealStateRef,
  runBaselineBestRef,
  currentLevel,
  selectedLevelNumber,
  phase,
  nickname,
  inventory,
  nextUnlockChar,
  nextUnlockPercent,
  setSelectedLevelNumber,
  setMatchSummary,
  setPendingUnlockReveal,
  setUnlockModalData,
  setKillBanners,
  setCapturePopups,
  setActiveModal,
  setInventory,
  setRevealState,
  setHud,
  updateInventory,
}) => {
  const [devInvulnerable, setDevInvulnerable] = useState<boolean>(false);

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
      engineRef,
      runBaselineBestRef,
      nickname,
      inventory.bestPercent,
      inventory.equippedSkinId,
      inventory.equippedMeshId,
      inventory.equippedTrailId,
      inventory.equippedTopperId,
      setSelectedLevelNumber,
      setMatchSummary,
      setPendingUnlockReveal,
      setUnlockModalData,
      setKillBanners,
      setCapturePopups,
      setHud,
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
    engineRef,
    runBaselineBestRef,
    nickname,
    inventory.bestPercent,
    inventory.equippedSkinId,
    inventory.equippedMeshId,
    inventory.equippedTrailId,
    inventory.equippedTopperId,
    selectedLevelNumber,
    setActiveModal,
    setMatchSummary,
    setPendingUnlockReveal,
    setUnlockModalData,
    setHud,
  ]);

  const handleDevSetRevealPercent = useCallback(
    (percent: 0 | 90 | 100) => {
      soundEngine.playUiClick();
      const targetId = nextUnlockChar?.id ?? REVEAL_CHARACTERS[0].id;
      const nextReveal = setCharacterRevealPercentDev(
        revealStateRef.current,
        targetId,
        percent
      );
      revealStateRef.current = nextReveal;
      setRevealState(nextReveal);
      saveCharacterRevealState(nextReveal);
      if (percent >= 100) {
        const unlockedChar = nextUnlockChar ?? REVEAL_CHARACTERS[0];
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
    [nextUnlockChar, revealStateRef, setRevealState, setUnlockModalData, updateInventory]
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
  }, [
    engineRef,
    revealStateRef,
    runBaselineBestRef,
    setInventory,
    setRevealState,
    setSelectedLevelNumber,
    setMatchSummary,
    setPendingUnlockReveal,
    setUnlockModalData,
    setActiveModal,
    setHud,
  ]);

  const handleDevSpawnPowerUp = useCallback(
    (type: PowerUpType) => {
      soundEngine.playUiClick();
      engineRef.current.devSpawnPowerUpNearPlayer(type);
    },
    [engineRef]
  );

  const handleDevToggleInvulnerable = useCallback(() => {
    soundEngine.playUiClick();
    setDevInvulnerable((prev) => {
      const next = !prev;
      engineRef.current.setDevInvulnerable(next);
      return next;
    });
  }, [engineRef]);

  return (
    <DevToolsPanel
      currentLevel={currentLevel}
      selectedLevelNumber={selectedLevelNumber}
      phase={phase}
      nextUnlockChar={nextUnlockChar}
      nextUnlockPercent={nextUnlockPercent}
      invulnerable={devInvulnerable}
      onJumpLevel={handleDevJumpLevel}
      onInstantWin={handleDevInstantWin}
      onSetRevealPercent={handleDevSetRevealPercent}
      onResetSaveData={handleDevResetSaveData}
      onSpawnPowerUp={handleDevSpawnPowerUp}
      onToggleInvulnerable={handleDevToggleInvulnerable}
    />
  );
};

export default DevToolsGate;
