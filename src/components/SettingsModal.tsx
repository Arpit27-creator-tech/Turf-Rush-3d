import React, { useState } from 'react';
import {
  AlertTriangle,
  Gauge,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { GameSettings, GraphicsQuality } from '../game/cosmetics';
import type { Reward } from '../utils/redeemCodes';
import { RedeemCodeBox } from './RedeemCodeBox';

interface SettingsModalProps {
  muted: boolean;
  onToggleMute: () => void;
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onGrantReward: (reward: Reward) => void;
  onResetGame: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  muted,
  onToggleMute,
  settings,
  onUpdateSettings,
  onGrantReward,
  onResetGame,
  onClose,
}) => {
  const [confirmingReset, setConfirmingReset] = useState(false);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="paper-card w-full max-w-sm max-h-[calc(100dvh-24px)] overflow-y-auto rounded-3xl p-4 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-sky-600" />
            <h2 className="font-display text-2xl font-bold text-slate-900">Settings</h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close settings"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3.5">
          {/* Master Mute */}
          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {muted ? (
                <VolumeX className="w-5 h-5 text-rose-500" />
              ) : (
                <Volume2 className="w-5 h-5 text-sky-600" />
              )}
              <div>
                <div className="text-sm font-extrabold text-slate-800">Master Audio</div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Mute or unmute all game audio
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                muted ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-white'
              }`}
            >
              {muted ? 'MUTED' : 'ON'}
            </button>
          </div>

          {/* Sound Effects Toggle */}
          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 px-4 py-3 flex items-center justify-between">
            <div>
              <div className="text-sm font-extrabold text-slate-800">Sound Effects</div>
              <div className="text-[11px] font-semibold text-slate-500">
                Capture pops, kill snaps & chimes
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onUpdateSettings({ sfxEnabled: !settings.sfxEnabled });
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                settings.sfxEnabled
                  ? 'bg-sky-500 text-white'
                  : 'bg-slate-300 text-slate-600'
              }`}
            >
              {settings.sfxEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Graphics / Particle Quality */}
          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <div>
                <div className="text-sm font-extrabold text-slate-800">Graphics Quality</div>
                <div className="text-[11px] font-semibold text-slate-500">
                  Shadows & particle density
                </div>
              </div>
            </div>
            <div className="flex gap-1 bg-white p-1 rounded-xl border border-slate-200">
              {(['high', 'low'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onUpdateSettings({ graphicsQuality: q });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold uppercase transition cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Steering Sensitivity Slider */}
          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-emerald-600" />
                <span className="text-sm font-extrabold text-slate-800">Turn Sensitivity</span>
              </div>
              <span className="text-xs font-extrabold font-tabular text-sky-600">
                {settings.steeringSensitivity.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={settings.steeringSensitivity}
              onChange={(e) =>
                onUpdateSettings({ steeringSensitivity: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-bold text-slate-400 mt-0.5">
              <span>Smooth (0.6x)</span>
              <span>Default (1.0x)</span>
              <span>Sharp (1.6x)</span>
            </div>
          </div>

          {/* Client-side Promo / Redeem Code Box */}
          <RedeemCodeBox onGrantReward={onGrantReward} />

          {/* Two-Step Reset Game Progress */}
          <div className="pt-2 border-t-2 border-slate-200">
            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setConfirmingReset(true);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-300 text-rose-700 shadow-[0_3px_0_#FDA4AF] active:translate-y-[2px] active:shadow-none font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                Reset Game
              </button>
            ) : (
              <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-3 flex flex-col gap-2.5">
                <div className="flex items-start gap-2 text-left">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <p className="text-xs font-bold text-rose-900 leading-snug">
                    Wipe conquered countries, stars, coins, and hero unlocks? Audio settings &amp; Remove Ads stay saved.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setConfirmingReset(false);
                    }}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border-2 border-slate-300 text-slate-700 shadow-[0_3px_0_#CBD5E1] active:translate-y-[2px] active:shadow-none font-extrabold text-xs uppercase tracking-wide cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingReset(false);
                      onResetGame();
                    }}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 border-2 border-rose-700 text-white shadow-[0_3px_0_#BE123C] active:translate-y-[2px] active:shadow-none font-extrabold text-xs uppercase tracking-wide cursor-pointer transition"
                  >
                    Confirm Wipe
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
