import React, { useState } from 'react';
import { Box, Check, Coins, Film, Lock, Palette, Snowflake, Sparkles, Sun, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  ALL_CHARACTERS,
  getCharacterRevealPercent,
  getNextUnlockSummary,
  getRemainingLevelsForCharacter,
  isCharacterOwned,
  type CharacterRevealState,
  type RevealCharacterDef,
} from '../game/characterReveal';
import {
  CHARACTER_MESHES,
  CHARACTER_SKINS,
  TOPPER_COSMETICS,
  TRAIL_STYLES,
  type CosmeticItem,
  type PlayerInventoryState,
} from '../game/cosmetics';
import { CharacterSilhouettePreview } from './CharacterSilhouettePreview';

interface CosmeticsModalProps {
  mode: 'skin' | 'character';
  inventory: PlayerInventoryState;
  revealState: CharacterRevealState;
  onClose: () => void;
  onEquip: (item: CosmeticItem) => void;
  onEquipRevealCharacter: (char: RevealCharacterDef) => void;
  onBuyWithCoins: (item: CosmeticItem) => void;
  onUnlockWithRewardedAd: (itemId: string) => Promise<boolean>;
}

type CharacterTabKind = 'reveal' | 'mesh' | 'trail' | 'topper';

export const CosmeticsModal: React.FC<CosmeticsModalProps> = ({
  mode,
  inventory,
  revealState,
  onClose,
  onEquip,
  onEquipRevealCharacter,
  onBuyWithCoins,
  onUnlockWithRewardedAd,
}) => {
  const [charTab, setCharTab] = useState<CharacterTabKind>('reveal');
  const [adUnlockingId, setAdUnlockingId] = useState<string | null>(null);

  const items: readonly CosmeticItem[] =
    mode === 'skin'
      ? CHARACTER_SKINS
      : charTab === 'mesh'
        ? CHARACTER_MESHES
        : charTab === 'trail'
          ? TRAIL_STYLES
          : TOPPER_COSMETICS;

  const isEquipped = (item: CosmeticItem) => {
    if (item.category === 'skin') return inventory.equippedSkinId === item.id;
    if (item.category === 'mesh') return inventory.equippedMeshId === item.id;
    if (item.category === 'trail') return inventory.equippedTrailId === item.id;
    return inventory.equippedTopperId === item.id;
  };

  const handleAdUnlock = async (itemId: string) => {
    if (adUnlockingId) return;
    setAdUnlockingId(itemId);
    try {
      await onUnlockWithRewardedAd(itemId);
    } finally {
      setAdUnlockingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="arcade-card w-full max-w-lg rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 max-h-[calc(100dvh-16px)] sm:max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            {mode === 'skin' ? (
              <Palette className="w-5 h-5 text-rose-500" />
            ) : (
              <Box className="w-5 h-5 text-sky-600" />
            )}
            <h2 className="font-display text-2xl font-bold text-[#0F172A]">
              {mode === 'skin' ? 'Skins & Colors' : 'Characters & Loadout'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-100 border-2 border-amber-300 text-amber-800 text-sm font-extrabold font-tabular shadow-[0_2px_0_#FCD34D]">
              <Coins className="w-4 h-4 text-amber-500" />
              {inventory.coins}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close modal"
              className="arcade-btn-white w-9 h-9 rounded-xl flex items-center justify-center text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-tabs in Character mode */}
        {mode === 'character' && (
          <div className="grid grid-cols-4 gap-2 mb-4">
            {([
              ['reveal', 'Heroes'],
              ['mesh', '3D Shape'],
              ['trail', 'Trails'],
              ['topper', 'Topper'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setCharTab(key);
                }}
                className={`py-2 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold active:translate-y-[2px] active:shadow-none transition cursor-pointer ${
                  charTab === key
                    ? 'bg-sky-500 text-white border-sky-600 shadow-[0_3px_0_#0369A1]'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-[0_3px_0_#CBD5E1]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Reveal Heroes Tab: Owned = 100% True Color; Next Unlock = 0% Blackout -> 100% Reveal */}
        {mode === 'character' && charTab === 'reveal' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
            {(() => {
              const nextUnlock = getNextUnlockSummary(revealState);
              return ALL_CHARACTERS.map((char) => {
                const owned = isCharacterOwned(revealState, char.id);
                const isNextUnlock = nextUnlock.character?.id === char.id;
                const pct = owned ? 100 : getCharacterRevealPercent(revealState, char.id);
                const remaining = getRemainingLevelsForCharacter(revealState, char.id);
                const equipped = revealState.equippedRevealCharId === char.id;

                return (
                  <div
                    key={char.id}
                    className={`rounded-2xl p-3.5 border transition flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-sky-50/90 border-sky-400 shadow-sm'
                        : isNextUnlock
                          ? 'bg-amber-50/75 border-amber-300 shadow-xs'
                          : 'bg-white/85 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <CharacterSilhouettePreview
                        character={char}
                        revealPercent={isNextUnlock ? pct : owned ? 100 : 0}
                        owned={owned}
                        sizeClass="w-12 h-12"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-sm text-slate-900 truncate">
                            {char.name}
                          </span>
                          {char.startLevel > 0 ? (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                              Lv.{char.startLevel}–{char.endLevel}
                            </span>
                          ) : (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 shrink-0">
                              Starter
                            </span>
                          )}
                        </div>

                        {owned ? (
                          <>
                            <div className="text-[11px] font-extrabold mt-0.5 text-emerald-600">
                              Owned • 100% True Color
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              Ready to play in full color
                            </div>
                          </>
                        ) : isNextUnlock ? (
                          <>
                            <div className="text-[11px] font-extrabold mt-0.5 text-amber-600 font-tabular">
                              Next Unlock • {pct}% Revealed
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              {remaining} level{remaining === 1 ? '' : 's'} left to unlock
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-[11px] font-extrabold mt-0.5 text-slate-400">
                              Locked Silhouette
                            </div>
                            <div className="text-[10px] font-semibold text-slate-400">
                              Unlocks after prior hero
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-1.5 w-full rounded-full bg-[#11141a]/15 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${owned ? 100 : isNextUnlock ? pct : 0}%`,
                          backgroundColor: char.trueColor,
                        }}
                      />
                    </div>

                    {owned ? (
                      <button
                        type="button"
                        disabled={equipped}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onEquipRevealCharacter(char);
                        }}
                        className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                          equipped
                            ? 'bg-sky-500 text-white cursor-default'
                            : 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Equipped (Full Color)
                          </>
                        ) : (
                          'Equip Hero'
                        )}
                      </button>
                    ) : (
                      <div className="w-full py-2 rounded-xl text-[11px] font-extrabold text-slate-500 bg-slate-100 flex items-center justify-center gap-1.5">
                        <Lock className="w-3 h-3" />
                        {isNextUnlock
                          ? `Unlocking (${pct}% / 100%)`
                          : `Reach Lv.${char.startLevel} to Reveal`}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        ) : (
          /* Skins / 3D Shape / Trail / Topper Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
            {items.map((item) => {
              const owned = inventory.unlockedIds.includes(item.id);
              const equipped = isEquipped(item);
              const canAfford = inventory.coins >= item.price;

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-3.5 border transition flex flex-col justify-between gap-3 ${
                    equipped
                      ? 'bg-sky-50/90 border-sky-400 shadow-sm'
                      : 'bg-white/80 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {item.category === 'skin' ? (
                      <div
                        className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center shadow-xs"
                        style={{
                          backgroundColor: item.base,
                          borderBottom: `4px solid ${item.edge}`,
                        }}
                      >
                        <div className="flex flex-col items-center">
                          <div className="flex gap-1 mb-0.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-900/80" />
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-900/80" />
                          </div>
                          <span className="w-2.5 h-0.5 rounded-full bg-slate-900/75" />
                        </div>
                      </div>
                    ) : item.category === 'mesh' ? (
                      <div className="w-11 h-11 rounded-xl shrink-0 bg-sky-50 border border-sky-200 flex items-center justify-center">
                        {item.kind === 'yeti' ? (
                          <Snowflake className="w-6 h-6 text-sky-500" />
                        ) : item.kind === 'camel' ? (
                          <Sun className="w-6 h-6 text-amber-500" />
                        ) : (
                          <span
                            className={`w-6 h-6 bg-sky-500 block shadow-xs ${
                              item.kind === 'puck'
                                ? 'rounded-full'
                                : item.kind === 'gem'
                                  ? 'rotate-45 rounded-xs scale-90'
                                  : item.kind === 'prism'
                                    ? 'rounded-md'
                                    : 'rounded-lg'
                            }`}
                          />
                        )}
                      </div>
                    ) : item.category === 'trail' ? (
                      <div className="w-11 h-11 rounded-xl shrink-0 bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
                        <span
                          className={`w-8 h-3 rounded-full border ${
                            item.kind === 'checker'
                              ? 'border-slate-700 bg-[repeating-linear-gradient(90deg,#1e293b_0_4px,#ffffff_4px_8px)]'
                              : item.kind === 'frost'
                                ? 'border-sky-300 bg-gradient-to-r from-sky-200 via-white to-cyan-300 shadow-[0_0_8px_rgba(56,189,248,0.65)]'
                                : item.kind === 'gold_glow'
                                  ? 'border-amber-500 bg-gradient-to-r from-amber-400 via-yellow-100 to-amber-500 shadow-[0_0_10px_rgba(250,204,21,0.85)]'
                                  : 'border-emerald-500 bg-gradient-to-r from-emerald-400 via-white/85 to-emerald-400'
                          }`}
                        />
                      </div>
                    ) : (
                      <div
                        className="w-11 h-11 rounded-xl shrink-0 border border-slate-200 flex items-center justify-center"
                        style={{ backgroundColor: `${item.accentColor}22` }}
                      >
                        <Sparkles className="w-5 h-5" style={{ color: item.accentColor }} />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="font-extrabold text-sm text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold leading-snug">
                        {item.category === 'skin'
                          ? `${item.faceStyle} face`
                          : item.description}
                      </div>
                    </div>
                  </div>

                  {owned ? (
                    <button
                      type="button"
                      disabled={equipped}
                      onClick={() => {
                        soundEngine.playUiClick();
                        onEquip(item);
                      }}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                        equipped
                          ? 'bg-sky-500 text-white cursor-default'
                          : 'bg-slate-900 text-white hover:bg-slate-800 cursor-pointer'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Equipped
                        </>
                      ) : (
                        'Equip'
                      )}
                    </button>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          soundEngine.playUiClick();
                          onBuyWithCoins(item);
                        }}
                        className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                          canAfford
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {!canAfford && <Lock className="w-3 h-3" />}
                        <Coins className="w-3.5 h-3.5" />
                        Buy {item.price}
                      </button>

                      <button
                        type="button"
                        disabled={adUnlockingId === item.id}
                        onClick={() => handleAdUnlock(item.id)}
                        className="w-full py-1.5 rounded-lg text-[11px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-60"
                      >
                        <Film className="w-3 h-3" />
                        {adUnlockingId === item.id ? 'Unlocking...' : 'Free (Watch Ad)'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
