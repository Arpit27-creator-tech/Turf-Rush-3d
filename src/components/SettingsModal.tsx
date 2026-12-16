import React from 'react';
import { Gauge, SlidersHorizontal, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { GameSettings, GraphicsQuality } from '../game/cosmetics';

interface SettingsModalProps {
  muted: boolean;
  onToggleMute: () => void;
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  muted,
  onToggleMute,
  settings,
  onUpdateSettings,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="paper-card w-full max-w-sm rounded-3xl p-5 sm:p-6">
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
        </div>
      </div>
    </div>
  );
};
