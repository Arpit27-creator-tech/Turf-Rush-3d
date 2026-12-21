import React from 'react';
import {
  Box,
  ChevronRight,
  Coins,
  Crown,
  Gift,
  Globe,
  HelpCircle,
  Palette,
  Play,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getNextUnlockSummary,
  getRevealCharacterById,
  type CharacterRevealState,
} from '../game/characterReveal';
import {
  CHARACTER_SKINS,
  getLevelStars,
  type PlayerInventoryState,
} from '../game/cosmetics';
import { getLevelConfig } from '../game/levelGenerator';
import {
  countConqueredCountries,
  getCountryByLevelNumber,
  TOTAL_CONQUEST_COUNTRIES,
} from '../game/worldConquest';
import { CharacterSilhouettePreview } from './CharacterSilhouettePreview';
import { useIsCompactMobile } from '../hooks/useTouchDevice';

export type MenuModalType = 'none' | 'level' | 'skin' | 'character' | 'settings' | 'guide';

interface MainMenuOverlayProps {
  nickname: string;
  onNicknameChange: (name: string) => void;
  inventory: PlayerInventoryState;
  revealState: CharacterRevealState;
  selectedLevelNumber: number;
  onOpenModal: (modal: MenuModalType) => void;
  dailyBonusAvailable: boolean;
  onClaimDailyBonus: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onPlay: () => void;
}

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = ({
  nickname,
  onNicknameChange,
  inventory,
  revealState,
  selectedLevelNumber,
  onOpenModal,
  dailyBonusAvailable,
  onClaimDailyBonus,
  muted,
  onToggleMute,
  onPlay,
}) => {
  const activeSkin =
    CHARACTER_SKINS.find((s) => s.id === inventory.equippedSkinId) ?? CHARACTER_SKINS[0];
  const activeOwnedChar = getRevealCharacterById(revealState.equippedRevealCharId);
  const nextUnlock = getNextUnlockSummary(revealState, selectedLevelNumber);
  const currentLevel = getLevelConfig(selectedLevelNumber);
  const currentCountry = getCountryByLevelNumber(selectedLevelNumber);
  const conqueredCount = countConqueredCountries(inventory.clearedCountries);
  const stars = getLevelStars(inventory.levelStars, currentLevel.levelNumber);
  const isCompact = useIsCompactMobile();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onPlay();
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none hud-safe-frame flex flex-col justify-between">
      {/* Top Bar: Progression & Coins (left) + Settings / Guide / Mute (right) */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-left Coins & Level Progression Bar */}
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <div className="paper-pill h-11 px-3.5 rounded-full flex items-center gap-1.5 text-amber-700 font-extrabold text-sm font-tabular">
            <Coins className="w-4 h-4 text-amber-500" />
            <span>{inventory.coins}</span>
          </div>

          {dailyBonusAvailable && (
            <button
              type="button"
              onClick={onClaimDailyBonus}
              className="h-11 px-3.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-md hover:brightness-105 active:scale-95 transition cursor-pointer"
            >
              <Gift className="w-4 h-4" />
              <span>+30 Daily</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenModal('level')}
            className="paper-pill h-11 px-3.5 rounded-full flex items-center gap-2 text-slate-800 hover:border-sky-300 transition cursor-pointer"
          >
            <Globe className="w-4 h-4 text-sky-600 shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate max-w-[200px]">
              {conqueredCount} / {TOTAL_CONQUEST_COUNTRIES} Conquered
            </span>
            <span className="text-[11px] font-extrabold font-tabular px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">
              {currentCountry ? `${currentCountry.flag} ${currentCountry.name}` : currentLevel.title}
            </span>
          </button>
        </div>

        {/* Top-right Utility Controls: Guide, Settings, Mute */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => onOpenModal('guide')}
            aria-label="How to Play"
            title="How to Play"
            className="paper-pill h-11 w-11 rounded-full flex items-center justify-center text-slate-700 hover:text-slate-900 transition cursor-pointer"
          >
            <HelpCircle className="w-5 h-5 text-sky-600" />
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            aria-label="Settings"
            title="Settings"
            className="paper-pill h-11 w-11 rounded-full flex items-center justify-center text-slate-700 hover:text-slate-900 transition cursor-pointer"
          >
            <Settings className="w-5 h-5 text-slate-700" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute' : 'Mute'}
            className="paper-pill h-11 w-11 rounded-full flex items-center justify-center text-slate-700 hover:text-slate-900 transition cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-5 h-5 text-rose-500" />
            ) : (
              <Volume2 className="w-5 h-5 text-emerald-600" />
            )}
          </button>
        </div>
      </div>

      {/* Center Crisp Light Arcade Card (live bots remain visible around the card) */}
      <div className="flex items-center justify-center my-auto min-h-0">
        <form
          onSubmit={handleSubmit}
          className={`pointer-events-auto bg-[#F8FAFC] border border-slate-200/90 shadow-[0_24px_60px_rgba(2,6,23,0.35)] w-full max-w-md text-center overflow-y-auto ${
            isCompact
              ? 'max-h-[calc(100dvh-76px)] rounded-2xl p-3.5'
              : 'rounded-3xl p-5 sm:p-7'
          }`}
        >
          <div className={isCompact ? 'mb-2' : 'mb-4'}>
            <div
              className={`inline-flex items-center gap-1.5 px-3 rounded-full bg-amber-100 border border-amber-200/90 text-amber-800 text-xs font-extrabold font-tabular ${
                isCompact ? 'py-0.5 mb-1' : 'py-1 mb-2'
              }`}
            >
              <Crown className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              Best: {inventory.bestPercent.toFixed(1)}%
            </div>

            <h1
              className={`font-display font-bold tracking-tight text-slate-900 ${
                isCompact ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-5xl'
              }`}
            >
              TURF<span className="text-sky-500"> RUSH</span>{' '}
              <span
                className={`inline-block px-2 py-0.5 rounded-xl text-white align-middle shadow-sm ${
                  isCompact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl px-2.5'
                }`}
                style={{ backgroundColor: activeSkin.base }}
              >
                3D
              </span>
            </h1>
            {!isCompact && (
              <p className="text-xs font-bold text-slate-600 mt-1">
                Live bots active • Drag or WASD / Arrows to steer
              </p>
            )}
          </div>

          {/* Nickname Input */}
          <div className={`text-left ${isCompact ? 'mb-2' : 'mb-4'}`}>
            {!isCompact && (
              <label
                htmlFor="paper-nickname"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1 px-1"
              >
                Nickname
              </label>
            )}
            <input
              id="paper-nickname"
              type="text"
              value={nickname}
              maxLength={14}
              onChange={(e) => onNicknameChange(e.target.value)}
              placeholder="Player"
              aria-label="Nickname"
              className={`w-full px-3.5 rounded-2xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 font-extrabold focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition ${
                isCompact ? 'py-1.5 text-sm' : 'px-4 py-2.5 text-base'
              }`}
            />
          </div>

          {/* World Conquest Map Selector */}
          <button
            type="button"
            onClick={() => onOpenModal('level')}
            className={`w-full rounded-2xl bg-slate-100/90 hover:bg-white border border-slate-200 hover:border-sky-300 flex items-center justify-between gap-2.5 text-left transition cursor-pointer group shadow-xs ${
              isCompact ? 'mb-2 p-2' : 'mb-4 p-3 gap-3'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center text-white shadow-xs shrink-0">
              {currentCountry ? (
                <span className="text-xl leading-none" aria-hidden="true">
                  {currentCountry.flag}
                </span>
              ) : (
                <Globe className="w-5 h-5" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                  {currentLevel.title}
                </span>
                <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full font-tabular shrink-0">
                  {conqueredCount}/{TOTAL_CONQUEST_COUNTRIES}
                </span>
              </div>
              <div className="text-xs font-bold text-slate-600 truncate mt-0.5 flex items-center gap-1.5">
                <span className="text-sky-600">Goal: {currentLevel.targetCapturePercent}%</span>
                <span className="text-slate-400">•</span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full inline-block"
                    style={{ backgroundColor: currentLevel.biome.badgeColor }}
                  />
                  {currentLevel.biomeName}
                </span>
                {stars > 0 && (
                  <>
                    <span className="text-slate-400">•</span>
                    <span className="text-amber-500">{'★'.repeat(stars)}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-200/80 group-hover:bg-sky-100 text-slate-700 group-hover:text-sky-700 text-[11px] font-extrabold shrink-0 transition">
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Map</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </button>

          {/* Next Unlockable Character Reveal Bar (Dark-slate focal meter against light card) */}
          {nextUnlock.character ? (
            <button
              type="button"
              onClick={() => onOpenModal('character')}
              className={`w-full rounded-2xl bg-slate-900 border border-slate-800 text-white flex items-center gap-3 text-left hover:bg-slate-800 transition cursor-pointer shadow-sm ${
                isCompact ? 'mb-2 px-3 py-1.5' : 'mb-4 px-3.5 py-2.5'
              }`}
            >
              <CharacterSilhouettePreview
                character={nextUnlock.character}
                revealPercent={nextUnlock.revealPercent}
                owned={false}
                sizeClass="w-10 h-10"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs font-extrabold gap-2">
                  <span className="truncate text-white">
                    Next Unlock: {nextUnlock.character.name}
                  </span>
                  <span className="text-amber-300 font-tabular shrink-0">
                    {nextUnlock.revealPercent}%
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-slate-300 mt-0.5">
                  {nextUnlock.remainingLevels} level
                  {nextUnlock.remainingLevels === 1 ? '' : 's'} left to unlock (Lv.
                  {nextUnlock.character.startLevel}–{nextUnlock.character.endLevel})
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/15 mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${nextUnlock.revealPercent}%`,
                      backgroundColor: nextUnlock.character.trueColor,
                      boxShadow: `0 0 10px ${nextUnlock.character.trueColor}`,
                    }}
                  />
                </div>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenModal('character')}
              className="w-full mb-4 px-3.5 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-amber-300 flex items-center justify-between text-xs font-extrabold hover:bg-slate-800 transition cursor-pointer"
            >
              <span>All Chapter Heroes Unlocked!</span>
              <span>100%</span>
            </button>
          )}

          {/* Primary PLAY Button */}
          <button
            type="submit"
            className={`w-full rounded-2xl font-display font-bold tracking-wide text-white bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:brightness-105 active:translate-y-[3px] transition flex items-center justify-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_5px_0_#047857] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_#047857] cursor-pointer ${
              isCompact ? 'py-2.5 text-lg mb-2.5' : 'py-3.5 text-xl mb-3.5'
            }`}
          >
            <Play className={`${isCompact ? 'w-5 h-5' : 'w-6 h-6'} fill-white`} />
            PLAY
          </button>

          {/* Distinct Two-Tone Light Secondary Customization Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onOpenModal('skin')}
              className="py-2.5 px-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none transition flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span
                className="w-8 h-8 rounded-xl shrink-0 border border-black/10 shadow-xs flex items-center justify-center"
                style={{ backgroundColor: activeSkin.base }}
              >
                <Palette className="w-4 h-4 text-white drop-shadow-xs" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-slate-900 leading-tight">
                  Change Skin
                </div>
                <div className="text-[11px] font-semibold text-slate-600 truncate">
                  {activeSkin.name}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenModal('character')}
              className="py-2.5 px-3 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none transition flex items-center gap-2.5 text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-xl shrink-0 bg-sky-100 border border-sky-200 flex items-center justify-center">
                <Box className="w-4 h-4 text-sky-600" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-slate-900 leading-tight">
                  Change Character
                </div>
                <div className="text-[11px] font-semibold text-slate-600 truncate">
                  {activeOwnedChar.name} • 100%
                </div>
              </div>
            </button>
          </div>
        </form>
      </div>

      {/* Bottom spacer so card stays vertically centered */}
      <div className="h-4" />
    </div>
  );
};
