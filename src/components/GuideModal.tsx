import React from 'react';
import { Compass, HelpCircle, Scissors, ShieldAlert, Trophy, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface GuideModalProps {
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="paper-card w-full max-w-md rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-sky-600" />
            <h2 className="font-display text-2xl font-bold text-slate-900">How to Play</h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close guide"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3 text-left">
          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 p-3 flex items-start gap-3">
            <Compass className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">360° Smooth Steering</div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                Drag anywhere with mouse or touch, or use <strong>WASD / Arrow Keys</strong> to steer directly toward any screen direction.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 p-3 flex items-start gap-3">
            <Trophy className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">Capture Territory</div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                Venture outside your territory to draw a ribbon, then return to your base to flood-fill everything inside your loop. Hit the stage target % to unlock the next stage!
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 p-3 flex items-start gap-3">
            <Scissors className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">Cut Enemy Trails</div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                Cross any rival&apos;s exposed trail to eliminate them and earn bonus coins. Never cross your own active trail!
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100/90 border border-slate-200 p-3 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">Wall Sliding & Head-On</div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                The circular arena rim guides you smoothly along the edge without killing you. In head-on cube crashes, the larger territory survives.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
